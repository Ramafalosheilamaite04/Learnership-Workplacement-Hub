// =========================================================
// STANDALONE BROWSER STORAGE WITH BLIND MATCH & UNLOCK FLOW
// =========================================================
const STORAGE_KEYS = {
  COMPANIES: 'iconnect_companies',
  SESSION: 'iconnect_active_session',
  ADMIN_SESSION: 'iconnect_admin_session',
  REMEMBER_ME: 'iconnect_remember_login',
  SLOTS: 'iconnect_slots',
  MATCHES: 'iconnect_matches',
  ADMIN_LOGS: 'iconnect_admin_logs'
};

function initDatabase() {
  if (!localStorage.getItem(STORAGE_KEYS.COMPANIES)) {
    const sampleCompanies = [
      { id: 'comp_1', name: 'Gauteng Skills Hub (Pty) Ltd', type: 'Host', province: 'Gauteng', location: 'Bryanston Gate Office Park, Sandton', topup: 'N/A', email: 'host@demo.co.za', password: 'password123', payment_status: 'Paid', payment_ref: 'TXN-849201 (Card - R200)', is_active: true, learners_placed: 0 },
      { id: 'comp_2', name: 'Sandton Corporate Solutions', type: 'Placement', province: 'Gauteng', location: 'Alice Lane Towers, 15 Alice Ln, Sandton', topup: 'Yes — Monthly Top-Up Provided', email: 'placement@demo.co.za', password: 'password123', payment_status: 'Paid', payment_ref: 'TXN-992310 (Instant EFT - R200)', is_active: true, learners_placed: 0 }
    ];
    localStorage.setItem(STORAGE_KEYS.COMPANIES, JSON.stringify(sampleCompanies));
  }
  if (!localStorage.getItem(STORAGE_KEYS.SLOTS)) {
    const sampleSlots = [
      { id: 'slot_1', company_email: 'placement@demo.co.za', company_name: 'Sandton Corporate Solutions', type: 'Placement', province: 'Gauteng', building: 'Alice Lane Towers, 15 Alice Ln, Sandton', title: 'IT Support & Business Admin', count: 10, remaining: 10, topup: 'Yes — Monthly Top-Up Provided' }
    ];
    localStorage.setItem(STORAGE_KEYS.SLOTS, JSON.stringify(sampleSlots));
  }
  if (!localStorage.getItem(STORAGE_KEYS.MATCHES)) localStorage.setItem(STORAGE_KEYS.MATCHES, JSON.stringify([]));
  if (!localStorage.getItem(STORAGE_KEYS.ADMIN_LOGS)) localStorage.setItem(STORAGE_KEYS.ADMIN_LOGS, JSON.stringify([]));
}
initDatabase();

// HELPERS
function getCompanies() { return JSON.parse(localStorage.getItem(STORAGE_KEYS.COMPANIES)) || []; }
function saveCompanies(c) { localStorage.setItem(STORAGE_KEYS.COMPANIES, JSON.stringify(c)); }
function getSlots() { return JSON.parse(localStorage.getItem(STORAGE_KEYS.SLOTS)) || []; }
function saveSlots(s) { localStorage.setItem(STORAGE_KEYS.SLOTS, JSON.stringify(s)); }
function getMatches() { return JSON.parse(localStorage.getItem(STORAGE_KEYS.MATCHES)) || []; }
function saveMatches(m) { localStorage.setItem(STORAGE_KEYS.MATCHES, JSON.stringify(m)); }
function getActiveCompany() {
  const email = localStorage.getItem(STORAGE_KEYS.SESSION);
  if (!email) return null;
  return getCompanies().find(c => c.email === email) || null;
}
function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) { alert(message); return; }
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 4000);
}

