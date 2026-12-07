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

// ======================================================================
// Sources tab: the channels jobs come through (platforms and recruiters)
// ======================================================================

const SOURCES_KEY = "jobTracker.sources";
const ACTIVE_TAB_KEY = "jobTracker.activeTab";
const SOURCE_FILTER_KEY = "jobTracker.sourceFilter";

// Everything that differs between the two types of source.
// staleAfterDays: a source needs attention when its date is this many days ago or longer (or never set).
const SOURCE_TYPES = {
  platform: {
    label: "Platform",
    plural: "platforms",
    staleAfterDays: 7,
    dateLabel: "Last checked",
    neverText: "Never checked",
    buttonText: "Checked today",
    buttonVerb: "checked",
    staleText: "Needs checking",
  },
  recruiter: {
    label: "Recruiter",
    plural: "recruiters",
    staleAfterDays: 28,
    dateLabel: "Last contact",
    neverText: "No contact yet",
    buttonText: "Contacted today",
    buttonVerb: "contacted",
    staleText: "Time to get in touch",
  },
};

// Every field a source has, with the value used when it is missing.
// Sources saved before types existed get type "platform" from here.
// lastChecked holds "last checked" for platforms and "last contact" for recruiters.
const EMPTY_SOURCE = {
  type: "platform",
  name: "",
  link: "",
  agency: "",
  focusArea: "",
  introCallDone: false,
  notes: "",
  lastChecked: "",
};

// What the Sources tab starts with the very first time.
const STARTER_SOURCES = [
  { ...EMPTY_SOURCE, id: 1, name: "LinkedIn", link: "https://www.linkedin.com/jobs/" },
];

const sourceForm = document.getElementById("source-form");
const sourceNameInput = document.getElementById("source-name");
const sourceError = document.getElementById("source-form-error");
const sourceList = document.getElementById("source-list");
const sourcesEmpty = document.getElementById("sources-empty");
const staleCount = document.getElementById("stale-count");
const filterButtons = [...document.querySelectorAll(".filter-button")];
const tabs = [...document.querySelectorAll(".tab")];

let sources = loadSources();

// Id of the source being edited right now, or null.
let editingSourceId = null;

// Which types are shown: "all", "platform" or "recruiter". Remembered between visits.
let sourceFilter = loadSourceFilter();

function upgradeSource(saved) {
  const source = { ...EMPTY_SOURCE, ...saved };
  if (!SOURCE_TYPES[source.type]) source.type = "platform";
  return source;
}

function loadSources() {
  const raw = localStorage.getItem(SOURCES_KEY);
  // Nothing saved yet: start with LinkedIn. If you later delete it, it stays deleted.
  if (raw === null) return STARTER_SOURCES.map((s) => ({ ...s }));
  try {
    const saved = JSON.parse(raw);
    return Array.isArray(saved) ? saved.map(upgradeSource) : [];
  } catch {
    return [];
  }
}

function saveSources() {
  localStorage.setItem(SOURCES_KEY, JSON.stringify(sources));
}

function loadSourceFilter() {
  const saved = localStorage.getItem(SOURCE_FILTER_KEY);
  return saved === "platform" || saved === "recruiter" ? saved : "all";
}

// Whole days between a "YYYY-MM-DD" date and today (0 = today, 1 = yesterday).
function daysSince(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const then = new Date(year, month - 1, day);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Rounding takes care of days that are 23 or 25 hours long around daylight saving changes.
  return Math.round((today - then) / 86400000);
}

// How many days past its limit a source is. 0 or more means it needs attention;
// negative means it is still fine. Never checked or contacted counts as the most overdue.
function daysOverdue(source) {
  if (!source.lastChecked) return Infinity;
  return daysSince(source.lastChecked) - SOURCE_TYPES[source.type].staleAfterDays;
}

function isStale(source) {
  return daysOverdue(source) >= 0;
}

