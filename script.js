'use strict';
/* Clinic Appointment Management System
   Front-end version: all data is saved in the browser (localStorage).
   Demo admin account:  admin@clinic.com  /  admin123                    */

/* ===================== constants ===================== */
const SPECIALTIES = ['General medicine', 'Pediatrics', 'OB-GYN', 'Dentistry', 'Cardiology', 'Dermatology'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];   // index = Date.getDay()
const WEEK_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TIME_SLOTS = ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00'];
const STATUS_LABEL = { pending: 'Pending', approved: 'Approved', declined: 'Declined', cancelled: 'Cancelled' };

/* ===================== storage ===================== */
const KEYS = { users: 'cams_users', doctors: 'cams_doctors', appts: 'cams_appointments' };

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; }
}
function save(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function seed() {
  if (load(KEYS.users).length === 0) {
    save(KEYS.users, [{ id: 'admin', role: 'admin', name: 'Administrator', email: 'admin@clinic.com', phone: '', password: 'admin123' }]);
  }
  if (load(KEYS.doctors).length === 0) {
    const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    save(KEYS.doctors, [
      { id: uid(), name: 'Dr. Maria Santos', specialty: 'General medicine', days: weekdays, times: TIME_SLOTS },
      { id: uid(), name: 'Dr. Jose Reyes', specialty: 'General medicine', days: ['Mon', 'Wed', 'Fri'], times: TIME_SLOTS.slice(0, 5) },
      { id: uid(), name: 'Dr. Ana Cruz', specialty: 'Pediatrics', days: weekdays, times: TIME_SLOTS },
      { id: uid(), name: 'Dr. Liza Ramos', specialty: 'OB-GYN', days: ['Tue', 'Thu', 'Sat'], times: TIME_SLOTS.slice(0, 6) },
      { id: uid(), name: 'Dr. Paolo Garcia', specialty: 'Dentistry', days: weekdays, times: TIME_SLOTS },
      { id: uid(), name: 'Dr. Carlo Mendoza', specialty: 'Cardiology', days: ['Mon', 'Tue', 'Thu'], times: TIME_SLOTS.slice(2, 7) },
      { id: uid(), name: 'Dr. Grace Villanueva', specialty: 'Dermatology', days: ['Wed', 'Fri', 'Sat'], times: TIME_SLOTS.slice(1, 6) }
    ]);
  }
}

const getUsers = () => load(KEYS.users);
const getDoctors = () => load(KEYS.doctors);
const getAppts = () => load(KEYS.appts);
const doctorById = (id) => getDoctors().find((d) => d.id === id);
const userById = (id) => getUsers().find((u) => u.id === id);

/* ===================== helpers ===================== */
const $ = (sel, root = document) => root.querySelector(sel);

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return DAY_NAMES[new Date(y, m - 1, d).getDay()];
}
function prettyDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
function prettyTime(t) {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2800);
}
const badge = (status) => `<span class="badge ${status}">${STATUS_LABEL[status]}</span>`;

/* Free time slots for a doctor on a date.
   Returns null when the doctor does not work that day, or a list (maybe empty). */
function freeTimes(doctor, dateStr) {
  if (!doctor || !dateStr) return null;
  if (!doctor.days.includes(dayOf(dateStr))) return null;
  const taken = getAppts()
    .filter((a) => a.doctorId === doctor.id && a.date === dateStr && (a.status === 'pending' || a.status === 'approved'))
    .map((a) => a.time);
  const now = new Date();
  return doctor.times.filter((t) => {
    if (taken.includes(t)) return false;
    if (dateStr === todayStr()) {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m > now.getHours() * 60 + now.getMinutes();
    }
    return true;
  });
}

/* ===================== state ===================== */
const state = {
  user: null,
  view: 'dashboard',
  authTab: 'patient',            // patient | admin | register
  book: { specialty: '', doctorId: '', date: '', time: '' },
  filterSpecialty: '',
  filterStatus: '',
  scheduleDoctorId: ''
};

const NAV = {
  patient: [
    ['dashboard', 'Dashboard'],
    ['doctors', 'View doctors'],
    ['book', 'Book appointment'],
    ['status', 'Check status'],
    ['cancel', 'Cancel pending'],
    ['history', 'View history']
  ],
  admin: [
    ['dashboard', 'Dashboard'],
    ['a-doctors', 'Manage doctors'],
    ['a-appts', 'Patient appointments'],
    ['a-schedules', 'Manage schedules'],
    ['a-reports', 'View reports']
  ]
};