// PAGE INIT
document.addEventListener('DOMContentLoaded', () => {
  updateNavbar();
  const savedLogin = JSON.parse(localStorage.getItem(STORAGE_KEYS.REMEMBER_ME) || 'null');
  if (savedLogin && document.getElementById('login-email')) {
    document.getElementById('login-email').value = savedLogin.email || '';
    document.getElementById('login-password').value = savedLogin.password || '';
    const cb = document.getElementById('remember-me');
    if (cb) cb.checked = true;
  }
  const params = new URLSearchParams(window.location.search);
  const preselectType = params.get('type');
  const regSelect = document.getElementById('reg-type');
  if (preselectType && regSelect) { regSelect.value = preselectType; toggleTopupField(); }
  const page = document.body.getAttribute('data-page');
  const company = getActiveCompany();
  if (page === 'host-dashboard' || page === 'placement-dashboard') {
    if (!company) { window.location.href = 'login.html'; return; }
    if (!company.is_active || company.payment_status !== 'Paid') { window.location.href = 'payments.html'; return; }
    if (company.type === 'Host' && page !== 'host-dashboard') { window.location.href = 'host-dashboard.html'; return; }
    if (company.type === 'Placement' && page !== 'placement-dashboard') { window.location.href = 'placement-dashboard.html'; return; }
    renderCompanyDashboard(company);
  }
  if (page === 'admin-dashboard') {
    if (localStorage.getItem(STORAGE_KEYS.ADMIN_SESSION) !== 'true') { window.location.href = 'admin-login.html'; return; }
    renderAdminDashboard();
  }
  if (page === 'payments') renderPaymentsPage(company);
  runAutoMatcher();
});

// NAVBAR
function updateNavbar() {
  const navButtons = document.getElementById('nav-auth-buttons');
  if (!navButtons) return;
  const company = getActiveCompany();
  const isAdmin = localStorage.getItem(STORAGE_KEYS.ADMIN_SESSION) === 'true';
  if (company) {
    const dashUrl = company.type === 'Host' ? 'host-dashboard.html' : 'placement-dashboard.html';
    navButtons.innerHTML = `<a href="${dashUrl}" class="btn-primary">${company.name}</a><button class="btn-ghost" onclick="logout()">Logout</button>`;
  } else if (isAdmin) {
    navButtons.innerHTML = `<a href="admin-dashboard.html" class="btn-primary">Admin Panel</a><button class="btn-ghost" onclick="logout()">Logout</button>`;
  } else {
    navButtons.innerHTML = `<a href="login.html" class="btn-ghost">Log in</a><a href="register.html" class="btn-primary">Get Started</a>`;
  }
}

