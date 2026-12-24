const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const envFile = path.join(__dirname, '.env');
if (typeof process.loadEnvFile === 'function' && fs.existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile);
  } catch (err) {
    throw new Error(`Could not load ${envFile}: ${err.message}`);
  }
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const PORT = Number(process.env.PORT) || 3000;
const CLIENT_ORIGINS = new Set(
  (process.env.CLIENT_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
);
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET && NODE_ENV === 'production') {
  throw new Error('JWT_SECRET must be set in production');
}
if (!JWT_SECRET) {
  console.warn(
    'WARNING: JWT_SECRET is unset. Using an insecure local development secret; set JWT_SECRET in server/.env.'
  );
  JWT_SECRET = 'workbridge-local-dev-secret';
}

const app = express();
if (process.env.NODE_ENV === 'production') { app.set('trust proxy', 1); }

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');

  const origin = req.headers.origin;
  if (origin && CLIENT_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  } else if (origin && CLIENT_ORIGINS.size > 0) {
    return res.status(403).json({ error: 'Origin not allowed' });
  } else if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

const JWT_EXPIRES_IN = '7d';

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function toPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    title: row.title || '',
    bio: row.bio || '',
    skills: row.skills || '',
    portfolio_url: row.portfolio_url || '',
    hourly_rate: row.hourly_rate !== null && row.hourly_rate !== undefined ? row.hourly_rate : null,
    availability: row.availability || 'Available',
    has_avatar: Boolean(row.avatar_filename),
    avatar_url: row.avatar_filename ? `/api/users/${row.id}/avatar` : null,
  };
}

function normalizeSkills(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.split(',').map((skill) => skill.trim()).filter(Boolean).join(', ');
  return normalized || null;
}

function isValidDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  if (year < 1000) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parseEstimatedHours(value) {
  if (value === undefined || value === null || value === '') return { valid: true, value: null };
  if (typeof value !== 'number' && typeof value !== 'string') return { valid: false, value: null };
  if (typeof value === 'string' && !value.trim()) return { valid: false, value: null };
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0.01 || numeric > 9999.99) {
    return { valid: false, value: null };
  }
  const rounded = Number(numeric.toFixed(2));
  return {
    valid: rounded >= 0.01 && rounded <= 9999.99,
    value: rounded,
  };
}

function toPublicJob(row, includeApplication = false) {
  const job = {
    id: row.id,
    client_id: row.client_id,
    client_name: row.client_name,
    title: row.title,
    description: row.description,
    category: row.category,
    skills: row.skills || '',
    budget_min: row.budget_min,
    budget_max: row.budget_max,
    payment_type: row.payment_type || 'One-time',
    estimated_hours: row.estimated_hours !== null && row.estimated_hours !== undefined
      ? row.estimated_hours
      : null,
    deadline: row.deadline,
    status: row.status,
    created_at: row.created_at,
    proposal_count: Number(row.proposal_count || 0),
  };
  if (includeApplication) {
    job.has_applied = Boolean(row.has_applied);
    job.my_proposal_status = row.my_proposal_status || null;
  }
  return job;
}

async function createNotifications(executor, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const values = [];
  const tuples = rows.map((row) => {
    values.push(
      row.userId,
      row.type,
      String(row.title || '').slice(0, 150),
      String(row.message || '').slice(0, 500),
      row.linkType ?? null,
      row.linkId ?? null
    );
    return '(?, ?, ?, ?, ?, ?)';
  });
  await executor.execute(
    `INSERT INTO notifications (user_id, type, title, message, link_type, link_id)
     VALUES ${tuples.join(', ')}`,
    values
  );
}

function toPublicProposal(row, resumeUrl = null) {
  return {
    id: row.id,
    job_id: row.job_id,
    freelancer_id: row.freelancer_id,
    cover_letter: row.cover_letter,
    proposed_amount: row.proposed_amount,
    estimated_days: row.estimated_days,
    status: row.status,
    created_at: row.created_at,
    has_resume: Boolean(row.resume_filename),
    resume_original_name: row.resume_original_name || null,
    resume_size: row.resume_size !== null && row.resume_size !== undefined
      ? Number(row.resume_size)
      : null,
    resume_url: row.resume_filename ? resumeUrl : null,
  };
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    const id = Number(payload.id);
    const role = payload.role;

    if (!Number.isInteger(id) || id <= 0 || (role !== 'client' && role !== 'freelancer')) {
      return res.status(401).json({ error: 'Invalid token payload' });
    }

    req.user = { id, role };
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({
        error: `Only ${role} accounts can perform this action`,
      });
    }
    return next();
  };
}

const db = mysql.createPool({ //how the server connects with the db
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'workbridge',
  port: Number(process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: ['DATE'],
  ...(process.env.DB_SSL === 'true'
    ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } }
    : {}),
});

const authAttempts = new Map();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 20;
const authRateLimit = (req, res, next) => {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const attempts = (authAttempts.get(key) || []).filter(
    (attemptAt) => now - attemptAt < AUTH_WINDOW_MS
  );
  if (attempts.length >= AUTH_MAX_ATTEMPTS) {
    authAttempts.set(key, attempts);
    return res.status(429).json({
      error: 'Too many attempts. Please try again later.',
    });
  }
  attempts.push(now);
  authAttempts.set(key, attempts);
  if (authAttempts.size > 10000) {
    const oldestKey = authAttempts.keys().next().value;
    if (oldestKey !== undefined && oldestKey !== key) authAttempts.delete(oldestKey);
  }
  return next();
};
const authRateLimitCleanup = setInterval(() => {
  const cutoff = Date.now() - AUTH_WINDOW_MS;
  for (const [key, attempts] of authAttempts) {
    const activeAttempts = attempts.filter((attemptAt) => attemptAt >= cutoff);
    if (activeAttempts.length === 0) authAttempts.delete(key);
    else authAttempts.set(key, activeAttempts);
  }
}, 5 * 60 * 1000);
authRateLimitCleanup.unref();

app.use((req, res, next) => {
  const requestPath = req.path.replace(/\/$/, '');
  if (
    req.method === 'POST' &&
    (requestPath === '/api/login' || requestPath === '/api/register')
  ) {
    return authRateLimit(req, res, next);
  }
  return next();
});
app.use(express.json()); //parse req in json form