/* ===================== views: sign in ===================== */
function authView() {
  const tab = state.authTab;
  const tabs = `
    <div class="tabs" role="tablist">
      <button class="tab ${tab === 'patient' ? 'on' : ''}" data-action="auth-tab" data-tab="patient" role="tab">Patient login</button>
      <button class="tab ${tab === 'register' ? 'on' : ''}" data-action="auth-tab" data-tab="register" role="tab">Register</button>
      <button class="tab ${tab === 'admin' ? 'on' : ''}" data-action="auth-tab" data-tab="admin" role="tab">Admin</button>
    </div>`;

  let form = '';
  if (tab === 'register') {
    form = `
      <form data-form="register" novalidate>
        <label>Full name<input type="text" name="name" autocomplete="name"></label>
        <label>Email<input type="email" name="email" autocomplete="email"></label>
        <label>Phone number<input type="tel" name="phone" autocomplete="tel"></label>
        <label>Password<input type="password" name="password" autocomplete="new-password"></label>
        <label>Confirm password<input type="password" name="confirm" autocomplete="new-password"></label>
        <p class="error" role="alert"></p>
        <button class="btn primary" style="width:100%">Create account</button>
      </form>`;
  } else {
    const isAdmin = tab === 'admin';
    form = `
      ${isAdmin ? '<div class="demo-note">Demo admin: <strong>admin@clinic.com</strong> / <strong>admin123</strong></div>' : ''}
      <form data-form="login" data-role="${isAdmin ? 'admin' : 'patient'}" novalidate>
        <label>Email<input type="email" name="email" autocomplete="username" value="${esc(state.prefillEmail || '')}"></label>
        <label>Password<input type="password" name="password" autocomplete="current-password"></label>
        <p class="error" role="alert"></p>
        <button class="btn primary" style="width:100%">${isAdmin ? 'Admin login' : 'Login'}</button>
      </form>`;
  }

  return `
    <div class="auth-wrap">
      <section class="auth-side">
        <div class="cross" aria-hidden="true"></div>
        <h1>Book your clinic visit in a few clicks</h1>
        <p>Choose a specialization, pick a doctor with open slots, and follow your appointment from pending to approved.</p>
      </section>
      <section class="auth-main">
        <div class="auth-card">
          <h2>${tab === 'register' ? 'Create a patient account' : tab === 'admin' ? 'Admin sign in' : 'Welcome back'}</h2>
          ${tabs}
          ${form}
        </div>
      </section>
    </div>`;
}

/* ===================== views: shell ===================== */
function shell(content) {
  const items = NAV[state.user.role]
    .map(([id, label]) => `<button class="nav-btn ${state.view === id ? 'on' : ''}" data-action="nav" data-view="${id}">${label}</button>`)
    .join('');
  return `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand"><span class="cross" aria-hidden="true"></span>Clinic Appointments</div>
        ${items}
        <div class="spacer"></div>
        <div class="who"><strong>${esc(state.user.name)}</strong><span>${state.user.role === 'admin' ? 'Administrator' : 'Patient'}</span></div>
        <button class="btn ghost" data-action="logout">Logout</button>
      </aside>
      <main class="main">${content}</main>
    </div>`;
}

const pageHead = (title, sub) => `<h1 class="page-title">${title}</h1><p class="page-sub">${sub}</p>`;

/* ===================== views: patient ===================== */
function patientDashboard() {
  const mine = getAppts().filter((a) => a.patientId === state.user.id);
  const pending = mine.filter((a) => a.status === 'pending').length;
  const approved = mine.filter((a) => a.status === 'approved' && a.date >= todayStr()).length;
  return `
    ${pageHead(`Hello, ${esc(state.user.name.split(' ')[0])}`, 'What would you like to do today?')}
    <div class="grid">
      <button class="stat" data-action="nav" data-view="status"><div class="num">${pending}</div><div class="lbl">Pending requests</div></button>
      <button class="stat" data-action="nav" data-view="status"><div class="num">${approved}</div><div class="lbl">Upcoming approved visits</div></button>
      <button class="stat" data-action="nav" data-view="book"><div class="num">+</div><div class="lbl">Book an appointment</div></button>
      <button class="stat" data-action="nav" data-view="doctors"><div class="num">${getDoctors().length}</div><div class="lbl">Doctors available</div></button>
    </div>`;
}

