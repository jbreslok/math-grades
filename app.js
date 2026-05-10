const storageKey = "math-grades-v1";
const googleClientId = "15764967042-570ha4q4r1u1pp9f0d52239aspf0erqd.apps.googleusercontent.com";
const classroomScope = [
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.me.readonly"
].join(" ");

const sampleGrades = [
  { id: crypto.randomUUID(), title: "Algebra Quiz", type: "Quiz", score: 45, max: 50, date: "2026-05-08" },
  { id: crypto.randomUUID(), title: "Unit Test 3", type: "Test", score: 88, max: 100, date: "2026-05-03" },
  { id: crypto.randomUUID(), title: "Algebra Quiz", type: "Quiz", score: 40, max: 50, date: "2026-04-29" },
  { id: crypto.randomUUID(), title: "Unit Test 2", type: "Test", score: 92, max: 100, date: "2026-04-24" },
  { id: crypto.randomUUID(), title: "Algebra Quiz", type: "Quiz", score: 47, max: 50, date: "2026-04-20" }
];

const icons = {
  quiz: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l5-1 10-10-4-4L5 15zM13 7l4 4M5 20h14" /></svg>',
  test: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l4 4v14H7zM14 3v5h4M10 12h5M10 16h5" /></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l5-1 10-10-4-4L5 15zM13 7l4 4" /></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3" /></svg>'
};

const state = {
  grades: loadGrades(),
  editingId: null,
  showingAll: false,
  accessToken: "",
  tokenClient: null,
  syncing: false
};

const form = document.querySelector("#gradeForm");
const titleInput = document.querySelector("#titleInput");
const dateInput = document.querySelector("#dateInput");
const scoreInput = document.querySelector("#scoreInput");
const maxInput = document.querySelector("#maxInput");
const averageValue = document.querySelector("#averageValue");
const averageCount = document.querySelector("#averageCount");
const gradeList = document.querySelector("#gradeList");
const miniChart = document.querySelector("#miniChart");
const rangeFilter = document.querySelector("#rangeFilter");
const submitLabel = document.querySelector("#submitLabel");
const highestValue = document.querySelector("#highestValue");
const lowestValue = document.querySelector("#lowestValue");
const footerAverage = document.querySelector("#footerAverage");
const viewAll = document.querySelector("#viewAll");
const clearAll = document.querySelector("#clearAll");
const classroomButton = document.querySelector("#classroomButton");
const classroomStatus = document.querySelector("#classroomStatus");

dateInput.valueAsDate = new Date();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const score = Number(scoreInput.value);
  const max = Number(maxInput.value);

  if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0 || score < 0) {
    maxInput.setCustomValidity("Use a max score greater than zero.");
    maxInput.reportValidity();
    return;
  }

  maxInput.setCustomValidity("");

  const grade = {
    id: state.editingId || crypto.randomUUID(),
    title: titleInput.value.trim(),
    type: new FormData(form).get("type"),
    score,
    max,
    date: dateInput.value
  };

  if (state.editingId) {
    state.grades = state.grades.map((item) => (item.id === state.editingId ? grade : item));
  } else {
    state.grades = [grade, ...state.grades];
  }

  state.editingId = null;
  submitLabel.textContent = "Add Grade";
  form.reset();
  dateInput.valueAsDate = new Date();
  saveGrades();
  render();
});

rangeFilter.addEventListener("change", render);
document.querySelector("#focusAdd").addEventListener("click", () => titleInput.focus());

viewAll.addEventListener("click", () => {
  state.showingAll = !state.showingAll;
  render();
});

clearAll.addEventListener("click", () => {
  if (!state.grades.length) return;
  const ok = confirm("Clear all saved grades?");
  if (!ok) return;
  state.grades = [];
  state.editingId = null;
  saveGrades();
  render();
});

classroomButton.addEventListener("click", () => {
  if (state.syncing) return;
  if (!window.google?.accounts?.oauth2) {
    setClassroomStatus("Google sign-in is still loading. Try again in a moment.", true);
    return;
  }

  if (!state.tokenClient) {
    state.tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: googleClientId,
      scope: classroomScope,
      callback: async (response) => {
        if (response.error) {
          setClassroomStatus("Google did not approve access. Check your Classroom account permissions.", true);
          return;
        }

        state.accessToken = response.access_token;
        await importClassroomGrades();
      }
    });
  }

  state.tokenClient.requestAccessToken({ prompt: state.accessToken ? "" : "consent" });
});

