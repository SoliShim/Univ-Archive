const COURSES_URL = new URL("../data/courses.json", import.meta.url);
const ACADEMIC_RECORDS_URL = new URL("../data/academic-records.json", import.meta.url);
const THEME_KEY = "solisArchiveTheme";
const GRADE_POINTS = {
  "A+": 4.5,
  A0: 4,
  A: 4,
  "B+": 3.5,
  B0: 3,
  B: 3,
  "C+": 2.5,
  C0: 2,
  C: 2,
  "D+": 1.5,
  D0: 1,
  D: 1,
  F: 0,
};
const CREDIT_TYPES = ["교양", "전공", "복수전공", "자유선택", "기타"];
const CREDIT_TYPE_META = {
  교양: { className: "record-credit-general", legendClass: "legend-general" },
  전공: { className: "record-credit-major", legendClass: "legend-major-course" },
  복수전공: { className: "record-credit-double-major", legendClass: "legend-double-major" },
  자유선택: { className: "record-credit-elective", legendClass: "legend-elective" },
  기타: { className: "record-credit-other", legendClass: "legend-other" },
};
const GRADE_ORDER = ["A+", "A0", "A", "B+", "B0", "B", "C+", "C0", "C", "D+", "D0", "D", "F", "P", "NP", "미입력"];

const elements = {
  loading: document.querySelector("#record-loading"),
  dashboard: document.querySelector("#record-dashboard"),
  filters: document.querySelector("#record-filters"),
  sort: document.querySelector("#record-sort"),
  search: document.querySelector("#filter-search"),
  semester: document.querySelector("#filter-semester"),
  graduationArea: document.querySelector("#filter-graduation-area"),
  detailCategory: document.querySelector("#filter-detail-category"),
  grade: document.querySelector("#filter-grade"),
  professor: document.querySelector("#filter-professor"),
  document: document.querySelector("#filter-document"),
  reset: document.querySelector("#filter-reset"),
  summary: document.querySelector("#filter-summary"),
  empty: document.querySelector("#record-empty"),
  tableWrap: document.querySelector("#record-table-wrap"),
  tableBody: document.querySelector("#record-table-body"),
  mobileList: document.querySelector("#record-mobile-list"),
  gpaChart: document.querySelector("#gpa-chart"),
  gpaCaption: document.querySelector("#gpa-chart-caption"),
  creditChart: document.querySelector("#credit-stack-chart"),
  creditLegend: document.querySelector("#credit-legend"),
  graduationChart: document.querySelector("#graduation-chart"),
  gradeChart: document.querySelector("#grade-chart"),
  overallGpa: document.querySelector("#kpi-overall-gpa"),
  overallContext: document.querySelector("#kpi-overall-context"),
  majorGpa: document.querySelector("#kpi-major-gpa"),
  majorContext: document.querySelector("#kpi-major-context"),
  credits: document.querySelector("#kpi-credits"),
  creditsContext: document.querySelector("#kpi-credits-context"),
  courses: document.querySelector("#kpi-courses"),
  coursesContext: document.querySelector("#kpi-courses-context"),
  sourceNote: document.querySelector("#record-source-note"),
};

const state = {
  records: [],
  semesters: [],
  semesterMetrics: {},
  officialSummary: {},
  dataQuality: {},
  updatedAt: "",
  graduationTargetCredits: 132,
  sortKey: "semesterOrder",
  sortDirection: "asc",
};

setupThemeToggle();
init();

async function init() {
  try {
    const [archive, academicRecords] = await Promise.all([
      fetchJson(COURSES_URL),
      fetchJson(ACADEMIC_RECORDS_URL, true),
    ]);

    state.officialSummary = academicRecords.summary || {};
    state.dataQuality = academicRecords.dataQuality || {};
    state.updatedAt = academicRecords.updatedAt || academicRecords.provenance?.verifiedAt || "";
    state.graduationTargetCredits = Number(
      academicRecords.graduationTargetCredits || state.officialSummary.requiredCredits
    ) || 132;
    state.semesterMetrics = academicRecords.semesterMetrics || academicRecords.semesters || {};
    state.records = buildRecords(archive, academicRecords);
    state.semesters = buildSemesterList(state.records);

    renderSourceNote();
    populateFilters();
    restoreExplorer();
    bindEvents();
    render();

    elements.loading.hidden = true;
    elements.dashboard.hidden = false;
    document.querySelector("#record-jump").hidden = false;
    if (location.hash === "#course-explorer-title") {
      document.querySelector("#course-explorer-title").scrollIntoView({ behavior: "instant" });
    }

    let chartWidth = window.innerWidth;
    let resizeTimer = null;
    window.addEventListener?.("resize", () => {
      if (chartWidth === window.innerWidth) return;
      chartWidth = window.innerWidth;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => renderCharts(getFilteredRecords()), 120);
    });
  } catch (error) {
    elements.loading.classList.add("is-error");
    elements.loading.textContent = `수강 기록을 불러오지 못했습니다. ${error.message}`;
  }
}

async function fetchJson(url, optional = false) {
  try {
    const response = await fetch(url, { cache: "no-store" });

    if (!response.ok) {
      if (optional && response.status === 404) {
        return {};
      }

      throw new Error(`${url.pathname.split("/").pop()} 응답 오류 (${response.status})`);
    }

    return await response.json();
  } catch (error) {
    if (optional) {
      return {};
    }

    throw error;
  }
}