function doctorsView() {
  const list = getDoctors().filter((d) => !state.filterSpecialty || d.specialty === state.filterSpecialty);
  const options = ['<option value="">All specializations</option>']
    .concat(SPECIALTIES.map((s) => `<option ${s === state.filterSpecialty ? 'selected' : ''}>${esc(s)}</option>`)).join('');
  const cards = list.map((d) => `
    <article class="card doctor-card">
      <h3>${esc(d.name)}</h3>
      <p><span class="pill">${esc(d.specialty)}</span></p>
      <p class="hint">Works: ${d.days.length ? WEEK_ORDER.filter((x) => d.days.includes(x)).join(', ') : 'No schedule yet'}</p>
      <button class="btn primary small" data-action="book-with" data-id="${d.id}">Book appointment</button>
    </article>`).join('');
  return `
    ${pageHead('View doctors', 'Doctors grouped by their specialization.')}
    <label style="max-width:300px">Specialization
      <select data-bind="filterSpecialty">${options}</select>
    </label>
    <div class="grid">${cards || '<p class="empty">No doctors in this specialization yet.</p>'}</div>`;
}

function bookView() {
  const b = state.book;
  const doctors = getDoctors().filter((d) => d.specialty === b.specialty);
  const doctor = doctorById(b.doctorId);
  const specOptions = ['<option value="">Choose specialization</option>']
    .concat(SPECIALTIES.map((s) => `<option ${s === b.specialty ? 'selected' : ''}>${esc(s)}</option>`)).join('');
  const docOptions = ['<option value="">Select doctor</option>']
    .concat(doctors.map((d) => `<option value="${d.id}" ${d.id === b.doctorId ? 'selected' : ''}>${esc(d.name)}</option>`)).join('');

  let slotArea = '';
  if (doctor && b.date) {
    const free = freeTimes(doctor, b.date);
    if (free === null) {
      slotArea = `<p class="notice">${esc(doctor.name)} does not work on ${dayOf(b.date)}. Working days: ${WEEK_ORDER.filter((x) => doctor.days.includes(x)).join(', ') || 'none'}.</p>`;
    } else if (free.length === 0) {
      slotArea = '<p class="notice">No slots left on this date. Choose another date or another doctor.</p>';
    } else {
      slotArea = `<div class="slots" role="radiogroup" aria-label="Available times">${free.map((t) => `
        <label class="slot"><input type="radio" name="time" value="${t}" data-bind="bookTime" ${b.time === t ? 'checked' : ''}><span>${prettyTime(t)}</span></label>`).join('')}</div>`;
    }
  }

  return `
    ${pageHead('Book appointment', 'Choose a specialization, a doctor, then an open time.')}
    <form class="card form-narrow" data-form="book" novalidate>
      <label>Specialization<select data-bind="bookSpecialty">${specOptions}</select></label>
      <label>Doctor<select data-bind="bookDoctor" ${b.specialty ? '' : 'disabled'}>${docOptions}</select></label>
      <label>Date<input type="date" min="${todayStr()}" value="${esc(b.date)}" data-bind="bookDate" ${doctor ? '' : 'disabled'}></label>
      ${slotArea}
      <p class="error" role="alert"></p>
      <button class="btn primary">Submit booking</button>
    </form>`;
}

function apptRows(list, withAction) {
  return list.map((a) => {
    const d = doctorById(a.doctorId);
    const cancel = withAction
      ? (a.status === 'pending'
        ? `<button class="btn danger small" data-action="cancel-appt" data-id="${a.id}">Cancel</button>`
        : '<span class="hint">Cannot cancel</span>')
      : '';
    return `<tr>
      <td>${prettyDate(a.date)}<br><span class="hint">${prettyTime(a.time)}</span></td>
      <td>${esc(d ? d.name : 'Removed doctor')}</td>
      <td>${esc(d ? d.specialty : '')}</td>
      <td>${badge(a.status)}</td>
      ${withAction ? `<td>${cancel}</td>` : ''}
    </tr>`;
  }).join('');
}

