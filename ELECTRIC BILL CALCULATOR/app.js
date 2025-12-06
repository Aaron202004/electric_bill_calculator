// app.js
// Usage: include <script type="module" src="app.js"></script> on each page
// Supabase client initialization uses placeholders — replace with your keys:
const SUPABASE_URL = "https://jdkfmksnjkqdhelhsjfn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_sPzrcLGn7SrsJtoaf9c86g_Pnlncujm";

// We'll initialize the Supabase client via dynamic import so we can catch
// module-evaluation errors and provide a "ready" promise the rest of the
// helpers can await. This avoids uncaught exceptions during static module
// evaluation (some CDN ESM builds may throw earlier).
export let supabase = null;
let _supabaseResolve, _supabaseReject;
export const supabaseReady = new Promise((resolve, reject) => { _supabaseResolve = resolve; _supabaseReject = reject; });

async function initSupabase() {
  try {
    const storage = (typeof localStorage !== 'undefined') ? localStorage : undefined;
    const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm');
    const { createClient } = mod;
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage } });
    window.supabase = supabase;
    console.debug('Supabase client created (dynamic import):', supabase);
    console.debug('supabase.auth ===', supabase?.auth);
    _supabaseResolve(supabase);
  } catch (err) {
    console.error('Supabase dynamic import / createClient failed:', err);
    // Try UMD fallback: load the UMD script and create the client from the global
    try {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/dist/umd/supabase.min.js';
        s.async = true;
        s.onload = res;
        s.onerror = (e) => rej(new Error('Failed to load UMD script'));
        document.head.appendChild(s);
      });
      // The UMD build exposes a `supabase` global with createClient
      const globalLib = window.supabase || window.supabaseJs || window.Supabase;
      if (globalLib && typeof globalLib.createClient === 'function') {
        const storage2 = (typeof localStorage !== 'undefined') ? localStorage : undefined;
        supabase = globalLib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage: storage2 } });
        window.supabase = supabase;
        console.debug('Supabase client created (UMD fallback):', supabase);
        console.debug('supabase.auth ===', supabase?.auth);
        _supabaseResolve(supabase);
        return;
      }
      throw new Error('UMD global not found or missing createClient');
    } catch (err2) {
      console.error('Supabase UMD fallback failed:', err2);
      _supabaseReject(err2);
    }
  }
}

// start initialization immediately (non-blocking)
initSupabase();

// Helper that other functions call to ensure the client is ready
async function ensureSupabase() {
  if (supabase) return supabase;
  return await supabaseReady;
}

// Expose handy globals for debugging in the browser console
try {
  window.supabaseReady = supabaseReady;
  window.ensureSupabase = ensureSupabase;
} catch (e) {
  // ignore in restricted environments
}

// Helper: navigate with small delay
const redirect = (url) => { window.location.href = url; };

// ---------------------- Debug Logger (UI + Console) ----------------------
const DEBUG_MODE = true;
export const debugLog = (action, data = {}) => {
  const timestamp = new Date().toLocaleTimeString();
  const msg = `[${timestamp}] ${action}`;
  console.log(msg, data);
  addDebugEntry(action, data);
};

const addDebugEntry = (action, data) => {
  if (!DEBUG_MODE) return;
  const debugPanel = document.getElementById('debugPanel');
  if (!debugPanel) return;
  const logList = debugPanel.querySelector('#debugLogs');
  if (!logList) return;
  const entry = document.createElement('div');
  entry.style.cssText = 'padding:6px;margin:2px 0;background:rgba(0,230,255,0.05);border-left:2px solid var(--accent-cyan);font-size:11px;word-break:break-word';
  const dataStr = typeof data === 'object' ? JSON.stringify(data).slice(0, 150) : String(data).slice(0, 150);
  entry.textContent = `${action}${dataStr ? ' — ' + dataStr : ''}`;
  logList.prepend(entry);
  if (logList.children.length > 50) logList.removeChild(logList.lastChild);
};

window.debugLog = debugLog;

// ---------------------- Auth helpers ----------------------
export async function signUp(email, password) {
  await ensureSupabase();
  debugLog('AUTH: signUp', { email });
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) debugLog('AUTH: signUp ERROR', { error: error.message });
  else debugLog('AUTH: signUp SUCCESS', { user: data?.user?.id || 'N/A' });
  return { data, error };
}