function buildRecords(archive, academicRecords) {
  const overrideMap = buildCourseOverrideMap(academicRecords.courses);
  const codeOverrideMap = buildCourseOverrideMap(academicRecords.coursesByCode);
  const records = [];

  (archive.semesters || []).forEach((semester, semesterOrder) => {
    (semester.courses || []).forEach((course, courseOrder) => {
      const override = overrideMap.get(course.id) || codeOverrideMap.get(course.code) || {};
      const category = valueOrFallback(override.category, course.category, "미분류");
      const professor = normalizeProfessor(valueOrFallback(override.professor, course.professor, "미확인"));
      const grade = valueOrFallback(override.grade, course.grade, semester.status === "current" ? "미확정" : "미입력");
      const credits = Number(valueOrFallback(override.credits, course.credits, 0));
      const isMajor = typeof override.isMajor === "boolean"
        ? override.isMajor
        : (typeof course.isMajor === "boolean" ? course.isMajor : isMajorCategory(category));
      const hasDocument = typeof override.hasDocument === "boolean"
        ? override.hasDocument
        : (typeof course.hasDocument === "boolean" ? course.hasDocument : Boolean(
          course.documentStatus === "converted" ||
          course.html ||
          course.sourcePdf ||
          (Array.isArray(course.sourcePdfs) && course.sourcePdfs.length)
        ));

      records.push({
        ...course,
        ...override,
        id: course.id,
        title: valueOrFallback(override.title, course.title, "이름 없는 과목"),
        code: valueOrFallback(override.code, course.code, "미확인"),
        professor,
        credits,
        grade,
        score: valueOrFallback(override.score, course.score, null),
        category,
        creditType: normalizeCreditType(valueOrFallback(override.creditType, course.creditType, category, "기타")),
        graduationArea: valueOrFallback(
          override.graduationArea,
          override.graduationCategory,
          course.graduationArea,
          course.graduationCategory,
          category,
          "미분류"
        ),
        detailCategory: valueOrFallback(
          override.detailCategory,
          override.completionDetail,
          override.subcategory,
          course.detailCategory,
          course.completionDetail,
          course.subcategory,
          category,
          "미분류"
        ),
        isMajor,
        hasDocument,
        semesterId: valueOrFallback(override.semesterId, semester.id, `semester-${semesterOrder}`),
        semesterLabel: valueOrFallback(override.semesterLabel, semester.label, semester.schoolTerm, "학기 미확인"),
        semesterTerm: valueOrFallback(override.semesterTerm, override.term, semester.schoolTerm, semester.label, ""),
        semesterStatus: valueOrFallback(
          override.semesterStatus,
          override.courseStatus,
          semester.status,
          "completed"
        ),
        semesterOrder: Number.isFinite(Number(override.semesterOrder))
          ? Number(override.semesterOrder)
          : (semester.semesterOrder ?? semesterOrder),
        courseOrder,
      });
    });
  });

  return records;
}

function buildCourseOverrideMap(source) {
  const map = new Map();

  if (Array.isArray(source)) {
    source.forEach((entry) => {
      if (entry?.id) {
        map.set(entry.id, entry);
      }

      if (entry?.code && !map.has(entry.code)) {
        map.set(entry.code, entry);
      }
    });
    return map;
  }

  if (source && typeof source === "object") {
    Object.entries(source).forEach(([key, entry]) => {
      if (entry && typeof entry === "object") {
        map.set(key, entry);
      }
    });
  }

  return map;
}

function buildSemesterList(records) {
  const semesters = new Map();

  records.forEach((record) => {
    if (!semesters.has(record.semesterId)) {
      semesters.set(record.semesterId, {
        id: record.semesterId,
        label: record.semesterLabel,
        term: record.semesterTerm,
        order: record.semesterOrder,
      });
    }
  });

  return [...semesters.values()].sort((left, right) => left.order - right.order);
}

function populateFilters() {
  fillSelect(
    elements.semester,
    state.semesters.map((semester) => ({ value: semester.id, label: semester.label }))
  );
  fillSelect(elements.graduationArea, uniqueValues(state.records, "graduationArea"));
  fillSelect(elements.detailCategory, uniqueValues(state.records, "detailCategory"));
  fillSelect(
    elements.grade,
    uniqueValues(state.records, "grade").sort(sortGrades)
  );
  fillSelect(elements.professor, uniqueValues(state.records, "professor"));
  document.querySelectorAll("button[data-sort]").forEach((button) => {
    const key = button.dataset.sort;
    const label = button.firstChild.textContent.trim();
    fillSelect(elements.sort, [
      { value: key + ":asc", label: label + " 오름차순" },
      { value: key + ":desc", label: label + " 내림차순" },
    ]);
  });
}

function fillSelect(select, entries) {
  const normalizedEntries = entries.map((entry) => (
    typeof entry === "string" ? { value: entry, label: entry } : entry
  ));

  normalizedEntries.forEach(({ value, label }) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
  });
}

function uniqueValues(records, key) {
  return [...new Set(records.map((record) => record[key]).filter(Boolean))]
    .sort((left, right) => String(left).localeCompare(String(right), "ko"));
}