function apptTable(list, withAction, emptyText) {
  if (!list.length) return `<div class="card empty">${emptyText}</div>`;
  return `<div class="table-wrap card" style="padding:0"><table>
    <thead><tr><th>Date and time</th><th>Doctor</th><th>Specialization</th><th>Status</th>${withAction ? '<th>Action</th>' : ''}</tr></thead>
    <tbody>${apptRows(list, withAction)}</tbody></table></div>`;
}

const mineSorted = (asc) => getAppts()
  .filter((a) => a.patientId === state.user.id)
  .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time) * (asc ? 1 : -1));

function statusView() {
  const list = mineSorted(true).filter((a) => a.status !== 'cancelled' && a.date >= todayStr());
  return `${pageHead('Check status', 'Your upcoming appointments: Pending, Approved or Declined.')}
    ${apptTable(list, false, 'No upcoming appointments. Use Book appointment to make one.')}`;
}

function cancelView() {
  const list = mineSorted(true).filter((a) => a.status !== 'cancelled' && a.date >= todayStr());
  return `${pageHead('Cancel pending', 'Only pending appointments can be cancelled.')}
    ${apptTable(list, true, 'Nothing to cancel right now.')}`;
}

function historyView() {
  return `${pageHead('View history', 'All your appointments, newest first.')}
    ${apptTable(mineSorted(false), false, 'No appointments yet.')}`;
}

/* ===================== views: admin ===================== */
function adminDashboard() {
  const appts = getAppts();
  const pending = appts.filter((a) => a.status === 'pending').length;
  const patients = getUsers().filter((u) => u.role === 'patient').length;
  return `
    ${pageHead('Admin dashboard', 'Manage doctors, approve requests and review reports.')}
    <div class="grid">
      <button class="stat" data-action="nav" data-view="a-appts"><div class="num">${pending}</div><div class="lbl">Pending requests</div></button>
      <button class="stat" data-action="nav" data-view="a-doctors"><div class="num">${getDoctors().length}</div><div class="lbl">Doctors</div></button>
      <button class="stat" data-action="nav" data-view="a-reports"><div class="num">${patients}</div><div class="lbl">Registered patients</div></button>
      <button class="stat" data-action="nav" data-view="a-reports"><div class="num">${appts.length}</div><div class="lbl">Total appointments</div></button>
    </div>`;
}

function adminDoctors() {
  const rows = getDoctors().sort((a, b) => a.specialty.localeCompare(b.specialty) || a.name.localeCompare(b.name)).map((d) => `
    <tr>
      <td>${esc(d.name)}</td>
      <td><span class="pill">${esc(d.specialty)}</span></td>
      <td>${WEEK_ORDER.filter((x) => d.days.includes(x)).join(', ') || '-'}</td>
      <td><div class="actions">
        <button class="btn ghost small" data-action="edit-doctor" data-id="${d.id}">Edit</button>
        <button class="btn danger small" data-action="remove-doctor" data-id="${d.id}">Remove</button>
      </div></td>
    </tr>`).join('');
  return `
    <div class="row between"><div>${pageHead('Manage doctors', 'Add, edit or remove doctors and assign a specialization.')}</div>
      <button class="btn teal" data-action="add-doctor">Add doctor</button></div>
    <div class="table-wrap card" style="padding:0"><table>
      <thead><tr><th>Name</th><th>Specialization</th><th>Working days</th><th>Actions</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="empty">No doctors yet.</td></tr>'}</tbody></table></div>`;
}