// REGISTER / LOGIN / ADMIN / LOGOUT
function toggleTopupField() {
  const typeEl = document.getElementById('reg-type');
  const topupGroup = document.getElementById('reg-topup-group');
  if (typeEl && topupGroup) topupGroup.style.display = typeEl.value === 'Placement' ? 'block' : 'none';
}
function handleRegister(e) {
  e.preventDefault();
  const type = document.getElementById('reg-type').value;
  const name = document.getElementById('reg-name').value.trim();
  const province = document.getElementById('reg-province').value;
  const location = document.getElementById('reg-location').value.trim();
  const topup = type === 'Placement' ? document.getElementById('reg-topup').value : 'N/A';
  const email = document.getElementById('reg-email').value.trim().toLowerCase();
  const password = document.getElementById('reg-password').value;
  const companies = getCompanies();
  if (companies.some(c => c.email === email)) {
    showToast('Account already exists! Redirecting to login...');
    setTimeout(() => { window.location.href = 'login.html'; }, 1200);
    return;
  }
  const newCompany = { id: 'comp_' + Date.now(), name, type, province, location, topup, email, password, payment_status: 'Unpaid', payment_ref: 'None', is_active: false, learners_placed: 0 };
  companies.push(newCompany);
  saveCompanies(companies);
  logAdminActivity('Registration', `New ${type} registered: "${name}" (${province} — ${location}).`, { actionType: 'approveCompany', targetId: newCompany.id });
  localStorage.setItem(STORAGE_KEYS.SESSION, email);
  showToast(`Registered ${name}! Redirecting to R200 checkout...`);
  setTimeout(() => { window.location.href = 'payments.html'; }, 1000);
}
function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim().toLowerCase();
  const password = document.getElementById('login-password').value;
  const remember = document.getElementById('remember-me')?.checked;
  const company = getCompanies().find(c => c.email === email && c.password === password);
  if (!company) return showToast('Invalid email or password.');
  if (remember) localStorage.setItem(STORAGE_KEYS.REMEMBER_ME, JSON.stringify({ email, password }));
  else localStorage.removeItem(STORAGE_KEYS.REMEMBER_ME);
  localStorage.setItem(STORAGE_KEYS.SESSION, company.email);
  showToast(`Welcome back, ${company.name}!`);
  setTimeout(() => {
    if (!company.is_active || company.payment_status !== 'Paid') window.location.href = 'payments.html';
    else window.location.href = company.type === 'Host' ? 'host-dashboard.html' : 'placement-dashboard.html';
  }, 800);
}
function handleAdminLogin(e) {
  e.preventDefault();
  const email = document.getElementById('admin-email').value.trim().toLowerCase();
  const password = document.getElementById('admin-password').value;
  if (email === 'ramafalosheilamaite@gmail.com' && password === 'sheila@iconnect22') {
    localStorage.setItem(STORAGE_KEYS.ADMIN_SESSION, 'true');
    showToast('Administrator login successful!');
    setTimeout(() => { window.location.href = 'admin-dashboard.html'; }, 800);
  } else showToast('Invalid administrator credentials.');
}
function logout() {
  localStorage.removeItem(STORAGE_KEYS.SESSION);
  localStorage.removeItem(STORAGE_KEYS.ADMIN_SESSION);
  showToast('Logged out safely.');
  setTimeout(() => { window.location.href = 'index.html'; }, 800);
}

// ADMIN LOGS
function logAdminActivity(category, message, action = null) {
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ADMIN_LOGS) || '[]');
  logs.unshift({ id: 'log_' + Date.now() + Math.floor(Math.random() * 100), category, message, action, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' • ' + new Date().toLocaleDateString(), read: false });
  localStorage.setItem(STORAGE_KEYS.ADMIN_LOGS, JSON.stringify(logs));
}
function getUnreadAdminCount() {
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ADMIN_LOGS) || '[]');
  return logs.filter(l => !l.read).length;
}
function markAllAdminLogsRead() {
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ADMIN_LOGS) || '[]');
  logs.forEach(l => { l.read = true; });
  localStorage.setItem(STORAGE_KEYS.ADMIN_LOGS, JSON.stringify(logs));
  renderAdminDashboard();
}
function verifyAndActivateCompany(id) {
  const companies = getCompanies();
  const idx = companies.findIndex(c => c.id === id);
  if (idx === -1) return;
  companies[idx].payment_status = 'Paid';
  companies[idx].is_active = true;
  saveCompanies(companies);
  logAdminActivity('Approval', `Admin approved & activated "${companies[idx].name}".`, null);
  showToast('Company approved & activated!');
  renderAdminDashboard();
}
function verifyAndUnlockMatch(id) {
  const matches = getMatches();
  const idx = matches.findIndex(m => m.id === id);
  if (idx === -1) return;
  matches[idx].payment_status = 'Paid';
  matches[idx].unlocked = true;
  saveMatches(matches);
  logAdminActivity('Approval', `Admin approved & unlocked Match ${id}.`, null);
  showToast('Match unlocked!');
  renderAdminDashboard();
}

