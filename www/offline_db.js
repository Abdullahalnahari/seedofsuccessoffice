/*
 * دفتري — طبقة قاعدة البيانات المحلية الأوفلاين الكاملة (v3 - 100% Audited)
 * جميع الحقوق محفوظة © جلاكسي تك | GALAXY -TEK — 783303489
 */
(function () {
  "use strict";

  const DB_KEY = "daftar_offline_db_v1";
  // ECDSA P-256 Public Key ONLY — no private/shared secret inside APK
  const GN_LICENSE_PUBKEY_B64 = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEno/hiQfDMOyUBVtxl95HFLQikUCB3JsZCj9S+gvULBod3jVpOeb1elsdJgx/Ktc7UrzTziM9s8eXh7FDbj1lmg==";
  const TRIAL_DAYS = 365;
  const PLAN_LABELS = { M: "شهري", Y: "سنوي", L: "دائم مدى الحياة" };
  const APP_COPYRIGHT = "جميع الحقوق محفوظة © جلاكسي تك | GALAXY -TEK — تصميم وتطوير: 783303489";

  // --- Pure JS SHA-256 + HMAC ---
  function sha256Bytes(ascii) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    const mp = Math.pow, mw = mp(2, 32);
    let i, j, res = [], words = [], bitLen = ascii.length * 8;
    const hash = [], k = [];
    let pc = 0, isComp = {};
    for (let c = 2; pc < 64; c++) {
      if (!isComp[c]) {
        for (i = 0; i < 313; i += c) isComp[i] = c;
        hash[pc] = (mp(c, 0.5) * mw) | 0;
        k[pc++] = (mp(c, 1 / 3) * mw) | 0;
      }
    }
    ascii += "\x80";
    while (ascii.length % 64 - 56) ascii += "\x00";
    for (i = 0; i < ascii.length; i++) {
      j = ascii.charCodeAt(i);
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = (bitLen / mw) | 0;
    words[words.length] = bitLen;
    for (j = 0; j < words.length;) {
      const w = words.slice(j, j += 16), old = hash.slice(0);
      for (i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const t1 = hash[7]
          + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25))
          + ((e & hash[5]) ^ ((~e) & hash[6]))
          + k[i]
          + (w[i] = (i < 16) ? w[i] : (
            w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3))
            + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))
          ) | 0);
        const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((t1 + t2) | 0);
        hash[4] = (hash[4] + t1) | 0;
        hash.pop();
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + old[i]) | 0;
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j >= 0; j--) res.push((hash[i] >> (j * 8)) & 255);
    }
    return res;
  }
  function strToUtf8(s) { return unescape(encodeURIComponent(s)); }
  function hmacSha256Hex(keyStr, msgStr) {
    let key = strToUtf8(keyStr);
    const msg = strToUtf8(msgStr);
    if (key.length > 64) key = String.fromCharCode.apply(null, sha256Bytes(key));
    while (key.length < 64) key += "\x00";
    let o = "", ix = "";
    for (let i = 0; i < 64; i++) {
      const c = key.charCodeAt(i);
      o += String.fromCharCode(c ^ 0x5c);
      ix += String.fromCharCode(c ^ 0x36);
    }
    const inner = String.fromCharCode.apply(null, sha256Bytes(ix + msg));
    return sha256Bytes(o + inner).map((b) => (b + 256).toString(16).slice(1)).join("").toUpperCase();
  }

  function todayStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function nowIso() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  function randHex(n) {
    let s = "";
    for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 16).toString(16).toUpperCase();
    return s;
  }
  function _tsOf(x) {
    return String((x && (x.updated_at || x.created_at || x.date)) || "");
  }
  function sortDescByModified(arr) {
    return arr.slice().sort((a, b) => {
      const ta = _tsOf(a), tb = _tsOf(b);
      if (ta !== tb) return tb.localeCompare(ta);
      return Number(b.id || 0) - Number(a.id || 0);
    });
  }
  function touchParty(db, partyId) {
    const pid = Number(partyId || 0);
    if (!pid) return;
    const p = (db.parties || []).find((x) => Number(x.id) === pid);
    if (p) p.updated_at = nowIso();
  }
  function sortAscByModified(arr) {
    return arr.slice().sort((a, b) => {
      const ta = _tsOf(a), tb = _tsOf(b);
      if (ta !== tb) return ta.localeCompare(tb);
      return Number(a.id || 0) - Number(b.id || 0);
    });
  }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function defaultDb() {
    const t = todayStr();
    return {
      seq: { parties: 1, transactions: 1, products: 34, invoices: 1, invoice_items: 1, expenses: 1, installments: 1, network_cards: 1, network_card_logs: 1, quotations: 1, supplier_bills: 1, warehouses: 3, warehouse_transfers: 1, distributors: 1, distributor_ops: 1, currencies: 4, users: 2, audit_logs: 1, stocktake_records: 1, hr_employees: 1, hr_attendance: 1, hr_leaves: 1, hr_advances: 1, hr_deductions: 1, hr_payroll: 1, hr_assets: 1 },
      settings: {
        shop_name: "مكتب بذرة نجاح للخدمات والإستشارات الزراعية",
        owner_name: "مركز بذرة نجاح",
        owner_phone: "771990741",
        phone: "771990741 - 716675320",
        address: "صنعاء - شملان، خلف مصنع مياه صنعاء، جوار صالة بارتي",
        shop_logo: "./bithra-logo.png",
        currency: "ر.ي",
        invoice_footer: "استلمت البضاعة سليمة البضاعة لا ترد ولا تستبدل بعد خروجها — صنعاء شملان جوار مصنع مياه صنعاء • هاتف: +967 771990741 • info@seedofsuccess.com • www.seedofsuccess.com",
        auth_enabled: "1",
        device_id: "GN-" + randHex(4) + "-" + randHex(4),
        license_status: "trial",
        license_plan: "مجاني (سنة كاملة)",
        license_key: "",
        license_owner: "",
        license_expires_at: "",
        trial_started_at: t,
        payment_info: "محفظة جيب: 734579637\nمحفظة كاش / جوالي / فلوسك: 783303489\nللتأكيد وإرسال سند التحويل: واتساب 734579637 (اتصال: 783303489)",
        plan_prices: "شهري: 500 ر.ي | سنوي: 5,000 ر.ي | دائم مدى الحياة: 30,000 ر.ي",
        app_download_url: "https://github.com/Abdullahalnahari/daftar-app/releases/latest",
      },
      currencies: [
        { id: 1, code: "YER", name: "ريال يمني", symbol: "ر.ي", rate_to_base: 1, is_base: 1 },
        { id: 2, code: "SAR", name: "ريال سعودي", symbol: "ر.س", rate_to_base: 140, is_base: 0 },
        { id: 3, code: "USD", name: "دولار أمريكي", symbol: "$", rate_to_base: 530, is_base: 0 },
        { id: 4, code: "AED", name: "درهم إماراتي", symbol: "د.إ", rate_to_base: 144, is_base: 0 },
        { id: 5, code: "KWD", name: "دينار كويتي", symbol: "د.ك", rate_to_base: 1720, is_base: 0 },
        { id: 6, code: "QAR", name: "ريال قطري", symbol: "ر.ق", rate_to_base: 145, is_base: 0 },
        { id: 7, code: "BHD", name: "دينار بحريني", symbol: "د.ب", rate_to_base: 1405, is_base: 0 },
        { id: 8, code: "OMR", name: "ريال عماني", symbol: "ر.ع", rate_to_base: 1375, is_base: 0 },
        { id: 9, code: "EGP", name: "جنيه مصري", symbol: "ج.م", rate_to_base: 11, is_base: 0 },
        { id: 10, code: "JOD", name: "دينار أردني", symbol: "د.أ", rate_to_base: 748, is_base: 0 },
        { id: 11, code: "IQD", name: "دينار عراقي", symbol: "د.ع", rate_to_base: 0.4, is_base: 0 },
        { id: 12, code: "LBP", name: "ليرة لبنانية", symbol: "ل.ل", rate_to_base: 0.006, is_base: 0 },
        { id: 13, code: "SYP", name: "ليرة سورية", symbol: "ل.س", rate_to_base: 0.04, is_base: 0 },
        { id: 14, code: "SDG", name: "جنيه سوداني", symbol: "ج.س", rate_to_base: 0.88, is_base: 0 },
        { id: 15, code: "MAD", name: "درهم مغربي", symbol: "د.م", rate_to_base: 53, is_base: 0 },
        { id: 16, code: "TND", name: "دينار تونسي", symbol: "د.ت", rate_to_base: 170, is_base: 0 },
        { id: 17, code: "DZD", name: "دينار جزائري", symbol: "د.ج", rate_to_base: 3.95, is_base: 0 },
        { id: 18, code: "EUR", name: "يورو أوروبي", symbol: "€", rate_to_base: 575, is_base: 0 },
        { id: 19, code: "GBP", name: "جنيه إسترليني", symbol: "£", rate_to_base: 672, is_base: 0 },
        { id: 20, code: "CHF", name: "فرنك سويسري", symbol: "CHF", rate_to_base: 600, is_base: 0 },
        { id: 21, code: "TRY", name: "ليرة تركية", symbol: "₺", rate_to_base: 15, is_base: 0 },
        { id: 22, code: "SEK", name: "كرونة سويدية", symbol: "kr", rate_to_base: 50, is_base: 0 },
        { id: 23, code: "NOK", name: "كرونة نرويجية", symbol: "kr", rate_to_base: 48, is_base: 0 },
        { id: 24, code: "RUB", name: "روبل روسي", symbol: "₽", rate_to_base: 5.5, is_base: 0 },
        { id: 25, code: "CNY", name: "يوان صيني", symbol: "¥", rate_to_base: 73, is_base: 0 },
      ],
      parties: [],
      transactions: [],
      products: [{"id": 1, "name": "بيت محمي 12*10 ارتفاع 3.8", "code": "BN-001", "sku": "BN-001", "category": "خضيره دواجن", "unit": "عدد", "cost_price": 1450000, "sale_price": 1750000, "stock_qty": 1, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 2, "name": "قوس جانبي قطر 60 ملم طول القوس 3.10 م", "code": "BN-002", "sku": "BN-002", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 8500, "sale_price": 11000, "stock_qty": 6, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 3, "name": "قوس علوي قطر 60 ملم طول القوس 3.10 م", "code": "BN-003", "sku": "BN-003", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 9000, "sale_price": 11500, "stock_qty": 18, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 4, "name": "محامل أبواب قطر 60 ملم 10", "code": "BN-004", "sku": "BN-004", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 12000, "sale_price": 15500, "stock_qty": 2, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 5, "name": "حاملة محاصيل قطر 26.7 ملم 10 متر", "code": "BN-005", "sku": "BN-005", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 7500, "sale_price": 9800, "stock_qty": 4, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 6, "name": "حاملة وسطية محاصيل قطر 26.7 ملم صغير", "code": "BN-006", "sku": "BN-006", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 1200, "sale_price": 1800, "stock_qty": 96, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 7, "name": "دعامة جانبية قطر 32 ملم 2.35 م", "code": "BN-007", "sku": "BN-007", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 4800, "sale_price": 6200, "stock_qty": 6, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 8, "name": "تقوية (دعامة) كبيرة مائلة قطر 32 ملم 2 م", "code": "BN-008", "sku": "BN-008", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 4200, "sale_price": 5500, "stock_qty": 6, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 9, "name": "مقابض مع البراغيث 2 هنش", "code": "BN-009", "sku": "BN-009", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 350, "sale_price": 600, "stock_qty": 40, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 10, "name": "مقابض مع البراغيث 1 هنش", "code": "BN-010", "sku": "BN-010", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 250, "sale_price": 450, "stock_qty": 30, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 11, "name": "مصد رياح علوي كبير قطر 32 ملم", "code": "BN-011", "sku": "BN-011", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 5200, "sale_price": 6800, "stock_qty": 8, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 12, "name": "ماسورة مداد بطول 2.5 م قطر 32 ملم", "code": "BN-012", "sku": "BN-012", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 4600, "sale_price": 6000, "stock_qty": 12, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 13, "name": "ماسورة مداد بطول 2 م قطر 32 ملم", "code": "BN-013", "sku": "BN-013", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 3800, "sale_price": 5000, "stock_qty": 8, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 14, "name": "مصلب ربط الأقواس سماكة 2 ملم", "code": "BN-014", "sku": "BN-014", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 950, "sale_price": 1400, "stock_qty": 36, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 15, "name": "قاعدة أرضية لتثبيت الأقواس قطر 55 ملم طول 50 سم وبسماكة 2 ملم", "code": "BN-015", "sku": "BN-015", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 2200, "sale_price": 3000, "stock_qty": 12, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 16, "name": "سلك 14 ملم جديد", "code": "BN-016", "sku": "BN-016", "category": "خضيره دواجن", "unit": "كيلو جرام", "cost_price": 1800, "sale_price": 2400, "stock_qty": 20, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 17, "name": "زقاق مثبت الغطاء دوران على البيت المحمي بالمتر", "code": "BN-017", "sku": "BN-017", "category": "خضيره دواجن", "unit": "قطعة", "cost_price": 1100, "sale_price": 1600, "stock_qty": 75, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 18, "name": "بيت محمي أردني كامل 42*9 م (صنع خارجي الأردن)", "code": "BN-101", "sku": "BN-101", "category": "بيوت محمية أردني", "unit": "بيت محمي", "cost_price": 2450000, "sale_price": 2950000, "stock_qty": 9, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 19, "name": "قوس جانبي قطر 60 ملم طول القوس 3.10 م (أردني)", "code": "BN-102", "sku": "BN-102", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 8800, "sale_price": 11200, "stock_qty": 324, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 20, "name": "قوس علوي قطر 60 ملم طول القوس 3.10 م (أردني)", "code": "BN-103", "sku": "BN-103", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 9200, "sale_price": 11800, "stock_qty": 324, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 21, "name": "حامل أبواب قطر 60 ملم 7 متر و20 سم", "code": "BN-104", "sku": "BN-104", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 16500, "sale_price": 21000, "stock_qty": 18, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 22, "name": "حاملة محاصيل قطر 26.7 ملم 6.80 م", "code": "BN-105", "sku": "BN-105", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 6200, "sale_price": 8200, "stock_qty": 144, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 23, "name": "حاملة وسطية محاصيل قطر 26.7 ملم صغير (أردني)", "code": "BN-106", "sku": "BN-106", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 1300, "sale_price": 1900, "stock_qty": 144, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 24, "name": "دعامة جانبية قطر 32 ملم 2.35 م (أردني)", "code": "BN-107", "sku": "BN-107", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 4900, "sale_price": 6400, "stock_qty": 36, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 25, "name": "تقوية (دعامة) كبيرة مائلة قطر 32 ملم 2 م (أردني)", "code": "BN-108", "sku": "BN-108", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 4300, "sale_price": 5600, "stock_qty": 72, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 26, "name": "مقابض مع البراغيث 2 هنش (أردني)", "code": "BN-109", "sku": "BN-109", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 380, "sale_price": 650, "stock_qty": 850, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 27, "name": "مقابض مع البراغيث 1 هنش (أردني)", "code": "BN-110", "sku": "BN-110", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 280, "sale_price": 480, "stock_qty": 144, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 28, "name": "مصد رياح علوي كبير قطر 32 ملم (أردني)", "code": "BN-111", "sku": "BN-111", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 5400, "sale_price": 7000, "stock_qty": 54, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 29, "name": "ماسورة مداد بطول 2.5 م قطر 32 ملم (أردني)", "code": "BN-112", "sku": "BN-112", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 4700, "sale_price": 6100, "stock_qty": 675, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 30, "name": "ماسورة مداد بطول 2 م قطر 32 ملم (أردني)", "code": "BN-113", "sku": "BN-113", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 3900, "sale_price": 5100, "stock_qty": 90, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 31, "name": "مصلب ربط الأقواس (أردني)", "code": "BN-114", "sku": "BN-114", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 1000, "sale_price": 1450, "stock_qty": 486, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 32, "name": "قاعدة أرضية لتثبيت الأقواس ف", "code": "BN-115", "sku": "BN-115", "category": "بيوت محمية أردني", "unit": "قطعة", "cost_price": 2300, "sale_price": 3100, "stock_qty": 324, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}, {"id": 33, "name": "سلك مستخدم نظيف", "code": "BN-116", "sku": "BN-116", "category": "بيوت محمية أردني", "unit": "كيلو جرام", "cost_price": 1300, "sale_price": 1850, "stock_qty": 315, "min_stock": 2, "notes": "تسعير تجريبي — يرجى تعديله بالسعر الفعلي"}],
      invoices: [],
      invoice_items: [],
      expenses: [],
      installments: [],
      network_cards: [],
      network_card_logs: [],
      quotations: [],
      supplier_bills: [],
      warehouses: [
        { id: 1, name: "المحل الرئيسي", is_default: 1 },
        { id: 2, name: "المخزن", is_default: 0 },
      ],
      warehouse_transfers: [],
      distributors: [],
      distributor_ops: [],
      users: [{ id: 1, username: "admin", display_name: "المدير العام", role: "admin", pin: "1234", active: 1, created_at: nowIso() }],
      audit_logs: [],
      stocktake_records: [],
      hr_employees: [],
      hr_attendance: [],
      hr_leaves: [],
      hr_advances: [],
      hr_deductions: [],
      hr_payroll: [],
      hr_assets: [],
      deleted_records: [],
    };
  }

  function hasNativeBridge() {
    return typeof window !== "undefined" && window.DaftarNativeBridge && typeof window.DaftarNativeBridge.loadDb === "function";
  }

  function normalizeDb(parsed) {
    if (!parsed.seq) parsed.seq = defaultDb().seq;
    if (!Array.isArray(parsed.currencies) || !parsed.currencies.length) parsed.currencies = defaultDb().currencies;
    if (!Array.isArray(parsed.audit_logs)) parsed.audit_logs = [];
    if (!Array.isArray(parsed.users)) parsed.users = [];
    if (parsed.settings) parsed.settings.auth_enabled = "1";
    if (parsed.users.length === 0) {
      parsed.users.push({
        id: 1,
        username: "admin",
        display_name: (parsed.settings && parsed.settings.owner_name) || "المدير العام",
        role: "admin",
        pin: "1234",
        active: 1,
        created_at: nowIso(),
      });
      if (parsed.seq && (Number(parsed.seq.users) || 1) < 2) parsed.seq.users = 2;
    }
    if (!Array.isArray(parsed.expenses)) parsed.expenses = [];
    if (!Array.isArray(parsed.invoices)) parsed.invoices = [];
    if (!Array.isArray(parsed.invoice_items)) parsed.invoice_items = [];
    if (!Array.isArray(parsed.products)) parsed.products = [];
    if (!Array.isArray(parsed.transactions)) parsed.transactions = [];
    if (parsed.settings) {
      if (!parsed.settings.app_download_url || parsed.settings.app_download_url.includes("daftar-apk/releases")) parsed.settings.app_download_url = "https://github.com/Abdullahalnahari/daftar-app/releases/latest";
      if (!parsed.settings.plan_prices || parsed.settings.plan_prices.includes("3,000")) {
        parsed.settings.plan_prices = "شهري: 500 ر.ي | سنوي: 5,000 ر.ي | دائم مدى الحياة: 30,000 ر.ي";
      }
      if (!parsed.settings.payment_info || parsed.settings.payment_info.includes("الكريمي")) {
        parsed.settings.payment_info = "محفظة جيب: 734579637\nمحفظة كاش / جوالي / فلوسك: 783303489\nللتأكيد وإرسال سند التحويل: واتساب 734579637 (اتصال: 783303489)";
      }
      if (parsed.settings.payment_info && parsed.settings.payment_info.includes("واتساب 783303489")) {
        parsed.settings.payment_info = parsed.settings.payment_info.replace("واتساب 783303489", "واتساب 734579637 (اتصال: 783303489)");
      }
      if (parsed.settings.license_status !== "active" && (!parsed.settings.license_plan || parsed.settings.license_plan.includes("14"))) {
        parsed.settings.license_plan = "مجاني (سنة كاملة)";
      }
    }
    if (!Array.isArray(parsed.expenses)) parsed.expenses = [];
    if (!Array.isArray(parsed.installments)) parsed.installments = [];
    if (!Array.isArray(parsed.network_cards)) parsed.network_cards = [];
    if (!Array.isArray(parsed.network_card_logs)) parsed.network_card_logs = [];
    if (!Array.isArray(parsed.quotations)) parsed.quotations = [];
    if (!Array.isArray(parsed.supplier_bills)) parsed.supplier_bills = [];
    if (!Array.isArray(parsed.warehouses) || !parsed.warehouses.length) {
      parsed.warehouses = [
        { id: 1, name: "المحل الرئيسي", is_default: 1 },
        { id: 2, name: "المخزن", is_default: 0 },
      ];
    }
    if (!Array.isArray(parsed.warehouse_transfers)) parsed.warehouse_transfers = [];
    if (!Array.isArray(parsed.distributors)) parsed.distributors = [];
    if (!Array.isArray(parsed.distributor_ops)) parsed.distributor_ops = [];
    if (!parsed.seq) parsed.seq = {};
    ["stocktake_records", "hr_employees", "hr_attendance", "hr_leaves", "hr_advances", "hr_deductions", "hr_payroll", "hr_assets", "deleted_records"].forEach((k) => {
      if (!Array.isArray(parsed[k])) parsed[k] = [];
    });
    ["installments", "network_cards", "network_card_logs", "expenses", "quotations", "supplier_bills", "warehouses", "warehouse_transfers", "distributors", "distributor_ops", "stocktake_records", "hr_employees", "hr_attendance", "hr_leaves", "hr_advances", "hr_deductions", "hr_payroll", "hr_assets"].forEach((k) => {
      if (!parsed.seq[k]) parsed.seq[k] = 1;
    });
    return parsed;
  }

  function loadDb() {
    // 1. Prefer real atomic Android internal file (DaftarNativeBridge)
    try {
      if (hasNativeBridge()) {
        const nraw = window.DaftarNativeBridge.loadDb();
        if (nraw && nraw.length > 5) {
          const parsed = JSON.parse(nraw);
          if (parsed && parsed.settings && Array.isArray(parsed.parties)) {
            return normalizeDb(parsed);
          }
        }
      }
    } catch (e) {}
    // 2. Fallback to localStorage (plain browser testing / first migration)
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.settings && Array.isArray(parsed.parties)) {
          const norm = normalizeDb(parsed);
          if (hasNativeBridge()) {
            try { window.DaftarNativeBridge.saveDb(JSON.stringify(norm)); } catch (e) {}
          }
          return norm;
        }
      }
    } catch (e) {}
    const d = defaultDb();
    saveDb(d);
    return d;
  }

  function saveDb(d) {
    const raw = JSON.stringify(d);
    if (hasNativeBridge()) {
      const ok = window.DaftarNativeBridge.saveDb(raw);
      if (!ok) {
        if (typeof toast === "function") toast("خطأ: تعذر حفظ البيانات في ذاكرة التطبيق!");
        throw new Error("فشل الحفظ في الذاكرة الداخلية للتطبيق");
      }
      // Keep a best-effort mirror only if small (< 2 MB)
      if (raw.length < 2000000) {
        try { localStorage.setItem(DB_KEY, raw); } catch (e) {}
      }
      return true;
    }
    localStorage.setItem(DB_KEY, raw);
    return true;
  }

  // Native Print / Save-as-PDF helper (uses Android PrintManager inside APK!)
  window.nativePrintElement = function (elOrHtml, title, thermal) {
    const content = typeof elOrHtml === "string"
      ? elOrHtml
      : (elOrHtml ? elOrHtml.innerHTML : "");
    if (!content) return false;
    const widthCss = thermal ? "max-width:78mm;margin:0 auto;font-size:11px;" : "max-width:190mm;margin:0 auto;font-size:13px;";
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${title || "دفتري"}</title>
      <style>
        body { font-family: Tahoma, Arial, sans-serif; direction: rtl; color: #0f172a; background: #fff; margin: 10px; ${widthCss} }
        .no-print, button, .modal-footer, .btn-icon { display: none !important; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: right; font-size: 12px; }
        th { background: #f1f5f9; }
        .doc-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f766e; padding-bottom: 8px; margin-bottom: 10px; }
        .doc-header-logo { width: 58px; height: 58px; object-fit: cover; border-radius: 10px; }
        .doc-header-name { font-size: 18px; font-weight: 800; color: #0f766e; }
        .text-debit { color: #b91c1c; font-weight: 700; }
        .text-credit { color: #047857; font-weight: 700; }
        .inv-summary { border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px; margin-top: 8px; }
        .badge { display: inline-block; padding: 2px 6px; border-radius: 6px; background: #e2e8f0; font-size: 11px; }
      </style></head><body>${content}
      </body></html>`;
    if (!thermal && window.DaftarPrintEngine && typeof window.DaftarPrintEngine.applyToRawHtml === "function") {
      html = window.DaftarPrintEngine.applyToRawHtml(html, title || "daftar_report", false);
    }
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.printHtml === "function") {
      window.DaftarNativeBridge.printHtml(html, title || "daftar_report");
      return true;
    }
    return false;
  };
  function nextId(db, table) {
    db.seq[table] = (db.seq[table] || 1);
    return db.seq[table]++;
  }
  function logAudit(db, action, entity, entityId, details) {
    let uname = "النظام";
    try {
      const uid = Number((db && db.settings && db.settings.active_user_id) || 0);
      const users = (db && Array.isArray(db.users)) ? db.users : [];
      const found = uid ? users.find((u) => Number(u.id) === uid) : null;
      if (found) {
        uname = String(found.display_name || found.username || "مستخدم").trim();
      } else if (db && db.settings && db.settings.owner_name) {
        uname = String(db.settings.owner_name).trim();
      }
    } catch (e) {}
    if (!Array.isArray(db.audit_logs)) db.audit_logs = [];
    db.audit_logs.unshift({
      id: nextId(db, "audit_logs"),
      username: uname,
      action, entity, entity_id: String(entityId || ""),
      details: details || "",
      created_at: nowIso(),
    });
    if (db.audit_logs.length > 500) db.audit_logs.length = 500;
  }

  function currSym(db, cid) {
    const c = db.currencies.find((x) => Number(x.id) === Number(cid || 1));
    return c ? c.symbol : (db.settings.currency || "ر.ي");
  }

  function partyBalance(db, p) {
    const openAmt = Number(p.opening_balance || 0);
    const openCid = Number(p.opening_currency_id || p.currency_id || 1);
    let bal = p.opening_type === "credit" ? -openAmt : openAmt;
    let debit = p.opening_type === "credit" ? 0 : openAmt;
    let credit = p.opening_type === "credit" ? openAmt : 0;
    const byCurr = {};
    const totByCurr = {};
    const ensureCur = (sym) => {
      if (!totByCurr[sym]) totByCurr[sym] = { debit: 0, credit: 0, balance: 0 };
    };
    if (openAmt !== 0) {
      const sym = currSym(db, openCid);
      ensureCur(sym);
      const delta = p.opening_type === "credit" ? -openAmt : openAmt;
      byCurr[sym] = round2((byCurr[sym] || 0) + delta);
      totByCurr[sym].balance = round2(totByCurr[sym].balance + delta);
      if (p.opening_type === "credit") totByCurr[sym].credit = round2(totByCurr[sym].credit + openAmt);
      else totByCurr[sym].debit = round2(totByCurr[sym].debit + openAmt);
    }
    for (const tx of db.transactions) {
      if (Number(tx.party_id) !== Number(p.id)) continue;
      const amt = Number(tx.amount || 0);
      const sym = currSym(db, tx.currency_id);
      ensureCur(sym);
      if (tx.direction === "debit") {
        bal += amt; debit += amt;
        byCurr[sym] = round2((byCurr[sym] || 0) + amt);
        totByCurr[sym].debit = round2(totByCurr[sym].debit + amt);
        totByCurr[sym].balance = round2(totByCurr[sym].balance + amt);
      } else {
        bal -= amt; credit += amt;
        byCurr[sym] = round2((byCurr[sym] || 0) - amt);
        totByCurr[sym].credit = round2(totByCurr[sym].credit + amt);
        totByCurr[sym].balance = round2(totByCurr[sym].balance - amt);
      }
    }
    return {
      balance: round2(bal),
      total_debit: round2(debit),
      total_credit: round2(credit),
      balances_by_currency: byCurr,
      totals_by_currency: totByCurr,
      currency_symbol: currSym(db, openCid),
    };
  }

  function buildStatement(db, p) {
    const openAmt = Number(p.opening_balance || 0);
    const openCid = Number(p.opening_currency_id || p.currency_id || 1);
    const openSym = currSym(db, openCid);
    const runningByCurr = {};
    const rows = [];
    if (openAmt !== 0) {
      const isCreditOpen = p.opening_type === "credit";
      runningByCurr[openSym] = isCreditOpen ? -openAmt : openAmt;
      rows.push({
        id: 0,
        date: (p.created_at || todayStr()).slice(0, 10),
        created_at: p.created_at || todayStr(),
        tx_type: isCreditOpen ? "opening_credit" : "opening_debit",
        direction: isCreditOpen ? "credit" : "debit",
        amount: round2(openAmt),
        description: "رصيد افتتاحي (" + openSym + ")",
        debit: isCreditOpen ? 0 : round2(openAmt),
        credit: isCreditOpen ? round2(openAmt) : 0,
        running_balance: round2(runningByCurr[openSym]),
        payment_method: "",
        currency_symbol: openSym,
        currency_id: openCid,
      });
    }

    const txs = db.transactions
      .filter((t) => Number(t.party_id) === Number(p.id))
      .sort((a, b) => (a.date || "").localeCompare(b.date || "") || Number(a.id) - Number(b.id));

    for (const t of txs) {
      const amt = Number(t.amount || 0);
      const isDebit = t.direction === "debit";
      const sym = currSym(db, t.currency_id);
      runningByCurr[sym] = round2((runningByCurr[sym] || 0) + (isDebit ? amt : -amt));
      rows.push({
        id: t.id,
        date: t.date || todayStr(),
        created_at: t.created_at || t.date || todayStr(),
        tx_type: t.tx_type || (isDebit ? "debit" : "credit"),
        direction: isDebit ? "debit" : "credit",
        amount: round2(amt),
        description: t.description || t.notes || "",
        debit: isDebit ? round2(amt) : 0,
        credit: isDebit ? 0 : round2(amt),
        running_balance: runningByCurr[sym],
        payment_method: t.payment_method || "",
        currency_symbol: sym,
      });
    }
    return rows;
  }

  function licenseInfo(db) {
    const s = db.settings;
    let status = s.license_status || "trial";
    let daysLeft = 0;
    const today = new Date(todayStr() + "T00:00:00Z");
    if (status === "active") {
      if (s.license_expires_at) {
        const exp = new Date(s.license_expires_at.slice(0, 10) + "T00:00:00Z");
        daysLeft = Math.floor((exp - today) / 86400000);
        if (daysLeft < 0) { status = "expired"; daysLeft = 0; }
      } else {
        // Lifetime license (no expiry date) stays active!
        daysLeft = 99999;
      }
    } else {
      const ts = new Date((s.trial_started_at || todayStr()).slice(0, 10) + "T00:00:00Z");
      const elapsed = Math.floor((today - ts) / 86400000);
      daysLeft = Math.max(0, TRIAL_DAYS - elapsed);
      status = daysLeft > 0 ? "trial" : "expired";
    }
    const _ts = new Date((s.trial_started_at || todayStr()).slice(0, 10) + "T00:00:00Z");
    const elapsedDays = Math.max(0, Math.floor((today - _ts) / 86400000));
    const showActivation = (status === "active" || status === "expired" || elapsedDays >= TRIAL_DAYS);
    return {
      status,
      show_activation: showActivation,
      elapsed_days: elapsedDays,
      device_id: s.device_id,
      plan: s.license_plan || "مجاني (سنة كاملة)",
      license_owner: s.license_owner || "",
      license_phone: s.license_phone || "",
      license_address: s.license_address || "",
      expires_at: status === "active" ? s.license_expires_at : "",
      trial_started_at: s.trial_started_at,
      days_left: daysLeft,
      payment_info: s.payment_info || "",
      plan_prices: s.plan_prices || "",
      owner_phone: s.owner_phone || "783303489",
      copyright: APP_COPYRIGHT,
    };
  }

  function b64UrlToUtf8(b64u) {
    let s = String(b64u || "").replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }


  const GN_ECDSA_PUBKEY_B64 = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEno/hiQfDMOyUBVtxl95HFLQikUCB3JsZCj9S+gvULBod3jVpOeb1elsdJgx/Ktc7UrzTziM9s8eXh7FDbj1lmg==";

  function b64UrlToBytes(b64u) {
    let s = String(b64u || "").replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function derSigToP1363(der) {
    // Converts ASN.1 DER ECDSA signature (0x30 len 0x02 rLen R 0x02 sLen S) to 64-byte raw r||s
    if (!der || der.length < 8 || der[0] !== 0x30) return null;
    let off = 2;
    if (der[1] & 0x80) off = 2 + (der[1] & 0x7f);
    if (der[off] !== 0x02) return null;
    const rLen = der[off + 1];
    let r = der.slice(off + 2, off + 2 + rLen);
    off = off + 2 + rLen;
    if (der[off] !== 0x02) return null;
    const sLen = der[off + 1];
    let s = der.slice(off + 2, off + 2 + sLen);
    while (r.length > 32 && r[0] === 0) r = r.slice(1);
    while (s.length > 32 && s[0] === 0) s = s.slice(1);
    if (r.length > 32 || s.length > 32) return null;
    const out = new Uint8Array(64);
    out.set(r, 32 - r.length);
    out.set(s, 64 - s.length);
    return out;
  }

  async function verifyEcdsaWebCrypto(payloadB64, sigB64) {
    if (!window.crypto || !window.crypto.subtle) return false;
    try {
      const spkiBin = atob(GN_ECDSA_PUBKEY_B64);
      const spki = new Uint8Array(spkiBin.length);
      for (let i = 0; i < spkiBin.length; i++) spki[i] = spkiBin.charCodeAt(i);
      const key = await window.crypto.subtle.importKey(
        "spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]
      );
      const rawSig = derSigToP1363(b64UrlToBytes(sigB64));
      if (!rawSig) return false;
      const data = new TextEncoder().encode(String(payloadB64 || ""));
      return await window.crypto.subtle.verify(
        { name: "ECDSA", hash: { name: "SHA-256" } }, key, rawSig, data
      );
    } catch (e) {
      return false;
    }
  }

  async function verifyKeyAsync(deviceId, key) {
    const raw = String(key || "").trim().replace(/\s+/g, "");
    const parts = raw.split(".");
    if (parts.length !== 3 || parts[0] !== "GNEC1") {
      return [false, "صيغة مفتاح التفعيل غير صالحة — يتطلب مفتاحاً موقعاً رقمياً (GNEC1)"];
    }
    const [, payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return [false, "مفتاح التفعيل ناقص"];

    let sigValid = false;
    if (hasNativeBridge() && typeof window.DaftarNativeBridge.verifyEcdsaLicense === "function") {
      try { sigValid = !!window.DaftarNativeBridge.verifyEcdsaLicense(payloadB64, sigB64); } catch (e) { sigValid = false; }
    } else if (window.crypto && window.crypto.subtle) {
      sigValid = await verifyEcdsaWebCrypto(payloadB64, sigB64);
    } else {
      return [false, "المتصفح لا يدعم التحقق الرقمي ECDSA — افتح التطبيق داخل الأندرويد (APK)"];
    }
    if (!sigValid) return [false, "توقيع المفتاح غير صحيح أو تم التعديل عليه"];

    let payload = null;
    try { payload = JSON.parse(b64UrlToUtf8(payloadB64)); } catch (e) { return [false, "بيانات الترخيص تالفة"]; }
    const devNorm = String(deviceId || "").trim().toUpperCase();
    const keyDev = String(payload.d || "").trim().toUpperCase();
    if (!keyDev || keyDev !== devNorm) {
      return [false, `مفتاح التفعيل مخصص لجهاز آخر (${keyDev || "-"})`];
    }
    const plan = String(payload.p || "").toUpperCase();
    if (!PLAN_LABELS[plan]) return [false, "نوع الباقة غير صالح"];
    const expFmt = String(payload.e || "").trim();
    if (expFmt && !/^\d{4}-\d{2}-\d{2}$/.test(expFmt)) return [false, "تاريخ الانتهاء غير صالح"];
    if (expFmt && expFmt < todayStr()) return [false, "مفتاح التفعيل منتهي الصلاحية"];
    return [true, {
      plan_label: PLAN_LABELS[plan],
      expires_at: expFmt,
      customer_name: String(payload.n || "").trim(),
      customer_phone: String(payload.ph || "").trim(),
      customer_address: String(payload.a || "").trim(),
      issued_at: String(payload.i || "").trim(),
    }];
  }

  function verifyKey(deviceId, key) {
    const raw = String(key || "").trim().replace(/\s+/g, "");
    const parts = raw.split(".");
    if (parts.length !== 3 || parts[0] !== "GNEC1") {
      return [false, "صيغة مفتاح التفعيل غير صالحة — يتطلب مفتاحاً موقعاً رقمياً (GNEC1)"];
    }
    const [, payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return [false, "مفتاح التفعيل ناقص"];
    if (!hasNativeBridge() || typeof window.DaftarNativeBridge.verifyEcdsaLicense !== "function") {
      return [false, "التحقق الرقمي ECDSA P-256 يتطلب تطبيق الأندرويد (v35+)"];
    }
    let sigValid = false;
    try {
      sigValid = !!window.DaftarNativeBridge.verifyEcdsaLicense(payloadB64, sigB64);
    } catch (e) { sigValid = false; }
    if (!sigValid) {
      return [false, "توقيع المفتاح غير صحيح أو تم التعديل عليه"];
    }
    let payload = null;
    try {
      payload = JSON.parse(b64UrlToUtf8(payloadB64));
    } catch (e) {
      return [false, "بيانات الترخيص تالفة"];
    }
    const devNorm = String(deviceId || "").trim().toUpperCase();
    const keyDev = String(payload.d || "").trim().toUpperCase();
    if (!keyDev || keyDev !== devNorm) {
      return [false, `مفتاح التفعيل مخصص لجهاز آخر (${keyDev || "-"})`];
    }
    const plan = String(payload.p || "").toUpperCase();
    if (!PLAN_LABELS[plan]) return [false, "نوع الباقة غير صالح"];
    const expFmt = String(payload.e || "").trim();
    if (expFmt && !/^\d{4}-\d{2}-\d{2}$/.test(expFmt)) return [false, "تاريخ الانتهاء غير صالح"];
    if (expFmt && expFmt < todayStr()) return [false, "مفتاح التفعيل منتهي الصلاحية"];
    return [true, {
      plan_label: PLAN_LABELS[plan],
      expires_at: expFmt,
      customer_name: String(payload.n || "").trim(),
      customer_phone: String(payload.ph || "").trim(),
      customer_address: String(payload.a || "").trim(),
      issued_at: String(payload.i || "").trim(),
    }];
  }

  function resolveSaleReturnUnitCost(db, productId, originalInvoiceId, fallbackCost) {
    const pid = Number(productId || 0);
    const origId = Number(originalInvoiceId || 0);
    if (origId && pid) {
      const origInv = (db.invoices || []).find((x) => x && !x.deleted_at && Number(x.id) === origId && x.type === "sale");
      if (origInv) {
        const origLine = (db.invoice_items || []).find((x) => Number(x.invoice_id) === origId && Number(x.product_id) === pid);
        if (origLine && origLine.unit_cost !== undefined && origLine.unit_cost !== null && !Number.isNaN(Number(origLine.unit_cost))) {
          return round2(Number(origLine.unit_cost));
        }
      }
    }
    if (pid) {
      const saleMap = {};
      for (const inv of (db.invoices || [])) {
        if (inv && !inv.deleted_at && inv.type === "sale") saleMap[Number(inv.id)] = inv;
      }
      const candidates = (db.invoice_items || [])
        .filter((it) => {
          const inv = saleMap[Number(it.invoice_id)];
          return inv && Number(it.product_id) === pid && it.unit_cost !== undefined && it.unit_cost !== null && !Number.isNaN(Number(it.unit_cost));
        })
        .sort((a, b) => {
          const ia = saleMap[Number(a.invoice_id)];
          const ib = saleMap[Number(b.invoice_id)];
          const da = String(ia.date || "");
          const dbd = String(ib.date || "");
          if (da !== dbd) return dbd.localeCompare(da);
          return Number(ib.id) - Number(a.id);
        });
      if (candidates.length) return round2(Number(candidates[0].unit_cost));
    }
    return round2(Number(fallbackCost || 0));
  }

  function validateOriginalInvoiceForReturn(db, rType, originalInvoiceId, productId, reqQty) {
    const origId = Number(originalInvoiceId || 0);
    if (!origId) return { ok: true, origInv: null, origLine: null };
    const wantType = rType === "purchase_return" ? "purchase" : "sale";
    const origInv = (db.invoices || []).find((x) => x && !x.deleted_at && Number(x.id) === origId);
    if (!origInv) {
      return { ok: false, error: `الفاتورة الأصلية رقم (#${origId}) غير موجودة أو محذوفة` };
    }
    if (origInv.type !== wantType) {
      return {
        ok: false,
        error: wantType === "sale"
          ? "الفاتورة المرجعية يجب أن تكون فاتورة مبيعات لمرتجع المبيعات"
          : "الفاتورة المرجعية يجب أن تكون فاتورة مشتريات لمرتجع المشتريات",
      };
    }
    const pid = Number(productId || 0);
    if (!pid) return { ok: true, origInv, origLine: null };
    const origLine = (db.invoice_items || []).find((x) => Number(x.invoice_id) === origId && Number(x.product_id) === pid);
    if (!origLine) {
      return { ok: false, error: `الصنف المختار غير موجود داخل الفاتورة الأصلية #${origInv.invoice_no || origId}` };
    }
    const retInvIds = new Set(
      (db.invoices || [])
        .filter((x) => x && !x.deleted_at && x.type === rType && Number(x.original_invoice_id || 0) === origId)
        .map((x) => Number(x.id))
    );
    const alreadyReturned = (db.invoice_items || [])
      .filter((it) => {
        const refId = Number(it.original_invoice_id || 0);
        const inRetInv = retInvIds.has(Number(it.invoice_id));
        return Number(it.product_id) === pid && (refId === origId || inRetInv);
      })
      .reduce((s, it) => s + Number(it.qty || 0), 0);
    const origQty = Number(origLine.qty || 0);
    const availToReturn = round2(Math.max(0, origQty - alreadyReturned));
    if (Number(reqQty || 0) > availToReturn + 0.0001) {
      return {
        ok: false,
        error: `الكمية المرتجعة (${reqQty}) تتجاوز الكمية المتاحة للإرجاع (${availToReturn}) من الفاتورة #${origInv.invoice_no || origId}`,
      };
    }
    return { ok: true, origInv, origLine, available_to_return: availToReturn };
  }

  function computePnl(db, dFrom, dTo) {
    const inRange = (d) => (!dFrom || d >= dFrom) && (!dTo || d <= dTo);
    let grossSales = 0, saleReturns = 0, grossPurchases = 0, purchaseReturns = 0, grossCogs = 0, saleReturnCogs = 0;
    for (const inv of (db.invoices || [])) {
      if (!inv || inv.deleted_at) continue;
      if (!inRange(inv.date || "")) continue;
      if (inv.type === "sale") {
        grossSales += Number(inv.total || 0);
        for (const it of (db.invoice_items || []).filter((x) => Number(x.invoice_id) === Number(inv.id))) {
          const p = (db.products || []).find((x) => Number(x.id) === Number(it.product_id));
          // Use historical cost snapshot saved at sale time if available
          const unitCost = (it.unit_cost !== undefined && it.unit_cost !== null && !Number.isNaN(Number(it.unit_cost)))
            ? Number(it.unit_cost)
            : Number(p ? p.cost_price : 0);
          grossCogs += Number(it.qty || 0) * unitCost;
        }
      } else if (inv.type === "sale_return") {
        saleReturns += Number(inv.total || 0);
        for (const it of (db.invoice_items || []).filter((x) => Number(x.invoice_id) === Number(inv.id))) {
          const p = (db.products || []).find((x) => Number(x.id) === Number(it.product_id));
          const unitCost = (it.unit_cost !== undefined && it.unit_cost !== null && !Number.isNaN(Number(it.unit_cost)))
            ? Number(it.unit_cost)
            : resolveSaleReturnUnitCost(db, it.product_id, it.original_invoice_id || inv.original_invoice_id, p ? p.cost_price : 0);
          saleReturnCogs += Number(it.qty || 0) * unitCost;
        }
      } else if (inv.type === "purchase") {
        grossPurchases += Number(inv.total || 0);
      } else if (inv.type === "purchase_return") {
        purchaseReturns += Number(inv.total || 0);
      }
    }
    const netCogsRaw = round2(grossCogs - saleReturnCogs);
    const cogs = round2(Math.max(0, netCogsRaw));
    const cogsNegativeWarning = netCogsRaw < 0;
    const netSales = round2(grossSales - saleReturns);
    const netPurchases = round2(Math.max(0, grossPurchases - purchaseReturns));
    // Accurate accounting profit: use signed net COGS so prior-period returns reduce profit by (return_sales - return_cost), not full return_sales
    const grossProfit = round2(netSales - netCogsRaw);
    let totalExp = 0;
    const catMap = {};
    for (const e of (db.expenses || [])) {
      if (!e || e.deleted_at) continue;
      if (!inRange(e.date || "")) continue;
      const amt = Number(e.amount || 0);
      totalExp += amt;
      const cat = e.category || "عام";
      catMap[cat] = round2((catMap[cat] || 0) + amt);
    }
    const collections = (db.transactions || [])
      .filter((t) => t && !t.deleted_at && inRange(t.date || "") && t.tx_type === "collection")
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    return {
      from: dFrom, to: dTo,
      gross_sales: round2(grossSales),
      sale_returns: round2(saleReturns),
      net_sales: netSales,
      gross_cogs: round2(grossCogs),
      sale_return_cogs: round2(saleReturnCogs),
      net_cogs_raw: netCogsRaw,
      cogs_negative_warning: cogsNegativeWarning,
      cost_of_goods_sold: netCogsRaw,
      gross_profit: grossProfit,
      total_expenses: round2(totalExp),
      net_profit: round2(grossProfit - totalExp),
      gross_purchases: round2(grossPurchases),
      purchase_returns: round2(purchaseReturns),
      net_purchases: netPurchases,
      collections: round2(collections),
      expenses_by_category: Object.entries(catMap).map(([category, total]) => ({ category, total })),
    };
  }

  function computeAging(db) {
    const today = new Date(todayStr() + "T00:00:00Z");
    const buckets = { "0_7": 0, "8_30": 0, "30_plus": 0, "31_60": 0, "60_plus": 0 };
    const counts = { "0_7": 0, "8_30": 0, "30_plus": 0, "31_60": 0, "60_plus": 0 };
    const bucketsByCurr = {};
    const items = [];
    for (const p of db.parties) {
      const b = partyBalance(db, p);
      const curEntries = Object.entries(b.balances_by_currency || {}).filter(([, val]) => Number(val || 0) > 0.005);
      if (!curEntries.length) continue;
      const pTxs = db.transactions.filter((t) => Number(t.party_id) === Number(p.id));
      for (const [sym, rawBal] of curEntries) {
        const bal = round2(Number(rawBal || 0));
        if (!bucketsByCurr[sym]) bucketsByCurr[sym] = { "0_7": 0, "8_30": 0, "30_plus": 0, "31_60": 0, "60_plus": 0 };
        const curDebits = pTxs.filter((t) => currSym(db, t.currency_id) === sym && t.direction === "debit");
        const oldestDate = curDebits.map((t) => t.date).filter(Boolean).sort()[0] || ((p.created_at || todayStr()).slice(0, 10));
        const days = Math.max(0, Math.floor((today - new Date(oldestDate.slice(0, 10) + "T00:00:00Z")) / 86400000));
        let bk = "0_7", lbl = "0–7 أيام (حديث)";
        if (days > 60) {
          bk = "30_plus"; lbl = "أكثر من 60 يوماً";
          buckets["60_plus"] = round2(buckets["60_plus"] + bal);
          bucketsByCurr[sym]["60_plus"] = round2(bucketsByCurr[sym]["60_plus"] + bal);
          counts["60_plus"] += 1;
        } else if (days > 30) {
          bk = "30_plus"; lbl = "31–60 يوماً";
          buckets["31_60"] = round2(buckets["31_60"] + bal);
          bucketsByCurr[sym]["31_60"] = round2(bucketsByCurr[sym]["31_60"] + bal);
          counts["31_60"] += 1;
        } else if (days > 7) {
          bk = "8_30"; lbl = "8–30 يوماً";
        }
        buckets[bk] = round2(buckets[bk] + bal);
        bucketsByCurr[sym][bk] = round2(bucketsByCurr[sym][bk] + bal);
        counts[bk] += 1;
        items.push({
          id: p.id,
          name: p.name,
          phone: p.phone || "",
          balance: bal,
          balances_by_currency: b.balances_by_currency || {},
          totals_by_currency: b.totals_by_currency || {},
          currency_symbol: sym,
          multi_currency: curEntries.length > 1,
          days,
          days_old: days,
          bucket: bk,
          bucket_label: lbl,
          oldest_debit_date: oldestDate,
          last_payment_date: oldestDate,
        });
      }
    }
    return { buckets, buckets_by_currency: bucketsByCurr, counts, items };
  }

  function jsonRes(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  // --- Backup Export & Restore (v91-PRO: Full lossless multi-table backup) ---
  const BACKUP_LICENSE_KEYS = ["device_id", "license_status", "license_key", "license_plan", "license_owner", "license_expires_at", "trial_started_at"];
  const BACKUP_ARRAY_TABLES = [
    "currencies", "parties", "products", "transactions", "invoices", "invoice_items",
    "expenses", "installments", "network_cards", "network_card_logs", "quotations",
    "supplier_bills", "warehouses", "warehouse_transfers", "distributors",
    "distributor_ops", "users", "shifts", "closed_days", "user_cashbox_ops", "audit_logs", "stocktake_records", "hr_employees", "hr_attendance", "hr_leaves", "hr_advances", "hr_deductions", "hr_payroll", "hr_assets", "deleted_records"
  ];

  function buildExportPayload(db) {
    const cleanSettings = Object.assign({}, (db && db.settings) || {});
    for (const k of BACKUP_LICENSE_KEYS) delete cleanSettings[k];
    const data = {
      settings: cleanSettings,
      seq: Object.assign({}, (db && db.seq) || {}),
    };
    const allKeys = new Set(BACKUP_ARRAY_TABLES);
    if (db && typeof db === "object") {
      for (const k of Object.keys(db)) {
        if (Array.isArray(db[k])) allKeys.add(k);
      }
    }
    for (const t of allKeys) {
      data[t] = Array.isArray(db && db[t]) ? db[t] : [];
    }
    try {
      const uiPrefs = {};
      for (const uk of ["bithra_hf_3col_v1", "bithra_custom_sections", "bithra_date_mode", "bithra_custom_units", "daftar_date_prefs_v1"]) {
        const val = localStorage.getItem(uk);
        if (val !== null) uiPrefs[uk] = val;
      }
      data.bithra_ui_prefs = uiPrefs;
    } catch (e) {}
    return {
      app: "daftar_offline_apk",
      schema_version: "4.3-offline-apk",
      exported_at: nowIso(),
      tables_count: allKeys.size,
      data,
    };
  }

  window.offlineExportBackup = function () {
    const db = loadDb();
    const payload = buildExportPayload(db);
    const _rawJson = JSON.stringify(payload, null, 2);
    const jsonStr = maybeEncryptBackup(db, _rawJson);
    const stamp = nowIso().replace(/[: ]/g, "-");
    const fname = `daftar_backup_${stamp}.json`;
    const box = document.getElementById("offlineBackupMsg");

    // 1. Inside Android APK: save directly to phone's Downloads/ folder via native MediaStore!
    if (window.DaftarNativeBridge && typeof window.DaftarNativeBridge.saveBackupToDownloads === "function") {
      try {
        const res = String(window.DaftarNativeBridge.saveBackupToDownloads(jsonStr, fname) || "");
        if (res.startsWith("OK:")) {
          const loc = res.slice(3);
          if (box) {
            box.style.display = "block";
            box.style.color = "#065f46";
            box.textContent = `✅ تم حفظ النسخة الاحتياطية في الذاكرة: ${loc}`;
          }
          if (typeof toast === "function") toast(`تم الحفظ في ${loc}`);
          return true;
        } else {
          if (box) {
            box.style.display = "block";
            box.style.color = "#991b1b";
            box.textContent = `❌ تعذر حفظ الملف: ${res}`;
          }
          if (typeof toast === "function") toast("تعذر حفظ النسخة الاحتياطية");
          return false;
        }
      } catch (e) {
        if (box) {
          box.style.display = "block";
          box.style.color = "#991b1b";
          box.textContent = "❌ خطأ أثناء الحفظ: " + (e && e.message ? e.message : e);
        }
        return false;
      }
    }

    // 2. Fallback for desktop/Termux browsers
    try {
      const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = fname;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
      if (box) { box.style.display = "block"; box.style.color = "#065f46"; box.textContent = `✅ تم تحميل النسخة الاحتياطية: ${fname}`; }
      if (typeof toast === "function") toast("تم تحميل النسخة الاحتياطية");
      return true;
    } catch (e) {
      if (typeof toast === "function") toast("تعذر تحميل النسخة");
      return false;
    }
  };

  window.offlineRestoreRawJson = function (rawText) {
    const box = document.getElementById("offlineBackupMsg");
    try {
      const _dec = maybeDecryptBackup(String(rawText || ""));
      if (_dec && _dec.error) throw new Error(_dec.error);
      const parsed = JSON.parse(String((_dec && _dec.text) || rawText || ""));
      const cur = loadDb();
      const src = parsed.data ? parsed.data : parsed;
      if (!Array.isArray(src.parties) || !Array.isArray(src.transactions)) {
        throw new Error("ملف النسخة الاحتياطية غير صالح");
      }
      const nextDb = defaultDb();
      const LICENSE_KEYS = BACKUP_LICENSE_KEYS;
      if (src.settings && !Array.isArray(src.settings)) {
        for (const [k, v] of Object.entries(src.settings)) {
          if (!LICENSE_KEYS.includes(k)) nextDb.settings[k] = v;
        }
      } else if (Array.isArray(src.settings)) {
        for (const row of src.settings) {
          if (row && row.key && row.value !== undefined && !LICENSE_KEYS.includes(row.key)) {
            nextDb.settings[row.key] = row.value;
          }
        }
      }
      for (const k of LICENSE_KEYS) {
        if (cur.settings[k] !== undefined) nextDb.settings[k] = cur.settings[k];
      }
      try {
        const up = (payload && payload.data && payload.data.bithra_ui_prefs) || (payload && payload.bithra_ui_prefs);
        if (up && typeof up === "object") {
          for (const [uk, val] of Object.entries(up)) {
            if (typeof val === "string") localStorage.setItem(uk, val);
          }
        }
      } catch (e) {}
      const restoreKeys = new Set(BACKUP_ARRAY_TABLES);
      for (const k of Object.keys(src)) {
        if (Array.isArray(src[k])) restoreKeys.add(k);
      }
      let restoredTables = 0, restoredRows = 0;
      for (const t of restoreKeys) {
        if (Array.isArray(src[t])) {
          nextDb[t] = src[t];
          const maxId = src[t].reduce((m, r) => Math.max(m, Number(r && r.id) || 0), 0);
          nextDb.seq[t] = Math.max(Number((nextDb.seq && nextDb.seq[t]) || 1), maxId + 1);
          restoredTables++;
          restoredRows += src[t].length;
        }
      }
      if (src.seq && typeof src.seq === "object" && !Array.isArray(src.seq)) {
        for (const [k, v] of Object.entries(src.seq)) {
          const nv = Number(v);
          if (isFinite(nv) && nv > Number(nextDb.seq[k] || 0)) nextDb.seq[k] = nv;
        }
      }
      const _savedOk = saveDb(nextDb);
      if (!_savedOk) throw new Error("فشل حفظ النسخة المستعادة في قاعدة البيانات");
      if (box) {
        box.style.display = "block"; box.style.color = "#065f46";
        box.textContent = `✅ تمت الاستعادة الكاملة! الجداول: ${restoredTables} (${restoredRows} سجل) | العملاء: ${nextDb.parties.length} | الحركات: ${nextDb.transactions.length} | الفواتير: ${nextDb.invoices.length}. جاري التحديث...`;
      }
      if (typeof toast === "function") toast("✅ تمت استعادة النسخة الاحتياطية بنجاح");
      setTimeout(() => window.location.reload(), 900);
      return true;
    } catch (err) {
      if (box) {
        box.style.display = "block"; box.style.color = "#991b1b";
        box.textContent = "❌ فشل الاستعادة: " + (err && err.message ? err.message : "ملف غير صالح");
      }
      if (typeof toast === "function") toast("❌ فشل الاستعادة: " + (err && err.message ? err.message : "ملف غير صالح"));
      return false;
    }
  };

  window.offlineRestoreBackup = function (inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      const box = document.getElementById("offlineBackupMsg");
      try {
        const _dec = maybeDecryptBackup(String(reader.result || ""));
        if (_dec && _dec.error) throw new Error(_dec.error);
        const parsed = JSON.parse(String((_dec && _dec.text) || reader.result || ""));
        const cur = loadDb();
        const src = parsed.data ? parsed.data : parsed;
        if (!Array.isArray(src.parties) || !Array.isArray(src.transactions)) {
          throw new Error("ملف النسخة الاحتياطية غير صالح");
        }
        const nextDb = defaultDb();
        const LICENSE_KEYS = ["device_id", "license_status", "license_key", "license_plan", "license_owner", "license_expires_at", "trial_started_at"];
        if (src.settings && !Array.isArray(src.settings)) {
          for (const [k, v] of Object.entries(src.settings)) {
            if (!LICENSE_KEYS.includes(k)) nextDb.settings[k] = v;
          }
        } else if (Array.isArray(src.settings)) {
          for (const row of src.settings) {
            if (row && row.key && row.value !== undefined && !LICENSE_KEYS.includes(row.key)) {
              nextDb.settings[row.key] = row.value;
            }
          }
        }
        // ALWAYS preserve the current device's own identity & license state (never copy activation from backups)
        for (const k of LICENSE_KEYS) {
          if (cur.settings[k] !== undefined) nextDb.settings[k] = cur.settings[k];
        }
        const restoreKeys = new Set(BACKUP_ARRAY_TABLES);
        for (const k of Object.keys(src)) {
          if (Array.isArray(src[k])) restoreKeys.add(k);
        }
        let restoredTables = 0;
        let restoredRows = 0;
        for (const t of restoreKeys) {
          if (Array.isArray(src[t])) {
            nextDb[t] = src[t];
            const maxId = src[t].reduce((m, r) => Math.max(m, Number(r && r.id) || 0), 0);
            nextDb.seq[t] = Math.max(Number((nextDb.seq && nextDb.seq[t]) || 1), maxId + 1);
            restoredTables++;
            restoredRows += src[t].length;
          }
        }
        if (src.seq && typeof src.seq === "object" && !Array.isArray(src.seq)) {
          for (const [k, v] of Object.entries(src.seq)) {
            const nv = Number(v);
            if (isFinite(nv) && nv > Number(nextDb.seq[k] || 0)) nextDb.seq[k] = nv;
          }
        }
        const _savedOk = saveDb(nextDb);
        if (!_savedOk) throw new Error("فشل حفظ النسخة المستعادة في قاعدة البيانات");
        if (box) {
          box.style.display = "block"; box.style.color = "#065f46";
          box.textContent = `✅ تمت الاستعادة الكاملة! الجداول: ${restoredTables} (${restoredRows} سجل) | العملاء: ${nextDb.parties.length} | الحركات: ${nextDb.transactions.length} | الفواتير: ${nextDb.invoices.length} | الورديات: ${(nextDb.shifts || []).length} | المستخدمون: ${(nextDb.users || []).length}. جاري التحديث...`;
        }
        if (typeof toast === "function") toast("تمت استعادة النسخة الاحتياطية");
        setTimeout(() => window.location.reload(), 900);
      } catch (err) {
        if (box) {
          box.style.display = "block"; box.style.color = "#991b1b";
          box.textContent = "❌ فشل الاستعادة: " + (err && err.message ? err.message : "ملف غير صالح");
        }
      } finally {
        inputEl.value = "";
      }
    };
    reader.readAsText(file, "utf-8");
  };

  // --- Patch window.open for offline PDF statement link ---
  const origOpen = window.open ? window.open.bind(window) : null;
  window.open = function (url, target, features) {
    if (typeof url === "string" && url.includes("/api/export/pdf/")) {
      if (typeof printOnlyModal === "function") {
        printOnlyModal();
        return null;
      }
      window.print();
      return null;
    }
    return origOpen ? origOpen(url, target, features) : null;
  };

  // --- Intercept window.fetch for ALL /api/* endpoints ---
  const origFetch = window.fetch ? window.fetch.bind(window) : null;

  window.fetch = async function (input, init) {
    const rawUrl = typeof input === "string" ? input : (input && input.url) || "";
    let urlObj;
    try { urlObj = new URL(rawUrl, window.location.origin || "http://localhost"); } catch (e) { return origFetch(input, init); }
    const path = urlObj.pathname;
    if (!path.startsWith("/api/")) {
      return origFetch ? origFetch(input, init) : new Response("Not found", { status: 404 });
    }

    const method = ((init && init.method) || "GET").toUpperCase();
    let body = {};
    if (init && init.body) {
      try { body = JSON.parse(init.body); } catch (e) {}
    }
    const qs = urlObj.searchParams;
    const db = loadDb();

    // Auth (v51: REAL multi-user PIN authentication)
    function bestUserName(u) {
      if (!u) return db.settings.owner_name || "المالك";
      const dn = String(u.display_name || "").trim();
      const un = String(u.username || "").trim();
      const generic = ["كاشير", "مدير", "محاسب", "cashier", "admin", "accountant", "user", "مستخدم"];
      if (dn && !generic.includes(dn.toLowerCase())) return dn;
      if (un && !generic.includes(un.toLowerCase())) return un;
      return dn || un || db.settings.owner_name || "المالك";
    }
    function getActiveUserObj() {
      const uid = Number(db.settings.active_user_id || 0);
      if (uid && Array.isArray(db.users)) {
        const found = db.users.find((u) => Number(u.id) === uid && u.active !== 0);
        if (found) return { id: found.id, username: found.username, display_name: bestUserName(found), role: found.role || "cashier" };
      }
      if (db.settings.auth_enabled === "1" && Array.isArray(db.users) && db.users.length > 0) return null;
      return { id: 1, username: "local", display_name: db.settings.owner_name || "المالك", role: "admin" };
    }
    function stampUserShift(row) {
      if (!row || typeof row !== "object") return row;
      const au = getActiveUserObj() || { id: 1, username: "local", display_name: db.settings.owner_name || "المالك", role: "admin" };
      const uid = Number(au.id || 1);
      const openSh = (db.shifts || []).find((s) => Number(s.user_id) === uid && s.status === "open") || null;
      row.created_by_user_id = uid;
      row.created_by_name = bestUserName(au);
      row.shift_id = openSh ? Number(openSh.id) : null;
      return row;
    }
    function checkPerm(kind, label) {
      const au = getActiveUserObj();
      if (!au) return jsonRes({ ok: false, error: "يجب تسجيل الدخول أولاً" }, 401);
      const role = String(au.role || "cashier").toLowerCase();
      if (role === "admin") return null;
      const fullU = (Array.isArray(db.users) ? db.users : []).find((x) => Number(x.id) === Number(au.id)) || {};
      const up = (fullU.permissions && typeof fullU.permissions === "object") ? fullU.permissions : {};
      let gp = {};
      try { if (db.settings && db.settings.permissions_json) gp = JSON.parse(db.settings.permissions_json) || {}; } catch (e) {}

      if (kind === "admin_only") {
        return jsonRes({ ok: false, error: `⛔ ليس لديك صلاحية ${label || "تنفيذ هذا الإجراء"} — هذه الصلاحية للمدير فقط` }, 403);
      }
      if (kind === "manage_hr") {
        // Isolated HR permission: decoupled completely from accountant/finance/cashier roles
        if (role === "hr" || up.manage_hr === true) return null;
        return jsonRes({ ok: false, error: `⛔ ليس لديك صلاحية ${label || "قسم الموارد البشرية (HR)"} — صلاحية الموارد البشرية مفصولة تماماً عن المالية وتحتاج إذناً صريحاً (manage_hr)` }, 403);
      }
      if (kind === "delete") {
        if (up.can_delete === true || up.delete === true) return null;
        if (role === "accountant" && up.can_delete !== false && gp.accountant_can_delete === true) return null;
        if (db.settings.cashier_mode !== "1" && (gp.allow_delete === true || gp.cashier_can_delete === true)) return null;
        return jsonRes({ ok: false, error: `⛔ ليس لديك صلاحية ${label || "الحذف"} — هذه الصلاحية للمدير أو من لديه إذن صريح` }, 403);
      }
      if (kind === "edit") {
        if (role === "accountant" && up.can_edit !== false) return null;
        if (up.can_edit === true || up.edit === true) return null;
        if (db.settings.cashier_mode !== "1" && (gp.allow_edit === true || gp.cashier_can_edit === true)) return null;
        return jsonRes({ ok: false, error: `⛔ ليس لديك صلاحية ${label || "التعديل"} — هذه الصلاحية للمدير أو المحاسب` }, 403);
      }
      return null;
    }
    if (path === "/api/auth/status") {
      const activeU = getActiveUserObj();
      const firstU = (Array.isArray(db.users) && db.users.length === 1) ? db.users[0] : null;
      const isDefaultAdmin = !!(firstU && String(firstU.username || "").trim().toLowerCase() === "admin" && String(firstU.pin || "").trim() === "1234");
      return jsonRes({
        ok: true,
        auth_enabled: true,
        has_default_admin_hint: isDefaultAdmin,
        logged_in: !!activeU,
        login_at: db.settings.active_login_at || "",
        user: activeU,
      });
    }
    function normDigits(s) {
      const m = {"٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9","۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9"};
      return String(s || "").replace(/[٠-٩۰-۹]/g, (c) => m[c] || c).trim();
    }
    if (path === "/api/users/public" && method === "GET") {
      const list = (Array.isArray(db.users) ? db.users : []).filter((u) => u.active !== 0).map((u) => ({
        id: u.id, username: u.username, display_name: bestUserName(u), role: u.role || "cashier", has_pin: !!normDigits(u.pin),
      }));
      return jsonRes({ ok: true, users: list });
    }
    if (path === "/api/auth/login" && method === "POST") {
      const rawUser = String(body.username || "").trim().toLowerCase();
      const targetId = body.user_id ? Number(body.user_id) : 0;
      const pin = normDigits(body.pin);
      const users = Array.isArray(db.users) ? db.users.filter((u) => u.active !== 0) : [];
      if (!users.length) {
        db.settings.active_user_id = "1";
        saveDb(db);
        return jsonRes({ ok: true, user: { id: 1, username: "local", display_name: db.settings.owner_name || "المالك", role: "admin" } });
      }
      const matchUser = users.find((u) =>
        (targetId && Number(u.id) === targetId) ||
        String(u.username || "").trim().toLowerCase() === rawUser ||
        String(u.display_name || "").trim().toLowerCase() === rawUser
      );
      if (!matchUser) {
        return jsonRes({ ok: false, error: "اسم المستخدم غير موجود — اختر اسمك من القائمة" }, 401);
      }
      const savedPin = normDigits(matchUser.pin);
      if (savedPin && savedPin !== pin) {
        return jsonRes({ ok: false, error: "رمز الدخول (PIN) غير صحيح" }, 401);
      }
      if (!savedPin && pin.length < 4) {
        return jsonRes({ ok: false, error: "هذا المستخدم ليس لديه رمز PIN بعد — أدخل 4 أرقام لتعيينه أو راجع المدير" }, 401);
      }
      if (!savedPin && pin.length >= 4) {
        matchUser.pin = pin; // First-time PIN setup for legacy users created before v51
      }
      db.settings.active_user_id = String(matchUser.id);
      db.settings.active_login_at = nowIso();
      try { logAudit(db, "login", "user", matchUser.id, `تسجيل دخول: ${matchUser.display_name || matchUser.username} (${matchUser.role})`); } catch (e) {}
      saveDb(db);
      return jsonRes({
        ok: true,
        user: {
          id: matchUser.id, username: matchUser.username,
          display_name: bestUserName(matchUser),
          role: matchUser.role || "cashier",
          permissions: matchUser.permissions || null,
        },
      });
    }
    if (path === "/api/auth/logout") {
      const prevU = getActiveUserObj();
      if (prevU) { try { logAudit(db, "logout", "user", prevU.id, `تسجيل خروج: ${prevU.display_name}`); } catch (e) {} }
      delete db.settings.active_user_id;
      saveDb(db);
      return jsonRes({ ok: true });
    }

    // Dashboard
    if (path === "/api/dashboard") {
      let rec = 0, pay = 0, debtorsCount = 0, creditorsCount = 0;
      const recByCurr = {}, payByCurr = {};
      for (const p of db.parties) {
        const b = partyBalance(db, p);
        if (b.balance > 0) {
          rec += b.balance; debtorsCount++;
          recByCurr[b.currency_symbol] = round2((recByCurr[b.currency_symbol] || 0) + b.balance);
        } else if (b.balance < 0) {
          pay += Math.abs(b.balance); creditorsCount++;
          payByCurr[b.currency_symbol] = round2((payByCurr[b.currency_symbol] || 0) + Math.abs(b.balance));
        }
      }
      const td = todayStr();
      const todaySales = db.invoices.filter((i) => i.type === "sale" && i.date === td).reduce((s, i) => s + Number(i.total || 0), 0);
      const todayPur = db.invoices.filter((i) => i.type === "purchase" && i.date === td).reduce((s, i) => s + Number(i.total || 0), 0);
      const todayColl = db.transactions.filter((t) => t.tx_type === "collection" && t.date === td).reduce((s, t) => s + Number(t.amount || 0), 0);
      const todayPay = db.transactions.filter((t) => t.tx_type === "payment" && t.date === td).reduce((s, t) => s + Number(t.amount || 0), 0);
      const recent = db.transactions.slice(0, 10).map((t) => {
        const p = db.parties.find((x) => Number(x.id) === Number(t.party_id));
        return Object.assign({}, t, { party_name: p ? p.name : "-", description: t.description || t.notes || "", currency_symbol: currSym(db, t.currency_id) });
      });
      return jsonRes({
        ok: true,
        stats: {
          total_receivable: round2(rec), total_payable: round2(pay), debtors_count: debtorsCount, creditors_count: creditorsCount,
          rec_by_curr: recByCurr, pay_by_curr: payByCurr,
          today_sales: round2(todaySales), today_purchases: round2(todayPur),
          today_collections: round2(todayColl), today_payments: round2(todayPay),
          parties_count: db.parties.length, products_count: db.products.length,
          low_stock_count: db.products.filter((p) => Number(p.stock_qty || 0) <= Number(p.min_stock || 0)).length,
        },
        recent,
      });
    }

    // Settings
    if (path === "/api/settings") {
      if (method === "GET") return jsonRes({ ok: true, settings: db.settings });
      Object.assign(db.settings, body || {});
      saveDb(db);
      return jsonRes({ ok: true, settings: db.settings });
    }

    // License
    if (path === "/api/reports/zreport") {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const qDate = (typeof urlObj !== "undefined" && urlObj.searchParams) ? urlObj.searchParams.get("date") : null;
      const todayIso = (qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate)) ? qDate : `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const utcIso = todayStr();
      const matchDate = (val) => {
        const s = String(val || "");
        if (!s) return false;
        if (s.startsWith(todayIso)) return true;
        if (!qDate && utcIso !== todayIso && s.startsWith(utcIso)) return true;
        return false;
      };
      let sales = 0, salesCash = 0, purchases = 0, collections = 0, payments = 0, expenses = 0, expensesCount = 0;
      (db.invoices || []).filter((i) => !i.deleted_at && matchDate(i.date || i.invoice_date || i.created_at)).forEach((i) => {
        const tot = Number(i.total || 0);
        const pd = Number(i.paid_amount || i.paid || 0);
        if (i.type === "sale") { sales += tot; salesCash += pd; }
        else if (i.type === "purchase") purchases += tot;
      });
      (db.transactions || []).filter((t) => !t.deleted_at && matchDate(t.date || t.tx_date || t.created_at)).forEach((t) => {
        const amt = Number(t.amount || 0);
        if (t.tx_type === "collection") collections += amt;
        else if (t.tx_type === "payment") payments += amt;
      });
      (db.expenses || []).filter((e) => !e.deleted_at && matchDate(e.date || e.expense_date || e.created_at)).forEach((e) => {
        expenses += Number(e.amount || 0);
        expensesCount++;
      });
      let pnlData = { gross_profit: 0, net_profit: 0, cogs: 0 };
      try { pnlData = computePnl(db, todayIso, todayIso) || pnlData; } catch (e) {}
      const netCash = round2(salesCash + collections - payments - expenses);
      const netProfit = round2(Number(pnlData.net_profit || (sales - purchases - expenses)));
      const shopName = (db.settings.shop_name || "دفتري").trim();
      const curr = (db.settings.currency || "ر.ي").trim();
      const reportText = [
        `📊 تقرير إقفال اليومية (Z-Report) — ${shopName}`,
        `📅 التاريخ: ${todayIso}`,
        `━━━━━━━━━━━━━━`,
        `🛒 مبيعات اليوم: ${sales.toLocaleString()} ${curr}`,
        `📦 مشتريات اليوم: ${purchases.toLocaleString()} ${curr}`,
        `💰 تحصيلات اليوم: ${collections.toLocaleString()} ${curr}`,
        `💸 مدفوعات اليوم: ${payments.toLocaleString()} ${curr}`,
        `🧾 مصروفات اليوم (${expensesCount}): ${expenses.toLocaleString()} ${curr}`,
        `━━━━━━━━━━━━━━`,
        `🏦 صافي حركة الصندوق: ${netCash.toLocaleString()} ${curr}`,
        `📈 صافي الربح التقديري: ${netProfit.toLocaleString()} ${curr}`,
        `— جلاكسي تك | GALAXY -TEK`
      ].join("\n");
      return jsonRes({ ok: true, date: todayIso, sales, sales_cash: salesCash, purchases, collections, payments, expenses, expenses_count: expensesCount, net_cash: netCash, net_profit: netProfit, currency: curr, text: reportText });
    }
    if (path === "/api/reports/zreport-telegram" && method === "POST") {
      const token = (db.settings.telegram_bot_token || "").trim();
      const chatId = (db.settings.telegram_chat_id || "").trim();
      if (!token || !chatId) return jsonRes({ ok: false, error: "اضبط Bot Token و Chat ID في الإعدادات أولاً" }, 400);
      const txt = String((body && body.text) || "").trim();
      if (!txt) return jsonRes({ ok: false, error: "التقرير فارغ" }, 400);
      if (hasNativeBridge() && typeof window.DaftarNativeBridge.sendTelegramMessage === "function") {
        const r = String(window.DaftarNativeBridge.sendTelegramMessage(token, chatId, txt) || "");
        if (r.startsWith("OK:")) return jsonRes({ ok: true });
        return jsonRes({ ok: false, error: r.replace(/^ERR:/, "") || "تعذر إرسال التقرير" }, 400);
      }
      return jsonRes({ ok: false, error: "الميزة تتطلب تطبيق الأندرويد (v23+)" }, 400);
    }
    if (path === "/api/security/cashier" && method === "POST") {
      db.settings.cashier_mode = body && body.enabled ? "1" : "0";
      saveDb(db);
      return jsonRes({ ok: true, cashier_mode: db.settings.cashier_mode === "1" });
    }
    if (path === "/api/security/cashier") {
      return jsonRes({ ok: true, cashier_mode: db.settings.cashier_mode === "1" });
    }
    if (path === "/api/security/status") {
      const hasPin = !!(db.settings.app_lock_pin_hash);
      return jsonRes({
        ok: true,
        enabled: db.settings.app_lock_enabled === "1" && hasPin,
        has_pin: hasPin,
        backup_pin_set: !!(db.settings.backup_pin),
        device_secure: hasNativeBridge() && typeof window.DaftarNativeBridge.isDeviceLockSecure === "function" ? !!window.DaftarNativeBridge.isDeviceLockSecure() : false,
      });
    }
    if (path === "/api/security/save" && method === "POST") {
      if (typeof body.backup_pin === "string") db.settings.backup_pin = body.backup_pin.trim();
      if (typeof body.app_lock_enabled === "string") db.settings.app_lock_enabled = body.app_lock_enabled;
      if (body.app_lock_pin && String(body.app_lock_pin).trim().length >= 4) {
        const pin = String(body.app_lock_pin).trim();
        const h = hasNativeBridge() && typeof window.DaftarNativeBridge.sha256Hex === "function"
          ? String(window.DaftarNativeBridge.sha256Hex("GN-LOCK:" + pin))
          : btoa("GN-LOCK:" + pin);
        db.settings.app_lock_pin_hash = h;
      }
      if (body.clear_app_lock_pin === true) {
        db.settings.app_lock_pin_hash = "";
        db.settings.app_lock_enabled = "0";
      }
      saveDb(db);
      return jsonRes({ ok: true });
    }
    if (path === "/api/security/verify" && method === "POST") {
      const pin = String((body && body.pin) || "").trim();
      const h = hasNativeBridge() && typeof window.DaftarNativeBridge.sha256Hex === "function"
        ? String(window.DaftarNativeBridge.sha256Hex("GN-LOCK:" + pin))
        : btoa("GN-LOCK:" + pin);
      const ok = !!(db.settings.app_lock_pin_hash) && h === db.settings.app_lock_pin_hash;
      return jsonRes({ ok });
    }
    if (path === "/api/terms/status") {
      return jsonRes({ ok: true, accepted: db.settings.terms_accepted === "1", accepted_at: db.settings.terms_accepted_at || "" });
    }
    if (path === "/api/terms/accept" && method === "POST") {
      db.settings.terms_accepted = "1";
      db.settings.terms_accepted_at = new Date().toISOString();
      saveDb(db);
      return jsonRes({ ok: true });
    }
    if (path === "/api/license") return jsonRes({ ok: true, license: licenseInfo(db) });
    if (path === "/api/license/activate" && method === "POST") {
      const [ok, res] = await verifyKeyAsync(db.settings.device_id, body.license_key);
      if (!ok) return jsonRes({ ok: false, error: res }, 400);
      db.settings.license_status = "active";
      db.settings.license_key = String(body.license_key || "").trim().replace(/\s+/g, "");
      db.settings.license_plan = res.plan_label;
      db.settings.license_expires_at = res.expires_at;
      db.settings.license_owner = res.customer_name || (body.owner_name ? String(body.owner_name).trim() : "");
      db.settings.license_phone = res.customer_phone || "";
      db.settings.license_address = res.customer_address || "";
      logAudit(db, "LICENSE_ACTIVATE", "license", db.settings.device_id, `تفعيل باقة: ${res.plan_label}`);
      saveDb(db);
      return jsonRes({ ok: true, message: `تم تفعيل الاشتراك (${res.plan_label}) بنجاح`, license: licenseInfo(db) });
    }
    if (path === "/api/license/payment-info" && method === "POST") {
      if (body.payment_info !== undefined) db.settings.payment_info = String(body.payment_info);
      if (body.plan_prices !== undefined) db.settings.plan_prices = String(body.plan_prices);
      saveDb(db);
      return jsonRes({ ok: true, license: licenseInfo(db) });
    }

    // Currencies
    if (path === "/api/currencies") {
      if (method === "GET") return jsonRes({ ok: true, currencies: db.currencies });
      const c = { id: nextId(db, "currencies"), code: String(body.code || "").toUpperCase(), name: String(body.name || ""), symbol: String(body.symbol || ""), rate_to_base: Number(body.rate_to_base || 1), is_base: 0 };
      db.currencies.push(c); saveDb(db);
      return jsonRes({ ok: true, currency: c });
    }
    if (path.startsWith("/api/currencies/") && method === "PUT") {
      const _pe = checkPerm("admin_only", "تعديل العملات وأسعار الصرف"); if (_pe) return _pe;
      const cid = Number(path.split("/")[3]);
      const c = db.currencies.find((x) => Number(x.id) === cid);
      if (!c) return jsonRes({ ok: false, error: "العملة غير موجودة" }, 404);
      if (body.rate_to_base !== undefined) c.rate_to_base = Number(body.rate_to_base || 1);
      saveDb(db);
      return jsonRes({ ok: true, currency: c });
    }

    // Parties & Statement
    if (path === "/api/parties") {
      if (method === "GET") {
        const q = (qs.get("q") || "").trim().toLowerCase();
        const type = qs.get("type") || "all";
        const balFilter = qs.get("balance") || "all";
        let list = db.parties.map((p) => Object.assign({}, p, partyBalance(db, p)));
        if (type === "customer" || type === "supplier") list = list.filter((p) => p.type === type);
        if (balFilter === "debit" || balFilter === "owed") list = list.filter((p) => p.balance > 0);
        else if (balFilter === "credit" || balFilter === "owe") list = list.filter((p) => p.balance < 0);
        else if (balFilter === "zero" || balFilter === "settled") list = list.filter((p) => p.balance === 0);
        if (q) list = list.filter((p) => (p.name || "").toLowerCase().includes(q) || (p.phone || "").includes(q));
        list = sortDescByModified(list);
        return jsonRes({ ok: true, parties: list });
      }
      const p = {
        id: nextId(db, "parties"),
        name: String(body.name || "").trim(),
        phone: String(body.phone || "").trim(),
        address: String(body.address || "").trim(),
        type: body.type || "customer",
        opening_balance: Number(body.opening_balance || 0),
        opening_type: body.opening_type || "debit",
        opening_currency_id: Number(body.opening_currency_id || body.currency_id || 1),
        currency_id: Number(body.opening_currency_id || body.currency_id || 1),
        notes: String(body.notes || "").trim(),
        created_at: nowIso(),
      };
      if (!p.name) return jsonRes({ ok: false, error: "اسم العميل مطلوب" }, 400);
      db.parties.unshift(p);
      logAudit(db, "CREATE", "party", p.id, `إضافة: ${p.name}`);
      saveDb(db);
      return jsonRes({ ok: true, id: p.id, party: Object.assign({}, p, partyBalance(db, p)) });
    }
    if (path.startsWith("/api/parties/")) {
      const parts = path.split("/");
      const pid = Number(parts[3]);
      const p = db.parties.find((x) => Number(x.id) === pid);
      if (!p) return jsonRes({ ok: false, error: "الجهة غير موجودة" }, 404);
      if (parts[4] === "statement") {
        return jsonRes({ ok: true, party: Object.assign({}, p, partyBalance(db, p)), statement: buildStatement(db, p) });
      }
      if (method === "DELETE") {
        const _pe = checkPerm("delete", "حذف الحساب"); if (_pe) return _pe;
        db.parties = db.parties.filter((x) => Number(x.id) !== pid);
        db.transactions = db.transactions.filter((x) => Number(x.party_id) !== pid);
        logAudit(db, "DELETE", "party", pid, `حذف: ${p.name}`);
        saveDb(db);
        return jsonRes({ ok: true });
      }
      if (method === "PUT") {
        const _pe = checkPerm("edit", "تعديل الحساب"); if (_pe) return _pe;
        Object.assign(p, {
          name: body.name ? String(body.name).trim() : p.name,
          updated_at: nowIso(),
          phone: body.phone !== undefined ? String(body.phone).trim() : p.phone,
          address: body.address !== undefined ? String(body.address).trim() : p.address,
          type: body.type || p.type,
          opening_balance: body.opening_balance !== undefined ? Number(body.opening_balance || 0) : p.opening_balance,
          opening_type: body.opening_type || p.opening_type,
          opening_currency_id: body.opening_currency_id !== undefined ? Number(body.opening_currency_id || 1) : p.opening_currency_id,
          notes: body.notes !== undefined ? String(body.notes).trim() : p.notes,
        });
        saveDb(db);
        return jsonRes({ ok: true, party: Object.assign({}, p, partyBalance(db, p)) });
      }
      return jsonRes({ ok: true, party: Object.assign({}, p, partyBalance(db, p)), statement: buildStatement(db, p) });
    }

    // Transactions (Collections, Payments, Manual Debit/Credit)
    if (path === "/api/transactions") {
      if (method === "GET") {
        const txType = qs.get("tx_type") || "all";
        const q = (qs.get("q") || "").trim().toLowerCase();
        let list = db.transactions.map((t) => {
          const p = db.parties.find((x) => Number(x.id) === Number(t.party_id));
          return Object.assign({}, t, { party_name: p ? p.name : "-", party_phone: p ? (p.phone || "") : "", description: t.description || t.notes || "", currency_symbol: currSym(db, t.currency_id) });
        });
        if (txType !== "all") list = list.filter((t) => t.tx_type === txType);
        if (q) list = list.filter((t) => (t.party_name || "").toLowerCase().includes(q) || (t.description || "").toLowerCase().includes(q) || String(t.id || "").includes(q.replace("#", "")));
        return jsonRes({ ok: true, transactions: list });
      }
      const amt = Number(body.amount || 0);
      if (amt <= 0) return jsonRes({ ok: false, error: "يرجى إدخال مبلغ صحيح" }, 400);
      const pid = Number(body.party_id);
      const p = db.parties.find((x) => Number(x.id) === pid);
      if (!p) return jsonRes({ ok: false, error: "يرجى اختيار العميل أو المورد" }, 400);
      const txType = body.tx_type || "collection";
      const direction = (txType === "collection" || txType === "credit") ? "credit" : "debit";
      const desc = String(body.description || body.notes || "").trim();
      const tx = {
        id: nextId(db, "transactions"),
        party_id: pid,
        tx_type: txType,
        direction,
        amount: round2(amt),
        currency_id: Number(body.currency_id || 1),
        date: body.date || todayStr(),
        payment_method: body.payment_method || "نقد",
        description: desc,
        notes: desc,
        created_at: nowIso(),
      };
      const _nowMs = Date.now();
      const _dupTx = (db.transactions || []).find((x) => {
        if (!x || x.deleted_at) return false;
        if (Number(x.party_id) !== Number(tx.party_id)) return false;
        if (x.tx_type !== tx.tx_type) return false;
        if (Number(x.amount) !== Number(tx.amount)) return false;
        if (Number(x.currency_id || 1) !== Number(tx.currency_id || 1)) return false;
        if (String(x.description || "").trim() !== String(tx.description || "").trim()) return false;
        const tMs = Date.parse(String(x.created_at || "").replace(" ", "T"));
        return isFinite(tMs) && Math.abs(_nowMs - tMs) <= 5000;
      });
      if (_dupTx && !body.allow_duplicate) {
        return jsonRes({ ok: false, error: "تم تسجيل نفس السند قبل ثوانٍ — تم منع التكرار تلقائياً (#" + _dupTx.id + ")", duplicate_id: _dupTx.id }, 409);
      }
      stampUserShift(tx);
      db.transactions.unshift(tx);
      touchParty(db, tx.party_id);
      logAudit(db, "CREATE", "transaction", tx.id, `${txType} بمبلغ ${amt} لـ ${p.name}`);
      saveDb(db);
      return jsonRes({ ok: true, id: tx.id, transaction: Object.assign({}, tx, { party_name: p.name, party_phone: p.phone || "", currency_symbol: currSym(db, tx.currency_id) }) });
    }
    if (path.startsWith("/api/transactions/")) {
      const tid = Number(path.split("/")[3]);
      const tx = db.transactions.find((x) => Number(x.id) === tid);
      if (!tx) return jsonRes({ ok: false, error: "السند غير موجود" }, 404);
      if (method === "DELETE") {
        const _pe = checkPerm("delete", "حذف السند"); if (_pe) return _pe;
        db.transactions = db.transactions.filter((x) => Number(x.id) !== tid);
        logAudit(db, "DELETE", "transaction", tid, "حذف سند");
        saveDb(db);
        return jsonRes({ ok: true });
      }
      if (method === "PUT") {
        const _pe = checkPerm("edit", "تعديل السند"); if (_pe) return _pe;
        const amt = Number(body.amount);
        if (isNaN(amt) || amt <= 0) return jsonRes({ ok: false, error: "يرجى إدخال مبلغ صحيح أكبر من صفر" }, 400);
        tx.amount = amt;
        if (body.date) { tx.date = String(body.date); tx.tx_date = String(body.date); }
        if (body.tx_type) tx.tx_type = String(body.tx_type);
        if (body.direction === "debit" || body.direction === "credit") tx.direction = body.direction;
        if (body.payment_method) tx.payment_method = String(body.payment_method);
        if (typeof body.description === "string") { tx.description = body.description.trim(); tx.notes = body.description.trim(); }
        logAudit(db, "UPDATE", "transaction", tid, "تعديل سند #" + tid + " بمبلغ " + amt);
        saveDb(db);
        return jsonRes({ ok: true, transaction: tx });
      }
      const p = db.parties.find((x) => Number(x.id) === Number(tx.party_id));
      const balInfo = p ? partyBalance(db, p) : { balance: 0 };
      return jsonRes({
        ok: true,
        transaction: Object.assign({}, tx, {
          party_name: p ? p.name : "-",
          party_phone: p ? (p.phone || "") : "",
          party_balance: balInfo.balance,
          description: tx.description || tx.notes || "",
          currency_symbol: currSym(db, tx.currency_id),
        }),
      });
    }

    // Products
    if (path === "/api/products") {
      if (method === "GET") {
        const q = (qs.get("q") || "").trim().toLowerCase();
        let list = db.products;
        if (q) list = list.filter((x) => (x.name || "").toLowerCase().includes(q) || (x.barcode || "").toLowerCase().includes(q));
        return jsonRes({ ok: true, products: list });
      }
      const pr = {
        id: nextId(db, "products"),
        name: String(body.name || "").trim(),
        barcode: String(body.barcode || "").trim(),
        unit: body.unit || "حبة",
        cost_price: Number(body.cost_price || 0),
        sale_price: Number(body.sale_price || 0),
        wholesale_price: Number(body.wholesale_price || 0),
        stock_qty: Number(body.stock_qty || 0),
        min_stock: Number(body.min_stock || 0),
      };
      if (!pr.name) return jsonRes({ ok: false, error: "اسم الصنف مطلوب" }, 400);
      db.products.unshift(pr); saveDb(db);
      return jsonRes({ ok: true, id: pr.id, product: pr });
    }
    if (path === "/api/products/low-stock") {
      const items = (db.products || []).filter((p) => Number(p.stock_qty || 0) <= Number(p.min_stock || 0));
      return jsonRes({ ok: true, count: items.length, products: items });
    }
    if (path.startsWith("/api/products/")) {
      const prid = Number(path.split("/")[3]);
      const pr = db.products.find((x) => Number(x.id) === prid);
      if (!pr) return jsonRes({ ok: false, error: "الصنف غير موجود" }, 404);
      if (method === "DELETE") {
        const _pe = checkPerm("delete", "حذف الصنف"); if (_pe) return _pe;
        db.products = db.products.filter((x) => Number(x.id) !== prid);
        saveDb(db);
        return jsonRes({ ok: true });
      }
      if (method === "PUT") {
        const _pe = checkPerm("edit", "تعديل الصنف"); if (_pe) return _pe;
        Object.assign(pr, {
          name: body.name ? String(body.name).trim() : pr.name,
          barcode: body.barcode !== undefined ? String(body.barcode).trim() : pr.barcode,
          unit: body.unit || pr.unit,
          cost_price: body.cost_price !== undefined ? Number(body.cost_price || 0) : pr.cost_price,
          sale_price: body.sale_price !== undefined ? Number(body.sale_price || 0) : pr.sale_price,
          wholesale_price: body.wholesale_price !== undefined ? Number(body.wholesale_price || 0) : Number(pr.wholesale_price || 0),
          stock_qty: body.stock_qty !== undefined ? Number(body.stock_qty || 0) : pr.stock_qty,
          min_stock: body.min_stock !== undefined ? Number(body.min_stock || 0) : pr.min_stock,
        });
        saveDb(db);
        return jsonRes({ ok: true, product: pr });
      }
      return jsonRes({ ok: true, product: pr });
    }

    // Invoices
    if (path === "/api/invoices") {
      if (method === "GET") {
        const type = qs.get("type") || "all";
        const status = qs.get("status") || "all";
        const q = (qs.get("q") || "").trim().toLowerCase();
        let list = db.invoices.map((i) => {
          const p = db.parties.find((x) => Number(x.id) === Number(i.party_id));
          return Object.assign({}, i, { party_phone: p ? (p.phone || "") : "", currency_symbol: currSym(db, i.currency_id) });
        });
        if (type !== "all") list = list.filter((i) => i.type === type);
        if (status !== "all") list = list.filter((i) => i.payment_status === status);
        if (q) list = list.filter((i) => (i.invoice_no || "").toLowerCase().includes(q) || (i.party_name || "").toLowerCase().includes(q));
        list = sortAscByModified(list);
        return jsonRes({ ok: true, invoices: list });
      }
      const items = (body.items || []).map((it) => Object.assign({}, it, { product_name: String(it.product_name || it.name || "").trim() })).filter((it) => it.product_name && Number(it.qty) > 0);
      if (!items.length) return jsonRes({ ok: false, error: "يرجى إضافة صنف واحد على الأقل بكمية صالحة" }, 400);
      const subtotal = round2(items.reduce((s, it) => s + Number(it.qty) * Number(it.unit_price || 0), 0));
      const discount = Math.max(0, Number(body.discount || 0));
      const total = round2(Math.max(0, subtotal - discount));
      const paid = Math.min(total, Math.max(0, Number(body.paid_amount || 0)));
      const p = body.party_id ? db.parties.find((x) => Number(x.id) === Number(body.party_id)) : null;
      const invId = nextId(db, "invoices");
      const invNo = `INV-${todayStr().replace(/-/g, "").slice(2, 6)}-${String(invId).padStart(4, "0")}`;
      const _invNowMs = Date.now();
      const _dupInv = (db.invoices || []).find((x) => {
        if (!x || x.deleted_at) return false;
        if ((x.type || "sale") !== (body.type || "sale")) return false;
        if (Number(x.party_id || 0) !== Number(p ? p.id : 0)) return false;
        if (Number(x.total || 0) !== Number(total)) return false;
        if (Number(x.paid_amount || 0) !== Number(paid)) return false;
        if (String(x.notes || "").trim() !== String(body.notes || "").trim()) return false;
        const iMs = Date.parse(String(x.created_at || "").replace(" ", "T"));
        return isFinite(iMs) && Math.abs(_invNowMs - iMs) <= 5000;
      });
      if (_dupInv && !body.allow_duplicate) {
        return jsonRes({ ok: false, error: "تم تسجيل نفس الفاتورة قبل ثوانٍ — تم منع التكرار تلقائياً (" + (_dupInv.invoice_no || "#" + _dupInv.id) + ")", duplicate_id: _dupInv.id }, 409);
      }
      const _reqType = body.type || "sale";
      if ((_reqType === "sale_return" || _reqType === "purchase_return") && body.original_invoice_id) {
        for (const it of items) {
          const chk = validateOriginalInvoiceForReturn(db, _reqType, it.original_invoice_id || body.original_invoice_id, it.product_id, it.qty);
          if (!chk.ok) return jsonRes({ ok: false, error: chk.error }, 400);
        }
      }
      const inv = {
        id: invId, invoice_no: invNo, type: _reqType,
        party_id: p ? p.id : null,
        party_name: p ? p.name : (body.party_name || ((body.type === "purchase" || body.type === "purchase_return") ? "مورد نقدي" : "عميل نقدي")),
        date: body.date || todayStr(), currency_id: Number(body.currency_id || 1),
        subtotal, discount, total, paid_amount: paid,
        remaining: round2(total - paid),
        payment_status: paid >= total ? "paid" : (paid > 0 ? "partial" : "credit"),
        original_invoice_id: body.original_invoice_id ? Number(body.original_invoice_id) : null,
        notes: body.notes || "", created_by_user_id: (getActiveUserObj() ? getActiveUserObj().id : 1), created_by_name: (() => { const au = getActiveUserObj(); if (!au) return db.settings.owner_name || "المالك"; const nm = String(au.display_name || "").trim(); if (nm && nm !== "كاشير" && nm !== "cashier") return nm; return au.username || nm || db.settings.owner_name || "المالك"; })(), created_at: nowIso(),
      };
      stampUserShift(inv);
      db.invoices.unshift(inv);
      touchParty(db, inv.party_id);
      const savedItems = [];
      for (const it of items) {
        const line = {
          id: nextId(db, "invoice_items"), invoice_id: invId,
          product_id: it.product_id ? Number(it.product_id) : null,
          product_name: String(it.product_name).trim(),
          qty: Number(it.qty), unit_price: Number(it.unit_price || 0),
          original_invoice_id: (it.original_invoice_id || body.original_invoice_id) ? Number(it.original_invoice_id || body.original_invoice_id) : null,
          unit_cost: (function () {
            if (it.unit_cost !== undefined && it.unit_cost !== null) return round2(it.unit_cost);
            const _p = it.product_id ? db.products.find((x) => Number(x.id) === Number(it.product_id)) : null;
            if (inv.type === "sale_return") {
              return resolveSaleReturnUnitCost(db, it.product_id, it.original_invoice_id || body.original_invoice_id, _p ? _p.cost_price : 0);
            }
            return round2(_p ? _p.cost_price : 0);
          })(),
          line_total: round2(Number(it.qty) * Number(it.unit_price || 0)),
        };
        db.invoice_items.push(line);
        savedItems.push(line);
        if (line.product_id) {
          const pr = db.products.find((x) => Number(x.id) === line.product_id);
          if (pr) {
            const addStock = inv.type === "purchase" || inv.type === "sale_return";
            pr.stock_qty = round2(Number(pr.stock_qty || 0) + (addStock ? line.qty : -line.qty));
          }
        }
      }
      if (p && (total - paid) > 0) {
        const isDebit = inv.type === "sale" || inv.type === "purchase_return";
        db.transactions.unshift(stampUserShift({
          id: nextId(db, "transactions"), party_id: p.id,
          tx_type: isDebit ? "debit" : "credit",
          direction: isDebit ? "debit" : "credit",
          amount: round2(total - paid), currency_id: inv.currency_id, date: inv.date,
          payment_method: "آجل", description: `متبقي فاتورة ${invNo}`, notes: `متبقي فاتورة ${invNo}`,
          ref_invoice_id: invId, created_at: nowIso(),
        }));
      }
      logAudit(db, "CREATE", "invoice", invNo, `فاتورة ${inv.type} بمبلغ ${total}`);
      saveDb(db);
      return jsonRes({ ok: true, id: invId, invoice: Object.assign({}, inv, { currency_symbol: currSym(db, inv.currency_id) }), items: savedItems });
    }
    if (path.startsWith("/api/invoices/")) {
      const id = Number(path.split("/")[3]);
      const inv = db.invoices.find((x) => Number(x.id) === id);
      if (!inv) return jsonRes({ ok: false, error: "الفاتورة غير موجودة" }, 404);
      if (method === "DELETE") {
        const _pe = checkPerm("delete", "حذف الفاتورة"); if (_pe) return _pe;
        // Reverse stock
        const items = db.invoice_items.filter((x) => Number(x.invoice_id) === id);
        for (const it of items) {
          if (it.product_id) {
            const pr = db.products.find((x) => Number(x.id) === Number(it.product_id));
            if (pr) {
              const wasAdd = inv.type === "purchase" || inv.type === "sale_return";
              pr.stock_qty = round2(Number(pr.stock_qty || 0) + (wasAdd ? -Number(it.qty) : Number(it.qty)));
            }
          }
        }
        db.invoice_items = db.invoice_items.filter((x) => Number(x.invoice_id) !== id);
        db.transactions = db.transactions.filter((t) => Number(t.ref_invoice_id) !== id && !(t.description || "").includes(inv.invoice_no));
        db.invoices = db.invoices.filter((x) => Number(x.id) !== id);
        logAudit(db, "DELETE", "invoice", inv.invoice_no, "حذف فاتورة");
        saveDb(db);
        return jsonRes({ ok: true });
      }
      if (method === "PUT") {
        const _pe = checkPerm("edit", "تعديل الفاتورة"); if (_pe) return _pe;
        if (body.date) { inv.date = String(body.date); inv.invoice_date = String(body.date); }
        if (typeof body.notes === "string") inv.notes = body.notes.trim();
        if (body.total !== undefined && !isNaN(Number(body.total))) {
          const newTotal = Number(body.total);
          inv.total = newTotal;
          inv.subtotal = newTotal + Number(inv.discount || 0);
        }
        if (body.discount !== undefined && !isNaN(Number(body.discount))) {
          inv.discount = Number(body.discount);
          if (body.total === undefined) inv.total = Math.max(0, Number(inv.subtotal || inv.total || 0) - inv.discount);
        }
        if (body.paid !== undefined && !isNaN(Number(body.paid))) {
          inv.paid = Number(body.paid);
          inv.remaining = Math.max(0, Number(inv.total || 0) - inv.paid);
          inv.payment_status = inv.remaining <= 0 ? "paid" : (inv.paid > 0 ? "partial" : "unpaid");
        }
        // Sync linked debit/credit transaction amount if present
        const linked = db.transactions.find((t) => Number(t.invoice_id) === Number(inv.id));
        if (linked) {
          linked.amount = Number(inv.total || 0);
          if (inv.date) { linked.date = inv.date; linked.tx_date = inv.date; }
          if (typeof body.notes === "string" && body.notes.trim()) linked.description = body.notes.trim();
        }
        logAudit(db, "UPDATE", "invoice", inv.id, "تعديل فاتورة " + (inv.invoice_no || ("#" + inv.id)));
        saveDb(db);
        return jsonRes({ ok: true, invoice: inv });
      }
      const p = db.parties.find((x) => Number(x.id) === Number(inv.party_id));
      const items = db.invoice_items.filter((x) => Number(x.invoice_id) === id);
      return jsonRes({
        ok: true,
        invoice: Object.assign({}, inv, { party_phone: p ? (p.phone || "") : "", currency_symbol: currSym(db, inv.currency_id), items }),
        items,
      });
    }

    // Expenses & Cashbox
    if (path === "/api/expenses") {
      if (method === "GET") {
        const q = (qs.get("q") || "").trim().toLowerCase();
        let list = db.expenses.map((e) => Object.assign({}, e, { currency_symbol: currSym(db, e.currency_id) }));
        if (q) list = list.filter((e) => (e.title || "").toLowerCase().includes(q) || (e.category || "").toLowerCase().includes(q));
        return jsonRes({ ok: true, expenses: list });
      }
      const e = stampUserShift({ id: nextId(db, "expenses"), title: String(body.title || "").trim(), category: body.category || "عام", amount: Number(body.amount || 0), currency_id: Number(body.currency_id || 1), date: body.date || todayStr(), notes: String(body.notes || "").trim(), created_at: nowIso() });
      db.expenses.unshift(e); saveDb(db);
      return jsonRes({ ok: true, id: e.id, expense: e });
    }
    if (path.startsWith("/api/expenses/") && method === "DELETE") {
      const _pe = checkPerm("delete", "حذف المصروف"); if (_pe) return _pe;
      const eid = Number(path.split("/")[3]);
      db.expenses = db.expenses.filter((x) => Number(x.id) !== eid);
      saveDb(db);
      return jsonRes({ ok: true });
    }
    if (path === "/api/cashbox") {
      const day = qs.get("date") || todayStr();
      const salesCash = db.invoices.filter((i) => i.type === "sale" && i.date === day).reduce((s, i) => s + Number(i.paid_amount || 0), 0);
      const purCash = db.invoices.filter((i) => i.type === "purchase" && i.date === day).reduce((s, i) => s + Number(i.paid_amount || 0), 0);
      const collections = db.transactions.filter((t) => t.tx_type === "collection" && t.date === day).reduce((s, t) => s + Number(t.amount || 0), 0);
      const payments = db.transactions.filter((t) => t.tx_type === "payment" && t.date === day).reduce((s, t) => s + Number(t.amount || 0), 0);
      const expenses = db.expenses.filter((e) => e.date === day).reduce((s, e) => s + Number(e.amount || 0), 0);
      const cashIn = round2(salesCash + collections);
      const cashOut = round2(purCash + payments + expenses);
      return jsonRes({ ok: true, cashbox: { date: day, sales_cash: round2(salesCash), collections: round2(collections), purchase_cash: round2(purCash), payments: round2(payments), expenses: round2(expenses), total_in: cashIn, total_out: cashOut, net_cash: round2(cashIn - cashOut) } });
    }

    // Installments Scheduling (جدولة الأقساط ومواعيد السداد)
    if (path === "/api/installments" && method === "GET") {
      const today = todayStr();
      const partyId = Number(qs.get("party_id") || 0);
      let list = (db.installments || []).map((ins) => {
        const p = (db.parties || []).find((x) => Number(x.id) === Number(ins.party_id));
        const isOverdue = ins.status !== "paid" && String(ins.due_date || "") < today;
        return Object.assign({}, ins, {
          party_name: p ? p.name : "-",
          party_phone: p ? (p.phone || "") : "",
          overdue: isOverdue,
        });
      });
      if (partyId) list = list.filter((x) => Number(x.party_id) === partyId);
      list.sort((a, b) => String(a.due_date || "").localeCompare(String(b.due_date || "")));
      const overdueCount = list.filter((x) => x.overdue).length;
      const pendingTotal = round2(list.filter((x) => x.status !== "paid").reduce((s, x) => s + Number(x.amount || 0), 0));
      return jsonRes({ ok: true, installments: list, overdue_count: overdueCount, pending_total: pendingTotal });
    }
    if (path === "/api/installments/schedule" && method === "POST") {
      const partyId = Number(body.party_id || 0);
      const total = round2(Number(body.total_amount || 0));
      const count = Math.max(1, Math.min(60, Math.floor(Number(body.count || 1))));
      const intervalDays = Math.max(1, Math.floor(Number(body.interval_days || 30)));
      const startDate = String(body.start_date || todayStr()).slice(0, 10);
      const note = String(body.note || "").trim();
      if (!partyId) return jsonRes({ ok: false, error: "اختر العميل أولاً" }, 400);
      if (total <= 0) return jsonRes({ ok: false, error: "أدخل مبلغاً صحيحاً" }, 400);
      const basePart = Math.floor((total / count) * 100) / 100;
      const created = [];
      const baseDt = new Date(startDate + "T00:00:00");
      for (let i = 0; i < count; i++) {
        const dt = new Date(baseDt.getTime() + (i * intervalDays * 86400000));
        const due = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        const amt = (i === count - 1) ? round2(total - basePart * (count - 1)) : basePart;
        const row = {
          id: nextId(db, "installments"),
          party_id: partyId,
          total_amount: total,
          index_no: i + 1,
          count,
          amount: amt,
          due_date: due,
          status: "pending",
          paid_at: "",
          note,
          created_at: nowIso(),
        };
        db.installments.push(row);
        created.push(row);
      }
      saveDb(db);
      return jsonRes({ ok: true, created });
    }
    if (path.match(/^\/api\/installments\/\d+\/pay$/) && method === "POST") {
      const iid = Number(path.split("/")[3]);
      const ins = (db.installments || []).find((x) => Number(x.id) === iid);
      if (!ins) return jsonRes({ ok: false, error: "القسط غير موجود" }, 404);
      if (ins.status === "paid") return jsonRes({ ok: true, installment: ins });
      ins.status = "paid";
      ins.paid_at = todayStr();
      if (body && body.record_tx) {
        const tx = {
          id: nextId(db, "transactions"),
          party_id: ins.party_id,
          tx_type: "collection",
          amount: ins.amount,
          currency_id: 1,
          exchange_rate: 1,
          date: todayStr(),
          description: `سداد قسط (${ins.index_no}/${ins.count})${ins.note ? " — " + ins.note : ""}`,
          created_at: nowIso(),
        };
        stampUserShift(tx);
        db.transactions.unshift(tx);
      }
      saveDb(db);
      return jsonRes({ ok: true, installment: ins });
    }
    if (path.match(/^\/api\/installments\/\d+$/) && method === "DELETE") {
      const _pe = checkPerm("delete", "الحذف"); if (_pe) return _pe;
      const iid = Number(path.split("/")[3]);
      db.installments = (db.installments || []).filter((x) => Number(x.id) !== iid);
      saveDb(db);
      return jsonRes({ ok: true });
    }

    // Network Cards Distributors (قالب موزعي كروت الشبكات — جلاكسي تك)
    if (path === "/api/network-cards" && method === "GET") {
      const cards = db.network_cards || [];
      const logs = (db.network_card_logs || []).map((l) => {
        const c = cards.find((x) => Number(x.id) === Number(l.card_id));
        const p = (db.parties || []).find((x) => Number(x.id) === Number(l.distributor_id));
        return Object.assign({}, l, {
          card_name: c ? c.name : "-",
          distributor_name: p ? p.name : "عام",
          distributor_phone: p ? (p.phone || "") : "",
        });
      });
      const distMap = {};
      logs.forEach((l) => {
        const k = String(l.distributor_id || 0);
        if (!distMap[k]) distMap[k] = { distributor_id: l.distributor_id, name: l.distributor_name, phone: l.distributor_phone, issued: 0, returned: 0, paid: 0, remaining: 0, qty: 0 };
        if (l.type === "issue") {
          distMap[k].issued = round2(distMap[k].issued + Number(l.total || 0));
          distMap[k].paid = round2(distMap[k].paid + Number(l.paid || 0));
          distMap[k].remaining = round2(distMap[k].remaining + Number(l.remaining || 0));
          distMap[k].qty += Number(l.qty || 0);
        } else if (l.type === "return") {
          distMap[k].returned = round2(distMap[k].returned + Number(l.total || 0));
          distMap[k].remaining = round2(distMap[k].remaining - Number(l.total || 0));
          distMap[k].qty -= Number(l.qty || 0);
        } else if (l.type === "payment") {
          distMap[k].paid = round2(distMap[k].paid + Number(l.paid || 0));
          distMap[k].remaining = round2(distMap[k].remaining - Number(l.paid || 0));
        }
      });
      const totalIssued = round2(logs.filter((l) => l.type === "issue").reduce((s, l) => s + Number(l.total || 0), 0));
      const totalReturned = round2(logs.filter((l) => l.type === "return").reduce((s, l) => s + Number(l.total || 0), 0));
      const totalPaid = round2(logs.reduce((s, l) => s + Number(l.paid || 0), 0));
      const totalRemaining = round2(totalIssued - totalReturned - totalPaid);
      const estProfit = round2(logs.filter((l) => l.type === "issue").reduce((s, l) => {
        const c = cards.find((x) => Number(x.id) === Number(l.card_id));
        const unitProfit = c ? (Number(l.unit_price || 0) - Number(c.cost_price || 0)) : 0;
        return s + (unitProfit * Number(l.qty || 0));
      }, 0));
      return jsonRes({
        ok: true,
        cards,
        logs: sortAscByModified(logs),
        distributors: Object.values(distMap),
        summary: { total_issued: totalIssued, total_returned: totalReturned, total_paid: totalPaid, total_remaining: totalRemaining, est_profit: estProfit },
      });
    }
    if (path === "/api/network-cards" && method === "POST") {
      const name = String(body.name || "").trim();
      if (!name) return jsonRes({ ok: false, error: "اسم الفئة مطلوب" }, 400);
      const c = {
        id: nextId(db, "network_cards"),
        name,
        face_value: Number(body.face_value || 0),
        cost_price: Number(body.cost_price || 0),
        sale_price: Number(body.sale_price || 0),
        stock_qty: Number(body.stock_qty || 0),
        created_at: nowIso(),
      };
      db.network_cards.push(c);
      saveDb(db);
      return jsonRes({ ok: true, card: c });
    }
    if (path.match(/^\/api\/network-cards\/\d+$/) && method === "DELETE") {
      const _pe = checkPerm("delete", "الحذف"); if (_pe) return _pe;
      const cid = Number(path.split("/")[3]);
      db.network_cards = (db.network_cards || []).filter((x) => Number(x.id) !== cid);
      saveDb(db);
      return jsonRes({ ok: true });
    }
    if (path === "/api/network-cards/action" && method === "POST") {
      const type = body.type || "issue";
      const distId = Number(body.distributor_id || 0);
      const cardId = Number(body.card_id || 0);
      const qty = Math.max(0, Number(body.qty || 0));
      const paid = Math.max(0, round2(Number(body.paid || 0)));
      const note = String(body.note || "").trim();
      if (type === "payment") {
        if (Number.isNaN(distId) || distId < 0 || paid <= 0) return jsonRes({ ok: false, error: "أدخل مبلغ تحصيل صحيح أكبر من صفر" }, 400);
        const log = { id: nextId(db, "network_card_logs"), card_id: 0, distributor_id: distId, qty: 0, unit_price: 0, total: 0, paid, remaining: -paid, type: "payment", date: body.date || todayStr(), note, created_at: nowIso() };
        db.network_card_logs.unshift(log);
        saveDb(db);
        return jsonRes({ ok: true, log });
      }
      const card = (db.network_cards || []).find((x) => Number(x.id) === cardId);
      if (!card) return jsonRes({ ok: false, error: "اختر فئة الكرت" }, 400);
      if (qty <= 0) return jsonRes({ ok: false, error: "أدخل عدداً صحيحاً للكروت" }, 400);
      const unitPrice = body.unit_price !== undefined && body.unit_price !== "" ? Number(body.unit_price) : Number(card.sale_price || 0);
      const total = round2(unitPrice * qty);
      if (type === "issue") card.stock_qty = Math.max(0, Number(card.stock_qty || 0) - qty);
      else if (type === "return") card.stock_qty = Number(card.stock_qty || 0) + qty;
      const remaining = type === "issue" ? round2(total - paid) : round2(-total);
      const log = { id: nextId(db, "network_card_logs"), card_id: cardId, distributor_id: distId, qty, unit_price: unitPrice, total, paid: type === "issue" ? paid : 0, remaining, type, date: body.date || todayStr(), note, created_at: nowIso() };
      db.network_card_logs.unshift(log);
      saveDb(db);
      return jsonRes({ ok: true, log });
    }
    if (path.match(/^\/api\/network-cards\/logs\/\d+$/) && method === "DELETE") {
      const _pe = checkPerm("delete", "الحذف"); if (_pe) return _pe;
      const lid = Number(path.split("/")[4]);
      db.network_card_logs = (db.network_card_logs || []).filter((x) => Number(x.id) !== lid);
      saveDb(db);
      return jsonRes({ ok: true });
    }


    // =========================================================================
    // v39: Quotations (عروض الأسعار والتحويل لفاتورة)
    // =========================================================================
    if (path === "/api/quotations" && method === "GET") {
      const list = (db.quotations || []).map((q) => {
        const p = (db.parties || []).find((x) => Number(x.id) === Number(q.party_id));
        return Object.assign({}, q, { party_name: p ? p.name : (q.party_name || "عميل عام"), party_phone: p ? (p.phone || "") : "" });
      });
      return jsonRes({ ok: true, quotations: list });
    }
    if (path === "/api/quotations" && method === "POST") {
      const items = Array.isArray(body.items) ? body.items : [];
      if (!items.length) return jsonRes({ ok: false, error: "أضف صنفاً واحداً على الأقل" }, 400);
      const subtotal = round2(items.reduce((s, it) => s + Number(it.qty || 0) * Number(it.unit_price || 0), 0));
      const discount = round2(Math.max(0, Number(body.discount || 0)));
      const total = round2(Math.max(0, subtotal - discount));
      const _qidNew = nextId(db, "quotations");
      const q = {
        id: _qidNew,
        ref_no: String(body.ref_no || ("QT-" + String(todayStr()).slice(0, 4) + "-" + String(_qidNew).padStart(4, "0"))).trim(),
        revision: 1,
        party_id: body.party_id ? Number(body.party_id) : null,
        party_name: String(body.party_name || "").trim(),
        date: body.date || todayStr(),
        currency: String(body.currency || (db.settings && db.settings.currency) || "ر.ي"),
        valid_until: body.valid_until || "",
        items: items.map((it) => ({
          product_id: Number(it.product_id || 0),
          name: String(it.name || "").trim(),
          unit: String(it.unit || "قطعة").trim(),
          qty: Number(it.qty || 1),
          unit_price: Number(it.unit_price || 0),
          total: round2(Number(it.qty || 1) * Number(it.unit_price || 0)),
          note: String(it.note || "").trim(),
        })),
        subtotal,
        discount,
        total,
        notes: String(body.notes || "").trim(),
        status: "open",
        converted_invoice_id: null,
        created_at: nowIso(),
      };
      db.quotations.unshift(q);
      saveDb(db);
      return jsonRes({ ok: true, quotation: q });
    }
    if (path.match(/^\/api\/quotations\/\d+\/convert$/) && method === "POST") {
      const qid = Number(path.split("/")[3]);
      const q = (db.quotations || []).find((x) => Number(x.id) === qid);
      if (!q) return jsonRes({ ok: false, error: "عرض السعر غير موجود" }, 404);
      if (q.status === "converted") return jsonRes({ ok: false, error: "تم تحويل هذا العرض مسبقاً" }, 400);
      const invId = nextId(db, "invoices");
      const paid = body && body.mode === "cash" ? q.total : 0;
      const inv = {
        id: invId,
        invoice_no: "INV-" + String(invId).padStart(4, "0"),
        type: "sale",
        party_id: q.party_id || null,
        currency_id: 1,
        date: todayStr(),
        subtotal: q.subtotal,
        discount: q.discount,
        total: q.total,
        paid_amount: paid,
        paid,
        remaining: round2(q.total - paid),
        payment_status: paid >= q.total ? "paid" : (paid > 0 ? "partial" : "unpaid"),
        notes: `محوّل من عرض سعر #${q.id}${q.notes ? " — " + q.notes : ""}`,
        created_at: nowIso(),
      };
      stampUserShift(inv);
      db.invoices.unshift(inv);
      (q.items || []).forEach((it) => {
        db.invoice_items.push({
          id: nextId(db, "invoice_items"),
          invoice_id: invId,
          product_id: Number(it.product_id || 0),
          product_name: it.name,
          qty: Number(it.qty || 1),
          unit_price: Number(it.unit_price || 0),
          total: round2(Number(it.qty || 1) * Number(it.unit_price || 0)),
        });
        if (it.product_id) {
          const pr = (db.products || []).find((p) => Number(p.id) === Number(it.product_id));
          if (pr) pr.stock_qty = round2(Number(pr.stock_qty || 0) - Number(it.qty || 0));
        }
      });
      if (q.party_id && paid < q.total) {
        db.transactions.unshift(stampUserShift({
          id: nextId(db, "transactions"),
          party_id: Number(q.party_id),
          tx_type: "debt",
          amount: round2(q.total - paid),
          currency_id: 1,
          exchange_rate: 1,
          date: todayStr(),
          description: `فاتورة مبيعات #${inv.invoice_no} (من عرض سعر #${q.id})`,
          invoice_id: invId,
          created_at: nowIso(),
        }));
      }
      q.status = "converted";
      q.converted_invoice_id = invId;
      saveDb(db);
      return jsonRes({ ok: true, invoice: inv, quotation: q });
    }
    if (path.match(/^\/api\/quotations\/\d+$/) && method === "PUT") {
      const qid = Number(path.split("/")[3]);
      const q = (db.quotations || []).find((x) => Number(x.id) === qid);
      if (!q) return jsonRes({ ok: false, error: "عرض السعر غير موجود" }, 404);
      const items = Array.isArray(body.items) ? body.items : (q.items || []);
      if (!items.length) return jsonRes({ ok: false, error: "أضف صنفاً واحداً على الأقل" }, 400);
      const subtotal = round2(items.reduce((s, it) => s + Number(it.qty || 0) * Number(it.unit_price || 0), 0));
      const discount = round2(Math.max(0, Number(body.discount != null ? body.discount : q.discount || 0)));
      const total = round2(Math.max(0, subtotal - discount));
      q.party_id = body.party_id ? Number(body.party_id) : (body.party_id === null || body.party_id === "" ? null : q.party_id);
      q.party_name = body.party_name != null ? String(body.party_name).trim() : q.party_name;
      if (body.ref_no != null && String(body.ref_no).trim()) q.ref_no = String(body.ref_no).trim();
      if (body.date) q.date = body.date;
      if (body.currency != null && String(body.currency).trim()) q.currency = String(body.currency).trim();
      if (body.valid_until != null) q.valid_until = body.valid_until;
      q.items = items.map((it) => ({
        product_id: Number(it.product_id || 0),
        name: String(it.name || "").trim(),
        unit: String(it.unit || "قطعة").trim(),
        qty: Number(it.qty || 1),
        unit_price: Number(it.unit_price || 0),
        total: round2(Number(it.qty || 1) * Number(it.unit_price || 0)),
        note: String(it.note || "").trim(),
      }));
      q.subtotal = subtotal;
      q.discount = discount;
      q.total = total;
      if (body.notes != null) q.notes = String(body.notes).trim();
      q.revision = Number(q.revision || 1) + 1;
      q.updated_at = nowIso();
      saveDb(db);
      return jsonRes({ ok: true, quotation: q });
    }
    if (path.match(/^\/api\/quotations\/\d+$/) && method === "DELETE") {
      const _pe = checkPerm("delete", "الحذف"); if (_pe) return _pe;
      const qid = Number(path.split("/")[3]);
      db.quotations = (db.quotations || []).filter((x) => Number(x.id) !== qid);
      saveDb(db);
      return jsonRes({ ok: true });
    }

    // =========================================================================
    // v39: Quick Sale & Purchase Returns (مرتجع مبيعات ومشتريات سريع)
    // =========================================================================
    if (path === "/api/returns/quick" && method === "POST") {
      const rType = body.type === "purchase_return" ? "purchase_return" : "sale_return";
      const prodId = Number(body.product_id || 0);
      const pr = (db.products || []).find((p) => Number(p.id) === prodId);
      if (!pr) return jsonRes({ ok: false, error: "اختر الصنف أولاً" }, 400);
      const qty = Math.max(0.01, Number(body.qty || 0));
      const unitPrice = body.unit_price !== undefined && body.unit_price !== "" ? Number(body.unit_price) : Number(rType === "sale_return" ? pr.sale_price : pr.cost_price);
      const total = round2(qty * unitPrice);
      const partyId = body.party_id ? Number(body.party_id) : null;
      const settleMode = body.settle_mode === "cash" ? "cash" : "account";
      const origInvId = body.original_invoice_id ? Number(body.original_invoice_id) : null;
      const origCheck = validateOriginalInvoiceForReturn(db, rType, origInvId, prodId, qty);
      if (!origCheck.ok) return jsonRes({ ok: false, error: origCheck.error }, 400);
      if (settleMode === "account" && !partyId && !(origCheck.origInv && origCheck.origInv.party_id)) {
        return jsonRes({ ok: false, error: "يرجى اختيار العميل/المورّد أولاً لتسوية المرتجع على الحساب" }, 400);
      }
      const effectivePartyId = partyId || (origCheck.origInv ? (origCheck.origInv.party_id || null) : null);
      const rawPaid = (body.paid_amount !== undefined && body.paid_amount !== "" && body.paid_amount !== null)
        ? Math.min(total, Math.max(0, round2(Number(body.paid_amount))))
        : (settleMode === "cash" ? total : 0);
      const remAmt = round2(Math.max(0, total - rawPaid));
      const payStatus = rawPaid >= total ? "paid" : (rawPaid > 0 ? "partial" : "credit");
      const invId = nextId(db, "invoices");
      const inv = {
        id: invId,
        invoice_no: (rType === "sale_return" ? "SR-" : "PR-") + String(invId).padStart(4, "0"),
        type: rType,
        party_id: effectivePartyId,
        currency_id: 1,
        date: body.date || todayStr(),
        subtotal: total,
        discount: 0,
        total,
        paid_amount: rawPaid,
        paid: rawPaid,
        remaining: remAmt,
        payment_status: payStatus,
        settled_via_account: settleMode === "account",
        original_invoice_id: origInvId,
        notes: String(body.notes || (rType === "sale_return" ? "مرتجع مبيعات سريع" : "مرتجع مشتريات سريع")).trim(),
        created_at: nowIso(),
      };
      stampUserShift(inv);
      db.invoices.unshift(inv);
      db.invoice_items.push({
        id: nextId(db, "invoice_items"),
        invoice_id: invId,
        product_id: prodId,
        product_name: pr.name,
        qty,
        unit_price: unitPrice,
        original_invoice_id: origInvId,
        unit_cost: (origCheck.origLine && origCheck.origLine.unit_cost !== undefined && origCheck.origLine.unit_cost !== null && !Number.isNaN(Number(origCheck.origLine.unit_cost)))
          ? round2(Number(origCheck.origLine.unit_cost))
          : (rType === "sale_return"
              ? resolveSaleReturnUnitCost(db, prodId, origInvId, pr.cost_price || 0)
              : round2(pr.cost_price || 0)),
        line_total: total,
        total,
      });
      if (rType === "sale_return") pr.stock_qty = round2(Number(pr.stock_qty || 0) + qty);
      else pr.stock_qty = round2(Math.max(0, Number(pr.stock_qty || 0) - qty));
      if (effectivePartyId && remAmt > 0 && settleMode === "account") {
        db.transactions.unshift(stampUserShift({
          id: nextId(db, "transactions"),
          party_id: effectivePartyId,
          tx_type: rType === "sale_return" ? "collection" : "payment",
          amount: remAmt,
          currency_id: 1,
          exchange_rate: 1,
          date: inv.date,
          description: `${rType === "sale_return" ? "مرتجع مبيعات" : "مرتجع مشتريات"} — ${pr.name} × ${qty}`,
          invoice_id: invId,
          created_at: nowIso(),
        }));
      }
      saveDb(db);
      return jsonRes({ ok: true, invoice: inv, product: pr });
    }

    // =========================================================================
    // v39: Top Selling, Highest Profit & Stagnant Products Report
    // =========================================================================
    if (path === "/api/reports/top-products" && method === "GET") {
      const days = Number(qs.get("days") || 30);
      const cutoff = days > 0 ? new Date(Date.now() - days * 86400000).toISOString().slice(0, 10) : "";
      const invTypeMap = {};
      (db.invoices || []).forEach((i) => {
        if (!i || i.deleted_at) return;
        if (cutoff && String(i.date || "") < cutoff) return;
        if (i.type === "sale" || i.type === "sale_return") {
          invTypeMap[Number(i.id)] = i;
        }
      });
      const stats = {};
      (db.invoice_items || []).forEach((it) => {
        const inv = invTypeMap[Number(it.invoice_id)];
        if (!inv) return;
        const sign = inv.type === "sale_return" ? -1 : 1;
        const pid = Number(it.product_id || 0);
        const key = pid ? String(pid) : ("n:" + String(it.product_name || it.name || "غير مسمى"));
        const p = pid ? (db.products || []).find((x) => Number(x.id) === pid) : null;
        if (!stats[key]) {
          stats[key] = {
            product_id: pid,
            name: p ? p.name : (it.product_name || it.name || "صنف"),
            qty: 0,
            return_qty: 0,
            revenue: 0,
            cost: 0,
            profit: 0,
          };
        }
        const q = Number(it.qty || 0);
        const rev = Number(it.line_total !== undefined ? it.line_total : (it.total !== undefined ? it.total : q * Number(it.unit_price || 0)));
        const unitCost = (it.unit_cost !== undefined && it.unit_cost !== null && !Number.isNaN(Number(it.unit_cost)))
          ? Number(it.unit_cost)
          : (inv.type === "sale_return"
              ? resolveSaleReturnUnitCost(db, pid, it.original_invoice_id || inv.original_invoice_id, p ? p.cost_price : 0)
              : Number(p ? p.cost_price : 0));
        const cst = q * unitCost;
        stats[key].qty = round2(stats[key].qty + sign * q);
        if (sign < 0) stats[key].return_qty = round2(stats[key].return_qty + q);
        stats[key].revenue = round2(stats[key].revenue + sign * rev);
        stats[key].cost = round2(stats[key].cost + sign * cst);
        stats[key].profit = round2(stats[key].revenue - stats[key].cost);
      });
      const allStats = Object.values(stats);
      const soldIds = new Set(allStats.filter((x) => x.product_id).map((x) => Number(x.product_id)));
      const topSelling = [...allStats].sort((a, b) => b.qty - a.qty).slice(0, 30);
      const topProfit = [...allStats].sort((a, b) => b.profit - a.profit).slice(0, 30);
      const stagnant = (db.products || [])
        .filter((p) => Number(p.stock_qty || 0) > 0 && !soldIds.has(Number(p.id)))
        .map((p) => ({
          product_id: p.id,
          name: p.name,
          stock_qty: Number(p.stock_qty || 0),
          cost_value: round2(Number(p.stock_qty || 0) * Number(p.cost_price || 0)),
        }))
        .sort((a, b) => b.cost_value - a.cost_value);
      return jsonRes({ ok: true, days, top_selling: topSelling, top_profit: topProfit, stagnant });
    }

    // =========================================================================
    // v39: Supplier Bills & Due Dates (إدارة التزامات الموردين ومواعيد السداد)
    // =========================================================================
    if (path === "/api/supplier-bills" && method === "GET") {
      const today = todayStr();
      const list = (db.supplier_bills || []).map((b) => {
        const p = (db.parties || []).find((x) => Number(x.id) === Number(b.party_id));
        const overdue = b.status !== "paid" && String(b.due_date || "") < today;
        return Object.assign({}, b, { supplier_name: p ? p.name : (b.supplier_name || "مورّد"), supplier_phone: p ? (p.phone || "") : "", overdue });
      }).sort((a, b) => String(a.due_date || "").localeCompare(String(b.due_date || "")));
      const pendingTotal = round2(list.filter((x) => x.status !== "paid").reduce((s, x) => s + Number(x.amount || 0), 0));
      const overdueCount = list.filter((x) => x.overdue).length;
      return jsonRes({ ok: true, bills: list, pending_total: pendingTotal, overdue_count: overdueCount });
    }
    if (path === "/api/supplier-bills" && method === "POST") {
      const amount = round2(Number(body.amount || 0));
      if (amount <= 0) return jsonRes({ ok: false, error: "أدخل مبلغاً صحيحاً" }, 400);
      const b = {
        id: nextId(db, "supplier_bills"),
        party_id: Number(body.party_id || 0),
        supplier_name: String(body.supplier_name || "").trim(),
        amount,
        due_date: body.due_date || todayStr(),
        note: String(body.note || "").trim(),
        status: "pending",
        paid_at: "",
        created_at: nowIso(),
      };
      db.supplier_bills.push(b);
      saveDb(db);
      return jsonRes({ ok: true, bill: b });
    }
    if (path.match(/^\/api\/supplier-bills\/\d+\/pay$/) && method === "POST") {
      const bid = Number(path.split("/")[3]);
      const b = (db.supplier_bills || []).find((x) => Number(x.id) === bid);
      if (!b) return jsonRes({ ok: false, error: "الفاتورة غير موجودة" }, 404);
      if (b.status === "paid") return jsonRes({ ok: true, bill: b });
      b.status = "paid";
      b.paid_at = todayStr();
      if (body && body.record_tx && b.party_id) {
        db.transactions.unshift(stampUserShift({
          id: nextId(db, "transactions"),
          party_id: Number(b.party_id),
          tx_type: "payment",
          amount: b.amount,
          currency_id: 1,
          exchange_rate: 1,
          date: todayStr(),
          description: `سداد فاتورة مورّد${b.note ? " — " + b.note : ""}`,
          created_at: nowIso(),
        }));
      }
      saveDb(db);
      return jsonRes({ ok: true, bill: b });
    }
    if (path.match(/^\/api\/supplier-bills\/\d+$/) && method === "DELETE") {
      const _pe = checkPerm("delete", "الحذف"); if (_pe) return _pe;
      const bid = Number(path.split("/")[3]);
      db.supplier_bills = (db.supplier_bills || []).filter((x) => Number(x.id) !== bid);
      saveDb(db);
      return jsonRes({ ok: true });
    }

    // =========================================================================
    // v39: Multi-Warehouse & Stock Transfers (تعدد المخازن والنقل بينها)
    // =========================================================================
    if (path === "/api/warehouses" && method === "GET") {
      const whs = db.warehouses || [];
      const prods = (db.products || []).map((p) => {
        const ws = Object.assign({}, p.wh_stock || {});
        if (!Object.keys(ws).length) ws["1"] = Number(p.stock_qty || 0);
        return { id: p.id, name: p.name, stock_qty: Number(p.stock_qty || 0), wh_stock: ws };
      });
      const transfers = (db.warehouse_transfers || []).map((t) => {
        const f = whs.find((w) => Number(w.id) === Number(t.from_wh_id));
        const to = whs.find((w) => Number(w.id) === Number(t.to_wh_id));
        const p = (db.products || []).find((x) => Number(x.id) === Number(t.product_id));
        return Object.assign({}, t, { from_name: f ? f.name : "-", to_name: to ? to.name : "-", product_name: p ? p.name : "-" });
      });
      return jsonRes({ ok: true, warehouses: whs, products: prods, transfers });
    }
    if (path === "/api/warehouses" && method === "POST") {
      const name = String(body.name || "").trim();
      if (!name) return jsonRes({ ok: false, error: "أدخل اسم المخزن أو الفرع" }, 400);
      const w = { id: nextId(db, "warehouses"), name, is_default: 0 };
      db.warehouses.push(w);
      saveDb(db);
      return jsonRes({ ok: true, warehouse: w });
    }
    if (path === "/api/warehouses/transfer" && method === "POST") {
      const pid = Number(body.product_id || 0);
      const fromId = Number(body.from_wh_id || 0);
      const toId = Number(body.to_wh_id || 0);
      const qty = Number(body.qty || 0);
      if (!pid || !fromId || !toId || fromId === toId) return jsonRes({ ok: false, error: "اختر الصنف ومخزنين مختلفين" }, 400);
      if (qty <= 0) return jsonRes({ ok: false, error: "أدخل كمية صحيحة" }, 400);
      const p = (db.products || []).find((x) => Number(x.id) === pid);
      if (!p) return jsonRes({ ok: false, error: "الصنف غير موجود" }, 404);
      if (!p.wh_stock || typeof p.wh_stock !== "object") {
        p.wh_stock = { "1": Number(p.stock_qty || 0) };
      }
      const fk = String(fromId), tk = String(toId);
      const avail = Number(p.wh_stock[fk] || 0);
      if (avail < qty) return jsonRes({ ok: false, error: `الكمية المتوفرة في المخزن المصدر غير كافية (${avail})` }, 400);
      p.wh_stock[fk] = round2(avail - qty);
      p.wh_stock[tk] = round2(Number(p.wh_stock[tk] || 0) + qty);
      p.stock_qty = round2(Object.values(p.wh_stock).reduce((s, v) => s + Number(v || 0), 0));
      const tr = { id: nextId(db, "warehouse_transfers"), product_id: pid, from_wh_id: fromId, to_wh_id: toId, qty, note: String(body.note || "").trim(), date: todayStr(), created_at: nowIso() };
      db.warehouse_transfers.unshift(tr);
      saveDb(db);
      return jsonRes({ ok: true, transfer: tr, product: p });
    }
    if (path.match(/^\/api\/warehouses\/\d+$/) && method === "DELETE") {
      const _pe = checkPerm("delete", "الحذف"); if (_pe) return _pe;
      const wid = Number(path.split("/")[3]);
      if (wid === 1) return jsonRes({ ok: false, error: "لا يمكن حذف المحل الرئيسي" }, 400);
      db.warehouses = (db.warehouses || []).filter((w) => Number(w.id) !== wid);
      saveDb(db);
      return jsonRes({ ok: true });
    }


    // =========================================================================
    // v42: SQLite .db raw export & import
    // =========================================================================
    if (path === "/api/db/raw" && method === "GET") {
      return jsonRes({ ok: true, db });
    }
    if (path === "/api/db/import-sqlite" && method === "POST") {
      const incoming = body && body.data;
      if (!incoming || typeof incoming !== "object") return jsonRes({ ok: false, error: "ملف قاعدة البيانات غير صالح" }, 400);
      const tbls = ["currencies","parties","transactions","products","invoices","invoice_items","expenses","installments","network_cards","network_card_logs","quotations","supplier_bills","warehouses","warehouse_transfers","distributors","distributor_ops"];
      let importedCount = 0;
      tbls.forEach((t) => {
        if (Array.isArray(incoming[t]) && incoming[t].length) {
          db[t] = incoming[t];
          importedCount += incoming[t].length;
          const maxId = incoming[t].reduce((m, r) => Math.max(m, Number(r.id || 0)), 0);
          db.seq[t] = Math.max(Number(db.seq[t] || 1), maxId + 1);
        }
      });
      if (incoming.settings && typeof incoming.settings === "object") {
        const keep = ["device_id","license_status","license_plan","license_key","license_owner","license_phone","license_address","license_expires_at","trial_started_at","backup_pin","app_lock_pin_hash","app_lock_enabled"];
        const savedKeep = {};
        keep.forEach((k) => { if (db.settings[k] !== undefined) savedKeep[k] = db.settings[k]; });
        Object.assign(db.settings, incoming.settings, savedKeep);
      }
      saveDb(db);
      return jsonRes({ ok: true, count: importedCount });
    }

    // =========================================================================
    // v42: Distributors Module (بيع، شراء، مرتجع، تحصيل، خصم%، عمولة%، تقارير)
    // =========================================================================
    // ======= v48: Permissions Manager, Day Close Lock & Per-User Cashboxes =======
    if (!Array.isArray(db.user_cashbox_ops)) db.user_cashbox_ops = [];
    if (!Array.isArray(db.closed_dates)) db.closed_dates = [];

    if (path === "/api/reports/zreport/detailed" && method === "GET") {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const qDate = (typeof urlObj !== "undefined" && urlObj.searchParams) ? urlObj.searchParams.get("date") : null;
      const dt = (qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate)) ? qDate : todayStr();
      const utcIso = todayStr();
      const matchDate = (val) => {
        const s = String(val || "");
        if (!s) return false;
        if (s.startsWith(dt)) return true;
        if (!qDate && utcIso !== dt && s.startsWith(utcIso)) return true;
        return false;
      };
      const invs = (db.invoices || []).filter((i) => !i.deleted_at && matchDate(i.date || i.invoice_date || i.created_at));
      const sales = invs.filter((i) => i.type === "sale");
      const purchases = invs.filter((i) => i.type === "purchase");
      const txs = (db.transactions || []).filter((t) => !t.deleted_at && matchDate(t.date || t.tx_date || t.created_at));
      const collections = txs.filter((t) => t.tx_type === "collection");
      const vouchers = txs.filter((t) => t.tx_type !== "collection");
      const expenses = (db.expenses || []).filter((e) => !e.deleted_at && matchDate(e.date || e.expense_date || e.created_at));
      const transfers = (db.user_cashbox_ops || []).filter((o) => o.op_type === "transfer_to_main" && matchDate(o.date || o.created_at));

      const sumArr = (arr, k) => round2(arr.reduce((s, x) => s + Number(x[k] || 0), 0));
      const salesTotal = sumArr(sales, "total");
      const salesPaid = round2(sales.reduce((s, x) => s + Number(x.paid_amount || x.paid || 0), 0));
      const purchasesTotal = sumArr(purchases, "total");
      const collectionsTotal = sumArr(collections, "amount");
      const vouchersTotal = sumArr(vouchers, "amount");
      const expensesTotal = sumArr(expenses, "amount");
      const transfersTotal = sumArr(transfers, "amount");
      const paymentsTotal = round2(txs.filter((t) => t.tx_type === "payment").reduce((s, x) => s + Number(x.amount || 0), 0));
      const netCash = round2(salesPaid + collectionsTotal - paymentsTotal - expensesTotal);
      let netProfit = round2(salesTotal - purchasesTotal - expensesTotal);
      try { const pnl = computePnl(db, dt, dt); if (pnl && pnl.net_profit !== undefined) netProfit = round2(Number(pnl.net_profit)); } catch (e) {}

      return jsonRes({
        ok: true,
        date: dt,
        shop_name: (db.settings.shop_name || "دفتري").trim(),
        currency: (db.settings.currency || "ر.ي").trim(),
        totals: {
          sales: salesTotal, sales_cash: salesPaid, purchases: purchasesTotal,
          collections: collectionsTotal, vouchers: vouchersTotal,
          expenses: expensesTotal, transfers: transfersTotal,
          payments: paymentsTotal, net_cash: netCash, net_profit: netProfit,
        },
        sales, purchases, collections, expenses, transfers, vouchers,
      });
    }

    // ======= v51: Professional Cashier Shift Accounting & Audited Handover =======
    if (!Array.isArray(db.shifts)) db.shifts = [];

    function computeShiftSnapshot(shift) {
      const uid = Number(shift.user_id);
      const startIso = shift.opened_at || "";
      const endIso = shift.closed_at || "9999-12-31T23:59:59.999Z";
      const inWindow = (createdAt) => {
        const ts = String(createdAt || "");
        if (!ts) return false;
        return ts >= startIso && ts <= endIso;
      };
      const sid = Number(shift.id || 0);
      const belongsToShift = (row) => {
        if (row.shift_id !== undefined && row.shift_id !== null && Number(row.shift_id) > 0) {
          return Number(row.shift_id) === sid;
        }
        if (!inWindow(row.created_at || row.date)) return false;
        if (row.created_by_user_id !== undefined && row.created_by_user_id !== null) {
          return Number(row.created_by_user_id) === uid;
        }
        return uid === 1;
      };

      const invs = (db.invoices || []).filter((i) => !i.deleted_at && belongsToShift(i));
      const txs = (db.transactions || []).filter((t) => !t.deleted_at && belongsToShift(t) && !String(t.notes || "").startsWith("ترحيل إغلاق وردية"));
      const exps = (db.expenses || []).filter((e) => !e.deleted_at && belongsToShift(e));

      let salesCash = 0, salesCredit = 0, returnsCash = 0, collectionsCash = 0, paymentsCash = 0, expensesCash = 0;
      const ops = [];

      invs.forEach((i) => {
        const tot = Number(i.total || 0);
        const pd = Number(i.paid_amount || i.paid || 0);
        if (i.type === "sale") {
          salesCash += pd;
          salesCredit += Math.max(0, tot - pd);
          ops.push({ time: i.created_at, kind: "sale", label: `فاتورة بيع #${i.id}`, party: i.party_name || "نقدي عام", amount: pd, credit: Math.max(0, tot - pd) });
        } else if (i.type === "sale_return") {
          returnsCash += pd;
          ops.push({ time: i.created_at, kind: "return", label: `مرتجع بيع #${i.id}`, party: i.party_name || "عام", amount: -pd, credit: 0 });
        } else if (i.type === "purchase") {
          paymentsCash += pd;
          ops.push({ time: i.created_at, kind: "purchase", label: `فاتورة شراء #${i.id}`, party: i.party_name || "مورد", amount: -pd, credit: 0 });
        }
      });
      txs.forEach((t) => {
        const amt = Number(t.amount || 0);
        if (t.tx_type === "collection") {
          collectionsCash += amt;
          ops.push({ time: t.created_at, kind: "collection", label: "سند قبض / تحصيل", party: t.party_name || "عام", amount: amt, credit: 0 });
        } else if (t.tx_type === "payment") {
          paymentsCash += amt;
          ops.push({ time: t.created_at, kind: "payment", label: "سند صرف / دفع", party: t.party_name || "عام", amount: -amt, credit: 0 });
        }
      });
      exps.forEach((e) => {
        const amt = Number(e.amount || 0);
        expensesCash += amt;
        ops.push({ time: e.created_at, kind: "expense", label: `مصروف: ${e.title || e.category || "عام"}`, party: "-", amount: -amt, credit: 0 });
      });

      ops.sort((a, b) => String(b.time || "").localeCompare(String(a.time || "")));
      const opening = Number(shift.opening_cash || 0);
      const expectedCash = round2(opening + salesCash + collectionsCash - returnsCash - paymentsCash - expensesCash);
      return {
        opening_cash: round2(opening),
        sales_cash: round2(salesCash),
        sales_credit: round2(salesCredit),
        returns_cash: round2(returnsCash),
        collections_cash: round2(collectionsCash),
        payments_cash: round2(paymentsCash),
        expenses_cash: round2(expensesCash),
        expected_cash: expectedCash,
        ops_count: ops.length,
        ops: ops.slice(0, 100),
      };
    }

    if (path === "/api/shifts/current" && method === "GET") {
      const qUid = (typeof urlObj !== "undefined" && urlObj.searchParams) ? urlObj.searchParams.get("user_id") : null;
      const activeU = getActiveUserObj() || { id: 1, display_name: db.settings.owner_name || "المالك", role: "admin" };
      const uid = qUid ? Number(qUid) : Number(activeU.id);
      const openShift = (db.shifts || []).find((s) => Number(s.user_id) === uid && s.status === "open") || null;
      const closedShifts = (db.shifts || []).filter((s) => s.status === "closed").sort((a, b) => Number(b.id) - Number(a.id));
      const lastClosedShift = closedShifts.length ? closedShifts[0] : null;
      return jsonRes({
        ok: true,
        active_user: activeU,
        login_at: db.settings.active_login_at || "",
        shift: openShift ? enrichShift(openShift) : null,
        last_closed_shift: lastClosedShift ? enrichShift(lastClosedShift) : null,
        snapshot: openShift ? computeShiftSnapshot(openShift) : null,
      });
    }

    if (path === "/api/shifts/open" && method === "POST") {
      const activeU = getActiveUserObj() || { id: 1, display_name: db.settings.owner_name || "المالك", role: "admin" };
      const uid = Number(body.user_id || activeU.id);
      const existing = (db.shifts || []).find((s) => Number(s.user_id) === uid && s.status === "open");
      if (existing) return jsonRes({ ok: false, error: "توجد وردية مفتوحة حالياً لهذا المستخدم — أغلقها أولاً" }, 400);
      const userObj = (db.users || []).find((u) => Number(u.id) === uid);
      const opening = Math.max(0, round2(Number(body.opening_cash || 0)));
      const sid = (db.shifts.reduce((m, x) => Math.max(m, Number(x.id || 0)), 0)) + 1;
      const sh = {
        id: sid,
        user_id: uid,
        user_name: userObj ? bestUserName(userObj) : bestUserName(activeU),
        opening_cash: opening,
        opened_at: nowIso(),
        date: todayStr(),
        status: "open",
        notes: String(body.notes || "").trim(),
      };
      db.shifts.push(sh);
      try { logAudit(db, "shift_open", "shift", sh.id, `فتح وردية #${sh.id} للمستخدم ${sh.user_name} بعهدة ${opening}`); } catch (e) {}
      saveDb(db);
      return jsonRes({ ok: true, shift: sh, snapshot: computeShiftSnapshot(sh) });
    }

    if (path === "/api/shifts/close" && method === "POST") {
      const sid = Number(body.shift_id || 0);
      const sh = (db.shifts || []).find((s) => Number(s.id) === sid && s.status === "open");
      if (!sh) return jsonRes({ ok: false, error: "الوردية غير موجودة أو مغلقة مسبقاً" }, 404);
      const snap = computeShiftSnapshot(sh);
      const actual = round2(Number(body.actual_cash ?? snap.expected_cash));
      const transferAmt = Math.max(0, round2(Number(body.transfer_to_main ?? actual)));
      const variance = round2(actual - snap.expected_cash);
      const retained = round2(Math.max(0, actual - transferAmt));
      const closeNotes = String(body.notes || "").trim();
      const activeU = getActiveUserObj();

      sh.status = "closed";
      sh.closed_at = nowIso();
      sh.closed_by = activeU ? activeU.display_name : "النظام";
      sh.expected_cash = snap.expected_cash;
      sh.actual_cash = actual;
      sh.variance = variance;
      sh.transferred_to_main = transferAmt;
      sh.retained_float = retained;
      sh.sales_cash = snap.sales_cash;
      sh.sales_credit = snap.sales_credit;
      sh.returns_cash = snap.returns_cash;
      sh.collections_cash = snap.collections_cash;
      sh.payments_cash = snap.payments_cash;
      sh.expenses_cash = snap.expenses_cash;
      sh.close_notes = closeNotes;

      // Auto-post transfer into Main Cashbox (transactions)
      if (transferAmt > 0) {
        const nextTxId = ((db.transactions || []).reduce((m, x) => Math.max(m, Number(x.id || 0)), 0)) + 1;
        db.transactions.push({
          id: nextTxId,
          party_id: null,
          party_name: `صندوق الكاشير: ${sh.user_name}`,
          tx_type: "collection",
          direction: "credit",
          amount: transferAmt,
          date: todayStr(),
          notes: `ترحيل إغلاق وردية كاشير #${sh.id} (${sh.user_name}) — ${variance === 0 ? "مطابق" : (variance < 0 ? "عجز " + Math.abs(variance) : "زيادة " + variance)}`,
          created_by_user_id: sh.user_id,
          created_by_name: sh.user_name,
          created_at: nowIso(),
        });
      }

      const varLabel = variance === 0 ? "مطابق تماماً" : (variance < 0 ? `عجز: ${Math.abs(variance)}` : `زيادة: ${variance}`);
      try { logAudit(db, variance === 0 ? "shift_close" : "shift_variance", "shift", sh.id, `إغلاق وردية #${sh.id} (${sh.user_name}) | متوقع: ${snap.expected_cash} | فعلي: ${actual} | ${varLabel} | مرحّل للعام: ${transferAmt}`); } catch (e) {}
      saveDb(db);
      return jsonRes({ ok: true, shift: sh, snapshot: snap });
    }

    function enrichShift(s) {
      if (!s) return s;
      const u = (db.users || []).find((x) => Number(x.id) === Number(s.user_id));
      const realName = u ? bestUserName(u) : (s.user_name || "");
      return Object.assign({}, s, { user_name: realName });
    }
    if (path === "/api/shifts" && method === "GET") {
      const list = (db.shifts || []).slice().sort((a, b) => Number(b.id) - Number(a.id)).map(enrichShift);
      return jsonRes({ ok: true, shifts: list });
    }
    if (path.match(/^\/api\/shifts\/\d+$/) && method === "GET") {
      const sid = Number(path.split("/")[3]);
      const sh = (db.shifts || []).find((x) => Number(x.id) === sid);
      if (!sh) return jsonRes({ ok: false, error: "الوردية غير موجودة" }, 404);
      return jsonRes({ ok: true, shift: enrichShift(sh), snapshot: computeShiftSnapshot(sh) });
    }

    if (path === "/api/permissions" && method === "GET") {
      let p = { lock_closed_dates: true, require_manager_delete: true, require_manager_edit: false };
      try { if (db.settings.permissions_json) p = Object.assign(p, JSON.parse(db.settings.permissions_json)); } catch (e) {}
      p.manager_pin_set = !!(db.settings.manager_pin && String(db.settings.manager_pin).trim());
      return jsonRes({ ok: true, permissions: p, closed_dates: db.closed_dates });
    }
    if (path === "/api/permissions" && method === "POST") {
      const p = {
        lock_closed_dates: body.lock_closed_dates !== false,
        require_manager_delete: body.require_manager_delete !== false,
        require_manager_edit: !!body.require_manager_edit,
      };
      db.settings.permissions_json = JSON.stringify(p);
      if (typeof body.manager_pin === "string" && body.manager_pin.trim()) {
        db.settings.manager_pin = body.manager_pin.trim();
      }
      if (body.clear_pin) delete db.settings.manager_pin;
      saveDb(db);
      return jsonRes({ ok: true, permissions: Object.assign({}, p, { manager_pin_set: !!db.settings.manager_pin }) });
    }
    if (path === "/api/permissions/verify-pin" && method === "POST") {
      const required = String(db.settings.manager_pin || "").trim();
      if (!required) return jsonRes({ ok: true, valid: true });
      return jsonRes({ ok: true, valid: String(body.pin || "").trim() === required });
    }
    if (path === "/api/day-close" && method === "POST") {
      const dt = String(body.date || todayStr()).slice(0, 10);
      if (!Array.isArray(db.closed_dates)) db.closed_dates = [];
      if (!db.closed_dates.includes(dt)) {
        db.closed_dates.push(dt);
        if (db.closed_dates.length > 400) db.closed_dates = db.closed_dates.slice(-400);
      }
      // v2.03-PRO: Audit-safe day close — NEVER fabricate actual_cash == expected_cash or zero variance
      const isAuto = !!body.auto;
      const forceUncounted = !!body.force_close_uncounted;
      const openShiftsToClose = (db.shifts || []).filter((sh) => {
        if (sh.status !== "open") return false;
        const shDt = String(sh.date || sh.opened_at || "").slice(0, 10);
        return !!(shDt && shDt <= dt);
      });
      if (openShiftsToClose.length && !isAuto && !forceUncounted) {
        return jsonRes({
          ok: false,
          error: `⛔ توجد (${openShiftsToClose.length}) وردية مفتوحة تحتاج إلى جرد نقدي فعلي قبل إقفال اليومية.`,
          open_shifts_count: openShiftsToClose.length,
          require_shift_count: true,
        }, 400);
      }
      let autoClosedShifts = 0;
      openShiftsToClose.forEach((sh) => {
        try {
          const snap = computeShiftSnapshot(sh);
          sh.expected_cash = snap.expected_cash;
        } catch (e) {}
        sh.actual_cash = null;
        sh.transfer_to_main = null;
        sh.retained_cash = null;
        sh.variance = null;
        sh.uncounted = true;
        sh.status = "closed";
        sh.closed_at = nowIso();
        sh.closed_by = isAuto ? "إغلاق تلقائي (غير مجرود)" : ((getActiveUserObj() && (getActiveUserObj().display_name || getActiveUserObj().username)) || "النظام");
        sh.close_notes = "أُغلقت بدون جرد نقدي فعلي — يرجى الجرد والمراجعة المحاسبية";
        autoClosedShifts++;
      });
      try {
        logAudit(db, isAuto ? "auto_day_close" : "day_close", "day", dt, `إقفال وترحيل اليومية بتاريخ ${dt} (إغلاق ${autoClosedShifts} وردية)`);
      } catch (e) {}
      saveDb(db);
      return jsonRes({ ok: true, date: dt, auto_closed_shifts: autoClosedShifts, closed_dates: db.closed_dates });
    }

    if (path === "/api/user-cashboxes" && method === "GET") {
      const users = (db.users && db.users.length) ? db.users : [{ id: 1, name: db.settings.owner_name || "المدير العام", role: "admin" }];
      const boxes = users.map((u) => {
        const ops = (db.user_cashbox_ops || []).filter((o) => Number(o.user_id) === Number(u.id));
        let sales = 0, purchases = 0, collections = 0, transfers = 0;
        ops.forEach((o) => {
          const amt = Number(o.amount || 0);
          if (o.op_type === "sale") sales += amt;
          else if (o.op_type === "purchase") purchases += amt;
          else if (o.op_type === "collection") collections += amt;
          else if (o.op_type === "transfer_to_main") transfers += amt;
        });
        const lastClose = ops.filter((o) => o.op_type === "close_day").slice(-1)[0];
        return {
          user_id: u.id,
          user_name: u.name || u.username || ("مستخدم #" + u.id),
          role: u.role || "cashier",
          sales: round2(sales),
          purchases: round2(purchases),
          collections: round2(collections),
          transfers_to_main: round2(transfers),
          balance: round2(sales + collections - purchases - transfers),
          ops_count: ops.length,
          last_close_date: lastClose ? lastClose.date : null,
        };
      });
      return jsonRes({ ok: true, cashboxes: boxes, recent_ops: (db.user_cashbox_ops || []).slice(-30).reverse() });
    }
    if (path === "/api/user-cashboxes/op" && method === "POST") {
      const userId = Number(body.user_id || 1);
      const opType = String(body.op_type || "sale");
      const amount = Number(body.amount || 0);
      const note = String(body.note || "").trim();
      const dt = todayStr();
      if (opType !== "close_day" && (!amount || amount <= 0)) {
        return jsonRes({ ok: false, error: "أدخل مبلغاً صحيحاً" }, 400);
      }
      const nextOpId = (db.user_cashbox_ops.reduce((m, x) => Math.max(m, Number(x.id || 0)), 0)) + 1;
      const op = {
        id: nextOpId,
        user_id: userId,
        user_name: String(body.user_name || ("مستخدم #" + userId)),
        op_type: opType,
        amount: opType === "close_day" ? 0 : round2(amount),
        note: note || ({ sale: "مبيعات مستخدم", purchase: "مشتريات مستخدم", collection: "تحصيل مستخدم", transfer_to_main: "توريد للصندوق العام", close_day: "إقفال يومية صندوق المستخدم" }[opType] || opType),
        date: dt,
        created_at: new Date().toISOString(),
      };
      db.user_cashbox_ops.push(op);
      if (opType === "transfer_to_main") {
        const nextTxId = ((db.transactions || []).reduce((m, x) => Math.max(m, Number(x.id || 0)), 0)) + 1;
        db.transactions.push({
          id: nextTxId,
          party_id: null,
          party_name: "توريد من صندوق " + op.user_name,
          tx_type: "collection",
          direction: "credit",
          amount: op.amount,
          date: dt,
          notes: note || "توريد للصندوق العام من صندوق المستخدم",
          created_at: new Date().toISOString(),
        });
      }
      try { logAudit(db, "user_cashbox_" + opType, "cashbox", op.user_id || "", `${op.user_name}: ${op.note} (${op.amount})`); } catch (e) {}
      saveDb(db);
      return jsonRes({ ok: true, op });
    }

    if (path === "/api/distributors" && method === "GET") {
      const dists = (db.distributors || []).map((d) => {
        const ops = (db.distributor_ops || []).filter((o) => Number(o.distributor_id) === Number(d.id));
        const sumBy = (tp, field) => round2(ops.filter((o) => o.type === tp).reduce((s, o) => s + Number(o[field] || 0), 0));
        const sales = sumBy("sale", "net_amount");
        const purchases = sumBy("purchase", "net_amount");
        const returns = sumBy("return", "net_amount");
        const collections = sumBy("collection", "net_amount");
        const discounts = round2(ops.reduce((s, o) => s + Number(o.discount_amount || 0), 0));
        const commissions = round2(ops.reduce((s, o) => s + Number(o.commission_amount || 0), 0));
        // Positive = distributor owes us; Negative = we owe distributor
        const balance = round2(sales - purchases - returns - collections - commissions);
        return Object.assign({}, d, { sales, purchases, returns, collections, discounts, commissions, balance, ops_count: ops.length });
      });
      const opsEnriched = (db.distributor_ops || []).map((o) => {
        const d = (db.distributors || []).find((x) => Number(x.id) === Number(o.distributor_id));
        return Object.assign({}, o, { distributor_name: d ? d.name : "-" });
      });
      return jsonRes({ ok: true, distributors: dists, ops: opsEnriched });
    }
    if (path === "/api/distributors" && method === "POST") {
      const name = String(body.name || "").trim();
      if (!name) return jsonRes({ ok: false, error: "اسم الموزّع مطلوب" }, 400);
      const d = {
        id: nextId(db, "distributors"),
        name,
        phone: String(body.phone || "").trim(),
        address: String(body.address || "").trim(),
        discount_pct: Math.max(0, Math.min(100, Number(body.discount_pct || 0))),
        commission_pct: Math.max(0, Math.min(100, Number(body.commission_pct || 0))),
        notes: String(body.notes || "").trim(),
        created_at: nowIso(),
      };
      db.distributors.unshift(d);
      saveDb(db);
      return jsonRes({ ok: true, distributor: d });
    }
    if (path.match(/^\/api\/distributors\/\d+$/) && method === "DELETE") {
      const _pe = checkPerm("delete", "الحذف"); if (_pe) return _pe;
      const did = Number(path.split("/")[3]);
      db.distributors = (db.distributors || []).filter((x) => Number(x.id) !== did);
      db.distributor_ops = (db.distributor_ops || []).filter((x) => Number(x.distributor_id) !== did);
      saveDb(db);
      return jsonRes({ ok: true });
    }
    if (path === "/api/distributors/op" && method === "POST") {
      const did = Number(body.distributor_id || 0);
      const d = (db.distributors || []).find((x) => Number(x.id) === did);
      if (!d) return jsonRes({ ok: false, error: "اختر الموزّع أولاً" }, 400);
      const type = ["sale", "purchase", "return", "collection"].includes(body.type) ? body.type : "sale";
      const gross = round2(Math.max(0, Number(body.amount || 0)));
      if (gross <= 0) return jsonRes({ ok: false, error: "أدخل مبلغاً صحيحاً" }, 400);
      const discPct = type === "collection" ? 0 : Math.max(0, Math.min(100, body.discount_pct !== undefined && body.discount_pct !== "" ? Number(body.discount_pct) : Number(d.discount_pct || 0)));
      const commPct = type === "sale" ? Math.max(0, Math.min(100, body.commission_pct !== undefined && body.commission_pct !== "" ? Number(body.commission_pct) : Number(d.commission_pct || 0))) : 0;
      const discountAmount = round2(gross * (discPct / 100));
      const netAmount = round2(Math.max(0, gross - discountAmount));
      const commissionAmount = round2(netAmount * (commPct / 100));
      const op = {
        id: nextId(db, "distributor_ops"),
        distributor_id: did,
        type,
        date: body.date || todayStr(),
        gross_amount: gross,
        discount_pct: discPct,
        discount_amount: discountAmount,
        net_amount: netAmount,
        commission_pct: commPct,
        commission_amount: commissionAmount,
        note: String(body.note || "").trim(),
        created_at: nowIso(),
      };
      db.distributor_ops.unshift(op);
      saveDb(db);
      return jsonRes({ ok: true, op });
    }
    if (path.match(/^\/api\/distributors\/ops\/\d+$/) && method === "DELETE") {
      const _pe = checkPerm("delete", "الحذف"); if (_pe) return _pe;
      const oid = Number(path.split("/")[4]);
      db.distributor_ops = (db.distributor_ops || []).filter((x) => Number(x.id) !== oid);
      saveDb(db);
      return jsonRes({ ok: true });
    }

    // =========================================================================
    // v42: Comprehensive Reports Center (جميع التقارير منفصلة وقابلة للفلترة)
    // =========================================================================
    if (path === "/api/reports/center" && method === "GET") {
      const rType = String(qs.get("type") || "sales");
      const dFrom = String(qs.get("from") || "");
      const dTo = String(qs.get("to") || "");
      const q = String(qs.get("q") || "").trim().toLowerCase();
      const inDate = (d) => (!dFrom || String(d || "") >= dFrom) && (!dTo || String(d || "") <= dTo);
      const pName = (pid) => { const p = (db.parties || []).find((x) => Number(x.id) === Number(pid)); return p ? p.name : "عام"; };
      const curr = (db.settings.currency || "ر.ي");
      let title = "", headers = [], rows = [], summary = [];

      if (rType === "sales" || rType === "purchases") {
        const isSale = rType === "sales";
        title = isSale ? "تقرير المبيعات" : "تقرير المشتريات";
        headers = ["التاريخ", "الرقم", "الطرف", "الإجمالي", "المدفوع", "المتبقي", "ملاحظة"];
        const list = (db.invoices || []).filter((i) => i.type === (isSale ? "sale" : "purchase") && !i.deleted_at && inDate(i.date)).filter((i) => !q || pName(i.party_id).toLowerCase().includes(q) || String(i.invoice_no || "").toLowerCase().includes(q));
        let sumT = 0, sumP = 0, sumR = 0;
        list.forEach((i) => {
          const t = Number(i.total || 0), pd = Number(i.paid_amount || i.paid || 0), rem = round2(t - pd);
          sumT += t; sumP += pd; sumR += rem;
          rows.push([i.date || "-", i.invoice_no || ("#" + i.id), pName(i.party_id), t, pd, rem, i.notes || "-"]);
        });
        summary = [["عدد الفواتير", list.length], ["الإجمالي", round2(sumT) + " " + curr], ["المدفوع", round2(sumP) + " " + curr], ["المتبقي", round2(sumR) + " " + curr]];
      } else if (rType === "collections" || rType === "payments") {
        const isCol = rType === "collections";
        title = isCol ? "تقرير التحصيلات (المقبوضات)" : "تقرير المدفوعات";
        headers = ["التاريخ", "الطرف", "المبلغ", "البيان"];
        const list = (db.transactions || []).filter((t) => t.tx_type === (isCol ? "collection" : "payment") && !t.deleted_at && inDate(t.date)).filter((t) => !q || pName(t.party_id).toLowerCase().includes(q) || String(t.description || "").toLowerCase().includes(q));
        const sumA = round2(list.reduce((s, t) => s + Number(t.amount || 0), 0));
        list.forEach((t) => rows.push([t.date || "-", pName(t.party_id), Number(t.amount || 0), t.description || t.notes || "-"]));
        summary = [["عدد العمليات", list.length], ["الإجمالي", sumA + " " + curr]];
      } else if (rType === "expenses") {
        title = "تقرير المصروفات";
        headers = ["التاريخ", "البند", "التصنيف", "المبلغ", "ملاحظة"];
        const list = (db.expenses || []).filter((e) => !e.deleted_at && inDate(e.date)).filter((e) => !q || String(e.title || "").toLowerCase().includes(q) || String(e.category || "").toLowerCase().includes(q));
        const sumE = round2(list.reduce((s, e) => s + Number(e.amount || 0), 0));
        list.forEach((e) => rows.push([e.date || "-", e.title || "-", e.category || "عام", Number(e.amount || 0), e.notes || "-"]));
        summary = [["عدد المصروفات", list.length], ["إجمالي المصروفات", sumE + " " + curr]];
      } else if (rType === "customers" || rType === "suppliers") {
        const isCust = rType === "customers";
        title = isCust ? "تقرير أرصدة العملاء" : "تقرير أرصدة الموردين";
        headers = ["الاسم", "الهاتف", "له (دائن)", "عليه (مدين)", "الصافي"];
        const list = (db.parties || []).filter((p) => isCust ? p.type !== "supplier" : p.type === "supplier").filter((p) => !q || String(p.name || "").toLowerCase().includes(q) || String(p.phone || "").includes(q));
        let sumRec = 0, sumPay = 0;
        list.forEach((p) => {
          const b = partyBalance(db, p);
          if (b.balance > 0) sumRec += b.balance; else sumPay += Math.abs(b.balance);
          rows.push([p.name, p.phone || "-", b.credit || 0, b.debit || 0, b.balance || 0]);
        });
        summary = [["العدد", list.length], ["إجمالي لنا (عليه)", round2(sumRec) + " " + curr], ["إجمالي علينا (له)", round2(sumPay) + " " + curr]];
      } else if (rType === "products") {
        title = "تقرير الأصناف والمخزون";
        headers = ["الصنف", "الباركود", "سعر الشراء", "سعر البيع", "الجملة", "الكمية", "قيمة التكلفة"];
        const list = (db.products || []).filter((p) => !q || String(p.name || "").toLowerCase().includes(q) || String(p.barcode || "").includes(q));
        const totalCostVal = round2(list.reduce((s, p) => s + Number(p.stock_qty || 0) * Number(p.cost_price || 0), 0));
        list.forEach((p) => rows.push([p.name, p.barcode || "-", p.cost_price || 0, p.sale_price || 0, p.wholesale_price || 0, p.stock_qty || 0, round2(Number(p.stock_qty || 0) * Number(p.cost_price || 0))]));
        summary = [["عدد الأصناف", list.length], ["إجمالي قيمة المخزون (تكلفة)", totalCostVal + " " + curr]];
      } else if (rType === "distributors") {
        title = "تقرير الموزّعين والعمولات";
        headers = ["الموزّع", "المبيعات", "المشتريات", "المرتجع", "التحصيل", "الخصومات", "العمولات", "الصافي"];
        const list = (db.distributors || []).filter((d) => !q || String(d.name || "").toLowerCase().includes(q));
        let sumS = 0, sumC = 0, sumComm = 0, sumBal = 0;
        list.forEach((d) => {
          const ops = (db.distributor_ops || []).filter((o) => Number(o.distributor_id) === Number(d.id) && inDate(o.date));
          const sb = (tp, f) => round2(ops.filter((o) => o.type === tp).reduce((s, o) => s + Number(o[f] || 0), 0));
          const sl = sb("sale", "net_amount"), pu = sb("purchase", "net_amount"), rt = sb("return", "net_amount"), cl = sb("collection", "net_amount");
          const ds = round2(ops.reduce((s, o) => s + Number(o.discount_amount || 0), 0));
          const cm = round2(ops.reduce((s, o) => s + Number(o.commission_amount || 0), 0));
          const bl = round2(sl - pu - rt - cl - cm);
          sumS += sl; sumC += cl; sumComm += cm; sumBal += bl;
          rows.push([d.name, sl, pu, rt, cl, ds, cm, bl]);
        });
        summary = [["عدد الموزّعين", list.length], ["المبيعات", round2(sumS) + " " + curr], ["التحصيل", round2(sumC) + " " + curr], ["العمولات", round2(sumComm) + " " + curr], ["الصافي", round2(sumBal) + " " + curr]];
      } else if (rType === "pnl") {
        title = "تقرير الأرباح والخسائر الشامل";
        headers = ["البند", "القيمة"];
        const pnl = computePnl(db, dFrom, dTo) || {};
        rows = [
          ["صافي المبيعات", pnl.net_sales || 0],
          ["تكلفة البضاعة المباعة", pnl.cogs || 0],
          ["مجمل الربح", pnl.gross_profit || 0],
          ["المصروفات التشغيلية", pnl.total_expenses || 0],
          ["صافي الربح", pnl.net_profit || 0],
        ];
        summary = [["صافي الربح", round2(pnl.net_profit || 0) + " " + curr]];
      }
      return jsonRes({ ok: true, type: rType, title, from: dFrom, to: dTo, headers, rows, summary, currency: curr });
    }

    // Reports
    if (path === "/api/reports/pnl") {
      const dFrom = qs.get("from") || (todayStr().slice(0, 8) + "01");
      const dTo = qs.get("to") || todayStr();
      return jsonRes({ ok: true, pnl: computePnl(db, dFrom, dTo) });
    }
    if (path === "/api/reports/aging") {
      return jsonRes({ ok: true, aging: computeAging(db) });
    }

    // Audit / Users / Backups / Sync
    if (path === "/api/audit") { const sorted = (Array.isArray(db.audit_logs) ? db.audit_logs : []).slice().sort((a, b) => Number(b.id || 0) - Number(a.id || 0)); return jsonRes({ ok: true, logs: sorted }); }
    if (path === "/api/audit/reconcile" && method === "GET") {
      const checks = [];
      const issues = [];
      const parties = Array.isArray(db.parties) ? db.parties : [];
      const partyIds = new Set(parties.map((p) => Number(p.id)));
      const txs = (Array.isArray(db.transactions) ? db.transactions : []).filter((x) => x && !x.deleted_at);
      const invs = (Array.isArray(db.invoices) ? db.invoices : []).filter((x) => x && !x.deleted_at);
      const products = Array.isArray(db.products) ? db.products : [];
      const shifts = Array.isArray(db.shifts) ? db.shifts : [];

      // 1. Orphaned transactions
      const orphanTxs = txs.filter((t) => t.party_id !== null && t.party_id !== undefined && Number(t.party_id) > 0 && !partyIds.has(Number(t.party_id)));
      checks.push({ key: "orphan_txs", label: "سندات غير مرتبطة بعميل/مورد", count: orphanTxs.length, status: orphanTxs.length ? "warn" : "ok" });
      if (orphanTxs.length) issues.push(`توجد ${orphanTxs.length} حركة مرتبطة بعميل/مورد محذوف.`);

      // 2. Invoice math check (total - paid = remaining)
      let badInvMath = 0;
      for (const inv of invs) {
        const tot = Number(inv.total || 0);
        const pd = Number(inv.paid_amount ?? inv.paid ?? 0);
        const rem = Number(inv.remaining ?? (tot - pd));
        if (!isFinite(tot) || !isFinite(pd) || Math.abs(round2(tot - pd) - round2(rem)) > 0.05) badInvMath++;
      }
      checks.push({ key: "inv_math", label: "دقة حسابات الفواتير (الصافي − المدفوع = المتبقي)", count: badInvMath, status: badInvMath ? "error" : "ok" });
      if (badInvMath) issues.push(`توجد ${badInvMath} فاتورة فيها فرق حسابي بين المتبقي والمدفوع.`);

      // 3. Duplicate IDs across core tables
      let dupIds = 0;
      for (const t of ["parties", "transactions", "invoices", "products", "expenses", "shifts", "users"]) {
        const arr = Array.isArray(db[t]) ? db[t] : [];
        const seen = new Set();
        for (const r of arr) {
          if (!r || r.id === undefined || r.id === null) continue;
          const k = String(r.id);
          if (seen.has(k)) dupIds++;
          else seen.add(k);
        }
      }
      checks.push({ key: "dup_ids", label: "عدم تكرار المعرّفات (IDs) في الجداول الأساسية", count: dupIds, status: dupIds ? "warn" : "ok" });
      if (dupIds) issues.push(`تم رصد ${dupIds} معرّف مكرر في الجداول الأساسية (محفوظة بأمان عبر SQLite v2).`);

      // 4. Sequence integrity (seq >= maxId + 1)
      let seqFixCount = 0;
      if (db.seq && typeof db.seq === "object") {
        for (const t of ["parties", "transactions", "invoices", "products", "expenses", "users", "audit_logs"]) {
          const arr = Array.isArray(db[t]) ? db[t] : [];
          const maxId = arr.reduce((m, r) => Math.max(m, Number(r && r.id) || 0), 0);
          if (Number(db.seq[t] || 0) <= maxId) seqFixCount++;
        }
      }
      checks.push({ key: "seq_ok", label: "سلامة تسلسل الترقيم التلقائي (SEQ)", count: seqFixCount, status: seqFixCount ? "warn" : "ok" });
      if (seqFixCount) issues.push(`يوجد ${seqFixCount} جدول تسلسله أقل من آخر معرّف محفوظ.`);

      // 5. Negative stock warning
      const negStock = products.filter((p) => Number(p.stock_qty || 0) < 0);
      checks.push({ key: "neg_stock", label: "أصناف برصيد مخزني سالب", count: negStock.length, status: negStock.length ? "warn" : "ok" });
      if (negStock.length) issues.push(`توجد ${negStock.length} أصناف برصيد سالب تحتاج جرداً.`);

      // 6. Invalid numeric amounts (NaN / negative tx)
      const badAmounts = txs.filter((t) => !isFinite(Number(t.amount)) || Number(t.amount) < 0);
      checks.push({ key: "bad_amounts", label: "سلامة مبالغ السندات (بدون NaN أو قيم سالبة)", count: badAmounts.length, status: badAmounts.length ? "error" : "ok" });
      if (badAmounts.length) issues.push(`توجد ${badAmounts.length} حركة بمبلغ غير صالح.`);

      // 7. Invoice items sum vs subtotal
      const itemsAll = Array.isArray(db.invoice_items) ? db.invoice_items : [];
      const itemsByInv = {};
      for (const it of itemsAll) {
        if (!it) continue;
        const iid = Number(it.invoice_id || 0);
        if (!iid) continue;
        if (!itemsByInv[iid]) itemsByInv[iid] = 0;
        itemsByInv[iid] += Number(it.line_total ?? it.total ?? (Number(it.qty || 0) * Number(it.unit_price || 0)));
      }
      let badItemSum = 0;
      for (const inv of invs) {
        const iid = Number(inv.id || 0);
        if (itemsByInv[iid] === undefined) continue;
        const sub = Number(inv.subtotal ?? inv.total ?? 0);
        if (Math.abs(round2(itemsByInv[iid]) - round2(sub)) > 0.1) badItemSum++;
      }
      checks.push({ key: "inv_items_sum", label: "مطابقة مجموع الأصناف مع إجمالي الفواتير", count: badItemSum, status: badItemSum ? "warn" : "ok" });
      if (badItemSum) issues.push(`توجد ${badItemSum} فاتورة لا يتطابق مجموع أصنافها مع المجموع الفرعي.`);

      // 8. Historical duplicate transactions detection
      const seenTxSig = new Set();
      let dupTxHist = 0;
      for (const t of txs) {
        const sig = `${t.party_id || 0}|${t.tx_type || ""}|${Number(t.amount || 0)}|${String(t.date || "").slice(0,10)}|${String(t.description || "").trim()}`;
        if (seenTxSig.has(sig)) dupTxHist++;
        else seenTxSig.add(sig);
      }
      checks.push({ key: "dup_tx_hist", label: "سندات متشابهة/مكررة محتملة (نفس العميل والمبلغ والتاريخ)", count: dupTxHist, status: dupTxHist ? "warn" : "ok" });
      if (dupTxHist) issues.push(`تم رصد ${dupTxHist} سنداً قد يكون مكرراً — راجعها في سجل السندات.`);

      // 9. Closed shifts with variance
      const varShifts = shifts.filter((s) => s.status === "closed" && Math.abs(Number(s.variance || 0)) > 0.01).length;
      checks.push({ key: "shift_variance", label: "ورديات مغلقة بفارق جرد (عجز/زيادة)", count: varShifts, status: varShifts ? "warn" : "ok" });
      if (varShifts) issues.push(`توجد ${varShifts} وردية مغلقة مسجّل عليها فرق جرد.`);

      const openShiftsCount = shifts.filter((s) => s.status === "open").length;
      const overall = checks.some((c) => c.status === "error") ? "error" : (checks.some((c) => c.status === "warn") ? "warn" : "ok");
      return jsonRes({ ok: true, checked_at: nowIso(), overall, open_shifts: openShiftsCount, checks, issues });
    }
    if (!Array.isArray(db.users)) db.users = [];

    // ===================== v97-PRO: Inventory Movements & Periodic/Annual Stocktake =====================
    if (path === "/api/inventory/movements" && method === "GET") {
      if (!Array.isArray(db.products)) db.products = [];
      if (!Array.isArray(db.invoices)) db.invoices = [];
      if (!Array.isArray(db.invoice_items)) db.invoice_items = [];
      const invMap = {};
      db.invoices.forEach((inv) => { invMap[Number(inv.id)] = inv; });
      const stats = {};
      db.products.forEach((p) => {
        stats[Number(p.id)] = {
          product_id: p.id,
          name: p.name || "",
          barcode: p.barcode || "",
          unit: p.unit || "حبة",
          cost_price: round2(p.cost_price || 0),
          sale_price: round2(p.sale_price || 0),
          min_stock: round2(p.min_stock || 0),
          current_stock: round2(p.stock_qty || 0),
          purchased_qty: 0,
          sale_return_qty: 0,
          sold_qty: 0,
          purchase_return_qty: 0,
          total_in: 0,
          total_out: 0,
          purchase_value: 0,
          sale_value: 0,
          stock_value_cost: 0,
          stock_value_sale: 0,
          low_stock: Number(p.stock_qty || 0) <= Number(p.min_stock || 0),
        };
      });
      const fromD = (qs.get("from") || "").trim();
      const toD = (qs.get("to") || "").trim();
      db.invoice_items.forEach((it) => {
        const pid = Number(it.product_id || 0);
        const st = stats[pid];
        if (!st) return;
        const inv = invMap[Number(it.invoice_id)];
        if (!inv || inv.deleted_at) return;
        if (fromD && inv.date && inv.date < fromD) return;
        if (toD && inv.date && inv.date > toD) return;
        const q = Number(it.qty || 0);
        const val = round2(q * Number(it.unit_price || 0));
        if (inv.type === "purchase") {
          st.purchased_qty = round2(st.purchased_qty + q);
          st.purchase_value = round2(st.purchase_value + val);
        } else if (inv.type === "sale_return") {
          st.sale_return_qty = round2(st.sale_return_qty + q);
        } else if (inv.type === "sale") {
          st.sold_qty = round2(st.sold_qty + q);
          st.sale_value = round2(st.sale_value + val);
        } else if (inv.type === "purchase_return") {
          st.purchase_return_qty = round2(st.purchase_return_qty + q);
        }
      });
      const movements = Object.values(stats).map((st) => {
        st.total_in = round2(st.purchased_qty + st.sale_return_qty);
        st.total_out = round2(st.sold_qty + st.purchase_return_qty);
        st.stock_value_cost = round2(Math.max(0, st.current_stock) * st.cost_price);
        st.stock_value_sale = round2(Math.max(0, st.current_stock) * st.sale_price);
        return st;
      });
      const summary = {
        total_items: movements.length,
        low_stock_count: movements.filter((m) => m.low_stock).length,
        total_stock_cost: round2(movements.reduce((s, m) => s + m.stock_value_cost, 0)),
        total_stock_sale: round2(movements.reduce((s, m) => s + m.stock_value_sale, 0)),
        total_in_qty: round2(movements.reduce((s, m) => s + m.total_in, 0)),
        total_out_qty: round2(movements.reduce((s, m) => s + m.total_out, 0)),
        total_remaining_qty: round2(movements.reduce((s, m) => s + m.current_stock, 0)),
      };
      return jsonRes({ ok: true, summary, movements });
    }

    if (path === "/api/inventory/stocktakes") {
      if (!Array.isArray(db.stocktake_records)) db.stocktake_records = [];
      if (method === "GET") {
        return jsonRes({ ok: true, stocktakes: db.stocktake_records });
      }
      if (method === "POST") {
        const b = body || {};
        const rawItems = Array.isArray(b.items) ? b.items : [];
        if (!rawItems.length) return jsonRes({ ok: false, error: "لا توجد أصناف في محضر الجرد" }, 400);
        const items = rawItems.map((it) => {
          const pid = Number(it.product_id || 0);
          const pr = (db.products || []).find((p) => Number(p.id) === pid);
          const bookQty = round2(it.book_qty !== undefined ? it.book_qty : (pr ? pr.stock_qty : 0));
          const actualQty = round2(it.actual_qty !== undefined ? it.actual_qty : bookQty);
          const diffQty = round2(actualQty - bookQty);
          const unitCost = round2(it.unit_cost !== undefined ? it.unit_cost : (pr ? pr.cost_price : 0));
          const diffValue = round2(diffQty * unitCost);
          return {
            product_id: pid,
            name: String(it.name || (pr ? pr.name : "") || "صنف"),
            barcode: String(it.barcode || (pr ? pr.barcode : "") || ""),
            unit: String(it.unit || (pr ? pr.unit : "حبة") || "حبة"),
            book_qty: bookQty,
            actual_qty: actualQty,
            diff_qty: diffQty,
            unit_cost: unitCost,
            diff_value: diffValue,
          };
        });
        const shortageVal = round2(items.filter((x) => x.diff_value < 0).reduce((s, x) => s + Math.abs(x.diff_value), 0));
        const surplusVal = round2(items.filter((x) => x.diff_value > 0).reduce((s, x) => s + x.diff_value, 0));
        const rec = {
          id: nextId(db, "stocktake_records"),
          audit_type: b.audit_type === "annual" ? "annual" : "periodic",
          period_label: String(b.period_label || (b.audit_type === "annual" ? `جرد سنوي ${todayStr().slice(0,4)}` : `جرد دوري ${todayStr()}`)).trim(),
          audit_date: String(b.audit_date || todayStr()),
          warehouse_name: String(b.warehouse_name || "جميع المخازن").trim(),
          notes: String(b.notes || "").trim(),
          applied: !!b.apply_adjustments,
          items_count: items.length,
          shortage_count: items.filter((x) => x.diff_qty < 0).length,
          surplus_count: items.filter((x) => x.diff_qty > 0).length,
          matched_count: items.filter((x) => x.diff_qty === 0).length,
          total_shortage_value: shortageVal,
          total_surplus_value: surplusVal,
          net_variance_value: round2(surplusVal - shortageVal),
          items,
          created_at: nowIso(),
        };
        stampUserShift(rec);
        if (b.apply_adjustments) {
          items.forEach((it) => {
            const pr = (db.products || []).find((p) => Number(p.id) === Number(it.product_id));
            if (pr && it.diff_qty !== 0) pr.stock_qty = round2(it.actual_qty);
          });
        }
        db.stocktake_records.unshift(rec);
        try { logAudit(db, "stocktake_save", "inventory", rec.id, `حفظ ${rec.period_label} (عجز: ${shortageVal} / فائض: ${surplusVal})`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, id: rec.id, stocktake: rec });
      }
    }

    const stMatch = path.match(/^\/api\/inventory\/stocktakes\/(\d+)$/);
    if (stMatch) {
      const sid = Number(stMatch[1]);
      if (!Array.isArray(db.stocktake_records)) db.stocktake_records = [];
      const rec = db.stocktake_records.find((x) => Number(x.id) === sid);
      if (!rec) return jsonRes({ ok: false, error: "محضر الجرد غير موجود" }, 404);
      if (method === "GET") return jsonRes({ ok: true, stocktake: rec });
      if (method === "DELETE") {
        const _pe = checkPerm("delete", "حذف محضر الجرد"); if (_pe) return _pe;
        db.stocktake_records = db.stocktake_records.filter((x) => Number(x.id) !== sid);
        saveDb(db);
        return jsonRes({ ok: true });
      }
    }

    // ===================== v97-PRO: Integrated HR Module (Ported from ELWA v1.72-PRO) =====================
    if (path.startsWith("/api/hr/")) {
      const _hrPerm = checkPerm("manage_hr", "قسم الموظفين والموارد البشرية (HR)");
      if (_hrPerm) return _hrPerm;
      ["hr_employees", "hr_attendance", "hr_leaves", "hr_advances", "hr_deductions", "hr_payroll", "hr_assets", "deleted_records"].forEach((k) => {
        if (!Array.isArray(db[k])) db[k] = [];
      });
      if (!db.seq) db.seq = {};
      const hrNextId = (arr, key) => {
        const m = arr.reduce((mx, r) => Math.max(mx, Number(r && r.id) || 0), 0);
        const n = Math.max(Number(db.seq[key] || 1), m + 1);
        db.seq[key] = n + 1;
        return n;
      };
      const hrNowStr = () => {
        const d = new Date();
        return `${todayStr()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
      };

      if (path === "/api/hr/overview" && method === "GET") {
        return jsonRes({
          ok: true,
          employees: db.hr_employees,
          attendance: db.hr_attendance,
          leaves: db.hr_leaves,
          advances: db.hr_advances,
          deductions: db.hr_deductions,
          payroll: db.hr_payroll,
          assets: db.hr_assets,
        });
      }

      if (path === "/api/hr/assets" && method === "POST") {
        const b = body || {};
        const item = {
          id: hrNextId(db.hr_assets, "hr_assets"),
          employee_id: Number(b.employee_id || 0),
          item_name: String(b.item_name || "").trim(),
          serial_no: String(b.serial_no || "").trim(),
          value: Number(b.value || 0),
          assigned_date: String(b.assigned_date || todayStr()),
          notes: String(b.notes || "").trim(),
          status: "assigned",
          returned_date: "",
          created_at: hrNowStr(),
        };
        if (!item.employee_id || !item.item_name) return jsonRes({ ok: false, error: "اختر الموظف واكتب اسم العهدة" }, 400);
        stampUserShift(item);
        db.hr_assets.unshift(item);
        try { logAudit(db, "hr_asset_add", "hr", item.id, `تسليم عهدة: ${item.item_name}`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, asset: item });
      }

      const mAssetRet = path.match(/^\/api\/hr\/assets\/(\d+)\/return$/);
      if (mAssetRet && method === "PUT") {
        const aid = Number(mAssetRet[1]);
        const row = db.hr_assets.find((x) => Number(x.id) === aid);
        if (!row) return jsonRes({ ok: false, error: "العهدة غير موجودة" }, 404);
        row.status = "returned";
        row.returned_date = String((body && body.returned_date) || todayStr());
        row.updated_at = hrNowStr();
        try { logAudit(db, "hr_asset_return", "hr", row.id, `إرجاع عهدة: ${row.item_name}`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, asset: row });
      }

      if (path === "/api/hr/employees" && method === "POST") {
        const emp = Object.assign({
          id: hrNextId(db.hr_employees, "hr_employees"),
          status: "active",
          base_salary: 0,
          allowances: 0,
          created_at: hrNowStr(),
          updated_at: nowIso(),
        }, body || {});
        if (!emp.full_name) return jsonRes({ ok: false, error: "أدخل اسم الموظف" }, 400);
        stampUserShift(emp);
        db.hr_employees.unshift(emp);
        try { logAudit(db, "hr_emp_add", "hr", emp.id, `إضافة موظف: ${emp.full_name}`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, employee: emp });
      }

      const empMatch = path.match(/^\/api\/hr\/employees\/(\d+)$/);
      if (empMatch && method === "PUT") {
        const id = Number(empMatch[1]);
        const idx = db.hr_employees.findIndex((x) => Number(x.id) === id);
        if (idx === -1) return jsonRes({ ok: false, error: "الموظف غير موجود" }, 404);
        db.hr_employees[idx] = Object.assign({}, db.hr_employees[idx], body || {}, { id, updated_at: nowIso() });
        try { logAudit(db, "hr_emp_edit", "hr", id, `تعديل موظف: ${db.hr_employees[idx].full_name}`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, employee: db.hr_employees[idx] });
      }
      if (empMatch && method === "DELETE") {
        const id = Number(empMatch[1]);
        const idx = db.hr_employees.findIndex((x) => Number(x.id) === id);
        if (idx === -1) return jsonRes({ ok: false, error: "الموظف غير موجود" }, 404);
        const [removed] = db.hr_employees.splice(idx, 1);
        db.deleted_records.unshift({ table_name: "hr_employees", record_id: String(id), deleted_at: nowIso() });
        try { logAudit(db, "hr_emp_del", "hr", id, `حذف موظف: ${removed.full_name}`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true });
      }

      if (path === "/api/hr/attendance" && method === "POST") {
        const emp_id = Number(body.emp_id || 0);
        const date = String(body.date || todayStr());
        const status = String(body.status || "present");
        const mode = String(body.mode || "");
        const time = String(body.time || hrNowStr().slice(11, 16));
        let rec = db.hr_attendance.find((a) => Number(a.emp_id) === emp_id && a.date === date);
        if (!rec) {
          rec = { id: hrNextId(db.hr_attendance, "hr_attendance"), emp_id, date, status, check_in: "", check_out: "", updated_at: nowIso() };
          db.hr_attendance.unshift(rec);
        }
        rec.status = status;
        if (mode === "in") rec.check_in = time;
        if (mode === "out") rec.check_out = time;
        rec.updated_at = nowIso();
        stampUserShift(rec);
        saveDb(db);
        return jsonRes({ ok: true, attendance: rec });
      }

      if (path === "/api/hr/leaves" && method === "POST") {
        const lv = {
          id: hrNextId(db.hr_leaves, "hr_leaves"),
          emp_id: Number(body.emp_id || 0),
          type: String(body.type || "sick"),
          start_date: String(body.start_date || todayStr()),
          end_date: String(body.end_date || todayStr()),
          days: Math.max(1, Number(body.days || 1)),
          reason: String(body.reason || ""),
          status: "pending",
          created_at: hrNowStr(),
          updated_at: nowIso(),
        };
        stampUserShift(lv);
        db.hr_leaves.unshift(lv);
        try { logAudit(db, "hr_leave_add", "hr", lv.id, `طلب إجازة (${lv.type}) للموظف #${lv.emp_id}`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, leave: lv });
      }

      const lvMatch = path.match(/^\/api\/hr\/leaves\/(\d+)$/);
      if (lvMatch && method === "PUT") {
        const id = Number(lvMatch[1]);
        const lv = db.hr_leaves.find((x) => Number(x.id) === id);
        if (!lv) return jsonRes({ ok: false, error: "الإجازة غير موجودة" }, 404);
        lv.status = String(body.status || lv.status);
        lv.updated_at = nowIso();
        try { logAudit(db, "hr_leave_status", "hr", id, `تحديث إجازة #${id} إلى ${lv.status}`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, leave: lv });
      }

      if (path === "/api/hr/advances" && method === "POST") {
        const adv = {
          id: hrNextId(db.hr_advances, "hr_advances"),
          emp_id: Number(body.emp_id || 0),
          amount: round2(body.amount || 0),
          date: String(body.date || todayStr()),
          deduct_month: String(body.deduct_month || todayStr().slice(0, 7)),
          note: String(body.note || ""),
          repaid: false,
          created_at: hrNowStr(),
          updated_at: nowIso(),
        };
        stampUserShift(adv);
        db.hr_advances.unshift(adv);
        try { logAudit(db, "hr_adv_add", "hr", adv.id, `سلفة ${adv.amount} للموظف #${adv.emp_id}`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, advance: adv });
      }

      if (path === "/api/hr/deductions" && method === "POST") {
        const ded = {
          id: hrNextId(db.hr_deductions, "hr_deductions"),
          emp_id: Number(body.emp_id || 0),
          kind: body.kind === "bonus" ? "bonus" : "deduction",
          amount: round2(body.amount || 0),
          date: String(body.date || todayStr()),
          month: String(body.month || todayStr().slice(0, 7)),
          reason: String(body.reason || ""),
          created_at: hrNowStr(),
          updated_at: nowIso(),
        };
        stampUserShift(ded);
        db.hr_deductions.unshift(ded);
        try { logAudit(db, "hr_ded_add", "hr", ded.id, `${ded.kind === "bonus" ? "مكافأة" : "خصم"} ${ded.amount} للموظف #${ded.emp_id}`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, deduction: ded });
      }

      if (path === "/api/hr/payroll/generate" && method === "POST") {
        const month = String((body && body.month) || todayStr().slice(0, 7));
        const activeEmps = db.hr_employees.filter((e) => (e.status || "active") !== "terminated");
        let count = 0;
        for (const e of activeEmps) {
          const exists = db.hr_payroll.find((p) => Number(p.emp_id) === Number(e.id) && p.month === month);
          if (exists && exists.status === "paid") continue;
          const base = round2(e.base_salary || 0);
          const allow = round2(e.allowances || 0);
          const bonuses = round2(db.hr_deductions.filter((d) => Number(d.emp_id) === Number(e.id) && d.month === month && d.kind === "bonus").reduce((s, d) => s + Number(d.amount || 0), 0));
          const otherDed = round2(db.hr_deductions.filter((d) => Number(d.emp_id) === Number(e.id) && d.month === month && d.kind !== "bonus").reduce((s, d) => s + Number(d.amount || 0), 0));
          const advDed = round2(db.hr_advances.filter((a) => Number(a.emp_id) === Number(e.id) && !a.repaid && a.deduct_month === month).reduce((s, a) => s + Number(a.amount || 0), 0));
          const [pY, pM] = month.split("-").map(Number);
          const daysInMonth = (pY && pM) ? new Date(pY, pM, 0).getDate() : 30;
          const absentDays = db.hr_attendance.filter((a) => Number(a.emp_id) === Number(e.id) && String(a.date || "").startsWith(month) && a.status === "absent").length;
          const dayRate = base / daysInMonth;
          const absenceDed = round2(absentDays * dayRate);
          const net = round2(Math.max(0, base + allow + bonuses - advDed - otherDed - absenceDed));
          if (exists) {
            Object.assign(exists, { base_salary: base, allowances: allow, bonuses, advances_deduct: advDed, other_deductions: otherDed, absent_days: absentDays, days_in_month: daysInMonth, day_rate: round2(dayRate), absence_deduct: absenceDed, net_salary: net, updated_at: nowIso() });
          } else {
            db.hr_payroll.unshift({
              id: hrNextId(db.hr_payroll, "hr_payroll"),
              emp_id: e.id, month,
              base_salary: base, allowances: allow, bonuses,
              advances_deduct: advDed, other_deductions: otherDed,
              absent_days: absentDays, days_in_month: daysInMonth, day_rate: round2(dayRate), absence_deduct: absenceDed,
              net_salary: net, status: "draft", paid_at: "",
              updated_at: nowIso(),
            });
          }
          count++;
        }
        try { logAudit(db, "hr_payroll_gen", "hr", 0, `توليد مسير رواتب ${month} (${count} موظف)`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, month, count });
      }

      const payMatch = path.match(/^\/api\/hr\/payroll\/(\d+)\/pay$/);
      if (payMatch && method === "POST") {
        const id = Number(payMatch[1]);
        const p = db.hr_payroll.find((x) => Number(x.id) === id);
        if (!p) return jsonRes({ ok: false, error: "سجل الراتب غير موجود" }, 404);
        if (p.status === "paid") return jsonRes({ ok: false, error: "تم صرف هذا الراتب مسبقاً" }, 400);
        p.status = "paid";
        p.paid_at = hrNowStr();
        p.updated_at = nowIso();
        db.hr_advances.forEach((a) => {
          if (Number(a.emp_id) === Number(p.emp_id) && a.deduct_month === p.month && !a.repaid) {
            a.repaid = true;
            a.updated_at = nowIso();
          }
        });
        if (body && body.record_expense) {
          const emp = db.hr_employees.find((x) => Number(x.id) === Number(p.emp_id));
          const exp = {
            id: nextId(db, "expenses"),
            category: "رواتب وأجور",
            amount: p.net_salary,
            date: todayStr(),
            notes: `صرف راتب ${emp ? emp.full_name : "#" + p.emp_id} لشهر ${p.month}`,
            created_at: nowIso(),
          };
          stampUserShift(exp);
          db.expenses.unshift(exp);
        }
        try { logAudit(db, "hr_payroll_pay", "hr", id, `صرف راتب #${id} للموظف #${p.emp_id} (${p.net_salary})`); } catch (e) {}
        saveDb(db);
        return jsonRes({ ok: true, payroll: p });
      }
      return jsonRes({ ok: false, error: "مسار HR غير معروف" }, 404);
    }

    if (path === "/api/users") {
      if (method === "GET") {
        const safe = (db.users || []).map((u) => ({
          id: u.id, username: u.username, display_name: u.display_name || u.username,
          role: u.role || "cashier", active: u.active !== 0 ? 1 : 0,
          has_pin: !!String(u.pin || "").trim(), permissions: u.permissions || null, created_at: u.created_at,
        }));
        return jsonRes({ ok: true, users: safe });
      }
      const uname = String(body.username || "").trim();
      const pin = normDigits(body.pin);
      if (!uname) return jsonRes({ ok: false, error: "اسم الدخول مطلوب" }, 400);
      if (pin.length < 4) return jsonRes({ ok: false, error: "رمز الدخول (PIN) يجب أن يكون 4 أرقام على الأقل" }, 400);
      if ((db.users || []).some((x) => String(x.username || "").trim().toLowerCase() === uname.toLowerCase())) {
        return jsonRes({ ok: false, error: "اسم الدخول مستخدم مسبقاً — اختر اسماً آخر" }, 400);
      }
      const u = {
        id: nextId(db, "users"),
        username: uname,
        display_name: String(body.display_name || uname).trim(),
        role: ["admin","accountant","collector","hr"].includes(body.role) ? body.role : "cashier",
        permissions: body.permissions || null,
        pin: pin,
        active: 1,
        created_at: nowIso(),
      };
      db.users.push(u);
      try { logAudit(db, "user_create", "user", u.id, `إضافة مستخدم: ${u.display_name} (${u.role})`); } catch (e) {}
      saveDb(db);
      return jsonRes({ ok: true, user: { id: u.id, username: u.username, display_name: u.display_name, role: u.role, active: 1, has_pin: true, created_at: u.created_at } });
    }
    if (path.startsWith("/api/users/") && method === "PUT") {
      const _pe = checkPerm("admin_only", "تعديل المستخدمين والصلاحيات"); if (_pe) return _pe;
      const uid = Number(path.split("/")[3]);
      const u = (db.users || []).find((x) => Number(x.id) === uid);
      if (!u) return jsonRes({ ok: false, error: "المستخدم غير موجود" }, 404);
      if (typeof body.display_name === "string" && body.display_name.trim()) u.display_name = body.display_name.trim();
      if (typeof body.role === "string" && ["admin","cashier","accountant","collector","hr"].includes(body.role)) u.role = body.role;
      if (body.active !== undefined) u.active = body.active ? 1 : 0;
      if (typeof body.pin === "string" && normDigits(body.pin).length >= 4) u.pin = normDigits(body.pin);
      if (body.permissions && typeof body.permissions === "object") u.permissions = body.permissions;
      try { logAudit(db, "user_update", "user", u.id, `تحديث بيانات المستخدم: ${u.display_name || u.username}`); } catch (e) {}
      saveDb(db);
      return jsonRes({ ok: true, user: { id: u.id, username: u.username, display_name: u.display_name, role: u.role, active: u.active, has_pin: !!normDigits(u.pin), permissions: u.permissions || null } });
    }
    if (path.startsWith("/api/users/") && method === "DELETE") {
      const _pe = checkPerm("admin_only", "حذف المستخدمين"); if (_pe) return _pe;
      const uid = Number(path.split("/")[3]);
      db.users = db.users.filter((x) => Number(x.id) !== uid);
      saveDb(db);
      return jsonRes({ ok: true });
    }
    if (path === "/api/backups") return jsonRes({ ok: true, backups: [] });
    if (path === "/api/backups/create") { window.offlineExportBackup(); return jsonRes({ ok: true, message: "تم حفظ وتحميل النسخة الاحتياطية" }); }
    if (path === "/api/backups/detect-telegram-chat") {
      const token = ((body && body.token) || db.settings.telegram_bot_token || "").trim();
      if (!token) return jsonRes({ ok: false, error: "أدخل Bot Token أولاً" }, 400);
      if (hasNativeBridge() && typeof window.DaftarNativeBridge.detectTelegramChatId === "function") {
        const resStr = String(window.DaftarNativeBridge.detectTelegramChatId(token) || "");
        if (resStr.startsWith("OK:")) {
          const cid = resStr.slice(3).trim();
          db.settings.telegram_bot_token = token;
          db.settings.telegram_chat_id = cid;
          saveDb(db);
          return jsonRes({ ok: true, chat_id: cid });
        }
        return jsonRes({ ok: false, error: resStr.replace(/^ERR:/, "") || "لم يتم العثور على Chat ID" }, 400);
      }
      return jsonRes({ ok: false, error: "الميزة تتطلب تحديث التطبيق إلى v17" }, 400);
    }
    if (path === "/api/backups/send-telegram") {
      const token = (db.settings.telegram_bot_token || "").trim();
      const chatId = (db.settings.telegram_chat_id || "").trim();
      if (!token || !chatId) {
        return jsonRes({ ok: false, error: "يرجى إدخال Bot Token و Chat ID وحفظ الإعدادات أولاً" }, 400);
      }
      const payload = buildExportPayload(db);
      const jsonStr = JSON.stringify(payload, null, 2);
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const fname = `daftar_backup_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}.json`;
      const shopName = (db.settings.shop_name || "دفتري").trim();
      const caption = `📦 نسخة احتياطية تلقائية — ${shopName}\nالتاريخ: ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
      if (hasNativeBridge() && typeof window.DaftarNativeBridge.sendTelegramDocument === "function") {
        const outJson = maybeEncryptBackup(db, jsonStr);
        const outName = outJson !== jsonStr ? fname.replace(/\.json$/, ".enc.json") : fname;
        const resStr = String(window.DaftarNativeBridge.sendTelegramDocument(token, chatId, outName, outJson, caption + (outJson !== jsonStr ? "\n🔒 مشفرة برقم سري" : "")) || "");
        if (resStr.startsWith("OK:")) {
          db.settings.last_backup_date = `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}`;
          saveDb(db);
          return jsonRes({ ok: true, message: "تم إرسال النسخة الاحتياطية عبر تيليجرام بنجاح", backups: [] });
        }
        return jsonRes({ ok: false, error: resStr.replace(/^ERR:/, "") || "فشل إرسال النسخة عبر تيليجرام" }, 400);
      }
      return jsonRes({ ok: false, error: "ميزة الإرسال المباشر عبر تيليجرام تتطلب تحديث التطبيق إلى نسخة v14" }, 400);
    }
    if (path === "/api/backups/send-email") {
      const s = db.settings || {};
      const host = (s.smtp_host || "smtp.gmail.com").trim();
      const port = parseInt(s.smtp_port || "465", 10) || 465;
      const user = (s.smtp_user || "").trim();
      const pass = (s.smtp_password || "").trim();
      const to = (s.backup_email_to || user).trim();
      if (!user || !pass || !to) {
        return jsonRes({ ok: false, error: "يرجى إدخال بريد الإرسال وكلمة مرور التطبيق (App Password) والبريد المستلم وحفظ الإعدادات أولاً" }, 400);
      }
      const payload = buildExportPayload(db);
      const jsonStr = JSON.stringify(payload, null, 2);
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      const fname = `daftar_backup_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}.json`;
      const shopName = (s.shop_name || "دفتري").trim();
      const subject = `نسخة احتياطية — ${shopName} (${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()})`;
      const bodyTxt = `مرفق لكم ملف النسخة الاحتياطية لتطبيق دفتري (${shopName})\nالتاريخ: ${formatHuman(now)}\nجلاكسي تك | GALAXY -TEK — 783303489`;
      if (hasNativeBridge() && typeof window.DaftarNativeBridge.sendEmailBackup === "function") {
        const outJson = maybeEncryptBackup(db, jsonStr);
        const outName = outJson !== jsonStr ? fname.replace(/\.json$/, ".enc.json") : fname;
        const resStr = String(window.DaftarNativeBridge.sendEmailBackup(host, port, user, pass, to, subject, bodyTxt + (outJson !== jsonStr ? "\n🔒 النسخة مشفرة برقم سري" : ""), outName, outJson) || "");
        if (resStr.startsWith("OK:")) {
          db.settings.last_email_backup_at = formatHuman(now);
          saveDb(db);
          return jsonRes({ ok: true, message: "تم إرسال النسخة الاحتياطية عبر الإيميل بنجاح", backups: [] });
        }
        return jsonRes({ ok: false, error: resStr.replace(/^ERR:/, "") || "فشل إرسال الإيميل" }, 400);
      }
      return jsonRes({ ok: false, error: "ميزة الإيميل الأصلية تتطلب تحديث التطبيق إلى v20" }, 400);
    }
    if (path === "/api/sync/export") return jsonRes(buildExportPayload(db));
    if (path === "/api/sync/status") {
      const raw = hasNativeBridge() ? (window.DaftarNativeBridge.loadDb() || "") : (localStorage.getItem(DB_KEY) || "");
      return jsonRes({
        ok: true, schema_version: "4.2-offline-apk", server_time: nowIso(),
        db_size_bytes: raw.length,
        counts: { parties: db.parties.length, transactions: db.transactions.length, invoices: db.invoices.length, products: db.products.length, expenses: db.expenses.length },
      });
    }

    return jsonRes({ ok: true });
  };

  // Safe CSV exporter using native Downloads bridge when available
  function csvCell(v) {
    const s = String(v == null ? "" : v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  window.offlineExportCsv = function(kind) {
    const db = loadDb();
    let headers = [], rows = [], fname = "daftar_export.csv";
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    if (kind === "parties") {
      headers = ["ID", "Name", "Type", "Phone", "Notes"];
      rows = (db.parties || []).map((p) => [p.id, p.name, p.type, p.phone || "", p.notes || ""]);
      fname = `daftar_parties_${stamp}.csv`;
    } else {
      const pMap = {};
      (db.parties || []).forEach((p) => { pMap[p.id] = p.name; });
      headers = ["ID", "Date", "Party", "Direction", "Amount", "Currency", "Description"];
      rows = (db.transactions || []).filter((t) => !t.deleted_at).map((t) => [
        t.id, t.tx_date || t.created_at || "", pMap[t.party_id] || "", t.direction || "", t.amount || 0, t.currency_code || "YER", t.description || ""
      ]);
      fname = `daftar_transactions_${stamp}.csv`;
    }
    const csv = "\uFEFF" + [headers.map(csvCell).join(",")].concat(rows.map((r) => r.map(csvCell).join(","))).join("\r\n");
    if (hasNativeBridge() && typeof window.DaftarNativeBridge.saveBackupToDownloads === "function") {
      const res = String(window.DaftarNativeBridge.saveBackupToDownloads(csv, fname) || "");
      if (res.startsWith("OK:")) {
        if (typeof toast === "function") toast("تم حفظ الملف في مجلد Download: " + fname);
        return;
      }
    }
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  // Prevent WebView from EVER navigating away to /api/* (which breaks relative CSS/JS paths)
  document.addEventListener("click", function(ev) {
    const a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!a) return;
    const href = a.getAttribute("href") || "";
    if (!href.startsWith("/api/")) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (href.startsWith("/api/backup") || href.startsWith("/api/sync/export")) {
      window.offlineExportBackup && window.offlineExportBackup();
    } else if (href.startsWith("/api/export/parties")) {
      window.offlineExportCsv("parties");
    } else if (href.startsWith("/api/export/transactions")) {
      window.offlineExportCsv("transactions");
    } else if (href.includes("/pdf/")) {
      if (typeof toast === "function") toast("استخدم زر الطباعة / حفظ PDF داخل الصفحة");
    }
  }, true);



  function maybeEncryptBackup(db, jsonStr) {
    const pin = (db.settings && db.settings.backup_pin ? String(db.settings.backup_pin).trim() : "");
    if (!pin) return jsonStr;
    if (hasNativeBridge() && typeof window.DaftarNativeBridge.encryptBackupJson === "function") {
      const enc = String(window.DaftarNativeBridge.encryptBackupJson(jsonStr, pin) || "");
      if (enc && !enc.startsWith("ERR:")) return enc;
    }
    return jsonStr;
  }
  function maybeDecryptBackup(rawStr) {
    try {
      const obj = JSON.parse(rawStr);
      if (obj && obj.daftar_encrypted === true) {
        const pw = window.prompt("🔒 هذه النسخة الاحتياطية مشفرة. — أدخل الرقم السري (PIN) لفك التشفير والاستعادة:");
        if (!pw) return { error: "تم إلغاء الاستعادة — لم يتم إدخال الرقم السري" };
        if (hasNativeBridge() && typeof window.DaftarNativeBridge.decryptBackupJson === "function") {
          const dec = String(window.DaftarNativeBridge.decryptBackupJson(rawStr, pw) || "");
          if (dec.startsWith("ERR:")) return { error: dec.replace(/^ERR:/, "") };
          return { text: dec };
        }
        return { error: "فك التشفير يتطلب تطبيق الأندرويد (v22+)" };
      }
    } catch (e) {}
    return { text: rawStr };
  }
  window.daftarMaybeEncryptBackup = maybeEncryptBackup;
  window.daftarMaybeDecryptBackup = maybeDecryptBackup;

  // Auto-backup engine saving inside Documents/Daftar_GalaxyNet_Backups
  const AUTO_BACKUP_FOLDER = "Daftar_GalaxyNet_Backups";
  let _autoBackupBusy = false;

  function formatStamp(d) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
  }
  function formatHourStamp(d) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}`;
  }
  function formatHuman(d) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function formatDay(d) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
  }

  function runAutoBackupNow(db, reason) {
    if (_autoBackupBusy) return false;
    _autoBackupBusy = true;
    try {
      const now = new Date();
      const payload = buildExportPayload(db);
      const jsonStr = JSON.stringify(payload, null, 2);
      let ok = false;
      if (hasNativeBridge() && typeof window.DaftarNativeBridge.saveAutoBackupToDocuments === "function") {
        // Always update latest snapshot in place
        const outJson = maybeEncryptBackup(db, jsonStr);
        const r1 = String(window.DaftarNativeBridge.saveAutoBackupToDocuments(outJson, outJson !== jsonStr ? "daftar_latest_auto.enc.json" : "daftar_latest_auto.json", AUTO_BACKUP_FOLDER) || "");
        ok = r1.startsWith("OK:");
        // Also keep one timestamped snapshot per hour so user has history
        const hourKey = formatHourStamp(now);
        if (db.settings.last_auto_backup_hour !== hourKey) {
          window.DaftarNativeBridge.saveAutoBackupToDocuments(outJson, outJson !== jsonStr ? `daftar_auto_${hourKey}.enc.json` : `daftar_auto_${hourKey}.json`, AUTO_BACKUP_FOLDER);
          db.settings.last_auto_backup_hour = hourKey;
        }
      }
      if (ok) {
        db.settings.auto_backup_op_count = 0;
        db.settings.last_auto_backup_ts = now.getTime();
        db.settings.last_auto_backup_at = formatHuman(now);
        db.settings.last_backup_date = formatDay(now);
        saveDb(db);
        const lbl = document.getElementById("lastBackupLabel");
        if (lbl) lbl.textContent = `آخر نسخة تلقائية: ${db.settings.last_auto_backup_at} | العمليات المعلقة: 0`;
      }
      return ok;
    } catch (e) {
      return false;
    } finally {
      _autoBackupBusy = false;
    }
  }

  function checkAutoBackup(isMutation) {
    try {
      const db = loadDb();
      if ((db.settings.auto_backup_daily || "1") !== "1") return;
      const mode = db.settings.auto_backup_mode || "every_5";
      if (mode === "off") return;

      const now = new Date();
      const nowTs = now.getTime();
      const lastTs = Number(db.settings.last_auto_backup_ts || 0);
      let opCount = Number(db.settings.auto_backup_op_count || 0);

      if (isMutation) {
        opCount += 1;
        db.settings.auto_backup_op_count = opCount;
      }

      let shouldRun = false;
      if (mode === "every_1" && isMutation) shouldRun = true;
      else if (mode === "every_5" && opCount >= 5) shouldRun = true;
      else if (mode === "hourly" && (nowTs - lastTs >= 3600000)) shouldRun = true;
      else if (mode === "daily" && db.settings.last_backup_date !== formatDay(now)) shouldRun = true;

      if (shouldRun) {
        runAutoBackupNow(db, mode);
      } else if (isMutation) {
        saveDb(db);
        const lbl = document.getElementById("lastBackupLabel");
        if (lbl) lbl.textContent = `آخر نسخة تلقائية: ${db.settings.last_auto_backup_at || db.settings.last_backup_date || "لم تُنشأ بعد"} | العمليات المعلقة: ${opCount}`;
      }
    } catch (e) {}
  }

  // Wrap global fetch to trigger auto-backup after mutating data API calls
  const _origOfflineFetch = window.fetch;
  window.fetch = async function(input, init) {
    const res = await _origOfflineFetch.apply(this, arguments);
    try {
      const urlStr = typeof input === "string" ? input : (input && input.url ? input.url : "");
      const method = ((init && init.method) || "GET").toUpperCase();
      if (
        res && res.ok &&
        method !== "GET" &&
        urlStr.includes("/api/") &&
        !urlStr.includes("/api/settings") &&
        !urlStr.includes("/api/backups") &&
        !urlStr.includes("/api/sync") &&
        !urlStr.includes("/api/license") &&
        !urlStr.includes("/api/auth")
      ) {
        setTimeout(() => checkAutoBackup(true), 120);
      }
    } catch (e) {}
    return res;
  };

  // Startup & periodic check for hourly/daily mode
  setTimeout(() => checkAutoBackup(false), 4000);
  setInterval(() => checkAutoBackup(false), 60000);


  // Hourly automatic backup to Telegram Bot (silent, non-blocking when offline)
  let _tgAutoBusy = false;
  function checkAutoTelegramHourly() {
    if (_tgAutoBusy) return;
    try {
      const db = loadDb();
      if ((db.settings.auto_tg_hourly || "1") !== "1") return;
      const token = (db.settings.telegram_bot_token || "").trim();
      const chatId = (db.settings.telegram_chat_id || "").trim();
      if (!token || !chatId) return;
      const now = new Date();
      const nowTs = now.getTime();
      const lastTs = Number(db.settings.last_tg_auto_ts || 0);
      if (nowTs - lastTs < 3600000) return;
      if (!hasNativeBridge() || typeof window.DaftarNativeBridge.sendTelegramDocument !== "function") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;

      _tgAutoBusy = true;
      const payload = buildExportPayload(db);
      const jsonStr = JSON.stringify(payload, null, 2);
      const fname = `daftar_auto_tg_${formatStamp(now)}.json`;
      const shopName = (db.settings.shop_name || "دفتري").trim();
      const caption = `🤖 نسخة احتياطية تلقائية (كل ساعة) — ${shopName}\nالتاريخ: ${formatHuman(now)}`;
      const outJson = maybeEncryptBackup(db, jsonStr);
        const outName = outJson !== jsonStr ? fname.replace(/\.json$/, ".enc.json") : fname;
        const resStr = String(window.DaftarNativeBridge.sendTelegramDocument(token, chatId, outName, outJson, caption + (outJson !== jsonStr ? "\n🔒 مشفرة برقم سري" : "")) || "");
      if (resStr.startsWith("OK:")) {
        db.settings.last_tg_auto_ts = nowTs;
        db.settings.last_tg_auto_at = formatHuman(now);
        saveDb(db);
        const lbl = document.getElementById("lastTgAutoLabel");
        if (lbl) lbl.textContent = `آخر إرسال تلقائي للبوت: ${db.settings.last_tg_auto_at}`;
      }
    } catch (e) {
    } finally {
      _tgAutoBusy = false;
    }
  }
  setTimeout(checkAutoTelegramHourly, 8000);
  setInterval(checkAutoTelegramHourly, 60000);


  function parseCsvRows(text) {
    const clean = String(text || "").replace(/^\uFEFF/, "");
    const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) return [];
    const sep = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
    return lines.map((line) => {
      const cells = [];
      let cur = "", inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === sep && !inQ) {
          cells.push(cur.trim()); cur = "";
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    });
  }

  window.importCsvData = function(kind, ev) {
    const file = ev && ev.target && ev.target.files ? ev.target.files[0] : null;
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        const rows = parseCsvRows(e.target.result);
        if (rows.length < 2) {
          if (typeof toast === "function") toast("الملف لا يحتوي على صفوف بيانات كافية");
          return;
        }
        const db = loadDb();
        let added = 0;
        const bodyRows = rows.slice(1);
        if (kind === "parties") {
          db.parties = db.parties || [];
          const existing = new Set(db.parties.map((p) => String(p.name || "").trim().toLowerCase()));
          bodyRows.forEach((r) => {
            // Supports both exported (ID,Name,Type,Phone,Notes) and simple (Name,Phone,Type,Notes)
            const hasId = r.length >= 4 && /^\d+$/.test(r[0]);
            const name = (hasId ? r[1] : r[0] || "").trim();
            if (!name || existing.has(name.toLowerCase())) return;
            const typeRaw = String(hasId ? r[2] : (r[2] || "customer")).toLowerCase();
            const type = typeRaw.includes("supp") || typeRaw.includes("مورد") ? "supplier" : "customer";
            const phone = String(hasId ? (r[3] || "") : (r[1] || "")).trim();
            const notes = String(hasId ? (r[4] || "") : (r[3] || "")).trim();
            db.parties.push({ id: nextId(db, "parties"), name, type, phone, notes, opening_balance: 0, opening_type: "debit", created_at: new Date().toISOString() });
            existing.add(name.toLowerCase());
            added++;
          });
          logAudit(db, "IMPORT", "parties", 0, "استيراد " + added + " عميل/مورد من CSV");
          saveDb(db);
          if (typeof toast === "function") toast("✅ تم استيراد " + added + " عميل/مورد بنجاح");
          if (typeof loadParties === "function") loadParties();
        } else {
          db.products = db.products || [];
          const existing = new Set(db.products.map((p) => String(p.name || "").trim().toLowerCase()));
          bodyRows.forEach((r) => {
            // Supports (Name,Barcode,SalePrice,BuyPrice,Stock)
            const name = String(r[0] || "").trim();
            if (!name || existing.has(name.toLowerCase())) return;
            const barcode = String(r[1] || "").trim();
            const salePrice = Number(r[2] || 0) || 0;
            const buyPrice = Number(r[3] || 0) || 0;
            const stock = Number(r[4] || 0) || 0;
            db.products.push({ id: nextId(db, "products"), name, barcode, sale_price: salePrice, buy_price: buyPrice, stock_qty: stock, min_stock: 0, created_at: new Date().toISOString() });
            existing.add(name.toLowerCase());
            added++;
          });
          logAudit(db, "IMPORT", "products", 0, "استيراد " + added + " صنف من CSV");
          saveDb(db);
          if (typeof toast === "function") toast("✅ تم استيراد " + added + " صنف بنجاح");
          if (typeof loadProducts === "function") loadProducts();
        }
        if (typeof loadDashboard === "function") loadDashboard();
      } catch (err) {
        if (typeof toast === "function") toast("تعذر قراءة ملف CSV: " + (err.message || ""));
      } finally {
        if (ev && ev.target) ev.target.value = "";
      }
    };
    reader.readAsText(file, "UTF-8");
  };

})();
