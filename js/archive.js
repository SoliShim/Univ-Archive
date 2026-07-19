const DATA_URL = new URL("../data/courses.json", import.meta.url);
const SEARCH_INDEX_URL = new URL("../data/search-index.json", import.meta.url);
const APP_NAME = "Soli's Archive";
const ASSET_VERSION = "20260716-emoji-fix";
const SIDEBAR_WIDTH_KEY = "solisArchiveSidebarWidth";
const TREE_STATE_KEY = "solisArchiveCollapsedTreeNodes.v2";
const SIDEBAR_VISIBILITY_KEY = "solisArchiveSidebarVisible";
const DOCUMENT_SEARCH_VISIBILITY_KEY = "solisArchiveDocumentSearchVisible";
const PAGE_VIEWFINDER_VISIBILITY_KEY = "solisArchivePageViewfinderVisible";
const THEME_KEY = "solisArchiveTheme";
const DEFAULT_COLLAPSED_TREE_NODE_KEYS = ["semester:y1-s1", "semester:y1-s2"];
const DEFAULT_SIDEBAR_WIDTH = 360;
const MIN_SIDEBAR_WIDTH = 250;
const MAX_SIDEBAR_WIDTH = 620;
const MAX_GLOBAL_SEARCH_RESULTS = 60;
const COURSE_EMOJIS = {
  "creative-communication": "💬",
  "cau-seminar-1": "🎓",
  "entrepreneurship-accounting": "💼",
  "basic-programming": "💻",
  "advanced-programming": "🧑‍💻",
  "art-technology-introduction": "🎨",
  "design-thinking-problem-solving": "💡",
  "concept-studio": "🧩",
  writing: "✍️",
  "object-oriented-programming": "🧱",
  act: "🎯",
  "communication-in-english": "🗣️",
  "cau-seminar-2": "🎓",
  "contents-mathematics": "🧮",
  "world-of-literature": "📚",
  "wellbeing-science-risk-society": "🌿",
  "visual-computing": "🖼️",
  "open-source-programming": "🐙",
  "korean-history": "🏛️",
  "industrial-security": "🛡️",
  "industrial-security-crime": "🚨",
  "business-management-security": "🏢",
  "computer-system-foundation": "🖥️",
  "information-security-theory": "🔐",
  "programming-language-theory": "🧬",
  programming: "⌨️",
  "human-behavior-psychology": "🧠",
  "future-society-software": "🚀",
  "privacy-use-protection": "🪪",
  "business-economics-data-analysis-software": "📊",
  "computer-network": "🌐",
  "algorithm-summary": "🧭",
  "basic-computer-programming": "💻",
  "technology-management-protection": "📈",
  "business-economics-software-programming": "💹",
  "industrial-security-investigation-forensics": "🕵️",
  "data-structure-summary": "🌳",
  "industrial-security-law": "⚖️",
  "plant-civilization": "🌱",
  "security-communication": "📡",
  "operating-system-security": "🛡️",
  "opensource-sw-python": "🐍",
  "operating-system": "⚙️",
  "artificial-intelligence": "🤖",
  "data-structure-english": "🌳",
  "computational-thinking-pre-admission": "🧩",
  "software-centered-world": "🌍",
  "history-culture-consumption": "🏺",
  "ai-and-law": "🤖",
  "practical-hanja": "🈶",
  "lithuanian-language-culture": "🇱🇹"
};

const treeRoot = document.querySelector("#archive-tree");
const appShell = document.querySelector(".app-shell");
const contentView = document.querySelector("#content-view");
const pageTitle = document.querySelector("#page-title");
const currentPath = document.querySelector("#current-path");
const summaryStrip = document.querySelector("#summary-strip");
const searchInput = document.querySelector("#archive-search");
const globalSearchInput = document.querySelector("#global-archive-search");
const searchResults = document.querySelector("#search-results");
const sidebarResizer = document.querySelector("#sidebar-resizer");
const sidebarVisibilityToggle = document.querySelector("#sidebar-visibility-toggle");
const textLayerObservers = [];
const embeddedCourseId = document.body?.dataset.courseId || null;
const searchPageMode = document.body?.dataset.searchMode || null;

let archive = null;
let selectedSemesterId = null;
let selectedCourseId = null;
let initialDocumentSearch = null;
let initialDocumentPage = null;
let documentPages = [];
let documentMatches = [];
let documentMatchIndex = -1;
let documentPageObserver = null;
let documentSearchTimer = null;
let collapsedTreeNodes = new Set();
let globalSearchIndexPromise = null;
let globalSearchIndex = [];
let nextHistoryAction = "replace";

applyStoredTheme();
init();

async function init() {
  try {
    const response = await fetch(DATA_URL, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`자료 목록을 불러오지 못했습니다. (${response.status})`);
    }

    archive = await response.json();
    const queryParams = new URLSearchParams(window.location.search);
    selectedCourseId = queryParams.get("course") || embeddedCourseId;
    selectedSemesterId = queryParams.get("semester");
    initialDocumentSearch = queryParams.get("docSearch");
    initialDocumentPage = Number(queryParams.get("page")) || null;
    collapsedTreeNodes = loadCollapsedTreeState();

    bindEvents();
    render();
  } catch (error) {
    contentView.innerHTML = `
      <section class="error-panel">
        <h2>아카이브를 열 수 없습니다.</h2>
        <p>${escapeHtml(error.message)}</p>
      </section>
    `;
  }
}

function bindEvents() {
  setupSidebarResizer();
  setupSidebarVisibility();
  setupSearchForms();
  setupExperienceControls();

  document.querySelector(".brand-mark")?.addEventListener("click", (event) => {
    event.preventDefault();
    selectHome();
  });

  currentPath?.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-breadcrumb]");

    if (!button) {
      return;
    }

    if (button.dataset.breadcrumb === "home") {
      selectHome();
    }

    if (button.dataset.breadcrumb === "semester") {
      selectSemester(button.dataset.semesterId);
    }
  });

  window.addEventListener("popstate", handleHistoryNavigation);

  treeRoot.addEventListener("click", (event) => {
    const toggleButton = event.target.closest("button[data-tree-toggle]");

    if (toggleButton) {
      toggleTreeNode(toggleButton.dataset.nodeType, toggleButton.dataset.id);
      return;
    }

    const button = event.target.closest("button[data-kind]");

    if (!button) {
      return;
    }

    if (button.dataset.kind === "semester") {
      selectSemester(button.dataset.id);
    }

    if (button.dataset.kind === "course") {
      selectCourse(button.dataset.id);
    }
  });

  contentView.addEventListener("click", (event) => {
    const globalResultButton = event.target.closest("button[data-global-course-id]");

    if (globalResultButton) {
      selectCourse(
        globalResultButton.dataset.globalCourseId,
        globalResultButton.dataset.query || "",
        Number(globalResultButton.dataset.pageNumber) || null
      );
      return;
    }

    const semesterButton = event.target.closest("button[data-semester-id]");

    if (semesterButton) {
      selectSemester(semesterButton.dataset.semesterId);
      return;
    }

    const button = event.target.closest("button[data-course-id]");

    if (button) {
      selectCourse(button.dataset.courseId);
      return;
    }

    const pageButton = event.target.closest("button[data-doc-page]");

    if (pageButton) {
      scrollDocumentPageIntoView(Number(pageButton.dataset.docPage));
      return;
    }

    const viewToggleButton = event.target.closest("button[data-doc-view-toggle]");

    if (viewToggleButton) {
      toggleDocumentViewPanel(viewToggleButton.dataset.docViewToggle);
      return;
    }

    const docButton = event.target.closest("button[data-doc-action]");

    if (!docButton) {
      return;
    }

    if (docButton.dataset.docAction === "prev") {
      moveDocumentMatch(-1);
    }

    if (docButton.dataset.docAction === "next") {
      moveDocumentMatch(1);
    }

    if (docButton.dataset.docAction === "clear") {
      clearDocumentSearch();
    }
  });

  contentView.addEventListener("input", (event) => {
    if (event.target.matches("#document-search-input")) {
      scheduleDocumentSearch(event.target.value);
    }
  });

  contentView.addEventListener("keydown", (event) => {
    if (!event.target.matches("#document-search-input")) {
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      clearTimeout(documentSearchTimer);
      handleDocumentSearch(event.target.value, false);

      if (documentMatches.length > 0) {
        documentMatchIndex = event.shiftKey ? documentMatches.length - 1 : 0;
        revealDocumentMatch(documentMatchIndex);
        updateDocumentSearchUi();
      }
    }

    if (event.key === "Escape") {
      clearDocumentSearch();
    }
  });
}

function render() {
  decorateCourses();
  expandSelectedTreePath(false);
  renderSummary();
  renderTree();

  if (searchPageMode === "course") {
    renderCourseSearchPage(getCurrentSearchQuery());
    return;
  }

  if (searchPageMode === "global") {
    renderGlobalSearchPage(getCurrentSearchQuery());
    return;
  }

  const selectedCourse = findCourse(selectedCourseId);

  if (selectedCourse) {
    renderCourse(selectedCourse);
    return;
  }

  const selectedSemester = findSemester(selectedSemesterId);

  if (selectedSemester) {
    renderSemester(selectedSemester);
    return;
  }

  renderHome();
}

function decorateCourses() {
  archive.semesters.forEach((semester) => {
    semester.courses.forEach((course) => {
      course.semesterId = semester.id;
      course.semesterLabel = semester.label;
      course.yearGroup = semester.yearGroup;
      course.schoolTerm = semester.schoolTerm;
      course.semesterStatus = semester.status;
      course.documentStatus = course.documentStatus || "empty";
      course.folderPath =
        `archive/${toFolderSlug(semester.yearGroup)}/${toFolderSlug(semester.label)}/${course.id}/index.html`;
    });
  });
}

