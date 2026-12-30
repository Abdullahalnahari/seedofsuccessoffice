function getAppDownloadUrl() {
  return (typeof STATE !== "undefined" && STATE.settings && STATE.settings.app_download_url)
    ? STATE.settings.app_download_url
    : "https://github.com/Abdullahalnahari/daftar-app/releases/latest";
}

function appendAppLink(msg) {
  const url = getAppDownloadUrl();
  const text = String(msg || "");
  if (text.includes(url)) return text;
  return `${text}\n\n📲 تحميل تطبيق دفتري:\n${url}`;
}

let STATE = {
  settings: { shop_name: "دفتري", currency: "ر.ي" },
  parties: [],
  products: [],
  currencies: [],
  authUser: null,
  authEnabled: false,
  partyFilter: { type: "all", balance: "all" },
  invFilter: { type: "all", status: "all" },
  txFilter: "all",
};
window.STATE = STATE;

const TITLES = {
  dashboard: "الرئيسية",
  parties: "العملاء والموردين",
  invoices: "الفواتير",
  transactions: "التحصيل والسندات",
  cashbox: "الصندوق والمصروفات",
  reports: "التقارير والتحصيل",
  products: "الأصناف والمخزون",
  settings: "الإعدادات والنسخ",
};

const TX_LABELS = {
  debit: "قيد مدين (عليه)",
  credit: "قيد دائن (له)",
  collection: "سند قبض (تحصيل)",
  payment: "سند صرف (سداد)",
  sale_invoice: "فاتورة بيع",
  purchase_invoice: "فاتورة شراء",
};

const METHOD_LABELS = {
  cash: "نقداً (كاش)",
  transfer: "حوالة / بنك",
  other: "أخرى",
};

function fmt(n) {
  const num = Number(n || 0);
  return num.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function money(n) {
  return `${fmt(n)} ${STATE.settings.currency || "ر.ي"}`;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function todayISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function getDefaultCountryCode() {
  try {
    return (localStorage.getItem("daftar_country_code") || (window.STATE && STATE.settings && STATE.settings.country_code) || "967").replace(/\D/g, "") || "967";
  } catch (e) { return "967"; }
}
function saveCountryCode(code) {
  const c = String(code || "967").replace(/\D/g, "") || "967";
  localStorage.setItem("daftar_country_code", c);
  if (window.STATE && STATE.settings) STATE.settings.country_code = c;
  try { api("/api/settings", { method: "PUT", body: JSON.stringify({ country_code: c }) }); } catch (e) {}
  const a = document.getElementById("prefCountryCode"); if (a) a.value = c;
  const b = document.getElementById("qsCountryCode"); if (b) b.value = c;
  toast("🌍 تم ضبط مفتاح الدولة الافتراضي على: +" + c);
}
window.saveCountryCode = saveCountryCode;

function normalizeWaPhone(phone) {
  const arabicMap = { "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9","۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9" };
  let d = String(phone || "").replace(/[٠-٩۰-۹]/g, (c) => arabicMap[c] || c).replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  const cc = getDefaultCountryCode();
  const knownCodes = ["967","966","971","968","974","965","973","962","964","249","20"];
  if (knownCodes.some((k) => d.startsWith(k) && d.length >= k.length + 7)) return d;
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length >= 7 && d.length <= 10) return cc + d;
  return d;
}

function buildWaUrl(phone, text) {
  const digits = normalizeWaPhone(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(appendAppLink(text))}`;
}

function buildSmsUrl(phone, text) {
  const digits = normalizeWaPhone(phone);
  return `sms:${digits ? "+" + digits : ""}?body=${encodeURIComponent(appendAppLink(text))}`;
}

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "حدث خطأ غير متوقع");
  return data;
}


function printOnlyModal(modalId) {
  if (typeof window.nativePrintElement === "function" && window.DaftarNativeBridge) {
    const modal = document.getElementById(modalId);
    if (modal) {
      const title = (modal.querySelector(".modal-header h3") || {}).textContent || "دفتري";
      const body = modal.querySelector(".modal-body") || modal;
      const thermal = document.body.classList.contains("print-thermal");
      window.nativePrintElement(body, title, thermal);
      return;
    }
  }
  document.querySelectorAll(".modal-backdrop").forEach((m) => {
    if (m.id !== modalId) {
      m.dataset.wasOpen = m.classList.contains("open") ? "1" : "0";
      m.classList.remove("open");
    }
  });
  document.body.classList.add("printing-modal");
  setTimeout(() => {
    window.print();
    setTimeout(() => {
      document.body.classList.remove("printing-modal");
      document.querySelectorAll(".modal-backdrop").forEach((m) => {
        if (m.dataset.wasOpen === "1") {
          m.classList.add("open");
          delete m.dataset.wasOpen;
        }
      });
    }, 300);
  }, 50);
}


function printActiveModal() {
  const active = document.querySelector(".modal-backdrop.open");
  if (active) return printOnlyModal(active.id);
  window.print();
}


function buildDocHeader(subtitle = "") {
  if (window.DaftarPrintEngine && !document.body.classList.contains("print-thermal")) {
    return subtitle ? `<div class="dpe-sub-badge" style="text-align:center;font-weight:900;font-size:14px;color:#15471c;margin:4px 0 8px;">${esc(subtitle)}</div>` : "";
  }
  const s = STATE.settings || {};
  const shop = s.shop_name || "جلاكسي تك | GALAXY -TEK";
  const owner = s.owner_name && s.owner_name !== shop ? `المالك: ${esc(s.owner_name)}` : "";
  const phone = s.phone || s.owner_phone || "783303489";
  const address = s.address || "";
  return `
    <div class="doc-header">
      <div class="doc-header-info">
        <div class="doc-header-name">${esc(shop)}</div>
        ${subtitle ? `<div style="margin-top:4px;"><span class="badge badge-neutral">${esc(subtitle)}</span></div>` : ""}
        <div class="doc-header-meta">
          ${owner ? `${owner}<br>` : ""}
          📞 <span dir="ltr">${esc(phone)}</span>
          ${address ? ` &nbsp;|&nbsp; 📍 ${esc(address)}` : ""}
          ${(() => {
            const u = (window.STATE && STATE.authUser) || null;
            if (!u) return "";
            const rMap = { admin: "مدير", cashier: "كاشير", accountant: "محاسب", collector: "محصّل ميداني" };
            const nm = u.display_name || u.username || "مستخدم";
            const rl = rMap[String(u.role || "").toLowerCase()] || u.role || "";
            return `<br>👤 ${esc(nm)}${rl ? ` (${esc(rl)})` : ""}`;
          })()}
        </div>
      </div>
      <img src="${(STATE.settings && STATE.settings.shop_logo && currentLicenseInfo && currentLicenseInfo.status === 'active') ? STATE.settings.shop_logo : (window.__DAFTAR_LOGO_DATA_URI__ || './logo.jpg')}" alt="${esc(shop)}" class="doc-header-logo" onerror="this.style.display='none'" />
    </div>
  `;
}

function openModal(id) { document.getElementById(id).classList.add("open"); }
function closeModal(id) { document.getElementById(id).classList.remove("open"); }


/* ======= Phase 1: Auth, Multi-Currency & Audit Log ======= */
window.__DAFTAR_SESSION_LOGGED_IN__ = false;

async function checkAuthAndBoot() {
  const res = await fetch("/api/auth/status").then((r) => r.json());
  STATE.authEnabled = true;
  document.getElementById("loginShopTitle").textContent = res.shop_name || "مركز بذرة نجاح للإستشارات والخدمات الزراعية";
  const hint = document.getElementById("loginFirstRunHint");
  if (hint) hint.style.display = res.has_default_admin_hint ? "block" : "none";

  // Mandatory standalone login immediately after Splash Screen on every cold launch
  if (!window.__DAFTAR_SESSION_LOGGED_IN__) {
    STATE.authUser = null;
    const loBtn = document.getElementById("logoutBtn");
    if (loBtn) loBtn.style.display = "none";
    const cancelBtn = document.getElementById("loginCancelBtn");
    if (cancelBtn) cancelBtn.style.display = "none";
    const errBox = document.getElementById("loginErrorBox");
    if (errBox) errBox.style.display = "none";
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem("bithra_saved_login") || "null"); } catch (e) { saved = null; }
    const userEl = document.getElementById("loginUser");
    if (userEl) userEl.value = (saved && saved.u) ? saved.u : "admin";
    const pinEl = document.getElementById("loginPin");
    if (pinEl) pinEl.value = (saved && saved.p) ? saved.p : "";
    const remChk = document.getElementById("loginRememberChk");
    if (remChk) remChk.checked = true;
    const ov = document.getElementById("loginOverlay");
    if (ov) ov.style.display = "flex";
    try {
      if (typeof populateLoginUserPicker === "function") populateLoginUserPicker();
      setTimeout(() => {
        const sel = document.getElementById("loginUserSelect");
        if (sel && sel.options.length > 1) {
          for (let i = 0; i < sel.options.length; i++) {
            const ovVal = sel.options[i].value || "";
            const txt = sel.options[i].textContent || "";
            if (ovVal === (saved?.u || "admin") || txt.includes("المدير العام")) {
              sel.selectedIndex = i;
              break;
            }
          }
        }
        if (saved && saved.u && userEl) userEl.value = saved.u;
        if (saved && saved.p && pinEl) pinEl.value = saved.p;
      }, 300);
    } catch (e) {}
    return false;
  }

  STATE.authUser = res.user || null;
  const loBtn = document.getElementById("logoutBtn");
  if (loBtn) loBtn.style.display = STATE.authUser ? "grid" : "none";
  document.getElementById("loginOverlay").style.display = "none";
  return true;
}

async function doLogin() {
  try {
    const res = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username: document.getElementById("loginUser").value.trim(),
        pin: document.getElementById("loginPin").value.trim(),
      }),
    });
    STATE.authUser = res.user;
    try {
      const rem = document.getElementById("loginRememberChk");
      const uVal = document.getElementById("loginUser").value.trim();
      const pVal = document.getElementById("loginPin").value.trim();
      if (!rem || rem.checked) localStorage.setItem("bithra_saved_login", JSON.stringify({ u: uVal, p: pVal }));
      else localStorage.removeItem("bithra_saved_login");
    } catch (e) {}
    document.getElementById("loginPin").value = "";
    document.getElementById("loginOverlay").style.display = "none";
    document.getElementById("logoutBtn").style.display = "grid";
    toast(`مرحباً ${res.user.display_name}`);
    await loadCurrencies();
    await loadSettings();
    await loadDashboard();
    await updateActiveUserBanner();
    try { await runDailyAutoCloseEngine(true); await ensureAutoShiftStarted(res.user); } catch (e) {}
    try {
      const shRes = await api("/api/shifts/current");
      if (!shRes.shift) {
        toast("يرجى جرد الصندوق وفتح فترة دوام جديدة قبل بدء العمل");
        setTimeout(() => openCashierShiftModal(), 250);
      }
    } catch (e) {}
  } catch (e) { toast(e.message); }
}

async function doLogout() {
  try { await api("/api/auth/logout", { method: "POST" }); } catch (e) {}
  window.__DAFTAR_SESSION_LOGGED_IN__ = false;
  STATE.authUser = null;
  const cancelBtn = document.getElementById("loginCancelBtn");
  if (cancelBtn) cancelBtn.style.display = "none";
  const pinEl = document.getElementById("loginPin");
  if (pinEl) pinEl.value = "";
  const errBox = document.getElementById("loginErrorBox");
  if (errBox) errBox.style.display = "none";
  try { if (typeof populateLoginUserPicker === "function") populateLoginUserPicker(); } catch (e) {}
  document.getElementById("loginOverlay").style.display = "flex";
  document.getElementById("logoutBtn").style.display = "none";
}

async function loadCurrencies() {
  try {
    const data = await api("/api/currencies");
    STATE.currencies = data.currencies || [];
    fillCurrencySelects();
    renderCurrenciesTable();
  } catch (e) {}
}

function currSymbolById(cid) {
  const c = STATE.currencies.find((x) => Number(x.id) === Number(cid));
  return c ? c.symbol : (STATE.settings.currency || "ر.ي");
}

function fillCurrencySelects() {
  const opts = STATE.currencies.map((c) =>
    `<option value="${c.id}">${esc(c.name)} (${esc(c.symbol)})</option>`
  ).join("");
  ["pOpenCurr", "txCurr", "invCurr", "expCurr"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });
}

function renderCurrenciesTable() {
  const el = document.getElementById("currenciesTable");
  if (!el) return;
  el.innerHTML = `
    <table>
      <thead><tr><th>العملة</th><th>الرمز</th><th>سعر الصرف (مقابل الأساسي)</th><th>حفظ</th></tr></thead>
      <tbody>
        ${STATE.currencies.map((c) => `
          <tr>
            <td><strong>${esc(c.name)}</strong> ${c.is_base ? '<span class="badge badge-credit">أساسية</span>' : ''}</td>
            <td>${esc(c.symbol)} (${esc(c.code)})</td>
            <td>${c.is_base ? '1' : `<input class="input" style="max-width:110px;min-height:34px;padding:4px 8px;" type="number" step="0.01" id="rate_${c.id}" value="${c.rate_to_base}" />`}</td>
            <td>${c.is_base ? '-' : `<button class="btn btn-secondary btn-sm" onclick="updateCurrRate(${c.id})">تحديث</button>`}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

async function updateCurrRate(cid) {
  try {
    const rate = Number(document.getElementById(`rate_${cid}`).value || 1);
    await api(`/api/currencies/${cid}`, { method: "PUT", body: JSON.stringify({ rate_to_base: rate }) });
    toast("تم تحديث سعر الصرف");
    await loadCurrencies();
  } catch (e) { toast(e.message); }
}

async function addCurrency() {
  try {
    await api("/api/currencies", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("newCurrName").value.trim(),
        code: document.getElementById("newCurrCode").value.trim(),
        symbol: document.getElementById("newCurrSym").value.trim(),
        rate_to_base: Number(document.getElementById("newCurrRate").value || 0),
      }),
    });
    document.getElementById("newCurrName").value = "";
    document.getElementById("newCurrCode").value = "";
    document.getElementById("newCurrSym").value = "";
    document.getElementById("newCurrRate").value = "";
    toast("تمت إضافة العملة");
    await loadCurrencies();
  } catch (e) { toast(e.message); }
}

async function loadUsers() {
  const el = document.getElementById("usersTable");
  if (!el) return;
  try {
    const data = await api("/api/users");
    if (!data.users.length) {
      el.innerHTML = `<div class="empty">لا يوجد مستخدمون بعد. أضف حساب مدير قبل تفعيل القفل.</div>`;
      return;
    }
    el.innerHTML = `
      <table>
        <thead><tr><th>الاسم</th><th>اسم الدخول</th><th>الصلاحية</th><th>إجراء</th></tr></thead>
        <tbody>
          ${data.users.map((u) => `
            <tr>
              <td><strong>${esc(u.display_name)}</strong></td>
              <td><code>${esc(u.username)}</code></td>
              <td><span class="badge ${u.role==='admin'?'badge-credit':'badge-warning'}">${u.role==='admin'?'مدير':'كاشير'}</span></td>
              <td><button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id})">حذف</button></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  } catch (e) {
    el.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

async function addUser() {
  try {
    await api("/api/users", {
      method: "POST",
      body: JSON.stringify({
        username: document.getElementById("newUserUsername").value.trim(),
        display_name: document.getElementById("newUserDisplay").value.trim(),
        role: document.getElementById("newUserRole").value,
        pin: document.getElementById("newUserPin").value.trim(),
      }),
    });
    document.getElementById("newUserUsername").value = "";
    document.getElementById("newUserDisplay").value = "";
    document.getElementById("newUserPin").value = "";
    toast("تمت إضافة المستخدم");
    await loadUsers();
  } catch (e) { toast(e.message); }
}

async function deleteUser(uid) {
  if (!(await daftarConfirm("هل أنت متأكد من حذف هذا المستخدم؟", { danger: true }))) return;
  try {
    await api(`/api/users/${uid}`, { method: "DELETE" });
    toast("تم حذف المستخدم");
    await loadUsers();
  } catch (e) { toast(e.message); }
}

async function loadAuditLogs() {
  const el = document.getElementById("auditTable");
  if (!el) return;
  try {
    const data = await api("/api/audit");
    const allLogs = data.logs || [];
    window._lastFullAuditLogs = allLogs;
    const showLimit = window._auditShowAll ? 200 : 30;
    const noteEl = document.getElementById("auditCountNote");
    if (noteEl) {
      noteEl.textContent = allLogs.length > showLimit
        ? `يُعرض أحدث ${showLimit} من أصل ${allLogs.length} عملية`
        : `إجمالي العمليات المحفوظة: ${allLogs.length}`;
    }
    const visible = allLogs.slice(0, showLimit);
    if (!visible.length) {
      el.innerHTML = `<div class="empty">لا توجد عمليات مسجلة بعد.</div>`;
      return;
    }
    el.innerHTML = `
      <table>
        <thead><tr><th>الوقت</th><th>المستخدم</th><th>الإجراء</th><th>التفاصيل</th></tr></thead>
        <tbody>
          ${visible.map((l) => `
            <tr>
              <td>${esc(typeof formatDaftarDateTime === "function" ? formatDaftarDateTime("", l.created_at) : String(l.created_at || "").slice(0, 16))}</td>
              <td><strong>${esc(l.username || "النظام")}</strong></td>
              <td><span class="badge ${l.action==='DELETE'?'badge-debit':(l.action==='CREATE'?'badge-credit':'badge-neutral')}">${esc(l.action)}</span></td>
              <td style="white-space:normal;">${esc(l.details)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
      ${allLogs.length > 30 ? `<div style="text-align:center;margin-top:8px;"><button type="button" class="btn btn-secondary btn-sm" onclick="window._auditShowAll=!window._auditShowAll;loadAuditLogs();">${window._auditShowAll ? "عرض أحدث 30 فقط" : "عرض المزيد (" + allLogs.length + ")"}</button></div>` : ""}
    `;
  } catch (e) {
    el.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}


function printThermal() {
  const active = document.querySelector(".modal-backdrop.open") || document.getElementById("invViewModal") || document.getElementById("txViewModal");
  if (!active) { toast("افتح الفاتورة أو السند أولاً للطباعة الحرارية"); return; }
  const bodyEl = active.querySelector(".modal-body") || active;
  const titleEl = active.querySelector(".modal-title, h3");
  const titleTxt = (titleEl ? titleEl.textContent : "إيصال حراري").trim();
  const clone = bodyEl.cloneNode(true);
  clone.querySelectorAll("button,input,select,textarea,script,style,.no-print,.print-hide,.bwe-sig-grid,.bwe-sig-box,.inv-signs,.doc-header,a[href^='https://wa.me'],a[href^='sms:'],a[href^='tel:']").forEach((n) => n.remove());
  // Also strip any table/div containing مدير الحسابات or المدير العام or التوقيع والختم on thermal receipt
  clone.querySelectorAll("table,div").forEach((el) => {
    const t = (el.textContent || "").trim();
    if (el.children.length <= 6 && (t.includes("مدير الحسابات") || t.includes("المدير العام") || t.includes("التوقيع والختم")) && t.length < 180) {
      if (!el.querySelector("table") || el.tagName === "TABLE") el.remove();
    }
  });
  // Strip bare duplicate title heading if it matches modal title
  clone.querySelectorAll("h2,h3,h4").forEach((h) => {
    if ((h.textContent || "").trim() === titleTxt) h.remove();
  });
  // Convert 7-col invoice table -> compact 4-col thermal table (الصنف | ك | السعر | الإجمالي) so text wraps & NEVER overlaps price
  clone.querySelectorAll("table").forEach((tbl) => {
    const ths = tbl.querySelectorAll("thead th");
    if (ths.length >= 6) {
      const rows = Array.from(tbl.querySelectorAll("tbody tr")).map((tr) => {
        const c = tr.cells;
        const name = (c[1] ? c[1].textContent : "").trim();
        const unit = (c[2] ? c[2].textContent : "").trim();
        const price = (c[3] ? c[3].textContent : "").trim();
        const qty = (c[4] ? c[4].textContent : "").trim();
        const tot = (c[5] ? c[5].textContent : "").trim();
        return `<tr>
          <td style="width:43%;text-align:right;word-break:break-word;overflow-wrap:anywhere;white-space:normal;font-size:9px;line-height:1.25;">${esc(name)}${unit ? ` <span style="color:#444;">(${esc(unit)})</span>` : ""}</td>
          <td style="width:12%;text-align:center;font-size:8.5px;white-space:nowrap;">${esc(qty)}</td>
          <td style="width:21%;text-align:center;font-size:8.5px;white-space:nowrap;">${esc(price)}</td>
          <td style="width:24%;text-align:center;font-weight:800;font-size:8.5px;white-space:nowrap;">${esc(tot)}</td>
        </tr>`;
      }).join("");
      const wrap = document.createElement("div");
      wrap.innerHTML = `<table style="width:100%;border-collapse:collapse;table-layout:fixed;margin:4px 0;">
        <thead><tr style="border-top:1px dashed #000;border-bottom:1px dashed #000;">
          <th style="width:43%;text-align:right;padding:3px 2px;font-size:9px;">الصنف</th>
          <th style="width:12%;text-align:center;padding:3px 1px;font-size:8.5px;">ك</th>
          <th style="width:21%;text-align:center;padding:3px 1px;font-size:8.5px;">السعر</th>
          <th style="width:24%;text-align:center;padding:3px 1px;font-size:8.5px;">الإجمالي</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
      tbl.replaceWith(wrap.firstChild);
    }
  });
  // Strip any download URL line
  clone.querySelectorAll("div").forEach((d) => {
    if ((d.textContent || "").includes("تحميل التطبيق:") || (d.textContent || "").includes("daftar-app")) d.remove();
  });
  const logoSrc = window.__BITHRA_LOGO_B64__ || "./bithra-logo-sq.png";
  const shopName = (STATE.settings && STATE.settings.shop_name) || "مركز بذرة نجاح للإستشارات والخدمات الزراعية";
  const thermalHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${esc(titleTxt)}</title>
  <style>
    @page { size: 80mm auto; margin: 2mm; }
    * { box-sizing: border-box; color: #000 !important; background: transparent !important; box-shadow: none !important; }
    html, body { width: 76mm; margin: 0 auto; padding: 2mm; font-family: Tahoma, Arial, sans-serif; font-size: 9.5px; line-height: 1.35; background: #fff !important; direction: rtl; }
    .th-head { text-align: center; border-bottom: 1.5px dashed #000; padding-bottom: 4px; margin-bottom: 5px; }
    .th-head img { width: 42px; height: 42px; object-fit: contain; margin-bottom: 2px; }
    .th-title { font-size: 11px; font-weight: 900; margin: 2px 0; }
    .th-sub { font-size: 8.5px; }
    table { width: 100% !important; border-collapse: collapse !important; table-layout: fixed !important; margin: 4px 0 !important; }
    td, th { padding: 3px 2px !important; border-bottom: 1px dotted #999 !important; vertical-align: top !important; word-break: break-word !important; overflow-wrap: anywhere !important; }
    .inv-summary, .inv-qr-wrap, .inv-tafqeet-box { border: 1px dashed #000 !important; padding: 4px !important; margin: 4px 0 !important; border-radius: 3px !important; }
    .inv-sum-line { display: flex !important; justify-content: space-between !important; gap: 6px; padding: 1.5px 0; font-size: 9.5px; }
    .inv-sum-line.total { font-size: 11px !important; font-weight: 900 !important; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 3px 0; margin: 2px 0; }
    .inv-qr-wrap { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 6px; font-size: 8px; }
    .inv-qr-wrap svg, .inv-qr-wrap img { width: 44px !important; height: 44px !important; flex-shrink: 0; }
    .th-ftr { text-align: center; border-top: 1.5px dashed #000; margin-top: 6px; padding-top: 4px; font-size: 8.5px; }
  </style></head><body>
    <div class="th-head">
      <img src="${logoSrc}" alt="" onerror="this.style.display='none'" />
      <div class="th-title">${esc(shopName)}</div>
      <div class="th-sub">${esc(titleTxt)}</div>
    </div>
    ${clone.innerHTML}
    <div class="th-ftr">شكراً لتعاملكم معنا • مركز بذرة نجاح</div>
  </body></html>`;
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtmlNow === "function") {
    window.DaftarNativeBridge.printHtmlNow(thermalHtml, "Thermal_" + titleTxt.replace(/\s+/g, "_"));
  } else {
    const w = window.open("", "_blank", "width=340,height=600");
    if (w) { w.document.write(thermalHtml); w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 350); }
    else { window.print(); }
  }
}

/* ======= Phase 2: Cashbox & Daily Expenses ======= */
async function loadCashbox() {
  const el = document.getElementById("cashboxDate");
  if (el && !el.value) el.value = todayISO();
  const day = el ? el.value : todayISO();
  const data = await api(`/api/cashbox?date=${encodeURIComponent(day)}`);
  const cb = data.cashbox;
  document.getElementById("cbIn").textContent = money(cb.total_in);
  document.getElementById("cbInSub").textContent = `تحصيلات: ${money(cb.collections)} | مبيعات نقدية: ${money(cb.walkin_cash_sales)}`;
  document.getElementById("cbOut").textContent = money(cb.total_out);
  document.getElementById("cbOutSub").textContent = `مصروفات: ${money(cb.expenses)} | سداد موردين: ${money(cb.payments)}`;
  document.getElementById("cbNet").textContent = money(cb.net_cash);
  document.getElementById("cbSales").textContent = money(cb.total_sales);
  document.getElementById("cbReturnsSub").textContent = `مرتجعات مستردة: ${money(cb.sale_returns_refunded)}`;
}

async function loadExpenses() {
  const q = encodeURIComponent(document.getElementById("expSearch").value.trim());
  const data = await api(`/api/expenses?q=${q}`);
  const el = document.getElementById("expensesTable");
  if (!data.expenses.length) {
    el.innerHTML = `<div class="empty">لا توجد مصروفات مسجلة بعد.</div>`;
    return;
  }
  el.innerHTML = `
    <table>
      <thead><tr><th>التاريخ</th><th>البيان</th><th>التصنيف</th><th>المبلغ</th><th>إجراء</th></tr></thead>
      <tbody>
        ${data.expenses.map((e) => `
          <tr>
            <td>${esc(e.date)}</td>
            <td><strong>${esc(e.title)}</strong>${e.notes ? `<br><small class="text-muted">${esc(e.notes)}</small>` : ''}</td>
            <td><span class="badge badge-neutral">${esc(e.category)}</span></td>
            <td class="text-debit">${fmt(e.amount)} ${esc(e.currency_symbol || STATE.settings.currency)}</td>
            <td><button class="btn btn-danger btn-sm" onclick="deleteExpense(${e.id})">حذف</button></td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function openExpenseModal() {
  fillCurrencySelects();
  document.getElementById("expTitle").value = "";
  document.getElementById("expAmount").value = "";
  document.getElementById("expDate").value = todayISO();
  document.getElementById("expNotes").value = "";
  openModal("expenseModal");
}

async function saveExpense() {
  try {
    await api("/api/expenses", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("expTitle").value.trim(),
        category: document.getElementById("expCat").value,
        amount: Number(document.getElementById("expAmount").value || 0),
        currency_id: Number(document.getElementById("expCurr")?.value || 1),
        date: document.getElementById("expDate").value,
        notes: document.getElementById("expNotes").value.trim(),
      }),
    });
    closeModal("expenseModal");
    toast("تم تسجيل المصروف");
    loadExpenses();
    loadCashbox();
  } catch (e) { toast(e.message); }
}

async function deleteExpense(id) {
  if (!(await daftarConfirm("هل أنت متأكد من حذف هذا المصروف؟", { danger: true }))) return;
  try {
    await api(`/api/expenses/${id}`, { method: "DELETE" });
    toast("تم الحذف");
    loadExpenses();
    loadCashbox();
  } catch (e) { toast(e.message); }
}


/* ======= Phase 3: Profit & Loss + Debt Aging + Bulk WhatsApp ======= */
let LAST_AGING_ITEMS = [];

function initReportsDates() {
  const f = document.getElementById("pnlFrom");
  const t = document.getElementById("pnlTo");
  if (f && !f.value) f.value = todayISO().slice(0, 8) + "01";
  if (t && !t.value) t.value = todayISO();
}

async function openPnlPdf() {
  try {
    initReportsDates();
    const f = document.getElementById("pnlFrom").value;
    const t = document.getElementById("pnlTo").value;
    const data = await api(`/api/reports/pnl?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`);
    const p = data.pnl || {};
    const curr = esc((window.STATE && STATE.settings && STATE.settings.currency) || "ر.ي");
    const shop = esc((window.STATE && STATE.settings && STATE.settings.shop_name) || "دفتري");
    const fmtN = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير الأرباح والخسائر</title></head>
      <body style="font-family:Arial,sans-serif;direction:rtl;color:#0f172a;padding:18px;">
        <h2 style="margin:0 0 6px;">📈 تقرير الأرباح والخسائر — ${shop}</h2>
        <div style="font-size:12px;color:#475569;margin-bottom:14px;">الفترة: من ${esc(f)} إلى ${esc(t)}</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <tbody>
            <tr><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;background:#f1f5f9;">صافي المبيعات</th><td style="border:1px solid #cbd5e1;padding:8px;">${fmtN(p.net_sales)} ${curr}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;background:#f1f5f9;">مرتجعات المبيعات</th><td style="border:1px solid #cbd5e1;padding:8px;">${fmtN(p.sale_returns || 0)} ${curr}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;background:#f1f5f9;">تكلفة البضاعة المباعة (COGS)</th><td style="border:1px solid #cbd5e1;padding:8px;">${fmtN(p.cost_of_goods_sold ?? p.cogs ?? 0)} ${curr}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;background:#f1f5f9;">صافي المشتريات</th><td style="border:1px solid #cbd5e1;padding:8px;">${fmtN(p.net_purchases ?? p.purchases ?? 0)} ${curr}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;background:#f1f5f9;">مجمل الربح</th><td style="border:1px solid #cbd5e1;padding:8px;">${fmtN(p.gross_profit || 0)} ${curr}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;background:#f1f5f9;">إجمالي المصروفات</th><td style="border:1px solid #cbd5e1;padding:8px;">${fmtN(p.total_expenses ?? p.expenses ?? 0)} ${curr}</td></tr>
            <tr><th style="border:1px solid #cbd5e1;padding:8px;text-align:right;background:#0f172a;color:#fff;">صافي الربح</th><td style="border:1px solid #cbd5e1;padding:8px;font-weight:800;">${fmtN(p.net_profit)} ${curr}</td></tr>
          </tbody>
        </table>
      </body></html>`;
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
      window.DaftarNativeBridge.printHtml(html, `Daftar_PnL_${f}_to_${t}`);
    } else {
      const w = window.open("", "_blank");
      if (w) { w.document.write(html); w.document.close(); w.print(); }
    }
  } catch (e) {
    toast("تعذر تصدير تقرير الأرباح PDF: " + (e.message || e));
  }
}

async function loadPnl() {
  initReportsDates();
  const f = document.getElementById("pnlFrom").value;
  const t = document.getElementById("pnlTo").value;
  const data = await api(`/api/reports/pnl?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`);
  const p = data.pnl;
  document.getElementById("pnlSales").textContent = money(p.net_sales);
  document.getElementById("pnlReturnsSub").textContent = `مرتجعات: ${money(p.sale_returns)}`;
  document.getElementById("pnlCogs").textContent = money(p.cost_of_goods_sold);
  document.getElementById("pnlGrossSub").textContent = `مجمل الربح: ${money(p.gross_profit)}`;
  document.getElementById("pnlExp").textContent = money(p.total_expenses);
  document.getElementById("pnlPurSub").textContent = `المشتريات: ${money(p.net_purchases)}`;
  const npEl = document.getElementById("pnlNet");
  npEl.textContent = money(p.net_profit);
  npEl.className = "kpi-value " + (p.net_profit >= 0 ? "text-credit" : "text-debit");
  document.getElementById("pnlCollSub").textContent = `التحصيلات: ${money(p.collections)}`;

  const ct = document.getElementById("pnlCatsTable");
  if (!p.expenses_by_category.length) {
    ct.innerHTML = `<div class="empty">لا توجد مصروفات خلال هذه الفترة.</div>`;
    return;
  }
  ct.innerHTML = `<table><thead><tr><th>تصنيف المصروف</th><th>الإجمالي</th></tr></thead><tbody>` +
    p.expenses_by_category.map((c) => `<tr><td><strong>${esc(c.category)}</strong></td><td class="text-debit">${money(c.total)}</td></tr>`).join("") +
    `</tbody></table>`;
}

async function loadAging() {
  const data = await api("/api/reports/aging");
  const ag = data.aging;
  LAST_AGING_ITEMS = ag.items || [];
  document.getElementById("ag0_7").textContent = money(ag.buckets["0_7"]);
  document.getElementById("agC0_7").textContent = `${ag.counts["0_7"]} عميل`;
  document.getElementById("ag8_30").textContent = money(ag.buckets["8_30"]);
  document.getElementById("agC8_30").textContent = `${ag.counts["8_30"]} عميل`;
  document.getElementById("ag30").textContent = money(ag.buckets["30_plus"]);
  document.getElementById("agC30").textContent = `${ag.counts["30_plus"]} عميل`;

  const el = document.getElementById("agingTable");
  if (!LAST_AGING_ITEMS.length) {
    el.innerHTML = `<div class="empty">لا توجد ديون قائمة حالياً.</div>`;
    return;
  }
  el.innerHTML = `
    <table>
      <thead><tr><th><input type="checkbox" onchange="document.querySelectorAll('.ag-chk').forEach(x=>x.checked=this.checked)" /></th><th>العميل</th><th>المبلغ</th><th>التأخير</th><th>التصنيف</th><th>تذكير</th></tr></thead>
      <tbody>
        ${LAST_AGING_ITEMS.map((i) => {
          const msg = `السلام عليكم ${i.name}
نذكركم بالرصيد المستحق لـ ${STATE.settings.shop_name} وقدره ${money(i.balance)} (متأخر ${i.days} يوم).
نرجو التكرم بالسداد في أقرب وقت، شاكرين تعاونكم.`;
          const wa = buildWaUrl(i.phone, msg);
          const badgeCls = i.bucket === "30_plus" ? "badge-debit" : (i.bucket === "8_30" ? "badge-warning" : "badge-credit");
          return `
            <tr>
              <td><input type="checkbox" class="ag-chk" data-pid="${i.party_id}" ${i.days > 7 ? "checked" : ""} /></td>
              <td><strong>${esc(i.name)}</strong><br><small class="text-muted">${esc(i.phone || "بدون رقم")}</small></td>
              <td class="text-debit">${money(i.balance)}</td>
              <td>${i.days} يوم</td>
              <td><span class="badge ${badgeCls}">${esc(i.bucket_label)}</span></td>
              <td><a class="btn btn-whatsapp btn-sm" href="${wa}" target="_blank" style="text-decoration:none;">واتساب</a></td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

function sendBulkWaReminders() {
  const checked = [...document.querySelectorAll(".ag-chk:checked")].map((x) => Number(x.dataset.pid));
  if (!checked.length) return toast("اختر عميلاً واحداً على الأقل من الجدول");
  const targets = LAST_AGING_ITEMS.filter((i) => checked.includes(i.party_id) && i.phone);
  if (!targets.length) return toast("لا توجد أرقام هواتف محفوظة للعملاء المختارين");
  let idx = 0;
  function openNext() {
    if (idx >= targets.length) return;
    const t = targets[idx++];
    const msg = `السلام عليكم ${t.name}
نذكركم بالرصيد المستحق لـ ${STATE.settings.shop_name} وقدره ${money(t.balance)} (متأخر ${t.days} يوم).
نرجو التكرم بالسداد في أقرب وقت، شاكرين تعاونكم.`;
    window.open(buildWaUrl(t.phone, msg), "_blank");
    if (idx < targets.length) {
      setTimeout(() => {
        if (confirm(`تم فتح محادثة ${t.name}. هل تريد فتح العميل التالي (${targets[idx].name})؟`)) openNext();
      }, 600);
    }
  }
  openNext();
}

/* Theme */
function initTheme() {
  const saved = localStorage.getItem("daftar_theme") || "light";
  document.documentElement.setAttribute("data-theme", saved);
  document.getElementById("themeBtn").textContent = saved === "dark" ? "☀️" : "🌙";
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", cur);
  localStorage.setItem("daftar_theme", cur);
  document.getElementById("themeBtn").textContent = cur === "dark" ? "☀️" : "🌙";
}

/* Navigation */
function switchView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById(`view-${name}`).classList.add("active");
  document.querySelectorAll(".nav-item, .bnav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === name);
  });
  document.getElementById("pageTitle").textContent = TITLES[name] || "دفتري";

  if (name === "dashboard") loadDashboard();
  if (name === "parties") loadParties();
  if (name === "invoices") loadInvoices();
  if (name === "transactions") loadTransactions();
  if (name === "cashbox") { loadCashbox(); loadExpenses(); }
  if (name === "reports") { initReportsDates(); loadPnl(); loadAging(); }
  if (name === "products") loadProducts();
  if (name === "settings") { loadSettings(); loadBackups(); loadCurrencies(); loadUsers(); loadAuditLogs(); }
}

/* Settings & Backups */
async function loadSettings() {
  const data = await api("/api/settings");
  const s = data.settings;
  STATE.settings = s;
  document.getElementById("sidebarShopName").textContent = s.shop_name || "دفتري";
  document.getElementById("sidebarOwnerName").textContent = s.owner_name || "حسابات المحلات والبقالات";

  document.getElementById("setShopName").value = s.shop_name || "";
  document.getElementById("setCurrency").value = s.currency || "ر.ي";
  document.getElementById("setOwnerName").value = s.owner_name || "";
  document.getElementById("setOwnerPhone").value = s.owner_phone || "";
  document.getElementById("setOwnerEmail").value = s.owner_email || "";
  document.getElementById("setPhone").value = s.phone || "";
  document.getElementById("setAddress").value = s.address || "";
  document.getElementById("setFooter").value = s.invoice_footer || "";

  document.getElementById("setAutoDaily").checked = (s.auto_backup_daily || "1") === "1";
  const modeEl = document.getElementById("setAutoBackupMode");
  if (modeEl) modeEl.value = s.auto_backup_mode || "every_5";
  const authEl = document.getElementById("setAuthEnabled"); if (authEl) authEl.checked = (s.auth_enabled || "0") === "1";
  const ops = Number(s.auto_backup_op_count || 0);
  const lastTxt = s.last_auto_backup_at || s.last_backup_date || "لم تُنشأ بعد";
  document.getElementById("lastBackupLabel").textContent = `آخر نسخة تلقائية: ${lastTxt} | العمليات المعلقة: ${ops}`;
  document.getElementById("setTgToken").value = s.telegram_bot_token || "";
  document.getElementById("setTgChatId").value = s.telegram_chat_id || "";
  const tgAutoEl = document.getElementById("setAutoTgHourly");
  if (tgAutoEl) tgAutoEl.checked = (s.auto_tg_hourly || "1") === "1";
  const tgLbl = document.getElementById("lastTgAutoLabel");
  if (tgLbl) tgLbl.textContent = `آخر إرسال تلقائي للبوت: ${s.last_tg_auto_at || "لم يُرسل بعد"}`;
  const gdAutoEl = document.getElementById("setAutoGdrive6h");
  if (gdAutoEl) gdAutoEl.checked = (s.auto_gdrive_6h || "0") === "1";
  const gdTokEl = document.getElementById("setGdriveToken");
  if (gdTokEl) gdTokEl.value = s.gdrive_token || "";
  const gdDirEl = document.getElementById("setGdriveFolder");
  if (gdDirEl) gdDirEl.value = s.gdrive_folder || "Daftar_Backups";
  updateGdriveStatusLabel();
  try { refreshLogoLockDeviceId(); } catch (e) {}
  document.getElementById("setSmtpUser").value = s.smtp_user || "";
  document.getElementById("setSmtpPass").value = s.smtp_password || "";
  document.getElementById("setEmailTo").value = s.backup_email_to || "";
  document.getElementById("setSmtpHost").value = s.smtp_host || "smtp.gmail.com";
  document.getElementById("setSmtpPort").value = s.smtp_port || "465";
}

async function saveSettings() {
  try {
    await api("/api/settings", {
      method: "POST",
      body: JSON.stringify({
        shop_name: document.getElementById("setShopName").value,
        currency: document.getElementById("setCurrency").value || "ر.ي",
        owner_name: document.getElementById("setOwnerName").value,
        owner_phone: document.getElementById("setOwnerPhone").value,
        owner_email: document.getElementById("setOwnerEmail").value,
        phone: document.getElementById("setPhone").value,
        address: document.getElementById("setAddress").value,
        invoice_footer: document.getElementById("setFooter").value,
        auto_backup_daily: document.getElementById("setAutoDaily").checked ? "1" : "0",
        auto_backup_mode: document.getElementById("setAutoBackupMode")?.value || "every_5",
        auth_enabled: document.getElementById("setAuthEnabled")?.checked ? "1" : "0",
        telegram_bot_token: document.getElementById("setTgToken").value,
        telegram_chat_id: document.getElementById("setTgChatId").value,
        auto_tg_hourly: document.getElementById("setAutoTgHourly")?.checked ? "1" : "0",
        auto_gdrive_6h: document.getElementById("setAutoGdrive6h")?.checked ? "1" : "0",
        gdrive_token: (document.getElementById("setGdriveToken")?.value || "").trim(),
        gdrive_folder: (document.getElementById("setGdriveFolder")?.value || "Daftar_Backups").trim() || "Daftar_Backups",
        smtp_user: document.getElementById("setSmtpUser").value,
        smtp_password: document.getElementById("setSmtpPass").value,
        backup_email_to: document.getElementById("setEmailTo").value,
        smtp_host: document.getElementById("setSmtpHost").value || "smtp.gmail.com",
        smtp_port: document.getElementById("setSmtpPort").value || "465",
      }),
    });
    await loadSettings();
    toast("تم حفظ الإعدادات بنجاح");
  } catch (e) { toast(e.message); }
}

async function loadBackups() {
  const data = await api("/api/backups");
  renderBackups(data.backups);
}

function renderBackups(backups) {
  const el = document.getElementById("backupsTable");
  if (!backups.length) {
    el.innerHTML = `<div class="empty">لا توجد نسخ احتياطية محفوظة بعد.</div>`;
    return;
  }
  el.innerHTML = `
    <table>
      <thead><tr><th>اسم الملف</th><th>النوع</th><th>الحجم</th><th>التاريخ</th><th>إجراء</th></tr></thead>
      <tbody>
        ${backups.map((b) => `
          <tr>
            <td><code dir="ltr">${esc(b.filename)}</code></td>
            <td><span class="badge ${b.kind.includes('يومي') ? 'badge-credit' : 'badge-neutral'}">${esc(b.kind)}</span></td>
            <td>${b.size_kb} KB</td>
            <td>${esc(b.modified_at)}</td>
            <td>
              <a class="btn btn-secondary btn-sm" href="/api/backups/download/${encodeURIComponent(b.filename)}" style="text-decoration:none;">تحميل</a>
              <button class="btn btn-danger btn-sm" onclick="deleteBackup('${esc(b.filename)}')">حذف</button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

async function createBackupNow() {
  try {
    const res = await api("/api/backups/create", { method: "POST" });
    renderBackups(res.backups);
    toast("تم إنشاء نسخة احتياطية بنجاح");
  } catch (e) { toast(e.message); }
}

async function sendBackupTelegram() {
  try {
    toast("جاري إنشاء النسخة وإرسالها عبر تيليجرام...");
    const res = await api("/api/backups/send-telegram", { method: "POST" });
    renderBackups(res.backups);
    toast("تم إرسال النسخة عبر تيليجرام بنجاح");
  } catch (e) { toast(e.message); }
}

async function sendBackupEmail() {
  try {
    toast("جاري إنشاء النسخة وإرسالها عبر الإيميل...");
    const res = await api("/api/backups/send-email", { method: "POST" });
    renderBackups(res.backups);
    toast("تم إرسال النسخة عبر الإيميل بنجاح");
  } catch (e) { toast(e.message); }
}

async function deleteBackup(fn) {
  if (!(await daftarConfirm(`هل أنت متأكد من حذف النسخة الاحتياطية ${fn}؟`, { danger: true }))) return;
  try {
    const res = await api(`/api/backups/${encodeURIComponent(fn)}`, { method: "DELETE" });
    renderBackups(res.backups);
    toast("تم حذف النسخة");
  } catch (e) { toast(e.message); }
}

/* Dashboard */
async function loadDashboard() {
  try { loadDashCustomers(); } catch (e) {}
  const data = await api("/api/dashboard");
  window.__LAST_DASH_DATA__ = data;
  if (data.currencies) { STATE.currencies = data.currencies; fillCurrencySelects(); }
  const s = data.stats;
  const _setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  _setT("kpiReceivable", money(s.total_receivable));
  _setT("kpiDebtorsSub", `${s.debtors_count} عميل عليه رصيد`);
  _setT("kpiPayable", money(s.total_payable));
  _setT("kpiCreditorsSub", `${s.creditors_count} مورد له رصيد`);
  _setT("kpiTodaySales", money(s.today_sales));
  _setT("kpiTodayPurchases", `مشتريات: ${money(s.today_purchases)}`);
  _setT("kpiTodayCollections", money(s.today_collections));
  _setT("kpiTodayPayments", `مدفوعات: ${money(s.today_payments)}`);

  renderChart(data.chart);
  try { renderDashboardAnalytics(data); } catch (e) { console.warn("analytics err", e); }
  try { loadFxRates(false); } catch (e) {}
  const lowCard = document.getElementById("lowStockCard");
  const lowList = document.getElementById("lowStockList");
  if (lowCard && lowList) {
    const lows = data.low_stock_products || [];
    if (lows.length) {
      lowCard.style.display = "block";
      lowList.innerHTML = lows.map((it) =>
        `<span class="badge badge-warning" style="margin:3px;font-size:12.5px;padding:5px 10px;">${esc(it.name)}: ${fmt(it.stock)} ${esc(it.unit)}</span>`
      ).join("");
    } else {
      lowCard.style.display = "none";
    }
  }


  const txWrap = document.getElementById("recentTxList");
  if (!data.recent_transactions.length) {
    txWrap.innerHTML = `<div class="empty">لا توجد حركات مسجلة بعد — ابدأ بإنشاء فاتورة أو إضافة عميل.</div>`;
    return;
  }
  txWrap.innerHTML = `
    <table>
      <thead><tr><th>التاريخ</th><th>الجهة</th><th>العملية</th><th>المبلغ</th></tr></thead>
      <tbody>
        ${data.recent_transactions.map((t) => `
          <tr style="cursor:pointer;" onclick="viewTransaction(${t.id})">
            <td style="white-space:nowrap;">${esc(formatDaftarDate(t.date))}${(() => { const raw = String(t.created_at || ""); const m = raw.match(/(\d{2}:\d{2})/); return m ? '<br><small class="text-muted" style="font-size:10.5px;">🕒 ' + m[1] + '</small>' : ''; })()}</td>
            <td><strong>${esc(t.party_name || "عام")}</strong></td>
            <td><span class="badge ${t.direction === 'debit' ? 'badge-debit' : 'badge-credit'}">${esc(TX_LABELS[t.tx_type] || t.tx_type)}</span></td>
            <td class="${t.direction === 'debit' ? 'text-debit' : 'text-credit'}">${moneyIn(t.amount, t.currency_symbol)}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function renderChart(days) {
  const el = document.getElementById("dashboardChart");
  const maxVal = Math.max(100, ...days.map((d) => Math.max(d.sales, d.collections)));
  const w = 560, h = 160, padB = 26, padT = 12;
  const slotW = w / days.length;
  const bars = days.map((d, i) => {
    const x0 = i * slotW + 14;
    const barW = Math.min(20, (slotW - 34) / 2);
    const sh = Math.round(((d.sales / maxVal) * (h - padB - padT)));
    const ch = Math.round(((d.collections / maxVal) * (h - padB - padT)));
    return `
      <rect x="${x0}" y="${h - padB - sh}" width="${barW}" height="${sh}" rx="4" fill="var(--primary)"/>
      <rect x="${x0 + barW + 4}" y="${h - padB - ch}" width="${barW}" height="${ch}" rx="4" fill="var(--credit)"/>
      <text x="${x0 + barW + 2}" y="${h - 8}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${esc(d.label)}</text>
    `;
  }).join("");
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block;">
    <line x1="0" y1="${h - padB}" x2="${w}" y2="${h - padB}" stroke="var(--border)" stroke-width="1"/>
    ${bars}
  </svg>`;
}

/* Parties */
function setPartyFilter(btn, type, bal) {
  document.querySelectorAll("#partyFilterChips .chip").forEach((c) => c.classList.remove("active"));
  btn.classList.add("active");
  STATE.partyFilter = { type, balance: bal };
  loadParties();
}

async function fetchAllParties() {
  const data = await api("/api/parties");
  STATE.parties = data.parties;
  return data.parties;
}

async function loadParties() {
  const q = encodeURIComponent(document.getElementById("partySearch").value.trim());
  const { type, balance } = STATE.partyFilter;
  const data = await api(`/api/parties?q=${q}&type=${type}&balance=${balance}`);
  const el = document.getElementById("partiesList");
  if (!data.parties.length) {
    el.innerHTML = `<div class="card empty">لا يوجد عملاء أو موردين مطابقين. اضغط "+ جديد" لإضافة أول جهة.</div>`;
    return;
  }
  const typeAr = { customer: "عميل", supplier: "مورد", both: "عميل ومورد" };
  el.innerHTML = data.parties.map((p) => {
    const bal = Number(p.balance || 0);
    const badge = bal > 0
      ? `<span class="badge badge-debit">عليه (مدين)</span>`
      : (bal < 0 ? `<span class="badge badge-credit">له (دائن)</span>` : `<span class="badge badge-neutral">خالص</span>`);
    const valCls = bal > 0 ? "text-debit" : (bal < 0 ? "text-credit" : "text-muted");
    return `
      <div class="party-card" onclick="openStatement(${p.id})">
        <div class="party-avatar">${esc((p.name || "؟").charAt(0))}</div>
        <div class="party-meta">
          <div class="party-name">${esc(p.name)}</div>
          <div class="party-sub">${typeAr[p.type] || ""} ${p.phone ? "• " + esc(p.phone) : ""}</div>
        </div>
        <div class="balance-box">
          <div class="balance-val ${valCls}">${money(Math.abs(bal))}</div>
          <div>${badge}</div>
        </div>
      </div>
    `;
  }).join("");
}

function openPartyModal(party = null) {
  document.getElementById("pId").value = party ? party.id : "";
  document.getElementById("partyModalTitle").textContent = party ? "تعديل البيانات" : "إضافة عميل / مورد";
  document.getElementById("pName").value = party ? party.name : "";
  document.getElementById("pType").value = party ? party.type : "customer";
  document.getElementById("pPhone").value = party ? party.phone : "";
  document.getElementById("pOpenBal").value = party ? party.opening_balance : 0;
  document.getElementById("pOpenType").value = party ? party.opening_type : "debit";
  if (document.getElementById("pOpenCurr")) document.getElementById("pOpenCurr").value = party?.opening_currency_id || 1;
  document.getElementById("pAddress").value = party ? party.address : "";
  document.getElementById("pNotes").value = party ? party.notes : "";
  openModal("partyModal");
}

async function saveParty() {
  const id = document.getElementById("pId").value;
  const payload = {
    name: document.getElementById("pName").value.trim(),
    type: document.getElementById("pType").value,
    phone: document.getElementById("pPhone").value.trim(),
    opening_balance: Number(document.getElementById("pOpenBal").value || 0),
    opening_type: document.getElementById("pOpenType").value,
    opening_currency_id: Number(document.getElementById("pOpenCurr")?.value || 1),
    address: document.getElementById("pAddress").value.trim(),
    notes: document.getElementById("pNotes").value.trim(),
  };
  try {
    if (id) {
      await api(`/api/parties/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      toast("تم تحديث البيانات");
    } else {
      await api("/api/parties", { method: "POST", body: JSON.stringify(payload) });
      toast("تمت الإضافة بنجاح");
    }
    closeModal("partyModal");
    loadParties();
    loadDashboard();
  } catch (e) { toast(e.message); }
}

async function openStatement(partyId) {
  let data;
  try {
    data = await api(`/api/parties/${partyId}/statement`);
  } catch (err) {
    toast("تعذر فتح كشف الحساب: " + (err && err.message ? err.message : "خطأ غير متوقع"));
    return;
  }
  const p = data.party;
  const tbc = p.totals_by_currency && typeof p.totals_by_currency === "object" ? Object.entries(p.totals_by_currency) : [];
  const pCur = p.currency_symbol || (STATE.settings && STATE.settings.currency) || "ر.ي";
  const debitHtml = tbc.length ? tbc.map(([sym, o]) => `<div>${fmt(o.debit || 0)} ${esc(sym)}</div>`).join("") : moneyIn(p.total_debit, pCur);
  const creditHtml = tbc.length ? tbc.map(([sym, o]) => `<div>${fmt(o.credit || 0)} ${esc(sym)}</div>`).join("") : moneyIn(p.total_credit, pCur);
  const statusHtml = tbc.length
    ? tbc.map(([sym, o]) => { const v = Number(o.balance || 0); return `<div>${v > 0 ? `عليه ${fmt(v)} ${esc(sym)}` : (v < 0 ? `له ${fmt(Math.abs(v))} ${esc(sym)}` : `0 ${esc(sym)}`)}</div>`; }).join("")
    : formatBalByCurrency(p, pCur);
  const statusPlain = tbc.length
    ? tbc.map(([sym, o]) => { const v = Number(o.balance || 0); return v > 0 ? `عليه ${fmt(v)} ${sym}` : (v < 0 ? `له ${fmt(Math.abs(v))} ${sym}` : `0 ${sym}`); }).join(" | ")
    : formatBalByCurrency(p, pCur).replace(/<[^>]*>/g, "");

  document.getElementById("stmtTitle").textContent = `كشف حساب: ${p.name}`;

  const msg = `السلام عليكم ${p.name}\nكشف حساب من ${STATE.settings.shop_name}\nصافي الرصيد: ${statusPlain}`;
  const waUrl = buildWaUrl(p.phone, msg);
  const smsUrl = buildSmsUrl(p.phone, msg);

  window.__STMT_PARTY__ = p;
  window.__STMT_ROWS__ = (data.statement || []).slice();
  window.__STMT_FILTER__ = { type: "all", period: "all", q: "" };
  const rowsHtml = buildStmtRowsHtml(window.__STMT_ROWS__);

  document.getElementById("stmtBody").innerHTML = `
    ${buildDocHeader("كشف حساب: " + p.name)}
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px;">
      <div class="inv-summary" style="margin:0;text-align:center;">
        <div class="text-muted" style="font-size:12px;">إجمالي عليه (مدين)</div>
        <div class="text-debit" style="font-size:14px;line-height:1.45;">${debitHtml}</div>
      </div>
      <div class="inv-summary" style="margin:0;text-align:center;">
        <div class="text-muted" style="font-size:12px;">إجمالي له (دائن)</div>
        <div class="text-credit" style="font-size:14px;line-height:1.45;">${creditHtml}</div>
      </div>
      <div class="inv-summary" style="margin:0;text-align:center;">
        <div class="text-muted" style="font-size:12px;">الصافي (حسب العملة)</div>
        <div style="font-size:14px;font-weight:800;line-height:1.45;">${statusHtml}</div>
      </div>
    </div>

    <div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
      <button class="btn btn-success btn-sm" onclick="closeModal('statementModal');openTxModal('collection',${p.id})">💰 تحصيل</button>
      <button class="btn btn-danger btn-sm" onclick="closeModal('statementModal');openTxModal('debit',${p.id})">➕ قيد</button>
      <button class="btn btn-primary btn-sm" onclick="closeModal('statementModal');openInvoiceModal('${p.type==='supplier'?'purchase':'sale'}',${p.id})">🧾 فاتورة</button>
      <a class="btn btn-whatsapp btn-sm" href="${waUrl}" target="_blank" style="text-decoration:none;">واتساب</a>
      <a class="btn btn-secondary btn-sm" href="${smsUrl}" style="text-decoration:none;">💬 SMS</a>
      <button class="btn btn-primary btn-sm" onclick="printOnlyModal('statementModal')">📥 PDF / طباعة</button>
      <button class="btn btn-secondary btn-sm" onclick="printThermal()">🧾 حراري</button>
      <button class="btn btn-success btn-sm" onclick="shareActiveModalText(this)">📤 مشاركة</button>
      <button class="btn btn-primary btn-sm" onclick="exportActiveModalHtml(this)">💾 حفظ مستند</button>
    <button class="btn btn-secondary btn-sm" onclick="printActiveModal()">🖨️ طباعة</button>
    </div>

    <div id="stmtFilterBar" class="no-print" style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:10px;padding:8px;margin-bottom:10px;">
      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px;">
        <button type="button" class="btn btn-primary btn-sm" data-sft="all" onclick="setStmtFilterType('all', this)">الكل</button>
        <button type="button" class="btn btn-secondary btn-sm" data-sft="debit" onclick="setStmtFilterType('debit', this)">مدين (عليه)</button>
        <button type="button" class="btn btn-secondary btn-sm" data-sft="credit" onclick="setStmtFilterType('credit', this)">دائن (له)</button>
        <button type="button" class="btn btn-secondary btn-sm" data-sft="collection" onclick="setStmtFilterType('collection', this)">تحصيلات</button>
        <button type="button" class="btn btn-secondary btn-sm" data-sft="invoice" onclick="setStmtFilterType('invoice', this)">فواتير</button>
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="btn btn-primary btn-sm" data-sfp="all" onclick="setStmtFilterPeriod('all', this)">كل الفترات</button>
        <button type="button" class="btn btn-secondary btn-sm" data-sfp="today" onclick="setStmtFilterPeriod('today', this)">اليوم</button>
        <button type="button" class="btn btn-secondary btn-sm" data-sfp="month" onclick="setStmtFilterPeriod('month', this)">هذا الشهر</button>
        <input id="stmtSearchInp" type="search" class="form-control" placeholder="بحث بالبيان أو المبلغ..." oninput="onStmtSearchInput()" style="flex:1;min-width:130px;padding:6px 8px;font-size:12px;" />
      </div>
      <div id="stmtFilterCount" class="text-muted" style="font-size:11px;margin-top:5px;"></div>
    </div>

    <div class="table-wrap">
      <table>
        <thead><tr><th>التاريخ والوقت</th><th>البيان</th><th>عليه</th><th>له</th><th>الرصيد</th></tr></thead>
        <tbody id="stmtRowsTbody">
          ${p.opening_balance > 0 ? `<tr><td>افتتاحي</td><td>رصيد افتتاحي</td><td class="text-debit">${p.opening_type==='debit'?fmt(p.opening_balance):'-'}</td><td class="text-credit">${p.opening_type==='credit'?fmt(p.opening_balance):'-'}</td><td><strong>${fmt(p.opening_balance)}</strong></td></tr>` : ""}
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById("stmtFooter").innerHTML = `
    <button class="btn btn-danger btn-sm" style="margin-left:auto;" onclick="deleteParty(${p.id})">حذف الحساب</button>
    <button class="btn btn-secondary btn-sm" id="editPartyBtn">تعديل البيانات</button>
    <button class="btn btn-primary btn-sm" onclick="closeModal('statementModal')">إغلاق</button>
  `;
  document.getElementById("editPartyBtn").onclick = () => { closeModal("statementModal"); openPartyModal(p); };
  openModal("statementModal");
}

async function deleteParty(id) {
  if (!(await daftarConfirm("هل أنت متأكد من حذف هذا الحساب وجميع قيوده؟", { danger: true }))) return;
  await api(`/api/parties/${id}`, { method: "DELETE" });
  closeModal("statementModal");
  toast("تم حذف الحساب");
  loadParties();
  loadDashboard();
}

/* Transactions / Vouchers */
function setTxFilter(btn, txType) {
  document.querySelectorAll("#txFilterChips .chip").forEach((c) => c.classList.remove("active"));
  btn.classList.add("active");
  STATE.txFilter = txType;
  loadTransactions();
}

async function loadTransactions() {
  const q = encodeURIComponent(document.getElementById("txSearch").value.trim());
  const data = await api(`/api/transactions?tx_type=${STATE.txFilter}&q=${q}`);
  const el = document.getElementById("transactionsTable");
  if (!data.transactions.length) {
    el.innerHTML = `<div class="empty">لا توجد سندات أو قيود مسجلة</div>`;
    return;
  }
  el.innerHTML = `
    <table>
      <thead><tr><th>التاريخ</th><th>الجهة</th><th>النوع</th><th>المبلغ</th><th>البيان</th><th>إجراء</th></tr></thead>
      <tbody>
        ${data.transactions.map((t) => `
          <tr>
            <td>${esc(formatDaftarDate(t.date))}</td>
            <td><strong>${esc(t.party_name || "عام")}</strong></td>
            <td><span class="badge ${t.direction==='debit'?'badge-debit':'badge-credit'}">${esc(TX_LABELS[t.tx_type]||t.tx_type)}</span></td>
            <td class="${t.direction==='debit'?'text-debit':'text-credit'}">${fmt(t.amount)} ${esc(t.currency_symbol || STATE.settings.currency || "ر.ي")}</td>
            <td class="text-muted">${esc(t.description || "-")}</td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick="viewTransaction(${t.id})">عرض / إرسال</button>
              ${t.invoice_id ? "" : `<button class="btn btn-danger btn-sm" onclick="deleteTx(${t.id})">حذف</button>`}
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function moneyIn(amount, curSym) {
  const s = String(curSym || (STATE.settings && STATE.settings.currency) || "ر.ي").trim();
  return `${fmt(amount)} ${esc(s)}`;
}
function formatBalByCurrency(balObj, fallbackCur) {
  const raw = balObj && balObj.balances_by_currency;
  const pairs = [];
  if (Array.isArray(raw)) {
    raw.forEach((x) => {
      const v = Number(x.balance || 0);
      if (Math.abs(v) > 0.005) pairs.push([x.symbol || x.currency_symbol || fallbackCur || "ر.ي", v]);
    });
  } else if (raw && typeof raw === "object") {
    Object.entries(raw).forEach(([sym, v]) => {
      const num = Number(v || 0);
      if (Math.abs(num) > 0.005) pairs.push([sym, num]);
    });
  }
  if (pairs.length > 0) {
    return pairs.map(([sym, v]) => (v > 0 ? `عليه ${fmt(v)} ${esc(sym)}` : `له ${fmt(Math.abs(v))} ${esc(sym)}`)).join(" | ");
  }
  const v = balObj ? Number(balObj.balance || 0) : 0;
  return v > 0 ? `عليه ${moneyIn(v, fallbackCur)}` : (v < 0 ? `له ${moneyIn(Math.abs(v), fallbackCur)}` : "خالص (0)");
}
function curFullAr(curSym) {
  const s = String(curSym || "ر.ي").trim();
  if (s === "ر.ي" || s.includes("يمني")) return "ريال يمني";
  if (s === "ر.س" || s.includes("سعودي")) return "ريال سعودي";
  if (s === "$" || s.includes("USD") || s.includes("دولار")) return "دولار أمريكي";
  if (s === "د.إ" || s.includes("إماراتي")) return "درهم إماراتي";
  return s;
}

async function viewTransaction(txId) {
  const data = await api(`/api/transactions/${txId}`);
  const t = data.transaction;
  const bal = data.party_balance ? Number(data.party_balance.balance) : null;
  const txCur = t.currency_symbol || (STATE.settings && STATE.settings.currency) || "ر.ي";
  const balText = bal === null ? "" : formatBalByCurrency(data.party_balance, txCur);
  const title = TX_LABELS[t.tx_type] || "سند مالي";

  const shareText =
    `${STATE.settings.shop_name}\n` +
    `${title} رقم #${t.id}\n` +
    `الاسم: ${t.party_name || "عام"}\n` +
    `التاريخ والوقت: ${formatDaftarDateTime(t.date, t.created_at)}\n` +
    `المبلغ: ${moneyIn(t.amount, txCur)}\n` +
    `طريقة الدفع: ${METHOD_LABELS[t.payment_method] || t.payment_method}\n` +
    `المحصّل / أمين الصندوق: ${t.created_by_name || (STATE.authUser && STATE.authUser.display_name) || STATE.settings.owner_name || "—"}\n` +
    (t.description ? `البيان: ${t.description}\n` : "") +
    (balText ? `الرصيد الحالي: ${balText}\n` : "") +
    (STATE.settings.invoice_footer || "");

  const waUrl = buildWaUrl(t.party_phone, shareText);
  const smsUrl = buildSmsUrl(t.party_phone, shareText);

  document.getElementById("txViewTitle").textContent = `${title} #${t.id}`;
  document.getElementById("txViewBody").innerHTML = `
    ${buildDocHeader(title + ' #' + t.id)}
    <div class="inv-summary" style="margin-top:0;">
      <div class="inv-sum-line"><span>رقم السند</span><strong>#${t.id}</strong></div>
      <div class="inv-sum-line"><span>التاريخ والوقت</span><strong>${esc(formatDaftarDateTime(t.date, t.created_at))}</strong></div>
      <div class="inv-sum-line"><span>الاسم</span><strong>${esc(t.party_name || "عام")}</strong></div>
      ${t.party_phone ? `<div class="inv-sum-line"><span>الهاتف / واتساب</span><strong dir="ltr">${esc(t.party_phone)}</strong></div>` : ""}
      <div class="inv-sum-line"><span>طريقة الدفع</span><strong>${esc(METHOD_LABELS[t.payment_method] || t.payment_method)}</strong></div>
      <div class="inv-sum-line"><span>المحصّل / أمين الصندوق</span><strong>${esc(t.created_by_name || (STATE.authUser && STATE.authUser.display_name) || STATE.settings.owner_name || "—")}${t.shift_id ? " (وردية #" + t.shift_id + ")" : ""}</strong></div>
      ${t.description ? `<div class="inv-sum-line"><span>البيان</span><strong>${esc(t.description)}</strong></div>` : ""}
      <div class="inv-tafqeet-box">${esc(typeof tafqeetAr === "function" ? tafqeetAr(t.amount, curFullAr(txCur)) : "")}</div>
      ${bal !== null ? `<div class="inv-extra-detail" style="margin-top:6px;font-size:12px;border-top:1px dashed var(--border,#334155);padding-top:6px;">
        <div class="inv-sum-line"><span>الرصيد الحالي</span><strong>${esc(balText)}</strong></div>
      </div>` : ""}
      <div class="inv-qr-wrap">
        <div style="line-height:1.6;">
          <div><strong>رمز تحقق السند</strong></div>
          <div class="text-muted">TX-#${t.id} • ${esc(formatDaftarDateTime(t.date, t.created_at))}</div>
        </div>
        ${typeof buildOfflineVerifySvg === "function" ? buildOfflineVerifySvg(`TX-${t.id}|${t.amount}|${t.date}`) : ""}
      </div>
      <div class="inv-sum-line total"><span>المبلغ</span><strong class="${t.direction==='debit'?'text-debit':'text-credit'}">${moneyIn(t.amount, txCur)}</strong></div>
      ${balText ? `<div class="inv-sum-line"><span>صافي الرصيد بعد الحركة</span><strong>${esc(balText)}</strong></div>` : ""}
    </div>
    <table style="width:100%;border-collapse:separate;border-spacing:16px 0;margin-top:18px;table-layout:fixed;break-inside:avoid;">
      <tbody><tr>
        <td style="width:50%;border:1px dashed #86efac;border-radius:6px;padding:8px;text-align:center;">
          <div style="font-size:11.5px;font-weight:800;color:#0d5c2f;">مدير الحسابات</div>
          <div style="margin:26px auto 0;border-top:1.2px solid #0d5c2f;width:72%;padding-top:3px;font-size:10px;color:#475569;">التوقيع والختم</div>
        </td>
        <td style="width:50%;border:1px dashed #86efac;border-radius:6px;padding:8px;text-align:center;">
          <div style="font-size:11.5px;font-weight:800;color:#0d5c2f;">المدير العام</div>
          <div style="margin:26px auto 0;border-top:1.2px solid #0d5c2f;width:72%;padding-top:3px;font-size:10px;color:#475569;">التوقيع والختم</div>
        </td>
      </tr></tbody>
    </table>
    <div style="text-align:center;font-size:12.5px;margin-top:12px;" class="text-muted">${esc(STATE.settings.invoice_footer || "")}</div>
    
  `;

  document.getElementById("txViewFooter").innerHTML = `
    <a class="btn btn-whatsapp btn-sm" href="${waUrl}" target="_blank" style="text-decoration:none;">واتساب</a>
    <a class="btn btn-secondary btn-sm" href="${smsUrl}" style="text-decoration:none;">💬 SMS</a>
    <button class="btn btn-secondary btn-sm" onclick="printThermal()">🧾 حراري</button>
      <button class="btn btn-success btn-sm" onclick="shareActiveModalText(this)">📤 مشاركة</button>
      <button class="btn btn-primary btn-sm" onclick="exportActiveModalHtml(this)">💾 حفظ مستند</button>
    <button class="btn btn-secondary btn-sm" onclick="printActiveModal()">🖨️ طباعة</button>
    <button class="btn btn-secondary btn-sm" onclick="openEditTxModal(${t.id})">✏️ تعديل</button>
    <button class="btn btn-primary btn-sm" onclick="closeModal('txViewModal')">إغلاق</button>
  `;
  openModal("txViewModal");
}

async function openTxModal(defaultType = "collection", partyId = null) {
  await fetchAllParties();
  if (!STATE.parties.length) {
    toast("أضف عميلاً أو مورداً أولاً");
    return openPartyModal();
  }
  document.getElementById("txType").value = defaultType;
  document.getElementById("txParty").innerHTML = STATE.parties.map((p) =>
    `<option value="${p.id}" ${partyId == p.id ? "selected" : ""}>${esc(p.name)}</option>`
  ).join("");
  document.getElementById("txAmount").value = "";
  document.getElementById("txDate").value = todayISO();
  document.getElementById("txDesc").value = "";
  openModal("txModal");
}

async function saveTx() {
  try {
    const res = await api("/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        tx_type: document.getElementById("txType").value,
        party_id: Number(document.getElementById("txParty").value),
        amount: Number(document.getElementById("txAmount").value || 0),
        date: document.getElementById("txDate").value,
        currency_id: Number(document.getElementById("txCurr")?.value || 1),
        payment_method: document.getElementById("txMethod").value,
        description: document.getElementById("txDesc").value.trim(),
      }),
    });
    closeModal("txModal");
    toast("تم تسجيل السند بنجاح");
    loadTransactions();
    loadDashboard();
    viewTransaction(res.id);
  } catch (e) { toast(e.message); }
}

async function deleteTx(id) {
  if (!(await daftarConfirm("هل تريد حذف هذا السند / القيد؟", { danger: true }))) return;
  try {
    await api(`/api/transactions/${id}`, { method: "DELETE" });
    toast("تم الحذف");
    loadTransactions();
    loadDashboard();
  } catch (e) { toast(e.message); }
}

/* Products */
async function fetchAllProducts() {
  const data = await api("/api/products");
  STATE.products = data.products;
  return data.products;
}

async function loadProducts() {
  const q = encodeURIComponent(document.getElementById("prodSearch").value.trim());
  const data = await api(`/api/products?q=${q}`);
  const el = document.getElementById("productsTable");
  if (!data.products.length) {
    el.innerHTML = `<div class="empty">لا توجد أصناف محفوظة بعد. يمكنك إضافتها لاختيارها بسرعة في الفواتير.</div>`;
    return;
  }
  el.innerHTML = `
    <table>
      <thead><tr><th>الصنف</th><th>الوحدة</th><th>سعر البيع</th><th>سعر الشراء</th><th>المخزون</th><th>إجراء</th></tr></thead>
      <tbody>
        ${data.products.map((pr) => `
          <tr>
            <td><strong>${esc(pr.name)}</strong></td>
            <td>${esc(pr.unit)}</td>
            <td class="text-credit">${money(pr.sale_price)}</td>
            <td>${money(pr.cost_price)}</td>
            <td><span class="badge ${Number(pr.stock_qty ?? pr.stock ?? 0) <= Number(pr.min_stock ?? 5) ? 'badge-warning' : 'badge-neutral'}">${fmt(pr.stock_qty ?? pr.stock ?? 0)}</span></td>
            <td>
              <button class="btn btn-secondary btn-sm" onclick='openProductModal(${JSON.stringify(pr).replace(/'/g,"&#39;")})'>تعديل</button>
              <button class="btn btn-danger btn-sm" onclick="deleteProduct(${pr.id})">حذف</button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function openProductModal(pr = null) {
  document.getElementById("prId").value = pr ? pr.id : "";
  document.getElementById("prodModalTitle").textContent = pr ? "تعديل صنف" : "إضافة صنف";
  document.getElementById("prName").value = pr ? pr.name : "";
  document.getElementById("prUnit").value = pr ? pr.unit : "حبة";
  document.getElementById("prSale").value = pr ? pr.sale_price : 0;
  document.getElementById("prCost").value = pr ? pr.cost_price : 0;
  if (document.getElementById("prWholesale")) document.getElementById("prWholesale").value = pr ? Number(pr.wholesale_price || 0) : 0;
  document.getElementById("prStock").value = pr ? pr.stock : 0;
  if (document.getElementById("prMinStock")) document.getElementById("prMinStock").value = pr && pr.min_stock != null ? pr.min_stock : 5;
  if (document.getElementById("prBarcode")) document.getElementById("prBarcode").value = pr ? (pr.barcode || "") : "";
  openModal("productModal");
}

async function saveProduct() {
  const id = document.getElementById("prId").value;
  const payload = {
    name: document.getElementById("prName").value.trim(),
    unit: document.getElementById("prUnit").value.trim() || "حبة",
    sale_price: Number(document.getElementById("prSale").value || 0),
    cost_price: Number(document.getElementById("prCost").value || 0),
    wholesale_price: Number(document.getElementById("prWholesale")?.value || 0),
    stock: Number(document.getElementById("prStock").value || 0),
    min_stock: Number(document.getElementById("prMinStock")?.value || 5),
    barcode: (document.getElementById("prBarcode")?.value || "").trim(),
  };
  try {
    if (id) {
      await api(`/api/products/${id}`, { method: "PUT", body: JSON.stringify(payload) });
    } else {
      await api("/api/products", { method: "POST", body: JSON.stringify(payload) });
    }
    closeModal("productModal");
    toast("تم حفظ الصنف");
    loadProducts();
  } catch (e) { toast(e.message); }
}

async function deleteProduct(id) {
  if (!(await daftarConfirm("هل أنت متأكد من حذف هذا الصنف؟", { danger: true }))) return;
  await api(`/api/products/${id}`, { method: "DELETE" });
  loadProducts();
}

/* Invoices */
function setInvFilter(btn, type, status) {
  document.querySelectorAll("#invFilterChips .chip").forEach((c) => c.classList.remove("active"));
  btn.classList.add("active");
  STATE.invFilter = { type, status };
  loadInvoices();
}

async function loadInvoices() {
  const q = encodeURIComponent(document.getElementById("invSearch").value.trim());
  const { type, status } = STATE.invFilter;
  const data = await api(`/api/invoices?type=${type}&status=${status}&q=${q}`);
  const el = document.getElementById("invoicesTable");
  if (!data.invoices.length) {
    el.innerHTML = `<div class="empty">لا توجد فواتير مطابقة</div>`;
    return;
  }
  const stBadge = {
    paid: `<span class="badge badge-credit">مدفوعة</span>`,
    partial: `<span class="badge badge-warning">جزئية</span>`,
    credit: `<span class="badge badge-debit">آجلة</span>`,
  };
  el.innerHTML = `
    <table>
      <thead><tr><th>رقم الفاتورة</th><th>النوع</th><th>الجهة</th><th>التاريخ والوقت</th><th>الصافي</th><th>الحالة</th></tr></thead>
      <tbody>
        ${data.invoices.map((inv) => `
          <tr style="cursor:pointer;" onclick="viewInvoice(${inv.id})">
            <td><strong>${esc(inv.invoice_no)}</strong></td>
            <td><span class="badge ${inv.type==='sale'?'badge-credit':'badge-neutral'}">${inv.type==='sale'?'بيع':'شراء'}</span></td>
            <td>${esc(inv.party_name)}</td>
            <td style="white-space:nowrap;">${esc(formatDaftarDateTime(inv.date, inv.created_at))}</td>
            <td><strong>${fmt(inv.total)} ${esc(inv.currency_symbol || STATE.settings.currency || "ر.ي")}</strong></td>
            <td>${stBadge[inv.payment_status] || inv.payment_status}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

async function openInvoiceModal(type = "sale", partyId = null) {
  await Promise.all([fetchAllParties(), fetchAllProducts()]);
  document.getElementById("invType").value = type;
  document.getElementById("invModalTitle").textContent = {sale:"فاتورة بيع جديدة", purchase:"فاتورة شراء جديدة", sale_return:"فاتورة مرتجع بيع", purchase_return:"فاتورة مرتجع شراء"}[type] || "فاتورة جديدة";
  document.getElementById("invPartyLabel").textContent = type === "sale" ? "العميل (اختياري للنقدي)" : "المورد (اختياري للنقدي)";

  const defaultOption = `<option value="">${type === "sale" ? "— عميل نقدي —" : "— مورد نقدي —"}</option>`;
  document.getElementById("invParty").innerHTML = defaultOption + STATE.parties.map((p) =>
    `<option value="${p.id}" ${partyId == p.id ? "selected" : ""}>${esc(p.name)}</option>`
  ).join("");

  document.getElementById("productsDatalist").innerHTML = STATE.products.map((pr) =>
    `<option value="${esc(pr.name)}"></option>`
  ).join("");

  document.getElementById("invDate").value = todayISO();
  document.getElementById("invDiscount").value = 0;
  document.getElementById("invPaid").value = 0;
  document.getElementById("invNotes").value = "";
  document.getElementById("invItemsContainer").innerHTML = "";
  addInvRow();
  recalcInvoice();
  openModal("invoiceModal");
}

function addInvRow() {
  const c = document.getElementById("invItemsContainer");
  const row = document.createElement("div");
  row.className = "inv-item-row";
  row.innerHTML = `
    <input class="input item-name" list="productsDatalist" placeholder="اسم الصنف" oninput="onInvProductPick(this)" />
    <input class="input item-qty" type="number" step="0.01" value="1" placeholder="الكمية" oninput="recalcInvoice()" />
    <input class="input item-price" type="number" step="0.01" value="0" placeholder="السعر" oninput="recalcInvoice()" />
    <button class="btn btn-danger btn-sm" type="button" onclick="this.parentElement.remove();recalcInvoice()">✕</button>
  `;
  c.appendChild(row);
}

function onInvProductPick(input) {
  const name = input.value.trim();
  const pr = STATE.products.find((p) => p.name === name || (p.barcode && p.barcode === name));
  if (pr) {
    const row = input.parentElement;
    const invType = document.getElementById("invType").value;
    row.querySelector(".item-name").value = pr.name;
    row.querySelector(".item-price").value = (invType === "sale" || invType === "sale_return") ? pr.sale_price : pr.cost_price;
    row.dataset.productId = pr.id;
  } else {
    input.parentElement.dataset.productId = "";
  }
  recalcInvoice();
}

function recalcInvoice() {
  let subtotal = 0;
  document.querySelectorAll("#invItemsContainer .inv-item-row").forEach((r) => {
    const q = Number(r.querySelector(".item-qty").value || 0);
    const p = Number(r.querySelector(".item-price").value || 0);
    subtotal += q * p;
  });
  const discount = Number(document.getElementById("invDiscount").value || 0);
  const total = Math.max(0, subtotal - discount);
  const paid = Number(document.getElementById("invPaid").value || 0);
  const remain = Math.max(0, total - paid);

  document.getElementById("invSubtotal").textContent = money(subtotal);
  document.getElementById("invDiscountShow").textContent = money(discount);
  document.getElementById("invTotalShow").textContent = money(total);
  document.getElementById("invRemainShow").textContent = money(remain);
  return total;
}

function setInvPaidMode(mode) {
  const total = recalcInvoice();
  document.getElementById("invPaid").value = mode === "full" ? total : 0;
  recalcInvoice();
}

async function saveInvoice() {
  const items = [];
  document.querySelectorAll("#invItemsContainer .inv-item-row").forEach((r) => {
    const product_name = r.querySelector(".item-name").value.trim();
    const qty = Number(r.querySelector(".item-qty").value || 0);
    const unit_price = Number(r.querySelector(".item-price").value || 0);
    if (product_name && qty > 0) {
      items.push({
        product_id: r.dataset.productId ? Number(r.dataset.productId) : null,
        product_name, qty, unit_price
      });
    }
  });
  try {
    const res = await api("/api/invoices", {
      method: "POST",
      body: JSON.stringify({
        type: document.getElementById("invType").value,
        party_id: document.getElementById("invParty").value || null,
        date: document.getElementById("invDate").value,
        discount: Number(document.getElementById("invDiscount").value || 0),
        currency_id: Number(document.getElementById("invCurr")?.value || 1),
        paid_amount: Number(document.getElementById("invPaid").value || 0),
        notes: document.getElementById("invNotes").value.trim(),
        items,
      }),
    });
    closeModal("invoiceModal");
    toast(`تم حفظ الفاتورة رقم ${res.invoice_no}`);
    loadInvoices();
    loadDashboard();
    viewInvoice(res.id);
  } catch (e) { toast(e.message); }
}

async function viewInvoice(invId) {
  const data = await api(`/api/invoices/${invId}`);
  const inv = data.invoice;
  const invCur = inv.currency_symbol || (STATE.settings && STATE.settings.currency) || "ر.ي";
  const remain = Math.max(0, Number(inv.total) - Number(inv.paid_amount));
  const typeLabel = {sale:"فاتورة بيع", purchase:"فاتورة شراء", sale_return:"مرتجع بيع", purchase_return:"مرتجع شراء"}[inv.type] || inv.type;

  const itemsText = data.items.map((i) => `- ${i.product_name}: ${fmt(i.qty)} × ${fmt(i.unit_price)} = ${fmt(i.line_total)}`).join("\n");
  const shareText =
    `${STATE.settings.shop_name}\n` +
    `${typeLabel} رقم ${inv.invoice_no}\n` +
    `الجهة: ${inv.party_name}\n` +
    `التاريخ والوقت: ${formatDaftarDateTime(inv.date, inv.created_at)}\n` +
    `---\n${itemsText}\n---\n` +
    `الصافي: ${money(inv.total)}\n` +
    `المدفوع: ${money(inv.paid_amount)}\n` +
    `المتبقي: ${money(remain)}\n` +
    (inv.created_by_name ? `المستخدم: ${inv.created_by_name}\n` : "") +
    (STATE.settings.invoice_footer || "");

  const waUrl = buildWaUrl(inv.party_phone, shareText);
  const smsUrl = buildSmsUrl(inv.party_phone, shareText);

  document.getElementById("invViewTitle").textContent = `${typeLabel} — ${inv.invoice_no}`;
  document.getElementById("invViewBody").innerHTML = `
    ${buildDocHeader(typeLabel + ' — ' + inv.invoice_no)}
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:13.5px;margin-bottom:10px;">
      <div><strong>الجهة:</strong> ${esc(inv.party_name)}</div>
      <div><strong>التاريخ والوقت:</strong> ${esc(formatDaftarDateTime(inv.date, inv.created_at))}</div>
      ${inv.created_by_name ? `<div><strong>المستخدم:</strong> ${esc(inv.created_by_name)}</div>` : ""}
    </div>
    <div class="table-wrap">
      <table style="width:100%;min-width:560px;border-collapse:collapse;table-layout:fixed;">
        <thead><tr>
          <th style="width:5%;text-align:center;padding:5px 2px;">م</th>
          <th style="width:37%;text-align:right;padding:5px 6px;">البيان</th>
          <th style="width:9%;text-align:center;padding:5px 2px;">الوحدة</th>
          <th style="width:13%;text-align:center;padding:5px 2px;">سعر الوحدة</th>
          <th style="width:8%;text-align:center;padding:5px 2px;">الكمية</th>
          <th style="width:16%;text-align:center;padding:5px 2px;">الإجمالي الكلي</th>
          <th style="width:12%;text-align:center;padding:5px 2px;">ملاحظات</th>
        </tr></thead>
        <tbody>
          ${data.items.map((i, idx) => `<tr>
            <td style="text-align:center;padding:4px 2px;">${idx + 1}</td>
            <td style="text-align:right;font-weight:700;padding:4px 6px;word-break:break-word;overflow-wrap:anywhere;white-space:normal;line-height:1.35;">${esc(i.product_name || "")}</td>
            <td style="text-align:center;white-space:nowrap;">${esc(i.unit || "قطعة")}</td>
            <td style="text-align:center;white-space:nowrap;">${fmt(i.unit_price || 0)}</td>
            <td style="text-align:center;white-space:nowrap;">${fmt(i.qty || 0)}</td>
            <td style="text-align:center;font-weight:800;white-space:nowrap;">${fmt(i.line_total || (Number(i.qty || 0) * Number(i.unit_price || 0)))}</td>
            <td style="text-align:right;font-size:9.5px;">${i.note ? esc(i.note) : ""}</td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>
    <div class="inv-summary">
      <div class="inv-sum-line"><span>الإجمالي الفرعي</span><strong>${moneyIn(inv.subtotal, invCur)}</strong></div>
      <div class="inv-sum-line"><span>الخصم</span><strong>${moneyIn(inv.discount, invCur)}</strong></div>
      <div class="inv-sum-line total"><span>الصافي</span><strong>${moneyIn(inv.total, invCur)}</strong></div>
      <div class="inv-tafqeet-box">${esc(typeof tafqeetAr === "function" ? tafqeetAr(inv.total, curFullAr(invCur)) : "")}</div>
      ${data.party_balance ? `
      <div class="inv-extra-detail" style="margin-top:6px;font-size:12px;border-top:1px dashed var(--border,#334155);padding-top:6px;">
        <div class="inv-sum-line"><span>الرصيد الحالي</span><strong>${formatBalByCurrency(data.party_balance, invCur)}</strong></div>
      </div>` : ""}
      <div class="inv-qr-wrap">
        <div style="line-height:1.6;">
          <div><strong>رمز تحقق الفاتورة</strong></div>
          <div class="text-muted">${esc(inv.invoice_no)} • ${esc(formatDaftarDateTime(inv.date, inv.created_at))}</div>
          <div class="text-muted">مركز بذرة نجاح للإستشارات والخدمات الزراعية</div>
        </div>
        ${typeof buildOfflineVerifySvg === "function" ? buildOfflineVerifySvg(`${inv.invoice_no}|${inv.total}|${inv.date}`) : ""}
      </div>
      <div class="inv-sum-line"><span>المدفوع</span><strong class="text-credit">${moneyIn(inv.paid_amount, invCur)}</strong></div>
      <div class="inv-sum-line"><span>المتبقي</span><strong class="text-debit">${moneyIn(remain, invCur)}</strong></div>
    </div>
    <div style="text-align:center;font-size:12.5px;margin-top:12px;" class="text-muted">${esc(STATE.settings.invoice_footer || "")}</div>
    
  `;
  document.getElementById("invViewFooter").innerHTML = `
    <button class="btn btn-danger btn-sm" style="margin-left:auto;" onclick="deleteInvoice(${inv.id})">حذف</button>
    <a class="btn btn-whatsapp btn-sm" href="${waUrl}" target="_blank" style="text-decoration:none;">واتساب</a>
    <a class="btn btn-secondary btn-sm" href="${smsUrl}" style="text-decoration:none;">💬 SMS</a>
    <button class="btn btn-secondary btn-sm" onclick="printThermal()">🧾 حراري</button>
      <button class="btn btn-success btn-sm" onclick="shareActiveModalText(this)">📤 مشاركة</button>
      <button class="btn btn-primary btn-sm" onclick="exportActiveModalHtml(this)">💾 حفظ مستند</button>
    <button class="btn btn-secondary btn-sm" onclick="printActiveModal()">🖨️ طباعة</button>
    <button class="btn btn-secondary btn-sm" onclick="openEditInvModal(${inv.id})">✏️ تعديل</button>
    <button class="btn btn-primary btn-sm" onclick="closeModal('invViewModal')">إغلاق</button>
  `;
  openModal("invViewModal");
}

async function deleteInvoice(id) {
  if (!(await daftarConfirm("سيتم حذف الفاتورة وقيودها المحاسبية واستعادة المخزون.\nهل أنت متأكد؟", { danger: true }))) return;
  await api(`/api/invoices/${id}`, { method: "DELETE" });
  closeModal("invViewModal");
  toast("تم حذف الفاتورة");
  loadInvoices();
  loadDashboard();
}

/* Init */
window.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  const ok = await checkAuthAndBoot();
  if (!ok) return;
  await loadCurrencies();
  await loadSettings();
  await loadDashboard();
});


// =========================================================
// Phase 4: PWA Install, Offline Indicator & Sync Status
// =========================================================
let deferredInstallPrompt = null;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const b1 = document.getElementById("btnInstallPwa");
  const b2 = document.getElementById("btnInstallPwaSettings");
  if (b1) b1.style.display = "inline-flex";
  if (b2) b2.style.display = "inline-flex";
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  const b1 = document.getElementById("btnInstallPwa");
  const b2 = document.getElementById("btnInstallPwaSettings");
  if (b1) b1.style.display = "none";
  if (b2) b2.style.display = "none";
  if (typeof toast === "function") toast("تم تثبيت التطبيق على جهازك");
});

async function installPwa() {
  if (!deferredInstallPrompt) {
    if (typeof openModal === "function") openModal("pwaInstallModal");
    else if (typeof toast === "function") toast("من قائمة المتصفح اختر: إضافة إلى الشاشة الرئيسية");
    return;
  }
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  const b1 = document.getElementById("btnInstallPwa");
  if (b1) b1.style.display = "none";
}

function updateOnlineBanner() {
  const banner = document.getElementById("offlineBanner");
  if (!banner) return;
  banner.style.display = navigator.onLine ? "none" : "block";
}
window.addEventListener("online", updateOnlineBanner);
window.addEventListener("offline", updateOnlineBanner);
updateOnlineBanner();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  });
}

async function checkSyncStatus() {
  const box = document.getElementById("syncStatusBox");
  if (!box) return;
  box.textContent = "جاري الفحص...";
  try {
    const res = await fetch("/api/sync/status");
    const d = await res.json();
    if (!d.ok) {
      box.textContent = d.error || "تعذر جلب الحالة";
      return;
    }
    const c = d.counts || {};
    const kb = ((d.db_size_bytes || 0) / 1024).toFixed(1);
    box.textContent = `الإصدار: ${d.schema_version} | الحجم: ${kb} KB | العملاء: ${c.parties || 0} | الحركات: ${c.transactions || 0} | الفواتير: ${c.invoices || 0} | الأصناف: ${c.products || 0} | المصروفات: ${c.expenses || 0}`;
  } catch (err) {
    box.textContent = "أنت غير متصل بالسيرفر حالياً";
  }
}


// =========================================================
// Phase 5: Login Toggle, Licensing, Payment Methods & Copyright
// =========================================================
let currentLicenseInfo = null;

function toggleLoginPassword() {
  const inp = document.getElementById("loginPin");
  if (!inp) return;
  inp.type = inp.type === "password" ? "text" : "password";
}

async function loadLicenseInfo() {
  const devEl = document.getElementById("licDeviceId");
  if (!devEl) return;
  try {
    const res = await fetch("/api/license");
    const d = await res.json();
    if (!d.ok || !d.license) return;
    const lic = d.license;
    currentLicenseInfo = lic;
    devEl.textContent = lic.device_id || "-";
    document.getElementById("licPlanLabel").textContent = lic.plan || "-";
    const expEl = document.getElementById("licExpiryLabel");
    if (lic.status === "active") {
      expEl.textContent = lic.expires_at ? `ساري حتى: ${lic.expires_at} (${lic.days_left} يوم)` : "مفعّل";
    } else if (lic.status === "trial") {
      expEl.textContent = `متبقي من الفترة التجريبية: ${lic.days_left} يوم`;
    } else {
      expEl.textContent = "انتهت الصلاحية — يرجى التفعيل";
    }
    const badge = document.getElementById("licStatusBadge");
    if (badge) {
      if (lic.status === "active") {
        badge.style.display = "inline-flex"; badge.textContent = "مفعّل ✓"; badge.style.background = "#059669"; badge.style.color = "#fff";
      } else if (lic.status === "expired") {
        badge.style.display = "inline-flex"; badge.textContent = "منتهي"; badge.style.background = "#dc2626"; badge.style.color = "#fff";
      } else {
        // Strictly hide trial badge & duration during the hidden free year
        badge.style.display = "none";
      }
    }
    const planBox = document.getElementById("licPlanStatusBox");
    if (planBox) {
      planBox.style.display = (lic.status === "expired") ? "block" : "none";
    }
    const pricesWrap = document.getElementById("licPlanPricesWrap");
    if (pricesWrap) {
      pricesWrap.style.display = (lic.status === "expired") ? "block" : "none";
    }
    document.getElementById("licPlanPricesView").textContent = lic.plan_prices || "";
    document.getElementById("licPaymentInfoView").textContent = lic.payment_info || "";
    const ep = document.getElementById("editPlanPrices");
    const ei = document.getElementById("editPaymentInfo");
    if (ep) ep.value = lic.plan_prices || "";
    if (ei) ei.value = lic.payment_info || "";
    const licCardEl = document.getElementById("licenseCard");
    if (licCardEl) {
      licCardEl.style.display = (lic.show_activation || window._forceShowLicenseCard) ? "block" : "none";
    }
    const activeBanner = document.getElementById("licActiveBanner");
    const actSection = document.getElementById("licActivationSection");
    if (lic.status === "active") {
      if (activeBanner) {
        activeBanner.style.display = "block";
        document.getElementById("licActivePlanText").textContent = `الباقة: ${lic.plan || "مفعّل"}`;
        const ownerParts = [];
        if (lic.license_owner) ownerParts.push(`مرخّص لـ: ${lic.license_owner}`);
        if (lic.license_phone) ownerParts.push(`هاتف: ${lic.license_phone}`);
        if (lic.license_address) ownerParts.push(`العنوان: ${lic.license_address}`);
        const expLine = lic.expires_at ? `ساري حتى: ${lic.expires_at} (${lic.days_left} يوم)` : "تفعيل دائم";
        document.getElementById("licActiveExpiryText").textContent = ownerParts.length ? `${expLine} — ${ownerParts.join(" | ")}` : expLine;
      }
      if (actSection) actSection.style.display = "none";
    } else {
      if (activeBanner) activeBanner.style.display = "none";
      if (actSection) actSection.style.display = "block";
    }
    if (typeof refreshCustomerBrandingUI === "function") refreshCustomerBrandingUI();
  } catch (e) {}
}

function copyDeviceId() {
  const txt = document.getElementById("licDeviceId")?.textContent || "";
  if (!txt || txt === "-") return;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(txt).then(() => toast("تم نسخ كود الجهاز: " + txt)).catch(() => toast(txt));
  } else {
    toast("كود الجهاز: " + txt);
  }
}

function requestActivationWa() {
  const dev = currentLicenseInfo?.device_id || "";
  const phone = "734579637";
  const waPhone = phone.startsWith("967") ? phone : "967" + phone.replace(/^0+/, "");
  const msg = encodeURIComponent(`السلام عليكم، أرغب في تفعيل برنامج دفتري (جلاكسي تك).\nكود الجهاز: ${dev}\nسأرسل لكم سند التحويل الآن.`);
  window.open(`https://wa.me/${waPhone}?text=${msg}`, "_blank");
}

function showLicResult(ok, html) {
  const box = document.getElementById("licResultBox");
  if (!box) return;
  box.style.display = "block";
  if (ok) {
    box.style.background = "rgba(5, 150, 105, 0.14)";
    box.style.border = "1px solid #059669";
    box.style.color = "#065f46";
  } else {
    box.style.background = "rgba(220, 38, 38, 0.12)";
    box.style.border = "1px solid #dc2626";
    box.style.color = "#991b1b";
  }
  box.innerHTML = html;
}

async function activateLicense() {
  const key = (document.getElementById("licKeyInput")?.value || "").trim().replace(/\s+/g, "");
  const owner = (document.getElementById("licOwnerInput")?.value || "").trim();
  if (!key) {
    showLicResult(false, "⚠️ يرجى لصق مفتاح التفعيل أولاً.");
    toast("يرجى إدخال مفتاح التفعيل");
    return;
  }
  showLicResult(true, "⏳ جاري التحقق من مفتاح التفعيل...");
  try {
    const res = await fetch("/api/license/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ license_key: key, owner_name: owner }),
    });
    const d = await res.json();
    if (!d.ok) {
      const errMsg = d.error || "مفتاح التفعيل غير صالح";
      showLicResult(false, `❌ الكود لا يعمل: ${errMsg}<br/>يرجى مراجعة الإدارة (واتساب: <span dir="ltr">734579637</span> • اتصال: <span dir="ltr">783303489</span>).`);
      toast("الكود لا يعمل — يرجى مراجعة الإدارة");
      return;
    }
    const lic = d.license || {};
    currentLicenseInfo = lic;
    const expTxt = lic.expires_at ? ` — ساري حتى <span dir="ltr">${lic.expires_at}</span>` : "";
    showLicResult(true, `✅ تم التفعيل بنجاح!<br/>الباقة: <strong>${lic.plan || "مفعّل"}</strong>${expTxt}`);
    toast(d.message || "تم التفعيل بنجاح");
    document.getElementById("licKeyInput").value = "";
    try { refreshCustomerBrandingUI(); } catch (e) {}
    await loadLicenseInfo();
    try { refreshCustomerBrandingUI(); } catch (e) {}
  } catch (e) {
    showLicResult(false, "❌ تعذر الاتصال بالسيرفر. تأكد أن البرنامج يعمل في Termux ثم أعد المحاولة.");
    toast("تعذر الاتصال بالسيرفر");
  }
}

async function savePaymentInfo() {
  const prices = document.getElementById("editPlanPrices")?.value || "";
  const info = document.getElementById("editPaymentInfo")?.value || "";
  try {
    const res = await fetch("/api/license/payment-info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan_prices: prices, payment_info: info }),
    });
    const d = await res.json();
    if (!d.ok) { toast(d.error || "تعذر الحفظ"); return; }
    closeModal("paymentEditModal");
    toast("تم حفظ طرق الدفع والأسعار");
    loadLicenseInfo();
  } catch (e) {
    toast("تعذر الاتصال بالسيرفر");
  }
}

window.addEventListener("load", () => {
  setTimeout(loadLicenseInfo, 300);
});


// =========================================================
// Customer Shop Logo Customization (unlocked when license active)
// App name & GALAXY -TEK logo always remain inside the app!
// =========================================================
function refreshCustomerBrandingUI() {
  const badge = document.getElementById("custBrandBadge");
  const uploadBtn = document.getElementById("btnCustLogoUpload");
  const inputEl = document.getElementById("custLogoInput");
  const clearBtn = document.getElementById("btnCustLogoClear");
  const preview = document.getElementById("custLogoPreview");
  const lockNote = document.getElementById("custLogoLockNote");
  if (!badge) return;

  const isActive = !!(currentLicenseInfo && currentLicenseInfo.status === "active");
  const shopLogo = (STATE.settings && STATE.settings.shop_logo) || "";

  if (preview) preview.src = (isActive && shopLogo) ? shopLogo : "./logo.jpg";
  if (isActive) {
    badge.textContent = "مفعّل ✓";
    badge.style.background = "#059669";
    badge.style.color = "#fff";
    if (uploadBtn) { uploadBtn.style.opacity = "1"; uploadBtn.style.pointerEvents = "auto"; uploadBtn.onclick = null; }
    if (inputEl) inputEl.disabled = false;
    if (lockNote) lockNote.style.display = "none";
    if (clearBtn) clearBtn.style.display = shopLogo ? "inline-flex" : "none";
  } else {
    badge.textContent = "متاح بعد التفعيل";
    badge.style.background = "#d97706";
    badge.style.color = "#fff";
    if (uploadBtn) {
      uploadBtn.style.opacity = "0.85";
      uploadBtn.style.pointerEvents = "auto";
      uploadBtn.onclick = function (ev) {
        if (!(currentLicenseInfo && currentLicenseInfo.status === "active")) {
          if (ev) { ev.preventDefault(); ev.stopPropagation(); }
          if (lockNote) {
            lockNote.style.display = "block";
            try { refreshLogoLockDeviceId(); } catch (e) {}
            try { lockNote.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
          }
          toast("🔒 تخصيص شعار المتجر متاح بعد تفعيل الاشتراك");
          return false;
        }
      };
    }
    if (inputEl) inputEl.disabled = true;
    if (lockNote) lockNote.style.display = "none";
    if (clearBtn) clearBtn.style.display = "none";
  }
}

function handleCustomerLogoUpload(inputEl) {
  if (!(currentLicenseInfo && currentLicenseInfo.status === "active")) {
    toast("يرجى تفعيل الاشتراك أولاً لتخصيص شعار متجرك");
    if (inputEl) inputEl.value = "";
    return;
  }
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function () {
    const img = new Image();
    img.onload = async function () {
      const maxSize = 240;
      let w = img.width, h = img.height;
      if (w > maxSize || h > maxSize) {
        if (w >= h) { h = Math.round(h * maxSize / w); w = maxSize; }
        else { w = Math.round(w * maxSize / h); h = maxSize; }
      }
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      const dataUri = canvas.toDataURL("image/png");
      try {
        await api("/api/settings", { method: "POST", body: JSON.stringify({ shop_logo: dataUri }) });
        STATE.settings.shop_logo = dataUri;
        refreshCustomerBrandingUI();
        toast("تم حفظ شعار متجرك للفواتير والكشوفات بنجاح");
      } catch (e) {
        toast("تعذر حفظ شعار المتجر");
      }
      inputEl.value = "";
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

async function clearCustomerLogo() {
  try {
    await api("/api/settings", { method: "POST", body: JSON.stringify({ shop_logo: "" }) });
    if (STATE.settings) STATE.settings.shop_logo = "";
    refreshCustomerBrandingUI();
    toast("تم حذف شعار المتجر");
  } catch (e) {
    toast("تعذر الحذف");
  }
}


async function detectTgChatId() {
  const token = (document.getElementById("setTgToken").value || "").trim();
  if (!token) { toast("أدخل Bot Token أولاً"); return; }
  toast("جاري جلب Chat ID من تيليجرام...");
  try {
    const res = await api("/api/backups/detect-telegram-chat", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    if (res && res.chat_id) {
      document.getElementById("setTgChatId").value = res.chat_id;
      await saveSettings();
      toast("تم جلب وحفظ Chat ID بنجاح: " + res.chat_id);
    }
  } catch (e) { toast(e.message); }
}


function openTermsModal(requireConsent) {
  const m = document.getElementById("termsGateModal");
  if (!m) return;
  document.getElementById("termsAgreeWrap").style.display = requireConsent ? "block" : "none";
  document.getElementById("termsCloseWrap").style.display = requireConsent ? "none" : "block";
  if (requireConsent) {
    const chk = document.getElementById("termsAgreeCheck");
    const btn = document.getElementById("btnAcceptTerms");
    if (chk) chk.checked = false;
    if (btn) btn.disabled = true;
  }
  m.style.display = "block";
}

async function acceptTermsAndContinue() {
  try {
    await api("/api/terms/accept", { method: "POST" });
  } catch (e) {}
  const m = document.getElementById("termsGateModal");
  if (m) m.style.display = "none";
  setTimeout(maybeShowQuickSetup, 350);
}

function rejectTermsAndExit() {
  try {
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.exitApp === "function") {
      window.DaftarNativeBridge.exitApp();
      return;
    }
  } catch (e) {}
  window.close();
}

// Show Terms & Disclaimer once after Splash Screen on first launch
setTimeout(async () => {
  try {
    const res = await api("/api/terms/status");
    if (res && !res.accepted) openTermsModal(true);
  } catch (e) {}
}, 2400);


async function loadSecuritySettings() {
  try {
    const res = await api("/api/security/status");
    const chk = document.getElementById("setAppLockEnabled");
    const lbl = document.getElementById("secLockStatusLabel");
    if (chk) chk.checked = !!res.enabled;
    if (lbl) lbl.textContent = res.enabled
      ? "الحالة: مفعّل 🔒 (تشفير النسخ: " + (res.backup_pin_set ? "مفعّل 🔐" : "غير مفعّل") + ")"
      : "الحالة: غير مفعّل (تشفير النسخ: " + (res.backup_pin_set ? "مفعّل 🔐" : "غير مفعّل") + ")";
  } catch (e) {}
}

async function saveSecuritySettings() {
  const backupPin = (document.getElementById("setBackupPin")?.value || "").trim();
  const lockEnabled = document.getElementById("setAppLockEnabled")?.checked ? "1" : "0";
  const lockPin = (document.getElementById("setAppLockPin")?.value || "").trim();
  if (lockPin && (lockPin.length < 4 || lockPin.length > 8)) {
    toast("رمز PIN يجب أن يكون بين 4 و 8 أرقام");
    return;
  }
  const payload = { app_lock_enabled: lockEnabled };
  if (backupPin || document.getElementById("setBackupPin")?.dataset.touched === "1") payload.backup_pin = backupPin;
  if (lockPin) payload.app_lock_pin = lockPin;
  try {
    await api("/api/security/save", { method: "POST", body: JSON.stringify(payload) });
    if (document.getElementById("setAppLockPin")) document.getElementById("setAppLockPin").value = "";
    await loadSecuritySettings();
    toast("تم حفظ إعدادات الأمان بنجاح");
  } catch (e) { toast(e.message); }
}

async function clearAppLockPin() {
  if (!confirm("هل تريد إلغاء رمز قفل التطبيق؟")) return;
  try {
    await api("/api/security/save", { method: "POST", body: JSON.stringify({ clear_app_lock_pin: true }) });
    await loadSecuritySettings();
    toast("تم إلغاء قفل التطبيق");
  } catch (e) { toast(e.message); }
}

function lockAppNow() {
  const ov = document.getElementById("appLockOverlay");
  if (!ov) return;
  const err = document.getElementById("unlockErrorMsg");
  const inp = document.getElementById("unlockPinInput");
  if (err) err.textContent = "";
  if (inp) inp.value = "";
  ov.style.display = "block";
}

async function unlockWithPin() {
  const inp = document.getElementById("unlockPinInput");
  const err = document.getElementById("unlockErrorMsg");
  const pin = (inp?.value || "").trim();
  if (!pin) { if (err) err.textContent = "أدخل رمز PIN"; return; }
  try {
    const res = await api("/api/security/verify", { method: "POST", body: JSON.stringify({ pin }) });
    if (res && res.ok) {
      document.getElementById("appLockOverlay").style.display = "none";
      if (err) err.textContent = "";
    } else {
      if (err) err.textContent = "رمز PIN غير صحيح";
      if (inp) inp.value = "";
    }
  } catch (e) { if (err) err.textContent = "خطأ في التحقق"; }
}

function unlockWithBiometric() {
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.promptDeviceCredential === "function") {
    window.DaftarNativeBridge.promptDeviceCredential("فتح تطبيق دفتري", "تحقق بالبصمة أو قفل الشاشة للمتابعة");
  } else {
    const err = document.getElementById("unlockErrorMsg");
    if (err) err.textContent = "البصمة متاحة داخل تطبيق الأندرويد فقط";
  }
}

window.onBiometricUnlockResult = function(ok, msg) {
  if (ok) {
    const ov = document.getElementById("appLockOverlay");
    if (ov) ov.style.display = "none";
  } else {
    const err = document.getElementById("unlockErrorMsg");
    if (err) err.textContent = msg || "تعذر التحقق بالبصمة";
  }
};

document.addEventListener("DOMContentLoaded", () => {
  const bp = document.getElementById("setBackupPin");
  if (bp) bp.addEventListener("input", () => { bp.dataset.touched = "1"; });
  setTimeout(loadSecuritySettings, 600);
});

setTimeout(async () => {
  try {
    const res = await api("/api/security/status");
    if (res && res.enabled) {
      lockAppNow();
      const b = document.getElementById("btnBiometricUnlock");
      if (b) b.style.display = res.device_secure ? "block" : "none";
    }
  } catch (e) {}
}, 2200);


async function openZReport() {
  try {
    const res = await api("/api/reports/zreport");
    if (res && res.ok) {
      const el = document.getElementById("zReportBody");
      if (el) el.textContent = res.text;
      const m = document.getElementById("zReportModal");
      if (m) m.style.display = "block";
    }
  } catch (e) { toast(e.message); }
}

async function sendZReportTelegram() {
  try {
    toast("جاري إرسال تقرير إقفال اليومية إلى تيليجرام...");
    const zr = await api("/api/reports/zreport");
    await api("/api/reports/zreport-telegram", { method: "POST", body: JSON.stringify({ text: zr.text }) });
    toast("✅ تم إرسال تقرير إقفال اليومية إلى تيليجرام بنجاح");
  } catch (e) { toast(e.message); }
}

async function handleBarcodePhoto(ev) {
  const file = ev && ev.target && ev.target.files ? ev.target.files[0] : null;
  if (!file) return;
  try {
    if (!("BarcodeDetector" in window)) {
      toast("متصفح هذا الهاتف لا يدعم قراءة الباركود التلقائي — أدخل الرقم يدوياً");
      return;
    }
    const bmp = await createImageBitmap(file);
    const detector = new BarcodeDetector();
    const codes = await detector.detect(bmp);
    if (codes && codes.length > 0 && codes[0].rawValue) {
      document.getElementById("prBarcode").value = codes[0].rawValue;
      toast("✅ تم قراءة الباركود: " + codes[0].rawValue);
    } else {
      toast("لم يتم التعرف على باركود واضح في الصورة — جرّب الاقتراب أكثر");
    }
  } catch (e) {
    toast("تعذر قراءة الباركود من الصورة");
  } finally {
    if (ev && ev.target) ev.target.value = "";
  }
}


function shareActiveModalText(btn) {
  const modal = btn && btn.closest ? btn.closest(".modal, .modal-backdrop") : null;
  const body = modal ? (modal.querySelector(".modal-body") || modal) : document.body;
  const text = (body.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
  const full = text + "\n\n📲 تحميل تطبيق دفتري:\n" + getAppDownloadUrl();
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.shareText === "function") {
    window.DaftarNativeBridge.shareText(full, "مشاركة مستند — دفتري");
  } else if (navigator.share) {
    navigator.share({ title: "دفتري", text: full }).catch(() => {});
  } else if (navigator.clipboard) {
    navigator.clipboard.writeText(full).then(() => toast("تم نسخ المستند للمشاركة"));
  }
}

function exportActiveModalHtml(btn) {
  const modal = btn && btn.closest ? btn.closest(".modal, .modal-backdrop") : null;
  const body = modal ? (modal.querySelector(".modal-body") || modal) : document.body;
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مستند — دفتري</title><style>body{font-family:system-ui,sans-serif;padding:18px;color:#0f172a;background:#fff;line-height:1.7}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #cbd5e1;padding:8px;text-align:right}th{background:#f1f5f9}.text-muted{color:#64748b}</style></head><body>${body.innerHTML}<hr style="margin-top:20px;border:none;border-top:1px solid #e2e8f0"><div style="text-align:center;font-size:11px;color:#64748b" dir="ltr">دفتري — جلاكسي تك | ${getAppDownloadUrl()}</div></body></html>`;
  const fname = "daftar_doc_" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".html";
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.saveHtmlToDownloads === "function") {
    const r = String(window.DaftarNativeBridge.saveHtmlToDownloads(html, fname) || "");
    if (r.startsWith("OK:")) { toast("✅ تم حفظ المستند في مجلد Download: " + fname); return; }
  }
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fname;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}


async function safeOpenStatementRow(txId, invoiceId) {
  try {
    if (invoiceId && Number(invoiceId) > 0) {
      await viewInvoice(invoiceId);
      closeModal("statementModal");
      return;
    }
    if (txId && Number(txId) > 0) {
      await viewTransaction(txId);
      closeModal("statementModal");
      return;
    }
    toast("لا توجد تفاصيل إضافية لهذا السجل");
  } catch (e) {
    toast(e.message || "تعذر فتح تفاصيل القيد");
  }
}

async function openEditTxModal(txId) {
  try {
    const data = await api(`/api/transactions/${txId}`);
    if (!data || !data.transaction) { toast("القيد غير موجود"); return; }
    const t = data.transaction;
    document.getElementById("editTxId").value = t.id;
    document.getElementById("editTxAmount").value = t.amount || 0;
    document.getElementById("editTxDate").value = String(t.date || t.tx_date || "").slice(0, 10);
    document.getElementById("editTxMethod").value = t.payment_method || "cash";
    document.getElementById("editTxDir").value = t.direction || "debit";
    document.getElementById("editTxDesc").value = t.description || t.notes || "";
    document.getElementById("editTxModal").style.display = "block";
  } catch (e) { toast(e.message || "تعذر فتح نافذة التعديل"); }
}

async function saveEditedTx() {
  const id = document.getElementById("editTxId").value;
  const amount = Number(document.getElementById("editTxAmount").value);
  if (!amount || amount <= 0) { toast("أدخل مبلغاً صحيحاً"); return; }
  try {
    await api(`/api/transactions/${id}`, {
      method: "PUT",
      body: JSON.stringify({
        amount,
        date: document.getElementById("editTxDate").value,
        payment_method: document.getElementById("editTxMethod").value,
        direction: document.getElementById("editTxDir").value,
        description: document.getElementById("editTxDesc").value,
      }),
    });
    document.getElementById("editTxModal").style.display = "none";
    toast("✅ تم تعديل القيد وحفظه بنجاح");
    await viewTransaction(id);
    if (typeof loadDashboard === "function") loadDashboard();
    if (typeof loadTransactions === "function") loadTransactions();
    if (typeof loadParties === "function") loadParties();
  } catch (e) { toast(e.message || "فشل تعديل القيد"); }
}

async function openEditInvModal(invId) {
  try {
    const data = await api(`/api/invoices/${invId}`);
    if (!data || !data.invoice) { toast("الفاتورة غير موجودة"); return; }
    const inv = data.invoice;
    document.getElementById("editInvId").value = inv.id;
    document.getElementById("editInvDate").value = String(inv.date || inv.invoice_date || "").slice(0, 10);
    document.getElementById("editInvTotal").value = inv.total || 0;
    document.getElementById("editInvDiscount").value = inv.discount || 0;
    document.getElementById("editInvPaid").value = inv.paid || 0;
    document.getElementById("editInvNotes").value = inv.notes || "";
    document.getElementById("editInvModal").style.display = "block";
  } catch (e) { toast(e.message || "تعذر فتح تعديل الفاتورة"); }
}

async function saveEditedInv() {
  const id = document.getElementById("editInvId").value;
  const total = Number(document.getElementById("editInvTotal").value);
  const discount = Number(document.getElementById("editInvDiscount").value || 0);
  const paid = Number(document.getElementById("editInvPaid").value || 0);
  if (isNaN(total) || total < 0) { toast("أدخل إجمالياً صحيحاً"); return; }
  try {
    await api(`/api/invoices/${id}`, {
      method: "PUT",
      body: JSON.stringify({
        date: document.getElementById("editInvDate").value,
        total,
        discount,
        paid,
        notes: document.getElementById("editInvNotes").value,
      }),
    });
    document.getElementById("editInvModal").style.display = "none";
    toast("✅ تم تعديل الفاتورة وتحديث الأرصدة بنجاح");
    await viewInvoice(id);
    if (typeof loadDashboard === "function") loadDashboard();
    if (typeof loadInvoices === "function") loadInvoices();
    if (typeof loadParties === "function") loadParties();
  } catch (e) { toast(e.message || "فشل تعديل الفاتورة"); }
}


function _normVer(v) {
  return String(v || "").trim().replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
}
function _isNewerVersion(remoteTag, localVer) {
  const r = _normVer(remoteTag);
  const l = _normVer(localVer);
  const len = Math.max(r.length, l.length);
  for (let i = 0; i < len; i++) {
    const a = r[i] || 0, b = l[i] || 0;
    if (a > b) return true;
    if (a < b) return false;
  }
  return false;
}

let _updCheckManual = false;
let _updCheckBusy = false;

function _getRealAppVersion() {
  if (window.DAFTAR_VERSION && window.DAFTAR_VERSION.version) {
    return String(window.DAFTAR_VERSION.version).trim();
  }
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.getAppVersionName === "function") {
    return String(window.DaftarNativeBridge.getAppVersionName() || "0").trim();
  }
  return "0";
}

window.onUpdateCheckResult = function (rawStr) {
  _updCheckBusy = false;
  const manual = _updCheckManual;
  try {
    const raw = String(rawStr || "");
    const verLbl = document.getElementById("appVersionLabel");
    const cur = _getRealAppVersion();
    if (!raw || raw.startsWith("ERR:")) {
      if (manual) toast(raw.replace(/^ERR:/, "") || "تعذر التحقق من التحديثات");
      return;
    }
    const info = JSON.parse(raw);
    if (!info || !info.ok) return;
    const tag = String(info.tag || "");
    if (verLbl) verLbl.textContent = `الإصدار الحالي: v${cur} | أحدث إصدار منشور: ${tag}`;
    if (_isNewerVersion(tag, cur)) {
      document.getElementById("updVersionsLabel").textContent = `الإصدار الحالي: v${cur}  ←  التحديث الجديد: ${tag}`;
      document.getElementById("updNotesBody").textContent = (info.body || info.name || "تحسينات وإصلاحات جديدة.").trim();
      const lnk = document.getElementById("updDownloadLink");
      if (lnk && info.url) lnk.href = info.url;
      document.getElementById("updateAvailableModal").style.display = "block";
    } else if (manual) {
      toast(`✅ تطبيقك محدّث إلى أحدث إصدار (v${cur})`);
    }
  } catch (e) {
    if (manual) toast("تعذر فحص التحديثات حالياً");
  }
};

function checkForAppUpdate(manual) {
  if (window.DAFTAR_VERSION && String(window.DAFTAR_VERSION.version || "").includes("SeedOfSuccess")) {
    if (manual && typeof toast === "function") toast("✅ نسختك الخاصة بمركز بذرة نجاح مستقلة ومحدثة");
    return;
  }
  try {
    const verLbl = document.getElementById("appVersionLabel");
    const cur = _getRealAppVersion();
    if (verLbl && cur) verLbl.textContent = "الإصدار الحالي: v" + cur;
    if (!window.DaftarNativeBridge) {
      if (manual) toast("فحص التحديثات متاح داخل تطبيق الأندرويد");
      return;
    }
    if (_updCheckBusy) {
      if (manual) toast("جاري التحقق بالفعل...");
      return;
    }
    _updCheckManual = !!manual;
    if (typeof window.DaftarNativeBridge.checkGitHubReleaseAsync === "function") {
      _updCheckBusy = true;
      if (manual) toast("جاري التحقق من وجود تحديثات...");
      window.DaftarNativeBridge.checkGitHubReleaseAsync("Abdullahalnahari/daftar-app");
      return;
    }
    if (manual) toast("يرجى تثبيت الإصدار v41+ لفحص التحديثات بدون تجمّد");
  } catch (e) {
    _updCheckBusy = false;
    if (manual) toast("تعذر فحص التحديثات حالياً");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => {
    const verLbl = document.getElementById("appVersionLabel");
    const cur = _getRealAppVersion();
    if (verLbl && cur) verLbl.textContent = "الإصدار الحالي: v" + cur;
  }, 800);
  // Silent non-blocking auto-check 15s after launch
  setTimeout(() => checkForAppUpdate(false), 15000);
});



/* ======= v2.02-PRO: Multi-Invoice POS Tabs (Hold / Park Waiting Bills) ======= */
const POS_TABS_KEY = "daftar_pos_tabs_v1";
let POS_TABS = [];
let POS_ACTIVE_TAB_IDX = 0;

function _posLoadTabs() {
  try {
    const raw = JSON.parse(localStorage.getItem(POS_TABS_KEY) || "null");
    if (Array.isArray(raw) && raw.length) {
      POS_TABS = raw;
      POS_ACTIVE_TAB_IDX = Math.min(POS_ACTIVE_TAB_IDX, POS_TABS.length - 1);
      return;
    }
  } catch (e) {}
  POS_TABS = [{ id: 1, label: "فاتورة #1", cart: [], party_id: "", discount: 0, pay_mode: "cash", tier: "retail" }];
  POS_ACTIVE_TAB_IDX = 0;
}
function _posSaveTabsToStorage() {
  try { localStorage.setItem(POS_TABS_KEY, JSON.stringify(POS_TABS)); } catch (e) {}
}
function _posSyncCurrentIntoTab() {
  if (!POS_TABS.length) _posLoadTabs();
  const t = POS_TABS[POS_ACTIVE_TAB_IDX];
  if (!t) return;
  t.cart = Array.isArray(POS_CART) ? POS_CART.map((x) => Object.assign({}, x)) : [];
  t.party_id = document.getElementById("posPartySelect")?.value || "";
  t.discount = Number(document.getElementById("posDiscount")?.value || 0);
  t.pay_mode = document.getElementById("posPayMode")?.value || "cash";
  t.tier = typeof POS_PRICE_TIER !== "undefined" ? POS_PRICE_TIER : "retail";
  _posSaveTabsToStorage();
}
function _posApplyTabToUI(idx) {
  if (!POS_TABS[idx]) return;
  POS_ACTIVE_TAB_IDX = idx;
  const t = POS_TABS[idx];
  POS_CART = Array.isArray(t.cart) ? t.cart.map((x) => Object.assign({}, x)) : [];
  const pSel = document.getElementById("posPartySelect");
  if (pSel) pSel.value = t.party_id || "";
  const dInp = document.getElementById("posDiscount");
  if (dInp) dInp.value = t.discount ? String(t.discount) : "";
  const mSel = document.getElementById("posPayMode");
  if (mSel) mSel.value = t.pay_mode || "cash";
  if (typeof setPosPriceTier === "function" && t.tier) {
    try { setPosPriceTier(t.tier); } catch (e) {}
  }
  renderPosTabsBar();
  renderPosCart();
}
function renderPosTabsBar() {
  const bar = document.getElementById("posTabsBar");
  if (!bar) return;
  if (!POS_TABS.length) _posLoadTabs();
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const pSel = document.getElementById("posPartySelect");
  const partyNameOf = (pid) => {
    if (!pid || !pSel) return "";
    const opt = Array.from(pSel.options || []).find((o) => String(o.value) === String(pid));
    return opt ? opt.textContent.trim() : "";
  };
  bar.innerHTML = POS_TABS.map((t, i) => {
    const isAct = i === POS_ACTIVE_TAB_IDX;
    const itemsArr = isAct ? POS_CART : (t.cart || []);
    const sub = itemsArr.reduce((s, c) => s + Number(c.qty || 0) * Number(c.unit_price || 0), 0);
    const disc = isAct ? Number(document.getElementById("posDiscount")?.value || 0) : Number(t.discount || 0);
    const tot = Math.max(0, sub - disc);
    const cnt = itemsArr.reduce((s, c) => s + Number(c.qty || 0), 0);
    const pName = partyNameOf(isAct ? (pSel?.value || "") : (t.party_id || ""));
    const lbl = pName ? `${t.label} • ${pName}` : t.label;
    return `
      <div style="display:inline-flex;align-items:center;gap:5px;flex-shrink:0;border-radius:9px;padding:5px 8px;border:1.5px solid ${isAct ? "#10b981" : "var(--border,#334155)"};background:${isAct ? "rgba(16,185,129,0.16)" : "var(--bg,#07111e)"};cursor:pointer;">
        <button type="button" onclick="posSwitchTab(${i})" style="background:none;border:0;color:var(--text,#f8fafc);text-align:right;cursor:pointer;padding:0;line-height:1.25;">
          <div style="font-size:11.5px;font-weight:900;white-space:nowrap;">${isAct ? "🟢 " : "⏳ "}${esc(lbl)}</div>
          <div style="font-size:10px;color:${cnt ? "#34d399" : "var(--muted,#94a3b8)"};white-space:nowrap;">${cnt ? `${cnt} صنف • ${fmt(tot)} ${esc(curr)}` : "فارغة"}</div>
        </button>
        ${POS_TABS.length > 1 ? `<button type="button" title="إغلاق الفاتورة" onclick="posCloseTab(${i})" style="background:rgba(239,68,68,0.2);color:#f87171;border:0;border-radius:6px;width:20px;height:20px;line-height:20px;font-size:11px;font-weight:900;cursor:pointer;padding:0;">✕</button>` : ""}
      </div>`;
  }).join("");
}
function posSwitchTab(idx) {
  if (idx === POS_ACTIVE_TAB_IDX) return;
  _posSyncCurrentIntoTab();
  _posApplyTabToUI(idx);
}
function posNewTab() {
  _posSyncCurrentIntoTab();
  const nextNo = POS_TABS.reduce((m, t) => Math.max(m, Number(t.id || 0)), 0) + 1;
  POS_TABS.push({ id: nextNo, label: `فاتورة #${nextNo}`, cart: [], party_id: "", discount: 0, pay_mode: "cash", tier: "retail" });
  _posSaveTabsToStorage();
  _posApplyTabToUI(POS_TABS.length - 1);
  toast(`تم فتح فاتورة جديدة #${nextNo} (السابقة محفوظة في انتظار الدفع)`);
}
async function posCloseTab(idx) {
  if (POS_TABS.length <= 1) return;
  const target = POS_TABS[idx];
  const hasItems = (idx === POS_ACTIVE_TAB_IDX ? POS_CART : (target.cart || [])).length > 0;
  if (hasItems) {
    const ok = typeof window.daftarConfirm === "function"
      ? await window.daftarConfirm(`إغلاق «${target.label}» وحذف أصنافها؟`, { danger: true })
      : confirm(`إغلاق «${target.label}» وحذف أصنافها؟`);
    if (!ok) return;
  }
  if (idx !== POS_ACTIVE_TAB_IDX) _posSyncCurrentIntoTab();
  POS_TABS.splice(idx, 1);
  const newIdx = Math.min(idx, POS_TABS.length - 1);
  _posSaveTabsToStorage();
  _posApplyTabToUI(newIdx);
}

let POS_CART = [];
let POS_PRODUCTS = [];

async function openPosModal() {
  try {
    const [pRes, cRes] = await Promise.all([api("/api/products"), api("/api/parties")]);
    POS_PRODUCTS = (pRes && pRes.products) || [];
    const parties = (cRes && cRes.parties) || [];
    const sel = document.getElementById("posPartySelect");
    if (sel) {
      sel.innerHTML = `<option value="">عميل نقدي عام</option>` +
        parties.filter((p) => p.type !== "supplier").map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
    }
    const q = document.getElementById("posSearchInput");
    if (q) q.value = "";
    _posLoadTabs();
    _posApplyTabToUI(POS_ACTIVE_TAB_IDX);
    renderPosGrid();
    document.getElementById("posModal").style.display = "block";
  } catch (e) { toast(e.message || "تعذر فتح نقطة البيع"); }
}

function renderPosGrid() {
  const grid = document.getElementById("posProductGrid");
  if (!grid) return;
  const q = (document.getElementById("posSearchInput")?.value || "").trim().toLowerCase();
  const list = POS_PRODUCTS.filter((p) => !q || String(p.name || "").toLowerCase().includes(q) || String(p.barcode || "").toLowerCase().includes(q));
  if (!list.length) {
    grid.innerHTML = `<div class="text-muted" style="grid-column:1/-1;text-align:center;padding:18px;">لا توجد أصناف مطابقة — أضف أصنافاً من تبويب الأصناف أولاً</div>`;
    return;
  }
  const curr = (q && q.currency) || window.__QT_ACTIVE_CUR__ || (STATE.settings && STATE.settings.currency) || "ر.ي";
  grid.innerHTML = list.map((p) => {
    const price = getPosUnitPrice(p);
    const stock = Number(p.stock_qty || p.qty || 0);
    return `<button type="button" onclick="addPosItem(${p.id})" style="text-align:right;background:var(--surface,#0f172a);color:var(--text,#f8fafc);border:1px solid var(--border,#334155);border-radius:12px;padding:10px;cursor:pointer;">
      <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${esc(p.name)}</div>
      <div style="color:#10b981;font-weight:800;font-size:13.5px;">${fmt(price)} ${esc(curr)}</div>
      <div class="text-muted" style="font-size:11px;margin-top:2px;">المخزون: ${stock}</div>
    </button>`;
  }).join("");
}

function addPosItem(prodId) {
  const p = POS_PRODUCTS.find((x) => Number(x.id) === Number(prodId));
  if (!p) return;
  const ex = POS_CART.find((c) => Number(c.product_id) === Number(prodId));
  if (ex) ex.qty += 1;
  else POS_CART.push({ product_id: p.id, name: p.name, unit_price: getPosUnitPrice(p), qty: 1 });
  renderPosCart();
}

function setPosQty(idx, val) {
  if (!POS_CART[idx]) return;
  const n = Number(val);
  if (isNaN(n) || n <= 0) {
    POS_CART.splice(idx, 1);
  } else {
    POS_CART[idx].qty = n;
  }
  renderPosCart();
}

function changePosQty(idx, delta) {
  if (!POS_CART[idx]) return;
  POS_CART[idx].qty += delta;
  if (POS_CART[idx].qty <= 0) POS_CART.splice(idx, 1);
  renderPosCart();
}

function clearPosCart() {
  POS_CART = [];
  const d = document.getElementById("posDiscount");
  if (d) d.value = "0";
  renderPosCart();
}

function renderPosCart() {
  const el = document.getElementById("posCartList");
  const cnt = document.getElementById("posCartCount");
  const totEl = document.getElementById("posTotalLabel");
  const disc = Number(document.getElementById("posDiscount")?.value || 0);
  const subtotal = POS_CART.reduce((s, c) => s + Number(c.qty) * Number(c.unit_price), 0);
  const total = Math.max(0, subtotal - disc);
  const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
  if (cnt) cnt.textContent = String(POS_CART.reduce((s, c) => s + Number(c.qty), 0));
  if (totEl) totEl.textContent = `${fmt(total)} ${curr}`;
  if (!el) return;
  if (!POS_CART.length) {
    el.innerHTML = `<div class="text-muted" style="text-align:center;padding:8px;">اضغط على أي صنف أعلاه لإضافته للسلة</div>`;
    return;
  }
  el.innerHTML = POS_CART.map((c, i) => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border,#1e293b);gap:6px;">
      <div style="flex:1;"><strong>${esc(c.name)}</strong><br><small class="text-muted">${fmt(c.unit_price)} × ${c.qty} = ${fmt(c.qty * c.unit_price)}</small></div>
      <div style="display:flex;gap:4px;align-items:center;">
        <button type="button" class="btn btn-secondary btn-sm" onclick="changePosQty(${i}, -1)">-</button>
        <input type="number" inputmode="decimal" step="any" min="0" value="${c.qty}" onchange="setPosQty(${i}, this.value)" style="width:62px;text-align:center;padding:5px 4px;border-radius:8px;border:1px solid var(--border,#334155);background:var(--bg,#07111e);color:var(--text,#fff);font-weight:800;font-size:13.5px;" />
        <button type="button" class="btn btn-primary btn-sm" onclick="changePosQty(${i}, 1)">+</button>
      </div>
    </div>`).join("");
  try { _posSyncCurrentIntoTab(); renderPosTabsBar(); } catch (e) {}
}

async function submitPosSale() {
  if (!POS_CART.length) { toast("السلة فارغة — أضف صنفاً واحداً على الأقل"); return; }
  const partyId = document.getElementById("posPartySelect")?.value || "";
  const mode = document.getElementById("posPayMode")?.value || "cash";
  const discount = Number(document.getElementById("posDiscount")?.value || 0);
  const subtotal = POS_CART.reduce((s, c) => s + Number(c.qty) * Number(c.unit_price), 0);
  const total = Math.max(0, subtotal - discount);
  if (mode === "credit" && !partyId) { playPosBeep(true); toast("اختر عميلاً للبيع الآجل"); return; }
  const today = todayISO();
  try {
    const res = await api("/api/invoices", {
      method: "POST",
      body: JSON.stringify({
        type: "sale",
        party_id: partyId ? Number(partyId) : null,
        date: today,
        items: POS_CART.map((c) => ({ product_id: c.product_id, product_name: c.name, name: c.name, qty: c.qty, unit_price: c.unit_price, total: c.qty * c.unit_price })),
        discount,
        paid: mode === "cash" ? total : 0,
        payment_method: mode === "cash" ? "cash" : "credit",
        notes: POS_PRICE_TIER === "wholesale" ? "بيع سريع (POS - جملة)" : "بيع سريع (POS)",
      }),
    });
    clearPosCart();
    if (POS_TABS.length > 1) {
      POS_TABS.splice(POS_ACTIVE_TAB_IDX, 1);
      POS_ACTIVE_TAB_IDX = Math.min(POS_ACTIVE_TAB_IDX, POS_TABS.length - 1);
      _posSaveTabsToStorage();
      _posApplyTabToUI(POS_ACTIVE_TAB_IDX);
      toast("✅ تم إصدار الفاتورة والانتقال للفاتورة التالية المعلّقة!");
    } else {
      POS_TABS = [{ id: 1, label: "فاتورة #1", cart: [], party_id: "", discount: 0, pay_mode: "cash", tier: "retail" }];
      POS_ACTIVE_TAB_IDX = 0;
      _posSaveTabsToStorage();
      renderPosTabsBar();
      document.getElementById("posModal").style.display = "none";
      toast("✅ تم إصدار الفاتورة بنجاح!");
    }
    if (typeof loadDashboard === "function") loadDashboard();
    if (typeof loadInvoices === "function") loadInvoices();
    if (typeof loadParties === "function") loadParties();
    if (res && res.invoice && res.invoice.id) viewInvoice(res.invoice.id);
    else if (res && res.id) viewInvoice(res.id);
  } catch (e) { toast(e.message || "تعذر إتمام البيع"); }
}


let IS_CASHIER_MODE = false;

function applyCashierModeUI(enabled) {
  IS_CASHIER_MODE = !!enabled;
  const banner = document.getElementById("cashierModeBanner");
  if (banner) banner.style.display = IS_CASHIER_MODE ? "flex" : "none";
  document.body.classList.toggle("cashier-mode", IS_CASHIER_MODE);
  // Hide dangerous manager controls visually in Cashier Mode
  document.querySelectorAll('.btn-danger').forEach((el) => {
    const txt = (el.textContent || "").trim();
    if (txt.includes("حذف")) el.style.display = IS_CASHIER_MODE ? "none" : "";
  });
}

async function enterCashierMode() {
  try {
    const st = await api("/api/security/status");
    if (!st.has_pin && !st.device_secure) {
      toast("يفضّل تعيين رمز PIN أولاً في إعدادات الأمان قبل تفعيل وضع الكاشير");
    }
    await api("/api/security/cashier", { method: "POST", body: JSON.stringify({ enabled: true }) });
    applyCashierModeUI(true);
    if (typeof switchView === "function") switchView("dashboard");
    toast("👤 تم تفعيل وضع الكاشير — البيع والطباعة فقط");
  } catch (e) { toast(e.message || "تعذر تفعيل وضع الكاشير"); }
}

async function exitCashierMode() {
  try {
    const st = await api("/api/security/status");
    if (st && st.has_pin) {
      const pin = window.prompt("🔑 أدخل رمز PIN الخاص بالمدير للخروج من وضع الكاشير:");
      if (!pin) return;
      const v = await api("/api/security/verify", { method: "POST", body: JSON.stringify({ pin }) });
      if (!v || !v.ok) { toast("رمز PIN غير صحيح"); return; }
    }
    await api("/api/security/cashier", { method: "POST", body: JSON.stringify({ enabled: false }) });
    applyCashierModeUI(false);
    toast("✅ تمت العودة إلى وضع المدير الكامل");
  } catch (e) { toast(e.message || "تعذر التحقق"); }
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(async () => {
    try {
      const r = await api("/api/security/cashier");
      if (r && r.cashier_mode) applyCashierModeUI(true);
    } catch (e) {}
  }, 1000);
});


const DEFAULT_DEBT_WA_TPL = "السلام عليكم {الاسم}\nتذكير لطيف من {المحل}\nإجمالي الرصيد المستحق عليكم: {المبلغ} {العملة}\nشاكرين حسن تعاونكم معنا.";
let DEBT_ALERT_ITEMS = [];
let DEBT_SELECTED_IDS = new Set();
let DEBT_SENT_IDS = new Set();
let DEBT_BULK_QUEUE = [];
let DEBT_BULK_IDX = 0;

function getDebtWaTemplate() {
  return (STATE.settings && STATE.settings.debt_wa_template) || DEFAULT_DEBT_WA_TPL;
}

function formatDebtWaMsg(p, curr) {
  const tpl = document.getElementById("debtWaTemplate")?.value || getDebtWaTemplate();
  const shop = (STATE.settings && STATE.settings.shop_name) || "دفتري";
  return tpl
    .replace(/\{الاسم\}/g, p.name || "عميلنا العزيز")
    .replace(/\{المبلغ\}/g, fmt(p.balance || 0))
    .replace(/\{العملة\}/g, curr)
    .replace(/\{المحل\}/g, shop);
}

async function saveDebtWaTemplate() {
  const tpl = (document.getElementById("debtWaTemplate")?.value || "").trim();
  if (!tpl) { toast("القالب لا يمكن أن يكون فارغاً"); return; }
  try {
    await api("/api/settings", { method: "POST", body: JSON.stringify({ debt_wa_template: tpl }) });
    if (STATE.settings) STATE.settings.debt_wa_template = tpl;
    toast("✅ تم حفظ قالب الرسالة الجماعية");
    await renderDebtAlertsList(Number(document.getElementById("creditLimitInput")?.value || 50000));
  } catch (e) { toast(e.message || "تعذر حفظ القالب"); }
}

async function openDebtAlertsModal() {
  const limit = Number((STATE.settings && STATE.settings.credit_limit) || 50000);
  const inp = document.getElementById("creditLimitInput");
  if (inp) inp.value = String(limit);
  const tplEl = document.getElementById("debtWaTemplate");
  if (tplEl) tplEl.value = getDebtWaTemplate();
  await renderDebtAlertsList(limit);
  document.getElementById("debtAlertsModal").style.display = "block";
}

function closeDebtAlertsModal() {
  stopDebtBulkQueue();
  document.getElementById("debtAlertsModal").style.display = "none";
}

async function saveCreditLimit() {
  const limit = Number(document.getElementById("creditLimitInput")?.value || 0);
  if (isNaN(limit) || limit < 0) { toast("أدخل رقماً صحيحاً"); return; }
  try {
    await api("/api/settings", { method: "POST", body: JSON.stringify({ credit_limit: String(limit) }) });
    if (STATE.settings) STATE.settings.credit_limit = String(limit);
    await renderDebtAlertsList(limit);
    toast("✅ تم تحديث سقف الدين: " + fmt(limit));
  } catch (e) { toast(e.message); }
}

function updateDebtSelectedCount() {
  const el = document.getElementById("debtSelectedCount");
  if (el) el.textContent = String(DEBT_SELECTED_IDS.size);
}

function toggleDebtItemSelect(id, checked) {
  if (checked) DEBT_SELECTED_IDS.add(Number(id));
  else DEBT_SELECTED_IDS.delete(Number(id));
  updateDebtSelectedCount();
}

function toggleSelectAllDebt(selectAll) {
  DEBT_SELECTED_IDS.clear();
  if (selectAll) {
    DEBT_ALERT_ITEMS.forEach((p) => {
      if (String(p.phone || "").trim()) DEBT_SELECTED_IDS.add(Number(p.id));
    });
  }
  document.querySelectorAll(".debt-item-chk").forEach((chk) => {
    const pid = Number(chk.dataset.pid);
    chk.checked = DEBT_SELECTED_IDS.has(pid);
  });
  updateDebtSelectedCount();
}

function startDebtBulkQueue() {
  const selected = DEBT_ALERT_ITEMS.filter((p) => DEBT_SELECTED_IDS.has(Number(p.id)) && String(p.phone || "").trim());
  if (!selected.length) {
    toast("اختر عميلاً واحداً على الأقل لديه رقم هاتف");
    return;
  }
  DEBT_BULK_QUEUE = selected;
  DEBT_BULK_IDX = 0;
  renderDebtBulkQueueBox();
}

function stopDebtBulkQueue() {
  DEBT_BULK_QUEUE = [];
  DEBT_BULK_IDX = 0;
  const box = document.getElementById("debtBulkQueueBox");
  if (box) box.style.display = "none";
}

function renderDebtBulkQueueBox() {
  const box = document.getElementById("debtBulkQueueBox");
  const prog = document.getElementById("debtBulkProgressTxt");
  const info = document.getElementById("debtBulkCurrentInfo");
  if (!box) return;
  if (!DEBT_BULK_QUEUE.length || DEBT_BULK_IDX >= DEBT_BULK_QUEUE.length) {
    box.style.display = "none";
    if (DEBT_BULK_QUEUE.length) toast(`🎉 تم إتمام الإرسال الجماعي (${DEBT_BULK_QUEUE.length} عميل)`);
    DEBT_BULK_QUEUE = [];
    return;
  }
  const cur = DEBT_BULK_QUEUE[DEBT_BULK_IDX];
  const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
  box.style.display = "block";
  if (prog) prog.textContent = `🚀 الإرسال الجماعي: ${DEBT_BULK_IDX + 1} من ${DEBT_BULK_QUEUE.length}`;
  if (info) info.innerHTML = `العميل الحالي: <strong>${esc(cur.name)}</strong> — <span style="color:#f87171;font-weight:800;">${fmt(cur.balance)} ${esc(curr)}</span> (<span dir="ltr">${esc(cur.phone)}</span>)`;
}

function sendNextDebtBulkWa() {
  if (!DEBT_BULK_QUEUE.length || DEBT_BULK_IDX >= DEBT_BULK_QUEUE.length) {
    renderDebtBulkQueueBox();
    return;
  }
  const p = DEBT_BULK_QUEUE[DEBT_BULK_IDX];
  const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
  const url = buildWaUrl(p.phone, formatDebtWaMsg(p, curr));
  DEBT_SENT_IDS.add(Number(p.id));
  DEBT_BULK_IDX++;
  renderDebtBulkQueueBox();
  const mark = document.getElementById(`debtSent_${p.id}`);
  if (mark) mark.style.display = "inline";
  window.open(url, "_blank");
}

function skipDebtBulkWa() {
  DEBT_BULK_IDX++;
  renderDebtBulkQueueBox();
}

function copyAllDebtMessages() {
  const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
  const selected = DEBT_ALERT_ITEMS.filter((p) => DEBT_SELECTED_IDS.has(Number(p.id)));
  const target = selected.length ? selected : DEBT_ALERT_ITEMS;
  if (!target.length) { toast("لا توجد رسائل للنسخ"); return; }
  const txt = target.map((p) => `--- ${p.name} (${p.phone || "بدون رقم"}) ---\n${formatDebtWaMsg(p, curr)}`).join("\n\n");
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast(`📋 تم نسخ ${target.length} رسالة`));
  else toast("النسخ التلقائي غير مدعوم على هذا الجهاز");
}

async function renderDebtAlertsList(limit) {
  const el = document.getElementById("debtAlertsList");
  if (!el) return;
  try {
    const res = await api("/api/parties");
    const parties = ((res && res.parties) || [])
      .filter((p) => Number(p.balance || 0) >= limit && p.type !== "supplier")
      .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0));
    DEBT_ALERT_ITEMS = parties;
    if (!DEBT_SELECTED_IDS.size) {
      parties.forEach((p) => { if (String(p.phone || "").trim()) DEBT_SELECTED_IDS.add(Number(p.id)); });
    }
    updateDebtSelectedCount();
    const badgeBtn = document.getElementById("btnDebtAlerts");
    if (badgeBtn) badgeBtn.textContent = parties.length ? `⚠️ الديون المرتفعة (${parties.length})` : "⚠️ الديون المرتفعة";
    const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
    if (!parties.length) {
      el.innerHTML = `<div class="text-muted" style="text-align:center;padding:20px;">🎉 ممتاز! لا يوجد عملاء متجاوزون لسقف الدين (${fmt(limit)} ${esc(curr)})</div>`;
      return;
    }
    el.innerHTML = parties.map((p) => {
      const hasPhone = !!String(p.phone || "").trim();
      const checked = DEBT_SELECTED_IDS.has(Number(p.id)) && hasPhone ? "checked" : "";
      const wa = buildWaUrl(p.phone, formatDebtWaMsg(p, curr));
      const sentStyle = DEBT_SENT_IDS.has(Number(p.id)) ? "inline" : "none";
      return `<div style="padding:10px;border:1px solid var(--border,#334155);border-radius:10px;margin-bottom:8px;background:var(--bg,#07111e);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
          <label style="display:flex;align-items:center;gap:7px;cursor:pointer;margin:0;flex:1;">
            <input type="checkbox" class="debt-item-chk" data-pid="${p.id}" ${checked} ${hasPhone ? "" : "disabled"} onchange="toggleDebtItemSelect(${p.id}, this.checked)" style="width:18px;height:18px;" />
            <strong>${esc(p.name)}</strong>
            <span id="debtSent_${p.id}" style="display:${sentStyle};font-size:11px;color:#34d399;font-weight:700;">✅ تم الفتح</span>
            ${hasPhone ? "" : '<small style="color:#f59e0b;">(بدون رقم)</small>'}
          </label>
          <span style="color:#f87171;font-weight:800;white-space:nowrap;">${fmt(p.balance)} ${esc(curr)}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${hasPhone ? `<a class="btn btn-whatsapp btn-sm" href="${wa}" target="_blank" style="text-decoration:none;">💬 واتساب تذكير</a>` : ""}
          <button type="button" class="btn btn-secondary btn-sm" onclick="closeDebtAlertsModal();openStatement(${p.id})">📄 كشف الحساب</button>
        </div>
      </div>`;
    }).join("");
  } catch (e) { el.innerHTML = `<div class="text-muted">تعذر تحميل القائمة</div>`; }
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => {
    const limit = Number((STATE.settings && STATE.settings.credit_limit) || 50000);
    renderDebtAlertsList(limit);
  }, 2800);
});

// =========================================================================
// v34: POS Wholesale/Retail Toggle
// =========================================================================
let POS_PRICE_TIER = "retail";

function getPosUnitPrice(p) {
  if (POS_PRICE_TIER === "wholesale" && Number(p.wholesale_price || 0) > 0) {
    return Number(p.wholesale_price);
  }
  return Number(p.sale_price || p.price || 0);
}

function setPosPriceTier(tier) {
  POS_PRICE_TIER = tier === "wholesale" ? "wholesale" : "retail";
  const bR = document.getElementById("posTierRetail");
  const bW = document.getElementById("posTierWholesale");
  if (bR && bW) {
    bR.style.background = POS_PRICE_TIER === "retail" ? "#10b981" : "transparent";
    bR.style.color = POS_PRICE_TIER === "retail" ? "#fff" : "var(--text,#cbd5e1)";
    bW.style.background = POS_PRICE_TIER === "wholesale" ? "#f59e0b" : "transparent";
    bW.style.color = POS_PRICE_TIER === "wholesale" ? "#fff" : "var(--text,#cbd5e1)";
  }
  // Update prices of items currently in cart
  POS_CART.forEach((c) => {
    const prod = POS_PRODUCTS.find((x) => Number(x.id) === Number(c.product_id));
    if (prod) c.unit_price = getPosUnitPrice(prod);
  });
  renderPosGrid();
  renderPosCart();
}

// =========================================================================
// v34: Direct Bluetooth Thermal Printer (ESC/POS 58mm Raster Arabic)
// =========================================================================
function openBtPrinterModal() {
  const addr = (STATE.settings && STATE.settings.bt_printer_address) || "";
  const name = (STATE.settings && STATE.settings.bt_printer_name) || "";
  const el = document.getElementById("btPrinterSaved");
  if (el) {
    el.innerHTML = addr
      ? `✅ الطابعة الافتراضية: <strong>${esc(name || "طابعة بلوتوث")}</strong><br><small>${esc(addr)}</small>`
      : "لم يتم اختيار طابعة افتراضية بعد — اضغط بحث لاختيار طابعتك.";
  }
  document.getElementById("btPrinterModal").style.display = "block";
  scanBluetoothPrinters();
}

function scanBluetoothPrinters() {
  const listEl = document.getElementById("btPrintersList");
  if (!listEl) return;
  if (!window.DaftarNativeBridge || typeof window.DaftarNativeBridge.listBluetoothPrinters !== "function") {
    listEl.innerHTML = `<div class="text-muted" style="text-align:center;padding:12px;">هذه الميزة تعمل داخل تطبيق الأندرويد المثبّت (v34+)</div>`;
    return;
  }
  try {
    const res = JSON.parse(window.DaftarNativeBridge.listBluetoothPrinters() || "{}");
    if (!res.ok) {
      listEl.innerHTML = `<div style="color:#f87171;text-align:center;padding:12px;">${esc(res.error || "تعذر جلب الطابعات")}</div>`;
      return;
    }
    const printers = res.printers || [];
    if (!printers.length) {
      listEl.innerHTML = `<div class="text-muted" style="text-align:center;padding:12px;">لا توجد أجهزة بلوتوث مقترنة — اقترن بالطابعة من إعدادات الهاتف أولاً.</div>`;
      return;
    }
    const cur = (STATE.settings && STATE.settings.bt_printer_address) || "";
    listEl.innerHTML = printers.map((p) => {
      const active = p.address === cur;
      return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px;border:1px solid ${active ? "#10b981" : "var(--border,#334155)"};border-radius:10px;margin-bottom:6px;background:var(--bg,#07111e);">
        <div><strong>${esc(p.name)}</strong><br><small class="text-muted">${esc(p.address)}</small></div>
        <button type="button" class="btn ${active ? "btn-success" : "btn-primary"} btn-sm" onclick="selectBtPrinter('${esc(p.address)}','${esc(p.name)}')">${active ? "مختارة ✓" : "اختيار"}</button>
      </div>`;
    }).join("");
  } catch (e) {
    listEl.innerHTML = `<div style="color:#f87171;text-align:center;padding:12px;">${esc(e.message || "خطأ غير متوقع")}</div>`;
  }
}

async function selectBtPrinter(address, name) {
  try {
    await api("/api/settings", { method: "POST", body: JSON.stringify({ bt_printer_address: address, bt_printer_name: name }) });
    if (STATE.settings) {
      STATE.settings.bt_printer_address = address;
      STATE.settings.bt_printer_name = name;
    }
    toast(`✅ تم حفظ الطابعة: ${name}`);
    openBtPrinterModal();
  } catch (e) { toast(e.message || "تعذر حفظ الطابعة"); }
}

function renderTextToEscPosBase64(text) {
  const width = 384; // 58mm thermal head width
  const padX = 12;
  const lineHeight = 28;
  const rawLines = String(text || "").split(/\r?\n/);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.max(200, rawLines.length * lineHeight + 80);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.fillStyle = "#000000";
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.font = "bold 19px sans-serif";

  const wrapped = [];
  const maxW = width - padX * 2;
  rawLines.forEach((line) => {
    if (!line.trim()) { wrapped.push(""); return; }
    const words = line.split(" ");
    let cur = "";
    words.forEach((w) => {
      const test = cur ? cur + " " + w : w;
      if (ctx.measureText(test).width > maxW && cur) {
        wrapped.push(cur);
        cur = w;
      } else cur = test;
    });
    if (cur) wrapped.push(cur);
  });

  const finalH = Math.max(80, wrapped.length * lineHeight + 50);
  canvas.height = finalH;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, finalH);
  ctx.fillStyle = "#000000";
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.font = "bold 19px sans-serif";

  let y = 28;
  wrapped.forEach((l) => {
    ctx.fillText(l, width - padX, y);
    y += lineHeight;
  });

  const img = ctx.getImageData(0, 0, width, finalH).data;
  const bytesPerRow = Math.ceil(width / 8);
  const out = [];
  // ESC @ (init)
  out.push(0x1B, 0x40);
  // GS v 0 0 xL xH yL yH (raster bit image)
  out.push(0x1D, 0x76, 0x30, 0x00, bytesPerRow & 0xFF, (bytesPerRow >> 8) & 0xFF, finalH & 0xFF, (finalH >> 8) & 0xFF);
  for (let row = 0; row < finalH; row++) {
    for (let bx = 0; bx < bytesPerRow; bx++) {
      let b = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = bx * 8 + bit;
        if (x < width) {
          const i = (row * width + x) * 4;
          const lum = 0.299 * img[i] + 0.587 * img[i + 1] + 0.114 * img[i + 2];
          if (lum < 165) b |= (0x80 >> bit);
        }
      }
      out.push(b);
    }
  }
  // Feed 4 lines + partial cut
  out.push(0x1B, 0x64, 0x04, 0x1D, 0x56, 0x42, 0x00);
  let bin = "";
  const u8 = new Uint8Array(out);
  const chunk = 8192;
  for (let i = 0; i < u8.length; i += chunk) {
    bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function btPrintText(text) {
  const addr = (STATE.settings && STATE.settings.bt_printer_address) || "";
  if (!addr) {
    toast("اختر طابعة بلوتوث أولاً");
    openBtPrinterModal();
    return;
  }
  if (!window.DaftarNativeBridge || typeof window.DaftarNativeBridge.printEscPosReceipt !== "function") {
    toast("الطباعة عبر البلوتوث متاحة داخل تطبيق الأندرويد (v34+)");
    return;
  }
  toast("📡 جاري الإرسال للطابعة الحرارية...");
  setTimeout(() => {
    try {
      const b64 = renderTextToEscPosBase64(text);
      const res = JSON.parse(window.DaftarNativeBridge.printEscPosReceipt(addr, b64) || "{}");
      if (res.ok) toast("✅ تمت الطباعة بنجاح!");
      else toast(res.error || "تعذر إرسال الطباعة");
    } catch (e) {
      toast(e.message || "خطأ أثناء تجهيز الطباعة");
    }
  }, 50);
}

function testBluetoothPrint() {
  const shop = (STATE.settings && STATE.settings.shop_name) || "دفتري — جلاكسي تك";
  const txt = [
    shop,
    "====================",
    "اختبار طابعة بلوتوث ESC/POS",
    "الطباعة العربية تعمل بنجاح ✓",
    new Date().toISOString().slice(0, 16).replace("T", " "),
    "====================",
    "جلاكسي تك | 783303489"
  ].join("\n");
  btPrintText(txt);
}

// =========================================================================
// v34: Low Stock Alerts
// =========================================================================
async function refreshLowStockBadge() {
  try {
    const res = await api("/api/products/low-stock");
    const cnt = (res && res.count) || 0;
    const btn = document.getElementById("btnLowStockAlerts");
    if (btn) btn.textContent = cnt ? `📦 نقص المخزون (${cnt})` : "📦 نقص المخزون";
  } catch (e) {}
}

async function openLowStockModal() {
  const el = document.getElementById("lowStockModalList");
  if (!el) return;
  document.getElementById("lowStockModal").style.display = "block";
  try {
    const res = await api("/api/products/low-stock");
    const items = (res && res.products) || [];
    if (!items.length) {
      el.innerHTML = `<div class="text-muted" style="text-align:center;padding:24px;">🎉 جميع الأصناف فوق حد التنبيه حالياً</div>`;
      return;
    }
    el.innerHTML = items.map((p) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;border:1px solid var(--border,#334155);border-radius:10px;margin-bottom:8px;background:var(--bg,#07111e);">
        <div>
          <strong>${esc(p.name)}</strong><br>
          <small style="color:#f59e0b;">المتوفر: ${Number(p.stock_qty || 0)} ${esc(p.unit || "حبة")} | حد التنبيه: ${Number(p.min_stock || 0)}</small>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('lowStockModal').style.display='none';switchView('products')">تحديث</button>
      </div>`).join("");
  } catch (e) {
    el.innerHTML = `<div class="text-muted">تعذر تحميل التنبيهات</div>`;
  }
}

// =========================================================================
// v34: Installments Scheduling & Due-Date WhatsApp Reminders
// =========================================================================
let INS_FILTER = "all";

async function openInstallmentsModal() {
  try {
    const pRes = await api("/api/parties");
    const parties = (pRes && pRes.parties) || [];
    const sel = document.getElementById("insPartySelect");
    if (sel) {
      sel.innerHTML = parties.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
    }
    const sd = document.getElementById("insStartDate");
    if (sd && !sd.value) sd.value = todayISO();
    await renderInstallments(INS_FILTER);
    document.getElementById("installmentsModal").style.display = "block";
  } catch (e) { toast(e.message || "تعذر فتح الأقساط"); }
}

async function submitInstallmentSchedule() {
  const party_id = Number(document.getElementById("insPartySelect")?.value || 0);
  const total_amount = Number(document.getElementById("insTotalAmount")?.value || 0);
  const count = Number(document.getElementById("insCount")?.value || 1);
  const interval_days = Number(document.getElementById("insInterval")?.value || 30);
  const start_date = document.getElementById("insStartDate")?.value || todayISO();
  const note = (document.getElementById("insNote")?.value || "").trim();
  if (!party_id || total_amount <= 0) { toast("اختر العميل وأدخل المبلغ الإجمالي"); return; }
  try {
    await api("/api/installments/schedule", { method: "POST", body: JSON.stringify({ party_id, total_amount, count, interval_days, start_date, note }) });
    document.getElementById("insTotalAmount").value = "";
    document.getElementById("insNote").value = "";
    toast(`✅ تمت جدولة ${count} أقساط بنجاح`);
    await renderInstallments("all");
  } catch (e) { toast(e.message || "تعذر حفظ الجدولة"); }
}

async function renderInstallments(filter) {
  INS_FILTER = filter || "all";
  const el = document.getElementById("installmentsList");
  const sumEl = document.getElementById("installmentsSummary");
  if (!el) return;
  try {
    const res = await api("/api/installments");
    const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
    let list = (res && res.installments) || [];
    const btn = document.getElementById("btnInstallments");
    if (btn) btn.textContent = res.overdue_count ? `📅 الأقساط (${res.overdue_count})` : "📅 الأقساط";
    if (sumEl) sumEl.textContent = `المتبقي غير المدفوع: ${fmt(res.pending_total || 0)} ${curr} | المتأخرة: ${res.overdue_count || 0}`;
    if (INS_FILTER === "overdue") list = list.filter((x) => x.overdue);
    else if (INS_FILTER === "pending") list = list.filter((x) => x.status !== "paid" && !x.overdue);
    else if (INS_FILTER === "paid") list = list.filter((x) => x.status === "paid");
    if (!list.length) {
      el.innerHTML = `<div class="text-muted" style="text-align:center;padding:18px;">لا توجد أقساط في هذا القسم</div>`;
      return;
    }
    el.innerHTML = list.map((x) => {
      const color = x.status === "paid" ? "#10b981" : (x.overdue ? "#f87171" : "#f59e0b");
      const statusTxt = x.status === "paid" ? "مدفوع ✓" : (x.overdue ? "متأخر ⚠️" : "قادم");
      const msg = `السلام عليكم ${x.party_name}\nتذكير بموعد القسط (${x.index_no}/${x.count}) من ${STATE.settings.shop_name || "دفتري"}\nالمبلغ: ${fmt(x.amount)} ${curr}\nتاريخ الاستحقاق: ${x.due_date}\nشاكرين التزامكم معنا.`;
      const wa = buildWaUrl(x.party_phone, msg);
      return `<div style="padding:10px;border:1px solid var(--border,#334155);border-radius:10px;margin-bottom:8px;background:var(--bg,#07111e);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <strong>${esc(x.party_name)} <small class="text-muted">(${x.index_no}/${x.count})</small></strong>
          <span style="color:${color};font-weight:800;">${fmt(x.amount)} ${esc(curr)}</span>
        </div>
        <div class="text-muted" style="font-size:12px;margin-bottom:6px;">الاستحقاق: ${esc(x.due_date)} — <span style="color:${color};font-weight:700;">${statusTxt}</span>${x.note ? " | " + esc(x.note) : ""}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${x.status !== "paid" ? `<button type="button" class="btn btn-success btn-sm" onclick="payInstallment(${x.id})">✅ تم السداد</button>` : ""}
          ${x.status !== "paid" && x.party_phone ? `<a class="btn btn-whatsapp btn-sm" href="${wa}" target="_blank" style="text-decoration:none;">💬 تذكير واتساب</a>` : ""}
          ${!IS_CASHIER_MODE ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteInstallment(${x.id})">حذف</button>` : ""}
        </div>
      </div>`;
    }).join("");
  } catch (e) { el.innerHTML = `<div class="text-muted">تعذر تحميل الأقساط</div>`; }
}

async function payInstallment(id) {
  const rec = window.confirm("هل تريد أيضاً تسجيل هذا القسط كسند قبض داخل كشف حساب العميل؟");
  try {
    await api(`/api/installments/${id}/pay`, { method: "POST", body: JSON.stringify({ record_tx: rec }) });
    toast("✅ تم تأشير القسط كمدفوع");
    await renderInstallments(INS_FILTER);
    if (typeof loadDashboard === "function") loadDashboard();
  } catch (e) { toast(e.message || "تعذر تحديث القسط"); }
}

async function deleteInstallment(id) {
  if (!(await daftarConfirm("هل أنت متأكد من حذف هذا القسط؟", { danger: true }))) return;
  try {
    await api(`/api/installments/${id}`, { method: "DELETE" });
    await renderInstallments(INS_FILTER);
  } catch (e) { toast(e.message || "تعذر الحذف"); }
}

// =========================================================================
// v34: Network Cards Distributors Template (جلاكسي تك)
// =========================================================================
let NC_CARDS = [];

function switchNcTab(tab) {
  ["Cards", "Action", "Logs"].forEach((k) => {
    const isAct = k.toLowerCase() === tab;
    const div = document.getElementById("ncTab" + k);
    const btn = document.getElementById("ncTabBtn" + k);
    if (div) div.style.display = isAct ? "block" : "none";
    if (btn) btn.className = isAct ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
  });
}

async function openNetworkCardsModal() {
  document.getElementById("networkCardsModal").style.display = "block";
  await loadNetworkCardsData();
}

async function loadNetworkCardsData() {
  try {
    const [nc, pr] = await Promise.all([api("/api/network-cards"), api("/api/parties")]);
    NC_CARDS = nc.cards || [];
    const parties = (pr && pr.parties) || [];
    const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
    const s = nc.summary || {};
    const bar = document.getElementById("ncSummaryBar");
    if (bar) {
      bar.innerHTML = [
        ["المسلّم", s.total_issued || 0, "#38bdf8"],
        ["المحصّل", s.total_paid || 0, "#10b981"],
        ["المتبقي", s.total_remaining || 0, "#f87171"],
        ["الربح", s.est_profit || 0, "#f59e0b"],
      ].map(([lbl, val, col]) => `<div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:10px;padding:6px 4px;">
        <div class="text-muted" style="font-size:10.5px;">${lbl}</div>
        <strong style="font-size:12.5px;color:${col};">${fmt(val)}</strong>
      </div>`).join("");
    }
    const cardsEl = document.getElementById("ncCardsList");
    if (cardsEl) {
      cardsEl.innerHTML = NC_CARDS.length ? NC_CARDS.map((c) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:9px;border:1px solid var(--border,#334155);border-radius:10px;margin-bottom:6px;background:var(--bg,#07111e);">
          <div>
            <strong>${esc(c.name)}</strong><br>
            <small class="text-muted">المخزون: ${c.stock_qty} | التكلفة: ${fmt(c.cost_price)} | الموزّع: ${fmt(c.sale_price)} ${esc(curr)}</small>
          </div>
          ${!IS_CASHIER_MODE ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteNetworkCardCategory(${c.id})">حذف</button>` : ""}
        </div>`).join("") : `<div class="text-muted" style="text-align:center;padding:14px;">أضف أول فئة كروت (مثل كرت 100 أو كرت 250)</div>`;
    }
    const dSel = document.getElementById("ncActDist");
    if (dSel) dSel.innerHTML = `<option value="0">موزّع عام</option>` + parties.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
    const cSel = document.getElementById("ncActCard");
    if (cSel) cSel.innerHTML = NC_CARDS.map((c) => `<option value="${c.id}" data-price="${c.sale_price}">${esc(c.name)} (${fmt(c.sale_price)})</option>`).join("");
    calcNcTotal();

    const distEl = document.getElementById("ncDistList");
    const dists = nc.distributors || [];
    if (distEl) {
      distEl.innerHTML = dists.length ? dists.map((d) => {
        const msg = `السلام عليكم ${d.name}\nملخص حساب كروت الشبكة من ${STATE.settings.shop_name || "جلاكسي تك"}:\nالمسلّم: ${fmt(d.issued)} ${curr}\nالمحصّل: ${fmt(d.paid)} ${curr}\nالمرتجع: ${fmt(d.returned)} ${curr}\nالمتبقي: ${fmt(d.remaining)} ${curr}`;
        const wa = buildWaUrl(d.phone, msg);
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px;border:1px solid var(--border,#334155);border-radius:10px;margin-bottom:6px;background:var(--bg,#07111e);gap:6px;">
          <div><strong>${esc(d.name)}</strong><br><small class="text-muted">محصّل: ${fmt(d.paid)} | متبقي: <span style="color:#f87171;">${fmt(d.remaining)}</span></small></div>
          <div style="display:flex;gap:4px;align-items:center;">
            ${Number(d.remaining || 0) > 0 ? `<button type="button" class="btn btn-success btn-sm" onclick="quickCollectNc(${Number(d.distributor_id || 0)}, ${Number(d.remaining || 0)})">💵 تحصيل</button>` : ""}
            ${d.phone ? `<a class="btn btn-whatsapp btn-sm" href="${wa}" target="_blank" style="text-decoration:none;">💬</a>` : ""}
          </div>
        </div>`;
      }).join("") : `<div class="text-muted" style="text-align:center;padding:10px;">لا توجد حسابات موزّعين بعد</div>`;
    }
    const logsEl = document.getElementById("ncLogsList");
    const logs = (nc.logs || []).slice(0, 30);
    if (logsEl) {
      const mapT = { issue: "تسليم كروت", return: "إرجاع كروت", payment: "تحصيل مبلغ" };
      logsEl.innerHTML = logs.length ? logs.map((l) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border-bottom:1px solid var(--border,#1e293b);font-size:12px;">
          <div><strong>${mapT[l.type] || l.type}</strong> — ${esc(l.distributor_name)}${l.card_name !== "-" ? " (" + esc(l.card_name) + " × " + l.qty + ")" : ""}<br><small class="text-muted">${esc((l.created_at || l.date || "").replace("T", " ").slice(0, 16))} | مدفوع: ${fmt(l.paid)} | متبقي: ${fmt(l.remaining)}</small></div>
          ${!IS_CASHIER_MODE ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteNcLog(${l.id})">✕</button>` : ""}
        </div>`).join("") : `<div class="text-muted" style="text-align:center;padding:10px;">لا توجد حركات مسجّلة</div>`;
    }
  } catch (e) { toast(e.message || "تعذر تحميل بيانات كروت الشبكات"); }
}

async function addNetworkCardCategory() {
  const name = (document.getElementById("ncName")?.value || "").trim();
  if (!name) { toast("أدخل اسم الفئة"); return; }
  try {
    await api("/api/network-cards", {
      method: "POST",
      body: JSON.stringify({
        name,
        stock_qty: Number(document.getElementById("ncStock")?.value || 0),
        face_value: Number(document.getElementById("ncFace")?.value || 0),
        cost_price: Number(document.getElementById("ncCost")?.value || 0),
        sale_price: Number(document.getElementById("ncSale")?.value || 0),
      }),
    });
    ["ncName", "ncStock", "ncFace", "ncCost", "ncSale"].forEach((id) => { const x = document.getElementById(id); if (x) x.value = ""; });
    toast("✅ تمت إضافة الفئة");
    await loadNetworkCardsData();
  } catch (e) { toast(e.message); }
}

async function deleteNetworkCardCategory(id) {
  if (!window.confirm("حذف هذه الفئة؟")) return;
  try {
    await api(`/api/network-cards/${id}`, { method: "DELETE" });
    await loadNetworkCardsData();
  } catch (e) { toast(e.message); }
}

function toggleNcActionFields() {
  const t = document.getElementById("ncActType")?.value || "issue";
  const row = document.getElementById("ncActCardRow");
  if (row) row.style.display = t === "payment" ? "none" : "grid";
  calcNcTotal();
}

function calcNcTotal() {
  const t = document.getElementById("ncActType")?.value || "issue";
  const lbl = document.getElementById("ncActTotalLbl");
  if (!lbl) return;
  if (t === "payment") { lbl.textContent = fmt(Number(document.getElementById("ncActPaid")?.value || 0)); return; }
  const sel = document.getElementById("ncActCard");
  const price = Number(sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0].dataset.price : 0);
  const qty = Number(document.getElementById("ncActQty")?.value || 0);
  lbl.textContent = fmt(price * qty);
}

async function submitNcAction() {
  const type = document.getElementById("ncActType")?.value || "issue";
  const distributor_id = Number(document.getElementById("ncActDist")?.value || 0);
  const card_id = Number(document.getElementById("ncActCard")?.value || 0);
  const qty = Number(document.getElementById("ncActQty")?.value || 0);
  const paid = Number(document.getElementById("ncActPaid")?.value || 0);
  const note = (document.getElementById("ncActNote")?.value || "").trim();
  try {
    await api("/api/network-cards/action", { method: "POST", body: JSON.stringify({ type, distributor_id, card_id, qty, paid, note }) });
    document.getElementById("ncActPaid").value = "0";
    document.getElementById("ncActNote").value = "";
    toast("✅ تم حفظ حركة الكروت");
    await loadNetworkCardsData();
    switchNcTab("logs");
  } catch (e) { toast(e.message || "تعذر حفظ الحركة"); }
}

async function deleteNcLog(id) {
  if (!window.confirm("حذف هذه الحركة؟")) return;
  try {
    await api(`/api/network-cards/logs/${id}`, { method: "DELETE" });
    await loadNetworkCardsData();
  } catch (e) { toast(e.message); }
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => {
    refreshLowStockBadge();
    renderInstallments("all");
  }, 3200);
});



// =========================================================================
// v39: Quotations, Quick Returns, Top Products, Supplier Bills, Warehouses
// =========================================================================
let QT_DRAFT_ITEMS = [];
  window.__QT_ACTIVE_CUR__ = null;
let QT_PRODUCTS = [];
let TP_DATA = null;
let TP_TAB = "sell";

let QT_EDIT_ID = null;
let QT_ARCHIVE_ALL = [];
let QT_COMPARE_IDS = new Set();

window.__setQtDraftItems = function (arr) { QT_DRAFT_ITEMS = Array.isArray(arr) ? arr : []; };
window.renderQtSectionButtons = function () {
  const bar = document.getElementById("qtDynamicSectionsBar");
  if (!bar) return;
  const secs = (typeof window.bithraGetSections === "function") ? window.bithraGetSections(QT_PRODUCTS) : ["المحميات الزراعية", "الدواجن"];
  const icon = (s) => (typeof window.bithraSecIcon === "function") ? window.bithraSecIcon(s) : "🏷️";
  const chips = secs.map((s) => {
    const safe = esc(s).replace(/'/g, "\'");
    return `<div style="display:inline-flex;align-items:center;gap:2px;background:rgba(15,23,42,0.55);border:1px solid #166534;border-radius:8px;padding:2px;">
      <button type="button" class="btn btn-primary btn-sm" style="padding:4px 8px;font-size:11px;" onclick="if(window.invLoadSectionToQuoteDraft)window.invLoadSectionToQuoteDraft('${safe}')" title="تحميل أصناف القسم في المسودة لتعديل العملة والأسعار والحفظ">${icon(s)} ${esc(s)} (للمسودة)</button>
      <button type="button" class="btn btn-secondary btn-sm" style="padding:4px 6px;font-size:10.5px;" onclick="if(window.invPrintPriceCatalogPdf)window.invPrintPriceCatalogPdf('${safe}')" title="طباعة A4 مباشرة">A4</button>
    </div>`;
  }).join("");
  bar.innerHTML = `<div style="width:100%;font-size:10.5px;color:#86efac;font-weight:700;margin-bottom:2px;">الأقسام — اضغط على القسم لتحميله في المسودة (لتعديل العملة والأسعار والحفظ والمقارنة):</div>` + chips +
    `<div style="display:inline-flex;align-items:center;gap:2px;background:rgba(15,23,42,0.55);border:1px solid #475569;border-radius:8px;padding:2px;">
      <button type="button" class="btn btn-secondary btn-sm" style="padding:4px 8px;font-size:11px;" onclick="if(window.invLoadSectionToQuoteDraft)window.invLoadSectionToQuoteDraft('all')">📦 الكل (للمسودة)</button>
      <button type="button" class="btn btn-secondary btn-sm" style="padding:4px 6px;font-size:10.5px;" onclick="if(window.invPrintPriceCatalogPdf)window.invPrintPriceCatalogPdf('all')">A4</button>
    </div>`;
};

async function openQuotationsModal() {
  document.getElementById("quotationsModal").style.display = "block";
  const [pRes, cRes] = await Promise.all([api("/api/products"), api("/api/parties")]);
  QT_PRODUCTS = (pRes && pRes.products) || [];
  const parties = (cRes && cRes.parties) || [];
  const ps = document.getElementById("qtPartySelect");
  if (ps) ps.innerHTML = `<option value="">عميل عام</option>` + parties.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
  const prs = document.getElementById("qtProdSelect");
  if (prs) prs.innerHTML = QT_PRODUCTS.map((p) => `<option value="${p.id}" data-price="${p.sale_price || 0}" data-unit="${esc(p.unit || "قطعة")}">${esc(p.name)}</option>`).join("");
  fillQtPrice();
  if (typeof window.renderQtSectionButtons === "function") window.renderQtSectionButtons();
  renderQtDraft();
  await loadQuotationsList();
}

function fillQtPrice() {
  const sel = document.getElementById("qtProdSelect");
  const opt = sel && sel.selectedOptions && sel.selectedOptions[0] ? sel.selectedOptions[0] : null;
  const inp = document.getElementById("qtPrice");
  if (inp) inp.value = (opt && opt.dataset.price) || 0;
  const uInp = document.getElementById("qtUnit");
  if (uInp) uInp.value = (opt && opt.dataset.unit) || "قطعة";
}

function addQtItem() {
  const sel = document.getElementById("qtProdSelect");
  const pid = Number(sel?.value || 0);
  const name = sel?.selectedOptions?.[0]?.textContent || "صنف";
  const unit = (document.getElementById("qtUnit")?.value || "قطعة").trim() || "قطعة";
  const qty = Number(document.getElementById("qtQty")?.value || 1);
  const price = Number(document.getElementById("qtPrice")?.value || 0);
  const note = (document.getElementById("qtItemNote")?.value || "").trim();
  if (qty <= 0) { toast("أدخل كمية صحيحة"); return; }
  QT_DRAFT_ITEMS.push({ product_id: pid, name, unit, qty, unit_price: price, total: qty * price, note });
  const nEl = document.getElementById("qtItemNote"); if (nEl) nEl.value = "";
  renderQtDraft();
}

function renderQtDraft() {
  const el = document.getElementById("qtDraftItems");
  const totEl = document.getElementById("qtTotalLbl");
  const disc = Number(document.getElementById("qtDiscount")?.value || 0);
  const sub = QT_DRAFT_ITEMS.reduce((s, x) => s + Number(x.qty) * Number(x.unit_price), 0);
  if (totEl) totEl.textContent = fmt(Math.max(0, sub - disc)) + " " + (window.__QT_ACTIVE_CUR__ || (STATE.settings && STATE.settings.currency) || "ر.ي");
  if (!el) return;
  el.innerHTML = QT_DRAFT_ITEMS.map((x, i) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid var(--border,#1e293b);">
    <span style="flex:1;">${esc(x.name)} <small style="color:#64748b;">(${esc(x.unit || "قطعة")})</small> | ${fmt(x.unit_price)} × <b>${x.qty}</b> = <b>${fmt(x.qty * x.unit_price)}</b>${x.note ? ` <small style="color:#0d5c2f;">— ${esc(x.note)}</small>` : ""}</span>
    <button type="button" class="btn btn-danger btn-sm" style="padding:1px 6px;font-size:10px;" onclick="QT_DRAFT_ITEMS.splice(${i},1);renderQtDraft()">✕</button>
  </div>`).join("");
}

function qtCurFullName(c) {
  const s = String(c || "ر.ي").trim();
  if (s === "ر.ي" || s.includes("يمني")) return "ريال يمني";
  if (s === "ر.س" || s.includes("سعودي")) return "ريال سعودي";
  if (s === "$" || s.includes("USD") || s.includes("دولار")) return "دولار أمريكي";
  if (s === "د.إ" || s.includes("إماراتي")) return "درهم إماراتي";
  return s;
}
function cancelEditQuotation() {
  QT_EDIT_ID = null;
  QT_DRAFT_ITEMS = [];
  window.__QT_ACTIVE_CUR__ = null;
  const fxSel = document.getElementById("qtFxCur"); if (fxSel) fxSel.value = "ر.ي";
  const bn = document.getElementById("qtEditBanner");
  if (bn) bn.style.display = "none";
  const refEl = document.getElementById("qtRefNo"); if (refEl) refEl.value = "";
  const vuEl = document.getElementById("qtValidUntil"); if (vuEl) vuEl.value = "";
  const dEl = document.getElementById("qtDiscount"); if (dEl) dEl.value = "0";
  const nEl = document.getElementById("qtNotes"); if (nEl) nEl.value = "";
  const btn = document.getElementById("qtSaveBtn");
  if (btn) btn.innerHTML = `💾 حفظ عرض السعر (<span id="qtTotalLbl">0</span>)`;
  renderQtDraft();
}

function startEditQuotation(id) {
  const q = QT_ARCHIVE_ALL.find((x) => Number(x.id) === Number(id));
  if (!q) return;
  QT_EDIT_ID = q.id;
  QT_DRAFT_ITEMS = (q.items || []).map((it) => ({
    product_id: Number(it.product_id || 0),
    name: it.name || "صنف",
    unit: it.unit || "قطعة",
    qty: Number(it.qty || 1),
    unit_price: Number(it.unit_price || 0),
    total: Number(it.qty || 1) * Number(it.unit_price || 0),
    note: it.note || "",
  }));
  const ps = document.getElementById("qtPartySelect"); if (ps) ps.value = q.party_id ? String(q.party_id) : "";
  const refEl = document.getElementById("qtRefNo"); if (refEl) refEl.value = q.ref_no || "";
  const vuEl = document.getElementById("qtValidUntil"); if (vuEl) vuEl.value = q.valid_until || "";
  const dEl = document.getElementById("qtDiscount"); if (dEl) dEl.value = String(q.discount || 0);
  const nEl = document.getElementById("qtNotes"); if (nEl) nEl.value = q.notes || "";
  window.__QT_ACTIVE_CUR__ = q.currency || (STATE.settings && STATE.settings.currency) || "ر.ي";
  const fxSel = document.getElementById("qtFxCur"); if (fxSel) fxSel.value = window.__QT_ACTIVE_CUR__;
  const bn = document.getElementById("qtEditBanner");
  const bt = document.getElementById("qtEditBannerTxt");
  if (bt) bt.textContent = `✏️ وضع تعديل العرض ${q.ref_no || ("#" + q.id)} (${q.party_name || "عميل عام"})`;
  if (bn) bn.style.display = "flex";
  const btn = document.getElementById("qtSaveBtn");
  if (btn) btn.innerHTML = `💾 حفظ التعديلات (<span id="qtTotalLbl">0</span>)`;
  renderQtDraft();
  const modal = document.getElementById("quotationsModal");
  if (modal) modal.scrollTop = 0;
}

async function submitQuotation() {
  if (!QT_DRAFT_ITEMS.length) { toast("أضف صنفاً واحداً على الأقل"); return; }
  const ps = document.getElementById("qtPartySelect");
  const payload = {
    party_id: ps?.value ? Number(ps.value) : null,
    party_name: ps?.selectedOptions?.[0]?.textContent || "عميل عام",
    ref_no: (document.getElementById("qtRefNo")?.value || "").trim(),
    valid_until: document.getElementById("qtValidUntil")?.value || "",
    items: QT_DRAFT_ITEMS,
    currency: window.__QT_ACTIVE_CUR__ || (STATE.settings && STATE.settings.currency) || "ر.ي",
    discount: Number(document.getElementById("qtDiscount")?.value || 0),
    notes: (document.getElementById("qtNotes")?.value || "").trim(),
  };
  try {
    if (QT_EDIT_ID) {
      await api(`/api/quotations/${QT_EDIT_ID}`, { method: "PUT", body: JSON.stringify(payload) });
      toast("✅ تم تحديث عرض السعر وحفظ نسخة جديدة في الأرشيف");
    } else {
      await api("/api/quotations", { method: "POST", body: JSON.stringify(payload) });
      toast("✅ تم حفظ عرض السعر في الأرشيف");
    }
    cancelEditQuotation();
    await loadQuotationsList();
  } catch (e) { toast(e.message || "تعذر حفظ العرض"); }
}


window.applyQtDraftCurrency = function () {
  const curSel = document.getElementById("qtFxCur");
  const rateInp = document.getElementById("qtFxRate");
  const targetCur = (curSel && curSel.value) || "ر.ي";
  const rate = targetCur === "ر.ي" ? 1 : Number((rateInp && rateInp.value) || 0);
  if (!rate || rate <= 0) {
    toast("⚠️ أدخل سعر الصرف أولاً (كم يساوي 1 " + targetCur + " بالريال اليمني)");
    return;
  }
  if (!Array.isArray(QT_DRAFT_ITEMS) || !QT_DRAFT_ITEMS.length) {
    toast("أضف أصنافاً للعرض أولاً ثم اضغط تحويل");
    return;
  }
  QT_DRAFT_ITEMS.forEach((it) => {
    if (it._base_price == null) it._base_price = Number(it.unit_price || 0);
    it.unit_price = targetCur === "ر.ي" ? Math.round(it._base_price) : Math.round((it._base_price / rate) * 100) / 100;
    it.total = Math.round(Number(it.qty || 1) * Number(it.unit_price) * 100) / 100;
  });
  window.__QT_ACTIVE_CUR__ = targetCur;
  if (typeof renderQtDraft === "function") renderQtDraft();
  toast("💱 تم تحويل أسعار العرض إلى: " + qtCurFullName(targetCur) + " (" + targetCur + ")");
};

function buildQuotationPdfBody(q) {
  const curr = (q && q.currency) || (STATE.settings && STATE.settings.currency) || "ر.ي";
  const rows = (q.items || []).map((it, idx) => `<tr>
    <td style="width:5%;text-align:center;padding:4px 2px;">${idx + 1}</td>
    <td style="width:37%;text-align:right;font-weight:700;line-height:1.35;word-break:normal;padding:4px 6px;">${esc(it.name || "")}</td>
    <td style="width:9%;text-align:center;white-space:nowrap;">${esc(it.unit || "قطعة")}</td>
    <td class="bwe-fx-num" data-fx-base="${Number(it.unit_price || 0)}" style="width:13%;text-align:center;white-space:nowrap;">${fmt(it.unit_price || 0)}</td>
    <td style="width:8%;text-align:center;white-space:nowrap;">${fmt(it.qty || 1)}</td>
    <td class="bwe-fx-money" data-fx-base="${Number(it.qty || 1) * Number(it.unit_price || 0)}" style="width:16%;text-align:center;font-weight:800;color:#0d5c2f;white-space:nowrap;">${fmt(Number(it.qty || 1) * Number(it.unit_price || 0))} ${esc(curr)}</td>
    <td style="width:12%;text-align:right;font-size:9.5px;">${it.note ? esc(it.note) : ""}</td>
  </tr>`).join("");
  const sub = Number(q.subtotal != null ? q.subtotal : (q.items || []).reduce((s, it) => s + Number(it.qty || 1) * Number(it.unit_price || 0), 0));
  const disc = Number(q.discount || 0);
  const tot = Math.max(0, sub - disc);
  return `
    <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
      <thead>
        <tr>
          <th style="width:5%;text-align:center;">م</th>
          <th style="width:37%;text-align:right;padding-right:6px;">البيان</th>
          <th style="width:9%;text-align:center;">الوحدة</th>
          <th style="width:13%;text-align:center;">سعر الوحدة</th>
          <th style="width:8%;text-align:center;">الكمية</th>
          <th style="width:16%;text-align:center;">الإجمالي الكلي</th>
          <th style="width:12%;text-align:center;">ملاحظات</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div style="margin-top:10px;display:flex;justify-content:flex-end;">
      <table style="width:270px !important;margin:0 !important;">
        <tr><td style="font-weight:700;">المجموع الفرعي</td><td style="text-align:center;">${fmt(sub)} ${esc(curr)}</td></tr>
        ${disc > 0 ? `<tr><td style="font-weight:700;color:#b91c1c;">الخصم</td><td style="text-align:center;color:#b91c1c;">-${fmt(disc)} ${esc(curr)}</td></tr>` : ""}
        <tr><td style="font-weight:900;background:#ecfdf5 !important;color:#14532d !important;">الإجمالي الكلي النهائي</td><td class="bwe-fx-money bwe-fx-grand" data-fx-base="${tot}" style="text-align:center;font-weight:900;font-size:13px;background:#ecfdf5 !important;color:#14532d !important;">${fmt(tot)} ${esc(curr)}</td></tr>
      </table>
    </div>
    <div class="bwe-fx-tafqeet" data-fx-base="${tot}" style="margin-top:6px;padding:6px 10px;background:#f0fdf4;border:1px solid #bbf7d0;border-right:4px solid #0d5c2f;border-radius:6px;font-size:11px;font-weight:800;color:#14532d;text-align:center;">${esc(typeof tafqeetAr === "function" ? tafqeetAr(tot, qtCurFullName(curr)) : "")}</div>
    ${q.valid_until ? `<div style="margin-top:8px;font-size:11px;color:#166534;"><strong>صالح حتى تاريخ:</strong> ${esc(q.valid_until)}</div>` : ""}
    <div class="bwe-sig-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:26px;text-align:center;font-weight:800;font-size:12.5px;color:#0d5c2f;">
      <div class="bwe-sig-box" style="border:1px dashed #86efac;border-radius:8px;padding:10px;">
        <div>مدير الحسابات</div>
        <div class="bwe-sig-line" style="margin:34px auto 0;border-top:1.5px solid #0d5c2f;width:72%;padding-top:4px;font-size:11px;color:#475569;font-weight:600;">التوقيع والختم</div>
      </div>
      <div class="bwe-sig-box" style="border:1px dashed #86efac;border-radius:8px;padding:10px;">
        <div>المدير العام</div>
        <div class="bwe-sig-line" style="margin:34px auto 0;border-top:1.5px solid #0d5c2f;width:72%;padding-top:4px;font-size:11px;color:#475569;font-weight:600;">التوقيع والختم</div>
      </div>
    </div>
  `;
}

function openQuotationPdf(id) {
  const q = QT_ARCHIVE_ALL.find((x) => Number(x.id) === Number(id));
  if (!q) return;
  if (!window.BithraPdfStudio) { toast("محرر PDF غير جاهز"); return; }
  window.BithraPdfStudio.openEditor({
    subject: `عرض سعر — ${q.party_name || "عميل عام"}`,
    refNo: q.ref_no || `QT-${q.id}`,
    date: q.date || todayStr(),
    recipient: q.party_name || "عميل عام",
    bodyHtml: buildQuotationPdfBody(q),
    notes: q.notes || ("الأسعار ب" + qtCurFullName(q.currency || (STATE.settings && STATE.settings.currency) || "ر.ي") + " • العرض صالح حسب المدة الموضحة أعلاه."),
    jobName: `Quote_${q.ref_no || q.id}`,
    orientation: "portrait",
  });
}

function previewDraftQuotationPdf() {
  if (!QT_DRAFT_ITEMS.length) { toast("أضف صنفاً واحداً على الأقل للمعاينة"); return; }
  const ps = document.getElementById("qtPartySelect");
  const sub = QT_DRAFT_ITEMS.reduce((s, x) => s + Number(x.qty) * Number(x.unit_price), 0);
  const disc = Number(document.getElementById("qtDiscount")?.value || 0);
  const q = {
    id: QT_EDIT_ID || 0,
    ref_no: (document.getElementById("qtRefNo")?.value || "").trim() || "QT-DRAFT",
    party_name: ps?.selectedOptions?.[0]?.textContent || "عميل عام",
    date: new Date().toISOString().slice(0, 10),
    valid_until: document.getElementById("qtValidUntil")?.value || "",
    items: QT_DRAFT_ITEMS,
    currency: window.__QT_ACTIVE_CUR__ || (STATE.settings && STATE.settings.currency) || "ر.ي",
    subtotal: sub,
    discount: disc,
    total: Math.max(0, sub - disc),
    notes: (document.getElementById("qtNotes")?.value || "").trim(),
  };
  if (window.BithraPdfStudio) {
    window.BithraPdfStudio.openEditor({
      subject: `عرض سعر — ${q.party_name}`,
      refNo: q.ref_no,
      date: q.date,
      recipient: q.party_name,
      bodyHtml: buildQuotationPdfBody(q),
      notes: q.notes || ("الأسعار ب" + qtCurFullName(q.currency) + " • مسودة عرض سعر قبل الحفظ."),
      jobName: `Quote_${q.ref_no}`,
    });
  }
}

function toggleQtCompare(id, checked) {
  const num = Number(id);
  if (checked) QT_COMPARE_IDS.add(num); else QT_COMPARE_IDS.delete(num);
  const cnt = document.getElementById("qtCompareCount");
  if (cnt) cnt.textContent = String(QT_COMPARE_IDS.size);
}

function compareSelectedQuotations() {
  const panel = document.getElementById("qtComparePanel");
  if (!panel) return;
  const chosen = QT_ARCHIVE_ALL.filter((q) => QT_COMPARE_IDS.has(Number(q.id)));
  if (chosen.length < 2) {
    toast("اختر عرضين على الأقل للمقارنة");
    return;
  }
  const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
  const totals = chosen.map((q) => Number(q.total || 0));
  const minTot = Math.min(...totals);
  const maxTot = Math.max(...totals);
  const itemNames = Array.from(new Set(chosen.flatMap((q) => (q.items || []).map((it) => String(it.name || "").trim())).filter(Boolean)));
  const headCols = chosen.map((q) => `<th style="padding:7px 6px !important;border:1px solid #bbf7d0 !important;background:#0d5c2f !important;color:#ffffff !important;font-size:11px !important;text-align:center !important;white-space:nowrap;">${esc(q.ref_no || ("#" + q.id))}<br/><span style="font-weight:500;font-size:10px;color:#dcfce7 !important;">${esc(q.party_name || "")}</span></th>`).join("");
  const itemRows = itemNames.map((nm, idx) => {
    const bg = idx % 2 === 0 ? "#ffffff" : "#f8faf9";
    const cells = chosen.map((q) => {
      const found = (q.items || []).find((it) => String(it.name || "").trim() === nm);
      return `<td style="padding:6px 5px !important;border:1px solid #cbd5e1 !important;background:${bg} !important;color:#0f172a !important;text-align:center !important;font-size:11px !important;white-space:nowrap;">${found ? `<b style="color:#0d5c2f;">${fmt(found.unit_price)}</b> × ${fmt(found.qty)}` : "—"}</td>`;
    }).join("");
    return `<tr><td style="padding:6px 7px !important;border:1px solid #cbd5e1 !important;background:${bg} !important;color:#0f172a !important;font-size:11px !important;font-weight:700 !important;text-align:right !important;min-width:130px;line-height:1.4;">${esc(nm)}</td>${cells}</tr>`;
  }).join("");
  const totRow = chosen.map((q) => {
    const t = Number(q.total || 0);
    const col = t === minTot ? "#15803d" : (t === maxTot ? "#b91c1c" : "#0f172a");
    const cellBg = t === minTot ? "#dcfce7" : (t === maxTot ? "#fee2e2" : "#f1f5f9");
    return `<td style="padding:8px 6px !important;border:1px solid #86efac !important;background:${cellBg} !important;color:${col} !important;text-align:center !important;font-weight:900 !important;font-size:11.5px !important;white-space:nowrap;">${fmt(t)} ${esc(curr)}${t === minTot ? "<br/><span style='font-size:10px;'>✓ الأقل سعراً</span>" : ""}</td>`;
  }).join("");
  panel.style.display = "block";
  panel.innerHTML = `<div style="border:1.5px solid #0d5c2f;border-radius:12px;padding:10px;background:#ffffff !important;color:#0f172a !important;box-shadow:0 4px 14px rgba(13,92,47,0.12);overflow:hidden;">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
      <strong style="font-size:12.5px;color:#0d5c2f !important;">📊 مقارنة العروض المحددة (${chosen.length})</strong>
      <button type="button" style="background:#f1f5f9 !important;color:#0f172a !important;border:1px solid #cbd5e1 !important;border-radius:7px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer;" onclick="document.getElementById('qtComparePanel').style.display='none'">إخفاء</button>
    </div>
    <div style="width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;border-radius:8px;border:1px solid #cbd5e1;">
      <table style="width:100%;border-collapse:collapse;margin:0 !important;background:#ffffff !important;">
        <thead><tr><th style="padding:7px 8px !important;border:1px solid #bbf7d0 !important;background:#0d5c2f !important;color:#ffffff !important;font-size:11px !important;text-align:right !important;min-width:130px;">الصنف / البند</th>${headCols}</tr></thead>
        <tbody>${itemRows}<tr><td style="padding:8px 7px !important;border:1px solid #86efac !important;background:#ecfdf5 !important;color:#0d5c2f !important;font-weight:900 !important;font-size:11.5px !important;text-align:right !important;">الإجمالي النهائي</td>${totRow}</tr></tbody>
      </table>
    </div>
  </div>`;
}

function renderQuotationsArchive() {
  const el = document.getElementById("quotationsList");
  if (!el) return;
  const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
  const qStr = (document.getElementById("qtArchiveSearch")?.value || "").trim().toLowerCase();
  const stFilter = document.getElementById("qtArchiveFilter")?.value || "all";
  let list = QT_ARCHIVE_ALL.slice();
  if (stFilter === "open") list = list.filter((q) => q.status !== "converted");
  if (stFilter === "converted") list = list.filter((q) => q.status === "converted");
  if (qStr) {
    list = list.filter((q) => {
      const hay = `${q.id} ${q.ref_no || ""} ${q.party_name || ""} ${q.date || ""} ${(q.items || []).map((i) => i.name).join(" ")}`.toLowerCase();
      return hay.includes(qStr);
    });
  }
  if (!list.length) {
    el.innerHTML = `<div class="text-muted" style="text-align:center;padding:16px;">لا توجد عروض أسعار مطابقة في الأرشيف</div>`;
    return;
  }
  el.innerHTML = list.map((q) => {
    const refLabel = q.ref_no || `#${q.id}`;
    const lines = (q.items || []).map((i) => `- ${i.name} × ${i.qty} = ${fmt(i.total)}`).join("\n");
    const qCur = q.currency || curr;
    const msg = `السلام عليكم ${q.party_name}\nعرض سعر ${refLabel} من ${STATE.settings.shop_name || "بذرة نجاح"}:\n${lines}\nالإجمالي: ${fmt(q.total)} ${qCur}${q.valid_until ? "\nصالح حتى: " + q.valid_until : ""}`;
    const wa = buildWaUrl(q.party_phone, msg);
    const checked = QT_COMPARE_IDS.has(Number(q.id)) ? "checked" : "";
    return `<div style="padding:10px;border:1px solid var(--border,#334155);border-radius:10px;margin-bottom:8px;background:var(--surface,#0f172a);">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;">
          <input type="checkbox" ${checked} onchange="toggleQtCompare(${q.id}, this.checked)" />
          <strong>${esc(refLabel)} — ${esc(q.party_name)}</strong>
          ${q.revision && q.revision > 1 ? `<span style="font-size:10px;background:#1e3a8a;color:#bfdbfe;padding:1px 6px;border-radius:99px;">نسخة ${q.revision}</span>` : ""}
        </label>
        <span style="color:#10b981;font-weight:800;font-size:13px;">${fmt(q.total)} ${esc(qCur)}</span>
      </div>
      <div class="text-muted" style="font-size:11px;margin-bottom:6px;">${esc(q.date)}${q.valid_until ? ` • صالح حتى ${esc(q.valid_until)}` : ""} • ${(q.items || []).length} صنف | ${q.status === "converted" ? "✅ محوّل لفاتورة" : "مفتوح"}</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary btn-sm" style="padding:4px 8px;font-size:11px;" onclick="openQuotationPdf(${q.id})">📄 PDF / تحرير</button>
        <button type="button" class="btn btn-secondary btn-sm" style="padding:4px 8px;font-size:11px;" onclick="startEditQuotation(${q.id})">✏️ تعديل</button>
        ${q.status !== "converted" ? `<button type="button" class="btn btn-primary btn-sm" style="padding:4px 8px;font-size:11px;background:#0284c7;" onclick="convertQuotation(${q.id})">تحويل لفاتورة</button>` : ""}
        <a class="btn btn-whatsapp btn-sm" style="padding:4px 8px;font-size:11px;text-decoration:none;" href="${wa}" target="_blank">💬 واتساب</a>
        ${!IS_CASHIER_MODE ? `<button type="button" class="btn btn-danger btn-sm" style="padding:4px 8px;font-size:11px;" onclick="deleteQuotation(${q.id})">حذف</button>` : ""}
      </div>
    </div>`;
  }).join("");
}

async function loadQuotationsList() {
  const el = document.getElementById("quotationsList");
  if (!el) return;
  try {
    const res = await api("/api/quotations");
    QT_ARCHIVE_ALL = (res && res.quotations) || [];
    renderQuotationsArchive();
  } catch (e) { el.innerHTML = `<div class="text-muted">تعذر التحميل</div>`; }
}

async function convertQuotation(id) {
  const isCash = window.confirm("اضغط موافق لتحويله كفاتورة نقدية، أو إلغاء لتحويله كفاتورة آجلة.");
  try {
    await api(`/api/quotations/${id}/convert`, { method: "POST", body: JSON.stringify({ mode: isCash ? "cash" : "credit" }) });
    toast("✅ تم تحويل عرض السعر إلى فاتورة وخصم المخزون!");
    await loadQuotationsList();
    if (typeof loadDashboard === "function") loadDashboard();
    if (typeof loadInvoices === "function") loadInvoices();
  } catch (e) { toast(e.message || "تعذر التحويل"); }
}

async function deleteQuotation(id) {
  if (!(await daftarConfirm("هل أنت متأكد من حذف عرض السعر؟", { danger: true }))) return;
  QT_COMPARE_IDS.delete(Number(id));
  try { await api(`/api/quotations/${id}`, { method: "DELETE" }); await loadQuotationsList(); } catch (e) { toast(e.message); }
}

// --- Quick Returns ---
window._RET_ALL_INVOICES = [];
function fillRetOrigInvoices() {
  const el = document.getElementById("retOrigInv");
  if (!el) return;
  const rType = document.getElementById("retType")?.value || "sale_return";
  const wantType = rType === "purchase_return" ? "purchase" : "sale";
  const list = (window._RET_ALL_INVOICES || []).filter((i) => i && !i.deleted_at && i.type === wantType).slice(0, 60);
  el.innerHTML = `<option value="">الفاتورة الأصلية (اختياري — يُوصى بالاختيار لضبط التكلفة التاريخية)</option>` +
    list.map((i) => `<option value="${i.id}">#${esc(i.invoice_no || i.id)} — ${esc(i.party_name || (wantType === "sale" ? "عميل نقدي" : "مورّد نقدي"))} — ${fmt(i.total)} (${esc(i.date || "")})</option>`).join("");
}

async function openReturnsModal() {
  document.getElementById("returnsModal").style.display = "block";
  const [pRes, cRes, iRes] = await Promise.all([api("/api/products"), api("/api/parties"), api("/api/invoices")]);
  const prods = (pRes && pRes.products) || [];
  const parties = (cRes && cRes.parties) || [];
  window._RET_ALL_INVOICES = (iRes && iRes.invoices) || [];
  document.getElementById("retParty").innerHTML = `<option value="">عام (بدون حساب)</option>` + parties.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
  document.getElementById("retProd").innerHTML = prods.map((p) => `<option value="${p.id}" data-sale="${p.sale_price || 0}" data-cost="${p.cost_price || 0}">${esc(p.name)} (متاح: ${p.stock_qty || 0})</option>`).join("");
  fillRetOrigInvoices();
  fillRetPrice();
  const rets = window._RET_ALL_INVOICES.filter((i) => i.type === "sale_return" || i.type === "purchase_return").slice(0, 12);
  const el = document.getElementById("returnsRecentList");
  const stLabel = (st) => st === "paid" ? "مدفوع" : (st === "partial" ? "جزئي" : "على الحساب");
  if (el) el.innerHTML = rets.length ? rets.map((r) => `<div style="padding:7px 9px;border-bottom:1px solid var(--border,#1e293b);font-size:12px;"><strong>${r.type === "sale_return" ? "مرتجع مبيعات" : "مرتجع مشتريات"}</strong> — ${fmt(r.total)} <span style="opacity:.85;">[${stLabel(r.payment_status)}]</span>${r.original_invoice_id ? ` <small class="text-muted">• أصل #${r.original_invoice_id}</small>` : ""} <small class="text-muted">(${esc(r.date)})</small></div>`).join("") : `<div class="text-muted" style="text-align:center;font-size:12px;">لا توجد مرتجعات مسجلة بعد</div>`;
}

function fillRetPrice() {
  const t = document.getElementById("retType")?.value || "sale_return";
  const sel = document.getElementById("retProd");
  const opt = sel && sel.selectedOptions && sel.selectedOptions[0];
  const price = opt ? (t === "sale_return" ? opt.dataset.sale : opt.dataset.cost) : 0;
  const inp = document.getElementById("retPrice");
  if (inp) inp.value = price || 0;
}

async function submitQuickReturn() {
  try {
    await api("/api/returns/quick", {
      method: "POST",
      body: JSON.stringify({
        type: document.getElementById("retType").value,
        party_id: document.getElementById("retParty").value ? Number(document.getElementById("retParty").value) : null,
        product_id: Number(document.getElementById("retProd").value || 0),
        qty: Number(document.getElementById("retQty").value || 1),
        unit_price: Number(document.getElementById("retPrice").value || 0),
        original_invoice_id: (document.getElementById("retOrigInv") && document.getElementById("retOrigInv").value) ? Number(document.getElementById("retOrigInv").value) : null,
        settle_mode: document.getElementById("retSettle").value,
        notes: (document.getElementById("retNotes").value || "").trim(),
      }),
    });
    toast("✅ تم تنفيذ المرتجع وتحديث المخزون والحساب!");
    document.getElementById("retNotes").value = "";
    await openReturnsModal();
    if (typeof loadDashboard === "function") loadDashboard();
  } catch (e) { toast(e.message || "تعذر تنفيذ المرتجع"); }
}

// --- Top Selling, Highest Profit & Stagnant Products ---
async function openTopProductsModal() {
  document.getElementById("topProductsModal").style.display = "block";
  await loadTopProductsReport();
}

function switchTpTab(tab) {
  TP_TAB = tab;
  [["sell", "tpTabSell"], ["profit", "tpTabProfit"], ["stag", "tpTabStag"]].forEach(([k, id]) => {
    const b = document.getElementById(id);
    if (b) b.className = k === tab ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
  });
  renderTopProductsBody();
}

async function loadTopProductsReport() {
  const days = Number(document.getElementById("tpDays")?.value || 30);
  try {
    TP_DATA = await api(`/api/reports/top-products?days=${days}`);
    renderTopProductsBody();
  } catch (e) { document.getElementById("topProductsBody").innerHTML = `<div class="text-muted">تعذر تحميل التقرير</div>`; }
}

function renderTopProductsBody() {
  const el = document.getElementById("topProductsBody");
  if (!el || !TP_DATA) return;
  const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
  if (TP_TAB === "stag") {
    const list = TP_DATA.stagnant || [];
    el.innerHTML = list.length ? list.map((p) => `<div style="display:flex;justify-content:space-between;padding:9px;border-bottom:1px solid var(--border,#1e293b);font-size:13px;">
      <div><strong>${esc(p.name)}</strong><br><small class="text-muted">المخزون: ${p.stock_qty}</small></div>
      <span style="color:#f59e0b;font-weight:700;">رأس مال راكد: ${fmt(p.cost_value)} ${esc(curr)}</span>
    </div>`).join("") : `<div class="text-muted" style="text-align:center;padding:18px;">🎉 ممتاز! لا توجد أصناف راكدة في هذه الفترة</div>`;
    return;
  }
  const list = TP_TAB === "profit" ? (TP_DATA.top_profit || []) : (TP_DATA.top_selling || []);
  el.innerHTML = list.length ? list.map((p, i) => `<div style="display:flex;justify-content:space-between;padding:9px;border-bottom:1px solid var(--border,#1e293b);font-size:13px;">
    <div><strong>${i + 1}. ${esc(p.name)}</strong><br><small class="text-muted">المباع: ${p.qty} | الإيراد: ${fmt(p.revenue)}</small></div>
    <span style="color:#10b981;font-weight:800;">ربح: ${fmt(p.profit)} ${esc(curr)}</span>
  </div>`).join("") : `<div class="text-muted" style="text-align:center;padding:18px;">لا توجد مبيعات مسجّلة في هذه الفترة</div>`;
}

// --- Supplier Bills & Due Dates ---
async function openSupplierBillsModal() {
  document.getElementById("supplierBillsModal").style.display = "block";
  const cRes = await api("/api/parties");
  const parties = (cRes && cRes.parties) || [];
  document.getElementById("sbParty").innerHTML = parties.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
  const d = document.getElementById("sbDueDate");
  if (d && !d.value) d.value = todayISO();
  await loadSupplierBills();
}

async function submitSupplierBill() {
  const ps = document.getElementById("sbParty");
  try {
    await api("/api/supplier-bills", {
      method: "POST",
      body: JSON.stringify({
        party_id: Number(ps?.value || 0),
        supplier_name: ps?.selectedOptions?.[0]?.textContent || "مورّد",
        amount: Number(document.getElementById("sbAmount")?.value || 0),
        due_date: document.getElementById("sbDueDate")?.value || "",
        note: (document.getElementById("sbNote")?.value || "").trim(),
      }),
    });
    document.getElementById("sbAmount").value = "";
    document.getElementById("sbNote").value = "";
    toast("✅ تم حفظ موعد سداد المورّد");
    await loadSupplierBills();
  } catch (e) { toast(e.message); }
}

async function loadSupplierBills() {
  const el = document.getElementById("sbList");
  const sum = document.getElementById("sbSummary");
  if (!el) return;
  const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
  try {
    const res = await api("/api/supplier-bills");
    const list = (res && res.bills) || [];
    const btn = document.getElementById("btnSupplierBills");
    if (btn) btn.textContent = res.overdue_count ? `🚚 التزامات الموردين (${res.overdue_count})` : "🚚 التزامات الموردين";
    if (sum) sum.textContent = `إجمالي المستحق للموردين: ${fmt(res.pending_total || 0)} ${curr} | المتأخرة: ${res.overdue_count || 0}`;
    if (!list.length) { el.innerHTML = `<div class="text-muted" style="text-align:center;padding:16px;">لا توجد فواتير مورّدين آجلة</div>`; return; }
    el.innerHTML = list.map((b) => {
      const col = b.status === "paid" ? "#10b981" : (b.overdue ? "#f87171" : "#f59e0b");
      return `<div style="padding:10px;border:1px solid var(--border,#334155);border-radius:10px;margin-bottom:8px;background:var(--bg,#07111e);">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <strong>${esc(b.supplier_name)}</strong>
          <span style="color:${col};font-weight:800;">${fmt(b.amount)} ${esc(curr)}</span>
        </div>
        <div class="text-muted" style="font-size:11.5px;margin-bottom:6px;">الاستحقاق: ${esc(b.due_date)} — ${b.status === "paid" ? "مدفوع ✓" : (b.overdue ? "متأخر ⚠️" : "قادم")}${b.note ? " | " + esc(b.note) : ""}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${b.status !== "paid" ? `<button type="button" class="btn btn-success btn-sm" onclick="paySupplierBill(${b.id})">✅ تم السداد</button>` : ""}
          ${!IS_CASHIER_MODE ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteSupplierBill(${b.id})">حذف</button>` : ""}
        </div>
      </div>`;
    }).join("");
  } catch (e) {}
}

async function paySupplierBill(id) {
  const rec = window.confirm("تسجيل هذا السداد أيضاً كدفعة في كشف حساب المورّد؟");
  try { await api(`/api/supplier-bills/${id}/pay`, { method: "POST", body: JSON.stringify({ record_tx: rec }) }); toast("✅ تم السداد"); await loadSupplierBills(); } catch (e) { toast(e.message); }
}

async function deleteSupplierBill(id) {
  if (!(await daftarConfirm("هل أنت متأكد من حذف هذا الالتزام؟", { danger: true }))) return;
  try { await api(`/api/supplier-bills/${id}`, { method: "DELETE" }); await loadSupplierBills(); } catch (e) { toast(e.message); }
}

// --- Multi-Warehouse ---
async function openWarehousesModal() {
  document.getElementById("warehousesModal").style.display = "block";
  await loadWarehouses();
}

async function loadWarehouses() {
  try {
    const res = await api("/api/warehouses");
    const whs = res.warehouses || [];
    const prods = res.products || [];
    const trs = res.transfers || [];
    document.getElementById("whListBar").innerHTML = whs.map((w) => `<span style="padding:5px 10px;border-radius:999px;background:var(--bg,#07111e);border:1px solid var(--border,#334155);font-size:12px;">🏭 ${esc(w.name)}</span>`).join("");
    const opts = whs.map((w) => `<option value="${w.id}">${esc(w.name)}</option>`).join("");
    document.getElementById("whTrFrom").innerHTML = opts;
    document.getElementById("whTrTo").innerHTML = opts;
    if (whs.length > 1) document.getElementById("whTrTo").value = String(whs[1].id);
    document.getElementById("whTrProd").innerHTML = prods.map((p) => `<option value="${p.id}">${esc(p.name)} (الكل: ${p.stock_qty})</option>`).join("");
    const body = document.getElementById("whBody");
    const prodHtml = prods.slice(0, 20).map((p) => {
      const parts = whs.map((w) => `${esc(w.name)}: ${Number((p.wh_stock && p.wh_stock[String(w.id)]) || 0)}`).join(" | ");
      return `<div style="padding:6px 8px;border-bottom:1px solid var(--border,#1e293b);font-size:12px;"><strong>${esc(p.name)}</strong><br><small class="text-muted">${parts}</small></div>`;
    }).join("");
    const trHtml = trs.slice(0, 10).map((t) => `<div style="padding:5px 8px;font-size:11.5px;color:#38bdf8;">🔄 ${esc(t.product_name)} × ${t.qty}: ${esc(t.from_name)} ← ${esc(t.to_name)} (${esc(t.date)})</div>`).join("");
    body.innerHTML = prodHtml + (trHtml ? `<div style="margin-top:8px;font-weight:700;font-size:12px;">آخر النقل</div>${trHtml}` : "");
  } catch (e) {}
}

async function addWarehouse() {
  const name = (document.getElementById("whNewName")?.value || "").trim();
  if (!name) { toast("أدخل اسم المخزن"); return; }
  try { await api("/api/warehouses", { method: "POST", body: JSON.stringify({ name }) }); document.getElementById("whNewName").value = ""; toast("✅ تمت إضافة المخزن"); await loadWarehouses(); } catch (e) { toast(e.message); }
}

async function submitWhTransfer() {
  try {
    await api("/api/warehouses/transfer", {
      method: "POST",
      body: JSON.stringify({
        product_id: Number(document.getElementById("whTrProd").value || 0),
        from_wh_id: Number(document.getElementById("whTrFrom").value || 0),
        to_wh_id: Number(document.getElementById("whTrTo").value || 0),
        qty: Number(document.getElementById("whTrQty").value || 0),
      }),
    });
    toast("✅ تم نقل الكمية بنجاح");
    await loadWarehouses();
  } catch (e) { toast(e.message || "تعذر النقل"); }
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => { loadSupplierBills(); }, 3500);
});

window.revealLicenseNow = function(){ window._forceShowLicenseCard = true; const c = document.getElementById("licenseCard"); if(c) c.style.display="block"; if(typeof loadLicenseInfo==="function") loadLicenseInfo(); };



// =========================================================================
// v42: SQLite .db Export & Import (Native Android SQLiteDatabase)
// =========================================================================
async function exportSqliteDb() {
  try {
    if (!window.DaftarNativeBridge || typeof window.DaftarNativeBridge.exportSqliteDbToDownloads !== "function") {
      toast("حفظ ملف SQLite (.db) متاح داخل تطبيق الأندرويد (v42+)");
      return;
    }
    toast("💾 جاري إنشاء وحفظ ملف SQLite (.db)...");
    const res = await api("/api/db/raw");
    const now = new Date();
    const fname = `daftar_backup_${todayISO()}.db`;
    const out = String(window.DaftarNativeBridge.exportSqliteDbToDownloads(JSON.stringify(res.db || {}), fname) || "");
    if (out.startsWith("OK:")) toast(`✅ تم حفظ قاعدة البيانات في التنزيلات: ${out.slice(3)}`);
    else toast("❌ " + (out.replace(/^ERR:/, "") || "تعذر حفظ ملف .db"));
  } catch (e) { toast(e.message || "تعذر حفظ ملف .db"); }
}

function handleSqliteDbImport(evt) {
  const file = evt && evt.target && evt.target.files && evt.target.files[0];
  if (!file) return;
  evt.target.value = "";
  if (!window.DaftarNativeBridge || typeof window.DaftarNativeBridge.importSqliteDbFromBase64 !== "function") {
    toast("استيراد ملف .db متاح داخل تطبيق الأندرويد (v42+)");
    return;
  }
  if (!window.confirm(`هل تريد استيراد البيانات من الملف "${file.name}"؟\nسيتم الحفاظ على كود الجهاز والترخيص الحالي.`)) return;
  toast("📂 جاري قراءة قاعدة البيانات (.db)...");
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const b64 = String(reader.result || "").split(",")[1] || "";
      const raw = String(window.DaftarNativeBridge.importSqliteDbFromBase64(b64) || "{}");
      const parsed = JSON.parse(raw);
      if (!parsed.ok) { toast("❌ " + (parsed.error || "ملف .db غير صالح")); return; }
      const imp = await api("/api/db/import-sqlite", { method: "POST", body: JSON.stringify({ data: parsed.data }) });
      toast(`✅ تم استيراد ${imp.count || 0} سجل بنجاح!`);
      if (typeof loadDashboard === "function") loadDashboard();
      if (typeof loadParties === "function") loadParties();
      if (typeof loadProducts === "function") loadProducts();
    } catch (e) { toast(e.message || "تعذر استيراد ملف .db"); }
  };
  reader.readAsDataURL(file);
}

// =========================================================================
// v42: Comprehensive Reports Center
// =========================================================================
let RC_LAST = null;

async function openReportsCenterModal(presetType) {
  document.getElementById("reportsCenterModal").style.display = "block";
  if (presetType) {
    const sel = document.getElementById("rcType");
    if (sel) sel.value = presetType;
  }
  await loadReportsCenter();
}

async function loadReportsCenter() {
  const type = document.getElementById("rcType")?.value || "sales";
  const from = document.getElementById("rcFrom")?.value || "";
  const to = document.getElementById("rcTo")?.value || "";
  const q = encodeURIComponent((document.getElementById("rcSearch")?.value || "").trim());
  try {
    const res = await api(`/api/reports/center?type=${encodeURIComponent(type)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&q=${q}`);
    RC_LAST = res;
    const sumEl = document.getElementById("rcSummary");
    if (sumEl) {
      sumEl.innerHTML = (res.summary || []).map(([k, v]) => `<div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:10px;padding:6px 10px;font-size:12px;"><span class="text-muted">${esc(k)}: </span><strong>${esc(v)}</strong></div>`).join("");
    }
    const wrap = document.getElementById("rcTableWrap");
    if (wrap) {
      if (!(res.rows || []).length) {
        wrap.innerHTML = `<div class="text-muted" style="text-align:center;padding:24px;">لا توجد بيانات مطابقة للفترة/البحث</div>`;
        return;
      }
      const thead = `<tr>${(res.headers || []).map((h) => `<th style="padding:8px;border-bottom:1px solid var(--border,#334155);text-align:right;white-space:nowrap;">${esc(h)}</th>`).join("")}</tr>`;
      const tbody = (res.rows || []).map((r) => `<tr>${r.map((c) => `<td style="padding:7px 8px;border-bottom:1px solid var(--border,#1e293b);white-space:nowrap;">${typeof c === "number" ? fmt(c) : esc(c)}</td>`).join("")}</tr>`).join("");
      wrap.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:12px;"><thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
    }
  } catch (e) { toast(e.message || "تعذر تحميل التقرير"); }
}

function printReportsCenter(mode) {
  if (!RC_LAST) return;
  const shop = (STATE.settings && STATE.settings.shop_name) || "دفتري — جلاكسي تك";
  const period = (RC_LAST.from || RC_LAST.to) ? `الفترة: ${RC_LAST.from || "البداية"} إلى ${RC_LAST.to || "اليوم"}` : "كل الفترات";
  const sumTxt = (RC_LAST.summary || []).map(([k, v]) => `${k}: ${v}`).join(" | ");
  const thead = `<tr>${RC_LAST.headers.map((h) => `<th style="border:1px solid #333;padding:6px;background:#f1f5f9;">${esc(h)}</th>`).join("")}</tr>`;
  const tbody = RC_LAST.rows.map((r) => `<tr>${r.map((c) => `<td style="border:1px solid #ccc;padding:5px;">${typeof c === "number" ? fmt(c) : esc(c)}</td>`).join("")}</tr>`).join("");
  const html = `<div dir="rtl" style="font-family:sans-serif;padding:10px;"><h2 style="margin:0 0 4px;">${esc(shop)} — ${esc(RC_LAST.title)}</h2><div style="font-size:12px;margin-bottom:8px;">${esc(period)}</div><div style="font-size:12px;font-weight:bold;margin-bottom:8px;">${esc(sumTxt)}</div><table style="width:100%;border-collapse:collapse;font-size:11.5px;"><thead>${thead}</thead><tbody>${tbody}</tbody></table></div>`;
  const handled = typeof window.nativePrintElement === "function"
    ? window.nativePrintElement(html, RC_LAST.title, mode === "thermal")
    : false;
  if (!handled) {
    const pageSize = mode === "thermal" ? "80mm auto" : "A4 portrait";
    let fullDoc = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(RC_LAST.title)}</title><style>@page{size:${pageSize};margin:6mm;}body{margin:0;padding:0;background:#fff;color:#000;font-family:sans-serif;}</style></head><body>${html}</body></html>`;
    if (mode !== "thermal" && typeof window.wrapHtmlWithDaftarLetterhead === "function") fullDoc = window.wrapHtmlWithDaftarLetterhead(fullDoc, RC_LAST.title, false);
    try {
      const w = window.open("", "_blank");
      if (w && w.document) {
        w.document.open();
        w.document.write(fullDoc);
        w.document.close();
        w.focus();
        w.print();
        return;
      }
    } catch (e) {}
    try {
      const oldFrame = document.getElementById("daftarPrintIframe");
      if (oldFrame) oldFrame.remove();
      const iframe = document.createElement("iframe");
      iframe.id = "daftarPrintIframe";
      iframe.style.position = "fixed";
      iframe.style.right = "-9999px";
      iframe.style.bottom = "0";
      iframe.style.width = "1px";
      iframe.style.height = "1px";
      iframe.style.border = "0";
      document.body.appendChild(iframe);
      const cleanup = () => { try { iframe.remove(); } catch (_) {} };
      const idoc = iframe.contentWindow && iframe.contentWindow.document;
      if (idoc) {
        idoc.open();
        idoc.write(fullDoc);
        idoc.close();
        setTimeout(() => {
          try {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
          } catch (_) {
            if (typeof toast === "function") toast("⚠️ تعذّر فتح الطباعة تلقائياً — يرجى السماح بالنوافذ المنبثقة");
          }
          setTimeout(cleanup, 1500);
        }, 150);
        return;
      }
    } catch (e) {}
    if (typeof toast === "function") toast("⚠️ تعذّرت الطباعة في هذا المتصفح — يمكنك التصدير إلى CSV بدلاً من ذلك");
  }
}

function exportReportsCenterCsv() {
  if (!RC_LAST) return;
  const metaRows = [];
  if (RC_LAST.title) metaRows.push(["التقرير", RC_LAST.title]);
  if (RC_LAST.subtitle) metaRows.push(["الفترة / الوصف", RC_LAST.subtitle]);
  if (Array.isArray(RC_LAST.summary) && RC_LAST.summary.length) {
    metaRows.push(["--- ملخص الإجماليات ---", ""]);
    RC_LAST.summary.forEach((s) => {
      if (Array.isArray(s)) metaRows.push([s[0], s[1]]);
      else if (s && typeof s === "object") metaRows.push([s.label || s.k || "", s.value ?? s.v ?? ""]);
    });
    metaRows.push(["", ""]);
  }
  const lines = [...metaRows, RC_LAST.headers, ...RC_LAST.rows];
  const csv = "\uFEFF" + lines.map((r) => r.map((v) => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")).join("\n");
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.saveTextToDownloads === "function") {
    const r = window.DaftarNativeBridge.saveTextToDownloads(csv, `report_${RC_LAST.type}.csv`, "text/csv");
    toast(String(r || "").startsWith("OK:") ? `✅ تم الحفظ: report_${RC_LAST.type}.csv` : "تعذر الحفظ");
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `report_${RC_LAST.type}.csv`;
    a.click();
  }
}

// =========================================================================
// v42: Distributors Module
// =========================================================================
let DIST_CACHE = [];

function switchDistTab(tab) {
  [["list", "distTabList", "distTabBtnList"], ["op", "distTabOp", "distTabBtnOp"], ["ops", "distTabOps", "distTabBtnOps"]].forEach(([k, divId, btnId]) => {
    const d = document.getElementById(divId);
    const b = document.getElementById(btnId);
    if (d) d.style.display = k === tab ? "block" : "none";
    if (b) b.className = k === tab ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
  });
}

async function openDistributorsModal() {
  document.getElementById("distributorsModal").style.display = "block";
  await loadDistributors();
}

async function loadDistributors() {
  try {
    const res = await api("/api/distributors");
    DIST_CACHE = (res && res.distributors) || [];
    const ops = (res && res.ops) || [];
    const curr = (STATE.settings && STATE.settings.currency) || "ر.ي";
    const cardsEl = document.getElementById("distCardsList");
    if (cardsEl) {
      cardsEl.innerHTML = DIST_CACHE.length ? DIST_CACHE.map((d) => {
        const msg = `السلام عليكم ${d.name}\nكشف حساب موزّع من ${STATE.settings.shop_name || "دفتري"}:\nالمبيعات: ${fmt(d.sales)} ${curr}\nالمرتجع: ${fmt(d.returns)} ${curr}\nالتحصيل: ${fmt(d.collections)} ${curr}\nالخصومات: ${fmt(d.discounts)} ${curr}\nالعمولات: ${fmt(d.commissions)} ${curr}\nالصافي: ${fmt(d.balance)} ${curr}`;
        const wa = buildWaUrl(d.phone, msg);
        const balCls = d.balance >= 0 ? "text-credit" : "text-debit";
        return `<div style="padding:10px;border:1px solid var(--border,#334155);border-radius:10px;margin-bottom:8px;background:var(--bg,#07111e);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <strong>${esc(d.name)} <small class="text-muted">(خصم ${d.discount_pct}% | عمولة ${d.commission_pct}%)</small></strong>
            <span class="${balCls}" style="font-weight:800;">${fmt(Math.abs(d.balance))} ${esc(curr)}</span>
          </div>
          <div class="text-muted" style="font-size:11.5px;margin-bottom:6px;">بيع: ${fmt(d.sales)} | تحصيل: ${fmt(d.collections)} | مرتجع: ${fmt(d.returns)} | عمولة: ${fmt(d.commissions)}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${d.phone ? `<a class="btn btn-whatsapp btn-sm" href="${wa}" target="_blank" style="text-decoration:none;">💬 كشف واتساب</a>` : ""}
            ${!IS_CASHIER_MODE ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteDistributor(${d.id})">حذف</button>` : ""}
          </div>
        </div>`;
      }).join("") : `<div class="text-muted" style="text-align:center;padding:18px;">أضف أول موزّع بالأعلى للبدء</div>`;
    }
    const sel = document.getElementById("distOpSelect");
    if (sel) {
      sel.innerHTML = DIST_CACHE.map((d) => `<option value="${d.id}" data-disc="${d.discount_pct}" data-comm="${d.commission_pct}">${esc(d.name)}</option>`).join("");
      fillDistRates();
    }
    const mapT = { sale: "بيع للموزّع", purchase: "شراء من الموزّع", return: "مرتجع", collection: "تحصيل نقدي" };
    const opsEl = document.getElementById("distOpsList");
    if (opsEl) {
      opsEl.innerHTML = ops.length ? ops.slice(0, 40).map((o) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border-bottom:1px solid var(--border,#1e293b);font-size:12px;">
        <div><strong>${mapT[o.type] || o.type}</strong> — ${esc(o.distributor_name)}<br><small class="text-muted">${esc(o.date)} | صافي: ${fmt(o.net_amount)} | خصم: ${fmt(o.discount_amount)} (${o.discount_pct}%) | عمولة: ${fmt(o.commission_amount)} (${o.commission_pct}%)</small></div>
        ${!IS_CASHIER_MODE ? `<button type="button" class="btn btn-danger btn-sm" onclick="deleteDistOp(${o.id})">✕</button>` : ""}
      </div>`).join("") : `<div class="text-muted" style="text-align:center;padding:16px;">لا توجد عمليات مسجلة</div>`;
    }
  } catch (e) { toast(e.message || "تعذر تحميل الموزّعين"); }
}

function fillDistRates() {
  const opt = document.getElementById("distOpSelect")?.selectedOptions?.[0];
  if (!opt) return;
  document.getElementById("distOpDisc").value = opt.dataset.disc || 0;
  document.getElementById("distOpComm").value = opt.dataset.comm || 0;
  calcDistOpPreview();
}

function calcDistOpPreview() {
  const tp = document.getElementById("distOpType")?.value || "sale";
  const amt = Number(document.getElementById("distOpAmount")?.value || 0);
  const discPct = tp === "collection" ? 0 : Number(document.getElementById("distOpDisc")?.value || 0);
  const commPct = tp === "sale" ? Number(document.getElementById("distOpComm")?.value || 0) : 0;
  const disc = amt * (discPct / 100);
  const net = Math.max(0, amt - disc);
  const comm = net * (commPct / 100);
  const el = document.getElementById("distOpPreview");
  if (el) el.textContent = `الصافي: ${fmt(net)} | الخصم: ${fmt(disc)} | العمولة: ${fmt(comm)}`;
}

async function addDistributor() {
  const name = (document.getElementById("distName")?.value || "").trim();
  if (!name) { toast("أدخل اسم الموزّع"); return; }
  try {
    await api("/api/distributors", {
      method: "POST",
      body: JSON.stringify({
        name,
        phone: (document.getElementById("distPhone")?.value || "").trim(),
        address: (document.getElementById("distAddr")?.value || "").trim(),
        discount_pct: Number(document.getElementById("distDiscPct")?.value || 0),
        commission_pct: Number(document.getElementById("distCommPct")?.value || 0),
      }),
    });
    ["distName", "distPhone", "distAddr"].forEach((id) => { const e = document.getElementById(id); if (e) e.value = ""; });
    toast("✅ تمت إضافة الموزّع");
    await loadDistributors();
  } catch (e) { toast(e.message); }
}

async function submitDistributorOp() {
  try {
    await api("/api/distributors/op", {
      method: "POST",
      body: JSON.stringify({
        distributor_id: Number(document.getElementById("distOpSelect")?.value || 0),
        type: document.getElementById("distOpType")?.value || "sale",
        amount: Number(document.getElementById("distOpAmount")?.value || 0),
        discount_pct: Number(document.getElementById("distOpDisc")?.value || 0),
        commission_pct: Number(document.getElementById("distOpComm")?.value || 0),
        note: (document.getElementById("distOpNote")?.value || "").trim(),
      }),
    });
    document.getElementById("distOpAmount").value = "";
    document.getElementById("distOpNote").value = "";
    toast("✅ تم حفظ عملية الموزّع");
    await loadDistributors();
    switchDistTab("ops");
  } catch (e) { toast(e.message || "تعذر حفظ العملية"); }
}

async function deleteDistributor(id) {
  if (!(await daftarConfirm("هل أنت متأكد من حذف هذا الموزّع وجميع عملياته؟", { danger: true }))) return;
  try { await api(`/api/distributors/${id}`, { method: "DELETE" }); await loadDistributors(); } catch (e) { toast(e.message); }
}

async function deleteDistOp(id) {
  if (!window.confirm("حذف هذه العملية؟")) return;
  try { await api(`/api/distributors/ops/${id}`, { method: "DELETE" }); await loadDistributors(); } catch (e) { toast(e.message); }
}


/* ======= v44: Sidebar Drawer, Brand Logo Sync, Version Badge & Analytics ======= */
function toggleSidebar() {
  const sb = document.getElementById("appSidebar");
  const bd = document.getElementById("sidebarBackdrop");
  if (!sb) return;
  const isOpen = sb.classList.toggle("open");
  if (isOpen) {
    sb.querySelectorAll("details.sb-acc").forEach((d) => { d.open = false; });
  }
  if (bd) bd.classList.toggle("open", isOpen);
}
function closeSidebar() {
  const sb = document.getElementById("appSidebar");
  const bd = document.getElementById("sidebarBackdrop");
  if (sb) sb.classList.remove("open");
  if (bd) bd.classList.remove("open");
}
window.toggleSidebar = toggleSidebar;
window.closeSidebar = closeSidebar;

let _aubReqSeq = 0;
async function updateActiveUserBanner(forceUser) {
  const mySeq = ++_aubReqSeq;
  const nameEl = document.getElementById("aubName");
  const infoEl = document.getElementById("aubShiftInfo");
  const roleMap = { admin: "مدير", cashier: "كاشير", accountant: "محاسب", collector: "محصّل ميداني" };
  let u = forceUser || (window.STATE && STATE.authUser) || null;
  if (forceUser && window.STATE) STATE.authUser = forceUser;
  if (u && nameEl) {
    const initName = u.display_name || u.username || "المالك";
    const initRole = roleMap[u.role || "admin"] || "مستخدم";
    nameEl.textContent = (initName.trim() === initRole.trim()) ? `${initName} — غيّر الاسم من «المستخدمين»` : `${initName} (${initRole})`;
  }
  let loginAt = "";
  let shift = null;
  let snap = null;
  let _LAST_CLOSED_SHIFT = null;
  try {
    const res = await api("/api/shifts/current");
    if (mySeq !== _aubReqSeq) return; // Ignore stale response from previous user
    if (res && res.active_user) {
      u = res.active_user;
      if (window.STATE) STATE.authUser = u;
    }
    if (res && res.login_at) loginAt = res.login_at;
    shift = res && res.shift ? res.shift : null;
    snap = res && res.snapshot ? res.snapshot : null;
    _LAST_CLOSED_SHIFT = res && res.last_closed_shift ? res.last_closed_shift : null;
  } catch (e) {
    if (mySeq !== _aubReqSeq) return;
    try {
      const st = await api("/api/auth/status");
      if (mySeq !== _aubReqSeq) return;
      if (st && st.user) {
        u = st.user;
        if (window.STATE) STATE.authUser = u;
      }
      if (st && st.login_at) loginAt = st.login_at;
    } catch (e2) {}
  }
  if (mySeq !== _aubReqSeq) return;
  const displayName = (u && (u.display_name || u.username)) || (window.STATE && STATE.settings && STATE.settings.owner_name) || "المالك";
  const roleLbl = roleMap[(u && u.role) || "admin"] || "مستخدم";
  const fmtLogin = (iso) => {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return String(iso).slice(0, 16);
      return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")} (${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")})`;
    } catch (e) { return String(iso).slice(0, 16); }
  };
  if (nameEl) nameEl.textContent = (displayName.trim() === roleLbl.trim()) ? `${displayName} — غيّر الاسم من «المستخدمين»` : `${displayName} (${roleLbl})`;
  try {
    const _r = String((u && u.role) || "").toLowerCase();
    const _canNA = (_r === "admin" || _r === "accountant");
    document.querySelectorAll('[onclick*="openNightAuditModal"], #btnNightAudit, .night-audit-btn').forEach((el) => {
      el.style.display = _canNA ? "" : "none";
    });
  } catch (e) {}
  if (infoEl) {
    const loginPart = loginAt ? `🕐 دخول: ${fmtLogin(loginAt)}` : "";
    if (shift) {
      const t = fmtLogin(shift.opened_at) || shift.date;
      infoEl.textContent = `🟢 وردية #${shift.id} منذ ${t} | المتوقع: ${money(snap ? snap.expected_cash : shift.opening_cash)}${loginPart ? " • " + loginPart : ""}`;
    } else {
      const lcTxt = (typeof _LAST_CLOSED_SHIFT !== "undefined" && _LAST_CLOSED_SHIFT) ? ` • ✅ آخر إغلاق: #${_LAST_CLOSED_SHIFT.id} (${_LAST_CLOSED_SHIFT.user_name})` : ""; infoEl.textContent = `${loginPart ? loginPart + " • " : ""}⚪ لا توجد وردية مفتوحة${lcTxt}`;
    }
  }
}
window.updateActiveUserBanner = updateActiveUserBanner;

function syncSidebarBrandAndVersion() {
  try {
    const s = (window.STATE && STATE.settings) || {};
    const nameEl = document.getElementById("sidebarShopName");
    const subEl = document.getElementById("sidebarOwnerName");
    if (nameEl) nameEl.textContent = s.shop_name || "دفتري";
    if (subEl) subEl.textContent = s.owner_name || "حسابات المحلات والبقالات";

    const logoSrc = s.shop_logo ? s.shop_logo : "./logo.jpg";
    const sbLogo = document.getElementById("sidebarShopLogo");
    const tbLogo = document.getElementById("topbarShopLogo");
    if (sbLogo && sbLogo.getAttribute("src") !== logoSrc) sbLogo.src = logoSrc;
    if (tbLogo && tbLogo.getAttribute("src") !== logoSrc) tbLogo.src = logoSrc;

    const verEl = document.getElementById("sidebarVersionBadge");
    if (verEl && window.DAFTAR_VERSION && window.DAFTAR_VERSION.version) {
      verEl.textContent = "الإصدار v" + window.DAFTAR_VERSION.version;
    }
  } catch (e) {}
}
window.syncSidebarBrandAndVersion = syncSidebarBrandAndVersion;
document.addEventListener("DOMContentLoaded", () => setTimeout(syncSidebarBrandAndVersion, 200));

function renderDashboardAnalytics(data) {
  syncSidebarBrandAndVersion();
  try { updateActiveUserBanner(); } catch (e) {}
  try { updateTickerAndSeason(false, data && data.stats); } catch (e) {}
  const s = (data && data.stats) || {};
  const days = (data && data.chart) || [];
  const lows = (data && data.low_stock_products) || [];

  // Peak badge
  const peakEl = document.getElementById("chartPeakBadge");
  if (peakEl) {
    const maxDay = days.reduce((m, d) => Math.max(m, Number(d.sales || 0)), 0);
    peakEl.textContent = "ذروة المبيعات: " + money(maxDay);
  }

  const recv = Number(s.total_receivable || 0);
  const pay = Number(s.total_payable || 0);
  const sales = Number(s.today_sales || 0);
  const purch = Number(s.today_purchases || 0);
  const coll = Number(s.today_collections || 0);
  const pmts = Number(s.today_payments || 0);

  const weekSales = days.reduce((a, d) => a + Number(d.sales || 0), 0);
  const weekColl = days.reduce((a, d) => a + Number(d.collections || 0), 0);
  const collRate = weekSales > 0 ? Math.min(100, Math.round((weekColl / weekSales) * 100)) : (sales > 0 ? Math.min(100, Math.round((coll / sales) * 100)) : 0);
  const netPos = recv - pay;

  // 1. SVG Donut chart: Receivable vs Payable
  const donutEl = document.getElementById("analyticsDonut");
  if (donutEl) {
    const totalRP = recv + pay;
    const r = 46, c = 2 * Math.PI * r;
    const recvFrac = totalRP > 0 ? recv / totalRP : 0.5;
    const recvDash = recvFrac * c;
    const payDash = c - recvDash;
    const recvPct = totalRP > 0 ? Math.round(recvFrac * 100) : 0;
    const payPct = totalRP > 0 ? 100 - recvPct : 0;

    donutEl.innerHTML = `
      <svg width="118" height="118" viewBox="0 0 118 118" style="flex-shrink:0;">
        <circle cx="59" cy="59" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="14"/>
        <circle cx="59" cy="59" r="${r}" fill="none" stroke="#10b981" stroke-width="14"
          stroke-dasharray="${recvDash.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 59 59)" stroke-linecap="butt"/>
        <circle cx="59" cy="59" r="${r}" fill="none" stroke="#ef4444" stroke-width="14"
          stroke-dasharray="${payDash.toFixed(1)} ${c.toFixed(1)}" stroke-dashoffset="${(-recvDash).toFixed(1)}" transform="rotate(-90 59 59)" stroke-linecap="butt"/>
        <text x="59" y="55" text-anchor="middle" fill="var(--text)" font-size="11" font-weight="800">${recvPct}%</text>
        <text x="59" y="70" text-anchor="middle" fill="var(--muted)" font-size="9.5" font-weight="700">نسبة لنا</text>
      </svg>
      <div class="donut-legend">
        <div class="donut-legend-row"><span class="dot" style="background:#10b981"></span><span>لنا: ${money(recv)} (${recvPct}%)</span></div>
        <div class="donut-legend-row"><span class="dot" style="background:#ef4444"></span><span>علينا: ${money(pay)} (${payPct}%)</span></div>
        <div class="donut-legend-row" style="margin-top:2px;font-size:11.5px;color:${netPos >= 0 ? '#10b981' : '#ef4444'}">
          <span>${netPos >= 0 ? '↑' : '↓'} الصافي: ${money(Math.abs(netPos))}</span>
        </div>
      </div>
    `;
  }

  // 2. Breakdown horizontal bars (today activity)
  const brkEl = document.getElementById("analyticsBreakdown");
  if (brkEl) {
    const maxAct = Math.max(1, sales, purch, coll, pmts);
    const items = [
      { label: "مبيعات اليوم", val: sales, color: "var(--primary)" },
      { label: "مشتريات اليوم", val: purch, color: "#6366f1" },
      { label: "تحصيلات اليوم", val: coll, color: "#10b981" },
      { label: "مدفوعات اليوم", val: pmts, color: "#ef4444" },
    ];
    brkEl.innerHTML = items.map((it) => {
      const pct = Math.round((it.val / maxAct) * 100);
      return `
        <div class="bar-metric-row">
          <div class="bar-metric-head"><span>${it.label}</span><span>${money(it.val)}</span></div>
          <div class="bar-metric-track"><div class="bar-metric-fill" style="width:${pct}%;background:${it.color}"></div></div>
        </div>
      `;
    }).join("");
  }

  // 3. Smart KPI strip
  const stripEl = document.getElementById("smartMetricsStrip");
  if (stripEl) {
    stripEl.innerHTML = `
      <div class="metric-pill">
        <div class="metric-pill-label">نسبة التحصيل (7 أيام)</div>
        <div class="metric-pill-val" style="color:${collRate >= 70 ? '#10b981' : collRate >= 40 ? '#d97706' : '#ef4444'}">${collRate}%</div>
      </div>
      <div class="metric-pill">
        <div class="metric-pill-label">صافي الموقف المالي</div>
        <div class="metric-pill-val ${netPos >= 0 ? 'text-credit' : 'text-debit'}">${money(Math.abs(netPos))}</div>
      </div>
      <div class="metric-pill">
        <div class="metric-pill-label">مبيعات آخر 7 أيام</div>
        <div class="metric-pill-val">${money(weekSales)}</div>
      </div>
      <div class="metric-pill">
        <div class="metric-pill-label">أصناف ناقصة</div>
        <div class="metric-pill-val" style="color:${lows.length ? '#d97706' : '#10b981'}">${lows.length} صنف</div>
      </div>
    `;
  }

  // 4. Smart Arabic business insights
  const insEl = document.getElementById("smartInsightsBox");
  if (insEl) {
    const msgs = [];
    if (weekSales > 0) {
      if (collRate >= 75) msgs.push({ cls: "good", text: `ممتاز: نسبة التحصيل خلال آخر 7 أيام وصلت ${collRate}% — تدفق نقدي قوي.` });
      else if (collRate >= 40) msgs.push({ cls: "", text: `نسبة التحصيل ${collRate}% خلال 7 أيام. يُنصح بتفعيل رسائل تذكير الواتساب لرفع السيولة.` });
      else msgs.push({ cls: "warn", text: `انتبه: نسبة التحصيل منخفضة (${collRate}%) مقارنة بالمبيعات — راجع الديون المرتفعة من القائمة الجانبية.` });
    }
    if (lows.length > 0) {
      msgs.push({ cls: "warn", text: `يوجد ${lows.length} صنف وصل للحد الأدنى في المخزون — افتح "نقص المخزون" لجدولة إعادة التوريد.` });
    }
    if (netPos < 0) {
      msgs.push({ cls: "warn", text: `التزامات الموردين أعلى من ديون العملاء بمبلغ ${money(Math.abs(netPos))} — تابع جدول التزامات الموردين.` });
    } else if (recv > 0 && msgs.length < 3) {
      msgs.push({ cls: "good", text: `رصيدك الصافي موجب بمبلغ ${money(netPos)} (لنا أكثر من علينا).` });
    }
    if (!msgs.length) {
      msgs.push({ cls: "", text: "ابدأ بتسجيل فواتير البيع والتحصيل ليظهر لك التحليل المالي والمؤشرات تلقائياً هنا." });
    }
    insEl.innerHTML = msgs.map((m) => `<div class="insight-item ${m.cls}">${m.text}</div>`).join("");
  }
}


/* ======= v45: First-Time Quick Setup Wizard & FX Rates (Sana'a / Aden / Global) ======= */
const FX_STORAGE_KEY = "daftar_fx_rates_v1";
const FX_DEFAULTS = {
  sanaa: { USD: 535, SAR: 140, EUR: 575 },
  aden:  { USD: 2150, SAR: 565, EUR: 2300 },
  global:{ USD: 250, SAR: 66.6, EUR: 270 },
  updated_at: null,
  source: "local",
};

function openFxSection() {
  switchView("dashboard");
  setTimeout(() => {
    const el = document.getElementById("fxRatesCard");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 120);
}
window.openFxSection = openFxSection;

function getSavedFxRates() {
  try {
    const raw = localStorage.getItem(FX_STORAGE_KEY);
    if (!raw) return JSON.parse(JSON.stringify(FX_DEFAULTS));
    const parsed = JSON.parse(raw);
    return {
      sanaa: Object.assign({}, FX_DEFAULTS.sanaa, parsed.sanaa || {}),
      aden: Object.assign({}, FX_DEFAULTS.aden, parsed.aden || {}),
      global: Object.assign({}, FX_DEFAULTS.global, parsed.global || {}),
      updated_at: parsed.updated_at || null,
      source: parsed.source || "local",
    };
  } catch (e) {
    return JSON.parse(JSON.stringify(FX_DEFAULTS));
  }
}

function renderFxTable(fx) {
  const tbody = document.getElementById("fxRatesTbody");
  if (!tbody) return;
  const f = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const sanaaUsd = Number((fx && fx.sanaa && fx.sanaa.USD) || 530);
  const adenUsd = Number((fx && fx.aden && fx.aden.USD) || 2050);
  const rows = [
    { grp: "دول الخليج" },
    { code: "SAR", label: "ريال سعودي (ر.س)", perUsd: 3.75 },
    { code: "AED", label: "درهم إماراتي (د.إ)", perUsd: 3.6725 },
    { code: "KWD", label: "دينار كويتي (د.ك)", perUsd: 0.307 },
    { code: "QAR", label: "ريال قطري (ر.ق)", perUsd: 3.64 },
    { code: "BHD", label: "دينار بحريني (د.ب)", perUsd: 0.376 },
    { code: "OMR", label: "ريال عماني (ر.ع)", perUsd: 0.3845 },
    { grp: "الدول العربية" },
    { code: "EGP", label: "جنيه مصري (ج.م)", perUsd: 49.5 },
    { code: "JOD", label: "دينار أردني (د.أ)", perUsd: 0.709 },
    { code: "IQD", label: "دينار عراقي (د.ع)", perUsd: 1310 },
    { code: "LBP", label: "ليرة لبنانية (ل.ل)", perUsd: 89500 },
    { code: "SYP", label: "ليرة سورية (ل.س)", perUsd: 13000 },
    { code: "SDG", label: "جنيه سوداني (ج.س)", perUsd: 600 },
    { code: "MAD", label: "درهم مغربي (د.م)", perUsd: 10.0 },
    { code: "TND", label: "دينار تونسي (د.ت)", perUsd: 3.12 },
    { code: "DZD", label: "دينار جزائري (د.ج)", perUsd: 133.5 },
    { grp: "أوروبا والعالم" },
    { code: "USD", label: "دولار أمريكي ($)", perUsd: 1 },
    { code: "EUR", label: "يورو أوروبي (€)", perUsd: 0.92 },
    { code: "GBP", label: "جنيه إسترليني (£)", perUsd: 0.79 },
    { code: "CHF", label: "فرنك سويسري (CHF)", perUsd: 0.88 },
    { code: "TRY", label: "ليرة تركية (₺)", perUsd: 35.0 },
    { code: "SEK", label: "كرونة سويدية (kr)", perUsd: 10.8 },
    { code: "NOK", label: "كرونة نرويجية (kr)", perUsd: 11.0 },
    { code: "RUB", label: "روبل روسي (₽)", perUsd: 96.0 },
    { code: "CNY", label: "يوان صيني (¥)", perUsd: 7.25 },
  ];
  tbody.innerHTML = rows.map((r) => {
    if (r.grp) {
      return `<tr><td colspan="4" style="background:rgba(56,189,248,0.10);color:var(--primary,#38bdf8);font-weight:800;font-size:12px;padding:6px 8px;">${r.grp}</td></tr>`;
    }
    const gRate = (fx && fx.global && Number(fx.global[r.code])) ? Number(fx.global[r.code]) : r.perUsd;
    const sVal = (fx && fx.sanaa && Number(fx.sanaa[r.code])) ? Number(fx.sanaa[r.code]) : (sanaaUsd / (r.perUsd || 1));
    const aVal = (fx && fx.aden && Number(fx.aden[r.code])) ? Number(fx.aden[r.code]) : (adenUsd / (r.perUsd || 1));
    return `
      <tr>
        <td style="font-size:12px;">${r.label}</td>
        <td style="font-weight:700;color:var(--primary);font-size:12px;">${f(sVal)}</td>
        <td style="font-weight:700;color:#d97706;font-size:12px;">${f(aVal)}</td>
        <td style="font-weight:700;color:#10b981;font-size:12px;">${f(gRate)}</td>
      </tr>`;
  }).join("");

  const badge = document.getElementById("fxStatusBadge");
  const upd = document.getElementById("fxUpdatedText");
  if (badge) {
    if (fx.source === "online") {
      badge.textContent = "🟢 متصل - عالمي مباشر";
      badge.classList.add("online");
    } else {
      badge.textContent = "📦 محفوظ محلياً";
      badge.classList.remove("online");
    }
  }
  if (upd) {
    upd.textContent = fx.updated_at
      ? `آخر تحديث للسعر العالمي: ${fx.updated_at}`
      : "يعرض الأسعار المحفوظة محلياً (يتحدث العالمي تلقائياً عند توفر نت)";
  }

  // Fill edit inputs
  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setV("fxInSanaaUsd", fx.sanaa.USD); setV("fxInAdenUsd", fx.aden.USD);
  setV("fxInSanaaSar", fx.sanaa.SAR); setV("fxInAdenSar", fx.aden.SAR);
  setV("fxInSanaaEur", fx.sanaa.EUR); setV("fxInAdenEur", fx.aden.EUR);

  calcFxQuick();
}

function calcFxQuick() {
  const amt = Number(document.getElementById("fxCalcAmount")?.value || 0);
  const curr = document.getElementById("fxCalcCurr")?.value || "USD";
  const mkt = document.getElementById("fxCalcMarket")?.value || "sanaa";
  const fx = getSavedFxRates();
  const rate = Number((fx[mkt] && fx[mkt][curr]) || 0);
  const resEl = document.getElementById("fxCalcResult");
  if (resEl) {
    const out = amt * rate;
    resEl.textContent = `${out.toLocaleString("en-US", { maximumFractionDigits: 2 })} ر.ي`;
  }
}
window.calcFxQuick = calcFxQuick;

function toggleFxEditBox() {
  const box = document.getElementById("fxEditBox");
  if (!box) return;
  box.style.display = box.style.display === "none" ? "block" : "none";
}
window.toggleFxEditBox = toggleFxEditBox;

function saveCustomLocalFx() {
  const fx = getSavedFxRates();
  const num = (id, fallback) => {
    const v = parseFloat(document.getElementById(id)?.value);
    return (!isNaN(v) && v > 0) ? v : fallback;
  };
  fx.sanaa.USD = num("fxInSanaaUsd", fx.sanaa.USD);
  fx.aden.USD  = num("fxInAdenUsd",  fx.aden.USD);
  fx.sanaa.SAR = num("fxInSanaaSar", fx.sanaa.SAR);
  fx.aden.SAR  = num("fxInAdenSar",  fx.aden.SAR);
  fx.sanaa.EUR = num("fxInSanaaEur", fx.sanaa.EUR);
  fx.aden.EUR  = num("fxInAdenEur",  fx.aden.EUR);
  localStorage.setItem(FX_STORAGE_KEY, JSON.stringify(fx));
  renderFxTable(fx);
  toggleFxEditBox();
  toast("✅ تم حفظ أسعار صرف صنعاء وعدن محلياً");
}
window.saveCustomLocalFx = saveCustomLocalFx;

let _fxFetching = false;
async function loadFxRates(forceOnline) {
  const fx = getSavedFxRates();
  renderFxTable(fx);

  if (!navigator.onLine) {
    if (forceOnline) toast("لا يوجد اتصال إنترنت — يتم عرض الأسعار المحفوظة محلياً");
    return;
  }
  if (_fxFetching) return;

  // Throttle automatic background refresh to once every 30 minutes
  const lastTs = Number(localStorage.getItem("daftar_fx_last_fetch_ts") || 0);
  if (!forceOnline && Date.now() - lastTs < 30 * 60 * 1000) return;

  _fxFetching = true;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const resp = await fetch("https://open.er-api.com/v6/latest/USD", { signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const data = await resp.json();
    const rates = data && data.rates;
    if (rates && rates.YER) {
      const usdYer = Number(rates.YER);
      const usdSar = Number(rates.SAR || 3.75);
      const usdEur = Number(rates.EUR || 0.92);
      fx.global = {
        USD: Math.round(usdYer * 100) / 100,
        SAR: Math.round((usdYer / usdSar) * 100) / 100,
        EUR: Math.round((usdYer / usdEur) * 100) / 100,
      };
      const now = new Date();
      fx.updated_at = now.toISOString().slice(0, 16).replace("T", " ");
      fx.source = "online";
      localStorage.setItem(FX_STORAGE_KEY, JSON.stringify(fx));
      localStorage.setItem("daftar_fx_last_fetch_ts", String(Date.now()));
      renderFxTable(fx);
      if (forceOnline) toast("✅ تم تحديث السعر العالمي بنجاح");
    }
  } catch (e) {
    if (forceOnline) toast("تعذر تحديث السعر العالمي حالياً — تم الإبقاء على الأسعار المحفوظة");
  } finally {
    _fxFetching = false;
  }
}
window.loadFxRates = loadFxRates;

async function maybeShowQuickSetup() {
  try {
    const s = (window.STATE && STATE.settings) || {};
    if (s.quick_setup_done === "1" || localStorage.getItem("daftar_quick_setup_done") === "1") return;

    // Wait if splash screen or terms gate is still visible
    const splash = document.getElementById("gnSplash");
    if (splash && splash.style.display !== "none" && getComputedStyle(splash).display !== "none" && getComputedStyle(splash).opacity !== "0") {
      setTimeout(maybeShowQuickSetup, 700);
      return;
    }
    const terms = document.getElementById("termsGateModal");
    if (terms && terms.style.display !== "none" && getComputedStyle(terms).display !== "none") {
      return; // acceptTermsAndContinue() will call maybeShowQuickSetup()
    }

    const modal = document.getElementById("quickSetupModal");
    if (!modal) return;
    // Prefill if user already typed anything
    if (s.shop_name && document.getElementById("qsShopName")) document.getElementById("qsShopName").value = s.shop_name;
    if (s.address && document.getElementById("qsAddress")) document.getElementById("qsAddress").value = s.address;
    if ((s.phone || s.owner_phone) && document.getElementById("qsPhone")) document.getElementById("qsPhone").value = s.phone || s.owner_phone;
    if (s.owner_email && document.getElementById("qsEmail")) document.getElementById("qsEmail").value = s.owner_email;
    modal.style.display = "flex";
  } catch (e) {}
}
window.maybeShowQuickSetup = maybeShowQuickSetup;

async function saveQuickSetup(sendWa) {
  const shopName = (document.getElementById("qsShopName")?.value || "").trim();
  const address  = (document.getElementById("qsAddress")?.value || "").trim();
  const phone    = (document.getElementById("qsPhone")?.value || "").trim();
  const email    = (document.getElementById("qsEmail")?.value || "").trim();

  if (!shopName) {
    toast("يرجى إدخال الاسم التجاري أولاً");
    document.getElementById("qsShopName")?.focus();
    return;
  }

  try {
    const payload = {
      shop_name: shopName,
      address: address,
      phone: phone,
      owner_phone: phone,
      owner_email: email,
      quick_setup_done: "1",
    };
    await api("/api/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    if (window.STATE) {
      STATE.settings = Object.assign({}, STATE.settings || {}, payload);
    }
    localStorage.setItem("daftar_quick_setup_done", "1");
    syncSidebarBrandAndVersion();

    const modal = document.getElementById("quickSetupModal");
    if (modal) modal.style.display = "none";
    toast("✅ تم حفظ بيانات المحل بنجاح");

    if (sendWa) {
      let devId = "";
      try {
        devId = (window.currentLicenseInfo && currentLicenseInfo.device_id)
          || (window.DaftarNativeBridge && DaftarNativeBridge.getDeviceId && DaftarNativeBridge.getDeviceId())
          || "";
      } catch (e) {}
      const lines = [
        "مرحباً جلاكسي تك 👋",
        "تسجيل مستخدم جديد في تطبيق دفتري:",
        `• الاسم التجاري: ${shopName}`,
        address ? `• العنوان: ${address}` : null,
        phone ? `• رقم الهاتف: ${phone}` : null,
        email ? `• الإيميل: ${email}` : null,
        devId ? `• معرف الجهاز: ${devId}` : null,
      ].filter(Boolean).join("\n");
      const url = "https://wa.me/967734579637?text=" + encodeURIComponent(lines);
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.openExternalUrl === "function") {
        window.DaftarNativeBridge.openExternalUrl(url);
      } else {
        window.open(url, "_blank");
      }
    }
  } catch (e) {
    toast("تعذر حفظ الإعدادات: " + (e.message || e));
  }
}
window.saveQuickSetup = saveQuickSetup;

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(maybeShowQuickSetup, 2600);
});


/* ======= v46: Auto Ramadan/Eid Theme, Yemeni Ticker, Quick Amount POS, Beep, Barcode, Sidebar Customizer ======= */
const UI_PREFS_KEY = "daftar_ui_prefs_v1";
const HIDDEN_SB_KEY = "daftar_hidden_tools_v1";
const SB_OPTIONAL_MODULES = [
  { key: "network_cards", label: "📶 كروت الشبكات" },
  { key: "installments",  label: "📅 الأقساط" },
  { key: "distributors",  label: "🤝 الموزّعون" },
  { key: "warehouses",    label: "🏭 المخازن" },
  { key: "quotations",    label: "📝 عروض الأسعار" },
  { key: "bt_printer",    label: "📡 طابعة بلوتوث" },
  { key: "fx_rates",      label: "💱 صرف العملات" },
  { key: "top_products",  label: "🏆 الأكثر مبيعاً" },
  { key: "supplier_bills",label: "🚚 التزامات الموردين" },
];

function getUiPrefs() {
  try {
    return Object.assign(
      { season_mode: "auto", ticker_enabled: true, sound_enabled: true },
      JSON.parse(localStorage.getItem(UI_PREFS_KEY) || "{}")
    );
  } catch (e) {
    return { season_mode: "auto", ticker_enabled: true, sound_enabled: true };
  }
}

function saveUiPrefs() {
  const prefs = {
    season_mode: document.getElementById("prefSeasonMode")?.value || "auto",
    ticker_enabled: !!document.getElementById("prefTickerEnabled")?.checked,
    sound_enabled: !!document.getElementById("prefSoundEnabled")?.checked,
  };
  localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  updateTickerAndSeason(false);
  toast("✅ تم حفظ تفضيلات المظهر والمؤثرات");
}
window.saveUiPrefs = saveUiPrefs;

function hydrateUiPrefsInputs() {
  const p = getUiPrefs();
  const sEl = document.getElementById("prefSeasonMode");
  const tEl = document.getElementById("prefTickerEnabled");
  const aEl = document.getElementById("prefSoundEnabled");
  if (sEl) sEl.value = p.season_mode;
  if (tEl) tEl.checked = !!p.ticker_enabled;
  if (aEl) aEl.checked = !!p.sound_enabled;
}

function getHijriParts(date) {
  const locales = ["en-u-ca-islamic-umalqura", "en-u-ca-islamic"];
  for (const loc of locales) {
    try {
      const fmt = new Intl.DateTimeFormat(loc, { day: "numeric", month: "numeric", year: "numeric" });
      const parts = fmt.formatToParts(date);
      const m = Number(parts.find((x) => x.type === "month")?.value || 0);
      const d = Number(parts.find((x) => x.type === "day")?.value || 0);
      const y = Number(parts.find((x) => x.type === "year")?.value || 0);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 30) return { m, d, y };
    } catch (e) {}
  }
  return { m: 0, d: 0, y: 0 };
}

function updateTickerAndSeason(showToast, stats) {
  const prefs = getUiPrefs();
  const now = new Date();
  const hr = now.getHours();
  const gDay = now.getDate();
  const gMon = now.getMonth() + 1;
  const dow = now.getDay(); // 5 = Friday
  const hj = getHijriParts(now);

  // Determine active season
  let season = "";
  if (prefs.season_mode === "ramadan") season = "ramadan";
  else if (prefs.season_mode === "eid") season = "eid";
  else if (prefs.season_mode === "auto") {
    if (hj.m === 9) season = "ramadan";
    else if ((hj.m === 10 && hj.d <= 4) || (hj.m === 12 && hj.d >= 9 && hj.d <= 13)) season = "eid";
  }

  if (season) document.documentElement.setAttribute("data-season", season);
  else document.documentElement.removeAttribute("data-season");

  const bar = document.getElementById("gnTickerBar");
  if (!bar) return;
  bar.style.display = prefs.ticker_enabled ? "flex" : "none";
  if (!prefs.ticker_enabled) return;

  // Time greeting
  let greet = "طاب يومك — بالتوفيق في تجارتك";
  if (hr >= 5 && hr < 12) greet = "صباح الخير والرزق الحلال";
  else if (hr >= 12 && hr < 17) greet = "نهارك سعيد ومبارك";
  else if (hr >= 17 && hr < 22) greet = "مساء الخير — لا تنسَ مراجعة إقفال اليومية (Z-Report)";
  else greet = "مساء هادئ — تأكد من حفظ نسخة احتياطية (DB)";

  // Yemeni & Islamic occasions
  const occ = [];
  let badge = "✨ دفتري";
  if (season === "ramadan") { occ.push("🌙 رمضان كريم — كل عام وأنتم واليمن بألف خير، تقبّل الله صيامكم وقيامكم"); badge = "🌙 رمضان كريم"; }
  else if (hj.m === 10 && hj.d <= 4) { occ.push("🎉 عيد فطر مبارك — عساكم من عواده"); badge = "🎉 عيد مبارك"; }
  else if (hj.m === 12 && hj.d >= 9 && hj.d <= 13) { occ.push("🐑 عيد أضحى مبارك — كل عام وأنتم بخير"); badge = "🎉 عيد مبارك"; }
  else if (hj.m === 1 && hj.d === 1) { occ.push("🕌 عام هجري جديد سعيد ومبارك"); badge = "🕌 عام هجري"; }
  else if (hj.m === 3 && hj.d === 12) { occ.push("💚 ذكرى المولد النبوي الشريف على صاحبه أفضل الصلاة والسلام"); badge = "💚 مناسبة"; }

  if (gMon === 5 && gDay === 22) { occ.push("🇾🇪 تهنئة بمناسبة عيد الوحدة اليمنية 22 مايو"); badge = "🇾🇪 22 مايو"; }
  else if (gMon === 9 && gDay === 26) { occ.push("🇾🇪 تهنئة بمناسبة ذكرى ثورة 26 سبتمبر المجيدة"); badge = "🇾🇪 26 سبتمبر"; }
  else if (gMon === 10 && gDay === 14) { occ.push("🇾🇪 تهنئة بمناسبة ذكرى ثورة 14 أكتوبر المجيدة"); badge = "🇾🇪 14 أكتوبر"; }
  else if (gMon === 11 && gDay === 30) { occ.push("🇾🇪 تهنئة بمناسبة عيد الاستقلال 30 نوفمبر"); badge = "🇾🇪 30 نوفمبر"; }

  if (dow === 5) occ.push("🕌 جمعة مباركة — أكثروا من الصلاة على النبي ﷺ");

  const shop = ((window.STATE && STATE.settings && STATE.settings.shop_name) || "").trim();
  const parts = [
    shop ? `أهلاً بـ ${shop}` : null,
    greet,
    ...occ,
    stats && Number(stats.today_sales || 0) > 0 ? `📊 مبيعات اليوم: ${money(stats.today_sales)}` : null,
    stats && Number(stats.debtors_count || 0) > 0 ? `⚠️ عملاء عليهم رصيد: ${stats.debtors_count}` : null,
  ].filter(Boolean);

  const badgeEl = document.getElementById("gnTickerBadge");
  const txtEl = document.getElementById("gnTickerText");
  if (badgeEl) badgeEl.textContent = badge;
  if (txtEl) txtEl.textContent = parts.join("  •  ");
  if (showToast) toast("🔄 تم تحديث شريط الترحيب والمناسبات");
}
window.updateTickerAndSeason = updateTickerAndSeason;

/* Sound + Vibration feedback (100% offline Web Audio API) */
let _posAudioCtx = null;
function playPosBeep(ok = true) {
  try {
    if (!getUiPrefs().sound_enabled) return;
    if (navigator.vibrate) navigator.vibrate(ok ? 40 : [50, 40, 50]);
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!_posAudioCtx) _posAudioCtx = new Ctx();
    const osc = _posAudioCtx.createOscillator();
    const gain = _posAudioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = ok ? 920 : 280;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(_posAudioCtx.destination);
    osc.start();
    osc.stop(_posAudioCtx.currentTime + (ok ? 0.08 : 0.16));
  } catch (e) {}
}
window.playPosBeep = playPosBeep;

/* Quick Amount Sale inside POS */
function setPosQuickAmt(val) {
  const el = document.getElementById("posQuickAmount");
  if (el) el.value = val;
  playPosBeep(true);
}
window.setPosQuickAmt = setPosQuickAmt;

async function submitPosQuickAmount() {
  const amtEl = document.getElementById("posQuickAmount");
  const noteEl = document.getElementById("posQuickNote");
  const amount = Number(amtEl?.value || 0);
  if (!amount || amount <= 0) {
    playPosBeep(false);
    toast("أدخل مبلغاً صحيحاً أولاً");
    amtEl?.focus();
    return;
  }
  const desc = (noteEl?.value || "").trim() || "بيع سريع بالمبلغ";
  const partyId = document.getElementById("posPartySelect")?.value || "";
  const mode = document.getElementById("posPayMode")?.value || "cash";
  if (mode === "credit" && !partyId) {
    playPosBeep(false);
    toast("اختر عميلاً للبيع الآجل");
    return;
  }
  const today = todayISO();
  try {
    await api("/api/invoices", {
      method: "POST",
      body: JSON.stringify({
        type: "sale",
        party_id: partyId ? Number(partyId) : null,
        date: today,
        items: [{ product_id: null, product_name: desc, name: desc, qty: 1, unit_price: amount, total: amount }],
        discount: 0,
        paid: mode === "cash" ? amount : 0,
        payment_method: mode === "cash" ? "cash" : "credit",
        notes: desc,
      }),
    });
    if (amtEl) amtEl.value = "";
    if (noteEl) noteEl.value = "";
    playPosBeep(true);
    toast(`✅ تم حفظ بيع سريع بمبلغ ${money(amount)}`);
    try { loadDashboard(); } catch (e) {}
  } catch (e) {
    playPosBeep(false);
    toast("تعذر حفظ البيع السريع: " + (e.message || e));
  }
}
window.submitPosQuickAmount = submitPosQuickAmount;

/* Lightweight Offline SVG Barcode strip for invoice/receipt lookup */
function renderInvoiceBarcodeSvg(code) {
  const txt = String(code || "0000").trim();
  let bars = "";
  let x = 4;
  for (let i = 0; i < txt.length; i++) {
    const v = txt.charCodeAt(i);
    for (let b = 0; b < 5; b++) {
      const w = ((v >> b) & 1) ? 3 : 1.5;
      if (b % 2 === 0) bars += `<rect x="${x}" y="2" width="${w}" height="32" fill="#000"/>`;
      x += w + 1.5;
    }
    x += 2;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(120, x + 4)}" height="48" viewBox="0 0 ${Math.max(120, x + 4)} 48" style="background:#fff;padding:2px 6px;border-radius:4px;">${bars}<text x="${(x + 4) / 2}" y="44" text-anchor="middle" font-size="10" font-family="monospace" fill="#000">${txt}</text></svg>`;
}
window.renderInvoiceBarcodeSvg = renderInvoiceBarcodeSvg;

/* Sidebar Optional Module Customizer */
function getHiddenSidebarTools() {
  try { return JSON.parse(localStorage.getItem(HIDDEN_SB_KEY) || "[]"); }
  catch (e) { return []; }
}

function applyHiddenSidebarTools() {
  const hidden = new Set(getHiddenSidebarTools());
  document.querySelectorAll("[data-sb-key]").forEach((btn) => {
    const k = btn.getAttribute("data-sb-key");
    btn.style.display = hidden.has(k) ? "none" : "";
  });
}
window.applyHiddenSidebarTools = applyHiddenSidebarTools;

function openCustomizeSidebarModal() {
  const list = document.getElementById("customizeSidebarList");
  const modal = document.getElementById("customizeSidebarModal");
  if (!list || !modal) return;
  const hidden = new Set(getHiddenSidebarTools());
  list.innerHTML = SB_OPTIONAL_MODULES.map((m) => `
    <label class="cust-sb-item">
      <input type="checkbox" value="${m.key}" ${hidden.has(m.key) ? "" : "checked"} />
      <span>${m.label}</span>
    </label>
  `).join("");
  modal.style.display = "flex";
}
window.openCustomizeSidebarModal = openCustomizeSidebarModal;

function saveCustomizeSidebar() {
  const hidden = [];
  document.querySelectorAll("#customizeSidebarList input[type=checkbox]").forEach((cb) => {
    if (!cb.checked) hidden.push(cb.value);
  });
  localStorage.setItem(HIDDEN_SB_KEY, JSON.stringify(hidden));
  applyHiddenSidebarTools();
  const modal = document.getElementById("customizeSidebarModal");
  if (modal) modal.style.display = "none";
  toast("✅ تم تخصيص القائمة الجانبية بنجاح");
}
window.saveCustomizeSidebar = saveCustomizeSidebar;

function resetCustomizeSidebar() {
  localStorage.setItem(HIDDEN_SB_KEY, "[]");
  applyHiddenSidebarTools();
  openCustomizeSidebarModal();
  toast("✅ تم إظهار جميع الأقسام");
}
window.resetCustomizeSidebar = resetCustomizeSidebar;

document.addEventListener("DOMContentLoaded", () => {
  hydrateUiPrefsInputs();
  applyHiddenSidebarTools();
  updateTickerAndSeason(false);
});


/* ======= v47: Dual Calendar (Gregorian EN / Hijri Umm al-Qura) & Live Clock ======= */
const DATE_PREFS_KEY = "daftar_date_prefs_v1";

function getDatePrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(DATE_PREFS_KEY) || "{}");
    const bm = localStorage.getItem("bithra_date_mode");
    const bmMapped = bm === "hijri" ? "hijri" : (bm === "both" ? "both" : (bm === "greg" ? "gregorian" : ""));
    const mode = bmMapped || raw.calendar_mode || "gregorian";
    return Object.assign(
      { calendar_mode: mode, time_format: "12" },
      raw,
      { calendar_mode: mode }
    );
  } catch (e) {
    return { calendar_mode: "gregorian", time_format: "12" };
  }
}

function saveDatePrefs() {
  const calMode = document.getElementById("calModeSelect")?.value || "gregorian";
  const prefs = {
    calendar_mode: calMode,
    time_format: document.getElementById("timeFmtSelect")?.value || "12",
  };
  localStorage.setItem(DATE_PREFS_KEY, JSON.stringify(prefs));
  try {
    const bm = calMode === "hijri" ? "hijri" : (calMode === "both" ? "both" : "greg");
    localStorage.setItem("bithra_date_mode", bm);
    document.querySelectorAll(".bithra-date-mode-sel").forEach((el) => { el.value = bm; });
    document.querySelectorAll(".bithra-date-mode-btn").forEach((btn) => {
      const active = btn.getAttribute("data-mode") === bm;
      btn.style.background = active ? "#0d5c2f" : "";
      btn.style.color = active ? "#fff" : "";
      btn.style.borderColor = active ? "#0d5c2f" : "";
    });
  } catch (e) {}
  updateLiveClockAndDates();
  const labelMap = { gregorian: "ميلادي (English)", hijri: "هجري (أم القرى)", both: "مزدوج (هجري + ميلادي)" };
  toast(`📅 تم ضبط تاريخ الفواتير على: ${labelMap[prefs.calendar_mode] || prefs.calendar_mode}`);
  try { if (typeof loadDashboard === "function") loadDashboard(); } catch (e) {}
}
window.saveDatePrefs = saveDatePrefs;

function hydrateDatePrefs() {
  const p = getDatePrefs();
  const cEl = document.getElementById("calModeSelect");
  const tEl = document.getElementById("timeFmtSelect");
  if (cEl) cEl.value = p.calendar_mode;
  if (tEl) tEl.value = p.time_format;
}

function toHijriUmmAlQuraStr(dateObj) {
  const locales = ["en-u-ca-islamic-umalqura", "en-u-ca-islamic"];
  for (const loc of locales) {
    try {
      const parts = new Intl.DateTimeFormat(loc, { day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(dateObj);
      const y = parts.find((x) => x.type === "year")?.value || "";
      const m = parts.find((x) => x.type === "month")?.value || "";
      const d = parts.find((x) => x.type === "day")?.value || "";
      if (y && m && d) return `${y}/${m}/${d} هـ`;
    } catch (e) {}
  }
  return "";
}

function toHijriFullArabic(dateObj) {
  const locales = ["ar-SA-u-ca-islamic-umalqura", "ar-u-ca-islamic"];
  for (const loc of locales) {
    try {
      return new Intl.DateTimeFormat(loc, { day: "numeric", month: "long", year: "numeric" }).format(dateObj);
    } catch (e) {}
  }
  return toHijriUmmAlQuraStr(dateObj);
}

function extractTimeHHMM(createdAt, fallbackDateStr) {
  const tryStr = (s) => {
    if (!s) return "";
    const m = String(s).match(/[T ](\d{2}:\d{2})/);
    return m ? m[1] : "";
  };
  return tryStr(createdAt) || tryStr(fallbackDateStr);
}

function formatDaftarDateTime(dateStr, createdAt) {
  const d = typeof formatDaftarDate === "function" ? formatDaftarDate(dateStr || (createdAt ? String(createdAt).slice(0, 10) : "")) : (dateStr || "");
  const tm = extractTimeHHMM(createdAt, dateStr);
  return tm ? `${d} 🕒 ${tm}` : d;
}
window.formatDaftarDateTime = formatDaftarDateTime;

function formatDaftarDate(dateStr) {
  if (!dateStr) return "";
  const raw = String(dateStr).trim();
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return raw;
  const dObj = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  const gStr = `${m[1]}-${m[2]}-${m[3]}`;
  const hStr = toHijriUmmAlQuraStr(dObj);
  const mode = getDatePrefs().calendar_mode;
  if (mode === "hijri" && hStr) return hStr;
  if (mode === "both" && hStr) return `${gStr} | ${hStr}`;
  return gStr;
}
window.formatDaftarDate = formatDaftarDate;

function formatDaftarTime(dateObj) {
  const d = dateObj || new Date();
  const fmt = getDatePrefs().time_format;
  const hh = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  if (fmt === "24") return `${String(hh).padStart(2, "0")}:${mm}:${ss}`;
  const ampm = hh >= 12 ? "م" : "ص";
  const h12 = String(hh % 12 || 12).padStart(2, "0");
  return `${h12}:${mm}:${ss} ${ampm}`;
}
window.formatDaftarTime = formatDaftarTime;

function updateLiveClockAndDates() {
  const now = new Date();
  const clk = document.getElementById("liveClockDisplay");
  const gEl = document.getElementById("liveDateGreg");
  const hEl = document.getElementById("liveDateHijri");
  if (clk) clk.textContent = formatDaftarTime(now);
  const mode = getDatePrefs().calendar_mode;
  const gregText = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")} م`;
  const hijriText = toHijriFullArabic(now) || toHijriUmmAlQuraStr(now);
  if (gEl && hEl) {
    if (mode === "hijri") {
      gEl.textContent = `🌙 ${hijriText}`;
      hEl.textContent = `ميلادي: ${gregText}`;
    } else {
      gEl.textContent = `📅 ${gregText}`;
      hEl.textContent = `أم القرى: ${hijriText}`;
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  hydrateDatePrefs();
  updateLiveClockAndDates();
  setInterval(updateLiveClockAndDates, 1000);
});


/* ======= v48: Audit Export, POS Barcode, Day Close Lock, Permissions Manager & Per-User Cashboxes ======= */
async function exportAuditLogToPhone() {
  try {
    const data = await api("/api/audit");
    const logs = data.logs || [];
    if (!logs.length) { toast("لا توجد عمليات لحفظها"); return; }
    const content = logs.map((l) => `[${l.created_at || ""}] ${l.username || ""} | ${l.action || ""} | ${l.details || ""}`).join("\n");
    const fname = `daftar_audit_${todayISO()}.txt`;
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.saveTextFile === "function") {
      window.DaftarNativeBridge.saveTextFile(fname, content);
      toast(`✅ تم حفظ سجل التدقيق (${logs.length} عملية) في الهاتف`);
      return;
    }
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    a.click();
    toast(`✅ تم تنزيل سجل التدقيق (${logs.length} عملية)`);
  } catch (e) {
    toast("تعذر حفظ السجل: " + (e.message || e));
  }
}
window.exportAuditLogToPhone = exportAuditLogToPhone;

async function sendAuditLogTelegram() {
  try {
    const data = await api("/api/audit");
    const logs = data.logs || [];
    if (!logs.length) { toast("لا توجد عمليات لإرسالها"); return; }
    const lines = [
      `📋 سجل التدقيق والعمليات (${logs.length} عملية)`,
      "━━━━━━━━━━━━━━",
      ...logs.slice(0, 25).map((l) => `• ${l.created_at ? String(l.created_at).slice(0, 16) : ""} — ${l.details || l.action || ""}`),
      logs.length > 25 ? `... و ${logs.length - 25} عملية أخرى محفوظة في التطبيق.` : null,
    ].filter(Boolean).join("\n");
    toast("جاري إرسال سجل التدقيق إلى تيليجرام...");
    await api("/api/reports/zreport-telegram", { method: "POST", body: JSON.stringify({ text: lines }) });
    toast("✅ تم إرسال سجل التدقيق إلى تيليجرام");
  } catch (e) {
    toast("تعذر الإرسال لتيليجرام: " + (e.message || e));
  }
}
window.sendAuditLogTelegram = sendAuditLogTelegram;

async function handlePosBarcodePhoto(ev) {
  const file = ev && ev.target && ev.target.files ? ev.target.files[0] : null;
  if (!file) return;
  try {
    if (!("BarcodeDetector" in window)) {
      playPosBeep(false);
      toast("متصفح هذا الهاتف لا يدعم قراءة الباركود التلقائي — ابحث بالرقم يدوياً");
      return;
    }
    const bmp = await createImageBitmap(file);
    const detector = new BarcodeDetector();
    const codes = await detector.detect(bmp);
    if (codes && codes.length && codes[0].rawValue) {
      const code = String(codes[0].rawValue).trim();
      const input = document.getElementById("posSearchInput");
      if (input) input.value = code;
      if (typeof renderPosGrid === "function") renderPosGrid();
      // Auto-add exact barcode match to cart
      const list = (window.POS_PRODUCTS || []);
      const match = list.find((p) => String(p.barcode || "").trim() === code);
      if (match && typeof posAddToCart === "function") {
        posAddToCart(match.id);
        playPosBeep(true);
        toast(`✅ تمت إضافة الصنف بالباركود: ${match.name}`);
      } else {
        playPosBeep(true);
        toast(`تمت قراءة الباركود: ${code}`);
      }
    } else {
      playPosBeep(false);
      toast("لم يتم العثور على باركود واضح — اقترب أكثر من الرمز");
    }
  } catch (e) {
    playPosBeep(false);
    toast("تعذر قراءة الباركود من الصورة");
  } finally {
    if (ev && ev.target) ev.target.value = "";
  }
}
window.handlePosBarcodePhoto = handlePosBarcodePhoto;

function confirmDayClose() {
  const m = document.getElementById("dayCloseConfirmModal");
  if (m) m.style.display = "flex";
}

function buildDailyClosePdfHtml(det, selected) {
  const curr = esc(det.currency || "ر.ي");
  const f = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const t = det.totals || {};
  const sec = (title, rowsHtml) => `
    <div style="margin-top:14px;">
      <h3 style="margin:0 0 6px;padding:6px 10px;background:#0f172a;color:#fff;border-radius:6px;font-size:13px;">${title}</h3>
      ${rowsHtml}
    </div>`;
  const mkTable = (headers, rows) => {
    if (!rows.length) return `<div style="font-size:11.5px;color:#64748b;padding:6px 4px;">لا توجد حركات مسجلة في هذا القسم لهذا اليوم.</div>`;
    return `<table style="width:100%;border-collapse:collapse;font-size:11.5px;">
      <thead><tr style="background:#f1f5f9;">${headers.map((h) => `<th style="border:1px solid #cbd5e1;padding:5px;text-align:right;">${h}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td style="border:1px solid #cbd5e1;padding:5px;">${c}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>`;
  };

  let body = "";
  if (selected.has("sales")) {
    body += sec(`🛒 المبيعات (${det.sales.length}) — الإجمالي: ${f(t.sales)} ${curr}`,
      mkTable(["#", "العميل", "الإجمالي", "المدفوع", "ملاحظة"],
        det.sales.map((i, idx) => [idx + 1, esc(i.party_name || "نقدي عام"), f(i.total), f(i.paid_amount || i.paid || 0), esc(i.notes || "")])));
  }
  if (selected.has("purchases")) {
    body += sec(`📦 المشتريات (${det.purchases.length}) — الإجمالي: ${f(t.purchases)} ${curr}`,
      mkTable(["#", "المورد", "الإجمالي", "المدفوع", "ملاحظة"],
        det.purchases.map((i, idx) => [idx + 1, esc(i.party_name || "مورد عام"), f(i.total), f(i.paid_amount || i.paid || 0), esc(i.notes || "")])));
  }
  if (selected.has("collections")) {
    body += sec(`💰 التحصيل (${det.collections.length}) — الإجمالي: ${f(t.collections)} ${curr}`,
      mkTable(["#", "الجهة", "المبلغ", "التاريخ", "ملاحظة"],
        det.collections.map((x, idx) => [idx + 1, esc(x.party_name || "عام"), f(x.amount), esc(x.date || ""), esc(x.notes || "")])));
  }
  if (selected.has("expenses")) {
    body += sec(`🧾 المصروفات (${det.expenses.length}) — الإجمالي: ${f(t.expenses)} ${curr}`,
      mkTable(["#", "البند", "المبلغ", "التاريخ", "ملاحظة"],
        det.expenses.map((x, idx) => [idx + 1, esc(x.title || x.category || "مصروف"), f(x.amount), esc(x.date || x.expense_date || ""), esc(x.notes || "")])));
  }
  if (selected.has("transfers")) {
    body += sec(`🏦 التوريد للصندوق العام (${det.transfers.length}) — الإجمالي: ${f(t.transfers)} ${curr}`,
      mkTable(["#", "المستخدم", "المبلغ", "التاريخ", "ملاحظة"],
        det.transfers.map((x, idx) => [idx + 1, esc(x.user_name || ""), f(x.amount), esc(x.date || ""), esc(x.note || "")])));
  }
  if (selected.has("vouchers")) {
    body += sec(`📑 السندات والمدفوعات (${det.vouchers.length}) — الإجمالي: ${f(t.vouchers)} ${curr}`,
      mkTable(["#", "الجهة", "النوع", "المبلغ", "ملاحظة"],
        det.vouchers.map((x, idx) => [idx + 1, esc(x.party_name || "عام"), esc(x.tx_type || ""), f(x.amount), esc(x.notes || "")])));
  }

  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير إقفال اليومية ${det.date}</title></head>
  <body style="font-family:Arial,sans-serif;direction:rtl;color:#0f172a;padding:16px;">
    <div style="border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">
      <div>
        <h2 style="margin:0;font-size:18px;">تقرير إقفال اليومية — ${esc(det.shop_name)}</h2>
        <div style="font-size:12px;color:#475569;">التاريخ: ${esc(typeof formatDaftarDate === "function" ? formatDaftarDate(det.date) : det.date)}</div>
      </div>
      <div style="font-size:11px;color:#475569;text-align:left;">جلاكسي تك | GALAXY -TEK</div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:12px;margin-bottom:10px;">
      <div style="border:1px solid #cbd5e1;padding:6px;border-radius:6px;"><strong>المبيعات:</strong> ${f(t.sales)} ${curr}</div>
      <div style="border:1px solid #cbd5e1;padding:6px;border-radius:6px;"><strong>التحصيل:</strong> ${f(t.collections)} ${curr}</div>
      <div style="border:1px solid #cbd5e1;padding:6px;border-radius:6px;"><strong>صافي الصندوق:</strong> ${f(t.net_cash)} ${curr}</div>
    </div>
    ${body}
    <div style="margin-top:18px;border-top:1px dashed #94a3b8;padding-top:8px;font-size:11px;color:#64748b;display:flex;justify-content:space-between;">
      <span>تم اعتماد الإقفال اليومي وحماية التاريخ</span>
      <span>توقيع المدير: ________________</span>
    </div>
  </body></html>`;
}

async function executeDayClose(withPdf) {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const dt = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const selected = new Set();
  if (withPdf) {
    document.querySelectorAll("#dcSectionChecks input[type=checkbox]").forEach((cb) => {
      if (cb.checked) selected.add(cb.value);
    });
    if (!selected.size) {
      toast("⚠️ يرجى اختيار قسم واحد على الأقل للطباعة قبل اعتماد الإقفال");
      return;
    }
  }
  try {
    await api("/api/day-close", { method: "POST", body: JSON.stringify({ date: dt }) });
    const modal = document.getElementById("dayCloseConfirmModal");
    if (modal) modal.style.display = "none";
    playPosBeep(true);
    toast(`🔒 تم اعتماد وإقفال يومية ${dt} بنجاح`);

    if (withPdf) {
      const det = await api(`/api/reports/zreport/detailed?date=${encodeURIComponent(dt)}`);
      const html = buildDailyClosePdfHtml(det, selected);
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
        window.DaftarNativeBridge.printHtml(html, `Daftar_DayClose_${dt}`);
      } else {
        const w = window.open("", "_blank");
        if (w) { w.document.write(html); w.document.close(); w.print(); }
      }
    }
  } catch (e) {
    playPosBeep(false);
    toast("تعذر اعتماد الإقفال: " + (e.message || e));
  }
}
window.executeDayClose = executeDayClose;
window.confirmDayClose = confirmDayClose;

async function openPermissionsModal() {
  const m = document.getElementById("permissionsModal");
  if (!m) return;
  try {
    const res = await api("/api/permissions");
    const p = res.permissions || {};
    document.getElementById("permLockClosedDates").checked = p.lock_closed_dates !== false;
    document.getElementById("permReqDelete").checked = p.require_manager_delete !== false;
    document.getElementById("permReqEdit").checked = !!p.require_manager_edit;
    document.getElementById("permManagerPin").value = "";
    document.getElementById("permPinStatus").textContent = p.manager_pin_set
      ? "🔒 رمز المدير مفعّل حالياً"
      : "⚠️ لم يتم تعيين رمز للمدير بعد (أدخله لحماية العمليات)";
    const dates = res.closed_dates || [];
    document.getElementById("permClosedDatesList").textContent = dates.length
      ? `الأيام المقفلة (${dates.length}): ${dates.slice(-10).join(" ، ")}`
      : "لا توجد أيام مقفلة بعد.";
  } catch (e) {}
  m.style.display = "flex";
}
window.openPermissionsModal = openPermissionsModal;

async function savePermissionsSettings() {
  try {
    const payload = {
      lock_closed_dates: !!document.getElementById("permLockClosedDates")?.checked,
      require_manager_delete: !!document.getElementById("permReqDelete")?.checked,
      require_manager_edit: !!document.getElementById("permReqEdit")?.checked,
      manager_pin: document.getElementById("permManagerPin")?.value || "",
    };
    await api("/api/permissions", { method: "POST", body: JSON.stringify(payload) });
    document.getElementById("permissionsModal").style.display = "none";
    toast("✅ تم حفظ إعدادات مدير الصلاحيات");
  } catch (e) {
    toast("تعذر حفظ الصلاحيات: " + (e.message || e));
  }
}
window.savePermissionsSettings = savePermissionsSettings;

async function requireManagerPermission(reason) {
  try {
    const res = await api("/api/permissions");
    const p = res.permissions || {};
    if (!p.manager_pin_set) return true;
    const pin = prompt(`🔒 ${reason || "هذه العملية تتطلب صلاحية المدير"}\nأدخل رمز PIN الخاص بالمدير:`);
    if (pin === null) return false;
    const v = await api("/api/permissions/verify-pin", { method: "POST", body: JSON.stringify({ pin }) });
    if (!v.valid) {
      playPosBeep(false);
      toast("❌ رمز المدير غير صحيح — تم رفض العملية");
      return false;
    }
    return true;
  } catch (e) {
    return true;
  }
}
window.requireManagerPermission = requireManagerPermission;

async function openUserCashboxesModal() {
  const m = document.getElementById("userCashboxModal");
  if (!m) return;
  try {
    const res = await api("/api/user-cashboxes");
    const boxes = res.cashboxes || [];
    const ops = res.recent_ops || [];
    const sel = document.getElementById("ucbUserSelect");
    if (sel) {
      sel.innerHTML = boxes.map((b) => `<option value="${b.user_id}" data-name="${esc(b.user_name)}">${esc(b.user_name)}</option>`).join("");
    }
    const list = document.getElementById("userCashboxesList");
    if (list) {
      list.innerHTML = boxes.map((b) => `
        <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <strong>👤 ${esc(b.user_name)}</strong>
            <span style="font-weight:800;color:${b.balance >= 0 ? '#10b981' : '#ef4444'}">الرصيد: ${money(b.balance)}</span>
          </div>
          <div style="font-size:11.5px;color:var(--muted);display:flex;gap:10px;flex-wrap:wrap;">
            <span>مبيعات: ${money(b.sales)}</span>
            <span>مشتريات: ${money(b.purchases)}</span>
            <span>تحصيل: ${money(b.collections)}</span>
            <span>توريد للعام: ${money(b.transfers_to_main)}</span>
            ${b.last_close_date ? `<span>🔒 آخر إقفال: ${b.last_close_date}</span>` : ""}
          </div>
        </div>
      `).join("");
    }
    const opsEl = document.getElementById("userCashboxOpsList");
    if (opsEl) {
      opsEl.innerHTML = ops.length
        ? ops.slice(0, 8).map((o) => `<div>• ${esc(o.date)} — ${esc(o.user_name)}: ${esc(o.note)} (${money(o.amount)})</div>`).join("")
        : "لا توجد حركات مسجلة على صناديق المستخدمين بعد.";
    }
  } catch (e) {}
  m.style.display = "flex";
}
window.openUserCashboxesModal = openUserCashboxesModal;

async function submitUserCashboxOp() {
  const sel = document.getElementById("ucbUserSelect");
  const userId = Number(sel?.value || 1);
  const userName = sel?.options?.[sel.selectedIndex]?.getAttribute("data-name") || ("مستخدم #" + userId);
  const opType = document.getElementById("ucbOpType")?.value || "sale";
  const amount = Number(document.getElementById("ucbAmount")?.value || 0);
  const note = (document.getElementById("ucbNote")?.value || "").trim();
  try {
    await api("/api/user-cashboxes/op", {
      method: "POST",
      body: JSON.stringify({ user_id: userId, user_name: userName, op_type: opType, amount, note }),
    });
    if (document.getElementById("ucbAmount")) document.getElementById("ucbAmount").value = "";
    if (document.getElementById("ucbNote")) document.getElementById("ucbNote").value = "";
    playPosBeep(true);
    toast("✅ تم تسجيل حركة صندوق المستخدم بنجاح");
    openUserCashboxesModal();
    try { loadDashboard(); } catch (e) {}
  } catch (e) {
    playPosBeep(false);
    toast(e.message || "تعذر تسجيل الحركة");
  }
}
window.submitUserCashboxOp = submitUserCashboxOp;


/* ======= v50: Real Debts PDF Export, Camera Permission Helper & Global Country Code ======= */
async function printAgingReport() {
  try {
    const data = await api("/api/reports/aging");
    const ag = data.aging || {};
    const items = ag.items || [];
    const curr = esc((window.STATE && STATE.settings && STATE.settings.currency) || "ر.ي");
    const shop = esc((window.STATE && STATE.settings && STATE.settings.shop_name) || "دفتري");
    const fmtN = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
    const totalDebt = items.reduce((s, x) => s + Number(x.balance || 0), 0);
    const dt = todayISO();
    const rows = items.length
      ? items.map((x, idx) => `
          <tr>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${idx + 1}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;font-weight:700;">${esc(x.name || "")}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;direction:ltr;text-align:center;">${esc(x.phone || "")}</td>
            <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${Number(x.days ?? x.days_old ?? 0)} يوم</td>
            <td style="border:1px solid #cbd5e1;padding:6px;font-weight:800;color:#b91c1c;">${fmtN(x.balance)} ${esc(x.currency_symbol || curr)}</td>
          </tr>`).join("")
      : `<tr><td colspan="5" style="border:1px solid #cbd5e1;padding:12px;text-align:center;color:#64748b;">لا توجد ديون مسجلة حالياً.</td></tr>`;

    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير الديون ${dt}</title></head>
      <body style="font-family:Arial,sans-serif;direction:rtl;color:#0f172a;padding:16px;">
        <div style="border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <h2 style="margin:0;font-size:18px;">📋 كشف الديون وأعمار الذمم — ${shop}</h2>
            <div style="font-size:12px;color:#475569;">التاريخ: ${esc(typeof formatDaftarDate === "function" ? formatDaftarDate(dt) : dt)}</div>
          </div>
          <div style="font-size:13px;font-weight:800;color:#b91c1c;">الإجمالي: ${fmtN(totalDebt)} ${curr}</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;font-size:11.5px;margin-bottom:12px;">
          <div style="border:1px solid #cbd5e1;padding:6px;border-radius:6px;">0–7 أيام: <strong>${fmtN((ag.buckets || {})["0_7"])}</strong></div>
          <div style="border:1px solid #cbd5e1;padding:6px;border-radius:6px;">8–30 يوم: <strong>${fmtN((ag.buckets || {})["8_30"])}</strong></div>
          <div style="border:1px solid #cbd5e1;padding:6px;border-radius:6px;">31–60 يوم: <strong>${fmtN((ag.buckets || {})["31_60"])}</strong></div>
          <div style="border:1px solid #cbd5e1;padding:6px;border-radius:6px;">+60 يوم: <strong>${fmtN((ag.buckets || {})["60_plus"])}</strong></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead><tr style="background:#0f172a;color:#fff;">
            <th style="border:1px solid #0f172a;padding:6px;">#</th>
            <th style="border:1px solid #0f172a;padding:6px;text-align:right;">العميل</th>
            <th style="border:1px solid #0f172a;padding:6px;">الهاتف</th>
            <th style="border:1px solid #0f172a;padding:6px;">عمر الدين</th>
            <th style="border:1px solid #0f172a;padding:6px;">المبلغ</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </body></html>`;

    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
      window.DaftarNativeBridge.printHtml(html, `Daftar_Debts_${dt}`);
    } else {
      const w = window.open("", "_blank");
      if (w) { w.document.write(html); w.document.close(); w.print(); }
    }
  } catch (e) {
    toast("تعذر تصدير الديون PDF: " + (e.message || e));
  }
}
window.printAgingReport = printAgingReport;

function openPosBarcodeScanner() {
  try {
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.requestCameraPermission === "function") {
      window.DaftarNativeBridge.requestCameraPermission();
    }
  } catch (e) {}
  setTimeout(() => {
    const el = document.getElementById("posBarcodeFileInput");
    if (el) el.click();
  }, 180);
}
window.openPosBarcodeScanner = openPosBarcodeScanner;

document.addEventListener("DOMContentLoaded", () => {
  const cc = getDefaultCountryCode();
  const a = document.getElementById("prefCountryCode"); if (a) a.value = cc;
  const b = document.getElementById("qsCountryCode"); if (b) b.value = cc;
});


/* ======= v51: Multi-User Switcher & Professional Cashier Shift Accounting ======= */
let _ACTIVE_SHIFT = null;
function fmtShiftDateTime(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 16);
    const pad = (n) => String(n).padStart(2, "0");
    const h = d.getHours();
    const ampm = h >= 12 ? "م" : "ص";
    const h12 = pad(h % 12 || 12);
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} | ${h12}:${pad(d.getMinutes())} ${ampm}`;
  } catch (e) { return String(iso).slice(0, 16); }
}
let _ACTIVE_SHIFT_SNAP = null;

function openSwitchUserLogin() {
  const cancelBtn = document.getElementById("loginCancelBtn");
  if (cancelBtn) cancelBtn.style.display = (STATE.authEnabled && !STATE.authUser) ? "none" : "block";
  const ov = document.getElementById("loginOverlay");
  if (ov) ov.style.display = "flex";
}
window.openSwitchUserLogin = openSwitchUserLogin;

async function openCashierShiftModal() {
  const m = document.getElementById("cashierShiftModal");
  if (!m) return;
  try {
    const res = await api("/api/shifts/current");
    const u = res.active_user || { display_name: "المالك", role: "admin" };
    const _rl = { admin: "مدير", cashier: "كاشير", accountant: "محاسب", collector: "محصّل ميداني" }[u.role] || u.role;
    document.getElementById("shiftActiveUserLabel").textContent =
      (u.display_name === _rl) ? `المستخدم النشط: ${u.username || u.display_name} (${_rl})` : `المستخدم النشط: ${u.display_name} (${_rl})`;

    _ACTIVE_SHIFT = res.shift || null;
    _ACTIVE_SHIFT_SNAP = res.snapshot || null;

    const openBox = document.getElementById("shiftOpenBox");
    const actBox = document.getElementById("shiftActiveBox");

    if (!_ACTIVE_SHIFT) {
      openBox.style.display = "flex";
      actBox.style.display = "none";
      const cNote = document.getElementById("shiftClosedNotice");
      if (cNote && res.last_closed_shift) {
        const lc = res.last_closed_shift;
        cNote.style.display = "block";
        cNote.innerHTML = `✅ آخر وردية مغلقة: <strong>#${lc.id}</strong> — صاحب الوردية: <strong>${esc(lc.user_name || "")}</strong><br>
          الفتح: ${fmtShiftDateTime(lc.opened_at)} | الإغلاق: ${fmtShiftDateTime(lc.closed_at)}<br>
          المرحّل للصندوق العام: <strong>${money(lc.transferred_to_main)}</strong>`;
      } else if (cNote) {
        cNote.style.display = "none";
      }
    } else {
      openBox.style.display = "none";
      actBox.style.display = "flex";
      const s = _ACTIVE_SHIFT_SNAP || {};
      const curr = esc((window.STATE && STATE.settings && STATE.settings.currency) || "ر.ي");
      const metaEl = document.getElementById("shiftOpenedMeta");
      if (metaEl) {
        metaEl.textContent = `🟢 وردية مفتوحة #${_ACTIVE_SHIFT.id} — صاحب الوردية: ${_ACTIVE_SHIFT.user_name} | وقت وتاريخ الفتح: ${fmtShiftDateTime(_ACTIVE_SHIFT.opened_at)}`;
      }
      const cNote = document.getElementById("shiftClosedNotice");
      if (cNote) cNote.style.display = "none";
      document.getElementById("shiftKpiGrid").innerHTML = `
        <div class="metric-pill"><div class="metric-pill-label">العهدة الافتتاحية</div><div class="metric-pill-val">${money(s.opening_cash)}</div></div>
        <div class="metric-pill"><div class="metric-pill-label">مبيعات نقدية</div><div class="metric-pill-val text-credit">${money(s.sales_cash)}</div></div>
        <div class="metric-pill"><div class="metric-pill-label">مبيعات آجلة</div><div class="metric-pill-val">${money(s.sales_credit)}</div></div>
        <div class="metric-pill"><div class="metric-pill-label">التحصيلات النقدية</div><div class="metric-pill-val text-credit">${money(s.collections_cash)}</div></div>
        <div class="metric-pill"><div class="metric-pill-label">المرتجعات والمصروفات</div><div class="metric-pill-val text-debit">${money(Number(s.returns_cash||0)+Number(s.expenses_cash||0)+Number(s.payments_cash||0))}</div></div>
        <div class="metric-pill" style="border-color:var(--primary);"><div class="metric-pill-label">الرصيد الدفتري المتوقع</div><div class="metric-pill-val" style="color:var(--primary);">${money(s.expected_cash)}</div></div>
      `;
      document.getElementById("shiftActualCash").value = s.expected_cash ?? 0;
      document.getElementById("shiftTransferAmt").value = s.expected_cash ?? 0;
      updateShiftVariancePreview();

      const ops = s.ops || [];
      document.getElementById("shiftOpsTable").innerHTML = ops.length
        ? `<table style="font-size:11.5px;"><thead><tr><th>العملية</th><th>الجهة</th><th>النقد</th></tr></thead><tbody>
            ${ops.map((o) => `<tr>
              <td>${esc(o.label)}</td>
              <td>${esc(o.party || "-")}</td>
              <td class="${o.amount >= 0 ? 'text-credit' : 'text-debit'}">${money(Math.abs(o.amount))}${o.credit > 0 ? `<div style="font-size:10px;color:var(--muted);">آجل: ${money(o.credit)}</div>` : ""}</td>
            </tr>`).join("")}
          </tbody></table>`
        : `<div class="empty" style="padding:10px;">لا توجد عمليات مسجلة خلال هذه الوردية بعد.</div>`;
    }

    const hist = await api("/api/shifts");
    const list = hist.shifts || [];
    document.getElementById("shiftHistoryTable").innerHTML = list.length
      ? `<table style="font-size:11px;"><thead><tr><th>#</th><th>الكاشير</th><th>الحالة</th><th>المتوقع</th><th>الفعلي</th><th>الفرق</th><th>المرحّل</th></tr></thead><tbody>
          ${list.slice(0, 15).map((sh) => {
            const v = Number(sh.variance || 0);
            const vTxt = sh.status === "open" ? "—" : (v === 0 ? "مطابق" : (v < 0 ? `عجز ${money(Math.abs(v))}` : `زيادة ${money(v)}`));
            const vCls = v === 0 ? "text-credit" : (v < 0 ? "text-debit" : "");
            return `<tr>
              <td>${sh.id}</td>
              <td>${esc(sh.user_name)}</td>
              <td>${sh.status === "open" ? "مفتوحة" : "مغلقة"}</td>
              <td>${sh.status === "open" ? "—" : money(sh.expected_cash)}</td>
              <td>${sh.status === "open" ? "—" : money(sh.actual_cash)}</td>
              <td class="${vCls}">${vTxt}</td>
              <td>${sh.status === "open" ? "—" : money(sh.transferred_to_main)}</td>
            </tr>`;
          }).join("")}
        </tbody></table>`
      : `<div class="empty" style="padding:8px;">لا توجد ورديات سابقة بعد.</div>`;
  } catch (e) {
    toast("تعذر تحميل بيانات الوردية: " + (e.message || e));
  }
  m.style.display = "flex";
}
window.openCashierShiftModal = openCashierShiftModal;

function updateShiftVariancePreview() {
  const banner = document.getElementById("shiftVarianceBanner");
  if (!banner || !_ACTIVE_SHIFT_SNAP) return;
  const expected = Number(_ACTIVE_SHIFT_SNAP.expected_cash || 0);
  const actual = Number(document.getElementById("shiftActualCash")?.value || 0);
  const transfer = Number(document.getElementById("shiftTransferAmt")?.value || 0);
  const diff = Math.round((actual - expected) * 100) / 100;
  const retained = Math.max(0, Math.round((actual - transfer) * 100) / 100);
  if (diff === 0) {
    banner.style.background = "rgba(16,185,129,0.14)";
    banner.style.color = "#10b981";
    banner.textContent = `✅ مطابق تماماً — المتبقي في الصندوق: ${money(retained)}`;
  } else if (diff < 0) {
    banner.style.background = "rgba(239,68,68,0.14)";
    banner.style.color = "#ef4444";
    banner.textContent = `🔴 عجز بقيمة: ${money(Math.abs(diff))} — المتبقي: ${money(retained)}`;
  } else {
    banner.style.background = "rgba(14,165,233,0.14)";
    banner.style.color = "#0ea5e9";
    banner.textContent = `🟢 زيادة بقيمة: ${money(diff)} — المتبقي: ${money(retained)}`;
  }
}
window.updateShiftVariancePreview = updateShiftVariancePreview;

async function openNewCashierShift() {
  const opening = Number(document.getElementById("shiftOpeningCash")?.value || 0);
  const notes = (document.getElementById("shiftOpenNotes")?.value || "").trim();
  try {
    await api("/api/shifts/open", { method: "POST", body: JSON.stringify({ opening_cash: opening, notes }) });
    playPosBeep(true);
    toast("✅ تم فتح فترة دوام الكاشير بنجاح");
    try { await updateActiveUserBanner(); } catch (e) {}
    openCashierShiftModal();
  } catch (e) {
    playPosBeep(false);
    toast(e.message || "تعذر فتح الوردية");
  }
}
window.openNewCashierShift = openNewCashierShift;

function buildShiftHandoverPdfHtml(sh, snap) {
  const curr = esc((window.STATE && STATE.settings && STATE.settings.currency) || "ر.ي");
  const shop = esc((window.STATE && STATE.settings && STATE.settings.shop_name) || "دفتري");
  const f = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const v = Number(sh.variance || 0);
  const vLabel = v === 0 ? "مطابق تماماً ✅" : (v < 0 ? `عجز: ${f(Math.abs(v))} ${curr}` : `زيادة: ${f(v)} ${curr}`);
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>محضر إغلاق وردية كاشير #${sh.id}</title></head>
    <body style="font-family:Arial,sans-serif;direction:rtl;color:#0f172a;padding:18px;">
      <h2 style="margin:0 0 6px;">🧾 محضر إغلاق وردية كاشير #${sh.id} — ${shop}</h2>
      <div style="font-size:12px;color:#475569;margin-bottom:12px;">
        الكاشير: <strong>${esc(sh.user_name)}</strong> | التاريخ: ${esc(sh.date || "")} | أغلقها: ${esc(sh.closed_by || "")}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <tbody>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#f1f5f9;">العهدة الافتتاحية</th><td style="border:1px solid #cbd5e1;padding:7px;">${f(snap.opening_cash)} ${curr}</td></tr>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#f1f5f9;">المبيعات النقدية</th><td style="border:1px solid #cbd5e1;padding:7px;">${f(snap.sales_cash)} ${curr}</td></tr>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#f1f5f9;">المبيعات الآجلة</th><td style="border:1px solid #cbd5e1;padding:7px;">${f(snap.sales_credit)} ${curr}</td></tr>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#f1f5f9;">التحصيلات النقدية</th><td style="border:1px solid #cbd5e1;padding:7px;">${f(snap.collections_cash)} ${curr}</td></tr>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#f1f5f9;">المرتجعات والمصروفات والمدفوعات</th><td style="border:1px solid #cbd5e1;padding:7px;">${f(Number(snap.returns_cash||0)+Number(snap.expenses_cash||0)+Number(snap.payments_cash||0))} ${curr}</td></tr>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#e2e8f0;">الرصيد الدفتري المتوقع</th><td style="border:1px solid #cbd5e1;padding:7px;font-weight:800;">${f(snap.expected_cash)} ${curr}</td></tr>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#e2e8f0;">الجرد الفعلي للصندوق</th><td style="border:1px solid #cbd5e1;padding:7px;font-weight:800;">${f(sh.actual_cash)} ${curr}</td></tr>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#0f172a;color:#fff;">الفارق (عجز / زيادة)</th><td style="border:1px solid #cbd5e1;padding:7px;font-weight:800;">${vLabel}</td></tr>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#059669;color:#fff;">المبلغ المرحّل للصندوق العام</th><td style="border:1px solid #cbd5e1;padding:7px;font-weight:800;">${f(sh.transferred_to_main)} ${curr}</td></tr>
          <tr><th style="border:1px solid #cbd5e1;padding:7px;text-align:right;background:#f1f5f9;">المتبقي كعهدة تالية</th><td style="border:1px solid #cbd5e1;padding:7px;">${f(sh.retained_float)} ${curr}</td></tr>
        </tbody>
      </table>
      <div style="margin-top:22px;display:flex;justify-content:space-between;font-size:12px;">
        <span>توقيع الكاشير: ________________</span>
        <span>توقيع المستلم / المدير: ________________</span>
      </div>
    </body></html>`;
}

async function closeActiveCashierShift(withPdf) {
  if (!_ACTIVE_SHIFT) return;
  const actual = Number(document.getElementById("shiftActualCash")?.value || 0);
  const transfer = Number(document.getElementById("shiftTransferAmt")?.value || 0);
  const notes = (document.getElementById("shiftCloseNotes")?.value || "").trim();
  if (!confirm(`تأكيد إغلاق وردية الكاشير #${_ACTIVE_SHIFT.id} وترحيل مبلغ ${money(transfer)} إلى الصندوق العام؟`)) return;
  try {
    const res = await api("/api/shifts/close", {
      method: "POST",
      body: JSON.stringify({ shift_id: _ACTIVE_SHIFT.id, actual_cash: actual, transfer_to_main: transfer, notes }),
    });
    playPosBeep(true);
    toast(`✅ تم إغلاق الوردية #${res.shift ? res.shift.id : ""} — صاحبها: ${res.shift ? res.shift.user_name : ""}`);
    try { await updateActiveUserBanner(); } catch (e) {}
    if (withPdf && res.shift && res.snapshot) {
      const html = buildShiftHandoverPdfHtml(res.shift, res.snapshot);
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.savePdfToCashierFolder === "function") {
        const dtTag = String(res.shift.date || new Date().toISOString().slice(0,10));
        window.DaftarNativeBridge.savePdfToCashierFolder(html, res.shift.user_name || "general", `shift_${res.shift.id}_${dtTag}.pdf`);
      }
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
        window.DaftarNativeBridge.printHtml(html, `Daftar_Shift_${res.shift.id}`);
      } else {
        const w = window.open("", "_blank");
        if (w) { w.document.write(html); w.document.close(); w.print(); }
      }
    }
    openCashierShiftModal();
    try { loadDashboard(); } catch (e) {}
  } catch (e) {
    playPosBeep(false);
    toast(e.message || "تعذر إغلاق الوردية");
  }
}
window.closeActiveCashierShift = closeActiveCashierShift;


/* ======= v53: Unified Authentication, Users, Roles & Permissions Center ======= */
const ROLE_LABELS_AR = { admin: "مدير", cashier: "كاشير", accountant: "محاسب" };

async function populateLoginUserPicker() {
  try {
    const res = await api("/api/users/public");
    const list = res.users || [];
    const wrap = document.getElementById("loginUserPickerWrap");
    const sel = document.getElementById("loginUserSelect");
    if (!wrap || !sel) return;
    if (list.length) {
      wrap.style.display = "block";
      sel.innerHTML = `<option value="">— اختر حسابك —</option>` + list.map((u) =>
        `<option value="${esc(u.username)}">${esc(u.display_name)} (${ROLE_LABELS_AR[u.role] || u.role})</option>`
      ).join("");
    } else {
      wrap.style.display = "none";
    }
  } catch (e) {}
}

function onLoginUserPicked(val) {
  if (!val) return;
  const inp = document.getElementById("loginUser");
  if (inp) inp.value = val;
  document.getElementById("loginPin")?.focus();
}
window.onLoginUserPicked = onLoginUserPicked;

async function openSwitchUserLogin() {
  const errBox = document.getElementById("loginErrorBox");
  if (errBox) errBox.style.display = "none";
  const pinEl = document.getElementById("loginPin");
  if (pinEl) pinEl.value = "";
  const cancelBtn = document.getElementById("loginCancelBtn");
  if (cancelBtn) cancelBtn.style.display = window.__DAFTAR_SESSION_LOGGED_IN__ ? "block" : "none";
  await populateLoginUserPicker();
  const ov = document.getElementById("loginOverlay");
  if (ov) ov.style.display = "flex";
}
window.openSwitchUserLogin = openSwitchUserLogin;

// Override doLogin cleanly for inline error box & picker support
doLogin = async function() {
  const errBox = document.getElementById("loginErrorBox");
  const showErr = (msg) => {
    if (errBox) { errBox.textContent = msg; errBox.style.display = "block"; }
    else toast(msg);
    playPosBeep(false);
  };
  if (errBox) errBox.style.display = "none";

  const username = (document.getElementById("loginUser")?.value || "").trim();
  const pin = (document.getElementById("loginPin")?.value || "").trim();
  if (!username) { showErr("اختر المستخدم أو أدخل اسم الدخول أولاً"); return; }
  if (!pin) { showErr("أدخل رمز الدخول (PIN)"); return; }

  try {
    const res = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, pin }),
    });
    window.__DAFTAR_SESSION_LOGGED_IN__ = true;
    STATE.authUser = res.user;
    _ACTIVE_SHIFT = null;
    _ACTIVE_SHIFT_SNAP = null;
    _aubReqSeq++;
    const hint = document.getElementById("loginFirstRunHint");
    if (hint) hint.style.display = "none";
    document.getElementById("loginPin").value = "";
    document.getElementById("loginOverlay").style.display = "none";
    const loBtn = document.getElementById("logoutBtn");
    if (loBtn) loBtn.style.display = "grid";
    playPosBeep(true);
    toast(`✅ مرحباً ${res.user.display_name}`);
    if (String(res.user.username || "").toLowerCase() === "admin" && pin === "1234") {
      setTimeout(() => toast("⚠️ تنبيه أمني: ما زلت تستخدم رمز الدخول الافتراضي (1234) — غيّره من الإعدادات ← المستخدمين"), 1800);
    }
    await updateActiveUserBanner(res.user);
    await loadCurrencies();
    await loadSettings();
    await loadDashboard();
    try {
      await runDailyAutoCloseEngine(false);
      await ensureAutoShiftStarted(res.user);
    } catch (e) {}
    await updateActiveUserBanner(res.user);
  } catch (e) {
    showErr(e.message || "اسم المستخدم أو رمز PIN غير صحيح");
  }
};
window.doLogin = doLogin;

function switchAuthAdminTab(tab) {
  const map = { users: ["aaTabUsers","aaTabUsersBtn"], add: ["aaTabAdd","aaTabAddBtn"], perms: ["aaTabPerms","aaTabPermsBtn"] };
  Object.keys(map).forEach((k) => {
    const [boxId, btnId] = map[k];
    const box = document.getElementById(boxId);
    const btn = document.getElementById(btnId);
    if (box) box.style.display = (k === tab) ? "flex" : "none";
    if (btn) btn.className = (k === tab) ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm";
  });
}
window.switchAuthAdminTab = switchAuthAdminTab;

async function openAuthAdminModal(tab) {
  const m = document.getElementById("authAdminModal");
  if (!m) return;
  switchAuthAdminTab(tab || "users");
  await renderAuthAdminUsers();
  await loadAuthAdminPerms();
  m.style.display = "flex";
}
window.openAuthAdminModal = openAuthAdminModal;

async function renderAuthAdminUsers() {
  const el = document.getElementById("aaUsersList");
  if (!el) return;
  try {
    const data = await api("/api/users");
    const users = data.users || [];
    if (!users.length) {
      el.innerHTML = `<div class="empty">لا يوجد مستخدمون مسجلون بعد — افتح تبويب «➕ إضافة مستخدم» لإنشاء أول حساب.</div>`;
      return;
    }
    el.innerHTML = users.map((u) => `
      <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <div>
            <strong>👤 ${esc(u.display_name || u.username)}</strong>
            <span class="badge" style="margin-right:4px;font-size:10.5px;">${ROLE_LABELS_AR[u.role] || u.role}</span>
            ${u.active ? "" : `<span class="badge badge-debit" style="font-size:10px;">موقوف</span>`}
          </div>
          <span style="font-size:11px;font-weight:700;color:${u.has_pin ? '#10b981' : '#d97706'}">${u.has_pin ? '🔐 PIN مفعّل' : '⚠️ بدون PIN'}</span>
        </div>
        <div class="text-muted" style="font-size:11.5px;">اسم الدخول: <strong dir="ltr">${esc(u.username)}</strong></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" onclick="resetUserPinPrompt(${u.id}, '${esc(u.display_name || u.username)}')">🔑 تغيير PIN</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="toggleUserActive(${u.id}, ${u.active ? 0 : 1})">${u.active ? "⏸️ إيقاف" : "▶️ تفعيل"}</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="quickSwitchToUser('${esc(u.username)}')">↪️ دخول به</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteAuthAdminUser(${u.id}, '${esc(u.display_name || u.username)}')">🗑️</button>
        </div>
      </div>
    `).join("");
  } catch (e) {
    el.innerHTML = `<div class="empty">تعذر تحميل المستخدمين: ${esc(e.message || e)}</div>`;
  }
}

async function submitAuthAdminNewUser() {
  const display_name = (document.getElementById("aaNewDisplay")?.value || "").trim();
  const username = (document.getElementById("aaNewUsername")?.value || "").trim() || display_name;
  const role = document.getElementById("aaNewRole")?.value || "cashier";
  const pin = (document.getElementById("aaNewPin")?.value || "").trim();
  const permissions = {};
  document.querySelectorAll("#aaNewPerms input[type=checkbox]").forEach((cb) => {
    permissions[cb.value] = !!cb.checked;
  });
  if (!username) { toast("أدخل اسم الدخول أو الاسم الظاهر"); return; }
  if (pin.length < 4) { toast("رمز الدخول PIN يجب أن يكون 4 أرقام على الأقل"); return; }
  try {
    await api("/api/users", {
      method: "POST",
      body: JSON.stringify({ username, display_name: display_name || username, role, pin, permissions }),
    });
    document.getElementById("aaNewDisplay").value = "";
    document.getElementById("aaNewUsername").value = "";
    document.getElementById("aaNewPin").value = "";
    playPosBeep(true);
    toast(`✅ تم إنشاء المستخدم «${display_name || username}» بنجاح`);
    switchAuthAdminTab("users");
    await renderAuthAdminUsers();
    try { loadUsers(); } catch (e) {}
  } catch (e) {
    playPosBeep(false);
    toast(e.message || "تعذر إضافة المستخدم");
  }
}
window.submitAuthAdminNewUser = submitAuthAdminNewUser;

async function resetUserPinPrompt(uid, name) {
  const pin = prompt(`أدخل رمز PIN الجديد للمستخدم «${name}» (4 أرقام على الأقل):`);
  if (!pin) return;
  try {
    await api(`/api/users/${uid}`, { method: "PUT", body: JSON.stringify({ pin: pin.trim() }) });
    playPosBeep(true);
    toast(`✅ تم تحديث رمز PIN لـ ${name}`);
    await renderAuthAdminUsers();
  } catch (e) {
    toast(e.message || "تعذر تحديث PIN");
  }
}
window.resetUserPinPrompt = resetUserPinPrompt;

async function toggleUserActive(uid, newActive) {
  try {
    await api(`/api/users/${uid}`, { method: "PUT", body: JSON.stringify({ active: !!newActive }) });
    toast(newActive ? "✅ تم تفعيل المستخدم" : "⏸️ تم إيقاف المستخدم");
    await renderAuthAdminUsers();
  } catch (e) { toast(e.message); }
}
window.toggleUserActive = toggleUserActive;

async function deleteAuthAdminUser(uid, name) {
  if (!(await daftarConfirm(`هل أنت متأكد من حذف المستخدم «${name}»؟`, { danger: true }))) return;
  try {
    await api(`/api/users/${uid}`, { method: "DELETE" });
    toast("🗑️ تم حذف المستخدم");
    await renderAuthAdminUsers();
  } catch (e) { toast(e.message); }
}
window.deleteAuthAdminUser = deleteAuthAdminUser;

async function quickSwitchToUser(username) {
  document.getElementById("authAdminModal").style.display = "none";
  await openSwitchUserLogin();
  const inp = document.getElementById("loginUser");
  if (inp) inp.value = username;
  document.getElementById("loginPin")?.focus();
}
window.quickSwitchToUser = quickSwitchToUser;

async function loadAuthAdminPerms() {
  try {
    const res = await api("/api/permissions");
    const p = res.permissions || {};
    document.getElementById("aaLockClosedDates").checked = p.lock_closed_dates !== false;
    document.getElementById("aaReqDelete").checked = p.require_manager_delete !== false;
    document.getElementById("aaReqEdit").checked = !!p.require_manager_edit;
    document.getElementById("aaAuthEnabled").checked = (STATE.settings && STATE.settings.auth_enabled === "1");
  } catch (e) {}
}

async function saveAuthAdminPerms() {
  try {
    const authOn = document.getElementById("aaAuthEnabled")?.checked ? "1" : "0";
    await api("/api/settings", { method: "PUT", body: JSON.stringify({ auth_enabled: authOn }) });
    if (STATE.settings) STATE.settings.auth_enabled = authOn;
    await api("/api/permissions", {
      method: "POST",
      body: JSON.stringify({
        lock_closed_dates: !!document.getElementById("aaLockClosedDates")?.checked,
        require_manager_delete: !!document.getElementById("aaReqDelete")?.checked,
        require_manager_edit: !!document.getElementById("aaReqEdit")?.checked,
        manager_pin: document.getElementById("aaManagerPin")?.value || "",
      }),
    });
    document.getElementById("aaManagerPin").value = "";
    playPosBeep(true);
    toast("✅ تم حفظ إعدادات الأمان والصلاحيات بنجاح");
  } catch (e) { toast(e.message || "تعذر الحفظ"); }
}
window.saveAuthAdminPerms = saveAuthAdminPerms;


async function forgotUserPinWithManager() {
  const errBox = document.getElementById("loginErrorBox");
  const showErr = (m) => { if (errBox) { errBox.textContent = m; errBox.style.display = "block"; } else toast(m); };
  const uname = (document.getElementById("loginUser")?.value || "").trim();
  if (!uname) { showErr("اختر أو اكتب اسم المستخدم أولاً ثم اضغط نسيت الرمز"); return; }
  const mgrPin = prompt("🔒 لإعادة تعيين الرمز، أدخل رمز PIN الرئيسي للمدير:");
  if (!mgrPin) return;
  try {
    const v = await api("/api/permissions/verify-pin", { method: "POST", body: JSON.stringify({ pin: mgrPin.trim() }) });
    if (!v.valid) { showErr("رمز المدير غير صحيح — لا يمكن إعادة التعيين"); return; }
    const newPin = prompt(`أدخل رمز PIN الجديد للمستخدم «${uname}» (4 أرقام على الأقل):`);
    if (!newPin || newPin.trim().length < 4) { showErr("الرمز الجديد يجب أن يكون 4 أرقام على الأقل"); return; }
    const pub = await api("/api/users/public");
    const u = (pub.users || []).find((x) =>
      String(x.username || "").trim().toLowerCase() === uname.toLowerCase() ||
      String(x.display_name || "").trim().toLowerCase() === uname.toLowerCase()
    );
    if (!u) { showErr("المستخدم غير موجود"); return; }
    await api(`/api/users/${u.id}`, { method: "PUT", body: JSON.stringify({ pin: newPin.trim() }) });
    document.getElementById("loginPin").value = newPin.trim();
    if (errBox) errBox.style.display = "none";
    playPosBeep(true);
    toast("✅ تم تحديث الرمز بنجاح — اضغط دخول إلى النظام");
  } catch (e) {
    showErr(e.message || "تعذر إعادة تعيين الرمز");
  }
}
window.forgotUserPinWithManager = forgotUserPinWithManager;

document.addEventListener("DOMContentLoaded", () => { setTimeout(() => { try { updateActiveUserBanner(); } catch (e) {} }, 900); });


/* ======= v62-PRO: Native Phone Contact Picker (ACTION_PICK) ======= */
window.__DAFTAR_CONTACT_TARGET__ = { phoneId: "pPhone", nameId: "pName" };

function normalizePickedPhone(raw) {
  const m = {"٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9","۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9"};
  let s = String(raw || "").replace(/[٠-٩۰-۹]/g, (c) => m[c] || c);
  s = s.replace(/[\s\-\(\)\.]/g, "");
  return s;
}

window.onNativeContactPicked = function (rawJson) {
  try {
    const data = typeof rawJson === "string" ? JSON.parse(rawJson) : (rawJson || {});
    if (!data.ok) {
      if (data.error && data.error !== "تم إلغاء الاختيار") toast(data.error);
      return;
    }
    const tgt = window.__DAFTAR_CONTACT_TARGET__ || { phoneId: "pPhone", nameId: "pName" };
    const phoneEl = document.getElementById(tgt.phoneId);
    const nameEl = document.getElementById(tgt.nameId);
    const cleanPhone = normalizePickedPhone(data.phone);
    if (phoneEl && cleanPhone) phoneEl.value = cleanPhone;
    if (nameEl && !String(nameEl.value || "").trim() && data.name) {
      nameEl.value = String(data.name).trim();
    }
    toast(`✅ تم جلب الرقم من الأسماء${data.name ? ": " + data.name : ""}`);
  } catch (e) {
    toast("تعذر معالجة بيانات جهة الاتصال");
  }
};

async function pickContactForInputs(phoneId, nameId) {
  window.__DAFTAR_CONTACT_TARGET__ = { phoneId: phoneId || "pPhone", nameId: nameId || "pName" };
  // 1. Native Android APK picker (zero scary READ_CONTACTS permission required)
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.pickPhoneContact === "function") {
    window.DaftarNativeBridge.pickPhoneContact();
    return;
  }
  // 2. Fallback: Web Contact Picker API (supported Chrome Android)
  if (navigator.contacts && typeof navigator.contacts.select === "function") {
    try {
      const picked = await navigator.contacts.select(["name", "tel"], { multiple: false });
      if (picked && picked.length) {
        const c = picked[0];
        const phone = Array.isArray(c.tel) && c.tel.length ? c.tel[0] : "";
        const name = Array.isArray(c.name) && c.name.length ? c.name[0] : "";
        window.onNativeContactPicked(JSON.stringify({ ok: true, name, phone }));
        return;
      }
    } catch (e) {}
  }
  toast("ميزة جلب الأرقام من الأسماء تعمل داخل تطبيق الأندرويد (APK)");
}
window.pickContactForInputs = pickContactForInputs;


/* ======= v63-PRO: Google Drive Auto-Backup (Every 6 Hours When Online) ======= */
const GDRIVE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const GDRIVE_LAST_KEY = "daftar_gdrive_last_backup_ts";
const GDRIVE_LAST_STR_KEY = "daftar_gdrive_last_backup_str";
const GDRIVE_LAST_REMIND_KEY = "daftar_gdrive_last_remind_ts";
let __gdriveBackupBusy = false;

function formatNowLocalAr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function updateGdriveStatusLabel() {
  const lbl = document.getElementById("lastGdriveAutoLabel");
  if (!lbl) return;
  const lastStr = localStorage.getItem(GDRIVE_LAST_STR_KEY) || (STATE.settings && STATE.settings.last_gdrive_auto_at) || "لم يُرفع بعد";
  const lastTs = Number(localStorage.getItem(GDRIVE_LAST_KEY) || 0);
  const netTxt = navigator.onLine ? "🟢 متصل بالإنترنت" : "🟠 بدون إنترنت";
  let nextTxt = "";
  if (lastTs > 0) {
    const nextDate = new Date(lastTs + GDRIVE_INTERVAL_MS);
    const pad = (n) => String(n).padStart(2, "0");
    nextTxt = ` | القادمة: ${pad(nextDate.getHours())}:${pad(nextDate.getMinutes())}`;
  }
  lbl.textContent = `آخر رفع تلقائي إلى Drive: ${lastStr} | ${netTxt}${nextTxt}`;
}
window.updateGdriveStatusLabel = updateGdriveStatusLabel;

function notifyUserGdrive(msg) {
  try { toast(msg); } catch (e) {}
  try {
    if (typeof showFloatingBanner === "function") showFloatingBanner(msg);
  } catch (e) {}
  try {
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.showToast === "function") {
      window.DaftarNativeBridge.showToast(msg);
    }
  } catch (e) {}
}

function getRawDbJsonForGdrive() {
  try {
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.loadDb === "function") {
      const r = window.DaftarNativeBridge.loadDb();
      if (r && r.length > 5) return r;
    }
  } catch (e) {}
  return localStorage.getItem("daftar_offline_db_v1") || "{}";
}

async function ensureGdriveFolder(token, folderName) {
  const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${folderName.replace(/'/g, "")}' and trashed=false`);
  const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!listRes.ok) {
    if (listRes.status === 401) throw new Error("انتهت صلاحية Google Access Token (401) — يرجى تحديثه من الإعدادات");
    throw new Error(`تعذر الوصول لمجلد Google Drive (${listRes.status})`);
  }
  const listData = await listRes.json();
  if (listData.files && listData.files.length > 0) return listData.files[0].id;

  const createRes = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  if (!createRes.ok) throw new Error(`تعذر إنشاء مجلد ${folderName} في Drive (${createRes.status})`);
  const created = await createRes.json();
  return created.id;
}

async function uploadMultipartToGdrive(token, folderId, filename, jsonContent) {
  const boundary = "-------daftar_gd_boundary_" + Date.now();
  const metadata = {
    name: filename,
    mimeType: "application/json",
    parents: folderId ? [folderId] : undefined,
  };
  const body =
    `--${boundary}
` +
    `Content-Type: application/json; charset=UTF-8

` +
    `${JSON.stringify(metadata)}
` +
    `--${boundary}
` +
    `Content-Type: application/json

` +
    `${jsonContent}
` +
    `--${boundary}--`;

  const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error("انتهت صلاحية Google Access Token (401) — يرجى تحديثه من الإعدادات");
    throw new Error(`فشل رفع الملف إلى Google Drive (${res.status})`);
  }
  return await res.json();
}

async function runGdriveBackup(isAuto) {
  if (__gdriveBackupBusy) return;
  const s = STATE.settings || {};
  const enabled = (s.auto_gdrive_6h || "0") === "1";
  const token = String(s.gdrive_token || document.getElementById("setGdriveToken")?.value || "").trim();
  const folderName = String(s.gdrive_folder || document.getElementById("setGdriveFolder")?.value || "Daftar_Backups").trim() || "Daftar_Backups";

  if (isAuto && !enabled) return;
  if (!navigator.onLine) {
    if (!isAuto) notifyUserGdrive("🟠 لا يوجد اتصال بالإنترنت حالياً — سيتم الرفع تلقائياً عند توفر النت");
    updateGdriveStatusLabel();
    return;
  }
  if (!token) {
    if (isAuto) {
      const lastRemind = Number(localStorage.getItem(GDRIVE_LAST_REMIND_KEY) || 0);
      if (Date.now() - lastRemind >= GDRIVE_INTERVAL_MS) {
        localStorage.setItem(GDRIVE_LAST_REMIND_KEY, String(Date.now()));
        notifyUserGdrive("☁️ حان موعد النسخ الاحتياطي لـ Google Drive (كل 6 ساعات) — أضف التوكن أو اضغط مشاركة يدوية");
      }
    } else {
      notifyUserGdrive("أضف Google Drive Access Token أولاً، أو استخدم زر «مشاركة / حفظ يدوي لـ Drive»");
    }
    return;
  }

  __gdriveBackupBusy = true;
  try {
    notifyUserGdrive("☁️ جاري رفع النسخة الاحتياطية إلى Google Drive...");
    const payload = getRawDbJsonForGdrive();
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const filename = `daftar_backup_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}.json`;
    const folderId = await ensureGdriveFolder(token, folderName);
    await uploadMultipartToGdrive(token, folderId, filename, payload);

    const nowTs = Date.now();
    const nowStr = formatNowLocalAr();
    localStorage.setItem(GDRIVE_LAST_KEY, String(nowTs));
    localStorage.setItem(GDRIVE_LAST_STR_KEY, nowStr);
    if (STATE.settings) STATE.settings.last_gdrive_auto_at = nowStr;
    try {
      await api("/api/settings", { method: "POST", body: JSON.stringify({ last_gdrive_auto_at: nowStr }) });
    } catch (e) {}
    updateGdriveStatusLabel();
    notifyUserGdrive(`✅ تم رفع النسخة الاحتياطية إلى Google Drive بنجاح (${nowStr})`);
  } catch (e) {
    notifyUserGdrive(`⚠️ ${e.message || "تعذر الرفع إلى Google Drive"}`);
  } finally {
    __gdriveBackupBusy = false;
  }
}
window.runGdriveBackup = runGdriveBackup;

function shareBackupForGdrive() {
  try {
    const payload = getRawDbJsonForGdrive();
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const fname = `daftar_backup_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.saveTextFile === "function") {
      window.DaftarNativeBridge.saveTextFile(fname, payload);
      notifyUserGdrive(`💾 تم حفظ النسخة (${fname}) في التنزيلات — يمكنك رفعها مباشرة إلى Google Drive`);
      return;
    }
    const blob = new Blob([payload], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    a.click();
    notifyUserGdrive(`💾 تم تجهيز الملف (${fname}) لرفعه إلى Google Drive`);
  } catch (e) {
    notifyUserGdrive("تعذر تجهيز ملف النسخة الاحتياطية");
  }
}
window.shareBackupForGdrive = shareBackupForGdrive;

function checkGdriveAutoSchedule() {
  try {
    const s = STATE.settings || {};
    if ((s.auto_gdrive_6h || "0") !== "1") return;
    if (!navigator.onLine) return;
    const lastTs = Number(localStorage.getItem(GDRIVE_LAST_KEY) || 0);
    if (Date.now() - lastTs >= GDRIVE_INTERVAL_MS) {
      runGdriveBackup(true);
    }
  } catch (e) {}
}

window.addEventListener("online", () => {
  updateGdriveStatusLabel();
  setTimeout(checkGdriveAutoSchedule, 3500);
});
window.addEventListener("offline", updateGdriveStatusLabel);
setInterval(checkGdriveAutoSchedule, 15 * 60 * 1000);
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => { updateGdriveStatusLabel(); checkGdriveAutoSchedule(); }, 9000);
});


/* ======= v64-PRO: Native Google Sign-In for Google Drive (All Users) ======= */
window.__GDRIVE_PENDING_BACKUP__ = false;

function connectGoogleDriveAccount() {
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.startGoogleDriveSignIn === "function") {
    notifyUserGdrive("🔐 جاري فتح تسجيل الدخول بحساب Google...");
    window.DaftarNativeBridge.startGoogleDriveSignIn();
    return;
  }
  notifyUserGdrive("ميزة ربط حساب Google المباشر تعمل داخل تطبيق الأندرويد (APK)");
}
window.connectGoogleDriveAccount = connectGoogleDriveAccount;

function disconnectGoogleDriveAccount() {
  try {
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.signOutGoogleDrive === "function") {
      window.DaftarNativeBridge.signOutGoogleDrive();
    }
  } catch (e) {}
  localStorage.removeItem("daftar_gdrive_email");
  if (STATE.settings) STATE.settings.gdrive_token = "";
  const tokEl = document.getElementById("setGdriveToken");
  if (tokEl) tokEl.value = "";
  refreshGdriveEmailUi();
}
window.disconnectGoogleDriveAccount = disconnectGoogleDriveAccount;

function refreshGdriveEmailUi() {
  const lbl = document.getElementById("gdriveEmailLabel");
  if (!lbl) return;
  let email = localStorage.getItem("daftar_gdrive_email") || "";
  try {
    if (!email && window.DaftarNativeBridge && typeof window.DaftarNativeBridge.getGoogleDriveAccountEmail === "function") {
      email = window.DaftarNativeBridge.getGoogleDriveAccountEmail() || "";
      if (email) localStorage.setItem("daftar_gdrive_email", email);
    }
  } catch (e) {}
  lbl.textContent = email ? `✅ ${email}` : "غير مرتبط بعد";
}

window.onNativeGdriveAuth = async function (rawJson) {
  try {
    const data = typeof rawJson === "string" ? JSON.parse(rawJson) : (rawJson || {});
    if (!data.ok || !data.token) {
      window.__GDRIVE_PENDING_BACKUP__ = false;
      if (data.error) notifyUserGdrive(`⚠️ ${data.error}`);
      return;
    }
    if (data.email) localStorage.setItem("daftar_gdrive_email", data.email);
    if (!STATE.settings) STATE.settings = {};
    STATE.settings.gdrive_token = data.token;
    const tokEl = document.getElementById("setGdriveToken");
    if (tokEl) tokEl.value = data.token;
    refreshGdriveEmailUi();

    if (data.interactive) {
      STATE.settings.auto_gdrive_6h = "1";
      const chk = document.getElementById("setAutoGdrive6h");
      if (chk) chk.checked = true;
      try { await api("/api/settings", { method: "POST", body: JSON.stringify({ auto_gdrive_6h: "1" }) }); } catch (e) {}
      notifyUserGdrive(`✅ تم ربط Google Drive (${data.email}) — جاري رفع أول نسخة احتياطية`);
      await runGdriveBackupWithToken(data.token, false);
    } else if (window.__GDRIVE_PENDING_BACKUP__) {
      const isAuto = window.__GDRIVE_PENDING_BACKUP__ === "auto";
      window.__GDRIVE_PENDING_BACKUP__ = false;
      await runGdriveBackupWithToken(data.token, isAuto);
    }
  } catch (e) {
    window.__GDRIVE_PENDING_BACKUP__ = false;
    notifyUserGdrive("تعذر إتمام ربط Google Drive");
  }
};

async function runGdriveBackupWithToken(token, isAuto) {
  if (__gdriveBackupBusy) return;
  const s = STATE.settings || {};
  const folderName = String(s.gdrive_folder || document.getElementById("setGdriveFolder")?.value || "Daftar_Backups").trim() || "Daftar_Backups";
  __gdriveBackupBusy = true;
  try {
    notifyUserGdrive("☁️ جاري رفع النسخة الاحتياطية إلى Google Drive...");
    const payload = getRawDbJsonForGdrive();
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const filename = `daftar_backup_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}.json`;
    const folderId = await ensureGdriveFolder(token, folderName);
    await uploadMultipartToGdrive(token, folderId, filename, payload);

    const nowTs = Date.now();
    const nowStr = formatNowLocalAr();
    localStorage.setItem(GDRIVE_LAST_KEY, String(nowTs));
    localStorage.setItem(GDRIVE_LAST_STR_KEY, nowStr);
    if (STATE.settings) STATE.settings.last_gdrive_auto_at = nowStr;
    try { await api("/api/settings", { method: "POST", body: JSON.stringify({ last_gdrive_auto_at: nowStr }) }); } catch (e) {}
    updateGdriveStatusLabel();
    notifyUserGdrive(`✅ تم رفع النسخة الاحتياطية إلى Google Drive بنجاح (${nowStr})`);
  } catch (e) {
    notifyUserGdrive(`⚠️ ${e.message || "تعذر الرفع إلى Google Drive"}`);
  } finally {
    __gdriveBackupBusy = false;
  }
}

const __origRunGdriveBackup = runGdriveBackup;
runGdriveBackup = async function (isAuto) {
  const s = STATE.settings || {};
  if (isAuto && (s.auto_gdrive_6h || "0") !== "1") return;
  if (!navigator.onLine) {
    if (!isAuto) notifyUserGdrive("🟠 لا يوجد اتصال بالإنترنت حالياً — سيتم الرفع تلقائياً عند توفر النت");
    updateGdriveStatusLabel();
    return;
  }
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.refreshGoogleDriveToken === "function") {
    const email = window.DaftarNativeBridge.getGoogleDriveAccountEmail ? window.DaftarNativeBridge.getGoogleDriveAccountEmail() : "";
    if (email) {
      window.__GDRIVE_PENDING_BACKUP__ = isAuto ? "auto" : "manual";
      window.DaftarNativeBridge.refreshGoogleDriveToken();
      return;
    }
  }
  return __origRunGdriveBackup(isAuto);
};
window.runGdriveBackup = runGdriveBackup;

document.addEventListener("DOMContentLoaded", () => setTimeout(refreshGdriveEmailUi, 1200));


/* ======= v65-PRO: Native WhatsApp Router + Clear Activation Request Helper ======= */
function openWhatsAppSmart(phone, text) {
  let digits = typeof normalizeWaPhone === "function" ? normalizeWaPhone(phone) : String(phone || "").replace(/[^0-9]/g, "");
  if (digits.startsWith("967967")) digits = digits.slice(3);
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.openWhatsApp === "function") {
    window.DaftarNativeBridge.openWhatsApp(digits, String(text || ""));
    return;
  }
  const url = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(String(text || ""))}`
    : `https://wa.me/?text=${encodeURIComponent(String(text || ""))}`;
  window.open(url, "_blank");
}
window.openWhatsAppSmart = openWhatsAppSmart;

// Intercept ALL wa.me / api.whatsapp.com links globally inside Android APK so WhatsApp & Business always open reliably!
document.addEventListener("click", (ev) => {
  const a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
  if (!a) return;
  const href = a.getAttribute("href") || "";
  if (!/(^https?:\/\/(wa\.me|api\.whatsapp\.com)|^whatsapp:\/\/)/i.test(href)) return;
  if (!(window.DaftarNativeBridge && typeof window.DaftarNativeBridge.openWhatsApp === "function")) return;

  ev.preventDefault();
  ev.stopPropagation();
  try {
    const u = new URL(href);
    let phone = "";
    let text = u.searchParams.get("text") || "";
    if (/wa\.me/i.test(u.hostname)) {
      phone = (u.pathname || "").replace(/[^0-9]/g, "");
    } else {
      phone = (u.searchParams.get("phone") || "").replace(/[^0-9]/g, "");
    }
    window.DaftarNativeBridge.openWhatsApp(phone, text);
  } catch (e) {
    window.DaftarNativeBridge.openWhatsApp("", href);
  }
}, true);

function refreshLogoLockDeviceId() {
  const el = document.getElementById("logoLockDeviceId");
  if (!el) return;
  const devId = (STATE.settings && STATE.settings.device_id) || "";
  if (devId) el.textContent = devId;
}

function copyLogoLockDeviceId() {
  const devId = (STATE.settings && STATE.settings.device_id) || document.getElementById("logoLockDeviceId")?.textContent || "";
  if (!devId || devId === "...") { toast("كود الجهاز غير جاهز بعد"); return; }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(devId);
    } else {
      const t = document.createElement("textarea");
      t.value = devId; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
    toast(`✅ تم نسخ كود الجهاز: ${devId}`);
  } catch (e) { toast(`كود الجهاز: ${devId}`); }
}
window.copyLogoLockDeviceId = copyLogoLockDeviceId;

function sendActivationRequestWhatsApp() {
  const msg = buildActivationRequestMessage();
  const target = (STATE.settings && STATE.settings.support_wa) ? String(STATE.settings.support_wa).replace(/\D/g, "") : "967734579637";
  openWhatsAppSmart(target, msg);
}
window.sendActivationRequestWhatsApp = sendActivationRequestWhatsApp;

document.addEventListener("DOMContentLoaded", () => setTimeout(refreshLogoLockDeviceId, 1200));

function buildActivationRequestMessage() {
  const s = STATE.settings || {};
  const shop = s.shop_name || "غير محدد";
  const owner = s.owner_name || "غير محدد";
  const phone = s.owner_phone || s.phone || "غير محدد";
  const devId = s.device_id || "غير معروف";
  return (
    `مرحباً إدارة جلاكسي تك | GALAXY -TEK\n` +
    `أرغب بتفعيل نسخة تطبيق دفتري (PRO) لفتح تخصيص شعار المتجر وكامل المميزات:\n` +
    `• اسم المتجر: ${shop}\n` +
    `• اسم المالك: ${owner}\n` +
    `• رقم الهاتف: ${phone}\n` +
    `• كود الجهاز: ${devId}`
  );
}

function copyActivationRequestText() {
  const msg = buildActivationRequestMessage();
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msg);
    } else {
      const t = document.createElement("textarea");
      t.value = msg; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
    toast("✅ تم نسخ رسالة طلب التفعيل بالكامل");
  } catch (e) { toast("تعذر النسخ التلقائي"); }
}
window.copyActivationRequestText = copyActivationRequestText;


/* ======= v68-PRO: Always-Accessible License Activation Box (During Free Year) ======= */
function openLicenseActivationCard() {
  const card = document.getElementById("licenseCard");
  if (!card) { toast("بطاقة التفعيل غير متوفرة"); return; }
  card.style.display = "block"; if (card.id === "licenseCard" && typeof switchSettingsPage === "function") switchSettingsPage("license");
  try { if (typeof loadLicense === "function") loadLicense(); } catch (e) {}
  try { card.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
  setTimeout(() => {
    const inp = document.getElementById("licKeyInput");
    if (inp) { try { inp.focus(); } catch (e) {} }
  }, 350);
}
window.openLicenseActivationCard = openLicenseActivationCard;


// =========================================================================
// v73-PRO: Clean Customers-First Home (Real Modals — Zero Page Jumping)
// =========================================================================
window.__DASH_PARTIES_CACHE__ = [];

function toggleDashExtraWidgets() {
  const box = document.getElementById("dashExtraWidgets");
  if (!box) return;
  const open = box.style.display === "none";
  box.style.display = open ? "block" : "none";
}

function openDashEditParty(partyId) {
  const p = (window.__DASH_PARTIES_CACHE__ || []).find((x) => Number(x.id) === Number(partyId));
  if (p) {
    openPartyModal(p);
  } else {
    toast("تعذر العثور على بيانات العميل — أعد المحاولة");
  }
}

async function loadDashCustomers() {
  try {
    const res = await api("/api/parties?type=all");
    window.__DASH_PARTIES_CACHE__ = (res && res.parties) || [];
    renderDashCustomers();
  } catch (e) {}
}

function renderDashCustomers() {
  const el = document.getElementById("dashCustomersList");
  if (!el) return;
  const q = ((document.getElementById("dashCustSearch") && document.getElementById("dashCustSearch").value) || "").trim().toLowerCase();
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const cf = window.__DASH_CUST_FILTER__ || "all";
  let list = (window.__DASH_PARTIES_CACHE__ || []).filter((p) => {
    const b = Number(p.balance || 0);
    if (cf === "debit" && !(b > 0)) return false;
    if (cf === "credit" && !(b < 0)) return false;
    if (cf === "zero" && b !== 0) return false;
    if (!q) return true;
    return String(p.name || "").toLowerCase().includes(q) || String(p.phone || "").includes(q);
  });
  // Descending by last modified / created timestamp (most recently updated on top)
  list = list.slice().sort((a, b) => {
    const ta = String(a.updated_at || a.created_at || "");
    const tb = String(b.updated_at || b.created_at || "");
    if (ta !== tb) return tb.localeCompare(ta);
    return Number(b.id || 0) - Number(a.id || 0);
  });
  if (!list.length) {
    el.innerHTML = `<div class="text-muted" style="text-align:center;padding:18px;font-size:13px;">لا يوجد عملاء مطابقون — اضغط «➕ عميل جديد» للإضافة.</div>`;
    return;
  }
  const expanded = !!window.__DASH_CUST_EXPANDED__ || !!q;
  const visible = expanded ? list : list.slice(0, 5);
  const hiddenCount = Math.max(0, list.length - visible.length);
  const cardsHtml = visible.map((p) => {
    const bal = Number(p.balance || 0);
    const balCol = bal > 0 ? "#f87171" : (bal < 0 ? "#34d399" : "var(--muted,#94a3b8)");
    const pid = Number(p.id);
    return `
      <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:9px;padding:7px 9px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <div style="min-width:0;flex:1;">
            <strong style="font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.name)}</strong>
            <div class="text-muted" style="font-size:10.5px;">${esc(p.phone || "بدون هاتف")}</div>
          </div>
          <div style="font-weight:800;font-size:12.5px;color:${balCol};white-space:nowrap;">${fmt(bal)} ${esc(curr)}</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:5px;">
          <button type="button" class="btn btn-success btn-sm" style="padding:5px 3px;font-size:11px;min-height:30px;" onclick="openTxModal('collection', ${pid})">💵 تحصيل</button>
          <button type="button" class="btn btn-primary btn-sm" style="padding:5px 3px;font-size:11px;min-height:30px;" onclick="openInvoiceModal('sale', ${pid})">🧾 فاتورة</button>
          <button type="button" class="btn btn-secondary btn-sm" style="padding:5px 3px;font-size:11px;min-height:30px;" onclick="openStatement(${pid})">📋 كشف</button>
        </div>
      </div>`;
  }).join("");
  const toggleBtn = (!q && list.length > 5)
    ? `<button type="button" class="btn btn-secondary btn-sm" style="width:100%;margin-top:4px;font-weight:800;font-size:12px;" onclick="window.__DASH_CUST_EXPANDED__=!window.__DASH_CUST_EXPANDED__;renderDashCustomers();">${expanded ? "▲ طيّ القائمة (عرض أول 5 عملاء فقط)" : `▼ عرض باقي العملاء (+${hiddenCount})`}</button>`
    : "";
  el.innerHTML = cardsHtml + toggleBtn;
}

function quickCollectNc(distId, remaining) {
  switchNcTab("action");
  const t = document.getElementById("ncActType");
  if (t) { t.value = "payment"; toggleNcActionFields(); }
  const d = document.getElementById("ncActDist");
  if (d) d.value = String(distId || 0);
  const p = document.getElementById("ncActPaid");
  if (p) p.value = String(Math.max(0, Number(remaining || 0)));
  calcNcTotal();
  toast("أدخل/راجع مبلغ التحصيل واضغط حفظ الحركة");
}

function sortDescForPrint(arr) {
  return (arr || []).slice().sort((a, b) => {
    const ta = String(a.created_at || a.updated_at || a.date || "");
    const tb = String(b.created_at || b.updated_at || b.date || "");
    if (ta !== tb) return tb.localeCompare(ta);
    return Number(b.id || 0) - Number(a.id || 0);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(loadDashCustomers, 900);
});


function switchDashPage(page) {
  const pages = ["customers", "overview", "fx", "analytics", "tools"];
  pages.forEach((p) => {
    const el = document.getElementById("dashPage-" + p);
    if (el) el.style.display = (p === page) ? "block" : "none";
  });
  document.querySelectorAll("#dashSubNav button").forEach((b) => {
    const active = b.dataset.dpage === page;
    b.style.background = active ? "rgba(14,165,164,0.22)" : "transparent";
    b.style.borderColor = active ? "var(--primary,#0ea5a4)" : "transparent";
    b.style.color = active ? "var(--primary,#38bdf8)" : "var(--muted,#94a3b8)";
  });
  if (page === "customers" && typeof loadDashCustomers === "function") loadDashCustomers();
  if (page === "fx") { try { if (typeof initFxConverter === "function") initFxConverter(); if (typeof loadFxRates === "function") loadFxRates(); } catch (e) {} }
  if (page === "analytics" || page === "overview") {
    const paint = (d) => {
      if (!d) return;
      try { if (typeof renderChart === "function") renderChart(d.chart || []); } catch (e) {}
      try { if (typeof renderDashboardAnalytics === "function") renderDashboardAnalytics(d); } catch (e) {}
    };
    if (window.__LAST_DASH_DATA__) {
      setTimeout(() => paint(window.__LAST_DASH_DATA__), 30);
    } else {
      api("/api/dashboard").then((d) => { window.__LAST_DASH_DATA__ = d; paint(d); }).catch(() => {});
    }
  }
}
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => switchDashPage("customers"), 100);
});


// =========================================================================
// v75-PRO: Real Filter Buttons (Statement + Dashboard Customers) + Time
// =========================================================================
window.__DASH_CUST_FILTER__ = "all";

function setDashCustFilter(mode, btn) {
  window.__DASH_CUST_FILTER__ = mode || "all";
  document.querySelectorAll("#dashCustFilterBar button").forEach((b) => {
    const active = b.dataset.cfilter === window.__DASH_CUST_FILTER__;
    b.className = "btn btn-sm " + (active ? "btn-primary" : "btn-secondary");
  });
  if (typeof renderDashCustomers === "function") renderDashCustomers();
}

function fmtTxTime(t) {
  const raw = String((t && (t.created_at || t.updated_at || t.date)) || "");
  const m = raw.match(/(\d{2}:\d{2})/);
  return m ? m[1] : "";
}

function buildStmtRowsHtml(rows) {
  if (!rows || !rows.length) {
    return `<tr><td colspan="5" class="empty">لا توجد حركات مطابقة للفلتر</td></tr>`;
  }
  return rows.map((t) => {
    const tm = fmtTxTime(t);
    return `
      <tr style="cursor:pointer;" onclick="safeOpenStatementRow(${t.id}, ${t.invoice_id || 0})">
        <td style="white-space:nowrap;">${esc(formatDaftarDate(t.date))}${tm ? `<br><small class="text-muted" style="font-size:10.5px;">🕒 ${tm}</small>` : ""}</td>
        <td>${esc(TX_LABELS[t.tx_type] || t.tx_type)}${t.description ? `<br><small class="text-muted">${esc(t.description)}</small>` : ""}</td>
        <td class="text-debit">${t.direction === 'debit' ? moneyIn(t.amount, t.currency_symbol) : '-'}</td>
        <td class="text-credit">${t.direction === 'credit' ? moneyIn(t.amount, t.currency_symbol) : '-'}</td>
        <td><strong>${moneyIn(Math.abs(t.running_balance), t.currency_symbol)}</strong> ${t.running_balance > 0 ? 'ع' : (t.running_balance < 0 ? 'ل' : '')}</td>
      </tr>`;
  }).join("");
}

function applyStmtFilters() {
  const f = window.__STMT_FILTER__ || { type: "all", period: "all", q: "" };
  const all = window.__STMT_ROWS__ || [];
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const month = today.slice(0, 7);

  const filtered = all.filter((t) => {
    if (f.type === "debit" && t.direction !== "debit") return false;
    if (f.type === "credit" && t.direction !== "credit") return false;
    if (f.type === "collection" && !["collection", "payment", "receipt"].includes(t.tx_type) && t.direction !== "credit") return false;
    if (f.type === "invoice" && !t.invoice_id && !String(t.tx_type || "").includes("sale") && !String(t.tx_type || "").includes("purchase")) return false;
    const dt = String(t.date || "").slice(0, 10);
    if (f.period === "today" && dt !== today) return false;
    if (f.period === "month" && !dt.startsWith(month)) return false;
    if (f.q) {
      const hay = `${t.description || ""} ${t.notes || ""} ${t.amount || ""} ${TX_LABELS[t.tx_type] || ""}`.toLowerCase();
      if (!hay.includes(f.q)) return false;
    }
    return true;
  });

  const tbody = document.getElementById("stmtRowsTbody");
  if (tbody) {
    const p = window.__STMT_PARTY__;
    const openRow = (p && p.opening_balance > 0 && f.type === "all" && f.period === "all" && !f.q)
      ? `<tr><td>افتتاحي</td><td>رصيد افتتاحي</td><td class="text-debit">${p.opening_type==='debit'?fmt(p.opening_balance):'-'}</td><td class="text-credit">${p.opening_type==='credit'?fmt(p.opening_balance):'-'}</td><td><strong>${fmt(p.opening_balance)}</strong></td></tr>`
      : "";
    tbody.innerHTML = openRow + buildStmtRowsHtml(filtered);
  }
  const cnt = document.getElementById("stmtFilterCount");
  if (cnt) {
    const sumD = filtered.filter((x) => x.direction === "debit").reduce((s, x) => s + Number(x.amount || 0), 0);
    const sumC = filtered.filter((x) => x.direction === "credit").reduce((s, x) => s + Number(x.amount || 0), 0);
    cnt.textContent = `المعروض: ${filtered.length} من ${all.length} حركة | مدين: ${fmt(sumD)} | دائن: ${fmt(sumC)}`;
  }
}

function setStmtFilterType(type, btn) {
  window.__STMT_FILTER__ = window.__STMT_FILTER__ || { type: "all", period: "all", q: "" };
  window.__STMT_FILTER__.type = type;
  document.querySelectorAll("#stmtFilterBar [data-sft]").forEach((b) => {
    b.className = "btn btn-sm " + (b.dataset.sft === type ? "btn-primary" : "btn-secondary");
  });
  applyStmtFilters();
}

function setStmtFilterPeriod(period, btn) {
  window.__STMT_FILTER__ = window.__STMT_FILTER__ || { type: "all", period: "all", q: "" };
  window.__STMT_FILTER__.period = period;
  document.querySelectorAll("#stmtFilterBar [data-sfp]").forEach((b) => {
    b.className = "btn btn-sm " + (b.dataset.sfp === period ? "btn-primary" : "btn-secondary");
  });
  applyStmtFilters();
}

function onStmtSearchInput() {
  window.__STMT_FILTER__ = window.__STMT_FILTER__ || { type: "all", period: "all", q: "" };
  window.__STMT_FILTER__.q = ((document.getElementById("stmtSearchInp") && document.getElementById("stmtSearchInp").value) || "").trim().toLowerCase();
  applyStmtFilters();
}


// =========================================================================
// v76-PRO: Interactive Tutorial + About Galaxy Net Pages
// =========================================================================
function openTutorialModal() {
  document.getElementById("gnInfoModalTitle").textContent = "🎓 دليل الاستخدام السريع — دفتري";
  document.getElementById("gnInfoModalBody").innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;line-height:1.65;">
      <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:11px;padding:10px 12px;">
        <strong style="color:var(--primary,#38bdf8);">1️⃣ التنقل السريع بالأيقونات</strong><br>
        تحت الشريط العلوي ستجد 5 أيقونات: <b>👥 العملاء</b> • <b>📊 المؤشرات</b> • <b>💱 العملات وأسعار الصرف</b> • <b>📈 التحليلات البيانية</b> • <b>🧰 الأدوات السريعة</b>.
      </div>
      <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:11px;padding:10px 12px;">
        <strong style="color:var(--primary,#38bdf8);">2️⃣ إضافة العملاء والتحصيل الفوري</strong><br>
        من الواجهة الرئيسية اضغط <b>➕ عميل جديد</b> (ويمكنك سحب الرقم مباشرة من جهات الاتصال 📇). وعلى كل عميل توجد أزرار فورية: <b>تحصيل</b> | <b>فاتورة</b> | <b>كشف</b>. ولتعديل بيانات العميل ادخل تبويب <b>العملاء</b> بالأسفل.
      </div>
      <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:11px;padding:10px 12px;">
        <strong style="color:var(--primary,#38bdf8);">3️⃣ كشوفات الحساب والفلترة والوقت</strong><br>
        داخل كشف حساب أي عميل يمكنك الفلترة حسب النوع (مدين / دائن / تحصيلات / فواتير) أو الفترة (اليوم / هذا الشهر) مع ظهور <b>التاريخ والوقت الكامل</b> لكل عملية، وطباعة PDF أو الإرسال عبر واتساب.
      </div>
      <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:11px;padding:10px 12px;">
        <strong style="color:var(--primary,#38bdf8);">4️⃣ الورديات وكروت الشبكة</strong><br>
        افتح وردية من زر <b>الوردية</b> بالأعلى لربط التحصيلات باسم المحصّل. ومن القائمة الجانبية يمكنك إدارة <b>كروت الشبكة</b> وتحصيل مبالغ الموزّعين أو الموزّع العام.
      </div>
      <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:11px;padding:10px 12px;">
        <strong style="color:var(--primary,#38bdf8);">5️⃣ النسخ الاحتياطي المشفّر وGoogle Drive</strong><br>
        تُحفظ بياناتك محلياً 100% أوفلاين، مع تشفير قوي <b>AES-256-GCM</b> عند التصدير، ومزامنة تلقائية كل 6 ساعات إلى مجلدك في <b>Google Drive</b> بعد ربط حسابك من القائمة الجانبية.
      </div>
    </div>
  `;
  openModal("gnInfoModal");
}

function openAboutGalaxyModal() {
  const ver = (window.DAFTAR_VERSION && window.DAFTAR_VERSION.version) || "1.76-PRO";
  document.getElementById("gnInfoModalTitle").textContent = "ℹ️ عن دفتري | GALAXY -TEK";
  document.getElementById("gnInfoModalBody").innerHTML = `
    <div style="text-align:center;padding:8px 4px;">
      <img src="./galaxy-logo.jpg" alt="GALAXY -TEK" style="width:76px;height:76px;border-radius:20px;border:2px solid var(--primary,#38bdf8);object-fit:cover;" onerror="this.style.display='none'" />
      <h2 style="margin:10px 0 2px;font-size:19px;">تطبيق دفتري — PRO</h2>
      <div class="text-muted" style="font-size:12.5px;">إصدار ${esc(ver)} • محرك <b>SQLite WAL</b> • أوفلاين 100%</div>
      <p style="font-size:13px;line-height:1.7;margin:12px 0;text-align:right;background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:11px;padding:10px 12px;">
        نظام محاسبي متكامل من تطوير <b>جلاكسي تك | GALAXY -TEK</b> لإدارة الحسابات، العملاء والموردين، الفواتير، الأقساط، كروت الشبكة، الورديات، التقارير البيانية، والنسخ الاحتياطي السحابي المشفّر بأعلى معايير الأمان.
      </p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">
        <a class="btn btn-whatsapp btn-sm" href="https://wa.me/967734579637" target="_blank" style="text-decoration:none;justify-content:center;">💬 واتساب: 734579637</a>
        <a class="btn btn-primary btn-sm" href="tel:783303489" style="text-decoration:none;justify-content:center;">📞 اتصال: 783303489</a>
      </div>
      <div class="text-muted" style="font-size:11.5px;margin-top:10px;">
        تيليجرام: <b>@alnahariabdullah</b><br>
        جميع الحقوق محفوظة © جلاكسي تك — GALAXY -TEK
      </div>
    </div>
  `;
  openModal("gnInfoModal");
}


// =========================================================================
// v77-PRO: 5 Practical Power Features
//   1) Overdue Debt Reminders (WhatsApp)
//   2) Instant FX Converter (24+ currencies + Sanaa/Aden YER)
//   3) Auto-Lock on Background (Biometric / Login Overlay)
//   4) Compressed Offline Receipt Photo Attachments
//   5) One-Tap Owner Daily Close Summary (WhatsApp / Copy / Print)
// =========================================================================

// ---- 1) Overdue Debt Reminders ----
window.__REM_DAYS__ = 0;
async function openDebtRemindersModal(minDays) {
  if (minDays !== undefined) window.__REM_DAYS__ = Number(minDays);
  const days = Number(window.__REM_DAYS__ || 0);
  const res = await api("/api/parties?type=all");
  const all = (res && res.parties) || [];
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const now = Date.now();
  const list = all.filter((p) => {
    if (Number(p.balance || 0) <= 0) return false;
    if (days <= 0) return true;
    const raw = String(p.updated_at || p.created_at || "");
    const t = raw ? Date.parse(raw.replace(" ", "T")) : 0;
    if (!t || Number.isNaN(t)) return true;
    return (now - t) / 86400000 >= days;
  }).sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0));

  document.getElementById("gnInfoModalTitle").textContent = "⏰ تذكير الديون المتأخرة";
  const filterRow = `
    <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px;">
      ${[[0,"الكل"],[7,"+7 أيام"],[30,"+30 يوماً"]].map(([d,lbl]) =>
        `<button type="button" class="btn btn-sm ${days===d?'btn-primary':'btn-secondary'}" onclick="openDebtRemindersModal(${d})">${lbl}</button>`
      ).join("")}
    </div>`;
  const rows = list.length ? list.map((p) => {
    const dt = String(p.updated_at || p.created_at || "").slice(0, 10);
    const msg = `السلام عليكم ${p.name}\nتحية طيبة من ${STATE.settings.shop_name || "جلاكسي تك"}\nنود تذكيركم بلطف بالرصيد المستحق عليكم وقدره: ${fmt(p.balance)} ${curr}${dt ? "\n(تاريخ آخر حركة: " + dt + ")" : ""}\nشاكرين لكم حسن تعاونكم.`;
    const wa = buildWaUrl(p.phone || "", msg);
    return `
      <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:10px;padding:9px 10px;margin-bottom:7px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <div><strong>${esc(p.name)}</strong><div class="text-muted" style="font-size:11px;">${esc(p.phone || "بدون هاتف")}${dt ? " • آخر حركة: " + esc(dt) : ""}</div></div>
          <strong style="color:#f87171;font-size:13.5px;">${fmt(p.balance)} ${esc(curr)}</strong>
        </div>
        <div style="display:flex;gap:6px;margin-top:7px;">
          <a class="btn btn-whatsapp btn-sm" href="${wa}" target="_blank" style="text-decoration:none;flex:1;justify-content:center;">💬 تذكير واتساب</a>
          <button type="button" class="btn btn-success btn-sm" onclick="closeModal('gnInfoModal');openTxModal('collection',${Number(p.id)})">💵 تحصيل</button>
        </div>
      </div>`;
  }).join("") : `<div class="text-muted" style="text-align:center;padding:18px;">لا توجد ديون مطابقة لهذا الفلتر 🎉</div>`;
  document.getElementById("gnInfoModalBody").innerHTML = filterRow + rows;
  openModal("gnInfoModal");
}

// ---- 2) Instant FX Converter ----
const FX_CONV_UNITS = [
  ["USD", "دولار أمريكي ($)", 1],
  ["YER_SANAA", "ريال يمني — صنعاء", 530],
  ["YER_ADEN", "ريال يمني — عدن", 2050],
  ["SAR", "ريال سعودي (ر.س)", 3.75],
  ["AED", "درهم إماراتي (د.إ)", 3.6725],
  ["KWD", "دينار كويتي (د.ك)", 0.307],
  ["QAR", "ريال قطري (ر.ق)", 3.64],
  ["BHD", "دينار بحريني (د.ب)", 0.376],
  ["OMR", "ريال عماني (ر.ع)", 0.3845],
  ["EGP", "جنيه مصري (ج.م)", 49.5],
  ["JOD", "دينار أردني (د.أ)", 0.709],
  ["IQD", "دينار عراقي (د.ع)", 1310],
  ["EUR", "يورو أوروبي (€)", 0.92],
  ["GBP", "جنيه إسترليني (£)", 0.79],
  ["CHF", "فرنك سويسري (CHF)", 0.88],
  ["TRY", "ليرة تركية (₺)", 35.0],
  ["MAD", "درهم مغربي (د.م)", 10.0],
  ["TND", "دينار تونسي (د.ت)", 3.12],
  ["DZD", "دينار جزائري (د.ج)", 133.5],
  ["CNY", "يوان صيني (¥)", 7.25],
];

function initFxConverter() {
  const fromEl = document.getElementById("fxConvFrom");
  const toEl = document.getElementById("fxConvTo");
  if (!fromEl || !toEl || fromEl.options.length > 0) return;
  const opts = FX_CONV_UNITS.map(([c, lbl]) => `<option value="${c}">${lbl}</option>`).join("");
  fromEl.innerHTML = opts;
  toEl.innerHTML = opts;
  fromEl.value = "USD";
  toEl.value = "YER_SANAA";
  calcFxConvert();
}

function calcFxConvert() {
  const amt = Number(document.getElementById("fxConvAmt")?.value || 0);
  const fCode = document.getElementById("fxConvFrom")?.value || "USD";
  const tCode = document.getElementById("fxConvTo")?.value || "YER_SANAA";
  const out = document.getElementById("fxConvResult");
  if (!out) return;
  const fRate = (FX_CONV_UNITS.find((x) => x[0] === fCode) || [0,0,1])[2];
  const tRate = (FX_CONV_UNITS.find((x) => x[0] === tCode) || [0,0,1])[2];
  const res = (amt / fRate) * tRate;
  const lbl = (FX_CONV_UNITS.find((x) => x[0] === tCode) || [tCode, tCode])[1];
  out.textContent = `${res.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${lbl.split("(")[0].trim()}`;
}

function swapFxConv() {
  const f = document.getElementById("fxConvFrom");
  const t = document.getElementById("fxConvTo");
  if (!f || !t) return;
  const tmp = f.value; f.value = t.value; t.value = tmp;
  calcFxConvert();
}

function copyFxConvResult() {
  const txt = document.getElementById("fxConvResult")?.textContent || "";
  if (navigator.clipboard && txt) navigator.clipboard.writeText(txt).catch(() => {});
  toast("تم نسخ النتيجة: " + txt);
}

// ---- 3) Auto-Lock on Background ----
window.__ELWA_BG_AT__ = 0;
function getAutoLockMin() { return Number(localStorage.getItem("daftar_autolock_min") || 0); }
function setAutoLockMin(m) {
  localStorage.setItem("daftar_autolock_min", String(Number(m) || 0));
  toast(Number(m) > 0 ? `تم تفعيل القفل التلقائي بعد ${m} دقيقة` : "تم إيقاف القفل التلقائي");
  openAutoLockModal();
}
function openAutoLockModal() {
  const cur = getAutoLockMin();
  document.getElementById("gnInfoModalTitle").textContent = "🔒 القفل التلقائي للتطبيق";
  document.getElementById("gnInfoModalBody").innerHTML = `
    <div style="font-size:13px;line-height:1.6;margin-bottom:10px;">
      يقفل التطبيق تلقائياً عند العودة إليه من الخلفية لحماية بيانات العملاء والأرصدة.
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      ${[[0,"معطّل"],[1,"بعد دقيقة واحدة"],[5,"بعد 5 دقائق"],[15,"بعد 15 دقيقة"]].map(([m,lbl]) =>
        `<button type="button" class="btn btn-sm ${cur===m?'btn-primary':'btn-secondary'}" onclick="setAutoLockMin(${m})">${lbl}</button>`
      ).join("")}
    </div>
  `;
  openModal("gnInfoModal");
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    window.__ELWA_BG_AT__ = Date.now();
  } else {
    const mins = getAutoLockMin();
    if (mins > 0 && window.__ELWA_BG_AT__ && (Date.now() - window.__ELWA_BG_AT__) >= mins * 60000) {
      window.__ELWA_BG_AT__ = 0;
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.promptDeviceCredential === "function") {
        window.DaftarNativeBridge.promptDeviceCredential("قفل دفتري", "تحقق لفتح التطبيق ومتابعة العمل");
      } else if (typeof openSwitchUserLogin === "function") {
        openSwitchUserLogin();
      }
    }
  }
});

// ---- 4) Compressed Offline Receipt Attachments ----
const RECEIPTS_KEY = "daftar_receipts_v1";
function loadReceipts() {
  try { return JSON.parse(localStorage.getItem(RECEIPTS_KEY) || "[]"); } catch (e) { return []; }
}
function saveReceipts(arr) {
  try { localStorage.setItem(RECEIPTS_KEY, JSON.stringify(arr)); return true; } catch (e) { toast("الذاكرة ممتلئة — احذف بعض الصور القديمة"); return false; }
}
function openReceiptsGalleryModal() {
  const list = loadReceipts();
  document.getElementById("gnInfoModalTitle").textContent = "📎 صور السندات والحوالات";
  document.getElementById("gnInfoModalBody").innerHTML = `
    <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:10px;padding:10px;margin-bottom:10px;">
      <input id="recTitleInp" class="form-control" placeholder="وصف السند (مثال: حوالة كاش — أحمد)" style="margin-bottom:6px;" />
      <input id="recFileInp" type="file" accept="image/*" capture="environment" class="form-control" onchange="handleAttachReceiptFile(this)" />
      <small class="text-muted">تُضغط الصور تلقائياً لتبقى خفيفة ومخزنة 100% أوفلاين على جهازك.</small>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      ${list.length ? list.map((r, idx) => `
        <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:10px;padding:6px;">
          <img src="${r.img}" alt="سند" style="width:100%;height:110px;object-fit:cover;border-radius:7px;" />
          <div style="font-size:11.5px;font-weight:700;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.title || "سند")}</div>
          <div class="text-muted" style="font-size:10px;">${esc(r.at || "")}</div>
          <button type="button" class="btn btn-danger btn-sm" style="width:100%;margin-top:4px;padding:4px;font-size:11px;" onclick="deleteReceipt(${idx})">حذف</button>
        </div>`).join("") : `<div class="text-muted" style="grid-column:1/-1;text-align:center;padding:16px;">لا توجد صور سندات محفوظة بعد.</div>`}
    </div>
  `;
  openModal("gnInfoModal");
}
function handleAttachReceiptFile(inp) {
  const file = inp && inp.files && inp.files[0];
  if (!file) return;
  const title = (document.getElementById("recTitleInp")?.value || "").trim() || file.name.slice(0, 30);
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxW = 800;
      const scale = Math.min(1, maxW / img.width);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL("image/jpeg", 0.65);
      const list = loadReceipts();
      list.unshift({ title, img: dataUrl, at: new Date().toISOString().replace("T", " ").slice(0, 16) });
      if (saveReceipts(list)) { toast("✅ تم حفظ صورة السند مضغوطة أوفلاين"); openReceiptsGalleryModal(); }
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
function deleteReceipt(idx) {
  const list = loadReceipts();
  list.splice(idx, 1);
  saveReceipts(list);
  openReceiptsGalleryModal();
}

// ---- 5) Owner Daily Close Summary ----
async function openDailyCloseSummaryModal() {
  const d = await api("/api/dashboard");
  const s = (d && d.stats) || {};
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const nowStr = new Date().toISOString().replace("T", " ").slice(0, 16);
  const net = Number(s.today_collections || 0) - Number(s.today_payments || 0);
  const txt =
    `📊 ملخص الإقفال اليومي — ${STATE.settings.shop_name || "دفتري"}\n` +
    `🕒 الوقت: ${nowStr}\n` +
    `━━━━━━━━━━━━━━\n` +
    `• مبيعات اليوم: ${fmt(s.today_sales || 0)} ${curr}\n` +
    `• مشتريات اليوم: ${fmt(s.today_purchases || 0)} ${curr}\n` +
    `• تحصيلات اليوم: ${fmt(s.today_collections || 0)} ${curr}\n` +
    `• مدفوعات اليوم: ${fmt(s.today_payments || 0)} ${curr}\n` +
    `• صافي حركة الصندوق اليوم: ${fmt(net)} ${curr}\n` +
    `━━━━━━━━━━━━━━\n` +
    `• إجمالي لنا عند العملاء: ${fmt(s.total_receivable || 0)} ${curr}\n` +
    `• إجمالي علينا للموردين: ${fmt(s.total_payable || 0)} ${curr}`;
  const wa = buildWaUrl("", txt);
  window.__DAILY_CLOSE_TXT__ = txt;
  document.getElementById("gnInfoModalTitle").textContent = "🧾 ملخص الإقفال اليومي للمالك";
  document.getElementById("gnInfoModalBody").innerHTML = `
    <pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;line-height:1.7;background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:10px;padding:12px;">${esc(txt)}</pre>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">
      <a class="btn btn-whatsapp btn-sm" href="${wa}" target="_blank" style="text-decoration:none;justify-content:center;">💬 إرسال واتساب</a>
      <button type="button" class="btn btn-primary btn-sm" onclick="navigator.clipboard&&navigator.clipboard.writeText(window.__DAILY_CLOSE_TXT__);toast('تم نسخ الملخص')">📋 نسخ الملخص</button>
    </div>
  `;
  openModal("gnInfoModal");
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(initFxConverter, 400);
});


// =========================================================================
// v79-PRO: Settings 6 Isolated Sub-Pages Navigation
// =========================================================================
function switchSettingsPage(page) {
  const pages = ["shop", "backup", "currencies", "security", "license", "about"];
  pages.forEach((p) => {
    const el = document.getElementById("setPage-" + p);
    if (el) el.style.display = (p === page) ? "block" : "none";
  });
  document.querySelectorAll("#settingsSubNav button").forEach((b) => {
    const active = b.dataset.spage === page;
    b.style.background = active ? "rgba(14,165,164,0.22)" : "transparent";
    b.style.borderColor = active ? "var(--primary,#0ea5a4)" : "transparent";
    b.style.color = active ? "var(--primary,#38bdf8)" : "var(--muted,#94a3b8)";
  });
  const sc = document.getElementById("view-settings");
  if (sc && sc.scrollTop) sc.scrollTop = 0;
  try { window.scrollTo(0, 0); } catch (e) {}
}
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => switchSettingsPage("shop"), 120);
});


// =========================================================================
// v80-PRO: Smart Alerts Center + Live Camera Barcode Scanner + Fast Collect
// =========================================================================

// ---- 1) Smart Offline Alerts Center ----
async function computeSmartAlerts() {
  const alerts = [];
  const now = new Date();
  const todayStr = todayISO();
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";

  // 1a. Low stock products
  try {
    const lowRes = await api("/api/products/low-stock");
    const lowList = Array.isArray(lowRes) ? lowRes : (lowRes && (lowRes.items || lowRes.products)) || [];
    if (lowList.length > 0) {
      alerts.push({
        type: "warning",
        icon: "📦",
        title: `نقص مخزون (${lowList.length} صنف)`,
        detail: lowList.slice(0, 3).map((p) => `${p.name || "صنف"} (${p.qty ?? p.stock ?? 0})`).join("، "),
        actionLabel: "عرض النواقص",
        action: "closeModal('gnInfoModal');openLowStockModal()",
      });
    }
  } catch (e) {}

  // 1b. Due / overdue installments
  try {
    const instRes = await api("/api/installments");
    const instList = Array.isArray(instRes) ? instRes : (instRes && (instRes.items || instRes.installments)) || [];
    const dueCount = instList.filter((it) => {
      const st = String(it.status || "").toLowerCase();
      if (st === "paid" || st === "completed" || Number(it.remaining || 0) <= 0) return false;
      const dStr = String(it.due_date || it.date || "").slice(0, 10);
      return dStr && dStr <= todayStr;
    }).length;
    if (dueCount > 0) {
      alerts.push({
        type: "danger",
        icon: "📅",
        title: `أقساط مستحقة أو متأخرة (${dueCount})`,
        detail: "يوجد أقساط حل موعد سدادها اليوم أو قبله.",
        actionLabel: "فتح الأقساط",
        action: "closeModal('gnInfoModal');openInstallmentsModal()",
      });
    }
  } catch (e) {}

  // 1c. Overdue debtors (+30d / +7d)
  try {
    const partiesRes = await api("/api/parties");
    const plist = Array.isArray(partiesRes) ? partiesRes : (partiesRes && (partiesRes.items || partiesRes.parties)) || [];
    let over30 = 0;
    let over7 = 0;
    let over30Sum = 0;
    plist.forEach((p) => {
      const b = Number(p.balance || 0);
      if (b <= 0) return;
      const ref = p.updated_at || p.last_tx_date || p.created_at || "";
      const dt = ref ? new Date(String(ref).replace(" ", "T")) : null;
      if (!dt || isNaN(dt.getTime())) return;
      const days = Math.floor((now - dt) / 86400000);
      if (days >= 30) { over30++; over30Sum += b; }
      else if (days >= 7) { over7++; }
    });
    if (over30 > 0) {
      alerts.push({
        type: "danger",
        icon: "⚠️",
        title: `مديونيات متأخرة +30 يوم (${over30} عميل)`,
        detail: `إجمالي المبالغ المتأخرة: ${fmt(over30Sum)} ${curr}`,
        actionLabel: "تذكير واتساب",
        action: "closeModal('gnInfoModal');openDebtRemindersModal()",
      });
    } else if (over7 > 0) {
      alerts.push({
        type: "warning",
        icon: "⏰",
        title: `مديونيات تجاوزت 7 أيام (${over7} عميل)`,
        detail: "يفضّل إرسال تذكير لطيف لتسريع التحصيل.",
        actionLabel: "تذكير واتساب",
        action: "closeModal('gnInfoModal');openDebtRemindersModal()",
      });
    }
  } catch (e) {}

  // 1d. Backup age > 24h warning
  try {
    const bkRes = await api("/api/backups");
    const bks = Array.isArray(bkRes) ? bkRes : (bkRes && (bkRes.items || bkRes.backups)) || [];
    let latestMs = 0;
    bks.forEach((b) => {
      const t = b.created_at || b.date || b.time || "";
      const ms = t ? new Date(String(t).replace(" ", "T")).getTime() : 0;
      if (ms > latestMs) latestMs = ms;
    });
    const lsMs = Number(localStorage.getItem("daftar_last_backup_ms") || 0);
    if (lsMs > latestMs) latestMs = lsMs;
    if (!latestMs || (Date.now() - latestMs) > 86400000) {
      const hrs = latestMs ? Math.floor((Date.now() - latestMs) / 3600000) : null;
      alerts.push({
        type: "info",
        icon: "💾",
        title: "تنبيه النسخ الاحتياطي",
        detail: hrs !== null ? `مضى أكثر من ${hrs} ساعة منذ آخر نسخة احتياطية.` : "لا توجد نسخة احتياطية حديثة مسجّلة.",
        actionLabel: "نسخ الآن",
        action: "closeModal('gnInfoModal');switchView('settings');setTimeout(()=>switchSettingsPage('backup'),80)",
      });
    }
  } catch (e) {}

  return alerts;
}

async function refreshSmartAlertsBadge() {
  try {
    const alerts = await computeSmartAlerts();
    const badge = document.getElementById("gnAlertsBadge");
    const toolsCnt = document.getElementById("toolsAlertsCount");
    if (badge) {
      if (alerts.length > 0) {
        badge.textContent = alerts.length > 9 ? "9+" : String(alerts.length);
        badge.style.display = "inline-block";
      } else {
        badge.style.display = "none";
      }
    }
    if (toolsCnt) {
      toolsCnt.textContent = alerts.length > 0 ? `(${alerts.length})` : "";
    }
    return alerts;
  } catch (e) {
    return [];
  }
}

async function openSmartAlertsCenter() {
  const alerts = await refreshSmartAlertsBadge();
  const titleEl = document.getElementById("gnInfoModalTitle");
  const bodyEl = document.getElementById("gnInfoModalBody");
  if (!titleEl || !bodyEl) return;
  titleEl.textContent = `🔔 مركز التنبيهات الذكية (${alerts.length})`;
  if (!alerts.length) {
    bodyEl.innerHTML = `
      <div style="text-align:center;padding:24px 12px;">
        <div style="font-size:38px;margin-bottom:8px;">✅</div>
        <div style="font-weight:800;font-size:15px;">كل شيء على ما يرام!</div>
        <div class="text-muted" style="font-size:12.5px;margin-top:6px;">لا توجد تنبيهات مخزون أو أقساط أو مديونيات حرجة حالياً.</div>
      </div>`;
  } else {
    bodyEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:9px;">
        ${alerts.map((a) => {
          const border = a.type === "danger" ? "#ef4444" : (a.type === "warning" ? "#f59e0b" : "#38bdf8");
          const bg = a.type === "danger" ? "rgba(239,68,68,0.10)" : (a.type === "warning" ? "rgba(245,158,11,0.10)" : "rgba(56,189,248,0.10)");
          return `
            <div style="background:${bg};border:1px solid ${border};border-radius:12px;padding:11px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="min-width:0;flex:1;">
                <div style="font-weight:800;font-size:13.5px;">${a.icon} ${esc(a.title)}</div>
                <div class="text-muted" style="font-size:12px;margin-top:3px;">${esc(a.detail)}</div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" onclick="${a.action}">${esc(a.actionLabel)}</button>
            </div>`;
        }).join("")}
      </div>`;
  }
  openModal("gnInfoModal");
}

// ---- 2) Live Camera Barcode Scanner (POS & Invoice Builder) ----
window.__LIVE_BC_TARGET__ = "pos";
window.__LIVE_BC_STREAM__ = null;
window.__LIVE_BC_TIMER__ = null;

function stopLiveBarcodeStream() {
  if (window.__LIVE_BC_TIMER__) {
    clearInterval(window.__LIVE_BC_TIMER__);
    window.__LIVE_BC_TIMER__ = null;
  }
  if (window.__LIVE_BC_STREAM__) {
    try { window.__LIVE_BC_STREAM__.getTracks().forEach((t) => t.stop()); } catch (e) {}
    window.__LIVE_BC_STREAM__ = null;
  }
  const v = document.getElementById("liveBarcodeVideo");
  if (v) v.srcObject = null;
}

function closeLiveBarcodeScanner() {
  stopLiveBarcodeStream();
  closeModal("liveBarcodeModal");
}

function applyScannedBarcode(rawCode) {
  const code = String(rawCode || "").trim();
  if (!code) return;
  try { if (typeof playPosBeep === "function") playPosBeep(true); } catch (e) {}
  try { if (navigator.vibrate) navigator.vibrate(70); } catch (e) {}

  if (window.__LIVE_BC_TARGET__ === "invoice") {
    const products = (STATE && STATE.products) || [];
    const match = products.find((p) => String(p.barcode || "").trim() === code || String(p.name || "").trim() === code);
    if (!match) {
      toast(`لم يتم العثور على صنف بالباركود: ${code}`);
      return;
    }
    const container = document.getElementById("invItemsContainer");
    if (!container) return;
    // Check if already added — increment qty
    const rows = Array.from(container.querySelectorAll(".inv-item-row"));
    let updated = false;
    for (const r of rows) {
      const nInp = r.querySelector(".item-name");
      if (nInp && nInp.value.trim() === match.name) {
        const qInp = r.querySelector(".item-qty");
        qInp.value = String((Number(qInp.value || 0) || 0) + 1);
        updated = true;
        break;
      }
    }
    if (!updated) {
      // Reuse empty last row if present, else addInvRow
      let targetRow = rows.find((r) => {
        const ni = r.querySelector(".item-name");
        return ni && !ni.value.trim();
      });
      if (!targetRow) {
        if (typeof addInvRow === "function") addInvRow();
        const all = container.querySelectorAll(".inv-item-row");
        targetRow = all[all.length - 1];
      }
      if (targetRow) {
        const nameEl = targetRow.querySelector(".item-name");
        if (nameEl) {
          nameEl.value = match.name;
          if (typeof onInvProductPick === "function") onInvProductPick(nameEl);
        }
      }
    }
    if (typeof recalcInvoice === "function") recalcInvoice();
    toast(`✅ تمت إضافة الصنف: ${match.name}`);
    closeLiveBarcodeScanner();
    return;
  }

  // Default: POS mode
  const input = document.getElementById("posSearchInput");
  if (input) input.value = code;
  if (typeof renderPosGrid === "function") renderPosGrid();
  const list = (window.POS_PRODUCTS || (STATE && STATE.products) || []);
  const match = list.find((p) => String(p.barcode || "").trim() === code);
  if (match && typeof posAddToCart === "function") {
    posAddToCart(match.id);
    toast(`✅ تمت إضافة الصنف بالباركود: ${match.name}`);
  } else {
    toast(`تم مسح الباركود: ${code}`);
  }
  closeLiveBarcodeScanner();
}

function submitManualBarcode() {
  const inp = document.getElementById("manualBarcodeInput");
  if (!inp) return;
  const val = inp.value.trim();
  if (!val) { toast("أدخل رقم الباركود أولاً"); return; }
  inp.value = "";
  applyScannedBarcode(val);
}

function triggerBarcodePhotoFallback() {
  closeLiveBarcodeScanner();
  const el = document.getElementById("posBarcodeFileInput");
  if (el) el.click();
}

async function openLiveBarcodeScanner(targetMode) {
  window.__LIVE_BC_TARGET__ = targetMode === "invoice" ? "invoice" : "pos";
  const titleEl = document.getElementById("liveBarcodeTitle");
  const statusEl = document.getElementById("liveBarcodeStatus");
  if (titleEl) titleEl.textContent = window.__LIVE_BC_TARGET__ === "invoice" ? "📷 مسح باركود لإضافة صنف للفاتورة" : "📷 مسح باركود لنقطة البيع (POS)";
  if (statusEl) statusEl.textContent = "جاري تشغيل الكاميرا...";
  openModal("liveBarcodeModal");
  try {
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.requestCameraPermission === "function") {
      window.DaftarNativeBridge.requestCameraPermission();
    }
  } catch (e) {}

  stopLiveBarcodeStream();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (statusEl) statusEl.textContent = "الكاميرا المباشرة غير مدعومة هنا — اكتب الباركود أو استخدم زر الصورة بالأسفل.";
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    window.__LIVE_BC_STREAM__ = stream;
    const video = document.getElementById("liveBarcodeVideo");
    if (video) {
      video.srcObject = stream;
      await video.play();
    }
    if (!("BarcodeDetector" in window)) {
      if (statusEl) statusEl.textContent = "المتصفح لا يدعم القراءة التلقائية للباركود — أدخل الرقم يدوياً بالأسفل.";
      return;
    }
    if (statusEl) statusEl.textContent = "وجّه الإطار الأخضر نحو الباركود...";
    const detector = new BarcodeDetector();
    let busy = false;
    window.__LIVE_BC_TIMER__ = setInterval(async () => {
      if (busy || !video || video.readyState < 2) return;
      busy = true;
      try {
        const codes = await detector.detect(video);
        if (codes && codes.length && codes[0].rawValue) {
          applyScannedBarcode(codes[0].rawValue);
        }
      } catch (e) {}
      busy = false;
    }, 350);
  } catch (err) {
    if (statusEl) statusEl.textContent = "تعذر فتح الكاميرا — تأكد من منح الإذن أو استخدم الإدخال اليدوي بالأسفل.";
  }
}

// Upgrade POS barcode button to open live scanner cleanly
window.openPosBarcodeScanner = function() {
  openLiveBarcodeScanner("pos");
};

// ---- 3) Field Collector Fast Mode ----
window.__FC_PARTIES__ = [];
window.__FC_LAST_RECEIPT__ = "";

async function openFastCollectModal() {
  try {
    const res = await api("/api/parties");
    const list = Array.isArray(res) ? res : (res && (res.items || res.parties)) || [];
    window.__FC_PARTIES__ = list.slice().sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0));
  } catch (e) {
    window.__FC_PARTIES__ = (STATE && STATE.parties) ? STATE.parties.slice() : [];
  }
  const s = document.getElementById("fcSearch");
  if (s) s.value = "";
  const d = document.getElementById("fcDate");
  if (d) d.value = todayISO();
  const a = document.getElementById("fcAmount");
  if (a) a.value = "";
  const n = document.getElementById("fcNote");
  if (n) n.value = "";
  document.getElementById("fcFormView").style.display = "flex";
  document.getElementById("fcReceiptView").style.display = "none";
  renderFastCollectPartyOptions();
  openModal("fastCollectModal");
}

function renderFastCollectPartyOptions() {
  const sel = document.getElementById("fcPartySelect");
  if (!sel) return;
  const q = ((document.getElementById("fcSearch") && document.getElementById("fcSearch").value) || "").trim().toLowerCase();
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const filtered = (window.__FC_PARTIES__ || []).filter((p) => {
    if (!q) return true;
    return String(p.name || "").toLowerCase().includes(q) || String(p.phone || "").toLowerCase().includes(q);
  });
  sel.innerHTML = filtered.length
    ? filtered.map((p) => `<option value="${p.id}">${esc(p.name || "")} — رصيد: ${fmt(p.balance || 0)} ${curr}</option>`).join("")
    : `<option value="">لا توجد نتائج مطابقة</option>`;
  onFastCollectPartyChange();
}

function onFastCollectPartyChange() {
  const sel = document.getElementById("fcPartySelect");
  const valEl = document.getElementById("fcBalanceVal");
  if (!sel || !valEl) return;
  const pid = Number(sel.value || 0);
  const p = (window.__FC_PARTIES__ || []).find((x) => Number(x.id) === pid);
  const bal = p ? Number(p.balance || 0) : 0;
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  valEl.textContent = `${fmt(bal)} ${curr}`;
  valEl.style.color = bal > 0 ? "#ef4444" : (bal < 0 ? "#10b981" : "#94a3b8");
}

function setFastCollectPct(pct) {
  const sel = document.getElementById("fcPartySelect");
  const amtEl = document.getElementById("fcAmount");
  if (!sel || !amtEl) return;
  const pid = Number(sel.value || 0);
  const p = (window.__FC_PARTIES__ || []).find((x) => Number(x.id) === pid);
  const bal = p ? Number(p.balance || 0) : 0;
  if (bal <= 0) { toast("لا يوجد رصيد مستحق على هذا العميل"); return; }
  amtEl.value = String(Math.round(bal * pct * 100) / 100);
}

async function saveFastCollect() {
  const pid = Number(document.getElementById("fcPartySelect").value || 0);
  const amt = Number(document.getElementById("fcAmount").value || 0);
  const method = document.getElementById("fcMethod").value || "cash";
  const dateStr = document.getElementById("fcDate").value || todayISO();
  const note = (document.getElementById("fcNote").value || "").trim() || "تحصيل ميداني سريع";
  if (!pid) { toast("اختر العميل أولاً"); return; }
  if (!(amt > 0)) { toast("أدخل مبلغاً صحيحاً أكبر من صفر"); return; }

  const p = (window.__FC_PARTIES__ || []).find((x) => Number(x.id) === pid) || { name: "عميل", phone: "", balance: 0 };
  const oldBal = Number(p.balance || 0);
  const btn = document.getElementById("fcSaveBtn");
  if (btn) btn.disabled = true;
  try {
    await api("/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        tx_type: "collection",
        party_id: pid,
        amount: amt,
        date: dateStr,
        currency_id: 1,
        payment_method: method,
        description: note,
      }),
    });
    const newBal = oldBal - amt;
    p.balance = newBal;
    const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
    const mNames = { cash: "نقداً", transfer: "حوالة / كريمي", bank: "بنك", wallet: "محفظة / جيب" };
    const shop = (STATE && STATE.settings && STATE.settings.shop_name) || "دفتري";
    const txt =
      `🧾 سند قبض / تحصيل — ${shop}\n` +
      `━━━━━━━━━━━━━━\n` +
      `• العميل: ${p.name}\n` +
      `• المبلغ المستلم: ${fmt(amt)} ${curr}\n` +
      `• طريقة الدفع: ${mNames[method] || method}\n` +
      `• التاريخ: ${dateStr}\n` +
      `• البيان: ${note}\n` +
      `━━━━━━━━━━━━━━\n` +
      `• الرصيد السابق: ${fmt(oldBal)} ${curr}\n` +
      `• الرصيد المتبقي: ${fmt(newBal)} ${curr}\n` +
      `شكراً لتعاملكم معنا.`;
    window.__FC_LAST_RECEIPT__ = txt;
    document.getElementById("fcReceiptText").textContent = txt;
    const waEl = document.getElementById("fcWaLink");
    if (waEl) waEl.href = buildWaUrl(p.phone || "", txt);
    document.getElementById("fcFormView").style.display = "none";
    document.getElementById("fcReceiptView").style.display = "flex";
    toast("✅ تم حفظ التحصيل بنجاح");
    try { if (typeof loadDashboard === "function") loadDashboard(); } catch (e) {}
    try { refreshSmartAlertsBadge(); } catch (e) {}
  } catch (e) {
    toast("تعذر حفظ السند — حاول مرة أخرى");
  } finally {
    if (btn) btn.disabled = false;
  }
}

function copyFastCollectReceipt() {
  if (navigator.clipboard && window.__FC_LAST_RECEIPT__) {
    navigator.clipboard.writeText(window.__FC_LAST_RECEIPT__);
    toast("تم نسخ الإيصال");
  }
}

function resetFastCollectForm() {
  document.getElementById("fcAmount").value = "";
  document.getElementById("fcNote").value = "";
  document.getElementById("fcFormView").style.display = "flex";
  document.getElementById("fcReceiptView").style.display = "none";
  renderFastCollectPartyOptions();
}

// Refresh smart alerts badge on startup
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(refreshSmartAlertsBadge, 1200);
});


// =========================================================================
// v82-PRO: Base64 PDF Logo + Paper Mode (A4/58mm/80mm) + Collector Lock + Monthly Close
// =========================================================================
window.__DAFTAR_LOGO_DATA_URI__ = window.__BITHRA_LOGO_B64__ || "./bithra-logo.png";

// ---- 1) Print Paper Format Selector (A4 / 80mm / 58mm) ----
function getPrintPaperMode() {
  return localStorage.getItem("daftar_print_paper_mode") || "a4";
}
function applyPrintPaperMode(mode) {
  const m = ["a4", "80mm", "58mm"].includes(mode) ? mode : "a4";
  localStorage.setItem("daftar_print_paper_mode", m);
  let st = document.getElementById("daftarPaperStyle");
  if (!st) {
    st = document.createElement("style");
    st.id = "daftarPaperStyle";
    document.head.appendChild(st);
  }
  if (m === "58mm") {
    st.textContent = "@media print { @page { size: 58mm auto; margin: 2mm; } body { width: 54mm !important; font-size: 10px !important; } .doc-header-logo { width: 32px !important; height: 32px !important; } }";
  } else if (m === "80mm") {
    st.textContent = "@media print { @page { size: 80mm auto; margin: 3mm; } body { width: 74mm !important; font-size: 11px !important; } .doc-header-logo { width: 40px !important; height: 40px !important; } }";
  } else {
    st.textContent = "@media print { @page { size: A4 portrait; margin: 10mm; } }";
  }
}
function openPrintPaperModal() {
  const cur = getPrintPaperMode();
  const titleEl = document.getElementById("gnInfoModalTitle");
  const bodyEl = document.getElementById("gnInfoModalBody");
  if (!titleEl || !bodyEl) return;
  titleEl.textContent = "🖨️ إعداد مقاس الطباعة والـ PDF";
  bodyEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:9px;">
      <div class="text-muted" style="font-size:12.5px;">اختر مقاس الورق الافتراضي للفواتير والسندات عند الطباعة أو الحفظ كـ PDF (الشعار مدمج الآن بصيغة Base64 لضمان ظهوره دائماً):</div>
      <button type="button" class="btn ${cur==='a4'?'btn-primary':'btn-secondary'}" onclick="applyPrintPaperMode('a4');toast('تم اختيار مقاس A4 الرسمي');openPrintPaperModal()">📄 صفحة A4 رسمية</button>
      <button type="button" class="btn ${cur==='80mm'?'btn-primary':'btn-secondary'}" onclick="applyPrintPaperMode('80mm');toast('تم اختيار طابعة حرارية 80mm');openPrintPaperModal()">🧾 طابعة حرارية 80mm</button>
      <button type="button" class="btn ${cur==='58mm'?'btn-primary':'btn-secondary'}" onclick="applyPrintPaperMode('58mm');toast('تم اختيار طابعة حرارية 58mm');openPrintPaperModal()">🧾 طابعة حرارية صغيرة 58mm</button>
    </div>`;
  openModal("gnInfoModal");
}
window.openPrintPaperModal = openPrintPaperModal;
window.applyPrintPaperMode = applyPrintPaperMode;

// ---- 2) Field Collector Locked Mode ----
function checkCollectorAutoLock() {
  try {
    const u = (window.STATE && STATE.activeUser) || null;
    if (u && String(u.role || "").toLowerCase() === "collector") {
      setTimeout(() => {
        if (typeof openFastCollectModal === "function") openFastCollectModal();
      }, 350);
    }
  } catch (e) {}
}

// ---- 3) Monthly Closing & Month-to-Month Comparison ----
function loadMonthlySnapshots() {
  try { return JSON.parse(localStorage.getItem("daftar_monthly_snapshots_v1") || "[]"); } catch (e) { return []; }
}
function saveMonthlySnapshots(arr) {
  try { localStorage.setItem("daftar_monthly_snapshots_v1", JSON.stringify((arr || []).slice(0, 24))); } catch (e) {}
}
function getMonthKeyOffset(offsetMonths) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offsetMonths);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
async function computeMonthStats(ym) {
  let sales = 0, purchases = 0, collections = 0, payments = 0, expenses = 0;
  try {
    const ir = await api("/api/invoices");
    ((ir && ir.invoices) || []).forEach((i) => {
      if (String(i.date || i.created_at || "").slice(0, 7) !== ym) return;
      const tot = Number(i.total || 0);
      if (i.type === "sale") sales += tot;
      else if (i.type === "purchase") purchases += tot;
    });
  } catch (e) {}
  try {
    const tr = await api("/api/transactions");
    ((tr && tr.transactions) || []).forEach((t) => {
      if (String(t.date || t.created_at || "").slice(0, 7) !== ym) return;
      const amt = Number(t.amount || 0);
      if (t.tx_type === "collection") collections += amt;
      else if (t.tx_type === "payment") payments += amt;
    });
  } catch (e) {}
  try {
    const er = await api("/api/expenses");
    ((er && er.expenses) || []).forEach((x) => {
      if (String(x.date || x.created_at || "").slice(0, 7) !== ym) return;
      expenses += Number(x.amount || 0);
    });
  } catch (e) {}
  const netProfit = sales - purchases - expenses;
  return { month: ym, sales, purchases, collections, payments, expenses, netProfit };
}

async function saveCurrentMonthSnapshot() {
  const ym = getMonthKeyOffset(0);
  const st = await computeMonthStats(ym);
  st.closed_at = new Date().toISOString().replace("T", " ").slice(0, 16);
  const list = loadMonthlySnapshots().filter((x) => x.month !== ym);
  list.unshift(st);
  saveMonthlySnapshots(list);
  toast(`✅ تم حفظ لقطة الإغلاق الشهري لشهر ${ym}`);
  openMonthlyCloseModal();
}

async function openMonthlyCloseModal() {
  const curM = getMonthKeyOffset(0);
  const prevM = getMonthKeyOffset(-1);
  const [cs, ps] = await Promise.all([computeMonthStats(curM), computeMonthStats(prevM)]);
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const pct = (c, p) => {
    if (!p) return c > 0 ? "+100%" : "0%";
    const v = Math.round(((c - p) / Math.abs(p)) * 100);
    return (v >= 0 ? "+" : "") + v + "%";
  };
  const snaps = loadMonthlySnapshots();
  const titleEl = document.getElementById("gnInfoModalTitle");
  const bodyEl = document.getElementById("gnInfoModalBody");
  if (!titleEl || !bodyEl) return;
  titleEl.textContent = "📆 الإغلاق الشهري ومقارنة الأرباح";
  bodyEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;">
      <table style="width:100%;font-size:12px;border-collapse:collapse;">
        <thead>
          <tr style="border-bottom:1px solid var(--border,#334155);">
            <th style="text-align:right;padding:6px 4px;">البند</th>
            <th style="padding:6px 4px;">${curM}</th>
            <th style="padding:6px 4px;">${prevM}</th>
            <th style="padding:6px 4px;">التغيّر</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="padding:6px 4px;">المبيعات</td><td style="text-align:center;">${fmt(cs.sales)}</td><td style="text-align:center;">${fmt(ps.sales)}</td><td style="text-align:center;">${pct(cs.sales, ps.sales)}</td></tr>
          <tr><td style="padding:6px 4px;">المشتريات</td><td style="text-align:center;">${fmt(cs.purchases)}</td><td style="text-align:center;">${fmt(ps.purchases)}</td><td style="text-align:center;">${pct(cs.purchases, ps.purchases)}</td></tr>
          <tr><td style="padding:6px 4px;">التحصيلات</td><td style="text-align:center;">${fmt(cs.collections)}</td><td style="text-align:center;">${fmt(ps.collections)}</td><td style="text-align:center;">${pct(cs.collections, ps.collections)}</td></tr>
          <tr><td style="padding:6px 4px;">المصروفات</td><td style="text-align:center;">${fmt(cs.expenses)}</td><td style="text-align:center;">${fmt(ps.expenses)}</td><td style="text-align:center;">${pct(cs.expenses, ps.expenses)}</td></tr>
          <tr style="font-weight:800;border-top:1px solid var(--border,#334155);"><td style="padding:7px 4px;">صافي الربح</td><td style="text-align:center;color:${cs.netProfit>=0?'#10b981':'#ef4444'};">${fmt(cs.netProfit)} ${curr}</td><td style="text-align:center;">${fmt(ps.netProfit)}</td><td style="text-align:center;">${pct(cs.netProfit, ps.netProfit)}</td></tr>
        </tbody>
      </table>
      <button type="button" class="btn btn-primary btn-sm" onclick="saveCurrentMonthSnapshot()">🔒 حفظ لقطة إغلاق شهر ${curM}</button>
      ${snaps.length ? `<div style="font-size:11.5px;color:var(--muted,#94a3b8);margin-top:4px;"><b>اللقطات المحفوظة:</b><br>${snaps.slice(0,6).map(x => `• ${x.month}: ربح ${fmt(x.netProfit)} ${curr} (مبيعات ${fmt(x.sales)})`).join("<br>")}</div>` : ""}
    </div>`;
  openModal("gnInfoModal");
}
window.openMonthlyCloseModal = openMonthlyCloseModal;
window.saveCurrentMonthSnapshot = saveCurrentMonthSnapshot;

document.addEventListener("DOMContentLoaded", () => {
  applyPrintPaperMode(getPrintPaperMode());
  checkCollectorAutoLock();
});


// =========================================================================
// v83-PRO: Auto Day-Close & Rollover (23:30 reminder / 00:00 close) + Auto Shift Start
// =========================================================================
const GN_ROLE_LABELS = {
  admin: "مدير",
  cashier: "كاشير",
  accountant: "محاسب",
  collector: "محصّل ميداني",
};

function getLocalDateStr(dObj) {
  const d = dObj || new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function getLocalTimeStr(dObj) {
  const d = dObj || new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function runDailyAutoCloseEngine(fromLogin) {
  try {
    const now = new Date();
    const today = getLocalDateStr(now);
    const hh = now.getHours();
    const mm = now.getMinutes();

    // Fetch all shifts to detect overdue open shifts from previous dates
    const shRes = await api("/api/shifts");
    const shifts = (shRes && shRes.shifts) || [];
    const openShifts = shifts.filter((s) => s.status === "open");

    // 1) Overdue dates (< today): auto-close & rollover immediately!
    const overdueDates = new Set();
    openShifts.forEach((s) => {
      const sd = String(s.date || s.opened_at || "").slice(0, 10);
      if (sd && sd < today) overdueDates.add(sd);
    });
    const lastSeenDay = localStorage.getItem("daftar_last_active_day") || "";
    if (lastSeenDay && lastSeenDay < today) {
      overdueDates.add(lastSeenDay);
    }

    if (overdueDates.size > 0) {
      let totalClosed = 0;
      const sortedDates = Array.from(overdueDates).sort();
      for (const dt of sortedDates) {
        try {
          const dc = await api("/api/day-close", {
            method: "POST",
            body: JSON.stringify({ date: dt, auto: true }),
          });
          totalClosed += Number((dc && dc.auto_closed_shifts) || 0);
        } catch (e) {}
      }
      localStorage.setItem("daftar_last_active_day", today);
      toast(`🔒 تم الإغلاق والترحيل التلقائي لليوم السابق (${sortedDates.join("، ")}) — إغلاق ${totalClosed} وردية`);
      try { await updateActiveUserBanner(); } catch (e) {}
      try { if (typeof loadDashboard === "function") loadDashboard(); } catch (e) {}
      return;
    }

    localStorage.setItem("daftar_last_active_day", today);

    // 2) At 23:30–23:59 (11:30 PM reminder): remind ONCE per day if any shift is open or day isn't closed
    if (hh === 23 && mm >= 30 && !fromLogin) {
      const remKey = "daftar_2330_reminded_" + today;
      if (localStorage.getItem(remKey) !== "1") {
        localStorage.setItem(remKey, "1");
        const who = openShifts.length
          ? openShifts.map((s) => `${s.user_name || "مستخدم"} (${s.date || today})`).join("، ")
          : "اليومية العامة لم تُعتمد بعد";
        const tEl = document.getElementById("gnInfoModalTitle");
        const bEl = document.getElementById("gnInfoModalBody");
        if (tEl && bEl) {
          tEl.textContent = "⏰ تذكير الإقفال اليومي (11:30 مساءً)";
          bEl.innerHTML = `
            <div style="font-size:13.5px;line-height:1.75;">
              اقترب موعد الإقفال والترحيل التلقائي عند <b>الساعة 12:00 منتصف الليل</b>.<br>
              <div style="margin:8px 0;padding:9px;border-radius:10px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.4);">
                <b>الفترات / الحسابات المفتوحة:</b><br>${esc(who)}
              </div>
              <button type="button" class="btn btn-danger" style="width:100%;min-height:42px;font-weight:800;" onclick="closeModal('gnInfoModal');executeDayClose(false)">🔒 إقفال اليوم والورديات الآن</button>
            </div>`;
          openModal("gnInfoModal");
        } else {
          toast("⏰ تذكير 11:30 م: يرجى إغلاق الفترة واليومية قبل الساعة 12:00");
        }
      }
    }
  } catch (e) {}
}

async function ensureAutoShiftStarted(userObj) {
  try {
    let u = userObj || (window.STATE && STATE.authUser) || null;
    if (!u) {
      try {
        const st = await api("/api/auth/status");
        if (st && st.user) {
          u = st.user;
          if (window.STATE) STATE.authUser = u;
        }
      } catch (e) {}
    }
    if (!u) return;
    const today = getLocalDateStr();
    const curRes = await api("/api/shifts/current");
    const curShift = curRes && curRes.shift;
    if (curShift && curShift.status === "open" && String(curShift.date || "").slice(0, 10) === today) {
      return; // Already has an open shift for today
    }
    const openRes = await api("/api/shifts/open", {
      method: "POST",
      body: JSON.stringify({
        opening_cash: 0,
        notes: `بدء فترة دوام تلقائي — ${u.display_name || u.username || "مستخدم"}`,
      }),
    });
    if (openRes && openRes.ok) {
      const rl = GN_ROLE_LABELS[String(u.role || "").toLowerCase()] || u.role || "";
      const nm = u.display_name || u.username || "مستخدم";
      const tm = getLocalTimeStr();
      toast(`✅ تم بدء فترة دوام جديدة لـ ${nm}${rl ? " (" + rl + ")" : ""} — ${today} ${tm}`);
      try { await updateActiveUserBanner(); } catch (e) {}
    }
  } catch (e) {}
}

window.runDailyAutoCloseEngine = runDailyAutoCloseEngine;
window.ensureAutoShiftStarted = ensureAutoShiftStarted;

// Check immediately on boot + every 30 seconds for 23:30 reminder and 00:00 midnight rollover
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(async () => { await runDailyAutoCloseEngine(false); try { await ensureAutoShiftStarted(); } catch (e) {} }, 1800);
  setInterval(() => runDailyAutoCloseEngine(false), 30000);
});


// =========================================================================
// v84-PRO: Tafqeet (Arabic Words) + Offline Verify Matrix SVG + 3 Print Templates
// =========================================================================
function tafqeetAr(num, currencyName) {
  const n = Math.floor(Math.abs(Number(num || 0)));
  const cur = currencyName || "ريال يمني";
  if (!n) return `فقط صفر ${cur} لا غير`;
  const ones = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
  const tens = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
  const hundreds = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];
  const under1000 = (x) => {
    const parts = [];
    const h = Math.floor(x / 100);
    const r = x % 100;
    if (h) parts.push(hundreds[h]);
    if (r) {
      if (r < 20) parts.push(ones[r]);
      else {
        const o = r % 10, t = Math.floor(r / 10);
        if (o) parts.push(`${ones[o]} و${tens[t]}`);
        else parts.push(tens[t]);
      }
    }
    return parts.join(" و");
  };
  const parts = [];
  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const rest = n % 1000;
  if (millions) {
    if (millions === 1) parts.push("مليون");
    else if (millions === 2) parts.push("مليونان");
    else if (millions >= 3 && millions <= 10) parts.push(`${under1000(millions)} ملايين`);
    else parts.push(`${under1000(millions)} مليون`);
  }
  if (thousands) {
    if (thousands === 1) parts.push("ألف");
    else if (thousands === 2) parts.push("ألفان");
    else if (thousands >= 3 && thousands <= 10) parts.push(`${under1000(thousands)} آلاف`);
    else parts.push(`${under1000(thousands)} ألفاً`);
  }
  if (rest) parts.push(under1000(rest));
  return `فقط ${parts.join(" و")} ${cur} لا غير`;
}
window.tafqeetAr = tafqeetAr;

// Compact offline 100% deterministic verification matrix SVG (no external CDN)
function buildOfflineVerifySvg(payload) {
  const str = String(payload || "DAFTAR");
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const size = 13;
  let rects = "";
  const isFinder = (r, c) =>
    (r < 4 && c < 4) || (r < 4 && c >= size - 4) || (r >= size - 4 && c < 4);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let dark = false;
      if (isFinder(r, c)) {
        const lr = r >= size - 4 ? size - 1 - r : r;
        const lc = c >= size - 4 ? size - 1 - c : c;
        dark = lr === 0 || lc === 0 || lr === 3 || lc === 3 || (lr >= 1 && lr <= 2 && lc >= 1 && lc <= 2 && (lr === 1 || lc === 1));
      } else {
        const bit = ((h ^ Math.imul(r + 7, 31) ^ Math.imul(c + 13, 17)) >>> ((r + c) % 16)) & 1;
        dark = bit === 1;
      }
      if (dark) rects += `<rect x="${c * 4 + 2}" y="${r * 4 + 2}" width="3.8" height="3.8" fill="#0f172a"/>`;
    }
  }
  return `<svg width="58" height="58" viewBox="0 0 ${size * 4 + 4} ${size * 4 + 4}" style="background:#fff;border-radius:6px;flex-shrink:0;" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`;
}
window.buildOfflineVerifySvg = buildOfflineVerifySvg;

// Upgrade Print Modal with 3 Invoice Templates (Compact / Standard / Detailed)
function getPrintTemplateMode() {
  return localStorage.getItem("daftar_print_tpl_mode") || "standard";
}
function applyPrintTemplateMode(tpl) {
  const m = ["compact", "standard", "detailed"].includes(tpl) ? tpl : "standard";
  localStorage.setItem("daftar_print_tpl_mode", m);
  document.body.classList.remove("tpl-compact", "tpl-standard", "tpl-detailed");
  document.body.classList.add("tpl-" + m);
}
window.applyPrintTemplateMode = applyPrintTemplateMode;

window.openPrintPaperModal = function () {
  const cur = (typeof getPrintPaperMode === "function" ? getPrintPaperMode() : "a4");
  const tpl = getPrintTemplateMode();
  const titleEl = document.getElementById("gnInfoModalTitle");
  const bodyEl = document.getElementById("gnInfoModalBody");
  if (!titleEl || !bodyEl) return;
  titleEl.textContent = "🖨️ مقاس الورق ونموذج الفاتورة";
  bodyEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:9px;">
      <div style="font-weight:800;font-size:13px;">مقاس الورق:</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
        <button type="button" class="btn btn-sm ${cur==='a4'?'btn-primary':'btn-secondary'}" onclick="applyPrintPaperMode('a4');openPrintPaperModal()">📄 A4</button>
        <button type="button" class="btn btn-sm ${cur==='80mm'?'btn-primary':'btn-secondary'}" onclick="applyPrintPaperMode('80mm');openPrintPaperModal()">🧾 80mm</button>
        <button type="button" class="btn btn-sm ${cur==='58mm'?'btn-primary':'btn-secondary'}" onclick="applyPrintPaperMode('58mm');openPrintPaperModal()">🧾 58mm</button>
      </div>
      <div style="font-weight:800;font-size:13px;margin-top:6px;">نموذج الفاتورة الحرارية / PDF:</div>
      <button type="button" class="btn ${tpl==='compact'?'btn-primary':'btn-secondary'}" onclick="applyPrintTemplateMode('compact');toast('تم اختيار النموذج المختصر');openPrintPaperModal()">⚡ النموذج المختصر (توفير ورق)</button>
      <button type="button" class="btn ${tpl==='standard'?'btn-primary':'btn-secondary'}" onclick="applyPrintTemplateMode('standard');toast('تم اختيار النموذج الافتراضي');openPrintPaperModal()">📄 النموذج الافتراضي</button>
      <button type="button" class="btn ${tpl==='detailed'?'btn-primary':'btn-secondary'}" onclick="applyPrintTemplateMode('detailed');toast('تم اختيار النموذج التفصيلي');openPrintPaperModal()">📋 النموذج التفصيلي (مع التفقيط والرصيد السابق)</button>
    </div>`;
  openModal("gnInfoModal");
};

document.addEventListener("DOMContentLoaded", () => {
  applyPrintTemplateMode(getPrintTemplateMode());
});


// =========================================================================
// v85-PRO: Stock Audit & Adjustments + Code-39 Barcode Generator + Accordion Reports
// =========================================================================

// ---- 1) Stock Audit & Adjustments Modal ----
window.__STOCK_AUDIT_ITEMS__ = [];

async function openStockAuditModal() {
  try {
    const res = await api("/api/products");
    window.__STOCK_AUDIT_ITEMS__ = (res && res.products) || (STATE && STATE.products) || [];
  } catch (e) {
    window.__STOCK_AUDIT_ITEMS__ = (STATE && STATE.products) || [];
  }
  const items = window.__STOCK_AUDIT_ITEMS__;
  const tEl = document.getElementById("gnInfoModalTitle");
  const bEl = document.getElementById("gnInfoModalBody");
  if (!tEl || !bEl) return;
  tEl.textContent = "📋 الجرد والتسويات المخزنية";
  if (!items.length) {
    bEl.innerHTML = `<div class="text-muted" style="text-align:center;padding:20px;">لا توجد أصناف مسجلة بعد.</div>`;
    openModal("gnInfoModal");
    return;
  }
  bEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div class="text-muted" style="font-size:12px;">أدخل الكمية الفعلية الموجودة في المخزن، وسيحسب التطبيق الفرق تلقائياً قبل اعتماد التسوية.</div>
      <div style="max-height:52vh;overflow-y:auto;display:flex;flex-direction:column;gap:7px;">
        ${items.map((p) => `
          <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:10px;padding:9px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div style="min-width:0;flex:1;">
              <div style="font-weight:800;font-size:13px;">${esc(p.name || "صنف")} <span class="text-muted" style="font-size:11px;">(${esc(p.unit || "حبة")})</span></div>
              <div class="text-muted" style="font-size:11.5px;">النظام: <b>${fmt(p.stock_qty || 0)}</b> • الفرق: <strong id="saDiff_${p.id}">0</strong></div>
            </div>
            <input type="number" step="0.01" class="input" id="saCnt_${p.id}" value="${Number(p.stock_qty || 0)}" style="width:92px;text-align:center;font-weight:800;" oninput="updateStockAuditDiff(${p.id}, ${Number(p.stock_qty || 0)})" />
          </div>`).join("")}
      </div>
      <button type="button" class="btn btn-primary" style="width:100%;min-height:44px;font-weight:800;" onclick="applyStockAuditAdjustments()">✅ اعتماد التسوية المخزنية</button>
    </div>`;
  openModal("gnInfoModal");
}

function updateStockAuditDiff(pid, sysQty) {
  const inp = document.getElementById("saCnt_" + pid);
  const df = document.getElementById("saDiff_" + pid);
  if (!inp || !df) return;
  const diff = Math.round((Number(inp.value || 0) - Number(sysQty || 0)) * 100) / 100;
  df.textContent = (diff > 0 ? "+" : "") + diff;
  df.style.color = diff > 0 ? "#10b981" : (diff < 0 ? "#ef4444" : "#94a3b8");
}

async function applyStockAuditAdjustments() {
  const items = window.__STOCK_AUDIT_ITEMS__ || [];
  let changed = 0;
  for (const p of items) {
    const inp = document.getElementById("saCnt_" + p.id);
    if (!inp) continue;
    const newQty = Number(inp.value);
    if (isNaN(newQty) || newQty === Number(p.stock_qty || 0)) continue;
    try {
      await api(`/api/products/${p.id}`, {
        method: "PUT",
        body: JSON.stringify({ stock_qty: newQty }),
      });
      changed++;
    } catch (e) {}
  }
  if (!changed) { toast("لا توجد فروقات لاعتمادها"); return; }
  toast(`✅ تم اعتماد تسوية ${changed} صنف بنجاح`);
  closeModal("gnInfoModal");
  try { if (typeof loadProducts === "function") loadProducts(); } catch (e) {}
  try { if (typeof refreshSmartAlertsBadge === "function") refreshSmartAlertsBadge(); } catch (e) {}
}

window.openStockAuditModal = openStockAuditModal;
window.updateStockAuditDiff = updateStockAuditDiff;
window.applyStockAuditAdjustments = applyStockAuditAdjustments;

// ---- 2) Real Scannable Code-39 Barcode Generator (100% Offline) ----
const CODE39_MAP = {
  "0":"nnnwwnwnn","1":"wnnwnnnnw","2":"nnwwnnnnw","3":"wnwwnnnnn","4":"nnnwwnnnw",
  "5":"wnnwwnnnn","6":"nnwwwnnnn","7":"nnnwnnwnw","8":"wnnwnnwnn","9":"nnwwnnwnn",
  "A":"wnnnnwnnw","B":"nnwnnwnnw","C":"wnwnnwnnn","D":"nnnnwwnnw","E":"wnnnwwnnn",
  "F":"nnwnwwnnn","G":"nnnnnwwnw","H":"wnnnnwwnn","I":"nnwnnwwnn","J":"nnnnwwwnn",
  "K":"wnnnnnnww","L":"nnwnnnnww","M":"wnwnnnnwn","N":"nnnnwnnww","O":"wnnnwnnwn",
  "P":"nnwnwnnwn","Q":"nnnnnnwww","R":"wnnnnnwwn","S":"nnwnnnwwn","T":"nnnnwnwwn",
  "U":"wwnnnnnnw","V":"nwwnnnnnw","W":"wwwnnnnnn","X":"nwnnwnnnw","Y":"wwnnwnnnn",
  "Z":"nwwnwnnnn","-":"nwnnnnwnw",".":"wwnnnnwnn"," ":"nwwnnnwnn","*":"nwnnwnwnn"
};

function renderCode39Svg(text, height) {
  const clean = ("*" + String(text || "").toUpperCase().replace(/[^0-9A-Z\-\. ]/g, "") + "*");
  let x = 6;
  const h = height || 48;
  let bars = "";
  for (let i = 0; i < clean.length; i++) {
    const pat = CODE39_MAP[clean[i]];
    if (!pat) continue;
    for (let j = 0; j < 9; j++) {
      const w = pat[j] === "w" ? 3 : 1;
      if (j % 2 === 0) bars += `<rect x="${x}" y="4" width="${w}" height="${h}" fill="#000"/>`;
      x += w;
    }
    x += 1;
  }
  const tw = x + 6;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${h + 22}" viewBox="0 0 ${tw} ${h + 22}" style="background:#fff;border-radius:6px;max-width:100%;">
    ${bars}
    <text x="${tw / 2}" y="${h + 16}" font-size="11" font-family="monospace" text-anchor="middle" fill="#000">${esc(String(text || ""))}</text>
  </svg>`;
}

async function openBarcodeGeneratorModal() {
  let prods = [];
  try {
    const res = await api("/api/products");
    prods = (res && res.products) || [];
  } catch (e) { prods = (STATE && STATE.products) || []; }
  window.__BC_GEN_PRODS__ = prods;
  const tEl = document.getElementById("gnInfoModalTitle");
  const bEl = document.getElementById("gnInfoModalBody");
  if (!tEl || !bEl) return;
  tEl.textContent = "🏷️ توليد وطباعة باركود (Code-39)";
  if (!prods.length) {
    bEl.innerHTML = `<div class="text-muted" style="text-align:center;padding:20px;">أضف أصنافاً أولاً لتوليد الباركود.</div>`;
    openModal("gnInfoModal");
    return;
  }
  bEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;">
      <div>
        <label class="label">اختر الصنف</label>
        <select id="bcGenProduct" class="select" onchange="previewGeneratedBarcode()">
          ${prods.map((p) => `<option value="${p.id}">${esc(p.name)} ${p.barcode ? `(${esc(p.barcode)})` : "— بدون باركود"}</option>`).join("")}
        </select>
      </div>
      <div class="form-row-2">
        <div>
          <label class="label">رقم الباركود</label>
          <input id="bcGenCode" class="input" placeholder="مثال: GN-1001" oninput="previewGeneratedBarcode()" />
        </div>
        <div>
          <label class="label">عدد الملصقات</label>
          <input id="bcGenCount" type="number" min="1" max="40" value="4" class="input" />
        </div>
      </div>
      <div id="bcGenPreview" style="text-align:center;padding:12px;background:#fff;border-radius:10px;"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button type="button" class="btn btn-secondary btn-sm" onclick="saveGeneratedBarcodeToProduct()">💾 حفظ في الصنف</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="printGeneratedBarcodes()">🖨️ طباعة الملصقات</button>
      </div>
    </div>`;
  openModal("gnInfoModal");
  previewGeneratedBarcode(true);
}

function previewGeneratedBarcode(autoFill) {
  const sel = document.getElementById("bcGenProduct");
  const codeInp = document.getElementById("bcGenCode");
  const prev = document.getElementById("bcGenPreview");
  if (!sel || !codeInp || !prev) return;
  const p = (window.__BC_GEN_PRODS__ || []).find((x) => Number(x.id) === Number(sel.value));
  if (autoFill || !codeInp.value.trim()) {
    codeInp.value = (p && p.barcode) ? String(p.barcode) : `GN-${String(sel.value).padStart(4, "0")}`;
  }
  const code = codeInp.value.trim();
  prev.innerHTML = `<div style="color:#0f172a;font-weight:800;font-size:12px;margin-bottom:4px;">${esc((p && p.name) || "")} — ${fmt((p && p.sale_price) || 0)}</div>` + renderCode39Svg(code, 46);
}

async function saveGeneratedBarcodeToProduct() {
  const pid = Number(document.getElementById("bcGenProduct").value || 0);
  const code = (document.getElementById("bcGenCode").value || "").trim();
  if (!pid || !code) { toast("أدخل رمز الباركود أولاً"); return; }
  await api(`/api/products/${pid}`, { method: "PUT", body: JSON.stringify({ barcode: code }) });
  const p = (window.__BC_GEN_PRODS__ || []).find((x) => Number(x.id) === pid);
  if (p) p.barcode = code;
  toast(`✅ تم حفظ الباركود ${code} للصنف`);
}

function printGeneratedBarcodes() {
  const pid = Number(document.getElementById("bcGenProduct").value || 0);
  const code = (document.getElementById("bcGenCode").value || "").trim();
  const cnt = Math.min(40, Math.max(1, Number(document.getElementById("bcGenCount").value || 4)));
  const p = (window.__BC_GEN_PRODS__ || []).find((x) => Number(x.id) === pid);
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const svg = renderCode39Svg(code, 42);
  let labels = "";
  for (let i = 0; i < cnt; i++) {
    labels += `<div style="display:inline-block;border:1px dashed #64748b;padding:6px 8px;margin:4px;text-align:center;border-radius:6px;width:46mm;box-sizing:border-box;">
      <div style="font-weight:800;font-size:11px;margin-bottom:2px;">${esc((p && p.name) || "")}</div>
      ${svg}
      <div style="font-weight:800;font-size:11px;margin-top:2px;">${fmt((p && p.sale_price) || 0)} ${esc(curr)}</div>
    </div>`;
  }
  const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>باركود</title></head><body style="font-family:sans-serif;text-align:center;">${labels}</body></html>`;
  if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
    window.DaftarNativeBridge.printHtml(html, `Daftar_Barcode_${code}`);
  } else {
    const w = window.open("", "_blank");
    if (w) { w.document.write(html); w.document.close(); w.print(); }
  }
}

window.openBarcodeGeneratorModal = openBarcodeGeneratorModal;
window.previewGeneratedBarcode = previewGeneratedBarcode;
window.saveGeneratedBarcodeToProduct = saveGeneratedBarcodeToProduct;
window.printGeneratedBarcodes = printGeneratedBarcodes;

// ---- 3) Accordion Unified Reports Hub ----
function setAccRepRange(mode) {
  const now = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  let from = today;
  if (mode === "month") from = `${now.getFullYear()}-${p(now.getMonth() + 1)}-01`;
  else if (mode === "year") from = `${now.getFullYear()}-01-01`;
  document.getElementById("accRepFrom").value = from;
  document.getElementById("accRepTo").value = today;
  renderAccordionReportsData();
}

async function openAccordionReportsModal() {
  const now = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  const monthStart = `${now.getFullYear()}-${p(now.getMonth() + 1)}-01`;
  const tEl = document.getElementById("gnInfoModalTitle");
  const bEl = document.getElementById("gnInfoModalBody");
  if (!tEl || !bEl) return;
  tEl.textContent = "📑 مركز التقارير الشاملة";
  bEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div class="form-row-2">
        <div><label class="label">من تاريخ</label><input type="date" id="accRepFrom" class="input" value="${monthStart}" onchange="renderAccordionReportsData()" /></div>
        <div><label class="label">إلى تاريخ</label><input type="date" id="accRepTo" class="input" value="${today}" onchange="renderAccordionReportsData()" /></div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
        <button type="button" class="btn btn-secondary btn-sm" onclick="setAccRepRange('day')">اليوم</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="setAccRepRange('month')">هذا الشهر</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="setAccRepRange('year')">هذه السنة</button>
      </div>
      <div id="accRepBody" style="max-height:54vh;overflow-y:auto;"></div>
    </div>`;
  openModal("gnInfoModal");
  await renderAccordionReportsData();
}

async function renderAccordionReportsData() {
  const from = document.getElementById("accRepFrom")?.value || "2000-01-01";
  const to = document.getElementById("accRepTo")?.value || "2099-12-31";
  const box = document.getElementById("accRepBody");
  if (!box) return;
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const inRange = (d) => {
    const s = String(d || "").slice(0, 10);
    return s && s >= from && s <= to;
  };
  let invs = [], txs = [], exps = [], parties = [];
  try { invs = ((await api("/api/invoices")).invoices || []).filter((i) => inRange(i.date || i.created_at)); } catch (e) {}
  try { txs = ((await api("/api/transactions")).transactions || []).filter((t) => inRange(t.date || t.created_at)); } catch (e) {}
  try { exps = ((await api("/api/expenses")).expenses || []).filter((x) => inRange(x.date || x.created_at)); } catch (e) {}
  try { parties = (await api("/api/parties")).parties || []; } catch (e) {}

  const sales = invs.filter((i) => i.type === "sale");
  const purch = invs.filter((i) => i.type === "purchase");
  const sum = (arr, k) => arr.reduce((a, b) => a + Number(b[k] || 0), 0);
  const sTot = sum(sales, "total"), pTot = sum(purch, "total"), eTot = sum(exps, "amount");
  const colTot = sum(txs.filter((t) => t.tx_type === "collection"), "amount");
  const payTot = sum(txs.filter((t) => t.tx_type === "payment"), "amount");
  const net = sTot - pTot - eTot;
  const custDebt = parties.filter((x) => x.type === "customer" && Number(x.balance || 0) > 0);
  const suppDebt = parties.filter((x) => x.type === "supplier" && Number(x.balance || 0) < 0);

  box.innerHTML = `
    <details class="sb-acc" open>
      <summary>💰 تقارير المبيعات (${sales.length})</summary>
      <div style="padding:10px;font-size:13px;">الإجمالي: <b>${fmt(sTot)} ${curr}</b> | المدفوع: <b>${fmt(sum(sales, "paid_amount"))}</b></div>
    </details>
    <details class="sb-acc">
      <summary>📦 تقارير المشتريات (${purch.length})</summary>
      <div style="padding:10px;font-size:13px;">الإجمالي: <b>${fmt(pTot)} ${curr}</b> | المدفوع: <b>${fmt(sum(purch, "paid_amount"))}</b></div>
    </details>
    <details class="sb-acc">
      <summary>📈 تقارير الأرباح والمصروفات</summary>
      <div style="padding:10px;font-size:13px;line-height:1.8;">
        المصروفات (${exps.length}): <b>${fmt(eTot)} ${curr}</b><br>
        صافي الربح التقديري: <b style="color:${net>=0?'#10b981':'#ef4444'};">${fmt(net)} ${curr}</b>
      </div>
    </details>
    <details class="sb-acc">
      <summary>💵 التحصيل والسندات (${txs.length})</summary>
      <div style="padding:10px;font-size:13px;line-height:1.8;">
        التحصيلات: <b>${fmt(colTot)} ${curr}</b><br>
        المدفوعات: <b>${fmt(payTot)} ${curr}</b>
      </div>
    </details>
    <details class="sb-acc">
      <summary>👥 مديونيات العملاء (${custDebt.length})</summary>
      <div style="padding:10px;font-size:13px;">إجمالي لنا عند العملاء: <b>${fmt(sum(custDebt, "balance"))} ${curr}</b></div>
    </details>
    <details class="sb-acc">
      <summary>🚚 مستحقات الموردين (${suppDebt.length})</summary>
      <div style="padding:10px;font-size:13px;">إجمالي علينا للموردين: <b>${fmt(Math.abs(sum(suppDebt, "balance")))} ${curr}</b></div>
    </details>
  `;
}

window.openAccordionReportsModal = openAccordionReportsModal;
window.setAccRepRange = setAccRepRange;
window.renderAccordionReportsData = renderAccordionReportsData;


// =========================================================================
// v87-PRO: Direct Receipt/Voucher Verification & Lookup by Number (#464)
// =========================================================================
async function verifyTransactionByNo() {
  const inp = document.getElementById("txVerifyIdInput");
  if (!inp) return;
  const raw = String(inp.value || "").replace(/[^0-9]/g, "");
  if (!raw) {
    toast("أدخل رقم السند أولاً (مثال: 464)");
    return;
  }
  const id = Number(raw);
  try {
    const res = await api(`/api/transactions/${id}`);
    if (res && res.transaction) {
      await viewTransaction(id);
    } else {
      toast(`❌ لا يوجد سند برقم #${id}`);
    }
  } catch (e) {
    toast(`❌ لم يتم العثور على السند رقم #${id}`);
  }
}
window.verifyTransactionByNo = verifyTransactionByNo;


// =========================================================================
// v88-PRO: Professional Night Audit (المدقق الليلي والإقفال والترحيل)
// =========================================================================
window.__NA_DATA__ = null;

async function fetchNightAuditData(targetDate) {
  const dt = targetDate || todayISO();
  let shifts = [], invoices = [], txs = [], expenses = [], parties = [];
  try { shifts = (await api("/api/shifts")).shifts || []; } catch (e) {}
  try { invoices = (await api("/api/invoices")).invoices || []; } catch (e) {}
  try { txs = (await api("/api/transactions")).transactions || []; } catch (e) {}
  try { expenses = (await api("/api/expenses")).expenses || []; } catch (e) {}
  try { parties = (await api("/api/parties")).parties || []; } catch (e) {}

  const onDay = (v) => String(v || "").slice(0, 10) === dt;
  const dayShifts = shifts.filter((s) => onDay(s.date || s.opened_at));
  const openShifts = dayShifts.filter((s) => s.status === "open");
  const allOpenShifts = shifts.filter((s) => s.status === "open");
  const dayInvs = invoices.filter((i) => onDay(i.date || i.created_at));
  const dayTxs = txs.filter((t) => onDay(t.date || t.created_at));
  const dayExps = expenses.filter((x) => onDay(x.date || x.created_at));

  const sales = dayInvs.filter((i) => i.type === "sale");
  const purchases = dayInvs.filter((i) => i.type === "purchase");
  const returns = dayInvs.filter((i) => i.type === "sale_return" || i.type === "purchase_return");
  const collections = dayTxs.filter((t) => t.tx_type === "collection");
  const payments = dayTxs.filter((t) => t.tx_type === "payment");

  const sum = (arr, k) => arr.reduce((a, b) => a + Number(b[k] || 0), 0);
  const salesTotal = sum(sales, "total");
  const salesPaid = sum(sales, "paid_amount");
  const salesCredit = Math.max(0, salesTotal - salesPaid);
  const purchTotal = sum(purchases, "total");
  const purchPaid = sum(purchases, "paid_amount");
  const colTotal = sum(collections, "amount");
  const payTotal = sum(payments, "amount");
  const expTotal = sum(dayExps, "amount");
  const netCash = salesPaid + colTotal - purchPaid - payTotal - expTotal;
  const debtors = parties.filter((p) => p.type === "customer" && Number(p.balance || 0) > 0)
    .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0));

  const data = {
    date: dt,
    dayShifts, openShifts, allOpenShifts,
    sales, purchases, returns, collections, payments, dayExps, debtors,
    totals: {
      salesTotal, salesPaid, salesCredit,
      purchTotal, purchPaid,
      colTotal, payTotal, expTotal, netCash,
      debtorsTotal: sum(debtors, "balance"),
    }
  };
  window.__NA_DATA__ = data;
  return data;
}

function canAccessNightAudit(userObj) {
  const u = userObj || (window.STATE && STATE.authUser) || null;
  const r = String((u && u.role) || "").toLowerCase();
  return r === "admin" || r === "accountant";
}
window.canAccessNightAudit = canAccessNightAudit;

async function printSingleShiftReport(shiftId) {
  if (!canAccessNightAudit()) { toast("⛔ تقرير الصندوق متاح للمدير أو المحاسب فقط"); return; }
  try {
    const res = await api(`/api/shifts/${encodeURIComponent(shiftId)}`);
    const s = res.shift || {};
    const snap = res.snapshot || {};
    const ops = Array.isArray(snap.ops) ? snap.ops : [];
    const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
    const shop = (STATE && STATE.settings && STATE.settings.shop_name) || "دفتري — جلاكسي تك";
    const logo = window.__DAFTAR_LOGO_DATA_URI__ || "";
    const auditorObj = (STATE && STATE.authUser) || {};
    const auditor = `${auditorObj.display_name || auditorObj.username || "المدير"} (${GN_ROLE_LABELS[String(auditorObj.role||"").toLowerCase()] || auditorObj.role || "مدير"})`;
    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>تقرير صندوق وردية #${s.id || shiftId}</title></head>
    <body style="font-family:sans-serif;color:#0f172a;padding:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0ea5a4;padding-bottom:8px;margin-bottom:12px;">
        <div>
          <h2 style="margin:0;font-size:18px;">${esc(shop)}</h2>
          <div style="font-size:13px;color:#0f172a;margin-top:3px;"><b>تقرير حركة صندوق مستقل — وردية #${s.id || shiftId}</b></div>
          <div style="font-size:12px;color:#475569;">صاحب الوردية: <b>${esc(s.user_name || "—")}</b> • الحالة: <b>${s.status === "open" ? "مفتوحة" : "مغلقة"}</b></div>
          <div style="font-size:11.5px;color:#475569;">الفتح: ${esc(s.opened_at || "—")} | الإغلاق: ${esc(s.closed_at || "مفتوحة")}</div>
        </div>
        ${logo ? `<img src="${logo}" style="width:52px;height:52px;border-radius:10px;" />` : ""}
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0;font-size:12px;">
        <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px;background:#f8fafc;">العهدة الافتتاحية<br><b>${fmt(snap.opening_cash ?? s.opening_cash ?? 0)} ${curr}</b></div>
        <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px;background:#f8fafc;">مبيعات نقدية<br><b>${fmt(snap.sales_cash ?? s.sales_cash ?? 0)} ${curr}</b></div>
        <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px;background:#f8fafc;">مبيعات آجلة (Credit)<br><b>${fmt(snap.sales_credit ?? s.sales_credit ?? 0)} ${curr}</b></div>
        <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px;background:#f8fafc;">التحصيلات النقدية<br><b>${fmt(snap.collections_cash ?? s.collections_cash ?? 0)} ${curr}</b></div>
        <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px;background:#f8fafc;">مشتريات / مدفوعات / مصروفات<br><b>${fmt(Number(snap.payments_cash ?? s.payments_cash ?? 0) + Number(snap.expenses_cash ?? s.expenses_cash ?? 0) + Number(snap.returns_cash ?? s.returns_cash ?? 0))} ${curr}</b></div>
        <div style="border:1px solid #0ea5a4;padding:8px;border-radius:6px;background:#ecfeff;">الرصيد الدفتري المتوقع<br><b>${fmt(snap.expected_cash ?? s.expected_cash ?? 0)} ${curr}</b></div>
        <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px;background:#f8fafc;">الجرد الفعلي<br><b>${s.actual_cash !== undefined ? fmt(s.actual_cash) + " " + curr : "—"}</b></div>
        <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px;background:#f8fafc;">المرحّل للصندوق العام<br><b>${s.transferred_to_main !== undefined ? fmt(s.transferred_to_main) + " " + curr : "—"}</b></div>
        <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px;background:#f8fafc;">الفرق (عجز/زيادة)<br><b>${s.variance !== undefined ? fmt(s.variance) + " " + curr : "—"}</b></div>
      </div>
      <h3 style="font-size:13.5px;margin:14px 0 6px;">تفاصيل حركات هذا الصندوق (${ops.length})</h3>
      <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
        <thead><tr>
          <th style="border:1px solid #cbd5e1;padding:5px;background:#f1f5f9;">الوقت</th>
          <th style="border:1px solid #cbd5e1;padding:5px;background:#f1f5f9;">العملية</th>
          <th style="border:1px solid #cbd5e1;padding:5px;background:#f1f5f9;">الجهة</th>
          <th style="border:1px solid #cbd5e1;padding:5px;background:#f1f5f9;">النقد</th>
          <th style="border:1px solid #cbd5e1;padding:5px;background:#f1f5f9;">الآجل</th>
        </tr></thead>
        <tbody>
          ${ops.length ? ops.map((o) => `<tr>
            <td style="border:1px solid #cbd5e1;padding:4px;">${esc(String(o.time || "").slice(11, 16) || "—")}</td>
            <td style="border:1px solid #cbd5e1;padding:4px;">${esc(o.label || "—")}</td>
            <td style="border:1px solid #cbd5e1;padding:4px;">${esc(o.party || "عام")}</td>
            <td style="border:1px solid #cbd5e1;padding:4px;">${fmt(o.amount || 0)}</td>
            <td style="border:1px solid #cbd5e1;padding:4px;">${o.credit > 0 ? fmt(o.credit) : "—"}</td>
          </tr>`).join("") : '<tr><td colspan="5" style="text-align:center;padding:8px;color:#64748b;">لا توجد حركات مسجلة في هذه الوردية</td></tr>'}
        </tbody>
      </table>
      <div style="display:flex;justify-content:space-between;margin-top:34px;font-size:12px;">
        <div>توقيع صاحب الصندوق (${esc(s.user_name || "—")}): ___________________</div>
        <div>مطابقة واعتماد المدقق الليلي (${esc(auditor)}): ___________________</div>
      </div>
      <div style="margin-top:16px;text-align:center;font-size:10.5px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:6px;">مركز بذرة نجاح للإستشارات والخدمات الزراعية</div>
    </body></html>`;
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
      window.DaftarNativeBridge.printHtml(html, `Daftar_Shift_${s.id || shiftId}`);
    } else {
      const w = window.open("", "_blank");
      if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 250); }
    }
  } catch (e) {
    toast("تعذر طباعة تقرير الصندوق: " + (e.message || e));
  }
}
window.printSingleShiftReport = printSingleShiftReport;

async function openNightAuditModal(customDate) {
  if (!STATE.authUser) {
    try {
      const st = await api("/api/auth/status");
      if (st && st.user) STATE.authUser = st.user;
    } catch (e) {}
  }
  if (!canAccessNightAudit(STATE.authUser)) {
    toast("⛔ شاشة المدقق الليلي مخصصة للمدير أو المحاسب فقط");
    return;
  }
  const dt = customDate || todayISO();
  const data = await fetchNightAuditData(dt);
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const t = data.totals;
  const tEl = document.getElementById("gnInfoModalTitle");
  const bEl = document.getElementById("gnInfoModalBody");
  if (!tEl || !bEl) return;
  tEl.textContent = `🌙 المدقق الليلي (Night Audit) — ${dt}`;

  const shiftRows = data.dayShifts.length
    ? data.dayShifts.map((s) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:7px 9px;border-radius:8px;background:var(--bg,#07111e);border:1px solid ${s.status==='open'?'#f59e0b':'#10b981'};font-size:12px;">
          <div>
            <b>${esc(s.user_name || "مستخدم")}</b> (#${s.id})
            <div class="text-muted" style="font-size:11px;">فتح: ${esc(String(s.opened_at||"").slice(11,16) || "—")} • حالة: <b style="color:${s.status==='open'?'#f59e0b':'#10b981'};">${s.status==='open'?'مفتوحة':'مغلقة'}</b></div>
          </div>
          <div style="display:flex;gap:4px;align-items:center;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="printSingleShiftReport(${s.id})" title="طباعة تقرير هذا الصندوق">🖨️</button>
            ${s.status === "open"
              ? `<button type="button" class="btn btn-danger btn-sm" onclick="naCloseSingleShift(${s.id}, '${dt}')">إغلاق</button>`
              : `<span style="color:#10b981;font-weight:800;">✅</span>`}
          </div>
        </div>`).join("")
    : `<div class="text-muted" style="font-size:12px;text-align:center;padding:6px;">لا توجد ورديات مسجلة لهذا التاريخ.</div>`;

  bEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;max-height:70vh;overflow-y:auto;">
      <div style="display:flex;gap:6px;align-items:center;">
        <label class="label" style="margin:0;white-space:nowrap;">تاريخ التدقيق:</label>
        <input type="date" id="naDateInp" class="input" value="${dt}" onchange="openNightAuditModal(this.value)" style="flex:1;" />
      </div>

      <!-- Checklist -->
      <div style="padding:10px;border-radius:10px;background:rgba(14,165,164,0.08);border:1px solid rgba(14,165,164,0.35);font-size:12.5px;line-height:1.8;">
        <div style="font-weight:800;margin-bottom:4px;">✅ قائمة التحقق قبل الإقفال</div>
        <div>${data.openShifts.length === 0 ? "🟢" : "🟡"} الورديات المفتوحة اليوم: <b>${data.openShifts.length}</b> ${data.openShifts.length ? "(سيتم إغلاقها تلقائياً عند الاعتماد)" : "(جاهزة)"}</div>
        <div>${data.sales.length + data.collections.length > 0 ? "🟢" : "⚪"} عمليات اليوم: <b>${data.sales.length}</b> فاتورة بيع • <b>${data.collections.length}</b> سند تحصيل</div>
        <div>${t.salesCredit > 0 ? "🟡" : "🟢"} مبيعات الآجل (Credit): <b>${fmt(t.salesCredit)} ${curr}</b></div>
      </div>

      <!-- Shifts -->
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div style="font-weight:800;font-size:13px;">🧾 حالة الورديات (${data.dayShifts.length})</div>
        ${shiftRows}
      </div>

      <!-- Summary Grid -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;font-size:12.5px;">
        <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:9px;padding:8px;">
          <div class="text-muted" style="font-size:11px;">إجمالي المبيعات</div>
          <strong style="color:#10b981;">${fmt(t.salesTotal)} ${curr}</strong>
        </div>
        <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:9px;padding:8px;">
          <div class="text-muted" style="font-size:11px;">الآجل (Credit)</div>
          <strong style="color:#f59e0b;">${fmt(t.salesCredit)} ${curr}</strong>
        </div>
        <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:9px;padding:8px;">
          <div class="text-muted" style="font-size:11px;">التحصيلات</div>
          <strong style="color:#38bdf8;">${fmt(t.colTotal)} ${curr}</strong>
        </div>
        <div style="background:var(--bg,#07111e);border:1px solid var(--border,#334155);border-radius:9px;padding:8px;">
          <div class="text-muted" style="font-size:11px;">المصروفات</div>
          <strong style="color:#ef4444;">${fmt(t.expTotal)} ${curr}</strong>
        </div>
        <div style="grid-column:1/-1;background:var(--bg,#07111e);border:1px solid var(--primary,#0ea5a4);border-radius:9px;padding:9px;display:flex;justify-content:space-between;align-items:center;">
          <span style="font-weight:800;">صافي حركة الصندوق اليوم</span>
          <strong style="font-size:15px;color:${t.netCash>=0?'#10b981':'#ef4444'};">${fmt(t.netCash)} ${curr}</strong>
        </div>
      </div>

      <!-- Report Selection Checkboxes -->
      <div style="border-top:1px dashed var(--border,#334155);padding-top:8px;">
        <div style="font-weight:800;font-size:12.5px;margin-bottom:6px;">☑️ اختر التقارير المطلوب طباعتها / حفظها PDF:</div>
        <div id="naReportChecks" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;">
          <label style="display:flex;align-items:center;gap:6px;background:var(--bg,#07111e);padding:7px;border-radius:8px;border:1px solid var(--border,#334155);"><input type="checkbox" value="shifts" checked /><span>الورديات والصندوق</span></label>
          <label style="display:flex;align-items:center;gap:6px;background:var(--bg,#07111e);padding:7px;border-radius:8px;border:1px solid var(--border,#334155);"><input type="checkbox" value="sales_credit" checked /><span>المبيعات والآجل</span></label>
          <label style="display:flex;align-items:center;gap:6px;background:var(--bg,#07111e);padding:7px;border-radius:8px;border:1px solid var(--border,#334155);"><input type="checkbox" value="collections" checked /><span>التحصيلات والسندات</span></label>
          <label style="display:flex;align-items:center;gap:6px;background:var(--bg,#07111e);padding:7px;border-radius:8px;border:1px solid var(--border,#334155);"><input type="checkbox" value="expenses" checked /><span>المصروفات والمدفوعات</span></label>
          <label style="display:flex;align-items:center;gap:6px;background:var(--bg,#07111e);padding:7px;border-radius:8px;border:1px solid var(--border,#334155);"><input type="checkbox" value="purchases" checked /><span>المشتريات</span></label>
          <label style="display:flex;align-items:center;gap:6px;background:var(--bg,#07111e);padding:7px;border-radius:8px;border:1px solid var(--border,#334155);"><input type="checkbox" value="debtors" /><span>العملاء المتأخرين</span></label>
        </div>
      </div>

      <!-- Actions -->
      <div style="display:flex;flex-direction:column;gap:7px;">
        <button type="button" class="btn btn-primary" style="width:100%;min-height:44px;font-weight:800;" onclick="executeNightAudit(true, true)">🖨️ اعتماد الإقفال + طباعة / حفظ PDF</button>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
          <button type="button" class="btn btn-danger btn-sm" onclick="executeNightAudit(true, false)">🔒 اعتماد الإقفال فقط</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="executeNightAudit(false, true)">📄 طباعة التقرير فقط</button>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" style="width:100%;" onclick="runAccountingReconcile()">🔍 فحص ومطابقة سلامة الحسابات والمخزون</button>
        <div id="naReconcileBox" style="display:none;padding:9px;border-radius:9px;font-size:12px;line-height:1.8;background:var(--bg,#07111e);border:1px solid var(--border,#334155);"></div>
      </div>
    </div>`;
  openModal("gnInfoModal");
}

async function naCloseSingleShift(shiftId, dt) {
  if (!canAccessNightAudit()) { toast("⛔ صلاحية المدير أو المحاسب فقط"); return; }
  try {
    await api("/api/shifts/close", {
      method: "POST",
      body: JSON.stringify({ shift_id: shiftId, notes: "إغلاق من شاشة المدقق الليلي" }),
    });
    toast(`✅ تم إغلاق الوردية #${shiftId}`);
    await updateActiveUserBanner();
    await openNightAuditModal(dt);
  } catch (e) {
    toast("تعذر إغلاق الوردية");
  }
}

function buildNightAuditPdfHtml(data, selected) {
  const curr = (STATE && STATE.settings && STATE.settings.currency) || "ر.ي";
  const shop = (STATE && STATE.settings && STATE.settings.shop_name) || "دفتري — جلاكسي تك";
  const u = (STATE && STATE.authUser) || {};
  const auditor = `${u.display_name || u.username || "المدير"} (${GN_ROLE_LABELS[String(u.role||"").toLowerCase()] || u.role || "مدير"})`;
  const logo = window.__DAFTAR_LOGO_DATA_URI__ || "";
  const t = data.totals;
  const sec = (title, body) => `<div style="margin:12px 0;padding:10px;border:1px solid #cbd5e1;border-radius:8px;"><h3 style="margin:0 0 8px;font-size:14px;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:4px;">${title}</h3>${body}</div>`;
  const tbl = (head, rows) => `<table style="width:100%;border-collapse:collapse;font-size:11.5px;"><thead><tr>${head.map(h=>`<th style="border:1px solid #cbd5e1;padding:5px;background:#f1f5f9;">${h}</th>`).join("")}</tr></thead><tbody>${rows.join("") || `<tr><td colspan="${head.length}" style="text-align:center;padding:8px;color:#64748b;">لا توجد بيانات</td></tr>`}</tbody></table>`;

  let body = "";
  if (selected.has("shifts")) {
    body += sec("🧾 ملخص الورديات والصندوق",
      `<p style="font-size:12px;margin:0 0 6px;">صافي حركة الصندوق: <b>${fmt(t.netCash)} ${curr}</b> | المبيعات النقدية: <b>${fmt(t.salesPaid)}</b> | التحصيلات: <b>${fmt(t.colTotal)}</b> | المصروفات: <b>${fmt(t.expTotal)}</b></p>` +
      tbl(["رقم", "المستخدم", "وقت الفتح", "الحالة"], data.dayShifts.map(s=>`<tr><td style="border:1px solid #cbd5e1;padding:4px;">#${s.id}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(s.user_name||"")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(s.opened_at||"")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${s.status==="open"?"مفتوحة":"مغلقة"}</td></tr>`)));
  }
  if (selected.has("sales_credit")) {
    body += sec(`💰 المبيعات والآجل (الإجمالي: ${fmt(t.salesTotal)} | الآجل: ${fmt(t.salesCredit)} ${curr})`,
      tbl(["الفاتورة", "العميل", "الصافي", "المدفوع", "المتبقي"], data.sales.map(i=>`<tr><td style="border:1px solid #cbd5e1;padding:4px;">${esc(i.invoice_no||i.id)}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(i.party_name||"نقدي")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${fmt(i.total)}</td><td style="border:1px solid #cbd5e1;padding:4px;">${fmt(i.paid_amount)}</td><td style="border:1px solid #cbd5e1;padding:4px;">${fmt(Math.max(0,Number(i.total||0)-Number(i.paid_amount||0)))}</td></tr>`)));
  }
  if (selected.has("collections")) {
    const byCollector = {};
    data.collections.forEach((x) => {
      const k = x.created_by_name || "المدير العام";
      byCollector[k] = (byCollector[k] || 0) + Number(x.amount || 0);
    });
    const colSummary = Object.keys(byCollector).length
      ? `<p style="font-size:11.5px;margin:0 0 6px;background:#f8fafc;padding:5px 8px;border-radius:6px;border:1px solid #e2e8f0;"><b>توزيع التحصيل حسب المستخدم:</b> ` +
        Object.entries(byCollector).map(([nm, tot]) => `<span style="margin-left:12px;">${esc(nm)}: <b>${fmt(tot)} ${curr}</b></span>`).join(" | ") + `</p>`
      : "";
    body += sec(`💵 التحصيلات والسندات (${fmt(t.colTotal)} ${curr})`,
      colSummary +
      tbl(["السند", "العميل", "المحصّل", "الوردية", "المبلغ", "البيان"], data.collections.map(x=>`<tr><td style="border:1px solid #cbd5e1;padding:4px;">#${x.id}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(x.party_name||"")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(x.created_by_name||"المدير العام")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${x.shift_id?"#"+x.shift_id:"—"}</td><td style="border:1px solid #cbd5e1;padding:4px;">${fmt(x.amount)}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(x.description||"")}</td></tr>`)));
  }
  if (selected.has("expenses")) {
    body += sec(`💸 المصروفات والمدفوعات (${fmt(t.expTotal + t.payTotal)} ${curr})`,
      tbl(["البند", "المبلغ", "التاريخ"], [
        ...data.dayExps.map(x=>`<tr><td style="border:1px solid #cbd5e1;padding:4px;">${esc(x.title||x.category||"مصروف")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${fmt(x.amount)}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(x.date||"")}</td></tr>`),
        ...data.payments.map(x=>`<tr><td style="border:1px solid #cbd5e1;padding:4px;">دفعة: ${esc(x.party_name||"")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${fmt(x.amount)}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(x.date||"")}</td></tr>`)
      ]));
  }
  if (selected.has("purchases")) {
    body += sec(`📦 المشتريات (${fmt(t.purchTotal)} ${curr})`,
      tbl(["الفاتورة", "المورد", "الصافي", "المدفوع"], data.purchases.map(i=>`<tr><td style="border:1px solid #cbd5e1;padding:4px;">${esc(i.invoice_no||i.id)}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(i.party_name||"نقدي")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${fmt(i.total)}</td><td style="border:1px solid #cbd5e1;padding:4px;">${fmt(i.paid_amount)}</td></tr>`)));
  }
  if (selected.has("debtors")) {
    body += sec(`⚠️ العملاء ذوو الرصيد المستحق (${fmt(t.debtorsTotal)} ${curr})`,
      tbl(["العميل", "الهاتف", "الرصيد"], data.debtors.slice(0, 40).map(p=>`<tr><td style="border:1px solid #cbd5e1;padding:4px;">${esc(p.name||"")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${esc(p.phone||"")}</td><td style="border:1px solid #cbd5e1;padding:4px;">${fmt(p.balance)}</td></tr>`)));
  }

  return `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>تقرير المدقق الليلي ${data.date}</title></head>
  <body style="font-family:sans-serif;color:#0f172a;padding:14px;">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0ea5a4;padding-bottom:8px;margin-bottom:10px;">
      <div>
        <h2 style="margin:0;font-size:18px;">${esc(shop)}</h2>
        <div style="font-size:12px;color:#475569;">تقرير المدقق الليلي (Night Audit) • التاريخ: <b>${data.date}</b> • الوقت: <b>${getLocalTimeStr()}</b></div>
        <div style="font-size:12px;color:#475569;">المدقق: <b>${esc(auditor)}</b></div>
      </div>
      ${logo ? `<img src="${logo}" style="width:52px;height:52px;border-radius:10px;" />` : ""}
    </div>
    ${body}
    <div style="margin-top:16px;text-align:center;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:6px;">مركز بذرة نجاح للإستشارات والخدمات الزراعية</div>
  </body></html>`;
}

async function executeNightAudit(doClose, doPrint) {
  if (!canAccessNightAudit()) { toast("⛔ صلاحية المدير أو المحاسب فقط"); return; }
  const data = window.__NA_DATA__ || await fetchNightAuditData(todayISO());
  const selected = new Set();
  document.querySelectorAll("#naReportChecks input[type=checkbox]").forEach((cb) => {
    if (cb.checked) selected.add(cb.value);
  });
  if (doPrint && !selected.size) {
    toast("اختر تقريراً واحداً على الأقل للطباعة");
    return;
  }
  if (doClose) {
    try {
      await api("/api/day-close", {
        method: "POST",
        body: JSON.stringify({ date: data.date, auto: false }),
      });
      toast(`🔒 تم اعتماد المدقق الليلي وإقفال يوم ${data.date}`);
      await updateActiveUserBanner();
    } catch (e) {
      toast("تعذر اعتماد الإقفال: " + (e.message || e));
      return;
    }
  }
  if (doPrint) {
    const html = buildNightAuditPdfHtml(data, selected);
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
      window.DaftarNativeBridge.printHtml(html, `Daftar_NightAudit_${data.date}`);
    } else {
      const w = window.open("", "_blank");
      if (w) { w.document.write(html); w.document.close(); w.print(); }
    }
  }
  if (doClose) closeModal("gnInfoModal");
}

window.openNightAuditModal = openNightAuditModal;
window.naCloseSingleShift = naCloseSingleShift;
window.executeNightAudit = executeNightAudit;


async function runAccountingReconcile() {
  if (!canAccessNightAudit()) { toast("⛔ صلاحية المدير أو المحاسب فقط"); return; }
  const box = document.getElementById("naReconcileBox");
  if (!box) return;
  box.style.display = "block";
  box.innerHTML = "جاري فحص سلامة الحسابات والفواتير والمخزون...";
  try {
    const res = await api("/api/audit/reconcile");
    const icon = (st) => st === "ok" ? "🟢" : (st === "warn" ? "🟡" : "🔴");
    const borderCol = res.overall === "ok" ? "#10b981" : (res.overall === "warn" ? "#f59e0b" : "#ef4444");
    box.style.borderColor = borderCol;
    box.innerHTML =
      `<div style="font-weight:800;margin-bottom:4px;">${icon(res.overall)} نتيجة المطابقة المحاسبية (${res.overall === "ok" ? "سليم بالكامل" : (res.overall === "warn" ? "تحذيرات بسيطة" : "توجد فروقات")})</div>` +
      (res.checks || []).map((c) => `<div>${icon(c.status)} ${esc(c.label)}: <b>${c.count}</b></div>`).join("") +
      ((res.issues && res.issues.length) ? `<div style="margin-top:6px;padding-top:6px;border-top:1px dashed var(--border,#334155);color:#f59e0b;">${res.issues.map((m) => "• " + esc(m)).join("<br>")}</div>` : "");
  } catch (e) {
    box.innerHTML = "تعذر إجراء الفحص: " + esc(e.message || e);
  }
}
window.runAccountingReconcile = runAccountingReconcile;


// =========================================================================
// v95-PRO: Restore Backup from Google Drive (OAuth Token or Connected Account)
// =========================================================================
async function restoreFromGoogleDrive() {
  let token = (document.getElementById("setGdriveToken")?.value || (STATE.settings && STATE.settings.gdrive_token) || "").trim();
  if (!token) {
    toast("أدخل رمز Google Drive Access Token أو اربط حسابك أولاً");
    return;
  }
  try {
    toast("⏳ جاري البحث عن نسخك الاحتياطية في Google Drive...");
    const q = encodeURIComponent("name contains 'daftar_backup' and trashed = false");
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=15&fields=files(id,name,modifiedTime,size)`;
    const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!resp.ok) {
      throw new Error(`فشل الاتصال بـ Google Drive (HTTP ${resp.status}) — جدّد التوكن أو أعد ربط الحساب`);
    }
    const data = await resp.json();
    const files = Array.isArray(data.files) ? data.files : [];
    const tEl = document.getElementById("gnInfoModalTitle");
    const bEl = document.getElementById("gnInfoModalBody");
    if (!tEl || !bEl) return;
    tEl.textContent = "☁️ استعادة نسخة من Google Drive";
    if (!files.length) {
      bEl.innerHTML = `<div class="empty">لم يتم العثور على ملفات <code>daftar_backup*.json</code> في Google Drive.</div>`;
      openModal("gnInfoModal");
      return;
    }
    window.__GDRIVE_LAST_TOKEN__ = token;
    bEl.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;max-height:65vh;overflow-y:auto;">
      <div class="text-muted" style="font-size:12px;">اختر النسخة التي تريد استعادتها (سيتم التحقق من التشفير وحفظ جميع الجداول):</div>
      ${files.map((f) => {
        let dt = String(f.modifiedTime || "").replace("T", " ").slice(0, 16);
        try {
          const dObj = new Date(f.modifiedTime);
          if (!Number.isNaN(dObj.getTime())) {
            const pad = (n) => String(n).padStart(2, "0");
            dt = `${dObj.getFullYear()}-${pad(dObj.getMonth() + 1)}-${pad(dObj.getDate())} ${pad(dObj.getHours())}:${pad(dObj.getMinutes())}`;
          }
        } catch (e) {}
        const kb = f.size ? `${Math.max(1, Math.round(Number(f.size) / 1024))} KB` : "—";
        return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px;border-radius:10px;background:var(--bg,#07111e);border:1px solid var(--border,#334155);">
          <div style="min-width:0;flex:1;">
            <div style="font-weight:700;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" dir="ltr">${esc(f.name || "backup.json")}</div>
            <div class="text-muted" style="font-size:11px;">🕒 ${esc(dt)} • 💾 ${kb}</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="downloadAndRestoreGdriveFile('${esc(f.id)}', '${esc(f.name || "backup.json")}')">استعادة</button>
        </div>`;
      }).join("")}
    </div>`;
    openModal("gnInfoModal");
  } catch (e) {
    toast("تعذر جلب النسخ من Drive: " + (e.message || e));
  }
}

async function downloadAndRestoreGdriveFile(fileId, fileName) {
  const token = window.__GDRIVE_LAST_TOKEN__ || (document.getElementById("setGdriveToken")?.value || "").trim();
  if (!token) { toast("انتهت صلاحية التوكن — أعد المحاولة"); return; }
  if (!confirm(`هل أنت متأكد من استعادة النسخة:
${fileName}
سيتم استبدال البيانات الحالية مع الحفاظ على ترخيص هذا الجهاز.`)) return;
  try {
    toast("⏳ جاري تحميل النسخة من Google Drive...");
    const resp = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok) throw new Error(`فشل تحميل الملف (HTTP ${resp.status})`);
    const rawText = await resp.text();
    if (typeof window.offlineRestoreRawJson === "function") {
      window.offlineRestoreRawJson(rawText);
    } else {
      throw new Error("دالة الاستعادة غير متاحة");
    }
  } catch (e) {
    toast("فشلت الاستعادة من Drive: " + (e.message || e));
  }
}
window.restoreFromGoogleDrive = restoreFromGoogleDrive;
window.downloadAndRestoreGdriveFile = downloadAndRestoreGdriveFile;


// =========================================================================
// v96-PRO: App-Themed Confirmation Modal (replaces jarring native confirm())
// =========================================================================
function daftarConfirm(message, opts) {
  return new Promise((resolve) => {
    const o = opts || {};
    const isDanger = o.danger !== false;
    const title = o.title || (isDanger ? "⚠️ تأكيد الحذف" : "تأكيد الإجراء");
    const confirmText = o.confirmText || (isDanger ? "🗑️ نعم، حذف" : "تأكيد");
    const cancelText = o.cancelText || "إلغاء";

    let ov = document.getElementById("daftarConfirmOverlay");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "daftarConfirmOverlay";
      ov.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,0.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:18px;direction:rtl;";
      document.body.appendChild(ov);
    }
    ov.innerHTML = `
      <div style="width:100%;max-width:360px;background:var(--card,#0f172a);border:1px solid ${isDanger ? "rgba(239,68,68,0.55)" : "var(--border,#334155)"};border-radius:16px;padding:18px 16px;box-shadow:0 20px 50px rgba(0,0,0,0.45);color:var(--text,#f8fafc);font-family:inherit;text-align:center;">
        <div style="font-size:16px;font-weight:800;margin-bottom:8px;color:${isDanger ? "#f87171" : "var(--primary,#0ea5a4)"};">${esc(title)}</div>
        <div style="font-size:13.5px;line-height:1.7;color:var(--text,#e2e8f0);margin-bottom:16px;white-space:pre-line;">${esc(message)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" id="dcCancelBtn" class="btn btn-secondary" style="min-height:42px;font-weight:700;border-radius:10px;">${esc(cancelText)}</button>
          <button type="button" id="dcOkBtn" class="btn ${isDanger ? "btn-danger" : "btn-primary"}" style="min-height:42px;font-weight:800;border-radius:10px;">${esc(confirmText)}</button>
        </div>
      </div>`;
    ov.style.display = "flex";
    const done = (val) => {
      ov.style.display = "none";
      resolve(val);
    };
    document.getElementById("dcCancelBtn").onclick = () => done(false);
    document.getElementById("dcOkBtn").onclick = () => done(true);
    ov.onclick = (e) => { if (e.target === ov) done(false); };
  });
}
window.daftarConfirm = daftarConfirm;
