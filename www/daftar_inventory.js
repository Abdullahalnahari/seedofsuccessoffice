/* =========================================================================
 * دفتري (Daftar) v1.97-PRO — Integrated Inventory, Purchases & Stocktake Hub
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
    const old = document.getElementById("invDocPreviewOv");
    if (old) old.remove();
    const ov = document.createElement("div");
    ov.id = "invDocPreviewOv";
    ov.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0f172a;display:flex;flex-direction:column;";
    const bar = document.createElement("div");
    bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:#1e293b;border-bottom:1px solid #334155;color:#fff;";
    bar.innerHTML = `
      <div style="font-weight:800;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(title || "تقرير المخازن")}</div>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        <button type="button" id="invDocPrintBtn" class="btn btn-primary btn-sm" style="padding:6px 12px;font-weight:800;">🖨️ طباعة / PDF</button>
        <button type="button" id="invDocCloseBtn" class="btn btn-secondary btn-sm" style="padding:6px 10px;">رجوع</button>
      </div>`;
    const frame = document.createElement("iframe");
    frame.style.cssText = "flex:1;width:100%;border:0;background:#e2e8f0;";
    ov.appendChild(bar);
    ov.appendChild(frame);
    document.body.appendChild(ov);
    const fdoc = frame.contentDocument || (frame.contentWindow && frame.contentWindow.document);
    if (fdoc) { fdoc.open(); fdoc.write(html); fdoc.close(); }
    bar.querySelector("#invDocCloseBtn").onclick = () => ov.remove();
    bar.querySelector("#invDocPrintBtn").onclick = () => {
      if (typeof window.nativePrintElement === "function") {
        window.nativePrintElement(html, title || "Inventory_Report", false);
      } else if (frame.contentWindow) {
        frame.contentWindow.print();
      }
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
          <button type="button" class="btn btn-secondary btn-sm inv-sec-btn" data-sec="المحميات الزراعية" style="font-size:11px;padding:4px 9px;" onclick="window.invFilterSection('المحميات الزراعية', this)">🌱 قسم المحميات الزراعية</button>
          <button type="button" class="btn btn-secondary btn-sm inv-sec-btn" data-sec="الدواجن" style="font-size:11px;padding:4px 9px;" onclick="window.invFilterSection('الدواجن', this)">🐔 قسم الدواجن</button>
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
        <label style="font-size:11.5px;">اسم الصنف *<input id="invEpName" class="input" value="${esc(pr ? pr.name : "")}" placeholder="مثال: راوتر TP-Link" /></label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <label style="font-size:11.5px;">الكود / الباركود<input id="invEpBarcode" class="input" value="${esc(pr ? (pr.barcode || "") : "")}" placeholder="6281..." /></label>
          <label style="font-size:11.5px;">الوحدة<select id="invEpUnit" class="input">
            ${["حبة","كيس","كرتون","باكت","قطعة","لتر","مل","كيلو","جرام","متر","لفة","جركن","عبوة","قنينة","شدة","طقم","صندوق","درزن","علبة","طن","شوال","برميل","خدمة","ساعة","يوم"].concat(pr && pr.unit && !["حبة","كيس","كرتون","باكت","قطعة","لتر","مل","كيلو","جرام","متر","لفة","جركن","عبوة","قنينة","شدة","طقم","صندوق","درزن","علبة","طن","شوال","برميل","خدمة","ساعة","يوم"].includes(pr.unit) ? [pr.unit] : []).map((u) => `<option value="${esc(u)}" ${(pr ? (pr.unit || "حبة") : "حبة") === u ? "selected" : ""}>${esc(u)}</option>`).join("")}
          </select></label>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <label style="font-size:11.5px;">سعر الشراء<input id="invEpCost" type="number" step="0.01" class="input" value="${pr ? Number(pr.cost_price || 0) : 0}" /></label>
          <label style="font-size:11.5px;">سعر البيع<input id="invEpSale" type="number" step="0.01" class="input" value="${pr ? Number(pr.sale_price || 0) : 0}" /></label>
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
      unit: (document.getElementById("invEpUnit")?.value || "حبة").trim(),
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

  function docHeaderHtml(title, subtitle) {
    const th = getInvTheme();
    return `<div class="inv-doc-head">
      <div class="inv-doc-brand">
        <img src="${th.logo}" alt="logo" onerror="this.style.display='none'" />
        <div>
          <div class="inv-doc-title">${esc(title)}</div>
          <div class="inv-doc-sub">${esc(th.shopName)}${th.address ? " • " + esc(th.address) : ""}${th.phone ? " • " + esc(th.phone) : ""}</div>
          ${subtitle ? `<div class="inv-doc-sub" style="margin-top:2px;font-weight:700;color:${th.accent};">${esc(subtitle)}</div>` : ""}
        </div>
      </div>
      <div class="inv-doc-meta">
        <div>التاريخ: <b>${todayIso()}</b></div>
        <div>العملة: <b>${esc(cur())}</b></div>
        <div>النظام: <b>دفتري v1.97-PRO</b></div>
      </div>
    </div>`;
  }

  function signaturesHtml() {
    return `<div class="inv-signs">
      <div class="inv-sign-box">أمين المخزن<div class="inv-sign-line">الاسم والتوقيع</div></div>
      <div class="inv-sign-box">المحاسب / المراجع<div class="inv-sign-line">الاسم والتوقيع</div></div>
      <div class="inv-sign-box">المدير العام<div class="inv-sign-line">الاعتماد والختم</div></div>
    </div>
    <div class="inv-footer">${esc(getInvTheme().footerText || "مكتب بذرة نجاح للخدمات والإستشارات الزراعية")}</div>`;
  }

  window.printStockAvailabilityReport = async function () {
    await refreshInvData();
    const rows = _invCache.products.map((p, i) => {
      const q = Number(p.stock_qty || 0);
      const isLow = q <= Number(p.min_stock || 0);
      const val = round2(Math.max(0, q) * Number(p.cost_price || 0));
      return `<tr class="${isLow ? "low-row" : ""}">
        <td class="num">${i + 1}</td>
        <td><b>${esc(p.name)}</b></td>
        <td class="num">${esc(p.barcode || "—")}</td>
        <td class="num">${esc(p.unit || "حبة")}</td>
        <td class="num">${fmt(p.cost_price || 0)}</td>
        <td class="num">${fmt(p.sale_price || 0)}</td>
        <td class="num">${fmt(q)}</td>
        <td class="num">${fmt(p.min_stock || 0)}</td>
        <td class="num">${fmt(val)}</td>
        <td class="num">${isLow ? "قريب من النفاد" : "متوفر"}</td>
      </tr>`;
    }).join("");
    const totalCost = round2(_invCache.products.reduce((s, p) => s + Math.max(0, Number(p.stock_qty || 0)) * Number(p.cost_price || 0), 0));
    const lowCnt = _invCache.products.filter((p) => Number(p.stock_qty || 0) <= Number(p.min_stock || 0)).length;
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كشف المخازن والتوفر</title><style>${invReportCss(false)}</style></head><body>
      ${docHeaderHtml("كشف المخازن والتوفر", "أرصدة الأصناف الحالية وقيمتها التقديرية")}
      <div class="inv-kpis">
        <div class="inv-kpi"><div class="lbl">عدد الأصناف</div><div class="val">${_invCache.products.length}</div></div>
        <div class="inv-kpi"><div class="lbl">أصناف قريبة من النفاد</div><div class="val" style="color:#dc2626;">${lowCnt}</div></div>
        <div class="inv-kpi"><div class="lbl">إجمالي الكميات</div><div class="val">${fmt(_invCache.summary.total_remaining_qty || 0)}</div></div>
        <div class="inv-kpi"><div class="lbl">قيمة المخزون (شراء)</div><div class="val">${fmt(totalCost)} ${esc(cur())}</div></div>
      </div>
      <table><thead><tr><th>م</th><th>اسم الصنف</th><th>الكود</th><th>الوحدة</th><th>شراء</th><th>بيع</th><th>المتوفر</th><th>حد الطلب</th><th>القيمة</th><th>الحالة</th></tr></thead>
      <tbody>${rows}
      <tr class="totals-row"><td colspan="8" style="text-align:left;">الإجمالي الكلي لقيمة المخزون</td><td class="num">${fmt(totalCost)}</td><td></td></tr>
      </tbody></table>
      ${signaturesHtml()}
    </body></html>`;
    previewInvPdf(html, "كشف المخازن والتوفر");
  };

  window.printStockMovementReport = async function () {
    await refreshInvData();
    const mvs = _invCache.movements || [];
    const s = _invCache.summary || {};
    const rows = mvs.map((m, i) => `<tr class="${m.low_stock ? "low-row" : ""}">
      <td class="num">${i + 1}</td>
      <td><b>${esc(m.name)}</b></td>
      <td class="num">${esc(m.unit)}</td>
      <td class="num">${fmt(m.purchased_qty)}</td>
      <td class="num">${fmt(m.sale_return_qty)}</td>
      <td class="num">${fmt(m.total_in)}</td>
      <td class="num">${fmt(m.sold_qty)}</td>
      <td class="num">${fmt(m.total_out)}</td>
      <td class="num">${fmt(m.current_stock)}</td>
      <td class="num">${fmt(m.stock_value_cost)}</td>
    </tr>`).join("");
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير الكمية والمباع والمتبقي</title><style>${invReportCss(true)}</style></head><body>
      ${docHeaderHtml("تقرير الكمية والمباع والمتبقي", "حركة الأصناف (الوارد / المباع والمنصرف / المتبقي الحالي)")}
      <div class="inv-kpis">
        <div class="inv-kpi"><div class="lbl">إجمالي الوارد</div><div class="val">${fmt(s.total_in_qty || 0)}</div></div>
        <div class="inv-kpi"><div class="lbl">إجمالي المباع/المنصرف</div><div class="val">${fmt(s.total_out_qty || 0)}</div></div>
        <div class="inv-kpi"><div class="lbl">المتبقي الحالي</div><div class="val">${fmt(s.total_remaining_qty || 0)}</div></div>
        <div class="inv-kpi"><div class="lbl">قيمة المتبقي</div><div class="val">${fmt(s.total_stock_cost || 0)} ${esc(cur())}</div></div>
      </div>
      <table><thead><tr><th>م</th><th>اسم الصنف</th><th>الوحدة</th><th>مشتريات</th><th>مرتجع بيع</th><th>إجمالي الوارد</th><th>المباع</th><th>إجمالي المنصرف</th><th>المتبقي الحالي</th><th>قيمة المتبقي</th></tr></thead>
      <tbody>${rows}
      <tr class="totals-row"><td colspan="5" style="text-align:left;">الإجماليات</td><td class="num">${fmt(s.total_in_qty || 0)}</td><td></td><td class="num">${fmt(s.total_out_qty || 0)}</td><td class="num">${fmt(s.total_remaining_qty || 0)}</td><td class="num">${fmt(s.total_stock_cost || 0)}</td></tr>
      </tbody></table>
      ${signaturesHtml()}
    </body></html>`;
    previewInvPdf(html, "تقرير الكمية والمباع والمتبقي");
  };

  window.printStocktakeReport = async function (stId) {
    await refreshInvData();
    let rec = stId ? _invCache.stocktakes.find((x) => Number(x.id) === Number(stId)) : null;
    if (!rec) {
      const items = _invCache.products.map((p) => {
        const inp = document.getElementById("invStAct_" + p.id);
        const book = Number(p.stock_qty || 0);
        const act = inp ? Number(inp.value || 0) : book;
        const diff = round2(act - book);
        const unitCost = Number(p.cost_price || 0);
        return { name: p.name, barcode: p.barcode || "", unit: p.unit || "حبة", book_qty: book, actual_qty: act, diff_qty: diff, unit_cost: unitCost, diff_value: round2(diff * unitCost) };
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
    const rows = (rec.items || []).map((it, i) => {
      const cls = it.diff_qty < 0 ? "short-val" : (it.diff_qty > 0 ? "surp-val" : "");
      return `<tr>
        <td class="num">${i + 1}</td>
        <td><b>${esc(it.name)}</b></td>
        <td class="num">${esc(it.unit)}</td>
        <td class="num">${fmt(it.book_qty)}</td>
        <td class="num">${fmt(it.actual_qty)}</td>
        <td class="num ${cls}">${it.diff_qty > 0 ? "+" : ""}${fmt(it.diff_qty)}</td>
        <td class="num">${fmt(it.unit_cost)}</td>
        <td class="num ${cls}">${it.diff_value > 0 ? "+" : ""}${fmt(it.diff_value)}</td>
        <td class="num">${it.diff_qty < 0 ? "عجز" : (it.diff_qty > 0 ? "فائض" : "مطابق")}</td>
      </tr>`;
    }).join("");
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير الحصر والجرد</title><style>${invReportCss(true)}</style></head><body>
      ${docHeaderHtml("تقرير الحصر والجرد " + (rec.audit_type === "annual" ? "السنوي" : "الدوري"), `${rec.period_label} — تاريخ الجرد: ${rec.audit_date}`)}
      <div class="inv-kpis">
        <div class="inv-kpi"><div class="lbl">الأصناف المجرودة</div><div class="val">${(rec.items || []).length}</div></div>
        <div class="inv-kpi"><div class="lbl">إجمالي قيمة العجز</div><div class="val" style="color:#dc2626;">${fmt(rec.total_shortage_value || 0)} ${esc(cur())}</div></div>
        <div class="inv-kpi"><div class="lbl">إجمالي قيمة الفائض</div><div class="val" style="color:#16a34a;">${fmt(rec.total_surplus_value || 0)} ${esc(cur())}</div></div>
        <div class="inv-kpi"><div class="lbl">صافي الفروقات</div><div class="val">${rec.net_variance_value > 0 ? "+" : ""}${fmt(rec.net_variance_value || 0)} ${esc(cur())}</div></div>
      </div>
      <table><thead><tr><th>م</th><th>اسم الصنف</th><th>الوحدة</th><th>الرصيد الدفتري</th><th>الكمية الفعلية</th><th>الفرق (كمية)</th><th>سعر الوحدة</th><th>قيمة الفرق</th><th>النتيجة</th></tr></thead>
      <tbody>${rows}</tbody></table>
      ${signaturesHtml()}
    </body></html>`;
    previewInvPdf(html, `تقرير الجرد — ${rec.period_label}`);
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
        const unit = esc(p.unit || "قطعة");
        const price = fmt(Number(p.sale_price || 0));
        const note = p.category ? esc(p.category) : (p.barcode ? esc(p.barcode) : "—");
        return `<tr>
          <td style="width:6%;text-align:center;font-weight:700;">${idx + 1}</td>
          <td style="width:44%;text-align:right;font-weight:700;line-height:1.45;word-break:normal;">${esc(p.name || "")}</td>
          <td style="width:10%;text-align:center;white-space:nowrap;">${unit}</td>
          <td style="width:16%;text-align:center;font-weight:800;color:#0d5c2f;white-space:nowrap;">${price} ${cur()}</td>
          <td style="width:10%;text-align:center;white-space:nowrap;">${fmt(q)}</td>
          <td style="width:14%;text-align:center;font-size:10px;color:#475569;">${note}</td>
        </tr>`;
      }).join("");
      const bodyHtml = `
        <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
          <div style="flex:1;min-width:110px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:7px 10px;text-align:center;">
            <div style="font-size:10px;color:#166534;">إجمالي الأصناف</div>
            <div style="font-size:15px;font-weight:900;color:#14532d;">${products.length}</div>
          </div>
          <div style="flex:1;min-width:110px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:7px 10px;text-align:center;">
            <div style="font-size:10px;color:#166534;">إجمالي الكميات المتوفرة</div>
            <div style="font-size:15px;font-weight:900;color:#14532d;">${fmt(totalQty)}</div>
          </div>
          <div style="flex:1;min-width:140px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:7px 10px;text-align:center;">
            <div style="font-size:10px;color:#166534;">إجمالي القيمة البيعية للمخزون</div>
            <div style="font-size:14px;font-weight:900;color:#14532d;">${fmt(totalSaleVal)} ${cur()}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
          <thead>
            <tr>
              <th style="width:6%;text-align:center;">م</th>
              <th style="width:44%;text-align:right;padding-right:8px;">اسم الصنف / المواصفات</th>
              <th style="width:10%;text-align:center;">الوحدة</th>
              <th style="width:16%;text-align:center;">سعر البيع</th>
              <th style="width:10%;text-align:center;">المتوفر</th>
              <th style="width:14%;text-align:center;">التصنيف / الكود</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="bwe-sig-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:26px;text-align:center;font-weight:800;font-size:12.5px;color:#0d5c2f;">
          <div class="bwe-sig-box" style="border:1px dashed #86efac;border-radius:8px;padding:10px;">
            <div>مدير الحسابات</div>
            <div class="bwe-sig-line" style="margin:34px auto 0;border-top:1.5px solid #0d5c2f;width:72%;padding-top:4px;font-size:11px;color:#475569;font-weight:600;">التوقيع والختم</div>
          </div>
          <div class="bwe-sig-box" style="border:1px dashed #86efac;border-radius:8px;padding:10px;">
            <div>المدير العام</div>
            <div class="bwe-sig-line" style="margin:34px auto 0;border-top:1.5px solid #0d5c2f;width:72%;padding-top:4px;font-size:11px;color:#475569;font-weight:600;">التوقيع والختم</div>
          </div>
        </div>`;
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