function renderSummary() {
  const courses = getAllCourses();
  const totalCredits = courses.reduce((sum, course) => sum + Number(course.credits || 0), 0);
  const convertedCount = courses.filter((course) => course.documentStatus === "converted").length;
  const currentCount = courses.filter((course) => course.semesterStatus === "current").length;

  summaryStrip.innerHTML = `
    ${renderMetric("과목", courses.length)}
    ${renderMetric("학점", formatCredits(totalCredits))}
    ${renderMetric("HTML 문서", `${convertedCount}/${courses.length}`)}
    ${renderMetric("수강중", currentCount)}
  `;
}

function renderMetric(label, value) {
  return `
    <div class="summary-metric">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(String(value))}</strong>
    </div>
  `;
}

function renderTree() {
  const focusedTreeButton = document.activeElement?.closest?.(
    "button[data-kind], button[data-tree-toggle]"
  );
  const focusState = focusedTreeButton ? { ...focusedTreeButton.dataset } : null;
  const groups = groupSemestersByYear();

  treeRoot.innerHTML = groups
    .map(([yearGroup, semesters]) => {
      const groupOpen = isTreeNodeOpen("year", yearGroup);
      const branchId = getTreePanelId("year", yearGroup);
      const toggleLabel = `${yearGroup} ${groupOpen ? "접기" : "펼치기"}`;

      return `
      <section class="tree-group" aria-label="${escapeHtml(yearGroup)}">
        <button
          class="tree-group-toggle"
          type="button"
          data-tree-toggle="true"
          data-node-type="year"
          data-id="${escapeHtml(yearGroup)}"
          aria-expanded="${String(groupOpen)}"
          aria-controls="${escapeHtml(branchId)}"
          aria-label="${escapeHtml(toggleLabel)}"
        >
          <span class="tree-chevron" aria-hidden="true"></span>
          <span class="folder-icon" aria-hidden="true"></span>
          <span>${escapeHtml(yearGroup)}</span>
        </button>
        <div id="${escapeHtml(branchId)}" class="tree-branch" ${groupOpen ? "" : "hidden"}>
          ${semesters.map(renderSemesterNode).join("")}
        </div>
      </section>
    `;
    })
    .join("");

  if (focusState) {
    const nextFocusedButton = [...treeRoot.querySelectorAll("button")].find((button) =>
      Object.entries(focusState).every(([key, value]) => button.dataset[key] === value)
    );
    nextFocusedButton?.focus({ preventScroll: true });
  }
}

function renderSemesterNode(semester) {
  const active = selectedSemesterId === semester.id && !selectedCourseId ? " is-active" : "";
  const status = semester.status === "current" ? `<span class="node-state">수강중</span>` : "";
  const semesterOpen = isTreeNodeOpen("semester", semester.id);
  const leavesId = getTreePanelId("semester", semester.id);
  const toggleLabel = `${semester.label} ${semesterOpen ? "접기" : "펼치기"}`;

  return `
    <section class="tree-semester" aria-label="${escapeHtml(semester.label)}">
      <div class="tree-row">
        <button
          class="tree-toggle"
          type="button"
          data-tree-toggle="true"
          data-node-type="semester"
          data-id="${escapeHtml(semester.id)}"
          aria-expanded="${String(semesterOpen)}"
          aria-controls="${escapeHtml(leavesId)}"
          aria-label="${escapeHtml(toggleLabel)}"
        >
          <span class="tree-chevron" aria-hidden="true"></span>
        </button>
        <button class="tree-node semester-node${active}" type="button" data-kind="semester" data-id="${semester.id}">
          <span class="folder-icon" aria-hidden="true"></span>
          <span>${escapeHtml(semester.label)}</span>
          ${status}
        </button>
      </div>
      <div id="${escapeHtml(leavesId)}" class="tree-leaves" ${semesterOpen ? "" : "hidden"}>
        ${semester.courses.map(renderCourseNode).join("")}
      </div>
    </section>
  `;
}

function renderCourseNode(course) {
  const active = selectedCourseId === course.id ? " is-active" : "";
  const statusClass = course.documentStatus === "converted" ? " is-ready" : "";

  return `
    <button class="tree-node course-node${active}${statusClass}" type="button" data-kind="course" data-id="${course.id}">
      <span class="course-emoji" aria-hidden="true">${escapeHtml(getCourseEmoji(course))}</span>
      <span>${escapeHtml(course.title)}</span>
    </button>
  `;
}

function getTreeNodeKey(type, id) {
  return `${type}:${id}`;
}

function getTreePanelId(type, id) {
  return `tree-panel-${type}-${toFolderSlug(id)}`;
}

function isTreeNodeOpen(type, id) {
  return !collapsedTreeNodes.has(getTreeNodeKey(type, id));
}

function toggleTreeNode(type, id) {
  const key = getTreeNodeKey(type, id);

  if (collapsedTreeNodes.has(key)) {
    collapsedTreeNodes.delete(key);
  } else {
    collapsedTreeNodes.add(key);
  }

  saveCollapsedTreeState();
  renderTree();
}

function loadCollapsedTreeState() {
  try {
    const savedRawState = localStorage.getItem(TREE_STATE_KEY);

    if (!savedRawState) {
      return new Set(DEFAULT_COLLAPSED_TREE_NODE_KEYS);
    }

    const savedState = JSON.parse(savedRawState);
    return new Set(Array.isArray(savedState) ? savedState : []);
  } catch {
    return new Set(DEFAULT_COLLAPSED_TREE_NODE_KEYS);
  }
}

function saveCollapsedTreeState() {
  localStorage.setItem(TREE_STATE_KEY, JSON.stringify([...collapsedTreeNodes]));
}

function expandTreeNode(type, id, persist = true) {
  collapsedTreeNodes.delete(getTreeNodeKey(type, id));

  if (persist) {
    saveCollapsedTreeState();
  }
}

function expandSemesterPath(semesterId, persist = true) {
  const semester = findSemester(semesterId);

  if (!semester) {
    return;
  }

  expandTreeNode("year", semester.yearGroup, false);
  expandTreeNode("semester", semester.id, false);

  if (persist) {
    saveCollapsedTreeState();
  }
}

function expandSelectedTreePath(persist = true) {
  if (selectedCourseId) {
    const course = findCourse(selectedCourseId);
    expandSemesterPath(course?.semesterId, persist);
    return;
  }

  if (selectedSemesterId) {
    expandSemesterPath(selectedSemesterId, persist);
  }
}

function renderHome() {
  resetDocumentState();
  selectedCourseId = null;
  selectedSemesterId = null;
  syncQuery({});

  const courses = getAllCourses();
  const completedCourses = courses.filter((course) => course.semesterStatus === "completed");
  const convertedCourses = courses.filter((course) => course.documentStatus === "converted");
  const categoryEntries = getCategoryEntries(courses);
  const yearGroups = groupSemestersByYear();
  const currentSemester = archive.semesters.find((semester) => semester.status === "current");
  const archivePeriod = getArchiveYearRange();

  renderBreadcrumb([{ label: APP_NAME }, { label: "Home" }]);
  renderPageTitle(APP_NAME);
  document.title = APP_NAME;

  contentView.innerHTML = `
    <section class="home-overview" aria-label="전체 학습 아카이브 요약">
      <div class="home-hero">
        <div class="home-hero-copy">
          <div class="hero-signal-row">
            <span class="hero-signal"><i aria-hidden="true"></i> KNOWLEDGE SYSTEM ONLINE</span>
            <span class="hero-period">${escapeHtml(archivePeriod)}</span>
          </div>
          <p class="section-label">Soli's Learning Operating System</p>
          <h2>배움의 궤적을<br><span>한 곳에서.</span></h2>
          <p>
            흩어진 수강 기록과 학습 문서를 하나의 지식 그래프로 연결했습니다.
            학기에서 과목으로, 과목에서 원문으로 가장 짧은 경로를 제공합니다.
          </p>
          <div class="hero-actions">
            ${currentSemester ? `
              <button class="primary-action" type="button" data-semester-id="${escapeHtml(currentSemester.id)}">
                <span>${escapeHtml(currentSemester.label)} 열기</span>
                <span aria-hidden="true">↗</span>
              </button>
            ` : ""}
            <a class="secondary-action" href="./academic-record.html">
              <span>전체 수강 기록</span>
              <span aria-hidden="true">↗</span>
            </a>
            <a class="secondary-action" href="./global-search.html">
              <span>모든 문서 검색</span>
              <kbd>⌘ K</kbd>
            </a>
          </div>
        </div>
        <div class="home-scoreboard" aria-label="전체 아카이브 현황">
          ${renderStat("등록 과목", `${courses.length}개`)}
          ${renderStat("완료 과목", `${completedCourses.length}개`)}
          ${renderStat("HTML 문서", `${convertedCourses.length}개`)}
        </div>
      </div>

      ${currentSemester ? `
        <section class="current-orbit" aria-labelledby="current-orbit-title">
          <div class="current-orbit-copy">
            <p class="section-label">Current Orbit</p>
            <h3 id="current-orbit-title">지금 배우는 중</h3>
            <p>${escapeHtml(getSemesterFocus(currentSemester.id))}</p>
            <div class="current-orbit-metrics" aria-label="현재 학기 요약">
              <span>${currentSemester.courses.length} 과목</span>
              <span>${formatCredits(currentSemester.courses.reduce((sum, course) => sum + Number(course.credits || 0), 0))} 학점</span>
              <span>${currentSemester.courses.every((course) => course.documentStatus === "converted") ? "모든 문서 검색 가능" : "문서 업데이트 중"}</span>
            </div>
          </div>
          <div class="current-course-list" aria-label="현재 수강 과목">
            ${currentSemester.courses.map((course) => `
              <button type="button" data-course-id="${escapeHtml(course.id)}">
                <span class="course-emoji" aria-hidden="true">${getCourseEmoji(course)}</span>
                <span>${escapeHtml(course.title)}</span>
                <span aria-hidden="true">→</span>
              </button>
            `).join("")}
          </div>
        </section>
      ` : ""}

      <section class="home-section" aria-labelledby="home-learning-map">
        <div class="section-head">
          <div>
            <p class="section-label">Semester Map</p>
            <h3 id="home-learning-map">학기별로 배운 내용</h3>
          </div>
        </div>
        <div class="semester-map">
          ${yearGroups.map(([yearGroup, semesters]) => `
            <section class="year-lane" aria-label="${escapeHtml(yearGroup)}">
              <h4>${escapeHtml(yearGroup)}</h4>
              <div class="semester-card-grid">
                ${semesters.map(renderHomeSemesterCard).join("")}
              </div>
            </section>
          `).join("")}
        </div>
      </section>

      <section class="home-section" aria-labelledby="home-category-map">
        <div class="section-head">
          <div>
            <p class="section-label">Knowledge Areas</p>
            <h3 id="home-category-map">학습 영역 분포</h3>
          </div>
        </div>
        <div class="category-map">
          ${categoryEntries.map(([category, count]) => `
            <div
              class="category-tile"
              style="--category-share: ${Math.round((count / courses.length) * 100)}%"
              aria-label="${escapeHtml(category)} ${count}개 과목, 전체의 ${Math.round((count / courses.length) * 100)}퍼센트"
            >
              <div>
                <span>${escapeHtml(category)}</span>
                <strong>${count}</strong>
              </div>
              <span class="category-track" aria-hidden="true"><i></i></span>
            </div>
          `).join("")}
        </div>
      </section>
    </section>
  `;
}

