/* =========================================================================
 * دفتري (Daftar) v2.01-PRO — UI Pro Shell, Freeze-Free Multi-Window Dock,
 * Responsive Layout Engine & Unified A4 Report/Invoice Designer
 * FIX v2.01:
 * - Never leaves inline style="display:none" stuck on modals (uses .open class)
 * - Tracks multiple minimized Customer Statements & Invoices independently
 *   by record key so minimizing Customer A & opening Customer B never freezes
 *   or loses Customer A!
 * ========================================================================= */
(function () {
  "use strict";

  const STYLE_KEY = "daftar_report_style_v2";
  const FONT_KEY = "daftar_custom_font_v1";
  const HEADER_IMG_KEY = "daftar_report_header_img_v1";
  const FOOTER_IMG_KEY = "daftar_report_footer_img_v1";
  const WATERMARK_IMG_KEY = "daftar_report_wm_img_v1";
  const getDefHeader = () => window.__BITHRA_HEADER_B64__ || "./bithra-header.jpg";
  const getDefFooter = () => window.__BITHRA_FOOTER_B64__ || "./bithra-footer.jpg";
  const getDefWm = () => window.__BITHRA_LOGO_B64__ || "./bithra-logo.png";

  const DEFAULT_STYLE = {
    header_text: "مركز بذرة نجاح للإستشارات والخدمات الزراعية",
    footer_text: "صنعاء - شملان جوار مصنع مياه صنعاء  |  +967 771990741 - 716675320  |  info@seedofsuccess.com  |  www.seedofsuccess.com",
    primary: "#15471c",
    accent: "#7fb800",
    gold: "#91c01b",
    font_size: 11,
    font_family: "cairo",
  };

  function esc(s) {
    return typeof window.esc === "function"
      ? window.esc(s)
      : String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function toast(m) {
    if (typeof window.toast === "function") window.toast(m);
    else console.log("[UI-PRO]", m);
  }

  /* ---------------- 1. Global Report & Font Style Store ---------------- */
  window.getDaftarReportStyle = function () {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STYLE_KEY) || "{}") || {}; } catch (e) {}
    const ok = (c) => /^#[0-9a-fA-F]{6}$/.test(String(c || ""));
    const st = (window.STATE && window.STATE.settings) || {};
    const customFont = window.getDaftarCustomFont();
    const famMap = {
      system: "'Segoe UI', Tahoma, Arial, sans-serif",
      cairo: "'Cairo', 'Segoe UI', Tahoma, sans-serif",
      tajawal: "'Tajawal', 'Segoe UI', Tahoma, sans-serif",
      tahoma: "Tahoma, Arial, sans-serif",
      arial: "Arial, Helvetica, sans-serif",
      mono: "'Courier New', monospace",
      custom: customFont ? `'DaftarCustomFont', 'Segoe UI', Tahoma, sans-serif` : "'Segoe UI', Tahoma, Arial, sans-serif",
    };
    const fKey = saved.font_family || DEFAULT_STYLE.font_family;
    return {
      header_text: String(saved.header_text || st.shop_name || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية"),
      footer_text: String(saved.footer_text || st.invoice_footer || DEFAULT_STYLE.footer_text),
      primary: ok(saved.primary) ? saved.primary : DEFAULT_STYLE.primary,
      accent: ok(saved.accent) ? saved.accent : DEFAULT_STYLE.accent,
      gold: ok(saved.gold) ? saved.gold : DEFAULT_STYLE.gold,
      font_size: Math.min(18, Math.max(9, Number(saved.font_size || DEFAULT_STYLE.font_size))),
      font_family_key: fKey,
      font_family_css: famMap[fKey] || famMap.system,
      custom_font_name: customFont ? customFont.name : "",
      custom_font_css: customFont ? `@font-face { font-family: 'DaftarCustomFont'; src: url('${customFont.dataUrl}'); font-display: swap; }` : "",
      shop_name: st.shop_name || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية",
      address: st.address || "",
      phone: st.phone || st.owner_phone || "",
      logo: (st.shop_logo && !String(st.shop_logo).startsWith("./")) ? st.shop_logo : (window.__BITHRA_LOGO_B64__ || "./bithra-logo.png"),
      use_header_img: saved.use_header_img !== false,
      use_footer_img: saved.use_footer_img !== false,
      header_img: (function () { try { return localStorage.getItem(HEADER_IMG_KEY) || getDefHeader(); } catch (e) { return getDefHeader(); } })(),
      footer_img: (function () { try { return localStorage.getItem(FOOTER_IMG_KEY) || getDefFooter(); } catch (e) { return getDefFooter(); } })(),
      use_watermark: saved.use_watermark !== false,
      watermark_opacity: Math.min(40, Math.max(4, Number(saved.watermark_opacity || 10))) / 100,
      watermark_opacity_pct: Math.min(40, Math.max(4, Number(saved.watermark_opacity || 10))),
      watermark_size_pct: Math.min(90, Math.max(20, Number(saved.watermark_size || 60))),
      header_height: Math.min(220, Math.max(40, Number(saved.header_height || 110))),
      header_width_pct: Math.min(100, Math.max(30, Number(saved.header_width || 100))),
      header_align: ["right", "center", "left"].includes(saved.header_align) ? saved.header_align : "center",
      header_fit: saved.header_fit === "cover" ? "cover" : "contain",
      footer_height: Math.min(160, Math.max(30, Number(saved.footer_height || 70))),
      footer_width_pct: Math.min(100, Math.max(30, Number(saved.footer_width || 100))),
      footer_align: ["right", "center", "left"].includes(saved.footer_align) ? saved.footer_align : "center",
      watermark_img: (function () { try { return localStorage.getItem(WATERMARK_IMG_KEY) || getDefWm(); } catch (e) { return getDefWm(); } })(),
      has_custom_wm_img: (function () { try { return !!localStorage.getItem(WATERMARK_IMG_KEY); } catch (e) { return false; } })(),
      has_custom_header_img: (function () { try { return !!localStorage.getItem(HEADER_IMG_KEY); } catch (e) { return false; } })(),
      has_custom_footer_img: (function () { try { return !!localStorage.getItem(FOOTER_IMG_KEY); } catch (e) { return false; } })(),
    };
  };

  window.getDaftarCustomFont = function () {
    try {
      const raw = localStorage.getItem(FONT_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      return obj && obj.dataUrl ? obj : null;
    } catch (e) { return null; }
  };

  window.applyDaftarCustomFontToApp = function () {
    const cf = window.getDaftarCustomFont();
    let el = document.getElementById("daftarCustomFontStyle");
    if (!cf) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement("style");
      el.id = "daftarCustomFontStyle";
      document.head.appendChild(el);
    }
    el.textContent = `@font-face { font-family: 'DaftarCustomFont'; src: url('${cf.dataUrl}'); font-display: swap; }`;
  };

  window.saveDaftarReportStyleFromUI = function () {
    const payload = {
      header_text: (document.getElementById("repStyleHeader")?.value || "").trim(),
      footer_text: (document.getElementById("repStyleFooter")?.value || "").trim(),
      primary: document.getElementById("repStylePrimary")?.value || DEFAULT_STYLE.primary,
      accent: document.getElementById("repStyleAccent")?.value || DEFAULT_STYLE.accent,
      gold: document.getElementById("repStyleGold")?.value || DEFAULT_STYLE.gold,
      font_size: Number(document.getElementById("repStyleFontSize")?.value || 11),
      font_family: document.getElementById("repStyleFontFamily")?.value || "system",
      use_header_img: document.getElementById("repUseHeaderImg") ? !!document.getElementById("repUseHeaderImg").checked : true,
      use_footer_img: document.getElementById("repUseFooterImg") ? !!document.getElementById("repUseFooterImg").checked : true,
      use_watermark: document.getElementById("repUseWatermark") ? !!document.getElementById("repUseWatermark").checked : true,
      watermark_opacity: Number(document.getElementById("repWatermarkOpacity")?.value || 10),
      watermark_size: Number(document.getElementById("repWmSize")?.value || 60),
      header_height: Number(document.getElementById("repHeaderHeight")?.value || 110),
      header_width: Number(document.getElementById("repHeaderWidth")?.value || 100),
      header_align: document.getElementById("repHeaderAlign")?.value || "center",
      header_fit: document.getElementById("repHeaderFit")?.value || "contain",
      footer_height: Number(document.getElementById("repFooterHeight")?.value || 70),
      footer_width: Number(document.getElementById("repFooterWidth")?.value || 100),
      footer_align: document.getElementById("repFooterAlign")?.value || "center",
    };
    try {
      localStorage.setItem(STYLE_KEY, JSON.stringify(payload));
      localStorage.setItem("daftar_inv_theme_v1", JSON.stringify({ primary: payload.primary, accent: payload.accent }));
      localStorage.setItem("daftar_report_theme_v1", JSON.stringify({ primary: payload.primary, accent: payload.accent, gold: payload.gold }));
      toast("✅ تم حفظ تصميم التقارير والفواتير والخطوط");
    } catch (e) {
      toast("⚠️ تعذّر حفظ الإعدادات");
    }
  };

  window.handleDaftarFontUpload = function (inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    if (file.size > 1.8 * 1024 * 1024) {
      toast("⚠️ حجم ملف الخط كبير جداً (الحد الأقصى 1.8MB)");
      inputEl.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const dataUrl = String(reader.result || "");
        localStorage.setItem(FONT_KEY, JSON.stringify({ name: file.name, dataUrl }));
        window.applyDaftarCustomFontToApp();
        const sel = document.getElementById("repStyleFontFamily");
        if (sel) sel.value = "custom";
        const lbl = document.getElementById("repStyleFontLbl");
        if (lbl) lbl.textContent = `الخط المستورد: ${file.name}`;
        window.saveDaftarReportStyleFromUI();
        toast(`✅ تم استيراد الخط: ${file.name}`);
      } catch (e) {
        toast("⚠️ الذاكرة ممتلئة — اختر ملف خط أصغر");
      }
    };
    reader.readAsDataURL(file);
  };

  window.clearDaftarCustomFont = function () {
    localStorage.removeItem(FONT_KEY);
    window.applyDaftarCustomFontToApp();
    const sel = document.getElementById("repStyleFontFamily");
    if (sel && sel.value === "custom") sel.value = "system";
    const lbl = document.getElementById("repStyleFontLbl");
    if (lbl) lbl.textContent = "لا يوجد خط مستورد حالياً";
    window.saveDaftarReportStyleFromUI();
    toast("تم حذف الخط المخصص");
  };

  window.handleDaftarBannerUpload = function (kind, inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      toast("⚠️ حجم الصورة كبير جداً (الحد الأقصى 3MB)");
      inputEl.value = "";
      return;
    }
    const key = kind === "footer" ? FOOTER_IMG_KEY : (kind === "watermark" ? WATERMARK_IMG_KEY : HEADER_IMG_KEY);
    const reader = new FileReader();
    reader.onload = function () {
      const rawUrl = String(reader.result || "");
      const persist = (dataUrl) => {
        try {
          localStorage.setItem(key, dataUrl);
          const chk = document.getElementById(kind === "footer" ? "repUseFooterImg" : (kind === "watermark" ? "repUseWatermark" : "repUseHeaderImg"));
          if (chk) chk.checked = true;
          window.saveDaftarReportStyleFromUI();
          window.loadDaftarReportStyleUI();
          toast(kind === "footer" ? "✅ تم تحديث صورة التذييل بنجاح" : (kind === "watermark" ? "✅ تم تحديث العلامة المائية بنجاح" : "✅ تم تحديث صورة الترويسة بنجاح"));
          if (typeof window.refreshDaftarA4Preview === "function") window.refreshDaftarA4Preview();
        } catch (e) {
          toast("⚠️ الذاكرة ممتلئة — اختر صورة أصغر حجماً");
        }
      };
      if (rawUrl.length > 420000 && typeof Image === "function") {
        const img = new Image();
        img.onload = function () {
          try {
            const maxW = 1400;
            const scale = img.width > maxW ? (maxW / img.width) : 1;
            const c = document.createElement("canvas");
            c.width = Math.round(img.width * scale);
            c.height = Math.round(img.height * scale);
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0, c.width, c.height);
            persist(c.toDataURL("image/jpeg", 0.85));
          } catch (e) { persist(rawUrl); }
        };
        img.onerror = function () { persist(rawUrl); };
        img.src = rawUrl;
      } else {
        persist(rawUrl);
      }
      inputEl.value = "";
    };
    reader.readAsDataURL(file);
  };

  window.resetDaftarBanner = function (kind) {
    const key = kind === "footer" ? FOOTER_IMG_KEY : (kind === "watermark" ? WATERMARK_IMG_KEY : HEADER_IMG_KEY);
    try { localStorage.removeItem(key); } catch (e) {}
    const chk = document.getElementById(kind === "footer" ? "repUseFooterImg" : (kind === "watermark" ? "repUseWatermark" : "repUseHeaderImg"));
    if (chk) chk.checked = true;
    window.saveDaftarReportStyleFromUI();
    window.loadDaftarReportStyleUI();
    toast(kind === "footer" ? "↺ تمت استعادة صورة التذييل الافتراضية" : (kind === "watermark" ? "↺ تمت استعادة العلامة المائية الافتراضية" : "↺ تمت استعادة صورة الترويسة الافتراضية"));
    if (typeof window.refreshDaftarA4Preview === "function") window.refreshDaftarA4Preview();
  };


  window.refreshDaftarA4Preview = function () {
    const fr = document.getElementById("repA4LivePreview");
    if (!fr) return;
    const sampleHtml = window.buildDaftarA4Report({
      title: "معاينة نموذج التقرير الرسمي A4",
      subtitle: "مكتب بذرة نجاح للخدمات والإستشارات الزراعية",
      meta: [["رقم التقرير", "BN-PREVIEW-01"], ["التاريخ", new Date().toISOString().slice(0, 10)], ["الحالة", "نموذج معاينة"]],
      kpis: [["عدد الأصناف", "33"], ["العملة", "ر.ي"], ["العلامة المائية", window.getDaftarReportStyle().use_watermark ? "مفعّلة" : "معطّلة"]],
      bodyHtml: `<table><thead><tr><th>م</th><th>البيان</th><th>الوحدة</th><th>الكمية</th><th>سعر البيع</th></tr></thead><tbody>
        <tr><td>1</td><td>بيت محمي 12*10 ارتفاع 3.8</td><td>عدد</td><td>1</td><td>1,750,000</td></tr>
        <tr><td>2</td><td>قوس علوي قطر 60 ملم طول 3.10 م</td><td>قطعة</td><td>18</td><td>11,500</td></tr>
        <tr><td>3</td><td>بيت محمي أردني كامل 42*9 م</td><td>بيت محمي</td><td>9</td><td>2,950,000</td></tr>
      </tbody></table>`,
      signatures: true,
    });
    fr.srcdoc = sampleHtml;
  };

  window.printDaftarA4Preview = function () {
    const html = window.buildDaftarA4Report({
      title: "تقرير تجريبي — مكتب بذرة نجاح",
      subtitle: "معاينة طباعة A4",
      meta: [["التاريخ", new Date().toISOString().slice(0, 10)], ["نوع الورق", "A4 عمودي"]],
      bodyHtml: `<table><thead><tr><th>م</th><th>الصنف</th><th>الوحدة</th><th>الكمية</th><th>السعر</th></tr></thead><tbody>
        <tr><td>1</td><td>بيت محمي 12*10 ارتفاع 3.8</td><td>عدد</td><td>1</td><td>1,750,000</td></tr>
        <tr><td>2</td><td>حاملة محاصيل قطر 26.7 ملم 6.80 م</td><td>قطعة</td><td>144</td><td>8,200</td></tr>
      </tbody></table>`,
      signatures: true,
    });
    if (typeof window.nativePrintElement === "function" && window.nativePrintElement(html, "معاينة A4", false)) return;
    const fr = document.getElementById("repA4LivePreview");
    if (fr && fr.contentWindow) { fr.srcdoc = html; setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} }, 180); return; }
    window.print();
  };

  window.loadDaftarReportStyleUI = function () {
    const s = window.getDaftarReportStyle();
    const setV = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
    setV("repStyleHeader", s.header_text);
    setV("repStyleFooter", s.footer_text);
    setV("repStylePrimary", s.primary);
    setV("repStyleAccent", s.accent);
    setV("repStyleGold", s.gold);
    setV("repStyleFontSize", s.font_size);
    setV("repStyleFontFamily", s.font_family_key);
    const fsVal = document.getElementById("repStyleFontSizeVal");
    if (fsVal) fsVal.textContent = `${s.font_size}px`;
    const lbl = document.getElementById("repStyleFontLbl");
    if (lbl) lbl.textContent = s.custom_font_name ? `الخط المستورد: ${s.custom_font_name}` : "لا يوجد خط مستورد حالياً";
    const chH = document.getElementById("repUseHeaderImg"); if (chH) chH.checked = s.use_header_img;
    const chF = document.getElementById("repUseFooterImg"); if (chF) chF.checked = s.use_footer_img;
    const pH = document.getElementById("repHeaderImgPrev"); if (pH) pH.src = s.header_img;
    const pF = document.getElementById("repFooterImgPrev"); if (pF) pF.src = s.footer_img;
    const lH = document.getElementById("repHeaderImgLbl"); if (lH) lH.textContent = s.has_custom_header_img ? "صورة مخصصة من الهاتف" : "صورة الترويسة الرسمية الافتراضية";
    const lF = document.getElementById("repFooterImgLbl"); if (lF) lF.textContent = s.has_custom_footer_img ? "صورة مخصصة من الهاتف" : "صورة التذييل الرسمية الافتراضية";
    const chW = document.getElementById("repUseWatermark"); if (chW) chW.checked = s.use_watermark;
    const rngW = document.getElementById("repWatermarkOpacity"); if (rngW) rngW.value = s.watermark_opacity_pct;
    const vW = document.getElementById("repWmOpVal"); if (vW) vW.textContent = `${s.watermark_opacity_pct}%`;
    setV("repWmSize", s.watermark_size_pct);
    const vWS = document.getElementById("repWmSizeVal"); if (vWS) vWS.textContent = `${s.watermark_size_pct}%`;
    setV("repHeaderHeight", s.header_height);
    const vHH = document.getElementById("repHeaderHVal"); if (vHH) vHH.textContent = `${s.header_height}px`;
    setV("repHeaderWidth", s.header_width_pct);
    const vHW = document.getElementById("repHeaderWVal"); if (vHW) vHW.textContent = `${s.header_width_pct}%`;
    setV("repHeaderAlign", s.header_align);
    setV("repHeaderFit", s.header_fit);
    setV("repFooterHeight", s.footer_height);
    const vFH = document.getElementById("repFooterHVal"); if (vFH) vFH.textContent = `${s.footer_height}px`;
    setV("repFooterWidth", s.footer_width_pct);
    const vFW = document.getElementById("repFooterWVal"); if (vFW) vFW.textContent = `${s.footer_width_pct}%`;
    setV("repFooterAlign", s.footer_align);
    const pW = document.getElementById("repWmImgPrev"); if (pW) pW.src = s.watermark_img;
    const lW = document.getElementById("repWmImgLbl"); if (lW) lW.textContent = s.has_custom_wm_img ? "صورة مخصصة من الهاتف" : "العلامة المائية الرسمية الافتراضية";
    if (typeof window.refreshDaftarA4Preview === "function") window.refreshDaftarA4Preview();
  };

  /* ---------------- 2. Shared Employee-Profile-Style A4 Report Template ---------------- */
  window.buildDaftarA4Report = function (opts) {
    if (window.DaftarPrintEngine && typeof window.DaftarPrintEngine.buildA4Document === 'function') {
      return window.DaftarPrintEngine.buildA4Document(opts);
    }
    const o = opts || {};
    const s = window.getDaftarReportStyle();
    const isLand = !!o.landscape;
    const title = esc(o.title || "تقرير رسمي");
    const subtitle = esc(o.subtitle || "");
    const meta = Array.isArray(o.meta) ? o.meta : [];
    const kpis = Array.isArray(o.kpis) ? o.kpis : [];
    const signs = o.signatures !== false;

    return `<!--DAFTAR_LETTERHEAD_APPLIED--><!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title>
    <style>
      ${s.custom_font_css}
      @page { size: A4 ${isLand ? "landscape" : "portrait"}; margin: 7mm; }
      * { box-sizing: border-box; }
      body { font-family: ${s.font_family_css}; font-size: ${s.font_size}px; direction: rtl; color: #0f172a; margin: 0; padding: 0; background: #fff; line-height: 1.5; }
      .a4-page { position: relative; min-height: ${isLand ? "192mm" : "278mm"}; display: flex; flex-direction: column; border: 1.5px solid #cbd5e1; border-radius: 10px; overflow: hidden; background: #fff; }
      .a4-wm { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 62%; max-width: 420px; opacity: 0.08; pointer-events: none; z-index: 0; }
      .bn-head { position: relative; z-index: 1; display: grid; grid-template-columns: 1.35fr 0.9fr 1.25fr; align-items: center; gap: 10px; padding: 12px 16px 10px; border-bottom: 3px solid ${s.accent}; background: linear-gradient(125deg, #f3f9e8 0%, #ffffff 32%, #ffffff 68%, #f3f9e8 100%); }
      .bn-head::before { content: ""; position: absolute; top: 0; left: 0; width: 120px; height: 26px; background: linear-gradient(135deg, ${s.primary} 0%, ${s.accent} 100%); border-bottom-right-radius: 40px; opacity: 0.92; }
      .bn-right h1 { margin: 0; font-size: ${s.font_size + 5.5}px; font-weight: 900; color: ${s.primary}; line-height: 1.25; }
      .bn-right .bn-sub { font-size: ${Math.max(8.5, s.font_size - 1.5)}px; color: ${s.primary}; font-weight: 700; margin-top: 3px; }
      .bn-right .bn-en { font-size: ${Math.max(8, s.font_size - 2)}px; color: #334155; font-weight: 700; direction: ltr; text-align: right; margin-top: 2px; }
      .bn-right .bn-addr { font-size: ${Math.max(8.5, s.font_size - 1.5)}px; color: ${s.primary}; font-weight: 800; margin-top: 3px; }
      .bn-center { text-align: center; }
      .bn-center img { max-height: 76px; max-width: 150px; object-fit: contain; }
      .bn-left { text-align: left; }
      .bn-left .bn-slogan { font-size: ${s.font_size + 2}px; font-weight: 900; color: ${s.primary}; line-height: 1.3; }
      .bn-left .bn-slogan-en { font-size: ${Math.max(8, s.font_size - 2)}px; color: ${s.primary}; font-weight: 700; direction: ltr; margin-top: 3px; }
      .a4-content { position: relative; z-index: 1; flex: 1; padding: 12px 16px; }
      .a4-title-bar { text-align: center; margin: 4px 0 12px; }
      .a4-title-bar span { display: inline-block; background: ${s.primary}; color: #fff; padding: 6px 18px; border-radius: 999px; font-size: ${s.font_size + 2.5}px; font-weight: 900; border-bottom: 3px solid ${s.accent}; }
      .a4-title-sub { font-size: ${Math.max(9, s.font_size - 1)}px; color: #475569; font-weight: 700; margin-top: 4px; }
      .a4-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 6px; margin-bottom: 10px; }
      .a4-meta-item { background: #f8fafc; border: 1px solid #d9e6c7; border-right: 3px solid ${s.accent}; border-radius: 6px; padding: 5px 8px; }
      .a4-meta-item .k { font-size: ${Math.max(8.5, s.font_size - 2)}px; color: #475569; font-weight: 700; }
      .a4-meta-item .v { font-weight: 800; color: ${s.primary}; margin-top: 1px; }
      .a4-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 7px; margin-bottom: 10px; }
      .a4-kpi { background: #f4fae9; border: 1px solid #b9db7e; border-radius: 8px; padding: 7px 9px; text-align: center; }
      .a4-kpi .lbl { font-size: ${Math.max(8.5, s.font_size - 2)}px; color: #365314; font-weight: 700; }
      .a4-kpi .val { font-size: ${s.font_size + 3}px; font-weight: 900; color: ${s.primary}; margin-top: 2px; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: ${Math.max(9, s.font_size - 0.5)}px; background: rgba(255,255,255,0.92); }
      th { background: ${s.primary}; color: #fff; font-weight: 800; padding: 6px 5px; border: 1px solid ${s.primary}; text-align: right; }
      td { padding: 5px; border: 1px solid #cbd5e1; vertical-align: middle; }
      tr:nth-child(even) td { background: rgba(244,250,233,0.6); }
      .a4-signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 22px; padding-top: 10px; border-top: 1px dashed #94a3b8; text-align: center; font-weight: 800; color: ${s.primary}; }
      .a4-sign-line { margin-top: 26px; border-top: 1px solid #334155; padding-top: 3px; font-size: ${Math.max(8.5, s.font_size - 2)}px; color: #64748b; }
      .bn-foot { position: relative; z-index: 1; margin-top: auto; border-top: 3px solid ${s.accent}; background: linear-gradient(90deg, ${s.primary} 0%, #1c5b24 50%, ${s.primary} 100%); color: #fff; padding: 8px 14px; font-size: ${Math.max(8.5, s.font_size - 1.5)}px; font-weight: 700; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
      .bn-foot span { display: inline-flex; align-items: center; gap: 4px; direction: ltr; }
      .bn-foot span.rtl { direction: rtl; }
      @media print { .a4-page { border: none; border-radius: 0; } }
    </style></head><body>
      ${s.use_watermark ? `<img class="a4-wm" src="${s.watermark_img}" style="opacity:${s.watermark_opacity};width:${s.watermark_size_pct}%;max-width:520px;" alt="" onerror="this.style.display='none'" />` : ""}
      <div class="a4-page">
        ${s.use_header_img
          ? `<div class="bn-head-img" style="position:relative;z-index:1;width:100%;background:#fff;border-bottom:2px solid ${s.accent};text-align:${s.header_align};padding:2px 0;"><img src="${s.header_img}" alt="الترويسة" style="width:${s.header_width_pct}%;max-width:100%;height:${s.header_height}px;object-fit:${s.header_fit};display:inline-block;vertical-align:middle;" /></div>`
          : `        <div class="bn-head">
          <div class="bn-right">
            <h1>${esc(s.header_text || "مركز بذرة نجاح للإستشارات والخدمات الزراعية")}</h1>
            <div class="bn-sub">استشارات زراعية - توريد وتركيب البيوت المحمية والمعدات الزراعية</div>
            <div class="bn-en">Seed of Success Center for Consulting and Agricultural Services</div>
            <div class="bn-addr">📍 صنعاء شملان جوار مصنع مياه صنعاء</div>
          </div>
          <div class="bn-center">
            <img src="${s.logo}" alt="بذرة نجاح" onerror="this.src='./logo.jpg'" />
          </div>
          <div class="bn-left">
            <div class="bn-slogan">معاً .. نحو زراعة<br/>مستدامة ومزدهرة</div>
            <div class="bn-slogan-en">Together ... Towards<br/>Sustainable and Prosperous Agriculture</div>
          </div>
        </div>`}
        <div class="a4-content">
          <div class="a4-title-bar"><span>${title}</span>${subtitle ? `<div class="a4-title-sub">${subtitle}</div>` : ""}</div>
          ${meta.length ? `<div class="a4-meta">${meta.map(([k, v]) => `<div class="a4-meta-item"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`).join("")}</div>` : ""}
          ${kpis.length ? `<div class="a4-kpis">${kpis.map(([k, v, col]) => `<div class="a4-kpi"><div class="lbl">${esc(k)}</div><div class="val"${col ? ` style="color:${col}"` : ""}>${esc(v)}</div></div>`).join("")}</div>` : ""}
          <div class="a4-body">${o.bodyHtml || ""}</div>
          ${signs ? `<div class="a4-signs"><div>المعدّ / المسؤول<div class="a4-sign-line">الاسم والتوقيع</div></div><div>المحاسب / المراجع<div class="a4-sign-line">الاسم والتوقيع</div></div><div>المدير العام<div class="a4-sign-line">الاعتماد والختم</div></div></div>` : ""}
        </div>
        ${s.use_footer_img
          ? `<div class="bn-foot-img" style="position:relative;z-index:1;margin-top:auto;width:100%;background:#fff;text-align:${s.footer_align};padding:2px 0;"><img src="${s.footer_img}" alt="التذييل" style="width:${s.footer_width_pct}%;max-width:100%;height:${s.footer_height}px;object-fit:contain;display:inline-block;vertical-align:middle;" /></div>`
          : `        <div class="bn-foot">
          <span class="rtl">📍 صنعاء - شملان جوار مصنع مياه صنعاء</span>
          <span>📞 +967 771990741 - 716675320</span>
          <span>✉️ info@seedofsuccess.com</span>
          <span>🌐 www.seedofsuccess.com</span>
        </div>`}
      </div>
    </body></html>`;
  };

  /* ---------------- 2b. Seed of Success Sale Invoice Template (PDF Match) ---------------- */
  window.buildBithraInvoiceHtml = function (inv, items, party) {
    const s = window.getDaftarReportStyle();
    const list = Array.isArray(items) ? items : [];
    const total = Number((inv && inv.total) || 0);
    const invNo = esc((inv && (inv.invoice_no || inv.id)) || "0000001");
    const dt = esc((inv && inv.date) || new Date().toISOString().slice(0, 10));
    const pName = esc((party && party.name) || (inv && inv.party_name) || "عميل نقدي");
    const modeLabel = inv && inv.type === "purchase" ? "فاتورة شراء نقد / آجل"
      : (inv && inv.type === "sale_return" ? "مرتجع مبيعات"
      : (inv && inv.type === "purchase_return" ? "مرتجع مشتريات" : "فاتورة بيع نقد / آجل"));
    const rows = list.map((it) => {
      const q = Number(it.qty || 0);
      const up = Number(it.unit_price || 0);
      const lt = Number(it.line_total !== undefined ? it.line_total : (it.total !== undefined ? it.total : q * up));
      return `<tr>
        <td style="text-align:right;">${esc(it.product_name || it.name || "")}</td>
        <td style="text-align:center;">${q}</td>
        <td style="text-align:center;">${up.toLocaleString("en-US")}</td>
        <td style="text-align:center;font-weight:800;">${lt.toLocaleString("en-US")}</td>
      </tr>`;
    }).join("");
    const emptyRowsCount = Math.max(0, 12 - list.length);
    const fillers = Array.from({ length: emptyRowsCount }).map(() =>
      `<tr><td style="height:26px;">&nbsp;</td><td></td><td></td><td></td></tr>`
    ).join("");
    return `<!--DAFTAR_LETTERHEAD_APPLIED--><!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${modeLabel} #${invNo}</title>
    <style>
      @page { size: A4 portrait; margin: 9mm; }
      * { box-sizing: border-box; }
      body { font-family: ${s.font_family_css}; direction: rtl; color: #111827; margin: 0; padding: 10px; background: #fff; }
      .inv-head { border: 2px solid #1f2937; border-radius: 18px; padding: 10px 14px; display: grid; grid-template-columns: 1.2fr 0.8fr 1.2fr; align-items: center; gap: 8px; }
      .inv-head h2 { margin: 0; font-size: 18px; font-weight: 900; color: #15471c; text-align: center; line-height: 1.35; }
      .inv-head .addr { font-size: 13px; font-weight: 800; color: #111827; text-align: center; line-height: 1.5; }
      .inv-head img { max-height: 82px; margin: 0 auto; display: block; object-fit: contain; }
      .inv-pills { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin: 10px 0; }
      .pill { border: 1.8px solid #1f2937; border-radius: 12px; padding: 6px 10px; text-align: center; font-weight: 900; font-size: 13.5px; }
      .pill.no { color: #b91c1c; letter-spacing: 2px; direction: ltr; }
      .green-bar { background: #8dc63f; border: 1.5px solid #1f2937; border-radius: 10px; padding: 6px 14px; font-weight: 900; font-size: 14px; color: #111827; margin: 8px 0; display: flex; justify-content: space-between; }
      .tbl-wrap { position: relative; border: 1.8px solid #1f2937; border-radius: 16px; overflow: hidden; margin-top: 8px; }
      .tbl-wm { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 58%; opacity: 0.14; pointer-events: none; }
      table { width: 100%; border-collapse: collapse; position: relative; z-index: 1; }
      th { border: 1.5px solid #1f2937; padding: 7px 6px; font-size: 12.5px; font-weight: 900; background: #f9fafb; text-align: center; }
      td { border-left: 1.2px solid #374151; border-right: 1.2px solid #374151; border-bottom: 1px dotted #6b7280; padding: 5px 8px; font-size: 13px; }
      .terms { text-align: center; font-size: 12.5px; font-weight: 800; margin-top: 10px; }
      .signs { display: flex; justify-content: space-between; margin-top: 14px; font-weight: 900; font-size: 13px; padding: 0 12px; }
    </style></head><body>
      ${s.use_header_img
        ? `<div style="border:1.5px solid #1f2937;border-radius:14px;overflow:hidden;background:#fff;margin-bottom:6px;"><img src="${s.header_img}" alt="الترويسة" style="width:${s.header_width_pct}%;max-width:100%;height:${s.header_height}px;object-fit:${s.header_fit};display:block;margin:${s.header_align === 'center' ? '0 auto' : (s.header_align === 'right' ? '0 0 0 auto' : '0 auto 0 0')};" /></div>`
        : `      <div class="inv-head">
        <div><h2>مركز بذرة نجاح<br/>للاستشارات والمقاولات<br/>الزراعية</h2></div>
        <div><img src="./bithra-logo.png" alt="بذرة نجاح" onerror="this.src='./logo.jpg'" /></div>
        <div class="addr">العنوان: صنعاء شملان<br/>خلف مصنع مياه صنعاء<br/>جوار صالة بارتي<br/>تلفون: 771990741 - 716675320</div>
      </div>`}
      <div class="inv-pills">
        <div class="pill">التاريخ: ${dt}</div>
        <div class="pill">${modeLabel}</div>
        <div class="pill no">${invNo}</div>
      </div>
      <div class="green-bar"><span>المطلوب من الأخ / ${pName}</span><span>المحترم</span></div>
      <div class="tbl-wrap">
        ${s.use_watermark ? `<img class="tbl-wm" src="${s.watermark_img}" style="opacity:${Math.min(0.4, s.watermark_opacity + 0.04)};" alt="" onerror="this.style.display='none'" />` : ""}
        <table>
          <thead><tr>
            <th style="width:50%;">التفاصيل<br/>DESCRIPTION</th>
            <th style="width:12%;">العدد<br/>Qt</th>
            <th style="width:18%;">سعر الوحدة<br/>UNIT PRICE • RIAL ريال</th>
            <th style="width:20%;">القيمة الإجمالية<br/>TOTAL AMOUNT • RIAL ريال</th>
          </tr></thead>
          <tbody>${rows}${fillers}</tbody>
        </table>
      </div>
      <div class="green-bar"><span>الإجمالي / ${total.toLocaleString("en-US")} ر.ي</span><span>${inv && inv.paid_amount !== undefined ? `المدفوع: ${Number(inv.paid_amount || 0).toLocaleString("en-US")} | المتبقي: ${Number(inv.remaining || 0).toLocaleString("en-US")}` : ""}</span></div>
      <div class="terms">استلمت البضاعة سليمة البضاعة لا ترد ولا تستبدل بعد خروجها</div>
      <div class="signs"><span>توقيع المشتري / ..............................</span><span>توقيع البائع / ..............................</span></div>
      ${s.use_footer_img ? `<div style="margin-top:14px;"><img src="${s.footer_img}" alt="التذييل" style="width:${s.footer_width_pct}%;max-width:100%;height:${s.footer_height}px;object-fit:contain;display:block;margin:${s.footer_align === 'center' ? '0 auto' : (s.footer_align === 'right' ? '0 0 0 auto' : '0 auto 0 0')};" /></div>` : ""}
    </body></html>`;
  };

  /* ---------------- 3. Freeze-Free Multi-Record Window Dock ---------------- */
  // Stores data-only entries keyed uniquely by e.g. "stmt:12", "inv:sale:5", "modal:hrGenericModal"
  const _minItems = new Map();
  let _activeStmtPartyId = null;
  let _activeInvMeta = { type: "sale", partyId: null };

  function resetBodyAndBackdrops(exceptId) {
    document.body.style.overflow = "";
    document.body.classList.remove("modal-open");
    document.querySelectorAll(".modal-backdrop").forEach((el) => {
      // Clear any stuck inline display:none from older versions
      el.style.display = "";
      if (exceptId && el.id === exceptId) return;
    });
  }

  function ensureDock() {
    let dock = document.getElementById("daftarWinDock");
    if (!dock) {
      dock = document.createElement("div");
      dock.id = "daftarWinDock";
      dock.style.cssText = "position:fixed;bottom:64px;left:8px;right:8px;z-index:9990;display:none;flex-wrap:wrap;gap:6px;justify-content:center;pointer-events:none;";
      document.body.appendChild(dock);
    }
    return dock;
  }

  function renderDock() {
    const dock = ensureDock();
    if (!_minItems.size) { dock.style.display = "none"; dock.innerHTML = ""; return; }
    dock.style.display = "flex";
    dock.innerHTML = Array.from(_minItems.entries()).map(([key, info]) => {
      const safeKey = key.replace(/'/g, "\\'");
      return `
      <div style="pointer-events:auto;display:inline-flex;align-items:center;gap:6px;background:var(--primary,#0f766e);color:#fff;padding:6px 10px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,0.45);font-size:11.5px;font-weight:800;border:1px solid rgba(255,255,255,0.28);">
        <button type="button" onclick="window.daftarRestoreWin('${safeKey}')" style="background:none;border:0;color:#fff;font-weight:800;font-size:11.5px;cursor:pointer;padding:0 2px;max-width:155px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(info.icon || "🗖")} ${esc(info.title)}</button>
        <button type="button" onclick="window.daftarCloseMinimizedWin('${safeKey}')" style="background:rgba(0,0,0,0.28);border:0;color:#fff;border-radius:50%;width:18px;height:18px;line-height:18px;font-size:10px;cursor:pointer;padding:0;">✕</button>
      </div>`;
    }).join("");
  }

  function getStatementTitle(pid) {
    const party = (window.STATE && Array.isArray(window.STATE.parties) ? window.STATE.parties : []).find((p) => Number(p.id) === Number(pid));
    if (party && party.name) return `كشف: ${party.name}`;
    const bg = document.getElementById("statementModal");
    const tEl = bg ? bg.querySelector(".modal-title, #stmtTitle, h3") : null;
    const raw = (tEl ? tEl.textContent : "").trim();
    return raw ? raw.slice(0, 26) : `كشف عميل #${pid || ""}`;
  }

  window.daftarMinimizeWin = function (modalId) {
    const bg = document.getElementById(modalId);
    if (!bg) return;

    let key = `modal:${modalId}`;
    let entry = { kind: "modal", modalId, icon: "🗖", title: "نافذة" };

    if (modalId === "statementModal" && _activeStmtPartyId) {
      key = `stmt:${_activeStmtPartyId}`;
      entry = {
        kind: "statement",
        modalId,
        partyId: _activeStmtPartyId,
        icon: "📋",
        title: getStatementTitle(_activeStmtPartyId),
      };
    } else if (modalId === "invoiceModal") {
      const pid = _activeInvMeta.partyId || "new";
      const tp = _activeInvMeta.type || "sale";
      const lbl = tp === "purchase" ? "فاتورة شراء" : "فاتورة بيع";
      const party = (window.STATE && Array.isArray(window.STATE.parties) ? window.STATE.parties : []).find((p) => Number(p.id) === Number(pid));
      key = `inv:${tp}:${pid}`;
      entry = {
        kind: "invoice",
        modalId,
        invType: tp,
        partyId: _activeInvMeta.partyId || null,
        icon: "🧾",
        title: party && party.name ? `${lbl}: ${party.name}` : lbl,
      };
    } else {
      const tEl = bg.querySelector(".modal-title, h3");
      entry.title = (tEl ? tEl.textContent : "نافذة").trim().slice(0, 26);
    }

    _minItems.set(key, entry);
    // Use class removal ONLY (never inline display:none!)
    bg.classList.remove("open");
    bg.style.display = "";
    document.body.style.overflow = "";
    document.body.classList.remove("modal-open");
    renderDock();
    toast(`تم تصغير «${entry.title}» — اضغط عليه في الشريط السفلي لاستعادته`);
  };

  window.daftarRestoreWin = function (key) {
    const info = _minItems.get(key);
    if (!info) {
      // Fallback for legacy modalId key
      const bg = document.getElementById(key);
      if (bg) { bg.style.display = ""; bg.classList.add("open"); }
      return;
    }
    _minItems.delete(key);
    renderDock();
    resetBodyAndBackdrops();

    if (info.kind === "statement" && info.partyId && typeof window.openStatement === "function") {
      window.openStatement(info.partyId);
      return;
    }
    if (info.kind === "invoice" && typeof window.openInvoiceModal === "function") {
      window.openInvoiceModal(info.invType || "sale", info.partyId || null);
      return;
    }
    const bg = document.getElementById(info.modalId);
    if (bg) {
      bg.style.display = "";
      bg.classList.add("open");
    }
  };

  window.daftarCloseMinimizedWin = function (key) {
    _minItems.delete(key);
    renderDock();
  };

  window.daftarToggleMaxWin = function (modalId) {
    const bg = document.getElementById(modalId);
    if (!bg) return;
    const box = bg.querySelector(".modal");
    if (!box) return;
    box.classList.toggle("daftar-win-maximized");
  };

  function decorateModalHeader(modalId) {
    const bg = document.getElementById(modalId);
    if (!bg) return;
    const hdr = bg.querySelector(".modal-header");
    if (!hdr || hdr.dataset.winDecorated === "1") return;
    hdr.dataset.winDecorated = "1";
    const box = bg.querySelector(".modal");
    if (box) box.classList.add("daftar-win-maximized");

    const ctrl = document.createElement("div");
    ctrl.className = "daftar-win-ctrls";
    ctrl.innerHTML = `
      <button type="button" class="icon-btn daftar-wbtn" title="تصغير" onclick="window.daftarMinimizeWin('${modalId}')">─</button>
      <button type="button" class="icon-btn daftar-wbtn" title="تكبير / استعادة" onclick="window.daftarToggleMaxWin('${modalId}')">🗖</button>`;
    const existingClose = hdr.querySelector("button.icon-btn, button.modal-close, .close-btn");
    if (existingClose) {
      hdr.insertBefore(ctrl, existingClose);
    } else {
      hdr.appendChild(ctrl);
    }
  }

  /* ---------------- 4. Responsive CSS for ALL Screen Sizes ---------------- */
  function injectProCss() {
    if (document.getElementById("daftarProResponsiveCss")) return;
    const st = document.createElement("style");
    st.id = "daftarProResponsiveCss";
    st.textContent = `
      html, body { max-width: 100vw; overflow-x: hidden; }
      .main-area, .view, .card { min-width: 0; }
      .table-wrap { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
      .modal-backdrop { padding: 0; align-items: center !important; justify-content: center !important; }
      .modal.daftar-win-maximized {
        width: 100vw !important;
        max-width: 100vw !important;
        height: 100dvh !important;
        max-height: 100dvh !important;
        border-radius: 0 !important;
        margin: 0 !important;
        display: flex !important;
        flex-direction: column !important;
      }
      .modal.daftar-win-maximized .modal-header {
        position: sticky; top: 0; z-index: 10;
        flex-shrink: 0;
        padding-top: max(10px, env(safe-area-inset-top));
      }
      .modal.daftar-win-maximized .modal-body {
        flex: 1 1 auto !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch;
        padding-bottom: max(20px, env(safe-area-inset-bottom));
      }
      .daftar-win-ctrls { display: inline-flex; gap: 5px; margin-inline-end: 6px; margin-inline-start: auto; }
      .daftar-wbtn { min-width: 34px; min-height: 34px; font-size: 14px; font-weight: 900; padding: 0; }
      #hrGenericModal .modal-header, #invHubModal .modal-header, #kgHostModal .modal-header { gap: 6px; }
      #hrGenericModal .modal-title, #invHubModal .modal-title, #kgHostModal .modal-title { font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      @media (max-width: 480px) {
        .kpi-grid { grid-template-columns: repeat(2, 1fr) !important; gap: 8px !important; }
        .form-row-2 { grid-template-columns: 1fr !important; }
        .topbar h1 { font-size: 15px !important; }
        .btn-sm { min-height: 36px; }
      }
      @media (min-width: 768px) {
        .modal.daftar-win-maximized { width: 96vw !important; max-width: 1200px !important; height: 94dvh !important; max-height: 94dvh !important; border-radius: 14px !important; }
      }
      @media (min-width: 1100px) {
        .kpi-grid { grid-template-columns: repeat(4, 1fr) !important; }
      }
    `;
    document.head.appendChild(st);
  }

  function autoDecorateKnownModals() {
    ["hrGenericModal", "invHubModal", "kgHostModal", "invoiceModal", "gnInfoModal", "posModal", "txModal", "statementModal"].forEach(decorateModalHeader);
  }

  function wrapAppHooks() {
    // Wrap openModal so stuck inline display:none can NEVER block a modal from opening
    if (typeof window.openModal === "function" && !window.openModal.__proWrapped) {
      const origOpen = window.openModal;
      const wrappedOpen = function (id) {
        const bg = document.getElementById(id);
        if (bg) bg.style.display = "";
        const res = origOpen.apply(this, arguments);
        setTimeout(() => decorateModalHeader(id), 10);
        return res;
      };
      wrappedOpen.__proWrapped = true;
      window.openModal = wrappedOpen;
    }

    // Wrap closeModal to guarantee body scroll & inline styles are always clean
    if (typeof window.closeModal === "function" && !window.closeModal.__proWrapped) {
      const origClose = window.closeModal;
      const wrappedClose = function (id) {
        const bg = document.getElementById(id);
        if (bg) bg.style.display = "";
        document.body.style.overflow = "";
        document.body.classList.remove("modal-open");
        return origClose.apply(this, arguments);
      };
      wrappedClose.__proWrapped = true;
      window.closeModal = wrappedClose;
    }

    // Track active customer statement ID so multiple statements can coexist in the dock
    if (typeof window.openStatement === "function" && !window.openStatement.__proWrapped) {
      const origStmt = window.openStatement;
      const wrappedStmt = function (partyId) {
        _activeStmtPartyId = Number(partyId || 0) || partyId;
        const bg = document.getElementById("statementModal");
        if (bg) bg.style.display = "";
        return origStmt.apply(this, arguments);
      };
      wrappedStmt.__proWrapped = true;
      window.openStatement = wrappedStmt;
    }

    // Track active invoice meta so multiple invoices can coexist in the dock
    if (typeof window.openInvoiceModal === "function" && !window.openInvoiceModal.__proWrapped) {
      const origInv = window.openInvoiceModal;
      const wrappedInv = function (type, partyId) {
        _activeInvMeta = { type: type || "sale", partyId: partyId || null };
        const bg = document.getElementById("invoiceModal");
        if (bg) bg.style.display = "";
        return origInv.apply(this, arguments);
      };
      wrappedInv.__proWrapped = true;
      window.openInvoiceModal = wrappedInv;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    injectProCss();
    window.applyDaftarCustomFontToApp();
    wrapAppHooks();
    autoDecorateKnownModals();
    setTimeout(window.loadDaftarReportStyleUI, 300);
  });
  injectProCss();
  window.applyDaftarCustomFontToApp();
  wrapAppHooks();
  setTimeout(() => { wrapAppHooks(); autoDecorateKnownModals(); window.loadDaftarReportStyleUI(); }, 400);

  /* ---------------- 4. GLOBAL Print Letterhead Injector (ALL App Reports) ---------------- */
  window.wrapHtmlWithDaftarLetterhead = function (rawHtml, title, thermal) {
    if (window.DaftarPrintEngine && typeof window.DaftarPrintEngine.applyToRawHtml === 'function') return window.DaftarPrintEngine.applyToRawHtml(rawHtml, title, thermal);
    const html = String(rawHtml || "");
    if (!html) return html;
    if (thermal) return html;
    const tLow = String(title || "").toLowerCase();
    if (tLow.includes("barcode") || tLow.includes("باركود") || tLow.includes("thermal") || tLow.includes("حرار")) return html;
    if (html.includes("<!--DAFTAR_LETTERHEAD_APPLIED-->") || html.includes('class="bn-head-img"') || html.includes('class="a4-page"')) return html;
    // Skip very small thermal receipt snippets (explicit 58mm/80mm)
    if (/size\s*:\s*(58|80)mm/i.test(html)) return html;

    const s = window.getDaftarReportStyle();
    const headerBlock = s.use_header_img
      ? `<div class="bn-global-hdr" style="width:100%;background:#fff;border-bottom:2px solid ${s.accent};text-align:${s.header_align};padding:2px 0 4px;margin-bottom:8px;page-break-inside:avoid;"><img src="${s.header_img}" alt="الترويسة" style="width:${s.header_width_pct}%;max-width:100%;height:${s.header_height}px;object-fit:${s.header_fit};display:inline-block;vertical-align:middle;" /></div>`
      : `<div class="bn-global-hdr" style="width:100%;border-bottom:3px solid ${s.accent};padding:8px 10px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;"><strong style="color:${s.primary};font-size:17px;">${esc(s.header_text)}</strong><span style="font-size:11px;color:#475569;">${esc(s.address || "")}</span></div>`;
    const footerBlock = s.use_footer_img
      ? `<div class="bn-global-ftr" style="width:100%;background:#fff;text-align:${s.footer_align};padding:4px 0 0;margin-top:14px;border-top:2px solid ${s.accent};page-break-inside:avoid;"><img src="${s.footer_img}" alt="التذييل" style="width:${s.footer_width_pct}%;max-width:100%;height:${s.footer_height}px;object-fit:contain;display:inline-block;vertical-align:middle;" /></div>`
      : `<div class="bn-global-ftr" style="width:100%;border-top:2px solid ${s.accent};padding:6px 10px;margin-top:14px;text-align:center;font-size:10.5px;color:${s.primary};font-weight:700;">${esc(s.footer_text)}</div>`;
    const wmBlock = s.use_watermark
      ? `<img class="bn-global-wm" src="${s.watermark_img}" alt="" style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:${s.watermark_size_pct}%;max-width:520px;opacity:${s.watermark_opacity};pointer-events:none;z-index:0;" />`
      : "";

    const injectStyle = `<style id="daftarGlobalLetterheadStyle">
      ${s.custom_font_css}
      @page { margin: 7mm; }
      body { font-family: ${s.font_family_css}; }
      .bn-global-hdr, .bn-global-ftr { position: relative; z-index: 2; }
      table { position: relative; z-index: 1; }
    </style>`;

    let out = "<!--DAFTAR_LETTERHEAD_APPLIED-->" + html;
    if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, injectStyle + "</head>");
    } else {
      out = injectStyle + out;
    }
    if (/<body[^>]*>/i.test(out)) {
      out = out.replace(/(<body[^>]*>)/i, `$1
${wmBlock}
${headerBlock}
`);
    } else {
      out = wmBlock + headerBlock + out;
    }
    if (/<\/body>/i.test(out)) {
      out = out.replace(/<\/body>/i, `
${footerBlock}
</body>`);
    } else {
      out = out + footerBlock;
    }
    return out;
  };

  function installGlobalPrintHooks() { if (window.BithraPdfStudio) return;
    // 1. Wrap window.nativePrintElement
    if (typeof window.nativePrintElement === "function" && !window.nativePrintElement.__bnWrapped) {
      const origNative = window.nativePrintElement;
      const wrapped = function (elOrHtml, title, thermal) {
        try {
          if (!thermal) {
            const raw = typeof elOrHtml === "string" ? elOrHtml : (elOrHtml && elOrHtml.outerHTML ? elOrHtml.outerHTML : "");
            if (raw) {
              const enhanced = window.wrapHtmlWithDaftarLetterhead(raw, title, false);
              return origNative.call(this, enhanced, title, false);
            }
          }
        } catch (e) {}
        return origNative.call(this, elOrHtml, title, thermal);
      };
      wrapped.__bnWrapped = true;
      window.nativePrintElement = wrapped;
    }
    // 2. Wrap window.DaftarNativeBridge.printHtml (used directly by PnL, DayClose, Debts, Shift, NightAudit!)
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function" && !window.DaftarNativeBridge.printHtml.__bnWrapped) {
      const origPrint = window.DaftarNativeBridge.printHtml.bind(window.DaftarNativeBridge);
      const wrappedPrint = function (html, title) {
        try {
          const enhanced = window.wrapHtmlWithDaftarLetterhead(html, title, false);
          return origPrint(enhanced, title);
        } catch (e) {
          return origPrint(html, title);
        }
      };
      wrappedPrint.__bnWrapped = true;
      window.DaftarNativeBridge.printHtml = wrappedPrint;
    }
  }
  installGlobalPrintHooks();
  setTimeout(installGlobalPrintHooks, 150);
  setTimeout(installGlobalPrintHooks, 800);
  setTimeout(installGlobalPrintHooks, 2000);

})();
