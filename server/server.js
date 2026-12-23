const express = require('express'), mysql = require('mysql2/promise'), bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken'), multer = require('multer'), path = require('path'), fs = require('fs'), crypto = require('crypto');

const db = mysql.createPool({ host: 'localhost', user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '', database: 'workbridge', dateStrings: true });
const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'); // restart = log in again
const app = express();
app.use(express.json());

const q = async (sql, args = [], c = db) => (await c.query(sql, args))[0];
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

// Login check and role check, run before each protected route
const auth = role => (req, res, next) => {
  try { req.user = jwt.verify((req.headers.authorization || '').split(' ')[1], SECRET); }
  catch { return res.status(401).json({ error: 'Please log in again' }); }
  if (role && req.user.role !== role) return res.status(403).json({ error: `Only a ${role} can do this` });
  next();
};
// A user can only reach their own projects
const own = req => req.user.role === 'Client' ? 'p.client_id' : 'p.freelancer_id';
async function getProject(req, id) {
  const [p] = await q(`SELECT p.* FROM project p WHERE p.project_id=? AND ${own(req)}=?`, [id, req.user.pid]);
  return p || fail(404, 'Project not found');
}
async function getMilestone(req, id) {
  const [m] = await q(`SELECT m.*, e.status payment FROM milestone m JOIN project p USING(project_id)
    JOIN escrow_payment e USING(milestone_id) WHERE m.milestone_id=? AND ${own(req)}=?`, [id, req.user.pid]);
  return m || fail(404, 'Milestone not found');
}

app.post('/api/register', async (req, res) => {
  const { full_name, email, password, role } = req.body;
  if (!full_name || !email || !password || password.length < 8) fail(400, 'Fill all fields (password: 8+ characters)');
  if (!['Client', 'Freelancer'].includes(role)) fail(400, 'Choose Client or Freelancer');
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const r = await q('INSERT INTO users (role,full_name,email,password_hash) VALUES (?,?,?,?)',
      [role, full_name, email, await bcrypt.hash(password, 10)], c);
    await q(`INSERT INTO ${role === 'Client' ? 'client' : 'freelancer'} (user_id) VALUES (?)`, [r.insertId], c);
    await c.commit();
    res.status(201).json({ ok: true });
  } catch (e) {
    await c.rollback();
    if (e.code === 'ER_DUP_ENTRY') fail(400, 'That email is already registered');
    throw e;
  } finally { c.release(); }
});

app.post('/api/login', async (req, res) => {
  const [u] = await q('SELECT * FROM users WHERE email=?', [req.body.email]);
  if (!u || u.status !== 'Active' || !(await bcrypt.compare(req.body.password || '', u.password_hash))) fail(401, 'Wrong email or password');
  const table = u.role === 'Client' ? 'client' : 'freelancer';
  const [profile] = await q(`SELECT ${table}_id id FROM ${table} WHERE user_id=?`, [u.user_id]);
  const user = { pid: profile.id, role: u.role, name: u.full_name };
  res.json({ user, token: jwt.sign(user, SECRET, { expiresIn: '8h' }) });
});

app.get('/api/freelancers', auth('Client'), async (req, res) =>
  res.json(await q('SELECT f.freelancer_id id, u.full_name name FROM freelancer f JOIN users u USING(user_id)')));

app.get('/api/projects', auth(), async (req, res) =>
  res.json(await q(`SELECT p.*,
    (SELECT COUNT(*) FROM milestone m WHERE m.project_id=p.project_id) total,
    (SELECT COUNT(*) FROM milestone m WHERE m.project_id=p.project_id AND m.status='Completed') done
    FROM project p WHERE ${own(req)}=? ORDER BY p.project_id DESC`, [req.user.pid])));

app.post('/api/projects', auth('Client'), async (req, res) => {
  const { name, description, due_date, freelancer_id } = req.body;
  if (!name || !due_date || !freelancer_id) fail(400, 'Name, due date and freelancer are required');
  await q(`INSERT INTO project (client_id,freelancer_id,name,description,due_date,status) VALUES (?,?,?,?,?,'In Progress')`,
    [req.user.pid, freelancer_id, name, description, due_date]);
  res.status(201).json({ ok: true });
});

app.get('/api/projects/:id', auth(), async (req, res) => {
  const project = await getProject(req, req.params.id);
  const milestones = await q(`SELECT m.*, e.status payment, s.submission_id, s.status submission, r.comments
    FROM milestone m JOIN escrow_payment e USING(milestone_id)
    LEFT JOIN work_submission s ON s.submission_id=(SELECT MAX(submission_id) FROM work_submission WHERE milestone_id=m.milestone_id)
    LEFT JOIN review r ON r.submission_id=s.submission_id WHERE m.project_id=? ORDER BY m.due_date`, [project.project_id]);
  const time = await q('SELECT * FROM time_entry WHERE project_id=? ORDER BY entry_date DESC', [project.project_id]);
  res.json({ project, milestones, time });
});

