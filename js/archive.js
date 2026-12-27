const DATA_URL = new URL("../data/courses.json", import.meta.url);
const SEARCH_INDEX_URL = new URL("../data/search-index.json", import.meta.url);
const APP_NAME = "Soli's Archive";
const ASSET_VERSION = "y4-exam-summaries-v2";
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
  "industrial-security-management": "🛡️",
  "computer-programming": "💻",
  "ai-security-technology": "🤖",
  "web-programming": "🌐",
  "visual-programming": "🎨",
  "computer-architecture": "🧩",
  "computer-communications": "📡",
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
let showDocumentPage = null;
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
      rememberSearchResult(globalResultButton);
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
      if (searchPageMode) rememberSearchResult(button);
      selectCourse(button.dataset.courseId);
      return;
    }

    const pageButton = event.target.closest("button[data-doc-page]");

    if (pageButton) {
      if (pageButton.closest(".reader-toolbar")) {
        setPageViewfinderVisible(false, false);
        contentView.querySelector('[data-doc-view-toggle="viewfinder"]').focus({ preventScroll: true });
      }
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

    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      moveDocumentMatch(event.shiftKey ? -1 : 1);
    }
  });

  contentView.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.isComposing || !event.target.closest(".document-search")) return;
    event.preventDefault();
    setDocumentSearchVisible(false);
    contentView.querySelector('[data-doc-view-toggle="search"]')?.focus();
  });
}

