const STORAGE_KEY = "jobTracker.jobs";

const STATUS_LABELS = {
  interested: "Interested",
  "reached-out": "Reached out",
  applied: "Applied",
  interviewing: "Interviewing",
  offer: "Offer",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

// Order of statuses in the list: lower numbers appear higher up.
const STATUS_ORDER = {
  offer: 0,
  interviewing: 1,
  applied: 2,
  "reached-out": 3,
  interested: 4,
  rejected: 5,
  withdrawn: 6,
};

const SOURCE_LABELS = {
  "warm-intro": "Warm intro",
  recruiter: "Recruiter",
  direct: "Direct application",
  approached: "Approached by them",
};

// Every field an opportunity has, with the value used when it is missing.
// Older saved opportunities only had company, role and status; they get these defaults.
const EMPTY_JOB = {
  company: "",
  role: "",
  status: "interested",
  location: "",
  source: "",
  contact: "",
  nextStep: "",
  nextStepDate: "",
  link: "",
  notes: "",
  dateAdded: "",
};

const form = document.getElementById("job-form");
const companyInput = document.getElementById("company");
const roleInput = document.getElementById("role");
const statusSelect = document.getElementById("status");
const errorMessage = document.getElementById("form-error");
const jobList = document.getElementById("job-list");
const emptyMessage = document.getElementById("empty-message");

let jobs = loadJobs();

// Ids of the cards that are opened up. Not saved: every card starts closed after a reload.
const expandedIds = new Set();

// A date as "YYYY-MM-DD" in the user's own time zone (the same format the date picker uses).
function toISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// "2026-12-06" -> "6 Dec 2026"
function formatDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Fill in any fields an older saved opportunity does not have yet, without changing the ones it does.
function upgradeJob(saved) {
  const job = { ...EMPTY_JOB, ...saved };
  if (!job.dateAdded) {
    // The id is the moment the opportunity was created, so it tells us the real date it was added.
    job.dateAdded = Number.isFinite(job.id) ? toISODate(new Date(job.id)) : toISODate(new Date());
  }
  return job;
}

function loadJobs() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved.map(upgradeJob) : [];
  } catch {
    return [];
  }
}

function saveJobs() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
}