app.post('/api/projects/:id/milestones', auth('Client'), async (req, res) => {
  const { description, due_date, cost } = req.body, p = await getProject(req, req.params.id);
  if (!description || !due_date || !(cost > 0)) fail(400, 'Enter a description, due date and cost above 0');
  const r = await q('INSERT INTO milestone (project_id,description,due_date,cost) VALUES (?,?,?,?)', [p.project_id, description, due_date, cost]);
  await q('INSERT INTO escrow_payment (milestone_id,amount) VALUES (?,?)', [r.insertId, cost]);
  await q("UPDATE project SET status='In Progress' WHERE project_id=?", [p.project_id]);
  res.status(201).json({ ok: true });
});

app.post('/api/milestones/:id/fund', auth('Client'), async (req, res) => { // simulated payment
  const m = await getMilestone(req, req.params.id);
  await q("UPDATE escrow_payment SET status='Funded' WHERE milestone_id=? AND status='Waiting'", [m.milestone_id]);
  res.json({ ok: true });
});

app.post('/api/projects/:id/time', auth('Freelancer'), async (req, res) => {
  const { hours, description, date } = req.body, p = await getProject(req, req.params.id);
  if (!(hours > 0 && hours <= 24) || !date) fail(400, 'Enter a date and 0 to 24 hours');
  await q('INSERT INTO time_entry (project_id,hours_worked,work_description,entry_date) VALUES (?,?,?,?)', [p.project_id, hours, description, date]);
  res.status(201).json({ ok: true });
});

const upload = multer({
  storage: multer.diskStorage({ destination: path.join(__dirname, 'uploads'),
    filename: (req, f, cb) => cb(null, crypto.randomUUID() + path.extname(f.originalname).toLowerCase()) }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, f, cb) => cb(null, /\.(pdf|zip|docx|png|jpe?g|txt)$/i.test(f.originalname)),
});
fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });

app.post('/api/milestones/:id/submissions', auth('Freelancer'), upload.single('file'), async (req, res) => {
  if (!req.file) fail(400, 'Choose a PDF, ZIP, DOCX, TXT or image file');
  try {
    const m = await getMilestone(req, req.params.id);
    const [waiting] = await q("SELECT 1 x FROM work_submission WHERE milestone_id=? AND status='Submitted'", [m.milestone_id]);
    if (m.status === 'Completed' || waiting) fail(400, 'This milestone cannot accept a new file now');
    await q('INSERT INTO work_submission (milestone_id,file_path) VALUES (?,?)', [m.milestone_id, 'uploads/' + req.file.filename]);
    await q("UPDATE milestone SET status='In Progress' WHERE milestone_id=?", [m.milestone_id]);
  } catch (e) { fs.unlinkSync(req.file.path); throw e; }
  res.status(201).json({ ok: true });
});

async function getSubmission(req, id) {
  const [s] = await q('SELECT * FROM work_submission WHERE submission_id=?', [id]);
  if (!s) fail(404, 'File not found');
  return { s, m: await getMilestone(req, s.milestone_id) };
}
app.get('/api/submissions/:id/file', auth(), async (req, res) => {
  const { s } = await getSubmission(req, req.params.id);
  res.download(path.join(__dirname, s.file_path));
});

app.post('/api/submissions/:id/review', auth('Client'), async (req, res) => {
  const { decision, comments } = req.body, { s, m } = await getSubmission(req, req.params.id);
  if (!['Approved', 'Changes Requested'].includes(decision)) fail(400, 'Invalid decision');
  if (decision === 'Approved' && m.payment !== 'Funded') fail(400, 'Fund the milestone before approving');
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const r = await q("UPDATE work_submission SET status=? WHERE submission_id=? AND status='Submitted'", [decision, s.submission_id], c);
    if (!r.affectedRows) fail(400, 'Already reviewed');
    await q('INSERT INTO review (submission_id,decision,comments) VALUES (?,?,?)', [s.submission_id, decision, comments], c);
    if (decision === 'Approved') {
      await q("UPDATE milestone SET status='Completed' WHERE milestone_id=?", [m.milestone_id], c);
      await q("UPDATE escrow_payment SET status='Released' WHERE milestone_id=?", [m.milestone_id], c);
      await q(`UPDATE project SET status='Completed' WHERE project_id=? AND NOT EXISTS
        (SELECT 1 FROM milestone WHERE project_id=? AND status<>'Completed')`, [m.project_id, m.project_id], c);
    }
    await c.commit();
    res.json({ ok: true });
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
});

app.use((err, req, res, next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Server error' : err.message });
});
app.listen(3000, () => console.log('API on http://localhost:3000'));
