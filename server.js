const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");

const app = express();
app.use(express.json());
app.use(cors());

const db = new sqlite3.Database("database.db");

// TABLES
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS USER_TABLE (
    user_id INTEGER PRIMARY KEY,
    name TEXT,
    age INTEGER,
    gender TEXT,
    phone TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS MEDICINE (
    med_id INTEGER PRIMARY KEY,
    name TEXT,
    type TEXT,
    price INTEGER
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS PRESCRIPTION (
    pres_id INTEGER PRIMARY KEY,
    user_id INTEGER,
    med_id INTEGER,
    dosage TEXT,
    FOREIGN KEY(user_id) REFERENCES USER_TABLE(user_id),
    FOREIGN KEY(med_id) REFERENCES MEDICINE(med_id)
  )`);
});

// USER
app.post("/addUser", (req, res) => {
  const { user_id, name, age, gender, phone } = req.body;
  db.run(`INSERT INTO USER_TABLE VALUES (?, ?, ?, ?, ?)`,
    [user_id, name, age, gender, phone],
    err => err ? res.send(err) : res.send("User Added")
  );
});

app.get("/users", (req, res) => {
  db.all("SELECT * FROM USER_TABLE", [], (err, rows) => res.json(rows));
});

// MEDICINE
app.post("/addMedicine", (req, res) => {
  const { med_id, name, type, price } = req.body;
  db.run(`INSERT INTO MEDICINE VALUES (?, ?, ?, ?)`,
    [med_id, name, type, price],
    err => err ? res.send(err) : res.send("Medicine Added")
  );
});

app.get("/medicines", (req, res) => {
  db.all("SELECT * FROM MEDICINE", [], (err, rows) => res.json(rows));
});

// PRESCRIPTION (RELATION)
app.post("/addPrescription", (req, res) => {
  const { pres_id, user_id, med_id, dosage } = req.body;
  db.run(`INSERT INTO PRESCRIPTION VALUES (?, ?, ?, ?)`,
    [pres_id, user_id, med_id, dosage],
    err => err ? res.send(err) : res.send("Prescription Added")
  );
});

app.get("/prescriptions", (req, res) => {
  db.all(`
    SELECT p.pres_id, u.name AS user, m.name AS medicine, p.dosage
    FROM PRESCRIPTION p
    JOIN USER_TABLE u ON p.user_id = u.user_id
    JOIN MEDICINE m ON p.med_id = m.med_id
  `, [], (err, rows) => res.json(rows));
});

app.listen(3000, () => console.log("Server running on port 3000"));