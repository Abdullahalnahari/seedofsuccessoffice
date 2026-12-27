/* =========================================================================
 * دفتري (Daftar) v1.97-PRO — Integrated Human Resources (HR) Module (Ported from ELWA v1.72-PRO)
 * Dashboard, Employees (4x6 Photo + ID Card), Attendance, Leaves,
 * Advances, Deductions/Bonuses, Automated Payroll & PDF Reports.
 * ========================================================================= */
(function () {
  "use strict";

  const HR_STATUS_LABELS = {
    active: "نشط",
    leave: "في إجازة",
    suspended: "موقوف",
    terminated: "منتهي الخدمة"
  };
  const LEAVE_TYPES = {
    annual: "سنوية",
    sick: "مرضية",
    emergency: "طارئة",
    unpaid: "بدون راتب"
  };
  const ATT_STATUS = {
    present: "حاضر",
    late: "متأخر",
    absent: "غائب",
    leave: "إجازة"
  };

  function esc(s) {
    return typeof window.esc === "function"
      ? window.esc(s)
      : String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function fmt(n) {
    return typeof window.fmt === "function" ? window.fmt(n) : Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  function toast(m) {
    if (typeof window.toast === "function") window.toast(m);
    else console.log("[HR]", m);
  }
  function cur() {
    try { return (window.STATE && window.STATE.settings && window.STATE.settings.currency) || "ر.ي"; } catch (e) { return "ر.ي"; }
  }
  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function currentMonthIso() {
    return todayIso().slice(0, 7);
  }

  async function hrApi(path, opts) {
    const o = Object.assign({ method: "GET", headers: { "Content-Type": "application/json" } }, opts || {});
    if (o.body && typeof o.body === "object") o.body = JSON.stringify(o.body);
    const r = await window.fetch(path, o);
    const data = await r.json().catch(() => ({ ok: false, error: "استجابة غير صالحة" }));
    if (!r.ok && (!data || data.ok === false)) {
      throw new Error((data && data.error) || `HTTP ${r.status}`);
    }
    return data;
  }

  function compressImageFile(file, maxW, maxH, quality) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve("");
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("تعذّر قراءة الصورة"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("ملف الصورة غير صالح"));
        img.onload = () => {
          let w = img.width, h = img.height;
          const ratio = Math.min(maxW / w, maxH / h, 1);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality || 0.72));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function daysBetween(start, end) {
    const a = Date.parse(start), b = Date.parse(end);
    if (isNaN(a) || isNaN(b) || b < a) return 1;
    return Math.round((b - a) / 86400000) + 1;
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    const t = Date.parse(dateStr);
    if (isNaN(t)) return null;
    const now = Date.parse(todayIso());
    return Math.round((t - now) / 86400000);
  }

  function elwaTafqeet(num) {
    num = Math.round(Number(num) || 0);
    if (num === 0) return "صفر ريال يمني لا غير";
    const ones = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة",
      "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
    const tens = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
    const hundreds = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];
    const chunk = (n) => {
      if (n === 0) return "";
      if (n < 20) return ones[n];
      if (n < 100) { const r = n % 10, t = Math.floor(n / 10); return r ? ones[r] + " و" + tens[t] : tens[t]; }
      const h = Math.floor(n / 100), rem = n % 100;
      return rem ? hundreds[h] + " و" + chunk(rem) : hundreds[h];
    };
    const parts = [];
    const m = Math.floor(num / 1000000), th = Math.floor((num % 1000000) / 1000), rest = num % 1000;
    if (m > 0) parts.push(m === 1 ? "مليون" : (m === 2 ? "مليونان" : (m <= 10 ? chunk(m) + " ملايين" : chunk(m) + " مليون")));
    if (th > 0) parts.push(th === 1 ? "ألف" : (th === 2 ? "ألفان" : (th <= 10 ? chunk(th) + " آلاف" : chunk(th) + " ألف")));
    if (rest > 0) parts.push(chunk(rest));
    return parts.join(" و") + " ريال يمني لا غير";
  }

  function cleanWaPhone(ph) {
    const d = String(ph || "").replace(/\D/g, "");
    if (!d) return "";
    if (d.startsWith("967")) return d;
    if (d.startsWith("7") && d.length === 9) return "967" + d;
    return d;
  }

  function printHtml(html, title, waText, waPhone) {
    const old = document.getElementById("elwaHrDocPreviewOverlay");
    if (old) old.remove();
    const ov = document.createElement("div");
    ov.id = "elwaHrDocPreviewOverlay";
    ov.style.cssText = "position:fixed;inset:0;z-index:99999;background:#e6edf5;display:flex;flex-direction:column;direction:rtl;";
    const bar = document.createElement("div");
    const _th = getReportTheme();
    bar.style.cssText = `display:flex;gap:6px;align-items:center;justify-content:space-between;padding:10px 12px;background:${_th.primary};color:#fff;box-shadow:0 4px 12px rgba(0,0,0,0.2);flex-wrap:wrap;`;
    bar.innerHTML = `
      <button type="button" id="hrDocBackBtn" style="padding:7px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.25);background:rgba(255,255,255,0.12);color:#fff;font-weight:800;font-size:12px;cursor:pointer;">↩️ رجوع للتطبيق</button>
      <div style="display:flex;gap:6px;">
        <button type="button" id="hrDocPrintBtn" style="padding:7px 13px;border-radius:10px;border:0;background:${_th.accent};color:#fff;font-weight:800;font-size:12px;cursor:pointer;">🖨️ حفظ PDF / طباعة</button>
        <button type="button" id="hrDocWaBtn" style="padding:7px 13px;border-radius:10px;border:0;background:#16a34a;color:#fff;font-weight:800;font-size:12px;cursor:pointer;">📲 واتساب</button>
      </div>`;
    const frame = document.createElement("iframe");
    frame.style.cssText = "flex:1;width:100%;border:0;background:#eef3f9;";
    ov.appendChild(bar);
    ov.appendChild(frame);
    document.body.appendChild(ov);
    const fdoc = frame.contentDocument || (frame.contentWindow && frame.contentWindow.document);
    if (fdoc) { fdoc.open(); fdoc.write(html); fdoc.close(); }

    bar.querySelector("#hrDocBackBtn").onclick = () => ov.remove();
    bar.querySelector("#hrDocPrintBtn").onclick = () => {
      if (typeof window.nativePrintElement === "function") {
        window.nativePrintElement(html, title || "HR_Report", false);
      } else if (frame.contentWindow) {
        frame.contentWindow.print();
      }
    };
    bar.querySelector("#hrDocWaBtn").onclick = () => {
      const ph = cleanWaPhone(waPhone);
      const txt = encodeURIComponent(waText || (title || "تقرير الموارد البشرية - جلاكسي تك"));
      const url = ph ? `https://wa.me/${ph}?text=${txt}` : `https://wa.me/?text=${txt}`;
      try { window.open(url, "_blank"); } catch (e) { location.href = url; }
    };
  }

  function getReportTheme() {
    if (typeof window.getDaftarReportStyle === "function") {
      const g = window.getDaftarReportStyle();
      return { primary: g.primary, accent: g.accent, gold: g.gold };
    }
    const def = { primary: "#0f2942", accent: "#0284c7", gold: "#d97706" };
    try {
      const raw = (localStorage.getItem("daftar_report_theme_v1") || localStorage.getItem("elwa_report_theme_v1"));
      if (!raw) return def;
      const t = JSON.parse(raw) || {};
      const ok = (c) => /^#[0-9a-fA-F]{6}$/.test(String(c || ""));
      return {
        primary: ok(t.primary) ? t.primary : def.primary,
        accent: ok(t.accent) ? t.accent : def.accent,
        gold: ok(t.gold) ? t.gold : def.gold
      };
    } catch (e) { return def; }
  }

  function hrSheetCss(pageSize) {
    const _t = getReportTheme();
    return `@page { size: ${pageSize || "A4 portrait"}; margin: 10mm; }
      * { box-sizing: border-box; }
      body { font-family: Tahoma, Arial, sans-serif; direction: rtl; background: #eef3f9; color: #1e293b; margin: 0; padding: 12px; font-size: 12px; }
      .sheet { max-width: 820px; margin: 0 auto; background: #fff; border: 1px solid #dce5ef; border-radius: 16px; overflow: hidden; box-shadow: 0 12px 28px -12px rgba(15,41,66,0.2); }
      .topbar { height: 6px; background: linear-gradient(90deg, ${_t.accent} 0%, ${_t.primary} 50%, ${_t.gold} 100%); }
      .hdr { background: ${_t.primary}; color: #fff; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
      .hdr h2 { margin: 0; font-size: 18px; }
      .hdr .sub { color: #bae6fd; font-size: 11.5px; margin-top: 3px; }
      .code-box { background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.2); border-radius: 10px; padding: 7px 12px; text-align: center; font-size: 11px; }
      .content { padding: 18px 22px; }
      .hero { display: flex; gap: 14px; align-items: center; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px; margin-bottom: 14px; }
      .photo4x6 { width: 92px; height: 120px; object-fit: cover; border-radius: 10px; border: 2px solid #cbd5e1; background: #fff; flex-shrink: 0; }
      .badge { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 10.5px; font-weight: 700; background: #e0f2fe; color: #075985; margin-left: 5px; }
      .badge-ok { background: #dcfce7; color: #166534; }
      .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 10px; }
      .kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px; text-align: center; }
      .kpi-dark { background: ${_t.primary}; color: #fff; border-color: ${_t.primary}; }
      .kpi .lbl { font-size: 10px; color: #64748b; font-weight: 700; }
      .kpi-dark .lbl { color: #bae6fd; }
      .kpi .val { font-size: 14px; font-weight: 900; margin-top: 2px; }
      .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
      .card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 12px; background: #f8fafc; }
      .card-title { font-size: 12px; font-weight: 800; color: ${_t.primary}; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 7px; }
      .row-kv { display: flex; justify-content: space-between; font-size: 11px; padding: 3px 0; border-bottom: 1px dotted #e2e8f0; }
      .row-kv:last-child { border-bottom: 0; }
      .row-kv span { color: #64748b; }
      table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11px; }
      th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: right; }
      th { background: #f1f5f9; color: ${_t.primary}; font-weight: 800; }
      .net-banner { background: linear-gradient(270deg, ${_t.primary} 0%, ${_t.accent} 100%); color: #fff; border-radius: 12px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; margin-top: 12px; }
      .sigs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-top: 28px; }
      .sig { border-top: 1.5px dashed #94a3b8; padding-top: 6px; text-align: center; font-size: 11px; font-weight: 700; color: #334155; margin-top: 20px; }
      .ftr { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 8px 22px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
      @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; border-radius: 8px; } }`;
  }

  
  function ensureHrHostModal() {
    let bg = document.getElementById("hrGenericModal");
    if (!bg) {
      bg = document.createElement("div");
      bg.id = "hrGenericModal";
      bg.className = "modal-backdrop";
      bg.onclick = function (e) { if (e.target === bg) hrCloseModal(); };
      bg.innerHTML = `<div class="modal" id="hrGenericModalBox" style="max-width:780px;width:96%;max-height:92vh;overflow-y:auto;">
        <div class="modal-header">
          <h3 class="modal-title" id="hrGenericModalTitle">الموارد البشرية (HR)</h3>
          <button type="button" class="icon-btn" id="btnCloseHrModal" onclick="window.daftarHrCloseModal()">✕</button>
        </div>
        <div class="modal-body" id="hrGenericModalBody" style="padding:12px;"></div>
      </div>`;
      document.body.appendChild(bg);
    }
    return {
      bg,
      box: document.getElementById("hrGenericModalBox"),
      titleEl: document.getElementById("hrGenericModalTitle"),
      bodyEl: document.getElementById("hrGenericModalBody"),
    };
  }
  function hrOpenModal(title, html, autofit) {
    const { bg, box, titleEl, bodyEl } = ensureHrHostModal();
    if (titleEl) titleEl.textContent = title || "الموارد البشرية (HR)";
    if (bodyEl) bodyEl.innerHTML = html || "";
    if (box) {
      box.style.maxWidth = autofit ? "98vw" : "780px";
      box.style.width = autofit ? "98vw" : "96%";
    }
    if (typeof window.openModal === "function") {
      window.openModal("hrGenericModal");
    } else {
      bg.classList.add("open");
      bg.style.display = "flex";
    }
  }
  function hrCloseModal() {
    const bg = document.getElementById("hrGenericModal");
    if (typeof window.closeModal === "function" && bg) {
      window.closeModal("hrGenericModal");
    } else if (bg) {
      bg.classList.remove("open");
      bg.style.display = "none";
    }
  }
  window.daftarHrCloseModal = hrCloseModal;

  function empName(emps, id) {
    const e = emps.find((x) => Number(x.id) === Number(id));
    return e ? e.full_name : `#${id}`;
  }

  function buildTabsBar(active) {
    const tabs = [
      ["timeline", "🗓️ التايم لاين"],
      ["dash", "📊 لوحة HR"],
      ["emps", "👤 الموظفون"],
      ["att", "🕒 الحضور"],
      ["leaves", "🏥 الإجازات"],
      ["adv", "💵 السلف والخصومات"],
      ["pay", "💰 الرواتب"],
      ["assets", "🎒 العهد"]
    ];
    return `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:8px;">` +
      tabs.map(([k, lbl]) =>
        `<button type="button" class="btn btn-sm ${active === k ? "btn-primary" : "btn-secondary"}" style="font-size:10.5px;padding:5px 8px;" onclick="window.elwaOpenHrHub('${k}')">${lbl}</button>`
      ).join("") + `</div>`;
  }

  window.elwaOpenHrHub = async function (tab, filterArg) {
    const activeTab = tab || "timeline";
    let ov;
    try {
      ov = await hrApi("/api/hr/overview");
    } catch (e) {
      toast("⛔ " + (e.message || e));
      return;
    }
    const emps = ov.employees || [];
    const atts = ov.attendance || [];
    const leaves = ov.leaves || [];
    const advs = ov.advances || [];
    const deds = ov.deductions || [];
    const payrolls = ov.payroll || [];
    const assets = ov.assets || [];
    const today = todayIso();
    const month = filterArg && /^\d{4}-\d{2}$/.test(filterArg) ? filterArg : currentMonthIso();

    let body = "";


    /* -------- TAB 0: MATRIX CALENDAR TIMELINE (Protel-style) -------- */
    if (activeTab === "timeline") {
      const [tY, tM] = month.split("-").map(Number);
      const daysInMonth = (tY && tM) ? new Date(tY, tM, 0).getDate() : 30;
      const dayLetters = ["ح", "ن", "ث", "ر", "خ", "ج", "س"]; // Sun..Sat
      const activeEmps = emps.filter((e) => (e.status || "active") !== "terminated");
      const statusCycle = { "": "present", present: "absent", absent: "sick", sick: "late", late: "annual", annual: "" };
      const cellMeta = {
        present: { bg: "#16a34a", fg: "#fff", lbl: "ح" },
        absent:  { bg: "#dc2626", fg: "#fff", lbl: "غ" },
        sick:    { bg: "#eab308", fg: "#111", lbl: "م" },
        late:    { bg: "#f97316", fg: "#fff", lbl: "ت" },
        annual:  { bg: "#0284c7", fg: "#fff", lbl: "س" },
        leave:   { bg: "#0284c7", fg: "#fff", lbl: "ج" }
      };

      const findDayStatus = (empId, dStr) => {
        const a = atts.find((x) => Number(x.emp_id) === Number(empId) && x.date === dStr);
        if (a && a.status) return a.status;
        const lv = leaves.find((l) => Number(l.emp_id) === Number(empId) && l.status === "approved" && l.start_date <= dStr && l.end_date >= dStr);
        if (lv) return lv.type === "sick" ? "sick" : "annual";
        return "";
      };

      let hdrCols = "";
      const dayPresentCounts = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const dtObj = new Date(tY, tM - 1, d);
        const dow = dtObj.getDay();
        const isFri = dow === 5;
        hdrCols += `<th style="min-width:26px;padding:3px 2px;text-align:center;font-size:9px;border:1px solid #475569;background:${isFri ? "#334155" : "#0f2942"};color:${isFri ? "#fbbf24" : "#fff"};">
          <div>${dayLetters[dow]}</div><div style="font-size:10px;font-weight:900;">${d}</div>
        </th>`;
        dayPresentCounts.push(0);
      }

      const empRows = activeEmps.map((e) => {
        let cells = "";
        for (let d = 1; d <= daysInMonth; d++) {
          const dStr = `${month}-${String(d).padStart(2, "0")}`;
          const st = findDayStatus(e.id, dStr);
          if (st === "present" || st === "late") dayPresentCounts[d - 1]++;
          const cm = cellMeta[st] || { bg: "transparent", fg: "#64748b", lbl: "·" };
          cells += `<td onclick="window.elwaHrToggleTimelineCell(${e.id},'${dStr}','${st}','${month}')" style="text-align:center;cursor:pointer;font-weight:900;font-size:10px;padding:4px 1px;border:1px solid #334155;background:${cm.bg};color:${cm.fg};" title="${esc(e.full_name)} — ${dStr}">${cm.lbl}</td>`;
        }
        return `<tr>
          <td onclick="window.elwaHrEmpMonthReport(${e.id},'${month}')" style="position:sticky;right:0;z-index:2;background:#0f172a;color:#38bdf8;font-weight:800;font-size:10.5px;padding:5px 7px;border:1px solid #475569;white-space:nowrap;cursor:pointer;text-decoration:underline;">${esc(e.full_name)}</td>
          ${cells}
        </tr>`;
      }).join("");

      let pctCols = "";
      for (let d = 1; d <= daysInMonth; d++) {
        const pct = activeEmps.length ? Math.round((dayPresentCounts[d - 1] / activeEmps.length) * 100) : 0;
        const pbg = pct >= 80 ? "#16a34a" : (pct >= 40 ? "#eab308" : (dayPresentCounts[d - 1] > 0 ? "#dc2626" : "#1e293b"));
        const pfg = pct >= 40 && pct < 80 ? "#111" : "#fff";
        pctCols += `<td style="text-align:center;font-size:9px;font-weight:800;padding:3px 1px;border:1px solid #475569;background:${pbg};color:${pfg};">${pct}%</td>`;
      }

      body = `
        <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;">
          <input id="hrTlMonth" class="input" type="month" value="${month}" style="font-size:11px;flex:1;" />
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaOpenHrHub('timeline',document.getElementById('hrTlMonth').value)">عرض</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="window.elwaHrPrintTimeline('${month}')">🖨️ طباعة</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaHrGeneratePayroll('${month}')">⚙️ الرواتب</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:9.5px;margin-bottom:6px;">
          <span style="padding:2px 6px;border-radius:4px;background:#16a34a;color:#fff;">ح حاضر</span>
          <span style="padding:2px 6px;border-radius:4px;background:#dc2626;color:#fff;">غ غائب</span>
          <span style="padding:2px 6px;border-radius:4px;background:#eab308;color:#111;">م مرضي</span>
          <span style="padding:2px 6px;border-radius:4px;background:#f97316;color:#fff;">ت متأخر</span>
          <span style="padding:2px 6px;border-radius:4px;background:#0284c7;color:#fff;">س سنوية</span>
          <span class="text-muted">اضغط الخلية للتغيير • اضغط اسم الموظف لتقرير المرتب</span>
        </div>
        <div style="overflow-x:auto;border:1px solid #475569;border-radius:8px;max-height:380px;">
          <table style="border-collapse:collapse;width:max-content;min-width:100%;">
            <thead>
              <tr>
                <th style="position:sticky;right:0;z-index:3;background:#0f2942;color:#fff;font-size:10.5px;padding:5px 7px;border:1px solid #475569;">الموظف (${daysInMonth} يوم)</th>
                ${hdrCols}
              </tr>
            </thead>
            <tbody>
              ${empRows || `<tr><td colspan="${daysInMonth + 1}" style="padding:18px;text-align:center;" class="text-muted">أضف موظفين أولاً لعرض التايم لاين</td></tr>`}
              <tr>
                <td style="position:sticky;right:0;z-index:2;background:#1e293b;color:#fbbf24;font-weight:800;font-size:10px;padding:4px 7px;border:1px solid #475569;">نسبة الحضور</td>
                ${pctCols}
              </tr>
            </tbody>
          </table>
        </div>`;
    }

    /* -------- TAB 1: DASHBOARD -------- */
    if (activeTab === "dash") {
      const activeEmps = emps.filter((e) => (e.status || "active") === "active");
      const todayAtt = atts.filter((a) => a.date === today);
      const presentCnt = todayAtt.filter((a) => a.status === "present" || a.status === "late").length;
      const absentCnt = todayAtt.filter((a) => a.status === "absent").length;
      const activeLeaves = leaves.filter((l) => l.status === "approved" && l.start_date <= today && l.end_date >= today).length;
      const pendingLeaves = leaves.filter((l) => l.status === "pending").length;
      const monthlyBase = activeEmps.reduce((s, e) => s + Number(e.base_salary || 0) + Number(e.allowances || 0), 0);
      const openAdv = advs.filter((a) => !a.repaid).reduce((s, a) => s + Number(a.amount || 0), 0);

      const alertItems = [];
      emps.forEach((e) => {
        const checkDoc = (dateVal, kindLbl, icon) => {
          const dLeft = daysUntil(dateVal);
          if (dLeft === null || dLeft > 60) return;
          const level = dLeft < 0 ? "expired" : (dLeft <= 30 ? "urgent" : "warn");
          const color = level === "expired" ? "#ef4444" : (level === "urgent" ? "#f97316" : "#eab308");
          const statusTxt = dLeft < 0 ? `منتهية منذ ${Math.abs(dLeft)} يوم` : (dLeft === 0 ? "تنتهي اليوم!" : `تنتهي خلال ${dLeft} يوم`);
          const ph = cleanWaPhone(e.phone);
          const msg = `مرحباً ${e.full_name}، تذكير من إدارة الموارد البشرية بأن ${kindLbl} (${dateVal}) ${statusTxt}. يرجى مراجعة الإدارة للتجديد.`;
          const waUrl = ph ? `https://wa.me/${ph}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
          alertItems.push({ dLeft, html: `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;border-right:3px solid ${color};background:rgba(15,23,42,0.45);margin-top:4px;">
            <div style="min-width:0;flex:1;font-size:10.5px;">
              <b>${icon} ${esc(e.full_name)}</b> — ${kindLbl}
              <div style="color:${color};font-weight:700;font-size:10px;">${statusTxt} (${esc(dateVal)})</div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" style="font-size:9.5px;padding:3px 7px;background:#16a34a;color:#fff;border:0;" onclick="window.open('${waUrl}','_blank')">📲 تذكير</button>
          </div>` });
        };
        checkDoc(e.id_expiry, "البطاقة الشخصية", "🪪");
        checkDoc(e.contract_end, "عقد العمل", "📄");
      });
      alertItems.sort((a, b) => a.dLeft - b.dLeft);
      const alertsHtml = alertItems.length
        ? `<div style="padding:8px;border-radius:10px;border:1px solid #f59e0b;background:rgba(245,158,11,0.08);font-size:11px;margin-bottom:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <b>⚠️ تنبيهات انتهاء الهويات والعقود (60 يوماً)</b>
              <span class="badge" style="background:#ef4444;color:#fff;font-size:9.5px;">${alertItems.length} تنبيه</span>
            </div>
            ${alertItems.map((x) => x.html).join("")}
          </div>`
        : `<div style="padding:7px 10px;border-radius:8px;border:1px solid rgba(16,185,129,0.4);background:rgba(16,185,129,0.08);font-size:10.5px;margin-bottom:8px;color:#10b981;">✅ جميع البطاقات الشخصية والعقود سارية لأكثر من 60 يوماً.</div>`;

      body = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
          <div class="stat-card" style="padding:8px;"><div class="text-muted" style="font-size:10.5px;">الموظفون النشطون</div><div style="font-size:17px;font-weight:900;color:#38bdf8;">${activeEmps.length} / ${emps.length}</div></div>
          <div class="stat-card" style="padding:8px;"><div class="text-muted" style="font-size:10.5px;">حضور اليوم (${today})</div><div style="font-size:17px;font-weight:900;color:#10b981;">${presentCnt} <span style="font-size:11px;color:#ef4444;">(غياب ${absentCnt})</span></div></div>
          <div class="stat-card" style="padding:8px;"><div class="text-muted" style="font-size:10.5px;">الالتزام الشهري للرواتب</div><div style="font-size:14px;font-weight:900;color:#f59e0b;">${fmt(monthlyBase)} ${cur()}</div></div>
          <div class="stat-card" style="padding:8px;"><div class="text-muted" style="font-size:10.5px;">السلف المفتوحة</div><div style="font-size:14px;font-weight:900;color:#f43f5e;">${fmt(openAdv)} ${cur()}</div></div>
          <div class="stat-card" style="padding:8px;"><div class="text-muted" style="font-size:10.5px;">في إجازة اليوم</div><div style="font-size:15px;font-weight:900;">${activeLeaves}</div></div>
          <div class="stat-card" style="padding:8px;"><div class="text-muted" style="font-size:10.5px;">طلبات إجازة معلّقة</div><div style="font-size:15px;font-weight:900;color:#a78bfa;">${pendingLeaves}</div></div>
        </div>
        ${alertsHtml}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button type="button" class="btn btn-primary btn-sm" onclick="window.elwaHrEditEmployee(0)">➕ إضافة موظف جديد</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaOpenHrHub('att')">🕒 تسجيل حضور اليوم</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaOpenHrHub('leaves')">🏥 تسجيل إجازة</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaOpenHrHub('pay')">💰 توليد مسير الرواتب</button>
        </div>`;
    }

    /* -------- TAB 2: EMPLOYEES -------- */
    if (activeTab === "emps") {
      const q = String(filterArg || "").trim().toLowerCase();
      const filtered = q ? emps.filter((e) => (e.full_name + " " + e.job_title + " " + e.department + " " + e.phone + " " + e.national_id).toLowerCase().includes(q)) : emps;
      body = `
        <div style="display:flex;gap:6px;margin-bottom:7px;">
          <input id="hrSearch" class="input" placeholder="بحث بالاسم / المسمى / الهاتف..." value="${esc(filterArg || "")}" style="font-size:11.5px;flex:1;" />
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaHrPrintEmployeesRoster()">🖨️ كشف PDF</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="window.elwaHrEditEmployee(0)">➕ موظف</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:380px;overflow:auto;">
          ${filtered.map((e) => `
            <div style="display:flex;gap:8px;align-items:center;padding:8px;border-radius:10px;border:1px solid var(--border,#334155);background:var(--bg,#07111e);">
              <div style="width:42px;height:52px;border-radius:6px;overflow:hidden;border:1px solid #475569;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:#0f172a;font-size:18px;">
                ${e.photo_4x6 ? `<img src="${e.photo_4x6}" style="width:100%;height:100%;object-fit:cover;" />` : "👤"}
              </div>
              <div style="flex:1;min-width:0;font-size:11.5px;">
                <div style="font-weight:800;">${esc(e.full_name)} <span class="badge badge-info" style="font-size:9px;">${HR_STATUS_LABELS[e.status || "active"] || "نشط"}</span></div>
                <div class="text-muted">${esc(e.job_title || "—")} • ${esc(e.department || "عام")}</div>
                <div style="font-size:10.5px;">الراتب: <b>${fmt(Number(e.base_salary || 0) + Number(e.allowances || 0))}</b> ${cur()} • 📞 ${esc(e.phone || "—")}</div>
              </div>
              <div style="display:flex;flex-direction:column;gap:4px;">
                <button type="button" class="btn btn-primary btn-sm" style="font-size:10px;padding:4px 7px;" onclick="window.elwaHrViewEmployee(${e.id})">👁️ ملف</button>
                <button type="button" class="btn btn-secondary btn-sm" style="font-size:10px;padding:4px 7px;" onclick="window.elwaHrEditEmployee(${e.id})">✏️ تعديل</button>
              </div>
            </div>`).join("") || `<div class="text-muted" style="text-align:center;padding:18px;">لا يوجد موظفون مسجّلون بعد — اضغط ➕ موظف</div>`}
        </div>`;
    }

    /* -------- TAB 3: ATTENDANCE -------- */
    if (activeTab === "att") {
      const attDate = filterArg && /^\d{4}-\d{2}-\d{2}$/.test(filterArg) ? filterArg : today;
      const dayAtt = atts.filter((a) => a.date === attDate);
      const activeEmps = emps.filter((e) => (e.status || "active") !== "terminated");
      body = `
        <div style="display:flex;gap:6px;margin-bottom:7px;align-items:center;">
          <input id="hrAttDate" class="input" type="date" value="${attDate}" style="font-size:11.5px;flex:1;" />
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaOpenHrHub('att',document.getElementById('hrAttDate').value)">عرض</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:360px;overflow:auto;">
          ${activeEmps.map((e) => {
            const rec = dayAtt.find((a) => Number(a.emp_id) === Number(e.id));
            return `
              <div style="padding:7px;border-radius:8px;border:1px solid var(--border,#334155);font-size:11px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                  <b>${esc(e.full_name)}</b>
                  <span class="badge ${rec ? "badge-ok" : "badge-warn"}" style="font-size:9.5px;">${rec ? (ATT_STATUS[rec.status] || rec.status) + (rec.check_in ? " " + rec.check_in : "") + (rec.check_out ? " → " + rec.check_out : "") : "غير مسجّل"}</span>
                </div>
                <div style="display:flex;gap:4px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm" style="font-size:10px;padding:3px 7px;" onclick="window.elwaHrMarkAtt(${e.id},'${attDate}','present','in')">✅ حضور</button>
                  <button type="button" class="btn btn-secondary btn-sm" style="font-size:10px;padding:3px 7px;" onclick="window.elwaHrMarkAtt(${e.id},'${attDate}','present','out')">🚪 انصراف</button>
                  <button type="button" class="btn btn-secondary btn-sm" style="font-size:10px;padding:3px 7px;" onclick="window.elwaHrMarkAtt(${e.id},'${attDate}','late','in')">⏰ متأخر</button>
                  <button type="button" class="btn btn-secondary btn-sm" style="font-size:10px;padding:3px 7px;" onclick="window.elwaHrMarkAtt(${e.id},'${attDate}','absent','')">❌ غياب</button>
                </div>
              </div>`;
          }).join("") || `<div class="text-muted" style="text-align:center;padding:16px;">أضف موظفين أولاً لتسجيل الحضور</div>`}
        </div>`;
    }

    /* -------- TAB 4: LEAVES -------- */
    if (activeTab === "leaves") {
      const empOpts = emps.map((e) => `<option value="${e.id}">${esc(e.full_name)}</option>`).join("");
      body = `
        <div style="padding:8px;border-radius:8px;border:1px solid var(--border,#334155);margin-bottom:8px;font-size:11px;display:flex;flex-direction:column;gap:5px;">
          <div style="font-weight:800;">➕ تسجيل طلب إجازة (مرضية / سنوية / طارئة)</div>
          <select id="hrLvEmp" class="input" style="font-size:11px;">${empOpts || "<option value=''>لا يوجد موظفون</option>"}</select>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;">
            <select id="hrLvType" class="input" style="font-size:10.5px;">
              <option value="sick">مرضية</option><option value="annual">سنوية</option><option value="emergency">طارئة</option><option value="unpaid">بدون راتب</option>
            </select>
            <input id="hrLvStart" class="input" type="date" value="${today}" style="font-size:10.5px;" />
            <input id="hrLvEnd" class="input" type="date" value="${today}" style="font-size:10.5px;" />
          </div>
          <input id="hrLvReason" class="input" placeholder="السبب / التقرير الطبي" style="font-size:11px;" />
          <button type="button" class="btn btn-primary btn-sm" onclick="window.elwaHrAddLeave()">حفظ طلب الإجازة</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px;max-height:220px;overflow:auto;">
          ${leaves.slice(0, 30).map((l) => `
            <div style="padding:7px;border-radius:8px;border:1px solid var(--border,#334155);font-size:11px;display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <div>
                <b>${esc(empName(emps, l.emp_id))}</b> • ${LEAVE_TYPES[l.type] || l.type} (${l.days || 1} يوم)
                <div class="text-muted" style="font-size:10px;">${esc(l.start_date)} → ${esc(l.end_date)} ${l.reason ? "• " + esc(l.reason) : ""}</div>
              </div>
              <div style="display:flex;gap:3px;align-items:center;">
                ${l.status === "pending" ? `
                  <button type="button" class="btn btn-primary btn-sm" style="font-size:9.5px;padding:3px 6px;" onclick="window.elwaHrSetLeaveStatus(${l.id},'approved')">اعتماد</button>
                  <button type="button" class="btn btn-secondary btn-sm" style="font-size:9.5px;padding:3px 6px;" onclick="window.elwaHrSetLeaveStatus(${l.id},'rejected')">رفض</button>
                ` : `<span class="badge ${l.status === "approved" ? "badge-ok" : "badge-err"}" style="font-size:9.5px;">${l.status === "approved" ? "معتمدة" : "مرفوضة"}</span>`}
              </div>
            </div>`).join("") || `<div class="text-muted" style="text-align:center;padding:12px;">لا توجد إجازات مسجّلة</div>`}
        </div>`;
    }

    /* -------- TAB 5: ADVANCES & DEDUCTIONS -------- */
    if (activeTab === "adv") {
      const empOpts = emps.map((e) => `<option value="${e.id}">${esc(e.full_name)}</option>`).join("");
      body = `
        <div style="padding:8px;border-radius:8px;border:1px solid var(--border,#334155);margin-bottom:7px;font-size:11px;display:flex;flex-direction:column;gap:5px;">
          <div style="font-weight:800;">➕ تسجيل سلفة / خصم / مكافأة</div>
          <select id="hrAdEmp" class="input" style="font-size:11px;">${empOpts || "<option value=''>لا يوجد موظفون</option>"}</select>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;">
            <select id="hrAdKind" class="input" style="font-size:10.5px;">
              <option value="advance">سلفة</option><option value="deduction">خصم / جزاء</option><option value="bonus">مكافأة / حافز</option>
            </select>
            <input id="hrAdAmt" class="input" type="number" min="0" step="0.01" placeholder="المبلغ" style="font-size:10.5px;" />
            <input id="hrAdMonth" class="input" type="month" value="${month}" style="font-size:10.5px;" />
          </div>
          <input id="hrAdNote" class="input" placeholder="البيان / السبب" style="font-size:11px;" />
          <button type="button" class="btn btn-primary btn-sm" onclick="window.elwaHrAddAdvanceOrDed()">حفظ الحركة</button>
        </div>
        <div style="font-weight:800;font-size:11px;margin-bottom:4px;">السلف (${advs.length})</div>
        <div style="display:flex;flex-direction:column;gap:4px;max-height:110px;overflow:auto;margin-bottom:6px;">
          ${advs.slice(0, 20).map((a) => `
            <div style="padding:6px;border-radius:6px;border:1px solid var(--border,#334155);font-size:10.5px;display:flex;justify-content:space-between;">
              <span><b>${esc(empName(emps, a.emp_id))}</b> • ${fmt(a.amount)} ${cur()} (${esc(a.deduct_month || "")})</span>
              <span class="badge ${a.repaid ? "badge-ok" : "badge-warn"}" style="font-size:9px;">${a.repaid ? "مخصومة" : "مفتوحة"}</span>
            </div>`).join("") || `<div class="text-muted" style="font-size:10.5px;">لا توجد سلف</div>`}
        </div>
        <div style="font-weight:800;font-size:11px;margin-bottom:4px;">الخصومات والمكافآت (${deds.length})</div>
        <div style="display:flex;flex-direction:column;gap:4px;max-height:110px;overflow:auto;">
          ${deds.slice(0, 20).map((d) => `
            <div style="padding:6px;border-radius:6px;border:1px solid var(--border,#334155);font-size:10.5px;display:flex;justify-content:space-between;">
              <span><b>${esc(empName(emps, d.emp_id))}</b> • ${d.kind === "bonus" ? "🟢 مكافأة" : "🔴 خصم"} ${fmt(d.amount)} ${cur()} (${esc(d.month || "")})</span>
              <span class="text-muted">${esc(d.reason || "")}</span>
            </div>`).join("") || `<div class="text-muted" style="font-size:10.5px;">لا توجد خصومات أو مكافآت</div>`}
        </div>`;
    }

    /* -------- TAB 6: PAYROLL -------- */
    if (activeTab === "pay") {
      const mPay = payrolls.filter((p) => p.month === month);
      const totNet = mPay.reduce((s, p) => s + Number(p.net_salary || 0), 0);
      body = `
        <div style="display:flex;gap:6px;margin-bottom:7px;align-items:center;">
          <input id="hrPayMonth" class="input" type="month" value="${month}" style="font-size:11px;flex:1;" />
          <button type="button" class="btn btn-primary btn-sm" onclick="window.elwaHrGeneratePayroll(document.getElementById('hrPayMonth').value)">⚙️ توليد المسير</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaHrPrintPayroll('${month}')">🖨️ PDF</button>
        </div>
        <div style="padding:7px;border-radius:8px;background:rgba(16,185,129,0.1);border:1px solid #10b981;font-size:11.5px;margin-bottom:6px;text-align:center;">
          إجمالي صافي مسير شهر <b>${month}</b>: <b>${fmt(totNet)} ${cur()}</b> (${mPay.length} موظف)
        </div>
        <div style="display:flex;flex-direction:column;gap:5px;max-height:280px;overflow:auto;">
          ${mPay.map((p) => `
            <div style="padding:7px;border-radius:8px;border:1px solid var(--border,#334155);font-size:10.5px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <b>${esc(empName(emps, p.emp_id))}</b>
                <b style="color:#10b981;">الصافي: ${fmt(p.net_salary)} ${cur()}</b>
              </div>
              <div class="text-muted" style="font-size:9.5px;margin:2px 0;">
                أساسي ${fmt(p.base_salary)} + بدلات ${fmt(p.allowances)} + مكافآت ${fmt(p.bonuses)} − سلف ${fmt(p.advances_deduct)} − خصم ${fmt(p.other_deductions)} − غياب (${p.absent_days || 0}ي: ${fmt(p.absence_deduct)})
              </div>
              <div style="display:flex;gap:5px;margin-top:4px;">
                ${p.status === "paid" ? `<span class="badge badge-ok" style="font-size:9px;">✅ مدفوع</span>` : `<button type="button" class="btn btn-primary btn-sm" style="font-size:9.5px;padding:3px 7px;" onclick="window.elwaHrMarkPayrollPaid(${p.id},'${month}')">💵 اعتماد الصرف</button>`}
                <button type="button" class="btn btn-secondary btn-sm" style="font-size:9.5px;padding:3px 7px;" onclick="window.elwaHrPrintPayslip(${p.id})">🖨️ قسيمة راتب</button>
              </div>
            </div>`).join("") || `<div class="text-muted" style="text-align:center;padding:16px;">اضغط «⚙️ توليد المسير» لحساب رواتب شهر ${month} تلقائياً</div>`}
        </div>`;
    }

    if (typeof window.openModal === "function") {

    /* -------- TAB 8: ASSETS / CUSTODY -------- */
    if (activeTab === "assets") {
      const empOpts = emps.map((e) => `<option value="${e.id}">${esc(e.full_name)}</option>`).join("");
      const activeCnt = assets.filter((a) => a.status !== "returned").length;
      const totVal = assets.filter((a) => a.status !== "returned").reduce((s, a) => s + Number(a.value || 0), 0);
      const rows = assets.map((a) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:7px;border-radius:8px;border:1px solid var(--border,#334155);background:var(--bg,#07111e);font-size:11px;">
          <div style="min-width:0;flex:1;">
            <b>🎒 ${esc(a.item_name)}</b> ${a.serial_no ? `<span class="text-muted">(${esc(a.serial_no)})</span>` : ""}
            <div class="text-muted" style="font-size:10px;">الموظف: ${esc(empName(emps, a.employee_id))} • تسليم: ${esc(a.assigned_date || "—")} • القيمة: ${fmt(a.value)} ${cur()}</div>
            <div style="font-size:10px;color:${a.status === "returned" ? "#10b981" : "#f59e0b"};font-weight:700;">${a.status === "returned" ? `✅ مرتجعة (${esc(a.returned_date || "")})` : "📌 مسلّمة للموظف"}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:3px;">
            <button type="button" class="btn btn-primary btn-sm" style="font-size:9.5px;padding:3px 7px;" onclick="window.elwaHrPrintAssetReceipt(${a.id})">🖨️ إقرار</button>
            ${a.status !== "returned" ? `<button type="button" class="btn btn-secondary btn-sm" style="font-size:9.5px;padding:3px 7px;" onclick="window.elwaHrReturnAsset(${a.id})">↩️ إرجاع</button>` : ""}
          </div>
        </div>`).join("") || `<div class="text-muted" style="text-align:center;padding:12px;">لا توجد عُهد مسجلة بعد.</div>`;
      body = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:7px;">
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">عُهد مسلّمة حالياً</div><div style="font-size:16px;font-weight:900;color:#f59e0b;">${activeCnt}</div></div>
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">إجمالي قيمتها</div><div style="font-size:14px;font-weight:900;color:#38bdf8;">${fmt(totVal)} ${cur()}</div></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:6px;">
          <select id="hrAssetEmp" class="input" style="font-size:11px;">${empOpts}</select>
          <input id="hrAssetName" class="input" placeholder="اسم العهدة (هاتف، طابعة...)" style="font-size:11px;" />
          <input id="hrAssetSerial" class="input" placeholder="الرقم التسلسلي (اختياري)" style="font-size:11px;" />
          <input id="hrAssetVal" class="input" type="number" placeholder="القيمة التقديرية" style="font-size:11px;" />
          <input id="hrAssetDate" class="input" type="date" value="${today}" style="font-size:11px;" />
          <input id="hrAssetNote" class="input" placeholder="ملاحظات / الحالة" style="font-size:11px;" />
        </div>
        <button type="button" class="btn btn-primary btn-sm" style="width:100%;margin-bottom:7px;" onclick="window.elwaHrAddAsset()">➕ تسليم عهدة جديدة</button>
        <div style="display:flex;flex-direction:column;gap:5px;max-height:260px;overflow:auto;">${rows}</div>`;
    }

      hrOpenModal("👥 الموظفون والموارد البشرية (HR)", buildTabsBar(activeTab) + body, activeTab === "timeline");
      const mEl = document.getElementById("hrGenericModalBox");
      if (mEl) {
        mEl.classList.add("elwa-modal-autofit");
        const cb = document.getElementById("btnCloseModal");
        if (cb) cb.addEventListener("click", () => mEl.classList.remove("elwa-modal-autofit"), { once: true });
      }
    }

    const searchEl = document.getElementById("hrSearch");
    if (searchEl) {
      searchEl.onkeydown = (ev) => {
        if (ev.key === "Enter") window.elwaOpenHrHub("emps", searchEl.value);
      };
    }
    const pmEl = document.getElementById("hrPayMonth");
    if (pmEl) {
      pmEl.onchange = () => window.elwaOpenHrHub("pay", pmEl.value);
    }
  };

  window.elwaHrEditEmployee = async function (empId) {
    let emp = { status: "active", base_salary: 0, allowances: 0, hire_date: todayIso() };
    if (empId) {
      const ov = await hrApi("/api/hr/overview");
      emp = (ov.employees || []).find((x) => Number(x.id) === Number(empId)) || emp;
    }
    const html = `
      <div style="display:flex;flex-direction:column;gap:6px;font-size:11.5px;max-height:70vh;overflow:auto;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <div>
            <label class="label">صورة الموظف 4×6</label>
            <div style="display:flex;gap:6px;align-items:center;">
              <img id="hrPrev4x6" src="${emp.photo_4x6 || ""}" style="width:48px;height:60px;object-fit:cover;border-radius:6px;border:1px solid #475569;${emp.photo_4x6 ? "" : "display:none;"}" />
              <input id="hrFile4x6" type="file" accept="image/*" style="font-size:10px;width:100%;" />
            </div>
          </div>
          <div>
            <label class="label">صورة البطاقة الشخصية</label>
            <div style="display:flex;gap:6px;align-items:center;">
              <img id="hrPrevId" src="${emp.id_card_img || ""}" style="width:68px;height:44px;object-fit:cover;border-radius:6px;border:1px solid #475569;${emp.id_card_img ? "" : "display:none;"}" />
              <input id="hrFileId" type="file" accept="image/*" style="font-size:10px;width:100%;" />
            </div>
          </div>
        </div>
        <label class="label">الاسم الرباعي *</label>
        <input id="hrName" class="input" value="${esc(emp.full_name || "")}" placeholder="الاسم الكامل" />
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <div><label class="label">المسمى الوظيفي</label><input id="hrTitle" class="input" value="${esc(emp.job_title || "")}" placeholder="محصّل / قارئ / محاسب" /></div>
          <div><label class="label">القسم</label><input id="hrDept" class="input" value="${esc(emp.department || "")}" placeholder="التحصيل / الصيانة / الإدارة" /></div>
          <div><label class="label">رقم الهاتف</label><input id="hrPhone" class="input" dir="ltr" value="${esc(emp.phone || "")}" /></div>
          <div><label class="label">رقم البطاقة الشخصية</label><input id="hrNatId" class="input" dir="ltr" value="${esc(emp.national_id || "")}" /></div>
          <div><label class="label">انتهاء البطاقة</label><input id="hrIdExp" class="input" type="date" value="${esc(emp.id_expiry || "")}" /></div>
          <div><label class="label">المؤهل العلمي</label><input id="hrQual" class="input" value="${esc(emp.qualification || "")}" placeholder="بكالوريوس / دبلوم / ثانوي" /></div>
          <div><label class="label">الراتب الأساسي</label><input id="hrBase" class="input" type="number" min="0" value="${Number(emp.base_salary || 0)}" /></div>
          <div><label class="label">البدلات الشهرية</label><input id="hrAllow" class="input" type="number" min="0" value="${Number(emp.allowances || 0)}" /></div>
          <div><label class="label">تاريخ التعيين</label><input id="hrHire" class="input" type="date" value="${esc(emp.hire_date || todayIso())}" /></div>
          <div><label class="label">نهاية العقد</label><input id="hrConEnd" class="input" type="date" value="${esc(emp.contract_end || "")}" /></div>
          <div><label class="label">حالة الموظف</label>
            <select id="hrStatus" class="input">
              <option value="active"${(emp.status || "active") === "active" ? " selected" : ""}>نشط</option>
              <option value="leave"${emp.status === "leave" ? " selected" : ""}>في إجازة</option>
              <option value="suspended"${emp.status === "suspended" ? " selected" : ""}>موقوف</option>
              <option value="terminated"${emp.status === "terminated" ? " selected" : ""}>منتهي الخدمة</option>
            </select>
          </div>
          <div><label class="label">هاتف الطوارئ</label><input id="hrEmerg" class="input" dir="ltr" value="${esc(emp.emergency_contact || "")}" /></div>
        </div>
        <label class="label">العنوان</label>
        <input id="hrAddr" class="input" value="${esc(emp.address || "")}" />
        <label class="label">ملاحظات / خبرات</label>
        <input id="hrNotes" class="input" value="${esc(emp.notes || "")}" />
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px;">
          <button type="button" class="btn btn-primary" id="btnHrSaveEmp">💾 حفظ بيانات الموظف</button>
          <button type="button" class="btn btn-secondary" onclick="window.elwaOpenHrHub('emps')">إلغاء</button>
        </div>
        ${empId ? `<button type="button" class="btn btn-secondary btn-sm" style="color:#ef4444;" id="btnHrDelEmp">🗑️ حذف ملف الموظف</button>` : ""}
      </div>`;
    hrOpenModal(empId ? "✏️ تعديل بيانات موظف" : "➕ إضافة موظف جديد", html, false);

    let photo4x6 = emp.photo_4x6 || "";
    let idCardImg = emp.id_card_img || "";
    const f4 = document.getElementById("hrFile4x6");
    if (f4) f4.onchange = async () => {
      if (!f4.files[0]) return;
      try {
        photo4x6 = await compressImageFile(f4.files[0], 360, 480, 0.75);
        const im = document.getElementById("hrPrev4x6");
        if (im) { im.src = photo4x6; im.style.display = "block"; }
      } catch (e) { toast(e.message); }
    };
    const fi = document.getElementById("hrFileId");
    if (fi) fi.onchange = async () => {
      if (!fi.files[0]) return;
      try {
        idCardImg = await compressImageFile(fi.files[0], 640, 420, 0.72);
        const im = document.getElementById("hrPrevId");
        if (im) { im.src = idCardImg; im.style.display = "block"; }
      } catch (e) { toast(e.message); }
    };

    const saveBtn = document.getElementById("btnHrSaveEmp");
    if (saveBtn) saveBtn.onclick = async () => {
      const payload = {
        full_name: (document.getElementById("hrName").value || "").trim(),
        job_title: (document.getElementById("hrTitle").value || "").trim(),
        department: (document.getElementById("hrDept").value || "").trim(),
        phone: (document.getElementById("hrPhone").value || "").trim(),
        national_id: (document.getElementById("hrNatId").value || "").trim(),
        id_expiry: document.getElementById("hrIdExp").value || "",
        qualification: (document.getElementById("hrQual").value || "").trim(),
        base_salary: Number(document.getElementById("hrBase").value || 0),
        allowances: Number(document.getElementById("hrAllow").value || 0),
        hire_date: document.getElementById("hrHire").value || todayIso(),
        contract_end: document.getElementById("hrConEnd").value || "",
        status: document.getElementById("hrStatus").value || "active",
        emergency_contact: (document.getElementById("hrEmerg").value || "").trim(),
        address: (document.getElementById("hrAddr").value || "").trim(),
        notes: (document.getElementById("hrNotes").value || "").trim(),
        photo_4x6: photo4x6,
        id_card_img: idCardImg
      };
      if (!payload.full_name) { toast("أدخل اسم الموظف"); return; }
      try {
        if (empId) await hrApi(`/api/hr/employees/${empId}`, { method: "PUT", body: payload });
        else await hrApi("/api/hr/employees", { method: "POST", body: payload });
        toast("✅ تم حفظ ملف الموظف بنجاح");
        window.elwaOpenHrHub("emps");
      } catch (e) { toast("تعذّر الحفظ: " + e.message); }
    };

    const delBtn = document.getElementById("btnHrDelEmp");
    if (delBtn) delBtn.onclick = async () => {
      if (!confirm("تأكيد حذف ملف الموظف نهائياً؟")) return;
      try {
        await hrApi(`/api/hr/employees/${empId}`, { method: "DELETE" });
        toast("تم حذف الموظف");
        window.elwaOpenHrHub("emps");
      } catch (e) { toast("تعذّر الحذف: " + e.message); }
    };
  };

  window.elwaHrViewEmployee = async function (empId) {
    const ov = await hrApi("/api/hr/overview");
    const e = (ov.employees || []).find((x) => Number(x.id) === Number(empId));
    if (!e) { toast("الموظف غير موجود"); return; }
    const empAdvs = (ov.advances || []).filter((a) => Number(a.emp_id) === Number(empId) && !a.repaid);
    const empLeaves = (ov.leaves || []).filter((l) => Number(l.emp_id) === Number(empId));
    const empAtt = (ov.attendance || []).filter((a) => Number(a.emp_id) === Number(empId));
    const advTotal = empAdvs.reduce((s, a) => s + Number(a.amount || 0), 0);

    const html = `
      <div style="font-size:11.5px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;gap:10px;align-items:flex-start;">
          <div style="width:92px;height:122px;border-radius:8px;overflow:hidden;border:2px solid #38bdf8;flex-shrink:0;background:#0f172a;display:flex;align-items:center;justify-content:center;font-size:32px;">
            ${e.photo_4x6 ? `<img src="${e.photo_4x6}" style="width:100%;height:100%;object-fit:cover;" />` : "👤"}
          </div>
          <div style="flex:1;line-height:1.6;">
            <div style="font-size:15px;font-weight:900;">${esc(e.full_name)}</div>
            <div><b>المسمى:</b> ${esc(e.job_title || "—")} • <b>القسم:</b> ${esc(e.department || "—")}</div>
            <div><b>الحالة:</b> ${HR_STATUS_LABELS[e.status || "active"] || "نشط"}</div>
            <div><b>الراتب الأساسي:</b> ${fmt(e.base_salary)} + بدلات ${fmt(e.allowances)} = <b>${fmt(Number(e.base_salary || 0) + Number(e.allowances || 0))} ${cur()}</b></div>
            <div><b>المؤهل:</b> ${esc(e.qualification || "—")}</div>
            <div><b>الهاتف:</b> ${esc(e.phone || "—")} • <b>طوارئ:</b> ${esc(e.emergency_contact || "—")}</div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:7px;border-radius:8px;background:var(--bg,#07111e);border:1px solid var(--border,#334155);">
          <div><b>رقم البطاقة:</b> ${esc(e.national_id || "—")}</div>
          <div><b>انتهاء البطاقة:</b> ${esc(e.id_expiry || "—")}</div>
          <div><b>تاريخ التعيين:</b> ${esc(e.hire_date || "—")}</div>
          <div><b>نهاية العقد:</b> ${esc(e.contract_end || "—")}</div>
          <div><b>سلف مفتوحة:</b> ${fmt(advTotal)} ${cur()}</div>
          <div><b>الإجازات / الحضور:</b> ${empLeaves.length} إجازة / ${empAtt.length} يوم</div>
        </div>
        ${e.id_card_img ? `
          <div>
            <div style="font-weight:800;margin-bottom:4px;">🪪 صورة البطاقة الشخصية:</div>
            <img src="${e.id_card_img}" style="width:100%;max-height:190px;object-fit:contain;border-radius:8px;border:1px solid #475569;background:#fff;" />
          </div>` : `<div class="text-muted">لم تُرفق صورة البطاقة الشخصية بعد.</div>`}
        ${e.address || e.notes ? `<div style="font-size:11px;"><b>العنوان:</b> ${esc(e.address || "—")}<br><b>ملاحظات:</b> ${esc(e.notes || "—")}</div>` : ""}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button type="button" class="btn btn-primary btn-sm" id="btnHrPrintProfile">🖨️ طباعة ملف الموظف PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaHrEditEmployee(${e.id})">✏️ تعديل البيانات</button>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" onclick="window.elwaOpenHrHub('emps')">← رجوع لقائمة الموظفين</button>
      </div>`;
    hrOpenModal("🪪 ملف الموظف الكامل", html);

    const pBtn = document.getElementById("btnHrPrintProfile");
    if (pBtn) pBtn.onclick = () => {
      const station = (window.STATE && window.STATE.settings && window.STATE.settings.station_name) || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية";
      const totalSal = Number(e.base_salary || 0) + Number(e.allowances || 0);
      const empCode = `EMP-${new Date().getFullYear()}-${String(e.id).padStart(3, "0")}`;
      const pHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${hrSheetCss("A4 portrait")}</style></head><body>
        <div class="sheet">
          <div class="topbar"></div>
          <div class="hdr">
            <div><h2>${esc(station)}</h2><div class="sub">بطاقة وملف الموظف — قسم الموارد البشرية (HR)</div></div>
            <div class="code-box"><div style="color:#bae6fd;">الرقم الوظيفي</div><div style="font-weight:900;font-size:13px;">${empCode}</div><div>${todayIso()}</div></div>
          </div>
          <div class="content">
            <div class="hero">
              ${e.photo_4x6 ? `<img class="photo4x6" src="${e.photo_4x6}" />` : `<div class="photo4x6" style="display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:11px;">صورة 4×6</div>`}
              <div style="flex:1;">
                <div><span class="badge badge-ok">${HR_STATUS_LABELS[e.status || "active"] || "نشط"}</span><span class="badge">${esc(e.department || "الإدارة")}</span></div>
                <div style="font-size:20px;font-weight:900;color:#0f2942;margin-top:4px;">${esc(e.full_name)}</div>
                <div style="font-size:13px;font-weight:700;color:#0284c7;">${esc(e.job_title || "—")}</div>
                <div class="kpis">
                  <div class="kpi"><div class="lbl">الراتب الأساسي</div><div class="val">${fmt(e.base_salary)} ${cur()}</div></div>
                  <div class="kpi"><div class="lbl">البدلات</div><div class="val" style="color:#0284c7;">${fmt(e.allowances)} ${cur()}</div></div>
                  <div class="kpi kpi-dark"><div class="lbl">الإجمالي الشهري</div><div class="val">${fmt(totalSal)} ${cur()}</div></div>
                </div>
              </div>
            </div>
            <div class="grid2">
              <div class="card">
                <div class="card-title">💼 البيانات الوظيفية والتعاقدية</div>
                <div class="row-kv"><span>المسمى الوظيفي</span><b>${esc(e.job_title || "—")}</b></div>
                <div class="row-kv"><span>القسم</span><b>${esc(e.department || "—")}</b></div>
                <div class="row-kv"><span>تاريخ التعيين</span><b>${esc(e.hire_date || "—")}</b></div>
                <div class="row-kv"><span>نهاية العقد</span><b>${esc(e.contract_end || "—")}</b></div>
                <div class="row-kv"><span>المؤهل العلمي</span><b>${esc(e.qualification || "—")}</b></div>
              </div>
              <div class="card">
                <div class="card-title">🪪 البيانات الشخصية والتواصل</div>
                <div class="row-kv"><span>رقم البطاقة الشخصية</span><b>${esc(e.national_id || "—")}</b></div>
                <div class="row-kv"><span>انتهاء البطاقة</span><b>${esc(e.id_expiry || "—")}</b></div>
                <div class="row-kv"><span>رقم الهاتف</span><b dir="ltr">${esc(e.phone || "—")}</b></div>
                <div class="row-kv"><span>رقم الطوارئ</span><b dir="ltr">${esc(e.emergency_contact || "—")}</b></div>
                <div class="row-kv"><span>العنوان</span><b>${esc(e.address || "—")}</b></div>
              </div>
            </div>
            ${e.notes ? `<div class="card" style="margin-bottom:12px;"><div class="card-title">📝 ملاحظات وخبرات</div><div style="font-size:11.5px;">${esc(e.notes)}</div></div>` : ""}
            ${e.id_card_img ? `<div class="card"><div class="card-title">🪪 صورة البطاقة الشخصية</div><div style="text-align:center;"><img src="${e.id_card_img}" style="max-width:100%;max-height:190px;object-fit:contain;border-radius:8px;border:1px solid #cbd5e1;" /></div></div>` : ""}
            <div class="sigs">
              <div class="sig">توقيع الموظف</div>
              <div class="sig">مسؤول الموارد البشرية</div>
              <div class="sig">اعتماد المدير العام والختم</div>
            </div>
          </div>
          <div class="ftr"><span>وثيقة رسمية صادرة عن قسم الموارد البشرية — ${esc(station)}</span><span>تاريخ الطباعة: ${todayIso()}</span></div>
        </div>
      </body></html>`;
      const waMsg = `🪪 ملف الموظف (${empCode})
${station}
الاسم: ${e.full_name}
المسمى: ${e.job_title || "—"}
القسم: ${e.department || "—"}
الإجمالي الشهري: ${fmt(totalSal)} ${cur()}
رقم البطاقة: ${e.national_id || "—"}`;
      printHtml(pHtml, `HR_Employee_${e.id}`, waMsg, e.phone);
    };
  };

  window.elwaHrMarkAtt = async function (empId, date, status, mode) {
    const nowTime = new Date().toTimeString().slice(0, 5);
    try {
      await hrApi("/api/hr/attendance", {
        method: "POST",
        body: { emp_id: empId, date, status, mode, time: nowTime }
      });
      toast("✅ تم تسجيل الحركة");
      window.elwaOpenHrHub("att", date);
    } catch (e) { toast(e.message); }
  };

  window.elwaHrAddLeave = async function () {
    const emp_id = Number((document.getElementById("hrLvEmp") || {}).value || 0);
    if (!emp_id) { toast("اختر الموظف"); return; }
    const start_date = document.getElementById("hrLvStart").value || todayIso();
    const end_date = document.getElementById("hrLvEnd").value || start_date;
    try {
      await hrApi("/api/hr/leaves", {
        method: "POST",
        body: {
          emp_id,
          type: document.getElementById("hrLvType").value || "sick",
          start_date, end_date,
          days: daysBetween(start_date, end_date),
          reason: (document.getElementById("hrLvReason").value || "").trim()
        }
      });
      toast("✅ تم حفظ طلب الإجازة");
      window.elwaOpenHrHub("leaves");
    } catch (e) { toast(e.message); }
  };

  window.elwaHrSetLeaveStatus = async function (leaveId, status) {
    try {
      await hrApi(`/api/hr/leaves/${leaveId}`, { method: "PUT", body: { status } });
      toast(status === "approved" ? "✅ تم اعتماد الإجازة" : "تم رفض الإجازة");
      window.elwaOpenHrHub("leaves");
    } catch (e) { toast(e.message); }
  };

  window.elwaHrAddAdvanceOrDed = async function () {
    const emp_id = Number((document.getElementById("hrAdEmp") || {}).value || 0);
    const kind = document.getElementById("hrAdKind").value || "advance";
    const amount = Number(document.getElementById("hrAdAmt").value || 0);
    const month = document.getElementById("hrAdMonth").value || currentMonthIso();
    const note = (document.getElementById("hrAdNote").value || "").trim();
    if (!emp_id || amount <= 0) { toast("اختر الموظف وأدخل مبلغاً صحيحاً"); return; }
    try {
      if (kind === "advance") {
        await hrApi("/api/hr/advances", { method: "POST", body: { emp_id, amount, date: todayIso(), deduct_month: month, note } });
      } else {
        await hrApi("/api/hr/deductions", { method: "POST", body: { emp_id, kind, amount, date: todayIso(), month, reason: note } });
      }
      toast("✅ تم حفظ الحركة");
      window.elwaOpenHrHub("adv", month);
    } catch (e) { toast(e.message); }
  };

  window.elwaHrGeneratePayroll = async function (month) {
    const m = month || currentMonthIso();
    try {
      const r = await hrApi("/api/hr/payroll/generate", { method: "POST", body: { month: m } });
      toast(`✅ تم توليد مسير ${m} (${r.count || 0} موظف)`);
      window.elwaOpenHrHub("pay", m);
    } catch (e) { toast(e.message); }
  };

  window.elwaHrMarkPayrollPaid = async function (payId, month) {
    const recordExp = confirm("هل تريد تسجيل صرف هذا الراتب أيضاً ضمن المصروفات التشغيلية؟");
    try {
      await hrApi(`/api/hr/payroll/${payId}/pay`, { method: "POST", body: { record_expense: recordExp } });
      toast("✅ تم اعتماد صرف الراتب");
      window.elwaOpenHrHub("pay", month);
    } catch (e) { toast(e.message); }
  };

  window.elwaHrPrintPayslip = async function (payId) {
    const ov = await hrApi("/api/hr/overview");
    const p = (ov.payroll || []).find((x) => Number(x.id) === Number(payId));
    if (!p) return;
    const emp = (ov.employees || []).find((x) => Number(x.id) === Number(p.emp_id)) || {};
    const eName = emp.full_name || `#${p.emp_id}`;
    const station = (window.STATE && window.STATE.settings && window.STATE.settings.station_name) || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية";
    const totEarn = Number(p.base_salary || 0) + Number(p.allowances || 0) + Number(p.bonuses || 0);
    const totDed = Number(p.advances_deduct || 0) + Number(p.other_deductions || 0) + Number(p.absence_deduct || 0);
    const slipNo = `PAY-${p.month}-${String(p.emp_id).padStart(3, "0")}`;
    const pHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${hrSheetCss("A4 portrait")}</style></head><body>
      <div class="sheet">
        <div class="topbar"></div>
        <div class="hdr">
          <div><h2>${esc(station)}</h2><div class="sub">قسيمة راتب شهر ${esc(p.month)}</div></div>
          <div class="code-box"><div style="color:#bae6fd;">رقم القسيمة</div><div style="font-weight:900;font-size:13px;">${slipNo}</div><div>${p.status === "paid" ? "مدفوع" : "معلّق"}</div></div>
        </div>
        <div class="content">
          <div class="grid2">
            <div class="card"><div class="row-kv"><span>اسم الموظف</span><b>${esc(eName)}</b></div><div class="row-kv"><span>المسمى الوظيفي</span><b>${esc(emp.job_title || "—")}</b></div></div>
            <div class="card"><div class="row-kv"><span>القسم</span><b>${esc(emp.department || "—")}</b></div><div class="row-kv"><span>تاريخ الإصدار</span><b>${todayIso()}</b></div></div>
          </div>
          <div class="grid2">
            <div style="border:1px solid #a7f3d0;border-radius:12px;overflow:hidden;">
              <div style="background:#ecfdf5;padding:7px 10px;font-weight:800;color:#065f46;border-bottom:1px solid #a7f3d0;">المستحقات والإضافات</div>
              <table style="margin:0;">
                <tr><td>الراتب الأساسي</td><td style="text-align:left;font-weight:700;">${fmt(p.base_salary)} ${cur()}</td></tr>
                <tr><td>البدلات</td><td style="text-align:left;font-weight:700;">${fmt(p.allowances)} ${cur()}</td></tr>
                <tr><td>المكافآت</td><td style="text-align:left;font-weight:700;color:#059669;">${fmt(p.bonuses)} ${cur()}</td></tr>
                <tr style="background:#ecfdf5;"><th>إجمالي المستحقات</th><th style="text-align:left;">${fmt(totEarn)} ${cur()}</th></tr>
              </table>
            </div>
            <div style="border:1px solid #fecdd3;border-radius:12px;overflow:hidden;">
              <div style="background:#fff1f2;padding:7px 10px;font-weight:800;color:#9f1239;border-bottom:1px solid #fecdd3;">الاستقطاعات والخصومات</div>
              <table style="margin:0;">
                <tr><td>خصم السلف</td><td style="text-align:left;font-weight:700;color:#be123c;">− ${fmt(p.advances_deduct)} ${cur()}</td></tr>
                <tr><td>خصومات أخرى</td><td style="text-align:left;font-weight:700;color:#be123c;">− ${fmt(p.other_deductions)} ${cur()}</td></tr>
                <tr><td>خصم الغياب (${p.absent_days || 0} يوم)</td><td style="text-align:left;font-weight:700;color:#be123c;">− ${fmt(p.absence_deduct)} ${cur()}</td></tr>
                <tr style="background:#fff1f2;"><th>إجمالي الاستقطاعات</th><th style="text-align:left;">− ${fmt(totDed)} ${cur()}</th></tr>
              </table>
            </div>
          </div>
          <div class="net-banner">
            <div><div style="color:#bae6fd;font-size:11px;font-weight:700;">الصافي المستحق للصرف</div><div style="font-size:12px;margin-top:3px;">${elwaTafqeet(p.net_salary)}</div></div>
            <div style="background:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.28);border-radius:12px;padding:8px 16px;font-size:22px;font-weight:900;">${fmt(p.net_salary)} <span style="font-size:12px;color:#bae6fd;">${cur()}</span></div>
          </div>
          <div class="sigs">
            <div class="sig">توقيع الموظف المستلم</div>
            <div class="sig">المحاسب / الإدارة المالية</div>
            <div class="sig">اعتماد المدير</div>
          </div>
        </div>
        <div class="ftr"><span>إشعار استلام راتب رسمي — يُحفظ في ملف الموظف</span><span>تاريخ الطباعة: ${todayIso()}</span></div>
      </div>
    </body></html>`;
    const waMsg = `💵 قسيمة راتب شهر ${p.month}
${station}
الموظف: ${eName}
إجمالي المستحقات: ${fmt(totEarn)} ${cur()}
الاستقطاعات: ${fmt(totDed)} ${cur()}
الصافي المستحق: ${fmt(p.net_salary)} ${cur()}
(${elwaTafqeet(p.net_salary)})`;
    printHtml(pHtml, slipNo, waMsg, emp.phone);
  };

  window.elwaHrPrintPayroll = async function (month) {
    const ov = await hrApi("/api/hr/overview");
    const emps = ov.employees || [];
    const mPay = (ov.payroll || []).filter((p) => p.month === month);
    const station = (window.STATE && window.STATE.settings && window.STATE.settings.station_name) || "مكتب بذرة نجاح";
    const rows = mPay.map((p) => `<tr><td>${esc(empName(emps, p.emp_id))}</td><td>${fmt(p.base_salary)}</td><td>${fmt(p.allowances)}</td><td>${fmt(p.bonuses)}</td><td>${fmt(p.advances_deduct)}</td><td>${fmt(Number(p.other_deductions || 0) + Number(p.absence_deduct || 0))}</td><td><b>${fmt(p.net_salary)}</b></td><td>${p.status === "paid" ? "مدفوع" : "معلّق"}</td></tr>`).join("");
    const tot = mPay.reduce((s, p) => s + Number(p.net_salary || 0), 0);
    const pHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>
      @page { margin: 10mm; size: A4 landscape; }
      body { font-family: Tahoma, sans-serif; direction: rtl; font-size: 10.5px; color:#111; }
      table { width:100%; border-collapse:collapse; margin-top:8px; }
      th, td { border:1px solid #94a3b8; padding:5px; text-align:right; }
      th { background:#e2e8f0; }
    </style></head><body>
      <h2 style="margin:0;">${esc(station)} — كشف مسير الرواتب لشهر ${esc(month)}</h2>
      <table><thead><tr><th>الموظف</th><th>أساسي</th><th>بدلات</th><th>مكافآت</th><th>سلف</th><th>خصومات/غياب</th><th>الصافي</th><th>الحالة</th></tr></thead><tbody>${rows}</tbody></table>
      <h3 style="text-align:left;">الإجمالي الصافي: ${fmt(tot)} ${cur()}</h3>
    </body></html>`;
    printHtml(pHtml, `Payroll_${month}`);
  };

  window.elwaHrToggleTimelineCell = async function (empId, dateStr, curStatus, month) {
    const cycle = { "": "present", present: "absent", absent: "sick", sick: "late", late: "annual", annual: "present", leave: "present" };
    const next = cycle[curStatus || ""] || "present";
    try {
      await hrApi("/api/hr/attendance", { method: "POST", body: { emp_id: empId, date: dateStr, status: next, mode: next === "present" ? "in" : "" } });
      window.elwaOpenHrHub("timeline", month);
    } catch (e) { toast(e.message); }
  };

  window.elwaHrEmpMonthReport = async function (empId, month) {
    const m = month || currentMonthIso();
    const [y, mo] = m.split("-").map(Number);
    const daysInMonth = (y && mo) ? new Date(y, mo, 0).getDate() : 30;
    const ov = await hrApi("/api/hr/overview");
    const e = (ov.employees || []).find((x) => Number(x.id) === Number(empId));
    if (!e) return;
    const empAtt = (ov.attendance || []).filter((a) => Number(a.emp_id) === Number(empId) && String(a.date || "").startsWith(m));
    const presentDays = empAtt.filter((a) => a.status === "present").length;
    const lateDays = empAtt.filter((a) => a.status === "late").length;
    const absentDays = empAtt.filter((a) => a.status === "absent").length;
    const sickDays = empAtt.filter((a) => a.status === "sick").length;
    const annualDays = empAtt.filter((a) => a.status === "annual" || a.status === "leave").length;

    const base = Number(e.base_salary || 0);
    const allow = Number(e.allowances || 0);
    const dayRate = base / daysInMonth;
    const absDed = Math.round(dayRate * absentDays);
    const bonuses = (ov.deductions || []).filter((d) => Number(d.emp_id) === Number(empId) && d.month === m && d.kind === "bonus").reduce((s, d) => s + Number(d.amount || 0), 0);
    const otherDed = (ov.deductions || []).filter((d) => Number(d.emp_id) === Number(empId) && d.month === m && d.kind !== "bonus").reduce((s, d) => s + Number(d.amount || 0), 0);
    const advDed = (ov.advances || []).filter((a) => Number(a.emp_id) === Number(empId) && !a.repaid && a.deduct_month === m).reduce((s, a) => s + Number(a.amount || 0), 0);
    const net = Math.max(0, Math.round(base + allow + bonuses - advDed - otherDed - absDed));
    const station = (window.STATE && window.STATE.settings && window.STATE.settings.station_name) || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية";

    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${hrSheetCss("A4 portrait")}</style></head><body>
      <div class="sheet">
        <div class="topbar"></div>
        <div class="hdr">
          <div><h2>${esc(station)}</h2><div class="sub">تقرير الحضور والمرتب التفصيلي — شهر ${esc(m)} (${daysInMonth} يوماً)</div></div>
          <div class="code-box"><div>أجر اليوم</div><div style="font-weight:900;font-size:13px;">${fmt(Math.round(dayRate))} ${cur()}</div></div>
        </div>
        <div class="content">
          <div class="card" style="margin-bottom:10px;">
            <div class="row-kv"><span>الموظف</span><b>${esc(e.full_name)}</b></div>
            <div class="row-kv"><span>المسمى / القسم</span><b>${esc(e.job_title || "—")} — ${esc(e.department || "—")}</b></div>
            <div class="row-kv"><span>معادلة أجر اليوم</span><b>${fmt(base)} ÷ ${daysInMonth} يوم = ${fmt(Math.round(dayRate))} ${cur()}</b></div>
          </div>
          <div class="kpis" style="grid-template-columns:repeat(5,1fr);margin-bottom:10px;">
            <div class="kpi" style="background:#dcfce7;"><div class="lbl">حضور</div><div class="val" style="color:#166534;">${presentDays}</div></div>
            <div class="kpi" style="background:#fee2e2;"><div class="lbl">غياب</div><div class="val" style="color:#991b1b;">${absentDays}</div></div>
            <div class="kpi" style="background:#fef9c3;"><div class="lbl">مرضي</div><div class="val" style="color:#854d0e;">${sickDays}</div></div>
            <div class="kpi" style="background:#ffedd5;"><div class="lbl">متأخر</div><div class="val" style="color:#9a3412;">${lateDays}</div></div>
            <div class="kpi" style="background:#e0f2fe;"><div class="lbl">سنوية</div><div class="val" style="color:#075985;">${annualDays}</div></div>
          </div>
          <table>
            <tr><th>الراتب الأساسي</th><td>${fmt(base)} ${cur()}</td></tr>
            <tr><th>البدلات</th><td>${fmt(allow)} ${cur()}</td></tr>
            <tr><th>المكافآت</th><td style="color:#059669;">+ ${fmt(bonuses)} ${cur()}</td></tr>
            <tr><th>خصم الغياب (${absentDays} × ${fmt(Math.round(dayRate))})</th><td style="color:#dc2626;">− ${fmt(absDed)} ${cur()}</td></tr>
            <tr><th>خصم السلف</th><td style="color:#dc2626;">− ${fmt(advDed)} ${cur()}</td></tr>
            <tr><th>خصومات أخرى</th><td style="color:#dc2626;">− ${fmt(otherDed)} ${cur()}</td></tr>
          </table>
          <div class="net-banner">
            <div><div style="color:#bae6fd;font-size:11px;">الصافي المستحق للشهر</div><div style="font-size:12px;">${elwaTafqeet(net)}</div></div>
            <div style="font-size:22px;font-weight:900;">${fmt(net)} ${cur()}</div>
          </div>
          <div class="sigs">
            <div class="sig">توقيع الموظف</div>
            <div class="sig">مسؤول الموارد البشرية</div>
            <div class="sig">اعتماد المدير</div>
          </div>
        </div>
      </div>
    </body></html>`;
    const waMsg = `📊 تقرير الحضور والراتب (${m})\n${station}\nالموظف: ${e.full_name}\nحضور: ${presentDays} | غياب: ${absentDays} | مرضي: ${sickDays} | متأخر: ${lateDays}\nأجر اليوم (${daysInMonth} يوم): ${fmt(Math.round(dayRate))} ${cur()}\nخصم الغياب: ${fmt(absDed)} ${cur()}\nالصافي المستحق: ${fmt(net)} ${cur()}`;
    printHtml(html, `HR_Report_${m}_${e.id}`, waMsg, e.phone);
  };


  window.elwaHrPrintEmployeesRoster = async function () {
    const ov = await hrApi("/api/hr/overview");
    const emps = ov.employees || [];
    const station = (window.STATE && window.STATE.settings && window.STATE.settings.station_name) || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية";
    const rows = emps.map((e, i) => {
      const tot = Number(e.base_salary || 0) + Number(e.allowances || 0);
      return `<tr>
        <td>${i + 1}</td>
        <td><b>${esc(e.full_name)}</b></td>
        <td>${esc(e.job_title || "—")}</td>
        <td>${esc(e.department || "—")}</td>
        <td dir="ltr">${esc(e.phone || "—")}</td>
        <td>${esc(e.qualification || "—")}</td>
        <td>${esc(e.national_id || "—")}</td>
        <td>${esc(e.hire_date || "—")}</td>
        <td>${fmt(e.base_salary)}</td>
        <td>${fmt(e.allowances)}</td>
        <td><b>${fmt(tot)}</b></td>
        <td>${HR_STATUS_LABELS[e.status || "active"] || "نشط"}</td>
      </tr>`;
    }).join("") || `<tr><td colspan="12" style="text-align:center;">لا يوجد موظفون</td></tr>`;
    const totSal = emps.reduce((s, e) => s + Number(e.base_salary || 0) + Number(e.allowances || 0), 0);
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${hrSheetCss("A4 landscape")}</style></head><body>
      <div class="sheet" style="max-width:100%;">
        <div class="topbar"></div>
        <div class="hdr"><div><h2>${esc(station)}</h2><div class="sub">كشف بيانات الموظفين الشامل — قسم الموارد البشرية (HR)</div></div><div class="code-box"><div>العدد</div><div style="font-weight:900;font-size:14px;">${emps.length}</div><div>${todayIso()}</div></div></div>
        <div class="content">
          <table><thead><tr><th>#</th><th>الاسم الكامل</th><th>المسمى</th><th>القسم</th><th>الهاتف</th><th>المؤهل</th><th>رقم البطاقة</th><th>التعيين</th><th>الأساسي</th><th>البدلات</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>${rows}</tbody></table>
          <div class="net-banner"><div>إجمالي الالتزام الشهري للرواتب (${emps.length} موظف)</div><div style="font-size:18px;font-weight:900;">${fmt(totSal)} ${cur()}</div></div>
        </div>
      </div>
    </body></html>`;
    const waMsg = `👥 كشف الموظفين — ${station}\nعدد الموظفين: ${emps.length}\nإجمالي الرواتب الشهرية: ${fmt(totSal)} ${cur()}`;
    printHtml(html, `HR_Roster_${todayIso()}`, waMsg);
  };

  window.elwaHrPrintTimeline = async function (month) {
    const m = month || currentMonthIso();
    const [tY, tM] = m.split("-").map(Number);
    const daysInMonth = (tY && tM) ? new Date(tY, tM, 0).getDate() : 30;
    const ov = await hrApi("/api/hr/overview");
    const emps = (ov.employees || []).filter((e) => (e.status || "active") !== "terminated");
    const atts = ov.attendance || [];
    const leaves = ov.leaves || [];
    const station = (window.STATE && window.STATE.settings && window.STATE.settings.station_name) || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية";
    const meta = {
      present: { bg: "#16a34a", fg: "#fff", lbl: "ح" },
      absent: { bg: "#dc2626", fg: "#fff", lbl: "غ" },
      sick: { bg: "#eab308", fg: "#111", lbl: "م" },
      late: { bg: "#f97316", fg: "#fff", lbl: "ت" },
      annual: { bg: "#0284c7", fg: "#fff", lbl: "س" },
      leave: { bg: "#0284c7", fg: "#fff", lbl: "ج" }
    };
    let thDays = "";
    for (let d = 1; d <= daysInMonth; d++) thDays += `<th style="padding:2px;font-size:8px;text-align:center;">${d}</th>`;
    const rows = emps.map((e) => {
      let cP = 0, cA = 0, cS = 0, cells = "";
      for (let d = 1; d <= daysInMonth; d++) {
        const dStr = `${m}-${String(d).padStart(2, "0")}`;
        const a = atts.find((x) => Number(x.emp_id) === Number(e.id) && x.date === dStr);
        let st = a ? a.status : "";
        if (!st) {
          const lv = leaves.find((l) => Number(l.emp_id) === Number(e.id) && l.status === "approved" && l.start_date <= dStr && l.end_date >= dStr);
          if (lv) st = lv.type === "sick" ? "sick" : "annual";
        }
        if (st === "present" || st === "late") cP++;
        if (st === "absent") cA++;
        if (st === "sick") cS++;
        const cm = meta[st] || { bg: "#fff", fg: "#94a3b8", lbl: "" };
        cells += `<td style="padding:2px;text-align:center;font-size:8px;font-weight:800;background:${cm.bg};color:${cm.fg};">${cm.lbl}</td>`;
      }
      return `<tr><td style="white-space:nowrap;font-weight:700;font-size:9px;">${esc(e.full_name)}</td>${cells}<td style="text-align:center;font-size:9px;font-weight:700;">${cP}</td><td style="text-align:center;font-size:9px;font-weight:700;color:#dc2626;">${cA}</td><td style="text-align:center;font-size:9px;font-weight:700;color:#b45309;">${cS}</td></tr>`;
    }).join("");
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${hrSheetCss("A4 landscape")} table th, table td { padding: 3px 2px; border:1px solid #94a3b8; }</style></head><body>
      <div class="sheet" style="max-width:100%;">
        <div class="topbar"></div>
        <div class="hdr"><div><h2>${esc(station)}</h2><div class="sub">تقرير تايم لاين الحضور والغياب الشهري — ${esc(m)} (${daysInMonth} يوم)</div></div><div class="code-box"><div>الموظفون</div><div style="font-weight:900;">${emps.length}</div></div></div>
        <div class="content">
          <table><thead><tr><th>الموظف</th>${thDays}<th>ح</th><th>غ</th><th>م</th></tr></thead><tbody>${rows}</tbody></table>
          <div style="margin-top:8px;font-size:10px;">🟢 ح: حاضر • 🔴 غ: غياب • 🟡 م: مرضي • 🟠 ت: متأخر • 🔵 س: سنوية</div>
        </div>
      </div>
    </body></html>`;
    printHtml(html, `HR_Timeline_${m}`, `🗓️ تقرير تايم لاين الحضور لشهر ${m} — ${station} (${emps.length} موظف)`);
  };



  window.elwaHrAddAsset = async function () {
    const employee_id = Number((document.getElementById("hrAssetEmp") || {}).value || 0);
    const item_name = String((document.getElementById("hrAssetName") || {}).value || "").trim();
    const serial_no = String((document.getElementById("hrAssetSerial") || {}).value || "").trim();
    const value = Number((document.getElementById("hrAssetVal") || {}).value || 0);
    const assigned_date = String((document.getElementById("hrAssetDate") || {}).value || todayIso());
    const notes = String((document.getElementById("hrAssetNote") || {}).value || "").trim();
    if (!employee_id || !item_name) { toast("اختر الموظف واكتب اسم العهدة"); return; }
    try {
      await hrApi("/api/hr/assets", { method: "POST", body: JSON.stringify({ employee_id, item_name, serial_no, value, assigned_date, notes }) });
      toast("✅ تم تسجيل تسليم العهدة");
      window.elwaOpenHrHub("assets");
    } catch (e) { toast(e.message || "تعذر الحفظ"); }
  };

  window.elwaHrReturnAsset = async function (assetId) {
    try {
      await hrApi(`/api/hr/assets/${assetId}/return`, { method: "PUT", body: JSON.stringify({ returned_date: todayIso() }) });
      toast("✅ تم تسجيل إرجاع العهدة");
      window.elwaOpenHrHub("assets");
    } catch (e) { toast(e.message || "تعذر التحديث"); }
  };

  window.elwaHrPrintAssetReceipt = async function (assetId) {
    const ov = await hrApi("/api/hr/overview");
    const a = (ov.assets || []).find((x) => Number(x.id) === Number(assetId));
    if (!a) { toast("العهدة غير موجودة"); return; }
    const e = (ov.employees || []).find((x) => Number(x.id) === Number(a.employee_id)) || {};
    const station = (window.STATE && window.STATE.settings && window.STATE.settings.station_name) || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية";
    const logo = (window.STATE && window.STATE.settings && window.STATE.settings.station_logo) || "";
    const logoImg = logo ? `<img src="${logo}" style="width:56px;height:56px;object-fit:contain;border-radius:10px;background:#fff;padding:4px;" />` : "";
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${hrSheetCss("A4 portrait")}</style></head><body>
      <div class="sheet">
        <div class="topbar"></div>
        <div class="hdr">
          <div style="display:flex;gap:12px;align-items:center;">${logoImg}<div><h2>${esc(station)}</h2><div class="sub">إقرار استلام عهدة ومعدات عمل — الموارد البشرية (HR)</div></div></div>
          <div class="code-box"><div>رقم الإقرار</div><div style="font-weight:900;">AST-${a.id}</div></div>
        </div>
        <div class="content">
          <div class="card">
            <div class="card-title">بيانات الموظف المستلم والعهدة</div>
            <div class="row-kv"><span>اسم الموظف</span><b>${esc(e.full_name || ("#" + a.employee_id))}</b></div>
            <div class="row-kv"><span>المسمى / القسم</span><b>${esc(e.job_title || "—")} / ${esc(e.department || "—")}</b></div>
            <div class="row-kv"><span>اسم العهدة</span><b>${esc(a.item_name)}</b></div>
            <div class="row-kv"><span>الرقم التسلسلي</span><b>${esc(a.serial_no || "—")}</b></div>
            <div class="row-kv"><span>القيمة التقديرية</span><b>${fmt(a.value)} ${cur()}</b></div>
            <div class="row-kv"><span>تاريخ التسليم</span><b>${esc(a.assigned_date || "—")}</b></div>
            <div class="row-kv"><span>الحالة</span><b>${a.status === "returned" ? "مرتجعة بتاريخ " + esc(a.returned_date) : "مسلّمة (في عهدة الموظف)"}</b></div>
            ${a.notes ? `<div class="row-kv"><span>ملاحظات</span><b>${esc(a.notes)}</b></div>` : ""}
          </div>
          <p style="font-size:11.5px;line-height:1.8;margin-top:12px;">أقرّ أنا المذكور أعلاه باستلام العهدة الموضحة بياناتها في حالة صالحة للعمل، وأتعهد بالمحافظة عليها وعدم استخدامها في غير أغراض العمل، وإعادتها للإدارة عند انتهاء الحاجة إليها أو انتهاء فترة العمل.</p>
          <div class="sigs">
            <div class="sig">توقيع الموظف المستلم</div>
            <div class="sig">مسؤول الموارد البشرية</div>
            <div class="sig">اعتماد مدير المحطة</div>
          </div>
        </div>
        <div class="ftr"><span>${esc(station)} — بذرة نجاح</span><span>تاريخ الطباعة: ${todayIso()}</span></div>
      </div>
    </body></html>`;
    printHtml(html, `HR_Asset_AST_${a.id}`, `🎒 إقرار استلام عهدة: ${a.item_name} — ${e.full_name || ""}`, e.phone || "");
  };

  window.elwaHrExpiryAlerts = function (emps) {
    const out = [];
    (emps || []).forEach((e) => {
      [["id_expiry", "البطاقة الشخصية"], ["contract_end", "عقد العمل"]].forEach(([k, lbl]) => {
        const d = daysUntil(e[k]);
        if (d !== null && d <= 60) out.push({ id: e.id, name: e.full_name, field: k, label: lbl, daysLeft: d, date: e[k] });
      });
    });
    return out.sort((a, b) => a.daysLeft - b.daysLeft);
  };
  window.elwaHrPreviewHtml = printHtml;
  window.elwaHrSheetCss = hrSheetCss;
  window.elwaHrTafqeet = elwaTafqeet;
  window.elwaGetReportTheme = getReportTheme;
  window.openDaftarHrHub = window.elwaOpenHrHub;
  window.daftarHrPrintHtml = printHtml;
})();
