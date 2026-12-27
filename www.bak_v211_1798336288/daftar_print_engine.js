/* =========================================================================
 * Daftar Universal Print Engine (v2.10-PRO)
 * Central, decoupled A4 print layout & settings engine for ALL reports:
 *   1) Print Settings Store  (A4 independent from thermal 80mm/58mm)
 *   2) Print Layout Engine   (Header / Footer / Watermark / Page / Table CSS)
 *   3) Unified Studio Modal  (Resolves duplicate openPrintPaperModal conflict)
 *   4) Global Print Hooks    (DaftarNativeBridge.printHtml & nativePrintElement)
 * Does NOT modify any accounting, calculation, or thermal receipt logic.
 * ========================================================================= */
(function () {
  "use strict";

  const ENGINE_KEY = "daftar_universal_print_v1";
  const LEGACY_STYLE_KEY = "daftar_report_style_v2";
  const HEADER_IMG_KEY = "daftar_report_header_img_v1";
  const FOOTER_IMG_KEY = "daftar_report_footer_img_v1";
  const WM_IMG_KEY = "daftar_report_wm_img_v1";
  const FONT_KEY = "daftar_custom_font_v1";
  const MARKER = "<!--DPE_APPLIED-->";

  const DEFAULTS = {
    // Page A4
    orientation: "portrait", // portrait | landscape
    margin_top: 10,
    margin_right: 10,
    margin_bottom: 10,
    margin_left: 10,
    font_size: 11,
    font_family: "cairo",
    border_width: 1,
    prevent_row_split: true,
    keep_headings: true,
    primary: "#15471c",
    accent: "#7fb800",
    gold: "#91c01b",
    // Header
    show_header: true,
    use_header_img: false,
    header_img_height: 110,
    header_img_width: 100,
    header_img_align: "center",
    header_img_fit: "contain",
    show_logo: true,
    logo_size: 68,
    header_align: "right",
    show_shop_name: true,
    show_owner: false,
    show_phone: true,
    show_address: true,
    show_report_title: true,
    show_report_date: true,
    custom_header_text: "",
    // Footer
    show_footer: true,
    use_footer_img: false,
    footer_img_height: 70,
    footer_img_width: 100,
    footer_img_align: "center",
    custom_footer_text: "جلاكسي تك | GALAXY-TEK — تطبيق دفتري",
    show_page_numbers: true,
    show_print_datetime: true,
    show_printed_by: true,
    show_signatures: true,
    // Watermark
    use_watermark: false,
    watermark_opacity: 10,
    watermark_size: 60,
  };

  function esc(s) {
    return typeof window.esc === "function"
      ? window.esc(s)
      : String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function toast(msg) {
    if (typeof window.toast === "function") window.toast(msg);
  }
  function num(v, d, min, max) {
    const n = Number(v);
    if (!Number.isFinite(n)) return d;
    return Math.min(max, Math.max(min, n));
  }
  function isHex(c) { return /^#[0-9a-fA-F]{6}$/.test(String(c || "")); }

  function getActiveUserLabel() {
    try {
      const u = (window.STATE && (window.STATE.user || window.STATE.activeUser)) || null;
      if (u && (u.display_name || u.username)) return String(u.display_name || u.username);
    } catch (e) {}
    return "";
  }
  function getCustomFont() {
    try {
      const obj = JSON.parse(localStorage.getItem(FONT_KEY) || "null");
      return obj && obj.dataUrl ? obj : null;
    } catch (e) { return null; }
  }
  function getAsset(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
  }
  function hasCustomAsset(key) {
    try { return !!localStorage.getItem(key); } catch (e) { return false; }
  }

  /* ---------------- 1. Print Settings Store ---------------- */
  function getSettings() {
    let saved = {};
    let legacy = {};
    try { saved = JSON.parse(localStorage.getItem(ENGINE_KEY) || "{}") || {}; } catch (e) {}
    try { legacy = JSON.parse(localStorage.getItem(LEGACY_STYLE_KEY) || "{}") || {}; } catch (e) {}
    const st = (window.STATE && window.STATE.settings) || {};
    const m = Object.assign({}, DEFAULTS, {
      custom_header_text: legacy.header_text || "",
      custom_footer_text: legacy.footer_text || DEFAULTS.custom_footer_text,
      primary: isHex(legacy.primary) ? legacy.primary : DEFAULTS.primary,
      accent: isHex(legacy.accent) ? legacy.accent : DEFAULTS.accent,
      gold: isHex(legacy.gold) ? legacy.gold : DEFAULTS.gold,
      font_size: num(legacy.font_size, DEFAULTS.font_size, 9, 16),
      font_family: legacy.font_family || DEFAULTS.font_family,
      use_header_img: legacy.use_header_img !== undefined ? !!legacy.use_header_img : DEFAULTS.use_header_img,
      use_footer_img: legacy.use_footer_img !== undefined ? !!legacy.use_footer_img : DEFAULTS.use_footer_img,
      header_img_height: num(legacy.header_height, DEFAULTS.header_img_height, 40, 220),
      header_img_width: num(legacy.header_width, DEFAULTS.header_img_width, 30, 100),
      header_img_align: ["right", "center", "left"].includes(legacy.header_align) ? legacy.header_align : DEFAULTS.header_img_align,
      header_img_fit: legacy.header_fit === "cover" ? "cover" : DEFAULTS.header_img_fit,
      footer_img_height: num(legacy.footer_height, DEFAULTS.footer_img_height, 30, 160),
      footer_img_width: num(legacy.footer_width, DEFAULTS.footer_width, 30, 100),
      footer_img_align: ["right", "center", "left"].includes(legacy.footer_align) ? legacy.footer_align : DEFAULTS.footer_img_align,
      use_watermark: legacy.use_watermark !== undefined ? !!legacy.use_watermark : DEFAULTS.use_watermark,
      watermark_opacity: num(legacy.watermark_opacity, DEFAULTS.watermark_opacity, 4, 35),
      watermark_size: num(legacy.watermark_size, DEFAULTS.watermark_size, 20, 90),
    }, saved);

    // v2.12 migration: clear old Bithra letterhead/footer images that were persisted
    // as custom assets by the previous version. Users can upload new artwork afterward.
    try {
      const migrationKey = "daftar_print_v212_legacy_assets_cleared";
      if (!localStorage.getItem(migrationKey)) {
        localStorage.removeItem(HEADER_IMG_KEY);
        localStorage.removeItem(FOOTER_IMG_KEY);
        localStorage.removeItem(WM_IMG_KEY);
        saved.use_header_img = false;
        saved.use_footer_img = false;
        saved.use_watermark = false;
        localStorage.setItem(ENGINE_KEY, JSON.stringify(saved));
        localStorage.setItem(migrationKey, "1");
      }
    } catch (e) {}
    if (!hasCustomAsset(HEADER_IMG_KEY)) m.use_header_img = false;
    if (!hasCustomAsset(FOOTER_IMG_KEY)) m.use_footer_img = false;
    const oldFooter = String(m.custom_footer_text || "");
    if (/seed\s*of\s*success|بذرة\s*نجاح|info@seedofsuccess|seedofsuccess\.com/i.test(oldFooter)) {
      m.custom_footer_text = DEFAULTS.custom_footer_text;
    }
    const oldHeader = String(m.custom_header_text || "");
    if (/seed\s*of\s*success|بذرة\s*نجاح|مركز\s*بذرة/i.test(oldHeader)) {
      m.custom_header_text = "";
    }

    const cf = getCustomFont();
    const famMap = {
      cairo: "'Cairo', 'Segoe UI', Tahoma, sans-serif",
      tajawal: "'Tajawal', 'Segoe UI', Tahoma, sans-serif",
      system: "'Segoe UI', Tahoma, Arial, sans-serif",
      tahoma: "Tahoma, Arial, sans-serif",
      arial: "Arial, Helvetica, sans-serif",
      mono: "'Courier New', monospace",
      custom: cf ? "'DaftarCustomFont', 'Segoe UI', Tahoma, sans-serif" : "'Segoe UI', Tahoma, sans-serif",
    };

    const defH = "";
    const defF = "";
    const defL = "./galaxy-logo.jpg";

    return {
      ...m,
      orientation: m.orientation === "landscape" ? "landscape" : "portrait",
      margin_top: num(m.margin_top, 10, 2, 30),
      margin_right: num(m.margin_right, 10, 2, 30),
      margin_bottom: num(m.margin_bottom, 10, 2, 30),
      margin_left: num(m.margin_left, 10, 2, 30),
      font_size: num(m.font_size, 11, 9, 16),
      border_width: num(m.border_width, 1, 0.5, 2.5),
      header_img_height: num(m.header_img_height, 110, 40, 220),
      header_img_width: num(m.header_img_width, 100, 30, 100),
      footer_img_height: num(m.footer_img_height, 70, 30, 160),
      footer_img_width: num(m.footer_img_width, 100, 30, 100),
      logo_size: num(m.logo_size, 68, 36, 120),
      watermark_opacity: num(m.watermark_opacity, 10, 4, 35),
      watermark_size: num(m.watermark_size, 60, 20, 90),
      font_family_css: famMap[m.font_family] || famMap.system,
      custom_font_css: cf ? `@font-face { font-family: 'DaftarCustomFont'; src: url('${cf.dataUrl}'); font-display: swap; }` : "",
      header_img: getAsset(HEADER_IMG_KEY, defH),
      footer_img: getAsset(FOOTER_IMG_KEY, defF),
      wm_img: getAsset(WM_IMG_KEY, defL),
      logo: (st.shop_logo && !String(st.shop_logo).startsWith("./")) ? st.shop_logo : defL,
      has_custom_header_img: hasCustomAsset(HEADER_IMG_KEY),
      has_custom_footer_img: hasCustomAsset(FOOTER_IMG_KEY),
      has_custom_wm_img: hasCustomAsset(WM_IMG_KEY),
      shop_name: m.custom_header_text || st.shop_name || "جلاكسي تك | GALAXY-TEK",
      owner_name: st.owner_name || "",
      phone: st.phone || st.owner_phone || "783303489",
      address: st.address || "",
    };
  }

  function saveSettings(partial) {
    const cur = getSettings();
    const next = Object.assign({}, cur, partial || {});
    try {
      const storeObj = {};
      Object.keys(DEFAULTS).forEach((k) => { storeObj[k] = next[k]; });
      localStorage.setItem(ENGINE_KEY, JSON.stringify(storeObj));
      // Keep legacy key in sync so existing UI controls reflect updates immediately
      localStorage.setItem(LEGACY_STYLE_KEY, JSON.stringify({
        header_text: next.custom_header_text,
        footer_text: next.custom_footer_text,
        primary: next.primary,
        accent: next.accent,
        gold: next.gold,
        font_size: next.font_size,
        font_family: next.font_family,
        use_header_img: next.use_header_img,
        use_footer_img: next.use_footer_img,
        header_height: next.header_img_height,
        header_width: next.header_img_width,
        header_align: next.header_img_align,
        header_fit: next.header_img_fit,
        footer_height: next.footer_img_height,
        footer_width: next.footer_img_width,
        footer_align: next.footer_img_align,
        use_watermark: next.use_watermark,
        watermark_opacity: next.watermark_opacity,
        watermark_size: next.watermark_size,
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function resetSettings() {
    try {
      localStorage.removeItem(ENGINE_KEY);
      localStorage.removeItem(HEADER_IMG_KEY);
      localStorage.removeItem(FOOTER_IMG_KEY);
      localStorage.removeItem(WM_IMG_KEY);
    } catch (e) {}
  }

  /* ---------------- 2. Print Layout Engine ---------------- */
  function buildCss(s, isLand) {
    const orient = isLand ? "landscape" : s.orientation;
    const pageNumCss = s.show_page_numbers
      ? `@bottom-center { content: "صفحة " counter(page) " من " counter(pages); font-size: 9pt; color: #475569; }`
      : "";
    return `
      ${s.custom_font_css}
      @page {
        size: A4 ${orient};
        margin: ${s.margin_top}mm ${s.margin_right}mm ${s.margin_bottom}mm ${s.margin_left}mm;
        ${pageNumCss}
      }
      * { box-sizing: border-box; }
      body { font-family: ${s.font_family_css}; font-size: ${s.font_size}px; direction: rtl; color: #0f172a; margin: 0; padding: 0; background: #fff; line-height: 1.48; }
      .dpe-wm { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); width: ${s.watermark_size}%; max-width: 520px; opacity: ${(s.watermark_opacity / 100).toFixed(2)}; pointer-events: none; z-index: 0; }
      .dpe-hdr, .dpe-ftr, .dpe-main { position: relative; z-index: 1; }
      .dpe-hdr { margin-bottom: 10px; border-bottom: 2px solid ${s.accent}; padding-bottom: 5px; ${s.prevent_row_split ? "break-inside: avoid; page-break-inside: avoid;" : ""} }
      .dpe-ftr { margin-top: 12px; border-top: 2px solid ${s.accent}; padding-top: 5px; ${s.prevent_row_split ? "break-inside: avoid; page-break-inside: avoid;" : ""} }
      .dpe-meta-bar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; font-size: ${Math.max(8, s.font_size - 2)}px; color: #475569; margin-top: 4px; padding: 2px 4px; }
      .dpe-signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 18px; text-align: center; font-weight: 800; color: ${s.primary}; font-size: ${Math.max(9, s.font_size - 1)}px; break-inside: avoid; page-break-inside: avoid; }
      .dpe-sign-line { margin-top: 24px; border-top: 1px solid #334155; padding-top: 3px; font-size: ${Math.max(8, s.font_size - 2)}px; color: #64748b; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: ${Math.max(8.5, s.font_size - 0.5)}px; background: rgba(255,255,255,0.92); }
      th, td { border: ${s.border_width}px solid #cbd5e1; padding: 5px 6px; vertical-align: middle; }
      th { background: ${s.primary}; color: #fff; font-weight: 800; border-color: ${s.primary}; }
      tr:nth-child(even) td { background: rgba(244,250,233,0.55); }
      ${s.prevent_row_split ? "tr, thead, img, .dpe-card, .a4-kpi { break-inside: avoid; page-break-inside: avoid; }" : ""}
      ${s.keep_headings ? "h1, h2, h3, h4 { break-after: avoid; page-break-after: avoid; }" : ""}
      .dpe-title-pill { text-align: center; margin: 6px 0 10px; }
      .dpe-title-pill span { display: inline-block; background: ${s.primary}; color: #fff; padding: 5px 18px; border-radius: 999px; font-weight: 900; font-size: ${s.font_size + 2.5}px; border-bottom: 3px solid ${s.accent}; }
      .dpe-meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 6px; margin-bottom: 10px; }
      .dpe-meta-item { background: #f8fafc; border: 1px solid #d9e6c7; border-right: 3px solid ${s.accent}; border-radius: 6px; padding: 5px 8px; }
      .dpe-meta-item .k { font-size: ${Math.max(8, s.font_size - 2)}px; color: #475569; font-weight: 700; }
      .dpe-meta-item .v { font-weight: 800; color: ${s.primary}; margin-top: 1px; }
      .dpe-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(115px, 1fr)); gap: 7px; margin-bottom: 10px; }
      .dpe-kpi { background: #f4fae9; border: 1px solid #b9db7e; border-radius: 8px; padding: 6px 8px; text-align: center; }
      .dpe-kpi .lbl { font-size: ${Math.max(8, s.font_size - 2)}px; color: #365314; font-weight: 700; }
      .dpe-kpi .val { font-size: ${s.font_size + 2.5}px; font-weight: 900; color: ${s.primary}; }
    `;
  }

  function buildHeaderHtml(s, title, subtitle) {
    if (!s.show_header) return "";
    if (s.use_header_img) {
      return `<header class="dpe-hdr" style="text-align:${s.header_img_align};"><img src="${s.header_img}" alt="الترويسة" style="width:${s.header_img_width}%;max-width:100%;height:${s.header_img_height}px;object-fit:${s.header_img_fit};display:inline-block;vertical-align:middle;" /></header>`;
    }
    const infoBits = [];
    if (s.show_owner && s.owner_name) infoBits.push(`المالك: ${esc(s.owner_name)}`);
    if (s.show_phone && s.phone) infoBits.push(`هاتف: ${esc(s.phone)}`);
    if (s.show_address && s.address) infoBits.push(esc(s.address));
    const dateStr = new Date().toLocaleDateString("ar-YE");
    const alignCss = s.header_align === "center" ? "text-align:center;justify-content:center;" : (s.header_align === "left" ? "text-align:left;justify-content:flex-end;" : "text-align:right;justify-content:space-between;");
    return `<header class="dpe-hdr" style="display:flex;align-items:center;gap:12px;${alignCss}">
      ${s.show_logo ? `<img src="${s.logo}" alt="logo" style="width:${s.logo_size}px;height:${s.logo_size}px;object-fit:contain;border-radius:10px;border:1.5px solid ${s.gold};background:#fff;padding:2px;" onerror="this.style.display='none'" />` : ""}
      <div style="flex:1;">
        ${s.show_shop_name ? `<div style="font-size:${s.font_size + 6}px;font-weight:900;color:${s.primary};line-height:1.25;">${esc(s.shop_name)}</div>` : ""}
        ${infoBits.length ? `<div style="font-size:${Math.max(8.5, s.font_size - 1.5)}px;color:#334155;font-weight:700;margin-top:2px;">${infoBits.join("  •  ")}</div>` : ""}
      </div>
      ${(s.show_report_title && title) || s.show_report_date ? `<div style="text-align:left;min-width:110px;">
        ${s.show_report_title && title ? `<div style="font-weight:900;color:${s.primary};font-size:${s.font_size + 1}px;">${esc(title)}</div>` : ""}
        ${subtitle ? `<div style="font-size:${Math.max(8, s.font_size - 2)}px;color:#475569;">${esc(subtitle)}</div>` : ""}
        ${s.show_report_date ? `<div style="font-size:${Math.max(8, s.font_size - 2)}px;color:#64748b;">${dateStr}</div>` : ""}
      </div>` : ""}
    </header>`;
  }

  function buildFooterHtml(s, includeSigns) {
    if (!s.show_footer && !includeSigns) return "";
    const signs = (includeSigns && s.show_signatures)
      ? `<div class="dpe-signs"><div>المعدّ / المسؤول<div class="dpe-sign-line">الاسم والتوقيع</div></div><div>المحاسب / المراجع<div class="dpe-sign-line">الاسم والتوقيع</div></div><div>المدير العام<div class="dpe-sign-line">الاعتماد والختم</div></div></div>`
      : "";
    if (!s.show_footer) return signs;
    const ftrVisual = s.use_footer_img
      ? `<div style="text-align:${s.footer_img_align};"><img src="${s.footer_img}" alt="التذييل" style="width:${s.footer_img_width}%;max-width:100%;height:${s.footer_img_height}px;object-fit:contain;display:inline-block;vertical-align:middle;" /></div>`
      : `<div style="text-align:center;font-size:${Math.max(8.5, s.font_size - 1.5)}px;color:${s.primary};font-weight:800;padding:4px 6px;">${esc(s.custom_footer_text || "")}</div>`;
    const metaParts = [];
    if (s.show_print_datetime) metaParts.push(`تاريخ الطباعة: ${new Date().toLocaleString("ar-YE")}`);
    if (s.show_printed_by) {
      const u = getActiveUserLabel();
      if (u) metaParts.push(`المستخدم: ${esc(u)}`);
    }
    const metaBar = metaParts.length ? `<div class="dpe-meta-bar">${metaParts.map((x) => `<span>${x}</span>`).join("")}</div>` : "";
    return `${signs}<footer class="dpe-ftr">${ftrVisual}${metaBar}</footer>`;
  }

  function buildA4Document(opts) {
    const o = opts || {};
    const s = getSettings();
    const isLand = !!o.landscape;
    const title = String(o.title || "تقرير رسمي");
    const subtitle = String(o.subtitle || "");
    const meta = Array.isArray(o.meta) ? o.meta : [];
    const kpis = Array.isArray(o.kpis) ? o.kpis : [];
    const wm = s.use_watermark ? `<img class="dpe-wm" src="${s.wm_img}" alt="" />` : "";
    const titleBar = (s.show_report_title && title)
      ? `<div class="dpe-title-pill"><span>${esc(title)}</span>${subtitle ? `<div style="font-size:${Math.max(8.5, s.font_size - 1.5)}px;color:#475569;margin-top:3px;font-weight:700;">${esc(subtitle)}</div>` : ""}</div>`
      : "";
    return `${MARKER}<!--DAFTAR_LETTERHEAD_APPLIED--><!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${buildCss(s, isLand)}</style></head><body>${wm}${buildHeaderHtml(s, title, subtitle)}<main class="dpe-main">${titleBar}${meta.length ? `<div class="dpe-meta-grid">${meta.map(([k, v]) => `<div class="dpe-meta-item"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`).join("")}</div>` : ""}${kpis.length ? `<div class="dpe-kpis">${kpis.map(([k, v, col]) => `<div class="dpe-kpi"><div class="lbl">${esc(k)}</div><div class="val"${col ? ` style="color:${col}"` : ""}>${esc(v)}</div></div>`).join("")}</div>` : ""}${o.bodyHtml || ""}</main>${buildFooterHtml(s, o.signatures !== false)}</body></html>`;
  }

  function applyToRawHtml(rawHtml, title, thermal) {
    const html = String(rawHtml || "");
    if (!html || thermal) return html;
    const tLow = String(title || "").toLowerCase();
    if (tLow.includes("barcode") || tLow.includes("باركود") || tLow.includes("thermal") || tLow.includes("حرار")) return html;
    if (html.includes(MARKER) || html.includes("<!--DAFTAR_LETTERHEAD_APPLIED-->")) return html;
    if (/size\s*:\s*(58|80)mm/i.test(html)) return html;

    const s = getSettings();
    const wm = s.use_watermark ? `<img class="dpe-wm" src="${s.wm_img}" alt="" />` : "";
    // Universal layout is authoritative: legacy per-report branding must not win.
    const hdr = buildHeaderHtml(s, title || "", "");
    const ftr = buildFooterHtml(s, false);
    const legacyOverrideCss = `<style id="dpeLegacyOverride">
      .doc-header, .doc-footer, .legacy-print-header, .legacy-print-footer { display:none !important; }
      @media print { .doc-header, .doc-footer, .legacy-print-header, .legacy-print-footer,
        footer:not(.dpe-ftr) { display:none !important; } }
    </style>`;
    const css = `<style id="dpeGlobalStyle">${buildCss(s, false)}</style>${legacyOverrideCss}`;

    let out = MARKER + "<!--DAFTAR_LETTERHEAD_APPLIED-->" + html;
    if (/<\/head>/i.test(out)) out = out.replace(/<\/head>/i, css + "</head>");
    else out = css + out;
    if (/<body[^>]*>/i.test(out)) out = out.replace(/(<body[^>]*>)/i, `$1\n${wm}\n${hdr}\n`);
    else out = wm + hdr + out;
    if (/<\/body>/i.test(out)) out = out.replace(/<\/body>/i, `\n${ftr}\n</body>`);
    else out = out + ftr;
    return out;
  }

  /* ---------------- 3. Unified Print Studio Modal (Fixes duplicate openPrintPaperModal) ---------------- */
  function openStudio(defaultTab) {
    let modal = document.getElementById("dpeStudioModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "dpeStudioModal";
      modal.style.cssText = "display:none;position:fixed;inset:0;z-index:9995;background:rgba(7,17,30,0.92);padding:10px;overflow-y:auto;";
      document.body.appendChild(modal);
    }
    const s = getSettings();
    const curPaper = (typeof localStorage !== "undefined" && localStorage.getItem("daftar_print_paper")) || "a4";
    const curTpl = (typeof localStorage !== "undefined" && localStorage.getItem("daftar_print_tpl")) || "standard";
    const tab = defaultTab || "a4";
    const chk = (id, label, on) => `<label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;margin:4px 0;"><input type="checkbox" id="${id}" ${on ? "checked" : ""} onchange="window.DaftarPrintEngine._liveUpdate()"/><span>${label}</span></label>`;

    modal.innerHTML = `<div dir="rtl" style="max-width:720px;margin:10px auto;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:16px;padding:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
        <h3 style="margin:0;font-size:15.5px;">🖨️ محرك الطباعة الموحّد (Daftar Universal Print Engine)</h3>
        <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('dpeStudioModal').style.display='none'">إغلاق</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
        <button type="button" class="btn btn-sm ${tab === 'paper' ? 'btn-primary' : 'btn-secondary'}" onclick="window.DaftarPrintEngine.openStudio('paper')">🧾 الورق والحراري</button>
        <button type="button" class="btn btn-sm ${tab === 'a4' ? 'btn-primary' : 'btn-secondary'}" onclick="window.DaftarPrintEngine.openStudio('a4')">📄 صفحة A4</button>
        <button type="button" class="btn btn-sm ${tab === 'header' ? 'btn-primary' : 'btn-secondary'}" onclick="window.DaftarPrintEngine.openStudio('header')">🔝 الهيدر</button>
        <button type="button" class="btn btn-sm ${tab === 'footer' ? 'btn-primary' : 'btn-secondary'}" onclick="window.DaftarPrintEngine.openStudio('footer')">🔻 الفوتر والمائية</button>
      </div>
      <div style="display:${tab === 'paper' ? 'block' : 'none'};margin-bottom:10px;">
        <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;">إعدادات الورق الحراري مستقلة تماماً عن إعدادات تقارير A4 الرسمية:</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <button type="button" class="btn btn-sm ${curPaper === 'a4' ? 'btn-primary' : 'btn-secondary'}" onclick="if(typeof applyPrintPaperMode==='function')applyPrintPaperMode('a4');window.DaftarPrintEngine.openStudio('paper')">📄 A4 رسمي</button>
          <button type="button" class="btn btn-sm ${curPaper === '80mm' ? 'btn-primary' : 'btn-secondary'}" onclick="if(typeof applyPrintPaperMode==='function')applyPrintPaperMode('80mm');window.DaftarPrintEngine.openStudio('paper')">🧾 حراري 80mm</button>
          <button type="button" class="btn btn-sm ${curPaper === '58mm' ? 'btn-primary' : 'btn-secondary'}" onclick="if(typeof applyPrintPaperMode==='function')applyPrintPaperMode('58mm');window.DaftarPrintEngine.openStudio('paper')">🧾 حراري 58mm</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm ${curTpl === 'compact' ? 'btn-primary' : 'btn-secondary'}" onclick="if(typeof applyPrintTemplateMode==='function')applyPrintTemplateMode('compact');window.DaftarPrintEngine.openStudio('paper')">⚡ مختصر</button>
          <button type="button" class="btn btn-sm ${curTpl === 'standard' ? 'btn-primary' : 'btn-secondary'}" onclick="if(typeof applyPrintTemplateMode==='function')applyPrintTemplateMode('standard');window.DaftarPrintEngine.openStudio('paper')">📄 افتراضي</button>
          <button type="button" class="btn btn-sm ${curTpl === 'detailed' ? 'btn-primary' : 'btn-secondary'}" onclick="if(typeof applyPrintTemplateMode==='function')applyPrintTemplateMode('detailed');window.DaftarPrintEngine.openStudio('paper')">📋 تفصيلي</button>
        </div>
      </div>
      <div style="display:${tab === 'a4' ? 'grid' : 'none'};grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;font-size:12px;">
        <label>الاتجاه:<select id="dpe_orientation" class="input" onchange="window.DaftarPrintEngine._liveUpdate()"><option value="portrait" ${s.orientation === 'portrait' ? 'selected' : ''}>A4 عمودي</option><option value="landscape" ${s.orientation === 'landscape' ? 'selected' : ''}>A4 أفقي</option></select></label>
        <label>نوع الخط:<select id="dpe_font_family" class="input" onchange="window.DaftarPrintEngine._liveUpdate()"><option value="cairo" ${s.font_family === 'cairo' ? 'selected' : ''}>Cairo</option><option value="tajawal" ${s.font_family === 'tajawal' ? 'selected' : ''}>Tajawal</option><option value="system" ${s.font_family === 'system' ? 'selected' : ''}>النظام</option><option value="tahoma" ${s.font_family === 'tahoma' ? 'selected' : ''}>Tahoma</option><option value="arial" ${s.font_family === 'arial' ? 'selected' : ''}>Arial</option><option value="custom" ${s.font_family === 'custom' ? 'selected' : ''}>الخط المستورد</option></select></label>
        <label>حجم الخط (${s.font_size}px):<input id="dpe_font_size" type="range" min="9" max="16" value="${s.font_size}" style="width:100%;" oninput="window.DaftarPrintEngine._liveUpdate()"/></label>
        <label>سمك حدود الجدول (${s.border_width}px):<input id="dpe_border_width" type="range" min="0.5" max="2.5" step="0.5" value="${s.border_width}" style="width:100%;" oninput="window.DaftarPrintEngine._liveUpdate()"/></label>
        <label>هامش علوي (mm):<input id="dpe_margin_top" class="input" type="number" min="2" max="30" value="${s.margin_top}" onchange="window.DaftarPrintEngine._liveUpdate()"/></label>
        <label>هامش سفلي (mm):<input id="dpe_margin_bottom" class="input" type="number" min="2" max="30" value="${s.margin_bottom}" onchange="window.DaftarPrintEngine._liveUpdate()"/></label>
        <label>هامش يمين (mm):<input id="dpe_margin_right" class="input" type="number" min="2" max="30" value="${s.margin_right}" onchange="window.DaftarPrintEngine._liveUpdate()"/></label>
        <label>هامش يسار (mm):<input id="dpe_margin_left" class="input" type="number" min="2" max="30" value="${s.margin_left}" onchange="window.DaftarPrintEngine._liveUpdate()"/></label>
        <div style="grid-column:1 / -1;">${chk("dpe_prevent_row_split", "منع انقسام صفوف الجدول عبر الصفحات", s.prevent_row_split)}${chk("dpe_keep_headings", "إبقاء العناوين مرتبطة بالمحتوى", s.keep_headings)}</div>
      </div>
      <div style="display:${tab === 'header' ? 'block' : 'none'};margin-bottom:10px;font-size:12px;">
        ${chk("dpe_show_header", "إظهار الهيدر في تقارير A4", s.show_header)}
        ${chk("dpe_use_header_img", "استخدام صورة الترويسة الكاملة (بدلاً من النص)", s.use_header_img)}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0;">
          <label>ارتفاع الصورة (px):<input id="dpe_header_img_height" type="range" min="40" max="220" value="${s.header_img_height}" style="width:100%;" oninput="window.DaftarPrintEngine._liveUpdate()"/></label>
          <label>عرض الصورة (%):<input id="dpe_header_img_width" type="range" min="30" max="100" value="${s.header_img_width}" style="width:100%;" oninput="window.DaftarPrintEngine._liveUpdate()"/></label>
          <label>مكان الصورة:<select id="dpe_header_img_align" class="input" onchange="window.DaftarPrintEngine._liveUpdate()"><option value="center" ${s.header_img_align === 'center' ? 'selected' : ''}>في المنتصف</option><option value="right" ${s.header_img_align === 'right' ? 'selected' : ''}>يمين</option><option value="left" ${s.header_img_align === 'left' ? 'selected' : ''}>يسار</option></select></label>
          <label>طريقة العرض:<select id="dpe_header_img_fit" class="input" onchange="window.DaftarPrintEngine._liveUpdate()"><option value="contain" ${s.header_img_fit === 'contain' ? 'selected' : ''}>كامل بدون قص</option><option value="cover" ${s.header_img_fit === 'cover' ? 'selected' : ''}>ملء الإطار</option></select></label>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;">📷 رفع صورة ترويسة<input type="file" accept="image/*" style="display:none;" onchange="if(typeof window.handleDaftarBannerUpload==='function')window.handleDaftarBannerUpload('header',this);setTimeout(()=>window.DaftarPrintEngine.openStudio('header'),300)"/></label>
          <button type="button" class="btn btn-secondary btn-sm" onclick="if(typeof window.resetDaftarBanner==='function')window.resetDaftarBanner('header');window.DaftarPrintEngine.openStudio('header')">↺ الافتراضية</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
          ${chk("dpe_show_logo", "إظهار الشعار (الهيدر النصي)", s.show_logo)}
          ${chk("dpe_show_shop_name", "اسم المنشأة", s.show_shop_name)}
          ${chk("dpe_show_owner", "اسم المالك", s.show_owner)}
          ${chk("dpe_show_phone", "رقم الهاتف", s.show_phone)}
          ${chk("dpe_show_address", "العنوان", s.show_address)}
          ${chk("dpe_show_report_title", "عنوان التقرير وتاريخه", s.show_report_title)}
        </div>
      </div>
      <div style="display:${tab === 'footer' ? 'block' : 'none'};margin-bottom:10px;font-size:12px;">
        ${chk("dpe_show_footer", "إظهار الفوتر في تقارير A4", s.show_footer)}
        ${chk("dpe_use_footer_img", "استخدام صورة التذييل الكاملة", s.use_footer_img)}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0;">
          <label>ارتفاع التذييل (px):<input id="dpe_footer_img_height" type="range" min="30" max="160" value="${s.footer_img_height}" style="width:100%;" oninput="window.DaftarPrintEngine._liveUpdate()"/></label>
          <label>عرض التذييل (%):<input id="dpe_footer_img_width" type="range" min="30" max="100" value="${s.footer_img_width}" style="width:100%;" oninput="window.DaftarPrintEngine._liveUpdate()"/></label>
        </div>
        <label style="display:block;margin-bottom:6px;">نص الفوتر المخصص:<input id="dpe_custom_footer_text" class="input" value="${esc(s.custom_footer_text)}" onchange="window.DaftarPrintEngine._liveUpdate()"/></label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;">📷 رفع صورة تذييل<input type="file" accept="image/*" style="display:none;" onchange="if(typeof window.handleDaftarBannerUpload==='function')window.handleDaftarBannerUpload('footer',this);setTimeout(()=>window.DaftarPrintEngine.openStudio('footer'),300)"/></label>
          <button type="button" class="btn btn-secondary btn-sm" onclick="if(typeof window.resetDaftarBanner==='function')window.resetDaftarBanner('footer');window.DaftarPrintEngine.openStudio('footer')">↺ الافتراضية</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
          ${chk("dpe_show_page_numbers", "ترقيم الصفحات", s.show_page_numbers)}
          ${chk("dpe_show_print_datetime", "تاريخ ووقت الطباعة", s.show_print_datetime)}
          ${chk("dpe_show_printed_by", "اسم المستخدم", s.show_printed_by)}
          ${chk("dpe_show_signatures", "مساحة التوقيعات", s.show_signatures)}
        </div>
        <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #334155;">
          ${chk("dpe_use_watermark", "💧 تفعيل العلامة المائية في الخلفية", s.use_watermark)}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label>الشفافية (%):<input id="dpe_watermark_opacity" type="range" min="4" max="35" value="${s.watermark_opacity}" style="width:100%;" oninput="window.DaftarPrintEngine._liveUpdate()"/></label>
            <label>الحجم (%):<input id="dpe_watermark_size" type="range" min="20" max="90" value="${s.watermark_size}" style="width:100%;" oninput="window.DaftarPrintEngine._liveUpdate()"/></label>
          </div>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <button type="button" class="btn btn-primary btn-sm" onclick="window.DaftarPrintEngine._liveUpdate();toast('✅ تم حفظ إعدادات الطباعة الموحّدة لكل تقارير A4')">💾 حفظ وتطبيق على الكل</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="window.DaftarPrintEngine.printTest()">🖨️ طباعة تجريبية A4</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="window.DaftarPrintEngine.resetSettings();window.DaftarPrintEngine.openStudio('${tab}');toast('↺ تمت استعادة الإعدادات الافتراضية')">↺ إعادة الضبط</button>
      </div>
      <iframe id="dpePreviewFrame" title="معاينة A4" style="width:100%;height:340px;border:1.5px solid #cbd5e1;border-radius:10px;background:#fff;"></iframe>
    </div>`;
    modal.style.display = "block";
    _refreshPreview();
  }

  function _readModalPartial() {
    const g = (id) => document.getElementById(id);
    const partial = {};
    const mapVal = (id, key, isNum) => { const e = g(id); if (e) partial[key] = isNum ? Number(e.value) : e.value; };
    const mapChk = (id, key) => { const e = g(id); if (e) partial[key] = !!e.checked; };
    mapVal("dpe_orientation", "orientation");
    mapVal("dpe_font_family", "font_family");
    mapVal("dpe_font_size", "font_size", true);
    mapVal("dpe_border_width", "border_width", true);
    mapVal("dpe_margin_top", "margin_top", true);
    mapVal("dpe_margin_bottom", "margin_bottom", true);
    mapVal("dpe_margin_right", "margin_right", true);
    mapVal("dpe_margin_left", "margin_left", true);
    mapChk("dpe_prevent_row_split", "prevent_row_split");
    mapChk("dpe_keep_headings", "keep_headings");
    mapChk("dpe_show_header", "show_header");
    mapChk("dpe_use_header_img", "use_header_img");
    mapVal("dpe_header_img_height", "header_img_height", true);
    mapVal("dpe_header_img_width", "header_img_width", true);
    mapVal("dpe_header_img_align", "header_img_align");
    mapVal("dpe_header_img_fit", "header_img_fit");
    mapChk("dpe_show_logo", "show_logo");
    mapChk("dpe_show_shop_name", "show_shop_name");
    mapChk("dpe_show_owner", "show_owner");
    mapChk("dpe_show_phone", "show_phone");
    mapChk("dpe_show_address", "show_address");
    mapChk("dpe_show_report_title", "show_report_title");
    mapChk("dpe_show_footer", "show_footer");
    mapChk("dpe_use_footer_img", "use_footer_img");
    mapVal("dpe_footer_img_height", "footer_img_height", true);
    mapVal("dpe_footer_img_width", "footer_img_width", true);
    mapVal("dpe_custom_footer_text", "custom_footer_text");
    mapChk("dpe_show_page_numbers", "show_page_numbers");
    mapChk("dpe_show_print_datetime", "show_print_datetime");
    mapChk("dpe_show_printed_by", "show_printed_by");
    mapChk("dpe_show_signatures", "show_signatures");
    mapChk("dpe_use_watermark", "use_watermark");
    mapVal("dpe_watermark_opacity", "watermark_opacity", true);
    mapVal("dpe_watermark_size", "watermark_size", true);
    return partial;
  }

  function _refreshPreview() {
    const fr = document.getElementById("dpePreviewFrame");
    if (!fr) return;
    fr.srcdoc = buildA4Document({
      title: "معاينة محرك الطباعة الموحّد A4",
      subtitle: "ينطبق تلقائياً على جميع تقارير التطبيق",
      meta: [["رقم المرجع", "DPE-PREVIEW"], ["الاتجاه", getSettings().orientation === "landscape" ? "A4 أفقي" : "A4 عمودي"]],
      kpis: [["الأصناف", "33"], ["العملة", "ر.ي"]],
      bodyHtml: `<table><thead><tr><th>م</th><th>البيان</th><th>الوحدة</th><th>الكمية</th><th>السعر</th></tr></thead><tbody>
        <tr><td>1</td><td>بيت محمي 12*10 ارتفاع 3.8</td><td>عدد</td><td>1</td><td>1,750,000</td></tr>
        <tr><td>2</td><td>بيت محمي أردني كامل 42*9 م</td><td>بيت محمي</td><td>9</td><td>2,950,000</td></tr>
      </tbody></table>`,
      signatures: true,
    });
  }

  function printTest() {
    const html = buildA4Document({
      title: "تقرير طباعة تجريبية A4",
      subtitle: "Daftar Universal Print Engine",
      bodyHtml: `<table><thead><tr><th>م</th><th>الصنف</th><th>الوحدة</th><th>الكمية</th><th>السعر</th></tr></thead><tbody>
        <tr><td>1</td><td>بيت محمي 12*10 ارتفاع 3.8</td><td>عدد</td><td>1</td><td>1,750,000</td></tr>
        <tr><td>2</td><td>حاملة محاصيل قطر 26.7 ملم 6.80 م</td><td>قطعة</td><td>144</td><td>8,200</td></tr>
      </tbody></table>`,
      signatures: true,
    });
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
      window.DaftarNativeBridge.printHtml(html, "DPE_Test_A4");
      return;
    }
    const fr = document.getElementById("dpePreviewFrame");
    if (fr && fr.contentWindow) { fr.srcdoc = html; setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} }, 180); }
  }

  /* ---------------- 4. Global Print Hooks & API ---------------- */
  function installHooks() {
    // Resolve duplicate openPrintPaperModal conflict cleanly
    window.openPrintPaperModal = function () { openStudio("paper"); };
    window.wrapHtmlWithDaftarLetterhead = applyToRawHtml;

    if (typeof window.nativePrintElement === "function" && !window.nativePrintElement.__dpeWrapped) {
      const orig = window.nativePrintElement;
      const wrapped = function (elOrHtml, title, thermal) {
        try {
          if (!thermal) {
            const raw = typeof elOrHtml === "string" ? elOrHtml : (elOrHtml && elOrHtml.outerHTML ? elOrHtml.outerHTML : "");
            if (raw) return orig.call(this, applyToRawHtml(raw, title, false), title, false);
          }
        } catch (e) {}
        return orig.call(this, elOrHtml, title, thermal);
      };
      wrapped.__dpeWrapped = true;
      window.nativePrintElement = wrapped;
    }
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function" && !window.DaftarNativeBridge.printHtml.__dpeWrapped) {
      const orig = window.DaftarNativeBridge.printHtml.bind(window.DaftarNativeBridge);
      const wrapped = function (html, title) {
        try { return orig(applyToRawHtml(html, title, false), title); }
        catch (e) { return orig(html, title); }
      };
      wrapped.__dpeWrapped = true;
      window.DaftarNativeBridge.printHtml = wrapped;
    }
  }

  window.DaftarPrintEngine = {
    version: "2.12.0",
    getSettings,
    saveSettings,
    resetSettings,
    buildA4Document,
    applyToRawHtml,
    openStudio,
    printTest,
    installHooks,
    _liveUpdate: function () { saveSettings(_readModalPartial()); _refreshPreview(); },
  };

  installHooks();
  setTimeout(installHooks, 120);
  setTimeout(installHooks, 700);
  setTimeout(installHooks, 1800);
})();