// Keep search terms and grades out of the URL and persistent storage.
function saveExplorer() {
  const fields = elements.filters.querySelectorAll("input, select");
  const filters = Object.fromEntries(Array.from(fields, (field) => [field.id, field.value]));
  const explorer = { filters, sort: elements.sort.value };
  history.replaceState({ ...history.state, explorer }, "");
}

function restoreExplorer() {
  const saved = history.state?.explorer;
  if (!saved) return;
  elements.filters.querySelectorAll("input, select").forEach((field) => {
    field.value = saved.filters[field.id] || "";
    if (field.selectedIndex === -1) field.selectedIndex = 0;
  });
  elements.sort.value = saved.sort;
  if (elements.sort.value) [state.sortKey, state.sortDirection] = elements.sort.value.split(":");
}

function applyFilters() {
  // A shorter chart above the form must not move the field being edited.
  const before = elements.filters.getBoundingClientRect().top;
  render();
  const shift = elements.filters.getBoundingClientRect().top - before;
  if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
}

function bindEvents() {
  elements.filters.addEventListener("submit", (event) => event.preventDefault());
  elements.search.addEventListener("input", applyFilters);
  elements.filters.addEventListener("change", (event) => {
    if (event.target.matches("select")) applyFilters();
  });
  elements.filters.addEventListener("reset", () => {
    window.setTimeout(applyFilters, 0);
  });
  elements.sort.addEventListener("change", () => {
    [state.sortKey, state.sortDirection] = elements.sort.value.split(":");
    renderResults(getFilteredRecords());
  });
  document.querySelector(".record-explorer").addEventListener("click", (event) => {
    if (event.target.closest('a[href^="./course.html"]')) saveExplorer();
  });

  document.querySelectorAll("button[data-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextKey = button.dataset.sort;

      if (state.sortKey === nextKey) {
        state.sortDirection = state.sortDirection === "asc" ? "desc" : "asc";
      } else {
        state.sortKey = nextKey;
        state.sortDirection = "asc";
      }

      renderResults(getFilteredRecords());
    });
  });
}

function renderCharts(filteredRecords) {
  renderGpaChart(filteredRecords);
  renderCreditStackChart(filteredRecords);
  const completed = filteredRecords.filter((record) => record.semesterStatus === "completed");
  renderGraduationChart(completed);
  renderGradeChart(completed);
}

function renderResults(filteredRecords) {
  const sortedRecords = sortRecords(filteredRecords);
  renderTable(sortedRecords);
  renderMobileList(sortedRecords);
  updateSortHeaders();
}

function render() {
  const filteredRecords = getFilteredRecords();
  renderKpis(filteredRecords);
  renderCharts(filteredRecords);
  renderResults(filteredRecords);

  elements.summary.textContent = `전체 ${state.records.length}과목 중 ${filteredRecords.length}과목 · 수강 ${formatCredits(sumCredits(filteredRecords))}학점`;
  elements.empty.hidden = filteredRecords.length > 0;
  elements.tableWrap.hidden = filteredRecords.length === 0;
  elements.mobileList.hidden = filteredRecords.length === 0;
}

function getFilteredRecords() {
  const query = normalizeSearch(elements.search.value);
  const semester = elements.semester.value;
  const graduationArea = elements.graduationArea.value;
  const detailCategory = elements.detailCategory.value;
  const grade = elements.grade.value;
  const professor = elements.professor.value;
  const documentFilter = elements.document.value;

  return state.records.filter((record) => {
    const searchable = normalizeSearch([
      record.title,
      record.code,
      record.professor,
      record.semesterLabel,
      record.graduationArea,
      record.detailCategory,
      record.campus,
      record.college,
      record.department,
      record.classTime,
    ].join(" "));

    return (!query || searchable.includes(query)) &&
      (!semester || record.semesterId === semester) &&
      (!graduationArea || record.graduationArea === graduationArea) &&
      (!detailCategory || record.detailCategory === detailCategory) &&
      (!grade || record.grade === grade) &&
      (!professor || record.professor === professor) &&
      (!documentFilter || (documentFilter === "yes") === record.hasDocument);
  });
}

function sortRecords(records) {
  const direction = state.sortDirection === "asc" ? 1 : -1;

  return records.slice().sort((left, right) => {
    let comparison;

    if (["semesterOrder", "credits"].includes(state.sortKey)) {
      comparison = Number(left[state.sortKey]) - Number(right[state.sortKey]);
    } else if (state.sortKey === "grade") {
      comparison = sortGrades(left.grade, right.grade);
    } else {
      comparison = String(left[state.sortKey] || "").localeCompare(
        String(right[state.sortKey] || ""),
        "ko",
        { numeric: true, sensitivity: "base" }
      );
    }

    if (comparison === 0) {
      comparison = left.semesterOrder - right.semesterOrder ||
        left.courseOrder - right.courseOrder ||
        left.title.localeCompare(right.title, "ko");
    }

    return comparison * direction;
  });
}

function updateSortHeaders() {
  elements.sort.value = state.sortKey + ":" + state.sortDirection;
  document.querySelectorAll("button[data-sort]").forEach((button) => {
    const header = button.closest("th");
    const icon = button.querySelector("span[aria-hidden]");
    const isCurrent = button.dataset.sort === state.sortKey;

    header.setAttribute(
      "aria-sort",
      isCurrent ? (state.sortDirection === "asc" ? "ascending" : "descending") : "none"
    );
    icon.textContent = isCurrent ? (state.sortDirection === "asc" ? "↑" : "↓") : "↕";
  });
}

