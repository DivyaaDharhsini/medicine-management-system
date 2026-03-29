 💊 Medicine Reminder & Pharmacy Management System

📌 Overview

This project is a **full-stack DBMS application** designed to manage users, medicines, and prescriptions.
It demonstrates **frontend-backend integration** and **relational database concepts** such as foreign keys and JOIN operations.



## 🎯 Features

✔ Add and view users
✔ Add and view medicines
✔ Assign medicines to users (prescriptions)
✔ View complete data in dashboard (SQL-like tables)
✔ Demonstrates relational mapping



## 🏗️ Tech Stack

* 💻 Frontend: HTML, CSS
* ⚙️ Backend: Node.js (Express)
* 🗄️ Database: SQLite



## 🧩 Modules

1. 👤 User Module
2. 💊 Medicine Module
3. 📄 Prescription Module
4. 📊 Dashboard Module



## 🗄️ Database Schema

### USER_TABLE

* user_id (PK)
* name
* age
* gender
* phone

### MEDICINE

* med_id (PK)
* name
* type
* price

### PRESCRIPTION

* pres_id (PK)
* user_id (FK)
* med_id (FK)
* dosage



## 🔗 Relationships

* One user → many prescriptions
* One medicine → many prescriptions
* Many-to-many relationship resolved using PRESCRIPTION table



## 🧠 Concepts Used

* Normalization (1NF, 2NF, 3NF)
* Foreign Keys
* JOIN Queries
* CRUD Operations



## 🎓 Academic Use

This project was developed as part of a DBMS coursework to demonstrate real-world database implementation.