function render() {
  decorateCourses();
  expandSelectedTreePath(false);
  appShell.dataset.view = searchPageMode ? "search" : findCourse(selectedCourseId) ? "course"
    : findSemester(selectedSemesterId) ? "semester" : "home";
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
    ${renderMetric("수강학점", formatCredits(totalCredits))}
    ${renderMetric("자료 있는 과목", `${convertedCount}/${courses.length}`)}
    ${renderMetric("성적 대기", currentCount)}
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
  const status = semester.status === "current" ? `<span class="node-state">성적 대기</span>` : "";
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
  const categoryEntries = getCategoryEntries(courses);
  const yearGroups = groupSemestersByYear();
  const currentSemester = archive.semesters.find((semester) => semester.status === "current");

  renderBreadcrumb([{ label: APP_NAME }, { label: "Home" }]);
  renderPageTitle(APP_NAME);
  document.title = APP_NAME;

  contentView.innerHTML = `
    <section class="home-overview" aria-label="전체 학습 아카이브 요약">
      ${currentSemester ? `
        <section class="current-orbit" aria-labelledby="current-orbit-title">
          <div class="current-orbit-copy">
            <p class="section-label">이번 학기</p>
            <h3 id="current-orbit-title">${escapeHtml(currentSemester.label)}</h3>
            <div class="current-orbit-metrics" aria-label="현재 학기 요약">
              <span>${currentSemester.courses.length} 과목</span>
              <span>${formatCredits(currentSemester.courses.reduce((sum, course) => sum + Number(course.credits || 0), 0))} 학점</span>
              <span>성적 대기</span>
            </div>
            <div class="hero-actions">
              <button class="primary-action" type="button" data-semester-id="${escapeHtml(currentSemester.id)}">
                ${escapeHtml(currentSemester.label)} 열기 <span aria-hidden="true">→</span>
              </button>
              <a class="secondary-action" href="#home-learning-map">전체 학기</a>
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

  const restoreWidth = () => {
    const width = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    setSidebarWidth(width > 0 && Number.isFinite(width) ? width : DEFAULT_SIDEBAR_WIDTH, false);
  };
  restoreWidth();
  window.addEventListener("resize", restoreWidth);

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
    appShell.insertAdjacentHTML(
      "beforeend",
      '<button class="sidebar-backdrop" type="button" aria-label="탐색 패널 닫기" tabindex="-1" hidden></button>'
    );
  }

  const brand = document.querySelector(".sidebar .brand");
  brand.insertAdjacentHTML("beforeend", '<button class="sidebar-close utility-button" type="button">닫기</button>');
  brand.querySelector(".sidebar-close").addEventListener("click", () => {
    closeCompactSidebar();
    sidebarVisibilityToggle.focus({ preventScroll: true });
  });

  const desktopMedia = window.matchMedia("(min-width: 1081px)");
  const backdrop = document.querySelector(".sidebar-backdrop");
  const savedValue = localStorage.getItem(SIDEBAR_VISIBILITY_KEY);
  setSidebarVisible(desktopMedia.matches ? savedValue !== "hidden" : false, false);

  sidebarVisibilityToggle.addEventListener("click", () => {
    const opening = appShell.classList.contains("is-sidebar-hidden");
    setSidebarVisible(opening);
    if (opening && !desktopMedia.matches) brand.querySelector(".sidebar-close").focus();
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
    positionThumbnails();
    setPageViewfinderVisible(event.matches && localStorage.getItem(PAGE_VIEWFINDER_VISIBILITY_KEY) !== "hidden", false);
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
      closeCompactSidebar();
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
        <a class="utility-button" href="${escapeHtml(resolveArchiveUrl("academic-record.html"))}">수강 기록</a>
        <a class="utility-button" href="${escapeHtml(resolveArchiveUrl("project-guide/index.html"))}">
          <span>가이드</span>
        </a>
      </div>
    `);
  }

  const themeButton = document.querySelector("[data-theme-toggle]");
  const searchButton = heading.querySelector("[data-focus-search]");

  const tools = heading.querySelector(".experience-tools");
  tools.prepend(sidebarVisibilityToggle);
  tools.append(themeButton);
  document.querySelector(".workspace").prepend(tools);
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
  const inline = searchPageMode === "global" && document.querySelector("#result-search-input");
  if (inline) closeCompactSidebar();
  else setSidebarVisible(true, false);
  const input = inline || globalSearchInput;
  input.focus();
  input.select();
}

function closeCompactSidebar() {
  if (window.matchMedia("(max-width: 1080px)").matches) setSidebarVisible(false, false);
}

function focusViewStart() {
  pageTitle.tabIndex = -1;
  pageTitle.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "instant" });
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

  document.body.classList.toggle("drawer-open", isCompact && isVisible);
  appShell.classList.toggle("is-sidebar-hidden", !isVisible);
  if (sidebar) {
    sidebar.inert = !isVisible;
    sidebar.setAttribute("aria-hidden", String(!isVisible));
  }
  if (workspace) {
    workspace.inert = isCompact && isVisible;
    workspace.setAttribute("aria-hidden", String(isCompact && isVisible));
  }
  const skip = document.querySelector(".skip-link");
  if (skip) skip.inert = isCompact && isVisible;
  if (backdrop) {
    backdrop.hidden = !isCompact || !isVisible;
  }
  sidebarVisibilityToggle.setAttribute("aria-expanded", String(isVisible));
  sidebarVisibilityToggle.setAttribute("aria-label", isVisible ? "과목 메뉴 닫기" : "과목 메뉴 열기");
  sidebarVisibilityToggle.title = isVisible ? "과목 메뉴 닫기" : "과목 메뉴 열기";
  sidebarVisibilityToggle.querySelector("span").textContent = isVisible ? "‹ 메뉴" : "☰ 메뉴";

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

function getSemesterFocus(id) {
  const focusBySemester = {
    "y1-s1": "프로그래밍 입문, 창의적 문제 해결, 콘텐츠/예술공학 기초",
    "y1-s2": "객체지향, 오픈소스, 수학/문학/영어 기반 교양 확장",
    "y2-s1": "산업보안 기초, 보안 범죄, 정보보안론, 컴퓨터 시스템 기초",
    "y2-s2": "프로그래밍 언어, 네트워크, 개인정보 보호, 데이터 분석",
    "y3-s1": "알고리즘과 자료구조, 산업보안법, 기술경영, 보안 포렌식",
    "y3-s2": "운영체제, 인공지능, Python/Open Source, 보안 커뮤니케이션",
    "y4-s1": "산업보안관리, 인공지능과 보안기술, 컴퓨터구조와 통신, C·웹·비쥬얼 프로그래밍",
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
    <nav class="course-page-nav" aria-label="과목 이동">
      ${renderCoursePageNavItem("이전 과목", previous)}
      ${renderCoursePageNavItem("다음 과목", next)}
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
          ${semester.status === "current" ? "성적 대기" : "이수 완료"}
        </span>
      </div>

      <div class="semester-stats">
        ${renderStat("등록 과목", `${semester.courses.length}개`)}
        ${renderStat("학점", `${formatCredits(credits)}학점`)}
        ${renderStat("자료 있는 과목", `${converted}개`)}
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
        ${renderMeta("등급", course.grade || (course.semesterStatus === "current" ? "미확정" : "-"))}
        ${renderMeta("개설학과", course.department)}
        ${renderMeta("담당교수", course.professor)}
      </div>

      ${[course.supplement, course.photos].filter(Boolean).map(file => `
        <a class="secondary-action" href="${escapeHtml(resolveArchiveUrl(file.path))}" download>
          ${file === course.photos ? "강의 사진" : "부속 자료"} ${file.count}개 내려받기 (ZIP)
        </a>`).join("")}
      <section class="document-shell" aria-label="학습 자료">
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
        <h3>아직 등록된 학습 자료가 없습니다.</h3>
        <button class="utility-button" type="button" data-semester-id="${escapeHtml(course.semesterId)}">같은 학기 과목 보기</button>
      </div>
    `;
    return;
  }

  if (course.html.type === "imageManifest") {
    body.innerHTML = `<div class="loading-panel">학습 자료를 불러오는 중입니다.</div>`;

    try {
      const manifestUrl = `${resolveArchiveUrl(course.html.manifestPath)}?v=${ASSET_VERSION}`;
      const response = await fetch(manifestUrl, { cache: "no-store" });

      if (!response.ok) {
        throw new Error("manifest를 불러오지 못했습니다.");
      }

      const manifest = await response.json();
      if (!body.isConnected) return;
      body.innerHTML = `
        <div class="reader-toolbar">
          <div class="document-sources"></div>
          <div class="document-view-controls" aria-label="문서 보기 옵션">
            <button type="button" data-doc-view-toggle="viewfinder" aria-controls="page-viewfinder">미리보기</button>
            <button type="button" data-doc-view-toggle="search" aria-controls="document-search">문서 검색</button>
            <button type="button" data-semester-id="${escapeHtml(course.semesterId)}">과목 목록</button>
          </div>
          <section class="document-search" id="document-search" aria-label="문서 내부 검색">
            <input id="document-search-input" type="search" aria-label="이 과목 문서에서 검색" placeholder="이 과목에서 검색">
            <div class="document-search-actions">
              <button type="button" data-doc-action="prev" disabled>이전</button>
              <button type="button" data-doc-action="next" disabled>다음</button>
              <button type="button" data-doc-action="clear" disabled>지우기</button>
            </div>
            <p id="document-search-status" role="status" aria-live="polite"></p>
          </section>
        </div>
        <div class="document-viewer"></div>
      `;
      applyDocumentViewPreferences();
      setupDocumentSources(body, course, manifest);
      readerObserver = new ResizeObserver(updateReaderOffset);
      readerObserver.observe(body.querySelector(".reader-toolbar"));
      updateDocumentSearchUi();
      applyInitialDocumentSearch();
    } catch (error) {
      body.innerHTML = `
        <div class="error-panel">
          <h3>학습 자료를 불러오지 못했습니다.</h3>
          <p>${escapeHtml(error.message)}</p>
        </div>
      `;
    }
  }
}