function adminAppts() {
  const list = getAppts()
    .filter((a) => !state.filterStatus || a.status === state.filterStatus)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const options = ['<option value="">All statuses</option>']
    .concat(Object.keys(STATUS_LABEL).map((s) => `<option value="${s}" ${s === state.filterStatus ? 'selected' : ''}>${STATUS_LABEL[s]}</option>`)).join('');
  const rows = list.map((a) => {
    const d = doctorById(a.doctorId);
    const p = userById(a.patientId);
    const actions = a.status === 'pending'
      ? `<div class="actions">
          <button class="btn teal small" data-action="approve" data-id="${a.id}">Approve</button>
          <button class="btn danger small" data-action="decline" data-id="${a.id}">Decline</button></div>`
      : '<span class="hint">-</span>';
    return `<tr>
      <td>${esc(p ? p.name : 'Unknown')}<br><span class="hint">${esc(p ? p.phone : '')}</span></td>
      <td>${esc(d ? d.name : 'Removed doctor')}<br><span class="hint">${esc(d ? d.specialty : '')}</span></td>
      <td>${prettyDate(a.date)}<br><span class="hint">${prettyTime(a.time)}</span></td>
      <td>${badge(a.status)}</td><td>${actions}</td></tr>`;
  }).join('');
  return `
    ${pageHead('Patient appointments', 'Approve or decline pending requests.')}
    <label style="max-width:260px">Show<select data-bind="filterStatus">${options}</select></label>
    <div class="table-wrap card" style="padding:0"><table>
      <thead><tr><th>Patient</th><th>Doctor</th><th>Date and time</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5" class="empty">No appointments found.</td></tr>'}</tbody></table></div>`;
}

function adminSchedules() {
  const doctors = getDoctors();
  if (!doctors.length) return `${pageHead('Manage schedules', '')}<div class="card empty">Add a doctor first.</div>`;
  if (!doctorById(state.scheduleDoctorId)) state.scheduleDoctorId = doctors[0].id;
  const d = doctorById(state.scheduleDoctorId);
  const options = doctors.map((x) => `<option value="${x.id}" ${x.id === d.id ? 'selected' : ''}>${esc(x.name)} (${esc(x.specialty)})</option>`).join('');
  const days = WEEK_ORDER.map((x) => `<label><input type="checkbox" name="days" value="${x}" ${d.days.includes(x) ? 'checked' : ''}>${x}</label>`).join('');
  const times = TIME_SLOTS.map((t) => `<label><input type="checkbox" name="times" value="${t}" ${d.times.includes(t) ? 'checked' : ''}>${prettyTime(t)}</label>`).join('');
  return `
    ${pageHead('Manage schedules', 'Set the days and time slots patients can book.')}
    <form class="card form-narrow" data-form="schedule" novalidate>
      <label>Doctor<select data-bind="scheduleDoctor">${options}</select></label>
      <strong>Working days</strong><div class="checks">${days}</div>
      <strong>Time slots</strong><div class="checks">${times}</div>
      <p class="error" role="alert"></p>
      <button class="btn primary">Save schedule</button>
    </form>`;
}

function adminReports() {
  const appts = getAppts();
  const count = (s) => appts.filter((a) => a.status === s).length;
  const perSpec = SPECIALTIES.map((s) => [s, appts.filter((a) => { const d = doctorById(a.doctorId); return d && d.specialty === s; }).length]);
  const max = Math.max(1, ...perSpec.map((x) => x[1]));
  const perDoctor = getDoctors().map((d) => `<tr><td>${esc(d.name)}</td><td>${esc(d.specialty)}</td><td>${appts.filter((a) => a.doctorId === d.id).length}</td><td>${appts.filter((a) => a.doctorId === d.id && a.status === 'approved').length}</td></tr>`).join('');
  return `
    ${pageHead('View reports', 'A summary of appointments and doctors.')}
    <div class="grid" style="margin-bottom:18px">
      <div class="stat" style="cursor:default"><div class="num">${appts.length}</div><div class="lbl">Total appointments</div></div>
      <div class="stat" style="cursor:default"><div class="num">${count('pending')}</div><div class="lbl">Pending</div></div>
      <div class="stat" style="cursor:default"><div class="num">${count('approved')}</div><div class="lbl">Approved</div></div>
      <div class="stat" style="cursor:default"><div class="num">${count('declined') + count('cancelled')}</div><div class="lbl">Declined or cancelled</div></div>
    </div>
    <div class="card"><h3>Appointments by specialization</h3>
      ${perSpec.map(([s, n]) => `<div class="bar-row"><span>${esc(s)}</span><div class="bar"><i style="width:${(n / max) * 100}%"></i></div><strong>${n}</strong></div>`).join('')}
    </div>
    <div class="table-wrap card" style="padding:0"><table>
      <thead><tr><th>Doctor</th><th>Specialization</th><th>Appointments</th><th>Approved</th></tr></thead>
      <tbody>${perDoctor || '<tr><td colspan="4" class="empty">No doctors.</td></tr>'}</tbody></table></div>`;
}