// BLIND MATCH ENGINE
function runAutoMatcher() {
  const slots = getSlots();
  const matches = getMatches();
  let newMatchesCreated = 0;
  const hostSlots = slots.filter(s => s.type === 'Host' && s.remaining > 0);
  const placeSlots = slots.filter(s => s.type === 'Placement' && s.remaining > 0);
  hostSlots.forEach(hSlot => {
    placeSlots.forEach(pSlot => {
      if (hSlot.remaining <= 0 || pSlot.remaining <= 0) return;
      const sameProvince = hSlot.province === pSlot.province;
      const hWords = hSlot.title.toLowerCase().split(/\W+/).filter(w => w.length > 2);
      const pWords = pSlot.title.toLowerCase().split(/\W+/).filter(w => w.length > 2);
      const keywordMatch = hWords.some(w => pWords.includes(w)) || hSlot.title.toLowerCase().includes(pSlot.title.toLowerCase()) || pSlot.title.toLowerCase().includes(hSlot.title.toLowerCase());
      if (sameProvince && keywordMatch) {
        const matchedCount = Math.min(hSlot.remaining, pSlot.remaining);
        hSlot.remaining -= matchedCount;
        pSlot.remaining -= matchedCount;
        const newMatch = { id: 'MCH-' + Math.floor(1000 + Math.random() * 9000), host_email: hSlot.company_email, host_name: hSlot.company_name, host_building: hSlot.building, placement_email: pSlot.company_email, placement_name: pSlot.company_name, placement_building: pSlot.building, province: hSlot.province, field: `${hSlot.title} ↔ ${pSlot.title}`, topup: pSlot.topup || 'No Top-Up (SETA Stipend Only)', learners_matched: matchedCount, fee_due: matchedCount * 500, payment_status: 'Awaiting Payment', unlocked: false, created_at: new Date().toLocaleDateString() };
        matches.unshift(newMatch);
        logAdminActivity('Match', `Auto-match ${newMatch.id}: ${newMatch.host_name} ↔ ${newMatch.placement_name} (${matchedCount} learners)`, { actionType: 'approveMatch', targetId: newMatch.id });
        newMatchesCreated++;
      }
    });
  });
  if (newMatchesCreated > 0) { saveSlots(slots); saveMatches(matches); }
  return newMatchesCreated;
}

// SLOTS
function addHostOffer(e) {
  e.preventDefault();
  const company = getActiveCompany();
  if (!company) return showToast('Please log in first.');
  const slots = getSlots();
  const title = document.getElementById('host-role')?.value.trim() || document.getElementById('place-role')?.value.trim();
  const count = parseInt(document.getElementById('host-seats')?.value || document.getElementById('place-seats')?.value || 1, 10);
  slots.push({ id: 'slot_' + Date.now(), company_email: company.email, company_name: company.name, type: company.type, province: company.province, building: company.location, title, count, remaining: count, topup: company.topup });
  saveSlots(slots);
  logAdminActivity('Slot', `"${company.name}" added ${count} x ${title} (${company.type})`, null);
  runAutoMatcher();
  showToast('Slots saved! Matcher is running...');
  if (e.target) e.target.reset();
  renderCompanyDashboard(company);
}
function addPlacementOffer(e) { addHostOffer(e); }

