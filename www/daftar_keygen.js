/* =========================================================================
 * دفتري (Daftar) v1.98-PRO — Owner-Only ECDSA P-256 Keygen (GNEC1)
 * Integrated from galaxy_keygen_apk_v3_pro.zip
 * Protected by: admin role check + local owner PIN gate
 * ========================================================================= */
(function () {
  "use strict";

  const PRIVATE_JWK = {
    kty: "EC",
    crv: "P-256",
    x: "no_hiQfDMOyUBVtxl95HFLQikUCB3JsZCj9S-gvULBo",
    y: "Hd41aTnm9XpbHSYMfyrXO1K8084jPbPHl4exQ249ZZo",
    d: "f7zD8fNT2rzi0e1HsDLVHfgAwTRB1nDQExpnyB547K4",
  };
  const PLAN_DAYS = { M: 30, Y: 365, L: 0 };
  const PLAN_LABELS = { M: "شهري (30 يوماً)", Y: "سنوي (365 يوماً)", L: "دائم مدى الحياة" };
  const LOG_KEY = "gn_keygen_logs_v2";
  const PIN_KEY = "gn_keygen_pin_v2";

  let _kgPlan = "Y";
  let _kgLastMsg = "";
  let _kgUnlocked = false;

  function esc(s) {
    return typeof window.esc === "function"
      ? window.esc(s)
      : String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function toast(m) {
    if (typeof window.toast === "function") window.toast(m);
    else console.log("[KEYGEN]", m);
  }
  function fmtDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function b64urlBytes(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64urlStr(str) {
    return b64urlBytes(new TextEncoder().encode(str));
  }
  function trimIntDer(raw) {
    let i = 0;
    while (i < raw.length - 1 && raw[i] === 0) i++;
    const slice = raw.slice(i);
    if (slice[0] & 0x80) {
      const out = new Uint8Array(slice.length + 1);
      out[0] = 0;
      out.set(slice, 1);
      return out;
    }
    return slice;
  }
  function p1363ToDer(sigBytes) {
    const r = trimIntDer(sigBytes.slice(0, 32));
    const s = trimIntDer(sigBytes.slice(32, 64));
    const totalLen = 2 + r.length + 2 + s.length;
    const der = new Uint8Array(2 + totalLen);
    let pos = 0;
    der[pos++] = 0x30;
    der[pos++] = totalLen;
    der[pos++] = 0x02;
    der[pos++] = r.length;
    der.set(r, pos);
    pos += r.length;
    der[pos++] = 0x02;
    der[pos++] = s.length;
    der.set(s, pos);
    return der;
  }
  function normalizeWa(p) {
    let d = String(p || "").replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/\D/g, "");
    if (d.startsWith("00")) d = d.slice(2);
    if (d.length === 10 && d.startsWith("07")) d = "967" + d.slice(1);
    else if (d.length === 9 && d.startsWith("7")) d = "967" + d;
    return d;
  }
  function loadLogs() {
    try { return JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); } catch (e) { return []; }
  }
  function saveLogs(arr) {
    try { localStorage.setItem(LOG_KEY, JSON.stringify(arr)); } catch (e) {}
  }

  function ensureKgModal() {
    let bg = document.getElementById("kgHostModal");
    if (!bg) {
      bg = document.createElement("div");
      bg.id = "kgHostModal";
      bg.className = "modal-backdrop";
      bg.onclick = function (e) { if (e.target === bg) closeKgModal(); };
      bg.innerHTML = `<div class="modal" style="max-width:600px;width:96%;max-height:92vh;overflow-y:auto;">
        <div class="modal-header">
          <h3 class="modal-title" id="kgHostModalTitle">🔑 مولّد مفاتيح التفعيل (ECDSA P-256)</h3>
          <button type="button" class="icon-btn" onclick="window.closeDaftarKeygen()">✕</button>
        </div>
        <div class="modal-body" id="kgHostModalBody" style="padding:12px;"></div>
      </div>`;
      document.body.appendChild(bg);
    }
    return { bg, bodyEl: document.getElementById("kgHostModalBody") };
  }
  function openKgModal(html) {
    const { bg, bodyEl } = ensureKgModal();
    if (bodyEl) bodyEl.innerHTML = html;
    if (typeof window.openModal === "function") window.openModal("kgHostModal");
    else { bg.classList.add("open"); bg.style.display = "flex"; }
  }
  function closeKgModal() {
    const bg = document.getElementById("kgHostModal");
    if (typeof window.closeModal === "function" && bg) window.closeModal("kgHostModal");
    else if (bg) { bg.classList.remove("open"); bg.style.display = "none"; }
  }
  window.closeDaftarKeygen = closeKgModal;

  async function isOwnerAdmin() {
    try {
      const r = await window.fetch("/api/auth/status");
      const d = await r.json();
      if (!d || !d.logged_in || !d.user) return false;
      return String(d.user.role || "").toLowerCase() === "admin";
    } catch (e) {
      return false;
    }
  }

  function buildTabs(active) {
    const tabs = [
      ["issue", "⚡ إصدار مفتاح"],
      ["history", "📋 السجل والتصدير"],
      ["security", "🔒 الأمان والقفل"],
    ];
    return `<div style="display:flex;gap:5px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border,#334155);">
      ${tabs.map(([k, lbl]) => `<button type="button" class="btn ${active === k ? "btn-primary" : "btn-secondary"} btn-sm" style="flex:1;font-size:11.5px;font-weight:800;" onclick="window.openDaftarKeygen('${k}')">${lbl}</button>`).join("")}
    </div>`;
  }

  window.openDaftarKeygen = async function (tab) {
    const adminOk = await isOwnerAdmin();
    if (!adminOk) {
      toast("⛔ هذا القسم مخصص لمالك النظام (المدير العام) فقط");
      return;
    }
    const savedPin = localStorage.getItem(PIN_KEY) || "";
    if (savedPin && !_kgUnlocked) {
      openKgModal(`
        <div style="text-align:center;padding:18px 8px;display:flex;flex-direction:column;gap:12px;">
          <div style="font-size:34px;">🔐</div>
          <div style="font-weight:900;font-size:15px;">مولّد المفاتيح محمي برمز المالك (PIN)</div>
          <input id="kgPinUnlockInp" type="password" inputmode="numeric" class="input" placeholder="••••" style="text-align:center;font-size:22px;letter-spacing:8px;max-width:220px;margin:0 auto;" />
          <button type="button" class="btn btn-primary" style="max-width:220px;margin:0 auto;width:100%;min-height:42px;font-weight:800;" onclick="window.kgUnlockPin()">فتح القسم</button>
        </div>`);
      return;
    }

    const active = tab || "issue";
    let body = "";

    if (active === "issue") {
      const defExp = fmtDate(new Date(Date.now() + 365 * 86400000));
      body = `
        <div style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.4);color:#f59e0b;border-radius:8px;padding:7px 9px;font-size:11px;margin-bottom:8px;">
          ⚠️ <b>تنبيه أمني للمالك:</b> هذا القسم يوقّع بمفتاح ECDSA P-256 خاص بصيغة <code>GNEC1</code>. لا توزّع هذه النسخة للعملاء دون إزالة المفتاح الخاص أو فصل تطبيق المولّد.
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <label style="font-size:11.5px;">كود الجهاز (Device ID) *
            <div style="display:flex;gap:6px;margin-top:3px;">
              <input id="kgDevId" class="input" dir="ltr" placeholder="GN-XXXX-XXXX" style="text-transform:uppercase;font-weight:800;letter-spacing:1px;" />
              <button type="button" class="btn btn-secondary btn-sm" onclick="window.kgPasteDevId()">📋 لصق</button>
            </div>
          </label>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
            ${["M", "Y", "L"].map((p) => `
              <button type="button" class="btn ${_kgPlan === p ? "btn-primary" : "btn-secondary"} btn-sm" style="padding:8px 4px;font-size:11px;font-weight:800;" onclick="window.kgSelectPlan('${p}')">
                ${p === "M" ? "شهري<br><small>30 يوماً</small>" : (p === "Y" ? "سنوي<br><small>365 يوماً</small>" : "دائم<br><small>مدى الحياة</small>")}
              </button>`).join("")}
          </div>
          <label style="font-size:11.5px;">تاريخ الانتهاء المخصص (يُستخدم للشهري/السنوي)
            <input id="kgExpDate" type="date" class="input" value="${defExp}" style="margin-top:3px;" ${_kgPlan === "L" ? "disabled" : ""} />
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <label style="font-size:11.5px;">اسم العميل / المحل<input id="kgCustName" class="input" placeholder="مثال: متجر النور" style="margin-top:3px;" /></label>
            <label style="font-size:11.5px;">رقم الواتساب<input id="kgCustPhone" class="input" dir="ltr" placeholder="77XXXXXXX" style="margin-top:3px;" /></label>
          </div>
          <label style="font-size:11.5px;">العنوان (اختياري)<input id="kgCustAddr" class="input" placeholder="المدينة / الشارع" style="margin-top:3px;" /></label>
          <button type="button" class="btn btn-primary" style="width:100%;min-height:44px;font-size:14px;font-weight:900;" onclick="window.kgGenerateKey()">🔐 توليد مفتاح التفعيل (GNEC1)</button>
          <div id="kgResultBox" style="display:none;border:1px solid #10b981;background:rgba(16,185,129,0.08);border-radius:10px;padding:10px;">
            <div style="font-weight:800;font-size:12px;color:#10b981;margin-bottom:5px;">✅ تم التوليد بنجاح</div>
            <textarea id="kgTokenOut" readonly dir="ltr" class="input" style="min-height:76px;font-size:11px;font-family:monospace;word-break:break-all;"></textarea>
            <div id="kgMetaOut" class="text-muted" style="font-size:11px;margin:6px 0;"></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <button type="button" class="btn btn-secondary btn-sm" onclick="window.kgCopyToken()">📋 نسخ المفتاح</button>
              <button type="button" class="btn btn-primary btn-sm" onclick="window.kgSendWa()">💬 إرسال واتساب</button>
            </div>
          </div>
        </div>`;
    }

    if (active === "history") {
      const list = loadLogs();
      const rows = list.slice(0, 50).map((x) => `
        <div style="border:1px solid var(--border,#334155);border-radius:8px;padding:8px;margin-bottom:6px;font-size:11px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <b>${esc(x.name || "عميل")}</b>
            <span class="badge badge-credit" style="font-size:9.5px;">${esc(PLAN_LABELS[x.plan] || x.plan)}</span>
          </div>
          <div class="text-muted" style="font-size:10.5px;margin:3px 0;">
            جهاز: <code dir="ltr">${esc(x.device_id)}</code> • انتهاء: <b>${esc(x.expires_at || "دائم")}</b> • إصدار: ${esc(x.issued_at || "")}
          </div>
          <div style="display:flex;gap:5px;">
            <button type="button" class="btn btn-secondary btn-sm" style="padding:3px 8px;font-size:10px;" onclick="window.kgCopyById(${x.id})">📋 نسخ</button>
            <button type="button" class="btn btn-primary btn-sm" style="padding:3px 8px;font-size:10px;" onclick="window.kgWaById(${x.id})">💬 واتساب</button>
          </div>
        </div>`).join("") || `<div class="text-muted" style="text-align:center;padding:18px;">لا توجد مفاتيح صادرة بعد.</div>`;

      body = `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;">
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">شهري</div><div style="font-size:16px;font-weight:900;">${list.filter((x) => x.plan === "M").length}</div></div>
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">سنوي</div><div style="font-size:16px;font-weight:900;color:#0ea5e9;">${list.filter((x) => x.plan === "Y").length}</div></div>
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">دائم</div><div style="font-size:16px;font-weight:900;color:#10b981;">${list.filter((x) => x.plan === "L").length}</div></div>
        </div>
        <div style="display:flex;gap:6px;margin-bottom:8px;">
          <button type="button" class="btn btn-secondary btn-sm" style="flex:1;" onclick="window.kgExportCsv()">📥 تصدير CSV</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="window.kgClearLogs()">🗑️ مسح السجل</button>
        </div>
        <div style="max-height:46vh;overflow-y:auto;">${rows}</div>`;
    }

    if (active === "security") {
      const hasPin = !!localStorage.getItem(PIN_KEY);
      body = `
        <div style="display:flex;flex-direction:column;gap:8px;font-size:12px;">
          <div style="border:1px solid var(--border,#334155);border-radius:8px;padding:10px;">
            <div style="font-weight:800;margin-bottom:6px;">قفل قسم المولّد برمز PIN إضافي للمالك</div>
            <div style="color:${hasPin ? "#10b981" : "#94a3b8"};font-size:11px;margin-bottom:8px;">الحالة: ${hasPin ? "✅ مفعّل" : "غير مفعّل"}</div>
            <div style="display:flex;gap:6px;">
              <input id="kgPinSetInp" type="password" inputmode="numeric" class="input" placeholder="4 إلى 8 أرقام" />
              <button type="button" class="btn btn-primary btn-sm" onclick="window.kgSavePin()">حفظ</button>
            </div>
            ${hasPin ? `<button type="button" class="btn btn-danger btn-sm" style="margin-top:8px;width:100%;" onclick="window.kgRemovePin()">إزالة رمز PIN</button>` : ""}
          </div>
          <div style="border:1px solid var(--border,#334155);border-radius:8px;padding:10px;line-height:1.7;font-size:11px;" class="text-muted">
            • <b>الخوارزمية:</b> ECDSA P-256 (SHA-256)<br>
            • <b>الصيغة:</b> <code dir="ltr">GNEC1.&lt;payload&gt;.&lt;DER_signature&gt;</code><br>
            • <b>الربط:</b> يرتبط المفتاح بكود الجهاز + الباقة + تاريخ الانتهاء + بيانات العميل.
          </div>
        </div>`;
    }

    openKgModal(buildTabs(active) + body);
  };

  window.kgSelectPlan = function (p) {
    _kgPlan = p;
    window.openDaftarKeygen("issue");
    setTimeout(() => {
      const inp = document.getElementById("kgExpDate");
      if (inp && p !== "L") {
        inp.value = fmtDate(new Date(Date.now() + (PLAN_DAYS[p] || 365) * 86400000));
      }
    }, 30);
  };
  window.kgPasteDevId = async function () {
    try {
      const txt = (await navigator.clipboard.readText()).trim().toUpperCase();
      const inp = document.getElementById("kgDevId");
      if (inp && txt) { inp.value = txt; toast("تم لصق كود الجهاز"); }
    } catch (e) { toast("الصق كود الجهاز يدوياً"); }
  };
  window.kgUnlockPin = function () {
    const val = (document.getElementById("kgPinUnlockInp")?.value || "").trim();
    if (val && val === localStorage.getItem(PIN_KEY)) {
      _kgUnlocked = true;
      window.openDaftarKeygen("issue");
    } else {
      toast("❌ رمز PIN غير صحيح");
    }
  };
  window.kgSavePin = function () {
    const val = (document.getElementById("kgPinSetInp")?.value || "").trim();
    if (!/^\d{4,8}$/.test(val)) return toast("⚠️ أدخل من 4 إلى 8 أرقام");
    localStorage.setItem(PIN_KEY, val);
    _kgUnlocked = true;
    toast("✅ تم تفعيل رمز PIN لقسم المولّد");
    window.openDaftarKeygen("security");
  };
  window.kgRemovePin = function () {
    localStorage.removeItem(PIN_KEY);
    _kgUnlocked = false;
    toast("تمت إزالة رمز PIN");
    window.openDaftarKeygen("security");
  };

  function buildWaMsg(rec) {
    const expTxt = rec.expires_at || "دائم مدى الحياة";
    return `السلام عليكم ${rec.name || "عميلنا العزيز"}،\nتم إصدار مفتاح التفعيل الرسمي لتطبيق «دفتري — جلاكسي تك»:\nالباقة: ${PLAN_LABELS[rec.plan] || rec.plan}\nالانتهاء: ${expTxt}\nكود الجهاز: ${rec.device_id}\n\nمفتاح التفعيل (انسخه كاملاً كما هو):\n${rec.token}`;
  }

  window.kgGenerateKey = async function () {
    if (!window.crypto || !window.crypto.subtle) return toast("⚠️ Web Crypto غير متاح");
    const dev = (document.getElementById("kgDevId")?.value || "").trim().toUpperCase().replace(/\s+/g, "");
    if (!dev || dev.length < 4) return toast("⚠️ أدخل كود الجهاز أولاً");
    const name = (document.getElementById("kgCustName")?.value || "").trim();
    const phone = (document.getElementById("kgCustPhone")?.value || "").trim();
    const addr = (document.getElementById("kgCustAddr")?.value || "").trim();
    const now = new Date();
    const customExp = (document.getElementById("kgExpDate")?.value || "").trim();
    const exp = _kgPlan === "L" ? "" : (customExp || fmtDate(new Date(now.getTime() + PLAN_DAYS[_kgPlan] * 86400000)));
    const payload = { a: addr, d: dev, e: exp, i: fmtDate(now), n: name, p: _kgPlan, ph: phone, v: 1 };
    const pB64 = b64urlStr(JSON.stringify(payload));
    const keyObj = await window.crypto.subtle.importKey("jwk", PRIVATE_JWK, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const rawSig = new Uint8Array(await window.crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keyObj, new TextEncoder().encode(pB64)));
    const token = `GNEC1.${pB64}.${b64urlBytes(p1363ToDer(rawSig))}`;
    const rec = { id: Date.now(), device_id: dev, plan: _kgPlan, name, phone, address: addr, issued_at: fmtDate(now), expires_at: exp, token };
    const logs = loadLogs();
    logs.unshift(rec);
    saveLogs(logs.slice(0, 500));
    _kgLastMsg = buildWaMsg(rec);
    const box = document.getElementById("kgResultBox");
    const out = document.getElementById("kgTokenOut");
    const meta = document.getElementById("kgMetaOut");
    if (box) box.style.display = "block";
    if (out) out.value = token;
    if (meta) meta.textContent = `الباقة: ${PLAN_LABELS[_kgPlan]} • الجهاز: ${dev} • الانتهاء: ${exp || "دائم مدى الحياة"}`;
    toast("✅ تم توليد مفتاح التفعيل وحفظه في السجل");
  };

  window.kgCopyToken = function () {
    const t = document.getElementById("kgTokenOut")?.value || "";
    if (!t) return;
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast("تم نسخ المفتاح")).catch(() => toast("انسخ يدوياً"));
  };
  window.kgSendWa = function () {
    if (!_kgLastMsg) return toast("ولّد مفتاحاً أولاً");
    const ph = normalizeWa(document.getElementById("kgCustPhone")?.value || "");
    const url = ph ? `https://wa.me/${ph}?text=${encodeURIComponent(_kgLastMsg)}` : `https://wa.me/?text=${encodeURIComponent(_kgLastMsg)}`;
    try { window.open(url, "_blank"); } catch (e) { location.href = url; }
  };
  window.kgCopyById = function (id) {
    const rec = loadLogs().find((x) => Number(x.id) === Number(id));
    if (rec && navigator.clipboard) navigator.clipboard.writeText(rec.token).then(() => toast("تم نسخ المفتاح"));
  };
  window.kgWaById = function (id) {
    const rec = loadLogs().find((x) => Number(x.id) === Number(id));
    if (!rec) return;
    const ph = normalizeWa(rec.phone || "");
    const url = ph ? `https://wa.me/${ph}?text=${encodeURIComponent(buildWaMsg(rec))}` : `https://wa.me/?text=${encodeURIComponent(buildWaMsg(rec))}`;
    try { window.open(url, "_blank"); } catch (e) { location.href = url; }
  };
  window.kgExportCsv = function () {
    const rows = [["device_id", "plan", "name", "phone", "address", "issued_at", "expires_at", "token"]];
    loadLogs().forEach((x) => rows.push([x.device_id, x.plan, x.name, x.phone, x.address, x.issued_at, x.expires_at || "lifetime", x.token]));
    const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `daftar_keys_${fmtDate(new Date())}.csv`;
    a.click();
  };
  window.kgClearLogs = async function () {
    const ok = typeof window.daftarConfirm === "function"
      ? await window.daftarConfirm("مسح سجل المفاتيح الصادرة نهائياً؟", { danger: true })
      : confirm("مسح سجل المفاتيح الصادرة نهائياً؟");
    if (!ok) return;
    localStorage.removeItem(LOG_KEY);
    toast("تم مسح السجل");
    window.openDaftarKeygen("history");
  };
})();
