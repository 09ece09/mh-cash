(function () {
  "use strict";

  const SHOP_BASE_URL = "https://09ece09.github.io/chocolate-shop/";
  const SHOP_DATA_JSON_URL = SHOP_BASE_URL + "data.json";
  const SHOP_DATA_JSON_ALT_URL = SHOP_BASE_URL + "Data.json";
  const PRODUCTS_CACHE_KEY = "mh_cash_shop_products_cache_v1";
  const PRODUCTS_IDB_NAME = "mh_cash_shop_products_db";
  const PRODUCTS_IDB_STORE = "kv";
  const PRODUCTS_IDB_KEY = "catalog";

  const SHOP_INFO = {
    name: "M.H Chocolate Shop",
    phone: "6296609958",
    email: "hazrat9647@gmail.com",
    address: "Ratanpur, Near Ratanpur More / ATM, P.O. Sagardighi, P.S. Sagardighi, District Murshidabad, West Bengal — 742226, India.",
    gps: '24°16\'45.8"N, 88°03\'15.4"E'
  };

  const FALLBACK_PRODUCTS = [
    { id: "p1", name: "Tok Jhal Chocolate (150 pcs)", price: 120, stock: 2, category: "Jars", image: "assets/images/p1.jpg", description: "Spiced chocolate bites, packed 150 pieces to a jar." },
    { id: "p2", name: "Pate Labu Chocolate (175 pcs)", price: 120, stock: 5, category: "Jars", image: "assets/images/p2.jpg", description: "Pumpkin-kissed chocolate, 175 pieces per jar." },
    { id: "p3", name: "Doi Motka Chocolate (150 pcs)", price: 120, stock: 1, category: "Jars", image: "assets/images/p3.jpg", description: "Creamy yogurt-style chocolate, 150 pieces in a jar." },
    { id: "p4", name: "Frutle Jelly Chocolate (150 pcs)", price: 120, stock: 5, category: "Jelly", image: "assets/images/p4.jpg", description: "Fruit jelly centers wrapped in chocolate, 150 pieces." },
    { id: "p5", name: "Tulse Jelly (smoll)", price: 45, stock: 3, category: "Jelly", image: "assets/images/p5.jpg", description: "Small tulsi jelly sweets." },
    { id: "p6", name: "Mint Fresh (100 pcs)", price: 120, stock: 3, category: "Candy", image: "assets/images/p6.jpg", description: "Cool mint chocolates, 100 pieces." },
    { id: "p7", name: "Tik Tik (100 pcs)", price: 150, stock: 1, category: "Candy", image: "assets/images/p7.jpg", description: "Crunchy bite-size chocolates, 100 pieces." },
    { id: "p8", name: "Fan + Candy (12 pcs)", price: 45, stock: 5, category: "Combo", image: "assets/images/p8.jpg", description: "A small fan packed with candies, 12 pieces." },
    { id: "p9", name: "Dairy Roll (5/-)", price: 120, stock: 15, category: "Bars", image: "assets/images/p9.jpg", description: "Chocolate flavoured wafer rolls." },
    { id: "p10", name: "Cara Star (31 pcs)", price: 120, stock: 7, category: "Candy", image: "assets/images/p10.jpg", description: "Star-shaped sweets, 31 pieces." },
    { id: "p11", name: "Choco Moco", price: 120, stock: 26, category: "Chocolate", image: "assets/images/p11.jpg", description: "Rich cocoa chocolate." }
  ];

  let products = [];
  let productsLoaded = false;
  let productsLoading = false;
  let productsSourceLabel = "";
  let mounted = false;
  let activeMobileStep = "customer";
  let historySidebarOpen = false;

  let draft = createFreshDraft();

  function bridge() {
    return window.MHCashBridge || null;
  }

  function esc(val) {
    return bridge() ? bridge().esc(val) : String(val == null ? "" : val).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
  }

  function roundMoney(v) {
    return Math.round((Number(v) || 0) * 100) / 100;
  }

  function fmtNum(v) {
    return (Number(v) || 0).toFixed(2);
  }

  function fmtInr(v) {
    if (bridge()) return bridge().money(v);
    return "₹" + fmtNum(Math.abs(v));
  }

  function sanitizeInvoicePrefix(customerName) {
    const cleaned = String(customerName || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 16);
    return cleaned || "WALKIN";
  }

  function randomAlphanumericCode(length) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
    const len = length || 6;
    let out = "";
    if (window.crypto && window.crypto.getRandomValues) {
      const buf = new Uint8Array(len);
      window.crypto.getRandomValues(buf);
      for (let i = 0; i < len; i++) out += chars[buf[i] % chars.length];
    } else {
      for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  function formatInvoiceDateDDMMYY(dateObj) {
    const d = dateObj ? new Date(dateObj) : new Date();
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yy = String(d.getFullYear()).slice(-2);
    return dd + mm + yy;
  }

  function generateInvoiceNumber(customerName, dateObj) {
    const prefix = sanitizeInvoicePrefix(customerName);
    const ddmmyy = formatInvoiceDateDDMMYY(dateObj || new Date());
    const existing = new Set((bridge() ? bridge().getBills() : []).map((b) => String(b.invoiceNo || "").toUpperCase()));
    let candidate = "";
    for (let attempt = 0; attempt < 15; attempt++) {
      candidate = prefix + "-" + ddmmyy + "-" + randomAlphanumericCode(6);
      if (!existing.has(candidate)) break;
    }
    return candidate;
  }

  function updateDraftInvoicePrefix(customerName) {
    const parts = String(draft.invoiceNo || "").split("-");
    const prefix = sanitizeInvoicePrefix(customerName);
    const ddmmyy = formatInvoiceDateDDMMYY(new Date());
    const code = (parts.length === 3 && /^[A-Z0-9]{6,8}$/.test(parts[2])) ? parts[2] : randomAlphanumericCode(6);
    draft.invoiceNo = prefix + "-" + ddmmyy + "-" + code;
  }

  function formatDateParts(isoOrDate) {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return {
      dateStr: dd + "/" + mm + "/" + yyyy,
      timeStr: hh + ":" + min + ":" + ss
    };
  }

  function createFreshDraft() {
    const now = new Date();
    const parts = formatDateParts(now);
    return {
      invoiceNo: generateInvoiceNumber(),
      createdAt: now.toISOString(),
      dateStr: parts.dateStr,
      timeStr: parts.timeStr,
      customerId: "",
      customerName: "",
      customerPhone: "",
      customerAddress: "",
      previousDue: 0,
      items: [],
      extraDiscount: 0,
      paidAmount: 0,
      paymentMethod: "Cash",
      savedBillId: null
    };
  }

  function resolveProductImage(img) {
    if (!img || typeof img !== "string") return "";
    const trimmed = img.trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
    return SHOP_BASE_URL + trimmed.replace(/^\/+/, "");
  }

  function parseVariantFromName(name, category) {
    const match = String(name || "").match(/\(([^)]+)\)/);
    if (match && match[1]) return match[1].trim();
    return category || "Standard";
  }

  function normalizeProduct(raw, idx) {
    if (!raw || !raw.name) return null;
    const name = String(raw.name).trim();
    const packQty = Number(raw.packQuantity);
    const defaultVariant = Number.isFinite(packQty) && packQty > 0
      ? (packQty + " pcs")
      : parseVariantFromName(name, raw.category);
    const sellingPrice = Number.isFinite(Number(raw.price)) && Number(raw.price) > 0
      ? roundMoney(raw.price)
      : Math.max(0, roundMoney(raw.mrp || 0));
    return {
      id: String(raw.id || ("prod_" + idx)),
      name,
      variant: raw.variant ? String(raw.variant).trim() : defaultVariant,
      category: raw.category ? String(raw.category).trim() : "",
      price: sellingPrice,
      mrp: Number.isFinite(Number(raw.mrp)) ? roundMoney(raw.mrp) : sellingPrice,
      stock: Number.isFinite(Number(raw.stock)) ? Number(raw.stock) : null,
      image: resolveProductImage(raw.image || raw.img || ""),
      description: raw.description ? String(raw.description).trim() : ""
    };
  }

  function openProductsCacheDb() {
    return new Promise((resolve) => {
      if (typeof indexedDB === "undefined") { resolve(null); return; }
      try {
        const req = indexedDB.open(PRODUCTS_IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(PRODUCTS_IDB_STORE)) {
            db.createObjectStore(PRODUCTS_IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  function readCachedShopProducts() {
    return openProductsCacheDb().then((db) => {
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(PRODUCTS_IDB_STORE, "readonly");
          const req = tx.objectStore(PRODUCTS_IDB_STORE).get(PRODUCTS_IDB_KEY);
          req.onsuccess = () => {
            const val = req.result;
            resolve(val && Array.isArray(val.products) && val.products.length ? val.products : null);
          };
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    });
  }

  function writeCachedShopProducts(list) {
    if (!Array.isArray(list) || !list.length) return Promise.resolve(false);
    // Clean up legacy localStorage cache key so customer ledger storage stays free
    try { localStorage.removeItem(PRODUCTS_CACHE_KEY); } catch (e) {}
    return openProductsCacheDb().then((db) => {
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(PRODUCTS_IDB_STORE, "readwrite");
          tx.objectStore(PRODUCTS_IDB_STORE).put({ products: list, savedAt: Date.now() }, PRODUCTS_IDB_KEY);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (e) {
          resolve(false);
        }
      });
    });
  }

  async function fetchLiveShopProducts(forceRefresh) {
    const urls = [SHOP_DATA_JSON_URL, SHOP_DATA_JSON_ALT_URL];
    for (let i = 0; i < urls.length; i++) {
      try {
        const url = forceRefresh ? (urls[i] + "?t=" + Date.now()) : urls[i];
        const fetchOpts = forceRefresh ? { cache: "no-store" } : { cache: "no-cache" };
        const res = await fetch(url, fetchOpts);
        if (!res.ok) continue;
        const json = await res.json();
        const list = Array.isArray(json) ? json : (Array.isArray(json && json.products) ? json.products : null);
        if (list && list.length) return list;
      } catch (e) {}
    }
    return null;
  }

  async function loadShopProducts(forceRefresh) {
    if (productsLoading) return;
    if (productsLoaded && !forceRefresh) return;
    productsLoading = true;
    updateProductStatus("Loading M.H Chocolate Shop products…");

    try {
      // 1. Instant hydration from mh-cash's dedicated IndexedDB cache (read-only copy)
      let cachedList = await readCachedShopProducts();
      if (!cachedList) {
        try {
          const rawCached = localStorage.getItem(PRODUCTS_CACHE_KEY);
          if (rawCached) {
            const parsed = JSON.parse(rawCached);
            if (Array.isArray(parsed) && parsed.length) cachedList = parsed;
          }
        } catch (e) {}
      }
      if (!forceRefresh && cachedList && cachedList.length && !products.length) {
        products = cachedList.map(normalizeProduct).filter(Boolean);
        productsSourceLabel = "Cached M.H Chocolate Shop catalog";
        updateProductStatus(products.length + " products · " + productsSourceLabel);
      }

      // 2. Live read-only fetch from GitHub Pages: https://09ece09.github.io/chocolate-shop/data.json
      const fetchedList = await fetchLiveShopProducts(Boolean(forceRefresh));
      if (fetchedList && fetchedList.length) {
        writeCachedShopProducts(fetchedList);
      }

      const chosen = fetchedList || cachedList || FALLBACK_PRODUCTS;
      products = chosen.map(normalizeProduct).filter(Boolean);
      productsLoaded = true;
      productsSourceLabel = fetchedList
        ? "Live from M.H Chocolate Shop"
        : (cachedList ? "Cached M.H Chocolate Shop catalog" : "Offline M.H Chocolate Shop catalog");
      updateProductStatus(products.length + " products · " + productsSourceLabel);
    } catch (error) {
      products = FALLBACK_PRODUCTS.map(normalizeProduct).filter(Boolean);
      productsLoaded = true;
      productsSourceLabel = "Offline M.H Chocolate Shop catalog";
      updateProductStatus(products.length + " products · " + productsSourceLabel);
    } finally {
      productsLoading = false;
      const prodInput = document.getElementById("bg-product-search");
      if (prodInput && document.activeElement === prodInput) {
        renderProductDropdown(prodInput.value);
      }
    }
  }

  function updateProductStatus(text) {
    const el = document.getElementById("bg-product-status");
    if (el) el.textContent = text;
  }

  function getSelectedCustomerDue(customerId) {
    const b = bridge();
    if (!b || !customerId) return 0;
    const party = b.getPartyById(customerId);
    if (!party) return 0;
    const bal = b.balanceOf(party);
    return bal < 0 ? roundMoney(Math.abs(bal)) : 0;
  }

  function computeTotals() {
    let subtotal = 0;
    let itemDiscountTotal = 0;
    draft.items.forEach((item) => {
      const price = Math.max(0, roundMoney(item.price));
      const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
      const disc = Math.max(0, Math.min(roundMoney(item.discount), roundMoney(price * qty)));
      const lineGross = roundMoney(price * qty);
      subtotal = roundMoney(subtotal + lineGross);
      itemDiscountTotal = roundMoney(itemDiscountTotal + disc);
    });
    const extraDiscount = Math.max(0, roundMoney(draft.extraDiscount));
    const totalDiscount = Math.min(subtotal, roundMoney(itemDiscountTotal + extraDiscount));
    const billTotal = Math.max(0, roundMoney(subtotal - totalDiscount));
    const previousDue = Math.max(0, roundMoney(draft.previousDue));
    const grandTotal = roundMoney(billTotal + previousDue);
    const paidAmount = Math.max(0, roundMoney(draft.paidAmount));
    const remainingDue = roundMoney(grandTotal - paidAmount);

    return {
      subtotal,
      itemDiscountTotal,
      extraDiscount,
      discount: totalDiscount,
      billTotal,
      previousDue,
      grandTotal,
      paidAmount,
      remainingDue
    };
  }

  function buildBillSnapshot() {
    const totals = computeTotals();
    const parts = formatDateParts(draft.createdAt);
    return {
      id: draft.savedBillId || (bridge() ? bridge().makeId("bill") : "bill_" + Date.now()),
      invoiceNo: draft.invoiceNo,
      createdAt: draft.createdAt,
      dateStr: parts.dateStr,
      timeStr: parts.timeStr,
      customerId: draft.customerId || "",
      customerName: (draft.customerName || "").trim() || "Walk-in Customer",
      customerPhone: (draft.customerPhone || "").trim(),
      customerAddress: (draft.customerAddress || "").trim(),
      items: draft.items.map((item) => {
        const price = Math.max(0, roundMoney(item.price));
        const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
        const discount = Math.max(0, Math.min(roundMoney(item.discount), roundMoney(price * qty)));
        return {
          id: item.id,
          name: item.name,
          variant: item.variant || "",
          price,
          qty,
          discount,
          amount: roundMoney(price * qty - discount)
        };
      }),
      subtotal: totals.subtotal,
      discount: totals.discount,
      billTotal: totals.billTotal,
      previousDue: totals.previousDue,
      grandTotal: totals.grandTotal,
      paidAmount: totals.paidAmount,
      remainingDue: totals.remainingDue,
      paymentMethod: draft.paymentMethod || "Cash"
    };
  }

  function renderInvoiceMarkup(bill) {
    const itemsRows = bill.items && bill.items.length
      ? bill.items.map((item) => {
          const lineAmt = roundMoney((Number(item.price) || 0) * (Number(item.qty) || 1) - (Number(item.discount) || 0));
          return (
            "<tr>" +
              '<td class="inv-col-item">' + esc(item.name) +
                (item.discount > 0 ? '<div class="inv-item-disc">Disc: -₹' + fmtNum(item.discount) + "</div>" : "") +
              "</td>" +
              '<td class="inv-col-qty">' + esc(item.qty) + "</td>" +
              '<td class="inv-col-mrp">' + fmtNum(item.price) + "</td>" +
              '<td class="inv-col-amt">' + fmtNum(lineAmt) + "</td>" +
            "</tr>"
          );
        }).join("")
      : '<tr><td colspan="4" class="inv-empty-row">No items added yet</td></tr>';

    const savedLine = bill.discount > 0
      ? '<div class="inv-saved-row"><span>Your Total Saved Amount:</span><span>' + fmtNum(bill.discount) + "</span></div>"
      : "";

    const remLabel = bill.remainingDue < 0 ? "Advance Credit:" : "Remaining Due:";

    return (
      '<article class="inv-sheet">' +
        '<div class="inv-top-phone">Phone: ' + esc(SHOP_INFO.phone) + "</div>" +
        '<div class="inv-shop-header">' +
          '<h2 class="inv-shop-title"><span class="inv-square" aria-hidden="true">■</span> ' + esc(SHOP_INFO.name) + "</h2>" +
          '<p class="inv-shop-addr">' + esc(SHOP_INFO.address) + "</p>" +
          '<p class="inv-shop-gps">Business Name: ■ ' + esc(SHOP_INFO.name) + " GPS Coordinates: " + esc(SHOP_INFO.gps) + "</p>" +
          '<p class="inv-shop-email">' + esc(SHOP_INFO.email) + "</p>" +
        "</div>" +

        '<div class="inv-meta-grid">' +
          '<div class="inv-meta-left">' +
            '<div class="inv-meta-label">Bill No:</div>' +
            '<div class="inv-meta-val">' + esc(bill.invoiceNo) + "</div>" +
          "</div>" +
          '<div class="inv-meta-right">' +
            '<div><strong>Date:</strong> ' + esc(bill.dateStr) + "</div>" +
            '<div>' + esc(bill.timeStr) + "</div>" +
          "</div>" +
        "</div>" +

        '<div class="inv-customer-block">' +
          '<div><strong>Customer:</strong> ' + esc(bill.customerName || "Walk-in Customer") + "</div>" +
          '<div><strong>Customer Mobile:</strong> ' + esc(bill.customerPhone || "—") + "</div>" +
        "</div>" +

        '<div class="inv-bill-heading">BILL</div>' +

        '<table class="inv-table">' +
          "<thead><tr>" +
            '<th class="inv-col-item">Item</th>' +
            '<th class="inv-col-qty">Qty</th>' +
            '<th class="inv-col-mrp">MRP</th>' +
            '<th class="inv-col-amt">Amount</th>' +
          "</tr></thead>" +
          "<tbody>" + itemsRows + "</tbody>" +
        "</table>" +

        '<div class="inv-totals">' +
          '<div class="inv-total-line"><span>Subtotal:</span><span>' + fmtNum(bill.subtotal) + "</span></div>" +
          '<div class="inv-total-line inv-disc-line"><span>Discount:</span><span>(−) ' + fmtNum(bill.discount) + "</span></div>" +
          '<div class="inv-total-line inv-prev-due-line"><span>Previous Due:</span><span>' + fmtNum(bill.previousDue) + "</span></div>" +
          '<div class="inv-divider"></div>' +
          '<div class="inv-grand-line"><span>TOTAL AMOUNT:</span><span>' + fmtNum(bill.grandTotal) + "</span></div>" +
          '<div class="inv-total-line inv-paid-line"><span>Paid Amount (' + esc(bill.paymentMethod || "Cash") + "):</span><span>" + fmtNum(bill.paidAmount) + "</span></div>" +
          '<div class="inv-total-line ' + (bill.remainingDue > 0 ? "inv-due-line" : "inv-paid-line") + '"><span>' + remLabel + "</span><span>" + fmtNum(Math.abs(bill.remainingDue)) + "</span></div>" +
          savedLine +
        "</div>" +

        '<div class="inv-footer">' +
          '<div class="inv-thanks">Thank You! Visit Again</div>' +
          '<div class="inv-note">This is a computer generated invoice</div>' +
        "</div>" +
      "</article>"
    );
  }

  function renderShell() {
    const container = document.getElementById("bill-screen");
    if (!container) return;

    const searchSvg = '<span class="bg-search-ico" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>';

    container.innerHTML =
      /* Ultra-Rich Single-Line Step & History Sidebar Bar */
      '<div class="bg-single-bar" role="toolbar" aria-label="Bill generator sections">' +
        '<div class="bg-step-switcher" role="tablist" aria-label="Bill steps">' +
          '<button type="button" class="bg-step-tab active" role="tab" aria-selected="true" data-bg-step="customer"><span class="bg-step-num">1</span><span>Customer</span></button>' +
          '<button type="button" class="bg-step-tab" role="tab" aria-selected="false" data-bg-step="products"><span class="bg-step-num">2</span><span>Products</span><span class="bg-tab-pill" id="bg-nav-items-count">0</span></button>' +
          '<button type="button" class="bg-step-tab" role="tab" aria-selected="false" data-bg-step="summary"><span class="bg-step-num">3</span><span>Summary</span></button>' +
        "</div>" +
        '<button type="button" class="bg-hist-drawer-btn" id="bg-history-toggle" aria-expanded="false" aria-controls="bg-history-drawer">' +
          '<span class="bg-hist-btn-ico" aria-hidden="true">☰</span>' +
          '<span>History</span>' +
          '<span class="bg-tab-pill is-blue" id="bg-history-nav-count">0</span>' +
        "</button>" +
      "</div>" +

      '<div class="bg-layout" id="bg-layout" data-active-step="customer">' +
        '<div class="bg-main-col">' +
          /* 1. Customer Selection Card */
          '<section class="bg-card bg-card-3d bg-card-step1" id="bg-sec-customer" data-bg-section="customer" aria-label="Customer selection">' +
            '<div class="bg-card-head bg-head-inline">' +
              '<div class="bg-head-title-inline"><span class="bg-step-pill">1</span><h3>Customer Details</h3></div>' +
              '<button class="bg-ghost-btn bg-3d-btn" type="button" id="bg-new-bill-btn">+ New</button>' +
            "</div>" +
            '<div class="bg-combo" id="bg-customer-combo">' +
              '<div class="bg-search-wrap">' +
                searchSvg +
                '<input id="bg-customer-search" type="search" autocomplete="off" placeholder="Search customer name, mobile, or address…">' +
                '<button class="bg-clear-btn" id="bg-customer-clear" type="button" aria-label="Clear customer" hidden>×</button>' +
              "</div>" +
              '<div class="bg-dropdown" id="bg-customer-dropdown" role="listbox" hidden></div>' +
            "</div>" +
            '<div id="bg-customer-card-wrap"></div>' +
          "</section>" +

          /* 2. Product Selection Card */
          '<section class="bg-card bg-card-3d bg-card-step2" id="bg-sec-products" data-bg-section="products" aria-label="Product selection">' +
            '<div class="bg-card-head bg-head-inline">' +
              '<div class="bg-head-title-inline"><span class="bg-step-pill bg-step-teal">2</span><h3>Add Products</h3></div>' +
              '<button class="bg-ghost-btn bg-3d-btn" type="button" id="bg-refresh-products">↻ Sync</button>' +
            "</div>" +
            '<div class="bg-combo" id="bg-product-combo">' +
              '<div class="bg-search-wrap">' +
                searchSvg +
                '<input id="bg-product-search" type="search" autocomplete="off" placeholder="Search M.H Chocolate Shop products…">' +
              "</div>" +
              '<div class="bg-dropdown bg-product-dropdown" id="bg-product-dropdown" role="listbox" hidden></div>' +
            "</div>" +
            '<div class="bg-catalog-meta">' +
              '<span class="bg-live-status"><span class="bg-live-dot" aria-hidden="true"></span><span id="bg-product-status">Loading M.H Chocolate Shop products…</span></span>' +
              '<button class="bg-link-btn bg-custom-pill" type="button" id="bg-add-custom-item">+ Custom</button>' +
            "</div>" +

            /* 3. Bill Table */
            '<div id="bg-items-wrap" class="bg-items-wrap"></div>' +
          "</section>" +

          /* 4 & 5. Calculation & Payment Card */
          '<section class="bg-card bg-card-3d bg-card-step3" id="bg-sec-summary" data-bg-section="summary" aria-label="Calculation and payment">' +
            '<div class="bg-card-head bg-head-inline">' +
              '<div class="bg-head-title-inline"><span class="bg-step-pill">3</span><h3>Summary &amp; Payment</h3></div>' +
              '<span class="bg-inv-badge" id="bg-inv-badge"></span>' +
            "</div>" +
            '<div class="bg-calc-grid">' +
              '<div class="bg-calc-box">' +
                '<div class="bg-calc-row"><span>Subtotal</span><strong id="bg-calc-subtotal">₹0.00</strong></div>' +
                '<div class="bg-calc-row bg-calc-input-row">' +
                  '<label for="bg-extra-discount">Extra Discount (₹)</label>' +
                  '<input id="bg-extra-discount" type="number" inputmode="decimal" min="0" step="any" value="" placeholder="0">' +
                "</div>" +
                '<div class="bg-calc-row"><span>Total Discount</span><strong class="text-green" id="bg-calc-discount">−₹0.00</strong></div>' +
                '<div class="bg-calc-row"><span>Previous Due</span><strong class="text-red" id="bg-calc-prev-due">₹0.00</strong></div>' +
                '<div class="bg-calc-row bg-calc-grand"><span>Grand Total</span><strong id="bg-calc-grand">₹0.00</strong></div>' +
              "</div>" +

              '<div class="bg-pay-box">' +
                '<div class="bg-pay-row-2col">' +
                  '<div>' +
                    '<label class="bg-field-label" for="bg-payment-received">Paid (₹)</label>' +
                    '<input id="bg-payment-received" class="bg-pay-input" type="number" inputmode="decimal" min="0" step="any" placeholder="0">' +
                  "</div>" +
                  '<div>' +
                    '<label class="bg-field-label" for="bg-payment-method">Method</label>' +
                    '<select id="bg-payment-method" class="bg-select">' +
                      '<option value="Cash">Cash</option>' +
                      '<option value="UPI">UPI</option>' +
                      '<option value="Bank Transfer">Bank Transfer</option>' +
                      '<option value="Other">Other</option>' +
                    "</select>" +
                  "</div>" +
                "</div>" +
                '<div class="bg-quick-pay">' +
                  '<button type="button" class="bg-chip-btn" data-bg-quickpay="full">Full Total</button>' +
                  '<button type="button" class="bg-chip-btn" data-bg-quickpay="bill">Bill Only</button>' +
                  '<button type="button" class="bg-chip-btn" data-bg-quickpay="zero">₹0 (Due)</button>' +
                "</div>" +
                '<div class="bg-remaining-pill" id="bg-remaining-pill">' +
                  '<span>Remaining Due</span>' +
                  '<strong id="bg-calc-remaining">₹0.00</strong>' +
                "</div>" +
              "</div>" +
            "</div>" +

            /* 7. Action Buttons */
            '<div class="bg-actions-bar">' +
              '<button type="button" class="bg-act-btn bg-act-primary" data-bg-action="generate">Generate Bill</button>' +
              '<button type="button" class="bg-act-btn bg-act-save" data-bg-action="save">Save Bill</button>' +
              '<button type="button" class="bg-act-btn" data-bg-action="pdf">Download PDF</button>' +
              '<button type="button" class="bg-act-btn" data-bg-action="print">Print Bill</button>' +
              '<button type="button" class="bg-act-btn bg-act-share" data-bg-action="share">Share Bill</button>' +
            "</div>" +
          "</section>" +
        "</div>" +

        /* 6. Live Invoice Preview Column */
        '<aside class="bg-preview-col" id="bg-preview-section" aria-label="Live bill preview">' +
          '<div class="bg-card bg-preview-card">' +
            '<div class="bg-card-head bg-head-inline">' +
              '<div class="bg-head-title-inline"><span class="bg-step-pill">LIVE</span><h3>Invoice Preview</h3></div>' +
              '<button class="bg-ghost-btn bg-3d-btn" type="button" data-bg-action="print">Print</button>' +
            "</div>" +
            '<div id="bg-live-preview" class="bg-live-preview"></div>' +
          "</div>" +
        "</aside>" +
      "</div>";

    ensureHistoryDrawerMounted();
    bindEvents(container);
    mounted = true;
  }

  function ensureHistoryDrawerMounted() {
    let backdrop = document.getElementById("bg-drawer-backdrop");
    let drawer = document.getElementById("bg-history-drawer");
    if (backdrop && drawer) return;

    backdrop = document.createElement("div");
    backdrop.id = "bg-drawer-backdrop";
    backdrop.className = "bg-drawer-backdrop";
    backdrop.hidden = true;

    drawer = document.createElement("aside");
    drawer.id = "bg-history-drawer";
    drawer.className = "bg-history-drawer";
    drawer.setAttribute("aria-label", "Recent bills history");
    drawer.setAttribute("aria-hidden", "true");
    drawer.innerHTML =
      '<div class="bg-drawer-head">' +
        '<div class="bg-head-title-inline"><span class="bg-step-pill">HISTORY</span><h3>Recent Bills</h3><span class="bg-count-badge" id="bg-history-count">0</span></div>' +
        '<button type="button" class="bg-drawer-close" id="bg-drawer-close" aria-label="Close history sidebar">✕ Close</button>' +
      "</div>" +
      '<div class="bg-drawer-body">' +
        '<div id="bg-history-list" class="bg-history-list"></div>' +
      "</div>";

    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);

    backdrop.addEventListener("click", () => setHistorySidebar(false));
    drawer.addEventListener("click", (event) => {
      const target = event.target;
      if (target.closest("#bg-drawer-close")) {
        setHistorySidebar(false);
        return;
      }
      const viewBtn = target.closest("[data-bg-hist-view]");
      if (viewBtn) {
        const bill = findBillById(viewBtn.dataset.bgHistView);
        if (bill) openBillViewModal(bill);
        return;
      }
      const hPrintBtn = target.closest("[data-bg-hist-print]");
      if (hPrintBtn) {
        const bill = findBillById(hPrintBtn.dataset.bgHistPrint);
        if (bill) printOrPdfInvoice(bill, false);
        return;
      }
      const hPdfBtn = target.closest("[data-bg-hist-pdf]");
      if (hPdfBtn) {
        const bill = findBillById(hPdfBtn.dataset.bgHistPdf);
        if (bill) printOrPdfInvoice(bill, true);
        return;
      }
      const hDelBtn = target.closest("[data-bg-hist-del]");
      if (hDelBtn) {
        const bill = findBillById(hDelBtn.dataset.bgHistDel);
        if (bill) openDeleteBillModal(bill);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && historySidebarOpen) {
        setHistorySidebar(false);
      }
    });
  }

  function renderCustomerCard() {
    const wrap = document.getElementById("bg-customer-card-wrap");
    const clearBtn = document.getElementById("bg-customer-clear");
    if (!wrap) return;

    if (clearBtn) clearBtn.hidden = !(draft.customerId || draft.customerName);

    if (draft.customerId) {
      draft.previousDue = getSelectedCustomerDue(draft.customerId);
      const selectedParty = bridge() ? bridge().getPartyById(draft.customerId) : null;
      const words = String(draft.customerName || "?").trim().split(/\s+/).filter(Boolean);
      const avatarText = words.length > 1 ? (words[0][0] + words[words.length - 1][0]).toUpperCase() : (words[0] || "?").slice(0, 2).toUpperCase();
      const avatarInner = selectedParty && selectedParty.photo
        ? '<img class="avatar-img" src="' + esc(selectedParty.photo) + '" alt="' + esc(draft.customerName) + '">'
        : esc(avatarText);
      wrap.innerHTML =
        '<div class="bg-cust-card">' +
          '<div class="bg-cust-card-top">' +
            '<div class="bg-cust-identity">' +
              '<span class="bg-cust-avatar' + (selectedParty && selectedParty.photo ? " has-photo" : "") + '" aria-hidden="true">' + avatarInner + "</span>" +
              '<div>' +
                '<strong class="bg-cust-name">' + esc(draft.customerName) + "</strong>" +
                '<span class="bg-cust-id">ID: ' + esc(draft.customerId) + "</span>" +
              "</div>" +
            "</div>" +
            '<span class="bg-cust-due-pill' + (draft.previousDue > 0 ? " is-due" : " is-clear") + '">' +
              (draft.previousDue > 0 ? "Due: " + fmtInr(draft.previousDue) : "All Clear") +
            "</span>" +
          "</div>" +
          '<div class="bg-cust-meta">' +
            '<div class="bg-cust-tile"><span class="bg-tile-lbl">Mobile</span><strong>' + esc(draft.customerPhone || "Not added") + "</strong></div>" +
            '<div class="bg-cust-tile"><span class="bg-tile-lbl">Address</span><strong>' + esc(draft.customerAddress || "Not added") + "</strong></div>" +
          "</div>" +
        "</div>";
    } else {
      wrap.innerHTML =
        '<div class="bg-walkin-grid">' +
          '<label class="bg-mini-field"><span>Walk-in Name (optional)</span><input id="bg-walkin-name" type="text" maxlength="80" placeholder="Walk-in Customer" value="' + esc(draft.customerName) + '"></label>' +
          '<label class="bg-mini-field"><span>Mobile (optional)</span><input id="bg-walkin-phone" type="tel" maxlength="16" placeholder="10-digit mobile" value="' + esc(draft.customerPhone) + '"></label>' +
        "</div>";
    }
  }

  function renderCustomerDropdown(query) {
    const dd = document.getElementById("bg-customer-dropdown");
    const b = bridge();
    if (!dd || !b) return;
    const q = String(query || "").trim().toLowerCase();
    const list = b.getCustomers().filter((c) => {
      if (!q) return true;
      return (c.name || "").toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q) ||
        (c.address || c.village || "").toLowerCase().includes(q);
    }).slice(0, 12);

    if (!list.length) {
      dd.innerHTML = '<div class="bg-dd-empty">No matching customers found. You can still enter walk-in details below.</div>';
    } else {
      dd.innerHTML = list.map((c) => {
        const bal = b.balanceOf(c);
        const due = bal < 0 ? roundMoney(Math.abs(bal)) : 0;
        return (
          '<button type="button" class="bg-dd-item" data-bg-pick-customer="' + esc(c.id) + '">' +
            '<div class="bg-dd-copy">' +
              '<strong>' + esc(c.name) + "</strong>" +
              "<small>" + esc(c.phone || "No mobile") + (c.address ? " · " + esc(c.address) : "") + "</small>" +
            "</div>" +
            '<span class="bg-dd-due ' + (due > 0 ? "text-red" : "text-green") + '">' +
              (due > 0 ? "Due " + fmtInr(due) : "Clear") +
            "</span>" +
          "</button>"
        );
      }).join("");
    }
    dd.hidden = false;
  }

  function renderProductDropdown(query) {
    const dd = document.getElementById("bg-product-dropdown");
    if (!dd) return;
    const q = String(query || "").trim().toLowerCase();
    const list = products.filter((p) => {
      if (!q) return true;
      return p.name.toLowerCase().includes(q) ||
        p.variant.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
    });

    if (!list.length) {
      dd.innerHTML =
        '<div class="bg-dd-empty">No matching product found. ' +
        '<button type="button" class="bg-link-btn" id="bg-dd-add-custom">Add "' + esc(query.trim() || "Custom Item") + '"</button></div>';
    } else {
      dd.innerHTML = list.map((p) => {
        const imgHtml = p.image
          ? '<img class="bg-prod-thumb" src="' + esc(p.image) + '" alt="" loading="lazy">'
          : '<span class="bg-prod-thumb bg-prod-thumb-ph">MH</span>';
        return (
          '<button type="button" class="bg-dd-item bg-prod-dd-item" data-bg-pick-product="' + esc(p.id) + '">' +
            imgHtml +
            '<div class="bg-dd-copy">' +
              "<strong>" + esc(p.name) + "</strong>" +
              "<small>" + esc(p.variant) + (p.category ? " · " + esc(p.category) : "") + "</small>" +
            "</div>" +
            '<span class="bg-dd-price">₹' + fmtNum(p.price) + "</span>" +
          "</button>"
        );
      }).join("");
    }
    dd.hidden = false;
  }

  function renderItemsTable() {
    const wrap = document.getElementById("bg-items-wrap");
    if (!wrap) return;

    if (!draft.items.length) {
      wrap.innerHTML =
        '<div class="bg-empty-items">' +
          '<span class="bg-empty-orb" aria-hidden="true">🧾</span>' +
          '<strong>Your invoice basket is empty</strong>' +
          '<span>Search and select products above to build the invoice.</span>' +
        "</div>";
      return;
    }

    const rows = draft.items.map((item, idx) => {
      const amt = roundMoney(Math.max(0, roundMoney(item.price) * Math.max(1, item.qty) - Math.max(0, roundMoney(item.discount))));
      return (
        '<tr data-bg-row="' + idx + '">' +
          '<td class="bg-td-item" data-label="Item">' +
            '<input class="bg-cell-input bg-item-name-input" type="text" value="' + esc(item.name) + '" data-bg-field="name" data-idx="' + idx + '" aria-label="Item name">' +
          "</td>" +
          '<td class="bg-td-num" data-label="Price (₹)">' +
            '<input class="bg-cell-input" type="number" inputmode="decimal" min="0" step="any" value="' + (Number(item.price) > 0 ? esc(item.price) : "") + '" placeholder="0" data-bg-field="price" data-idx="' + idx + '" aria-label="Price">' +
          "</td>" +
          '<td class="bg-td-qty" data-label="Qty">' +
            '<div class="bg-qty-ctrl">' +
              '<button type="button" class="bg-qty-btn" data-bg-qty-dec="' + idx + '" aria-label="Decrease quantity">−</button>' +
              '<input class="bg-qty-input" type="number" inputmode="numeric" min="1" step="1" value="' + esc(item.qty) + '" data-bg-field="qty" data-idx="' + idx + '" aria-label="Quantity">' +
              '<button type="button" class="bg-qty-btn" data-bg-qty-inc="' + idx + '" aria-label="Increase quantity">+</button>' +
            "</div>" +
          "</td>" +
          '<td class="bg-td-num" data-label="Discount (₹)">' +
            '<input class="bg-cell-input" type="number" inputmode="decimal" min="0" step="any" value="' + (Number(item.discount) > 0 ? esc(item.discount) : "") + '" placeholder="0" data-bg-field="discount" data-idx="' + idx + '" aria-label="Discount">' +
          "</td>" +
          '<td class="bg-td-amt" data-label="Amount"><strong data-bg-row-amt="' + idx + '">₹' + fmtNum(amt) + "</strong></td>" +
          '<td class="bg-td-act" data-label="Action">' +
            '<button type="button" class="bg-del-row-btn" data-bg-del-row="' + idx + '" aria-label="Remove item" title="Remove">✕</button>' +
          "</td>" +
        "</tr>"
      );
    }).join("");

    wrap.innerHTML =
      '<table class="bg-table">' +
        "<thead><tr>" +
          "<th>Item</th><th>Price</th><th>Quantity</th><th>Discount</th><th>Amount</th><th>Action</th>" +
        "</tr></thead>" +
        "<tbody>" + rows + "</tbody>" +
      "</table>";
  }

  function renderCalculationsAndPreview() {
    const totals = computeTotals();
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setText("bg-inv-badge", draft.invoiceNo);
    setText("bg-nav-items-count", String(draft.items.length));
    setText("bg-calc-subtotal", "₹" + fmtNum(totals.subtotal));
    setText("bg-calc-discount", "−₹" + fmtNum(totals.discount));
    setText("bg-calc-prev-due", "₹" + fmtNum(totals.previousDue));
    setText("bg-calc-grand", "₹" + fmtNum(totals.grandTotal));
    setText("bg-calc-remaining", "₹" + fmtNum(Math.abs(totals.remainingDue)));

    const remPill = document.getElementById("bg-remaining-pill");
    if (remPill) {
      remPill.classList.toggle("is-clear", totals.remainingDue <= 0);
      const labelSpan = remPill.querySelector("span");
      if (labelSpan) labelSpan.textContent = totals.remainingDue < 0 ? "Advance Credit" : (totals.remainingDue === 0 ? "Settled" : "Remaining Due");
    }

    const previewEl = document.getElementById("bg-live-preview");
    if (previewEl) {
      previewEl.innerHTML = renderInvoiceMarkup(buildBillSnapshot());
    }
  }

  function renderBillCardHtml(bill, useGlobalActions) {
    const remaining = Math.max(0, roundMoney(Number(bill.remainingDue) || 0));
    const paid = Math.max(0, roundMoney(Number(bill.paidAmount) || 0));
    const billAmt = Math.max(0, roundMoney(Number(bill.billTotal) || 0));
    const grandTotal = Math.max(0, roundMoney(Number(bill.grandTotal) || 0));
    const dueClass = remaining > 0 ? "is-due" : "is-paid";
    const idAttr = esc(bill.id);
    const actionsHtml = useGlobalActions
      ? '<button type="button" class="bg-hist-btn is-view" data-action="bill-view" data-id="' + idAttr + '">View</button>' +
        '<button type="button" class="bg-hist-btn is-print" data-action="bill-print" data-id="' + idAttr + '">Print</button>' +
        '<button type="button" class="bg-hist-btn is-pdf" data-action="bill-pdf" data-id="' + idAttr + '">PDF</button>' +
        '<button type="button" class="bg-hist-btn is-danger" data-action="bill-delete" data-id="' + idAttr + '">Delete</button>'
      : '<button type="button" class="bg-hist-btn is-view" data-bg-hist-view="' + idAttr + '">View</button>' +
        '<button type="button" class="bg-hist-btn is-print" data-bg-hist-print="' + idAttr + '">Print</button>' +
        '<button type="button" class="bg-hist-btn is-pdf" data-bg-hist-pdf="' + idAttr + '">PDF</button>' +
        '<button type="button" class="bg-hist-btn is-danger" data-bg-hist-del="' + idAttr + '">Delete</button>';

    return (
      '<article class="bg-hist-item">' +
        '<div class="bg-hist-main">' +
          '<div class="bg-hist-top">' +
            '<strong class="bg-hist-inv">' + esc(bill.invoiceNo) + "</strong>" +
            '<strong class="bg-hist-amt">₹' + fmtNum(grandTotal) + "</strong>" +
          "</div>" +
          '<div class="bg-hist-sub">' +
            '<span class="bg-hist-cust">' + esc(bill.customerName || "Walk-in Customer") + "</span>" +
            '<span class="bg-hist-datetime">' + esc(bill.dateStr || "") + (bill.timeStr ? " · " + esc(bill.timeStr) : "") + "</span>" +
          "</div>" +
          '<div class="bg-hist-meta">' +
            '<div class="bg-hist-stat"><span class="bg-hist-lbl">Bill</span><strong class="bg-hist-val">₹' + fmtNum(billAmt) + "</strong></div>" +
            '<div class="bg-hist-stat"><span class="bg-hist-lbl">Paid</span><strong class="bg-hist-val is-paid">₹' + fmtNum(paid) + "</strong></div>" +
            '<div class="bg-hist-stat"><span class="bg-hist-lbl">Due</span><strong class="bg-hist-val ' + dueClass + '">₹' + fmtNum(remaining) + "</strong></div>" +
          "</div>" +
        "</div>" +
        '<div class="bg-hist-actions">' + actionsHtml + "</div>" +
      "</article>"
    );
  }

  function setHistorySidebar(open) {
    historySidebarOpen = Boolean(open);
    const drawer = document.getElementById("bg-history-drawer");
    const backdrop = document.getElementById("bg-drawer-backdrop");
    const toggle = document.getElementById("bg-history-toggle");
    if (drawer) {
      drawer.classList.toggle("is-open", historySidebarOpen);
      drawer.setAttribute("aria-hidden", String(!historySidebarOpen));
    }
    if (backdrop) backdrop.hidden = !historySidebarOpen;
    if (toggle) toggle.setAttribute("aria-expanded", String(historySidebarOpen));
  }

  function setActiveStep(step) {
    activeMobileStep = step || "customer";
    const layout = document.getElementById("bg-layout");
    if (layout) layout.dataset.activeStep = activeMobileStep;
    document.querySelectorAll(".bg-step-tab").forEach((btn) => {
      const isAct = btn.dataset.bgStep === activeMobileStep;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", String(isAct));
    });
    if (window.innerWidth >= 960) {
      const sec = document.getElementById("bg-sec-" + activeMobileStep);
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function renderHistory() {
    const listEl = document.getElementById("bg-history-list");
    const countEl = document.getElementById("bg-history-count");
    const navCountEl = document.getElementById("bg-history-nav-count");
    const b = bridge();
    if (!listEl || !b) return;
    const bills = b.getBills();
    if (countEl) countEl.textContent = String(bills.length);
    if (navCountEl) navCountEl.textContent = String(bills.length);

    if (!bills.length) {
      listEl.innerHTML = '<div class="bg-empty-items">No saved bills yet. Click <strong>Save Bill</strong> to store an invoice here.</div>';
      return;
    }

    listEl.innerHTML = bills.map((bill) => renderBillCardHtml(bill, false)).join("");
  }

  function isMobileDevice() {
    return /iphone|ipad|ipod|android|mobile/i.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    if (!words.length) return [""];
    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = current + " " + words[i];
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  }

  function renderInvoiceCanvas(bill) {
    const W = 800;
    const PAD = 48;
    const CONTENT_W = W - PAD * 2;
    const FONT = '"Courier New", Courier, monospace';

    const COL_BRAND = "#0B4DA2";
    const COL_BRAND_LINE = "rgba(11, 77, 162, 0.30)";
    const COL_HEAD_BG = "#EFF6FF";
    const COL_CARD_BG = "#F8FAFC";
    const COL_BORDER = "#CBD5E1";
    const COL_TEXT = "#0F172A";
    const COL_MUTED = "#334155";
    const COL_DIM = "#475569";
    const COL_GREEN = "#15803D";
    const COL_RED = "#DC2626";

    const measureCanvas = document.createElement("canvas");
    measureCanvas.width = W;
    measureCanvas.height = 100;
    const mctx = measureCanvas.getContext("2d");

    const drawRoundRect = (ctx, x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    const drawPass = (ctx, dryRun) => {
      let y = PAD + 10;

      if (!dryRun) {
        const H = ctx.canvas.height;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, W, H);

        // Top royal navy accent ribbon
        const topBar = ctx.createLinearGradient(0, 0, W, 0);
        topBar.addColorStop(0, "#0B3B8C");
        topBar.addColorStop(0.5, "#1D4ED8");
        topBar.addColorStop(1, "#0EA5E9");
        ctx.fillStyle = topBar;
        ctx.fillRect(0, 0, W, 8);

        // Clean crisp inner frame
        ctx.strokeStyle = COL_BORDER;
        ctx.lineWidth = 2;
        drawRoundRect(ctx, 18, 22, W - 36, H - 40, 18);
        ctx.stroke();
      }

      // Top-right phone
      ctx.font = "700 21px " + FONT;
      if (!dryRun) {
        ctx.fillStyle = COL_BRAND;
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillText("Phone: " + SHOP_INFO.phone, W - PAD, y);
      }
      y += 42;

      // Shop title with royal navy square emblem
      ctx.font = "800 34px " + FONT;
      const titleText = SHOP_INFO.name;
      const titleW = ctx.measureText(titleText).width;
      const sqSize = 24;
      const sqGap = 14;
      const totalTitleW = sqSize + sqGap + titleW;
      if (!dryRun) {
        const startX = (W - totalTitleW) / 2;
        const sqGrad = ctx.createLinearGradient(startX, y + 4, startX + sqSize, y + 4 + sqSize);
        sqGrad.addColorStop(0, "#0B4DA2");
        sqGrad.addColorStop(1, "#1D4ED8");
        ctx.fillStyle = sqGrad;
        drawRoundRect(ctx, startX, y + 5, sqSize, sqSize, 5);
        ctx.fill();

        ctx.fillStyle = COL_TEXT;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(titleText, startX + sqSize + sqGap, y);
      }
      y += 52;

      // Address lines
      ctx.font = "700 20px " + FONT;
      const addrLines = wrapCanvasText(ctx, SHOP_INFO.address, CONTENT_W - 24);
      addrLines.forEach((line) => {
        if (!dryRun) {
          ctx.fillStyle = COL_MUTED;
          ctx.textAlign = "center";
          ctx.fillText(line, W / 2, y);
        }
        y += 29;
      });
      y += 4;

      // Business name & GPS
      const gpsText = "Business Name: ■ " + SHOP_INFO.name + " GPS Coordinates: " + SHOP_INFO.gps;
      const gpsLines = wrapCanvasText(ctx, gpsText, CONTENT_W - 24);
      gpsLines.forEach((line) => {
        if (!dryRun) {
          ctx.fillStyle = COL_DIM;
          ctx.textAlign = "center";
          ctx.fillText(line, W / 2, y);
        }
        y += 28;
      });
      y += 4;

      // Email
      if (!dryRun) {
        ctx.fillStyle = COL_BRAND;
        ctx.textAlign = "center";
        ctx.fillText(SHOP_INFO.email, W / 2, y);
      }
      y += 44;

      // Meta + Customer crisp card
      const metaCardTop = y;
      y += 18;

      ctx.font = "700 21px " + FONT;
      if (!dryRun) {
        ctx.fillStyle = COL_BRAND;
        ctx.textAlign = "left";
        ctx.fillText("Bill No:", PAD + 16, y);
        ctx.textAlign = "right";
        ctx.fillText("Date: " + (bill.dateStr || ""), W - PAD - 16, y);
      }
      y += 29;
      ctx.font = "700 21px " + FONT;
      if (!dryRun) {
        ctx.fillStyle = COL_TEXT;
        ctx.textAlign = "left";
        ctx.fillText(bill.invoiceNo || "", PAD + 16, y);
        ctx.textAlign = "right";
        ctx.fillText(bill.timeStr || "", W - PAD - 16, y);
      }
      y += 38;

      const drawLabeled = (label, val) => {
        ctx.font = "700 22px " + FONT;
        const lw = ctx.measureText(label).width;
        if (!dryRun) {
          ctx.fillStyle = COL_BRAND;
          ctx.textAlign = "left";
          ctx.fillText(label, PAD + 16, y);
        }
        ctx.font = "700 22px " + FONT;
        const valLines = wrapCanvasText(ctx, val, CONTENT_W - lw - 44);
        valLines.forEach((line, i) => {
          if (!dryRun) {
            ctx.fillStyle = COL_TEXT;
            ctx.textAlign = "left";
            ctx.fillText(line, i === 0 ? PAD + 16 + lw + 8 : PAD + 16, y);
          }
          y += 30;
        });
      };
      drawLabeled("Customer:", bill.customerName || "Walk-in Customer");
      y += 4;
      drawLabeled("Customer Mobile:", bill.customerPhone || "—");
      y += 14;

      const metaCardH = y - metaCardTop;
      if (!dryRun) {
        ctx.save();
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = COL_CARD_BG;
        drawRoundRect(ctx, PAD, metaCardTop, CONTENT_W, metaCardH, 14);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = COL_BORDER;
        ctx.lineWidth = 1.5;
        drawRoundRect(ctx, PAD, metaCardTop, CONTENT_W, metaCardH, 14);
        ctx.stroke();
      }
      y += 26;

      // BILL heading with flanking rules
      ctx.font = "800 27px " + FONT;
      if (!dryRun) {
        ctx.strokeStyle = COL_BRAND_LINE;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(PAD, y + 13);
        ctx.lineTo(W / 2 - 58, y + 13);
        ctx.moveTo(W / 2 + 58, y + 13);
        ctx.lineTo(W - PAD, y + 13);
        ctx.stroke();

        ctx.fillStyle = COL_BRAND;
        ctx.textAlign = "center";
        ctx.fillText("BILL", W / 2, y);
      }
      y += 46;

      // Table column X coordinates
      const colItemX = PAD + 12;
      const colItemMaxW = 325;
      const colQtyX = PAD + 420;
      const colMrpX = PAD + 560;
      const colAmtX = W - PAD - 12;

      // Table header bar
      if (!dryRun) {
        ctx.fillStyle = COL_HEAD_BG;
        drawRoundRect(ctx, PAD, y - 8, CONTENT_W, 42, 10);
        ctx.fill();
      }
      ctx.font = "800 21px " + FONT;
      if (!dryRun) {
        ctx.fillStyle = COL_BRAND;
        ctx.textAlign = "left";
        ctx.fillText("Item", colItemX, y + 3);
        ctx.textAlign = "center";
        ctx.fillText("Qty", colQtyX, y + 3);
        ctx.textAlign = "right";
        ctx.fillText("MRP", colMrpX, y + 3);
        ctx.fillText("Amount", colAmtX, y + 3);
      }
      y += 42;

      if (!dryRun) {
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = COL_BRAND;
        ctx.beginPath();
        ctx.moveTo(PAD, y);
        ctx.lineTo(W - PAD, y);
        ctx.stroke();
      }
      y += 18;

      // Table rows (all bold, crisp standard charcoal-black)
      const items = Array.isArray(bill.items) ? bill.items : [];
      if (!items.length) {
        ctx.font = "700 21px " + FONT;
        if (!dryRun) {
          ctx.fillStyle = COL_DIM;
          ctx.textAlign = "center";
          ctx.fillText("No items", W / 2, y);
        }
        y += 42;
      } else {
        items.forEach((item) => {
          const lineAmt = roundMoney((Number(item.price) || 0) * (Number(item.qty) || 1) - (Number(item.discount) || 0));
          ctx.font = "700 21px " + FONT;
          const nameLines = wrapCanvasText(ctx, item.name || "", colItemMaxW);
          const rowStartY = y;

          nameLines.forEach((line) => {
            if (!dryRun) {
              ctx.fillStyle = COL_TEXT;
              ctx.textAlign = "left";
              ctx.fillText(line, colItemX, y);
            }
            y += 29;
          });

          if (Number(item.discount) > 0) {
            ctx.font = "700 18px " + FONT;
            if (!dryRun) {
              ctx.fillStyle = COL_GREEN;
              ctx.textAlign = "left";
              ctx.fillText("Disc: -₹" + fmtNum(item.discount), colItemX, y);
            }
            y += 25;
          }

          ctx.font = "700 21px " + FONT;
          if (!dryRun) {
            ctx.fillStyle = COL_TEXT;
            ctx.textAlign = "center";
            ctx.fillText(String(item.qty || 1), colQtyX, rowStartY);
            ctx.textAlign = "right";
            ctx.fillText(fmtNum(item.price), colMrpX, rowStartY);
            ctx.fillText(fmtNum(lineAmt), colAmtX, rowStartY);
          }

          y += 10;
          if (!dryRun) {
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = "#E2E8F0";
            ctx.beginPath();
            ctx.moveTo(PAD, y);
            ctx.lineTo(W - PAD, y);
            ctx.stroke();
          }
          y += 16;
        });
      }

      y += 10;

      // Summary card
      const sumTop = y;
      y += 18;
      const drawSummaryLine = (label, value, weight, fontSize, italic, labelColor, valColor) => {
        ctx.font = (italic ? "italic " : "") + (weight || "700") + " " + (fontSize || 22) + "px " + FONT;
        if (!dryRun) {
          ctx.fillStyle = labelColor || COL_MUTED;
          ctx.textAlign = "left";
          ctx.fillText(label, PAD + 16, y);
          ctx.fillStyle = valColor || COL_TEXT;
          ctx.textAlign = "right";
          ctx.fillText(value, W - PAD - 16, y);
        }
        y += (fontSize || 22) + 14;
      };

      drawSummaryLine("Subtotal:", fmtNum(bill.subtotal), "700", 22, false, COL_MUTED, COL_TEXT);
      drawSummaryLine("Discount:", "(-) " + fmtNum(bill.discount), "700", 22, false, COL_MUTED, Number(bill.discount) > 0 ? COL_GREEN : COL_TEXT);
      drawSummaryLine("Previous Due:", fmtNum(bill.previousDue), "700", 22, false, Number(bill.previousDue) > 0 ? COL_RED : COL_MUTED, Number(bill.previousDue) > 0 ? COL_RED : COL_TEXT);

      y += 4;
      if (!dryRun) {
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = COL_BRAND;
        ctx.beginPath();
        ctx.moveTo(PAD + 14, y);
        ctx.lineTo(W - PAD - 14, y);
        ctx.stroke();
      }
      y += 18;

      drawSummaryLine("TOTAL AMOUNT:", fmtNum(bill.grandTotal), "800", 28, false, COL_BRAND, COL_BRAND);
      drawSummaryLine("Paid Amount (" + (bill.paymentMethod || "Cash") + "):", fmtNum(bill.paidAmount), "800", 22, false, COL_GREEN, COL_GREEN);
      const remLabel = bill.remainingDue < 0 ? "Advance Credit:" : "Remaining Due:";
      const remCol = bill.remainingDue > 0 ? COL_RED : COL_GREEN;
      drawSummaryLine(remLabel, fmtNum(Math.abs(bill.remainingDue)), "800", 24, false, remCol, remCol);

      if (Number(bill.discount) > 0) {
        y += 4;
        drawSummaryLine("Your Total Saved Amount:", fmtNum(bill.discount), "700", 20, true, COL_GREEN, COL_GREEN);
      }

      y += 8;
      const sumH = y - sumTop;
      if (!dryRun) {
        ctx.save();
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = COL_CARD_BG;
        drawRoundRect(ctx, PAD, sumTop, CONTENT_W, sumH, 14);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = COL_BORDER;
        ctx.lineWidth = 1.5;
        drawRoundRect(ctx, PAD, sumTop, CONTENT_W, sumH, 14);
        ctx.stroke();
      }

      // Footer
      y += 28;
      ctx.font = "800 22px " + FONT;
      if (!dryRun) {
        ctx.fillStyle = COL_TEXT;
        ctx.textAlign = "center";
        ctx.fillText("Thank You! Visit Again", W / 2, y);
      }
      y += 32;
      ctx.font = "700 19px " + FONT;
      if (!dryRun) {
        ctx.fillStyle = COL_DIM;
        ctx.textAlign = "center";
        ctx.fillText("This is a computer generated invoice", W / 2, y);
      }
      y += PAD + 14;

      return y;
    };

    const totalHeight = Math.ceil(drawPass(mctx, true));
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = totalHeight;
    const ctx = canvas.getContext("2d");
    drawPass(ctx, false);
    return canvas;
  }

  function canvasToBlob(canvas, mimeType, quality) {
    return new Promise((resolve, reject) => {
      if (canvas.toBlob) {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Could not generate image"));
        }, mimeType || "image/png", quality);
      } else {
        try {
          const dataUrl = canvas.toDataURL(mimeType || "image/png", quality);
          const bin = atob(dataUrl.split(",")[1]);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          resolve(new Blob([bytes], { type: mimeType || "image/png" }));
        } catch (err) {
          reject(err);
        }
      }
    });
  }

  function canvasToPdfBlob(canvas) {
    const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.94);
    const base64 = jpegDataUrl.split(",")[1];
    const bin = atob(base64);
    const imgBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) imgBytes[i] = bin.charCodeAt(i);

    const enc = new TextEncoder();
    const imgW = canvas.width;
    const imgH = canvas.height;
    // Receipt-proportioned PDF page (300pt wide ~ 105mm, scales cleanly to 80mm thermal or A4)
    const pageW = 300;
    const pageH = Math.round((pageW * imgH / imgW) * 100) / 100;

    const chunks = [];
    const offsets = [0];
    let byteLen = 0;

    const pushStr = (s) => {
      const b = enc.encode(s);
      chunks.push(b);
      byteLen += b.length;
    };
    const pushBytes = (b) => {
      chunks.push(b);
      byteLen += b.length;
    };

    pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

    offsets.push(byteLen);
    pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    offsets.push(byteLen);
    pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

    offsets.push(byteLen);
    pushStr(
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pageW + " " + pageH +
      "] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
    );

    offsets.push(byteLen);
    pushStr(
      "4 0 obj\n<< /Type /XObject /Subtype /Image /Width " + imgW + " /Height " + imgH +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + imgBytes.length + " >>\nstream\n"
    );
    pushBytes(imgBytes);
    pushStr("\nendstream\nendobj\n");

    const contentStream = "q\n" + pageW + " 0 0 " + pageH + " 0 0 cm\n/Im0 Do\nQ\n";
    offsets.push(byteLen);
    pushStr("5 0 obj\n<< /Length " + contentStream.length + " >>\nstream\n" + contentStream + "endstream\nendobj\n");

    const xrefStart = byteLen;
    pushStr("xref\n0 6\n0000000000 65535 f \n");
    for (let i = 1; i <= 5; i++) {
      pushStr(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
    }
    pushStr("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF");

    return new Blob(chunks, { type: "application/pdf" });
  }

  function downloadBlobFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function buildShareText(bill) {
    const itemLines = bill.items.map((it, i) =>
      (i + 1) + ". " + it.name + " × " + it.qty + " = ₹" + fmtNum(it.amount)
    ).join("\n");
    return (
      "*" + SHOP_INFO.name + "*\n" +
      "Invoice: " + bill.invoiceNo + "\n" +
      "Date: " + bill.dateStr + " " + bill.timeStr + "\n" +
      "Customer: " + bill.customerName + (bill.customerPhone ? " (" + bill.customerPhone + ")" : "") + "\n\n" +
      itemLines + "\n\n" +
      "Subtotal: ₹" + fmtNum(bill.subtotal) + "\n" +
      (bill.discount > 0 ? "Discount: −₹" + fmtNum(bill.discount) + "\n" : "") +
      (bill.previousDue > 0 ? "Previous Due: ₹" + fmtNum(bill.previousDue) + "\n" : "") +
      "*Total Amount: ₹" + fmtNum(bill.grandTotal) + "*\n" +
      "Paid (" + bill.paymentMethod + "): ₹" + fmtNum(bill.paidAmount) + "\n" +
      "*Remaining Due: ₹" + fmtNum(Math.max(0, bill.remainingDue)) + "*\n\n" +
      "Thank You! Visit Again"
    );
  }

  async function downloadPngInvoice(bill) {
    const b = bridge();
    try {
      const canvas = renderInvoiceCanvas(bill);
      const blob = await canvasToBlob(canvas, "image/png");
      downloadBlobFile(blob, bill.invoiceNo + ".png");
      if (b) b.notify("Invoice PNG downloaded.", "success");
    } catch (err) {
      if (b) b.notify("Could not generate PNG invoice.", "warning");
    }
  }

  async function downloadPdfInvoice(bill) {
    const b = bridge();
    try {
      const canvas = renderInvoiceCanvas(bill);
      const pdfBlob = canvasToPdfBlob(canvas);
      const filename = bill.invoiceNo + ".pdf";
      const pdfFile = typeof File !== "undefined" ? new File([pdfBlob], filename, { type: "application/pdf" }) : null;

      // On iPhone Safari / mobile PWA, native Share Sheet lets user Save to Files, AirPrint, or WhatsApp PDF
      if (isMobileDevice() && pdfFile && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        try {
          await navigator.share({
            files: [pdfFile],
            title: bill.invoiceNo + " - " + SHOP_INFO.name
          });
          return;
        } catch (err) {
          if (err && err.name === "AbortError") return;
        }
      }

      downloadBlobFile(pdfBlob, filename);
      if (b) b.notify("Invoice PDF downloaded.", "success");
    } catch (err) {
      if (b) b.notify("Could not generate PDF invoice.", "warning");
    }
  }

  function triggerSystemPrint(bill) {
    const printRoot = document.getElementById("bill-print-root");
    if (!printRoot) return;
    printRoot.innerHTML = renderInvoiceMarkup(bill);
    document.body.classList.add("printing-bill");
    const prevTitle = document.title;
    document.title = bill.invoiceNo + " - " + SHOP_INFO.name;

    const cleanup = () => {
      document.body.classList.remove("printing-bill");
      document.title = prevTitle;
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);

    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 80);
  }

  function openInvoiceExportModal(bill) {
    const b = bridge();
    if (!b || !bill) return;
    const canvas = renderInvoiceCanvas(bill);
    const pngDataUrl = canvas.toDataURL("image/png");

    b.openModal(
      "Invoice Ready · " + bill.invoiceNo,
      '<div class="bg-export-img-wrap">' +
        '<img class="bg-export-img" src="' + pngDataUrl + '" alt="Invoice ' + esc(bill.invoiceNo) + '">' +
        '<p class="bg-export-tip">Tip: On iPhone or Android, tap <strong>Share Invoice (PNG)</strong> to send on WhatsApp, save to Photos, or AirPrint.</p>' +
      "</div>" +
      '<div class="bg-modal-actions">' +
        '<button type="button" class="modal-primary" id="bg-exp-share-png">SHARE INVOICE IMAGE (PNG)</button>' +
        '<button type="button" class="modal-secondary" id="bg-exp-dl-png">DOWNLOAD IMAGE (PNG)</button>' +
        '<button type="button" class="modal-secondary" id="bg-exp-dl-pdf">DOWNLOAD / SHARE PDF</button>' +
        '<button type="button" class="modal-secondary" id="bg-exp-sys-print">SYSTEM PRINT</button>' +
      "</div>",
      true,
      (bill.customerName || "Walk-in Customer") + " · " + (bill.dateStr || "") + " " + (bill.timeStr || "")
    );

    const sBtn = document.getElementById("bg-exp-share-png");
    const pngBtn = document.getElementById("bg-exp-dl-png");
    const pdfBtn = document.getElementById("bg-exp-dl-pdf");
    const prtBtn = document.getElementById("bg-exp-sys-print");
    if (sBtn) sBtn.addEventListener("click", () => shareInvoice(bill));
    if (pngBtn) pngBtn.addEventListener("click", () => downloadPngInvoice(bill));
    if (pdfBtn) pdfBtn.addEventListener("click", () => downloadPdfInvoice(bill));
    if (prtBtn) prtBtn.addEventListener("click", () => { b.closeModal(); triggerSystemPrint(bill); });
  }

  function printOrPdfInvoice(bill, isPdf) {
    if (isPdf) {
      downloadPdfInvoice(bill);
      return;
    }
    if (isMobileDevice()) {
      openInvoiceExportModal(bill);
      return;
    }
    triggerSystemPrint(bill);
  }

  async function shareInvoice(bill) {
    const b = bridge();
    if (!bill.items.length) {
      if (b) b.notify("Add at least one product before sharing.", "warning");
      return;
    }
    const text = buildShareText(bill);

    // Best option for Android & iPhone: share crisp PNG invoice image file directly via native Share Sheet
    try {
      const canvas = renderInvoiceCanvas(bill);
      const pngBlob = await canvasToBlob(canvas, "image/png");
      const pngFile = typeof File !== "undefined" ? new File([pngBlob], bill.invoiceNo + ".png", { type: "image/png" }) : null;

      if (pngFile && navigator.canShare && navigator.canShare({ files: [pngFile] })) {
        await navigator.share({
          files: [pngFile],
          title: bill.invoiceNo + " - " + SHOP_INFO.name,
          text
        });
        return;
      }
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }

    if (navigator.share) {
      try {
        await navigator.share({ title: bill.invoiceNo + " - " + SHOP_INFO.name, text });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }

    // Desktop fallback: download PNG image + open WhatsApp share
    await downloadPngInvoice(bill);
    const waPhone = b && bill.customerPhone ? b.whatsappPhone(bill.customerPhone) : "";
    const waUrl = waPhone
      ? "https://wa.me/" + waPhone + "?text=" + encodeURIComponent(text)
      : "https://wa.me/?text=" + encodeURIComponent(text);
    window.open(waUrl, "_blank", "noopener,noreferrer");
  }

  function addProductToDraft(product) {
    const existing = draft.items.find((it) => it.id === product.id && it.name === product.name);
    if (existing) {
      existing.qty += 1;
    } else {
      draft.items.push({
        id: product.id,
        name: product.name,
        variant: product.variant || "",
        price: roundMoney(product.price),
        qty: 1,
        discount: 0
      });
    }
    draft.savedBillId = null;
    renderItemsTable();
    renderCalculationsAndPreview();
  }

  function addCustomItem(initialName) {
    draft.items.push({
      id: "custom_" + Date.now().toString(36),
      name: (initialName || "").trim() || "Custom Item",
      variant: "",
      price: 0,
      qty: 1,
      discount: 0
    });
    draft.savedBillId = null;
    renderItemsTable();
    renderCalculationsAndPreview();
  }

  function resetForNewBill() {
    draft = createFreshDraft();
    const custSearch = document.getElementById("bg-customer-search");
    const prodSearch = document.getElementById("bg-product-search");
    const extraDisc = document.getElementById("bg-extra-discount");
    const payInput = document.getElementById("bg-payment-received");
    const payMethod = document.getElementById("bg-payment-method");
    if (custSearch) custSearch.value = "";
    if (prodSearch) prodSearch.value = "";
    if (extraDisc) extraDisc.value = "";
    if (payInput) payInput.value = "";
    if (payMethod) payMethod.value = "Cash";
    renderCustomerCard();
    renderItemsTable();
    renderCalculationsAndPreview();
  }

  function handleSaveBill() {
    const b = bridge();
    if (!b) return;
    if (!draft.items.length) {
      b.notify("Add at least one product to save the bill.", "warning");
      return;
    }
    const now = new Date();
    const parts = formatDateParts(now);
    draft.createdAt = now.toISOString();
    draft.dateStr = parts.dateStr;
    draft.timeStr = parts.timeStr;

    // Ensure unique customer-based invoice number right before saving
    const existingSet = new Set(b.getBills().map((x) => String(x.invoiceNo || "").toUpperCase()));
    if (!draft.invoiceNo || existingSet.has(String(draft.invoiceNo).toUpperCase())) {
      draft.invoiceNo = generateInvoiceNumber(draft.customerName, now);
    }

    const billRecord = buildBillSnapshot();
    draft.savedBillId = billRecord.id;

    b.saveBillAndUpdateDue(billRecord);

    // Prepare next invoice number while keeping customer updated due visible
    draft.invoiceNo = generateInvoiceNumber(draft.customerName, new Date());
    draft.items = [];
    draft.extraDiscount = 0;
    draft.paidAmount = 0;
    draft.savedBillId = null;
    if (draft.customerId) {
      draft.previousDue = getSelectedCustomerDue(draft.customerId);
    }
    const extraDisc = document.getElementById("bg-extra-discount");
    const payInput = document.getElementById("bg-payment-received");
    if (extraDisc) extraDisc.value = "";
    if (payInput) payInput.value = "";

    renderCustomerCard();
    renderItemsTable();
    renderCalculationsAndPreview();
    renderHistory();
  }

  function openBillViewModal(bill) {
    openInvoiceExportModal(bill);
  }

  function openDeleteBillModal(bill) {
    const b = bridge();
    if (!b || !bill) return;
    b.openModal(
      "Delete Invoice?",
      '<div class="bg-del-modal">' +
        '<div class="bg-del-warn-icon" aria-hidden="true">⚠</div>' +
        '<div class="bg-del-inv-box">' +
          '<span class="bg-del-inv-label">Invoice</span>' +
          '<strong class="bg-del-inv-code">' + esc(bill.invoiceNo) + "</strong>" +
          '<small class="bg-del-inv-cust">' + esc(bill.customerName || "Walk-in Customer") + " · ₹" + fmtNum(bill.grandTotal) + "</small>" +
        "</div>" +
        '<p class="bg-del-warn-text">This action cannot be undone. Customer account transactions will remain unchanged.</p>' +
        '<div class="bg-del-actions">' +
          '<button type="button" class="bg-del-cancel-btn" id="bg-del-cancel">Cancel</button>' +
          '<button type="button" class="bg-del-confirm-btn" id="bg-del-confirm">Delete Invoice</button>' +
        "</div>" +
      "</div>",
      true
    );
    const cancelBtn = document.getElementById("bg-del-cancel");
    const confirmBtn = document.getElementById("bg-del-confirm");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => b.closeModal());
      setTimeout(() => cancelBtn.focus(), 50);
    }
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => {
        b.deleteBillById(bill.id);
        b.closeModal();
        renderHistory();
      });
    }
  }

  function bindEvents(root) {
    const custSearch = root.querySelector("#bg-customer-search");
    const custDropdown = root.querySelector("#bg-customer-dropdown");
    const custClear = root.querySelector("#bg-customer-clear");
    const prodSearch = root.querySelector("#bg-product-search");
    const prodDropdown = root.querySelector("#bg-product-dropdown");
    const extraDisc = root.querySelector("#bg-extra-discount");
    const payInput = root.querySelector("#bg-payment-received");
    const payMethod = root.querySelector("#bg-payment-method");

    custSearch.addEventListener("focus", () => renderCustomerDropdown(custSearch.value));
    custSearch.addEventListener("input", () => renderCustomerDropdown(custSearch.value));

    custClear.addEventListener("click", () => {
      draft.customerId = "";
      draft.customerName = "";
      draft.customerPhone = "";
      draft.customerAddress = "";
      draft.previousDue = 0;
      draft.invoiceNo = generateInvoiceNumber("");
      custSearch.value = "";
      custDropdown.hidden = true;
      renderCustomerCard();
      renderCalculationsAndPreview();
    });

    prodSearch.addEventListener("focus", () => {
      loadShopProducts(false);
      renderProductDropdown(prodSearch.value);
    });
    prodSearch.addEventListener("input", () => renderProductDropdown(prodSearch.value));

    extraDisc.addEventListener("input", () => {
      draft.extraDiscount = Math.max(0, roundMoney(extraDisc.value));
      renderCalculationsAndPreview();
    });

    payInput.addEventListener("input", () => {
      draft.paidAmount = Math.max(0, roundMoney(payInput.value));
      renderCalculationsAndPreview();
    });

    payMethod.addEventListener("change", () => {
      draft.paymentMethod = payMethod.value;
      renderCalculationsAndPreview();
    });

    root.addEventListener("input", (event) => {
      const t = event.target;
      if (t.id === "bg-walkin-name") {
        draft.customerName = t.value;
        updateDraftInvoicePrefix(draft.customerName);
        renderCalculationsAndPreview();
        return;
      }
      if (t.id === "bg-walkin-phone") {
        draft.customerPhone = t.value;
        renderCalculationsAndPreview();
        return;
      }
      const field = t.dataset && t.dataset.bgField;
      if (!field) return;
      const idx = Number(t.dataset.idx);
      const item = draft.items[idx];
      if (!item) return;

      if (field === "name") item.name = t.value;
      else if (field === "price") item.price = Math.max(0, roundMoney(t.value));
      else if (field === "qty") item.qty = Math.max(1, Math.floor(Number(t.value) || 1));
      else if (field === "discount") item.discount = Math.max(0, roundMoney(t.value));

      const amt = roundMoney(Math.max(0, roundMoney(item.price) * item.qty - roundMoney(item.discount)));
      const amtCell = root.querySelector('[data-bg-row-amt="' + idx + '"]');
      if (amtCell) amtCell.textContent = "₹" + fmtNum(amt);
      renderCalculationsAndPreview();
    });

    root.addEventListener("click", (event) => {
      const target = event.target;

      const stepBtn = target.closest("[data-bg-step]");
      if (stepBtn) {
        setActiveStep(stepBtn.dataset.bgStep);
        return;
      }

      if (target.closest("#bg-history-toggle")) {
        setHistorySidebar(!historySidebarOpen);
        return;
      }

      if (target.closest("#bg-drawer-close") || target.id === "bg-drawer-backdrop") {
        setHistorySidebar(false);
        return;
      }

      const pickCust = target.closest("[data-bg-pick-customer]");
      if (pickCust) {
        const b = bridge();
        const party = b ? b.getPartyById(pickCust.dataset.bgPickCustomer) : null;
        if (party) {
          draft.customerId = party.id;
          draft.customerName = party.name;
          draft.customerPhone = party.phone || "";
          draft.customerAddress = party.address || party.village || "";
          draft.previousDue = getSelectedCustomerDue(party.id);
          draft.invoiceNo = generateInvoiceNumber(party.name);
          custSearch.value = party.name;
          custDropdown.hidden = true;
          renderCustomerCard();
          renderCalculationsAndPreview();
        }
        return;
      }

      const pickProd = target.closest("[data-bg-pick-product]");
      if (pickProd) {
        const prod = products.find((p) => p.id === pickProd.dataset.bgPickProduct);
        if (prod) {
          addProductToDraft(prod);
          prodSearch.value = "";
          prodDropdown.hidden = true;
        }
        return;
      }

      if (target.id === "bg-dd-add-custom" || target.id === "bg-add-custom-item") {
        addCustomItem(prodSearch.value);
        prodSearch.value = "";
        prodDropdown.hidden = true;
        return;
      }

      if (target.id === "bg-refresh-products") {
        loadShopProducts(true);
        return;
      }

      if (target.id === "bg-new-bill-btn") {
        resetForNewBill();
        if (bridge()) bridge().notify("Started a fresh bill.");
        return;
      }

      const decBtn = target.closest("[data-bg-qty-dec]");
      if (decBtn) {
        const idx = Number(decBtn.dataset.bgQtyDec);
        if (draft.items[idx] && draft.items[idx].qty > 1) {
          draft.items[idx].qty -= 1;
          renderItemsTable();
          renderCalculationsAndPreview();
        }
        return;
      }

      const incBtn = target.closest("[data-bg-qty-inc]");
      if (incBtn) {
        const idx = Number(incBtn.dataset.bgQtyInc);
        if (draft.items[idx]) {
          draft.items[idx].qty += 1;
          renderItemsTable();
          renderCalculationsAndPreview();
        }
        return;
      }

      const delBtn = target.closest("[data-bg-del-row]");
      if (delBtn) {
        const idx = Number(delBtn.dataset.bgDelRow);
        draft.items.splice(idx, 1);
        renderItemsTable();
        renderCalculationsAndPreview();
        return;
      }

      const qpBtn = target.closest("[data-bg-quickpay]");
      if (qpBtn) {
        const totals = computeTotals();
        const mode = qpBtn.dataset.bgQuickpay;
        if (mode === "full") draft.paidAmount = totals.grandTotal;
        else if (mode === "bill") draft.paidAmount = totals.billTotal;
        else draft.paidAmount = 0;
        payInput.value = draft.paidAmount > 0 ? String(draft.paidAmount) : "";
        renderCalculationsAndPreview();
        return;
      }

      const actBtn = target.closest("[data-bg-action]");
      if (actBtn) {
        const action = actBtn.dataset.bgAction;
        if (action === "generate") {
          if (!draft.items.length) {
            if (bridge()) bridge().notify("Add at least one product to generate the bill.", "warning");
            return;
          }
          const now = new Date();
          const parts = formatDateParts(now);
          draft.createdAt = now.toISOString();
          draft.dateStr = parts.dateStr;
          draft.timeStr = parts.timeStr;
          renderCalculationsAndPreview();
          const previewSec = document.getElementById("bg-preview-section");
          if (previewSec) previewSec.scrollIntoView({ behavior: "smooth", block: "start" });
          if (bridge()) bridge().notify("Bill " + draft.invoiceNo + " ready!", "success");
        } else if (action === "save") {
          handleSaveBill();
        } else if (action === "print") {
          if (!draft.items.length) {
            if (bridge()) bridge().notify("Add at least one product before printing.", "warning");
            return;
          }
          printOrPdfInvoice(buildBillSnapshot(), false);
        } else if (action === "pdf") {
          if (!draft.items.length) {
            if (bridge()) bridge().notify("Add at least one product before downloading PDF.", "warning");
            return;
          }
          printOrPdfInvoice(buildBillSnapshot(), true);
        } else if (action === "share") {
          shareInvoice(buildBillSnapshot());
        }
        return;
      }

      const viewBtn = target.closest("[data-bg-hist-view]");
      if (viewBtn) {
        const bill = bridge() ? bridge().getBills().find((x) => x.id === viewBtn.dataset.bgHistView) : null;
        if (bill) openBillViewModal(bill);
        return;
      }

      const hPrintBtn = target.closest("[data-bg-hist-print]");
      if (hPrintBtn) {
        const bill = bridge() ? bridge().getBills().find((x) => x.id === hPrintBtn.dataset.bgHistPrint) : null;
        if (bill) printOrPdfInvoice(bill, false);
        return;
      }

      const hPdfBtn = target.closest("[data-bg-hist-pdf]");
      if (hPdfBtn) {
        const bill = bridge() ? bridge().getBills().find((x) => x.id === hPdfBtn.dataset.bgHistPdf) : null;
        if (bill) printOrPdfInvoice(bill, true);
        return;
      }

      const hDelBtn = target.closest("[data-bg-hist-del]");
      if (hDelBtn) {
        const billId = hDelBtn.dataset.bgHistDel;
        const bill = bridge() ? bridge().getBills().find((x) => x.id === billId) : null;
        if (bill) openDeleteBillModal(bill);
      }
    });

    document.addEventListener("click", (event) => {
      const cCombo = document.getElementById("bg-customer-combo");
      const pCombo = document.getElementById("bg-product-combo");
      if (cCombo && !cCombo.contains(event.target) && custDropdown) custDropdown.hidden = true;
      if (pCombo && !pCombo.contains(event.target) && prodDropdown) prodDropdown.hidden = true;
    });
  }

  function onRender() {
    if (!mounted) {
      renderShell();
      loadShopProducts(false);
    }
    if (draft.customerId) {
      draft.previousDue = getSelectedCustomerDue(draft.customerId);
    }
    renderCustomerCard();
    renderItemsTable();
    renderCalculationsAndPreview();
    renderHistory();
  }

  function findBillById(billId) {
    const b = bridge();
    if (!b || !billId) return null;
    return b.getBills().find((x) => x.id === billId) || null;
  }

  window.MHBillGenerator = {
    onRender,
    renderBillCardHtml: (bill) => renderBillCardHtml(bill, true),
    viewBillById: (id) => { const bill = findBillById(id); if (bill) openBillViewModal(bill); },
    printBillById: (id) => { const bill = findBillById(id); if (bill) printOrPdfInvoice(bill, false); },
    pdfBillById: (id) => { const bill = findBillById(id); if (bill) printOrPdfInvoice(bill, true); },
    deleteBillPromptById: (id) => { const bill = findBillById(id); if (bill) openDeleteBillModal(bill); }
  };
})();