app.get('/api/health', async (req, res) => {
  try {
    await db.execute('SELECT 1');
    return res.status(200).json({ status: 'ok', database: 'connected' });
  } catch (err) {
    console.error('Health database check failed:', err);
    return res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

app.post('/api/register', async (req, res) => {
  const { name, email, password, role } = req.body || {};

  if (
    typeof name !== 'string' ||
    !name.trim() ||
    typeof email !== 'string' ||
    !email.trim() ||
    typeof password !== 'string' ||
    !password
  ) {
    return res.status(400).json({ error: 'name, email, password, and role are required' });
  }

  if (role !== 'client' && role !== 'freelancer') {
    return res.status(400).json({ error: "role must be 'client' or 'freelancer'" });
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Please provide a valid email address' });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  if (bcrypt.truncates(password)) {
    return res.status(400).json({ error: 'Password must be 72 bytes or fewer' });
  }

  let conn;
  try {
    const passwordHash = await bcrypt.hash(password, 10);

    conn = await db.getConnection();
    await conn.beginTransaction();

    const [result] = await conn.execute(
      'INSERT INTO users (name, email, password_hash, role, title, bio, avatar_filename) VALUES (?, ?, ?, ?, NULL, NULL, NULL)',
      [cleanName, cleanEmail, passwordHash, role]
    );

    const userId = result.insertId;
    const profileTable = role === 'client' ? 'client' : 'freelancer';
    await conn.execute(`INSERT INTO ${profileTable} (user_id) VALUES (?)`, [userId]);

    await conn.commit();

    const user = toPublicUser({
      id: userId,
      name: cleanName,
      email: cleanEmail,
      role,
      title: null,
      bio: null,
      skills: null,
      portfolio_url: null,
      hourly_rate: null,
      availability: 'Available',
      avatar_filename: null,
    });
    const token = signToken(user);

    return res.status(201).json({
      message: 'Account created',
      token,
      user,
    });
  } catch (err) {
    if (conn) await conn.rollback();

    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    console.error('Register error:', err);
    return res.status(500).json({ error: 'Could not create account' });
  } finally {
    if (conn) conn.release();
  }
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== 'string' ||
    !email.trim() ||
    typeof password !== 'string' ||
    !password
  ) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const cleanEmail = email.trim().toLowerCase();

  try {
    const [rows] = await db.execute(
      'SELECT id, name, email, password_hash, role, title, bio, skills, portfolio_url, hourly_rate, availability, avatar_filename FROM users WHERE email = ?',
      [cleanEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const row = rows[0];
    const passwordMatches = await bcrypt.compare(password, row.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = toPublicUser(row);
    const token = signToken(user);

    return res.status(200).json({
      message: 'Login successful',
      token,
      user,
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Could not log in' });
  }
});

app.get('/api/me', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT id, name, email, role, title, bio, skills, portfolio_url, hourly_rate, availability, avatar_filename FROM users WHERE id = ?',
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({ user: toPublicUser(rows[0]) });
  } catch (err) {
    console.error('Fetch current user error:', err);
    return res.status(500).json({ error: 'Could not load current user' });
  }
});

app.patch('/api/me', requireAuth, async (req, res) => {
  const { name, email, title, bio, skills, portfolioUrl, hourlyRate, availability } = req.body || {};

  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'name is required' });
  }
  if (name.trim().length > 100) {
    return res.status(400).json({ error: 'name must be 100 characters or fewer' });
  }
  if (typeof email !== 'string' || !email.trim()) {
    return res.status(400).json({ error: 'email is required' });
  }
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Please provide a valid email address' });
  }
  if (title !== undefined && title !== null && typeof title !== 'string') {
    return res.status(400).json({ error: 'title must be a string' });
  }
  if (bio !== undefined && bio !== null && typeof bio !== 'string') {
    return res.status(400).json({ error: 'bio must be a string' });
  }
  if (skills !== undefined && skills !== null && typeof skills !== 'string') {
    return res.status(400).json({ error: 'skills must be a string' });
  }
  if (typeof skills === 'string' && skills.length > 255) {
    return res.status(400).json({ error: 'skills must be 255 characters or fewer' });
  }
  if (portfolioUrl !== undefined && portfolioUrl !== null && typeof portfolioUrl !== 'string') {
    return res.status(400).json({ error: 'portfolioUrl must be a string' });
  }

  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanBio = typeof bio === 'string' ? bio.trim() : '';
  if (cleanTitle.length > 100) {
    return res.status(400).json({ error: 'title must be 100 characters or fewer' });
  }
  if (cleanBio.length > 500) {
    return res.status(400).json({ error: 'bio must be 500 characters or fewer' });
  }
  const cleanSkills = typeof skills === 'string'
    ? skills.split(',').map((skill) => skill.trim()).filter(Boolean).join(', ')
    : null;
  if (cleanSkills && cleanSkills.length > 255) {
    return res.status(400).json({ error: 'skills must be 255 characters or fewer' });
  }
  const cleanPortfolioUrl = typeof portfolioUrl === 'string' ? portfolioUrl.trim() : '';
  if (cleanPortfolioUrl.length > 255) {
    return res.status(400).json({ error: 'portfolioUrl must be 255 characters or fewer' });
  }
  if (cleanPortfolioUrl) {
    try {
      const parsedUrl = new URL(cleanPortfolioUrl);
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        return res.status(400).json({ error: 'portfolioUrl must use http or https' });
      }
    } catch (err) {
      return res.status(400).json({ error: 'portfolioUrl must be a valid http or https URL' });
    }
  }
  let cleanHourlyRate = null;
  if (hourlyRate !== undefined && hourlyRate !== null && hourlyRate !== '') {
    if (typeof hourlyRate !== 'number' && typeof hourlyRate !== 'string') {
      return res.status(400).json({ error: 'hourlyRate must be between 0.01 and 9999.99' });
    }
    const parsedRate = Number(hourlyRate);
    if (!Number.isFinite(parsedRate) || parsedRate < 0.01 || parsedRate > 9999.99) {
      return res.status(400).json({ error: 'hourlyRate must be between 0.01 and 9999.99' });
    }
    cleanHourlyRate = Number(parsedRate.toFixed(2));
    if (cleanHourlyRate < 0.01 || cleanHourlyRate > 9999.99) {
      return res.status(400).json({ error: 'hourlyRate must be between 0.01 and 9999.99' });
    }
  }
  if (availability !== undefined && !['Available', 'Limited', 'Unavailable'].includes(availability)) {
    return res.status(400).json({ error: 'availability must be Available, Limited, or Unavailable' });
  }

  try {
    const [existingRows] = await db.execute(
      'SELECT id, email, skills, portfolio_url, hourly_rate, availability FROM users WHERE id = ?',
      [req.user.id]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (cleanEmail !== existingRows[0].email) {
      const [emailRows] = await db.execute(
        'SELECT id FROM users WHERE email = ? AND id <> ?',
        [cleanEmail, req.user.id]
      );
      if (emailRows.length > 0) {
        return res.status(409).json({ error: 'Email is already in use' });
      }
    }

    await db.execute(
      `UPDATE users
       SET name = ?, email = ?, title = ?, bio = ?, skills = ?,
           portfolio_url = ?, hourly_rate = ?, availability = ?
       WHERE id = ?`,
      [
        name.trim(),
        cleanEmail,
        cleanTitle || null,
        cleanBio || null,
        skills === undefined ? existingRows[0].skills : cleanSkills || null,
        portfolioUrl === undefined ? existingRows[0].portfolio_url : cleanPortfolioUrl || null,
        hourlyRate === undefined ? existingRows[0].hourly_rate : cleanHourlyRate,
        availability === undefined ? existingRows[0].availability : availability,
        req.user.id,
      ]
    );
    const [updatedRows] = await db.execute(
      'SELECT id, name, email, role, title, bio, skills, portfolio_url, hourly_rate, availability, avatar_filename FROM users WHERE id = ?',
      [req.user.id]
    );
    return res.status(200).json({
      message: 'Profile updated',
      user: toPublicUser(updatedRows[0]),
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email is already in use' });
    }
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Could not update profile' });
  }
});

app.patch('/api/me/password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (
    typeof currentPassword !== 'string' ||
    !currentPassword ||
    typeof newPassword !== 'string' ||
    !newPassword
  ) {
    return res.status(400).json({ error: 'currentPassword and newPassword are required' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  if (bcrypt.truncates(newPassword)) {
    return res.status(400).json({ error: 'Password must be 72 bytes or fewer' });
  }

  try {
    const [rows] = await db.execute(
      'SELECT password_hash FROM users WHERE id = ?',
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [
      passwordHash,
      req.user.id,
    ]);
    return res.status(200).json({ message: 'Password updated' });
  } catch (err) {
    console.error('Update password error:', err);
    return res.status(500).json({ error: 'Could not update password' });
  }
});

app.get('/api/freelancers', requireAuth, requireRole('client'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT u.id, u.name, u.email, u.role, u.title, u.bio, u.skills,
              u.portfolio_url, u.hourly_rate, u.availability, u.avatar_filename
       FROM freelancer f
       JOIN users u ON u.id = f.user_id
       ORDER BY u.name ASC`
    );
    return res.json(rows.map(toPublicUser));
  } catch (err) {
    console.error('Fetch freelancers error:', err);
    return res.status(500).json({ error: 'Could not load freelancers' });
  }
});

app.get('/api/freelancers/:id', requireAuth, async (req, res) => {
  const freelancerId = Number(req.params.id);
  if (!Number.isInteger(freelancerId) || freelancerId <= 0) {
    return res.status(400).json({ error: 'Invalid freelancer ID' });
  }
  if (req.user.role !== 'client' && req.user.id !== freelancerId) {
    return res.status(403).json({ error: 'You do not have access to this freelancer profile' });
  }

  try {
    const [rows] = await db.execute(
      `SELECT id, name, email, role, title, bio, skills, portfolio_url,
              hourly_rate, availability, avatar_filename
       FROM users WHERE id = ? AND role = 'freelancer'`,
      [freelancerId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Freelancer not found' });
    }
    const [projectRows] = await db.execute(
      "SELECT COUNT(*) AS total FROM project WHERE freelancer_id = ? AND status = 'Completed'",
      [freelancerId]
    );
    const [milestoneRows] = await db.execute(
      `SELECT COUNT(*) AS total
       FROM milestone m
       JOIN project p ON p.id = m.project_id
       WHERE p.freelancer_id = ? AND m.status = 'Approved'`,
      [freelancerId]
    );
    return res.status(200).json({
      user: toPublicUser(rows[0]),
      completed_projects_count: Number(projectRows[0].total),
      approved_milestones_count: Number(milestoneRows[0].total),
    });
  } catch (err) {
    console.error('Fetch freelancer profile error:', err);
    return res.status(500).json({ error: 'Could not load freelancer profile' });
  }
});

app.post('/api/jobs', requireAuth, requireRole('client'), async (req, res) => {
  const { title, description, category, skills, budgetMin, budgetMax, deadline } = req.body || {};
  const paymentType = req.body?.paymentType === undefined ? 'One-time' : req.body.paymentType;
  const estimatedHours = parseEstimatedHours(req.body?.estimatedHours);
  if (paymentType !== 'One-time' && paymentType !== 'Hourly') {
    return res.status(400).json({ error: "paymentType must be 'One-time' or 'Hourly'" });
  }
  if (!estimatedHours.valid) {
    return res.status(400).json({ error: 'estimatedHours must be between 0.01 and 9999.99' });
  }
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }
  if (title.trim().length > 150) return res.status(400).json({ error: 'title must be 150 characters or fewer' });
  if (typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ error: 'description is required' });
  }
  if (description.trim().length > 5000) return res.status(400).json({ error: 'description must be 5000 characters or fewer' });
  if (typeof category !== 'string' || !category.trim()) {
    return res.status(400).json({ error: 'category is required' });
  }
  if (category.trim().length > 60) return res.status(400).json({ error: 'category must be 60 characters or fewer' });
  if (skills !== undefined && skills !== null && typeof skills !== 'string') {
    return res.status(400).json({ error: 'skills must be a string' });
  }
  if (typeof skills === 'string' && skills.length > 255) return res.status(400).json({ error: 'skills must be 255 characters or fewer' });
  const cleanSkills = normalizeSkills(skills);
  if (cleanSkills && cleanSkills.length > 255) return res.status(400).json({ error: 'skills must be 255 characters or fewer' });

  const parseBudget = (value) => {
    if (value === undefined || value === null || value === '') return { valid: true, value: null };
    if (typeof value !== 'number' && typeof value !== 'string') return { valid: false, value: null };
    if (typeof value === 'string' && !value.trim()) return { valid: true, value: null };
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0.01 || numeric > 999999.99) {
      return { valid: false, value: null };
    }
    const rounded = Number(numeric.toFixed(2));
    return { valid: rounded >= 0.01 && rounded <= 999999.99, value: rounded };
  };
  const min = parseBudget(budgetMin);
  const max = parseBudget(budgetMax);
  if (!min.valid || !max.valid) {
    return res.status(400).json({ error: 'Budgets must be between 0.01 and 999999.99' });
  }
  if (min.value !== null && max.value !== null && max.value < min.value) {
    return res.status(400).json({ error: 'budgetMax must be greater than or equal to budgetMin' });
  }
  let cleanDeadline = null;
  if (deadline !== undefined && deadline !== null && deadline !== '') {
    if (typeof deadline !== 'string' || !isValidDateOnly(deadline.trim())) {
      return res.status(400).json({ error: 'deadline must be a valid YYYY-MM-DD date' });
    }
    cleanDeadline = deadline.trim();
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [result] = await conn.execute(
      `INSERT INTO jobs
         (client_id, title, description, category, skills, budget_min, budget_max,
          payment_type, estimated_hours, deadline)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id, title.trim(), description.trim(), category.trim(), cleanSkills,
        min.value, max.value, paymentType,
        paymentType === 'Hourly' ? estimatedHours.value : null,
        cleanDeadline,
      ]
    );
    const [rows] = await conn.execute(
      `SELECT j.id, j.client_id, u.name AS client_name, j.title, j.description,
              j.category, j.skills, j.budget_min, j.budget_max,
              j.payment_type, j.estimated_hours, j.deadline,
              j.status, j.created_at, 0 AS proposal_count
       FROM jobs j JOIN users u ON u.id = j.client_id
       WHERE j.id = ?`,
      [result.insertId]
    );
    await conn.execute(
      `INSERT INTO notifications (user_id, type, title, message, link_type, link_id)
       SELECT id, 'job_posted', 'New job posted', ?, 'job', ?
       FROM users WHERE role = 'freelancer'`,
      [`${title.trim()} (${paymentType})`, result.insertId]
    );
    await conn.commit();
    return res.status(201).json({ job: toPublicJob(rows[0]) });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Create job error:', err);
    return res.status(500).json({ error: 'Could not create job' });
  } finally {
    if (conn) conn.release();
  }
});

