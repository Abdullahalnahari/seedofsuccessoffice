/* =========================================================================
 * مركز بذرة نجاح — نظام المخازن والمشتريات والجرد والتقارير الرسمية A4
 * - Product Master (Name, Barcode/Code, Unit, Cost, Sale, Min Stock)
 * - Purchase / Supply Invoices (Auto-updates stock & ledger via /api/invoices)
 * - Item Movement Tracking (Imported, Sold/Issued, Remaining & Low-Stock Alerts)
 * - Periodic & Annual Stocktake (Book vs Actual, Shortage/Surplus Qty & Value)
 * - Professional PDF Reports with Logo, Custom Theme Colors & Signatures
 * ========================================================================= */
(function () {
  "use strict";

  function esc(s) {
    return typeof window.esc === "function"
      ? window.esc(s)
      : String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function fmt(n) {
    return typeof window.fmt === "function"
      ? window.fmt(n)
      : Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }
  function toast(m) {
    if (typeof window.toast === "function") window.toast(m);
    else console.log("[INV]", m);
  }
  function cur() {
    try { return (window.STATE && window.STATE.settings && window.STATE.settings.currency) || "ر.ي"; } catch (e) { return "ر.ي"; }
  }
  const DEFAULT_SECTIONS = ["المحميات الزراعية", "الدواجن"];
  function _canonSec(raw) {
    const t = String(raw || "").trim();
    if (!t || t === "عام") return "";
    if (t.includes("محمي")) return "المحميات الزراعية";
    if (t.includes("دواجن")) return "الدواجن";
    return t;
  }
  window.bithraGetSections = function (productsList) {
    let custom = [];
    try { custom = JSON.parse(localStorage.getItem("bithra_custom_sections") || "[]"); } catch (e) { custom = []; }
    if (!Array.isArray(custom)) custom = [];
    const out = [];
    const add = (s) => {
      const c = _canonSec(s);
      if (c && !out.includes(c)) out.push(c);
    };
    DEFAULT_SECTIONS.forEach(add);
    custom.forEach(add);
    const plist = Array.isArray(productsList) ? productsList : ((window.STATE && Array.isArray(window.STATE.products)) ? window.STATE.products : []);
    plist.forEach((p) => { if (p && p.category) add(p.category); });
    return out;
  };
  window.bithraAddSection = function (onDone) {
    const name = window.prompt("أدخل اسم القسم الجديد (مثال: مبيدات، بذور، أسمدة، معدات ري):");
    if (!name || !String(name).trim()) return;
    const clean = String(name).trim();
    let custom = [];
    try { custom = JSON.parse(localStorage.getItem("bithra_custom_sections") || "[]"); } catch (e) { custom = []; }
    if (!Array.isArray(custom)) custom = [];
    if (!custom.includes(clean) && !DEFAULT_SECTIONS.includes(clean)) {
      custom.push(clean);
      try { localStorage.setItem("bithra_custom_sections", JSON.stringify(custom)); } catch (e) {}
    }
    if (typeof window.toast === "function") window.toast("✅ تمت إضافة القسم: " + clean);
    try { if (typeof window.renderQtSectionButtons === "function") window.renderQtSectionButtons(); } catch (e) {}
    const catSel = document.getElementById("invEpCat");
    if (catSel && !Array.from(catSel.options).some((o) => o.value === clean)) {
      const opt = document.createElement("option");
      opt.value = clean; opt.textContent = "🏷️ قسم " + clean;
      catSel.appendChild(opt);
      catSel.value = clean;
    }
    if (typeof onDone === "function") onDone(clean);
    else if (document.getElementById("invHubModal")?.style?.display === "block" && typeof window.openInventoryHub === "function") {
      window.openInventoryHub("items");
    }
  };
  function _secIcon(sec) {
    if (sec.includes("محمي")) return "🌱";
    if (sec.includes("دواجن")) return "🐔";
    if (sec.includes("مبيد")) return "🧪";
    if (sec.includes("بذور") || sec.includes("بذر")) return "🌾";
    if (sec.includes("سمد") || sec.includes("سماد")) return "🧴";
    if (sec.includes("ري")) return "💧";
    return "🏷️";
  }
  window.bithraSecIcon = _secIcon;
  function _matchProductSec(p, sec) {
    if (!sec || sec === "all") return true;
    const target = _canonSec(sec);
    const rawCat = String((p && p.category) || "").trim();
    const cat = _canonSec(rawCat);
    if (!cat) return target === "المحميات الزراعية";
    if (cat === target) return true;
    if (target === "المحميات الزراعية" && !cat.includes("دواجن") && !window.bithraGetSections().slice(2).includes(cat)) return true;
    return false;
  }
  window.invLoadSectionToQuoteDraft = async function (sec) {
    try {
      const res = await api("/api/products");
      const all = (res && res.products) || [];
      const list = all.filter((p) => _matchProductSec(p, sec));
      if (!list.length) {
        if (typeof window.toast === "function") window.toast("⚠️ لا توجد أصناف في قسم: " + sec + " — أضف أصنافاً له أولاً من المخازن");
        return;
      }
      const curSel = document.getElementById("qtFxCur");
      const rateInp = document.getElementById("qtFxRate");
      const targetCur = (curSel && curSel.value) || "ر.ي";
      const rate = targetCur === "ر.ي" ? 1 : (Number((rateInp && rateInp.value) || 0) || 1);
      window.QT_DRAFT_ITEMS = list.map((p) => {
        const basePrice = Number(p.sale_price || 0);
        const convPrice = targetCur === "ر.ي" ? basePrice : Math.round((basePrice / rate) * 100) / 100;
        return {
          product_id: Number(p.id || 0),
          name: p.name || "صنف",
          unit: p.unit || "قطعة",
          qty: 1,
          unit_price: convPrice,
          _base_price: basePrice,
          total: convPrice,
          note: "",
        };
      });
      if (typeof window.__setQtDraftItems === "function") window.__setQtDraftItems(window.QT_DRAFT_ITEMS);
      window.__QT_ACTIVE_CUR__ = targetCur;
      const refEl = document.getElementById("qtRefNo");
      if (refEl && !refEl.value.trim()) refEl.value = "QT-" + todayIso().replace(/-/g, "").slice(2) + "-" + (sec === "all" ? "ALL" : "SEC");
      const nEl = document.getElementById("qtNotes");
      const curLbl = targetCur === "ر.ي" ? "الريال اليمني" : (targetCur === "ر.س" ? "الريال السعودي" : targetCur);
      if (nEl && !nEl.value.trim()) nEl.value = "عرض أسعار قسم " + (sec === "all" ? "الكل" : sec) + " • الأسعار بـ " + curLbl + ".";
      if (typeof window.renderQtDraft === "function") window.renderQtDraft();
      if (typeof window.toast === "function") window.toast("✅ تم تحميل " + list.length + " صنف في المسودة — عدّل العملة أو الأسعار ثم احفظ للمقارنة أو اطبع A4");
    } catch (e) {
      if (typeof window.toast === "function") window.toast("تعذر تحميل أصناف القسم");
    }
  };

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  async function invApi(path, opts) {
    const o = Object.assign({ method: "GET", headers: { "Content-Type": "application/json" } }, opts || {});
    if (o.body && typeof o.body === "object") o.body = JSON.stringify(o.body);
    const r = await window.fetch(path, o);
    const data = await r.json().catch(() => ({ ok: false, error: "استجابة غير صالحة" }));
    if (!r.ok && (!data || data.ok === false)) {
      throw new Error((data && data.error) || `HTTP ${r.status}`);
    }
    return data;
  }

  function getInvTheme() {
    if (typeof window.getDaftarReportStyle === "function") {
      const g = window.getDaftarReportStyle();
      return {
        primary: g.primary, accent: g.accent, gold: g.gold,
        shopName: g.header_text || g.shop_name,
        footerText: g.footer_text,
        fontSize: g.font_size,
        fontFamilyCss: g.font_family_css,
        customFontCss: g.custom_font_css || "",
        address: g.address, phone: g.phone, logo: g.logo,
      };
    }
    const st = (window.STATE && window.STATE.settings) || {};
    return {
      primary: "#0f2942", accent: "#0f766e", gold: "#d97706",
      shopName: st.shop_name || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية",
      footerText: st.invoice_footer || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية",
      fontSize: 11, fontFamilyCss: "'Segoe UI', Tahoma, Arial, sans-serif", customFontCss: "",
      address: st.address || "", phone: st.phone || st.owner_phone || "",
      logo: st.shop_logo || window.__DAFTAR_LOGO_DATA_URI__ || "./logo.jpg",
    };
  }

  function invReportCss(landscape) {
    const th = getInvTheme();
    return `
      @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 5mm; }
      * { box-sizing: border-box; }
      ${th.customFontCss}
      body { font-family: ${th.fontFamilyCss}; direction: rtl; color: #0f172a; margin: 0; padding: 14px; background: #fff; font-size: ${th.fontSize}px; }
      .inv-doc-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid ${th.accent}; padding-bottom: 10px; margin-bottom: 12px; background: linear-gradient(135deg, #f8fafc 0%, #f0fdfa 100%); padding: 12px; border-radius: 8px; }
      .inv-doc-brand { display: flex; align-items: center; gap: 10px; }
      .inv-doc-brand img { width: 54px; height: 54px; object-fit: cover; border-radius: 10px; border: 2px solid ${th.accent}; }
      .inv-doc-title { font-size: 17px; font-weight: 900; color: ${th.primary}; margin: 0 0 3px; }
      .inv-doc-sub { font-size: 11px; color: #475569; margin: 0; }
      .inv-doc-meta { text-align: left; font-size: 10.5px; color: #334155; line-height: 1.6; }
      .inv-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
      .inv-kpi { border: 1px solid #cbd5e1; border-right: 4px solid ${th.accent}; border-radius: 6px; padding: 7px 9px; background: #f8fafc; }
      .inv-kpi .lbl { font-size: 9.5px; color: #64748b; font-weight: 700; }
      .inv-kpi .val { font-size: 14px; font-weight: 900; color: ${th.primary}; margin-top: 2px; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10.5px; }
      th { background: ${th.primary}; color: #fff; font-weight: 800; padding: 6px 5px; border: 1px solid ${th.primary}; text-align: right; }
      td { padding: 5px; border: 1px solid #cbd5e1; vertical-align: middle; }
      tr:nth-child(even) td { background: #f8fafc; }
      .num { text-align: center; font-variant-numeric: tabular-nums; font-weight: 700; }
      .low-row td { background: #fef2f2 !important; color: #991b1b; }
      .short-val { color: #dc2626; font-weight: 900; }
      .surp-val { color: #16a34a; font-weight: 900; }
      .totals-row td { background: #e2e8f0 !important; font-weight: 900; border-top: 2px solid ${th.primary}; }
      .inv-signs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-top: 28px; padding-top: 12px; border-top: 1px dashed #94a3b8; text-align: center; }
      .inv-sign-box { font-size: 11px; font-weight: 800; color: ${th.primary}; }
      .inv-sign-line { margin-top: 32px; border-top: 1px solid #334155; padding-top: 4px; font-size: 9.5px; color: #64748b; font-weight: 600; }
      .inv-footer { margin-top: 16px; text-align: center; font-size: 9.5px; color: #64748b; }
      @media print { html, body { width: 100% !important; margin: 0 !important; padding: 0 !important; } table { width: 100% !important; } th, td { padding: 4px 3px; line-height: 1.25; } }
    `;
  }

  function previewInvPdf(html, title) {
    if (window.BithraPdfStudio && typeof window.BithraPdfStudio.openEditor === "function") {
      window.BithraPdfStudio.openEditor({
        subject: title || "تقرير المخازن",
        refNo: "INV-" + todayIso().replace(/-/g, ""),
        date: todayIso(),
        rawHtml: html,
        jobName: "SeedOfSuccess_" + (title || "Inventory").replace(/\s+/g, "_") + "_" + todayIso(),
        orientation: String(html || "").includes("A4 landscape") ? "landscape" : "portrait",
      });
      return;
    }
    const old = document.getElementById("invDocPreviewOv");
    if (old) old.remove();
    const ov = document.createElement("div");
    ov.id = "invDocPreviewOv";
    ov.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0f172a;display:flex;flex-direction:column;";
    const bar = document.createElement("div");
    bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:#1e293b;border-bottom:1px solid #334155;color:#fff;";
    bar.innerHTML = `<div style="font-weight:800;font-size:13px;">${esc(title || "تقرير المخازن")}</div><div style="display:flex;gap:6px;"><button type="button" id="invDocPrintBtn" class="btn btn-primary btn-sm">🖨️ طباعة / PDF</button><button type="button" id="invDocCloseBtn" class="btn btn-secondary btn-sm">رجوع</button></div>`;
    const frame = document.createElement("iframe");
    frame.style.cssText = "flex:1;width:100%;border:0;background:#fff;";
    ov.appendChild(bar); ov.appendChild(frame); document.body.appendChild(ov);
    const fdoc = frame.contentDocument || (frame.contentWindow && frame.contentWindow.document);
    if (fdoc) { fdoc.open(); fdoc.write(html); fdoc.close(); }
    bar.querySelector("#invDocCloseBtn").onclick = () => ov.remove();
    bar.querySelector("#invDocPrintBtn").onclick = () => {
      if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtmlNow === "function") {
        window.DaftarNativeBridge.printHtmlNow(html, title || "Inventory_Report");
      } else if (frame.contentWindow) { frame.contentWindow.print(); }
    };
  }

  function ensureInvHostModal() {
    let bg = document.getElementById("invHubModal");
    if (!bg) {
      bg = document.createElement("div");
      bg.id = "invHubModal";
      bg.className = "modal-backdrop";
      bg.onclick = function (e) { if (e.target === bg) closeInvModal(); };
      bg.innerHTML = `<div class="modal" style="max-width:900px;width:97%;max-height:92vh;overflow-y:auto;">
        <div class="modal-header">
          <h3 class="modal-title" id="invHubModalTitle">📦 مركز الأصناف والمخازن والمشتريات والجرد</h3>
          <button type="button" class="icon-btn" onclick="window.closeInventoryHub()">✕</button>
        </div>
        <div class="modal-body" id="invHubModalBody" style="padding:12px;"></div>
      </div>`;
      document.body.appendChild(bg);
    }
    return {
      bg,
      titleEl: document.getElementById("invHubModalTitle"),
      bodyEl: document.getElementById("invHubModalBody"),
    };
  }
  function openInvModal(title, html) {
    const { bg, titleEl, bodyEl } = ensureInvHostModal();
    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.innerHTML = html;
    if (typeof window.openModal === "function") window.openModal("invHubModal");
    else { bg.classList.add("open"); bg.style.display = "flex"; }
  }
  function closeInvModal() {
    const bg = document.getElementById("invHubModal");
    if (typeof window.closeModal === "function" && bg) window.closeModal("invHubModal");
    else if (bg) { bg.classList.remove("open"); bg.style.display = "none"; }
  }
  window.closeInventoryHub = closeInvModal;

  function buildTabs(active) {
    const tabs = [
      ["items", "📦 الأصناف"],
      ["purchases", "🛒 المشتريات والتوريد"],
      ["movements", "📊 حركة الصنف"],
      ["stocktake", "📋 الجرد الدوري والسنوي"],
      ["reports", "🖨️ تقارير PDF"],
    ];
    return `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border,#334155);">
      ${tabs.map(([k, lbl]) => `<button type="button" class="btn ${active === k ? "btn-primary" : "btn-secondary"} btn-sm" style="font-size:11.5px;padding:6px 10px;font-weight:800;" onclick="window.openInventoryHub('${k}')">${lbl}</button>`).join("")}
    </div>`;
  }

  let _invCache = { products: [], movements: [], summary: {}, stocktakes: [], invoices: [], parties: [] };
  let _purchaseDraft = [];

  async function refreshInvData() {
    const [prRes, mvRes, stRes, invRes, ptRes] = await Promise.all([
      invApi("/api/products").catch(() => ({ products: [] })),
      invApi("/api/inventory/movements").catch(() => ({ movements: [], summary: {} })),
      invApi("/api/inventory/stocktakes").catch(() => ({ stocktakes: [] })),
      invApi("/api/invoices").catch(() => ({ invoices: [] })),
      invApi("/api/parties").catch(() => ({ parties: [] })),
    ]);
    _invCache.products = prRes.products || [];
    _invCache.movements = mvRes.movements || [];
    _invCache.summary = mvRes.summary || {};
    _invCache.stocktakes = stRes.stocktakes || [];
    _invCache.invoices = (invRes.invoices || []).filter((i) => i.type === "purchase" && !i.deleted_at);
    _invCache.parties = ptRes.parties || [];
  }

  window.openInventoryHub = async function (tab) {
    const activeTab = tab || "items";
    await refreshInvData();
    const { products, movements, summary, stocktakes, invoices, parties } = _invCache;
    let body = "";

    /* -------- TAB 1: ITEMS MASTER -------- */
    if (activeTab === "items") {
      const lowCnt = products.filter((p) => Number(p.stock_qty || 0) <= Number(p.min_stock || 0)).length;
      const rows = products.map((p) => {
        const isLow = Number(p.stock_qty || 0) <= Number(p.min_stock || 0);
        return `<tr style="${isLow ? "background:rgba(239,68,68,0.08);" : ""}">
          <td><b>${esc(p.name)}</b>${p.barcode ? `<div class="text-muted" style="font-size:10px;">${esc(p.barcode)}</div>` : ""}</td>
          <td style="text-align:center;">${esc(p.unit || "حبة")}</td>
          <td style="text-align:center;">${fmt(p.cost_price || 0)}</td>
          <td style="text-align:center;">${fmt(p.sale_price || 0)}</td>
          <td style="text-align:center;font-weight:900;color:${isLow ? "#ef4444" : "#10b981"};">${fmt(p.stock_qty || 0)} ${isLow ? "⚠️" : ""}</td>
          <td style="text-align:center;">${fmt(p.min_stock || 0)}</td>
          <td style="text-align:center;white-space:nowrap;">
            <button type="button" class="btn btn-secondary btn-sm" style="padding:3px 7px;font-size:10px;" onclick="window.invEditProduct(${p.id})">✏️</button>
            <button type="button" class="btn btn-danger btn-sm" style="padding:3px 7px;font-size:10px;" onclick="window.invDeleteProduct(${p.id})">🗑️</button>
          </td>
        </tr>`;
      }).join("") || `<tr><td colspan="7" style="text-align:center;padding:18px;" class="text-muted">لا توجد أصناف بعد — أضف أول صنف من الزر أعلاه.</td></tr>`;

      body = `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;">
          <div class="stat-card" style="padding:8px;"><div class="text-muted" style="font-size:10px;">إجمالي الأصناف</div><div style="font-size:17px;font-weight:900;">${products.length}</div></div>
          <div class="stat-card" style="padding:8px;"><div class="text-muted" style="font-size:10px;">قريبة من النفاد ⚠️</div><div style="font-size:17px;font-weight:900;color:#ef4444;">${lowCnt}</div></div>
          <div class="stat-card" style="padding:8px;"><div class="text-muted" style="font-size:10px;">قيمة المخزون (شراء)</div><div style="font-size:15px;font-weight:900;color:#0ea5e9;">${fmt(summary.total_stock_cost || 0)} ${cur()}</div></div>
        </div>
        <div style="display:flex;gap:5px;margin-bottom:7px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="btn btn-primary btn-sm inv-sec-btn" data-sec="all" style="font-size:11px;padding:4px 9px;" onclick="window.invFilterSection('all', this)">الكل</button>
          ${window.bithraGetSections(products).map((s) => `<button type="button" class="btn btn-secondary btn-sm inv-sec-btn" data-sec="${esc(s)}" style="font-size:11px;padding:4px 9px;" onclick="window.invFilterSection('${esc(s).replace(/'/g, "\'")}', this)">${_secIcon(s)} قسم ${esc(s)}</button>`).join("")}
          <button type="button" class="btn btn-secondary btn-sm" style="font-size:11px;padding:4px 9px;border-style:dashed;" onclick="window.bithraAddSection()">➕ قسم جديد</button>
        </div>
        <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap;">
          <input type="text" id="invItemFilter" class="input" placeholder="ابحث بالاسم أو الكود/الباركود..." style="flex:1;min-width:140px;" oninput="window.invFilterItemsTable()" />
          <button type="button" class="btn btn-secondary btn-sm" style="font-weight:800;" onclick="window.invPrintPriceCatalogPdf(window._INV_ACTIVE_SEC || 'all')">📄 عرض أسعار PDF</button>
          <button type="button" class="btn btn-primary btn-sm" style="font-weight:800;" onclick="window.invEditProduct(0)">➕ صنف جديد</button>
        </div>
        <div class="table-wrap" style="max-height:52vh;overflow:auto;">
          <table id="invItemsTable">
            <thead><tr><th>الصنف / الباركود</th><th>الوحدة</th><th>سعر الشراء</th><th>سعر البيع</th><th>المتوفر</th><th>حد الطلب</th><th>إجراء</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    }

    /* -------- TAB 2: PURCHASE / SUPPLY INVOICES -------- */
    if (activeTab === "purchases") {
      if (!_purchaseDraft.length && products.length) {
        _purchaseDraft = [{ product_id: products[0].id, qty: 1, unit_price: Number(products[0].cost_price || 0) }];
      }
      const prodOpts = (selId) => products.map((p) => `<option value="${p.id}" data-cost="${Number(p.cost_price || 0)}" ${Number(p.id) === Number(selId) ? "selected" : ""}>${esc(p.name)} (${esc(p.unit || "حبة")})</option>`).join("");
      const supOpts = `<option value="">— مورد نقدي / عام —</option>` + parties.map((pt) => `<option value="${pt.id}">${esc(pt.name)}</option>`).join("");
      const draftRows = _purchaseDraft.map((row, idx) => `
        <div style="display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:5px;align-items:center;margin-bottom:5px;">
          <select class="input" style="font-size:11px;" onchange="window.invPurRowChange(${idx},'product_id',this.value)">${prodOpts(row.product_id)}</select>
          <input type="number" step="0.01" class="input" style="font-size:11px;text-align:center;" value="${row.qty}" placeholder="الكمية" oninput="window.invPurRowChange(${idx},'qty',this.value)" />
          <input type="number" step="0.01" class="input" style="font-size:11px;text-align:center;" value="${row.unit_price}" placeholder="سعر الشراء" oninput="window.invPurRowChange(${idx},'unit_price',this.value)" />
          <button type="button" class="btn btn-danger btn-sm" style="padding:5px 8px;" onclick="window.invPurRemoveRow(${idx})">✕</button>
        </div>`).join("");
      const draftTotal = round2(_purchaseDraft.reduce((s, r) => s + Number(r.qty || 0) * Number(r.unit_price || 0), 0));
      const invRows = invoices.slice(0, 20).map((inv) => `
        <tr>
          <td><b>#${inv.id}</b></td>
          <td>${esc(inv.date || "")}</td>
          <td>${esc(inv.party_name || "مورد نقدي")}</td>
          <td style="text-align:center;font-weight:800;">${fmt(inv.total || 0)} ${cur()}</td>
          <td style="text-align:center;">${fmt(inv.paid_amount || 0)}</td>
        </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;padding:14px;" class="text-muted">لا توجد فواتير مشتريات مسجلة بعد.</td></tr>`;

      body = `
        <div style="border:1px solid var(--border,#334155);border-radius:10px;padding:10px;margin-bottom:10px;background:var(--bg,#07111e);">
          <div style="font-weight:900;font-size:13px;margin-bottom:8px;">🛒 فاتورة شراء وتوريد للمخزن (تحديث الكميات تلقائياً)</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
            <label style="font-size:11px;">المورد<select id="invPurParty" class="input" style="font-size:11px;margin-top:3px;">${supOpts}</select></label>
            <label style="font-size:11px;">تاريخ التوريد<input type="date" id="invPurDate" class="input" value="${todayIso()}" style="font-size:11px;margin-top:3px;" /></label>
          </div>
          <div id="invPurRows">${draftRows || `<div class="text-muted" style="font-size:11px;margin-bottom:6px;">أضف أصنافاً أولاً من تبويب «الأصناف».</div>`}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-top:8px;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="window.invPurAddRow()">➕ إضافة صنف للفاتورة</button>
            <div style="font-weight:900;font-size:13px;">الإجمالي: <span id="invPurTotalLbl" style="color:#10b981;">${fmt(draftTotal)}</span> ${cur()}</div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;">
            <label style="font-size:11px;">المدفوع نقداً<input type="number" step="0.01" id="invPurPaid" class="input" value="${draftTotal}" style="font-size:11px;margin-top:3px;" /></label>
            <label style="font-size:11px;">ملاحظة / رقم مرجع<input type="text" id="invPurNote" class="input" placeholder="مثال: توريد مخزن رئيسي" style="font-size:11px;margin-top:3px;" /></label>
          </div>
          <button type="button" class="btn btn-primary" style="width:100%;margin-top:8px;min-height:40px;font-weight:800;" onclick="window.invSavePurchase()">✅ حفظ فاتورة الشراء وتحديث المخزن</button>
        </div>
        <div style="font-weight:800;font-size:12px;margin-bottom:6px;">أحدث فواتير المشتريات والتوريد</div>
        <div class="table-wrap" style="max-height:30vh;overflow:auto;">
          <table><thead><tr><th>رقم</th><th>التاريخ</th><th>المورد</th><th>الإجمالي</th><th>المدفوع</th></tr></thead><tbody>${invRows}</tbody></table>
        </div>`;
    }

    /* -------- TAB 3: MOVEMENTS & LOW-STOCK ALERTS -------- */
    if (activeTab === "movements") {
      const mvRows = movements.map((m) => `
        <tr style="${m.low_stock ? "background:rgba(239,68,68,0.08);" : ""}">
          <td><b>${esc(m.name)}</b>${m.barcode ? `<div class="text-muted" style="font-size:10px;">${esc(m.barcode)}</div>` : ""}</td>
          <td style="text-align:center;">${esc(m.unit)}</td>
          <td style="text-align:center;color:#0ea5e9;font-weight:800;">${fmt(m.total_in)}</td>
          <td style="text-align:center;color:#f59e0b;font-weight:800;">${fmt(m.total_out)}</td>
          <td style="text-align:center;font-weight:900;color:${m.low_stock ? "#ef4444" : "#10b981"};">${fmt(m.current_stock)} ${m.low_stock ? "⚠️" : ""}</td>
          <td style="text-align:center;">${fmt(m.min_stock)}</td>
          <td style="text-align:center;">${fmt(m.stock_value_cost)}</td>
        </tr>`).join("") || `<tr><td colspan="7" style="text-align:center;padding:16px;" class="text-muted">لا توجد حركات أصناف مسجلة بعد.</td></tr>`;

      body = `
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:8px;">
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">إجمالي الوارد</div><div style="font-size:15px;font-weight:900;color:#0ea5e9;">${fmt(summary.total_in_qty || 0)}</div></div>
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">المباع / المنصرف</div><div style="font-size:15px;font-weight:900;color:#f59e0b;">${fmt(summary.total_out_qty || 0)}</div></div>
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">المتبقي الحالي</div><div style="font-size:15px;font-weight:900;color:#10b981;">${fmt(summary.total_remaining_qty || 0)}</div></div>
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">نواقص المخزن</div><div style="font-size:15px;font-weight:900;color:#ef4444;">${summary.low_stock_count || 0}</div></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;flex-wrap:wrap;">
          <label style="font-size:11px;display:flex;align-items:center;gap:5px;cursor:pointer;">
            <input type="checkbox" id="invLowOnlyChk" onchange="window.invFilterMovements()" /> عرض الأصناف القريبة من النفاد فقط ⚠️
          </label>
          <button type="button" class="btn btn-primary btn-sm" onclick="window.printStockMovementReport()">🖨️ طباعة تقرير الحركة PDF</button>
        </div>
        <div class="table-wrap" style="max-height:50vh;overflow:auto;">
          <table id="invMovementsTable">
            <thead><tr><th>الصنف</th><th>الوحدة</th><th>الوارد</th><th>المباع/المنصرف</th><th>المتبقي</th><th>حد الطلب</th><th>القيمة</th></tr></thead>
            <tbody>${mvRows}</tbody>
          </table>
        </div>`;
    }

    /* -------- TAB 4: PERIODIC & ANNUAL STOCKTAKE -------- */
    if (activeTab === "stocktake") {
      const stRows = products.map((p) => `
        <tr>
          <td><b>${esc(p.name)}</b> <span class="text-muted" style="font-size:10px;">(${esc(p.unit || "حبة")})</span></td>
          <td style="text-align:center;font-weight:800;">${fmt(p.stock_qty || 0)}</td>
          <td style="text-align:center;">
            <input type="number" step="0.01" class="input" id="invStAct_${p.id}" value="${Number(p.stock_qty || 0)}" style="width:86px;text-align:center;font-weight:800;padding:4px;" oninput="window.invCalcStocktakeLive()" />
          </td>
          <td style="text-align:center;font-weight:800;" id="invStDiff_${p.id}">0</td>
          <td style="text-align:center;font-weight:800;" id="invStVal_${p.id}">0</td>
        </tr>`).join("") || `<tr><td colspan="5" style="text-align:center;padding:16px;" class="text-muted">لا توجد أصناف للجرد بعد.</td></tr>`;

      const histRows = stocktakes.slice(0, 10).map((s) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:7px;border:1px solid var(--border,#334155);border-radius:8px;margin-bottom:5px;font-size:11px;">
          <div>
            <b>${esc(s.period_label)}</b> <span class="badge ${s.audit_type === "annual" ? "badge-warning" : "badge-credit"}" style="font-size:9.5px;">${s.audit_type === "annual" ? "سنوي" : "دوري"}</span>
            <div class="text-muted" style="font-size:10px;">${esc(s.audit_date)} • الأصناف: ${s.items_count} • عجز: <b style="color:#ef4444;">${fmt(s.total_shortage_value)}</b> • فائض: <b style="color:#10b981;">${fmt(s.total_surplus_value)}</b></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" style="padding:4px 8px;font-size:10px;" onclick="window.printStocktakeReport(${s.id})">🖨️ PDF</button>
        </div>`).join("") || `<div class="text-muted" style="font-size:11px;text-align:center;padding:8px;">لا توجد محاضر جرد محفوظة بعد.</div>`;

      body = `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:8px;">
          <label style="font-size:11px;">نوع الجرد<select id="invStType" class="input" style="font-size:11px;margin-top:3px;"><option value="periodic">جرد دوري</option><option value="annual">جرد سنوي</option></select></label>
          <label style="font-size:11px;">اسم الفترة<input type="text" id="invStLabel" class="input" value="جرد ${todayIso()}" style="font-size:11px;margin-top:3px;" /></label>
          <label style="font-size:11px;">تاريخ الجرد<input type="date" id="invStDate" class="input" value="${todayIso()}" style="font-size:11px;margin-top:3px;" /></label>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;">
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">إجمالي العجز</div><div id="invStShortTot" style="font-size:14px;font-weight:900;color:#ef4444;">0 ${cur()}</div></div>
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">إجمالي الفائض</div><div id="invStSurpTot" style="font-size:14px;font-weight:900;color:#10b981;">0 ${cur()}</div></div>
          <div class="stat-card" style="padding:7px;"><div class="text-muted" style="font-size:10px;">صافي الفروقات</div><div id="invStNetTot" style="font-size:14px;font-weight:900;">0 ${cur()}</div></div>
        </div>
        <div class="table-wrap" style="max-height:38vh;overflow:auto;margin-bottom:8px;">
          <table><thead><tr><th>الصنف</th><th>الرصيد الدفتري</th><th>الكمية الفعلية</th><th>الفرق (كمية)</th><th>قيمة الفرق</th></tr></thead><tbody>${stRows}</tbody></table>
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:11.5px;margin-bottom:8px;cursor:pointer;">
          <input type="checkbox" id="invStApplyChk" checked /> اعتماد التسوية وتحديث الأرصدة الدفترية بالكمية الفعلية تلقائياً
        </label>
        <div style="display:flex;gap:6px;margin-bottom:12px;">
          <button type="button" class="btn btn-primary" style="flex:1;min-height:40px;font-weight:800;" onclick="window.invSaveStocktake()">💾 حفظ محضر الجرد</button>
          <button type="button" class="btn btn-secondary" style="font-weight:800;" onclick="window.printStocktakeReport(0)">🖨️ معاينة PDF</button>
        </div>
        <div style="font-weight:800;font-size:12px;margin-bottom:6px;">أرشيف محاضر الجرد السابقة</div>
        <div>${histRows}</div>`;
    }

    /* -------- TAB 5: PDF REPORTS & THEME -------- */
    if (activeTab === "reports") {
      const th = getInvTheme();
      body = `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:12px;">
          <button type="button" class="btn btn-primary" style="min-height:64px;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;font-weight:800;" onclick="window.printStockAvailabilityReport()">
            <span style="font-size:18px;">📦</span>
            <span style="font-size:11.5px;">كشف المخازن والتوفر</span>
          </button>
          <button type="button" class="btn btn-primary" style="min-height:64px;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;font-weight:800;" onclick="window.printStockMovementReport()">
            <span style="font-size:18px;">📊</span>
            <span style="font-size:11.5px;">الكمية والمباع والمتبقي</span>
          </button>
          <button type="button" class="btn btn-primary" style="min-height:64px;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;font-weight:800;" onclick="window.printStocktakeReport(${stocktakes.length ? stocktakes[0].id : 0})">
            <span style="font-size:18px;">📋</span>
            <span style="font-size:11.5px;">الحصر والجرد السنوي</span>
          </button>
        </div>
        <div style="border:1px solid var(--border,#334155);border-radius:10px;padding:10px;">
          <div style="font-weight:800;font-size:12px;margin-bottom:8px;">🎨 تخصيص ألوان تقارير PDF</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <label style="font-size:11px;">اللون الرئيسي للعناوين<input type="color" id="invThemePrimary" value="${th.primary}" style="width:100%;height:34px;border:none;background:none;cursor:pointer;" /></label>
            <label style="font-size:11px;">اللون الثانوي (Accent)<input type="color" id="invThemeAccent" value="${th.accent}" style="width:100%;height:34px;border:none;background:none;cursor:pointer;" /></label>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" style="margin-top:8px;width:100%;font-weight:800;" onclick="window.invSaveTheme()">💾 حفظ ألوان التقارير</button>
        </div>`;
    }

    openInvModal("📦 مركز الأصناف والمخازن والمشتريات والجرد", buildTabs(activeTab) + body);
  };

  window.invSaveTheme = function () {
    const primary = document.getElementById("invThemePrimary")?.value || "#0f2942";
    const accent = document.getElementById("invThemeAccent")?.value || "#0f766e";
    try { localStorage.setItem("daftar_inv_theme_v1", JSON.stringify({ primary, accent })); } catch (e) {}
    toast("✅ تم حفظ ألوان تقارير المخازن");
  };

  window.invFilterItemsTable = function () {
    const q = (document.getElementById("invItemFilter")?.value || "").trim().toLowerCase();
    document.querySelectorAll("#invItemsTable tbody tr").forEach((tr) => {
      tr.style.display = !q || tr.textContent.toLowerCase().includes(q) ? "" : "none";
    });
  };

  window.invFilterMovements = function () {
    const onlyLow = !!document.getElementById("invLowOnlyChk")?.checked;
    document.querySelectorAll("#invMovementsTable tbody tr").forEach((tr) => {
      const isLow = tr.textContent.includes("⚠️");
      tr.style.display = !onlyLow || isLow ? "" : "none";
    });
  };

  window.invEditProduct = function (pid) {
    const pr = pid ? _invCache.products.find((p) => Number(p.id) === Number(pid)) : null;
    const html = `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <label style="font-size:11.5px;">اسم الصنف *<input id="invEpName" class="input" value="${esc(pr ? pr.name : "")}" placeholder="مثال: بيت محمي أو قوس جانبي" /></label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <label style="font-size:11.5px;">الكود / الباركود<input id="invEpBarcode" class="input" value="${esc(pr ? (pr.barcode || "") : "")}" placeholder="6281..." /></label>
          <label style="font-size:11.5px;">الوحدة (اختر أو اكتب وحدة جديدة)<input id="invEpUnit" type="text" list="bithraUnitsList" class="input" value="${esc(pr ? (pr.unit || "قطعة") : "قطعة")}" placeholder="مثال: قطعة، بيت محمي، كيلو جرام..." onchange="if(window.bithraSaveCustomUnit)window.bithraSaveCustomUnit(this.value)" /></label>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <label style="font-size:11.5px;">سعر الشراء<input id="invEpCost" type="number" step="0.01" class="input" value="${pr ? Number(pr.cost_price || 0) : 0}" /></label>
          <label style="font-size:11.5px;">سعر البيع<input id="invEpSale" type="number" step="0.01" class="input" value="${pr ? Number(pr.sale_price || 0) : 0}" /></label>
        </div>
        <div style="display:flex;gap:6px;align-items:flex-end;">
          <label style="font-size:11.5px;flex:1;">القسم<select id="invEpCat" class="input">
            ${window.bithraGetSections().map((s) => {
              const curCat = pr ? String(pr.category || "المحميات الزراعية").trim() : (window._INV_ACTIVE_SEC && window._INV_ACTIVE_SEC !== "all" ? window._INV_ACTIVE_SEC : "المحميات الزراعية");
              return `<option value="${esc(s)}" ${curCat === s ? "selected" : ""}>${_secIcon(s)} قسم ${esc(s)}</option>`;
            }).join("")}
          </select></label>
          <button type="button" class="btn btn-secondary btn-sm" style="height:38px;white-space:nowrap;" onclick="window.bithraAddSection()">➕ قسم جديد</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <label style="font-size:11.5px;">الكمية الحالية<input id="invEpStock" type="number" step="0.01" class="input" value="${pr ? Number(pr.stock_qty || 0) : 0}" /></label>
          <label style="font-size:11.5px;">الحد الأدنى للطلب<input id="invEpMin" type="number" step="0.01" class="input" value="${pr ? Number(pr.min_stock || 0) : 5}" /></label>
        </div>
        <div style="display:flex;gap:6px;margin-top:6px;">
          <button type="button" class="btn btn-primary" style="flex:1;min-height:40px;font-weight:800;" onclick="window.invSaveProduct(${pr ? pr.id : 0})">💾 حفظ الصنف</button>
          <button type="button" class="btn btn-secondary" onclick="window.openInventoryHub('items')">رجوع</button>
        </div>
      </div>`;
    openInvModal(pr ? "✏️ تعديل بيانات صنف" : "➕ تعريف صنف جديد", html);
  };

  window.invSaveProduct = async function (pid) {
    const payload = {
      name: (document.getElementById("invEpName")?.value || "").trim(),
      barcode: (document.getElementById("invEpBarcode")?.value || "").trim(),
      unit: (document.getElementById("invEpUnit")?.value || "قطعة").trim(),
      category: (document.getElementById("invEpCat")?.value || "المحميات الزراعية").trim(),
      cost_price: Number(document.getElementById("invEpCost")?.value || 0),
      sale_price: Number(document.getElementById("invEpSale")?.value || 0),
      stock_qty: Number(document.getElementById("invEpStock")?.value || 0),
      min_stock: Number(document.getElementById("invEpMin")?.value || 0),
    };
    if (!payload.name) return toast("⚠️ اسم الصنف مطلوب");
    try {
      if (pid) await invApi(`/api/products/${pid}`, { method: "PUT", body: payload });
      else await invApi("/api/products", { method: "POST", body: payload });
      toast("✅ تم حفظ الصنف بنجاح");
      try { if (typeof window.loadProducts === "function") window.loadProducts(); } catch (e) {}
      await window.openInventoryHub("items");
    } catch (e) { toast(e.message); }
  };

  window.invDeleteProduct = async function (pid) {
    const ok = typeof window.daftarConfirm === "function"
      ? await window.daftarConfirm("هل أنت متأكد من حذف هذا الصنف؟", { danger: true })
      : confirm("هل أنت متأكد من حذف هذا الصنف؟");
    if (!ok) return;
    try {
      await invApi(`/api/products/${pid}`, { method: "DELETE" });
      toast("🗑️ تم حذف الصنف");
      try { if (typeof window.loadProducts === "function") window.loadProducts(); } catch (e) {}
      await window.openInventoryHub("items");
    } catch (e) { toast(e.message); }
  };

  window.invPurRowChange = function (idx, field, val) {
    if (!_purchaseDraft[idx]) return;
    if (field === "product_id") {
      _purchaseDraft[idx].product_id = Number(val);
      const pr = _invCache.products.find((p) => Number(p.id) === Number(val));
      if (pr) _purchaseDraft[idx].unit_price = Number(pr.cost_price || 0);
      window.openInventoryHub("purchases");
      return;
    }
    _purchaseDraft[idx][field] = Number(val || 0);
    const tot = round2(_purchaseDraft.reduce((s, r) => s + Number(r.qty || 0) * Number(r.unit_price || 0), 0));
    const lbl = document.getElementById("invPurTotalLbl");
    const paid = document.getElementById("invPurPaid");
    if (lbl) lbl.textContent = fmt(tot);
    if (paid) paid.value = tot;
  };
  window.invPurAddRow = function () {
    const p0 = _invCache.products[0];
    if (!p0) return toast("⚠️ أضف أصنافاً أولاً");
    _purchaseDraft.push({ product_id: p0.id, qty: 1, unit_price: Number(p0.cost_price || 0) });
    window.openInventoryHub("purchases");
  };
  window.invPurRemoveRow = function (idx) {
    _purchaseDraft.splice(idx, 1);
    window.openInventoryHub("purchases");
  };
  window.invSavePurchase = async function () {
    const valid = _purchaseDraft.filter((r) => Number(r.product_id) > 0 && Number(r.qty) > 0);
    if (!valid.length) return toast("⚠️ أضف صنفاً واحداً على الأقل بكمية صالحة");
    const items = valid.map((r) => {
      const pr = _invCache.products.find((p) => Number(p.id) === Number(r.product_id));
      return { product_id: Number(r.product_id), product_name: pr ? pr.name : "صنف", qty: Number(r.qty), unit_price: Number(r.unit_price || 0) };
    });
    const subtotal = round2(items.reduce((s, it) => s + it.qty * it.unit_price, 0));
    const partyId = Number(document.getElementById("invPurParty")?.value || 0) || null;
    const paid = Number(document.getElementById("invPurPaid")?.value || 0);
    const date = document.getElementById("invPurDate")?.value || todayIso();
    const notes = (document.getElementById("invPurNote")?.value || "").trim();
    try {
      await invApi("/api/invoices", {
        method: "POST",
        body: { type: "purchase", party_id: partyId, date, paid_amount: paid, discount: 0, total: subtotal, notes, items },
      });
      _purchaseDraft = [];
      toast("✅ تم حفظ فاتورة الشراء وتحديث كميات المخزن تلقائياً");
      try { if (typeof window.loadProducts === "function") window.loadProducts(); } catch (e) {}
      await window.openInventoryHub("purchases");
    } catch (e) { toast(e.message); }
  };

  window.invCalcStocktakeLive = function () {
    let shortTot = 0, surpTot = 0;
    _invCache.products.forEach((p) => {
      const inp = document.getElementById("invStAct_" + p.id);
      const dEl = document.getElementById("invStDiff_" + p.id);
      const vEl = document.getElementById("invStVal_" + p.id);
      if (!inp || !dEl || !vEl) return;
      const book = Number(p.stock_qty || 0);
      const act = Number(inp.value || 0);
      const diff = round2(act - book);
      const val = round2(diff * Number(p.cost_price || 0));
      dEl.textContent = (diff > 0 ? "+" : "") + fmt(diff);
      dEl.style.color = diff > 0 ? "#10b981" : (diff < 0 ? "#ef4444" : "#94a3b8");
      vEl.textContent = (val > 0 ? "+" : "") + fmt(val);
      vEl.style.color = dEl.style.color;
      if (val < 0) shortTot += Math.abs(val);
      if (val > 0) surpTot += val;
    });
    const sEl = document.getElementById("invStShortTot");
    const uEl = document.getElementById("invStSurpTot");
    const nEl = document.getElementById("invStNetTot");
    if (sEl) sEl.textContent = `${fmt(shortTot)} ${cur()}`;
    if (uEl) uEl.textContent = `${fmt(surpTot)} ${cur()}`;
    if (nEl) {
      const net = round2(surpTot - shortTot);
      nEl.textContent = `${net > 0 ? "+" : ""}${fmt(net)} ${cur()}`;
      nEl.style.color = net > 0 ? "#10b981" : (net < 0 ? "#ef4444" : "");
    }
  };

  window.invSaveStocktake = async function () {
    const items = _invCache.products.map((p) => {
      const act = Number(document.getElementById("invStAct_" + p.id)?.value ?? p.stock_qty ?? 0);
      return { product_id: p.id, name: p.name, barcode: p.barcode || "", unit: p.unit || "حبة", book_qty: Number(p.stock_qty || 0), actual_qty: act, unit_cost: Number(p.cost_price || 0) };
    });
    if (!items.length) return toast("⚠️ لا توجد أصناف للجرد");
    const apply = !!document.getElementById("invStApplyChk")?.checked;
    try {
      const res = await invApi("/api/inventory/stocktakes", {
        method: "POST",
        body: {
          audit_type: document.getElementById("invStType")?.value || "periodic",
          period_label: (document.getElementById("invStLabel")?.value || "").trim(),
          audit_date: document.getElementById("invStDate")?.value || todayIso(),
          apply_adjustments: apply,
          items,
        },
      });
      toast(`✅ تم حفظ محضر الجرد${apply ? " وتحديث الأرصدة" : ""}`);
      await window.openInventoryHub("stocktake");
      if (res && res.id) window.printStocktakeReport(res.id);
    } catch (e) { toast(e.message); }
  };

  function invKpiBarHtml(items) {
    const cells = items.map((it) => `
      <td style="width:${(100 / items.length).toFixed(2)}%;background:${it.bg || "#f0fdf4"};border:1px solid #bbf7d0;border-top:3px solid ${it.accent || "#0d5c2f"};padding:6px 6px;text-align:center;vertical-align:middle;">
        <div style="font-size:9px;color:#475569;font-weight:700;margin-bottom:2px;">${esc(it.label)}</div>
        <div style="font-size:12.5px;font-weight:900;color:${it.color || "#0d5c2f"};white-space:nowrap;">${it.value}</div>
      </td>`).join("");
    return `<table style="width:100%;border-collapse:separate;border-spacing:5px 0;margin:0 0 8px;table-layout:fixed;"><tbody><tr>${cells}</tr></tbody></table>`;
  }

  function invSignaturesHtml() {
    return `<table style="width:100%;border-collapse:separate;border-spacing:10px 0;margin-top:20px;table-layout:fixed;break-inside:avoid;page-break-inside:avoid;">
      <tbody><tr>
        <td style="width:33.33%;border:1px dashed #86efac;border-radius:6px;padding:8px;text-align:center;vertical-align:top;">
          <div style="font-size:11px;font-weight:800;color:#0d5c2f;">أمين المخزن</div>
          <div style="margin:28px auto 0;border-top:1.2px solid #0d5c2f;width:78%;padding-top:3px;font-size:9.5px;color:#475569;">الاسم والتوقيع</div>
        </td>
        <td style="width:33.33%;border:1px dashed #86efac;border-radius:6px;padding:8px;text-align:center;vertical-align:top;">
          <div style="font-size:11px;font-weight:800;color:#0d5c2f;">مدير الحسابات</div>
          <div style="margin:28px auto 0;border-top:1.2px solid #0d5c2f;width:78%;padding-top:3px;font-size:9.5px;color:#475569;">التوقيع والاعتماد</div>
        </td>
        <td style="width:33.33%;border:1px dashed #86efac;border-radius:6px;padding:8px;text-align:center;vertical-align:top;">
          <div style="font-size:11px;font-weight:800;color:#0d5c2f;">المدير العام</div>
          <div style="margin:28px auto 0;border-top:1.2px solid #0d5c2f;width:78%;padding-top:3px;font-size:9.5px;color:#475569;">التوقيع والختم</div>
        </td>
      </tr></tbody>
    </table>`;
  }

  function openInvInStudio(opts) {
    if (window.BithraPdfStudio && typeof window.BithraPdfStudio.openEditor === "function") {
      window.BithraPdfStudio.openEditor(opts);
    } else {
      toast("محرر المستندات A4 غير محمل، أعد تشغيل التطبيق");
    }
  }

  window.printStockAvailabilityReport = async function (section) {
    await refreshInvData();
    const activeSec = section || window._INV_ACTIVE_SEC || "all";
    let prods = _invCache.products || [];
    if (activeSec !== "all") {
      prods = prods.filter((p) => (String(p.category || "").includes("دواجن") ? "الدواجن" : "المحميات الزراعية") === activeSec);
    }
    const rows = prods.map((p, i) => {
      const q = Number(p.stock_qty || 0);
      const isLow = q <= Number(p.min_stock || 0);
      const val = round2(Math.max(0, q) * Number(p.cost_price || 0));
      const rowBg = isLow ? "background:#fef2f2;" : (i % 2 === 1 ? "background:#f8faf8;" : "");
      return `<tr style="${rowBg}">
        <td style="width:5%;text-align:center;font-size:9.5px;">${i + 1}</td>
        <td style="width:33%;text-align:right;font-weight:700;font-size:9.5px;line-height:1.35;">${esc(p.name || "")}</td>
        <td style="width:8%;text-align:center;font-size:9.5px;white-space:nowrap;">${esc(p.unit || "قطعة")}</td>
        <td style="width:11%;text-align:center;font-size:9.5px;white-space:nowrap;">${fmt(p.cost_price || 0)}</td>
        <td style="width:11%;text-align:center;font-size:9.5px;white-space:nowrap;">${fmt(p.sale_price || 0)}</td>
        <td style="width:9%;text-align:center;font-weight:800;font-size:9.5px;color:${isLow ? "#dc2626" : "#0d5c2f"};">${fmt(q)}</td>
        <td style="width:13%;text-align:center;font-weight:800;font-size:9.5px;white-space:nowrap;">${fmt(val)}</td>
        <td style="width:10%;text-align:center;font-size:8.5px;font-weight:800;color:${isLow ? "#b91c1c" : "#15803d"};">${isLow ? "منخفض" : "متوفر"}</td>
      </tr>`;
    }).join("");
    const totalQty = round2(prods.reduce((s, p) => s + Number(p.stock_qty || 0), 0));
    const totalCost = round2(prods.reduce((s, p) => s + Math.max(0, Number(p.stock_qty || 0)) * Number(p.cost_price || 0), 0));
    const lowCnt = prods.filter((p) => Number(p.stock_qty || 0) <= Number(p.min_stock || 0)).length;
    const secLabel = activeSec !== "all" ? ` — قسم ${activeSec}` : "";
    const bodyHtml =
      invKpiBarHtml([
        { label: "عدد الأصناف", value: `${prods.length}` },
        { label: "قريبة من النفاد", value: `${lowCnt}`, color: lowCnt > 0 ? "#dc2626" : "#0d5c2f", accent: lowCnt > 0 ? "#dc2626" : "#0d5c2f", bg: lowCnt > 0 ? "#fef2f2" : "#f0fdf4" },
        { label: "إجمالي الكميات", value: fmt(totalQty) },
        { label: "قيمة المخزون (شراء)", value: `${fmt(totalCost)} ${esc(cur())}` },
      ]) +
      `<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:9.5px;">
        <thead><tr>
          <th style="width:5%;text-align:center;padding:5px 2px;">م</th>
          <th style="width:33%;text-align:right;padding:5px 6px;">اسم الصنف</th>
          <th style="width:8%;text-align:center;padding:5px 2px;">الوحدة</th>
          <th style="width:11%;text-align:center;padding:5px 2px;">شراء</th>
          <th style="width:11%;text-align:center;padding:5px 2px;">بيع</th>
          <th style="width:9%;text-align:center;padding:5px 2px;">المتوفر</th>
          <th style="width:13%;text-align:center;padding:5px 2px;">القيمة (شراء)</th>
          <th style="width:10%;text-align:center;padding:5px 2px;">الحالة</th>
        </tr></thead>
        <tbody>${rows}
          <tr style="background:#e2f3e6;font-weight:900;">
            <td colspan="5" style="text-align:left;padding:6px;font-size:10px;">الإجمالي الكلي</td>
            <td style="text-align:center;padding:6px;font-size:10px;">${fmt(totalQty)}</td>
            <td style="text-align:center;padding:6px;font-size:10px;color:#0d5c2f;white-space:nowrap;">${fmt(totalCost)}</td>
            <td></td>
          </tr>
        </tbody>
      </table>` +
      invSignaturesHtml();
    openInvInStudio({
      subject: `كشف المخازن والتوفر${secLabel}`,
      refNo: "STK-" + todayIso().replace(/-/g, ""),
      date: todayIso(),
      bodyHtml,
      jobName: "SeedOfSuccess_Stock_Availability_" + todayIso(),
      orientation: "portrait",
    });
  };

  window.printStockMovementReport = async function (section) {
    await refreshInvData();
    const activeSec = section || window._INV_ACTIVE_SEC || "all";
    let mvs = _invCache.movements || [];
    if (activeSec !== "all") {
      const allowed = new Set((_invCache.products || [])
        .filter((p) => (String(p.category || "").includes("دواجن") ? "الدواجن" : "المحميات الزراعية") === activeSec)
        .map((p) => Number(p.id)));
      mvs = mvs.filter((m) => allowed.has(Number(m.id || m.product_id)));
    }
    const totalIn = round2(mvs.reduce((s, m) => s + Number(m.total_in || 0), 0));
    const totalOut = round2(mvs.reduce((s, m) => s + Number(m.total_out || 0), 0));
    const totalRem = round2(mvs.reduce((s, m) => s + Number(m.current_stock || 0), 0));
    const totalVal = round2(mvs.reduce((s, m) => s + Number(m.stock_value_cost || 0), 0));
    const rows = mvs.map((m, i) => `<tr style="${m.low_stock ? "background:#fef2f2;" : (i % 2 === 1 ? "background:#f8faf8;" : "")}">
      <td style="width:4%;text-align:center;font-size:9.5px;">${i + 1}</td>
      <td style="width:28%;text-align:right;font-weight:700;font-size:9.5px;line-height:1.35;">${esc(m.name || "")}</td>
      <td style="width:7%;text-align:center;font-size:9.5px;">${esc(m.unit || "قطعة")}</td>
      <td style="width:9%;text-align:center;font-size:9.5px;">${fmt(m.purchased_qty || 0)}</td>
      <td style="width:8%;text-align:center;font-size:9.5px;">${fmt(m.sale_return_qty || 0)}</td>
      <td style="width:9%;text-align:center;font-size:9.5px;font-weight:700;">${fmt(m.total_in || 0)}</td>
      <td style="width:9%;text-align:center;font-size:9.5px;">${fmt(m.sold_qty || 0)}</td>
      <td style="width:10%;text-align:center;font-size:9.5px;font-weight:800;color:${m.low_stock ? "#dc2626" : "#0d5c2f"};">${fmt(m.current_stock || 0)}</td>
      <td style="width:16%;text-align:center;font-size:9.5px;font-weight:800;white-space:nowrap;">${fmt(m.stock_value_cost || 0)}</td>
    </tr>`).join("");
    const secLabel = activeSec !== "all" ? ` — قسم ${activeSec}` : "";
    const bodyHtml =
      invKpiBarHtml([
        { label: "إجمالي الوارد", value: fmt(totalIn) },
        { label: "إجمالي المباع / المنصرف", value: fmt(totalOut) },
        { label: "المتبقي الحالي", value: fmt(totalRem) },
        { label: "قيمة المتبقي (شراء)", value: `${fmt(totalVal)} ${esc(cur())}` },
      ]) +
      `<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:9.5px;">
        <thead><tr>
          <th style="width:4%;text-align:center;padding:5px 2px;">م</th>
          <th style="width:28%;text-align:right;padding:5px 6px;">اسم الصنف</th>
          <th style="width:7%;text-align:center;padding:5px 2px;">الوحدة</th>
          <th style="width:9%;text-align:center;padding:5px 2px;">مشتريات</th>
          <th style="width:8%;text-align:center;padding:5px 2px;">مرتجع</th>
          <th style="width:9%;text-align:center;padding:5px 2px;">الوارد</th>
          <th style="width:9%;text-align:center;padding:5px 2px;">المباع</th>
          <th style="width:10%;text-align:center;padding:5px 2px;">المتبقي</th>
          <th style="width:16%;text-align:center;padding:5px 2px;">قيمة المتبقي</th>
        </tr></thead>
        <tbody>${rows}
          <tr style="background:#e2f3e6;font-weight:900;">
            <td colspan="5" style="text-align:left;padding:6px;">الإجماليات</td>
            <td style="text-align:center;padding:6px;">${fmt(totalIn)}</td>
            <td style="text-align:center;padding:6px;">${fmt(totalOut)}</td>
            <td style="text-align:center;padding:6px;">${fmt(totalRem)}</td>
            <td style="text-align:center;padding:6px;color:#0d5c2f;white-space:nowrap;">${fmt(totalVal)}</td>
          </tr>
        </tbody>
      </table>` +
      invSignaturesHtml();
    openInvInStudio({
      subject: `تقرير الحركة والمباع والمتبقي${secLabel}`,
      refNo: "MOV-" + todayIso().replace(/-/g, ""),
      date: todayIso(),
      bodyHtml,
      jobName: "SeedOfSuccess_Stock_Movement_" + todayIso(),
      orientation: "landscape",
    });
  };

  window.printStocktakeReport = async function (stId) {
    await refreshInvData();
    let rec = stId ? _invCache.stocktakes.find((x) => Number(x.id) === Number(stId)) : null;
    if (!rec) {
      const items = (_invCache.products || []).map((p) => {
        const inp = document.getElementById("invStAct_" + p.id);
        const book = Number(p.stock_qty || 0);
        const act = inp ? Number(inp.value || 0) : book;
        const diff = round2(act - book);
        const unitCost = Number(p.cost_price || 0);
        return { name: p.name, barcode: p.barcode || "", unit: p.unit || "قطعة", book_qty: book, actual_qty: act, diff_qty: diff, unit_cost: unitCost, diff_value: round2(diff * unitCost) };
      });
      const sv = round2(items.filter((x) => x.diff_value < 0).reduce((s, x) => s + Math.abs(x.diff_value), 0));
      const pv = round2(items.filter((x) => x.diff_value > 0).reduce((s, x) => s + x.diff_value, 0));
      rec = {
        period_label: document.getElementById("invStLabel")?.value || `جرد ${todayIso()}`,
        audit_type: document.getElementById("invStType")?.value || "annual",
        audit_date: document.getElementById("invStDate")?.value || todayIso(),
        items, total_shortage_value: sv, total_surplus_value: pv, net_variance_value: round2(pv - sv),
      };
    }
    const itemsList = rec.items || [];
    const totalDiffQty = round2(itemsList.reduce((s, x) => s + Number(x.diff_qty || 0), 0));
    const rows = itemsList.map((it, i) => {
      const dColor = it.diff_qty < 0 ? "#dc2626" : (it.diff_qty > 0 ? "#16a34a" : "#334155");
      const rBg = it.diff_qty < 0 ? "background:#fef2f2;" : (it.diff_qty > 0 ? "background:#f0fdf4;" : (i % 2 === 1 ? "background:#f8faf8;" : ""));
      return `<tr style="${rBg}">
        <td style="width:4%;text-align:center;font-size:9.5px;">${i + 1}</td>
        <td style="width:30%;text-align:right;font-weight:700;font-size:9.5px;line-height:1.35;">${esc(it.name || "")}</td>
        <td style="width:7%;text-align:center;font-size:9.5px;">${esc(it.unit || "قطعة")}</td>
        <td style="width:8%;text-align:center;font-size:9.5px;">${fmt(it.book_qty || 0)}</td>
        <td style="width:8%;text-align:center;font-size:9.5px;font-weight:700;">${fmt(it.actual_qty || 0)}</td>
        <td style="width:8%;text-align:center;font-size:9.5px;font-weight:800;color:${dColor};">${it.diff_qty > 0 ? "+" : ""}${fmt(it.diff_qty || 0)}</td>
        <td style="width:11%;text-align:center;font-size:9.5px;white-space:nowrap;">${fmt(it.unit_cost || 0)}</td>
        <td style="width:13%;text-align:center;font-size:9.5px;font-weight:800;color:${dColor};white-space:nowrap;">${it.diff_value > 0 ? "+" : ""}${fmt(it.diff_value || 0)}</td>
        <td style="width:11%;text-align:center;font-size:9px;font-weight:800;color:${dColor};">${it.diff_qty < 0 ? "عجز" : (it.diff_qty > 0 ? "فائض" : "مطابق")}</td>
      </tr>`;
    }).join("");
    const bodyHtml =
      invKpiBarHtml([
        { label: "الأصناف المجرودة", value: `${itemsList.length}` },
        { label: "إجمالي قيمة العجز", value: `${fmt(rec.total_shortage_value || 0)} ${esc(cur())}`, color: "#dc2626", accent: "#dc2626", bg: "#fef2f2" },
        { label: "إجمالي قيمة الفائض", value: `${fmt(rec.total_surplus_value || 0)} ${esc(cur())}`, color: "#16a34a", accent: "#16a34a", bg: "#f0fdf4" },
        { label: "صافي الفروقات", value: `${rec.net_variance_value > 0 ? "+" : ""}${fmt(rec.net_variance_value || 0)} ${esc(cur())}` },
      ]) +
      `<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:9.5px;">
        <thead><tr>
          <th style="width:4%;text-align:center;padding:5px 2px;">م</th>
          <th style="width:30%;text-align:right;padding:5px 6px;">اسم الصنف</th>
          <th style="width:7%;text-align:center;padding:5px 2px;">الوحدة</th>
          <th style="width:8%;text-align:center;padding:5px 2px;">الدفتري</th>
          <th style="width:8%;text-align:center;padding:5px 2px;">الفعلي</th>
          <th style="width:8%;text-align:center;padding:5px 2px;">الفرق</th>
          <th style="width:11%;text-align:center;padding:5px 2px;">سعر الوحدة</th>
          <th style="width:13%;text-align:center;padding:5px 2px;">قيمة الفرق</th>
          <th style="width:11%;text-align:center;padding:5px 2px;">النتيجة</th>
        </tr></thead>
        <tbody>${rows}
          <tr style="background:#e2f3e6;font-weight:900;">
            <td colspan="5" style="text-align:left;padding:6px;">ملخص صافي الفروقات</td>
            <td style="text-align:center;padding:6px;">${totalDiffQty > 0 ? "+" : ""}${fmt(totalDiffQty)}</td>
            <td></td>
            <td style="text-align:center;padding:6px;white-space:nowrap;">${rec.net_variance_value > 0 ? "+" : ""}${fmt(rec.net_variance_value || 0)}</td>
            <td></td>
          </tr>
        </tbody>
      </table>` +
      invSignaturesHtml();
    openInvInStudio({
      subject: `تقرير الحصر والجرد ${rec.audit_type === "annual" ? "السنوي" : "الدوري"} — ${rec.period_label}`,
      refNo: "AUD-" + String(rec.audit_date || todayIso()).replace(/-/g, ""),
      date: rec.audit_date || todayIso(),
      bodyHtml,
      jobName: "SeedOfSuccess_Stocktake_" + (rec.audit_date || todayIso()),
      orientation: "landscape",
    });
  };

  /* -------- PRICE CATALOG A4 PDF (Seed of Success Official Letterhead) -------- */
  
  window._INV_ACTIVE_SEC = "all";
  window.invFilterSection = function (sec, btn) {
    window._INV_ACTIVE_SEC = sec || "all";
    document.querySelectorAll(".inv-sec-btn").forEach((b) => {
      b.className = b === btn ? "btn btn-primary btn-sm inv-sec-btn" : "btn btn-secondary btn-sm inv-sec-btn";
    });
    const rows = document.querySelectorAll("#invItemsTable tbody tr");
    rows.forEach((tr) => {
      const rSec = tr.getAttribute("data-section") || "المحميات الزراعية";
      tr.style.display = (window._INV_ACTIVE_SEC === "all" || rSec === window._INV_ACTIVE_SEC) ? "" : "none";
    });
  };

  const BASE_UNITS = ["قطعة","عدد","بيت محمي","حبة","متر","متر مربع","متر طولي","كيلو جرام","كيلو","جرام","طن","لتر","مل","كيس","شوال","عبوة","علبة","قنينة","صندوق","كرتون","باكت","لفة","ربطة","شدة","طقم","درزن","جركن","جالون","برميل","قوس","دعامة","ماصورة","خدمة"];
  function getAllUnits() {
    let custom = [];
    try { custom = JSON.parse(localStorage.getItem("bithra_custom_units") || "[]"); } catch (e) { custom = []; }
    if (!Array.isArray(custom)) custom = [];
    return Array.from(new Set([...BASE_UNITS, ...custom.map((x) => String(x || "").trim()).filter(Boolean)]));
  }
  window.bithraRefreshUnitsDatalist = function () {
    let dl = document.getElementById("bithraUnitsList");
    if (!dl) {
      dl = document.createElement("datalist");
      dl.id = "bithraUnitsList";
      document.body.appendChild(dl);
    }
    dl.innerHTML = getAllUnits().map((u) => `<option value="${esc(u)}"></option>`).join("");
  };
  window.bithraSaveCustomUnit = function (val) {
    const u = String(val || "").trim();
    if (!u || BASE_UNITS.includes(u)) return;
    try {
      let custom = JSON.parse(localStorage.getItem("bithra_custom_units") || "[]");
      if (!Array.isArray(custom)) custom = [];
      if (!custom.includes(u)) {
        custom.push(u);
        localStorage.setItem("bithra_custom_units", JSON.stringify(custom));
        window.bithraRefreshUnitsDatalist();
        if (typeof toast === "function") toast("✅ تم حفظ الوحدة الجديدة: " + u);
      }
    } catch (e) {}
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => window.bithraRefreshUnitsDatalist());
  } else {
    setTimeout(() => window.bithraRefreshUnitsDatalist(), 200);
  }

  window.invPrintPriceCatalogPdf = async function (section) {
    try {
      const res = await api("/api/products");
      let products = (res && res.products) || [];
      if (section && section !== "all") {
        products = products.filter((p) => (String(p.category || "").includes("دواجن") ? "الدواجن" : "المحميات الزراعية") === section);
      }
      if (!products.length) {
        if (typeof toast === "function") toast("لا توجد أصناف في المخزن لإنشاء عرض الأسعار");
        return;
      }
      const totalQty = products.reduce((s, p) => s + Number(p.stock_qty != null ? p.stock_qty : (p.stock || 0)), 0);
      const totalSaleVal = products.reduce((s, p) => {
        const q = Number(p.stock_qty != null ? p.stock_qty : (p.stock || 0));
        return s + q * Number(p.sale_price || 0);
      }, 0);
      const rows = products.map((p, idx) => {
        const q = Number(p.stock_qty != null ? p.stock_qty : (p.stock || 0));
        const unitPrice = Number(p.sale_price || 0);
        const lineTotal = round2(q * unitPrice);
        const unit = esc(p.unit || "قطعة");
        const bg = idx % 2 === 1 ? "background:#f8faf8;" : "";
        return `<tr style="${bg}">
          <td style="width:5%;text-align:center;font-size:9px;padding:3px 2px;">${idx + 1}</td>
          <td style="width:37%;text-align:right;font-weight:700;font-size:9px;line-height:1.25;padding:3px 5px;word-break:normal;">${esc(p.name || "")}</td>
          <td style="width:9%;text-align:center;font-size:9px;white-space:nowrap;padding:3px 2px;">${unit}</td>
          <td class="bwe-fx-num" data-fx-base="${unitPrice}" style="width:13%;text-align:center;font-size:9px;white-space:nowrap;padding:3px 2px;">${fmt(unitPrice)}</td>
          <td style="width:8%;text-align:center;font-size:9px;white-space:nowrap;padding:3px 2px;">${fmt(q)}</td>
          <td class="bwe-fx-money" data-fx-base="${lineTotal}" style="width:16%;text-align:center;font-size:9px;font-weight:800;color:#0d5c2f;white-space:nowrap;padding:3px 2px;">${fmt(lineTotal)} ${esc(cur())}</td>
          <td style="width:12%;text-align:right;font-size:8.5px;padding:3px 3px;"></td>
        </tr>`;
      }).join("");
      const bodyHtml =
        invKpiBarHtml([
          { label: "إجمالي الأصناف", value: `${products.length}` },
          { label: "إجمالي الكميات", value: fmt(totalQty) },
          { label: "الإجمالي الكلي", value: `${fmt(totalSaleVal)} ${esc(cur())}` },
        ]) +
        `<table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:9px;">
          <thead>
            <tr>
              <th style="width:5%;text-align:center;padding:4px 2px;">م</th>
              <th style="width:37%;text-align:right;padding:4px 5px;">البيان</th>
              <th style="width:9%;text-align:center;padding:4px 2px;">الوحدة</th>
              <th style="width:13%;text-align:center;padding:4px 2px;">سعر الوحدة</th>
              <th style="width:8%;text-align:center;padding:4px 2px;">الكمية</th>
              <th style="width:16%;text-align:center;padding:4px 2px;">الإجمالي الكلي</th>
              <th style="width:12%;text-align:center;padding:4px 2px;">ملاحظات</th>
            </tr>
          </thead>
          <tbody>${rows}
            <tr style="background:#e2f3e6;font-weight:900;">
              <td colspan="4" style="text-align:left;padding:5px;font-size:9.5px;">الإجمالي الكلي</td>
              <td style="text-align:center;padding:5px;font-size:9.5px;">${fmt(totalQty)}</td>
              <td class="bwe-fx-money bwe-fx-grand" data-fx-base="${totalSaleVal}" style="text-align:center;padding:5px;font-size:9.5px;color:#0d5c2f;white-space:nowrap;">${fmt(totalSaleVal)} ${esc(cur())}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
        <div class="bwe-fx-tafqeet" data-fx-base="${totalSaleVal}" style="margin-top:6px;padding:5px 8px;background:#f0fdf4;border:1px solid #bbf7d0;border-right:4px solid #0d5c2f;border-radius:6px;font-size:10px;font-weight:800;color:#14532d;text-align:center;">${esc(typeof tafqeetAr === "function" ? tafqeetAr(totalSaleVal, "ريال يمني") : "")}</div>
        <table style="width:100%;border-collapse:separate;border-spacing:16px 0;margin-top:10px;table-layout:fixed;break-inside:avoid;page-break-inside:avoid;">
          <tbody><tr>
            <td style="width:50%;border:1px dashed #86efac;border-radius:6px;padding:7px;text-align:center;">
              <div style="font-size:11px;font-weight:800;color:#0d5c2f;">مدير الحسابات</div>
              <div style="margin:24px auto 0;border-top:1.2px solid #0d5c2f;width:72%;padding-top:3px;font-size:9.5px;color:#475569;">التوقيع والختم</div>
            </td>
            <td style="width:50%;border:1px dashed #86efac;border-radius:6px;padding:7px;text-align:center;">
              <div style="font-size:11px;font-weight:800;color:#0d5c2f;">المدير العام</div>
              <div style="margin:24px auto 0;border-top:1.2px solid #0d5c2f;width:72%;padding-top:3px;font-size:9.5px;color:#475569;">التوقيع والختم</div>
            </td>
          </tr></tbody>
        </table>`;
      const refNo = "CAT-" + todayIso().replace(/-/g, "");
      if (window.BithraPdfStudio && typeof window.BithraPdfStudio.openEditor === "function") {
        window.BithraPdfStudio.openEditor({
          subject: section && section !== "all" ? ("عرض أسعار قسم " + section) : "عرض أسعار الأصناف (المحميات الزراعية والدواجن)",
          refNo,
          date: todayIso(),
          bodyHtml,
          notes: "الأسعار بالريال اليمني وقابلة للتعديل حسب الكميات والمواصفات • الأسعار لا تشمل أجور النقل والتركيب ما لم يُذكر خلاف ذلك • صالح لمدة 7 أيام من تاريخ الإصدار.",
          jobName: "SeedOfSuccess_Price_Catalog_" + todayIso(),
          orientation: "portrait",
        });
      } else {
        throw new Error("محرر PDF غير محمل");
      }
    } catch (e) {
      if (typeof toast === "function") toast("تعذر تجهيز عرض الأسعار: " + (e.message || e));
    }
  };

})();
