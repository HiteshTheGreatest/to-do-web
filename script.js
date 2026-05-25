const STORAGE_KEY = "task-board.tasks.v2";
const LEGACY_STORAGE_KEY = "task-board.tasks.v1";
const THEME_KEY = "task-board.theme";
const ACCENT_KEY = "task-board.accent";
const DENSITY_KEY = "task-board.density";
const SORT_KEY = "task-board.sort";
const TODAY = new Date().toISOString().slice(0, 10);
const STATUS_FLOW = ["todo", "doing", "complete"];
const ACCENT_OPTIONS = ["emerald", "ocean", "rose"];
const PRIORITY_WEIGHT = {
  high: 3,
  medium: 2,
  low: 1,
};

const columns = {
  todo: document.querySelector("#todoList"),
  doing: document.querySelector("#doingList"),
  complete: document.querySelector("#completeList"),
};

const counts = {
  todo: document.querySelector("#todoCount"),
  doing: document.querySelector("#doingCount"),
  complete: document.querySelector("#completeCount"),
};

const stats = {
  total: document.querySelector("#totalCount"),
  active: document.querySelector("#activeCount"),
  donePercent: document.querySelector("#donePercent"),
  overdue: document.querySelector("#overdueCount"),
  progressLabel: document.querySelector("#progressLabel"),
  progressFill: document.querySelector("#progressFill"),
};

const elements = {
  themeToggle: document.querySelector("#themeToggle"),
  densityToggle: document.querySelector("#densityToggle"),
  accentButtons: document.querySelectorAll("[data-accent]"),
  openTaskModal: document.querySelector("#openTaskModal"),
  closeTaskModal: document.querySelector("#closeTaskModal"),
  cancelTask: document.querySelector("#cancelTask"),
  clearComplete: document.querySelector("#clearComplete"),
  searchInput: document.querySelector("#searchInput"),
  priorityFilter: document.querySelector("#priorityFilter"),
  sortSelect: document.querySelector("#sortSelect"),
  taskModal: document.querySelector("#taskModal"),
  taskForm: document.querySelector("#taskForm"),
  modalTitle: document.querySelector("#modalTitle"),
  editingTaskId: document.querySelector("#editingTaskId"),
  taskTitle: document.querySelector("#taskTitle"),
  taskNotes: document.querySelector("#taskNotes"),
  taskStatus: document.querySelector("#taskStatus"),
  taskPriority: document.querySelector("#taskPriority"),
  taskDueDate: document.querySelector("#taskDueDate"),
  taskTemplate: document.querySelector("#taskTemplate"),
};

let tasks = loadTasks();
let draggedTaskId = null;

applySavedTheme();
applySavedAccent();
applySavedDensity();
applySavedSort();
renderTasks();

elements.themeToggle.addEventListener("click", toggleTheme);
elements.densityToggle.addEventListener("click", toggleDensity);
elements.accentButtons.forEach((button) => {
  button.addEventListener("click", () => setAccent(button.dataset.accent));
});
elements.openTaskModal.addEventListener("click", () => openTaskModal());
elements.closeTaskModal.addEventListener("click", closeTaskModal);
elements.cancelTask.addEventListener("click", closeTaskModal);
elements.searchInput.addEventListener("input", renderTasks);
elements.priorityFilter.addEventListener("change", renderTasks);
elements.sortSelect.addEventListener("change", () => {
  localStorage.setItem(SORT_KEY, elements.sortSelect.value);
  renderTasks();
});

elements.clearComplete.addEventListener("click", () => {
  if (!tasks.some((task) => task.status === "complete")) {
    return;
  }

  tasks = tasks.filter((task) => task.status !== "complete");
  saveAndRender();
});

elements.taskModal.addEventListener("click", (event) => {
  if (event.target === elements.taskModal) {
    closeTaskModal();
  }
});

elements.taskForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const title = elements.taskTitle.value.trim();
  if (!title) {
    elements.taskTitle.focus();
    return;
  }

  const existingTask = tasks.find((task) => task.id === elements.editingTaskId.value);
  const taskData = {
    title,
    notes: elements.taskNotes.value.trim(),
    status: elements.taskStatus.value,
    priority: elements.taskPriority.value,
    dueDate: elements.taskDueDate.value,
    updatedAt: Date.now(),
  };

  if (existingTask) {
    Object.assign(existingTask, taskData);
  } else {
    tasks.unshift({
      id: createTaskId(),
      createdAt: Date.now(),
      ...taskData,
    });
  }

  closeTaskModal();
  saveAndRender();
});