// PAYMENTS
function updateCheckoutAmount() {
  const purposeEl = document.getElementById('pay-purpose');
  const totalEl = document.getElementById('checkout-total');
  const payBtn = document.getElementById('pay-now-btn');
  if (!purposeEl || !totalEl || !payBtn) return;
  const purpose = purposeEl.value;
  const learnerGroup = document.getElementById('learner-count-group');
  let amount = 200;
  if (purpose === 'placement') {
    if (learnerGroup) learnerGroup.style.display = 'block';
    const count = Math.max(1, parseInt(document.getElementById('calc-learners').value, 10) || 1);
    amount = count * 500;
  } else {
    if (learnerGroup) learnerGroup.style.display = 'none';
    amount = 200;
  }
  const formatted = `R${amount.toLocaleString()}.00`;
  totalEl.textContent = formatted;
  payBtn.textContent = `Pay ${formatted} Now`;
}
function togglePaymentFields() {
  const method = document.getElementById('pay-method')?.value;
  const card = document.getElementById('fields-card');
  const eft = document.getElementById('fields-eft');
  const qr = document.getElementById('fields-qr');
  if (card) card.style.display = method === 'Card' ? 'block' : 'none';
  if (eft) eft.style.display = method === 'Instant EFT' ? 'block' : 'none';
  if (qr) qr.style.display = method === 'SnapScan / Zapper' ? 'block' : 'none';
}
function renderPaymentsPage(company) {
  const banner = document.getElementById('payment-account-banner');
  const statusBox = document.getElementById('membership-status-box');
  if (!banner || !statusBox) return;
  if (company) {
    banner.style.display = 'block';
    banner.innerHTML = `Logged in as: <strong>${company.name}</strong> (${company.type}) — Status: <strong>${company.payment_status}</strong>`;
    const unpaidMatch = getMatches().find(m => (m.host_email === company.email || m.placement_email === company.email) && m.payment_status === 'Awaiting Payment');
    if (company.payment_status === 'Paid') {
      const dashUrl = company.type === 'Host' ? 'host-dashboard.html' : 'placement-dashboard.html';
      statusBox.innerHTML = `<p style="color:#5eead4;font-size:0.95rem;margin-bottom:10px;">✓ Membership verified (${company.payment_ref}).</p>${unpaidMatch ? `<p style="color:#fdba74;font-size:0.95rem;margin-bottom:10px;">🔔 Match <strong>${unpaidMatch.id}</strong> (${unpaidMatch.learners_matched} learners) awaiting <strong>R${unpaidMatch.fee_due}</strong> to unlock.</p>` : ''}<a href="${dashUrl}" class="btn-primary full-width">Open ${company.type} Dashboard</a>`;
      const purposeEl = document.getElementById('pay-purpose');
      if (purposeEl) purposeEl.value = 'placement';
      if (unpaidMatch) { const lc = document.getElementById('calc-learners'); if (lc) lc.value = unpaidMatch.learners_matched; }
      updateCheckoutAmount();
    } else if (company.payment_status === 'Pending Verification') {
      statusBox.innerHTML = `<div class="bank-details"><p style="color:#fdba74;font-weight:700;">⏳ Payment Received — Pending Admin Verification</p><p style="font-size:0.9rem;margin-top:6px;">Reference: <strong>${company.payment_ref}</strong></p><p style="font-size:0.88rem;">Once Admin verifies your payment, your dashboard unlocks.</p></div>`;
    } else {
      statusBox.innerHTML = `<p style="color:#fca5a5;font-size:0.95rem;">⚠ Membership unpaid. Complete the R200 payment on the right to unlock your dashboard.</p>`;
    }
  } else {
    banner.style.display = 'block';
    banner.innerHTML = `You are not logged in. Please <a href="login.html" style="color:#24b393;font-weight:700;">Log in</a> or <a href="register.html" style="color:#24b393;font-weight:700;">Register</a> before making a payment.`;
  }
}
function processOnlinePayment(e) {
  e.preventDefault();
  const company = getActiveCompany();
  if (!company) {
    showToast('Please log in or register your company first.');
    setTimeout(() => { window.location.href = 'login.html'; }, 1000);
    return;
  }
  const purpose = document.getElementById('pay-purpose').value;
  const method = document.getElementById('pay-method').value;
  const txnRef = 'TXN-' + Math.floor(100000 + Math.random() * 900000);
  const companies = getCompanies();
  const idx = companies.findIndex(c => c.email === company.email);
  if (idx === -1) return;
  if (purpose === 'membership') {
    companies[idx].payment_status = 'Pending Verification';
    companies[idx].payment_ref = `${txnRef} (${method} - R200)`;
    saveCompanies(companies);
    logAdminActivity('Payment', `"${company.name}" paid R200 membership (${txnRef}). Ready to verify!`, { actionType: 'approveCompany', targetId: company.id });
    showToast(`R200 payment submitted (${txnRef})! Sent to Admin for verification.`);
  } else {
    const count = Math.max(1, parseInt(document.getElementById('calc-learners').value, 10) || 1);
    const total = count * 500;
    companies[idx].learners_placed += count;
    companies[idx].payment_ref = `${txnRef} (${method} - R${total})`;
    saveCompanies(companies);
    const matches = getMatches();
    const mIdx = matches.findIndex(m => (m.host_email === company.email || m.placement_email === company.email) && m.payment_status === 'Awaiting Payment');
    if (mIdx !== -1) {
      matches[mIdx].payment_status = `Pending Verification (${txnRef})`;
      saveMatches(matches);
      logAdminActivity('Payment', `"${company.name}" paid R${total} for Match ${matches[mIdx].id} (${txnRef}). Ready to unlock!`, { actionType: 'approveMatch', targetId: matches[mIdx].id });
    }
    showToast(`Paid R${total.toLocaleString()} for ${count} learner(s)! Admin will verify and unlock partner details.`);
  }
  e.target.reset();
  togglePaymentFields();
  renderPaymentsPage(companies[idx]);
}

