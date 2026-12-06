const STORAGE_KEY = "jobTracker.jobs";

const STATUS_LABELS = {
  interested: "Interested",
  applied: "Applied",
  interviewing: "Interviewing",
  offer: "Offer",
  rejected: "Rejected",
};

// Order of statuses in the list: lower numbers appear higher up.
const STATUS_ORDER = {
  offer: 0,
  interviewing: 1,
  applied: 2,
  interested: 3,
  rejected: 4,
};

const form = document.getElementById("job-form");
const companyInput = document.getElementById("company");
const roleInput = document.getElementById("role");
const statusSelect = document.getElementById("status");
const errorMessage = document.getElementById("form-error");
const jobList = document.getElementById("job-list");
const emptyMessage = document.getElementById("empty-message");
const filterBar = document.getElementById("filter-bar");

let jobs = loadJobs();

// Which status the list shows: "all" or one of the STATUS_LABELS keys.
let currentFilter = "all";

function loadJobs() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveJobs() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
}

function render() {
  jobList.innerHTML = "";

  // Keep only the jobs that match the chosen filter.
  const visibleJobs =
    currentFilter === "all"
      ? jobs
      : jobs.filter((job) => job.status === currentFilter);

  // Sort a copy by status; jobs with the same status keep the order they were added in.
  const sortedJobs = [...visibleJobs].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
  );

  for (const job of sortedJobs) {
    const item = document.createElement("li");
    item.className = "job-item";
    item.dataset.status = job.status;

    const details = document.createElement("div");
    details.className = "job-details";

    const company = document.createElement("div");
    company.className = "job-company";
    company.textContent = job.company;

    const role = document.createElement("div");
    role.className = "job-role";
    role.textContent = job.role;

    details.append(company, role);

    const actions = document.createElement("div");
    actions.className = "job-actions";

    const status = document.createElement("select");
    status.className = `status status-${job.status}`;
    status.dataset.id = job.id;
    status.setAttribute("aria-label", `Status for ${job.role} at ${job.company}`);
    for (const [value, label] of Object.entries(STATUS_LABELS)) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      option.selected = value === job.status;
      status.append(option);
    }

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-button";
    deleteButton.dataset.id = job.id;
    deleteButton.textContent = "Delete";
    deleteButton.setAttribute("aria-label", `Delete ${job.role} at ${job.company}`);

    actions.append(status, deleteButton);
    item.append(details, actions);
    jobList.append(item);
  }

  // Highlight the active filter button.
  for (const button of filterBar.querySelectorAll(".filter-button")) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === currentFilter));
  }

  // The filter is only useful once there is something to filter.
  filterBar.hidden = jobs.length === 0;

  if (jobs.length === 0) {
    emptyMessage.textContent = "No opportunities yet, add your first one above.";
  } else {
    emptyMessage.textContent = `No opportunities with status "${STATUS_LABELS[currentFilter]}".`;
  }
  emptyMessage.hidden = sortedJobs.length > 0;
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.hidden = true;
  companyInput.removeAttribute("aria-invalid");
  roleInput.removeAttribute("aria-invalid");
}

function addJob() {
  const company = companyInput.value.trim();
  const role = roleInput.value.trim();

  clearError();

  if (!company || !role) {
    if (!company) companyInput.setAttribute("aria-invalid", "true");
    if (!role) roleInput.setAttribute("aria-invalid", "true");
    showError("Please fill in both Company and Role.");
    (company ? roleInput : companyInput).focus();
    return;
  }

  jobs.push({
    id: Date.now(),
    company,
    role,
    status: statusSelect.value,
  });
  // If the new job would be hidden by the current filter, switch back to All so it shows up.
  if (currentFilter !== "all" && currentFilter !== statusSelect.value) {
    currentFilter = "all";
  }
  saveJobs();
  render();

  form.reset();
  companyInput.focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  addJob();
});

// Text fields already submit the form on Enter; the dropdown does not, so handle it here.
statusSelect.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    addJob();
  }
});

// Status changes and deletes in the list.
jobList.addEventListener("change", (event) => {
  if (!event.target.matches("select.status")) return;
  const job = jobs.find((j) => String(j.id) === event.target.dataset.id);
  if (!job) return;
  job.status = event.target.value;
  saveJobs();
  render();
  // The list was rebuilt, so put focus back on this job's dropdown in its new spot.
  // If the job no longer matches the filter it is gone from the list, so focus the filter instead.
  const dropdown = jobList.querySelector(`select.status[data-id="${job.id}"]`);
  if (dropdown) {
    dropdown.focus();
  } else {
    filterBar.querySelector(`[data-filter="${currentFilter}"]`).focus();
  }
});

filterBar.addEventListener("click", (event) => {
  const button = event.target.closest(".filter-button");
  if (!button) return;
  currentFilter = button.dataset.filter;
  render();
});

jobList.addEventListener("click", (event) => {
  if (!event.target.matches(".delete-button")) return;
  jobs = jobs.filter((j) => String(j.id) !== event.target.dataset.id);
  saveJobs();
  render();
  companyInput.focus();
});

render();