Object.values(columns).forEach((list) => {
  list.addEventListener("dragover", (event) => {
    event.preventDefault();
    list.classList.add("drag-over");
  });

  list.addEventListener("dragleave", () => {
    list.classList.remove("drag-over");
  });

  list.addEventListener("drop", (event) => {
    list.classList.remove("drag-over");
    const taskId = draggedTaskId || event.dataTransfer.getData("text/plain");
    const task = tasks.find((item) => item.id === taskId);

    if (task) {
      task.status = list.dataset.status;
      task.updatedAt = Date.now();
      saveAndRender();
    }
  });
});

function loadTasks() {
  const storedTasks = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);

  if (!storedTasks) {
    return [];
  }

  try {
    const parsedTasks = JSON.parse(storedTasks);

    if (!Array.isArray(parsedTasks)) {
      return [];
    }

    return parsedTasks
      .filter((task) => task.id && task.title && columns[task.status])
      .map(normalizeTask);
  } catch {
    return [];
  }
}

function saveAndRender() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  renderTasks();
}

function renderTasks() {
  const visibleTasks = getVisibleTasks();

  Object.values(columns).forEach((list) => {
    list.innerHTML = "";
  });

  visibleTasks.forEach((task) => {
    const card = createTaskCard(task);
    columns[task.status].append(card);
  });

  Object.keys(counts).forEach((status) => {
    counts[status].textContent = tasks.filter((task) => task.status === status).length;
  });

  updateStats();
}

function getVisibleTasks() {
  const query = elements.searchInput.value.trim().toLowerCase();
  const priority = elements.priorityFilter.value;

  return tasks
    .filter((task) => {
      const matchesQuery = `${task.title} ${task.notes}`.toLowerCase().includes(query);
      const matchesPriority = priority === "all" || task.priority === priority;
      return matchesQuery && matchesPriority;
    })
    .sort(sortTasks);
}

function updateStats() {
  const total = tasks.length;
  const complete = tasks.filter((task) => task.status === "complete").length;
  const percent = total ? Math.round((complete / total) * 100) : 0;

  stats.total.textContent = total;
  stats.active.textContent = total - complete;
  stats.donePercent.textContent = `${percent}%`;
  stats.overdue.textContent = tasks.filter(isOverdue).length;
  stats.progressLabel.textContent = `${complete} of ${total} complete`;
  stats.progressFill.style.width = `${percent}%`;
}

function createTaskCard(task) {
  const card = elements.taskTemplate.content.firstElementChild.cloneNode(true);
  const priority = card.querySelector(".priority-pill");
  const due = card.querySelector(".due-pill");
  const title = card.querySelector(".task-title");
  const notes = card.querySelector(".task-notes");
  const advanceButton = card.querySelector(".advance-task");
  const duplicateButton = card.querySelector(".duplicate-task");
  const editButton = card.querySelector(".edit-task");
  const deleteButton = card.querySelector(".delete-task");

  card.dataset.id = task.id;
  priority.textContent = task.priority;
  priority.classList.add(task.priority);
  due.textContent = formatDueDate(task.dueDate);
  due.hidden = !task.dueDate;
  due.classList.toggle("overdue", isOverdue(task));
  title.textContent = task.title;
  notes.textContent = task.notes;
  advanceButton.disabled = task.status === "complete";
  advanceButton.title = task.status === "complete" ? "Already complete" : "Move forward";

  card.addEventListener("dragstart", (event) => {
    draggedTaskId = task.id;
    event.dataTransfer.setData("text/plain", task.id);
    event.dataTransfer.effectAllowed = "move";
    card.classList.add("dragging");
  });

  card.addEventListener("dragend", () => {
    draggedTaskId = null;
    card.classList.remove("dragging");
  });

  editButton.addEventListener("click", () => {
    openTaskModal(task);
  });

  advanceButton.addEventListener("click", () => {
    advanceTask(task);
  });

  duplicateButton.addEventListener("click", () => {
    duplicateTask(task);
  });

  deleteButton.addEventListener("click", () => {
    tasks = tasks.filter((item) => item.id !== task.id);
    saveAndRender();
  });

  return card;
}