function describeDaysAgo(days) {
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

// Show or hide the recruiter-only fields of a form, and set the date label, to match its Type.
function updateFormForType(form) {
  const type = form.elements.type.value;
  const recruiterFields = form.querySelector(".recruiter-fields");
  if (recruiterFields) recruiterFields.hidden = type !== "recruiter";
  const dateLabel = form.querySelector(".date-label");
  if (dateLabel) dateLabel.textContent = SOURCE_TYPES[type].dateLabel;
}

// The name of a source: a link that opens in a new tab if there is a usable web address.
function renderSourceName(source) {
  const address = source.link ? toWebAddress(source.link) : null;
  if (!address) return makeElement("span", "source-name", source.name);
  const link = makeElement("a", "source-name", source.name);
  link.href = address;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

// A source card in its normal (not editing) state.
function renderSourceView(source, item) {
  const type = SOURCE_TYPES[source.type];
  const main = makeElement("div", "source-main");
  const info = makeElement("div", "source-info");

  const heading = makeElement("div", "source-heading");
  heading.append(
    makeElement("span", `type-badge type-${source.type}`, type.label),
    renderSourceName(source)
  );
  info.append(heading);

  if (source.type === "recruiter") {
    const details = makeElement("p", "source-details");
    const parts = [];
    if (source.agency) parts.push(`Agency: ${source.agency}`);
    if (source.focusArea) parts.push(`Focus: ${source.focusArea}`);
    parts.push(source.introCallDone ? "Intro call done" : "No intro call yet");
    details.textContent = parts.join(" · ");
    info.append(details);
  }

  const checked = makeElement("p", "source-checked");
  if (source.lastChecked) {
    const text = makeElement("span");
    text.append(`${type.dateLabel}: `);
    text.append(makeElement("span", "source-checked-date", formatDate(source.lastChecked)));
    text.append(` (${describeDaysAgo(daysSince(source.lastChecked))})`);
    checked.append(text);
  } else {
    checked.append(makeElement("span", "", type.neverText));
  }
  if (isStale(source)) {
    checked.append(makeElement("span", "stale-badge", type.staleText));
  }
  info.append(checked);

  if (source.notes) info.append(makeElement("p", "source-notes", source.notes));

  const actions = makeElement("div", "source-actions");

  const checkedButton = makeElement("button", "", type.buttonText);
  checkedButton.type = "button";
  checkedButton.dataset.action = "checked";
  checkedButton.setAttribute("aria-label", `Mark ${source.name} as ${type.buttonVerb} today`);

  const editButton = makeElement("button", "secondary-button", "Edit");
  editButton.type = "button";
  editButton.dataset.action = "edit";
  editButton.setAttribute("aria-label", `Edit ${source.name}`);

  const deleteButton = makeElement("button", "delete-button", "Delete");
  deleteButton.type = "button";
  deleteButton.dataset.action = "delete";
  deleteButton.setAttribute("aria-label", `Delete ${source.name}`);

  actions.append(checkedButton, editButton, deleteButton);
  main.append(info, actions);
  item.append(main);
}

// Make a labelled field for the edit form.
function makeField(labelText, control, className = "field") {
  const field = makeElement("div", className);
  const label = makeElement("label", "", labelText);
  label.htmlFor = control.id;
  field.append(label, control);
  return field;
}

function makeInput(type, id, name, value) {
  const input = makeElement("input");
  input.type = type;
  input.id = id;
  input.name = name;
  input.value = value;
  return input;
}

// A source card while it is being edited: the same fields as the add form, plus the date.
function renderSourceEdit(source, item) {
  const form = makeElement("form", "source-edit");
  form.noValidate = true;
  const prefix = `source-${source.id}`;

  const type = makeElement("select");
  type.id = `${prefix}-type`;
  type.name = "type";
  for (const [value, { label }] of Object.entries(SOURCE_TYPES)) {
    const option = makeElement("option", "", label);
    option.value = value;
    option.selected = value === source.type;
    type.append(option);
  }

  const name = makeInput("text", `${prefix}-name`, "name", source.name);
  name.required = true;
  name.setAttribute("aria-describedby", `${prefix}-error`);

  const link = makeInput("text", `${prefix}-link`, "link", source.link);
  link.inputMode = "url";
  link.placeholder = "https://";

  // Recruiter-only fields
  const recruiterFields = makeElement("div", "recruiter-fields");
  const agency = makeInput("text", `${prefix}-agency`, "agency", source.agency);
  const focusArea = makeInput("text", `${prefix}-focus`, "focusArea", source.focusArea);
  const intro = makeInput("checkbox", `${prefix}-intro`, "introCallDone", "");
  intro.checked = source.introCallDone;
  const introField = makeElement("div", "checkbox-field");
  const introLabel = makeElement("label", "", "Intro call done");
  introLabel.htmlFor = intro.id;
  introField.append(intro, introLabel);
  recruiterFields.append(makeField("Agency", agency), makeField("Focus area", focusArea), introField);

  const lastChecked = makeInput("date", `${prefix}-checked`, "lastChecked", source.lastChecked);
  lastChecked.max = toISODate(new Date());
  const dateField = makeField("", lastChecked);
  dateField.querySelector("label").classList.add("date-label");

  const notes = makeElement("textarea");
  notes.id = `${prefix}-notes`;
  notes.name = "notes";
  notes.rows = 2;
  notes.value = source.notes;

  const error = makeElement("p", "error");
  error.id = `${prefix}-error`;
  error.setAttribute("role", "alert");
  error.hidden = true;

  const buttons = makeElement("div", "source-edit-buttons");
  const cancel = makeElement("button", "secondary-button", "Cancel");
  cancel.type = "button";
  cancel.dataset.action = "cancel";
  const save = makeElement("button", "", "Save");
  save.type = "submit";
  buttons.append(cancel, save);

  form.append(
    makeField("Type", type),
    makeField("Name", name),
    makeField("Link", link, "field field-wide"),
    recruiterFields,
    dateField,
    makeField("Notes", notes, "field field-wide"),
    error,
    buttons
  );
  updateFormForType(form);
  item.append(form);
}

function renderFilter() {
  for (const button of filterButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === sourceFilter));
  }
}