function setupSidebarResizer() {
  if (!sidebarResizer) {
    return;
  }

  const savedWidth = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
  setSidebarWidth(Number.isFinite(savedWidth) ? savedWidth : DEFAULT_SIDEBAR_WIDTH, false);

  let startX = 0;
  let startWidth = 0;

  const handlePointerMove = (event) => {
    const nextWidth = startWidth + event.clientX - startX;
    setSidebarWidth(nextWidth);
  };

  const stopResize = () => {
    document.body.classList.remove("is-resizing-sidebar");
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", stopResize);
  };

  sidebarResizer.addEventListener("pointerdown", (event) => {
    startX = event.clientX;
    startWidth = getCurrentSidebarWidth();
    document.body.classList.add("is-resizing-sidebar");
    sidebarResizer.setPointerCapture?.(event.pointerId);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResize, { once: true });
  });

  sidebarResizer.addEventListener("dblclick", () => {
    setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
  });

  sidebarResizer.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      setSidebarWidth(getCurrentSidebarWidth() + (event.key === "ArrowRight" ? 24 : -24));
    }

    if (event.key === "Home") {
      event.preventDefault();
      setSidebarWidth(MIN_SIDEBAR_WIDTH);
    }

    if (event.key === "End") {
      event.preventDefault();
      setSidebarWidth(getMaxSidebarWidth());
    }
  });
}

function setupSidebarVisibility() {
  if (!sidebarVisibilityToggle || !appShell) {
    return;
  }

  if (!document.querySelector(".sidebar-backdrop")) {
    document.body.insertAdjacentHTML(
      "beforeend",
      '<button class="sidebar-backdrop" type="button" aria-label="탐색 패널 닫기" hidden></button>'
    );
  }

  const desktopMedia = window.matchMedia("(min-width: 1081px)");
  const backdrop = document.querySelector(".sidebar-backdrop");
  const savedValue = localStorage.getItem(SIDEBAR_VISIBILITY_KEY);
  setSidebarVisible(desktopMedia.matches ? savedValue !== "hidden" : false, false);

  sidebarVisibilityToggle.addEventListener("click", () => {
    setSidebarVisible(appShell.classList.contains("is-sidebar-hidden"));
  });

  backdrop?.addEventListener("click", () => {
    setSidebarVisible(false, false);
    sidebarVisibilityToggle.focus({ preventScroll: true });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || desktopMedia.matches || appShell.classList.contains("is-sidebar-hidden")) {
      return;
    }

    event.preventDefault();
    setSidebarVisible(false, false);
    sidebarVisibilityToggle.focus({ preventScroll: true });
  });

  desktopMedia.addEventListener("change", (event) => {
    const desktopPreference = localStorage.getItem(SIDEBAR_VISIBILITY_KEY);
    setSidebarVisible(event.matches ? desktopPreference !== "hidden" : false, false);
  });
}

function setupSearchForms() {
  document.querySelectorAll("[data-search-form]").forEach((form) => {
    const input = form.querySelector('input[name="q"]');

    if (searchPageMode === form.dataset.searchForm && input) {
      input.value = getCurrentSearchQuery();
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      navigateToSearchPage(form, input?.value || "");
    });
  });
}

function applyStoredTheme() {
  let savedTheme = null;

  try {
    savedTheme = localStorage.getItem(THEME_KEY);
  } catch {
    // Continue with the system preference when storage is unavailable.
  }

  const systemTheme = window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  document.documentElement.dataset.theme = savedTheme === "light" || savedTheme === "dark"
    ? savedTheme
    : systemTheme;
}

function setupExperienceControls() {
  const heading = document.querySelector(".topbar > div:first-child");

  if (!heading) {
    return;
  }

  if (!document.querySelector(".skip-link")) {
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<a class="skip-link" href="#content-view">본문으로 건너뛰기</a>'
    );
    contentView.tabIndex = -1;
    document.querySelector(".skip-link")?.addEventListener("click", () => {
      window.setTimeout(() => contentView.focus({ preventScroll: true }), 0);
    });
  }

  if (!document.querySelector("[data-theme-toggle]")) {
    document.body.insertAdjacentHTML("afterbegin", `
      <button class="theme-switcher" type="button" data-theme-toggle aria-pressed="false">
        <span class="theme-switcher-symbol" data-theme-symbol aria-hidden="true">☾</span>
        <span class="theme-switcher-copy">
          <span>THEME</span>
          <strong data-theme-label>다크 모드</strong>
        </span>
        <span class="theme-switcher-track" aria-hidden="true">
          <span class="theme-switcher-thumb"></span>
        </span>
      </button>
    `);
  }

  if (!heading.querySelector(".experience-tools")) {
    heading.insertAdjacentHTML("beforeend", `
      <div class="experience-tools" aria-label="빠른 도구">
        <button class="utility-button" type="button" data-focus-search>
          <span class="shortcut-key" aria-hidden="true">⌘ K</span>
          <span>통합검색</span>
        </button>
        <a class="utility-button" href="${escapeHtml(resolveArchiveUrl("project-guide/index.html"))}">
          <span>프로젝트 가이드</span>
          <span aria-hidden="true">↗</span>
        </a>
      </div>
    `);
  }

  const themeButton = document.querySelector("[data-theme-toggle]");
  const searchButton = heading.querySelector("[data-focus-search]");

  updateThemeControl(themeButton);

  themeButton?.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = nextTheme;

    try {
      localStorage.setItem(THEME_KEY, nextTheme);
    } catch {
      // The selected theme still applies for this session.
    }

    updateThemeControl(themeButton);
  });

  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", (event) => {
    let hasSavedTheme = false;

    try {
      hasSavedTheme = Boolean(localStorage.getItem(THEME_KEY));
    } catch {
      // Follow the system theme when storage is unavailable.
    }

    if (!hasSavedTheme) {
      document.documentElement.dataset.theme = event.matches ? "light" : "dark";
      updateThemeControl(themeButton);
    }
  });

  searchButton?.addEventListener("click", focusGlobalSearch);

  document.addEventListener("keydown", (event) => {
    const isEditable = event.target instanceof HTMLElement &&
      event.target.matches("input, textarea, select, [contenteditable='true']");
    const isCommandSearch = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
    const isSlashSearch = event.key === "/" && !isEditable;

    if (!isCommandSearch && !isSlashSearch) {
      return;
    }

    event.preventDefault();
    focusGlobalSearch();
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

function focusGlobalSearch() {
  setSidebarVisible(true, false);
  window.setTimeout(() => {
    globalSearchInput?.focus();
    globalSearchInput?.select();
  }, 180);
}

function navigateToSearchPage(form, rawQuery) {
  const url = new URL(form.getAttribute("action") || "./course-search.html", window.location.href);
  const query = rawQuery.trim();

  if (query) {
    url.searchParams.set("q", query);
  } else {
    url.searchParams.delete("q");
  }

  window.location.assign(url.href);
}

function getCurrentSearchQuery() {
  return new URLSearchParams(window.location.search).get("q") || "";
}

function setSidebarVisible(isVisible, persist = true) {
  if (!sidebarVisibilityToggle || !appShell) {
    return;
  }

  const sidebar = document.querySelector("#archive-sidebar");
  const workspace = document.querySelector(".workspace");
  const backdrop = document.querySelector(".sidebar-backdrop");
  const isCompact = window.matchMedia("(max-width: 1080px)").matches;

  appShell.classList.toggle("is-sidebar-hidden", !isVisible);
  if (sidebar) {
    sidebar.inert = !isVisible;
    sidebar.setAttribute("aria-hidden", String(!isVisible));
  }
  if (workspace) {
    workspace.inert = isCompact && isVisible;
    workspace.setAttribute("aria-hidden", String(isCompact && isVisible));
  }
  if (backdrop) {
    backdrop.hidden = !isCompact || !isVisible;
  }
  sidebarVisibilityToggle.setAttribute("aria-expanded", String(isVisible));
  sidebarVisibilityToggle.setAttribute("aria-label", isVisible ? "트리 숨기기" : "트리 펼치기");
  sidebarVisibilityToggle.title = isVisible ? "트리 숨기기" : "트리 펼치기";
  sidebarVisibilityToggle.querySelector("span").textContent = isVisible ? "<" : ">";

  if (persist && !isCompact) {
    localStorage.setItem(SIDEBAR_VISIBILITY_KEY, isVisible ? "visible" : "hidden");
  }
}

function getCurrentSidebarWidth() {
  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sidebar-width")) ||
    DEFAULT_SIDEBAR_WIDTH;
}

function getMaxSidebarWidth() {
  return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, window.innerWidth - 520));
}

