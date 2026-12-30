/*
 * مكتب بذرة نجاح للخدمات والإستشارات الزراعية — Seed of Success
 * محرر بذرة نجاح الاحترافي — تطبيق وورد ومعاينة A4 PDF الرسمية (v2.14)
 * كل زر يعمل فعلياً: تحرير حقيقي + معاينة ورق A4 حقيقية + طباعة/حفظ PDF عبر PrintManager
 * + تصدير Word (.doc) عبر saveHtmlToDownloads + حفظ/تراجع/إعادة/بحث/استبدال/جداول/صور/تواقيع.
 */
(function () {
  "use strict";

  const MODAL_ID = "bithraWordEditorModal";
  const SAVE_KEY = "bithra_word_last_doc_v214";
  const A4_W_PORT = 794;
  const A4_H_PORT = 1123;

  let _origBridgePrint = null;
  let _origNativePrintEl = null;
  let _bypassOnce = false;
  let _activeJobName = "SeedOfSuccess_Document";
  let _activeEditable = null;
  let _activeTableCell = null;
  let _activeTableWrap = null;
  let _activeImgBlock = null;
  let _activeTextBox = null;
  let _history = [];
  let _histIdx = -1;
  let _saveTimer = null;

  const _state = {
    docName: "مستند رسمي - بذرة نجاح",
    orientation: "portrait",
    showHeader: true,
    showFooter: true,
    showWatermark: true,
    repeatHeader: true,
    repeatFooter: true,
    showGuides: false,
    showRuler: true,
    darkDesk: false,
    wmOpacity: 10,
    wmScale: 100,
    wmRot: 0,
    hdrHeight: 160,
    ftrHeight: 68,
    margins: { top: 6, bottom: 5, right: 8, left: 8 },
    fontFamily: "'Cairo','Tajawal','Noto Sans Arabic',Arial,sans-serif",
    bodySize: 13,
    lineHeight: 1.6,
    primary: "#0d5c2f",
    accent: "#a6ce39",
    zoom: 1,
    headerUri: "",
    footerUri: "",
    wmUri: "",
  };

  function getHeaderUri() {
    return _state.headerUri || window.__BITHRA_HEADER_B64__ || "./bithra-header.jpg";
  }
  function getFooterUri() {
    return _state.footerUri || window.__BITHRA_FOOTER_B64__ || "./bithra-footer.jpg";
  }
  function getWmUri() {
    return _state.wmUri || window.__BITHRA_LOGO_B64__ || "./bithra-logo.png";
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }


  /* -------- Global Date Mode Helper (ميلادي / هجري / كلاهما) -------- */
  window.bithraGetDateMode = function () {
    try { return localStorage.getItem("bithra_date_mode") || "greg"; } catch (e) { return "greg"; }
  };
  function syncDaftarDatePrefs(m) {
    try {
      const calMode = m === "hijri" ? "hijri" : (m === "both" ? "both" : "gregorian");
      const cur = JSON.parse(localStorage.getItem("daftar_date_prefs_v1") || "{}");
      cur.calendar_mode = calMode;
      if (!cur.time_format) cur.time_format = "12";
      localStorage.setItem("daftar_date_prefs_v1", JSON.stringify(cur));
      const cEl = document.getElementById("calModeSelect");
      if (cEl) cEl.value = calMode;
      if (typeof updateLiveClockAndDates === "function") updateLiveClockAndDates();
    } catch (e) {}
  }
  window.bithraSetDateMode = function (mode) {
    const m = (mode === "hijri" || mode === "both") ? mode : "greg";
    try { localStorage.setItem("bithra_date_mode", m); } catch (e) {}
    syncDaftarDatePrefs(m);
    document.querySelectorAll(".bithra-date-mode-sel").forEach((el) => { el.value = m; });
    document.querySelectorAll(".bithra-date-mode-btn").forEach((btn) => {
      const active = btn.getAttribute("data-mode") === m;
      btn.style.background = active ? "#0d5c2f" : "";
      btn.style.color = active ? "#fff" : "";
      btn.style.borderColor = active ? "#0d5c2f" : "";
    });
    // Update live open A4 paper dates if editor is visible
    document.querySelectorAll("#bwePages .bwe-m-date").forEach((el) => {
      const raw = el.getAttribute("data-iso") || todayIso();
      el.textContent = window.bithraFormatDate(raw);
    });
    if (typeof toast === "function") {
      const lbl = m === "hijri" ? "هجري" : (m === "both" ? "ميلادي + هجري" : "ميلادي");
      toast("📅 تم ضبط تنسيق التاريخ إلى: " + lbl);
    }
  };
  window.bithraFormatDate = function (isoStr) {
    const raw = String(isoStr || todayIso()).trim();
    const isoMatch = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
    const d = isoMatch ? new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])) : new Date();
    const greg = isoMatch ? isoMatch[0] : todayIso();
    const mode = window.bithraGetDateMode();
    if (mode === "greg") return greg;
    let hijri = "";
    try {
      hijri = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    } catch (e) {
      try { hijri = new Intl.DateTimeFormat("ar-SA-u-ca-islamic", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d); } catch (e2) { hijri = ""; }
    }
    if (!hijri) return greg;
    return mode === "hijri" ? hijri : (greg + " | " + hijri);
  };


  function initDateModeUi() {
    try {
      const m = window.bithraGetDateMode ? window.bithraGetDateMode() : "greg";
      syncDaftarDatePrefs(m);
      document.querySelectorAll(".bithra-date-mode-sel").forEach((el) => { el.value = m; });
      document.querySelectorAll(".bithra-date-mode-btn").forEach((btn) => {
        const active = btn.getAttribute("data-mode") === m;
        btn.style.background = active ? "#0d5c2f" : "";
        btn.style.color = active ? "#fff" : "";
        btn.style.borderColor = active ? "#0d5c2f" : "";
      });
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initDateModeUi);
  else setTimeout(initDateModeUi, 250);

  /* -------- 3-Column Professional Header & Footer (يمين | وسط | يسار) -------- */
  const HF3_KEY = "bithra_hf_3col_v1";
  function defaultHf3() {
    return {
      mode: "3col",
      hr: { type: "text", text: "مركز بذرة نجاح للإستشارات\nوالخدمات الزراعية\nتوريد وتركيب البيوت المحمية والمعدات الزراعية", img: "" },
      hc: { type: "image", text: "بذرة نجاح", img: "" },
      hl: { type: "text", text: "Seed of Success Center for\nConsulting & Agricultural Services\nمعاً.. نحو زراعة مستدامة ومزدهرة", img: "" },
      fr: { type: "text", text: "📍 صنعاء - شملان\nجوار مصنع مياه صنعاء", img: "" },
      fc: { type: "text", text: "📞 +967 771990741\n716675320", img: "" },
      fl: { type: "text", text: "✉️ info@seedofsuccess.com\n🌐 www.seedofsuccess.com", img: "" },
    };
  }
  function getHf3() {
    try {
      const def = defaultHf3();
      const raw = JSON.parse(localStorage.getItem(HF3_KEY) || "{}");
      return {
        mode: raw.mode === "banner" ? "banner" : "3col",
        hr: Object.assign({}, def.hr, raw.hr || {}),
        hc: Object.assign({}, def.hc, raw.hc || {}),
        hl: Object.assign({}, def.hl, raw.hl || {}),
        fr: Object.assign({}, def.fr, raw.fr || {}),
        fc: Object.assign({}, def.fc, raw.fc || {}),
        fl: Object.assign({}, def.fl, raw.fl || {}),
      };
    } catch (e) { return defaultHf3(); }
  }
  function saveHf3(cfg) {
    try { localStorage.setItem(HF3_KEY, JSON.stringify(cfg)); } catch (e) {}
  }
  function renderHfZone(z, fallbackImg, align) {
    if (z.type === "image") {
      const src = z.img || fallbackImg || "";
      if (src) return `<img src="${src}" alt="" style="max-height:76px;max-width:100%;object-fit:contain;display:inline-block;" />`;
    }
    const htmlTxt = esc(z.text || "").replace(/\n/g, "<br/>");
    return `<div style="font-size:10.5px;line-height:1.45;font-weight:700;color:#0d5c2f;text-align:${align};white-space:normal;word-break:break-word;">${htmlTxt}</div>`;
  }
  function buildHdrInnerHtml() {
    const cfg = getHf3();
    if (cfg.mode === "banner") return `<img src="${getHeaderUri()}" alt="ترويسة بذرة نجاح" style="width:100%;height:100%;display:block;object-fit:contain;" />`;
    const logoFallback = (typeof getWmUri === "function" && getWmUri()) || getHeaderUri();
    return `<div class="bwe-hf3-hdr" style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;padding:6px 10mm 6px;border-bottom:2.5px solid #0d5c2f;background:#fff;">
      <div style="text-align:right;min-width:0;">${renderHfZone(cfg.hr, logoFallback, "right")}</div>
      <div style="text-align:center;min-width:72px;padding:0 6px;">${renderHfZone(cfg.hc, logoFallback, "center")}</div>
      <div style="text-align:left;min-width:0;direction:ltr;">${renderHfZone(cfg.hl, logoFallback, "left")}</div>
    </div>`;
  }
  function buildFtrInnerHtml() {
    const cfg = getHf3();
    if (cfg.mode === "banner") return `<img src="${getFooterUri()}" alt="تذييل بذرة نجاح" style="width:100%;height:100%;display:block;object-fit:contain;" />`;
    const logoFallback = (typeof getWmUri === "function" && getWmUri()) || getFooterUri();
    return `<div class="bwe-hf3-ftr" style="display:grid;grid-template-columns:1fr 1fr 1fr;align-items:center;gap:8px;padding:5px 10mm 6px;border-top:2px solid #0d5c2f;background:#f4fbf5;">
      <div style="text-align:right;min-width:0;font-size:9.5px;">${renderHfZone(cfg.fr, logoFallback, "right")}</div>
      <div style="text-align:center;min-width:0;font-size:9.5px;direction:ltr;">${renderHfZone(cfg.fc, logoFallback, "center")}</div>
      <div style="text-align:left;min-width:0;font-size:9.5px;direction:ltr;">${renderHfZone(cfg.fl, logoFallback, "left")}</div>
    </div>`;
  }
  function refreshAllHf3() {
    document.querySelectorAll("#bwePages .bwe-hdr").forEach((el) => { el.innerHTML = buildHdrInnerHtml(); });
    document.querySelectorAll("#bwePages .bwe-ftr").forEach((el) => { el.innerHTML = buildFtrInnerHtml(); });
  }
  window.bithraOpenHf3Panel = function () {
    let ov = document.getElementById("bithraHf3Modal");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "bithraHf3Modal";
      ov.style.cssText = "position:fixed;inset:0;z-index:20000;background:rgba(0,0,0,0.65);display:flex;align-items:center;justify-content:center;padding:12px;";
      document.body.appendChild(ov);
    }
    const cfg = getHf3();
    const zones = [
      ["hr", "الترويسة — يمين"], ["hc", "الترويسة — وسط"], ["hl", "الترويسة — يسار"],
      ["fr", "الفوتر — يمين"], ["fc", "الفوتر — وسط"], ["fl", "الفوتر — يسار"],
    ];
    ov.innerHTML = `<div style="width:100%;max-width:520px;max-height:88vh;overflow:auto;background:#fff;color:#0f172a;border-radius:14px;padding:14px;direction:rtl;font-family:Cairo,Tahoma,sans-serif;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <strong style="font-size:14.5px;color:#0d5c2f;">🏛️ تخصيص الترويسة والفوتر (3 أقسام)</strong>
        <button type="button" id="hf3CloseBtn" style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:4px 10px;cursor:pointer;">إغلاق</button>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:10px;align-items:center;">
        <label style="font-size:12px;font-weight:700;">النمط:</label>
        <select id="hf3ModeSel" style="flex:1;padding:6px;border:1px solid #cbd5e1;border-radius:8px;">
          <option value="3col" ${cfg.mode === "3col" ? "selected" : ""}>3 أقسام مستقلة (نص أو صورة) — احترافي</option>
          <option value="banner" ${cfg.mode === "banner" ? "selected" : ""}>صورة بانر كاملة موحدة</option>
        </select>
      </div>
      <div style="display:grid;gap:8px;">
        ${zones.map(([k, lbl]) => {
          const z = cfg[k];
          return `<div style="border:1px solid #cbd5e1;border-radius:10px;padding:8px;background:#f8fafc;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px;">
              <b style="font-size:11.5px;color:#0d5c2f;">${lbl}</b>
              <select data-hf3-type="${k}" style="padding:3px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;">
                <option value="text" ${z.type === "text" ? "selected" : ""}>نص</option>
                <option value="image" ${z.type === "image" ? "selected" : ""}>صورة</option>
              </select>
            </div>
            <textarea data-hf3-text="${k}" rows="2" style="width:100%;box-sizing:border-box;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px;font-family:inherit;">${esc(z.text || "")}</textarea>
            <div style="display:flex;gap:6px;align-items:center;margin-top:4px;">
              <input type="file" accept="image/*" data-hf3-file="${k}" style="font-size:10.5px;flex:1;" />
              ${z.img ? `<button type="button" data-hf3-clr="${k}" style="font-size:10px;padding:2px 6px;border:1px solid #ef4444;color:#ef4444;background:#fff;border-radius:5px;cursor:pointer;">حذف الصورة</button>` : ""}
            </div>
          </div>`;
        }).join("")}
      </div>
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button type="button" id="hf3SaveBtn" style="flex:1;background:#0d5c2f;color:#fff;border:none;border-radius:8px;padding:9px;font-weight:800;cursor:pointer;">💾 حفظ وتطبيق على كل التقارير</button>
        <button type="button" id="hf3ResetBtn" style="background:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1;border-radius:8px;padding:9px;font-weight:700;cursor:pointer;">↺ افتراضي</button>
      </div>
    </div>`;
    ov.style.display = "flex";
    ov.querySelector("#hf3CloseBtn").onclick = () => { ov.style.display = "none"; };
    ov.querySelector("#hf3ResetBtn").onclick = () => { saveHf3(defaultHf3()); refreshAllHf3(); window.bithraOpenHf3Panel(); };
    ov.querySelectorAll("[data-hf3-clr]").forEach((btn) => {
      btn.onclick = () => { const c = getHf3(); c[btn.dataset.hf3Clr].img = ""; saveHf3(c); refreshAllHf3(); window.bithraOpenHf3Panel(); };
    });
    ov.querySelectorAll("[data-hf3-file]").forEach((inp) => {
      inp.onchange = (ev) => {
        const f = ev.target.files && ev.target.files[0];
        if (!f) return;
        const k = inp.dataset.hf3File;
        const rd = new FileReader();
        rd.onload = () => { const c = getHf3(); c[k].img = String(rd.result || ""); c[k].type = "image"; saveHf3(c); refreshAllHf3(); if (typeof notify === "function") notify("✅ تم تحديث صورة " + k); };
        rd.readAsDataURL(f);
      };
    });
    ov.querySelector("#hf3SaveBtn").onclick = () => {
      const c = getHf3();
      c.mode = ov.querySelector("#hf3ModeSel").value;
      zones.forEach(([k]) => {
        c[k].type = ov.querySelector(`[data-hf3-type="${k}"]`).value;
        c[k].text = ov.querySelector(`[data-hf3-text="${k}"]`).value;
      });
      saveHf3(c);
      refreshAllHf3();
      ov.style.display = "none";
      if (typeof notify === "function") notify("✅ تم حفظ وتطبيق الترويسة والفوتر (3 أقسام) على كل تقارير A4");
    };
  };

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function notify(msg) {
    const m = document.getElementById(MODAL_ID);
    if (!m || m.style.display === "none") {
      if (typeof window.toast === "function") window.toast(msg);
      return;
    }
    let t = document.getElementById("bweToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "bweToast";
      t.style.cssText = "position:fixed;bottom:46px;left:50%;transform:translateX(-50%);z-index:10200;background:#0d5c2f;color:#fff;border:1.5px solid #a6ce39;padding:8px 18px;border-radius:99px;font-size:12.5px;font-weight:800;box-shadow:0 8px 24px rgba(0,0,0,0.45);transition:opacity 0.2s;max-width:92vw;text-align:center;";
      m.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = "1";
    clearTimeout(t._tid);
    t._tid = setTimeout(() => { t.style.opacity = "0"; }, 2800);
  }

  function injectStylesOnce() {
    if (document.getElementById("bweStyles")) return;
    const st = document.createElement("style");
    st.id = "bweStyles";
    st.textContent = `
      #${MODAL_ID} { display:none; position:fixed; inset:0; z-index:10060; flex-direction:column; background:#e2e7ec; color:#1f2933; direction:rtl; font-family:'Cairo','Tajawal','Noto Sans Arabic',Arial,sans-serif; overflow:hidden; }
      #${MODAL_ID}.dark-desk { background:#1e242a; color:#e8eef2; }
      .bwe-titlebar { background:#0d5c2f; color:#fff; min-height:44px; padding:4px 8px; display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; flex-shrink:0; box-shadow:0 2px 6px rgba(0,0,0,0.2); }
      .bwe-tb-group { display:flex; align-items:center; gap:5px; flex-wrap:wrap; }
      .bwe-badge { width:26px; height:26px; border-radius:6px; background:#fff; color:#0d5c2f; font-weight:900; font-size:13px; display:inline-flex; align-items:center; justify-content:center; }
      .bwe-qbtn { font-family:inherit; font-size:11.5px; font-weight:700; color:#fff; background:rgba(255,255,255,0.14); border:1px solid rgba(255,255,255,0.22); border-radius:6px; height:30px; padding:0 9px; cursor:pointer; white-space:nowrap; }
      .bwe-qbtn:hover { background:rgba(255,255,255,0.26); }
      .bwe-qbtn:disabled { opacity:0.4; cursor:not-allowed; }
      .bwe-qbtn.accent { background:#a6ce39; color:#083d1f; border-color:#a6ce39; font-weight:900; }
      .bwe-qbtn.close { background:#b91c1c; border-color:#dc2626; }
      .bwe-name-inp { font-family:inherit; font-size:12px; font-weight:700; color:#fff; background:rgba(255,255,255,0.14); border:1px solid rgba(255,255,255,0.2); border-radius:6px; padding:4px 8px; width:170px; max-width:45vw; outline:none; text-align:center; }
      .bwe-ribbon { background:#f8fafb; border-bottom:1px solid #cbd5e1; flex-shrink:0; }
      #${MODAL_ID}.dark-desk .bwe-ribbon { background:#273038; border-color:#3a4652; }
      .bwe-tabs { display:flex; gap:2px; padding:3px 8px 0; border-bottom:1px solid #dce3e8; overflow-x:auto; scrollbar-width:none; }
      .bwe-tabs::-webkit-scrollbar { display:none; }
      .bwe-tab { font-family:inherit; font-size:11.5px; font-weight:700; color:#475569; background:transparent; border:none; border-bottom:2.5px solid transparent; padding:6px 10px; cursor:pointer; white-space:nowrap; border-radius:6px 6px 0 0; }
      #${MODAL_ID}.dark-desk .bwe-tab { color:#cbd5e1; }
      .bwe-tab.active { color:#0d5c2f; border-bottom-color:#0d5c2f; background:#fff; font-weight:800; }
      #${MODAL_ID}.dark-desk .bwe-tab.active { color:#a6ce39; border-bottom-color:#a6ce39; background:#222930; }
      .bwe-panels { background:#fff; padding:5px 8px; overflow-x:auto; min-height:46px; }
      #${MODAL_ID}.dark-desk .bwe-panels { background:#222930; }
      .bwe-panel { display:none; align-items:center; gap:6px; min-width:max-content; }
      .bwe-panel.active { display:flex; }
      .bwe-grp { display:flex; align-items:center; gap:4px; padding-left:7px; border-left:1px solid #e2e8f0; }
      .bwe-grp:last-child { border-left:none; padding-left:0; }
      .bwe-rbtn { font-family:inherit; font-size:11px; font-weight:700; color:#1e293b; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; height:30px; padding:0 7px; cursor:pointer; white-space:nowrap; display:inline-flex; align-items:center; gap:3px; }
      #${MODAL_ID}.dark-desk .bwe-rbtn { background:#334155; color:#f1f5f9; border-color:#475569; }
      .bwe-rbtn.soft { background:#ecfdf5; border-color:#86efac; color:#0d5c2f; }
      .bwe-rbtn.danger { color:#b91c1c; background:#fef2f2; border-color:#fca5a5; }
      .bwe-sel { font-family:inherit; font-size:11px; font-weight:700; height:30px; padding:0 5px; border:1px solid #cbd5e1; border-radius:6px; background:#fff; color:#1e293b; }
      .bwe-col { display:inline-flex; align-items:center; gap:2px; font-size:11px; font-weight:700; border:1px solid #cbd5e1; border-radius:6px; height:30px; padding:0 4px; background:#fff; color:#1e293b; }
      .bwe-col input { width:18px; height:18px; border:none; background:transparent; padding:0; cursor:pointer; }
      .bwe-sl { display:inline-flex; align-items:center; gap:4px; font-size:10.5px; font-weight:700; border:1px solid #cbd5e1; border-radius:6px; height:30px; padding:0 6px; background:#f8fafc; color:#334155; }
      .bwe-sl input[type=range] { width:58px; accent-color:#0d5c2f; }
      .bwe-findbar { display:none; gap:6px; flex-wrap:wrap; align-items:center; background:#f0fdf4; border-bottom:1.5px solid #0d5c2f; padding:6px 10px; flex-shrink:0; }
      .bwe-findbar.open { display:flex; }
      .bwe-findbar input { font-family:inherit; font-size:12px; padding:4px 8px; border:1px solid #94a3b8; border-radius:6px; background:#fff; color:#111; }
      .bwe-scroll { flex:1; overflow:auto; padding:10px 8px 40px; display:flex; flex-direction:column; align-items:center; gap:14px; }
      .bwe-ruler { height:20px; background:#fff; border:1px solid #cbd5e1; border-radius:3px; position:relative; overflow:hidden; flex-shrink:0; font-size:8px; color:#475569; display:flex; justify-content:space-between; align-items:flex-end; padding:0 4px; }
      .bwe-ruler.hidden { display:none; }
      .bwe-page-card { display:flex; flex-direction:column; align-items:center; width:100%; }
      .bwe-page-bar { display:flex; justify-content:space-between; align-items:center; gap:6px; background:#fff; border:1px solid #cbd5e1; border-bottom:none; border-radius:8px 8px 0 0; padding:3px 10px; font-size:11px; font-weight:800; color:#475569; }
      .bwe-page-scaler { position:relative; flex-shrink:0; }
      .bwe-page { width:794px; min-height:1123px; background:#fff; color:#111; position:absolute; top:0; right:0; transform-origin:top right; box-shadow:0 8px 28px rgba(0,0,0,0.22); display:flex; flex-direction:column; justify-content:space-between; overflow:hidden; direction:rtl; }
      .bwe-page.landscape { width:1123px; min-height:794px; }
      .bwe-guides { display:none; position:absolute; inset:0; pointer-events:none; z-index:9; }
      #${MODAL_ID}.show-guides .bwe-guides { display:block; }
      .bwe-guides-in { position:absolute; border:1.5px dashed rgba(220,38,38,0.55); }
      .bwe-wm { position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); pointer-events:none; z-index:1; width:340px; max-width:70%; opacity:0.10; }
      .bwe-wm img { width:100%; height:auto; display:block; object-fit:contain; }
      .bwe-hdr { position:relative; z-index:2; width:100%; background:#fff; flex-shrink:0; }
      .bwe-hdr img { width:100%; height:100%; display:block; object-fit:contain; }
      .bwe-meta { position:relative; z-index:2; display:block !important; width:100%; padding:6px 10mm 6px; border-bottom:2px solid #0d5c2f; background:#f4fbf5; font-size:12px; }
      .bwe-meta [contenteditable="true"] { min-width:50px; display:inline-block; padding:0 3px; border-radius:3px; outline:none; }
      .bwe-meta [contenteditable="true"]:focus { background:#fef9c3; }
      .bwe-lbl { font-weight:800; color:#0d5c2f; }
      .bwe-content { position:relative; z-index:2; flex:0 0 auto; padding:4mm 8mm; margin-top:0; font-size:13px; line-height:1.5; outline:none; }
      .bwe-content [contenteditable="true"]:focus, .bwe-content:focus { background:rgba(166,206,57,0.06); }
          .bwe-content .card, .bwe-content .metric-pill, .bwe-content .stat-card, .bwe-content .kpi-card, .bwe-content .stmt-summary > div, .bwe-content .inv-summary > div { background:#f0fdf4 !important; color:#111827 !important; border:1px solid #bbf7d0 !important; box-shadow:none !important; }
    .bwe-content .text-muted { color:#475569 !important; }
    /* Unified table-matched white-paper theme for invoices, vouchers, collections & entries */
    .bwe-content .inv-summary, .bwe-content .inv-qr-wrap, .bwe-content .inv-tafqeet-box, .bwe-content .tx-card, .bwe-content .receipt-box, .bwe-content .receipt-card, .bwe-content .receipt, .bwe-content .tx-detail, .bwe-content .tx-box, .bwe-content .voucher-box, .bwe-content .metric-pill, .bwe-content .stat-card, .bwe-content .kpi-card, .bwe-content .kpi-box, .bwe-content .card, .bwe-content .stmt-summary > div, .bwe-content .summary-grid > div { background:#ffffff !important; background-color:#ffffff !important; color:#111827 !important; border:1px solid #cbd5e1 !important; border-radius:4px !important; box-shadow:none !important; padding:6px 8px !important; }
    .bwe-content .inv-summary { padding:0 !important; overflow:hidden !important; border:1px solid #94a3b8 !important; }
    .bwe-content .inv-sum-line { display:flex !important; justify-content:space-between !important; align-items:center !important; gap:10px !important; padding:5px 10px !important; border:none !important; border-bottom:1px solid #e2e8f0 !important; font-size:12px !important; color:#111827 !important; background:#ffffff !important; border-radius:0 !important; }
    .bwe-content .inv-sum-line:last-child { border-bottom:none !important; }
    .bwe-content .inv-sum-line.total { background:#f0fdf4 !important; color:#0d5c2f !important; font-weight:900 !important; font-size:13.5px !important; border-top:1px solid #86efac !important; border-bottom:1px solid #86efac !important; }
    .bwe-content .inv-qr-wrap { border:none !important; border-top:1px solid #e2e8f0 !important; border-bottom:1px solid #e2e8f0 !important; border-radius:0 !important; background:#f8faf8 !important; }
    .bwe-content .inv-tafqeet-box { background:#f0fdf4 !important; border:1px solid #86efac !important; border-right:3px solid #0d5c2f !important; color:#14532d !important; font-weight:800 !important; font-size:11.5px !important; text-align:center !important; }
    .bwe-content table { width:100%; border-collapse:collapse; margin:6px 0; font-size:12px; }
      .bwe-content th { background:#0d5c2f; color:#fff; border:1px solid #083d1f; padding:5px 6px; font-weight:800; text-align:center; }
      .bwe-content td { border:1px solid #94a3b8; padding:5px 6px; color:#111; vertical-align:middle; }
      .bwe-content tbody tr, .bwe-content tbody td, .bwe-content table { background:transparent !important; }
      .bwe-content tfoot td, .bwe-content tfoot th, .bwe-content tr.total-row td, .bwe-content .bwe-fx-grand { background:#ecfdf5 !important; }
      .bwe-content table.borderless td, .bwe-content table.borderless th { border-color:transparent !important; }
      .bwe-content .bwe-callout { background:#f0fdf4; border-right:4px solid #0d5c2f; border-radius:6px; padding:8px 11px; margin:6px 0; font-weight:600; }
      .bwe-content .bwe-doc-title { text-align:center; font-size:18px; font-weight:900; color:#0d5c2f; text-decoration:underline; margin:4px 0 8px; }
      .bwe-content .bwe-subject-box { text-align:center; font-size:14px; font-weight:800; color:#0b4a26; border-bottom:1.5px solid #0d5c2f; padding-bottom:5px; margin-bottom:6px; }
      .bwe-content .bwe-sub-title { font-size:13.5px; font-weight:800; color:#0d5c2f; margin-top:6px; }
      .bwe-content .bwe-sig-grid { display:grid; grid-template-columns:1fr 1fr; gap:18px; margin-top:14px; text-align:center; font-weight:700; }
      .bwe-content .bwe-sig-box { border:1px dashed #94a3b8; border-radius:6px; padding:8px; }
      .bwe-content .bwe-sig-line { margin:28px auto 0; border-top:1.2px solid #334155; width:75%; padding-top:3px; font-size:11px; color:#475569; }
      .bwe-floating { position:absolute; inset:0; z-index:7; pointer-events:none; }
      .bwe-tb { position:absolute; min-width:120px; min-height:46px; background:rgba(255,255,255,0.96); border:1.5px solid #0d5c2f; border-radius:6px; padding:20px 8px 8px; pointer-events:auto; box-shadow:0 3px 12px rgba(0,0,0,0.16); }
      .bwe-tb-drag { position:absolute; top:0; left:0; right:0; height:18px; background:#0d5c2f; color:#fff; font-size:10px; font-weight:800; display:flex; align-items:center; justify-content:space-between; padding:0 6px; cursor:move; border-radius:4px 4px 0 0; }
      .bwe-tb-body { outline:none; font-size:12.5px; min-height:22px; }
      .bwe-ftr { position:relative; z-index:2; width:100%; background:#fff; margin-top:auto; flex-shrink:0; }
      .bwe-ftr img { width:100%; height:100%; display:block; object-fit:contain; }
      .bwe-status { height:28px; background:#0d5c2f; color:#e8f5e9; display:flex; align-items:center; justify-content:space-between; padding:0 10px; font-size:10.5px; font-weight:700; flex-shrink:0; gap:8px; }
      .bwe-sbtn { background:rgba(255,255,255,0.16); border:none; color:#fff; border-radius:4px; padding:2px 6px; font-size:10.5px; font-weight:800; cursor:pointer; }
    `;
    document.head.appendChild(st);
  }

  function ensureModal() {
    injectStylesOnce();
    let m = document.getElementById(MODAL_ID);
    if (m) return m;
    m = document.createElement("div");
    m.id = MODAL_ID;
    m.innerHTML = `
      <input type="file" id="bweHdrFile" accept="image/*" style="display:none;" />
      <input type="file" id="bweFtrFile" accept="image/*" style="display:none;" />
      <input type="file" id="bweWmFile" accept="image/*" style="display:none;" />
      <input type="file" id="bweImgFile" accept="image/*" style="display:none;" />
      <input type="file" id="bweJsonFile" accept=".json,application/json" style="display:none;" />

      <div class="bwe-titlebar">
        <div class="bwe-tb-group">
          <span class="bwe-badge">W</span>
          <button type="button" class="bwe-qbtn" id="bweSaveBtn" title="حفظ داخل الجهاز">💾 حفظ</button>
          <button type="button" class="bwe-qbtn" id="bweUndoBtn" title="تراجع" style="padding:0 8px;font-size:11px;font-weight:800;" disabled>↩ تراجع</button>
          <button type="button" class="bwe-qbtn" id="bweRedoBtn" title="إعادة" style="padding:0 8px;font-size:11px;font-weight:800;" disabled>↪ إعادة</button>
          <button type="button" class="bwe-qbtn" id="bweFindBtn" title="بحث واستبدال">🔍</button>
          <input type="text" id="bweDocName" class="bwe-name-inp" value="مستند رسمي - بذرة نجاح" />
        </div>
        <div class="bwe-tb-group">
          <button type="button" class="bwe-qbtn" id="bweWordBtn" title="تصدير ملف Word">📘 Word</button>
          <button type="button" class="bwe-qbtn" id="bweSavePdfBtn" style="background:#0284c7;border-color:#38bdf8;" title="حفظ مباشر في Downloads/SeedOfSuccess">📥 حفظ PDF</button>
          <button type="button" class="bwe-qbtn accent" id="bwePrintBtn" title="طباعة عبر طابعة أو PDF">🖨️ طباعة</button>
          <button type="button" class="bwe-qbtn close" id="bweCloseBtn">إغلاق</button>
        </div>
      </div>

      <div class="bwe-ribbon">
        <div class="bwe-tabs">
          <button type="button" class="bwe-tab active" data-bwe-tab="home">الصفحة الرئيسية</button>
          <button type="button" class="bwe-tab" data-bwe-tab="insert">إدراج</button>
          <button type="button" class="bwe-tab" data-bwe-tab="layout">تخطيط الصفحة</button>
          <button type="button" class="bwe-tab" data-bwe-tab="design">الترويسة والهوية</button>
          <button type="button" class="bwe-tab" data-bwe-tab="view">عرض وملف</button>
        </div>
        <div class="bwe-panels">
          <div class="bwe-panel active" id="bwe-p-home">
            <div class="bwe-grp">
              <select class="bwe-sel" id="bweFontSel">
                <option value="'Cairo','Tajawal',sans-serif">Cairo (كايرو)</option>
                <option value="'Tajawal',sans-serif">Tajawal (تجوال)</option>
                <option value="'Amiri',serif">Amiri (أميري)</option>
                <option value="'Noto Sans Arabic',sans-serif">Noto Arabic</option>
                <option value="Arial,Tahoma,sans-serif">Arial / Tahoma</option>
              </select>
              <button type="button" class="bwe-rbtn" id="bweFontMinus">A−</button>
              <select class="bwe-sel" id="bweSizeSel">
                <option value="10">10</option><option value="11">11</option><option value="12">12</option>
                <option value="13" selected>13</option><option value="14">14</option><option value="16">16</option>
                <option value="18">18</option><option value="20">20</option><option value="24">24</option>
              </select>
              <button type="button" class="bwe-rbtn" id="bweFontPlus">A+</button>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn" data-cmd="bold"><b>B</b></button>
              <button type="button" class="bwe-rbtn" data-cmd="italic"><i>I</i></button>
              <button type="button" class="bwe-rbtn" data-cmd="underline"><u>U</u></button>
              <button type="button" class="bwe-rbtn" data-cmd="strikeThrough"><s>S</s></button>
              <label class="bwe-col">A<input type="color" id="bweTxtColor" value="#111111" /></label>
              <label class="bwe-col">🖍<input type="color" id="bweHiColor" value="#fef08a" /></label>
              <button type="button" class="bwe-rbtn" data-cmd="removeFormat">🧹</button>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn" data-align="right">يمين</button>
              <button type="button" class="bwe-rbtn" data-align="center">وسط</button>
              <button type="button" class="bwe-rbtn" data-align="left">يسار</button>
              <button type="button" class="bwe-rbtn" data-align="justify">ضبط</button>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn" data-cmd="insertUnorderedList">• قائمة</button>
              <button type="button" class="bwe-rbtn" data-cmd="insertOrderedList">1. ترقيم</button>
              <button type="button" class="bwe-rbtn" id="bweDirToggle">RTL⇄LTR</button>
              <select class="bwe-sel" id="bweLhSel">
                <option value="1.3">تباعد 1.3</option><option value="1.6" selected>تباعد 1.6</option>
                <option value="1.85">تباعد 1.85</option><option value="2.1">تباعد 2.1</option>
              </select>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn soft" data-qstyle="bwe-doc-title">عنوان</button>
              <button type="button" class="bwe-rbtn soft" data-qstyle="bwe-subject-box">موضوع</button>
              <button type="button" class="bwe-rbtn soft" data-qstyle="bwe-sub-title">فرعي</button>
              <button type="button" class="bwe-rbtn soft" data-qstyle="bwe-callout">ملاحظة</button>
            </div>
          </div>

          <div class="bwe-panel" id="bwe-p-insert">
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn soft" id="bweAddPageBtn">➕ صفحة جديدة</button>
              <button type="button" class="bwe-rbtn" id="bweAddParaBtn">📄 فقرة</button>
              <button type="button" class="bwe-rbtn soft" id="bweAddTbl3Btn">▦ جدول 3×3</button>
              <button type="button" class="bwe-rbtn" id="bweAddTbl4Btn">▦ جدول 4×2</button>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn" id="bweTblAddRow">+ صف</button>
              <button type="button" class="bwe-rbtn" id="bweTblDelRow">− صف</button>
              <button type="button" class="bwe-rbtn" id="bweTblAddCol">+ عمود</button>
              <button type="button" class="bwe-rbtn" id="bweTblDelCol">− عمود</button>
              <button type="button" class="bwe-rbtn" id="bweTblBorder">حدود</button>
              <button type="button" class="bwe-rbtn danger" id="bweTblDel">حذف جدول</button>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn soft" id="bweAddImgBtn">🖼️ صورة</button>
              <button type="button" class="bwe-rbtn soft" id="bweAddTbBtn">📝 مربع نص عائم</button>
              <button type="button" class="bwe-rbtn" id="bweAddSigBtn">✍ توقيع</button>
              <button type="button" class="bwe-rbtn" id="bweAddCalloutBtn">📌 تنبيه</button>
              <button type="button" class="bwe-rbtn" id="bweAddHrBtn">— خط</button>
              <button type="button" class="bwe-rbtn" id="bweAddDateBtn">📅 تاريخ اليوم</button>
            </div>
          </div>

          <div class="bwe-panel" id="bwe-p-layout">
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn soft" id="bweOrientToggle">📐 عمودي / أفقي</button>
              <button type="button" class="bwe-rbtn soft" data-preset="4,4,8,8">هوامش ضيقة</button>
              <button type="button" class="bwe-rbtn soft" data-preset="8,6,12,12">عادية</button>
              <button type="button" class="bwe-rbtn soft" data-preset="14,12,20,20">عريضة</button>
            </div>
            <div class="bwe-grp">
              <label class="bwe-sl">علوي<input type="range" id="bweMTop" min="0" max="28" value="8" /><span id="bweMTopV">8</span></label>
              <label class="bwe-sl">سفلي<input type="range" id="bweMBot" min="0" max="28" value="6" /><span id="bweMBotV">6</span></label>
              <label class="bwe-sl">يمين<input type="range" id="bweMRig" min="4" max="30" value="12" /><span id="bweMRigV">12</span></label>
              <label class="bwe-sl">يسار<input type="range" id="bweMLef" min="4" max="30" value="12" /><span id="bweMLefV">12</span></label>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn" id="bweGuidesBtn">📏 خطوط الهوامش</button>
              <button type="button" class="bwe-rbtn" id="bweRepeatHFBtn">تكرار الترويسة: نعم</button>
              <button type="button" class="bwe-rbtn" id="bweRepeatFtrBtn">تكرار الفوتر: نعم</button>
              <div class="bwe-grp" title="تحويل عملة عرض السعر">
              <select class="bwe-sel" id="bweFxCurSel" style="min-width:78px;">
                <option value="YER" data-sym="ر.ي" data-name="ريال يمني">ر.ي</option>
                <option value="SAR" data-sym="ر.س" data-name="ريال سعودي">ر.س</option>
                <option value="USD" data-sym="$" data-name="دولار أمريكي">$</option>
                <option value="AED" data-sym="د.إ" data-name="درهم إماراتي">د.إ</option>
              </select>
              <input type="number" step="any" class="bwe-sel" id="bweFxRateInp" placeholder="سعر الصرف" style="width:74px;" title="سعر الصرف مقابل العملة الأساسية (مثال: 1 دولار = 530 ر.ي فاكتب 530)" />
              <button type="button" class="bwe-rbtn" id="bweFxApplyBtn" style="background:#dcfce7;border-color:#16a34a;color:#14532d;font-weight:800;">💱 تحويل</button>
            </div>
              <select class="bwe-sel bithra-date-mode-sel" id="bweDateModeSel" title="نوع التاريخ" onchange="if(window.bithraSetDateMode)window.bithraSetDateMode(this.value)">
                <option value="greg">تاريخ: ميلادي</option>
                <option value="hijri">تاريخ: هجري</option>
                <option value="both">تاريخ: ميلادي + هجري</option>
              </select>
            </div>
          </div>

          <div class="bwe-panel" id="bwe-p-design">
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn soft" style="background:#0d5c2f;color:#fff;font-weight:800;" onclick="if(window.bithraOpenHf3Panel)window.bithraOpenHf3Panel()">🏛️ تقسيم الترويسة والفوتر (3 أقسام)</button>
              <button type="button" class="bwe-rbtn soft" id="bweHdrUpBtn">📷 ترويسة</button>
              <button type="button" class="bwe-rbtn" id="bweToggleHdrBtn">إظهار/إخفاء</button>
              <label class="bwe-sl">ارتفاع<input type="range" id="bweHdrH" min="80" max="240" value="160" /></label>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn soft" id="bweFtrUpBtn">📷 فوتر</button>
              <button type="button" class="bwe-rbtn" id="bweToggleFtrBtn">إظهار/إخفاء</button>
              <label class="bwe-sl">ارتفاع<input type="range" id="bweFtrH" min="40" max="140" value="68" /></label>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn soft" id="bweWmUpBtn">💧 مائية</button>
              <button type="button" class="bwe-rbtn" id="bweToggleWmBtn">إظهار/إخفاء</button>
              <label class="bwe-sl">شفافية<input type="range" id="bweWmOp" min="3" max="35" value="10" /><span id="bweWmOpV">10%</span></label>
              <label class="bwe-sl">حجم<input type="range" id="bweWmSc" min="40" max="170" value="100" /></label>
              <label class="bwe-sl">دوران<input type="range" id="bweWmRt" min="-45" max="45" value="0" /></label>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn" data-theme="#0d5c2f,#a6ce39">🟢</button>
              <button type="button" class="bwe-rbtn" data-theme="#1e3a5f,#c9a227">🔵</button>
              <button type="button" class="bwe-rbtn" data-theme="#6b1d2f,#d4af37">🔴</button>
            </div>
          </div>

          <div class="bwe-panel" id="bwe-p-view">
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn" id="bweRulerBtn">📏 المسطرة</button>
              <button type="button" class="bwe-rbtn" id="bweDarkBtn">🌙 سطح داكن</button>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn soft" id="bweWordBtn2">📘 تصدير Word (.doc)</button>
              <button type="button" class="bwe-rbtn soft" id="bwePrintBtn2">🖨️ طباعة / PDF</button>
              <button type="button" class="bwe-rbtn" id="bweExpJsonBtn">⬇ حفظ مشروع (.json)</button>
              <button type="button" class="bwe-rbtn" id="bweImpJsonBtn">⬆ فتح مشروع (.json)</button>
            </div>
            <div class="bwe-grp">
              <button type="button" class="bwe-rbtn" id="bweLoadLastBtn">📂 استعادة آخر مستند محفوظ</button>
            </div>
          </div>
        </div>
      </div>

      <div class="bwe-findbar" id="bweFindBar">
        <input type="text" id="bweFindInp" placeholder="بحث عن نص..." style="width:150px;" />
        <input type="text" id="bweRepInp" placeholder="استبدال بـ..." style="width:150px;" />
        <button type="button" class="bwe-rbtn soft" id="bweRepAllBtn">استبدال الكل</button>
        <button type="button" class="bwe-rbtn danger" id="bweFindCloseBtn">✕</button>
      </div>

      <div class="bwe-scroll" id="bweScroll">
        <div class="bwe-ruler" id="bweRuler"></div>
        <div id="bwePages" style="width:100%;display:flex;flex-direction:column;align-items:center;gap:16px;"></div>
      </div>

      <div class="bwe-status">
        <div style="display:flex;gap:10px;align-items:center;">
          <span id="bweStatPages">صفحة 1</span>
          <span id="bweStatWords">0 كلمة</span>
          <span id="bweStatSave">جاهز</span>
        </div>
        <div style="display:flex;gap:4px;align-items:center;">
          <button type="button" class="bwe-sbtn" id="bweZoomOut">−</button>
          <input type="range" id="bweZoomSl" min="35" max="130" value="100" style="width:58px;accent-color:#a6ce39;" />
          <button type="button" class="bwe-sbtn" id="bweZoomIn">+</button>
          <span id="bweZoomVal" style="min-width:34px;text-align:center;">100%</span>
          <button type="button" class="bwe-sbtn" id="bweZoomFit">ملاءمة</button>
        </div>
      </div>
    `;
    document.body.appendChild(m);
    bindControls();
    return m;
  }

  function pageWidthPx() {
    return _state.orientation === "landscape" ? A4_H_PORT : A4_W_PORT;
  }
  function pageHeightPx() {
    return _state.orientation === "landscape" ? A4_W_PORT : A4_H_PORT;
  }

  function createPageEl(index, meta, bodyHtml, floatingHtml) {
    const isLand = _state.orientation === "landscape";
    const card = document.createElement("div");
    card.className = "bwe-page-card";
    card.innerHTML = `
      <div class="bwe-page-bar">
        <span>صفحة ${index + 1} (A4 ${isLand ? "أفقي" : "عمودي"})</span>
        <div style="display:flex;gap:4px;">
          <button type="button" class="bwe-rbtn" style="height:22px;padding:0 6px;font-size:10px;" data-pact="add">➕</button>
          <button type="button" class="bwe-rbtn" style="height:22px;padding:0 6px;font-size:10px;" data-pact="dup">⧉</button>
          <button type="button" class="bwe-rbtn danger" style="height:22px;padding:0 6px;font-size:10px;${index === 0 ? "display:none;" : ""}" data-pact="del">🗑️</button>
        </div>
      </div>
      <div class="bwe-page-scaler">
        <div class="bwe-page ${isLand ? "landscape" : ""}">
          <div class="bwe-guides"><div class="bwe-guides-in"></div></div>
          <div class="bwe-wm"><img src="${getWmUri()}" alt="" /></div>
          <div class="bwe-floating">${floatingHtml || ""}</div>
          <div class="bwe-hdr">${buildHdrInnerHtml()}</div>
          <div class="bwe-meta" style="display:block;padding:6px 10mm 5px;border-bottom:2px solid #0d5c2f;background:#f4fbf5;font-size:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:3px;">
          <div style="text-align:right;"><b>الرقم:</b> <span class="bwe-m-ref" contenteditable="true">${esc(meta.refNo || "")}</span></div>
          <div style="text-align:left;"><b>التاريخ:</b> <span class="bwe-m-date" data-iso="${esc(meta.date || todayIso())}" contenteditable="true">${esc(window.bithraFormatDate ? window.bithraFormatDate(meta.date || todayIso()) : (meta.date || todayIso()))}</span></div>
        </div>
        <div style="text-align:right;margin-bottom:2px;"><b>الأخ / الأخوة :</b> <span class="bwe-m-rec" contenteditable="true">${esc(meta.recipient || "")}</span></div>
        <div style="text-align:center;font-size:16px;font-weight:900;text-decoration:underline;color:#0d5c2f;margin-top:3px;"><span class="bwe-m-subj" contenteditable="true">${esc(meta.subject || "")}</span></div>
      </div>
      <div class="bwe-content" contenteditable="true">${bodyHtml || "<p><br/></p>"}</div>
          <div class="bwe-ftr">${buildFtrInnerHtml()}</div>
        </div>
      </div>
    `;
    card.querySelector('[data-pact="add"]').onclick = () => {
      const container = document.getElementById("bwePages");
      const np = createPageEl(container.children.length, getFirstMeta(), "<p>اكتب محتوى الصفحة الجديدة هنا...</p>", "");
      container.insertBefore(np, card.nextSibling);
      reindexAndApply();
      pushHistory();
    };
    card.querySelector('[data-pact="dup"]').onclick = () => {
      const container = document.getElementById("bwePages");
      const curBody = card.querySelector(".bwe-content").innerHTML;
      const curFloat = card.querySelector(".bwe-floating").innerHTML;
      const np = createPageEl(container.children.length, getFirstMeta(), curBody, curFloat);
      container.insertBefore(np, card.nextSibling);
      reindexAndApply();
      pushHistory();
    };
    card.querySelector('[data-pact="del"]').onclick = () => {
      if (document.getElementById("bwePages").children.length <= 1) return;
      card.remove();
      reindexAndApply();
      pushHistory();
    };
    bindPageEvents(card);
    return card;
  }

  function bindPageEvents(card) {
    const content = card.querySelector(".bwe-content");
    if (content && !content.dataset.bweBound) {
      content.dataset.bweBound = "1";
      content.addEventListener("focusin", (e) => {
        _activeEditable = e.target.closest("[contenteditable='true']") || content;
        const td = e.target.closest("td, th");
        if (td) { _activeTableCell = td; _activeTableWrap = td.closest("table"); }
      });
      content.addEventListener("click", (e) => {
        const tbl = e.target.closest("table");
        if (tbl) _activeTableWrap = tbl;
        const img = e.target.closest("img");
        if (img && content.contains(img)) _activeImgBlock = img;
      });
      content.addEventListener("input", () => {
        updateStats();
        scheduleAutoSave();
      });
    }
    card.querySelectorAll(".bwe-tb").forEach(bindTextBoxDrag);
  }

  function bindTextBoxDrag(tb) {
    if (tb.dataset.bweTbBound) return;
    tb.dataset.bweTbBound = "1";
    const handle = tb.querySelector(".bwe-tb-drag");
    const delBtn = tb.querySelector(".bwe-tb-del");
    if (delBtn) delBtn.onclick = (e) => { e.stopPropagation(); tb.remove(); pushHistory(); };
    if (!handle) return;
    const startDrag = (cx, cy, isTouch) => {
      const page = tb.closest(".bwe-page");
      if (!page) return;
      const pRect = page.getBoundingClientRect();
      const bRect = tb.getBoundingClientRect();
      const ox = ((bRect.left - pRect.left) / pRect.width) * 100;
      const oy = ((bRect.top - pRect.top) / pRect.height) * 100;
      tb.style.right = "auto";
      const onMove = (ev) => {
        const pt = isTouch ? ev.touches[0] : ev;
        if (!pt) return;
        if (ev.cancelable) ev.preventDefault();
        tb.style.left = Math.max(0, Math.min(82, ox + ((pt.clientX - cx) / pRect.width) * 100)) + "%";
        tb.style.top = Math.max(0, Math.min(90, oy + ((pt.clientY - cy) / pRect.height) * 100)) + "%";
      };
      const onEnd = () => {
        window.removeEventListener(isTouch ? "touchmove" : "mousemove", onMove);
        window.removeEventListener(isTouch ? "touchend" : "mouseup", onEnd);
        pushHistory();
      };
      window.addEventListener(isTouch ? "touchmove" : "mousemove", onMove, { passive: false });
      window.addEventListener(isTouch ? "touchend" : "mouseup", onEnd);
    };
    handle.onmousedown = (e) => { _activeTextBox = tb; startDrag(e.clientX, e.clientY, false); };
    handle.ontouchstart = (e) => { if (e.touches.length === 1) { _activeTextBox = tb; startDrag(e.touches[0].clientX, e.touches[0].clientY, true); } };
  }

  function getFirstMeta() {
    const first = document.querySelector("#bwePages .bwe-page");
    if (!first) return { subject: _state.docName, refNo: "SOS-" + todayIso().replace(/-/g, ""), date: todayIso(), recipient: "" };
    return {
      subject: first.querySelector(".bwe-m-subj")?.textContent.trim() || "",
      refNo: first.querySelector(".bwe-m-ref")?.textContent.trim() || "",
      date: first.querySelector(".bwe-m-date")?.textContent.trim() || todayIso(),
      recipient: first.querySelector(".bwe-m-rec")?.textContent.trim() || "",
    };
  }

  function applyStylesToAllPages() {
    const m = document.getElementById(MODAL_ID);
    if (!m) return;
    m.classList.toggle("show-guides", _state.showGuides);
    m.classList.toggle("dark-desk", _state.darkDesk);
    const ruler = document.getElementById("bweRuler");
    if (ruler) {
      ruler.classList.toggle("hidden", !_state.showRuler);
      ruler.style.width = Math.round(pageWidthPx() * _state.zoom) + "px";
      ruler.innerHTML = Array.from({ length: 11 }, (_, i) => `<span>${i * 2}</span>`).join("");
    }
    const isLand = _state.orientation === "landscape";
    const pw = pageWidthPx();
    const ph = pageHeightPx();
    const pages = document.querySelectorAll("#bwePages .bwe-page");
    pages.forEach((p, idx) => {
      p.classList.toggle("landscape", isLand);
      p.style.width = pw + "px";
      p.style.minHeight = ph + "px";
      const hideHdr = !_state.repeatHeader && idx > 0;
      const hideFtr = !_state.repeatFooter && idx > 0;
      const hdr = p.querySelector(".bwe-hdr");
      const meta = p.querySelector(".bwe-meta");
      const ftr = p.querySelector(".bwe-ftr");
      const wm = p.querySelector(".bwe-wm");
      if (hdr) {
        hdr.style.display = _state.showHeader && !hideHdr ? "block" : "none";
        hdr.style.height = getHf3().mode === "banner" ? (_state.hdrHeight + "px") : "auto";
        if (getHf3().mode === "banner") { const hi = hdr.querySelector("img"); if (hi) hi.src = getHeaderUri(); }
      }
      if (meta) {
        meta.style.display = hideHdr ? "none" : "flex";
        meta.style.borderBottomColor = _state.primary;
        meta.style.paddingLeft = _state.margins.left + "mm";
        meta.style.paddingRight = _state.margins.right + "mm";
      }
      if (ftr) {
        ftr.style.display = _state.showFooter && !hideFtr ? "block" : "none";
        ftr.style.height = getHf3().mode === "banner" ? (_state.ftrHeight + "px") : "auto";
        if (getHf3().mode === "banner") { const fi = ftr.querySelector("img"); if (fi) fi.src = getFooterUri(); }
      }
      if (wm) {
        wm.style.display = _state.showWatermark ? "block" : "none";
        wm.style.opacity = (_state.wmOpacity / 100).toFixed(2);
        wm.style.transform = `translate(-50%,-50%) scale(${_state.wmScale / 100}) rotate(${_state.wmRot}deg)`;
        const wi = wm.querySelector("img"); if (wi) wi.src = getWmUri();
      }
      const c = p.querySelector(".bwe-content");
      if (c) {
        c.style.paddingTop = _state.margins.top + "mm";
        c.style.paddingBottom = _state.margins.bottom + "mm";
        c.style.paddingRight = _state.margins.right + "mm";
        c.style.paddingLeft = _state.margins.left + "mm";
        c.style.fontFamily = _state.fontFamily;
        c.style.fontSize = _state.bodySize + "px";
        c.style.lineHeight = String(_state.lineHeight);
      }
      p.querySelectorAll("th").forEach((th) => { th.style.background = _state.primary; });
      p.querySelectorAll(".bwe-lbl").forEach((l) => { l.style.color = _state.primary; });
      const gi = p.querySelector(".bwe-guides-in");
      if (gi) {
        gi.style.top = _state.margins.top + "mm";
        gi.style.bottom = _state.margins.bottom + "mm";
        gi.style.right = _state.margins.right + "mm";
        gi.style.left = _state.margins.left + "mm";
      }
      p.style.transform = `scale(${_state.zoom})`;
      const sc = p.closest(".bwe-page-scaler");
      if (sc) {
        sc.style.width = Math.round(pw * _state.zoom) + "px";
        const realH = Math.max(ph, p.scrollHeight);
        sc.style.height = Math.round(realH * _state.zoom) + "px";
      }
      const bar = p.closest(".bwe-page-card")?.querySelector(".bwe-page-bar");
      if (bar) bar.style.width = Math.round(pw * _state.zoom) + "px";
    });
    updateStats();
  }

  function reindexAndApply() {
    const cards = Array.from(document.querySelectorAll("#bwePages .bwe-page-card"));
    const isLand = _state.orientation === "landscape";
    cards.forEach((c, idx) => {
      const sp = c.querySelector(".bwe-page-bar span");
      if (sp) sp.textContent = `صفحة ${idx + 1} (A4 ${isLand ? "أفقي" : "عمودي"})`;
      const del = c.querySelector('[data-pact="del"]');
      if (del) del.style.display = idx === 0 ? "none" : "inline-flex";
    });
    applyStylesToAllPages();
  }

  function fitZoomToWidth() {
    const scr = document.getElementById("bweScroll");
    const avail = (scr ? scr.clientWidth : window.innerWidth) - 24;
    const z = Math.max(0.35, Math.min(1.15, avail / pageWidthPx()));
    _state.zoom = Math.round(z * 100) / 100;
    const sl = document.getElementById("bweZoomSl"); if (sl) sl.value = String(Math.round(_state.zoom * 100));
    const vl = document.getElementById("bweZoomVal"); if (vl) vl.textContent = Math.round(_state.zoom * 100) + "%";
    applyStylesToAllPages();
  }

  function updateStats() {
    const pages = document.querySelectorAll("#bwePages .bwe-page");
    let text = "";
    pages.forEach((p) => { text += " " + (p.querySelector(".bwe-content")?.innerText || ""); });
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const sp = document.getElementById("bweStatPages"); if (sp) sp.textContent = `عدد الصفحات: ${pages.length}`;
    const sw = document.getElementById("bweStatWords"); if (sw) sw.textContent = `${words} كلمة`;
  }

  function serializeDoc() {
    const pages = Array.from(document.querySelectorAll("#bwePages .bwe-page")).map((p) => ({
      meta: {
        refNo: p.querySelector(".bwe-m-ref")?.textContent || "",
        date: p.querySelector(".bwe-m-date")?.textContent || "",
        subject: p.querySelector(".bwe-m-subj")?.textContent || "",
        recipient: p.querySelector(".bwe-m-rec")?.textContent || "",
      },
      bodyHtml: p.querySelector(".bwe-content")?.innerHTML || "",
      floatingHtml: p.querySelector(".bwe-floating")?.innerHTML || "",
    }));
    return {
      docName: _state.docName,
      orientation: _state.orientation,
      showHeader: _state.showHeader,
      showFooter: _state.showFooter,
      showWatermark: _state.showWatermark,
      repeatHF: _state.repeatHF,
      wmOpacity: _state.wmOpacity,
      wmScale: _state.wmScale,
      wmRot: _state.wmRot,
      hdrHeight: _state.hdrHeight,
      ftrHeight: _state.ftrHeight,
      margins: Object.assign({}, _state.margins),
      fontFamily: _state.fontFamily,
      bodySize: _state.bodySize,
      lineHeight: _state.lineHeight,
      primary: _state.primary,
      accent: _state.accent,
      pages,
      savedAt: new Date().toISOString(),
    };
  }

  function pushHistory() {
    const snap = JSON.stringify(serializeDoc());
    if (_histIdx >= 0 && _history[_histIdx] === snap) return;
    _history = _history.slice(0, _histIdx + 1);
    _history.push(snap);
    if (_history.length > 25) _history.shift();
    _histIdx = _history.length - 1;
    updateUndoBtns();
    saveToLocalStorage(false);
  }

  function updateUndoBtns() {
    const u = document.getElementById("bweUndoBtn");
    const r = document.getElementById("bweRedoBtn");
    if (u) u.disabled = _histIdx <= 0;
    if (r) r.disabled = _histIdx >= _history.length - 1;
  }

  function loadSnapshot(snapObj) {
    if (!snapObj || !Array.isArray(snapObj.pages) || !snapObj.pages.length) return;
    Object.assign(_state, {
      docName: snapObj.docName || _state.docName,
      orientation: snapObj.orientation === "landscape" ? "landscape" : "portrait",
      showHeader: snapObj.showHeader !== false,
      showFooter: snapObj.showFooter !== false,
      showWatermark: snapObj.showWatermark !== false,
      repeatHeader: snapObj.repeatHeader !== false,
      repeatFooter: snapObj.repeatFooter !== false,
      wmOpacity: Number(snapObj.wmOpacity != null ? snapObj.wmOpacity : 10),
      wmScale: Number(snapObj.wmScale != null ? snapObj.wmScale : 100),
      wmRot: Number(snapObj.wmRot || 0),
      hdrHeight: Number(snapObj.hdrHeight || 160),
      ftrHeight: Number(snapObj.ftrHeight || 68),
      margins: Object.assign({ top: 8, bottom: 6, right: 12, left: 12 }, snapObj.margins || {}),
      fontFamily: snapObj.fontFamily || _state.fontFamily,
      bodySize: Number(snapObj.bodySize || 13),
      lineHeight: Number(snapObj.lineHeight || 1.6),
      primary: snapObj.primary || "#0d5c2f",
      accent: snapObj.accent || "#a6ce39",
    });
    const nm = document.getElementById("bweDocName"); if (nm) nm.value = _state.docName;
    const dms = document.getElementById("bweDateModeSel"); if (dms && window.bithraGetDateMode) dms.value = window.bithraGetDateMode();
    const container = document.getElementById("bwePages");
    container.innerHTML = "";
    snapObj.pages.forEach((pg, i) => container.appendChild(createPageEl(i, pg.meta || {}, pg.bodyHtml || "", pg.floatingHtml || "")));
    reindexAndApply();
  }

  function saveToLocalStorage(showMsg) {
    try {
      const data = serializeDoc();
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      const ss = document.getElementById("bweStatSave"); if (ss) ss.textContent = "محفوظ ✓";
      if (showMsg) notify("✅ تم حفظ المستند داخل الجهاز");
    } catch (e) {
      if (showMsg) notify("تعذر الحفظ: " + e.message);
    }
  }

  function scheduleAutoSave() {
    const ss = document.getElementById("bweStatSave"); if (ss) ss.textContent = "جارٍ الحفظ...";
    clearTimeout(_saveTimer);
    _saveTimer = setTimeout(() => { pushHistory(); }, 600);
  }

  function buildPrintableHtml(forWord) {
    const isLand = _state.orientation === "landscape";
    const pageSize = isLand ? "A4 landscape" : "A4 portrait";
    const pw = isLand ? "297mm" : "210mm";
    const ph = isLand ? "210mm" : "297mm";
    const pages = Array.from(document.querySelectorAll("#bwePages .bwe-page"));

    const pagesHtml = pages.map((p, idx) => {
      const hideHdr = !_state.repeatHeader && idx > 0;
      const hideFtr = !_state.repeatFooter && idx > 0;
      const meta = {
        refNo: p.querySelector(".bwe-m-ref")?.textContent || "",
        date: p.querySelector(".bwe-m-date")?.textContent || "",
        subject: p.querySelector(".bwe-m-subj")?.textContent || "",
        recipient: p.querySelector(".bwe-m-rec")?.textContent || "",
      };
      const cloneBody = (p.querySelector(".bwe-content")?.innerHTML || "").replace(/contenteditable="true"/gi, "");
      const cloneFloat = (p.querySelector(".bwe-floating")?.innerHTML || "")
        .replace(/contenteditable="true"/gi, "")
        .replace(/<div class="bwe-tb-drag"[\s\S]*?<\/div>/gi, "");

      return `<div class="prt-page">
        ${_state.showWatermark && !forWord ? `<img class="prt-wm" src="${getWmUri()}" alt="" />` : ""}
        ${_state.showHeader && !hideHdr ? `<div class="prt-hdr" style="height:${getHf3().mode === "banner" ? (_state.hdrHeight + "px") : "auto"};background:#fff;">${buildHdrInnerHtml()}</div>` : `<div style="height:8mm;"></div>`}
        ${!hideHdr ? `<div class="prt-meta" style="display:block;padding:5px ${_state.margins.left}mm 5px ${_state.margins.right}mm;border-bottom:2px solid ${_state.primary};background:#f4fbf5;font-size:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:3px;">
            <div style="text-align:right;"><b>الرقم:</b> ${esc(meta.refNo || "—")}</div>
            <div style="text-align:left;"><b>التاريخ:</b> ${esc(meta.date || todayIso())}</div>
          </div>
          <div style="text-align:right;margin-bottom:2px;"><b>الأخ / الأخوة :</b> ${esc(meta.recipient || "")}</div>
          <div style="text-align:center;font-size:16px;font-weight:900;text-decoration:underline;color:${_state.primary};margin-top:3px;">${esc(meta.subject)}</div>
        </div>` : ""}
        <div class="prt-body">${cloneBody}</div>
        ${cloneFloat ? `<div class="prt-float">${cloneFloat}</div>` : ""}
        ${_state.showFooter && !hideFtr ? `<div class="prt-ftr" style="height:${getHf3().mode === "banner" ? (_state.ftrHeight + "px") : "auto"};background:#fff;">${buildFtrInnerHtml()}</div>` : `<div style="height:6mm;"></div>`}
      </div>`;
    }).join("\n");

    const wordNs = forWord ? `xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"` : "";
    return `<!DOCTYPE html>
<html lang="ar" dir="rtl" ${wordNs}>
<head>
<meta charset="UTF-8" />
<title>${esc(_state.docName)}</title>
<style>
  @page { size: ${pageSize}; margin: 0mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; color: #111 !important; direction: rtl; font-family: ${_state.fontFamily}; font-size: ${_state.bodySize}px; line-height: ${_state.lineHeight}; width: 100% !important; }
  .prt-page { position: relative; width: 100%; max-width: ${pw}; min-height: ${isLand ? "208mm" : "295mm"}; height: auto; margin: 0 auto; display: flex; flex-direction: column; justify-content: flex-start; page-break-after: always; break-after: page; overflow: visible; background: #fff; }
  .prt-page:last-child { page-break-after: auto; break-after: auto; }
  .prt-wm { position: fixed; top: 50%; left: 50%; transform: translate(-50%,-50%) scale(${_state.wmScale / 100}) rotate(${_state.wmRot}deg); width: 320px; opacity: ${(_state.wmOpacity / 100).toFixed(2)}; z-index: 0; pointer-events: none; }
  .prt-hdr { width: 100%; position: relative; z-index: 2; }
  .prt-hdr img { width: 100%; height: auto; display: block; object-fit: contain; }
  .prt-meta { position: relative; z-index: 2; display: block !important; width: 100%; padding: 5px ${_state.margins.left}mm 6px ${_state.margins.right}mm; border-bottom: 2px solid ${_state.primary}; background: #f4fbf5; font-size: 12px; }
  .prt-body { position: relative; z-index: 2; flex: 0 0 auto; margin-top: 0; padding: 3mm ${_state.margins.left}mm 4mm ${_state.margins.right}mm; }
  .prt-body .card, .prt-body .metric-pill, .prt-body .stat-card, .prt-body .kpi-card, .prt-body .stmt-summary > div, .prt-body .inv-summary > div { background:#f0fdf4 !important; color:#111827 !important; border:1px solid #bbf7d0 !important; box-shadow:none !important; }
  .prt-body .text-muted { color:#475569 !important; }
  /* Unified table-matched white-paper theme for invoices, vouchers, collections & entries */
  .prt-body .inv-summary, .prt-body .inv-qr-wrap, .prt-body .inv-tafqeet-box, .prt-body .tx-card, .prt-body .receipt-box, .prt-body .receipt-card, .prt-body .receipt, .prt-body .tx-detail, .prt-body .tx-box, .prt-body .voucher-box, .prt-body .metric-pill, .prt-body .stat-card, .prt-body .kpi-card, .prt-body .kpi-box, .prt-body .card, .prt-body .stmt-summary > div, .prt-body .summary-grid > div { background:#ffffff !important; background-color:#ffffff !important; color:#111827 !important; border:1px solid #cbd5e1 !important; border-radius:4px !important; box-shadow:none !important; padding:6px 8px !important; }
  .prt-body .inv-summary { padding:0 !important; overflow:hidden !important; border:1px solid #94a3b8 !important; }
  .prt-body .inv-sum-line { display:flex !important; justify-content:space-between !important; align-items:center !important; gap:10px !important; padding:5px 10px !important; border:none !important; border-bottom:1px solid #e2e8f0 !important; font-size:12px !important; color:#111827 !important; background:#ffffff !important; border-radius:0 !important; }
  .prt-body .inv-sum-line:last-child { border-bottom:none !important; }
  .prt-body .inv-sum-line.total { background:#f0fdf4 !important; color:#0d5c2f !important; font-weight:900 !important; font-size:13.5px !important; border-top:1px solid #86efac !important; border-bottom:1px solid #86efac !important; }
  .prt-body .inv-qr-wrap { border:none !important; border-top:1px solid #e2e8f0 !important; border-bottom:1px solid #e2e8f0 !important; border-radius:0 !important; background:#f8faf8 !important; }
  .prt-body .inv-tafqeet-box { background:#f0fdf4 !important; border:1px solid #86efac !important; border-right:3px solid #0d5c2f !important; color:#14532d !important; font-weight:800 !important; font-size:11.5px !important; text-align:center !important; }
  .prt-body table { width: 100% !important; border-collapse: collapse !important; margin: 6px 0 !important; font-size: ${Math.max(10, _state.bodySize - 1)}px !important; }
  .prt-body thead { display: table-header-group; }
  .prt-body tr { break-inside: avoid; page-break-inside: avoid; }
  .prt-body th { background: ${_state.primary} !important; color: #fff !important; border: 1px solid #083d1f !important; padding: 4px 4px !important; font-weight: 800 !important; text-align: center !important; }
  .prt-body td { border: 1px solid #94a3b8 !important; padding: 3.5px 4px !important; color: #111 !important; vertical-align: middle !important; }
  .prt-body tbody tr, .prt-body tbody td, .prt-body table { background: transparent !important; }
  .prt-body tfoot td, .prt-body tfoot th, .prt-body tr.total-row td, .prt-body .bwe-fx-grand { background: #ecfdf5 !important; }
  .prt-body img { max-width: 100%; height: auto; object-fit: contain; }
  .prt-body .bwe-callout { background: #f0fdf4; border-right: 4px solid ${_state.primary}; border-radius: 6px; padding: 8px 11px; margin: 6px 0; }
  .prt-body .bwe-doc-title { text-align: center; font-size: 18px; font-weight: 900; color: ${_state.primary}; text-decoration: underline; margin: 4px 0 8px; }
  .prt-body .bwe-subject-box { text-align: center; font-size: 14px; font-weight: 800; color: ${_state.primary}; border-bottom: 1.5px solid ${_state.primary}; padding-bottom: 5px; margin-bottom: 6px; }
  .prt-body .bwe-sig-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 14px; text-align: center; font-weight: 700; }
  .prt-body .bwe-sig-box { border: 1px dashed #94a3b8; border-radius: 6px; padding: 8px; }
  .prt-body .bwe-sig-line { margin: 28px auto 0; border-top: 1.2px solid #334155; width: 75%; padding-top: 3px; font-size: 11px; }
  .prt-float { position: absolute; inset: 0; z-index: 6; pointer-events: none; }
  .prt-float .bwe-tb { position: absolute; background: rgba(255,255,255,0.96); border: 1px solid ${_state.primary}; border-radius: 6px; padding: 8px; }
  .prt-ftr { position: relative; z-index: 2; width: 100%; margin-top: auto; }
  .prt-ftr img { width: 100%; height: auto; display: block; object-fit: contain; }
  @media print {
    html, body { width: ${pw} !important; margin: 0 !important; }
    .prt-page { width: 100% !important; min-height: ${isLand ? "208mm" : "294mm"} !important; margin: 0 !important; }
  }
</style>
</head>
<body>${pagesHtml}</body>
</html>`;
  }

  function executePrintPdf() {
    try {
      saveToLocalStorage(false);
      const html = buildPrintableHtml(false);
      const job = String(_activeJobName || _state.docName || "SeedOfSuccess_A4")
        .replace(/[^a-zA-Z0-9_\u0600-\u06FF-]+/g, "_")
        .slice(0, 60) || "SeedOfSuccess_A4";
      notify("⏳ جاري فتح نافذة الطباعة / حفظ PDF...");
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtmlNow === "function") {
        window.DaftarNativeBridge.printHtmlNow(html, job);
        return;
      }
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
        _bypassOnce = true;
        try { window.DaftarNativeBridge.printHtml(html, job); }
        finally { setTimeout(() => { _bypassOnce = false; }, 250); }
        return;
      }
      const w = window.open("", "_blank");
      if (w) {
        w.document.open();
        w.document.write(html);
        w.document.close();
        setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
      } else {
        notify("⚠️ تعذر فتح نافذة الطباعة على هذا الجهاز");
      }
    } catch (err) {
      notify("❌ خطأ في الطباعة: " + (err && err.message ? err.message : err));
    }
  }


  function savePdfToFolder() {
    try {
      saveToLocalStorage(false);
      const html = buildPrintableHtml(false);
      const fname = (String(_state.docName || "SeedOfSuccess_" + todayIso())
        .replace(/[^a-zA-Z0-9_\u0600-\u06FF-]+/g, "_")
        .slice(0, 50) || "SeedOfSuccess") + ".pdf";
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.savePdfToSeedFolder === "function") {
        notify("⏳ جاري الحفظ في Downloads/SeedOfSuccess/" + fname);
        window.DaftarNativeBridge.savePdfToSeedFolder(html, fname);
        return;
      }
      executePrintPdf();
    } catch (err) {
      notify("❌ خطأ في حفظ PDF: " + (err && err.message ? err.message : err));
    }
  }

  function exportWordDoc() {
    saveToLocalStorage(false);
    const docHtml = buildPrintableHtml(true);
    const fname = (String(_state.docName || "SeedOfSuccess").replace(/[^a-zA-Z0-9_\u0600-\u06FF-]+/g, "_").slice(0, 50) || "SeedOfSuccess") + ".doc";
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.saveHtmlToDownloads === "function") {
      try {
        const res = window.DaftarNativeBridge.saveHtmlToDownloads(docHtml, fname);
        notify(res ? `✅ تم الحفظ في التنزيلات: ${fname}` : "تم تصدير ملف Word");
        return;
      } catch (e) {}
    }
    try {
      const blob = new Blob(["\ufeff", docHtml], { type: "application/msword;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = fname;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      notify(`✅ تم تنزيل ${fname}`);
    } catch (e) { notify("تعذر تصدير Word: " + e.message); }
  }

  function insertIntoActiveContent(htmlSnippet) {
    const content = (_activeEditable && _activeEditable.closest(".bwe-content")) || document.querySelector("#bwePages .bwe-content");
    if (!content) return;
    content.focus();
    const ok = document.execCommand("insertHTML", false, htmlSnippet);
    if (!ok) content.insertAdjacentHTML("beforeend", htmlSnippet);
    applyStylesToAllPages();
    pushHistory();
  }

  function bindControls() {
    const $ = (id) => document.getElementById(id);

    // Tabs
    document.querySelectorAll("[data-bwe-tab]").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll("[data-bwe-tab]").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".bwe-panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        const panel = $("bwe-p-" + btn.dataset.bweTab);
        if (panel) panel.classList.add("active");
      };
    });

    // Titlebar
    $("bweCloseBtn").onclick = () => { $(MODAL_ID).style.display = "none"; };
    $("bweSaveBtn").onclick = () => saveToLocalStorage(true);
    $("bweSavePdfBtn").onclick = savePdfToFolder;
    $("bwePrintBtn").onclick = executePrintPdf;
    $("bwePrintBtn2").onclick = executePrintPdf;
    $("bweWordBtn").onclick = exportWordDoc;
    $("bweWordBtn2").onclick = exportWordDoc;
    $("bweDocName").oninput = (e) => { _state.docName = e.target.value; scheduleAutoSave(); };
    $("bweUndoBtn").onclick = () => { if (_histIdx > 0) { _histIdx--; loadSnapshot(JSON.parse(_history[_histIdx])); updateUndoBtns(); } };
    $("bweRedoBtn").onclick = () => { if (_histIdx < _history.length - 1) { _histIdx++; loadSnapshot(JSON.parse(_history[_histIdx])); updateUndoBtns(); } };
    $("bweFindBtn").onclick = () => $("bweFindBar").classList.toggle("open");
    $("bweFindCloseBtn").onclick = () => $("bweFindBar").classList.remove("open");
    $("bweRepAllBtn").onclick = () => {
      const find = $("bweFindInp").value;
      const rep = $("bweRepInp").value;
      if (!find) return;
      let count = 0;
      document.querySelectorAll("#bwePages .bwe-content").forEach((c) => {
        if (c.innerHTML.includes(find)) {
          const parts = c.innerHTML.split(find);
          count += parts.length - 1;
          c.innerHTML = parts.join(rep);
        }
      });
      notify(count ? `تم استبدال ${count} موضع` : "لم يتم العثور على النص");
      pushHistory();
    };

    // Selection tracking so Android WebView ribbon clicks NEVER lose the user's selected text
    let _savedRange = null;
    function _captureSelection() {
      try {
        const pages = document.getElementById("bwePages");
        const sel = window.getSelection();
        if (!pages || !sel || !sel.rangeCount) return;
        const r = sel.getRangeAt(0);
        if (pages.contains(r.commonAncestorContainer)) {
          _savedRange = r.cloneRange();
          const el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
          const sz = el ? parseInt(getComputedStyle(el).fontSize, 10) : 0;
          if (sz >= 8 && sz <= 40 && $("bweSizeSel")) {
            const opt = Array.from($("bweSizeSel").options).find((o) => Number(o.value) === sz);
            if (opt) $("bweSizeSel").value = String(sz);
          }
        }
      } catch (err) {}
    }
    function _restoreSelection() {
      if (!_savedRange) return null;
      try {
        const pages = document.getElementById("bwePages");
        if (!pages || !pages.contains(_savedRange.commonAncestorContainer)) return null;
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(_savedRange);
        return _savedRange;
      } catch (err) { return null; }
    }
    function _getTargetEditableBlock() {
      const r = _restoreSelection();
      const pages = document.getElementById("bwePages");
      if (r && pages) {
        const node = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
        if (node && pages.contains(node)) {
          const blk = node.closest(".bwe-m-subj,.bwe-m-ref,.bwe-m-date,.bwe-m-rcp,td,th,h1,h2,h3,h4,p,div");
          if (blk && pages.contains(blk) && !blk.classList.contains("bwe-page") && !blk.classList.contains("bwe-content")) return blk;
        }
      }
      return (_activeEditable && pages && pages.contains(_activeEditable) && !_activeEditable.classList.contains("bwe-notes")) ? _activeEditable : null;
    }
    function _applyFontSizeToSelection(delta, exactPx) {
      const pages = document.getElementById("bwePages");
      const r = _restoreSelection();
      if (r && !r.collapsed && pages && pages.contains(r.commonAncestorContainer)) {
        const startEl = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
        const cur = parseInt((startEl && getComputedStyle(startEl).fontSize) || "13", 10) || 13;
        const next = exactPx != null ? exactPx : Math.max(8, Math.min(40, cur + delta));
        const span = document.createElement("span");
        span.style.fontSize = next + "px";
        try {
          const frag = r.extractContents();
          span.appendChild(frag);
          r.insertNode(span);
          const nr = document.createRange();
          nr.selectNodeContents(span);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(nr);
          _savedRange = nr.cloneRange();
        } catch (err) {
          document.execCommand("fontSize", false, "4");
        }
        if ($("bweSizeSel")) $("bweSizeSel").value = String(next);
        pushHistory();
        return;
      }
      const blk = _getTargetEditableBlock();
      if (blk) {
        const cur = parseInt(getComputedStyle(blk).fontSize || "13", 10) || 13;
        const next = exactPx != null ? exactPx : Math.max(8, Math.min(40, cur + delta));
        blk.style.fontSize = next + "px";
        if ($("bweSizeSel")) $("bweSizeSel").value = String(next);
        pushHistory();
        return;
      }
      // Only fall back to page-wide font size when nothing is selected
      const next = exactPx != null ? exactPx : Math.max(9, Math.min(26, _state.bodySize + delta));
      _state.bodySize = next;
      if ($("bweSizeSel")) $("bweSizeSel").value = String(next);
      applyStylesToAllPages();
      pushHistory();
    }
    document.addEventListener("selectionchange", _captureSelection);
    document.querySelectorAll("#bwe-p-home button").forEach((b) => {
      b.addEventListener("mousedown", (ev) => { _captureSelection(); ev.preventDefault(); });
      b.addEventListener("touchstart", () => { _captureSelection(); }, { passive: true });
    });

    // Home commands
    document.querySelectorAll("#bwe-p-home [data-cmd]").forEach((b) => {
      b.onclick = () => { _restoreSelection(); document.execCommand(b.dataset.cmd, false, null); _captureSelection(); pushHistory(); };
    });
    document.querySelectorAll("#bwe-p-home [data-align]").forEach((b) => {
      b.onclick = () => {
        const blk = _getTargetEditableBlock();
        if (blk) blk.style.textAlign = b.dataset.align;
        else { _restoreSelection(); document.execCommand("justify" + (b.dataset.align === "center" ? "Center" : (b.dataset.align === "left" ? "Left" : (b.dataset.align === "justify" ? "Full" : "Right"))), false, null); }
        pushHistory();
      };
    });
    $("bweFontSel").onchange = (ev) => { _state.fontFamily = ev.target.value; applyStylesToAllPages(); pushHistory(); };
    $("bweSizeSel").onchange = (ev) => { _applyFontSizeToSelection(0, Number(ev.target.value)); };
    $("bweFontMinus").onclick = () => { _applyFontSizeToSelection(-1, null); };
    $("bweFontPlus").onclick = () => { _applyFontSizeToSelection(1, null); };
    $("bweTxtColor").onchange = (ev) => { _restoreSelection(); document.execCommand("foreColor", false, ev.target.value); pushHistory(); };
    $("bweHiColor").onchange = (ev) => { _restoreSelection(); document.execCommand("hiliteColor", false, ev.target.value); pushHistory(); };
    $("bweDirToggle").onclick = () => {
      const blk = _getTargetEditableBlock();
      if (blk) blk.dir = blk.dir === "ltr" ? "rtl" : "ltr";
      pushHistory();
    };
    $("bweLhSel").onchange = (e) => { _state.lineHeight = Number(e.target.value); applyStylesToAllPages(); pushHistory(); };
    document.querySelectorAll("#bwe-p-home [data-qstyle]").forEach((b) => {
      b.onclick = () => insertIntoActiveContent(`<div class="${b.dataset.qstyle}">نص جديد...</div>`);
    });

    // Insert
    $("bweAddPageBtn").onclick = () => {
      const c = $("bwePages");
      c.appendChild(createPageEl(c.children.length, getFirstMeta(), "<p>اكتب محتوى الصفحة الجديدة...</p>", ""));
      reindexAndApply(); pushHistory();
    };
    $("bweAddParaBtn").onclick = () => insertIntoActiveContent("<p>فقرة جديدة...</p>");
    $("bweAddTbl3Btn").onclick = () => insertIntoActiveContent("<table><thead><tr><th>البند</th><th>الوصف</th><th>القيمة</th></tr></thead><tbody><tr><td>1</td><td>—</td><td>—</td></tr><tr><td>2</td><td>—</td><td>—</td></tr></tbody></table>");
    $("bweAddTbl4Btn").onclick = () => insertIntoActiveContent("<table><thead><tr><th>البيان</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody><tr><td>—</td><td>1</td><td>0</td><td>0</td></tr></tbody></table>");
    $("bweTblAddRow").onclick = () => {
      if (!_activeTableWrap) { notify("انقر داخل جدول أولاً"); return; }
      const tb = _activeTableWrap.tBodies[0] || _activeTableWrap;
      const cols = _activeTableWrap.rows[0]?.cells.length || 3;
      const tr = tb.insertRow();
      for (let i = 0; i < cols; i++) tr.insertCell().textContent = "—";
      applyStylesToAllPages(); pushHistory();
    };
    $("bweTblDelRow").onclick = () => {
      if (!_activeTableWrap || _activeTableWrap.rows.length <= 1) return;
      if (_activeTableCell) _activeTableCell.parentElement.remove();
      else _activeTableWrap.deleteRow(-1);
      pushHistory();
    };
    $("bweTblAddCol").onclick = () => {
      if (!_activeTableWrap) { notify("انقر داخل جدول أولاً"); return; }
      Array.from(_activeTableWrap.rows).forEach((r, idx) => {
        const cell = document.createElement(idx === 0 && r.querySelector("th") ? "th" : "td");
        cell.textContent = idx === 0 ? "عمود" : "—";
        r.appendChild(cell);
      });
      applyStylesToAllPages(); pushHistory();
    };
    $("bweTblDelCol").onclick = () => {
      if (!_activeTableWrap || _activeTableWrap.rows[0].cells.length <= 1) return;
      Array.from(_activeTableWrap.rows).forEach((r) => r.deleteCell(-1));
      pushHistory();
    };
    $("bweTblBorder").onclick = () => {
      if (!_activeTableWrap) { notify("انقر داخل جدول أولاً"); return; }
      _activeTableWrap.classList.toggle("borderless"); pushHistory();
    };
    $("bweTblDel").onclick = () => {
      if (!_activeTableWrap) { notify("انقر داخل جدول أولاً"); return; }
      _activeTableWrap.remove(); _activeTableWrap = null; pushHistory();
    };
    $("bweAddImgBtn").onclick = () => $("bweImgFile").click();
    $("bweImgFile").onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const fr = new FileReader();
      fr.onload = () => insertIntoActiveContent(`<p style="text-align:center;"><img src="${fr.result}" style="max-width:75%;border-radius:6px;" /></p>`);
      fr.readAsDataURL(f); e.target.value = "";
    };
    $("bweAddTbBtn").onclick = () => {
      const page = document.querySelector("#bwePages .bwe-page");
      const fl = page?.querySelector(".bwe-floating");
      if (!fl) return;
      const tb = document.createElement("div");
      tb.className = "bwe-tb";
      tb.style.cssText = "top:36%;right:20%;width:220px;";
      tb.innerHTML = `<div class="bwe-tb-drag"><span>☰ اسحب</span><span class="bwe-tb-del" style="cursor:pointer;">✕</span></div><div class="bwe-tb-body" contenteditable="true">مربع نص حر...</div>`;
      fl.appendChild(tb);
      bindTextBoxDrag(tb);
      pushHistory();
    };
    $("bweAddSigBtn").onclick = () => insertIntoActiveContent(`<div class="bwe-sig-grid"><div class="bwe-sig-box"><div>مُعِد المستند / الإدارة</div><div class="bwe-sig-line">التوقيع والختم</div></div><div class="bwe-sig-box"><div>العميل / المستلم</div><div class="bwe-sig-line">الاسم والتوقيع</div></div></div>`);
    $("bweAddCalloutBtn").onclick = () => insertIntoActiveContent(`<div class="bwe-callout">ملاحظة / شروط: اكتب التفاصيل هنا...</div>`);
    $("bweAddHrBtn").onclick = () => insertIntoActiveContent(`<hr style="border:none;border-top:1.5px solid #94a3b8;margin:8px 0;" />`);
    $("bweAddDateBtn").onclick = () => insertIntoActiveContent(`<span>${todayIso()}</span>`);

    // Layout
    $("bweOrientToggle").onclick = () => {
      _state.orientation = _state.orientation === "portrait" ? "landscape" : "portrait";
      reindexAndApply(); fitZoomToWidth(); pushHistory();
    };
    document.querySelectorAll("#bwe-p-layout [data-preset]").forEach((b) => {
      b.onclick = () => {
        const [t, bt, r, l] = b.dataset.preset.split(",").map(Number);
        _state.margins = { top: t, bottom: bt, right: r, left: l };
        $("bweMTop").value = t; $("bweMTopV").textContent = t;
        $("bweMBot").value = bt; $("bweMBotV").textContent = bt;
        $("bweMRig").value = r; $("bweMRigV").textContent = r;
        $("bweMLef").value = l; $("bweMLefV").textContent = l;
        applyStylesToAllPages(); pushHistory();
      };
    });
    const bindM = (id, key, vid) => {
      $(id).oninput = (e) => { _state.margins[key] = Number(e.target.value); $(vid).textContent = e.target.value; applyStylesToAllPages(); };
    };
    bindM("bweMTop", "top", "bweMTopV");
    bindM("bweMBot", "bottom", "bweMBotV");
    bindM("bweMRig", "right", "bweMRigV");
    bindM("bweMLef", "left", "bweMLefV");
    $("bweGuidesBtn").onclick = () => { _state.showGuides = !_state.showGuides; applyStylesToAllPages(); };
    $("bweRepeatHFBtn").onclick = (e) => { _state.repeatHeader = !_state.repeatHeader; e.target.textContent = "تكرار الترويسة: " + (_state.repeatHeader ? "نعم" : "لا"); applyStylesToAllPages(); };
    
    const fxBtn = $("bweFxApplyBtn");
    if (fxBtn) {
      const fxSel = $("bweFxCurSel");
      const fxInp = $("bweFxRateInp");
      const loadSavedRate = () => {
        try {
          const map = JSON.parse(localStorage.getItem("bithra_fx_rates") || "{}");
          const code = fxSel.value;
          if (code === "YER") fxInp.value = "1";
          else if (map[code]) fxInp.value = map[code];
          else fxInp.value = "";
        } catch (e) {}
      };
      fxSel.onchange = loadSavedRate;
      loadSavedRate();
      fxBtn.onclick = () => {
        const code = fxSel.value;
        const opt = fxSel.options[fxSel.selectedIndex];
        const sym = opt.getAttribute("data-sym") || code;
        const fullName = opt.getAttribute("data-name") || sym;
        const rate = code === "YER" ? 1 : Number(fxInp.value || 0);
        if (!rate || rate <= 0) {
          showToast("⚠️ أدخل سعر الصرف أولاً (كم يساوي 1 " + fullName + " بالريال اليمني)", 3500);
          return;
        }
        try {
          const map = JSON.parse(localStorage.getItem("bithra_fx_rates") || "{}");
          map[code] = rate;
          localStorage.setItem("bithra_fx_rates", JSON.stringify(map));
        } catch (e) {}
        const fmtNum = (n) => {
          const val = Number(n || 0);
          if (code === "YER") return Math.round(val).toLocaleString("en-US");
          return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        };
        document.querySelectorAll("#bwePages .bwe-fx-num").forEach((el) => {
          const base = Number(el.getAttribute("data-fx-base") || 0);
          el.textContent = fmtNum(base / rate);
        });
        document.querySelectorAll("#bwePages .bwe-fx-money").forEach((el) => {
          const base = Number(el.getAttribute("data-fx-base") || 0);
          el.textContent = fmtNum(base / rate) + " " + sym;
        });
        document.querySelectorAll("#bwePages .bwe-fx-tafqeet").forEach((el) => {
          const base = Number(el.getAttribute("data-fx-base") || 0);
          const conv = base / rate;
          el.textContent = "" + (typeof window.tafqeetAr === "function" ? window.tafqeetAr(conv, fullName) : (fmtNum(conv) + " " + fullName));
        });
        saveHistory();
        showToast("💱 تم تحويل الأسعار إلى: " + fullName + " (بسعر صرف " + rate + ")", 2800);
      };
    }

    $("bweRepeatFtrBtn").onclick = (e) => { _state.repeatFooter = !_state.repeatFooter; e.target.textContent = "تكرار الفوتر: " + (_state.repeatFooter ? "نعم" : "لا"); applyStylesToAllPages(); };

    // Design (header/footer/wm)
    const bindImgUpload = (btnId, inpId, key) => {
      $(btnId).onclick = () => $(inpId).click();
      $(inpId).onchange = (e) => {
        const f = e.target.files[0]; if (!f) return;
        const fr = new FileReader();
        fr.onload = () => { _state[key] = fr.result; applyStylesToAllPages(); notify("تم تحديث الصورة"); };
        fr.readAsDataURL(f); e.target.value = "";
      };
    };
    bindImgUpload("bweHdrUpBtn", "bweHdrFile", "headerUri");
    bindImgUpload("bweFtrUpBtn", "bweFtrFile", "footerUri");
    bindImgUpload("bweWmUpBtn", "bweWmFile", "wmUri");
    $("bweToggleHdrBtn").onclick = () => { _state.showHeader = !_state.showHeader; applyStylesToAllPages(); };
    $("bweToggleFtrBtn").onclick = () => { _state.showFooter = !_state.showFooter; applyStylesToAllPages(); };
    $("bweToggleWmBtn").onclick = () => { _state.showWatermark = !_state.showWatermark; applyStylesToAllPages(); };
    $("bweHdrH").oninput = (e) => { _state.hdrHeight = Number(e.target.value); applyStylesToAllPages(); };
    $("bweFtrH").oninput = (e) => { _state.ftrHeight = Number(e.target.value); applyStylesToAllPages(); };
    $("bweWmOp").oninput = (e) => { _state.wmOpacity = Number(e.target.value); $("bweWmOpV").textContent = e.target.value + "%"; applyStylesToAllPages(); };
    $("bweWmSc").oninput = (e) => { _state.wmScale = Number(e.target.value); applyStylesToAllPages(); };
    $("bweWmRt").oninput = (e) => { _state.wmRot = Number(e.target.value); applyStylesToAllPages(); };
    document.querySelectorAll("#bwe-p-design [data-theme]").forEach((b) => {
      b.onclick = () => { const [p, a] = b.dataset.theme.split(","); _state.primary = p; _state.accent = a; applyStylesToAllPages(); };
    });

    // View & file
    $("bweRulerBtn").onclick = () => { _state.showRuler = !_state.showRuler; applyStylesToAllPages(); };
    $("bweDarkBtn").onclick = () => { _state.darkDesk = !_state.darkDesk; applyStylesToAllPages(); };
    $("bweExpJsonBtn").onclick = () => {
      const json = JSON.stringify(serializeDoc(), null, 2);
      const fn = `bithra_doc_${todayIso()}.json`;
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.saveTextFile === "function") {
        window.DaftarNativeBridge.saveTextFile(fn, json);
        notify(`✅ تم حفظ المشروع: ${fn}`);
        return;
      }
      const blob = new Blob([json], { type: "application/json" });
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = u; a.download = fn;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 1200);
    };
    $("bweImpJsonBtn").onclick = () => $("bweJsonFile").click();
    $("bweJsonFile").onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        try { loadSnapshot(JSON.parse(fr.result)); pushHistory(); notify("✅ تم استيراد المشروع"); }
        catch (err) { notify("ملف المشروع غير صالح"); }
      };
      fr.readAsText(f); e.target.value = "";
    };
    $("bweLoadLastBtn").onclick = () => {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) { notify("لا يوجد مستند محفوظ بعد"); return; }
        loadSnapshot(JSON.parse(raw));
        notify("✅ تم فتح آخر مستند محفوظ");
      } catch (e) { notify("تعذر فتح المستند المحفوظ"); }
    };

    // Zoom
    $("bweZoomSl").oninput = (e) => {
      _state.zoom = Number(e.target.value) / 100;
      $("bweZoomVal").textContent = e.target.value + "%";
      applyStylesToAllPages();
    };
    $("bweZoomOut").onclick = () => {
      const v = Math.max(35, Math.round(_state.zoom * 100) - 10);
      _state.zoom = v / 100; $("bweZoomSl").value = v; $("bweZoomVal").textContent = v + "%"; applyStylesToAllPages();
    };
    $("bweZoomIn").onclick = () => {
      const v = Math.min(130, Math.round(_state.zoom * 100) + 10);
      _state.zoom = v / 100; $("bweZoomSl").value = v; $("bweZoomVal").textContent = v + "%"; applyStylesToAllPages();
    };
    $("bweZoomFit").onclick = fitZoomToWidth;
  }

  function sanitizeDomForPrint(doc) {
    if (!doc || !doc.body) return;
    // 1. Remove legacy duplicate letterhead nodes
    doc.querySelectorAll(".dpe-hdr,.dpe-ftr,.dpe-wm,.bn-hdr,.bn-ftr,.bn-wm,.bps-hdr,.bps-ftr,.bps-wm,.inv-doc-head,.inv-doc-brand,.inv-footer,.inv-signs,.doc-header").forEach((n) => n.remove());
    // 2. Remove all screen-only UI controls (buttons, links, search/filter inputs, toolbars)
    doc.querySelectorAll("button,input,select,textarea,script,style,.no-print,.print-hide,.hide-on-print,.btn,.btn-whatsapp,.btn-sms,.btn-primary,.btn-secondary,.btn-danger,.tx-filters,.stmt-filters,.party-actions,.modal-actions,.table-toolbar,.image-toolbar,.search-bar,.search-box,.filter-bar,.filter-pills,.chip-row,.stmt-toolbar").forEach((n) => n.remove());
    // 3. Remove bare WhatsApp/SMS action links outside tables
    doc.querySelectorAll("a[href^='https://wa.me'],a[href^='sms:'],a[href^='tel:']").forEach((a) => {
      if (!a.closest("td")) a.remove();
    });
    // 4. Remove empty action/filter wrapper boxes that only held buttons or search inputs
    doc.querySelectorAll("div").forEach((d) => {
      if (d.querySelector("table,img")) return;
      const bg = (d.getAttribute("style") || "").toLowerCase();
      const txt = (d.textContent || "").replace(/\s+/g, "");
      if (txt === "" && d.children.length === 0) {
        d.remove();
        return;
      }
      if ((bg.includes("#0f172a") || bg.includes("#07111e") || bg.includes("#1e293b")) && txt.length < 3) {
        d.remove();
        return;
      }
      // Force light paper styling on dark-mode cards passed into A4 editor
      const darkTokens = ["#0f172a", "#1e293b", "#07111e", "#111827", "#0b1220", "#1f2937", "#172033", "rgba(15,23,42", "rgba(7,17,30", "var(--bg", "var(--surface", "var(--card"];
      if (darkTokens.some((tok) => bg.includes(tok))) {
        d.style.background = "#f0fdf4";
        d.style.backgroundColor = "#f0fdf4";
        d.style.color = "#111827";
        d.style.borderColor = "#bbf7d0";
        d.style.boxShadow = "none";
      }
    });
    // Also clean dark backgrounds on inner spans/strongs/tables where dark theme leaked
    doc.querySelectorAll("[style]").forEach((el) => {
      if (el.tagName === "TH" || el.tagName === "THEAD") return;
      const st = (el.getAttribute("style") || "").toLowerCase();
      if (st.includes("#0f172a") || st.includes("#1e293b") || st.includes("#07111e") || st.includes("#111827") || st.includes("var(--surface") || st.includes("var(--bg")) {
        el.style.background = "#f0fdf4";
        el.style.backgroundColor = "#f0fdf4";
        el.style.color = "#111827";
      }
      if (el.tagName !== "TD" && (st.includes("color:#f8fafc") || st.includes("color:#e2e8f0") || st.includes("color:#fff"))) {
        if (!st.includes("background:#0d5c2f") && !st.includes("background:#14532d") && !st.includes("background:#166534")) {
          el.style.color = "#111827";
        }
      }
    });
  }

  function extractBody(rawHtml) {
    const str = String(rawHtml || "");
    try {
      const doc = new DOMParser().parseFromString(str, "text/html");
      sanitizeDomForPrint(doc);
      return doc.body ? doc.body.innerHTML : str;
    } catch (e) { return str; }
  }


  function stripDarkComputedStyles(rootEl) {
    if (!rootEl) return;
    const isDarkRgb = (str) => {
      const m = String(str || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
      if (!m) return false;
      const a = m[4] == null ? 1 : Number(m[4]);
      if (a < 0.15) return false;
      const lum = 0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3]);
      return lum < 95;
    };
    rootEl.querySelectorAll("div,section,article,dl,ul,li,p,span").forEach((el) => {
      if (el.closest("thead,th,.bwe-tb-drag")) return;
      try {
        const cs = window.getComputedStyle(el);
        if (isDarkRgb(cs.backgroundColor)) {
          // Preserve intentional Seed-of-Success dark green (#0d5c2f)
          if (cs.backgroundColor.includes("13, 92, 47")) return;
          el.style.setProperty("background", "#ffffff", "important");
          el.style.setProperty("background-color", "#ffffff", "important");
          el.style.setProperty("border", "1px solid #cbd5e1", "important");
          el.style.setProperty("border-radius", "4px", "important");
          el.style.setProperty("box-shadow", "none", "important");
          el.style.setProperty("color", "#111827", "important");
        }
        if (isDarkRgb(cs.borderTopColor) && parseFloat(cs.borderTopWidth) >= 2) {
          el.style.setProperty("border", "1px solid #cbd5e1", "important");
        }
      } catch (e) {}
    });
  }

  function openEditor(opts) {
    const o = opts || {};
    const m = ensureModal();
    _activeJobName = o.jobName || o.subject || o.title || "SeedOfSuccess_A4";
    _state.docName = o.subject || o.title || "مستند رسمي - بذرة نجاح";
    _state.orientation = o.orientation === "landscape" ? "landscape" : "portrait";
    const nm = document.getElementById("bweDocName"); if (nm) nm.value = _state.docName;
    const dms = document.getElementById("bweDateModeSel"); if (dms && window.bithraGetDateMode) dms.value = window.bithraGetDateMode();

    const bodyHtml = o.rawHtml ? extractBody(o.rawHtml) : String(o.bodyHtml || "");
    const notesBlock = o.notes ? `<div class="bwe-callout"><b>ملاحظات وشروط:</b><br/>${esc(o.notes).replace(/\n/g, "<br/>")}</div>` : "";
    const meta = {
      subject: _state.docName,
      refNo: o.refNo || ("SOS-" + todayIso().replace(/-/g, "")),
      date: o.date || todayIso(),
      recipient: o.recipient || "",
    };

    const container = document.getElementById("bwePages");
    container.innerHTML = "";
    container.appendChild(createPageEl(0, meta, bodyHtml + notesBlock, ""));
    setTimeout(() => { try { stripDarkComputedStyles(container); } catch (e) {} }, 40);
    _history = []; _histIdx = -1;
    m.style.display = "flex";
    fitZoomToWidth();
    pushHistory();
  }

  function installHooks() {
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
      if (!window.DaftarNativeBridge.printHtml.__bpsWrapped) {
        if (!_origBridgePrint) _origBridgePrint = window.DaftarNativeBridge.printHtml.bind(window.DaftarNativeBridge);
        const wrappedBridge = function (html, jobName) {
          if (_bypassOnce || /Daftar_Barcode_/i.test(String(jobName || ""))) {
            return _origBridgePrint(html, jobName);
          }
          openEditor({
            rawHtml: html,
            subject: String(jobName || "مستند رسمي").replace(/^Daftar_/i, "").replace(/_/g, " "),
            jobName: jobName || "SeedOfSuccess_A4",
          });
        };
        wrappedBridge.__bpsWrapped = true;
        wrappedBridge.__bnWrapped = true;
        wrappedBridge.__dpeWrapped = true;
        window.DaftarNativeBridge.printHtml = wrappedBridge;
      }
    }
    if (typeof window.nativePrintElement === "function" && !window.nativePrintElement.__bpsWrapped) {
      if (!_origNativePrintEl) _origNativePrintEl = window.nativePrintElement;
      const wrappedEl = function (elOrHtml, title, thermal) {
        if (thermal) return _origNativePrintEl.call(this, elOrHtml, title, true);
        const raw = typeof elOrHtml === "string" ? elOrHtml : (elOrHtml && elOrHtml.outerHTML ? elOrHtml.outerHTML : "");
        if (!raw) return _origNativePrintEl.call(this, elOrHtml, title, false);
        openEditor({
          rawHtml: raw,
          subject: String(title || "تقرير رسمي"),
          jobName: String(title || "SeedOfSuccess_A4"),
        });
      };
      wrappedEl.__bpsWrapped = true;
      wrappedEl.__bnWrapped = true;
      wrappedEl.__dpeWrapped = true;
      window.nativePrintElement = wrappedEl;
    }
  }

  window.BithraPdfStudio = {
    version: "2.14",
    openEditor,
    executeFinalPrint: executePrintPdf,
    exportWordDoc,
    installHooks,
  };

  window.DaftarPrintEngine = Object.assign(window.DaftarPrintEngine || {}, {
    openStudio: () => openEditor({
      subject: "نموذج محرر بذرة نجاح الرسمي — A4 PDF",
      refNo: "SOS-" + todayIso().replace(/-/g, ""),
      bodyHtml: `<div class="bwe-doc-title">نموذج مستند رسمي</div><p>يمكنك تعديل أي نص مباشرة هنا، إدراج جداول أو صور أو مربعات نص عائمة، تغيير الخط والهوامش، ثم الضغط على <b>طباعة / PDF</b> أو <b>تصدير Word</b>.</p><table><thead><tr><th>م</th><th>البيان / الصنف</th><th>الوحدة</th><th>الكمية</th><th>السعر</th></tr></thead><tbody><tr><td style="text-align:center;">1</td><td>صنف تجريبي</td><td style="text-align:center;">قطعة</td><td style="text-align:center;">1</td><td style="text-align:center;">0</td></tr></tbody></table>`,
      notes: "الأسعار بالريال اليمني • العرض صالح لمدة 7 أيام من تاريخ الإصدار.",
    }),
  });

  installHooks();
  setTimeout(installHooks, 150);
  setTimeout(installHooks, 800);
  setTimeout(installHooks, 2000);
})();