gradeList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const grade = state.grades.find((item) => item.id === button.dataset.id);
  if (!grade) return;

  if (button.dataset.action === "delete") {
    state.grades = state.grades.filter((item) => item.id !== grade.id);
    saveGrades();
    render();
    return;
  }

  state.editingId = grade.id;
  titleInput.value = grade.title;
  dateInput.value = grade.date;
  scoreInput.value = grade.score;
  maxInput.value = grade.max;
  form.querySelector(`input[name="type"][value="${grade.type}"]`).checked = true;
  submitLabel.textContent = "Update Grade";
  titleInput.focus();
});

function loadGrades() {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return sampleGrades;

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : sampleGrades;
  } catch {
    return sampleGrades;
  }
}

function saveGrades() {
  localStorage.setItem(storageKey, JSON.stringify(state.grades));
}

async function importClassroomGrades() {
  state.syncing = true;
  classroomButton.disabled = true;
  setClassroomStatus("Checking Google Classroom for returned math quizzes and tests...");

  try {
    const courses = await classroomFetch("https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE");
    const activeCourses = courses.courses || [];
    const imported = [];

    for (const course of activeCourses) {
      const workUrl = `https://classroom.googleapis.com/v1/courses/${course.id}/courseWork?courseWorkStates=PUBLISHED&pageSize=100`;
      const workResponse = await classroomFetch(workUrl);
      const workItems = (workResponse.courseWork || []).filter((work) => isLikelyMathGrade(course, work));

      for (const work of workItems) {
        if (!work.maxPoints) continue;

        const submissionsUrl = `https://classroom.googleapis.com/v1/courses/${course.id}/courseWork/${work.id}/studentSubmissions?userId=me&pageSize=20`;
        const submissionsResponse = await classroomFetch(submissionsUrl);
        const submission = (submissionsResponse.studentSubmissions || []).find((item) => item.assignedGrade != null || item.draftGrade != null);
        if (!submission) continue;

        const score = Number(submission.assignedGrade ?? submission.draftGrade);
        const max = Number(work.maxPoints);
        if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0) continue;

        imported.push({
          id: `classroom-${course.id}-${work.id}`,
          sourceId: `classroom:${course.id}:${work.id}`,
          source: "Google Classroom",
          title: work.title,
          type: inferGradeType(work.title),
          score,
          max,
          date: toDateInputValue(work.dueDate) || toDateInputValue(work.updateTime) || toDateInputValue(work.creationTime) || new Date().toISOString().slice(0, 10)
        });
      }
    }

    mergeImportedGrades(imported);
    saveGrades();
    render();

    if (imported.length) {
      setClassroomStatus(`Imported ${imported.length} Classroom grade${imported.length === 1 ? "" : "s"}. Existing imports were updated.`);
    } else {
      setClassroomStatus("No returned math quiz/test grades were found yet. Manual grades still work.");
    }
  } catch (error) {
    console.error(error);
    setClassroomStatus(readClassroomError(error), true);
  } finally {
    state.syncing = false;
    classroomButton.disabled = false;
  }
}

