const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mysql = require('mysql2/promise');
const app = express();

app.use(express.json()); //parse req in json form

const db = mysql.createPool({ //how the server connects with the db
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'workbridge',
  port: Number(process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 10,
});

app.get('/api/health', (req, res) => { //get request route
    res.json({ ok: true, message: 'API running'})
});

app.get('/api/db-test', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT DATABASE() AS db, 1 + 1 AS result');
    return res.json({ ok: true, data: rows[0] });
  } catch (err) {
    console.error('Database error:', err.message);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/register', async (req, res) => {
  const { name, email, password, role } = req.body || {};

  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'Please fill all the required fields' });
  }

  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [result] = await conn.execute(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [cleanName, cleanEmail, password, role]
    );
    const userId = result.insertId;

    if (role === 'client') {
      await conn.execute('INSERT INTO client (user_id) VALUES (?)', [userId]);
    } else {
      await conn.execute('INSERT INTO freelancer (user_id) VALUES (?)', [userId]);
    }

    await conn.commit();

    return res.status(201).json({
      message: 'Account created',
      user: {
        id: userId,
        name: cleanName,
        email: cleanEmail,
        role,
      },
    });
  } catch (err) {
    if (conn) await conn.rollback();

    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    console.error('Register error:', err);
    return res.status(500).json({ error: 'Could not create account' });
  } finally {
    if (conn) conn.release();
  }
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const cleanEmail = email.trim().toLowerCase();

  try {
    const [rows] = await db.execute(
      'SELECT id, name, email, password_hash, role FROM users WHERE email = ?',
      [cleanEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const row = rows[0];

    if (row.password_hash !== password) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    return res.status(200).json({
      message: 'Login successful',
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Could not log in' });
  }
});

app.post('/api/milestones/:id/submissions', (req, res) => { //Unfinished/mysql and upload endpoint
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File must be 10 MB or smaller' });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a file' });
    }

    return res.status(201).json({
      message: 'File uploaded',
      milestoneId: Number(req.params.id),
      originalName: req.file.originalname,
      savedAs: req.file.filename,
      size: req.file.size,
    });
  });
});




app.listen(3000, () => {
    console.log('Server running okay on 3000');
});