export async function signIn(email, password) {
  await ensureSupabase();
  debugLog('AUTH: signIn', { email });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) debugLog('AUTH: signIn ERROR', { error: error.message });
  else debugLog('AUTH: signIn SUCCESS', { user: data?.user?.id || 'N/A' });
  return { data, error };
}

export async function signOut() {
  await ensureSupabase();
  debugLog('AUTH: signOut');
  const { error } = await supabase.auth.signOut();
  if (error) debugLog('AUTH: signOut ERROR', { error: error.message });
  else debugLog('AUTH: signOut SUCCESS');
  return { error };
}

export async function getCurrentUser() {
  await ensureSupabase();
  // Try getUser(); if not available, try getSession fallback
  try {
    const { data } = await supabase.auth.getUser();
    if (data?.user) return data.user;
  } catch (err) {
    // ignore and try session
  }
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData?.session?.user) return sessionData.session.user;
  } catch (err) {
    // ignore
  }
  return null;
}

// ---------------------- Database helpers ----------------------
export async function saveBillingRecord(record) {
  await ensureSupabase();
  debugLog('DB: saveBillingRecord START', { month: record.month, total: record.total_bill });
  const user = await getCurrentUser();
  if (!user) {
    debugLog('DB: saveBillingRecord ERROR', { error: 'Not authenticated' });
    throw new Error('Not authenticated');
  }

  const payload = {
    user_id: user.id,
    month: record.month,
    kwh_usage: record.kwh_usage,
    kwh_rate: record.kwh_rate,
    total_bill: record.total_bill
  };

  const { data, error } = await supabase
    .from('billing_history')
    .insert([payload]);

  if (error) debugLog('DB: saveBillingRecord ERROR', { error: error.message });
  else debugLog('DB: saveBillingRecord SUCCESS', { rows: data?.length || 0 });
  return { data, error };
}

export async function fetchBillingHistory() {
  await ensureSupabase();
  debugLog('DB: fetchBillingHistory START');
  const user = await getCurrentUser();
  if (!user) {
    debugLog('DB: fetchBillingHistory ERROR', { error: 'Not authenticated' });
    throw new Error('Not authenticated');
  }

  const { data, error } = await supabase
    .from('billing_history')
    .select('id, month, kwh_usage, kwh_rate, total_bill, calculated_at')
    .eq('user_id', user.id)
    .order('calculated_at', { ascending: false });

  if (error) debugLog('DB: fetchBillingHistory ERROR', { error: error.message });
  else debugLog('DB: fetchBillingHistory SUCCESS', { rows: data?.length || 0 });
  return { data, error };
}

// ---------------------- Page helpers & guards ----------------------
async function requireAuthOrRedirect() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/index.html');
    return null;
  }
  return user;
}