async function classroomFetch(url) {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${state.accessToken}`
    }
  });

  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new Error(details.error?.message || `Google Classroom request failed with ${response.status}.`);
  }

  return response.json();
}

function isLikelyMathGrade(course, work) {
  const haystack = `${course.name || ""} ${course.section || ""} ${work.title || ""}`.toLowerCase();
  const mathWords = ["math", "algebra", "geometry", "calculus", "precalc", "trigonometry", "statistics"];
  const gradeWords = ["quiz", "test", "exam", "assessment"];
  const mathCourse = mathWords.some((word) => haystack.includes(word));
  const gradedWork = gradeWords.some((word) => (work.title || "").toLowerCase().includes(word));

  return work.maxPoints && (mathCourse || gradedWork) && gradedWork;
}

function inferGradeType(title) {
  return /test|exam|assessment/i.test(title) ? "Test" : "Quiz";
}

function toDateInputValue(value) {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  if (value.year && value.month && value.day) {
    return `${value.year}-${String(value.month).padStart(2, "0")}-${String(value.day).padStart(2, "0")}`;
  }
  return "";
}

function mergeImportedGrades(imported) {
  const importedBySource = new Map(imported.map((grade) => [grade.sourceId, grade]));
  const existingManual = state.grades.filter((grade) => !grade.sourceId || !importedBySource.has(grade.sourceId));
  const existingImportedSources = new Set(state.grades.filter((grade) => grade.sourceId).map((grade) => grade.sourceId));
  const updates = state.grades
    .filter((grade) => grade.sourceId && importedBySource.has(grade.sourceId))
    .map((grade) => ({ ...grade, ...importedBySource.get(grade.sourceId), id: grade.id }));
  const additions = imported.filter((grade) => !existingImportedSources.has(grade.sourceId));

  state.grades = [...additions, ...updates, ...existingManual];
}

function setClassroomStatus(message, isError = false) {
  classroomStatus.textContent = message;
  classroomStatus.classList.toggle("error", isError);
  classroomButton.querySelector("span").textContent = state.accessToken ? "Sync" : "Connect";
}

function readClassroomError(error) {
  const message = error.message || "";
  if (/access|permission|denied|forbidden|insufficient/i.test(message)) {
    return "Google blocked Classroom access. Your school account may need admin approval for this app.";
  }
  return "Classroom sync failed. Check the OAuth scopes, GitHub Pages URL, and Classroom API setup.";
}

function getFilteredGrades() {
  const filter = rangeFilter.value;
  if (filter === "all") return state.grades;
  return state.grades.filter((grade) => grade.type.toLowerCase() === filter);
}

function percent(grade) {
  return (grade.score / grade.max) * 100;
}

function average(grades) {
  if (!grades.length) return 0;
  const earned = grades.reduce((sum, grade) => sum + grade.score, 0);
  const possible = grades.reduce((sum, grade) => sum + grade.max, 0);
  return possible > 0 ? (earned / possible) * 100 : 0;
}

function formatPercent(value) {
  if (!Number.isFinite(value)) return "0%";
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

function formatDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function render() {
  const filtered = getFilteredGrades();
  const allAverage = average(filtered);
  const sorted = [...filtered].sort((a, b) => new Date(b.date) - new Date(a.date));
  const visible = state.showingAll ? sorted : sorted.slice(0, 5);
  const percents = filtered.map(percent);

  averageValue.textContent = formatPercent(allAverage);
  averageCount.textContent = `${filtered.length}/${state.grades.length} Grades`;
  highestValue.textContent = percents.length ? formatPercent(Math.max(...percents)) : "0%";
  lowestValue.textContent = percents.length ? formatPercent(Math.min(...percents)) : "0%";
  footerAverage.textContent = formatPercent(allAverage);
  viewAll.hidden = sorted.length <= 5;
  viewAll.textContent = state.showingAll ? "Show Recent Grades" : "View All Grades";

  renderChart(sorted);
  renderList(visible);
}

function renderChart(grades) {
  const oldest = [...grades].reverse().slice(-12);
  miniChart.innerHTML = "";

  if (!oldest.length) {
    miniChart.innerHTML = '<p class="empty-state">Add a grade to start your trend.</p>';
    return;
  }

  oldest.forEach((grade, index) => {
    const bar = document.createElement("span");
    const height = Math.max(10, Math.min(100, percent(grade)));
    bar.className = "bar";
    bar.style.height = `${height}%`;
    if (index === 0 || index === oldest.length - 1 || index === Math.floor(oldest.length / 2)) {
      bar.dataset.label = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(`${grade.date}T12:00:00`));
    }
    miniChart.append(bar);
  });
}

function renderList(grades) {
  if (!grades.length) {
    gradeList.innerHTML = '<p class="empty-state">No grades yet. Add your next quiz or test above.</p>';
    return;
  }

  gradeList.innerHTML = grades
    .map((grade) => {
      const gradePercent = formatPercent(percent(grade));
      const icon = grade.type === "Test" ? icons.test : icons.quiz;
      return `
        <article class="grade-row" data-type="${grade.type}">
          <div class="grade-icon">${icon}</div>
          <div>
            <p class="grade-title">${escapeHtml(grade.title)}</p>
            <p class="grade-meta">${grade.type} &bull; ${formatDate(grade.date)}${grade.source ? ` &bull; ${escapeHtml(grade.source)}` : ""}</p>
          </div>
          <div class="grade-score">
            <strong>${grade.score} / ${grade.max}</strong>
            <span>${gradePercent}</span>
          </div>
          <button class="row-button" type="button" data-action="edit" data-id="${grade.id}" aria-label="Edit ${escapeHtml(grade.title)}">${icons.edit}</button>
          <button class="row-button delete" type="button" data-action="delete" data-id="${grade.id}" aria-label="Delete ${escapeHtml(grade.title)}">${icons.trash}</button>
        </article>
      `;
    })
    .join("");
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => {
    const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return entities[char];
  });
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js");
  });
}

render();
