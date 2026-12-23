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

app.get('/api/freelancers', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT u.id, u.name, u.email
       FROM freelancer f
       JOIN users u ON u.id = f.user_id
       ORDER BY u.name ASC`
    );
    return res.json(rows);
  } catch (err) {
    console.error('Fetch freelancers error:', err);
    return res.status(500).json({ error: 'Could not load freelancers' });
  }
});

app.get('/api/projects', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT
         p.id,
         p.title,
         p.description,
         p.status,
         p.created_at,
         p.client_id,
         cu.name AS client_name,
         p.freelancer_id,
         fu.name AS freelancer_name
       FROM project p
       JOIN users cu ON cu.id = p.client_id
       JOIN users fu ON fu.id = p.freelancer_id
       ORDER BY p.created_at DESC`
    );
    return res.json(rows);
  } catch (err) {
    console.error('Fetch projects error:', err);
    return res.status(500).json({ error: 'Could not load projects' });
  }
});

app.post('/api/projects', async (req, res) => {
  const { title, description, clientId, freelancerId } = req.body || {};

  if (!title || !title.trim() || !clientId || !freelancerId) {
    return res.status(400).json({
      error: 'title, clientId, and freelancerId are required',
    });
  }

  const cId = Number(clientId);
  const fId = Number(freelancerId);

  if (!Number.isInteger(cId) || cId <= 0 || !Number.isInteger(fId) || fId <= 0) {
    return res.status(400).json({ error: 'clientId and freelancerId must be valid IDs' });
  }

  const cleanTitle = title.trim();
  const cleanDescription = (description || '').trim();

  try {
    const [result] = await db.execute(
      'INSERT INTO project (client_id, freelancer_id, title, description) VALUES (?, ?, ?, ?)',
      [cId, fId, cleanTitle, cleanDescription]
    );

    return res.status(201).json({
      id: result.insertId,
      title: cleanTitle,
      description: cleanDescription,
      client_id: cId,
      freelancer_id: fId,
      status: 'In Progress',
    });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({
        error: 'clientId must be a registered client and freelancerId must be a registered freelancer',
      });
    }
    console.error('Create project error:', err);
    return res.status(500).json({ error: 'Could not create project' });
  }
});

app.get('/api/projects/:id', async (req, res) => {
  const projectId = Number(req.params.id);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }

  try {
    const [projectRows] = await db.execute(
      `SELECT
         p.id,
         p.title,
         p.description,
         p.status,
         p.created_at,
         p.client_id,
         cu.name AS client_name,
         p.freelancer_id,
         fu.name AS freelancer_name
       FROM project p
       JOIN users cu ON cu.id = p.client_id
       JOIN users fu ON fu.id = p.freelancer_id
       WHERE p.id = ?`,
      [projectId]
    );

    if (projectRows.length === 0) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const [milestones] = await db.execute(
      `SELECT
         m.id,
         m.project_id,
         m.title,
         m.description,
         m.amount,
         m.due_date,
         m.status,
         m.created_at,
         e.status AS escrow_status,
         e.funded_at,
         e.released_at
       FROM milestone m
       LEFT JOIN escrow_payment e ON e.milestone_id = m.id
       WHERE m.project_id = ?
       ORDER BY m.id ASC`,
      [projectId]
    );

    const [timeEntries] = await db.execute(
      `SELECT id, project_id, freelancer_id, hours, description, work_date, created_at
       FROM time_entry
       WHERE project_id = ?
       ORDER BY work_date DESC, id DESC`,
      [projectId]
    );

    return res.json({
      ...projectRows[0],
      milestones,
      timeEntries,
    });
  } catch (err) {
    console.error('Fetch single project error:', err);
    return res.status(500).json({ error: 'Could not load project' });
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