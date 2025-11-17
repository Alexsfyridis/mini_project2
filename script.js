// =========================
// Data model: Course class
// =========================

class Course {
  constructor(raw) {
    this.id = raw.id ?? "";
    this.title = raw.title ?? "";
    this.department = raw.department ?? "";
    this.level = Number(raw.level) || 0;
    this.credits = Number(raw.credits) || 0;
    this.instructor = raw.instructor ?? "";
    this.description = raw.description ?? "";
    this.semester = raw.semester ?? "";
  }

  /**
   * Return a normalized numeric "semester value" so that
   * we can sort by posted time correctly.
   *
   * We expect formats like: "Fall 2025", "Summer 2025", "Winter 2026".
   * Winter < Summer < Fall for the same year.
   */
  getSemesterValue() {
    if (!this.semester || typeof this.semester !== "string") {
      return -Infinity;
    }

    const parts = this.semester.trim().split(/\s+/);
    if (parts.length !== 2) return -Infinity;

    const term = parts[0].toLowerCase();
    const year = Number(parts[1]);

    if (!Number.isFinite(year)) return -Infinity;

    let order;
    switch (term) {
      case "winter":
        order = 1;
        break;
      case "summer":
        order = 2;
        break;
      case "fall":
        order = 3;
        break;
      default:
        // Unknown term
        order = 0;
    }

    // Year is the main part, term is the "decimal"
    // Example: 2025 + 0.1 (Winter), 2025 + 0.2 (Summer), 2025 + 0.3 (Fall)
    return year + order / 10;
  }

  /**
   * Returns a short label used in the list.
   */
  getListLabel() {
    return `${this.id} – ${this.title}`;
  }
}

// =========================
// Global state
// =========================

let allCourses = [];
let filteredCourses = [];

// DOM elements
const fileInput = document.getElementById("fileInput");
const departmentFilter = document.getElementById("departmentFilter");
const levelFilter = document.getElementById("levelFilter");
const semesterFilter = document.getElementById("semesterFilter");
const sortSelect = document.getElementById("sortSelect");
const courseListEl = document.getElementById("courseList");
const courseDetailsEl = document.getElementById("courseDetails");
const messageAreaEl = document.getElementById("messageArea");
const courseCountEl = document.getElementById("courseCount");

// =========================
// Helper: messaging
// =========================

function showStatus(message) {
  messageAreaEl.innerHTML = "";
  const p = document.createElement("p");
  p.className = "status";
  p.textContent = message;
  messageAreaEl.appendChild(p);
}

function showError(message) {
  messageAreaEl.innerHTML = "";
  const p = document.createElement("p");
  p.className = "error";
  p.textContent = message;
  messageAreaEl.appendChild(p);
}

function clearMessages() {
  messageAreaEl.innerHTML = `<p class="placeholder">No messages.</p>`;
}

// =========================
// File loading
// =========================

function handleFileChange(event) {
  const file = event.target.files?.[0];

  if (!file) {
    showError("No file selected. Please choose a JSON file.");
    allCourses = [];
    filteredCourses = [];
    renderCourseList([]);
    renderCourseDetails(null);
    disableControls();
    updateCourseCount();
    return;
  }

  const reader = new FileReader();

  reader.onload = (e) => {
    try {
      const text = e.target.result;
      const data = JSON.parse(text);

      if (!Array.isArray(data)) {
        throw new Error("JSON root must be an array of courses.");
      }

      allCourses = data.map((raw) => new Course(raw));
      filteredCourses = [...allCourses];

      if (allCourses.length === 0) {
        showError("The file loaded successfully but contained no course data.");
        renderCourseList([]);
        renderCourseDetails(null);
        disableControls();
        updateCourseCount();
        return;
      }

      buildFilterDropdowns(allCourses);
      enableControls();
      applyFiltersAndSort();

      showStatus(
        `Loaded ${allCourses.length} course(s) successfully. Use filters and sorting to explore them.`
      );
    } catch (err) {
      allCourses = [];
      filteredCourses = [];
      renderCourseList([]);
      renderCourseDetails(null);
      disableControls();
      updateCourseCount();
      showError(`Could not parse file as course data: ${err.message}`);
    }
  };

  reader.onerror = () => {
    allCourses = [];
    filteredCourses = [];
    renderCourseList([]);
    renderCourseDetails(null);
    disableControls();
    updateCourseCount();
    showError("An error occurred while reading the file.");
  };

  reader.readAsText(file);
}

// =========================
// Filter dropdown generation
// =========================

function uniqueValues(array) {
  return [...new Set(array)];
}

function buildFilterDropdowns(courses) {
  // Use map to collect properties, then Set for uniqueness
  const departmentValues = uniqueValues(
    courses.map((c) => c.department).filter(Boolean)
  ).sort((a, b) => a.localeCompare(b));

  const levelValues = uniqueValues(courses.map((c) => c.level).filter(Boolean))
    .sort((a, b) => a - b)
    .map((n) => String(n));

  const semesterValues = uniqueValues(
    courses.map((c) => c.semester).filter(Boolean)
  ).sort((a, b) => a.localeCompare(b));

  // Populate Department
  departmentFilter.innerHTML = `<option value="all">All Departments</option>`;
  departmentValues.forEach((dep) => {
    const option = document.createElement("option");
    option.value = dep;
    option.textContent = dep;
    departmentFilter.appendChild(option);
  });

  // Populate Level
  levelFilter.innerHTML = `<option value="all">All Levels</option>`;
  levelValues.forEach((lvl) => {
    const option = document.createElement("option");
    option.value = lvl;
    option.textContent = lvl;
    levelFilter.appendChild(option);
  });

  // Populate Semester
  semesterFilter.innerHTML = `<option value="all">All Semesters</option>`;
  semesterValues.forEach((sem) => {
    const option = document.createElement("option");
    option.value = sem;
    option.textContent = sem;
    semesterFilter.appendChild(option);
  });
}