const VIEWS = {
  patient: { dashboard: patientDashboard, doctors: doctorsView, book: bookView, status: statusView, cancel: cancelView, history: historyView },
  admin: { dashboard: adminDashboard, 'a-doctors': adminDoctors, 'a-appts': adminAppts, 'a-schedules': adminSchedules, 'a-reports': adminReports }
};

/* ===================== render ===================== */
function render() {
  const app = $('#app');
  if (!state.user) {
    app.innerHTML = authView();
    return;
  }
  const views = VIEWS[state.user.role];
  const draw = views[state.view] || views.dashboard;
  app.innerHTML = shell(draw());
}

function go(view) {
  state.view = view;
  render();
  window.scrollTo(0, 0);
}

/* ===================== actions ===================== */
function setError(form, message) {
  const el = $('.error', form);
  if (el) el.textContent = message || '';
}

function handleLogin(form) {
  const email = form.email.value.trim().toLowerCase();
  const password = form.password.value;
  const role = form.dataset.role;
  if (!email || !password) return setError(form, 'Enter your email and password.');
  const user = getUsers().find((u) => u.email.toLowerCase() === email && u.password === password && u.role === role);
  if (!user) return setError(form, 'Invalid email or password. Please try again.');   // error message, then retry
  state.user = user;
  state.view = 'dashboard';
  sessionStorage.setItem('cams_session', user.id);
  render();
}

function handleRegister(form) {
  const name = form.name.value.trim();
  const email = form.email.value.trim().toLowerCase();
  const phone = form.phone.value.trim();
  const password = form.password.value;
  if (!name || !email || !phone || !password) return setError(form, 'Please fill in every field.');
  if (!/^\S+@\S+\.\S+$/.test(email)) return setError(form, 'Enter a valid email address.');
  if (!/^[0-9+\-\s()]{7,}$/.test(phone)) return setError(form, 'Enter a valid phone number.');
  if (password.length < 6) return setError(form, 'Password must be at least 6 characters.');
  if (password !== form.confirm.value) return setError(form, 'Passwords do not match.');
  const users = getUsers();
  if (users.some((u) => u.email.toLowerCase() === email)) return setError(form, 'That email is already registered. Try logging in.');
  users.push({ id: uid(), role: 'patient', name, email, phone, password });
  save(KEYS.users, users);
  state.authTab = 'patient';
  state.prefillEmail = email;
  render();
  toast('Account created. Please log in.');
}

function handleBook(form) {
  const b = state.book;
  const doctor = doctorById(b.doctorId);
  if (!b.specialty || !doctor) return setError(form, 'Choose a specialization and a doctor.');
  if (!b.date) return setError(form, 'Choose a date.');
  if (!b.time) return setError(form, 'Choose a time slot.');
  const free = freeTimes(doctor, b.date);
  if (!free || !free.includes(b.time)) {
    state.book.time = '';
    render();
    return toast('That slot was just taken. Please pick another time.');
  }
  const appts = getAppts();
  appts.push({ id: uid(), patientId: state.user.id, doctorId: doctor.id, date: b.date, time: b.time, status: 'pending', createdAt: Date.now() });
  save(KEYS.appts, appts);
  state.book = { specialty: '', doctorId: '', date: '', time: '' };
  toast('Booking submitted. Status: Pending.');
  go('status');
}

function handleDoctor(form) {
  const name = form.name.value.trim();
  const specialty = form.specialty.value;
  if (!name || !specialty) return setError(form, 'Enter the doctor name and choose a specialization.');   // info complete?
  const doctors = getDoctors();
  const id = form.id.value;
  if (id) {
    const d = doctors.find((x) => x.id === id);
    d.name = name;
    d.specialty = specialty;
  } else {
    doctors.push({ id: uid(), name, specialty, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], times: TIME_SLOTS });
  }
  save(KEYS.doctors, doctors);
  $('#doctor-dialog').close();
  render();
  toast('Doctor list updated.');
}

function handleSchedule(form) {
  const days = [...form.querySelectorAll('input[name="days"]:checked')].map((x) => x.value);
  const times = [...form.querySelectorAll('input[name="times"]:checked')].map((x) => x.value);
  if (!days.length || !times.length) return setError(form, 'Choose at least one working day and one time slot.');
  const doctors = getDoctors();
  const d = doctors.find((x) => x.id === state.scheduleDoctorId);
  d.days = days;
  d.times = times;
  save(KEYS.doctors, doctors);
  toast('Schedule saved.');
}