function renderSources() {
  sourceList.innerHTML = "";

  // Sources that need attention first, the most overdue at the top. The rest follow,
  // the one closest to needing attention first. Equal ones keep the order they were added in.
  const shown = sources
    .filter((s) => sourceFilter === "all" || s.type === sourceFilter)
    .sort((a, b) => {
      const aOverdue = daysOverdue(a);
      const bOverdue = daysOverdue(b);
      return aOverdue === bOverdue ? 0 : bOverdue > aOverdue ? 1 : -1;
    });

  for (const source of shown) {
    const item = makeElement("li", "source-item");
    item.dataset.id = source.id;
    if (source.id === editingSourceId) {
      renderSourceEdit(source, item);
    } else {
      if (isStale(source)) item.classList.add("stale");
      renderSourceView(source, item);
    }
    sourceList.append(item);
  }

  sourcesEmpty.hidden = shown.length > 0;
  sourcesEmpty.textContent =
    sourceFilter === "all"
      ? "No sources yet, add your first one above."
      : `No ${SOURCE_TYPES[sourceFilter].plural} yet.`;

  // Show on the Sources tab how many sources need attention (of every type, whatever the filter).
  const staleTotal = sources.filter(isStale).length;
  staleCount.hidden = staleTotal === 0;
  staleCount.textContent = staleTotal;
  staleCount.setAttribute("aria-label", `${staleTotal} need attention`);

  renderFilter();
}

function findSource(element) {
  const item = element.closest(".source-item");
  return item ? sources.find((s) => String(s.id) === item.dataset.id) : undefined;
}

// Put focus on a button in a source's card after the list was rebuilt.
function focusSourceButton(id, action) {
  sourceList.querySelector(`.source-item[data-id="${id}"] [data-action="${action}"]`)?.focus();
}

// The recruiter fields from a form, or empty ones for a platform.
function readRecruiterFields(values) {
  if (values.type.value !== "recruiter") {
    return { agency: "", focusArea: "", introCallDone: false };
  }
  return {
    agency: values.agency.value.trim(),
    focusArea: values.focusArea.value.trim(),
    introCallDone: values.introCallDone.checked,
  };
}

function addSource() {
  const values = sourceForm.elements;
  const name = values.name.value.trim();

  sourceError.hidden = true;
  sourceNameInput.removeAttribute("aria-invalid");

  if (!name) {
    sourceNameInput.setAttribute("aria-invalid", "true");
    sourceError.textContent = "Please fill in a Name.";
    sourceError.hidden = false;
    sourceNameInput.focus();
    return;
  }

  const type = values.type.value;
  sources.push({
    id: Date.now(),
    type,
    name,
    link: values.link.value.trim(),
    ...readRecruiterFields(values),
    notes: values.notes.value.trim(),
    lastChecked: "",
  });

  // If the new source would be hidden by the filter, switch to "All" so you can see it.
  if (sourceFilter !== "all" && sourceFilter !== type) setSourceFilter("all");

  saveSources();
  renderSources();

  sourceForm.reset();
  values.type.value = type; // keep the Type, handy when adding several of one kind
  updateFormForType(sourceForm);
  sourceNameInput.focus();
}