// Keep full-course search, but mount one range at a time for long slide decks and textbooks.
function setupDocumentSources(body, course, manifest) {
  const controls = body.querySelector(".document-sources");
  const viewer = body.querySelector(".document-viewer");
  const ranges = [];
  documentPages = manifest.pages.map((page) => {
    let range = ranges.at(-1);
    if (!range || range.source !== page.sourcePdf || range.pages.length >= 80) {
      range = { source: page.sourcePdf, pages: [], index: ranges.length };
      ranges.push(range);
    }
    const entry = { ...page, spans: page.spans || [], range: range.index,
      text: compactText(page.text), searchText: normalizeText(page.text) };
    range.pages.push(entry);
    return entry;
  });
  if (!ranges.length) return;

  const sources = [...new Set(ranges.map(range => range.source))];
  const filenames = sources.map(source => (source || course.title).split("/").at(-1).normalize("NFC"));
  for (const range of ranges) {
    const filename = filenames[sources.indexOf(range.source)];
    const duplicate = filenames.indexOf(filename) !== filenames.lastIndexOf(filename);
    const name = duplicate ? range.source.split("/").slice(-2).join(" / ") : filename;
    range.name = name.normalize("NFC").replace(/\.pdf$/i, "").replace(/_+/g, " ");
    const start = range.pages[0].pageNumber;
    const end = range.pages.at(-1).pageNumber;
    range.label = `${start === end ? start : `${start}–${end}`}쪽 · ${range.name}`;
  }

  controls.innerHTML = `
    <button type="button">←</button>
    <select aria-label="자료 및 페이지 선택" ${ranges.length === 1 ? "disabled" : ""}>
      ${ranges.map(range => `<option value="${range.index}">${escapeHtml(range.label)}</option>`).join("")}
    </select>
    <button type="button">→</button>
    <a target="_blank" rel="noopener">PDF 열기</a>`;
  const select = controls.querySelector("select");
  const [prev, next] = controls.querySelectorAll("button");
  const pdf = controls.querySelector("a");
  let active;

  function mount(range) {
    if (!range || active === range) return;
    for (const page of active?.pages || []) {
      page.element = page.snippets = page.highlightLayer = null;
    }
    active = range;
    select.value = String(range.index);
    select.title = range.label;
    // Older macOS manifests use decomposed Hangul, but GitHub Pages serves NFC filenames.
    const path = (range.source || "").normalize("NFC").split("/").map(encodeURIComponent).join("/");
    pdf.hidden = !path;
    pdf.href = resolveArchiveUrl(path);
    pdf.title = `${range.name} PDF 열기 (새 탭)`;
    pdf.setAttribute("aria-label", pdf.title);
    body.querySelector(".reader-toolbar .page-viewfinder")?.remove();
    viewer.innerHTML = `
      <aside id="page-viewfinder" class="page-viewfinder" aria-label="페이지 미리보기">
        ${range.pages.map((p, i) => renderPageThumbnail(course, p, i, manifest.pageCount)).join("")}
      </aside>
      <div class="html-pages">
        ${range.pages.map((p, i) => renderHtmlPage(course, p, i, manifest.pageCount)).join("")}
        ${ranges.length > 1 ? `
          <nav class="document-range-nav" aria-label="자료 이동">
            <button type="button"></button>
            <span>${range.pages[0].pageNumber}–${range.pages.at(-1).pageNumber} / ${manifest.pageCount}쪽</span>
            <button type="button"></button>
          </nav>` : ""}
      </div>`;
    const bottomButtons = viewer.querySelectorAll(".document-range-nav button");
    [prev, next].forEach((button, i) => {
      const target = ranges[range.index + (i ? 1 : -1)];
      const kind = target?.source === range.source ? "구간" : "자료";
      const label = `${i ? "다음" : "이전"} ${kind}`;
      button.disabled = !target;
      button.title = target ? `${label}: ${target.label}` : label;
      button.setAttribute("aria-label", label);
      button.onclick = () => navigate(target);
      const bottom = bottomButtons[i];
      if (bottom) {
        bottom.disabled = !target;
        bottom.textContent = label;
        bottom.title = button.title;
        bottom.onclick = () => navigate(target, true);
      }
    });
    viewer.querySelectorAll(".html-page").forEach((element, i) => {
      const page = range.pages[i];
      page.element = element;
      page.snippets = element.querySelector(".html-page-snippets");
      page.highlightLayer = element.querySelector(".html-page-highlight-layer");
    });
    positionThumbnails();
    setupTextLayers();
    setupPageViewfinder();
    if (documentMatches.length) renderDocumentSearchSnippets();
  }

  function navigate(range, fromBottom = false) {
    if (!range) return;
    const first = range.pages[0];
    scrollDocumentPageIntoView(first.pageNumber);
    if (fromBottom) first.element.focus({ preventScroll: true });
  }

  select.onchange = () => navigate(ranges[select.selectedIndex]);
  showDocumentPage = (n) => mount(ranges[documentPages[n - 1]?.range]);
  mount(ranges[documentPages[initialDocumentPage - 1]?.range] || ranges[0]);
}

