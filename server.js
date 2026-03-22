const express = require('express');
const mysql = require('mysql2/promise');
const { migrate } = require('./migrate');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin';
const APP_NAME = process.env.APP_NAME || 'Dashboard';

let pool;
async function getPool() {
  if (!pool) pool = mysql.createPool(process.env.DATABASE_URL);
  return pool;
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function isAuthed(req) {
  return req.headers.cookie && req.headers.cookie.includes('dash_auth=1');
}

function requireAuth(req, res, next) {
  if (!isAuthed(req)) return res.redirect('/login');
  next();
}

function layout(title, content, activePage, darkMode) {
  const dm = darkMode;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} — ${APP_NAME}</title>
<style>
  :root {
    --bg: ${dm ? '#0f0f1a' : '#f0f2f5'};
    --bg-card: ${dm ? '#1a1a2e' : '#ffffff'};
    --bg-sidebar: ${dm ? '#0a0a14' : '#1a1a2e'};
    --text: ${dm ? '#e0e0e0' : '#1a1a2e'};
    --text-secondary: ${dm ? '#888' : '#666'};
    --text-muted: ${dm ? '#555' : '#999'};
    --border: ${dm ? '#2a2a3e' : '#e8e8e8'};
    --hover: ${dm ? '#252540' : '#f8f9ff'};
    --input-bg: ${dm ? '#252540' : '#ffffff'};
    --input-border: ${dm ? '#3a3a4e' : '#ddd'};
  }
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: var(--text); background: var(--bg); }
  a { color: #4361ee; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .dashboard { display: flex; min-height: 100vh; }
  .sidebar { width: 260px; background: var(--bg-sidebar); color: #fff; padding: 24px 0; flex-shrink: 0; display: flex; flex-direction: column; }
  .sidebar .logo { padding: 0 24px 24px; font-size: 20px; font-weight: 700; border-bottom: 1px solid rgba(255,255,255,0.08); margin-bottom: 12px; }
  .sidebar nav { flex: 1; }
  .sidebar nav a { display: flex; align-items: center; padding: 12px 24px; color: #aaa; font-size: 15px; transition: all 0.15s; }
  .sidebar nav a:hover, .sidebar nav a.active { background: rgba(255,255,255,0.06); color: #fff; text-decoration: none; }
  .sidebar nav a .icon { width: 20px; margin-right: 12px; text-align: center; font-size: 16px; }
  .sidebar-bottom { border-top: 1px solid rgba(255,255,255,0.08); padding-top: 12px; }
  .main-content { flex: 1; padding: 32px 40px; overflow-y: auto; }
  .page-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 32px; }
  .page-header h1 { font-size: 28px; }
  .stat-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin-bottom: 32px; }
  .stat-card { background: var(--bg-card); border-radius: 12px; padding: 24px; border: 1px solid var(--border); }
  .stat-card .label { font-size: 13px; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600; }
  .stat-card .value { font-size: 36px; font-weight: 700; margin-top: 4px; }
  .stat-card .change { font-size: 13px; margin-top: 4px; }
  .stat-card .change.up { color: #2d6a4f; }
  .stat-card .change.down { color: #e63946; }
  .card { background: var(--bg-card); border-radius: 12px; padding: 28px; border: 1px solid var(--border); margin-bottom: 24px; }
  .card h2 { font-size: 18px; margin-bottom: 20px; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  table { width: 100%; border-collapse: collapse; }
  table th { text-align: left; padding: 12px 16px; font-size: 13px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid var(--border); }
  table td { padding: 12px 16px; border-bottom: 1px solid var(--border); font-size: 14px; }
  table tr:hover td { background: var(--hover); }
  .badge { display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; }
  .badge-admin { background: #eef0ff; color: #4361ee; }
  .badge-editor { background: #fff3cd; color: #856404; }
  .badge-viewer { background: #f0f0f0; color: #666; }
  .btn { display: inline-block; padding: 10px 24px; background: #4361ee; color: #fff; border: none; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; }
  .btn:hover { background: #3a0ca3; color: #fff; text-decoration: none; }
  .btn-sm { padding: 6px 16px; font-size: 13px; }
  .btn-outline { background: transparent; color: #4361ee; border: 1px solid #4361ee; }
  .btn-outline:hover { background: #4361ee; color: #fff; }
  .btn-danger { background: #e63946; }
  .btn-danger:hover { background: #c1121f; }
  .form-group { margin-bottom: 16px; }
  .form-group label { display: block; font-size: 14px; font-weight: 600; color: var(--text); margin-bottom: 6px; }
  .form-group input, .form-group select, .form-group textarea { width: 100%; padding: 10px 14px; border: 1px solid var(--input-border); border-radius: 8px; font-size: 15px; font-family: inherit; background: var(--input-bg); color: var(--text); }
  .form-group input:focus, .form-group select:focus { outline: none; border-color: #4361ee; box-shadow: 0 0 0 3px rgba(67,97,238,0.1); }
  .search-bar { display: flex; gap: 12px; margin-bottom: 20px; }
  .search-bar input { flex: 1; padding: 10px 14px; border: 1px solid var(--input-border); border-radius: 8px; font-size: 15px; background: var(--input-bg); color: var(--text); }
  .pagination { display: flex; gap: 4px; margin-top: 16px; justify-content: center; }
  .pagination a, .pagination span { padding: 6px 12px; border-radius: 6px; font-size: 14px; border: 1px solid var(--border); color: var(--text-secondary); }
  .pagination a:hover { background: #4361ee; color: #fff; border-color: #4361ee; text-decoration: none; }
  .pagination .current { background: #4361ee; color: #fff; border-color: #4361ee; }
  .chart-container { position: relative; padding: 20px 0; }
  .activity-item { display: flex; gap: 16px; padding: 12px 0; border-bottom: 1px solid var(--border); }
  .activity-item:last-child { border-bottom: none; }
  .activity-dot { width: 10px; height: 10px; border-radius: 50%; background: #4361ee; margin-top: 6px; flex-shrink: 0; }
  .activity-content { flex: 1; }
  .activity-content .action { font-size: 14px; font-weight: 500; }
  .activity-content .details { font-size: 13px; color: var(--text-muted); }
  .activity-content .time { font-size: 12px; color: var(--text-muted); }
  .modal-overlay { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.4); z-index: 1000; align-items: center; justify-content: center; }
  .modal-overlay.active { display: flex; }
  .modal { background: var(--bg-card); border-radius: 16px; padding: 32px; width: 480px; max-width: 90vw; }
  .modal h2 { margin-bottom: 20px; }
  .alert { padding: 12px 16px; border-radius: 8px; margin-bottom: 20px; font-size: 14px; }
  .alert-success { background: #e8fde8; color: #2d6a4f; }
  .dark-toggle { cursor: pointer; padding: 8px 16px; border-radius: 8px; background: rgba(255,255,255,0.1); color: #aaa; font-size: 14px; border: none; }
  .dark-toggle:hover { background: rgba(255,255,255,0.15); color: #fff; }
  .login-page { display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #f0f2f5; }
  .login-box { background: #fff; padding: 48px; border-radius: 16px; width: 420px; max-width: 90vw; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
  .login-box h1 { font-size: 28px; text-align: center; margin-bottom: 8px; }
  .login-box .subtitle { text-align: center; color: #888; margin-bottom: 32px; }
  @media (max-width: 768px) {
    .sidebar { display: none; }
    .main-content { padding: 20px; }
    .grid-2 { grid-template-columns: 1fr; }
    .stat-cards { grid-template-columns: repeat(2, 1fr); }
  }
</style>
</head><body>
<div class="dashboard">
  <aside class="sidebar">
    <div class="logo">${APP_NAME}</div>
    <nav>
      <a href="/" class="${activePage === 'overview' ? 'active' : ''}"><span class="icon">&#9632;</span> Overview</a>
      <a href="/data" class="${activePage === 'data' ? 'active' : ''}"><span class="icon">&#9776;</span> Data Table</a>
      <a href="/users" class="${activePage === 'users' ? 'active' : ''}"><span class="icon">&#9775;</span> Users</a>
      <a href="/activity" class="${activePage === 'activity' ? 'active' : ''}"><span class="icon">&#9200;</span> Activity</a>
      <a href="/settings" class="${activePage === 'settings' ? 'active' : ''}"><span class="icon">&#9881;</span> Settings</a>
    </nav>
    <div class="sidebar-bottom">
      <nav>
        <a href="/logout"><span class="icon">&#8617;</span> Logout</a>
      </nav>
    </div>
  </aside>
  <div class="main-content">${content}</div>
</div>
<script>
function openModal(id) { document.getElementById(id).classList.add('active'); }
function closeModal(id) { document.getElementById(id).classList.remove('active'); }
function toggleDarkMode() {
  const current = document.cookie.includes('dark_mode=1');
  document.cookie = 'dark_mode=' + (current ? '0' : '1') + '; path=/; max-age=31536000';
  location.reload();
}
</script>
</body></html>`;
}

// Login page
app.get('/login', (req, res) => {
  if (isAuthed(req)) return res.redirect('/');
  const error = req.query.error ? '<div class="alert" style="background:#fde8e8;color:#c1121f;">Invalid password.</div>' : '';
  res.send(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Login — ${APP_NAME}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #f0f2f5; }
  .login-box { background: #fff; padding: 48px; border-radius: 16px; width: 420px; max-width: 90vw; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
  h1 { font-size: 28px; text-align: center; margin-bottom: 8px; }
  .subtitle { text-align: center; color: #888; margin-bottom: 32px; }
  label { display: block; font-size: 14px; font-weight: 600; margin-bottom: 6px; }
  input { width: 100%; padding: 12px 14px; border: 1px solid #ddd; border-radius: 8px; font-size: 15px; margin-bottom: 20px; }
  input:focus { outline: none; border-color: #4361ee; box-shadow: 0 0 0 3px rgba(67,97,238,0.1); }
  button { width: 100%; padding: 12px; background: #4361ee; color: #fff; border: none; border-radius: 8px; font-size: 15px; font-weight: 600; cursor: pointer; }
  button:hover { background: #3a0ca3; }
  .alert { padding: 12px; border-radius: 8px; margin-bottom: 20px; font-size: 14px; }
</style></head><body>
<div class="login-box">
  <h1>${APP_NAME}</h1>
  <p class="subtitle">Enter your password to continue</p>
  ${error}
  <form method="POST" action="/login">
    <label>Password</label>
    <input type="password" name="password" required autofocus>
    <button type="submit">Log In</button>
  </form>
</div></body></html>`);
});

app.post('/login', (req, res) => {
  if (req.body.password === ADMIN_PASSWORD) {
    res.setHeader('Set-Cookie', 'dash_auth=1; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400');
    return res.redirect('/');
  }
  res.redirect('/login?error=1');
});

app.get('/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'dash_auth=; Path=/; HttpOnly; Max-Age=0');
  res.redirect('/login');
});

// Dark mode detection
function isDarkMode(req) {
  return req.headers.cookie && req.headers.cookie.includes('dark_mode=1');
}

// =====================
// OVERVIEW
// =====================
app.get('/', requireAuth, async (req, res) => {
  try {
    const db = await getPool();
    const dark = isDarkMode(req);

    const [userCount] = await db.execute('SELECT COUNT(*) as cnt FROM dashboard_users');
    const [metricRows] = await db.execute('SELECT name, value, recorded_at FROM metrics ORDER BY recorded_at DESC LIMIT 120');
    const [recentActivity] = await db.execute(
      'SELECT a.*, u.name as user_name FROM activity_log a LEFT JOIN dashboard_users u ON a.user_id = u.id ORDER BY a.created_at DESC LIMIT 5'
    );

    // Aggregate metrics
    const latestMetrics = {};
    const prevMetrics = {};
    for (const row of metricRows) {
      if (!latestMetrics[row.name]) latestMetrics[row.name] = row.value;
      else if (!prevMetrics[row.name]) prevMetrics[row.name] = row.value;
    }

    // Chart data: revenue over last 30 days
    const revenueData = metricRows.filter(r => r.name === 'revenue').reverse().slice(-30);
    const maxRevenue = Math.max(...revenueData.map(r => Number(r.value)), 1);
    const chartWidth = 700;
    const chartHeight = 200;
    const barWidth = revenueData.length > 0 ? Math.max(4, (chartWidth / revenueData.length) - 4) : 20;
    const bars = revenueData.map((r, i) => {
      const h = (Number(r.value) / maxRevenue) * (chartHeight - 20);
      const x = i * (barWidth + 4) + 2;
      return `<rect x="${x}" y="${chartHeight - h}" width="${barWidth}" height="${h}" fill="#4361ee" rx="3" opacity="0.8"><title>${new Date(r.recorded_at).toLocaleDateString()}: $${Number(r.value).toLocaleString()}</title></rect>`;
    }).join('');

    // Visitors line chart
    const visitorData = metricRows.filter(r => r.name === 'visitors').reverse().slice(-30);
    const maxVisitors = Math.max(...visitorData.map(r => Number(r.value)), 1);
    const points = visitorData.map((r, i) => {
      const x = (i / Math.max(visitorData.length - 1, 1)) * chartWidth;
      const y = chartHeight - (Number(r.value) / maxVisitors) * (chartHeight - 20);
      return `${x},${y}`;
    }).join(' ');

    function metricCard(name, displayName, prefix = '', suffix = '') {
      const val = latestMetrics[name] || 0;
      const prev = prevMetrics[name] || val;
      const change = prev > 0 ? ((val - prev) / prev * 100).toFixed(1) : 0;
      const isUp = change >= 0;
      return `<div class="stat-card">
        <div class="label">${displayName}</div>
        <div class="value">${prefix}${Number(val).toLocaleString()}${suffix}</div>
        <div class="change ${isUp ? 'up' : 'down'}">${isUp ? '&#9650;' : '&#9660;'} ${Math.abs(change)}% vs previous</div>
      </div>`;
    }

    const activityHtml = recentActivity.map(a => `
      <div class="activity-item">
        <div class="activity-dot"></div>
        <div class="activity-content">
          <div class="action">${a.user_name || 'System'} &mdash; ${a.action}</div>
          <div class="details">${a.details || ''}</div>
          <div class="time">${new Date(a.created_at).toLocaleString()}</div>
        </div>
      </div>`).join('');

    res.send(layout('Overview', `
      <div class="page-header">
        <h1>Overview</h1>
        <button class="dark-toggle" onclick="toggleDarkMode()">${dark ? '&#9788; Light Mode' : '&#9790; Dark Mode'}</button>
      </div>
      <div class="stat-cards">
        ${metricCard('revenue', 'Revenue', '$')}
        ${metricCard('visitors', 'Visitors')}
        ${metricCard('signups', 'Signups')}
        <div class="stat-card">
          <div class="label">Total Users</div>
          <div class="value">${userCount[0].cnt}</div>
        </div>
      </div>
      <div class="grid-2">
        <div class="card">
          <h2>Revenue (30 days)</h2>
          <div class="chart-container">
            <svg width="100%" viewBox="0 0 ${chartWidth} ${chartHeight}" preserveAspectRatio="xMidYMid meet">${bars}</svg>
          </div>
        </div>
        <div class="card">
          <h2>Visitors (30 days)</h2>
          <div class="chart-container">
            <svg width="100%" viewBox="0 0 ${chartWidth} ${chartHeight}" preserveAspectRatio="xMidYMid meet">
              <polyline points="${points}" fill="none" stroke="#4361ee" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
              <polyline points="0,${chartHeight} ${points} ${chartWidth},${chartHeight}" fill="url(#grad)" stroke="none"/>
              <defs><linearGradient id="grad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" style="stop-color:#4361ee;stop-opacity:0.15"/><stop offset="100%" style="stop-color:#4361ee;stop-opacity:0.01"/></linearGradient></defs>
            </svg>
          </div>
        </div>
      </div>
      <div class="card">
        <h2>Recent Activity</h2>
        ${activityHtml || '<p style="color:var(--text-muted);text-align:center;padding:20px;">No activity yet.</p>'}
      </div>
    `, 'overview', dark));
  } catch (err) { console.error(err); res.status(500).send('Error'); }
});

// =====================
// DATA TABLE
// =====================
app.get('/data', requireAuth, async (req, res) => {
  try {
    const db = await getPool();
    const dark = isDarkMode(req);
    const search = req.query.search || '';
    const sort = ['name', 'value', 'recorded_at'].includes(req.query.sort) ? req.query.sort : 'recorded_at';
    const order = req.query.order === 'asc' ? 'ASC' : 'DESC';
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 20;
    const offset = (page - 1) * limit;

    let where = 'WHERE 1=1';
    const params = [];
    if (search) { where += ' AND (name LIKE ? OR value LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }

    const [countResult] = await db.execute(`SELECT COUNT(*) as total FROM metrics ${where}`, params);
    const total = countResult[0].total;
    const pages = Math.ceil(total / limit);
    const [rows] = await db.execute(`SELECT * FROM metrics ${where} ORDER BY ${sort} ${order} LIMIT ${limit} OFFSET ${offset}`, params);

    const toggleOrder = order === 'DESC' ? 'asc' : 'desc';
    function sortLink(col, label) {
      const arrow = sort === col ? (order === 'DESC' ? ' &#9660;' : ' &#9650;') : '';
      return `<a href="/data?sort=${col}&order=${sort === col ? toggleOrder : 'desc'}&search=${encodeURIComponent(search)}" style="color:inherit;text-decoration:none;">${label}${arrow}</a>`;
    }

    const tableRows = rows.map(r => `<tr>
      <td>${r.id}</td>
      <td>${r.name}</td>
      <td style="font-weight:600;">${Number(r.value).toLocaleString()}</td>
      <td>${new Date(r.recorded_at).toLocaleDateString()}</td>
    </tr>`).join('');

    let paginationHtml = '';
    if (pages > 1) {
      const links = [];
      for (let i = 1; i <= pages; i++) {
        if (i === page) links.push(`<span class="current">${i}</span>`);
        else links.push(`<a href="/data?page=${i}&sort=${sort}&order=${order.toLowerCase()}&search=${encodeURIComponent(search)}">${i}</a>`);
      }
      paginationHtml = `<div class="pagination">${links.join('')}</div>`;
    }

    res.send(layout('Data Table', `
      <div class="page-header">
        <h1>Data Table</h1>
        <button class="dark-toggle" onclick="toggleDarkMode()">${dark ? '&#9788; Light' : '&#9790; Dark'}</button>
      </div>
      <div class="card">
        <form method="GET" action="/data" class="search-bar">
          <input type="text" name="search" value="${search}" placeholder="Search metrics...">
          <button type="submit" class="btn btn-sm">Search</button>
          ${search ? '<a href="/data" class="btn btn-sm btn-outline">Clear</a>' : ''}
        </form>
        <table>
          <thead><tr><th>ID</th><th>${sortLink('name', 'Name')}</th><th>${sortLink('value', 'Value')}</th><th>${sortLink('recorded_at', 'Date')}</th></tr></thead>
          <tbody>${tableRows || '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:32px;">No data found.</td></tr>'}</tbody>
        </table>
        ${paginationHtml}
        <p style="text-align:center;color:var(--text-muted);font-size:13px;margin-top:12px;">${total} total records</p>
      </div>
    `, 'data', dark));
  } catch (err) { console.error(err); res.status(500).send('Error'); }
});

// =====================
// USERS
// =====================
app.get('/users', requireAuth, async (req, res) => {
  try {
    const db = await getPool();
    const dark = isDarkMode(req);
    const [users] = await db.execute('SELECT * FROM dashboard_users ORDER BY created_at DESC');
    const success = req.query.success || '';

    const rows = users.map(u => `<tr>
      <td><strong>${u.name}</strong></td>
      <td>${u.email}</td>
      <td><span class="badge badge-${u.role}">${u.role}</span></td>
      <td>${new Date(u.created_at).toLocaleDateString()}</td>
      <td style="display:flex;gap:8px;">
        <button onclick="editUser(${u.id}, '${u.name.replace(/'/g, "\\'")}', '${u.email}', '${u.role}')" class="btn btn-sm btn-outline">Edit</button>
        <form method="POST" action="/users/${u.id}/delete" style="display:inline;" onsubmit="return confirm('Delete this user?')">
          <button type="submit" class="btn btn-sm btn-danger">Delete</button>
        </form>
      </td>
    </tr>`).join('');

    res.send(layout('Users', `
      <div class="page-header">
        <h1>Users</h1>
        <div style="display:flex;gap:8px;">
          <button class="dark-toggle" onclick="toggleDarkMode()">${dark ? '&#9788; Light' : '&#9790; Dark'}</button>
          <button onclick="openModal('addModal')" class="btn btn-sm">Add User</button>
        </div>
      </div>
      ${success ? `<div class="alert alert-success">${success}</div>` : ''}
      <div class="card">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th>Actions</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:32px;">No users yet.</td></tr>'}</tbody>
        </table>
      </div>
      <div class="modal-overlay" id="addModal"><div class="modal"><h2>Add User</h2>
        <form method="POST" action="/users">
          <div class="form-group"><label>Name</label><input type="text" name="name" required></div>
          <div class="form-group"><label>Email</label><input type="email" name="email" required></div>
          <div class="form-group"><label>Role</label><select name="role"><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="admin">Admin</option></select></div>
          <div style="display:flex;gap:8px;"><button type="submit" class="btn btn-sm">Add</button><button type="button" onclick="closeModal('addModal')" class="btn btn-sm btn-outline">Cancel</button></div>
        </form></div></div>
      <div class="modal-overlay" id="editModal"><div class="modal"><h2>Edit User</h2>
        <form method="POST" action="/users/0" id="editForm">
          <div class="form-group"><label>Name</label><input type="text" name="name" id="editName" required></div>
          <div class="form-group"><label>Email</label><input type="email" name="email" id="editEmail" required></div>
          <div class="form-group"><label>Role</label><select name="role" id="editRole"><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="admin">Admin</option></select></div>
          <div style="display:flex;gap:8px;"><button type="submit" class="btn btn-sm">Update</button><button type="button" onclick="closeModal('editModal')" class="btn btn-sm btn-outline">Cancel</button></div>
        </form></div></div>
      <script>
        function editUser(id, name, email, role) {
          document.getElementById('editForm').action = '/users/' + id;
          document.getElementById('editName').value = name;
          document.getElementById('editEmail').value = email;
          document.getElementById('editRole').value = role;
          openModal('editModal');
        }
      </script>
    `, 'users', dark));
  } catch (err) { console.error(err); res.status(500).send('Error'); }
});

app.post('/users', requireAuth, async (req, res) => {
  try {
    const db = await getPool();
    const { name, email, role } = req.body;
    await db.execute('INSERT INTO dashboard_users (name, email, role) VALUES (?, ?, ?)', [name, email, role || 'viewer']);
    await db.execute('INSERT INTO activity_log (user_id, action, details) VALUES (NULL, ?, ?)', ['User created', `Added ${name} (${email})`]);
    res.redirect('/users?success=User+added');
  } catch (err) { console.error(err); res.redirect('/users'); }
});

app.post('/users/:id', requireAuth, async (req, res) => {
  try {
    const db = await getPool();
    const { name, email, role } = req.body;
    await db.execute('UPDATE dashboard_users SET name=?, email=?, role=? WHERE id=?', [name, email, role, req.params.id]);
    await db.execute('INSERT INTO activity_log (user_id, action, details) VALUES (NULL, ?, ?)', ['User updated', `Updated ${name}`]);
    res.redirect('/users?success=User+updated');
  } catch (err) { console.error(err); res.redirect('/users'); }
});

app.post('/users/:id/delete', requireAuth, async (req, res) => {
  try {
    const db = await getPool();
    const [users] = await db.execute('SELECT name FROM dashboard_users WHERE id = ?', [req.params.id]);
    await db.execute('DELETE FROM dashboard_users WHERE id = ?', [req.params.id]);
    if (users.length) await db.execute('INSERT INTO activity_log (user_id, action, details) VALUES (NULL, ?, ?)', ['User deleted', `Removed ${users[0].name}`]);
    res.redirect('/users?success=User+deleted');
  } catch (err) { res.redirect('/users'); }
});

// =====================
// ACTIVITY LOG
// =====================
app.get('/activity', requireAuth, async (req, res) => {
  try {
    const db = await getPool();
    const dark = isDarkMode(req);
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 20;
    const offset = (page - 1) * limit;

    const [countResult] = await db.execute('SELECT COUNT(*) as total FROM activity_log');
    const total = countResult[0].total;
    const pages = Math.ceil(total / limit);
    const [activities] = await db.execute(
      `SELECT a.*, u.name as user_name FROM activity_log a LEFT JOIN dashboard_users u ON a.user_id = u.id ORDER BY a.created_at DESC LIMIT ${limit} OFFSET ${offset}`
    );

    const activityHtml = activities.map(a => `
      <div class="activity-item">
        <div class="activity-dot"></div>
        <div class="activity-content">
          <div class="action"><strong>${a.user_name || 'System'}</strong> &mdash; ${a.action}</div>
          ${a.details ? `<div class="details">${a.details}</div>` : ''}
          <div class="time">${new Date(a.created_at).toLocaleString()}</div>
        </div>
      </div>`).join('');

    let paginationHtml = '';
    if (pages > 1) {
      const links = [];
      for (let i = 1; i <= pages; i++) {
        if (i === page) links.push(`<span class="current">${i}</span>`);
        else links.push(`<a href="/activity?page=${i}">${i}</a>`);
      }
      paginationHtml = `<div class="pagination">${links.join('')}</div>`;
    }

    res.send(layout('Activity Log', `
      <div class="page-header">
        <h1>Activity Log</h1>
        <button class="dark-toggle" onclick="toggleDarkMode()">${dark ? '&#9788; Light' : '&#9790; Dark'}</button>
      </div>
      <div class="card">
        ${activityHtml || '<p style="color:var(--text-muted);text-align:center;padding:32px;">No activity recorded yet.</p>'}
        ${paginationHtml}
      </div>
    `, 'activity', dark));
  } catch (err) { console.error(err); res.status(500).send('Error'); }
});

// =====================
// SETTINGS
// =====================
app.get('/settings', requireAuth, async (req, res) => {
  const dark = isDarkMode(req);
  const success = req.query.success || '';

  res.send(layout('Settings', `
    <div class="page-header">
      <h1>Settings</h1>
      <button class="dark-toggle" onclick="toggleDarkMode()">${dark ? '&#9788; Light' : '&#9790; Dark'}</button>
    </div>
    ${success ? `<div class="alert alert-success">${success}</div>` : ''}
    <div class="card">
      <h2>Appearance</h2>
      <p style="color:var(--text-secondary);margin-bottom:16px;">Choose your preferred theme.</p>
      <div style="display:flex;gap:12px;">
        <button onclick="document.cookie='dark_mode=0;path=/;max-age=31536000';location.reload();" class="btn btn-sm ${!dark ? '' : 'btn-outline'}">Light Mode</button>
        <button onclick="document.cookie='dark_mode=1;path=/;max-age=31536000';location.reload();" class="btn btn-sm ${dark ? '' : 'btn-outline'}">Dark Mode</button>
      </div>
    </div>
    <div class="card">
      <h2>Application</h2>
      <p style="color:var(--text-secondary);margin-bottom:16px;">Dashboard configuration.</p>
      <table style="max-width:400px;">
        <tr><td style="font-weight:600;padding:8px 16px 8px 0;">App Name</td><td>${APP_NAME}</td></tr>
        <tr><td style="font-weight:600;padding:8px 16px 8px 0;">Port</td><td>${PORT}</td></tr>
        <tr><td style="font-weight:600;padding:8px 16px 8px 0;">Database</td><td>${process.env.DATABASE_URL ? 'Connected' : 'Not configured'}</td></tr>
      </table>
    </div>
  `, 'settings', dark));
});

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// =====================
// START
// =====================
async function start() {
  try { await migrate(); } catch (err) { console.error('[startup] Migration failed:', err.message); }

  // Seed data
  if (process.env.DATABASE_URL) {
    try {
      const db = await getPool();
      const [users] = await db.execute('SELECT COUNT(*) as cnt FROM dashboard_users');
      if (users[0].cnt === 0) {
        // Seed users
        await db.execute("INSERT INTO dashboard_users (name, email, role) VALUES ('Alice Johnson', 'alice@example.com', 'admin')");
        await db.execute("INSERT INTO dashboard_users (name, email, role) VALUES ('Bob Smith', 'bob@example.com', 'editor')");
        await db.execute("INSERT INTO dashboard_users (name, email, role) VALUES ('Carol Davis', 'carol@example.com', 'viewer')");

        // Seed 30 days of metrics
        const now = new Date();
        for (let i = 29; i >= 0; i--) {
          const d = new Date(now);
          d.setDate(d.getDate() - i);
          const dateStr = d.toISOString().split('T')[0];
          const revenue = Math.floor(1000 + Math.random() * 4000);
          const visitors = Math.floor(100 + Math.random() * 900);
          const signups = Math.floor(5 + Math.random() * 30);
          await db.execute("INSERT INTO metrics (name, value, recorded_at) VALUES ('revenue', ?, ?)", [revenue, dateStr]);
          await db.execute("INSERT INTO metrics (name, value, recorded_at) VALUES ('visitors', ?, ?)", [visitors, dateStr]);
          await db.execute("INSERT INTO metrics (name, value, recorded_at) VALUES ('signups', ?, ?)", [signups, dateStr]);
        }

        // Seed activity log
        const actions = [
          [1, 'Logged in', 'From 192.168.1.100'],
          [2, 'Created post', 'New blog post: Getting Started'],
          [1, 'Updated settings', 'Changed site name'],
          [3, 'Viewed report', 'Monthly revenue report'],
          [2, 'Deleted comment', 'Spam comment removed'],
          [1, 'Added user', 'Invited carol@example.com'],
          [2, 'Published post', 'API Best Practices is now live'],
          [3, 'Logged in', 'From 10.0.0.50'],
          [1, 'Updated user', 'Changed Bob role to editor'],
          [2, 'Uploaded file', 'report-q1.pdf (2.4 MB)'],
          [1, 'Exported data', 'Metrics CSV for March'],
          [3, 'Viewed dashboard', null],
          [2, 'Created category', 'Added "Tutorials" category'],
          [1, 'System backup', 'Automated backup completed'],
          [3, 'Updated profile', 'Changed display name'],
          [2, 'Logged in', 'From 172.16.0.1'],
          [1, 'Restored backup', 'Restored from March 10 backup'],
          [2, 'Deleted post', 'Removed draft post'],
          [3, 'Logged out', null],
          [1, 'System update', 'Updated to v1.2.0'],
        ];
        for (const [userId, action, details] of actions) {
          await db.execute('INSERT INTO activity_log (user_id, action, details) VALUES (?, ?, ?)', [userId, action, details]);
        }

        console.log('[seed] Dashboard data created');
      }
    } catch (err) { console.error('[seed] Error:', err.message); }
  }

  app.listen(PORT, () => console.log(`Dashboard running on port ${PORT}`));
}

start();