function openDoctorDialog(doctor) {
  const dialog = $('#doctor-dialog');
  const form = $('form', dialog);
  form.specialty.innerHTML = '<option value="">Choose specialization</option>' + SPECIALTIES.map((s) => `<option>${esc(s)}</option>`).join('');
  form.id.value = doctor ? doctor.id : '';
  form.name.value = doctor ? doctor.name : '';
  form.specialty.value = doctor ? doctor.specialty : '';
  $('#doctor-dialog-title').textContent = doctor ? 'Edit doctor' : 'Add doctor';
  setError(form, '');
  dialog.showModal();
}

function setStatus(id, status) {
  const appts = getAppts();
  const a = appts.find((x) => x.id === id);
  if (!a) return;
  if (status === 'approved') {
    const clash = appts.some((x) => x.id !== id && x.doctorId === a.doctorId && x.date === a.date && x.time === a.time && x.status === 'approved');
    if (clash) return toast('Another appointment is already approved for that slot.');
  }
  a.status = status;
  save(KEYS.appts, appts);
  render();
  toast(`Appointment ${STATUS_LABEL[status].toLowerCase()}. Patient status updated.`);
}

/* ===================== events ===================== */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const id = el.dataset.id;
  switch (el.dataset.action) {
    case 'auth-tab': state.authTab = el.dataset.tab; render(); break;
    case 'nav': go(el.dataset.view); break;
    case 'logout':
      sessionStorage.removeItem('cams_session');
      state.user = null; state.authTab = 'patient'; state.prefillEmail = '';
      render();
      break;
    case 'book-with': {
      const d = doctorById(id);
      state.book = { specialty: d.specialty, doctorId: d.id, date: '', time: '' };
      go('book');
      break;
    }
    case 'cancel-appt': {
      const appts = getAppts();
      const a = appts.find((x) => x.id === id);
      if (!a || a.status !== 'pending') return toast('Only pending appointments can be cancelled.');   // is it pending?
      if (!confirm('Cancel this appointment?')) return;
      a.status = 'cancelled';
      save(KEYS.appts, appts);
      render();
      toast('Appointment cancelled.');
      break;
    }
    case 'approve': setStatus(id, 'approved'); break;
    case 'decline': setStatus(id, 'declined'); break;
    case 'add-doctor': openDoctorDialog(null); break;
    case 'edit-doctor': openDoctorDialog(doctorById(id)); break;
    case 'close-dialog': $('#doctor-dialog').close(); break;
    case 'remove-doctor': {
      const d = doctorById(id);
      const busy = getAppts().some((a) => a.doctorId === id && (a.status === 'pending' || a.status === 'approved') && a.date >= todayStr());
      if (busy) return toast('Cannot remove: this doctor has pending or approved appointments.');
      if (!confirm(`Remove ${d.name}?`)) return;
      save(KEYS.doctors, getDoctors().filter((x) => x.id !== id));
      render();
      toast('Doctor removed.');
      break;
    }
  }
});

document.addEventListener('change', (e) => {
  const bind = e.target.dataset.bind;
  if (!bind) return;
  const v = e.target.value;
  switch (bind) {
    case 'filterSpecialty': state.filterSpecialty = v; break;
    case 'filterStatus': state.filterStatus = v; break;
    case 'scheduleDoctor': state.scheduleDoctorId = v; break;
    case 'bookSpecialty': state.book = { specialty: v, doctorId: '', date: '', time: '' }; break;
    case 'bookDoctor': state.book.doctorId = v; state.book.time = ''; break;
    case 'bookDate': state.book.date = v; state.book.time = ''; break;
    case 'bookTime': state.book.time = v; return;      // no re-render, keeps the chosen chip
  }
  render();
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  switch (form.dataset.form) {
    case 'login': handleLogin(form); break;
    case 'register': handleRegister(form); break;
    case 'book': handleBook(form); break;
    case 'doctor': handleDoctor(form); break;
    case 'schedule': handleSchedule(form); break;
  }
});

/* ===================== start ===================== */
seed();
const savedId = sessionStorage.getItem('cams_session');
if (savedId) state.user = userById(savedId) || null;
render();