app.get('/api/jobs/mine', requireAuth, requireRole('client'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT j.id, j.client_id, u.name AS client_name, j.title, j.description,
              j.category, j.skills, j.budget_min, j.budget_max,
              j.payment_type, j.estimated_hours, j.deadline,
              j.status, j.created_at,
              (SELECT COUNT(*) FROM proposals p WHERE p.job_id = j.id) AS proposal_count
       FROM jobs j JOIN users u ON u.id = j.client_id
       WHERE j.client_id = ?
       ORDER BY j.created_at DESC, j.id DESC`,
      [req.user.id]
    );
    return res.status(200).json(rows.map((row) => toPublicJob(row)));
  } catch (err) {
    console.error('Fetch client jobs error:', err);
    return res.status(500).json({ error: 'Could not load jobs' });
  }
});

app.get('/api/jobs', requireAuth, requireRole('freelancer'), async (req, res) => {
  const conditions = ["j.status = 'Open'"];
  const params = [];
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q) {
    const pattern = `%${q}%`;
    conditions.push('(LOWER(j.title) LIKE LOWER(?) OR LOWER(j.description) LIKE LOWER(?) OR LOWER(j.category) LIKE LOWER(?) OR LOWER(COALESCE(j.skills, \'\')) LIKE LOWER(?))');
    params.push(pattern, pattern, pattern, pattern);
  }
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  if (category) {
    conditions.push('LOWER(j.category) = LOWER(?)');
    params.push(category);
  }
  const parseFilter = (name) => {
    if (req.query[name] === undefined || req.query[name] === '') return { valid: true, value: null };
    if (typeof req.query[name] !== 'string' || !req.query[name].trim()) return { valid: false, value: null };
    const value = Number(req.query[name]);
    return { valid: Number.isFinite(value) && value >= 0, value };
  };
  const minBudget = parseFilter('minBudget');
  const maxBudget = parseFilter('maxBudget');
  if (!minBudget.valid || !maxBudget.valid) {
    return res.status(400).json({ error: 'Budget filters must be valid non-negative numbers' });
  }
  if (minBudget.value !== null) {
    conditions.push('COALESCE(j.budget_max, j.budget_min) >= ?');
    params.push(minBudget.value);
  }
  if (maxBudget.value !== null) {
    conditions.push('COALESCE(j.budget_min, j.budget_max) <= ?');
    params.push(maxBudget.value);
  }
  const sortOrder = {
    newest: 'j.created_at DESC, j.id DESC',
    budget_high: 'COALESCE(j.budget_max, j.budget_min) IS NULL ASC, COALESCE(j.budget_max, j.budget_min) DESC, j.id DESC',
    budget_low: 'COALESCE(j.budget_min, j.budget_max) IS NULL ASC, COALESCE(j.budget_min, j.budget_max) ASC, j.id DESC',
    deadline: 'j.deadline IS NULL ASC, j.deadline ASC, j.created_at DESC, j.id DESC',
  };
  const requestedSort = req.query.sort === undefined ? 'newest' : req.query.sort;
  if (typeof requestedSort !== 'string' || !Object.hasOwn(sortOrder, requestedSort)) {
    return res.status(400).json({ error: 'sort must be newest, budget_high, budget_low, or deadline' });
  }
  const orderBy = sortOrder[requestedSort];
  try {
    const [rows] = await db.execute(
      `SELECT j.id, j.client_id, u.name AS client_name, j.title, j.description,
              j.category, j.skills, j.budget_min, j.budget_max,
              j.payment_type, j.estimated_hours, j.deadline,
              j.status, j.created_at,
              (SELECT COUNT(*) FROM proposals all_p WHERE all_p.job_id = j.id) AS proposal_count,
              EXISTS(SELECT 1 FROM proposals mine WHERE mine.job_id = j.id AND mine.freelancer_id = ?) AS has_applied,
              (SELECT mine_status.status FROM proposals mine_status
               WHERE mine_status.job_id = j.id AND mine_status.freelancer_id = ? LIMIT 1) AS my_proposal_status
       FROM jobs j JOIN users u ON u.id = j.client_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${orderBy}`,
      [req.user.id, req.user.id, ...params]
    );
    return res.status(200).json(rows.map((row) => toPublicJob(row, true)));
  } catch (err) {
    console.error('Search jobs error:', err);
    return res.status(500).json({ error: 'Could not load jobs' });
  }
});

app.get('/api/jobs/:id', requireAuth, async (req, res) => {
  const jobId = Number(req.params.id);
  if (!Number.isInteger(jobId) || jobId <= 0) return res.status(400).json({ error: 'Invalid job ID' });
  try {
    const [rows] = await db.execute(
      `SELECT j.id, j.client_id, u.name AS client_name, j.title, j.description,
              j.category, j.skills, j.budget_min, j.budget_max,
              j.payment_type, j.estimated_hours, j.deadline,
              j.status, j.created_at,
              (SELECT COUNT(*) FROM proposals p WHERE p.job_id = j.id) AS proposal_count,
              EXISTS(SELECT 1 FROM proposals mine WHERE mine.job_id = j.id AND mine.freelancer_id = ?) AS has_applied,
              (SELECT mine_status.status FROM proposals mine_status
               WHERE mine_status.job_id = j.id AND mine_status.freelancer_id = ? LIMIT 1) AS my_proposal_status
       FROM jobs j JOIN users u ON u.id = j.client_id
       WHERE j.id = ?`,
      [req.user.id, req.user.id, jobId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Job not found' });
    const row = rows[0];
    const isOwner = req.user.role === 'client' && row.client_id === req.user.id;
    const hasApplication = Boolean(row.has_applied);
    if (!isOwner && !(req.user.role === 'freelancer' && (row.status === 'Open' || hasApplication))) {
      return res.status(403).json({ error: 'You do not have access to this job' });
    }
    return res.status(200).json({ job: toPublicJob(row, req.user.role === 'freelancer') });
  } catch (err) {
    console.error('Fetch job error:', err);
    return res.status(500).json({ error: 'Could not load job' });
  }
});

app.patch('/api/jobs/:id', requireAuth, requireRole('client'), async (req, res) => {
  const jobId = Number(req.params.id);
  if (!Number.isInteger(jobId) || jobId <= 0) return res.status(400).json({ error: 'Invalid job ID' });
  const body = req.body || {};
  if (body.title !== undefined && (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 150)) {
    return res.status(400).json({ error: 'title must be a non-empty string of 150 characters or fewer' });
  }
  if (body.description !== undefined && (typeof body.description !== 'string' || !body.description.trim() || body.description.trim().length > 5000)) {
    return res.status(400).json({ error: 'description must be a non-empty string of 5000 characters or fewer' });
  }
  if (body.category !== undefined && (typeof body.category !== 'string' || !body.category.trim() || body.category.trim().length > 60)) {
    return res.status(400).json({ error: 'category must be a non-empty string of 60 characters or fewer' });
  }
  if (body.skills !== undefined && body.skills !== null && typeof body.skills !== 'string') {
    return res.status(400).json({ error: 'skills must be a string' });
  }
  if (typeof body.skills === 'string' && body.skills.length > 255) {
    return res.status(400).json({ error: 'skills must be 255 characters or fewer' });
  }
  if (body.status !== undefined && body.status !== 'Open' && body.status !== 'Closed') {
    return res.status(400).json({ error: "status must be 'Open' or 'Closed'" });
  }
  if (body.paymentType !== undefined && body.paymentType !== 'One-time' && body.paymentType !== 'Hourly') {
    return res.status(400).json({ error: "paymentType must be 'One-time' or 'Hourly'" });
  }
  const parsedHours = body.estimatedHours === undefined
    ? null
    : parseEstimatedHours(body.estimatedHours);
  if (parsedHours && !parsedHours.valid) {
    return res.status(400).json({ error: 'estimatedHours must be between 0.01 and 9999.99' });
  }
  const parseBudget = (value) => {
    if (value === null || value === '') return { valid: true, value: null };
    if (typeof value !== 'number' && typeof value !== 'string') return { valid: false, value: null };
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0.01 || numeric > 999999.99) return { valid: false, value: null };
    const rounded = Number(numeric.toFixed(2));
    return { valid: rounded >= 0.01 && rounded <= 999999.99, value: rounded };
  };
  const min = body.budgetMin === undefined ? null : parseBudget(body.budgetMin);
  const max = body.budgetMax === undefined ? null : parseBudget(body.budgetMax);
  if ((min && !min.valid) || (max && !max.valid)) {
    return res.status(400).json({ error: 'Budgets must be between 0.01 and 999999.99' });
  }
  let cleanDeadline;
  if (body.deadline !== undefined) {
    if (body.deadline === null || body.deadline === '') cleanDeadline = null;
    else if (typeof body.deadline !== 'string' || !isValidDateOnly(body.deadline.trim())) {
      return res.status(400).json({ error: 'deadline must be a valid YYYY-MM-DD date' });
    } else cleanDeadline = body.deadline.trim();
  }
  const cleanSkills = body.skills === undefined ? undefined : normalizeSkills(body.skills);
  if (cleanSkills && cleanSkills.length > 255) return res.status(400).json({ error: 'skills must be 255 characters or fewer' });

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [jobRows] = await conn.execute('SELECT * FROM jobs WHERE id = ? FOR UPDATE', [jobId]);
    if (jobRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Job not found' });
    }
    const job = jobRows[0];
    if (job.client_id !== req.user.id) {
      await conn.rollback();
      return res.status(403).json({ error: 'You do not have access to this job' });
    }
    if (job.status === 'Hired') {
      await conn.rollback();
      return res.status(409).json({ error: 'Hired jobs cannot be modified' });
    }
    const nextMin = min ? min.value : job.budget_min;
    const nextMax = max ? max.value : job.budget_max;
    const nextPaymentType = body.paymentType === undefined ? job.payment_type : body.paymentType;
    const nextEstimatedHours = nextPaymentType === 'One-time'
      ? null
      : (parsedHours ? parsedHours.value : job.estimated_hours);
    if (nextMin !== null && nextMax !== null && Number(nextMax) < Number(nextMin)) {
      await conn.rollback();
      return res.status(400).json({ error: 'budgetMax must be greater than or equal to budgetMin' });
    }
    const updates = [];
    const values = [];
    for (const [key, column, value] of [
      ['title', 'title', typeof body.title === 'string' ? body.title.trim() : undefined],
      ['description', 'description', typeof body.description === 'string' ? body.description.trim() : undefined],
      ['category', 'category', typeof body.category === 'string' ? body.category.trim() : undefined],
      ['skills', 'skills', cleanSkills],
      ['budgetMin', 'budget_min', min?.value],
      ['budgetMax', 'budget_max', max?.value],
      ['paymentType', 'payment_type', nextPaymentType],
      ['estimatedHours', 'estimated_hours', nextEstimatedHours],
      ['deadline', 'deadline', cleanDeadline],
      ['status', 'status', body.status],
    ]) {
      if (body[key] !== undefined || (key === 'estimatedHours' && body.paymentType === 'One-time')) {
        updates.push(`${column} = ?`);
        values.push(value);
      }
    }
    if (updates.length > 0) {
      values.push(jobId);
      await conn.execute(`UPDATE jobs SET ${updates.join(', ')} WHERE id = ?`, values);
    }
    const [updatedRows] = await conn.execute(
      `SELECT j.id, j.client_id, u.name AS client_name, j.title, j.description,
              j.category, j.skills, j.budget_min, j.budget_max,
              j.payment_type, j.estimated_hours, j.deadline,
              j.status, j.created_at,
              (SELECT COUNT(*) FROM proposals p WHERE p.job_id = j.id) AS proposal_count
       FROM jobs j JOIN users u ON u.id = j.client_id WHERE j.id = ?`,
      [jobId]
    );
    await conn.commit();
    return res.status(200).json({ job: toPublicJob(updatedRows[0]) });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Update job error:', err);
    return res.status(500).json({ error: 'Could not update job' });
  } finally {
    if (conn) conn.release();
  }
});

app.delete('/api/jobs/:id', requireAuth, requireRole('client'), async (req, res) => {
  const jobId = Number(req.params.id);
  if (!Number.isInteger(jobId) || jobId <= 0) return res.status(400).json({ error: 'Invalid job ID' });
  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [rows] = await conn.execute('SELECT id, client_id, status FROM jobs WHERE id = ? FOR UPDATE', [jobId]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Job not found' });
    }
    if (rows[0].client_id !== req.user.id) {
      await conn.rollback();
      return res.status(403).json({ error: 'You do not have access to this job' });
    }
    if (rows[0].status === 'Hired') {
      await conn.rollback();
      return res.status(409).json({ error: 'Hired jobs cannot be deleted' });
    }
    const [resumeRows] = await conn.execute(
      'SELECT resume_filename FROM proposals WHERE job_id = ? AND resume_filename IS NOT NULL',
      [jobId]
    );
    await conn.execute('DELETE FROM jobs WHERE id = ?', [jobId]);
    await conn.commit();
    resumeRows.forEach((row) => removeResumeFile(row.resume_filename));
    return res.status(200).json({ message: 'Job deleted', id: jobId });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Delete job error:', err);
    return res.status(500).json({ error: 'Could not delete job' });
  } finally {
    if (conn) conn.release();
  }
});

app.post('/api/jobs/:id/proposals', requireAuth, requireRole('freelancer'), (req, res) => {
  const submitProposal = async (uploadError = null) => {
    const uploadedFilename = req.file?.filename;
    const reject = (status, error) => {
      removeResumeFile(uploadedFilename);
      return res.status(status).json({ error });
    };
    if (uploadError instanceof multer.MulterError) {
      return reject(uploadError.code === 'LIMIT_FILE_SIZE' ? 413 : 400,
        uploadError.code === 'LIMIT_FILE_SIZE' ? 'Resume must be 5 MB or smaller' : uploadError.message);
    }
    if (uploadError) return reject(400, uploadError.message);

    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId) || jobId <= 0) return reject(400, 'Invalid job ID');
    const body = req.body || {};
    const { coverLetter, proposedAmount, estimatedDays } = body;
    if (typeof coverLetter !== 'string' || !coverLetter.trim()) {
      return reject(400, 'coverLetter is required');
    }
    if (coverLetter.trim().length > 3000) return reject(400, 'coverLetter must be 3000 characters or fewer');
    if ((typeof proposedAmount !== 'number' && typeof proposedAmount !== 'string') ||
        (typeof proposedAmount === 'string' && !proposedAmount.trim())) {
      return reject(400, 'proposedAmount must be between 0.01 and 999999.99');
    }
    const parsedAmount = Number(proposedAmount);
    const amount = Number.isFinite(parsedAmount) ? Number(parsedAmount.toFixed(2)) : NaN;
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0.01 || parsedAmount > 999999.99 || !Number.isFinite(amount) || amount < 0.01 || amount > 999999.99) {
      return reject(400, 'proposedAmount must be between 0.01 and 999999.99');
    }
    const parsedDays = typeof estimatedDays === 'string' && /^\d+$/.test(estimatedDays)
      ? Number(estimatedDays)
      : estimatedDays;
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 3650) {
      return reject(400, 'estimatedDays must be an integer from 1 to 3650');
    }

    let conn;
    try {
      conn = await db.getConnection();
      await conn.beginTransaction();
      const [jobRows] = await conn.execute(
        'SELECT id, client_id, title, status FROM jobs WHERE id = ? FOR UPDATE',
        [jobId]
      );
      if (jobRows.length === 0) {
        await conn.rollback();
        return reject(404, 'Job not found');
      }
      const job = jobRows[0];
      if (job.status !== 'Open') {
        await conn.rollback();
        return reject(409, 'This job is no longer accepting proposals');
      }
      const [freelancerRows] = await conn.execute('SELECT name FROM users WHERE id = ?', [req.user.id]);
      const originalName = req.file ? sanitizeOriginalFilename(req.file.originalname) : null;
      const [result] = await conn.execute(
        `INSERT INTO proposals
           (job_id, freelancer_id, cover_letter, proposed_amount, estimated_days,
            resume_filename, resume_original_name, resume_size, resume_mime_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          jobId, req.user.id, coverLetter.trim(), amount, parsedDays,
          req.file?.filename || null, originalName, req.file?.size ?? null, req.file?.mimetype || null,
        ]
      );
      await createNotifications(conn, [{
        userId: job.client_id,
        type: 'proposal_received',
        title: 'New proposal received',
        message: `${freelancerRows[0]?.name || 'A freelancer'} applied to "${job.title}"`,
        linkType: 'job',
        linkId: job.id,
      }]);
      const [proposalRows] = await conn.execute(
        `SELECT id, job_id, freelancer_id, cover_letter, proposed_amount,
                estimated_days, status, created_at, resume_filename,
                resume_original_name, resume_size
         FROM proposals WHERE id = ?`,
        [result.insertId]
      );
      await conn.commit();
      return res.status(201).json({ proposal: toPublicProposal(proposalRows[0]) });
    } catch (err) {
      if (conn) await conn.rollback();
      removeResumeFile(uploadedFilename);
      if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ error: 'You have already applied to this job' });
      }
      console.error('Create proposal error:', err);
      return res.status(500).json({ error: 'Could not submit proposal' });
    } finally {
      if (conn) conn.release();
    }
  };

  if (req.is('multipart/form-data')) {
    return resumeUpload.single('resume')(req, res, (err) => { void submitProposal(err); });
  }
  return submitProposal();
});