function renderKpis(records) {
  const filtered = hasActiveFilters();
  const overallGpa = numericOrNull(
    filtered
      ? calculateGpa(records)
      : (state.officialSummary.overallGpa ?? calculateGpa(records))
  );
  const majorGpa = numericOrNull(
    filtered
      ? calculateGpa(records, true)
      : (state.officialSummary.majorGpa ?? calculateGpa(records, true))
  );
  const credits = sumCredits(records.filter((record) => record.semesterStatus === "completed"));
  const pending = sumCredits(records) - credits;
  const documents = records.filter((record) => record.hasDocument).length;
  const progress = state.graduationTargetCredits
    ? Math.round((credits / state.graduationTargetCredits) * 100)
    : 0;

  elements.overallGpa.textContent = formatGpa(overallGpa);
  elements.overallContext.textContent = filtered
    ? `${gradedCredits(records)}학점 반영 · 4.5 만점`
    : `포탈 확인 · ${gradedCredits(records)}학점 반영`;
  elements.majorGpa.textContent = formatGpa(majorGpa);
  elements.majorContext.textContent = filtered
    ? `${gradedCredits(records.filter((record) => record.isMajor))}학점 반영 · 4.5 만점`
    : `포탈 확인 · ${gradedCredits(records.filter((record) => record.isMajor))}학점 반영`;
  elements.credits.textContent = `${formatCredits(credits)} / ${formatCredits(state.graduationTargetCredits)}`;
  elements.creditsContext.textContent = `졸업 기준의 ${progress}%` +
    (pending ? ` · 성적 대기 ${formatCredits(pending)}학점 제외` : "");
  elements.courses.textContent = `${records.length}개`;
  const verifiedCourses = Number(state.officialSummary.portalVerifiedCourses || state.records.length);
  elements.coursesContext.textContent = filtered
    ? `학습 자료 ${documents}개 연결`
    : `포탈 ${verifiedCourses}/${state.records.length} 확인 · 자료 ${documents}개`;
}

function renderSourceNote() {
  if (!elements.sourceNote) {
    return;
  }

  const portalCount = Number(state.officialSummary.portalVerifiedCourses || state.dataQuality.portalRows || 0);
  const matchedCount = Number(state.officialSummary.timetableMatchedCourses || state.dataQuality.exactTimetableMatches || 0);
  const unlistedCount = Number(state.officialSummary.timetableUnlistedCourses || state.dataQuality.timetableUnlisted || 0);
  const date = state.updatedAt ? state.updatedAt.replaceAll("-", ".") : "최근";

  const pendingCount = state.records.filter((record) => record.semesterStatus === "current").length;
  elements.sourceNote.textContent = `${date} 기준 · 졸업 포탈 ${portalCount}과목 검증 · 강의시간표 ${matchedCount}과목 정확 매칭 · 시간표 미노출 ${unlistedCount}과목` +
    (pendingCount ? ` · 별도 등록 ${pendingCount}과목은 성적 대기 중` : "");
}