function sortTasks(taskA, taskB) {
  const sortBy = elements.sortSelect.value;

  if (sortBy === "title") {
    return taskA.title.localeCompare(taskB.title);
  }

  if (sortBy === "priority") {
    return PRIORITY_WEIGHT[taskB.priority] - PRIORITY_WEIGHT[taskA.priority] || taskB.updatedAt - taskA.updatedAt;
  }

  if (sortBy === "due") {
    const dueA = taskA.dueDate || "9999-12-31";
    const dueB = taskB.dueDate || "9999-12-31";
    return dueA.localeCompare(dueB) || taskB.updatedAt - taskA.updatedAt;
  }

  return taskB.updatedAt - taskA.updatedAt;
}

function advanceTask(task) {
  const currentIndex = STATUS_FLOW.indexOf(task.status);
  const nextStatus = STATUS_FLOW[currentIndex + 1];

  if (!nextStatus) {
    return;
  }

  task.status = nextStatus;
  task.updatedAt = Date.now();
  saveAndRender();
}

function duplicateTask(task) {
  tasks.unshift({
    ...task,
    id: createTaskId(),
    title: `${task.title} Copy`,
    status: "todo",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  saveAndRender();
}

function normalizeTask(task) {
  const priorityOptions = ["high", "medium", "low"];

  return {
    id: task.id,
    title: String(task.title),
    notes: task.notes ? String(task.notes) : "",
    status: columns[task.status] ? task.status : "todo",
    priority: priorityOptions.includes(task.priority) ? task.priority : "medium",
    dueDate: task.dueDate || "",
    createdAt: task.createdAt || Date.now(),
    updatedAt: task.updatedAt || task.createdAt || Date.now(),
  };
}

function openTaskModal(task = null) {
  const isEditing = Boolean(task);

  elements.modalTitle.textContent = isEditing ? "Edit Task" : "New Task";
  elements.editingTaskId.value = task?.id || "";
  elements.taskTitle.value = task?.title || "";
  elements.taskNotes.value = task?.notes || "";
  elements.taskStatus.value = task?.status || "todo";
  elements.taskPriority.value = task?.priority || "medium";
  elements.taskDueDate.value = task?.dueDate || "";

  elements.taskModal.showModal();
  elements.taskTitle.focus();
}

function closeTaskModal() {
  elements.taskForm.reset();
  elements.editingTaskId.value = "";
  elements.taskModal.close();
}

function applySavedTheme() {
  const savedTheme = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = savedTheme || (prefersDark ? "dark" : "light");

  document.documentElement.dataset.theme = theme;
  updateThemeLabel(theme);
}

function applySavedAccent() {
  const savedAccent = localStorage.getItem(ACCENT_KEY);
  setAccent(ACCENT_OPTIONS.includes(savedAccent) ? savedAccent : "emerald", false);
}

function setAccent(accent, shouldStore = true) {
  const nextAccent = ACCENT_OPTIONS.includes(accent) ? accent : "emerald";

  document.documentElement.dataset.accent = nextAccent;

  elements.accentButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.accent === nextAccent);
  });

  if (shouldStore) {
    localStorage.setItem(ACCENT_KEY, nextAccent);
  }
}

function applySavedDensity() {
  const density = localStorage.getItem(DENSITY_KEY) || "comfortable";

  document.documentElement.dataset.density = density;
  updateDensityLabel(density);
}

function toggleDensity() {
  const nextDensity = document.documentElement.dataset.density === "compact" ? "comfortable" : "compact";

  document.documentElement.dataset.density = nextDensity;
  localStorage.setItem(DENSITY_KEY, nextDensity);
  updateDensityLabel(nextDensity);
}

function updateDensityLabel(density) {
  elements.densityToggle.setAttribute(
    "aria-label",
    density === "compact" ? "Use comfortable layout" : "Use compact layout",
  );
}

function applySavedSort() {
  const savedSort = localStorage.getItem(SORT_KEY);

  if (savedSort && Array.from(elements.sortSelect.options).some((option) => option.value === savedSort)) {
    elements.sortSelect.value = savedSort;
  }
}

function toggleTheme() {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";

  document.documentElement.dataset.theme = nextTheme;
  localStorage.setItem(THEME_KEY, nextTheme);
  updateThemeLabel(nextTheme);
}

function updateThemeLabel(theme) {
  elements.themeToggle.setAttribute(
    "aria-label",
    theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
  );
}

function formatDueDate(value) {
  if (!value) {
    return "";
  }

  const date = new Date(`${value}T00:00:00`);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function isOverdue(task) {
  return task.dueDate && task.dueDate < TODAY && task.status !== "complete";
}

function createTaskId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  return `task-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