function setSidebarWidth(width, persist = true) {
  const nextWidth = Math.round(Math.min(getMaxSidebarWidth(), Math.max(MIN_SIDEBAR_WIDTH, width)));
  document.documentElement.style.setProperty("--sidebar-width", `${nextWidth}px`);
  sidebarResizer?.setAttribute("aria-valuenow", String(nextWidth));
  sidebarResizer?.setAttribute("aria-valuemax", String(Math.round(getMaxSidebarWidth())));

  if (persist) {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(nextWidth));
  }
}

function renderHomeSemesterCard(semester) {
  const credits = semester.courses.reduce((sum, course) => sum + Number(course.credits || 0), 0);
  const converted = semester.courses.filter((course) => course.documentStatus === "converted").length;
  const categories = getCategoryEntries(semester.courses).slice(0, 4);
  const focus = getSemesterFocus(semester.id);
  const featuredCourses = semester.courses.slice(0, 7);
  const hiddenCourseCount = Math.max(0, semester.courses.length - featuredCourses.length);

  return `
    <article class="semester-card">
      <button class="semester-card-main" type="button" data-semester-id="${semester.id}">
        <span class="semester-card-term">${escapeHtml(semester.schoolTerm)}</span>
        <strong>${escapeHtml(semester.label)}</strong>
        <span class="semester-card-focus">${escapeHtml(focus)}</span>
      </button>
      <div class="semester-card-meta">
        <span>${semester.courses.length}과목</span>
        <span>${formatCredits(credits)}학점</span>
        <span>문서 ${converted}/${semester.courses.length}</span>
      </div>
      <div class="category-pills">
        ${categories.map(([category, count]) => `
          <span>${escapeHtml(category)} ${count}</span>
        `).join("")}
      </div>
      <div class="course-chip-list">
        ${featuredCourses.map((course) => `
          <button type="button" data-course-id="${course.id}">
            ${escapeHtml(getCourseDisplayTitle(course))}
          </button>
        `).join("")}
        ${hiddenCourseCount ? `
          <button class="is-more" type="button" data-semester-id="${semester.id}">
            + ${hiddenCourseCount}개 전체 보기
          </button>
        ` : ""}
      </div>
    </article>
  `;
}

function getCategoryEntries(courses) {
  const counts = new Map();

  courses.forEach((course) => {
    const category = normalizeCategory(course.category);
    counts.set(category, (counts.get(category) || 0) + 1);
  });

  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
}

function normalizeCategory(category) {
  if (category === "복전") {
    return "복수전공";
  }

  return category || "미분류";
}

function getArchiveYearRange() {
  const years = archive.semesters
    .flatMap((semester) => String(semester.schoolTerm || "").match(/\d{4}/g) || [])
    .map(Number)
    .filter(Number.isFinite);

  if (years.length === 0) {
    return "LEARNING ARCHIVE";
  }

  return `${Math.min(...years)}—${Math.max(...years)}`;
}

function getSemesterFocus(id) {
  const focusBySemester = {
    "y1-s1": "프로그래밍 입문, 창의적 문제 해결, 콘텐츠/예술공학 기초",
    "y1-s2": "객체지향, 오픈소스, 수학/문학/영어 기반 교양 확장",
    "y2-s1": "산업보안 기초, 보안 범죄, 정보보안론, 컴퓨터 시스템 기초",
    "y2-s2": "프로그래밍 언어, 네트워크, 개인정보 보호, 데이터 분석",
    "y3-s1": "알고리즘과 자료구조, 산업보안법, 기술경영, 보안 포렌식",
    "y3-s2": "운영체제, 인공지능, Python/Open Source, 보안 커뮤니케이션",
    seasonal: "입학 전 SW 사고, AI와 법, 언어/문화/교양 보강"
  };

  return focusBySemester[id] || "수강 과목 기반 학습 기록";
}

function getCourseEmoji(course) {
  return COURSE_EMOJIS[course.id] || "📘";
}

function getCourseDisplayTitle(course) {
  return `${getCourseEmoji(course)} ${course.title}`;
}

function renderPageTitle(title, emoji = null) {
  pageTitle.classList.toggle("is-course-title", Boolean(emoji));

  if (!emoji) {
    pageTitle.textContent = title;
    return;
  }

  pageTitle.innerHTML = `
    <span class="course-title-emoji" aria-hidden="true">${escapeHtml(emoji)}</span>
    <span class="course-title-text">${escapeHtml(title)}</span>
  `;
}

function isEmbeddedCoursePage() {
  return Boolean(embeddedCourseId);
}

function getAppRootPrefix() {
  return document.body?.dataset.rootPrefix || (isEmbeddedCoursePage() ? "../../../../" : "./");
}

function getRootHref(params = {}) {
  const rootUrl = new URL(`${getAppRootPrefix()}index.html`, window.location.href);

  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      rootUrl.searchParams.set(key, value);
    }
  });

  return rootUrl.href;
}

function resolveArchiveUrl(path) {
  const value = String(path || "");

  if (/^(?:[a-z]+:|\/)/i.test(value)) {
    return value;
  }

  return `${getAppRootPrefix()}${value}`;
}

function getCoursePageHref(course, documentSearchQuery = null, pageNumber = null) {
  const url = new URL(encodeURI(resolveArchiveUrl(course.folderPath)), window.location.href);

  if (documentSearchQuery) {
    url.searchParams.set("docSearch", documentSearchQuery);
  }

  if (pageNumber) {
    url.searchParams.set("page", String(pageNumber));
  }

  return url.href;
}

function getAdjacentCourses(course) {
  const courses = getAllCourses();
  const index = courses.findIndex((entry) => entry.id === course.id);

  return {
    previous: index > 0 ? courses[index - 1] : null,
    next: index >= 0 && index < courses.length - 1 ? courses[index + 1] : null
  };
}

function renderCoursePageNavigation(course) {
  const { previous, next } = getAdjacentCourses(course);

  return `
    <nav class="course-page-nav" aria-label="과목 웹페이지 이동">
      ${renderCoursePageNavItem("이전 웹페이지", previous)}
      ${renderCoursePageNavItem("다음 웹페이지", next)}
    </nav>
  `;
}

function renderCoursePageNavItem(label, course) {
  if (!course) {
    return `<span class="course-page-nav-item is-disabled">${escapeHtml(label)}</span>`;
  }

  return `
    <a class="course-page-nav-item" href="${escapeHtml(getCoursePageHref(course))}">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(getCourseDisplayTitle(course))}</strong>
    </a>
  `;
}

function renderSemester(semester) {
  resetDocumentState();

  if (isEmbeddedCoursePage()) {
    window.location.assign(getRootHref({ semester: semester.id }));
    return;
  }

  selectedCourseId = null;
  selectedSemesterId = semester.id;
  syncQuery({ semester: semester.id });
  renderTree();

  const credits = semester.courses.reduce((sum, course) => sum + Number(course.credits || 0), 0);
  const converted = semester.courses.filter((course) => course.documentStatus === "converted").length;

  renderBreadcrumb([
    { label: APP_NAME, action: "home" },
    { label: semester.yearGroup },
    { label: semester.label }
  ]);
  renderPageTitle(semester.label);
  document.title = `${semester.label} - ${APP_NAME}`;

  contentView.innerHTML = `
    <section class="semester-overview">
      <div class="section-head">
        <div>
          <p class="section-label">${escapeHtml(semester.schoolTerm)}</p>
        </div>
        <span class="status-pill ${semester.status === "current" ? "is-current" : ""}">
          ${semester.status === "current" ? "수강중" : "완료"}
        </span>
      </div>

      <div class="semester-stats">
        ${renderStat("등록 과목", `${semester.courses.length}개`)}
        ${renderStat("학점", `${formatCredits(credits)}학점`)}
        ${renderStat("HTML 변환", `${converted}개`)}
      </div>

      <div class="course-table" aria-label="${escapeHtml(semester.label)} 과목 목록">
        <div class="course-row course-row-head" aria-hidden="true">
          <span>과목</span>
          <span>이수구분</span>
          <span>담당교수</span>
          <span>학점</span>
          <span>문서 상태</span>
        </div>
        ${semester.courses.map(renderCourseRow).join("")}
      </div>
    </section>
  `;
}