function saveSourceEdit(form) {
  const source = findSource(form);
  if (!source) return;

  const values = form.elements;
  const type = values.type.value;
  const name = values.name.value.trim();
  const lastChecked = values.lastChecked.value;
  const error = form.querySelector(".error");

  values.name.removeAttribute("aria-invalid");
  values.lastChecked.removeAttribute("aria-invalid");

  let problem = "";
  if (!name) {
    problem = "Please fill in a Name.";
    values.name.setAttribute("aria-invalid", "true");
    values.name.focus();
  } else if (lastChecked && lastChecked > toISODate(new Date())) {
    problem = `${SOURCE_TYPES[type].dateLabel} cannot be in the future.`;
    values.lastChecked.setAttribute("aria-invalid", "true");
    values.lastChecked.focus();
  }
  if (problem) {
    error.textContent = problem;
    error.hidden = false;
    return;
  }

  Object.assign(source, {
    type,
    name,
    link: values.link.value.trim(),
    ...readRecruiterFields(values),
    lastChecked,
    notes: values.notes.value.trim(),
  });
  editingSourceId = null;

  // If the type changed and the filter would now hide this source, switch to "All".
  if (sourceFilter !== "all" && sourceFilter !== type) setSourceFilter("all");

  saveSources();
  renderSources();
  focusSourceButton(source.id, "edit");
}

function cancelSourceEdit() {
  const id = editingSourceId;
  editingSourceId = null;
  renderSources();
  focusSourceButton(id, "edit");
}

function setSourceFilter(filter) {
  sourceFilter = filter;
  localStorage.setItem(SOURCE_FILTER_KEY, filter);
}

sourceForm.addEventListener("submit", (event) => {
  event.preventDefault();
  addSource();
});

// Changing Type in the add form shows or hides the recruiter fields.
sourceForm.addEventListener("change", (event) => {
  if (event.target.name === "type") updateFormForType(sourceForm);
});

// Same in the add form: Enter in the Type dropdown adds, like the tracker form.
sourceForm.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.matches("select")) {
    event.preventDefault();
    addSource();
  }
});

for (const button of filterButtons) {
  button.addEventListener("click", () => {
    // Changing the filter closes an open edit form without saving.
    editingSourceId = null;
    setSourceFilter(button.dataset.filter);
    renderSources();
  });
}

// Buttons on the source cards.
sourceList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const source = findSource(button);
  if (!source) return;

  switch (button.dataset.action) {
    case "checked":
      source.lastChecked = toISODate(new Date());
      saveSources();
      renderSources();
      // The card may have moved down the list; keep focus on its button.
      focusSourceButton(source.id, "checked");
      break;
    case "edit":
      // Only one card is edited at a time; opening another drops unsaved changes in the first.
      editingSourceId = source.id;
      renderSources();
      document.getElementById(`source-${source.id}-name`)?.focus();
      break;
    case "delete":
      sources = sources.filter((s) => s.id !== source.id);
      saveSources();
      renderSources();
      sourceNameInput.focus();
      break;
    case "cancel":
      cancelSourceEdit();
      break;
  }
});

// Changing Type in an edit form shows or hides the recruiter fields there.
sourceList.addEventListener("change", (event) => {
  if (event.target.name === "type" && event.target.form) updateFormForType(event.target.form);
});

// Save button (or Enter in a text field) in the edit form.
sourceList.addEventListener("submit", (event) => {
  event.preventDefault();
  saveSourceEdit(event.target);
});

// In the edit form: Escape cancels, Enter in the dropdown or date picker saves.
sourceList.addEventListener("keydown", (event) => {
  if (!event.target.closest(".source-edit")) return;
  if (event.key === "Escape") {
    event.preventDefault();
    cancelSourceEdit();
  } else if (event.key === "Enter" && event.target.matches("select, input[type='date']")) {
    event.preventDefault();
    saveSourceEdit(event.target.form);
  }
});

// ---------- Switching between the Tracker and Sources tabs ----------

function showTab(name) {
  for (const tab of tabs) {
    const isActive = tab.dataset.tab === name;
    tab.setAttribute("aria-selected", String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !isActive;
  }
  localStorage.setItem(ACTIVE_TAB_KEY, name);
  // Re-draw sources so "days ago" is right even if the page was left open overnight.
  if (name === "sources") renderSources();
}

for (const tab of tabs) {
  tab.addEventListener("click", () => showTab(tab.dataset.tab));

  // Left and right arrow keys move between tabs, as screen reader users expect.
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    showTab(next.dataset.tab);
    next.focus();
  });
}

// Save right away: the starter list (so LinkedIn is really stored and not re-added later),
// and older saved sources with their new fields filled in.
saveSources();

updateFormForType(sourceForm);
renderSources();
showTab(localStorage.getItem(ACTIVE_TAB_KEY) === "sources" ? "sources" : "tracker");