// Inject debug panel into page
const injectDebugPanel = () => {
  if (document.getElementById('debugPanel')) return; // already there
  const panel = document.createElement('div');
  panel.id = 'debugPanel';
  panel.style.cssText = `
    position: fixed;
    bottom: 10px;
    right: 10px;
    width: 320px;
    max-height: 300px;
    background: linear-gradient(180deg, rgba(0,0,0,0.9), rgba(11,11,15,0.95));
    border: 1px solid rgba(0,230,255,0.2);
    border-radius: 8px;
    padding: 10px;
    font-family: 'Roboto Mono', monospace;
    font-size: 11px;
    color: #00e6ff;
    overflow-y: auto;
    z-index: 99999;
    box-shadow: 0 0 20px rgba(0,230,255,0.1);
  `;
  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;margin-bottom:6px;border-bottom:1px solid rgba(0,230,255,0.1);padding-bottom:6px">
      <strong>🐛 Debug Logs</strong>
      <a href="#" onclick="document.getElementById('debugPanel').style.display='none'; return false" style="color:var(--accent-pink);cursor:pointer">[×]</a>
    </div>
    <div id="debugLogs" style="max-height:260px;overflow-y:auto"></div>
  `;
  document.body.appendChild(panel);
  debugLog('DEBUG: Panel initialized');
};

// Run page-specific initializers based on <body data-page="...">
document.addEventListener('DOMContentLoaded', () => {
  if (DEBUG_MODE) injectDebugPanel();
  const page = document.body?.dataset?.page || '';
  debugLog('PAGE: DOMContentLoaded', { page });
  if (page === 'login') initLoginPage();
  if (page === 'signup') initSignupPage();
  if (page === 'dashboard') initDashboardPage();
  if (page === 'calculator') initCalculatorPage();
  if (page === 'history') initHistoryPage();
  if (page === 'profile') initProfilePage();
  // Common: attach logout link if present
  const logoutBtn = document.getElementById('logoutBtn');
  const logoutBtn2 = document.getElementById('logoutBtn2');
  const attachLogout = (el) => {
    if (!el) return;
    el.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        await signOut();
      } catch (err) {
        console.error('Sign out error', err);
      }
      redirect('/index.html');
    });
  };
  attachLogout(logoutBtn);
  attachLogout(logoutBtn2);
});

// ---------------------- Login Page ----------------------
async function initLoginPage() {
  debugLog('PAGE: initLoginPage');
  // If already signed in, go to dashboard
  try {
    const existing = await getCurrentUser();
    if (existing) {
      debugLog('PAGE: User already signed in, redirecting to dashboard');
      redirect('/dashboard.html');
      return;
    }
  } catch (err) {
    debugLog('PAGE: initLoginPage pre-check error', { error: err.message });
  }

  const form = document.getElementById('loginForm');
  if (!form) {
    debugLog('PAGE: loginForm not found');
    return;
  }
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = form.querySelector('#email').value.trim();
    const password = form.querySelector('#password').value;
    const status = document.getElementById('status');
    status.textContent = 'Signing in...';
    debugLog('PAGE: loginForm submit', { email });
    const { data, error } = await signIn(email, password);
    if (error) {
      status.textContent = error.message;
      return;
    }
    status.textContent = 'Signed in — redirecting...';
    redirect('/dashboard.html');
  });
}

// ---------------------- Signup Page ----------------------
async function initSignupPage() {
  debugLog('PAGE: initSignupPage');
  // If already signed in, go to dashboard
  try {
    const existing = await getCurrentUser();
    if (existing) {
      debugLog('PAGE: User already signed in, redirecting to dashboard');
      redirect('/dashboard.html');
      return;
    }
  } catch (err) {
    debugLog('PAGE: initSignupPage pre-check error', { error: err.message });
  }

  const form = document.getElementById('signupForm');
  if (!form) {
    debugLog('PAGE: signupForm not found');
    return;
  }
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = form.querySelector('#email').value.trim();
    const password = form.querySelector('#password').value;
    const status = document.getElementById('status');
    status.textContent = 'Creating account...';
    debugLog('PAGE: signupForm submit', { email });
    const { data, error } = await signUp(email, password);
    if (error) {
      status.textContent = error.message;
      return;
    }
    // If Supabase returned an authenticated session or user, redirect.
    if (data?.user || data?.session) {
      status.textContent = 'Account created — signed in. Redirecting...';
      debugLog('PAGE: User auto-signed in after signup, redirecting');
      redirect('/dashboard.html');
      return;
    }
    // Otherwise, user likely needs to confirm email first.
    status.textContent = 'Account created — check your email to confirm before signing in.';
    debugLog('PAGE: Signup completed, email confirmation required');
  });
}

// ---------------------- Dashboard ----------------------
function initDashboardPage() {
  debugLog('PAGE: initDashboardPage');
  requireAuthOrRedirect().then(user => {
    if (!user) return;
    debugLog('PAGE: Dashboard user authenticated', { user: user.id });
    const meter = document.getElementById('liveMeter');
    if (!meter) return;
    // Simulate a live meter: increment small random value 0.00 - 1.00 and reset occasionally
    let value = 0;
    function tick() {
      // increment by 0.00 - 0.05
      const delta = Math.random() * 0.05;
      value += delta;
      if (value > 1.0 || Math.random() < 0.005) value = Math.random() * 0.2; // reset occasionally
      meter.textContent = value.toFixed(2) + ' kWh/s';
      // pulse effect class
      meter.classList.add('pulse');
      setTimeout(() => meter.classList.remove('pulse'), 300);
    }
    tick();
    setInterval(tick, 900);
  });
}

// ---------------------- Calculator ----------------------
function initCalculatorPage() {
  debugLog('PAGE: initCalculatorPage');
  requireAuthOrRedirect().then(user => {
    if (!user) return;
    debugLog('PAGE: Calculator user authenticated', { user: user.id });
    const form = document.getElementById('calcForm');
    const totalEl = document.getElementById('totalResult');
    const autoStatus = document.getElementById('autoSaveStatus');

    function performCalculation() {
      const kwhUsage = parseFloat(document.getElementById('kwhUsage').value) || 0;
      const kwhRate = parseFloat(document.getElementById('kwhRate').value) || 0;
      const month = document.getElementById('monthSelect').value || '';
      const total = kwhUsage * kwhRate;
      debugLog('PAGE: performCalculation', { month, kwhUsage, kwhRate, total });
      totalEl.textContent = total.toFixed(2);
      // Auto-save immediately
      autoStatus.textContent = 'Saving...';
      saveBillingRecord({
        month,
        kwh_usage: kwhUsage,
        kwh_rate: kwhRate,
        total_bill: total
      }).then(({ data, error }) => {
        if (error) {
          autoStatus.textContent = 'Save failed: ' + error.message;
          debugLog('PAGE: performCalculation SAVE FAILED', { error: error.message });
          return;
        }
        autoStatus.textContent = 'Saved ✓';
        debugLog('PAGE: performCalculation SAVED');
        setTimeout(()=> autoStatus.textContent = '', 2000);
      }).catch(err => {
        autoStatus.textContent = 'Save failed.';
        debugLog('PAGE: performCalculation EXCEPTION', { error: err.message });
      });
    }

    // Attach to calculate button
    const calcBtn = document.getElementById('calculateBtn');
    if (calcBtn) {
      calcBtn.addEventListener('click', (e) => {
        e.preventDefault();
        performCalculation();
      });
    }

    // Also support Enter key on form
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        performCalculation();
      });
    }
  });
}

// ---------------------- History ----------------------
function initHistoryPage() {
  debugLog('PAGE: initHistoryPage');
  requireAuthOrRedirect().then(async (user) => {
    if (!user) return;
    debugLog('PAGE: History user authenticated', { user: user.id });
    const tableBody = document.getElementById('historyBody');
    const status = document.getElementById('historyStatus');
    status.textContent = 'Loading...';
    const { data, error } = await fetchBillingHistory();
    if (error) {
      status.textContent = 'Failed to load: ' + error.message;
      debugLog('PAGE: History LOAD FAILED', { error: error.message });
      return;
    }
    status.textContent = '';
    if (!data || data.length === 0) {
      debugLog('PAGE: History — no records found');
      tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;opacity:.7">No records found</td></tr>';
      return;
    }
    debugLog('PAGE: History LOADED', { records: data.length });
    tableBody.innerHTML = data.map(row => {
      const when = new Date(row.calculated_at).toLocaleString();
      return `
        <tr>
          <td>${escapeHtml(row.month)}</td>
          <td>${Number(row.kwh_usage).toFixed(2)}</td>
          <td>${Number(row.kwh_rate).toFixed(2)}</td>
          <td>${Number(row.total_bill).toFixed(2)}</td>
        </tr>
      `;
    }).join('');
  });
}

// ---------------------- Profile ----------------------
async function initProfilePage() {
  debugLog('PAGE: initProfilePage');
  const user = await requireAuthOrRedirect();
  if (!user) return;
  debugLog('PAGE: Profile user authenticated', { user: user.id });
  const uidEl = document.getElementById('userId');
  const emailEl = document.getElementById('userEmail');
  const lastSignInEl = document.getElementById('lastSignIn');
  const createdAtEl = document.getElementById('createdAt');

  const userData = await getCurrentUser();
  uidEl.textContent = userData.id || 'N/A';
  emailEl.textContent = userData.email || 'N/A';
  lastSignInEl.textContent = userData?.last_sign_in_at ? new Date(userData.last_sign_in_at).toLocaleString() : 'N/A';
  createdAtEl.textContent = userData?.created_at ? new Date(userData.created_at).toLocaleString() : 'N/A';
  debugLog('PAGE: Profile data loaded', { email: userData.email });
}

// ---------------------- Utilities ----------------------
function escapeHtml(s = '') {
  return String(s)
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'", '&#39;');
}