function renderHtmlPage(course, page, index, pageCount) {
  const src = `${resolveArchiveUrl(`${course.html.assetBase}/${page.image}`)}?v=${ASSET_VERSION}`;

  return `
    <figure class="html-page" tabindex="-1" data-page-number="${page.pageNumber}">
      <div class="html-page-canvas">
        <img src="${escapeHtml(src)}" style="aspect-ratio:${page.width}/${page.height}" alt="" role="presentation" loading="${index < 2 ? "eager" : "lazy"}">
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
      <figcaption>${page.pageNumber} / ${pageCount}쪽${page.sourcePageNumber && page.sourcePageNumber !== page.pageNumber ? ` · PDF ${page.sourcePageNumber}쪽` : ""}</figcaption>
      <details class="page-transcript">
        <summary>${escapeHtml(course.title)} ${page.pageNumber}페이지 텍스트로 읽기</summary>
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
      aria-label="${escapeHtml(`${page.pageNumber} / ${pageCount} 페이지로 이동`)}"
      aria-current="${index === 0 ? "page" : "false"}"
    >
      <img src="${escapeHtml(src)}" style="aspect-ratio:${page.width}/${page.height}" alt="" loading="${index < 4 ? "eager" : "lazy"}">
      <span>${page.pageNumber}</span>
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

function renderPageSearchHighlights(page, matches) {
  if (!page.highlightLayer || !matches.length) return;

  // Walk the exact text used by search. The OCR spans and punctuation don't
  // always have spaces between them. JS string offsets are UTF-16 code units.
  let cursor = 0;
  let firstMatch = 0;
  const highlights = [];
  for (const span of page.spans) {
    if (firstMatch === matches.length) break;
    const token = normalizeText(span.text);
    if (!token) continue;
    const start = page.searchText.indexOf(token, cursor);
    if (start < 0) continue;
    cursor = start + token.length;
    while (matches[firstMatch]?.end <= start) firstMatch++;
    const indexes = [];
    for (let i = firstMatch; matches[i]?.start < cursor; i++) {
      indexes.push(matches[i].index);
    }
    // A span can contain several hits. Draw its rectangle only once.
    if (indexes.length) highlights.push(renderSearchHighlight(span, indexes.join(" ")));
  }
  page.highlightLayer.innerHTML = highlights.join("");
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
  document.querySelectorAll(".html-search-highlight.is-active").forEach(el => el.classList.remove("is-active"));
  const match = documentMatches[documentMatchIndex];
  if (!match) return;
  const page = documentPages[match.pageNumber - 1];
  page.element?.querySelectorAll(`[data-match-index~="${documentMatchIndex}"]`)
    .forEach(el => el.classList.add("is-active"));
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

function positionThumbnails() {
  const strip = contentView.querySelector(".page-viewfinder");
  if (!strip) return;
  const toolbar = contentView.querySelector(".reader-toolbar");
  // Keep the mobile strip near the reader controls without moving the reading position.
  if (window.matchMedia("(max-width: 1080px)").matches) {
    toolbar.append(strip);
  } else {
    contentView.querySelector(".document-viewer").prepend(strip);
  }
}

function setupPageViewfinder() {
  disconnectDocumentPageObserver();
  const pages = documentPages.filter(page => page.element);
  if (!pages.length) return;
  setActivePageThumbnail(pages[0].pageNumber);
  if (!("IntersectionObserver" in window)) return;

  // Compare the whole visible set, not just the entries crossing a threshold.
  const visible = new Set();
  documentPageObserver = new IntersectionObserver((entries, observer) => {
    if (observer !== documentPageObserver) return;
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    const inset = parseFloat(getComputedStyle(pages[0].element).scrollMarginTop) || 0;
    const anchor = inset + (window.innerHeight - inset) / 3;
    let nearest = null;
    let distance = Infinity;
    for (const element of visible) {
      const rect = element.getBoundingClientRect();
      const gap = Math.max(rect.top - anchor, anchor - rect.bottom, 0);
      if (gap < distance) {
        nearest = element;
        distance = gap;
      }
    }
    if (nearest) setActivePageThumbnail(Number(nearest.dataset.pageNumber));
  }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });

  pages.forEach(page => documentPageObserver.observe(page.element));
}

function updateReaderOffset() {
  const toolbar = contentView.querySelector(".reader-toolbar");
  if (!toolbar) return;
  const height = getComputedStyle(toolbar).position === "sticky" ? toolbar.offsetHeight : 0;
  toolbar.parentElement.style.setProperty("--reader-height", `${height}px`);
}

function applyDocumentViewPreferences() {
  const wide = window.matchMedia("(min-width: 1081px)").matches;
  setDocumentSearchVisible(wide && localStorage.getItem(DOCUMENT_SEARCH_VISIBILITY_KEY) === "visible", false);
  setPageViewfinderVisible(wide && localStorage.getItem(PAGE_VIEWFINDER_VISIBILITY_KEY) !== "hidden", false);
}

function toggleDocumentViewPanel(panel) {
  if (panel === "search") {
    const isCurrentlyVisible = !document.querySelector("#document-body")?.classList.contains("is-document-search-hidden");
    setDocumentSearchVisible(!isCurrentlyVisible);
    if (!isCurrentlyVisible) document.querySelector("#document-search-input")?.focus({ preventScroll: true });
  }

  if (panel === "viewfinder") {
    const isCurrentlyVisible = !document.querySelector("#document-body")?.classList.contains("is-viewfinder-hidden");
    setPageViewfinderVisible(!isCurrentlyVisible);
    if (!isCurrentlyVisible) {
      const active = document.querySelector(".page-thumbnail.is-active");
      if (active) setActivePageThumbnail(Number(active.dataset.docPage));
    }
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
  button.setAttribute("aria-expanded", String(isVisible));
  button.title = isVisible ? "문서 검색 닫기" : "문서 검색 열기";
  updateReaderOffset();

  if (persist && window.matchMedia("(min-width: 1081px)").matches) {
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
  button.setAttribute("aria-expanded", String(isVisible));
  button.title = isVisible ? "미리보기 닫기" : "미리보기 열기";
  updateReaderOffset();

  if (persist && window.matchMedia("(min-width: 1081px)").matches) {
    localStorage.setItem(PAGE_VIEWFINDER_VISIBILITY_KEY, isVisible ? "visible" : "hidden");
  }
}

function setActivePageThumbnail(pageNumber) {
  const strip = document.querySelector(".page-viewfinder");
  const button = strip?.querySelector(`[data-doc-page="${pageNumber}"]`);
  if (!button) return;
  const active = strip.querySelector(".is-active");
  if (active && active !== button) {
    active.classList.remove("is-active");
    active.setAttribute("aria-current", "false");
  }
  button.classList.add("is-active");
  button.setAttribute("aria-current", "page");

  // Scroll only the thumbnail strip: scrollIntoView also moves the document.
  const bounds = strip.getBoundingClientRect();
  const rect = button.getBoundingClientRect();
  if (rect.top < bounds.top) strip.scrollTop += rect.top - bounds.top;
  else if (rect.bottom > bounds.bottom) strip.scrollTop += rect.bottom - bounds.bottom;
  if (rect.left < bounds.left) strip.scrollLeft += rect.left - bounds.left;
  else if (rect.right > bounds.right) strip.scrollLeft += rect.right - bounds.right;
}

function scrollDocumentPageIntoView(pageNumber) {
  showDocumentPage?.(pageNumber);
  const page = documentPages[pageNumber - 1];
  if (!page?.element) return;
  page.element.scrollIntoView({ behavior: "instant", block: "start", inline: "nearest" });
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
  if (!rawQuery.trim()) {
    handleDocumentSearch("", false);
    return;
  }
  documentSearchTimer = window.setTimeout(() => handleDocumentSearch(rawQuery, false), 180);
  updateDocumentSearchUi();
}

function handleDocumentSearch(rawQuery, revealFirst = true) {
  clearTimeout(documentSearchTimer);
  documentSearchTimer = null;
  const query = normalizeText(rawQuery);
  clearDocumentHighlights();
  documentMatches = [];
  documentMatchIndex = -1;

  if (query) {
    for (const page of documentPages) {
      let start = page.searchText.indexOf(query);
      while (start !== -1) {
        const end = start + query.length;
        documentMatches.push({ pageNumber: page.pageNumber, start, end, index: documentMatches.length });
        start = page.searchText.indexOf(query, end);
      }
    }
    if (revealFirst && documentMatches.length) documentMatchIndex = 0;
    renderDocumentSearchSnippets();
  }

  updateDocumentSearchUi();
  if (documentMatchIndex >= 0) revealDocumentMatch(documentMatchIndex);
}

function applyInitialDocumentSearch() {
  const input = document.querySelector("#document-search-input");
  const requestedPage = documentPages[initialDocumentPage - 1]?.pageNumber;
  if (input && initialDocumentSearch) {
    setDocumentSearchVisible(true, false);
    input.value = initialDocumentSearch;
    handleDocumentSearch(initialDocumentSearch, !requestedPage);
  }
  if (requestedPage) {
    const index = documentMatches.findIndex(match => match.pageNumber === requestedPage);
    if (index >= 0) {
      documentMatchIndex = index;
      updateDocumentSearchUi();
      revealDocumentMatch(index);
    } else {
      scrollDocumentPageIntoView(requestedPage);
    }
  }
  initialDocumentSearch = null;
  initialDocumentPage = null;
}

function renderDocumentSearchSnippets() {
  const grouped = new Map();
  for (const match of documentMatches) {
    if (!documentPages[match.pageNumber - 1].element) continue;
    if (!grouped.has(match.pageNumber)) grouped.set(match.pageNumber, []);
    grouped.get(match.pageNumber).push(match);
  }

  for (const [number, matches] of grouped) {
    const page = documentPages[number - 1];
    page.element.classList.add("is-match");
    page.element.classList.toggle("is-active-match", documentMatches[documentMatchIndex]?.pageNumber === number);
    renderPageSearchHighlights(page, matches);
    page.snippets.hidden = false;
    const query = page.searchText.slice(matches[0].start, matches[0].end);
    page.snippets.innerHTML = matches.slice(0, 3).map(({ start }) =>
      `<p class="search-snippet">${renderGlobalSearchSnippet({ text: page.text, start }, query)}</p>`
    ).join("");
  }
  updateActiveDocumentHighlight();
}

function moveDocumentMatch(direction) {
  if (documentSearchTimer !== null) {
    handleDocumentSearch(document.querySelector("#document-search-input").value, false);
  }
  const count = documentMatches.length;
  if (!count) return;

  // Typing previews results without moving the reader. First Enter/next goes
  // to the first result, Shift+Enter/previous goes to the last.
  documentMatchIndex = documentMatchIndex < 0
    ? (direction > 0 ? 0 : count - 1)
    : (documentMatchIndex + direction + count) % count;
  updateDocumentSearchUi();
  revealDocumentMatch(documentMatchIndex);
}

function revealDocumentMatch(index) {
  const match = documentMatches[index];
  if (!match) return;
  document.querySelector(".html-page.is-active-match")?.classList.remove("is-active-match");
  showDocumentPage?.(match.pageNumber);
  const page = documentPages[match.pageNumber - 1];
  if (!page?.element) return;

  page.element.classList.add("is-active-match");
  setActivePageThumbnail(page.pageNumber);
  updateActiveDocumentHighlight();
  const target = page.element.querySelector(".html-search-highlight.is-active");
  (target || page.element).scrollIntoView({
    behavior: "instant", block: target ? "center" : "start", inline: "nearest"
  });
}

function clearDocumentSearch() {
  const input = document.querySelector("#document-search-input");
  if (input) {
    input.value = "";
    input.focus({ preventScroll: true });
  }
  handleDocumentSearch("", false);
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
  const pending = hasQuery && documentSearchTimer !== null;
  const hasMatches = !pending && documentMatches.length > 0;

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
    status.textContent = "Enter로 다음 결과, Shift+Enter로 이전 결과";
    return;
  }

  if (pending) {
    status.textContent = "검색 중…";
    return;
  }

  if (!hasMatches) {
    status.textContent = "검색 결과가 없습니다.";
    return;
  }

  status.textContent = documentMatchIndex < 0
    ? `${documentMatches.length}건 · Enter로 첫 결과 보기`
    : `${documentMatchIndex + 1} / ${documentMatches.length}건 · ${documentMatches[documentMatchIndex].pageNumber}쪽`;
}

let readerObserver = null;

function resetDocumentState() {
  clearTimeout(documentSearchTimer);
  documentSearchTimer = null;
  readerObserver?.disconnect();
  readerObserver = null;
  disconnectDocumentPageObserver();
  disconnectTextLayerObservers();
  documentPages = [];
  showDocumentPage = null;
  documentMatches = [];
  documentMatchIndex = -1;
}

function renderDocumentBadge(status) {
  const labels = {
    converted: "열람 가능",
    planned: "등록 예정",
    empty: "자료 없음"
  };

  return `<span class="doc-badge ${status}">${labels[status] || labels.empty}</span>`;
}

function selectSemester(id) {
  closeCompactSidebar();
  if (isEmbeddedCoursePage() || searchPageMode) {
    window.location.assign(getRootHref({ semester: id }));
    return;
  }
  selectedSemesterId = id;
  selectedCourseId = null;
  expandSemesterPath(id);
  nextHistoryAction = "push";
  render();
  focusViewStart();
}

function selectHome() {
  closeCompactSidebar();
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
  focusViewStart();
}

function selectCourse(id, documentSearchQuery = null, pageNumber = null) {
  const course = findCourse(id);

  if (!course) {
    return;
  }

  closeCompactSidebar();
  window.location.assign(getCoursePageHref(course, documentSearchQuery, pageNumber));
}

// The result list loads asynchronously, after the browser's own scroll restoration.
function rememberSearchResult(button) {
  const list = button.parentElement;
  history.replaceState({
    ...history.state,
    result: Array.prototype.indexOf.call(list.children, button),
    shown: list.childElementCount,
    offset: button.getBoundingClientRect().top
  }, "");
}

function restoreSearchResult(list) {
  const state = history.state;
  const button = list.children[state?.result];
  if (!button) return;
  button.focus({ preventScroll: true });
  window.scrollBy({ top: button.getBoundingClientRect().top - state.offset, behavior: "instant" });
}

function renderSearchPage(rawQuery, mode) {
  resetDocumentState();
  selectedCourseId = null;
  selectedSemesterId = null;

  const isCourse = mode === "course";
  const title = isCourse ? "과목 검색" : "통합검색";
  const hint = isCourse ? "과목명, 교수명, 과목 코드, 학기" : "학습 자료에서 찾을 단어나 문장";
  const alternate = new URL(isCourse ? "./global-search.html" : "./course-search.html", window.location.href);
  const query = rawQuery.trim();
  if (query) alternate.searchParams.set("q", query);

  renderBreadcrumb([{ label: APP_NAME, action: "home" }, { label: title }]);
  renderPageTitle(title);
  document.title = `${query ? query + " · " : ""}${title} - ${APP_NAME}`;
  // Announce the result count, not dozens of snippets with each update.
  contentView.removeAttribute("aria-live");
  contentView.innerHTML = `
    <section class="search-page" aria-label="${title}">
      <nav class="search-scopes" aria-label="검색 범위">
        ${["course", "global"].map(scope => {
          const label = scope === "course" ? "과목 정보" : "문서 본문";
          return scope === mode
            ? `<span aria-current="page">${label}</span>`
            : `<a href="${escapeHtml(alternate.href)}">${label}</a>`;
        }).join("")}
      </nav>
      <form class="result-query" action="./${mode}-search.html" method="get" role="search" aria-label="${title}">
        <input id="result-search-input" type="search" name="q" enterkeyhint="search"
          value="${escapeHtml(query)}" placeholder="${hint}" aria-label="${hint}">
        <button type="submit">검색</button>
      </form>
      <p class="result-status" role="status"></p>
      <div class="result-content"></div>
    </section>
  `;

  const form = contentView.querySelector(".result-query");
  const input = form.querySelector("input");
  const switchLink = contentView.querySelector(".search-scopes a");
  input.addEventListener("input", () => {
    const term = input.value.trim();
    if (term) alternate.searchParams.set("q", term);
    else alternate.searchParams.delete("q");
    switchLink.href = alternate.href;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    navigateToSearchPage(form, input.value);
  });
  const status = contentView.querySelector(".result-status");
  const results = contentView.querySelector(".result-content");
  if (!query) {
    status.textContent = isCourse
      ? "과목명이나 교수명으로 찾거나, 학기를 입력해 그 학기의 과목을 확인하세요."
      : "모든 과목의 문서에서 검색합니다. 결과를 선택하면 해당 페이지로 이동합니다.";
    input.focus({ preventScroll: true });
  }
  return { status, results };
}

function renderCourseSearchPage(rawQuery) {
  const { status, results } = renderSearchPage(rawQuery, "course");
  if (!rawQuery.trim()) return;
  const matches = getCourseSearchMatches(rawQuery);
  status.textContent = matches.length
    ? `‘${rawQuery.trim()}’ · 과목 ${matches.length}개`
    : "일치하는 과목이 없습니다. 검색어를 줄이거나 문서 본문에서 찾아보세요.";
  results.innerHTML = `<div class="result-list">${matches.map(renderCourseSearchResult).join("")}</div>`;
  restoreSearchResult(results.firstElementChild);
}

function getCourseSearchMatches(rawQuery) {
  const query = normalizeText(rawQuery);

  if (!query) {
    return [];
  }

  const terms = compactText(rawQuery).toLowerCase().split(" ");
  return getAllCourses()
    .map((course) => {
      const title = normalizeText(course.title);
      const code = normalizeText(course.code);
      const category = normalizeText(normalizeCategory(course.category));
      const fields = [
        title, code, category, normalizeText(course.category), normalizeText(course.department),
        normalizeText(course.professor), normalizeText(course.semesterLabel), normalizeText(course.schoolTerm)
      ];
      if (!terms.every(term => fields.some(field => field.includes(term)))) {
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
  const details = [course.semesterLabel, normalizeCategory(course.category), course.professor, course.code];
  return `
    <button type="button" data-course-id="${escapeHtml(course.id)}">
      <strong>${escapeHtml(getCourseDisplayTitle(course))}</strong>
      <span>${escapeHtml(details.filter(Boolean).join(" · "))}</span>
    </button>
  `;
}

async function renderGlobalSearchPage(rawQuery) {
  const { status, results } = renderSearchPage(rawQuery, "global");
  const query = normalizeText(rawQuery);
  if (!query) return;

  status.textContent = "모든 과목의 문서를 검색하고 있습니다.";
  results.setAttribute("aria-busy", "true");
  try {
    const index = await getGlobalSearchIndex();
    if (!results.isConnected) return;
    const matches = [];
    let totalOccurrenceCount = 0;
    for (const entry of index) {
      const first = entry.searchText.indexOf(query);
      if (first < 0) continue;
      let occurrenceCount = 0;
      for (let at = first; at !== -1; at = entry.searchText.indexOf(query, at + query.length)) {
        occurrenceCount++;
      }
      totalOccurrenceCount += occurrenceCount;
      matches.push({
        ...entry,
        start: first,
        occurrenceCount,
        relevance:
          occurrenceCount * 20 +
          (normalizeText(entry.course.title).includes(query) ? 1000 : 0) +
          (normalizeText(normalizeCategory(entry.course.category)).includes(query) ? 180 : 0)
      });
    }

    if (!matches.length) {
      status.textContent = "일치하는 문서가 없습니다. 짧은 단어로 다시 검색하거나 과목 정보에서 찾아보세요.";
      return;
    }
    const ranked = rankGlobalSearchMatches(matches, matches.length);
    const summary = `‘${rawQuery.trim()}’ · ${matches.length.toLocaleString("ko-KR")}페이지에서 ${totalOccurrenceCount.toLocaleString("ko-KR")}회 발견`;
    results.innerHTML = '<div class="result-list global-result-list"></div><button type="button" class="result-more">결과 더 보기</button>';
    const list = results.querySelector(".result-list");
    const more = results.querySelector(".result-more");
    let shown = 0;
    function showBatch() {
      const size = shown ? MAX_GLOBAL_SEARCH_RESULTS : Math.max(MAX_GLOBAL_SEARCH_RESULTS, history.state?.shown || 0);
      const batch = ranked.slice(shown, shown + size);
      const previous = list.lastElementChild;
      list.insertAdjacentHTML("beforeend", renderGlobalSearchResultsHtml(rawQuery.trim(), batch));
      shown += batch.length;
      more.hidden = shown >= ranked.length;
      status.textContent = summary + (more.hidden ? "" : ` · ${shown}개 표시`);
      if (previous) previous.nextElementSibling.focus();
    }
    more.addEventListener("click", showBatch);
    showBatch();
    restoreSearchResult(list);
  } catch {
    if (!results.isConnected) return;
    status.textContent = "문서 목록을 불러오지 못했습니다. 연결 상태를 확인하고 다시 시도하세요.";
    results.innerHTML = '<button type="button" class="result-retry">다시 시도</button>';
    results.querySelector("button").addEventListener("click", () => {
      contentView.querySelector(".result-query").requestSubmit();
    });
  } finally {
    results.removeAttribute("aria-busy");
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
  const parts = await Promise.all((index.parts || []).map(async name => {
    const url = new URL(name, SEARCH_INDEX_URL);
    url.searchParams.set("v", ASSET_VERSION);
    const part = await fetch(url, { cache: "force-cache" });
    if (!part.ok) throw new Error("검색 인덱스 일부를 불러오지 못했습니다.");
    return part.json();
  }));

  const byCourse = new Map(getAllCourses().map(course => [course.id, course]));
  return (index.entries || []).concat(...parts)
    .map((entry, indexPosition) => {
      const course = byCourse.get(entry.courseId);
      const text = compactText(entry.text || "");

      if (!course || !text) {
        return null;
      }

      return {
        course,
        pageNumber: Number(entry.pageNumber) || indexPosition + 1,
        text,
        searchText: normalizeText(text)
      };
    })
    .filter(Boolean);
}

function renderGlobalSearchResultsHtml(rawQuery, matches) {
  const query = normalizeText(rawQuery);
  return matches.map((match) => `
    <button
      type="button"
      data-global-course-id="${escapeHtml(match.course.id)}"
      data-page-number="${match.pageNumber}"
      data-query="${escapeHtml(rawQuery)}"
    >
      <span>
        <strong>${escapeHtml(getCourseDisplayTitle(match.course))}</strong>
        <small>${escapeHtml(match.course.semesterLabel)} · ${match.pageNumber}쪽 · ${match.occurrenceCount}회 발견</small>
        <em>${renderGlobalSearchSnippet(match, query)}</em>
      </span>
    </button>
  `).join("");
}

function renderGlobalSearchSnippet(match, query) {
  // Map normalized offsets back to the displayed text. Korean search removes
  // inter-syllable spaces and some letters expand when lowercased (e.g. İ).
  const text = match.text;
  let start = 0;
  let end = 0;
  let offset = 0;
  for (const char of text) {
    const omitted = char === " " &&
      /[가-힣]/.test(text[end - 1]) && /[가-힣]/.test(text[end + 1]);
    offset += omitted ? 0 : char.toLowerCase().length;
    end += char.length;
    if (offset <= match.start) start = end;
    if (offset >= match.start + query.length) break;
  }
  return [
    start > 48 ? "… " : "",
    escapeHtml(text.slice(Math.max(0, start - 48), start)),
    `<mark>${escapeHtml(text.slice(start, end))}</mark>`,
    escapeHtml(text.slice(end, end + 72)),
    end + 72 < text.length ? " …" : ""
  ].join("");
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
