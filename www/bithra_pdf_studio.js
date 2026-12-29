/*
 * مكتب بذرة نجاح للخدمات والإستشارات الزراعية — Seed of Success
 * محرر ومعاينة مستندات A4 PDF الرسمي الموحّد (Bithra PDF Studio v1.0)
 * يطابق النموذج الرسمي (ترويسة + الرقم/التاريخ/الموضوع + علامة مائية + فوتر)
 * ويفتح قبل الحفظ أو الطباعة لأي نموذج أو تقرير أو عرض سعر A4 PDF.
 */
(function () {
  "use strict";

  const MODAL_ID = "bithraPdfStudioModal";
  const PREVIEW_IFRAME_ID = "bpsPreviewIframe";
  let _origBridgePrint = null;
  let _origNativePrintEl = null;
  let _hookInstalled = false;
  let _bypassOnce = false;
  let _activeDoc = null;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getHeaderUri() {
    return window.__BITHRA_HEADER_B64__ || "./bithra-header.jpg";
  }
  function getFooterUri() {
    return window.__BITHRA_FOOTER_B64__ || "./bithra-footer.jpg";
  }
  function getLogoWmUri() {
    return window.__BITHRA_LOGO_B64__ || "./bithra-logo.png";
  }

  function extractBodyAndStyles(rawHtml) {
    const str = String(rawHtml || "");
    if (!/<html/i.test(str) && !/<body/i.test(str)) {
      return { body: str, styles: "" };
    }
    try {
      const doc = new DOMParser().parseFromString(str, "text/html");
      // Remove any old duplicated header/footer images injected by legacy wrappers
      doc.querySelectorAll(".dpe-hdr,.dpe-ftr,.dpe-wm,.bn-hdr,.bn-ftr,.bn-wm,.dpe-hdr-img,.dpe-ftr-img,.print-banner-img").forEach((n) => n.remove());
      const styles = Array.from(doc.querySelectorAll("style"))
        .map((s) => s.textContent || "")
        .join("\n")
        .replace(/@page\s*\{[^}]*\}/gi, "")
        .replace(/body\s*\{[^}]*\}/gi, "");
      const body = doc.body ? doc.body.innerHTML : str;
      return { body, styles };
    } catch (e) {
      return { body: str, styles: "" };
    }
  }

  function buildOfficialA4Html(cfg) {
    const c = cfg || {};
    const title = String(c.subject || c.title || "مستند رسمي").trim();
    const refNo = String(c.refNo || "").trim();
    const date = String(c.date || todayIso()).trim();
    const recipient = String(c.recipient || "").trim();
    const notes = String(c.notes || "").trim();
    const showHeader = c.showHeader !== false;
    const showFooter = c.showFooter !== false;
    const showWatermark = c.showWatermark !== false;
    const wmOpacity = Math.max(0.03, Math.min(0.30, Number(c.wmOpacity != null ? c.wmOpacity : 0.09)));
    const isLandscape = c.orientation === "landscape";
    const fontSizePx = Number(c.fontSize || 11.5);
    const bodyHtml = String(c.bodyHtml || "");
    const extraStyles = String(c.extraStyles || "");

    const hdrImg = getHeaderUri();
    const ftrImg = getFooterUri();
    const wmImg = getLogoWmUri();

    const pageW = isLandscape ? "297mm" : "210mm";
    const pageH = isLandscape ? "210mm" : "297mm";
    const pageSize = isLandscape ? "A4 landscape" : "A4 portrait";

    const metaRow = `
      <div class="bps-meta-bar">
        <div class="bps-meta-right">
          <div><span class="bps-lbl">الرقم:</span> <span class="bps-val">${esc(refNo || "—")}</span></div>
          <div><span class="bps-lbl">التاريخ:</span> <span class="bps-val">${esc(date)}</span></div>
        </div>
        <div class="bps-meta-left">
          <div><span class="bps-lbl">الموضوع:</span> <span class="bps-val bps-subject">${esc(title)}</span></div>
          ${recipient ? `<div><span class="bps-lbl">إلى / السادة:</span> <span class="bps-val">${esc(recipient)}</span></div>` : ""}
        </div>
      </div>`;

    const notesBlock = notes
      ? `<div class="bps-notes-box"><div class="bps-notes-title">ملاحظات وشروط:</div><div>${esc(notes).replace(/\n/g, "<br/>")}</div></div>`
      : "";

    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${esc(title)}</title>
<style>
  @page { size: ${pageSize}; margin: 0mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    background: #ffffff !important;
    color: #0f172a !important;
    font-family: "Cairo", "Tajawal", "Noto Sans Arabic", "Arial", sans-serif !important;
    font-size: ${fontSizePx}px !important;
    line-height: 1.55 !important;
    direction: rtl;
    width: 100% !important;
  }
  .bps-sheet {
    position: relative;
    width: ${pageW};
    max-width: 100%;
    min-height: ${pageH};
    margin: 0 auto;
    background: #ffffff;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .bps-wm {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: ${isLandscape ? "240px" : "290px"};
    height: auto;
    opacity: ${wmOpacity};
    pointer-events: none;
    z-index: 0;
  }
  .bps-hdr {
    position: relative;
    z-index: 2;
    width: 100%;
    background: #fff;
    padding: 0;
    margin: 0;
  }
  .bps-hdr img {
    display: block;
    width: 100%;
    height: auto;
    object-fit: contain;
  }
  .bps-meta-bar {
    position: relative;
    z-index: 2;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
    padding: 6px 14mm 7px;
    border-bottom: 2px solid #2e7d32;
    margin-bottom: 4mm;
    background: rgba(248, 250, 248, 0.9);
  }
  .bps-meta-right { min-width: 34%; font-size: ${Math.max(10.5, fontSizePx)}px; line-height: 1.7; }
  .bps-meta-left { flex: 1; text-align: right; font-size: ${Math.max(10.5, fontSizePx)}px; line-height: 1.7; }
  .bps-lbl { font-weight: 800; color: #14532d; }
  .bps-val { font-weight: 600; color: #0f172a; }
  .bps-subject { font-size: ${fontSizePx + 1.5}px; font-weight: 900; color: #0f5132; }
  .bps-content {
    position: relative;
    z-index: 2;
    flex: 1 0 auto;
    padding: 0 12mm 6mm;
    width: 100% !important;
  }
  .bps-content img { max-width: 100%; object-fit: contain; }
  .bps-content table {
    width: 100% !important;
    border-collapse: collapse !important;
    margin: 8px 0 !important;
    font-size: ${Math.max(9.5, fontSizePx - 0.5)}px !important;
  }
  .bps-content thead { display: table-header-group; }
  .bps-content tr { break-inside: avoid; page-break-inside: avoid; }
  .bps-content th {
    background: #14532d !important;
    color: #ffffff !important;
    border: 1px solid #0f5132 !important;
    padding: 6px 5px !important;
    font-weight: 800 !important;
    text-align: center !important;
  }
  .bps-content td {
    border: 1px solid #cbd5e1 !important;
    padding: 5px 5px !important;
    color: #0f172a !important;
    vertical-align: middle !important;
  }
  .bps-content tbody tr:nth-child(even) td { background: #f8faf8 !important; }
  .bps-notes-box {
    position: relative;
    z-index: 2;
    margin: 6px 12mm 8px;
    padding: 8px 11px;
    border: 1px solid #a7d7a9;
    border-right: 4px solid #2e7d32;
    border-radius: 6px;
    background: #f6fbf6;
    font-size: ${Math.max(10, fontSizePx - 0.5)}px;
    color: #1e293b;
  }
  .bps-notes-title { font-weight: 800; color: #14532d; margin-bottom: 2px; }
  .bps-ftr {
    position: relative;
    z-index: 2;
    width: 100%;
    margin-top: auto;
    padding: 0;
    background: #fff;
  }
  .bps-ftr img {
    display: block;
    width: 100%;
    height: auto;
    object-fit: contain;
  }
  /* Make sure legacy wrapper images inside content don't break layout */
  .bps-content .print-head-card,
  .bps-content .rep-hdr { border-color: #2e7d32 !important; }
  @media print {
    html, body { width: ${pageW} !important; margin: 0 !important; padding: 0 !important; }
    .bps-sheet { width: 100% !important; min-height: ${isLandscape ? "208mm" : "294mm"} !important; margin: 0 !important; }
    .bps-ftr { position: relative; margin-top: auto; }
  }
  ${extraStyles}
</style>
</head>
<body>
  ${showWatermark ? `<img class="bps-wm" src="${wmImg}" alt="" />` : ""}
  <div class="bps-sheet">
    ${showHeader ? `<div class="bps-hdr"><img src="${hdrImg}" alt="ترويسة بذرة نجاح" /></div>` : `<div style="height:10mm;"></div>`}
    ${metaRow}
    <div class="bps-content">
      ${bodyHtml}
    </div>
    ${notesBlock}
    ${showFooter ? `<div class="bps-ftr"><img src="${ftrImg}" alt="تذييل بذرة نجاح" /></div>` : `<div style="height:8mm;"></div>`}
  </div>
</body>
</html>`;
  }

  function ensureModal() {
    let m = document.getElementById(MODAL_ID);
    if (m) return m;
    m = document.createElement("div");
    m.id = MODAL_ID;
    m.style.cssText = "display:none;position:fixed;inset:0;z-index:10050;background:rgba(6,15,28,0.96);overflow:hidden;flex-direction:column;direction:rtl;";
    m.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;background:#0f1f17;border-bottom:2px solid #2e7d32;color:#fff;flex-shrink:0;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;">
          <img src="./bithra-logo-sq.png" alt="بذرة نجاح" style="width:32px;height:32px;border-radius:8px;object-fit:contain;background:#fff;padding:2px;" />
          <div>
            <div style="font-weight:900;font-size:13.5px;line-height:1.2;">محرر ومعاينة مستند A4 PDF الرسمي</div>
            <div style="font-size:10.5px;color:#bbf7d0;">مركز بذرة نجاح — حرّر البيانات ثم اطبع أو احفظ PDF</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <button type="button" id="bpsBtnToggleCtrl" style="background:#1e293b;color:#fff;border:1px solid #334155;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;">⚙️ إظهار/إخفاء التحرير</button>
          <button type="button" id="bpsBtnPrint" style="background:#16a34a;color:#fff;border:none;border-radius:8px;padding:7px 14px;font-size:12.5px;font-weight:900;cursor:pointer;">🖨️ طباعة / حفظ PDF</button>
          <button type="button" id="bpsBtnClose" style="background:#334155;color:#fff;border:none;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer;">إغلاق</button>
        </div>
      </div>
      <div id="bpsCtrlPanel" style="background:#0f172a;border-bottom:1px solid #1e293b;padding:10px 12px;color:#f8fafc;flex-shrink:0;max-height:42vh;overflow-y:auto;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-bottom:8px;">
          <label style="font-size:11px;display:block;">الموضوع / عنوان المستند
            <input id="bpsSubject" type="text" class="input" style="width:100%;margin-top:3px;font-size:12px;" />
          </label>
          <label style="font-size:11px;display:block;">الرقم المرجعي
            <input id="bpsRefNo" type="text" class="input" style="width:100%;margin-top:3px;font-size:12px;" placeholder="مثال: QT-2026-001" />
          </label>
          <label style="font-size:11px;display:block;">التاريخ
            <input id="bpsDate" type="date" class="input" style="width:100%;margin-top:3px;font-size:12px;" />
          </label>
          <label style="font-size:11px;display:block;">إلى / السادة (اختياري)
            <input id="bpsRecipient" type="text" class="input" style="width:100%;margin-top:3px;font-size:12px;" placeholder="اسم العميل أو الجهة" />
          </label>
        </div>
        <div style="display:grid;grid-template-columns:1fr;gap:8px;margin-bottom:8px;">
          <label style="font-size:11px;display:block;">ملاحظات / شروط الدفع والتسليم (تظهر أسفل الجدول قبل الفوتر)
            <textarea id="bpsNotes" rows="2" class="input" style="width:100%;margin-top:3px;font-size:11.5px;resize:vertical;" placeholder="أضف مدة الصلاحية، شروط التوصيل والتركيب، أو أي ملاحظة رسمية..."></textarea>
          </label>
        </div>
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-size:11.5px;">
          <label style="display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="bpsShowHdr" checked /> الترويسة الرسمية</label>
          <label style="display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="bpsShowFtr" checked /> التذييل الرسمي</label>
          <label style="display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="bpsShowWm" checked /> العلامة المائية</label>
          <label style="display:flex;align-items:center;gap:4px;">الشفافية: <input type="range" id="bpsWmOp" min="4" max="22" value="9" style="width:72px;" /> <span id="bpsWmOpVal">9%</span></label>
          <label style="display:flex;align-items:center;gap:4px;">الاتجاه:
            <select id="bpsOrient" class="input" style="padding:3px 6px;font-size:11px;">
              <option value="portrait">A4 عمودي</option>
              <option value="landscape">A4 أفقي</option>
            </select>
          </label>
          <label style="display:flex;align-items:center;gap:4px;">الخط:
            <select id="bpsFont" class="input" style="padding:3px 6px;font-size:11px;">
              <option value="10">صغير (10px)</option>
              <option value="11.5" selected>متوسط (11.5px)</option>
              <option value="13">كبير (13px)</option>
            </select>
          </label>
        </div>
      </div>
      <div style="flex:1;overflow:auto;background:#334155;padding:12px 8px;display:flex;justify-content:center;align-items:flex-start;">
        <iframe id="${PREVIEW_IFRAME_ID}" title="معاينة A4 PDF" style="width:100%;max-width:820px;height:1120px;border:none;border-radius:8px;background:#fff;box-shadow:0 12px 38px rgba(0,0,0,0.45);"></iframe>
      </div>
    `;
    document.body.appendChild(m);

    const bindRefresh = (id, ev) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(ev || "input", () => refreshPreview());
    };
    ["bpsSubject", "bpsRefNo", "bpsDate", "bpsRecipient", "bpsNotes"].forEach((id) => bindRefresh(id, "input"));
    ["bpsShowHdr", "bpsShowFtr", "bpsShowWm", "bpsOrient", "bpsFont"].forEach((id) => bindRefresh(id, "change"));
    const wmOp = document.getElementById("bpsWmOp");
    if (wmOp) wmOp.addEventListener("input", () => {
      const lbl = document.getElementById("bpsWmOpVal");
      if (lbl) lbl.textContent = wmOp.value + "%";
      refreshPreview();
    });

    document.getElementById("bpsBtnToggleCtrl").onclick = () => {
      const cp = document.getElementById("bpsCtrlPanel");
      if (cp) cp.style.display = cp.style.display === "none" ? "block" : "none";
    };
    document.getElementById("bpsBtnClose").onclick = () => {
      m.style.display = "none";
    };
    document.getElementById("bpsBtnPrint").onclick = () => {
      executeFinalPrint();
    };
    return m;
  }

  function readCfgFromModal() {
    return {
      subject: document.getElementById("bpsSubject")?.value || "",
      refNo: document.getElementById("bpsRefNo")?.value || "",
      date: document.getElementById("bpsDate")?.value || todayIso(),
      recipient: document.getElementById("bpsRecipient")?.value || "",
      notes: document.getElementById("bpsNotes")?.value || "",
      showHeader: document.getElementById("bpsShowHdr")?.checked !== false,
      showFooter: document.getElementById("bpsShowFtr")?.checked !== false,
      showWatermark: document.getElementById("bpsShowWm")?.checked !== false,
      wmOpacity: Number(document.getElementById("bpsWmOp")?.value || 9) / 100,
      orientation: document.getElementById("bpsOrient")?.value || "portrait",
      fontSize: Number(document.getElementById("bpsFont")?.value || 11.5),
      bodyHtml: _activeDoc ? _activeDoc.bodyHtml : "",
      extraStyles: _activeDoc ? _activeDoc.extraStyles : "",
    };
  }

  function refreshPreview() {
    const iframe = document.getElementById(PREVIEW_IFRAME_ID);
    if (!iframe || !_activeDoc) return;
    const cfg = readCfgFromModal();
    const html = buildOfficialA4Html(cfg);
    iframe.srcdoc = html;
    iframe.style.maxWidth = cfg.orientation === "landscape" ? "1060px" : "820px";
    iframe.style.height = cfg.orientation === "landscape" ? "760px" : "1120px";
  }

  function executeFinalPrint() {
    if (!_activeDoc) return;
    const cfg = readCfgFromModal();
    const finalHtml = buildOfficialA4Html(cfg);
    const jobName = String(_activeDoc.jobName || cfg.subject || "SeedOfSuccess_A4")
      .replace(/[^a-zA-Z0-9_\u0600-\u06FF-]+/g, "_")
      .slice(0, 60) || "SeedOfSuccess_A4";

    if (_origBridgePrint) {
      _origBridgePrint(finalHtml, jobName);
      return;
    }
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
      _bypassOnce = true;
      try { window.DaftarNativeBridge.printHtml(finalHtml, jobName); }
      finally { setTimeout(() => { _bypassOnce = false; }, 120); }
      return;
    }
    // Browser / desktop fallback
    const w = window.open("", "_blank");
    if (w) {
      w.document.open();
      w.document.write(finalHtml);
      w.document.close();
      setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
    } else if (typeof toast === "function") {
      toast("تعذر فتح نافذة الطباعة");
    }
  }

  function openEditor(opts) {
    const o = opts || {};
    const parsed = o.rawHtml ? extractBodyAndStyles(o.rawHtml) : { body: String(o.bodyHtml || ""), styles: String(o.extraStyles || "") };
    _activeDoc = {
      bodyHtml: parsed.body,
      extraStyles: parsed.styles,
      jobName: o.jobName || o.title || o.subject || "SeedOfSuccess_A4",
    };
    const m = ensureModal();
    document.getElementById("bpsSubject").value = o.subject || o.title || "تقرير / عرض رسمي";
    document.getElementById("bpsRefNo").value = o.refNo || ("SOS-" + todayIso().replace(/-/g, ""));
    document.getElementById("bpsDate").value = o.date || todayIso();
    document.getElementById("bpsRecipient").value = o.recipient || "";
    document.getElementById("bpsNotes").value = o.notes || "";
    document.getElementById("bpsShowHdr").checked = o.showHeader !== false;
    document.getElementById("bpsShowFtr").checked = o.showFooter !== false;
    document.getElementById("bpsShowWm").checked = o.showWatermark !== false;
    document.getElementById("bpsOrient").value = o.orientation === "landscape" ? "landscape" : "portrait";
    document.getElementById("bpsFont").value = String(o.fontSize || 11.5);
    m.style.display = "flex";
    refreshPreview();
  }

  function installHooks() {
    // Capture unwrapped original DaftarNativeBridge.printHtml ONCE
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
    // Wrap window.nativePrintElement ONCE (skip thermal receipts)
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
    _hookInstalled = true;
  }

  window.BithraPdfStudio = {
    version: "1.0.0",
    openEditor,
    buildOfficialA4Html,
    executeFinalPrint,
    installHooks,
    isHookInstalled: () => _hookInstalled,
  };

  // Alias so any existing button calling DaftarPrintEngine.openStudio opens the new unified editor
  window.DaftarPrintEngine = Object.assign(window.DaftarPrintEngine || {}, {
    openStudio: () => openEditor({
      subject: "نموذج معاينة وتحرير PDF الرسمي",
      refNo: "SOS-" + todayIso().replace(/-/g, ""),
      bodyHtml: `<div style="padding:18px 0;"><p style="font-size:13px;">هذا هو نموذج التحرير والمعاينة الرسمي على ورق <strong>A4</strong> لمكتب <strong>بذرة نجاح للخدمات والإستشارات الزراعية</strong>.</p><table><thead><tr><th>#</th><th>البيان / الصنف</th><th>الوحدة</th><th>الكمية</th><th>السعر</th></tr></thead><tbody><tr><td style="text-align:center;">1</td><td>نموذج صنف تجريبي</td><td style="text-align:center;">قطعة</td><td style="text-align:center;">1</td><td style="text-align:center;">0</td></tr></tbody></table></div>`,
      notes: "الأسعار شاملة التجهيز • العرض صالح لمدة 7 أيام من تاريخه.",
    }),
  });

  installHooks();
  setTimeout(installHooks, 150);
  setTimeout(installHooks, 800);
  setTimeout(installHooks, 2000);
})();