// COMPANY DASHBOARD
function renderCompanyDashboard(company) {
  const nameEl = document.getElementById('dashboard-company-name');
  if (nameEl) nameEl.textContent = company.name;
  const statusEl = document.getElementById('dashboard-status');
  if (statusEl) statusEl.textContent = company.payment_status;
  const myMatches = getMatches().filter(m => m.host_email === company.email || m.placement_email === company.email);
  const matchBox = document.getElementById('my-matches');
  if (matchBox) {
    if (!myMatches.length) matchBox.innerHTML = '<p class="muted">No matches yet. Add slots and wait for auto-match.</p>';
    else matchBox.innerHTML = myMatches.map(m => {
      const isHost = m.host_email === company.email;
      const partnerName = isHost ? m.placement_name : m.host_name;
      const partnerBuilding = isHost ? m.placement_building : m.host_building;
      return `<div class="match-card"><strong>${m.id}</strong> — ${m.field}<br>${m.unlocked ? `Partner: <strong>${partnerName}</strong><br>Location: ${partnerBuilding}<br><span style="color:#5eead4;">✓ Unlocked</span>` : `Partner: <strong>🔒 LOCKED — Pay R${m.fee_due} to unlock</strong><br>Status: ${m.payment_status}`}</div>`;
    }).join('');
  }
  const slotsBox = document.getElementById('my-slots');
  if (slotsBox) {
    const mySlots = getSlots().filter(s => s.company_email === company.email);
    slotsBox.innerHTML = mySlots.length ? mySlots.map(s => `<div>${s.title} — ${s.remaining}/${s.count} open</div>`).join('') : '<p class="muted">No slots yet.</p>';
  }
}