app.get('/api/proposals/mine', requireAuth, requireRole('freelancer'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT p.id, p.job_id, p.freelancer_id, p.cover_letter,
              p.proposed_amount, p.estimated_days, p.status, p.created_at,
              p.resume_filename, p.resume_original_name, p.resume_size,
              j.title AS job_title, j.category AS job_category, j.status AS job_status,
              j.budget_min AS job_budget_min, j.budget_max AS job_budget_max,
              j.payment_type, j.estimated_hours, j.deadline AS job_deadline, u.name AS client_name
       FROM proposals p
       JOIN jobs j ON j.id = p.job_id
       JOIN users u ON u.id = j.client_id
       WHERE p.freelancer_id = ?
       ORDER BY p.created_at DESC, p.id DESC`,
      [req.user.id]
    );
    return res.status(200).json(rows.map((row) => ({
      ...toPublicProposal(row),
      job_title: row.job_title,
      job_category: row.job_category,
      job_status: row.job_status,
      job_budget_min: row.job_budget_min,
      job_budget_max: row.job_budget_max,
      payment_type: row.payment_type,
      estimated_hours: row.estimated_hours,
      job_deadline: row.job_deadline,
      client_name: row.client_name,
    })));
  } catch (err) {
    console.error('Fetch own proposals error:', err);
    return res.status(500).json({ error: 'Could not load proposals' });
  }
});

app.delete('/api/proposals/:id', requireAuth, requireRole('freelancer'), async (req, res) => {
  const proposalId = Number(req.params.id);
  if (!Number.isInteger(proposalId) || proposalId <= 0) return res.status(400).json({ error: 'Invalid proposal ID' });
  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [rows] = await conn.execute(
      `SELECT p.id, p.job_id, p.freelancer_id, p.status,
              p.resume_filename, j.status AS job_status
       FROM proposals p JOIN jobs j ON j.id = p.job_id
       WHERE p.id = ? FOR UPDATE`,
      [proposalId]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Proposal not found' });
    }
    const proposal = rows[0];
    if (proposal.freelancer_id !== req.user.id) {
      await conn.rollback();
      return res.status(403).json({ error: 'You do not have access to this proposal' });
    }
    if (proposal.status !== 'Pending' && proposal.status !== 'Shortlisted') {
      await conn.rollback();
      return res.status(409).json({ error: 'Accepted or rejected proposals cannot be withdrawn' });
    }
    await conn.execute('DELETE FROM proposals WHERE id = ?', [proposalId]);
    await conn.commit();
    removeResumeFile(proposal.resume_filename);
    return res.status(200).json({ message: 'Proposal withdrawn', id: proposalId, job_id: proposal.job_id });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Withdraw proposal error:', err);
    return res.status(500).json({ error: 'Could not withdraw proposal' });
  } finally {
    if (conn) conn.release();
  }
});

app.get('/api/jobs/:id/proposals', requireAuth, requireRole('client'), async (req, res) => {
  const jobId = Number(req.params.id);
  if (!Number.isInteger(jobId) || jobId <= 0) return res.status(400).json({ error: 'Invalid job ID' });
  try {
    const [jobRows] = await db.execute('SELECT id, client_id FROM jobs WHERE id = ?', [jobId]);
    if (jobRows.length === 0) return res.status(404).json({ error: 'Job not found' });
    if (jobRows[0].client_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to this job' });
    }
    const [rows] = await db.execute(
      `SELECT p.id, p.job_id, p.freelancer_id, p.cover_letter,
              p.proposed_amount, p.estimated_days, p.status, p.created_at,
              p.resume_filename, p.resume_original_name, p.resume_size,
              u.name AS freelancer_name, u.email AS freelancer_email,
              u.title AS freelancer_title, u.bio AS freelancer_bio,
              u.skills AS freelancer_skills, u.portfolio_url AS freelancer_portfolio_url,
              u.hourly_rate AS freelancer_hourly_rate, u.availability AS freelancer_availability,
              u.avatar_filename AS freelancer_avatar_filename,
              (SELECT COUNT(*) FROM project cp
               WHERE cp.freelancer_id = p.freelancer_id AND cp.status = 'Completed') AS completed_projects_count,
              (SELECT COUNT(*) FROM milestone am
               JOIN project ap ON ap.id = am.project_id
               WHERE ap.freelancer_id = p.freelancer_id AND am.status = 'Approved') AS approved_milestones_count
       FROM proposals p JOIN users u ON u.id = p.freelancer_id
       WHERE p.job_id = ?
       ORDER BY CASE p.status
         WHEN 'Shortlisted' THEN 1 WHEN 'Accepted' THEN 2
         WHEN 'Pending' THEN 3 WHEN 'Rejected' THEN 4 ELSE 5 END,
         p.created_at DESC, p.id DESC`,
      [jobId]
    );
    return res.status(200).json(rows.map((row) => ({
      ...toPublicProposal(row, `/api/proposals/${row.id}/resume`),
      freelancer_name: row.freelancer_name,
      freelancer_email: row.freelancer_email,
      freelancer_title: row.freelancer_title || '',
      freelancer_bio: row.freelancer_bio || '',
      freelancer_skills: row.freelancer_skills || '',
      freelancer_portfolio_url: row.freelancer_portfolio_url || '',
      freelancer_hourly_rate: row.freelancer_hourly_rate ?? null,
      freelancer_availability: row.freelancer_availability || 'Available',
      freelancer_has_avatar: Boolean(row.freelancer_avatar_filename),
      freelancer_avatar_url: row.freelancer_avatar_filename
        ? `/api/users/${row.freelancer_id}/avatar`
        : null,
      completed_projects_count: Number(row.completed_projects_count),
      approved_milestones_count: Number(row.approved_milestones_count),
    })));
  } catch (err) {
    console.error('Fetch job proposals error:', err);
    return res.status(500).json({ error: 'Could not load job proposals' });
  }
});

app.get('/api/proposals/:id/resume', requireAuth, async (req, res) => {
  const proposalId = Number(req.params.id);
  if (!Number.isInteger(proposalId) || proposalId <= 0) {
    return res.status(400).json({ error: 'Invalid proposal ID' });
  }
  try {
    const [rows] = await db.execute(
      `SELECT p.resume_filename, p.resume_original_name, j.client_id
       FROM proposals p JOIN jobs j ON j.id = p.job_id
       WHERE p.id = ?`,
      [proposalId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Proposal not found' });
    const proposal = rows[0];
    if (req.user.role !== 'client' || proposal.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the hiring client can access this resume' });
    }
    if (!proposal.resume_filename) {
      return res.status(404).json({ error: 'No resume attached to this proposal' });
    }
    const resolvedResumeDir = path.resolve(resumeUploadDir);
    const safeFilename = path.basename(proposal.resume_filename);
    const resolvedPath = path.resolve(resolvedResumeDir, safeFilename);
    if (safeFilename !== proposal.resume_filename || !resolvedPath.startsWith(resolvedResumeDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid resume file path' });
    }
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ error: 'Resume file not found' });
    }
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    return res.download(resolvedPath, sanitizeOriginalFilename(proposal.resume_original_name), (err) => {
      if (err && !res.headersSent) {
        console.error('Download resume error:', err);
        res.status(err.code === 'ENOENT' ? 404 : 500).json({ error: 'Could not download resume' });
      }
    });
  } catch (err) {
    console.error('Fetch proposal resume error:', err);
    return res.status(500).json({ error: 'Could not download resume' });
  }
});

app.patch('/api/proposals/:id', requireAuth, requireRole('client'), async (req, res) => {
  const proposalId = Number(req.params.id);
  if (!Number.isInteger(proposalId) || proposalId <= 0) return res.status(400).json({ error: 'Invalid proposal ID' });
  const { status } = req.body || {};
  if (!['Pending', 'Shortlisted', 'Rejected'].includes(status)) {
    return res.status(400).json({ error: "status must be 'Pending', 'Shortlisted', or 'Rejected'" });
  }
  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [rows] = await conn.execute(
      `SELECT p.id, p.job_id, p.freelancer_id, p.cover_letter,
              p.proposed_amount, p.estimated_days, p.status, p.created_at,
              p.resume_filename, p.resume_original_name, p.resume_size,
              j.client_id, j.status AS job_status
       FROM proposals p JOIN jobs j ON j.id = p.job_id
       WHERE p.id = ? FOR UPDATE`,
      [proposalId]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Proposal not found' });
    }
    const proposal = rows[0];
    if (proposal.client_id !== req.user.id) {
      await conn.rollback();
      return res.status(403).json({ error: 'You do not have access to this proposal' });
    }
    if (proposal.job_status !== 'Open' || proposal.status === 'Accepted') {
      await conn.rollback();
      return res.status(409).json({ error: 'Proposal cannot be updated after the job is no longer open' });
    }
    await conn.execute('UPDATE proposals SET status = ? WHERE id = ?', [status, proposalId]);
    const [updatedRows] = await conn.execute(
      `SELECT id, job_id, freelancer_id, cover_letter, proposed_amount,
              estimated_days, status, created_at, resume_filename,
              resume_original_name, resume_size
       FROM proposals WHERE id = ?`,
      [proposalId]
    );
    await conn.commit();
    return res.status(200).json({ proposal: toPublicProposal(updatedRows[0]) });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Update proposal error:', err);
    return res.status(500).json({ error: 'Could not update proposal' });
  } finally {
    if (conn) conn.release();
  }
});

app.post('/api/proposals/:id/accept', requireAuth, requireRole('client'), async (req, res) => {
  const proposalId = Number(req.params.id);
  if (!Number.isInteger(proposalId) || proposalId <= 0) return res.status(400).json({ error: 'Invalid proposal ID' });
  const body = req.body || {};
  if (body.createInitialMilestone !== undefined && typeof body.createInitialMilestone !== 'boolean') {
    return res.status(400).json({ error: 'createInitialMilestone must be a boolean' });
  }
  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [rows] = await conn.execute(
      `SELECT p.id AS proposal_id, p.job_id, p.freelancer_id, p.cover_letter,
              p.proposed_amount, p.estimated_days, p.status AS proposal_status,
              p.created_at AS proposal_created_at, p.resume_filename,
              p.resume_original_name, p.resume_size, j.client_id, j.title AS job_title,
              j.description AS job_description, j.deadline AS job_deadline,
              j.status AS job_status, j.payment_type, j.estimated_hours,
              c.name AS client_name
       FROM proposals p JOIN jobs j ON j.id = p.job_id
       JOIN users c ON c.id = j.client_id
       WHERE p.id = ? FOR UPDATE`,
      [proposalId]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Proposal not found' });
    }
    const selected = rows[0];
    if (selected.client_id !== req.user.id) {
      await conn.rollback();
      return res.status(403).json({ error: 'You do not have access to this proposal' });
    }
    if (selected.job_status !== 'Open' || !['Pending', 'Shortlisted'].includes(selected.proposal_status)) {
      await conn.rollback();
      return res.status(409).json({ error: 'This proposal can no longer be accepted' });
    }
    await conn.execute("UPDATE proposals SET status = 'Accepted' WHERE id = ?", [proposalId]);
    await conn.execute(
      "UPDATE proposals SET status = 'Rejected' WHERE job_id = ? AND id <> ? AND status IN ('Pending', 'Shortlisted')",
      [selected.job_id, proposalId]
    );
    await conn.execute("UPDATE jobs SET status = 'Hired' WHERE id = ?", [selected.job_id]);
    const [projectResult] = await conn.execute(
      `INSERT INTO project (title, description, client_id, freelancer_id, status)
       VALUES (?, ?, ?, ?, 'In Progress')`,
      [selected.job_title, selected.job_description, selected.client_id, selected.freelancer_id]
    );
    let milestoneId = null;
    if (body.createInitialMilestone === true) {
      const milestoneTitle = String(selected.job_title || 'Project deliverable').slice(0, 150) || 'Project deliverable';
      const quotedAmount = Number(selected.proposed_amount);
      let milestoneAmount = quotedAmount;
      let milestoneDescription = 'Initial milestone created from accepted proposal';
      if (selected.payment_type === 'Hourly') {
        const estimatedHours = Number(selected.estimated_hours);
        const calculatedAmount = Number((quotedAmount * estimatedHours).toFixed(2));
        if (Number.isFinite(calculatedAmount) && calculatedAmount > 0 && calculatedAmount <= 99999999.99) {
          milestoneAmount = calculatedAmount;
        }
        if (selected.estimated_hours !== null && selected.estimated_hours !== undefined) {
          milestoneDescription += `; hourly rate ${quotedAmount.toFixed(2)} × ${estimatedHours.toFixed(2)} hours`;
        }
      }
      const [milestoneResult] = await conn.execute(
        `INSERT INTO milestone (project_id, title, description, amount, due_date, status)
         VALUES (?, ?, ?, ?, ?, 'Pending')`,
        [projectResult.insertId, milestoneTitle, milestoneDescription, milestoneAmount, selected.job_deadline || null]
      );
      milestoneId = milestoneResult.insertId;
    }
    await createNotifications(conn, [{
      userId: selected.freelancer_id,
      type: 'hired',
      title: 'You were hired',
      message: `${selected.client_name} hired you for "${selected.job_title}"`,
      linkType: 'project',
      linkId: projectResult.insertId,
    }]);
    const [jobRows] = await conn.execute(
      `SELECT j.id, j.client_id, u.name AS client_name, j.title, j.description,
              j.category, j.skills, j.budget_min, j.budget_max,
              j.payment_type, j.estimated_hours, j.deadline,
              j.status, j.created_at,
              (SELECT COUNT(*) FROM proposals p WHERE p.job_id = j.id) AS proposal_count
       FROM jobs j JOIN users u ON u.id = j.client_id WHERE j.id = ?`,
      [selected.job_id]
    );
    const [proposalRows] = await conn.execute(
      `SELECT id, job_id, freelancer_id, cover_letter, proposed_amount,
              estimated_days, status, created_at FROM proposals WHERE id = ?`,
      [proposalId]
    );
    const [projectRows] = await conn.execute(
      `SELECT p.id, p.title, p.description, p.status, p.created_at,
              p.client_id, c_user.name AS client_name,
              p.freelancer_id, f_user.name AS freelancer_name
       FROM project p
       JOIN users c_user ON c_user.id = p.client_id
       JOIN users f_user ON f_user.id = p.freelancer_id
       WHERE p.id = ?`,
      [projectResult.insertId]
    );
    let milestone = null;
    if (milestoneId !== null) {
      const [milestoneRows] = await conn.execute(
        `SELECT m.id, m.project_id, m.title, m.description, m.amount,
                m.due_date, m.status, m.created_at, e.status AS escrow_status,
                e.funded_at, e.released_at
         FROM milestone m LEFT JOIN escrow_payment e ON e.milestone_id = m.id
         WHERE m.id = ?`,
        [milestoneId]
      );
      milestone = milestoneRows[0];
    }
    await conn.commit();
    return res.status(201).json({
      message: 'Freelancer hired',
      job: toPublicJob(jobRows[0]),
      proposal: toPublicProposal({ ...proposalRows[0], resume_filename: selected.resume_filename,
        resume_original_name: selected.resume_original_name, resume_size: selected.resume_size }),
      project: projectRows[0],
      milestone,
    });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Accept proposal error:', err);
    return res.status(500).json({ error: 'Could not hire freelancer' });
  } finally {
    if (conn) conn.release();
  }
});

app.get('/api/notifications', requireAuth, async (req, res) => {
  const rawLimit = req.query.limit;
  let limit = 30;
  if (rawLimit !== undefined) {
    if (typeof rawLimit !== 'string' || !/^\d+$/.test(rawLimit)) {
      return res.status(400).json({ error: 'limit must be a positive integer' });
    }
    const parsedLimit = Number(rawLimit);
    if (parsedLimit < 1 || !Number.isSafeInteger(parsedLimit)) {
      return res.status(400).json({ error: 'limit must be a positive integer' });
    }
    limit = Math.min(parsedLimit, 50);
  }
  try {
    const [rows] = await db.execute(
      `SELECT id, type, title, message, link_type, link_id, is_read, created_at
       FROM notifications WHERE user_id = ?
       ORDER BY created_at DESC, id DESC LIMIT ?`,
      [req.user.id, limit]
    );
    const [countRows] = await db.execute(
      'SELECT COUNT(*) AS unread_count FROM notifications WHERE user_id = ? AND is_read = 0',
      [req.user.id]
    );
    const notifications = rows.map((row) => ({ ...row, is_read: Number(row.is_read) === 1 }));
    return res.status(200).json({ notifications, unread_count: Number(countRows[0].unread_count) });
  } catch (err) {
    console.error('Fetch notifications error:', err);
    return res.status(500).json({ error: 'Could not load notifications' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req, res) => {
  const notificationId = Number(req.params.id);
  if (!Number.isInteger(notificationId) || notificationId <= 0) {
    return res.status(400).json({ error: 'Invalid notification ID' });
  }
  try {
    const [rows] = await db.execute(
      'SELECT id, user_id, type, title, message, link_type, link_id, is_read, created_at FROM notifications WHERE id = ?',
      [notificationId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Notification not found' });
    if (rows[0].user_id !== req.user.id) return res.status(403).json({ error: 'You do not have access to this notification' });
    await db.execute('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [notificationId, req.user.id]);
    const [updatedRows] = await db.execute(
      'SELECT id, type, title, message, link_type, link_id, is_read, created_at FROM notifications WHERE id = ?',
      [notificationId]
    );
    const [countRows] = await db.execute(
      'SELECT COUNT(*) AS unread_count FROM notifications WHERE user_id = ? AND is_read = 0',
      [req.user.id]
    );
    const notification = { ...updatedRows[0], is_read: Number(updatedRows[0].is_read) === 1 };
    return res.status(200).json({ notification, unread_count: Number(countRows[0].unread_count) });
  } catch (err) {
    console.error('Mark notification read error:', err);
    return res.status(500).json({ error: 'Could not update notification' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req, res) => {
  try {
    await db.execute('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
    return res.status(200).json({ message: 'All notifications marked as read', unread_count: 0 });
  } catch (err) {
    console.error('Mark all notifications read error:', err);
    return res.status(500).json({ error: 'Could not update notifications' });
  }
});

app.delete('/api/notifications/:id', requireAuth, async (req, res) => {
  const notificationId = Number(req.params.id);
  if (!Number.isInteger(notificationId) || notificationId <= 0) {
    return res.status(400).json({ error: 'Invalid notification ID' });
  }
  try {
    const [rows] = await db.execute('SELECT id, user_id FROM notifications WHERE id = ?', [notificationId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Notification not found' });
    if (rows[0].user_id !== req.user.id) return res.status(403).json({ error: 'You do not have access to this notification' });
    await db.execute('DELETE FROM notifications WHERE id = ? AND user_id = ?', [notificationId, req.user.id]);
    const [countRows] = await db.execute(
      'SELECT COUNT(*) AS unread_count FROM notifications WHERE user_id = ? AND is_read = 0',
      [req.user.id]
    );
    return res.status(200).json({
      message: 'Notification deleted',
      id: notificationId,
      unread_count: Number(countRows[0].unread_count),
    });
  } catch (err) {
    console.error('Delete notification error:', err);
    return res.status(500).json({ error: 'Could not delete notification' });
  }
});

app.get('/api/projects', requireAuth, async (req, res) => {
  const ownerColumn =
    req.user.role === 'client' ? 'p.client_id' : 'p.freelancer_id';

  try {
    const [rows] = await db.execute(
      `SELECT
         p.id,
         p.title,
         p.description,
         p.status,
         p.created_at,
         p.client_id,
         c_user.name AS client_name,
         p.freelancer_id,
         f_user.name AS freelancer_name
       FROM project p
       JOIN users c_user ON c_user.id = p.client_id
       JOIN users f_user ON f_user.id = p.freelancer_id
       WHERE ${ownerColumn} = ?
       ORDER BY p.created_at DESC, p.id DESC`,
      [req.user.id]
    );

    return res.json(rows);
  } catch (err) {
    console.error('Fetch projects error:', err);
    return res.status(500).json({ error: 'Could not load projects' });
  }
});

app.post('/api/projects', requireAuth, requireRole('client'), async (req, res) => {
  const { title, description, freelancerId } = req.body || {};
  const clientId = req.user.id;

  if (!title || !title.trim() || !freelancerId) {
    return res.status(400).json({
      error: 'title and freelancerId are required',
    });
  }

  const cId = Number(clientId);
  const fId = Number(freelancerId);

  if (!Number.isInteger(fId) || fId <= 0) {
    return res.status(400).json({ error: 'freelancerId must be a valid ID' });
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

app.get('/api/projects/:id', requireAuth, async (req, res) => {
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

    const project = projectRows[0];
    if (project.client_id !== req.user.id && project.freelancer_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to this project' });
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

app.patch('/api/projects/:id', requireAuth, requireRole('client'), async (req, res) => {
  const projectId = Number(req.params.id);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }
  const body = req.body || {};
  if (body.title !== undefined && (typeof body.title !== 'string' || !body.title.trim())) {
    return res.status(400).json({ error: 'title must be a non-empty string' });
  }
  if (typeof body.title === 'string' && body.title.trim().length > 150) {
    return res.status(400).json({ error: 'title must be 150 characters or fewer' });
  }
  if (body.description !== undefined && typeof body.description !== 'string') {
    return res.status(400).json({ error: 'description must be a string' });
  }
  if (
    body.status !== undefined &&
    !['In Progress', 'Completed', 'Cancelled'].includes(body.status)
  ) {
    return res.status(400).json({ error: 'Invalid project status' });
  }
  if (
    body.freelancerId !== undefined &&
    (!Number.isInteger(Number(body.freelancerId)) || Number(body.freelancerId) <= 0)
  ) {
    return res.status(400).json({ error: 'freelancerId must be a valid ID' });
  }

  try {
    const [projectRows] = await db.execute(
      'SELECT id, client_id, freelancer_id FROM project WHERE id = ?',
      [projectId]
    );
    if (projectRows.length === 0) {
      return res.status(404).json({ error: 'Project not found' });
    }
    const project = projectRows[0];
    if (project.client_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to this project' });
    }

    let nextFreelancerId = project.freelancer_id;
    if (body.freelancerId !== undefined) {
      nextFreelancerId = Number(body.freelancerId);
      if (nextFreelancerId !== project.freelancer_id) {
        const [freelancerRows] = await db.execute(
          `SELECT f.user_id
           FROM freelancer f JOIN users u ON u.id = f.user_id
           WHERE f.user_id = ? AND u.role = 'freelancer'`,
          [nextFreelancerId]
        );
        if (freelancerRows.length === 0) {
          return res.status(400).json({ error: 'freelancerId must be a registered freelancer' });
        }
        const [milestoneRows] = await db.execute(
          'SELECT id FROM milestone WHERE project_id = ? LIMIT 1',
          [projectId]
        );
        const [timeEntryRows] = await db.execute(
          'SELECT id FROM time_entry WHERE project_id = ? LIMIT 1',
          [projectId]
        );
        if (milestoneRows.length > 0 || timeEntryRows.length > 0) {
          return res.status(409).json({
            error: 'Cannot reassign freelancer after milestones or time entries exist',
          });
        }
      }
    }

    const updates = [];
    const values = [];
    if (body.title !== undefined) {
      updates.push('title = ?');
      values.push(body.title.trim());
    }
    if (body.description !== undefined) {
      updates.push('description = ?');
      values.push(body.description.trim());
    }
    if (body.status !== undefined) {
      updates.push('status = ?');
      values.push(body.status);
    }
    if (body.freelancerId !== undefined) {
      updates.push('freelancer_id = ?');
      values.push(nextFreelancerId);
    }
    if (updates.length > 0) {
      values.push(projectId);
      await db.execute(`UPDATE project SET ${updates.join(', ')} WHERE id = ?`, values);
    }
    const [updatedRows] = await db.execute(
      `SELECT p.id, p.title, p.description, p.status, p.created_at,
              p.client_id, c_user.name AS client_name,
              p.freelancer_id, f_user.name AS freelancer_name
       FROM project p
       JOIN users c_user ON c_user.id = p.client_id
       JOIN users f_user ON f_user.id = p.freelancer_id
       WHERE p.id = ?`,
      [projectId]
    );
    return res.status(200).json(updatedRows[0]);
  } catch (err) {
    console.error('Update project error:', err);
    return res.status(500).json({ error: 'Could not update project' });
  }
});

app.delete('/api/projects/:id', requireAuth, requireRole('client'), async (req, res) => {
  const projectId = Number(req.params.id);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }
  let conn;
  const submissionFilenames = [];
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [projectRows] = await conn.execute(
      'SELECT id, client_id FROM project WHERE id = ? FOR UPDATE',
      [projectId]
    );
    if (projectRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Project not found' });
    }
    if (projectRows[0].client_id !== req.user.id) {
      await conn.rollback();
      return res.status(403).json({ error: 'You do not have access to this project' });
    }
    const [fundedRows] = await conn.execute(
      `SELECT m.id FROM milestone m
       JOIN escrow_payment e ON e.milestone_id = m.id
       WHERE m.project_id = ? AND e.status = 'Funded'
       LIMIT 1 FOR UPDATE`,
      [projectId]
    );
    if (fundedRows.length > 0) {
      await conn.rollback();
      return res.status(409).json({ error: 'Cannot delete a project with funded simulated escrow' });
    }
    const [submissionRows] = await conn.execute(
      `SELECT ws.saved_filename FROM work_submission ws
       JOIN milestone m ON m.id = ws.milestone_id
       WHERE m.project_id = ?`,
      [projectId]
    );
    submissionFilenames.push(...submissionRows.map((row) => row.saved_filename));
    await conn.execute(
      'DELETE r FROM review r JOIN milestone m ON m.id = r.milestone_id WHERE m.project_id = ?',
      [projectId]
    );
    await conn.execute(
      'DELETE ws FROM work_submission ws JOIN milestone m ON m.id = ws.milestone_id WHERE m.project_id = ?',
      [projectId]
    );
    await conn.execute(
      'DELETE e FROM escrow_payment e JOIN milestone m ON m.id = e.milestone_id WHERE m.project_id = ?',
      [projectId]
    );
    await conn.execute('DELETE FROM time_entry WHERE project_id = ?', [projectId]);
    await conn.execute('DELETE FROM milestone WHERE project_id = ?', [projectId]);
    await conn.execute('DELETE FROM project WHERE id = ?', [projectId]);
    await conn.commit();
    submissionFilenames.forEach((savedFilename) => {
      if (path.basename(savedFilename) === savedFilename) {
        removeUploadedFile({ path: path.join(uploadDir, savedFilename) });
      }
    });
    return res.status(200).json({ message: 'Project deleted', id: projectId });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Delete project error:', err);
    return res.status(500).json({ error: 'Could not delete project' });
  } finally {
    if (conn) conn.release();
  }
});

app.post('/api/projects/:id/milestones', requireAuth, requireRole('client'), async (req, res) => {
  const projectId = Number(req.params.id);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }

  const { title, description, amount, dueDate } = req.body || {};

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    amount === undefined ||
    amount === null ||
    amount === ''
  ) {
    return res.status(400).json({ error: 'title and amount are required' });
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({ error: 'amount must be a positive number' });
  }

  const cleanAmount = parsedAmount.toFixed(2);
  if (Number(cleanAmount) <= 0 || Number(cleanAmount) > 99999999.99) {
    return res.status(400).json({ error: 'amount must be between 0.01 and 99999999.99' });
  }

  let cleanDueDate = null;
  if (dueDate !== undefined && dueDate !== null && String(dueDate).trim() !== '') {
    const trimmedDate = String(dueDate).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      return res.status(400).json({ error: 'dueDate must use YYYY-MM-DD format' });
    }
    cleanDueDate = trimmedDate;
  }

  const cleanTitle = title.trim();
  const cleanDescription = typeof description === 'string' ? description.trim() : '';

  try {
    const [projectRows] = await db.execute(
      'SELECT id, client_id FROM project WHERE id = ?',
      [projectId]
    );

    if (projectRows.length === 0) {
      return res.status(404).json({ error: 'Project not found' });
    }

    if (projectRows[0].client_id !== req.user.id) {
      return res.status(403).json({
        error: 'Only the project client can create milestones',
      });
    }
    const [result] = await db.execute(
      'INSERT INTO milestone (project_id, title, description, amount, due_date) VALUES (?, ?, ?, ?, ?)',
      [projectId, cleanTitle, cleanDescription, cleanAmount, cleanDueDate]
    );

    return res.status(201).json({
      id: result.insertId,
      project_id: projectId,
      title: cleanTitle,
      description: cleanDescription,
      amount: cleanAmount,
      due_date: cleanDueDate,
      status: 'Pending',
    });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(404).json({ error: 'Project not found' });
    }
    if (err.code === 'ER_TRUNCATED_WRONG_VALUE' || err.code === 'ER_WRONG_VALUE') {
      return res.status(400).json({ error: 'dueDate is not a valid calendar date' });
    }
    console.error('Create milestone error:', err);
    return res.status(500).json({ error: 'Could not create milestone' });
  }
});

app.patch('/api/milestones/:id', requireAuth, requireRole('client'), async (req, res) => {
  const milestoneId = Number(req.params.id);
  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }
  const body = req.body || {};
  if (body.title !== undefined && (typeof body.title !== 'string' || !body.title.trim())) {
    return res.status(400).json({ error: 'title must be a non-empty string' });
  }
  if (typeof body.title === 'string' && body.title.trim().length > 150) {
    return res.status(400).json({ error: 'title must be 150 characters or fewer' });
  }
  if (body.description !== undefined && typeof body.description !== 'string') {
    return res.status(400).json({ error: 'description must be a string' });
  }
  let cleanDueDate;
  if (body.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === '') {
      cleanDueDate = null;
    } else if (typeof body.dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.dueDate.trim())) {
      return res.status(400).json({ error: 'dueDate must use YYYY-MM-DD format' });
    } else {
      cleanDueDate = body.dueDate.trim();
      const parsedDate = new Date(`${cleanDueDate}T00:00:00.000Z`);
      if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== cleanDueDate) {
        return res.status(400).json({ error: 'dueDate is not a valid calendar date' });
      }
    }
  }
  let cleanAmount;
  if (body.amount !== undefined) {
    const parsedAmount = Number(body.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }
    cleanAmount = parsedAmount.toFixed(2);
    if (Number(cleanAmount) <= 0 || Number(cleanAmount) > 99999999.99) {
      return res.status(400).json({ error: 'amount must be between 0.01 and 99999999.99' });
    }
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [milestoneRows] = await conn.execute(
      `SELECT m.id, m.project_id, m.title, m.description, m.amount,
              m.due_date, m.status, m.created_at, p.client_id,
              e.id AS escrow_id, e.status AS escrow_status,
              e.funded_at, e.released_at
       FROM milestone m
       JOIN project p ON p.id = m.project_id
       LEFT JOIN escrow_payment e ON e.milestone_id = m.id
       WHERE m.id = ?
       FOR UPDATE`,
      [milestoneId]
    );
    if (milestoneRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Milestone not found' });
    }
    const milestone = milestoneRows[0];
    if (milestone.client_id !== req.user.id) {
      await conn.rollback();
      return res.status(403).json({ error: 'Only the project client can update this milestone' });
    }
    if (
      cleanAmount !== undefined &&
      Number(cleanAmount) !== Number(milestone.amount) &&
      (milestone.status !== 'Pending' || milestone.escrow_id !== null)
    ) {
      await conn.rollback();
      return res.status(409).json({ error: 'Amount cannot be changed after escrow is funded' });
    }

    const updates = [];
    const values = [];
    if (body.title !== undefined) {
      updates.push('title = ?');
      values.push(body.title.trim());
    }
    if (body.description !== undefined) {
      updates.push('description = ?');
      values.push(body.description.trim());
    }
    if (body.amount !== undefined) {
      updates.push('amount = ?');
      values.push(cleanAmount);
    }
    if (body.dueDate !== undefined) {
      updates.push('due_date = ?');
      values.push(cleanDueDate);
    }
    if (updates.length > 0) {
      values.push(milestoneId);
      await conn.execute(`UPDATE milestone SET ${updates.join(', ')} WHERE id = ?`, values);
    }
    const [updatedRows] = await conn.execute(
      `SELECT m.id, m.project_id, m.title, m.description, m.amount,
              m.due_date, m.status, m.created_at, e.status AS escrow_status,
              e.funded_at, e.released_at
       FROM milestone m
       LEFT JOIN escrow_payment e ON e.milestone_id = m.id
       WHERE m.id = ?`,
      [milestoneId]
    );
    await conn.commit();
    return res.status(200).json(updatedRows[0]);
  } catch (err) {
    if (conn) await conn.rollback();
    if (err.code === 'ER_TRUNCATED_WRONG_VALUE' || err.code === 'ER_WRONG_VALUE') {
      return res.status(400).json({ error: 'dueDate is not a valid calendar date' });
    }
    console.error('Update milestone error:', err);
    return res.status(500).json({ error: 'Could not update milestone' });
  } finally {
    if (conn) conn.release();
  }
});

app.delete('/api/milestones/:id', requireAuth, requireRole('client'), async (req, res) => {
  const milestoneId = Number(req.params.id);
  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }
  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [milestoneRows] = await conn.execute(
      `SELECT m.id, m.project_id, m.status, p.client_id, e.id AS escrow_id
       FROM milestone m
       JOIN project p ON p.id = m.project_id
       LEFT JOIN escrow_payment e ON e.milestone_id = m.id
       WHERE m.id = ?
       FOR UPDATE`,
      [milestoneId]
    );
    if (milestoneRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Milestone not found' });
    }
    const milestone = milestoneRows[0];
    if (milestone.client_id !== req.user.id) {
      await conn.rollback();
      return res.status(403).json({ error: 'Only the project client can delete this milestone' });
    }
    if (milestone.status !== 'Pending' || milestone.escrow_id !== null) {
      await conn.rollback();
      return res.status(409).json({ error: 'Only pending unfunded milestones can be deleted' });
    }
    await conn.execute('DELETE FROM milestone WHERE id = ?', [milestoneId]);
    await conn.commit();
    return res.status(200).json({
      message: 'Milestone deleted',
      id: milestoneId,
      project_id: milestone.project_id,
    });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Delete milestone error:', err);
    return res.status(500).json({ error: 'Could not delete milestone' });
  } finally {
    if (conn) conn.release();
  }
});

app.post('/api/milestones/:id/fund', requireAuth, requireRole('client'), async (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [milestoneRows] = await conn.execute(
  `SELECT m.id, m.project_id, m.amount, m.status, p.client_id
   FROM milestone m
   JOIN project p ON p.id = m.project_id
   WHERE m.id = ?
   FOR UPDATE`,
  [milestoneId]
);

if (milestoneRows.length === 0) {
  await conn.rollback();
  return res.status(404).json({ error: 'Milestone not found' });
}

const milestone = milestoneRows[0];

if (milestone.client_id !== req.user.id) {
  await conn.rollback();
  return res.status(403).json({
    error: 'Only the project client can fund this milestone',
  });
}

    const [escrowResult] = await conn.execute(
      `INSERT INTO escrow_payment (milestone_id, amount, status, funded_at)
       VALUES (?, ?, 'Funded', NOW())`,
      [milestoneId, milestone.amount]
    );

    await conn.execute(
      "UPDATE milestone SET status = 'Funded' WHERE id = ?",
      [milestoneId]
    );

    await conn.commit();

    return res.status(200).json({
      message: 'Milestone funded',
      milestone_id: milestoneId,
      project_id: milestone.project_id,
      escrow_id: escrowResult.insertId,
      amount: milestone.amount,
      status: 'Funded',
      escrow_status: 'Funded',
    });
  } catch (err) {
    if (conn) await conn.rollback();

    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'This milestone has already been funded' });
    }

    console.error('Fund milestone error:', err);
    return res.status(500).json({ error: 'Could not fund milestone' });
  } finally {
    if (conn) conn.release();
  }
});

const uploadDir = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const allowedExtensions = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.zip',
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedExtensions.has(ext)) {
    return cb(null, true);
  }
  return cb(
    new Error('Unsupported file type. Allowed: pdf, doc, docx, txt, png, jpg, jpeg, zip')
  );
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
});

function removeUploadedFile(file) {
  if (file && file.path) {
    fs.unlink(file.path, () => {});
  }
}

const resumeUploadDir = path.join(uploadDir, 'resumes');
fs.mkdirSync(resumeUploadDir, { recursive: true });

const resumeTypes = new Map([
  ['.pdf', 'application/pdf'],
  ['.doc', 'application/msword'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
]);
const resumeUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, resumeUploadDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname.replace(/\\/g, '/')).toLowerCase();
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
    },
  }),
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname.replace(/\\/g, '/')).toLowerCase();
    if (resumeTypes.get(ext) === file.mimetype) return cb(null, true);
    return cb(new Error('Resume must be a PDF, DOC, or DOCX file'));
  },
  limits: { fileSize: 5 * 1024 * 1024 },
});

function removeResumeFile(filename) {
  if (typeof filename !== 'string' || !filename || path.basename(filename) !== filename) return;
  const resolvedResumeDir = path.resolve(resumeUploadDir);
  const resolvedPath = path.resolve(resolvedResumeDir, filename);
  if (!resolvedPath.startsWith(resolvedResumeDir + path.sep)) return;
  try {
    fs.unlinkSync(resolvedPath);
  } catch {
    // A missing file is already clean; other unlink failures must not break the API response.
  }
}

function sanitizeOriginalFilename(filename) {
  const portableName = String(filename || '').replace(/\\/g, '/');
  const safeName = path.basename(portableName).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 255);
  return safeName || 'resume';
}

const avatarUploadDir = path.join(uploadDir, 'avatars');
fs.mkdirSync(avatarUploadDir, { recursive: true });

const avatarExtensions = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const avatarMimeTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
const avatarStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, avatarUploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  },
});
const avatarUpload = multer({
  storage: avatarStorage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (avatarExtensions.has(ext) && avatarMimeTypes.has(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error('Avatar must be a PNG, JPG, JPEG, or WEBP image'));
  },
  limits: { fileSize: 2 * 1024 * 1024 },
});

function removeAvatarFile(filename) {
  if (!filename || path.basename(filename) !== filename) return;
  const resolvedAvatarDir = path.resolve(avatarUploadDir);
  const filePath = path.resolve(resolvedAvatarDir, filename);
  if (!filePath.startsWith(resolvedAvatarDir + path.sep)) return;
  fs.unlink(filePath, () => {});
}

app.post('/api/me/avatar', requireAuth, (req, res) => {
  avatarUpload.single('avatar')(req, res, async (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'Avatar must be 2 MB or smaller' });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach an avatar image' });
    }

    let avatarUpdated = false;
    try {
      const [currentRows] = await db.execute(
        'SELECT avatar_filename FROM users WHERE id = ?',
        [req.user.id]
      );
      if (currentRows.length === 0) {
        removeAvatarFile(req.file.filename);
        return res.status(404).json({ error: 'User not found' });
      }
      const previousFilename = currentRows[0].avatar_filename;
      await db.execute('UPDATE users SET avatar_filename = ? WHERE id = ?', [
        req.file.filename,
        req.user.id,
      ]);
      avatarUpdated = true;
      if (previousFilename && previousFilename !== req.file.filename) {
        removeAvatarFile(previousFilename);
      }
      const [updatedRows] = await db.execute(
        'SELECT id, name, email, role, title, bio, skills, portfolio_url, hourly_rate, availability, avatar_filename FROM users WHERE id = ?',
        [req.user.id]
      );
      return res.status(200).json({
        message: 'Avatar updated',
        user: toPublicUser(updatedRows[0]),
      });
    } catch (dbErr) {
      if (!avatarUpdated) removeAvatarFile(req.file.filename);
      console.error('Update avatar error:', dbErr);
      return res.status(500).json({ error: 'Could not update avatar' });
    }
  });
});

app.delete('/api/me/avatar', requireAuth, async (req, res) => {
  try {
    const [currentRows] = await db.execute(
      'SELECT avatar_filename FROM users WHERE id = ?',
      [req.user.id]
    );
    if (currentRows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const previousFilename = currentRows[0].avatar_filename;
    await db.execute('UPDATE users SET avatar_filename = NULL WHERE id = ?', [req.user.id]);
    removeAvatarFile(previousFilename);
    const [updatedRows] = await db.execute(
      'SELECT id, name, email, role, title, bio, skills, portfolio_url, hourly_rate, availability, avatar_filename FROM users WHERE id = ?',
      [req.user.id]
    );
    return res.status(200).json({
      message: 'Avatar removed',
      user: toPublicUser(updatedRows[0]),
    });
  } catch (err) {
    console.error('Remove avatar error:', err);
    return res.status(500).json({ error: 'Could not remove avatar' });
  }
});

app.get('/api/users/:id/avatar', requireAuth, async (req, res) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: 'Invalid user ID' });
  }
  try {
    const [rows] = await db.execute(
      'SELECT id, role, avatar_filename FROM users WHERE id = ?',
      [userId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Avatar not found' });
    }
    const targetUser = rows[0];
    let hasSharedProject = userId === req.user.id;
    if (!hasSharedProject) {
      const [sharedRows] = await db.execute(
        `SELECT id FROM project
         WHERE (client_id = ? AND freelancer_id = ?)
            OR (client_id = ? AND freelancer_id = ?)
         LIMIT 1`,
        [req.user.id, userId, userId, req.user.id]
      );
      hasSharedProject = sharedRows.length > 0;
    }
    if (
      !hasSharedProject &&
      !(req.user.role === 'client' && targetUser.role === 'freelancer')
    ) {
      return res.status(403).json({ error: 'You do not have access to this avatar' });
    }
    if (!targetUser.avatar_filename) {
      return res.status(404).json({ error: 'Avatar not found' });
    }
    const safeFilename = path.basename(rows[0].avatar_filename);
    const resolvedAvatarDir = path.resolve(avatarUploadDir);
    const filePath = path.resolve(resolvedAvatarDir, safeFilename);
    if (
      safeFilename !== rows[0].avatar_filename ||
      !filePath.startsWith(resolvedAvatarDir + path.sep)
    ) {
      return res.status(400).json({ error: 'Invalid file path' });
    }
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Avatar file not found' });
    }
    res.setHeader('Cache-Control', 'private, no-store');
    return res.sendFile(filePath, (err) => {
      if (err && !res.headersSent) {
        console.error('Send avatar error:', err);
        return res.status(err.code === 'ENOENT' ? 404 : 500).json({
          error: 'Could not load avatar',
        });
      }
    });
  } catch (err) {
    console.error('Fetch avatar error:', err);
    return res.status(500).json({ error: 'Could not load avatar' });
  }
});

app.delete('/api/me', requireAuth, async (req, res) => {
  const { password } = req.body || {};
  if (typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'password is required' });
  }

  let conn;
  let avatarFilename = null;
  const submissionFilenames = [];
  const resumeFilenames = [];
  try {
    const [passwordRows] = await db.execute(
      'SELECT password_hash FROM users WHERE id = ?',
      [req.user.id]
    );
    if (passwordRows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (!(await bcrypt.compare(password, passwordRows[0].password_hash))) {
      return res.status(401).json({ error: 'Password is incorrect' });
    }

    conn = await db.getConnection();
    await conn.beginTransaction();
    const [userRows] = await conn.execute(
      'SELECT avatar_filename FROM users WHERE id = ? FOR UPDATE',
      [req.user.id]
    );
    if (userRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'User not found' });
    }
    avatarFilename = userRows[0].avatar_filename;

    if (req.user.role === 'client') {
      const [fundedRows] = await conn.execute(
        `SELECT m.id
         FROM milestone m
         JOIN project p ON p.id = m.project_id
         JOIN escrow_payment e ON e.milestone_id = m.id
         WHERE p.client_id = ? AND e.status = 'Funded'
         LIMIT 1 FOR UPDATE`,
        [req.user.id]
      );
      if (fundedRows.length > 0) {
        await conn.rollback();
        return res.status(409).json({
          error: 'Cannot delete account while simulated escrow is funded on an active milestone',
        });
      }
      const [submissionRows] = await conn.execute(
        `SELECT ws.saved_filename
         FROM work_submission ws
         JOIN milestone m ON m.id = ws.milestone_id
         JOIN project p ON p.id = m.project_id
         WHERE p.client_id = ?`,
        [req.user.id]
      );
      submissionFilenames.push(...submissionRows.map((row) => row.saved_filename));
      const [resumeRows] = await conn.execute(
        `SELECT pr.resume_filename
         FROM proposals pr JOIN jobs j ON j.id = pr.job_id
         WHERE j.client_id = ? AND pr.resume_filename IS NOT NULL`,
        [req.user.id]
      );
      resumeFilenames.push(...resumeRows.map((row) => row.resume_filename));
      await conn.execute(
        `DELETE r FROM review r
         JOIN milestone m ON m.id = r.milestone_id
         JOIN project p ON p.id = m.project_id
         WHERE p.client_id = ?`,
        [req.user.id]
      );
      await conn.execute(
        `DELETE ws FROM work_submission ws
         JOIN milestone m ON m.id = ws.milestone_id
         JOIN project p ON p.id = m.project_id
         WHERE p.client_id = ?`,
        [req.user.id]
      );
      await conn.execute(
        `DELETE e FROM escrow_payment e
         JOIN milestone m ON m.id = e.milestone_id
         JOIN project p ON p.id = m.project_id
         WHERE p.client_id = ?`,
        [req.user.id]
      );
      await conn.execute(
        'DELETE FROM time_entry WHERE project_id IN (SELECT id FROM project WHERE client_id = ?)',
        [req.user.id]
      );
      await conn.execute(
        'DELETE FROM milestone WHERE project_id IN (SELECT id FROM project WHERE client_id = ?)',
        [req.user.id]
      );
      await conn.execute('DELETE FROM project WHERE client_id = ?', [req.user.id]);
    } else {
      const [projectRows] = await conn.execute(
        'SELECT id FROM project WHERE freelancer_id = ? LIMIT 1 FOR UPDATE',
        [req.user.id]
      );
      if (projectRows.length > 0) {
        await conn.rollback();
        return res.status(409).json({
          error: 'Cannot delete account while assigned to existing projects',
        });
      }
      const [submissionRows] = await conn.execute(
        'SELECT saved_filename FROM work_submission WHERE freelancer_id = ?',
        [req.user.id]
      );
      submissionFilenames.push(...submissionRows.map((row) => row.saved_filename));
      const [resumeRows] = await conn.execute(
        'SELECT resume_filename FROM proposals WHERE freelancer_id = ? AND resume_filename IS NOT NULL',
        [req.user.id]
      );
      resumeFilenames.push(...resumeRows.map((row) => row.resume_filename));
    }

    await conn.execute('DELETE FROM users WHERE id = ?', [req.user.id]);
    await conn.commit();
    submissionFilenames.forEach((savedFilename) => {
      if (path.basename(savedFilename) === savedFilename) {
        removeUploadedFile({ path: path.join(uploadDir, savedFilename) });
      }
    });
    resumeFilenames.forEach(removeResumeFile);
    removeAvatarFile(avatarFilename);
    return res.status(200).json({ message: 'Account deleted' });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Delete account error:', err);
    return res.status(500).json({ error: 'Could not delete account' });
  } finally {
    if (conn) conn.release();
  }
});

app.post('/api/milestones/:id/submissions', requireAuth, requireRole('freelancer'), (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  upload.single('file')(req, res, async (err) => {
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

    const { notes } = req.body || {};
    const fId = req.user.id;

    if (!Number.isInteger(fId) || fId <= 0) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'A valid freelancerId is required' });
    }

    const cleanNotes = typeof notes === 'string' ? notes.trim() : '';

    let conn;
    try {
      conn = await db.getConnection();
      await conn.beginTransaction();

      const [milestoneRows] = await conn.execute(
        `SELECT m.id, m.project_id, m.title, m.status,
                p.freelancer_id, p.client_id, u.name AS freelancer_name
         FROM milestone m
         JOIN project p ON p.id = m.project_id
         JOIN users u ON u.id = p.freelancer_id
         WHERE m.id = ?
         FOR UPDATE`,
        [milestoneId]
      );

      if (milestoneRows.length === 0) {
        await conn.rollback();
        removeUploadedFile(req.file);
        return res.status(404).json({ error: 'Milestone not found' });
      }

      const milestone = milestoneRows[0];

      if (milestone.freelancer_id !== fId) {
        await conn.rollback();
        removeUploadedFile(req.file);
        return res.status(403).json({
          error: 'Only the assigned freelancer can submit work for this milestone',
        });
      }

      if (milestone.status !== 'Funded' && milestone.status !== 'Revision Requested') {
        await conn.rollback();
        removeUploadedFile(req.file);
        return res.status(409).json({
          error: `Cannot submit work while milestone status is '${milestone.status}'`,
        });
      }

      const [result] = await conn.execute(
        `INSERT INTO work_submission
           (milestone_id, freelancer_id, original_name, saved_filename, file_size, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          milestoneId,
          fId,
          req.file.originalname,
          req.file.filename,
          req.file.size,
          cleanNotes || null,
        ]
      );

      await conn.execute(
        "UPDATE milestone SET status = 'Submitted' WHERE id = ?",
        [milestoneId]
      );

      await createNotifications(conn, [{
        userId: milestone.client_id,
        type: 'milestone_submitted',
        title: 'Milestone submitted',
        message: `${milestone.freelancer_name} submitted work for "${milestone.title}"`,
        linkType: 'project',
        linkId: milestone.project_id,
      }]);

      await conn.commit();

      return res.status(201).json({
        message: 'Work submitted',
        submission: {
          id: result.insertId,
          milestone_id: milestoneId,
          freelancer_id: fId,
          original_name: req.file.originalname,
          saved_filename: req.file.filename,
          file_size: req.file.size,
          notes: cleanNotes || null,
        },
        milestone_status: 'Submitted',
      });
    } catch (dbErr) {
      if (conn) await conn.rollback();
      removeUploadedFile(req.file);
      console.error('Submission error:', dbErr);
      return res.status(500).json({ error: 'Could not save submission' });
    } finally {
      if (conn) conn.release();
    }
  });
});