// Turn what was typed in Link into a safe web address, or null if it cannot be one.
// Only http and https are allowed, so a link can never run code.
function toWebAddress(text) {
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// The line under company and role: "Next step: Call Anna · 12 Dec 2026", date in red if it has passed.
function renderNextStep(job) {
  const line = makeElement("span", "job-next");

  if (!job.nextStep && !job.nextStepDate) {
    line.classList.add("job-next-empty");
    line.textContent = "No next step set";
    return line;
  }

  line.append(makeElement("span", "job-next-label", "Next step: "));
  line.append(job.nextStep || "Not described");

  if (job.nextStepDate) {
    line.append(" · ");
    const date = makeElement("span", "job-next-date", formatDate(job.nextStepDate));
    // Today is not overdue; only dates before today are.
    if (job.nextStepDate < toISODate(new Date())) {
      date.classList.add("overdue");
      date.textContent += " (overdue)";
    }
    line.append(date);
  }

  return line;
}

// The fields shown when a card is opened up.
function renderExtra(job) {
  const extra = makeElement("dl", "job-extra");
  extra.id = `job-extra-${job.id}`;
  extra.hidden = !expandedIds.has(job.id);

  function addRow(label, value) {
    const row = makeElement("div", "job-extra-row");
    row.append(makeElement("dt", "", label));
    const dd = makeElement("dd");
    if (value instanceof Node) {
      dd.append(value);
    } else if (value) {
      dd.textContent = value;
    } else {
      dd.textContent = "—";
      dd.classList.add("job-extra-empty");
    }
    row.append(dd);
    extra.append(row);
    return row;
  }

  addRow("Location", job.location);
  addRow("Source", SOURCE_LABELS[job.source] || "");
  addRow("Contact person", job.contact);

  let link = job.link;
  const address = job.link ? toWebAddress(job.link) : null;
  if (address) {
    link = makeElement("a", "job-link", job.link);
    link.href = address;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  addRow("Link", link);

  addRow("Date added", job.dateAdded ? formatDate(job.dateAdded) : "");
  addRow("Notes", job.notes).classList.add("job-extra-notes");

  return extra;
}

function render() {
  jobList.innerHTML = "";

  // Sort a copy by status; jobs with the same status keep the order they were added in.
  // Unknown statuses (should not happen) go to the bottom instead of breaking the sort.
  const sortedJobs = [...jobs].sort(
    (a, b) => (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99)
  );

  for (const job of sortedJobs) {
    const isOpen = expandedIds.has(job.id);

    const item = makeElement("li", "job-item");
    item.dataset.status = job.status;
    item.dataset.id = job.id;

    const main = makeElement("div", "job-main");

    // The company/role/next step area is a real button, so the card can be opened with the keyboard too.
    const toggle = makeElement("button", "job-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.setAttribute("aria-controls", `job-extra-${job.id}`);

    const company = makeElement("span", "job-company", job.company);
    const role = makeElement("span", "job-role", job.role);
    toggle.append(company, role, renderNextStep(job));

    const actions = makeElement("div", "job-actions");

    const status = makeElement("select", `status status-${job.status}`);
    status.dataset.id = job.id;
    status.setAttribute("aria-label", `Status for ${job.role} at ${job.company}`);
    for (const [value, label] of Object.entries(STATUS_LABELS)) {
      const option = makeElement("option", "", label);
      option.value = value;
      option.selected = value === job.status;
      status.append(option);
    }

    const deleteButton = makeElement("button", "delete-button", "Delete");
    deleteButton.type = "button";
    deleteButton.dataset.id = job.id;
    deleteButton.setAttribute("aria-label", `Delete ${job.role} at ${job.company}`);

    actions.append(status, deleteButton);
    main.append(toggle, actions);
    item.append(main, renderExtra(job));
    jobList.append(item);
  }

  emptyMessage.hidden = jobs.length > 0;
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

  const values = form.elements;
  jobs.push({
    id: Date.now(),
    company,
    role,
    status: statusSelect.value,
    location: values.location.value.trim(),
    source: values.source.value,
    contact: values.contact.value.trim(),
    nextStep: values.nextStep.value.trim(),
    nextStepDate: values.nextStepDate.value,
    link: values.link.value.trim(),
    notes: values.notes.value.trim(),
    dateAdded: toISODate(new Date()),
  });
  saveJobs();
  render();

  form.reset();
  companyInput.focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  addJob();
});

// Text fields already submit the form on Enter. Dropdowns and the date picker do not,
// so handle those here. Notes is left alone: Enter there starts a new line.
form.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.matches("select, input[type='date']")) {
    event.preventDefault();
    addJob();
  }
});

// Status changes in the list.
jobList.addEventListener("change", (event) => {
  if (!event.target.matches("select.status")) return;
  const job = jobs.find((j) => String(j.id) === event.target.dataset.id);
  if (!job) return;
  job.status = event.target.value;
  saveJobs();
  render();
  // The list was rebuilt, so put focus back on this job's dropdown in its new spot.
  jobList.querySelector(`select.status[data-id="${job.id}"]`)?.focus();
});

// Clicks in the list: delete, or open/close a card.
jobList.addEventListener("click", (event) => {
  if (event.target.matches(".delete-button")) {
    const id = event.target.dataset.id;
    jobs = jobs.filter((j) => String(j.id) !== id);
    expandedIds.delete(Number(id));
    saveJobs();
    render();
    companyInput.focus();
    return;
  }

  // Clicking the dropdown, a link or the opened details should not close the card.
  if (event.target.closest("select, a, .job-extra")) return;

  const item = event.target.closest(".job-item");
  if (!item) return;
  const job = jobs.find((j) => String(j.id) === item.dataset.id);
  if (!job) return;

  // Open or close just this card, without rebuilding the list, so focus stays where it is.
  const isOpen = !expandedIds.has(job.id);
  if (isOpen) {
    expandedIds.add(job.id);
  } else {
    expandedIds.delete(job.id);
  }
  item.querySelector(".job-toggle").setAttribute("aria-expanded", String(isOpen));
  item.querySelector(".job-extra").hidden = !isOpen;
});

render();
