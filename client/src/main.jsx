import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, download } from './api';
import './styles.css';

// A form that sends its fields to onSend and shows any error
function Form({ onSend, button, children }) {
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    const form = e.target;
    try { setError(''); await onSend(new FormData(form)); form.reset(); }
    catch (err) { setError(err.message); }
  }
  return <form onSubmit={submit}>{children}<button>{button}</button>{error && <p className="error">{error}</p>}</form>;
}
const fields = data => Object.fromEntries(data);

function Login({ onLogin }) {
  const [isNew, setNew] = useState(false);
  async function send(data) {
    if (isNew) await api('/register', fields(data));
    onLogin(await api('/login', fields(data)));
  }
  return <main className="narrow card">
    <h1>Workbridge</h1>
    <Form onSend={send} button={isNew ? 'Create account' : 'Log in'}>
      {isNew && <><input name="full_name" placeholder="Full name" required />
        <select name="role"><option>Client</option><option>Freelancer</option></select></>}
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password" minLength="8" required />
    </Form>
    <button className="link" onClick={() => setNew(!isNew)}>{isNew ? 'I already have an account' : 'Create a new account'}</button>
  </main>;
}

function Dashboard({ user, open }) {
  const [projects, setProjects] = useState([]);
  const [freelancers, setFreelancers] = useState([]);
  const load = () => api('/projects').then(setProjects);
  useEffect(() => { load(); if (user.role === 'Client') api('/freelancers').then(setFreelancers); }, []);
  return <>
    <h2>My projects</h2>
    {!projects.length && <p>{user.role === 'Client' ? 'Create your first project below.' : 'No projects assigned to you yet.'}</p>}
    {projects.map(p => <div className="card row" key={p.project_id}>
      <div><h3>{p.name}</h3><span className="tag">{p.status}</span> {p.done} of {p.total} milestones done
        <progress value={p.done} max={p.total || 1} /></div>
      <button onClick={() => open(p.project_id)}>Open project</button>
    </div>)}
    {user.role === 'Client' && <section className="card"><h3>New project</h3>
      <Form button="Create project" onSend={async d => { await api('/projects', fields(d)); load(); }}>
        <input name="name" placeholder="Project name" required />
        <textarea name="description" placeholder="Description and requirements" />
        <label>Due date<input name="due_date" type="date" required /></label>
        <select name="freelancer_id" required><option value="">Assign a freelancer</option>
          {freelancers.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      </Form></section>}
  </>;
}

function Project({ id, user, back }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/projects/' + id).then(setData);
  useEffect(() => { load(); }, [id]);
  if (!data) return <p>Loading project</p>;
  const { project, milestones, time } = data;
  const isClient = user.role === 'Client';
  const send = async (url, body) => { await api(url, body); await load(); };
  return <>
    <button className="link" onClick={back}>Back to projects</button>
    <h2>{project.name} <span className="tag">{project.status}</span></h2>
    <p>{project.description} (due {project.due_date})</p>
    {error && <p className="error">{error}</p>}
    {milestones.map(m => <div className="card" key={m.milestone_id}>
      <h3>{m.description}</h3>
      <p>Due {m.due_date}, cost {m.cost}</p>
      <p><span className="tag">{m.status}</span> <span className="tag">Payment: {m.payment}</span>
        {m.submission && <span className="tag">Work: {m.submission}</span>}</p>
      {m.comments && <p>Client comment: {m.comments}</p>}
      {m.submission_id && <button className="link" onClick={() => download(m.submission_id)}>Download deliverable</button>}
      {isClient && m.payment === 'Waiting' &&
        <button onClick={() => send(`/milestones/${m.milestone_id}/fund`, {}).catch(e => setError(e.message))}>Fund (simulated)</button>}
      {isClient && m.submission === 'Submitted' &&
        <Form button="Send review" onSend={d => send(`/submissions/${m.submission_id}/review`, fields(d))}>
          <select name="decision"><option value="Approved">Approve work</option><option value="Changes Requested">Request changes</option></select>
          <input name="comments" placeholder="Comments" />
        </Form>}
      {!isClient && m.status !== 'Completed' && m.submission !== 'Submitted' &&
        <Form button="Submit deliverable" onSend={d => send(`/milestones/${m.milestone_id}/submissions`, d)}>
          <input name="file" type="file" required />
        </Form>}
    </div>)}
    {isClient && <section className="card"><h3>New milestone</h3>
      <Form button="Add milestone" onSend={d => send(`/projects/${id}/milestones`, fields(d))}>
        <input name="description" placeholder="Description" required />
        <label>Due date<input name="due_date" type="date" required /></label>
        <input name="cost" type="number" min="1" step="0.01" placeholder="Cost" required />
      </Form></section>}
    <section className="card"><h3>Time log ({time.reduce((s, t) => s + Number(t.hours_worked), 0)} hours)</h3>
      {time.map(t => <p key={t.time_entry_id}>{t.entry_date}: {t.hours_worked} h, {t.work_description}</p>)}
      {!isClient && <Form button="Log hours" onSend={d => send(`/projects/${id}/time`, fields(d))}>
        <label>Date<input name="date" type="date" required /></label>
        <input name="hours" type="number" min="0.25" max="24" step="0.25" placeholder="Hours" required />
        <input name="description" placeholder="What did you work on?" />
      </Form>}
    </section>
  </>;
}

function App() {
  const [user, setUser] = useState(JSON.parse(sessionStorage.getItem('user')));
  const [projectId, setProjectId] = useState(null);
  function login({ user, token }) {
    sessionStorage.setItem('token', token);
    sessionStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  }
  function logout() { sessionStorage.clear(); setUser(null); setProjectId(null); }
  if (!user) return <Login onLogin={login} />;
  return <>
    <header><b>Workbridge</b><span>{user.name} ({user.role}) <button onClick={logout}>Log out</button></span></header>
    <main>{projectId ? <Project id={projectId} user={user} back={() => setProjectId(null)} />
      : <Dashboard user={user} open={setProjectId} />}</main>
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