// =========================================================
// ADMIN DASHBOARD - SINGLE FUNCTION - FIXED
// =========================================================
function renderAdminDashboard() {
  // --- STATS + MONEY ---
  const companies = getCompanies();
  const matches = getMatches();
  const slots = getSlots();
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.ADMIN_LOGS) || '[]');

  let totalRevenue = 0;
  let membershipRevenue = 0;
  let matchRevenue = 0;
  const paymentsRows = [];

  companies.forEach(c => {
    if (c.payment_ref && c.payment_ref !== 'None' && c.payment_status !== 'Unpaid') {
      const m = c.payment_ref.match(/R([\d,]+)/);
      const amt = m ? parseInt(m[1].replace(/,/g,''), 10) : 0;
      totalRevenue += amt;
      if (amt > 200) matchRevenue += amt;
      else membershipRevenue += amt;
      paymentsRows.push({ name: c.name, type: c.type, ref: c.payment_ref, amount: amt, status: c.payment_status, learners: c.learners_placed || 0 });
    }
  });

  const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  set('stat-total-revenue', 'R' + totalRevenue.toLocaleString());
  set('stat-revenue-breakdown', `R${membershipRevenue.toLocaleString()} memberships + R${matchRevenue.toLocaleString()} matches`);
  set('stat-total-companies', companies.length);
  set('stat-companies-breakdown', `${companies.filter(c=>c.type==='Host').length} Host • ${companies.filter(c=>c.type==='Placement').length} Placement`);
  set('stat-pending', companies.filter(c=>!c.is_active).length + matches.filter(m=>!m.unlocked).length);
  set('stat-matches', matches.length);
  set('stat-matches-breakdown', `${matches.filter(m=>m.unlocked).length} Unlocked • ${matches.filter(m=>!m.unlocked).length} Locked`);
  set('stat-slots', slots.length);
  set('stat-slots-breakdown', `${slots.filter(s=>s.remaining>0).length} Open • ${slots.filter(s=>s.remaining===0).length} Matched`);

  const payBody = document.getElementById('admin-payments-table');
  if (payBody) {
    payBody.innerHTML = paymentsRows.length === 0
      ? `<tr><td colspan="6" style="text-align:center;color:#94a3b8;">No payments yet.</td></tr>`
      : paymentsRows.map(p => `<tr><td><strong>${p.name}</strong></td><td>${p.type}</td><td>${p.ref}</td><td><strong>R${p.amount.toLocaleString()}</strong></td><td><span class="status-badge ${p.status==='Paid'?'status-paid':'status-pending'}">${p.status}</span></td><td>${p.learners}</td></tr>`).join('');
    set('ledger-total', 'R' + totalRevenue.toLocaleString());
    set('ledger-count', paymentsRows.length + ' payments');
  }

  // --- LIVE ACTIVITY ---
  const alertContainer = document.getElementById('admin-live-alerts');
  if (alertContainer) {
    const unreadCount = logs.filter(l => !l.read).length;
    alertContainer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
        <h3>🔔 All Platform Activities &amp; Quick Approvals (${unreadCount} New)</h3>
        ${logs.length ? `<button class="btn-ghost" style="padding:6px 14px;font-size:0.85rem;" onclick="markAllAdminLogsRead()">Mark All Read</button>` : ''}
      </div>
      ${logs.length === 0 ? `<p class="muted" style="margin:0;">No activity logs yet.</p>` : `<ul class="feature-list" style="max-height:280px;overflow-y:auto;">
        ${logs.map(l => {
          let btn = '';
          if (l.action && l.action.actionType === 'approveCompany') {
            const tc = companies.find(c => c.id === l.action.targetId);
            if (tc && !tc.is_active) btn = `<button class="btn-primary" style="padding:6px 14px;font-size:0.82rem;" onclick="verifyAndActivateCompany('${tc.id}')">Approve &amp; Activate</button>`;
            else if (tc) btn = `<span style="color:#5eead4;font-size:0.85rem;font-weight:700;">✓ Approved</span>`;
          } else if (l.action && l.action.actionType === 'approveMatch') {
            const tm = matches.find(m => m.id === l.action.targetId);
            if (tm && !tm.unlocked) btn = `<button class="btn-primary" style="padding:6px 14px;font-size:0.82rem;" onclick="verifyAndUnlockMatch('${tm.id}')">Approve &amp; Unlock</button>`;
            else if (tm) btn = `<span style="color:#5eead4;font-size:0.85rem;font-weight:700;">✓ Unlocked</span>`;
          }
          return `<li style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;border-radius:12px;background:${l.read ? 'rgba(255,255,255,0.04)' : 'rgba(232,122,70,0.16)'};border:1px solid ${l.read ? 'rgba(255,255,255,0.1)' : 'rgba(232,122,70,0.45)'};"><div style="display:flex;gap:12px;"><span class="status-badge ${l.category === 'Payment' ? 'status-paid' : 'status-pending'}">${l.category}</span><div><strong>${l.message}</strong><div style="font-size:0.8rem;color:#94a3b8;margin-top:3px;">${l.time}</div></div></div><div>${btn}</div></li>`;
        }).join('')}
      </ul>`}
    `;
  }

  // --- COMPANIES TABLE ---
  const compBody = document.getElementById('admin-company-table');
  if (compBody) {
    compBody.innerHTML = companies.map(c => {
      const badgeClass = c.payment_status === 'Paid' ? 'status-paid' : (c.payment_status === 'Pending Verification' ? 'status-pending' : 'status-unpaid');
      const actionBtn = c.is_active ? `<span style="color:#5eead4;font-weight:700;">✓ Approved</span>` : `<button class="btn-primary" style="padding:8px 16px;font-size:0.85rem;" onclick="verifyAndActivateCompany('${c.id}')">Approve &amp; Activate</button>`;
      return `<tr><td><strong>${c.name}</strong></td><td>${c.type}</td><td>${c.location || 'N/A'}<br><small style="color:#94a3b8;">${c.province}</small></td><td>${c.email}<br><small style="color:#94a3b8;">Ref: ${c.payment_ref || 'None'}</small></td><td><span class="status-badge ${badgeClass}">${c.payment_status}</span></td><td>${c.is_active ? 'Active' : 'Locked (Unpaid)'}</td><td>${actionBtn}</td></tr>`;
    }).join('');
  }

  // --- SLOTS TABLE ---
  const slotsBody = document.getElementById('admin-slots-table');
  if (slotsBody) {
    slotsBody.innerHTML = slots.map(s => `<tr><td><strong>${s.company_name}</strong></td><td><span class="role-pill ${s.type === 'Host' ? 'host' : 'placement'}">${s.type}</span></td><td>${s.title}</td><td>${s.building}<br><small style="color:#94a3b8;">${s.province}</small></td><td><strong>${s.remaining}</strong> / ${s.count} open</td><td>${s.type === 'Placement' ? (s.topup || 'No Top-Up') : '—'}</td><td><span class="status-badge ${s.remaining === 0 ? 'status-paid' : 'status-pending'}">${s.remaining === 0 ? 'Fully Matched' : 'Open'}</span></td></tr>`).join('');
  }

  // --- MATCHES TABLE ---
  const matchBody = document.getElementById('admin-matches-table');
  if (matchBody) {
    matchBody.innerHTML = matches.length === 0 ? `<tr><td colspan="7" style="text-align:center;color:#94a3b8;">No automated matches yet.</td></tr>` : matches.map(m => {
      const unlockBtn = m.unlocked ? `<span style="color:#5eead4;font-weight:700;">✓ Paid &amp; Unlocked</span>` : `<button class="btn-primary" style="padding:8px 16px;font-size:0.85rem;" onclick="verifyAndUnlockMatch('${m.id}')">Approve &amp; Unlock</button>`;
      return `<tr><td><strong>${m.id}</strong></td><td>${m.host_name}<br><small style="color:#94a3b8;">${m.host_building}</small></td><td>${m.placement_name}<br><small style="color:#94a3b8;">${m.placement_building}</small></td><td>${m.field}</td><td><strong>${m.learners_matched}</strong></td><td><strong>R${m.fee_due.toLocaleString()}</strong></td><td>${m.payment_status}<br><div style="margin-top:6px;">${unlockBtn}</div></td></tr>`;
    }).join('');
  }
}

// Admin badge on nav
document.addEventListener('DOMContentLoaded', () => {
  const unread = getUnreadAdminCount();
  if (unread > 0) {
    document.querySelectorAll('a[href="admin-login.html"], a[href="admin-dashboard.html"]').forEach(link => {
      link.innerHTML = `Admin Portal <span style="background:#e87a46;color:#fff;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:800;margin-left:4px;">${unread}</span>`;
    });
  }
});