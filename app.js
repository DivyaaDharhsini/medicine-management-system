const API = "";

const tables = {
  users: {
    endpoint: "/api/users",
    formId: "userForm",
    idField: "user_id",
    columns: ["user_id", "name", "age", "gender", "phone"],
    headers: ["ID", "Name", "Age", "Gender", "Phone"]
  },
  medicines: {
    endpoint: "/api/medicines",
    formId: "medicineForm",
    idField: "med_id",
    columns: ["med_id", "name", "type", "price"],
    headers: ["ID", "Name", "Type", "Price"]
  },
  prescriptions: {
    endpoint: "/api/prescriptions",
    formId: "prescriptionForm",
    idField: "pres_id",
    columns: ["pres_id", "user", "doctor_name", "date", "medicines"],
    headers: ["ID", "User", "Doctor", "Date", "Medicines"]
  },
  reminders: {
    endpoint: "/api/reminders",
    formId: "reminderForm",
    idField: "reminder_id",
    columns: ["reminder_id", "user", "medicine", "time", "dosage"],
    headers: ["ID", "User", "Medicine", "Time", "Dosage"]
  },
  pharmacies: {
    endpoint: "/api/pharmacies",
    formId: "pharmacyForm",
    idField: "pharmacy_id",
    columns: ["pharmacy_id", "name", "location"],
    headers: ["ID", "Name", "Location"]
  },
  stock: {
    endpoint: "/api/stock",
    formId: "stockForm",
    idField: "stock_id",
    columns: ["stock_id", "pharmacy", "location", "medicine", "quantity"],
    headers: ["ID", "Pharmacy", "Location", "Medicine", "Quantity"]
  }
};

const forms = [
  ["userForm", "/api/users", "users"],
  ["medicineForm", "/api/medicines", "medicines"],
  ["prescriptionForm", "/api/prescriptions", "prescriptions"],
  ["reminderForm", "/api/reminders", "reminders"],
  ["pharmacyForm", "/api/pharmacies", "pharmacies"],
  ["stockForm", "/api/stock", "stock"]
];

let session = JSON.parse(localStorage.getItem("medicineSession") || "null");
const editing = {};

function valueFor(row, column) {
  if (column === "price" && row[column] !== null && row[column] !== undefined) {
    return `Rs. ${Number(row[column]).toFixed(2)}`;
  }
  return row[column] || "-";
}

function showApp() {
  const loginScreen = document.getElementById("loginScreen");
  const appShell = document.getElementById("appShell");
  const sessionName = document.getElementById("sessionName");
  const isAdmin = session && session.role === "admin";

  loginScreen.hidden = true;
  appShell.hidden = false;
  document.body.classList.toggle("admin-session", isAdmin);
  sessionName.textContent = `${session.displayName} (${session.role})`;

  document.querySelectorAll("form.surface").forEach(form => {
    form.hidden = !isAdmin;
  });

  document.querySelectorAll(".module-grid").forEach(grid => {
    grid.classList.toggle("viewer-mode", !isAdmin);
  });

  loadAll();
}

function showLogin() {
  document.getElementById("loginScreen").hidden = false;
  document.getElementById("appShell").hidden = true;
  document.body.classList.remove("admin-session");
}

function setMessage(text, isError = false) {
  const message = document.getElementById("message");
  message.textContent = text;
  message.className = text ? "message active" : "message";
  message.style.borderColor = isError ? "#d95f43" : "#e6c866";
}

async function login(form) {
  const result = await request("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(formData(form))
  });
  session = {
    username: result.username,
    role: result.role,
    displayName: result.displayName
  };
  localStorage.setItem("medicineSession", JSON.stringify(session));
  form.reset();
  showApp();
}

async function request(endpoint, options) {
  const response = await fetch(`${API}${endpoint}`, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || "Request failed");
  }
  return body;
}

async function loadStats() {
  const stats = await request("/api/stats");
  Object.entries(stats).forEach(([key, value]) => {
    const target = document.querySelector(`[data-stat="${key}"]`);
    if (target) target.textContent = value;
  });
}