app.post('/api/projects/:id/time-entries', requireAuth, requireRole('freelancer'), async (req, res) => {
  const projectId = Number(req.params.id);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }

  const { hours, description, workDate } = req.body || {};
  const fId = req.user.id;

  if (hours === undefined || hours === null || hours === '') {
    return res.status(400).json({ error: 'hours is required' });
  }

  const parsedHours = Number(hours);
  if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
    return res.status(400).json({ error: 'hours must be a positive number' });
  }

  const cleanHours = parsedHours.toFixed(2);
  if (Number(cleanHours) <= 0 || Number(cleanHours) > 999.99) {
    return res.status(400).json({ error: 'hours must be between 0.01 and 999.99' });
  }

  if (typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ error: 'description is required' });
  }

  const cleanDescription = description.trim();
  if (cleanDescription.length > 255) {
    return res.status(400).json({ error: 'description must be 255 characters or fewer' });
  }

  const trimmedDate = typeof workDate === 'string' ? workDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
    return res.status(400).json({ error: 'workDate is required in YYYY-MM-DD format' });
  }

  try {
    const [projectRows] = await db.execute(
      'SELECT id, freelancer_id FROM project WHERE id = ?',
      [projectId]
    );

    if (projectRows.length === 0) {
      return res.status(404).json({ error: 'Project not found' });
    }

    if (projectRows[0].freelancer_id !== fId) {
      return res.status(403).json({
        error: 'Only the assigned freelancer can log time on this project',
      });
    }

    const [result] = await db.execute(
      `INSERT INTO time_entry (project_id, freelancer_id, hours, description, work_date)
       VALUES (?, ?, ?, ?, ?)`,
      [projectId, fId, cleanHours, cleanDescription, trimmedDate]
    );

    return res.status(201).json({
      id: result.insertId,
      project_id: projectId,
      freelancer_id: fId,
      hours: cleanHours,
      description: cleanDescription,
      work_date: trimmedDate,
    });
  } catch (err) {
    if (err.code === 'ER_TRUNCATED_WRONG_VALUE' || err.code === 'ER_WRONG_VALUE') {
      return res.status(400).json({ error: 'workDate is not a valid calendar date' });
    }
    console.error('Create time entry error:', err);
    return res.status(500).json({ error: 'Could not log time entry' });
  }
});