function renderGpaChart(records) {
  const series = buildSemesterSeries(records);
  const numericPoints = series.filter((semester) => semester.overallGpa !== null);

  if (!numericPoints.length) {
    elements.gpaChart.innerHTML = '<div class="record-chart-empty">평점을 계산할 수 있는 성적이 없습니다.</div>';
    elements.gpaCaption.textContent = "P/F 과목과 성적 미입력 과목은 평점 계산에서 제외됩니다.";
    return;
  }

  const width = getChartWidth(900, 270);
  const height = 300;
  const compact = width < 560;
  const margin = { top: 30, right: compact ? 20 : 40, bottom: compact ? 68 : 58, left: compact ? 40 : 50 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const x = (index) => margin.left + (series.length === 1 ? plotWidth / 2 : (plotWidth * index) / (series.length - 1));
  const y = (value) => margin.top + ((4.5 - value) / 4.5) * plotHeight;
  const ticks = [0, 1, 2, 3, 4, 4.5];
  const overallPoints = series
    .map((semester, index) => semester.overallGpa === null ? null : { ...semester, index, x: x(index), y: y(semester.overallGpa), value: semester.overallGpa })
    .filter(Boolean);
  const majorPoints = series
    .map((semester, index) => semester.majorGpa === null ? null : { ...semester, index, x: x(index), y: y(semester.majorGpa), value: semester.majorGpa })
    .filter(Boolean);
  const description = series.map((semester) => (
    `${semester.label}: 전체 ${formatGpa(semester.overallGpa)}, 전공 ${formatGpa(semester.majorGpa)}`
  )).join("; ");

  elements.gpaChart.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="gpa-chart-title gpa-chart-desc">
      <title id="gpa-chart-title">학기별 전체 평점과 전공 평점 선차트</title>
      <desc id="gpa-chart-desc">${escapeHtml(description)}</desc>
      ${ticks.map((tick) => `
        <line class="chart-grid-line" x1="${margin.left}" y1="${y(tick)}" x2="${width - margin.right}" y2="${y(tick)}"></line>
        <text class="chart-tick" x="${margin.left - 10}" y="${y(tick) + 4}" text-anchor="end">${tick.toFixed(tick === 4.5 ? 1 : 0)}</text>
      `).join("")}
      <line class="chart-axis-line" x1="${margin.left}" y1="${margin.top + plotHeight}" x2="${width - margin.right}" y2="${margin.top + plotHeight}"></line>
      ${series.map((semester, index) => `
        <text
          class="chart-tick"
          x="${x(index)}"
          y="${height - (compact ? 44 : 18)}"
          text-anchor="${compact ? "end" : "middle"}"
          ${compact ? `transform="rotate(-45 ${x(index)} ${height - 44})"` : ""}
        >${escapeHtml(compactSemesterLabel(semester))}</text>
      `).join("")}
      ${renderLineSeries(overallPoints, "record-series-overall", "전체 평점", -12)}
      ${renderLineSeries(majorPoints, "record-series-major", "전공 평점", 20)}
    </svg>
  `;

  const bestSemester = numericPoints.slice().sort((left, right) => right.overallGpa - left.overallGpa)[0];
  elements.gpaCaption.textContent = `P/F·미입력 과목 제외 · 최고 전체 평점 ${bestSemester.label} ${formatGpa(bestSemester.overallGpa)}`;
}

function renderLineSeries(points, className, label, labelOffset) {
  if (!points.length) {
    return "";
  }

  const path = points.map((point, index) => `${index ? "L" : "M"} ${round(point.x)} ${round(point.y)}`).join(" ");

  const pointShape = className.includes("major") ? "diamond" : "circle";

  return `
    <g class="${className}">
      ${points.length > 1 ? `<path class="chart-line" d="${path}"></path>` : ""}
      ${points.map((point) => `
        ${pointShape === "diamond" ? `
          <rect class="chart-point" x="${round(point.x - 4.5)}" y="${round(point.y - 4.5)}" width="9" height="9" transform="rotate(45 ${round(point.x)} ${round(point.y)})">
            <title>${escapeHtml(point.label)} ${label} ${formatGpa(point.value)}</title>
          </rect>
        ` : `
          <circle class="chart-point" cx="${round(point.x)}" cy="${round(point.y)}" r="5">
            <title>${escapeHtml(point.label)} ${label} ${formatGpa(point.value)}</title>
          </circle>
        `}
        <text class="chart-value" x="${round(point.x)}" y="${round(Math.max(14, Math.min(294, point.y + labelOffset)))}" text-anchor="middle">${formatGpa(point.value)}</text>
      `).join("")}
    </g>
  `;
}

function renderCreditStackChart(records) {
  const series = buildSemesterSeries(records);
  const categories = CREDIT_TYPES.filter((type) => (
    series.some((semester) => Number(semester.creditTypes[type]) > 0)
  ));

  elements.creditLegend.innerHTML = categories.map((category) => `
    <span><i class="${CREDIT_TYPE_META[category].legendClass}" aria-hidden="true"></i>${escapeHtml(category)}</span>
  `).join("");

  if (!series.length || !categories.length) {
    elements.creditChart.innerHTML = '<div class="record-chart-empty">표시할 학점 데이터가 없습니다.</div>';
    return;
  }

  const width = getChartWidth(900, 270);
  const rowHeight = 48;
  const height = Math.max(180, series.length * rowHeight + 58);
  const margin = { top: 24, right: width < 560 ? 38 : 48, bottom: 34, left: width < 560 ? 88 : 122 };
  const plotWidth = width - margin.left - margin.right;
  const maxCredits = Math.max(1, ...series.map((semester) => semester.credits));
  const roundedMax = Math.max(6, Math.ceil(maxCredits / 6) * 6);
  const scaleX = (value) => (value / roundedMax) * plotWidth;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => round(roundedMax * ratio));
  const description = series.map((semester) => (
    `${semester.label} ${formatCredits(semester.credits)}학점: ${categories.map((category) => `${category} ${formatCredits(semester.creditTypes[category] || 0)}학점`).join(", ")}`
  )).join("; ");

  elements.creditChart.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="credit-chart-title credit-chart-desc">
      <title id="credit-chart-title">학기별 이수구분 누적 막대차트</title>
      <desc id="credit-chart-desc">${escapeHtml(description)}</desc>
      ${ticks.map((tick) => `
        <line class="chart-grid-line" x1="${margin.left + scaleX(tick)}" y1="${margin.top}" x2="${margin.left + scaleX(tick)}" y2="${height - margin.bottom}"></line>
        <text class="chart-tick" x="${margin.left + scaleX(tick)}" y="${height - 10}" text-anchor="middle">${formatCredits(tick)}</text>
      `).join("")}
      ${series.map((semester, index) => renderCreditStackRow(semester, categories, index, rowHeight, margin, scaleX)).join("")}
    </svg>
  `;
}

function renderCreditStackRow(semester, categories, index, rowHeight, margin, scaleX) {
  const y = margin.top + index * rowHeight + 8;
  let offset = 0;
  const bars = categories.map((category) => {
    const credits = Number(semester.creditTypes[category] || 0);
    const x = margin.left + scaleX(offset);
    const width = scaleX(credits);
    offset += credits;

    if (!credits) {
      return "";
    }

    return `
      <rect class="chart-bar ${CREDIT_TYPE_META[category].className}" x="${round(x)}" y="${y}" width="${round(width)}" height="22" rx="5">
        <title>${escapeHtml(semester.label)} ${escapeHtml(category)} ${formatCredits(credits)}학점</title>
      </rect>
    `;
  }).join("");

  return `
    <text class="chart-label" x="${margin.left - 12}" y="${y + 15}" text-anchor="end">${escapeHtml(compactSemesterLabel(semester))}</text>
    ${bars}
    <text class="chart-value" x="${margin.left + scaleX(semester.credits) + 8}" y="${y + 15}">${formatCredits(semester.credits)}</text>
  `;
}

function renderGraduationChart(records) {
  const areas = [...groupSum(records, "graduationArea").entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "ko"));

  if (!areas.length) {
    elements.graduationChart.innerHTML = '<div class="record-chart-empty">표시할 졸업영역 데이터가 없습니다.</div>';
    return;
  }

  const width = getChartWidth(660, 260);
  const rowHeight = 39;
  const height = Math.max(230, areas.length * rowHeight + 24);
  const compact = width < 480;
  const margin = { top: 6, right: 42, bottom: 10, left: compact ? 116 : 154 };
  const plotWidth = width - margin.left - margin.right;
  const maxCredits = Math.max(...areas.map(([, credits]) => credits), 1);
  const description = areas.map(([area, credits]) => `${area} ${formatCredits(credits)}학점`).join("; ");

  elements.graduationChart.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="graduation-chart-title graduation-chart-desc">
      <title id="graduation-chart-title">졸업영역별 취득학점 막대차트</title>
      <desc id="graduation-chart-desc">${escapeHtml(description)}</desc>
      ${areas.map(([area, credits], index) => {
        const y = margin.top + index * rowHeight + 7;
        const barWidth = (credits / maxCredits) * plotWidth;
        const valueX = margin.left + barWidth + 8;
        const valueAnchor = valueX > width - 30 ? "end" : "start";
        const safeValueX = valueAnchor === "end" ? width - 5 : valueX;
        return `
          <text class="chart-label" x="${margin.left - 12}" y="${y + 15}" text-anchor="end">${escapeHtml(shorten(area, compact ? 13 : 18))}</text>
          <rect class="chart-bar-soft" x="${margin.left}" y="${y}" width="${plotWidth}" height="22" rx="6"></rect>
          <rect class="chart-bar record-series-overall" x="${margin.left}" y="${y}" width="${round(barWidth)}" height="22" rx="6">
            <title>${escapeHtml(area)} ${formatCredits(credits)}학점</title>
          </rect>
          <text class="chart-value" x="${round(safeValueX)}" y="${y + 15}" text-anchor="${valueAnchor}">${formatCredits(credits)}</text>
        `;
      }).join("")}
    </svg>
  `;
}

function renderGradeChart(records) {
  const graded = records.filter((record) => record.grade && record.grade !== "미입력");
  const counts = [...groupCount(graded, "grade").entries()].sort((left, right) => sortGrades(left[0], right[0]));

  if (!counts.length) {
    elements.gradeChart.innerHTML = '<div class="record-chart-empty">표시할 성적 데이터가 없습니다.</div>';
    return;
  }

  const maxCount = Math.max(...counts.map(([, count]) => count));
  const gradeData = counts.map(([grade, count]) => ({
    grade,
    count,
    credits: graded
      .filter((record) => record.grade === grade)
      .reduce((sum, record) => sum + record.credits, 0),
  }));

  elements.gradeChart.innerHTML = `
    <div class="grade-bars" role="img" aria-label="${escapeHtml(gradeData.map(({ grade, count, credits }) => `${grade} ${count}과목 ${formatCredits(credits)}학점`).join(", "))}">
      ${gradeData.map(({ grade, count, credits }) => {
        const percentage = Math.round((count / graded.length) * 100);
        const relativeWidth = Math.max(4, (count / maxCount) * 100);
        return `
          <div class="grade-bar-row">
            <strong>${escapeHtml(grade)}</strong>
            <span class="grade-bar-track" aria-hidden="true"><i style="--grade-width: ${round(relativeWidth)}%"></i></span>
            <span>${count}개 · ${formatCredits(credits)}학점 · ${percentage}%</span>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function renderTable(records) {
  elements.tableBody.innerHTML = records.map((record) => `
    <tr>
      <td>${escapeHtml(record.semesterLabel)}</td>
      <td><code>${escapeHtml(record.code)}</code></td>
      <td>
        <span class="record-course-name">
          <strong>${record.hasDocument ? `<a href="./course.html?id=${encodeURIComponent(record.id)}">${escapeHtml(record.title)}</a>` : escapeHtml(record.title)}</strong>
          <small>${escapeHtml(record.creditType)}</small>
        </span>
      </td>
      <td>${escapeHtml(record.professor)}</td>
      <td>${formatCredits(record.credits)}</td>
      <td><span class="record-badge">${escapeHtml(record.graduationArea)}</span></td>
      <td>${escapeHtml(record.detailCategory)}</td>
      <td><span class="record-grade">${escapeHtml(record.grade)}</span></td>
      <td>${record.isMajor ? '<span class="record-badge is-major">전공</span>' : '<span class="record-muted">—</span>'}</td>
      <td>${renderOffering(record)}</td>
      <td>${renderDocumentLink(record)}</td>
    </tr>
  `).join("");
}

function renderMobileList(records) {
  elements.mobileList.innerHTML = records.map((record) => `
    <details class="record-course-card">
      <summary>
        <span class="record-course-card-title">
          <strong>${escapeHtml(record.title)}</strong>
          <span>${escapeHtml(record.semesterLabel)} · <code>${escapeHtml(record.code)}</code></span>
          <span class="record-course-card-meta">
            <span class="record-badge">${formatCredits(record.credits)}학점</span>
            <span class="record-badge">${escapeHtml(record.grade)}</span>
            ${record.isMajor ? '<span class="record-badge is-major">전공</span>' : ""}
          </span>
        </span>
      </summary>
      <dl>
        <dt>교수</dt><dd>${escapeHtml(record.professor)}</dd>
        <dt>이수구분</dt><dd>${escapeHtml(record.creditType)}</dd>
        <dt>졸업영역</dt><dd>${escapeHtml(record.graduationArea)}</dd>
        <dt>세부이수</dt><dd>${escapeHtml(record.detailCategory)}</dd>
        <dt>캠퍼스</dt><dd>${escapeHtml(record.campus || "미확인")}</dd>
        <dt>개설학과</dt><dd>${escapeHtml(formatDepartment(record))}</dd>
        <dt>강의시간</dt><dd>${escapeHtml(formatClassTime(record.classTime))}</dd>
        <dt>데이터 확인</dt><dd>${renderVerification(record)}</dd>
        <dt>학습 자료</dt><dd>${renderDocumentLink(record)}</dd>
      </dl>
    </details>
  `).join("");
}

function renderOffering(record) {
  return `
    <span class="record-offering">
      <strong>${escapeHtml(record.campus || "미확인")}</strong>
      <span>${escapeHtml(formatDepartment(record))}</span>
      <small>${escapeHtml(formatClassTime(record.classTime))}</small>
      ${renderVerification(record)}
    </span>
  `;
}

function formatDepartment(record) {
  const parts = [record.college, record.department]
    .filter((value) => value && value !== "대학(전체)" && value !== "교양");

  if (parts.length) {
    return [...new Set(parts)].join(" · ");
  }

  return record.department || (record.timetableVerified ? "교양" : "시간표 미노출");
}

function formatClassTime(value) {
  const text = String(value || "시간 정보 없음");

  if (text === "시간표 미노출" || text === "시간 정보 없음") {
    return text;
  }

  return text
    .replace(/\s*00\s+000000/g, " · 강의실 미표기")
    .replace(/\s+/g, " ")
    .trim();
}

function renderVerification(record) {
  if (record.semesterStatus === "current") {
    return '<span class="record-verification">성적 대기</span>';
  }
  return record.timetableVerified
    ? '<span class="record-verification is-verified">시간표 확인</span>'
    : '<span class="record-verification">포탈만 확인</span>';
}

function renderDocumentLink(record) {
  if (!record.hasDocument) {
    return '<span class="record-muted">없음</span>';
  }

  return `<a class="record-document-link" href="./course.html?id=${encodeURIComponent(record.id)}" aria-label="${escapeHtml(record.title)} 자료 보기">자료 보기 <span aria-hidden="true">→</span></a>`;
}

function buildSemesterSeries(records) {
  const bySemester = new Map();

  records.forEach((record) => {
    if (!bySemester.has(record.semesterId)) {
      bySemester.set(record.semesterId, []);
    }
    bySemester.get(record.semesterId).push(record);
  });

  return state.semesters
    .filter((semester) => bySemester.has(semester.id))
    .map((semester) => {
      const semesterRecords = bySemester.get(semester.id);
      const metric = getSemesterMetric(semester);
      const completeSemesterRecordCount = state.records.filter((record) => record.semesterId === semester.id).length;
      const canUseOfficialMetric = semesterRecords.length === completeSemesterRecordCount;
      const creditTypes = Object.fromEntries(CREDIT_TYPES.map((type) => [type, 0]));

      semesterRecords.forEach((record) => {
        creditTypes[record.creditType] = (creditTypes[record.creditType] || 0) + record.credits;
      });

      return {
        ...semester,
        credits: sumCredits(semesterRecords),
        overallGpa: numericOrNull(
          canUseOfficialMetric
            ? (metric.gpa ?? metric.overallGpa ?? calculateGpa(semesterRecords))
            : calculateGpa(semesterRecords)
        ),
        majorGpa: numericOrNull(
          canUseOfficialMetric
            ? (metric.majorGpa ?? calculateGpa(semesterRecords, true))
            : calculateGpa(semesterRecords, true)
        ),
        creditTypes,
      };
    });
}

function getSemesterMetric(semester) {
  if (Array.isArray(state.semesterMetrics)) {
    return state.semesterMetrics.find((metric) => (
      metric.id === semester.id || metric.term === semester.term
    )) || {};
  }

  return state.semesterMetrics?.[semester.id] || state.semesterMetrics?.[semester.term] || {};
}

function calculateGpa(records, majorOnly = false) {
  const graded = records
    .filter((record) => !majorOnly || record.isMajor)
    .map((record) => ({ credits: record.credits, point: getGradePoint(record) }))
    .filter((entry) => Number.isFinite(entry.point) && entry.credits > 0);

  const credits = graded.reduce((sum, entry) => sum + entry.credits, 0);

  if (!credits) {
    return null;
  }

  return graded.reduce((sum, entry) => sum + entry.credits * entry.point, 0) / credits;
}

function getGradePoint(record) {
  if (record.semesterStatus !== "completed") return null;
  const numericScore = Number(record.score);

  if (record.score !== null && record.score !== "" && Number.isFinite(numericScore)) {
    return numericScore;
  }

  return Object.prototype.hasOwnProperty.call(GRADE_POINTS, record.grade)
    ? GRADE_POINTS[record.grade]
    : null;
}

function gradedCredits(records) {
  return formatCredits(records.reduce((sum, record) => (
    Number.isFinite(getGradePoint(record)) ? sum + record.credits : sum
  ), 0));
}

function sumCredits(records) {
  return records.reduce((sum, record) => sum + Number(record.credits || 0), 0);
}

function groupSum(records, key) {
  return records.reduce((groups, record) => {
    const label = record[key] || "미분류";
    groups.set(label, (groups.get(label) || 0) + record.credits);
    return groups;
  }, new Map());
}

function groupCount(records, key) {
  return records.reduce((groups, record) => {
    const label = record[key] || "미입력";
    groups.set(label, (groups.get(label) || 0) + 1);
    return groups;
  }, new Map());
}

function normalizeCreditType(value) {
  const category = String(value || "");

  if (/복수|복전/.test(category)) {
    return "복수전공";
  }
  if (/전공/.test(category)) {
    return "전공";
  }
  if (/교양/.test(category)) {
    return "교양";
  }
  if (/자유/.test(category)) {
    return "자유선택";
  }

  return "기타";
}

function isMajorCategory(category) {
  return /전공|복수|복전/.test(String(category || ""));
}

function normalizeProfessor(value) {
  if (Array.isArray(value)) {
    return value.filter(Boolean).join(", ") || "미확인";
  }

  return String(value || "미확인");
}

function compactSemesterLabel(semester) {
  const normalTerm = String(semester.term || "").match(/^(\d{4})-([12SW])$/);

  if (normalTerm) {
    return `${normalTerm[1].slice(2)}-${normalTerm[2]}`;
  }

  return shorten(semester.label, 9);
}

function formatGpa(value) {
  return Number.isFinite(value) ? value.toFixed(2) : "—";
}

function formatCredits(value) {
  const numeric = Number(value || 0);
  return Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(1).replace(/\.0$/, "");
}

function numericOrNull(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function normalizeSearch(value) {
  return String(value || "").trim().toLocaleLowerCase("ko").replace(/\s+/g, "");
}

function hasActiveFilters() {
  return Boolean(
    elements.search.value.trim() ||
    elements.semester.value ||
    elements.graduationArea.value ||
    elements.detailCategory.value ||
    elements.grade.value ||
    elements.professor.value ||
    elements.document.value
  );
}

function valueOrFallback(...values) {
  return values.find((value) => value !== null && value !== undefined && value !== "");
}

function sortGrades(left, right) {
  const leftIndex = GRADE_ORDER.indexOf(left);
  const rightIndex = GRADE_ORDER.indexOf(right);
  return (leftIndex === -1 ? 999 : leftIndex) - (rightIndex === -1 ? 999 : rightIndex) ||
    String(left).localeCompare(String(right), "ko");
}

function shorten(value, maxLength) {
  const text = String(value || "");
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

function round(value) {
  return Math.round(value * 10) / 10;
}

function getChartWidth(maxWidth, minWidth) {
  const viewportWidth = Number(window.innerWidth) || maxWidth;
  return Math.round(Math.min(maxWidth, Math.max(minWidth, viewportWidth - 52)));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function setupThemeToggle() {
  const button = document.querySelector("[data-theme-toggle]");
  const mediaQuery = window.matchMedia("(prefers-color-scheme: light)");

  updateThemeControl(button);

  button?.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = nextTheme;

    try {
      localStorage.setItem(THEME_KEY, nextTheme);
    } catch {
      // The selected theme still applies to the current page.
    }

    updateThemeControl(button);
  });

  mediaQuery.addEventListener("change", (event) => {
    let savedTheme = null;

    try {
      savedTheme = localStorage.getItem(THEME_KEY);
    } catch {
      // Follow the system theme when storage is unavailable.
    }

    if (!savedTheme) {
      document.documentElement.dataset.theme = event.matches ? "light" : "dark";
      updateThemeControl(button);
    }
  });
}

function updateThemeControl(button) {
  if (!button) {
    return;
  }

  const isLight = document.documentElement.dataset.theme === "light";
  const currentThemeLabel = isLight ? "라이트 모드" : "다크 모드";
  const nextThemeLabel = isLight ? "다크 모드" : "라이트 모드";

  button.setAttribute("aria-label", `${currentThemeLabel} 사용 중. ${nextThemeLabel}로 전환`);
  button.setAttribute("aria-pressed", String(isLight));
  button.setAttribute("title", `${nextThemeLabel}로 전환`);
  button.querySelector("[data-theme-label]").textContent = currentThemeLabel;
  button.querySelector("[data-theme-symbol]").textContent = isLight ? "☀" : "☾";
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    "content",
    isLight ? "#f3f4fb" : "#070912"
  );
}