// =========================
// Filtering & sorting
// =========================

function applyFiltersAndSort() {
  if (!allCourses.length) {
    renderCourseList([]);
    renderCourseDetails(null);
    updateCourseCount();
    return;
  }

  const deptValue = departmentFilter.value;
  const levelValue = levelFilter.value;
  const semesterValue = semesterFilter.value;

  // Use filter array method (required in rubric)
  filteredCourses = allCourses.filter((course) => {
    if (deptValue !== "all" && course.department !== deptValue) {
      return false;
    }
    if (levelValue !== "all" && String(course.level) !== levelValue) {
      return false;
    }
    if (semesterValue !== "all" && course.semester !== semesterValue) {
      return false;
    }
    return true;
  });

  sortCourses();
  renderCourseList(filteredCourses);
  renderCourseDetails(null); // Clear details when filters change
  updateCourseCount();

  if (!filteredCourses.length) {
    showStatus(
      "No courses match the selected filter combination. Try changing or clearing some filters."
    );
  } else {
    clearMessages();
  }
}

function sortCourses() {
  const mode = sortSelect.value;

  filteredCourses.sort((a, b) => {
    switch (mode) {
      case "title-asc":
        return a.title.localeCompare(b.title);
      case "title-desc":
        return b.title.localeCompare(a.title);
      case "id-asc":
        return a.id.localeCompare(b.id);
      case "id-desc":
        return b.id.localeCompare(a.id);
      case "semester-newest": {
        const av = a.getSemesterValue();
        const bv = b.getSemesterValue();
        return bv - av; // newest first
      }
      case "semester-oldest": {
        const av2 = a.getSemesterValue();
        const bv2 = b.getSemesterValue();
        return av2 - bv2; // oldest first
      }
      default:
        return 0;
    }
  });
}

// =========================
// Rendering
// =========================

function renderCourseList(courses) {
  courseListEl.innerHTML = "";

  if (!courses || courses.length === 0) {
    const p = document.createElement("p");
    p.className = "placeholder";
    p.textContent = "No courses to display. Load data and/or adjust filters.";
    courseListEl.appendChild(p);
    return;
  }

  courses.forEach((course) => {
    const card = document.createElement("article");
    card.className = "course-card";
    card.tabIndex = 0;
    card.dataset.id = course.id;

    card.innerHTML = `
      <h3>${course.getListLabel()}</h3>
      <p class="course-meta">${course.department} · Level ${
      course.level
    } · ${course.credits} credit${course.credits === 1 ? "" : "s"}</p>
      <p class="course-semester">${course.semester}</p>
    `;

    card.addEventListener("click", () => {
      renderCourseDetails(course);
    });

    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        renderCourseDetails(course);
      }
    });

    courseListEl.appendChild(card);
  });
}

function renderCourseDetails(course) {
  courseDetailsEl.innerHTML = "";

  if (!course) {
    const p = document.createElement("p");
    p.className = "placeholder";
    p.textContent = "Select a course from the list to see full details.";
    courseDetailsEl.appendChild(p);
    return;
  }

  const heading = document.createElement("h3");
  heading.textContent = `${course.id} – ${course.title}`;

  const dl = document.createElement("dl");
  dl.innerHTML = `
    <dt>Department</dt>
    <dd>${course.department}</dd>
    <dt>Level</dt>
    <dd>${course.level}</dd>
    <dt>Credits</dt>
    <dd>${course.credits}</dd>
    <dt>Instructor</dt>
    <dd>${course.instructor}</dd>
    <dt>Semester</dt>
    <dd>${course.semester}</dd>
  `;

  const description = document.createElement("p");
  description.className = "description";
  description.textContent = course.description || "No description provided.";

  courseDetailsEl.appendChild(heading);
  courseDetailsEl.appendChild(dl);
  courseDetailsEl.appendChild(description);
}

function updateCourseCount() {
  const count = filteredCourses.length || 0;
  courseCountEl.textContent =
    count === 1 ? "1 course" : `${count} courses`;
}

// =========================
// Enable / disable controls
// =========================

function disableControls() {
  departmentFilter.disabled = true;
  levelFilter.disabled = true;
  semesterFilter.disabled = true;
  sortSelect.disabled = true;
}

function enableControls() {
  departmentFilter.disabled = false;
  levelFilter.disabled = false;
  semesterFilter.disabled = false;
  sortSelect.disabled = false;
}

// =========================
// Event bindings
// =========================

if (fileInput) {
  fileInput.addEventListener("change", handleFileChange);
}

if (departmentFilter) {
  departmentFilter.addEventListener("change", applyFiltersAndSort);
}
if (levelFilter) {
  levelFilter.addEventListener("change", applyFiltersAndSort);
}
if (semesterFilter) {
  semesterFilter.addEventListener("change", applyFiltersAndSort);
}
if (sortSelect) {
  sortSelect.addEventListener("change", () => {
    sortCourses();
    renderCourseList(filteredCourses);
  });
}

// Initial state
disableControls();
updateCourseCount();