app.patch('/api/time-entries/:id', requireAuth, requireRole('freelancer'), async (req, res) => {
  const entryId = Number(req.params.id);
  if (!Number.isInteger(entryId) || entryId <= 0) {
    return res.status(400).json({ error: 'Invalid time entry ID' });
  }
  const { hours, description, workDate } = req.body || {};
  if (hours === undefined || hours === null || hours === '') {
    return res.status(400).json({ error: 'hours is required' });
  }
  const parsedHours = Number(hours);
  if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
    return res.status(400).json({ error: 'hours must be a positive number' });
  }
  const cleanHours = parsedHours.toFixed(2);
  if (Number(cleanHours) <= 0 || Number(cleanHours) > 999.99) {
    return res.status(400).json({ error: 'hours must be between 0.01 and 999.99' });
  }
  if (typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ error: 'description is required' });
  }
  const cleanDescription = description.trim();
  if (cleanDescription.length > 255) {
    return res.status(400).json({ error: 'description must be 255 characters or fewer' });
  }
  const trimmedDate = typeof workDate === 'string' ? workDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
    return res.status(400).json({ error: 'workDate is required in YYYY-MM-DD format' });
  }
  const parsedDate = new Date(`${trimmedDate}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== trimmedDate) {
    return res.status(400).json({ error: 'workDate is not a valid calendar date' });
  }

  try {
    const [entryRows] = await db.execute(
      'SELECT id, project_id, freelancer_id FROM time_entry WHERE id = ?',
      [entryId]
    );
    if (entryRows.length === 0) {
      return res.status(404).json({ error: 'Time entry not found' });
    }
    if (entryRows[0].freelancer_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to this time entry' });
    }
    await db.execute(
      'UPDATE time_entry SET hours = ?, description = ?, work_date = ? WHERE id = ?',
      [cleanHours, cleanDescription, trimmedDate, entryId]
    );
    const [updatedRows] = await db.execute(
      'SELECT id, project_id, freelancer_id, hours, description, work_date, created_at FROM time_entry WHERE id = ?',
      [entryId]
    );
    return res.status(200).json(updatedRows[0]);
  } catch (err) {
    if (err.code === 'ER_TRUNCATED_WRONG_VALUE' || err.code === 'ER_WRONG_VALUE') {
      return res.status(400).json({ error: 'workDate is not a valid calendar date' });
    }
    console.error('Update time entry error:', err);
    return res.status(500).json({ error: 'Could not update time entry' });
  }
});

app.delete('/api/time-entries/:id', requireAuth, requireRole('freelancer'), async (req, res) => {
  const entryId = Number(req.params.id);
  if (!Number.isInteger(entryId) || entryId <= 0) {
    return res.status(400).json({ error: 'Invalid time entry ID' });
  }
  try {
    const [entryRows] = await db.execute(
      'SELECT id, project_id, freelancer_id FROM time_entry WHERE id = ?',
      [entryId]
    );
    if (entryRows.length === 0) {
      return res.status(404).json({ error: 'Time entry not found' });
    }
    const entry = entryRows[0];
    if (entry.freelancer_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to this time entry' });
    }
    await db.execute('DELETE FROM time_entry WHERE id = ?', [entryId]);
    return res.status(200).json({
      message: 'Time entry deleted',
      id: entryId,
      project_id: entry.project_id,
    });
  } catch (err) {
    console.error('Delete time entry error:', err);
    return res.status(500).json({ error: 'Could not delete time entry' });
  }
});

app.get('/api/milestones/:id/submissions', requireAuth, async (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  try {
    const [milestoneRows] = await db.execute(
      `SELECT m.id, p.client_id, p.freelancer_id
       FROM milestone m
       JOIN project p ON p.id = m.project_id
       WHERE m.id = ?`,
     [milestoneId]
    );

    if (milestoneRows.length === 0) {
      return res.status(404).json({ error: 'Milestone not found' });
    }

    const milestone = milestoneRows[0];
      if (
        milestone.client_id !== req.user.id &&
        milestone.freelancer_id !== req.user.id
      ) {
        return res.status(403).json({ error: 'You do not have access to this milestone' });
      }
    

    const [rows] = await db.execute(
      `SELECT
         ws.id,
         ws.milestone_id,
         ws.freelancer_id,
         u.name AS freelancer_name,
         ws.original_name,
         ws.saved_filename,
         ws.file_size,
         ws.notes,
         ws.submitted_at
       FROM work_submission ws
       JOIN users u ON u.id = ws.freelancer_id
       WHERE ws.milestone_id = ?
       ORDER BY ws.submitted_at DESC, ws.id DESC`,
      [milestoneId]
    );

    return res.json(rows);
  } catch (err) {
    console.error('Fetch submissions error:', err);
    return res.status(500).json({ error: 'Could not load submissions' });
  }
});

app.get('/api/milestones/:id/reviews', requireAuth, async (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  try {
    const [milestoneRows] = await db.execute(
      `SELECT m.id, p.client_id, p.freelancer_id
       FROM milestone m
       JOIN project p ON p.id = m.project_id
       WHERE m.id = ?`,
      [milestoneId]
    );

    if (milestoneRows.length === 0) {
      return res.status(404).json({ error: 'Milestone not found' });
    }

    const milestone = milestoneRows[0];
    if (
      milestone.client_id !== req.user.id &&
      milestone.freelancer_id !== req.user.id
    ) {
      return res.status(403).json({ error: 'You do not have access to this milestone' });
    }

    const [rows] = await db.execute(
      `SELECT
         r.id,
         r.milestone_id,
         r.client_id,
         u.name AS client_name,
         r.decision,
         r.feedback,
         r.created_at
       FROM review r
       JOIN users u ON u.id = r.client_id
       WHERE r.milestone_id = ?
       ORDER BY r.created_at DESC, r.id DESC`,
      [milestoneId]
    );

    return res.json(rows);
  } catch (err) {
    console.error('Fetch reviews error:', err);
    return res.status(500).json({ error: 'Could not load reviews' });
  }
});

app.post('/api/milestones/:id/reviews', requireAuth, requireRole('client'), async (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  const { decision, feedback } = req.body || {};
  const cId = req.user.id;

  if (decision !== 'Approved' && decision !== 'Revision Requested') {
    return res.status(400).json({
      error: "decision must be 'Approved' or 'Revision Requested'",
    });
  }

  const cleanFeedback = typeof feedback === 'string' ? feedback.trim() : '';

  if (decision === 'Revision Requested' && !cleanFeedback) {
    return res.status(400).json({
      error: 'feedback is required when requesting a revision',
    });
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [milestoneRows] = await conn.execute(
      `SELECT m.id, m.project_id, m.status, p.client_id
       FROM milestone m
       JOIN project p ON p.id = m.project_id
       WHERE m.id = ?
       FOR UPDATE`,
      [milestoneId]
    );

    if (milestoneRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Milestone not found' });
    }

    const milestone = milestoneRows[0];

    if (milestone.client_id !== cId) {
      await conn.rollback();
      return res.status(403).json({
        error: 'Only the project client can review this milestone',
      });
    }

    if (milestone.status !== 'Submitted') {
      await conn.rollback();
      return res.status(409).json({
        error: `Cannot review milestone while its status is '${milestone.status}'`,
      });
    }

    let escrowStatus = null;

    if (decision === 'Approved') {
      const [escrowRows] = await conn.execute(
        'SELECT id, status FROM escrow_payment WHERE milestone_id = ? FOR UPDATE',
        [milestoneId]
      );

      if (escrowRows.length === 0 || escrowRows[0].status !== 'Funded') {
        await conn.rollback();
        return res.status(409).json({
          error: 'Escrow must be funded before releasing payment',
        });
      }

      escrowStatus = 'Released';
    } else {
      const [escrowRows] = await conn.execute(
        'SELECT status FROM escrow_payment WHERE milestone_id = ?',
        [milestoneId]
      );

      escrowStatus = escrowRows.length > 0 ? escrowRows[0].status : null;
    }

    const [result] = await conn.execute(
      `INSERT INTO review (milestone_id, client_id, decision, feedback)
       VALUES (?, ?, ?, ?)`,
      [milestoneId, cId, decision, cleanFeedback || null]
    );

    await conn.execute(
      'UPDATE milestone SET status = ? WHERE id = ?',
      [decision, milestoneId]
    );

    if (decision === 'Approved') {
      await conn.execute(
        "UPDATE escrow_payment SET status = 'Released', released_at = NOW() WHERE milestone_id = ?",
        [milestoneId]
      );
    }

    await conn.commit();

    return res.status(201).json({
      message:
        decision === 'Approved'
          ? 'Milestone approved and escrow released'
          : 'Revision requested',
      review: {
        id: result.insertId,
        milestone_id: milestoneId,
        client_id: cId,
        decision,
        feedback: cleanFeedback || null,
      },
      milestone_status: decision,
      escrow_status: escrowStatus,
    });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Create review error:', err);
    return res.status(500).json({ error: 'Could not submit review' });
  } finally {
    if (conn) conn.release();
  }
});

app.get('/api/submissions/:id/download', requireAuth, async (req, res) => {
  const submissionId = Number(req.params.id);

  if (!Number.isInteger(submissionId) || submissionId <= 0) {
    return res.status(400).json({ error: 'Invalid submission ID' });
  }

  try {
    const [rows] = await db.execute(
      `SELECT ws.id, ws.original_name, ws.saved_filename, p.client_id, p.freelancer_id
       FROM work_submission ws
       JOIN milestone m ON m.id = ws.milestone_id
       JOIN project p ON p.id = m.project_id
       WHERE ws.id = ?`,
      [submissionId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const submission = rows[0];
    if (
      submission.client_id !== req.user.id &&
      submission.freelancer_id !== req.user.id
    ) {
      return res.status(403).json({ error: 'You do not have access to this file' });
    }
    const safeSavedName = path.basename(submission.saved_filename);
    const resolvedUploadDir = path.resolve(uploadDir);
    const filePath = path.resolve(resolvedUploadDir, safeSavedName);

    if (!filePath.startsWith(resolvedUploadDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid file path' });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Uploaded file not found on disk' });
    }

    const downloadName = path.basename(submission.original_name || safeSavedName);

    return res.download(filePath, downloadName, (err) => {
      if (err && !res.headersSent) {
        console.error('Download file error:', err);
        return res.status(err.code === 'ENOENT' ? 404 : 500).json({
          error: 'Could not download file',
        });
      }
    });
  } catch (err) {
    console.error('Fetch submission download error:', err);
    return res.status(500).json({ error: 'Could not download file' });
  }
});

app.use('/api', (req, res) => {
  return res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: status === 413 ? 'Uploaded file is too large' : err.message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }
  console.error('Unhandled request error:', err);
  return res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; shutting down cleanly`);
  clearInterval(authRateLimitCleanup);
  server.close(async (serverErr) => {
    try {
      await db.end();
      if (serverErr) {
        console.error('HTTP server shutdown error:', serverErr);
        process.exitCode = 1;
      }
    } catch (dbErr) {
      console.error('Database pool shutdown error:', dbErr);
      process.exitCode = 1;
    }
  });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
