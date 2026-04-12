const path = require("path");
const fs = require("fs");
const os = require("os");
const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cors());
app.use(express.static(__dirname));

let dataDir = path.join(process.env.LOCALAPPDATA || __dirname, "medicine-reminder-pharmacy-system");
try {
  fs.mkdirSync(dataDir, { recursive: true });
} catch (err) {
  dataDir = path.join(os.tmpdir(), "medicine-reminder-pharmacy-system");
  fs.mkdirSync(dataDir, { recursive: true });
}

const databasePath = process.env.DB_PATH || path.join(dataDir, "database.db");
const db = new sqlite3.Database(databasePath);
db.run("PRAGMA foreign_keys = ON");

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

async function addColumnIfMissing(table, column, definition) {
  const columns = await all(`PRAGMA table_info(${table})`);
  if (!columns.some(item => item.name === column)) {
    await run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function idValue(value) {
  return value === "" || value === undefined ? null : value;
}

function sendError(res, err) {
  const status = err.code === "SQLITE_CONSTRAINT" ? 409 : 400;
  res.status(status).json({ error: err.message });
}

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS USER_TABLE (
    user_id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    age INTEGER,
    gender TEXT,
    phone TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS MEDICINE (
    med_id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT,
    price REAL DEFAULT 0
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS PRESCRIPTION (
    pres_id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    doctor_name TEXT,
    date TEXT,
    FOREIGN KEY(user_id) REFERENCES USER_TABLE(user_id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS PRESCRIPTION_MED (
    pres_id INTEGER NOT NULL,
    med_id INTEGER NOT NULL,
    dosage TEXT NOT NULL,
    PRIMARY KEY (pres_id, med_id),
    FOREIGN KEY(pres_id) REFERENCES PRESCRIPTION(pres_id) ON DELETE CASCADE,
    FOREIGN KEY(med_id) REFERENCES MEDICINE(med_id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS REMINDER (
    reminder_id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    med_id INTEGER NOT NULL,
    time TEXT NOT NULL,
    dosage TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES USER_TABLE(user_id) ON DELETE CASCADE,
    FOREIGN KEY(med_id) REFERENCES MEDICINE(med_id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS PHARMACY (
    pharmacy_id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    location TEXT NOT NULL
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS STOCK (
    stock_id INTEGER PRIMARY KEY,
    pharmacy_id INTEGER NOT NULL,
    med_id INTEGER NOT NULL,
    quantity INTEGER DEFAULT 0,
    FOREIGN KEY(pharmacy_id) REFERENCES PHARMACY(pharmacy_id) ON DELETE CASCADE,
    FOREIGN KEY(med_id) REFERENCES MEDICINE(med_id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS LOGIN_ACCOUNT (
    login_id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'user')),
    display_name TEXT NOT NULL
  )`);
});

async function migrateExistingDatabase() {
  await addColumnIfMissing("PRESCRIPTION", "doctor_name", "TEXT");
  await addColumnIfMissing("PRESCRIPTION", "date", "TEXT");

  const prescriptionColumns = await all("PRAGMA table_info(PRESCRIPTION)");
  const hasOldMedId = prescriptionColumns.some(item => item.name === "med_id");
  const hasOldDosage = prescriptionColumns.some(item => item.name === "dosage");
  if (hasOldMedId && hasOldDosage) {
    await run(`
      INSERT OR IGNORE INTO PRESCRIPTION_MED (pres_id, med_id, dosage)
      SELECT pres_id, med_id, COALESCE(dosage, 'As prescribed')
      FROM PRESCRIPTION
      WHERE med_id IS NOT NULL
    `);
  }
}

async function seedDatabase() {
  const existing = await get("SELECT COUNT(*) AS count FROM USER_TABLE");
  if (existing.count > 0) return;

  await run(
    `INSERT INTO USER_TABLE (user_id, name, age, gender, phone) VALUES
      (101, 'Divyaa Dharshini', 19, 'Female', '9876543210'),
      (102, 'Arun Kumar', 42, 'Male', '9845012345'),
      (103, 'Meera Nair', 31, 'Female', '9003214567')`
  );

  await run(
    `INSERT INTO MEDICINE (med_id, name, type, price) VALUES
      (201, 'Paracetamol', 'Tablet', 25),
      (202, 'Amoxicillin', 'Capsule', 88),
      (203, 'Vitamin D3', 'Softgel', 140),
      (204, 'Cough Syrup', 'Syrup', 95)`
  );

  await run(
    `INSERT INTO PRESCRIPTION (pres_id, user_id, doctor_name, date) VALUES
      (301, 101, 'Dr. Meera Krishnan', '2026-04-10'),
      (302, 102, 'Dr. Naveen Rao', '2026-04-11'),
      (303, 103, 'Dr. Asha Menon', '2026-04-12')`
  );

  await run(
    `INSERT INTO PRESCRIPTION_MED (pres_id, med_id, dosage) VALUES
      (301, 201, '1 tablet after breakfast'),
      (301, 203, '1 softgel after lunch'),
      (302, 202, '1 capsule twice daily'),
      (303, 204, '10 ml before sleep')`
  );

  await run(
    `INSERT INTO REMINDER (reminder_id, user_id, med_id, time, dosage) VALUES
      (401, 101, 201, '08:30', '1 tablet'),
      (402, 101, 203, '13:30', '1 softgel'),
      (403, 102, 202, '20:00', '1 capsule'),
      (404, 103, 204, '21:30', '10 ml')`
  );

  await run(
    `INSERT INTO PHARMACY (pharmacy_id, name, location) VALUES
      (501, 'HealthPlus Pharmacy', 'Vellore'),
      (502, 'CareWell Medicals', 'Katpadi'),
      (503, 'Apollo Pharmacy', 'Chennai')`
  );

  await run(
    `INSERT INTO STOCK (stock_id, pharmacy_id, med_id, quantity) VALUES
      (601, 501, 201, 120),
      (602, 501, 203, 40),
      (603, 502, 202, 75),
      (604, 503, 204, 55)`
  );
}

async function seedLoginAccounts() {
  const existing = await get("SELECT COUNT(*) AS count FROM LOGIN_ACCOUNT");
  if (existing.count > 0) return;

  await run(
    `INSERT INTO LOGIN_ACCOUNT (login_id, username, password, role, display_name) VALUES
      (1, 'admin', 'admin123', 'admin', 'Admin'),
      (2, 'user', 'user123', 'user', 'User')`
  );
}

const ready = migrateExistingDatabase().then(seedDatabase).then(seedLoginAccounts);

app.use(async (req, res, next) => {
  try {
    await ready;
    next();
  } catch (err) {
    next(err);
  }
});

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));

app.post("/api/login", async (req, res) => {
  try {
    const { username, password, role } = req.body;
    const account = await get(
      `SELECT username, role, display_name
       FROM LOGIN_ACCOUNT
       WHERE lower(username) = lower(?) AND password = ? AND role = ?`,
      [username || "", password || "", role || ""]
    );

    if (!account) {
      res.status(401).json({ error: "Invalid username, password, or role" });
      return;
    }

    res.json({
      message: "Login successful",
      username: account.username,
      role: account.role,
      displayName: account.display_name
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.get("/api/stats", async (req, res) => {
  try {
    const [users, medicines, prescriptions, reminders, pharmacies, stock] = await Promise.all([
      get("SELECT COUNT(*) AS count FROM USER_TABLE"),
      get("SELECT COUNT(*) AS count FROM MEDICINE"),
      get("SELECT COUNT(*) AS count FROM PRESCRIPTION"),
      get("SELECT COUNT(*) AS count FROM REMINDER"),
      get("SELECT COUNT(*) AS count FROM PHARMACY"),
      get("SELECT COALESCE(SUM(quantity), 0) AS count FROM STOCK")
    ]);

    res.json({
      users: users.count,
      medicines: medicines.count,
      prescriptions: prescriptions.count,
      reminders: reminders.count,
      pharmacies: pharmacies.count,
      stockUnits: stock.count
    });
  } catch (err) {
    sendError(res, err);
  }
});

app.post("/api/users", async (req, res) => {
  try {
    const { user_id, name, age, gender, phone } = req.body;
    await run(
      `INSERT INTO USER_TABLE (user_id, name, age, gender, phone) VALUES (?, ?, ?, ?, ?)`,
      [idValue(user_id), name, age || null, gender || "", phone || ""]
    );
    res.status(201).json({ message: "User added successfully" });
  } catch (err) {
    sendError(res, err);
  }
});

app.get("/api/users", async (req, res) => {
  try {
    res.json(await all("SELECT * FROM USER_TABLE ORDER BY user_id DESC"));
  } catch (err) {
    sendError(res, err);
  }
});

app.put("/api/users/:id", async (req, res) => {
  try {
    const { name, age, gender, phone } = req.body;
    const result = await run(
      `UPDATE USER_TABLE SET name = ?, age = ?, gender = ?, phone = ? WHERE user_id = ?`,
      [name, age || null, gender || "", phone || "", req.params.id]
    );
    res.json({ message: result.changes ? "User updated successfully" : "User not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete("/api/users/:id", async (req, res) => {
  try {
    const result = await run("DELETE FROM USER_TABLE WHERE user_id = ?", [req.params.id]);
    res.json({ message: result.changes ? "User deleted successfully" : "User not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.post("/api/medicines", async (req, res) => {
  try {
    const { med_id, name, type, price } = req.body;
    await run(
      `INSERT INTO MEDICINE (med_id, name, type, price) VALUES (?, ?, ?, ?)`,
      [idValue(med_id), name, type || "", price || 0]
    );
    res.status(201).json({ message: "Medicine added successfully" });
  } catch (err) {
    sendError(res, err);
  }
});

app.get("/api/medicines", async (req, res) => {
  try {
    res.json(await all("SELECT * FROM MEDICINE ORDER BY med_id DESC"));
  } catch (err) {
    sendError(res, err);
  }
});

app.put("/api/medicines/:id", async (req, res) => {
  try {
    const { name, type, price } = req.body;
    const result = await run(
      `UPDATE MEDICINE SET name = ?, type = ?, price = ? WHERE med_id = ?`,
      [name, type || "", price || 0, req.params.id]
    );
    res.json({ message: result.changes ? "Medicine updated successfully" : "Medicine not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete("/api/medicines/:id", async (req, res) => {
  try {
    const result = await run("DELETE FROM MEDICINE WHERE med_id = ?", [req.params.id]);
    res.json({ message: result.changes ? "Medicine deleted successfully" : "Medicine not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.post("/api/prescriptions", async (req, res) => {
  try {
    const { pres_id, user_id, doctor_name, date, med_id, dosage } = req.body;
    const prescription = await run(
      `INSERT INTO PRESCRIPTION (pres_id, user_id, doctor_name, date) VALUES (?, ?, ?, ?)`,
      [idValue(pres_id), user_id, doctor_name || "", date || new Date().toISOString().slice(0, 10)]
    );

    const prescriptionId = idValue(pres_id) || prescription.lastID;
    await run(
      `INSERT INTO PRESCRIPTION_MED (pres_id, med_id, dosage) VALUES (?, ?, ?)`,
      [prescriptionId, med_id, dosage || "As prescribed"]
    );

    res.status(201).json({ message: "Prescription added successfully" });
  } catch (err) {
    sendError(res, err);
  }
});

app.get("/api/prescriptions", async (req, res) => {
  try {
    res.json(await all(`
      SELECT
        p.pres_id,
        p.user_id,
        u.name AS user,
        p.doctor_name,
        p.date,
        pm.med_id,
        pm.dosage,
        GROUP_CONCAT(m.name || ' (' || pm.dosage || ')', ', ') AS medicines
      FROM PRESCRIPTION p
      JOIN USER_TABLE u ON p.user_id = u.user_id
      LEFT JOIN PRESCRIPTION_MED pm ON p.pres_id = pm.pres_id
      LEFT JOIN MEDICINE m ON pm.med_id = m.med_id
      GROUP BY p.pres_id
      ORDER BY p.pres_id DESC
    `));
  } catch (err) {
    sendError(res, err);
  }
});

app.put("/api/prescriptions/:id", async (req, res) => {
  try {
    const { user_id, doctor_name, date, med_id, dosage } = req.body;
    const result = await run(
      `UPDATE PRESCRIPTION SET user_id = ?, doctor_name = ?, date = ? WHERE pres_id = ?`,
      [user_id, doctor_name || "", date || new Date().toISOString().slice(0, 10), req.params.id]
    );
    await run("DELETE FROM PRESCRIPTION_MED WHERE pres_id = ?", [req.params.id]);
    await run(
      `INSERT INTO PRESCRIPTION_MED (pres_id, med_id, dosage) VALUES (?, ?, ?)`,
      [req.params.id, med_id, dosage || "As prescribed"]
    );
    res.json({ message: result.changes ? "Prescription updated successfully" : "Prescription not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete("/api/prescriptions/:id", async (req, res) => {
  try {
    const result = await run("DELETE FROM PRESCRIPTION WHERE pres_id = ?", [req.params.id]);
    res.json({ message: result.changes ? "Prescription deleted successfully" : "Prescription not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.post("/api/reminders", async (req, res) => {
  try {
    const { reminder_id, user_id, med_id, time, dosage } = req.body;
    await run(
      `INSERT INTO REMINDER (reminder_id, user_id, med_id, time, dosage) VALUES (?, ?, ?, ?, ?)`,
      [idValue(reminder_id), user_id, med_id, time, dosage]
    );
    res.status(201).json({ message: "Reminder added successfully" });
  } catch (err) {
    sendError(res, err);
  }
});

app.get("/api/reminders", async (req, res) => {
  try {
    res.json(await all(`
      SELECT r.reminder_id, r.user_id, r.med_id, u.name AS user, m.name AS medicine, r.time, r.dosage
      FROM REMINDER r
      JOIN USER_TABLE u ON r.user_id = u.user_id
      JOIN MEDICINE m ON r.med_id = m.med_id
      ORDER BY r.time
    `));
  } catch (err) {
    sendError(res, err);
  }
});

app.put("/api/reminders/:id", async (req, res) => {
  try {
    const { user_id, med_id, time, dosage } = req.body;
    const result = await run(
      `UPDATE REMINDER SET user_id = ?, med_id = ?, time = ?, dosage = ? WHERE reminder_id = ?`,
      [user_id, med_id, time, dosage, req.params.id]
    );
    res.json({ message: result.changes ? "Reminder updated successfully" : "Reminder not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete("/api/reminders/:id", async (req, res) => {
  try {
    const result = await run("DELETE FROM REMINDER WHERE reminder_id = ?", [req.params.id]);
    res.json({ message: result.changes ? "Reminder deleted successfully" : "Reminder not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.post("/api/pharmacies", async (req, res) => {
  try {
    const { pharmacy_id, name, location } = req.body;
    await run(
      `INSERT INTO PHARMACY (pharmacy_id, name, location) VALUES (?, ?, ?)`,
      [idValue(pharmacy_id), name, location]
    );
    res.status(201).json({ message: "Pharmacy added successfully" });
  } catch (err) {
    sendError(res, err);
  }
});

app.get("/api/pharmacies", async (req, res) => {
  try {
    res.json(await all("SELECT * FROM PHARMACY ORDER BY pharmacy_id DESC"));
  } catch (err) {
    sendError(res, err);
  }
});

app.put("/api/pharmacies/:id", async (req, res) => {
  try {
    const { name, location } = req.body;
    const result = await run(
      `UPDATE PHARMACY SET name = ?, location = ? WHERE pharmacy_id = ?`,
      [name, location, req.params.id]
    );
    res.json({ message: result.changes ? "Pharmacy updated successfully" : "Pharmacy not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete("/api/pharmacies/:id", async (req, res) => {
  try {
    const result = await run("DELETE FROM PHARMACY WHERE pharmacy_id = ?", [req.params.id]);
    res.json({ message: result.changes ? "Pharmacy deleted successfully" : "Pharmacy not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.post("/api/stock", async (req, res) => {
  try {
    const { stock_id, pharmacy_id, med_id, quantity } = req.body;
    await run(
      `INSERT INTO STOCK (stock_id, pharmacy_id, med_id, quantity) VALUES (?, ?, ?, ?)`,
      [idValue(stock_id), pharmacy_id, med_id, quantity || 0]
    );
    res.status(201).json({ message: "Stock updated successfully" });
  } catch (err) {
    sendError(res, err);
  }
});

app.get("/api/stock", async (req, res) => {
  try {
    res.json(await all(`
      SELECT s.stock_id, s.pharmacy_id, s.med_id, ph.name AS pharmacy, ph.location, m.name AS medicine, s.quantity
      FROM STOCK s
      JOIN PHARMACY ph ON s.pharmacy_id = ph.pharmacy_id
      JOIN MEDICINE m ON s.med_id = m.med_id
      ORDER BY s.stock_id DESC
    `));
  } catch (err) {
    sendError(res, err);
  }
});

app.put("/api/stock/:id", async (req, res) => {
  try {
    const { pharmacy_id, med_id, quantity } = req.body;
    const result = await run(
      `UPDATE STOCK SET pharmacy_id = ?, med_id = ?, quantity = ? WHERE stock_id = ?`,
      [pharmacy_id, med_id, quantity || 0, req.params.id]
    );
    res.json({ message: result.changes ? "Stock updated successfully" : "Stock not found" });
  } catch (err) {
    sendError(res, err);
  }
});

app.delete("/api/stock/:id", async (req, res) => {
  try {
    const result = await run("DELETE FROM STOCK WHERE stock_id = ?", [req.params.id]);
    res.json({ message: result.changes ? "Stock deleted successfully" : "Stock not found" });
  } catch (err) {
    sendError(res, err);
  }
});

// Backward-compatible routes used by the original pages.
app.post("/addUser", async (req, res) => {
  try {
    const { user_id, name, age, gender, phone } = req.body;
    await run(
      `INSERT INTO USER_TABLE (user_id, name, age, gender, phone) VALUES (?, ?, ?, ?, ?)`,
      [idValue(user_id), name, age || null, gender || "", phone || ""]
    );
    res.send("User Added");
  } catch (err) {
    res.status(400).send(err.message);
  }
});
app.get("/users", async (req, res) => res.json(await all("SELECT * FROM USER_TABLE ORDER BY user_id DESC")));
app.post("/addMedicine", async (req, res) => {
  try {
    const { med_id, name, type, price } = req.body;
    await run(
      `INSERT INTO MEDICINE (med_id, name, type, price) VALUES (?, ?, ?, ?)`,
      [idValue(med_id), name, type || "", price || 0]
    );
    res.send("Medicine Added");
  } catch (err) {
    res.status(400).send(err.message);
  }
});
app.get("/medicines", async (req, res) => res.json(await all("SELECT * FROM MEDICINE ORDER BY med_id DESC")));
app.post("/addPrescription", async (req, res) => {
  try {
    const { pres_id, user_id, doctor_name, date, med_id, dosage } = req.body;
    const prescription = await run(
      `INSERT INTO PRESCRIPTION (pres_id, user_id, doctor_name, date) VALUES (?, ?, ?, ?)`,
      [idValue(pres_id), user_id, doctor_name || "", date || new Date().toISOString().slice(0, 10)]
    );
    await run(
      `INSERT INTO PRESCRIPTION_MED (pres_id, med_id, dosage) VALUES (?, ?, ?)`,
      [idValue(pres_id) || prescription.lastID, med_id, dosage || "As prescribed"]
    );
    res.send("Prescription Added");
  } catch (err) {
    res.status(400).send(err.message);
  }
});
app.get("/prescriptions", async (req, res) => res.json(await all(`
  SELECT p.pres_id, u.name AS user, GROUP_CONCAT(m.name, ', ') AS medicine, GROUP_CONCAT(pm.dosage, ', ') AS dosage
  FROM PRESCRIPTION p
  JOIN USER_TABLE u ON p.user_id = u.user_id
  LEFT JOIN PRESCRIPTION_MED pm ON p.pres_id = pm.pres_id
  LEFT JOIN MEDICINE m ON pm.med_id = m.med_id
  GROUP BY p.pres_id
  ORDER BY p.pres_id DESC
`)));

app.use((err, req, res, next) => {
  sendError(res, err);
});

app.listen(PORT, () => {
  console.log(`Medicine Reminder & Pharmacy System running at http://localhost:${PORT}`);
  console.log(`SQLite database: ${databasePath}`);
});
