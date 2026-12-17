const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const uploadDir = path.join(__dirname, 'public/images');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage });

const db = new sqlite3.Database('./college_3d_full.db');

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS buildings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        building_code TEXT,
        name TEXT,
        mesh_name TEXT,
        image_url TEXT,
        target_x REAL,
        target_z REAL,
        waypoints TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS departments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        building_id INTEGER,
        floor TEXT,
        dept_name TEXT,
        detail TEXT,
        FOREIGN KEY (building_id) REFERENCES buildings(id) ON DELETE CASCADE
    )`);
});

// ดึงข้อมูลตึกและแผนก
app.get('/api/buildings', (req, res) => {
    const q = `%${req.query.q || ''}%`;
    const sql = `
        SELECT DISTINCT b.* FROM buildings b
        LEFT JOIN departments d ON b.id = d.building_id
        WHERE b.building_code LIKE ? OR b.name LIKE ? OR d.dept_name LIKE ? OR d.detail LIKE ?
    `;

    db.all(sql, [q, q, q, q], (err, buildings) => {
        if (err) return res.status(500).json({ error: err.message });
        if (buildings.length === 0) return res.json([]);

        let completed = 0;
        buildings.forEach((b, index) => {
            b.waypoints = JSON.parse(b.waypoints || '[]');
            db.all(`SELECT id, floor, dept_name, detail FROM departments WHERE building_id = ? ORDER BY floor ASC`, [b.id], (err, depts) => {
                buildings[index].departments = depts || [];
                completed++;
                if (completed === buildings.length) res.json(buildings);
            });
        });
    });
});

// เพิ่มตึก + รูปภาพ (ไม่ต้องใช้รหัสผ่าน)
app.post('/api/admin/buildings', upload.single('image'), (req, res) => {
    const { building_code, name, mesh_name, target_x, target_z, waypoints } = req.body;
    const image_url = req.file ? '/images/' + req.file.filename : '';
    
    let wpJson = JSON.stringify([[0, 20], [0, Number(target_z)], [Number(target_x), Number(target_z)]]);
    if (waypoints && waypoints.trim() !== '') {
        try { wpJson = JSON.stringify(JSON.parse(waypoints)); } catch (e) {}
    }

    const sql = `INSERT INTO buildings (building_code, name, mesh_name, image_url, target_x, target_z, waypoints) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    db.run(sql, [building_code, name, mesh_name, image_url, Number(target_x), Number(target_z), wpJson], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ id: this.lastID, message: 'เพิ่มอาคารสำเร็จ' });
    });
});

// ลบตึก
app.delete('/api/admin/buildings/:id', (req, res) => {
    db.run(`DELETE FROM departments WHERE building_id = ?`, [req.params.id]);
    db.run(`DELETE FROM buildings WHERE id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'ลบอาคารเรียบร้อย' });
    });
});

// เพิ่มแผนก
app.post('/api/admin/departments', (req, res) => {
    const { building_id, floor, dept_name, detail } = req.body;
    const sql = `INSERT INTO departments (building_id, floor, dept_name, detail) VALUES (?, ?, ?, ?)`;
    db.run(sql, [building_id, floor, dept_name, detail], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ id: this.lastID, message: 'เพิ่มแผนกสำเร็จ' });
    });
});

// ลบแผนก
app.delete('/api/admin/departments/:id', (req, res) => {
    db.run(`DELETE FROM departments WHERE id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'ลบแผนกเรียบร้อย' });
    });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
    console.log(`Admin Panel at http://localhost:${PORT}/admin.html`);
});