async function loadTable(name) {
  const config = tables[name];
  const rows = await request(config.endpoint);
  const target = document.getElementById(`${name}Rows`);
  target.innerHTML = "";

  if (!rows.length) {
    target.innerHTML = `<tr><td colspan="${config.columns.length + 1}">No records yet.</td></tr>`;
    return;
  }

  rows.forEach(row => {
    const tr = document.createElement("tr");
    config.columns.forEach(column => {
      const td = document.createElement("td");
      td.textContent = valueFor(row, column);
      tr.appendChild(td);
    });
    if (session && session.role === "admin") {
      tr.appendChild(actionCell(name, row));
    }
    target.appendChild(tr);
  });
}

function actionCell(tableName, row) {
  const cell = document.createElement("td");
  cell.className = "admin-only actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.textContent = "Edit";
  editButton.addEventListener("click", () => startEdit(tableName, row));

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";
  deleteButton.className = "danger";
  deleteButton.addEventListener("click", () => deleteRow(tableName, row));

  cell.append(editButton, deleteButton);
  return cell;
}

function startEdit(tableName, row) {
  const config = tables[tableName];
  const form = document.getElementById(config.formId);
  editing[tableName] = row[config.idField];

  [...form.elements].forEach(field => {
    if (!field.name || row[field.name] === undefined) return;
    field.value = row[field.name] ?? "";
  });

  const idInput = form.elements[config.idField];
  if (idInput) idInput.readOnly = true;

  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.textContent = "Update Record";
  const cancelButton = form.querySelector(".secondary");
  if (cancelButton) cancelButton.hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}

function stopEdit(tableName) {
  const config = tables[tableName];
  const form = document.getElementById(config.formId);
  delete editing[tableName];
  form.reset();

  const idInput = form.elements[config.idField];
  if (idInput) idInput.readOnly = false;

  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.textContent = submitButton.dataset.defaultText;
}

async function deleteRow(tableName, row) {
  const config = tables[tableName];
  const id = row[config.idField];
  const label = row.name || row.user || row.medicine || row.pharmacy || id;

  if (!confirm(`Delete ${label}?`)) return;

  try {
    const result = await request(`${config.endpoint}/${id}`, { method: "DELETE" });
    setMessage(result.message);
    await loadAll();
  } catch (err) {
    setMessage(err.message, true);
  }
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function bindForms() {
  const loginForm = document.getElementById("loginForm");
  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    try {
      await login(loginForm);
    } catch (err) {
      alert(err.message);
    }
  });

  document.getElementById("logoutButton").addEventListener("click", () => {
    localStorage.removeItem("medicineSession");
    session = null;
    showLogin();
  });

  forms.forEach(([formId, endpoint, tableName]) => {
    const form = document.getElementById(formId);
    const config = tables[tableName];
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.dataset.defaultText = submitButton.textContent;

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.textContent = "Cancel Edit";
    cancelButton.className = "secondary";
    cancelButton.hidden = true;
    cancelButton.addEventListener("click", () => {
      stopEdit(tableName);
      cancelButton.hidden = true;
    });
    form.appendChild(cancelButton);

    form.addEventListener("submit", async event => {
      event.preventDefault();
      try {
        const body = formData(form);
        const editId = editing[tableName];
        const result = await request(editId ? `${endpoint}/${editId}` : endpoint, {
          method: editId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        stopEdit(tableName);
        cancelButton.hidden = true;
        setMessage(result.message);
        await loadAll();
      } catch (err) {
        setMessage(err.message, true);
      }
    });

    form.addEventListener("input", () => {
      cancelButton.hidden = !editing[tableName];
    });
  });
}

async function loadAll() {
  try {
    await Promise.all([
      loadStats(),
      ...Object.keys(tables).map(loadTable)
    ]);
  } catch (err) {
    setMessage(err.message, true);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  bindForms();
  if (session) {
    showApp();
  } else {
    showLogin();
  }
});