function renderStat(label, value) {
  return `
    <div class="stat">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}

function renderCourseRow(course) {
  return `
    <button class="course-row" type="button" data-course-id="${course.id}">
      <span class="course-title-cell">
        <strong>${escapeHtml(getCourseDisplayTitle(course))}</strong>
        <small>${escapeHtml(course.code || "코드 없음")}</small>
      </span>
      <span class="course-cell"><span class="course-cell-label">이수구분</span>${escapeHtml(normalizeCategory(course.category))}</span>
      <span class="course-cell"><span class="course-cell-label">담당교수</span>${escapeHtml(course.professor || "-")}</span>
      <span class="course-cell"><span class="course-cell-label">학점</span>${escapeHtml(String(course.credits ?? "-"))}</span>
      <span class="course-cell"><span class="course-cell-label">문서 상태</span>${renderDocumentBadge(course.documentStatus)}</span>
    </button>
  `;
}

async function renderCourse(course) {
  resetDocumentState();
  selectedCourseId = course.id;
  selectedSemesterId = course.semesterId;
  syncQuery(isEmbeddedCoursePage()
    ? { docSearch: initialDocumentSearch, page: initialDocumentPage }
    : { course: course.id, docSearch: initialDocumentSearch, page: initialDocumentPage });
  renderTree();

  const courseDisplayTitle = getCourseDisplayTitle(course);

  renderBreadcrumb([
    { label: APP_NAME, action: "home" },
    { label: course.yearGroup },
    { label: course.semesterLabel, action: "semester", semesterId: course.semesterId },
    { label: courseDisplayTitle }
  ]);
  renderPageTitle(course.title, getCourseEmoji(course));
  document.title = `${courseDisplayTitle} - ${APP_NAME}`;

  contentView.innerHTML = `
    <article class="course-detail">
      <header class="course-detail-head">
        <div>
          <p class="section-label">${escapeHtml(course.semesterLabel)} · ${escapeHtml(course.schoolTerm)}</p>
        </div>
        <div class="course-detail-actions">
          ${renderDocumentBadge(course.documentStatus)}
          ${renderCoursePageNavigation(course)}
        </div>
      </header>

      <div class="metadata-grid">
        ${renderMeta("과목 코드", course.code)}
        ${renderMeta("이수구분", course.category)}
        ${renderMeta("학점", course.credits)}
        ${renderMeta("등급", course.grade || (course.semesterStatus === "current" ? "수강중" : "-"))}
        ${renderMeta("담당교수", course.professor)}
      </div>

      <section class="document-shell">
        <div class="document-toolbar">
          <div>
            <p class="section-label">HTML Archive Slot</p>
            <h3>학습 문서 저장 위치</h3>
          </div>
          <code>${escapeHtml(course.folderPath)}</code>
        </div>
        <div id="document-body" class="document-body"></div>
      </section>
    </article>
  `;

  await renderDocumentBody(course);
}

function renderMeta(label, value) {
  if (value === undefined || value === null || value === "") {
    return "";
  }

  return `
    <div class="meta-item">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(String(value))}</strong>
    </div>
  `;
}

async function renderDocumentBody(course) {
  const body = document.querySelector("#document-body");

  if (!course.html) {
    body.innerHTML = `
      <div class="empty-document">
        <h3>아직 HTML 문서가 비어 있습니다.</h3>
        <p>
          이 과목 폴더는 생성되어 있고, 이후 PDF 또는 필기 자료를 HTML로 변환해
          이 위치에 저장하도록 준비되어 있습니다.
        </p>
        <div class="empty-file">
          <span class="file-icon" aria-hidden="true"></span>
          <code>${escapeHtml(course.folderPath)}</code>
        </div>
      </div>
    `;
    return;
  }

  if (course.html.type === "imageManifest") {
    body.innerHTML = `<div class="loading-panel">HTML 변환 문서를 불러오는 중입니다.</div>`;

    try {
      const manifestUrl = `${resolveArchiveUrl(course.html.manifestPath)}?v=${ASSET_VERSION}`;
      const response = await fetch(manifestUrl, { cache: "no-store" });

      if (!response.ok) {
        throw new Error("manifest를 불러오지 못했습니다.");
      }

      const manifest = await response.json();
      body.innerHTML = `
        <div class="converted-note">
          PDF 원본 렌더링 위에 검색/선택용 텍스트 레이어를 겹쳐 표시합니다.
          원본 배치를 유지하면서 브라우저 검색과 문서 내부 검색을 사용할 수 있습니다.
        </div>
        <div class="document-view-controls" aria-label="문서 보기 옵션">
          <button
            type="button"
            data-doc-view-toggle="viewfinder"
            aria-pressed="true"
            aria-label="썸네일 뷰파인더 끄기"
            title="썸네일 뷰파인더 끄기"
          >
            <span aria-hidden="true">뷰파인더</span>
          </button>
          <button
            type="button"
            data-doc-view-toggle="search"
            aria-pressed="true"
            aria-label="문서 검색 플로팅 끄기"
            title="문서 검색 플로팅 끄기"
          >
            <span aria-hidden="true">⌕</span>
          </button>
        </div>
        <section class="document-search" aria-label="문서 내부 검색">
          <label for="document-search-input">
            <span>문서 내부 검색</span>
            <input id="document-search-input" type="search" placeholder="이 과목 문서에서 검색">
          </label>
          <div class="document-search-actions">
            <button type="button" data-doc-action="prev" disabled>이전</button>
            <button type="button" data-doc-action="next" disabled>다음</button>
            <button type="button" data-doc-action="clear" disabled>지우기</button>
          </div>
          <p id="document-search-status" role="status" aria-live="polite">검색어를 입력하면 페이지별 결과가 표시됩니다.</p>
        </section>
        <div class="document-viewer">
          <aside class="page-viewfinder" aria-label="페이지 미리보기">
            ${manifest.pages.map((page, index) => renderPageThumbnail(course, page, index, manifest.pageCount)).join("")}
          </aside>
          <div class="html-pages">
            ${manifest.pages.map((page, index) => renderHtmlPage(course, page, index, manifest.pageCount)).join("")}
          </div>
        </div>
      `;
      documentPages = manifest.pages.map((page) => ({
        pageNumber: page.pageNumber,
        spans: page.spans || [],
        ...buildPageSearchIndex(page.spans || [], page.text || ""),
        text: compactText(page.text || ""),
        element: document.querySelector(`.html-page[data-page-number="${page.pageNumber}"]`),
        snippets: document.querySelector(`.html-page[data-page-number="${page.pageNumber}"] .html-page-snippets`),
        highlightLayer: document.querySelector(`.html-page[data-page-number="${page.pageNumber}"] .html-page-highlight-layer`)
      }));
      setupTextLayers();
      setupPageViewfinder();
      applyDocumentViewPreferences();
      updateDocumentSearchUi();
      applyInitialDocumentSearch();
    } catch (error) {
      body.innerHTML = `
        <div class="error-panel">
          <h3>HTML 문서를 불러오지 못했습니다.</h3>
          <p>${escapeHtml(error.message)}</p>
        </div>
      `;
    }
  }
}

function renderHtmlPage(course, page, index, pageCount) {
  const src = `${resolveArchiveUrl(`${course.html.assetBase}/${page.image}`)}?v=${ASSET_VERSION}`;

  return `
    <figure class="html-page" data-page-number="${page.pageNumber}">
      <div class="html-page-canvas">
        <img src="${escapeHtml(src)}" alt="" role="presentation" loading="${index < 2 ? "eager" : "lazy"}">
        <div
          class="html-page-highlight-layer"
          data-page-width="${page.width}"
          data-page-height="${page.height}"
          aria-hidden="true"
        ></div>
        <div
          class="html-page-text-layer"
          data-page-width="${page.width}"
          data-page-height="${page.height}"
          aria-hidden="true"
        >
          ${(page.spans || []).map(renderTextSpan).join("")}
        </div>
      </div>
      <figcaption>${index + 1} / ${pageCount} 페이지</figcaption>
      <details class="page-transcript">
        <summary>${escapeHtml(course.title)} ${index + 1}페이지 텍스트로 읽기</summary>
        <p>${escapeHtml(compactText(page.text || "텍스트가 없습니다."))}</p>
      </details>
      <div class="html-page-snippets" hidden></div>
    </figure>
  `;
}

function renderPageThumbnail(course, page, index, pageCount) {
  const src = `${resolveArchiveUrl(`${course.html.assetBase}/${page.image}`)}?v=${ASSET_VERSION}`;

  return `
    <button
      class="page-thumbnail${index === 0 ? " is-active" : ""}"
      type="button"
      data-doc-page="${page.pageNumber}"
      aria-label="${escapeHtml(`${index + 1} / ${pageCount} 페이지로 이동`)}"
      aria-current="${index === 0 ? "page" : "false"}"
    >
      <img src="${escapeHtml(src)}" alt="" loading="${index < 4 ? "eager" : "lazy"}">
      <span>${index + 1}</span>
    </button>
  `;
}

function renderTextSpan(span) {
  return `
    <span
      class="html-text-span"
      style="left:${span.x}px;top:${span.y}px;width:${Math.max(1, span.width)}px;height:${Math.max(1, span.height)}px;font-size:${Math.max(1, span.fontSize)}px;"
    >${escapeHtml(span.text)}</span>
  `;
}

function buildPageSearchIndex(spans, fallbackText) {
  let searchText = "";
  const spanIndexBySearchOffset = [];
  let previousChar = "";

  spans.forEach((span, spanIndex) => {
    const token = normalizeText(span.text || "");

    if (!token) {
      return;
    }

    const firstChar = token.at(0);

    if (searchText && shouldSeparateSearchTokens(previousChar, firstChar)) {
      searchText += " ";
      spanIndexBySearchOffset.push(null);
    }

    for (const char of token) {
      searchText += char;
      spanIndexBySearchOffset.push(spanIndex);
      previousChar = char;
    }
  });

  if (!searchText) {
    return {
      searchText: normalizeText(fallbackText),
      spanIndexBySearchOffset: []
    };
  }

  return {
    searchText,
    spanIndexBySearchOffset
  };
}

function shouldSeparateSearchTokens(previousChar, nextChar) {
  if (!previousChar || !nextChar) {
    return false;
  }

  if (isKoreanChar(previousChar) && isKoreanChar(nextChar)) {
    return false;
  }

  return /[\p{L}\p{N}]/u.test(previousChar) && /[\p{L}\p{N}]/u.test(nextChar);
}

function isKoreanChar(value) {
  return /[가-힣]/.test(value);
}

function getMatchSpanIndexes(page, start, end) {
  const indexes = new Set();

  for (let offset = start; offset < end; offset += 1) {
    const spanIndex = page.spanIndexBySearchOffset[offset];

    if (Number.isInteger(spanIndex)) {
      indexes.add(spanIndex);
    }
  }

  return [...indexes];
}

function renderPageSearchHighlights(page, matches) {
  if (!page.highlightLayer) {
    return;
  }

  page.highlightLayer.innerHTML = matches
    .flatMap((match) => match.spanIndexes.map((spanIndex) => renderSearchHighlight(page.spans[spanIndex], match.index)))
    .join("");
  updateActiveDocumentHighlight();
}

function renderSearchHighlight(span, matchIndex) {
  if (!span) {
    return "";
  }

  const left = Math.max(0, Number(span.x) - 1.5);
  const top = Math.max(0, Number(span.y) - 1);
  const width = Math.max(3, Number(span.width) + 3);
  const height = Math.max(3, Number(span.height) + 2);

  return `
    <span
      class="html-search-highlight"
      data-match-index="${matchIndex}"
      style="left:${left}px;top:${top}px;width:${width}px;height:${height}px;"
    ></span>
  `;
}

function updateActiveDocumentHighlight() {
  document.querySelectorAll(".html-search-highlight").forEach((highlight) => {
    highlight.classList.toggle(
      "is-active",
      Number(highlight.dataset.matchIndex) === documentMatchIndex
    );
  });
}

function setupTextLayers() {
  disconnectTextLayerObservers();

  document.querySelectorAll(".html-page-canvas").forEach((canvas) => {
    const image = canvas.querySelector("img");
    const textLayer = canvas.querySelector(".html-page-text-layer");
    const highlightLayer = canvas.querySelector(".html-page-highlight-layer");

    if (!image || !textLayer || !highlightLayer) {
      return;
    }

    const pageWidth = Number(textLayer.dataset.pageWidth);
    const pageHeight = Number(textLayer.dataset.pageHeight);

    textLayer.style.width = `${pageWidth}px`;
    textLayer.style.height = `${pageHeight}px`;
    highlightLayer.style.width = `${pageWidth}px`;
    highlightLayer.style.height = `${pageHeight}px`;

    const updateScale = () => {
      if (!image.clientWidth || !image.clientHeight) {
        return;
      }

      textLayer.style.transform =
        `scale(${image.clientWidth / pageWidth}, ${image.clientHeight / pageHeight})`;
      highlightLayer.style.transform =
        `scale(${image.clientWidth / pageWidth}, ${image.clientHeight / pageHeight})`;
    };

    image.addEventListener("load", updateScale);
    updateScale();

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(updateScale);
      observer.observe(image);
      textLayerObservers.push(observer);
    }
  });
}

function setupPageViewfinder() {
  disconnectDocumentPageObserver();

  const firstPage = documentPages[0];

  if (firstPage) {
    setActivePageThumbnail(firstPage.pageNumber);
  }

  if (!("IntersectionObserver" in window)) {
    return;
  }

  documentPageObserver = new IntersectionObserver((entries) => {
    const visibleEntries = entries
      .filter((entry) => entry.isIntersecting)
      .sort((left, right) => right.intersectionRatio - left.intersectionRatio);

    if (visibleEntries.length === 0) {
      return;
    }

    setActivePageThumbnail(Number(visibleEntries[0].target.dataset.pageNumber));
  }, {
    root: null,
    rootMargin: "-18% 0px -56% 0px",
    threshold: [0.08, 0.2, 0.45, 0.7]
  });

  documentPages.forEach((page) => {
    if (page.element) {
      documentPageObserver.observe(page.element);
    }
  });
}

function applyDocumentViewPreferences() {
  setDocumentSearchVisible(localStorage.getItem(DOCUMENT_SEARCH_VISIBILITY_KEY) !== "hidden", false);
  setPageViewfinderVisible(localStorage.getItem(PAGE_VIEWFINDER_VISIBILITY_KEY) !== "hidden", false);
}

function toggleDocumentViewPanel(panel) {
  if (panel === "search") {
    const isCurrentlyVisible = !document.querySelector("#document-body")?.classList.contains("is-document-search-hidden");
    setDocumentSearchVisible(!isCurrentlyVisible);
  }

  if (panel === "viewfinder") {
    const isCurrentlyVisible = !document.querySelector("#document-body")?.classList.contains("is-viewfinder-hidden");
    setPageViewfinderVisible(!isCurrentlyVisible);
  }
}

function setDocumentSearchVisible(isVisible, persist = true) {
  const body = document.querySelector("#document-body");
  const button = document.querySelector('[data-doc-view-toggle="search"]');

  if (!body || !button) {
    return;
  }

  body.classList.toggle("is-document-search-hidden", !isVisible);
  button.classList.toggle("is-off", !isVisible);
  button.setAttribute("aria-pressed", String(isVisible));
  button.setAttribute("aria-label", isVisible ? "문서 검색 플로팅 끄기" : "문서 검색 플로팅 켜기");
  button.title = isVisible ? "문서 검색 플로팅 끄기" : "문서 검색 플로팅 켜기";

  if (persist) {
    localStorage.setItem(DOCUMENT_SEARCH_VISIBILITY_KEY, isVisible ? "visible" : "hidden");
  }
}

function setPageViewfinderVisible(isVisible, persist = true) {
  const body = document.querySelector("#document-body");
  const button = document.querySelector('[data-doc-view-toggle="viewfinder"]');

  if (!body || !button) {
    return;
  }

  body.classList.toggle("is-viewfinder-hidden", !isVisible);
  button.classList.toggle("is-off", !isVisible);
  button.setAttribute("aria-pressed", String(isVisible));
  button.setAttribute("aria-label", isVisible ? "썸네일 뷰파인더 끄기" : "썸네일 뷰파인더 켜기");
  button.title = isVisible ? "썸네일 뷰파인더 끄기" : "썸네일 뷰파인더 켜기";

  if (persist) {
    localStorage.setItem(PAGE_VIEWFINDER_VISIBILITY_KEY, isVisible ? "visible" : "hidden");
  }
}

function setActivePageThumbnail(pageNumber) {
  document.querySelectorAll(".page-thumbnail").forEach((button) => {
    const active = Number(button.dataset.docPage) === pageNumber;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-current", active ? "page" : "false");

    if (active) {
      button.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }
  });
}

function scrollDocumentPageIntoView(pageNumber) {
  const page = documentPages.find((entry) => entry.pageNumber === pageNumber);

  if (!page?.element) {
    return;
  }

  page.element.scrollIntoView({ behavior: "smooth", block: "start", inline: "nearest" });
  setActivePageThumbnail(pageNumber);
}

function disconnectDocumentPageObserver() {
  if (documentPageObserver) {
    documentPageObserver.disconnect();
    documentPageObserver = null;
  }
}

function disconnectTextLayerObservers() {
  while (textLayerObservers.length > 0) {
    textLayerObservers.pop().disconnect();
  }
}

function scheduleDocumentSearch(rawQuery) {
  clearTimeout(documentSearchTimer);
  documentSearchTimer = window.setTimeout(() => handleDocumentSearch(rawQuery, false), 180);
}

function handleDocumentSearch(rawQuery, revealFirst = true) {
  const query = normalizeText(rawQuery);

  clearDocumentHighlights();

  if (!query) {
    documentMatches = [];
    documentMatchIndex = -1;
    updateDocumentSearchUi();
    return;
  }

  documentMatches = [];

  documentPages.forEach((page) => {
    let fromIndex = 0;

    while (fromIndex < page.searchText.length) {
      const foundAt = page.searchText.indexOf(query, fromIndex);

      if (foundAt === -1) {
        break;
      }

      documentMatches.push({
        pageNumber: page.pageNumber,
        pageText: page.searchText,
        start: foundAt,
        end: foundAt + query.length,
        spanIndexes: getMatchSpanIndexes(page, foundAt, foundAt + query.length)
      });
      fromIndex = foundAt + Math.max(1, query.length);
    }
  });

  documentMatchIndex = documentMatches.length > 0 ? 0 : -1;
  renderDocumentSearchSnippets();
  updateDocumentSearchUi();

  if (documentMatchIndex >= 0 && revealFirst) {
    revealDocumentMatch(documentMatchIndex);
  }
}

function applyInitialDocumentSearch() {
  const input = document.querySelector("#document-search-input");

  if (!input) {
    if (initialDocumentPage) {
      scrollDocumentPageIntoView(initialDocumentPage);
      initialDocumentPage = null;
    }

    return;
  }

  if (initialDocumentSearch) {
    input.value = initialDocumentSearch;
    handleDocumentSearch(initialDocumentSearch);
  }

  if (initialDocumentPage) {
    const requestedPage = initialDocumentPage;
    const pageMatchIndex = documentMatches.findIndex((match) => match.pageNumber === requestedPage);

    if (pageMatchIndex >= 0) {
      documentMatchIndex = pageMatchIndex;
      revealDocumentMatch(documentMatchIndex);
      updateDocumentSearchUi();
    } else {
      scrollDocumentPageIntoView(requestedPage);
    }

    window.setTimeout(() => {
      if (pageMatchIndex >= 0) {
        revealDocumentMatch(pageMatchIndex);
      } else {
        scrollDocumentPageIntoView(requestedPage);
      }
    }, 900);
  }

  initialDocumentSearch = null;
  initialDocumentPage = null;
}

function renderDocumentSearchSnippets() {
  const grouped = new Map();

  documentMatches.forEach((match, index) => {
    if (!grouped.has(match.pageNumber)) {
      grouped.set(match.pageNumber, []);
    }

    grouped.get(match.pageNumber).push({ ...match, index });
  });

  documentPages.forEach((page) => {
    const matches = grouped.get(page.pageNumber) || [];

    page.element?.classList.toggle("is-match", matches.length > 0);
    renderPageSearchHighlights(page, matches);

    if (!page.snippets) {
      return;
    }

    page.snippets.hidden = matches.length === 0;
    page.snippets.innerHTML = matches
      .slice(0, 3)
      .map((match) => renderSnippet(page.text, match))
      .join("");
  });
}

function renderSnippet(pageText, match) {
  const radius = 42;
  const start = Math.max(0, match.start - radius);
  const end = Math.min(pageText.length, match.end + radius);
  const snippet = pageText.slice(start, end).trim();
  const markStart = Math.max(0, match.start - start);
  const markEnd = Math.min(snippet.length, markStart + (match.end - match.start));

  return `
    <p class="search-snippet">
      ${start > 0 ? "... " : ""}
      ${escapeHtml(snippet.slice(0, markStart))}
      <mark>${escapeHtml(snippet.slice(markStart, markEnd))}</mark>
      ${escapeHtml(snippet.slice(markEnd))}
      ${end < pageText.length ? " ..." : ""}
    </p>
  `;
}

function moveDocumentMatch(direction) {
  if (documentMatches.length === 0) {
    return;
  }

  documentMatchIndex =
    (documentMatchIndex + direction + documentMatches.length) % documentMatches.length;
  revealDocumentMatch(documentMatchIndex);
  updateDocumentSearchUi();
}

function revealDocumentMatch(index) {
  documentPages.forEach((page) => page.element?.classList.remove("is-active-match"));

  const match = documentMatches[index];
  const page = documentPages.find((entry) => entry.pageNumber === match.pageNumber);

  if (!page?.element) {
    return;
  }

  page.element.classList.add("is-active-match");
  setActivePageThumbnail(page.pageNumber);
  updateActiveDocumentHighlight();

  const activeHighlight = page.element.querySelector(
    `.html-search-highlight[data-match-index="${index}"]`
  );
  const scrollTarget = activeHighlight || page.element;
  const preferredBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
  const scrollToMatch = (behavior = preferredBehavior) => {
    scrollTarget.scrollIntoView({ behavior, block: "center", inline: "nearest" });
    setActivePageThumbnail(page.pageNumber);
  };

  scrollToMatch();
  window.setTimeout(() => scrollToMatch("auto"), 280);
}

function clearDocumentSearch() {
  clearTimeout(documentSearchTimer);
  const input = document.querySelector("#document-search-input");

  if (input) {
    input.value = "";
    input.focus();
  }

  documentMatches = [];
  documentMatchIndex = -1;
  clearDocumentHighlights();
  updateDocumentSearchUi();
}

function clearDocumentHighlights() {
  documentPages.forEach((page) => {
    page.element?.classList.remove("is-match", "is-active-match");
    page.highlightLayer?.replaceChildren();

    if (page.snippets) {
      page.snippets.hidden = true;
      page.snippets.innerHTML = "";
    }
  });
}

function updateDocumentSearchUi() {
  const input = document.querySelector("#document-search-input");
  const status = document.querySelector("#document-search-status");
  const buttons = document.querySelectorAll("[data-doc-action]");
  const hasQuery = Boolean(input?.value.trim());
  const hasMatches = documentMatches.length > 0;

  buttons.forEach((button) => {
    if (button.dataset.docAction === "clear") {
      button.disabled = !hasQuery;
    } else {
      button.disabled = !hasMatches;
    }
  });

  if (!status) {
    return;
  }

  if (!hasQuery) {
    status.textContent = "검색어를 입력하면 페이지별 결과가 표시됩니다.";
    return;
  }

  if (!hasMatches) {
    status.textContent = "검색 결과가 없습니다.";
    return;
  }

  status.textContent =
    `${documentMatchIndex + 1} / ${documentMatches.length} 결과 · ${documentMatches[documentMatchIndex].pageNumber}페이지`;
}

function resetDocumentState() {
  clearTimeout(documentSearchTimer);
  disconnectDocumentPageObserver();
  disconnectTextLayerObservers();
  documentPages = [];
  documentMatches = [];
  documentMatchIndex = -1;
}

function renderDocumentBadge(status) {
  const labels = {
    converted: "HTML 변환 완료",
    planned: "수강중 · 저장 예정",
    empty: "문서 슬롯 준비"
  };

  return `<span class="doc-badge ${status}">${labels[status] || labels.empty}</span>`;
}

function selectSemester(id) {
  selectedSemesterId = id;
  selectedCourseId = null;
  expandSemesterPath(id);
  nextHistoryAction = "push";
  render();
}

function selectHome() {
  if (isEmbeddedCoursePage() || searchPageMode) {
    window.location.assign(getRootHref());
    return;
  }

  selectedSemesterId = null;
  selectedCourseId = null;
  initialDocumentSearch = null;
  initialDocumentPage = null;
  searchInput.value = "";
  if (globalSearchInput) {
    globalSearchInput.value = "";
  }
  nextHistoryAction = "push";
  render();
}

function selectCourse(id, documentSearchQuery = null, pageNumber = null) {
  const course = findCourse(id);

  if (!course) {
    return;
  }

  window.location.assign(getCoursePageHref(course, documentSearchQuery, pageNumber));
}

function renderCourseSearchPage(rawQuery) {
  resetDocumentState();
  selectedCourseId = null;
  selectedSemesterId = null;

  if (searchResults) {
    searchResults.hidden = true;
    searchResults.innerHTML = "";
  }

  renderBreadcrumb([
    { label: APP_NAME, action: "home" },
    { label: "Search" },
    { label: "Course" }
  ]);
  renderPageTitle("과목 검색");
  document.title = `과목 검색 - ${APP_NAME}`;

  const matches = getCourseSearchMatches(rawQuery);
  contentView.innerHTML = `
    <section class="search-page" aria-label="과목 검색 결과">
      <div class="search-page-head">
        <div>
          <p class="section-label">Course Search</p>
          <h2>${rawQuery.trim() ? `"${escapeHtml(rawQuery.trim())}" 검색 결과` : "과목 검색"}</h2>
        </div>
        <span>${rawQuery.trim() ? `${matches.length}개 결과` : "검색어 필요"}</span>
      </div>
      ${rawQuery.trim() ? `
        <div class="result-list">
          ${matches.map(renderCourseSearchResult).join("") || `<p class="no-results">일치하는 과목이 없습니다.</p>`}
        </div>
      ` : `
        <p class="search-page-empty">왼쪽의 과목 검색창에 검색어를 입력하고 돋보기 버튼을 누르거나 Enter를 누르세요.</p>
      `}
    </section>
  `;
}

function getCourseSearchMatches(rawQuery) {
  const query = normalizeText(rawQuery);

  if (!query) {
    return [];
  }

  return getAllCourses()
    .map((course) => {
      const title = normalizeText(course.title);
      const code = normalizeText(course.code);
      const category = normalizeText(normalizeCategory(course.category));
      const haystack = normalizeText([
      course.title,
      course.code,
      course.category,
      normalizeCategory(course.category),
      course.professor,
      course.semesterLabel
      ].filter(Boolean).join(" "));

      if (!haystack.includes(query)) {
        return null;
      }

      return {
        course,
        relevance:
          (title === query ? 1000 : 0) +
          (title.startsWith(query) ? 500 : 0) +
          (title.includes(query) ? 250 : 0) +
          (code === query ? 400 : 0) +
          (category === query ? 180 : 0)
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.relevance - a.relevance || a.course.title.localeCompare(b.course.title, "ko"))
    .map(({ course }) => course);
}

function renderCourseSearchResult(course) {
  return `
    <button type="button" data-course-id="${course.id}">
      <strong>${escapeHtml(getCourseDisplayTitle(course))}</strong>
      <span>${escapeHtml(course.semesterLabel)} · ${escapeHtml(course.category || "-")} · ${escapeHtml(course.code || "-")}</span>
    </button>
  `;
}

async function renderGlobalSearchPage(rawQuery) {
  resetDocumentState();
  selectedCourseId = null;
  selectedSemesterId = null;

  if (searchResults) {
    searchResults.hidden = true;
    searchResults.innerHTML = "";
  }

  renderBreadcrumb([
    { label: APP_NAME, action: "home" },
    { label: "Search" },
    { label: "Global" }
  ]);
  renderPageTitle("통합검색");
  document.title = `통합검색 - ${APP_NAME}`;

  const query = normalizeText(rawQuery);

  if (!query) {
    contentView.innerHTML = `
      <section class="search-page" aria-label="통합검색 결과">
        <div class="search-page-head">
          <div>
            <p class="section-label">Global Search</p>
            <h2>통합검색</h2>
          </div>
          <span>검색어 필요</span>
        </div>
        <p class="search-page-empty">왼쪽의 통합검색창에 검색어를 입력하고 돋보기 버튼을 누르거나 Enter를 누르세요.</p>
      </section>
    `;
    return;
  }

  contentView.innerHTML = `
    <section class="search-page" aria-label="통합검색 결과">
      <div class="search-page-head">
        <div>
          <p class="section-label">Global Search</p>
          <h2>"${escapeHtml(rawQuery.trim())}" 검색 결과</h2>
        </div>
        <span>검색 중</span>
      </div>
      <div class="search-page-loading">모든 과목 문서를 검색할 수 있도록 불러오는 중입니다.</div>
    </section>
  `;

  try {
    const index = await getGlobalSearchIndex();

    const matches = [];
    let totalOccurrenceCount = 0;

    index.forEach((entry) => {
      let fromIndex = 0;
      let firstFoundAt = -1;
      let occurrenceCount = 0;

      while (fromIndex < entry.searchText.length) {
        const foundAt = entry.searchText.indexOf(query, fromIndex);

        if (foundAt === -1) {
          break;
        }

        if (firstFoundAt === -1) {
          firstFoundAt = foundAt;
        }

        occurrenceCount += 1;
        fromIndex = foundAt + Math.max(1, query.length);
      }

      if (occurrenceCount > 0) {
        totalOccurrenceCount += occurrenceCount;
        matches.push({
          ...entry,
          start: firstFoundAt,
          end: firstFoundAt + query.length,
          occurrenceCount,
          relevance:
            occurrenceCount * 20 +
            (normalizeText(entry.course.title).includes(query) ? 1000 : 0) +
            (normalizeText(normalizeCategory(entry.course.category)).includes(query) ? 180 : 0),
          snippet: buildGlobalSearchSnippet(entry.text, rawQuery)
        });
      }
    });

    const rankedMatches = rankGlobalSearchMatches(matches, MAX_GLOBAL_SEARCH_RESULTS);
    contentView.innerHTML = renderGlobalSearchResultsHtml(
      rawQuery,
      rankedMatches,
      totalOccurrenceCount,
      matches.length
    );
  } catch (error) {
    contentView.innerHTML = `
      <section class="search-page" aria-label="통합검색 오류">
        <div class="search-page-head">
          <div>
            <p class="section-label">Global Search</p>
            <h2>통합검색을 사용할 수 없습니다.</h2>
          </div>
          <span>${escapeHtml(rawQuery)}</span>
        </div>
        <p class="no-results">${escapeHtml(error.message)}</p>
      </section>
    `;
  }
}

function rankGlobalSearchMatches(matches, limit) {
  const courseGroups = new Map();

  matches.forEach((match) => {
    if (!courseGroups.has(match.course.id)) {
      courseGroups.set(match.course.id, []);
    }

    courseGroups.get(match.course.id).push(match);
  });

  const rankedGroups = [...courseGroups.values()]
    .map((group) => group.sort(
      (a, b) => b.relevance - a.relevance || a.pageNumber - b.pageNumber
    ))
    .sort((a, b) => b[0].relevance - a[0].relevance ||
      a[0].course.title.localeCompare(b[0].course.title, "ko"));
  const selected = [];
  let round = 0;

  while (selected.length < limit) {
    let addedInRound = false;

    rankedGroups.forEach((group) => {
      if (selected.length >= limit || !group[round]) {
        return;
      }

      selected.push(group[round]);
      addedInRound = true;
    });

    if (!addedInRound) {
      break;
    }

    round += 1;
  }

  return selected;
}

async function getGlobalSearchIndex() {
  if (!globalSearchIndexPromise) {
    globalSearchIndexPromise = buildGlobalSearchIndex();
  }

  globalSearchIndex = await globalSearchIndexPromise;
  return globalSearchIndex;
}

async function buildGlobalSearchIndex() {
  const response = await fetch(`${SEARCH_INDEX_URL.href}?v=${ASSET_VERSION}`, { cache: "force-cache" });

  if (!response.ok) {
    throw new Error("검색 인덱스를 불러오지 못했습니다.");
  }

  const index = await response.json();

  return (index.entries || [])
    .map((entry, indexPosition) => {
      const course = findCourse(entry.courseId);
      const text = compactText(entry.text || "");

      if (!course || !text) {
        return null;
      }

      return {
        course,
        pageNumber: Number(entry.pageNumber) || indexPosition + 1,
        pageIndex: indexPosition + 1,
        text,
        searchText: normalizeText(text)
      };
    })
    .filter(Boolean);
}

function renderGlobalSearchResultsHtml(
  rawQuery,
  matches,
  totalOccurrenceCount = matches.length,
  totalPageCount = matches.length
) {
  return `
    <section class="search-page" aria-label="통합검색 결과">
      <div class="search-page-head">
        <div>
          <p class="section-label">Global Search</p>
          <h2>"${escapeHtml(rawQuery.trim())}" 검색 결과</h2>
        </div>
        <span>
          ${totalPageCount}개 페이지 · ${totalOccurrenceCount}회 발견
          ${totalPageCount > matches.length ? ` · 관련도순 ${matches.length}개 표시` : ""}
        </span>
      </div>
    <div class="result-list global-result-list">
      ${matches.map((match) => `
        <button
          type="button"
          data-global-course-id="${escapeHtml(match.course.id)}"
          data-page-number="${match.pageNumber}"
          data-query="${escapeHtml(rawQuery)}"
        >
          <span>
            <strong>${escapeHtml(getCourseDisplayTitle(match.course))}</strong>
            <small>${escapeHtml(match.course.semesterLabel)} · 문서 ${match.pageNumber}페이지로 이동 · ${match.occurrenceCount}회 발견</small>
            <em>${renderGlobalSearchSnippet(match.snippet, rawQuery)}</em>
          </span>
        </button>
      `).join("") || `<p class="no-results">모든 문서에서 일치하는 결과가 없습니다.</p>`}
    </div>
    </section>
  `;
}

function buildGlobalSearchSnippet(pageText, rawQuery) {
  const text = compactText(pageText);
  const lowerText = text.toLowerCase();
  const lowerQuery = compactText(rawQuery).toLowerCase();
  const foundAt = lowerQuery ? lowerText.indexOf(lowerQuery) : -1;
  const start = Math.max(0, (foundAt === -1 ? 0 : foundAt) - 48);
  const end = Math.min(text.length, (foundAt === -1 ? 140 : foundAt + lowerQuery.length + 72));

  return `${start > 0 ? "... " : ""}${text.slice(start, end)}${end < text.length ? " ..." : ""}`;
}

function renderGlobalSearchSnippet(snippet, rawQuery) {
  const query = compactText(rawQuery);

  if (!query) {
    return escapeHtml(snippet);
  }

  const index = snippet.toLowerCase().indexOf(query.toLowerCase());

  if (index === -1) {
    return escapeHtml(snippet);
  }

  return `
    ${escapeHtml(snippet.slice(0, index))}
    <mark>${escapeHtml(snippet.slice(index, index + query.length))}</mark>
    ${escapeHtml(snippet.slice(index + query.length))}
  `;
}

function groupSemestersByYear() {
  const groups = new Map();

  archive.semesters.forEach((semester) => {
    if (!groups.has(semester.yearGroup)) {
      groups.set(semester.yearGroup, []);
    }

    groups.get(semester.yearGroup).push(semester);
  });

  return [...groups.entries()];
}

function getAllCourses() {
  return archive.semesters.flatMap((semester) => semester.courses);
}

function findSemester(id) {
  return archive.semesters.find((semester) => semester.id === id);
}

function findCourse(id) {
  if (!id) {
    return null;
  }

  return getAllCourses().find((course) => course.id === id);
}

function renderBreadcrumb(items) {
  if (!currentPath) {
    return;
  }

  currentPath.setAttribute("role", "navigation");
  currentPath.setAttribute("aria-label", "현재 위치");
  currentPath.innerHTML = items.map((item, index) => {
    const isCurrent = index === items.length - 1;
    const content = item.action && !isCurrent
      ? `<button type="button" data-breadcrumb="${escapeHtml(item.action)}"${item.semesterId ? ` data-semester-id="${escapeHtml(item.semesterId)}"` : ""}>${escapeHtml(item.label)}</button>`
      : `<span${isCurrent ? ' aria-current="page"' : ""}>${escapeHtml(item.label)}</span>`;

    return `${index > 0 ? '<i aria-hidden="true">/</i>' : ""}${content}`;
  }).join("");
}

function handleHistoryNavigation() {
  const queryParams = new URLSearchParams(window.location.search);
  selectedCourseId = queryParams.get("course") || embeddedCourseId;
  selectedSemesterId = queryParams.get("semester");
  initialDocumentSearch = queryParams.get("docSearch");
  initialDocumentPage = Number(queryParams.get("page")) || null;
  nextHistoryAction = "none";
  render();
}

function syncQuery(params) {
  const url = new URL(window.location.href);
  url.search = "";

  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      url.searchParams.set(key, value);
    }
  });

  if (nextHistoryAction === "none") {
    nextHistoryAction = "replace";
    return;
  }

  const method = nextHistoryAction === "push" ? "pushState" : "replaceState";
  nextHistoryAction = "replace";

  if (url.href !== window.location.href || method === "replaceState") {
    window.history[method]({}, "", url);
  }
}

function toFolderSlug(value) {
  return String(value)
    .replace(/\s+/g, "-")
    .replace(/[^\w가-힣-]/g, "")
    .toLowerCase();
}

function formatCredits(value) {
  return Number.isInteger(value) ? String(value) : String(value.toFixed(1)).replace(/\.0$/, "");
}

function normalizeText(value) {
  return compactText(value)
    .toLowerCase()
    .replace(/(?<=[가-힣])\s+(?=[가-힣])/g, "");
}

function compactText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
