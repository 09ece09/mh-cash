(function () {
  "use strict";

  const REPO_OWNER = "09ece09";
  const REPO_NAME = "mh-login";
  const DATA_FILE_PATH = "customer-data.json";
  const API_BASE = "https://api.github.com";

  const STORAGE_KEY = "mh_cash_cache_v1";
  const LEGACY_STORAGE_KEY = "smart_khata_pro_cache_v1";
  const SESSION_KEY = "mh_cash_session";
  const THEME_KEY = "mh_cash_theme";

  const VILLAGES = [
    "Belsanda", "Brahmanigram", "Buzrug Debagram", "Chak Sihara", "Dakshin Debagram",
    "Dhamua", "Dhumar Pahar", "Dohali Dangapara", "Ganeshbati Chak", "Jogpur",
    "Jotkamal", "Megha", "Rasbeluria", "Ratanpur", "Seora", "Telangal", "Other"
  ];

  let state = {
    businessName: "mh-cash",
    activeTab: "customers",
    parties: [],
    bills: [],
    customVillages: [],
    ledgers: [],
    activeLedgerId: ""
  };

  let session = {
    username: "",
    token: "",
    remember: true
  };

  let fileSha = null;
  let syncInFlight = null;
  let syncQueued = false;
  let queuedToast = "";
  let isListLoading = false;

  let activePartyId = null;
  let sortMode = "recent";
  let txSortOrder = "desc";
  let reportRange = "all";
  let reportTypeFilter = "all";
  let reportPartyId = null;
  let toastTimer = null;
  let pulseTimer = null;
  let pendingTransactionDeleteId = null;
  let pendingImportData = null;
  let skipVillageFocusOpen = false;
  let deferredInstallPrompt = null;

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  const elements = {
    authScreen: $("#auth-screen"),
    authForm: $("#auth-form"),
    authUsername: $("#auth-username"),
    authToken: $("#auth-token"),
    authRemember: $("#auth-remember"),
    authEyeBtn: $("#auth-eye-btn"),
    authSubmit: $("#auth-submit"),
    authError: $("#auth-error"),
    authInstallBtn: $("#auth-install-btn"),
    loadingScreen: $("#loading-screen"),
    loadingMessage: $("#loading-message"),
    app: $("#app"),
    businessName: $("#business-name"),
    syncPill: $("#sync-pill"),
    syncLabel: $("#sync-label"),
    sessionUserChip: $("#session-user-chip"),
    summary: $("#summary-card"),
    home: $("#home-screen"),
    billScreen: $("#bill-screen"),
    detail: $("#detail-screen"),
    listSkeleton: $("#list-skeleton"),
    list: $("#party-list"),
    search: $("#party-search"),
    sortLabel: $("#sort-label"),
    fab: $("#add-party-button"),
    nav: $("#bottom-nav"),
    modal: $("#modal-root"),
    successPulse: $("#success-pulse"),
    toast: $("#toast"),
    importFile: $("#import-file")
  };

  const icons = {
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 6h13M8 3v17"/>',
    phone: '<path d="M7 3h3l1.2 4-2 1.5a15 15 0 0 0 6.3 6.3l1.5-2 4 1.2v3c0 1.1-.9 2-2 2C10 19 5 14 5 5c0-1.1.9-2 2-2z"/>',
    dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    report: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6M9 16h6"/>',
    message: '<path d="M4 5h16v12H9l-5 4z"/><path d="M8 10h8M8 13h5"/>',
    sort: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/><text x="12" y="18" text-anchor="middle" font-size="8" fill="currentColor" stroke="none">₹</text>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="m2 2 20 20"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.8-5.2"/>',
    arrowUpRight: '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
    arrowDownLeft: '<path d="M17 7 7 17"/><path d="M16 17H7V8"/>',
    mapPin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    whatsapp: '<path d="M20 11.5a8.5 8.5 0 0 1-12.3 7.6L3 20.5l1.4-4.5A8.5 8.5 0 1 1 20 11.5Z"/><path d="M9.6 9.1c.2-.4.4-.4.6-.4h.5c.2 0 .4.1.5.4l.6 1.5c.1.2.1.4 0 .5l-.4.5c-.1.1-.1.3 0 .4.4.7 1 1.3 1.7 1.7.1.1.3.1.4 0l.5-.4c.2-.1.4-.1.5 0l1.5.7c.2.1.3.3.3.5-.1.6-.6 1.2-1.2 1.3-.7.1-2-.1-3.6-1.2-1.6-1.1-2.6-2.7-2.8-3.7-.2-.7.1-1.4.4-1.8Z"/>'
  };

  function svgIcon(name, size) {
    return '<svg aria-hidden="true" width="' + (size || 18) + '" height="' + (size || 18) +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
      (icons[name] || "") + "</svg>";
  }

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function roundMoney(value) { return Math.round((Number(value) || 0) * 100) / 100; }
  function makeId(prefix) {
    return (prefix || "cust") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }
  function money(value) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2
    }).format(Math.abs(Number(value) || 0));
  }
  function balanceOf(party) {
    return (party.transactions || []).reduce((sum, tx) => sum + (tx.type === "GOT" ? tx.amount : -tx.amount), 0);
  }
  function balanceLabel(balance, short) {
    if (balance < 0) return short ? "Customer Due" : "CUSTOMER DUE";
    if (balance > 0) return short ? "Received" : "PAYMENT RECEIVED";
    return short ? "Settled" : "PAYMENT RECEIVED";
  }
  function balanceColor(balance) {
    return balance < 0 ? "text-red" : "text-green";
  }
  function timelineDateTime(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "Date unavailable";
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const targetStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const dayDiff = Math.round((todayStart - targetStart) / 86400000);
    const timePart = date.toLocaleString("en-IN", {
      hour: "2-digit", minute: "2-digit", hour12: true
    }).replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());
    if (dayDiff === 0) return "Today • " + timePart;
    if (dayDiff === 1) return "Yesterday • " + timePart;
    const datePart = date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" });
    return datePart + " • " + timePart;
  }
  function isValidIndianMobile(value) {
    return /^[6-9]\d{9}$/.test(String(value || ""));
  }
  function activeType() { return state.activeTab === "suppliers" ? "supplier" : "customer"; }
  function initials(name) {
    const words = String(name).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "?";
    return (words.length === 1 ? words[0].slice(0, 1) : words[0][0] + words[words.length - 1][0]).toUpperCase();
  }
  function isSafePhoto(value) {
    if (typeof value !== "string") return false;
    const s = value.trim();
    return s.startsWith("data:image/") || /^https?:\/\//i.test(s);
  }
  function avatarMarkup(party, extraClass) {
    const cls = "avatar" + (extraClass ? " " + extraClass : "") + (party && isSafePhoto(party.photo) ? " has-photo" : "");
    if (party && isSafePhoto(party.photo)) {
      return '<span class="' + cls + '"><img class="avatar-img" src="' + esc(party.photo) + '" alt="' + esc(party.name || "") + '" loading="lazy"></span>';
    }
    return '<span class="' + cls + '">' + esc(initials(party ? party.name : "")) + "</span>";
  }
  function compressAvatarImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith("image/")) {
        reject(new Error("Please choose a valid image file."));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read image."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Could not load image."));
        img.onload = () => {
          const size = 160;
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          const minDim = Math.min(img.width, img.height);
          const sx = Math.floor((img.width - minDim) / 2);
          const sy = Math.floor((img.height - minDim) / 2);
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          resolve(canvas.toDataURL("image/jpeg", 0.78));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function relativeTime(value) {
    const time = new Date(value).getTime();
    if (!Number.isFinite(time)) return "No activity yet";
    const minutes = Math.max(0, Math.floor((Date.now() - time) / 60000));
    if (minutes < 1) return "Just now";
    if (minutes < 60) return minutes + (minutes === 1 ? " min ago" : " mins ago");
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + (hours === 1 ? " hr ago" : " hrs ago");
    const days = Math.floor(hours / 24);
    if (days < 30) return days + (days === 1 ? " day ago" : " days ago");
    return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });
  }
  function dateTime(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "Date unavailable";
    return date.toLocaleString("en-IN", {
      day: "2-digit", month: "short", year: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: true
    }).replace(",", " •").replace(/\b(am|pm)\b/i, (meridiem) => meridiem.toUpperCase());
  }
  function localDateTimeValue(value) {
    const date = value ? new Date(value) : new Date();
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
  }
  function phoneDigits(phone) { return String(phone || "").replace(/[^\d+]/g, ""); }
  function whatsappPhone(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.length === 10) return "91" + digits;
    if (digits.length === 11 && digits.startsWith("0")) return "91" + digits.slice(1);
    return digits;
  }

  /* ===================== THEME MANAGEMENT ===================== */
  function applyTheme(dark) {
    document.body.classList.toggle("dark", Boolean(dark));
    const icon = svgIcon(dark ? "sun" : "moon", 19);
    $$(".theme-toggle-btn, #theme-toggle").forEach((btn) => {
      btn.innerHTML = icon;
      btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    });
    const themeMeta = $('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", dark ? "#07142b" : "#0b3b8c");
  }

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (error) { saved = null; }
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(saved ? saved === "dark" : prefersDark);
  }

  function toggleTheme() {
    const nextDark = !document.body.classList.contains("dark");
    applyTheme(nextDark);
    try { localStorage.setItem(THEME_KEY, nextDark ? "dark" : "light"); } catch (error) {}
  }

  /* ===================== BASE64 UTF-8 HELPERS ===================== */
  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToUtf8(base64) {
    const binary = atob(base64.replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /* ===================== DATA NORMALIZATION & SCHEMA ===================== */
  function normalizeParty(raw) {
    if (!raw || typeof raw.name !== "string") return null;
    const now = new Date().toISOString();
    const createdAt = raw.createdAt || raw.updatedAt || now;
    const updatedAt = raw.updatedAt || createdAt;
    const address = String(raw.address != null ? raw.address : (raw.village || "")).trim();
    const notes = String(raw.notes != null ? raw.notes : (raw.note || "")).trim();

    let transactions = [];
    if (Array.isArray(raw.transactions) && raw.transactions.length) {
      transactions = raw.transactions.reduce((list, tx) => {
        const amount = Number(tx && tx.amount);
        if (tx && Number.isFinite(amount) && amount > 0 && (tx.type === "GOT" || tx.type === "GAVE")) {
          list.push({
            id: String(tx.id || makeId("tx")),
            type: tx.type,
            amount: roundMoney(amount),
            note: typeof tx.note === "string" ? tx.note : "",
            timestamp: tx.timestamp || updatedAt
          });
        }
        return list;
      }, []);
    } else {
      const give = roundMoney(raw.youWillGive);
      const get = roundMoney(raw.youWillGet);
      if (give > 0) {
        transactions.push({ id: makeId("tx"), type: "GOT", amount: give, note: "Opening balance", timestamp: createdAt });
      }
      if (get > 0) {
        transactions.push({ id: makeId("tx"), type: "GAVE", amount: get, note: "Opening balance", timestamp: createdAt });
      }
    }

    return {
      id: String(raw.id || makeId("cust")),
      type: raw.type === "supplier" ? "supplier" : "customer",
      name: raw.name.trim() || "Unnamed",
      phone: typeof raw.phone === "string" ? raw.phone.trim() : "",
      photo: isSafePhoto(raw.photo) ? raw.photo.trim() : "",
      address,
      village: address,
      notes,
      createdAt,
      updatedAt,
      transactions
    };
  }

  function getAllVillages() {
    const map = new Map();
    const add = (v) => {
      const clean = String(v || "").trim();
      if (!clean || clean.toLowerCase() === "other") return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    VILLAGES.forEach(add);
    (Array.isArray(state.customVillages) ? state.customVillages : []).forEach(add);
    (Array.isArray(state.parties) ? state.parties : []).forEach((p) => add(p && (p.address || p.village)));
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }

  function addVillageToList(name, silent) {
    const clean = String(name || "").trim();
    if (!clean || clean.toLowerCase() === "other") return "";
    const existing = getAllVillages().find((v) => v.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    if (!Array.isArray(state.customVillages)) state.customVillages = [];
    state.customVillages.push(clean);
    persistLocal();
    if (!silent) {
      syncCustomerData('"' + clean + '" added to village list.');
    }
    return clean;
  }

  function normalizeState(data) {
    if (!data || typeof data !== "object") throw new Error("Invalid customer data");
    const rawList = Array.isArray(data.customers) ? data.customers
      : Array.isArray(data.parties) ? data.parties
      : Array.isArray(data) ? data : null;
    if (!rawList) throw new Error("Invalid customer data");
    const parties = rawList.map(normalizeParty).filter(Boolean);
    return {
      businessName: typeof data.businessName === "string" && data.businessName.trim()
        ? data.businessName.trim() : "mh-cash",
      activeTab: data.activeTab === "supplier" || data.activeTab === "suppliers" ? "suppliers"
        : data.activeTab === "bills" ? "bills" : "customers",
      parties,
      bills: Array.isArray(data.bills) ? data.bills : [],
      customVillages: Array.isArray(data.customVillages) ? data.customVillages : [],
      ledgers: Array.isArray(data.ledgers) ? data.ledgers : [],
      activeLedgerId: typeof data.activeLedgerId === "string" ? data.activeLedgerId : ""
    };
  }

  function buildRemotePayload() {
    return {
      customers: state.parties.map((party) => {
        const balance = balanceOf(party);
        return {
          id: party.id,
          name: party.name,
          phone: party.phone || "",
          photo: isSafePhoto(party.photo) ? party.photo : "",
          address: party.address || party.village || "",
          youWillGive: balance > 0 ? roundMoney(balance) : 0,
          youWillGet: balance < 0 ? roundMoney(Math.abs(balance)) : 0,
          notes: party.notes || "",
          createdAt: party.createdAt || party.updatedAt || new Date().toISOString(),
          updatedAt: party.updatedAt || new Date().toISOString(),
          type: party.type || "customer",
          transactions: Array.isArray(party.transactions) ? party.transactions : []
        };
      }),
      bills: Array.isArray(state.bills) ? state.bills : [],
      customVillages: Array.isArray(state.customVillages) ? state.customVillages : []
    };
  }

  function persistLocal() {
    try {
      syncActiveLedger();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {}
  }

  function syncActiveLedger() {
    if (!state.activeLedgerId || !Array.isArray(state.ledgers)) return;
    const current = state.ledgers.find((ledger) => ledger.id === state.activeLedgerId);
    if (current) {
      current.businessName = state.businessName;
      current.parties = clone(state.parties);
    }
  }

  /* ===================== API & AUTO-SYNC ENGINE ===================== */
  function apiHeaders(token) {
    return {
      Authorization: "Bearer " + (token || session.token),
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
  }

  function contentsUrl() {
    return API_BASE + "/repos/" + encodeURIComponent(REPO_OWNER) + "/" +
      encodeURIComponent(REPO_NAME) + "/contents/" + DATA_FILE_PATH;
  }

  function setSyncState(status, label) {
    if (!elements.syncPill || !elements.syncLabel) return;
    elements.syncPill.classList.remove("is-syncing", "is-error");
    if (status === "syncing") elements.syncPill.classList.add("is-syncing");
    if (status === "error") elements.syncPill.classList.add("is-error");
    elements.syncLabel.textContent = label;
  }

  async function verifyRepoAccess(token) {
    let response;
    try {
      response = await fetch(API_BASE + "/repos/" + encodeURIComponent(REPO_OWNER) + "/" + encodeURIComponent(REPO_NAME), {
        headers: apiHeaders(token),
        cache: "no-store"
      });
    } catch (error) {
      throw new Error("Unable to reach secure storage. Check your internet connection.");
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error("Invalid access token or permission denied.");
    }
    if (response.status === 404) {
      throw new Error("Private storage space could not be found or access is restricted.");
    }
    if (!response.ok) {
      throw new Error("Unable to verify account access right now. Please try again.");
    }
    const repo = await response.json();
    if (repo && repo.private !== true) {
      throw new Error("Storage repository must be private for customer protection.");
    }
    return repo;
  }

  async function fetchRemoteCustomers(token) {
    const response = await fetch(contentsUrl() + "?t=" + Date.now(), {
      headers: apiHeaders(token),
      cache: "no-store"
    });
    if (response.status === 404) {
      fileSha = null;
      return { exists: false, customers: [], bills: [], customVillages: [] };
    }
    if (!response.ok) {
      throw new Error("Could not load customer records. Please verify your token permissions.");
    }
    const data = await response.json();
    fileSha = data.sha || null;
    if (!data.content) return { exists: true, customers: [], bills: [], customVillages: [] };
    const decoded = base64ToUtf8(data.content);
    const parsed = JSON.parse(decoded);
    const normalized = normalizeState(parsed);
    return { exists: true, customers: normalized.parties, bills: normalized.bills || [], customVillages: normalized.customVillages || [] };
  }

  async function putRemoteCustomers(commitMessage) {
    const payloadJson = JSON.stringify(buildRemotePayload(), null, 2);
    const body = {
      message: commitMessage || ("Sync customer records " + new Date().toISOString()),
      content: utf8ToBase64(payloadJson)
    };
    if (fileSha) body.sha = fileSha;

    const response = await fetch(contentsUrl(), {
      method: "PUT",
      headers: Object.assign({}, apiHeaders(), { "Content-Type": "application/json" }),
      body: JSON.stringify(body)
    });

    if (response.status === 409 || response.status === 422) {
      const latest = await fetch(contentsUrl() + "?t=" + Date.now(), { headers: apiHeaders() });
      if (latest.ok) {
        const latestData = await latest.json();
        fileSha = latestData.sha || null;
        if (fileSha) body.sha = fileSha;
        else delete body.sha;
        const retry = await fetch(contentsUrl(), {
          method: "PUT",
          headers: Object.assign({}, apiHeaders(), { "Content-Type": "application/json" }),
          body: JSON.stringify(body)
        });
        if (!retry.ok) throw new Error("Sync conflict could not be resolved.");
        const retryResult = await retry.json();
        fileSha = (retryResult.content && retryResult.content.sha) || fileSha;
        return retryResult;
      }
    }

    if (!response.ok) {
      throw new Error("Could not upload updated customer records.");
    }
    const result = await response.json();
    fileSha = (result.content && result.content.sha) || fileSha;
    return result;
  }

  function syncCustomerData(toastMessage) {
    if (!session.token) return Promise.resolve();
    if (syncInFlight) {
      syncQueued = true;
      queuedToast = toastMessage || queuedToast;
      return syncInFlight;
    }

    setSyncState("syncing", "Syncing…");
    syncInFlight = putRemoteCustomers("Auto-sync customer-data.json")
      .then(() => {
        setSyncState("ok", "Synced");
        notify(toastMessage || "Customer data synced.", "success");
      })
      .catch((error) => {
        console.error(error);
        setSyncState("error", "Sync failed");
        notify("Saved locally, but cloud sync failed.", "warning");
      })
      .finally(() => {
        syncInFlight = null;
        if (syncQueued) {
          const nextMsg = queuedToast;
          syncQueued = false;
          queuedToast = "";
          syncCustomerData(nextMsg);
        }
      });

    return syncInFlight;
  }

  function commitChange(toastMessage) {
    persistLocal();
    render();
    triggerSuccessPulse();
    syncCustomerData(toastMessage);
  }

  /* ===================== AUTHENTICATION FLOW ===================== */
  function saveSessionCredentials() {
    try {
      if (session.remember && session.username && session.token) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({
          username: session.username,
          token: session.token
        }));
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch (error) {}
  }

  function clearSessionCredentials() {
    session.username = "";
    session.token = "";
    fileSha = null;
    try { sessionStorage.removeItem(SESSION_KEY); } catch (error) {}
  }

  function setAuthError(message) {
    elements.authError.textContent = message || "";
    elements.authError.hidden = !message;
  }

  function showLoading(message) {
    elements.loadingMessage.textContent = message || "Verifying access and loading customer records…";
    elements.loadingScreen.hidden = false;
  }

  function hideLoading() {
    elements.loadingScreen.hidden = true;
  }

  async function completeLogin(username, token, remember) {
    session.username = username;
    session.token = token;
    session.remember = remember;

    isListLoading = true;
    showLoading("Checking secure storage access…");
    try {
      await verifyRepoAccess(token);
      showLoading("Loading customer records…");
      const remote = await fetchRemoteCustomers(token);
      state.parties = remote.customers;
      state.bills = Array.isArray(remote.bills) ? remote.bills : [];
      state.customVillages = Array.isArray(remote.customVillages) ? remote.customVillages : [];
      if (!remote.exists) {
        showLoading("Preparing customer data file…");
        await putRemoteCustomers("Initialize customer-data.json");
      }
      saveSessionCredentials();
      persistLocal();

      elements.authScreen.hidden = true;
      elements.app.hidden = false;
      isListLoading = false;
      render();
      triggerSuccessPulse();
      notify("Signed in as " + username + ".", "success");
    } catch (error) {
      isListLoading = false;
      clearSessionCredentials();
      throw error;
    } finally {
      hideLoading();
    }
  }

  function signOut() {
    clearSessionCredentials();
    state.parties = [];
    state.bills = [];
    activePartyId = null;
    closeModal();
    elements.app.hidden = true;
    elements.authScreen.hidden = false;
    elements.authToken.value = "";
    setAuthError("");
    notify("Signed out of session.");
  }

  /* ===================== UI FEEDBACK ===================== */
  function notify(message, variant) {
    elements.toast.textContent = message;
    elements.toast.classList.remove("warning", "success");
    if (variant === "warning" || variant === true) elements.toast.classList.add("warning");
    else if (variant === "success") elements.toast.classList.add("success");
    elements.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elements.toast.classList.remove("show"), 2800);
  }

  function triggerSuccessPulse() {
    if (!elements.successPulse) return;
    elements.successPulse.hidden = false;
    clearTimeout(pulseTimer);
    pulseTimer = setTimeout(() => {
      elements.successPulse.hidden = true;
    }, 680);
  }

  /* ===================== RENDERING ===================== */
  function render() {
    elements.businessName.textContent = state.businessName;
    elements.sessionUserChip.textContent = session.username ? ("Account: " + session.username) : "";

    const cashbookBtn = $('#home-header [data-action="cashbook"]');
    const signOutBtn = $('#home-header [data-action="sign-out"]');
    if (cashbookBtn) cashbookBtn.innerHTML = svgIcon("calendar", 20);
    if (signOutBtn) signOutBtn.innerHTML = svgIcon("logout", 19);
    const sortBtn = $('.tool-button[data-action="sort"]');
    if (sortBtn) sortBtn.innerHTML = svgIcon("sort", 19);

    $$(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === state.activeTab));
    elements.fab.textContent = "";
    elements.fab.append(document.createTextNode(" " + (activeType() === "customer" ? "Add Customer" : "Add Supplier")));
    elements.search.placeholder = "Search " + (activeType() === "customer" ? "customer" : "supplier") + " by name, phone, or address";

    const isDetail = Boolean(activePartyId);
    const isBills = !isDetail && state.activeTab === "bills";
    if (!isBills) {
      renderSummary();
      renderList();
    }
    if (activePartyId) renderDetail();

    elements.summary.hidden = isBills;
    elements.home.hidden = isDetail || isBills;
    if (elements.billScreen) elements.billScreen.hidden = !isBills;
    $("#home-header").hidden = isDetail;
    elements.fab.hidden = isDetail || isBills;
    elements.nav.hidden = isDetail;
    elements.detail.hidden = !isDetail;

    if (isBills && window.MHBillGenerator && typeof window.MHBillGenerator.onRender === "function") {
      window.MHBillGenerator.onRender();
    }
  }

  function renderSummary() {
    const type = activeType();
    const isCustomer = type === "customer";
    const pluralLabel = isCustomer ? "Customers" : "Suppliers";
    const singularLabel = isCustomer ? "customer" : "supplier";
    let due = 0;
    let count = 0;
    let dueCount = 0;
    let settledCount = 0;
    state.parties.forEach((party) => {
      if (party.type !== type) return;
      count += 1;
      const balance = balanceOf(party);
      if (balance < 0) {
        due += Math.abs(balance);
        dueCount += 1;
      } else {
        settledCount += 1;
      }
    });
    const isClear = due <= 0;
    const dueBadge = isClear ? "ALL CLEAR" : dueCount + " DUE";
    const dueSub = isClear
      ? (count ? "No pending dues" : "No accounts yet")
      : (dueCount === 1 ? "1 pending account" : dueCount + " pending accounts");
    const partySub = count
      ? (dueCount + " due • " + settledCount + " settled")
      : ("Add your first " + singularLabel);

    elements.summary.innerHTML =
      '<div class="summary-totals">' +
        '<div class="summary-total summary-total-due' + (isClear ? " is-clear" : "") + '">' +
          '<div class="summary-total-top">' +
            '<span class="summary-label">Total Pending Due</span>' +
            '<span class="summary-pill' + (isClear ? " is-clear" : " is-due") + '">' + dueBadge + '</span>' +
          '</div>' +
          '<strong class="summary-amount ' + (isClear ? "text-green" : "text-red") + '">' + money(due) + '</strong>' +
          '<span class="summary-sub">' + dueSub + '</span>' +
        '</div>' +
        '<div class="summary-total summary-total-parties">' +
          '<div class="summary-total-top">' +
            '<span class="summary-label">' + pluralLabel + '</span>' +
            '<span class="summary-pill is-blue">TOTAL</span>' +
          '</div>' +
          '<strong class="summary-amount text-blue">' + count + '</strong>' +
          '<span class="summary-sub">' + partySub + '</span>' +
        '</div>' +
      '</div><div class="summary-actions">' +
        '<button class="summary-action" type="button" data-action="report"><span class="action-glyph">' + svgIcon("report", 16) + '</span>VIEW REPORT</button>' +
        '<button class="summary-action" type="button" data-action="cashbook"><span class="action-glyph">' + svgIcon("book", 16) + '</span>OPEN CASHBOOK</button>' +
      '</div>';
  }

  function renderList() {
    elements.listSkeleton.hidden = !isListLoading;
    elements.list.hidden = isListLoading;
    if (isListLoading) return;

    const query = elements.search.value.trim().toLowerCase();
    let parties = state.parties.filter((party) => party.type === activeType() &&
      (party.name.toLowerCase().includes(query) ||
        (party.phone || "").toLowerCase().includes(query) ||
        (party.address || party.village || "").toLowerCase().includes(query) ||
        (party.notes || "").toLowerCase().includes(query)));

    if (sortMode === "amount") parties.sort((a, b) => Math.abs(balanceOf(b)) - Math.abs(balanceOf(a)));
    else if (sortMode === "name") parties.sort((a, b) => a.name.localeCompare(b.name));
    else parties.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    elements.sortLabel.textContent = "Sorted by " + ({ recent: "Recent", amount: "Highest Balance", name: "Name A–Z" }[sortMode]);

    if (!parties.length) {
      const entityLabel = activeType() === "customer" ? "customers" : "suppliers";
      elements.list.innerHTML =
        '<div class="empty-state">' +
          '<svg class="empty-illustration" viewBox="0 0 96 96" fill="none" aria-hidden="true">' +
            '<circle cx="48" cy="48" r="42" fill="currentColor" opacity="0.1"/>' +
            '<rect x="26" y="24" width="44" height="50" rx="10" stroke="currentColor" stroke-width="2.5"/>' +
            '<path d="M36 38h24M36 48h18M36 58h12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>' +
            '<circle cx="64" cy="64" r="13" fill="currentColor"/>' +
            '<path d="M64 59v10M59 64h10" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>' +
          '</svg>' +
          '<strong>' + (query ? "No matching " + entityLabel + " found" : "No " + entityLabel + " yet") + '</strong>' +
          '<p>' + (query ? "Try searching with a different name, phone number, or address." : "Add your first " + activeType() + " to track dues, payments, and history.") + '</p>' +
          (query ? "" : '<button class="empty-cta" type="button" data-action="add-party">+ Add ' + (activeType() === "customer" ? "Customer" : "Supplier") + '</button>') +
        '</div>';
      return;
    }

    elements.list.innerHTML = parties.map((party, index) => {
      const balance = balanceOf(party);
      const isDue = balance < 0;
      const isPaid = balance > 0;
      const statusText = isDue ? "Customer Due" : (isPaid ? "Received" : "Settled");
      const badgeText = isDue ? "DUE" : (isPaid ? "PAID" : "CLEAR");
      const badgeClass = isDue ? "badge-due" : (isPaid ? "badge-paid" : "badge-clear");
      const amountClass = isDue ? "text-red" : (isPaid ? "text-green" : "text-neutral");
      const cardTone = isDue ? "tone-due" : (isPaid ? "tone-paid" : "");
      const addr = party.address || party.village || "";
      return '<article class="party-row ' + cardTone + '" data-action="open-party" data-id="' + esc(party.id) + '" tabindex="0" role="button" aria-label="Open ' + esc(party.name) + '">' +
        avatarMarkup(party, index % 2 ? "alt" : "") +
        '<span class="party-main"><span class="party-name">' + esc(party.name) + '</span><span class="party-time">' +
          (addr ? esc(addr) + " · " : "") + esc(relativeTime(party.updatedAt)) + '</span></span>' +
        '<span class="party-balance"><strong class="' + amountClass + '">' + money(balance) + '</strong>' +
          '<span class="party-status-row"><small class="party-status-label">' + statusText + '</small><span class="party-status-badge ' + badgeClass + '">' + badgeText + '</span></span></span>' +
      "</article>";
    }).join("");
  }

  function getParty() { return state.parties.find((party) => party.id === activePartyId); }

  function renderDetail() {
    const party = getParty();
    if (!party) { activePartyId = null; return; }
    const balance = balanceOf(party);
    const isDue = balance < 0;
    const isPaid = balance > 0;
    const indexed = (party.transactions || []).map((tx, idx) => ({
      tx,
      idx,
      time: new Date(tx.timestamp).getTime() || 0
    }));
    const chronological = indexed.slice().sort((a, b) => (a.time - b.time) || (a.idx - b.idx));

    let running = 0;
    const runningBalances = new Map();
    chronological.forEach(({ tx }) => {
      running += tx.type === "GOT" ? tx.amount : -tx.amount;
      runningBalances.set(tx.id, running);
    });

    const normName = String(party.name || "").trim().toLowerCase();
    const matchedBills = (Array.isArray(state.bills) ? state.bills : []).filter((bill) => {
      if (!bill) return false;
      if (bill.customerId && bill.customerId === party.id) return true;
      const bName = String(bill.customerName || "").trim().toLowerCase();
      return Boolean(normName) && bName === normName;
    });

    const unifiedChronological = chronological.map((entry, idx) => ({
      kind: "tx",
      time: entry.time,
      tie: idx,
      tx: entry.tx
    })).concat(
      (window.MHBillGenerator && typeof window.MHBillGenerator.renderBillCardHtml === "function" ? matchedBills : []).map((bill, bIdx) => ({
        kind: "bill",
        time: new Date(bill.createdAt || 0).getTime() || 0,
        tie: 100000 + bIdx,
        bill
      }))
    );

    const unifiedOrdered = unifiedChronological.slice().sort((a, b) =>
      txSortOrder === "asc"
        ? ((a.time - b.time) || (a.tie - b.tie))
        : ((b.time - a.time) || (b.tie - a.tie))
    );

    const txTimeline = unifiedOrdered.length ? '<div class="timeline-list">' + unifiedOrdered.map((entry, idx) => {
      if (entry.kind === "bill") {
        return '<div class="timeline-item is-bill" style="--tx-delay:' + Math.min(idx, 8) * 35 + 'ms">' +
          '<div class="timeline-rail" aria-hidden="true"><span class="timeline-dot"></span><span class="timeline-line"></span></div>' +
          '<div class="timeline-bill-wrap">' + window.MHBillGenerator.renderBillCardHtml(entry.bill) + '</div>' +
        '</div>';
      }
      const tx = entry.tx;
      const txBalance = runningBalances.get(tx.id) || 0;
      const isTxDue = tx.type === "GAVE";
      const balPrefix = txBalance < 0 ? "Balance: " + money(txBalance) : (txBalance > 0 ? "Advance: " + money(txBalance) : "Balance: ₹0");
      return '<article class="timeline-item ' + (isTxDue ? "is-due" : "is-paid") + '" style="--tx-delay:' + Math.min(idx, 8) * 35 + 'ms" data-action="edit-transaction" data-id="' + esc(tx.id) + '" tabindex="0" role="button" aria-label="Edit ' + (isTxDue ? "Add Due" : "Payment Received") + ' ' + esc(money(tx.amount)) + '">' +
        '<div class="timeline-rail" aria-hidden="true"><span class="timeline-dot"></span><span class="timeline-line"></span></div>' +
        '<div class="timeline-card">' +
          '<div class="timeline-card-top">' +
            '<span class="timeline-date">' + esc(timelineDateTime(tx.timestamp)) + '</span>' +
            '<span class="timeline-tag">' + (isTxDue ? "DUE" : "PAID") + '</span>' +
          '</div>' +
          '<div class="timeline-main">' +
            '<div class="timeline-copy">' +
              '<strong class="timeline-type">' + (isTxDue ? "Add Due" : "Payment Received") + '</strong>' +
              (tx.note ? '<p class="timeline-note">' + esc(tx.note) + '</p>' : "") +
            '</div>' +
            '<div class="timeline-right">' +
              '<strong class="timeline-amount">' + money(tx.amount) + '</strong>' +
              '<span class="timeline-balance">' + esc(balPrefix) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join("") + '</div>'
      : '<div class="detail-empty">' +
          '<svg class="empty-illustration" viewBox="0 0 96 96" fill="none" aria-hidden="true">' +
            '<circle cx="48" cy="48" r="40" fill="currentColor" opacity="0.1"/>' +
            '<rect x="26" y="24" width="44" height="48" rx="10" stroke="currentColor" stroke-width="2.4"/>' +
            '<path d="M36 38h24M36 48h16M36 58h12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
          '</svg>' +
          '<strong>No transactions recorded yet</strong>' +
          '<p>Add a due amount or receive payment to start tracking activity.</p>' +
        '</div>';

    const balanceHeading = isDue ? "CUSTOMER DUE" : "PAYMENT RECEIVED";
    const balanceSub = isDue ? "Pending Collection" : (isPaid ? "Advance Balance" : "All Dues Cleared");
    const balanceClass = isDue ? "is-due" : "is-paid";
    const statusPillText = isDue ? "PENDING" : (isPaid ? "PAID" : "SETTLED");
    const settleActionMarkup = isDue
      ? '<button class="settle-hero-btn ripple-btn" type="button" data-action="open-settle">' +
          '<span class="settle-btn-icon" aria-hidden="true">' + svgIcon("checkCircle", 19) + '</span>' +
          '<span class="settle-btn-copy"><strong>Mark as Settled</strong><small>Clear full ' + money(balance) + ' due in one tap</small></span>' +
          '<span class="settle-btn-pill">SETTLE</span>' +
        '</button>'
      : (balance === 0
          ? '<div class="settled-status-banner">' + svgIcon("checkCircle", 17) + '<span>Account settled — zero balance pending</span></div>'
          : "");

    elements.detail.innerHTML =
      '<header class="detail-header">' +
        '<div class="detail-header-inner">' +
          '<button class="back-button" type="button" data-action="back" aria-label="Back to customer list">←</button>' +
          '<div class="detail-person">' +
            '<button class="detail-avatar-btn" type="button" data-action="edit-party-photo" aria-label="Update profile photo" title="Update profile photo">' +
              avatarMarkup(party, "") +
              '<span class="detail-avatar-cam" aria-hidden="true">📷</span>' +
            '</button>' +
            '<div class="detail-person-copy">' +
              '<strong>' + esc(party.name) + '</strong>' +
              '<span>Updated ' + esc(relativeTime(party.updatedAt)) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="detail-header-actions">' +
            '<button class="detail-icon-button" type="button" data-action="call" aria-label="Call customer" title="Call">' + svgIcon("phone", 18) + '</button>' +
            '<button class="detail-icon-button" type="button" data-action="party-menu" aria-label="Customer menu" title="Menu">' + svgIcon("dots", 20) + '</button>' +
          '</div>' +
        '</div>' +
      '</header>' +
      '<div class="detail-dashboard">' +
        '<aside class="detail-left-col">' +
          '<section class="premium-balance-card ' + balanceClass + '" aria-label="Customer balance">' +
            '<div class="balance-card-top">' +
              '<span class="balance-card-eyebrow">' + balanceHeading + '</span>' +
              '<span class="balance-status-chip"><i aria-hidden="true"></i>' + statusPillText + '</span>' +
            '</div>' +
            '<strong class="balance-card-amount">' + money(balance) + '</strong>' +
            '<span class="balance-card-sub">' + balanceSub + '</span>' +
            settleActionMarkup +
          '</section>' +
          '<div class="detail-quick-strip" role="group" aria-label="Customer quick actions">' +
            '<button class="action-tile action-tile-whatsapp ripple-btn" type="button" data-action="reminder">' +
              '<span class="action-tile-circle" aria-hidden="true">' + svgIcon("whatsapp", 18) + '</span>' +
              '<span class="action-tile-copy"><strong>WhatsApp</strong><small>Send message</small></span>' +
            '</button>' +
            '<button class="action-tile action-tile-sms ripple-btn" type="button" data-action="call">' +
              '<span class="action-tile-circle" aria-hidden="true">' + svgIcon("phone", 17) + '</span>' +
              '<span class="action-tile-copy"><strong>Call</strong><small>' + (party.phone ? esc(party.phone) : "Dial customer") + '</small></span>' +
            '</button>' +
            '<button class="action-tile action-tile-report ripple-btn" type="button" data-action="party-report">' +
              '<span class="action-tile-circle" aria-hidden="true">' + svgIcon("report", 17) + '</span>' +
              '<span class="action-tile-copy"><strong>Export</strong><small>Generate PDF</small></span>' +
            '</button>' +
          '</div>' +
          '<div class="detail-floating-actions" role="group" aria-label="Transaction actions">' +
            '<button class="action-card-btn action-due ripple-btn" type="button" data-action="new-transaction" data-type="GAVE">' +
              '<span class="action-card-icon" aria-hidden="true">' + svgIcon("plus", 18) + '</span>' +
              '<span class="action-card-text"><strong>+ Add Due</strong><small>Customer owes money</small></span>' +
            '</button>' +
            '<button class="action-card-btn action-receive ripple-btn" type="button" data-action="new-transaction" data-type="GOT">' +
              '<span class="action-card-icon" aria-hidden="true">' + svgIcon("check", 18) + '</span>' +
              '<span class="action-card-text"><strong>Receive</strong><small>Record payment</small></span>' +
            '</button>' +
          '</div>' +
        '</aside>' +
        '<section class="detail-right-col" aria-label="Transaction history">' +
          '<div class="timeline-header">' +
            '<h3>Transaction History</h3>' +
            '<div class="timeline-meta">' +
              '<button class="timeline-sort-btn" type="button" data-action="toggle-tx-sort" aria-label="Toggle transaction sort order">' +
                (txSortOrder === "desc" ? "Latest first ↓" : "Oldest first ↑") +
              '</button>' +
              '<span class="timeline-count">' + unifiedOrdered.length + (unifiedOrdered.length === 1 ? " entry" : " entries") + '</span>' +
            '</div>' +
          '</div>' +
          txTimeline +
        '</section>' +
      '</div>';
  }

  /* ===================== MODALS & PARTY / VILLAGE FORM ===================== */
  function modal(title, content, centered, subtitle, backdropClass) {
    elements.modal.innerHTML = '<div class="modal-backdrop ' + (backdropClass || "") + '" data-action="close-modal"><section class="modal-sheet ' +
      (centered ? "centered" : "") + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      (backdropClass ? '<div class="sheet-grabber" aria-hidden="true"></div>' : "") +
      '<div class="modal-heading"><div class="modal-heading-copy"><h2>' + esc(title) + '</h2>' +
      (subtitle ? '<p class="modal-subtitle">' + esc(subtitle) + '</p>' : "") +
      '</div><button class="close-modal" type="button" data-action="close-modal" aria-label="Close">×</button></div>' +
      content + "</section></div>";
    const first = $("input, select, textarea", elements.modal);
    if (first && first.tagName === "INPUT") setTimeout(() => first.focus(), 30);
  }

  function closeModal() {
    elements.modal.innerHTML = "";
    elements.app.classList.remove("printing-report");
    pendingTransactionDeleteId = null;
    pendingImportData = null;
  }

  function openConfirmation(title, message, action, confirmLabel) {
    modal(title,
      '<p class="modal-copy">' + esc(message) + '</p>' +
      '<button class="modal-danger" type="button" data-action="' + esc(action) + '">' + esc(confirmLabel) + '</button>' +
      '<button class="modal-secondary" type="button" data-action="close-modal">CANCEL</button>');
  }

  function openPartyForm(party) {
    const isEdit = Boolean(party);
    const savedAddress = party ? String(party.address || party.village || "") : "";
    const allVillages = getAllVillages();
    const isPresetVillage = allVillages.includes(savedAddress) && savedAddress !== "Other";
    const selectedVillage = isPresetVillage ? savedAddress : (savedAddress ? "Other" : "");
    const currentBal = party ? balanceOf(party) : 0;
    const initDue = currentBal < 0 ? roundMoney(Math.abs(currentBal)) : 0;
    const initReceive = currentBal > 0 ? roundMoney(currentBal) : 0;
    const entityTitle = activeType() === "customer" ? "Customer" : "Supplier";

    const existingPhoto = party && isSafePhoto(party.photo) ? party.photo : "";
    const previewInner = existingPhoto
      ? '<img class="avatar-img" src="' + esc(existingPhoto) + '" alt="Profile preview">'
      : '<span class="avatar-3d-initials">' + esc(party ? initials(party.name) : "?") + '</span>';

    modal(
      isEdit ? "Edit " + entityTitle : "Add New " + entityTitle,
      '<form id="party-form" class="party-form-layout" novalidate data-edit-id="' + (party ? esc(party.id) : "") + '" data-init-due="' + esc(initDue) + '" data-init-receive="' + esc(initReceive) + '">' +
        '<div class="avatar-studio-card">' +
          '<div class="avatar-3d-stage">' +
            '<div class="avatar-3d-frame' + (existingPhoto ? " has-photo" : "") + '" id="party-avatar-preview">' + previewInner + '</div>' +
            '<input type="hidden" name="photo" id="party-photo-data" value="' + esc(existingPhoto) + '">' +
            '<input type="file" id="party-photo-camera" accept="image/*" capture="environment" class="sr-file-input">' +
            '<input type="file" id="party-photo-upload" accept="image/*" class="sr-file-input">' +
          '</div>' +
          '<div class="avatar-studio-body">' +
            '<label class="field party-name-field">Customer name <span class="required-mark">*</span>' +
              '<input id="party-name-input" name="name" maxlength="80" required value="' + esc(party ? party.name : "") + '" placeholder="e.g. Ramesh Kumar">' +
            '</label>' +
            '<div class="avatar-3d-actions">' +
              '<label class="avatar-3d-btn is-camera" for="party-photo-camera" role="button" tabindex="0"><span aria-hidden="true">📷</span><span>Camera</span></label>' +
              '<label class="avatar-3d-btn is-upload" for="party-photo-upload" role="button" tabindex="0"><span aria-hidden="true">🖼</span><span>Upload</span></label>' +
              '<button type="button" class="avatar-3d-btn is-remove" id="party-photo-remove" data-action="party-photo-remove"' + (existingPhoto ? "" : " hidden") + '><span aria-hidden="true">✕</span><span>Remove</span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="party-contact-grid">' +
          '<div class="field village-field"><label class="field-label" for="village-search">Village <span class="required-mark">*</span></label>' +
            '<div class="village-picker" id="village-picker"><div class="village-input-wrap">' +
              '<input id="village-search" name="villageSearch" type="text" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="village-options" aria-describedby="village-error" ' +
                'placeholder="Search or choose a village" value="' + esc(selectedVillage) + '">' +
              '<button class="village-chevron" type="button" data-action="toggle-villages" aria-label="Show villages" aria-expanded="false">' +
                '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>' +
              '</button>' +
              '<input type="hidden" name="village" required value="' + esc(selectedVillage) + '">' +
            '</div><div class="village-options" id="village-options" role="listbox" hidden></div></div>' +
            '<label class="field custom-village"' + (selectedVillage === "Other" ? "" : " hidden") + '>Enter village name <span class="required-mark">*</span>' +
              '<input name="customVillage" maxlength="120" value="' +
              esc(selectedVillage === "Other" && savedAddress !== "Other" ? savedAddress : "") + '" placeholder="Type village or city name"' +
              (selectedVillage === "Other" ? " required" : "") + ' aria-describedby="village-error"></label>' +
            '<p class="field-inline-error" id="village-error" role="alert" hidden></p>' +
          '</div>' +
          '<div class="field phone-field"><label class="field-label" for="party-phone">Phone number <span>Optional</span></label>' +
            '<input id="party-phone" name="phone" type="tel" inputmode="numeric" maxlength="10" value="' + esc(party ? party.phone : "") + '" placeholder="10-digit Indian mobile" aria-describedby="phone-error">' +
            '<small class="field-hint">Optional. Must start with 6, 7, 8, or 9.</small>' +
            '<p class="field-inline-error" id="phone-error" role="alert" hidden></p>' +
          '</div>' +
        '</div>' +
        '<div class="party-amount-grid">' +
          '<label class="amount-card amount-card-due" for="field-add-due">' +
            '<span class="amount-card-head">' +
              '<span class="amount-card-title"><span class="amount-dot due-dot" aria-hidden="true"></span><span>ADD DUE (₹)</span></span>' +
              '<span class="amount-badge due-badge">DUE</span>' +
            '</span>' +
            '<span class="amount-card-helper">Money customer has to pay you</span>' +
            '<span class="amount-card-input-wrap">' +
              '<span class="amount-card-currency due-currency" aria-hidden="true">₹</span>' +
              '<input id="field-add-due" name="youWillGet" type="number" inputmode="decimal" min="0" step="0.01" value="' + (initDue > 0 ? esc(initDue) : "") + '" placeholder="0">' +
            '</span>' +
          '</label>' +
          '<label class="amount-card amount-card-receive" for="field-receive">' +
            '<span class="amount-card-head">' +
              '<span class="amount-card-title"><span class="amount-dot receive-dot" aria-hidden="true"></span><span>RECEIVE (₹)</span></span>' +
              '<span class="amount-badge receive-badge">PAID</span>' +
            '</span>' +
            '<span class="amount-card-helper">Money received from customer</span>' +
            '<span class="amount-card-input-wrap">' +
              '<span class="amount-card-currency receive-currency" aria-hidden="true">₹</span>' +
              '<input id="field-receive" name="youWillGive" type="number" inputmode="decimal" min="0" step="0.01" value="' + (initReceive > 0 ? esc(initReceive) : "") + '" placeholder="0">' +
            '</span>' +
          '</label>' +
        '</div>' +
        '<label class="field party-notes-field">Notes <span>Optional</span><textarea name="notes" maxlength="300" placeholder="Add notes or item details…">' + esc(party ? (party.notes || "") : "") + '</textarea></label>' +
        '<p class="form-error" id="party-form-error" role="alert" hidden></p>' +
        '<div class="party-submit-wrap">' +
          '<button class="party-submit-btn" id="party-submit-btn" type="submit">' +
            '<span class="btn-spinner" aria-hidden="true"></span>' +
            '<span class="btn-label">' + (isEdit ? "Save Changes" : "+ Add " + entityTitle) + '</span>' +
          '</button>' +
        '</div>' +
      "</form>",
      false,
      isEdit ? "Update " + activeType() + " details and due balances." : "Create a customer account and track due balances."
    );
    renderVillageOptions("");
    bindPartyPhotoControls();
  }

  function bindPartyPhotoControls() {
    const form = $("#party-form", elements.modal);
    if (!form) return;
    const camInput = $("#party-photo-camera", form);
    const upInput = $("#party-photo-upload", form);
    const photoHidden = $("#party-photo-data", form);
    const preview = $("#party-avatar-preview", form);
    const removeBtn = $("#party-photo-remove", form);
    const nameInput = $("#party-name-input", form);

    const refreshPreview = () => {
      if (!preview) return;
      const src = photoHidden ? photoHidden.value : "";
      if (isSafePhoto(src)) {
        preview.classList.add("has-photo");
        preview.innerHTML = '<img class="avatar-img" src="' + esc(src) + '" alt="Profile preview">';
        if (removeBtn) removeBtn.hidden = false;
      } else {
        preview.classList.remove("has-photo");
        const nm = nameInput ? nameInput.value : "";
        preview.innerHTML = '<span class="avatar-3d-initials">' + esc(initials(nm)) + "</span>";
        if (removeBtn) removeBtn.hidden = true;
      }
    };

    const handleFile = async (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      if (!file) return;
      try {
        const compressed = await compressAvatarImage(file);
        if (photoHidden) photoHidden.value = compressed;
        refreshPreview();
        notify("Profile photo ready.", "success");
      } catch (err) {
        notify(err.message || "Could not process photo.", "warning");
      }
    };

    if (camInput) camInput.addEventListener("change", handleFile);
    if (upInput) upInput.addEventListener("change", handleFile);
    if (nameInput) nameInput.addEventListener("input", () => {
      if (!photoHidden || !photoHidden.value) refreshPreview();
    });
  }

  function openQuickPhotoModal(party) {
    if (!party) return;
    let pendingPhoto = isSafePhoto(party.photo) ? party.photo : "";
    const previewHtml = pendingPhoto
      ? '<img class="avatar-img" src="' + esc(pendingPhoto) + '" alt="' + esc(party.name) + '">'
      : '<span class="avatar-3d-initials">' + esc(initials(party.name)) + '</span>';

    modal(
      "Update Profile Photo",
      '<div class="quick-photo-modal">' +
        '<div class="avatar-3d-frame quick-photo-frame' + (pendingPhoto ? " has-photo" : "") + '" id="quick-photo-preview">' + previewHtml + '</div>' +
        '<input type="file" id="quick-photo-camera" accept="image/*" capture="environment" class="sr-file-input">' +
        '<input type="file" id="quick-photo-upload" accept="image/*" class="sr-file-input">' +
        '<div class="quick-photo-actions">' +
          '<label class="avatar-3d-btn is-camera" for="quick-photo-camera" role="button" tabindex="0"><span aria-hidden="true">📷</span><span>Take Photo</span></label>' +
          '<label class="avatar-3d-btn is-upload" for="quick-photo-upload" role="button" tabindex="0"><span aria-hidden="true">🖼</span><span>Upload Photo</span></label>' +
          '<button type="button" class="avatar-3d-btn is-remove" id="quick-photo-remove"' + (pendingPhoto ? "" : " hidden") + '><span aria-hidden="true">✕</span><span>Remove Photo</span></button>' +
        '</div>' +
        '<p class="modal-copy" style="margin:0;text-align:center">Only updates <strong>' + esc(party.name) + '</strong>’s profile picture. All balances and transaction history remain untouched.</p>' +
        '<button type="button" class="modal-primary" id="quick-photo-save">SAVE PROFILE PHOTO</button>' +
      '</div>',
      true,
      esc(party.name)
    );

    const preview = $("#quick-photo-preview", elements.modal);
    const camInput = $("#quick-photo-camera", elements.modal);
    const upInput = $("#quick-photo-upload", elements.modal);
    const removeBtn = $("#quick-photo-remove", elements.modal);
    const saveBtn = $("#quick-photo-save", elements.modal);

    const renderQuickPreview = () => {
      if (!preview) return;
      if (isSafePhoto(pendingPhoto)) {
        preview.classList.add("has-photo");
        preview.innerHTML = '<img class="avatar-img" src="' + esc(pendingPhoto) + '" alt="' + esc(party.name) + '">';
        if (removeBtn) removeBtn.hidden = false;
      } else {
        preview.classList.remove("has-photo");
        preview.innerHTML = '<span class="avatar-3d-initials">' + esc(initials(party.name)) + '</span>';
        if (removeBtn) removeBtn.hidden = true;
      }
    };

    const onFile = async (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      if (!file) return;
      try {
        pendingPhoto = await compressAvatarImage(file);
        renderQuickPreview();
        notify("Photo selected. Tap Save Profile Photo.", "success");
      } catch (err) {
        notify(err.message || "Could not process photo.", "warning");
      }
    };

    if (camInput) camInput.addEventListener("change", onFile);
    if (upInput) upInput.addEventListener("change", onFile);
    if (removeBtn) removeBtn.addEventListener("click", () => {
      pendingPhoto = "";
      renderQuickPreview();
    });
    if (saveBtn) saveBtn.addEventListener("click", () => {
      const targetParty = state.parties.find((p) => p.id === party.id);
      if (!targetParty) return;
      targetParty.photo = isSafePhoto(pendingPhoto) ? pendingPhoto : "";
      closeModal();
      commitChange("Profile photo updated and synced.");
    });
  }

  function villageOptionMarkup(village, selected, pinIcon) {
    return '<button class="village-option" type="button" role="option" aria-selected="' + (selected ? "true" : "false") +
      '" data-action="select-village" data-value="' + esc(village) + '"><span class="village-pin" aria-hidden="true">' + pinIcon + '</span>' +
      '<span class="village-option-name">' + esc(village) + '</span>' + (selected ? '<span class="village-check" aria-hidden="true">✓</span>' : "") + "</button>";
  }

  function renderVillageOptions(query) {
    const form = $("#party-form", elements.modal);
    if (!form) return;
    const list = $("#village-options", form);
    const selected = $('input[name="village"]', form).value;
    const rawQuery = String(query || "").trim();
    const normalizedQuery = rawQuery.toLowerCase();
    const allVillages = getAllVillages();
    const options = allVillages.filter((village) => village.toLowerCase().includes(normalizedQuery));
    const exactMatch = allVillages.some((village) => village.toLowerCase() === normalizedQuery);
    const pinIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="10" r="2.2" stroke="currentColor" stroke-width="1.7"/></svg>';
    const otherIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" stroke="currentColor" stroke-width="1.8"/><path d="M12 6.5v5M9.5 9h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    const arrowIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m9 18 6-6-6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const addNewOption = (rawQuery && rawQuery.toLowerCase() !== "other" && !exactMatch)
      ? '<button class="village-option other-village-option" type="button" role="option" aria-selected="false" data-action="add-custom-village" data-value="' + esc(rawQuery) + '">' +
          '<span class="village-pin other-pin" aria-hidden="true">' + otherIcon + '</span><span class="village-option-copy"><strong>+ Add "' + esc(rawQuery) + '"</strong>' +
          '<small>Save this village to the list and select it</small></span><span class="village-option-arrow" aria-hidden="true">' + arrowIcon + '</span></button>'
      : "";
    const otherOption = '<button class="village-option other-village-option" type="button" role="option" aria-selected="' +
      (selected === "Other" ? "true" : "false") + '" data-action="select-village" data-value="Other">' +
      '<span class="village-pin other-pin" aria-hidden="true">' + otherIcon + '</span><span class="village-option-copy"><strong>Other</strong>' +
      '<small>Add a village, city, or address not listed</small></span><span class="village-option-arrow" aria-hidden="true">' + arrowIcon + '</span></button>';
    list.innerHTML = addNewOption + otherOption + options.map((village) => villageOptionMarkup(village, selected === village, pinIcon)).join("") +
      (options.length || addNewOption ? "" : '<p class="village-no-results">No matching villages. Type a name to add it or choose Other.</p>');
    list.scrollTop = 0;
  }

  function setVillage(value) {
    const form = $("#party-form", elements.modal);
    if (!form) return;
    const search = $("#village-search", form);
    const selected = $('input[name="village"]', form);
    const customField = $(".custom-village", form);
    const customInput = $('input[name="customVillage"]', form);
    const isCustomVillage = value === "Other";
    selected.value = value;
    search.value = value;
    search.setAttribute("aria-expanded", "false");
    $("#village-picker button[data-action='toggle-villages']", form).setAttribute("aria-expanded", "false");
    $("#village-options", form).hidden = true;
    customField.hidden = !isCustomVillage;
    customInput.required = isCustomVillage;
    if (!isCustomVillage) customInput.value = "";
    showPartyFormError("", null);
    if (isCustomVillage) {
      customField.scrollIntoView({ block: "nearest", behavior: "smooth" });
      setTimeout(() => customInput.focus(), 20);
    }
  }

  function closeVillageOptions() {
    const picker = $("#village-picker", elements.modal);
    if (!picker) return false;
    const options = $("#village-options", picker);
    const search = $("#village-search", picker);
    const toggle = $(".village-chevron", picker);
    if (options.hidden) return false;
    options.hidden = true;
    search.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-expanded", "false");
    return true;
  }

  function openVillageOptions(query) {
    const picker = $("#village-picker", elements.modal);
    if (!picker) return;
    const options = $("#village-options", picker);
    options.hidden = false;
    renderVillageOptions(query == null ? "" : query);
    $("#village-search", picker).setAttribute("aria-expanded", "true");
    $(".village-chevron", picker).setAttribute("aria-expanded", "true");
    requestAnimationFrame(() => {
      const sheet = $(".modal-sheet", elements.modal);
      if (!sheet || options.hidden) return;
      const sheetRect = sheet.getBoundingClientRect();
      const optionsRect = options.getBoundingClientRect();
      if (optionsRect.bottom > sheetRect.bottom - 12) {
        sheet.scrollBy({ top: optionsRect.bottom - sheetRect.bottom + 16, behavior: "smooth" });
      }
    });
  }

  function showVillageError(message, invalidField) {
    const err = $("#village-error", elements.modal);
    if (err) {
      err.textContent = message || "";
      err.hidden = !message;
    }
    if (invalidField) {
      invalidField.setAttribute("aria-invalid", "true");
      invalidField.focus();
    }
  }

  function showPhoneError(message, invalidField) {
    const err = $("#phone-error", elements.modal);
    if (err) {
      err.textContent = message || "";
      err.hidden = !message;
    }
    if (invalidField) {
      invalidField.setAttribute("aria-invalid", "true");
      invalidField.focus();
    }
  }

  function showPartyFormError(message, invalidField) {
    const error = $("#party-form-error", elements.modal);
    if (error) {
      error.textContent = message;
      error.hidden = !message;
    }
    if (!message) {
      showVillageError("", null);
      showPhoneError("", null);
    }
    $$("[aria-invalid='true']", elements.modal).forEach((field) => field.removeAttribute("aria-invalid"));
    if (invalidField) {
      invalidField.setAttribute("aria-invalid", "true");
      invalidField.focus();
    }
  }

  function openSettleModal() {
    const party = getParty();
    if (!party) return;
    const balance = balanceOf(party);
    if (balance >= 0) {
      notify("No due balance to settle.");
      return;
    }
    const dueAmount = roundMoney(Math.abs(balance));
    modal(
      "Settle Account",
      '<form id="settle-form" class="settle-form">' +
        '<div class="settle-summary-card">' +
          '<div class="settle-summary-top">' +
            avatarMarkup(party, "") +
            '<div><strong>' + esc(party.name) + '</strong><small>Full due settlement</small></div>' +
          '</div>' +
          '<div class="settle-figures">' +
            '<div><span>Settling Amount</span><strong class="text-green">' + money(dueAmount) + '</strong></div>' +
            '<div class="settle-arrow" aria-hidden="true">→</div>' +
            '<div><span>New Balance</span><strong>₹0</strong></div>' +
          '</div>' +
        '</div>' +
        '<label class="field">Settlement note <span>Optional</span>' +
          '<input name="note" maxlength="120" value="Full settlement" placeholder="e.g. Paid in full by cash">' +
        '</label>' +
        '<button class="settle-confirm-btn ripple-btn" type="submit">' +
          svgIcon("checkCircle", 18) + '<span>Confirm &amp; Settle ' + money(dueAmount) + '</span>' +
        '</button>' +
        '<button class="modal-secondary" type="button" data-action="close-modal">Cancel</button>' +
      '</form>',
      false,
      "Clear all pending dues with one tap — no manual amount entry needed."
    );
  }

  function openTransactionForm(type, transaction, allowTypeToggle) {
    const editing = Boolean(transaction);
    const txType = transaction ? transaction.type : (type || "GOT");
    const party = getParty();
    const currentBal = party ? balanceOf(party) : 0;
    const currentDue = currentBal < 0 ? roundMoney(Math.abs(currentBal)) : 0;
    const defaultDt = localDateTimeValue(transaction && transaction.timestamp);
    const dueHint = !editing && txType === "GOT"
      ? '<small class="field-hint">Available due balance: <strong>' + money(currentDue) + '</strong></small>'
      : "";
    const toggleMarkup = allowTypeToggle && !editing
      ? '<div class="tx-type-toggle" role="group" aria-label="Transaction type">' +
          '<button class="tx-type-btn gave ' + (txType === "GAVE" ? "active" : "") + '" type="button" data-action="set-tx-type" data-tx-type="GAVE">Add Due</button>' +
          '<button class="tx-type-btn got ' + (txType === "GOT" ? "active" : "") + '" type="button" data-action="set-tx-type" data-tx-type="GOT">Receive Payment</button>' +
        '</div>'
      : "";
    modal(editing ? "Edit Entry" : (allowTypeToggle ? "Payment Update" : (txType === "GOT" ? "Receive Payment" : "Add Due")),
      '<form id="transaction-form" novalidate data-edit-id="' + (transaction ? esc(transaction.id) : "") + '" data-type="' + txType + '" data-default-dt="' + esc(defaultDt) + '">' +
        toggleMarkup +
        '<label class="field">Amount (₹) <span class="required-mark">*</span><input class="amount-input" name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required value="' +
          (transaction ? esc(transaction.amount) : "") + '" placeholder="0.00" aria-describedby="tx-form-error">' + dueHint + '</label>' +
        '<label class="field">Note / details <input name="note" maxlength="160" value="' + esc(transaction ? transaction.note : "") + '" placeholder="What was this for?"></label>' +
        '<label class="field">Date &amp; time<input name="timestamp" type="datetime-local" required value="' + defaultDt + '"></label>' +
        '<p class="form-error" id="tx-form-error" role="alert" hidden></p>' +
        '<button class="modal-primary ' + (txType === "GOT" ? "" : "magenta") + '" type="submit">' + (txType === "GOT" ? "SAVE PAYMENT RECEIVED" : "SAVE DUE AMOUNT") + '</button>' +
        (editing ? '<button class="modal-danger" type="button" data-action="delete-transaction">DELETE ENTRY</button>' : "") +
      "</form>");
  }

  function ensureLedgerList() {
    if (!Array.isArray(state.ledgers)) state.ledgers = [];
    if (!state.activeLedgerId) state.activeLedgerId = makeId("ledger");
    if (!state.ledgers.some((ledger) => ledger.id === state.activeLedgerId)) {
      state.ledgers.push({ id: state.activeLedgerId, businessName: state.businessName, parties: clone(state.parties) });
    }
    syncActiveLedger();
  }

  function openLedgerManager() {
    ensureLedgerList();
    const rows = state.ledgers.map((ledger) =>
      '<button class="option-row ' + (ledger.id === state.activeLedgerId ? "selected" : "") + '" type="button" data-action="switch-ledger" data-id="' +
      esc(ledger.id) + '"><span>' + esc(ledger.businessName) + '</span><span>' + (ledger.id === state.activeLedgerId ? "✓" : "") + "</span></button>"
    ).join("");
    modal("Business & accounts",
      '<form id="business-form"><label class="field">Business name<input name="businessName" maxlength="80" required value="' +
      esc(state.businessName) + '"></label><button class="modal-primary" type="submit">SAVE BUSINESS NAME</button></form>' +
      '<h3 class="modal-copy" style="margin:18px 0 7px">Your business accounts</h3><div class="option-list">' + rows +
      '</div><button class="modal-secondary" type="button" data-action="new-ledger">+ ADD ANOTHER ACCOUNT</button>');
  }

  function formatCompactMoney(value) {
    const n = Math.abs(Number(value) || 0);
    if (n >= 10000000) return "₹" + (n / 10000000).toFixed(1).replace(/\.0$/, "") + "Cr";
    if (n >= 100000) return "₹" + (n / 100000).toFixed(1).replace(/\.0$/, "") + "L";
    if (n >= 1000) return "₹" + (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return money(n);
  }

  function filterTransactionsByRange(entries, range) {
    if (range === "all") return entries;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const cutoff = range === "today" ? todayStart
      : range === "7d" ? todayStart - 6 * 86400000
      : todayStart - 29 * 86400000;
    return entries.filter((item) => item.time >= cutoff);
  }

  function buildReportChartsMarkup(allEntries, totals) {
    const collected = roundMoney(totals.got);
    const totalBilled = roundMoney(totals.gave);
    const pendingInPeriod = Math.max(0, roundMoney(totalBilled - collected));
    const ringTotal = collected + pendingInPeriod;
    const rate = totalBilled > 0
      ? Math.min(100, Math.round((collected / totalBilled) * 100))
      : (collected > 0 ? 100 : 0);

    const radius = 46;
    const circumference = 2 * Math.PI * radius;
    const greenLen = ringTotal > 0 ? (collected / ringTotal) * circumference : 0;
    const redLen = ringTotal > 0 ? Math.max(0, circumference - greenLen) : 0;

    const donutSvg =
      '<svg class="report-donut-svg" viewBox="0 0 120 120" role="img" aria-label="Collection overview chart">' +
        '<circle cx="60" cy="60" r="' + radius + '" fill="none" stroke="var(--line)" stroke-width="14"/>' +
        (ringTotal > 0 && redLen > 0
          ? '<circle cx="60" cy="60" r="' + radius + '" fill="none" stroke="#EF4444" stroke-width="14" stroke-dasharray="' +
            circumference.toFixed(2) + '" stroke-dashoffset="0" transform="rotate(-90 60 60)"/>'
          : "") +
        (ringTotal > 0 && greenLen > 0
          ? '<circle cx="60" cy="60" r="' + radius + '" fill="none" stroke="#22C55E" stroke-width="14" stroke-linecap="round" stroke-dasharray="' +
            greenLen.toFixed(2) + ' ' + circumference.toFixed(2) + '" transform="rotate(-90 60 60)"/>'
          : "") +
        '<text x="60" y="57" text-anchor="middle" class="donut-pct">' + rate + '%</text>' +
        '<text x="60" y="72" text-anchor="middle" class="donut-sub">Collected</text>' +
      '</svg>';

    // 7-day grouped bar chart
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const buckets = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const start = todayStart - offset * 86400000;
      const end = start + 86400000;
      const d = new Date(start);
      const label = offset === 0 ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short" });
      let due = 0;
      let got = 0;
      allEntries.forEach((entry) => {
        if (entry.time >= start && entry.time < end) {
          if (entry.tx.type === "GAVE") due += entry.tx.amount;
          else got += entry.tx.amount;
        }
      });
      buckets.push({ label, due: roundMoney(due), got: roundMoney(got) });
    }
    const maxDay = Math.max(1, ...buckets.map((b) => Math.max(b.due, b.got)));
    const has7dActivity = buckets.some((b) => b.due > 0 || b.got > 0);
    const chartBottom = 140;
    const chartHeight = 112;
    const colWidth = 56;
    const barW = 14;

    const barsSvg = buckets.map((b, i) => {
      const cx = 24 + i * colWidth;
      const dueH = b.due > 0 ? Math.max(5, (b.due / maxDay) * chartHeight) : 0;
      const gotH = b.got > 0 ? Math.max(5, (b.got / maxDay) * chartHeight) : 0;
      const dueY = chartBottom - dueH;
      const gotY = chartBottom - gotH;
      return '<g>' +
        '<title>' + esc(b.label) + ': Due ' + esc(money(b.due)) + ' · Received ' + esc(money(b.got)) + '</title>' +
        (dueH > 0 ? '<rect x="' + cx + '" y="' + dueY.toFixed(1) + '" width="' + barW + '" height="' + dueH.toFixed(1) + '" rx="5" fill="url(#barDueGrad)"/>' : '<rect x="' + cx + '" y="' + (chartBottom - 3) + '" width="' + barW + '" height="3" rx="1.5" fill="var(--line)"/>') +
        (gotH > 0 ? '<rect x="' + (cx + barW + 4) + '" y="' + gotY.toFixed(1) + '" width="' + barW + '" height="' + gotH.toFixed(1) + '" rx="5" fill="url(#barGotGrad)"/>' : '<rect x="' + (cx + barW + 4) + '" y="' + (chartBottom - 3) + '" width="' + barW + '" height="3" rx="1.5" fill="var(--line)"/>') +
        '<text x="' + (cx + barW + 2) + '" y="160" text-anchor="middle" class="bar-day-label">' + esc(b.label) + '</text>' +
      '</g>';
    }).join("");

    const barChartSvg =
      '<svg class="report-bar-svg" viewBox="0 0 424 172" role="img" aria-label="7-day due and payment activity chart">' +
        '<defs>' +
          '<linearGradient id="barDueGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f87171"/><stop offset="100%" stop-color="#dc2626"/></linearGradient>' +
          '<linearGradient id="barGotGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4ade80"/><stop offset="100%" stop-color="#16a34a"/></linearGradient>' +
        '</defs>' +
        '<line x1="16" y1="28" x2="408" y2="28" stroke="var(--line)" stroke-dasharray="4 4"/>' +
        '<line x1="16" y1="65" x2="408" y2="65" stroke="var(--line)" stroke-dasharray="4 4"/>' +
        '<line x1="16" y1="103" x2="408" y2="103" stroke="var(--line)" stroke-dasharray="4 4"/>' +
        '<line x1="16" y1="140" x2="408" y2="140" stroke="var(--line)"/>' +
        barsSvg +
      '</svg>';

    return '<div class="report-charts-grid">' +
      '<section class="report-chart-card">' +
        '<div class="report-chart-head"><h4>Collection Ratio</h4><span class="report-chip">' + rate + '% collected</span></div>' +
        '<div class="report-donut-wrap">' +
          donutSvg +
          '<div class="report-donut-legend">' +
            '<div class="legend-item"><span class="legend-dot is-green"></span><div><small>Received</small><strong>' + money(collected) + '</strong></div></div>' +
            '<div class="legend-item"><span class="legend-dot is-red"></span><div><small>Uncollected</small><strong>' + money(pendingInPeriod) + '</strong></div></div>' +
            '<div class="legend-item"><span class="legend-dot is-blue"></span><div><small>Total Billed</small><strong>' + money(totalBilled) + '</strong></div></div>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section class="report-chart-card">' +
        '<div class="report-chart-head"><h4>Last 7 Days Activity</h4>' +
          '<div class="bar-legend-inline"><span><i class="dot-red"></i>Due</span><span><i class="dot-green"></i>Paid</span></div>' +
        '</div>' +
        (has7dActivity
          ? barChartSvg + '<p class="report-chart-foot">Peak daily volume: <strong>' + formatCompactMoney(maxDay) + '</strong></p>'
          : '<div class="report-chart-empty">No activity recorded in the last 7 days.</div>') +
      '</section>' +
    '</div>';
  }

  function buildReportInsightsMarkup(parties) {
    const dueCustomers = parties
      .map((p) => ({ party: p, due: balanceOf(p) < 0 ? roundMoney(Math.abs(balanceOf(p))) : 0 }))
      .filter((item) => item.due > 0)
      .sort((a, b) => b.due - a.due)
      .slice(0, 5);

    const maxCustomerDue = Math.max(1, ...dueCustomers.map((d) => d.due));
    const customerRows = dueCustomers.length
      ? dueCustomers.map(({ party: p, due }) => {
          const pct = Math.max(8, Math.round((due / maxCustomerDue) * 100));
          return '<button class="insight-bar-row" type="button" data-action="report-open-party" data-id="' + esc(p.id) + '">' +
            '<div class="insight-bar-top"><strong>' + esc(p.name) + '</strong><span class="text-red">' + money(due) + '</span></div>' +
            '<div class="insight-track"><span class="insight-fill is-red" style="width:' + pct + '%"></span></div>' +
            '<small>' + esc(p.address || p.village || "No village") + '</small>' +
          '</button>';
        }).join("")
      : '<p class="report-empty-note">No pending customer dues right now.</p>';

    const villageMap = new Map();
    parties.forEach((p) => {
      const vName = String(p.address || p.village || "Unspecified").trim() || "Unspecified";
      const cur = villageMap.get(vName) || { name: vName, due: 0, count: 0 };
      const bal = balanceOf(p);
      if (bal < 0) cur.due += Math.abs(bal);
      cur.count += 1;
      villageMap.set(vName, cur);
    });
    const topVillages = Array.from(villageMap.values())
      .sort((a, b) => (b.due - a.due) || (b.count - a.count))
      .slice(0, 5);
    const maxVillageDue = Math.max(1, ...topVillages.map((v) => v.due));
    const villageRows = topVillages.length
      ? topVillages.map((v) => {
          const pct = v.due > 0 ? Math.max(8, Math.round((v.due / maxVillageDue) * 100)) : 4;
          return '<div class="insight-bar-row is-static">' +
            '<div class="insight-bar-top"><strong>' + esc(v.name) + '</strong><span>' + (v.due > 0 ? money(v.due) : "Settled") + '</span></div>' +
            '<div class="insight-track"><span class="insight-fill is-blue" style="width:' + pct + '%"></span></div>' +
            '<small>' + v.count + (v.count === 1 ? " customer" : " customers") + '</small>' +
          '</div>';
        }).join("")
      : '<p class="report-empty-note">Add customers to see village breakdown.</p>';

    return '<div class="report-insights-grid">' +
      '<section class="report-chart-card"><div class="report-chart-head"><h4>Top Pending Dues</h4><span class="report-chip is-red">Priority</span></div><div class="insight-bars">' + customerRows + '</div></section>' +
      '<section class="report-chart-card"><div class="report-chart-head"><h4>Village Breakdown</h4><span class="report-chip">' + villageMap.size + ' areas</span></div><div class="insight-bars">' + villageRows + '</div></section>' +
    '</div>';
  }

  function renderReportBody() {
    const container = $("#report-body", elements.modal);
    if (!container) return;
    const singleParty = reportPartyId ? state.parties.find((p) => p.id === reportPartyId) : null;
    const parties = singleParty ? [singleParty] : state.parties;

    const allEntries = [];
    parties.forEach((item) => (item.transactions || []).forEach((tx, idx) =>
      allEntries.push({ party: item, tx, idx, time: new Date(tx.timestamp).getTime() || 0 })));
    allEntries.sort((a, b) => (b.time - a.time) || (b.idx - a.idx));

    const rangedEntries = filterTransactionsByRange(allEntries, reportRange);
    const filteredEntries = reportTypeFilter === "all"
      ? rangedEntries
      : rangedEntries.filter((entry) => entry.tx.type === reportTypeFilter);

    const totals = rangedEntries.reduce((sum, { tx }) => {
      if (tx.type === "GOT") { sum.got += tx.amount; sum.gotCount += 1; }
      else { sum.gave += tx.amount; sum.gaveCount += 1; }
      return sum;
    }, { got: 0, gave: 0, gotCount: 0, gaveCount: 0 });

    const netDueTotal = parties.reduce((sum, p) => {
      const b = balanceOf(p);
      return b < 0 ? sum + Math.abs(b) : sum;
    }, 0);
    const collectionRate = totals.gave > 0
      ? Math.min(100, Math.round((totals.got / totals.gave) * 100))
      : (totals.got > 0 ? 100 : 0);

    const rangePills = [
      { id: "all", label: "All Time" },
      { id: "today", label: "Today" },
      { id: "7d", label: "7 Days" },
      { id: "30d", label: "30 Days" }
    ].map((item) =>
      '<button class="report-filter-pill ' + (reportRange === item.id ? "active" : "") + '" type="button" data-action="report-range" data-range="' + item.id + '">' + item.label + '</button>'
    ).join("");

    const typePills = [
      { id: "all", label: "All" },
      { id: "GAVE", label: "Add Due" },
      { id: "GOT", label: "Received" }
    ].map((item) =>
      '<button class="report-filter-pill ' + (reportTypeFilter === item.id ? "active" : "") + '" type="button" data-action="report-type" data-tx-type="' + item.id + '">' + item.label + '</button>'
    ).join("");

    const statementRows = filteredEntries.length
      ? filteredEntries.map(({ party: item, tx }) => {
          const isDue = tx.type === "GAVE";
          return '<div class="report-statement-row ' + (isDue ? "is-due" : "is-paid") + '">' +
            '<div class="report-st-left">' +
              '<span class="report-st-badge ' + (isDue ? "is-due" : "is-paid") + '">' + (isDue ? "DUE" : "PAID") + '</span>' +
              '<div class="report-st-copy">' +
                '<strong>' + esc(item.name) + '</strong>' +
                '<small>' + esc(timelineDateTime(tx.timestamp)) + (tx.note ? ' · ' + esc(tx.note) : "") + '</small>' +
              '</div>' +
            '</div>' +
            '<strong class="report-st-amt ' + (isDue ? "text-red" : "text-green") + '">' + (isDue ? "−" : "+") + money(tx.amount) + '</strong>' +
          '</div>';
        }).join("")
      : '<div class="report-empty-box"><strong>No entries in this filter</strong><p>Try switching the date range or transaction filter above.</p></div>';

    container.innerHTML =
      '<div class="report-toolbar">' +
        '<div class="report-pill-group" role="group" aria-label="Date range">' + rangePills + '</div>' +
        '<div class="report-pill-group" role="group" aria-label="Transaction type">' + typePills + '</div>' +
      '</div>' +
      '<div class="report-kpi-grid">' +
        '<div class="report-kpi kpi-red"><small>Pending Due</small><strong>' + money(netDueTotal) + '</strong><span>Current outstanding</span></div>' +
        '<div class="report-kpi kpi-orange"><small>Due Added</small><strong>' + money(totals.gave) + '</strong><span>' + totals.gaveCount + ' entries</span></div>' +
        '<div class="report-kpi kpi-green"><small>Total Received</small><strong>' + money(totals.got) + '</strong><span>' + totals.gotCount + ' payments</span></div>' +
        '<div class="report-kpi kpi-blue"><small>Collection Rate</small><strong>' + collectionRate + '%</strong><div class="kpi-progress"><i style="width:' + collectionRate + '%"></i></div></div>' +
      '</div>' +
      buildReportChartsMarkup(allEntries, totals) +
      (singleParty ? "" : buildReportInsightsMarkup(parties)) +
      '<section class="report-statement-card">' +
        '<div class="report-chart-head"><h4>Statement Entries</h4><span class="report-chip">' + filteredEntries.length + ' shown</span></div>' +
        '<div class="report-statement-list">' + statementRows + '</div>' +
      '</section>';
  }

  function openReport(party) {
    reportPartyId = party ? party.id : null;
    reportRange = "all";
    reportTypeFilter = "all";
    modal(
      party ? party.name + " — Statement" : "Analytics & Report",
      '<div class="report-dashboard">' +
        '<div id="report-body" class="report-body"></div>' +
        '<div class="report-footer-actions">' +
          '<button class="party-submit-btn ripple-btn" type="button" data-action="print">' + svgIcon("report", 17) + '<span>PRINT / SAVE PDF</span></button>' +
        '</div>' +
      '</div>',
      true,
      esc(state.businessName) + " · " + (party ? "Customer financial statement" : "Complete business overview") + " · " + dateTime(new Date().toISOString()),
      "report-modal-backdrop"
    );
    elements.modal.querySelector(".modal-backdrop").classList.add("print-modal");
    elements.app.classList.add("printing-report");
    renderReportBody();
  }

  function openCashbook() {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const end = start + 86400000;
    const todayTx = [];
    state.parties.forEach((party) => (party.transactions || []).forEach((tx) => {
      const time = new Date(tx.timestamp).getTime();
      if (time >= start && time < end) todayTx.push({ party, tx });
    }));
    const totals = todayTx.reduce((sum, item) => {
      sum[item.tx.type === "GOT" ? "got" : "gave"] += item.tx.amount;
      return sum;
    }, { got: 0, gave: 0 });
    const rows = todayTx.length ? todayTx.sort((a, b) => new Date(b.tx.timestamp) - new Date(a.tx.timestamp)).map(({ party, tx }) =>
      '<div class="report-line"><span>' + esc(party.name) + '<br>' + esc(dateTime(tx.timestamp)) +
      '</span><strong class="' + (tx.type === "GOT" ? "text-green" : "text-red") + '">' +
      (tx.type === "GOT" ? "+" : "−") + money(tx.amount) + "</strong></div>"
    ).join("") : '<p class="modal-copy">No cash entries recorded today.</p>';
    modal("Cashbook · " + today.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
      '<div class="report-block"><div class="report-line"><span>Received Today</span><strong class="text-green">' + money(totals.got) +
      '</strong></div><div class="report-line"><span>Due Added Today</span><strong class="text-red">' + money(totals.gave) +
      '</strong></div><h3>Today’s entries</h3>' + rows + '</div>');
  }

  function isStandaloneApp() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;
  }

  function isIosDevice() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function canShowInstallAction() {
    return !isStandaloneApp() && (Boolean(deferredInstallPrompt) || isIosDevice());
  }

  function updateInstallButtons() {
    if (elements.authInstallBtn) {
      elements.authInstallBtn.hidden = !canShowInstallAction();
    }
  }

  async function triggerInstallApp() {
    if (deferredInstallPrompt) {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      updateInstallButtons();
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === "accepted") {
          notify("Installing mh-cash…", "success");
        }
      } catch (error) {}
      return;
    }

    if (isIosDevice()) {
      modal(
        "Install mh-cash on iPhone",
        '<div class="ios-install-steps">' +
          '<p class="modal-copy">Add <strong>mh-cash</strong> to your iPhone Home Screen to use it like a native app:</p>' +
          '<ol class="install-step-list">' +
            '<li>Tap the <strong>Share</strong> button (square with arrow up) in Safari.</li>' +
            '<li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>' +
            '<li>Tap <strong>Add</strong> in the top-right corner.</li>' +
          '</ol>' +
          '<button class="modal-primary" type="button" data-action="close-modal">GOT IT</button>' +
        '</div>',
        true
      );
      return;
    }

    notify("Use your browser menu to install mh-cash or Add to Home Screen.");
  }

  function initInstallSupport() {
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      updateInstallButtons();
    });
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      updateInstallButtons();
      notify("mh-cash installed on your device!", "success");
    });
    updateInstallButtons();
  }

  function openMore() {
    const installButton = !isStandaloneApp()
      ? '<button class="modal-secondary" type="button" data-action="install-app">INSTALL MH-CASH APP</button>'
      : "";
    modal("More options",
      '<p class="modal-copy">Signed in as <strong>' + esc(session.username || "User") + '</strong>. Export a backup, import records, or update the app.</p>' +
      installButton +
      '<button class="modal-secondary" type="button" data-action="force-refresh">CHECK FOR APP UPDATE</button>' +
      '<button class="modal-primary" type="button" data-action="export">EXPORT BACKUP (JSON)</button>' +
      '<button class="modal-secondary" type="button" data-action="import">IMPORT BACKUP (JSON)</button>' +
      '<button class="modal-secondary" type="button" data-action="toggle-theme">SWITCH LIGHT / DARK MODE</button>' +
      '<button class="modal-danger" type="button" data-action="sign-out">SIGN OUT</button>');
  }

  async function forceRefreshApp() {
    closeModal();
    notify("Checking for latest update…");
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
    } catch (e) {}
    const sep = location.search ? "&" : "?";
    location.replace(location.pathname + location.search.replace(/[?&]_r=\d+/g, "") + sep + "_r=" + Date.now());
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(buildRemotePayload(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mh-cash-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    notify("Backup downloaded.", "success");
  }

  function reminderText(party) {
    const balance = balanceOf(party);
    const dueAmount = balance < 0 ? roundMoney(Math.abs(balance)) : 0;
    return `আপনার কাছে ₹${dueAmount} টাকা বাকি আছে।\n\nসম্ভব হলে টাকাটা দিয়ে দিলে ভালো হয়।\n\nধন্যবাদ।\n\nM.H Chocolate Shop\nPhone: 6296609958`;
  }

  /* ===================== ACTIONS & EVENTS ===================== */
  function handleAction(action, target) {
    const party = getParty();
    switch (action) {
      case "toggle-theme": toggleTheme(); break;
      case "toggle-remember": {
        const next = elements.authRemember.getAttribute("aria-pressed") !== "true";
        elements.authRemember.setAttribute("aria-pressed", String(next));
        session.remember = next;
        break;
      }
      case "toggle-token-visibility": {
        const isPwd = elements.authToken.type === "password";
        elements.authToken.type = isPwd ? "text" : "password";
        elements.authEyeBtn.setAttribute("aria-pressed", String(isPwd));
        elements.authEyeBtn.setAttribute("aria-label", isPwd ? "Hide access token" : "Show access token");
        elements.authEyeBtn.innerHTML = svgIcon(isPwd ? "eyeOff" : "eye", 18);
        break;
      }
      case "sign-out": signOut(); break;
      case "install-app": triggerInstallApp(); break;
      case "force-refresh": forceRefreshApp(); break;
      case "open-ledgers": openLedgerManager(); break;
      case "cashbook": openCashbook(); break;
      case "report": openReport(null); break;
      case "party-report": if (party) openReport(party); break;
      case "report-range":
        reportRange = target.dataset.range || "all";
        renderReportBody();
        break;
      case "report-type":
        reportTypeFilter = target.dataset.txType || "all";
        renderReportBody();
        break;
      case "report-open-party":
        activePartyId = target.dataset.id;
        closeModal();
        render();
        break;
      case "print": window.print(); break;
      case "sort":
        sortMode = ({ recent: "amount", amount: "name", name: "recent" })[sortMode];
        renderList();
        break;
      case "add-party": openPartyForm(null); break;
      case "toggle-villages":
        if ($("#village-options", elements.modal).hidden) openVillageOptions("");
        else closeVillageOptions();
        break;
      case "select-village": setVillage(target.dataset.value); break;
      case "add-custom-village": {
        const added = addVillageToList(target.dataset.value, false);
        if (added) setVillage(added);
        break;
      }
      case "party-photo-camera": {
        const cam = $("#party-photo-camera", elements.modal);
        if (cam) cam.click();
        break;
      }
      case "party-photo-upload": {
        const up = $("#party-photo-upload", elements.modal);
        if (up) up.click();
        break;
      }
      case "party-photo-remove": {
        const hidden = $("#party-photo-data", elements.modal);
        const preview = $("#party-avatar-preview", elements.modal);
        const removeBtn = $("#party-photo-remove", elements.modal);
        const nameInput = $("#party-name-input", elements.modal);
        if (hidden) hidden.value = "";
        if (preview) {
          preview.classList.remove("has-photo");
          preview.innerHTML = '<span class="avatar-3d-initials">' + esc(initials(nameInput ? nameInput.value : "")) + "</span>";
        }
        if (removeBtn) removeBtn.hidden = true;
        break;
      }
      case "open-party": activePartyId = target.dataset.id; render(); break;
      case "toggle-tx-sort":
        txSortOrder = txSortOrder === "desc" ? "asc" : "desc";
        renderDetail();
        break;
      case "back": activePartyId = null; render(); break;
      case "edit-party": if (party) openPartyForm(party); break;
      case "edit-party-photo": if (party) openQuickPhotoModal(party); break;
      case "payment-update": openTransactionForm("GOT", null, true); break;
      case "set-tx-type": {
        const form = $("#transaction-form", elements.modal);
        if (!form) break;
        const txType = target.dataset.txType === "GAVE" ? "GAVE" : "GOT";
        form.dataset.type = txType;
        $$(".tx-type-btn", form).forEach((btn) => btn.classList.toggle("active", btn.dataset.txType === txType));
        const submitBtn = $('button[type="submit"]', form);
        if (submitBtn) submitBtn.classList.toggle("magenta", txType === "GAVE");
        break;
      }
      case "open-settle": openSettleModal(); break;
      case "party-menu": {
        if (!party) break;
        const addr = party.address || party.village || "Not added";
        const phoneText = party.phone || "Not added";
        const notesText = party.notes || "No notes added";
        const bal = balanceOf(party);
        const dueAmt = bal < 0 ? roundMoney(Math.abs(bal)) : 0;
        const statusClass = bal < 0 ? "is-due" : "is-paid";
        const statusText = bal < 0 ? ("DUE " + money(bal)) : (bal > 0 ? ("PAID " + money(bal)) : "SETTLED");
        modal(
          "Customer Profile",
          '<div class="profile-sheet-hero ' + statusClass + '">' +
            avatarMarkup(party, "profile-hero-avatar") +
            '<div class="profile-hero-copy">' +
              '<strong>' + esc(party.name) + '</strong>' +
              '<span>' + svgIcon("mapPin", 13) + '<span>' + esc(addr) + '</span></span>' +
            '</div>' +
            '<span class="profile-hero-pill ' + statusClass + '">' + statusText + '</span>' +
          '</div>' +
          '<div class="profile-sheet-tiles">' +
            '<div class="profile-tile">' +
              '<span class="profile-tile-icon tone-blue" aria-hidden="true">' + svgIcon("phone", 16) + '</span>' +
              '<div class="profile-tile-copy"><small>Phone Number</small><span>' + esc(phoneText) + '</span></div>' +
              (party.phone ? '<button class="profile-tile-chip" type="button" data-action="call">Call</button>' : "") +
            '</div>' +
            '<div class="profile-tile">' +
              '<span class="profile-tile-icon tone-teal" aria-hidden="true">' + svgIcon("mapPin", 16) + '</span>' +
              '<div class="profile-tile-copy"><small>Village</small><span>' + esc(addr) + '</span></div>' +
            '</div>' +
            '<div class="profile-tile-pair">' +
              '<div class="profile-tile is-compact">' +
                '<span class="profile-tile-icon tone-indigo" aria-hidden="true">' + svgIcon("calendar", 15) + '</span>' +
                '<div class="profile-tile-copy"><small>Created Date</small><span>' + esc(dateTime(party.createdAt || party.updatedAt)) + '</span></div>' +
              '</div>' +
              '<div class="profile-tile is-compact">' +
                '<span class="profile-tile-icon tone-amber" aria-hidden="true">' + svgIcon("clock", 15) + '</span>' +
                '<div class="profile-tile-copy"><small>Last Updated</small><span>' + esc(dateTime(party.updatedAt)) + '</span></div>' +
              '</div>' +
            '</div>' +
            '<div class="profile-tile">' +
              '<span class="profile-tile-icon tone-violet" aria-hidden="true">' + svgIcon("note", 16) + '</span>' +
              '<div class="profile-tile-copy"><small>Notes</small><span>' + esc(notesText) + '</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="profile-sheet-section-label">ACCOUNT ACTIONS</div>' +
          '<div class="profile-sheet-actions">' +
            (dueAmt > 0 ? '<button class="settle-hero-btn ripple-btn" type="button" data-action="open-settle"><span class="settle-btn-icon" aria-hidden="true">' + svgIcon("checkCircle", 18) + '</span><span class="settle-btn-copy"><strong>Mark as Settled</strong><small>Clear ' + money(dueAmt) + ' full due</small></span><span class="settle-btn-pill">SETTLE</span></button>' : "") +
            '<button class="profile-action-row ripple-btn" type="button" data-action="edit-party-photo">' +
              '<span class="profile-action-icon tone-teal" aria-hidden="true"><span style="font-size:15px">📷</span></span>' +
              '<span class="profile-action-copy"><strong>Update Profile Photo</strong><small>Take photo from camera or upload image</small></span>' +
              '<span class="profile-action-arrow" aria-hidden="true">' + svgIcon("chevronRight", 16) + '</span>' +
            '</button>' +
            '<button class="profile-action-row ripple-btn" type="button" data-action="edit-party">' +
              '<span class="profile-action-icon tone-blue" aria-hidden="true">' + svgIcon("edit", 16) + '</span>' +
              '<span class="profile-action-copy"><strong>Edit Customer</strong><small>Update name, village, phone &amp; notes</small></span>' +
              '<span class="profile-action-arrow" aria-hidden="true">' + svgIcon("chevronRight", 16) + '</span>' +
            '</button>' +
            '<button class="profile-action-row ripple-btn" type="button" data-action="party-report">' +
              '<span class="profile-action-icon tone-teal" aria-hidden="true">' + svgIcon("report", 16) + '</span>' +
              '<span class="profile-action-copy"><strong>Export Report</strong><small>View &amp; save PDF statement</small></span>' +
              '<span class="profile-action-arrow" aria-hidden="true">' + svgIcon("chevronRight", 16) + '</span>' +
            '</button>' +
            '<button class="profile-action-row is-danger ripple-btn" type="button" data-action="delete-party">' +
              '<span class="profile-action-icon tone-red" aria-hidden="true">' + svgIcon("trash", 16) + '</span>' +
              '<span class="profile-action-copy"><strong>Delete Customer</strong><small>Remove profile and transaction history</small></span>' +
              '<span class="profile-action-arrow" aria-hidden="true">' + svgIcon("chevronRight", 16) + '</span>' +
            '</button>' +
          '</div>',
          false,
          "Account details & quick actions",
          "profile-sheet-backdrop"
        );
        break;
      }
      case "call":
        if (party && phoneDigits(party.phone)) window.location.href = "tel:" + encodeURIComponent(phoneDigits(party.phone));
        else if (party) { openPartyForm(party); notify("Add a phone number to call."); }
        break;
      case "reminder":
        if (party) {
          const number = whatsappPhone(party.phone);
          const url = number
            ? "https://wa.me/" + number + "?text=" + encodeURIComponent(reminderText(party))
            : "https://wa.me/?text=" + encodeURIComponent(reminderText(party));
          window.open(url, "_blank", "noopener,noreferrer");
        }
        break;
      case "sms":
        if (party) {
          if (!phoneDigits(party.phone)) { openPartyForm(party); notify("Add a phone number to send an SMS."); }
          else window.location.href = "sms:" + encodeURIComponent(phoneDigits(party.phone)) + "?body=" + encodeURIComponent(reminderText(party));
        }
        break;
      case "new-transaction": openTransactionForm(target.dataset.type, null, false); break;
      case "edit-transaction":
        if (party) {
          const tx = party.transactions.find((item) => item.id === target.dataset.id);
          if (tx) openTransactionForm(null, tx, false);
        }
        break;
      case "delete-transaction": deleteTransaction(); break;
      case "delete-party": deleteParty(); break;
      case "home": activePartyId = null; closeModal(); render(); break;
      case "more": openMore(); break;
      case "export": exportData(); break;
      case "import": closeModal(); elements.importFile.click(); break;
      case "confirm-delete-transaction": confirmDeleteTransaction(); break;
      case "confirm-delete-party": confirmDeleteParty(); break;
      case "confirm-import":
        if (pendingImportData) {
          state.parties = pendingImportData.parties;
          if (Array.isArray(pendingImportData.bills)) state.bills = pendingImportData.bills;
          pendingImportData = null;
          activePartyId = null;
          closeModal();
          commitChange("Backup imported and synced.");
        }
        break;
      case "new-ledger": openNewLedgerForm(); break;
      case "switch-ledger": switchLedger(target.dataset.id); break;
      case "bill-view":
        if (window.MHBillGenerator) window.MHBillGenerator.viewBillById(target.dataset.id);
        break;
      case "bill-print":
        if (window.MHBillGenerator) window.MHBillGenerator.printBillById(target.dataset.id);
        break;
      case "bill-pdf":
        if (window.MHBillGenerator) window.MHBillGenerator.pdfBillById(target.dataset.id);
        break;
      case "bill-delete":
        if (window.MHBillGenerator) window.MHBillGenerator.deleteBillPromptById(target.dataset.id);
        break;
      case "close-modal": closeModal(); break;
      default: break;
    }
  }

  function deleteTransaction() {
    const form = $("#transaction-form", elements.modal);
    const party = getParty();
    if (!form || !party) return;
    pendingTransactionDeleteId = form.dataset.editId;
    openConfirmation("Delete entry", "This transaction will be permanently removed and synced.", "confirm-delete-transaction", "DELETE ENTRY");
  }

  function confirmDeleteTransaction() {
    const party = getParty();
    if (!party || !pendingTransactionDeleteId) return;
    const remaining = party.transactions.filter((tx) => tx.id !== pendingTransactionDeleteId);
    const nextBalance = remaining.reduce((sum, item) => sum + (item.type === "GOT" ? item.amount : -item.amount), 0);
    if (nextBalance > 0) {
      pendingTransactionDeleteId = null;
      closeModal();
      notify("Cannot delete due entry: received payments cannot exceed due amount.", "warning");
      return;
    }
    party.transactions = remaining;
    pendingTransactionDeleteId = null;
    party.updatedAt = new Date().toISOString();
    closeModal();
    commitChange("Entry deleted and synced.");
  }

  function deleteParty() {
    if (!activePartyId) return;
    openConfirmation("Delete customer", "This customer record and all of its transactions will be removed and synced.", "confirm-delete-party", "DELETE CUSTOMER");
  }

  function confirmDeleteParty() {
    if (!activePartyId) return;
    state.parties = state.parties.filter((item) => item.id !== activePartyId);
    activePartyId = null;
    closeModal();
    commitChange("Customer deleted and synced.");
  }

  function openNewLedgerForm() {
    modal("Add a business account",
      '<form id="new-ledger-form"><label class="field">Account name<input name="name" maxlength="80" required placeholder="Enter business name"></label>' +
      '<button class="modal-primary" type="submit">CREATE ACCOUNT</button></form>');
  }

  function createLedger(name) {
    if (!name || !name.trim()) return;
    ensureLedgerList();
    syncActiveLedger();
    const ledger = { id: makeId("ledger"), businessName: name.trim(), parties: [] };
    state.ledgers.push(ledger);
    state.activeLedgerId = ledger.id;
    state.businessName = ledger.businessName;
    state.parties = [];
    state.activeTab = "customers";
    activePartyId = null;
    closeModal();
    commitChange("Account created and synced.");
  }

  function switchLedger(id) {
    ensureLedgerList();
    syncActiveLedger();
    const ledger = state.ledgers.find((item) => item.id === id);
    if (!ledger) return;
    state.activeLedgerId = ledger.id;
    state.businessName = ledger.businessName;
    state.parties = clone(ledger.parties || []);
    activePartyId = null;
    persistLocal();
    closeModal();
    render();
  }

  /* ===================== EVENT LISTENERS ===================== */
  elements.authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const username = elements.authUsername.value.trim();
    const token = elements.authToken.value.trim();
    const remember = elements.authRemember.getAttribute("aria-pressed") === "true";

    if (!username) {
      setAuthError("Username is required.");
      elements.authUsername.focus();
      return;
    }
    if (!token) {
      setAuthError("Access token is required.");
      elements.authToken.focus();
      return;
    }

    setAuthError("");
    elements.authSubmit.disabled = true;
    try {
      await completeLogin(username, token, remember);
    } catch (error) {
      setAuthError(error.message || "Sign in failed. Please check your credentials.");
    } finally {
      elements.authSubmit.disabled = false;
    }
  });

  document.addEventListener("pointerdown", (event) => {
    const btn = event.target.closest(".ripple-btn");
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.4;
    const ripple = document.createElement("span");
    ripple.className = "btn-ripple";
    ripple.style.width = size + "px";
    ripple.style.height = size + "px";
    ripple.style.left = ((event.clientX ? event.clientX - rect.left : rect.width / 2) - size / 2) + "px";
    ripple.style.top = ((event.clientY ? event.clientY - rect.top : rect.height / 2) - size / 2) + "px";
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 550);
  });

  document.addEventListener("click", (event) => {
    const villagePicker = $("#village-picker", elements.modal);
    if (villagePicker && !villagePicker.contains(event.target)) closeVillageOptions();

    const tab = event.target.closest("[data-tab]");
    if (tab) {
      state.activeTab = tab.dataset.tab;
      persistLocal();
      render();
      return;
    }

    const target = event.target.closest("[data-action]");
    if (target) {
      if (target.classList.contains("modal-backdrop") && event.target !== target) return;
      handleAction(target.dataset.action, target);
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches('[role="button"][data-action]')) {
      event.preventDefault();
      handleAction(event.target.dataset.action, event.target);
    }
    if (event.key === "Escape" && !closeVillageOptions()) closeModal();
  });

  elements.search.addEventListener("input", renderList);

  elements.modal.addEventListener("input", (event) => {
    const txForm = event.target.closest("#transaction-form");
    if (txForm) {
      const txErr = $("#tx-form-error", txForm);
      if (txErr) { txErr.textContent = ""; txErr.hidden = true; }
      const amtInput = $('input[name="amount"]', txForm);
      if (amtInput) amtInput.removeAttribute("aria-invalid");
      return;
    }
    const form = event.target.closest("#party-form");
    if (!form) return;
    if (event.target.id === "village-search") {
      $('input[name="village"]', form).value = "";
      const customField = $(".custom-village", form);
      const customInput = $('input[name="customVillage"]', form);
      customField.hidden = true;
      customInput.required = false;
      customInput.value = "";
      openVillageOptions(event.target.value);
    }
    showPartyFormError("", null);
  });

  elements.modal.addEventListener("focusin", (event) => {
    if (event.target.id === "village-search") {
      if (skipVillageFocusOpen) {
        skipVillageFocusOpen = false;
        return;
      }
      openVillageOptions("");
    }
  });

  elements.modal.addEventListener("focusout", (event) => {
    if (event.target.id === "party-phone") {
      const rawPhone = event.target.value;
      if (rawPhone.length > 0 && !isValidIndianMobile(rawPhone)) {
        const err = $("#phone-error", elements.modal);
        if (err) {
          err.textContent = "Please enter a valid 10-digit Indian mobile number";
          err.hidden = false;
        }
        event.target.setAttribute("aria-invalid", "true");
      }
    }
  });

  elements.modal.addEventListener("click", (event) => {
    if (event.target.id === "village-search") {
      const options = $("#village-options", elements.modal);
      if (options && options.hidden) openVillageOptions("");
    }
  });

  elements.modal.addEventListener("keydown", (event) => {
    const options = $("#village-options", elements.modal);
    if (event.target.id === "village-search") {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        if (options.hidden) openVillageOptions("");
        const first = $(".village-option", options);
        if (first) first.focus();
      } else if (event.key === "Enter" && !options.hidden) {
        event.preventDefault();
        const first = $(".village-option", options);
        if (first) first.click();
      }
      return;
    }
    const option = event.target.closest(".village-option");
    if (!option || !options) return;
    const items = $$(".village-option", options);
    const index = items.indexOf(option);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (index >= 0 && index + 1 < items.length) items[index + 1].focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (index > 0) items[index - 1].focus();
      else $("#village-search", elements.modal).focus();
    }
  });

  elements.modal.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target;

    if (form.id === "party-form") {
      const data = new FormData(form);
      const nameInput = $('input[name="name"]', form);
      const villageSearch = $("#village-search", form);
      const villageInput = $('input[name="village"]', form);
      const customVillageInput = $('input[name="customVillage"]', form);
      const name = nameInput.value.trim();
      const customVillage = customVillageInput.value.trim();

      if (!name) {
        showPartyFormError("Enter a customer name to continue.", nameInput);
        return;
      }

      const typedAddress = villageSearch.value.trim();
      if (!villageInput.value && !typedAddress) {
        showPartyFormError("", null);
        closeVillageOptions();
        skipVillageFocusOpen = true;
        showVillageError("Village is required", villageSearch);
        return;
      }
      if (villageInput.value === "Other" && !customVillage) {
        showPartyFormError("", null);
        closeVillageOptions();
        showVillageError("Village is required", customVillageInput);
        return;
      }

      const phoneInput = $("#party-phone", form);
      const rawPhone = String(data.get("phone") || "");
      if (rawPhone.length > 0 && !isValidIndianMobile(rawPhone)) {
        showPartyFormError("", null);
        showPhoneError("Please enter a valid 10-digit Indian mobile number", phoneInput);
        return;
      }

      const address = villageInput.value === "Other"
        ? customVillage
        : (villageInput.value || typedAddress);
      if (address) addVillageToList(address, true);

      const dueAmount = roundMoney(data.get("youWillGet"));
      const receiveAmount = roundMoney(data.get("youWillGive"));
      if (dueAmount < 0 || receiveAmount < 0) {
        showPartyFormError("Amounts cannot be negative.", $("#field-add-due", form));
        return;
      }
      const editing = Boolean(form.dataset.editId);
      const initDue = roundMoney(form.dataset.initDue);
      const initReceive = roundMoney(form.dataset.initReceive);
      const unchangedLegacyAdvance = editing && dueAmount === initDue && receiveAmount === initReceive;
      if (receiveAmount > dueAmount && !unchangedLegacyAdvance) {
        showPartyFormError("Received amount cannot be greater than due amount.", $("#field-receive", form));
        return;
      }

      const submitBtn = $("#party-submit-btn", form);
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.classList.add("is-loading");
      }

      const phone = rawPhone;
      const notes = String(data.get("notes") || "").trim();
      const rawPhoto = String(data.get("photo") || "").trim();
      const photo = isSafePhoto(rawPhoto) ? rawPhoto : "";
      const now = new Date().toISOString();

      setTimeout(() => {
        if (editing) {
          const party = state.parties.find((item) => item.id === form.dataset.editId);
          if (!party) return;
          party.name = name;
          party.phone = phone;
          party.photo = photo;
          party.address = address;
          party.village = address;
          party.notes = notes;
          party.updatedAt = now;

          const targetNet = roundMoney(receiveAmount - dueAmount);
          const currentNet = roundMoney(balanceOf(party));
          const delta = roundMoney(targetNet - currentNet);
          if (delta !== 0) {
            party.transactions.push({
              id: makeId("tx"),
              type: delta > 0 ? "GOT" : "GAVE",
              amount: Math.abs(delta),
              note: "Balance adjustment",
              timestamp: now
            });
          }
          closeModal();
          commitChange("Customer updated and synced.");
        } else {
          const transactions = [];
          if (dueAmount > 0) {
            transactions.push({ id: makeId("tx"), type: "GAVE", amount: dueAmount, note: "Opening due", timestamp: now });
          }
          if (receiveAmount > 0) {
            transactions.push({ id: makeId("tx"), type: "GOT", amount: receiveAmount, note: "Opening payment", timestamp: now });
          }
          const party = {
            id: makeId("cust"),
            type: activeType(),
            name,
            phone,
            photo,
            address,
            village: address,
            notes,
            createdAt: now,
            updatedAt: now,
            transactions
          };
          state.parties.push(party);
          closeModal();
          commitChange("Customer added and synced.");
        }
      }, 180);
    } else if (form.id === "transaction-form") {
      const data = new FormData(form);
      const amount = roundMoney(data.get("amount"));
      const rawDt = String(data.get("timestamp") || "");
      const parsedDate = new Date(rawDt);
      if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(parsedDate.getTime())) {
        const txErr = $("#tx-form-error", form);
        if (txErr) {
          txErr.textContent = "Enter a valid amount and date.";
          txErr.hidden = false;
        }
        const amtInput = $('input[name="amount"]', form);
        if (amtInput) { amtInput.setAttribute("aria-invalid", "true"); amtInput.focus(); }
        return;
      }
      const party = getParty();
      if (!party) return;
      const editing = Boolean(form.dataset.editId);
      const timestamp = !editing && rawDt === form.dataset.defaultDt
        ? new Date().toISOString()
        : parsedDate.toISOString();
      const tx = {
        id: editing ? form.dataset.editId : makeId("tx"),
        type: form.dataset.type === "GAVE" ? "GAVE" : "GOT",
        amount,
        note: String(data.get("note") || "").trim(),
        timestamp
      };
      const simulated = editing
        ? party.transactions.map((item) => (item.id === tx.id ? tx : item))
        : party.transactions.concat([tx]);
      const nextBalance = roundMoney(simulated.reduce((sum, item) => sum + (item.type === "GOT" ? item.amount : -item.amount), 0));
      if (nextBalance > 0) {
        const currentBal = balanceOf(party);
        const currentDue = currentBal < 0 ? roundMoney(Math.abs(currentBal)) : 0;
        const msg = !editing && tx.type === "GOT"
          ? (currentDue <= 0
              ? "No due balance available. Add a due amount first."
              : "Received amount cannot be greater than due balance (" + money(currentDue) + ").")
          : "Total received amount cannot be greater than total due amount.";
        const txErr = $("#tx-form-error", form);
        if (txErr) {
          txErr.textContent = msg;
          txErr.hidden = false;
        }
        const amtInput = $('input[name="amount"]', form);
        if (amtInput) { amtInput.setAttribute("aria-invalid", "true"); amtInput.focus(); }
        return;
      }
      if (editing) {
        const index = party.transactions.findIndex((item) => item.id === tx.id);
        if (index < 0) return;
        party.transactions[index] = tx;
      } else {
        party.transactions.push(tx);
      }
      party.updatedAt = new Date().toISOString();
      closeModal();
      commitChange(editing ? "Payment updated and synced." : "Payment recorded and synced.");
    } else if (form.id === "settle-form") {
      const party = getParty();
      if (!party) return;
      const balance = balanceOf(party);
      if (balance >= 0) {
        closeModal();
        notify("Account has no due balance.");
        return;
      }
      const dueAmount = roundMoney(Math.abs(balance));
      const note = String(new FormData(form).get("note") || "").trim() || "Full settlement";
      const now = new Date().toISOString();
      party.transactions.push({
        id: makeId("tx"),
        type: "GOT",
        amount: dueAmount,
        note,
        timestamp: now
      });
      party.updatedAt = now;
      closeModal();
      commitChange("Account settled! Balance cleared & synced.");
    } else if (form.id === "business-form") {
      const name = String(new FormData(form).get("businessName") || "").trim();
      if (!name) return;
      state.businessName = name;
      persistLocal();
      closeModal();
      render();
      notify("Business name updated.", "success");
    } else if (form.id === "new-ledger-form") {
      const name = String(new FormData(form).get("name") || "").trim();
      if (name) createLedger(name);
    }
  });

  elements.importFile.addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const imported = normalizeState(JSON.parse(await file.text()));
      pendingImportData = imported;
      openConfirmation("Import backup", "Replace current customer records with this backup and sync?", "confirm-import", "REPLACE & SYNC");
    } catch (error) {
      notify("Import failed: choose a valid JSON backup file.", "warning");
    } finally {
      event.target.value = "";
    }
  });

  /* ===================== STARTUP ===================== */
  function registerServiceWorker() {
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      let reloading = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloading) return;
        reloading = true;
        window.location.reload();
      });
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
        .then((reg) => {
          if (!reg || typeof reg.update !== "function") return;
          reg.update().catch(() => {});
          document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") {
              reg.update().catch(() => {});
            }
          });
        })
        .catch(() => {});
    }
  }

  async function init() {
    if (isIosDevice() && isStandaloneApp()) {
      document.body.classList.add("is-ios-standalone");
    }
    initTheme();
    initInstallSupport();
    elements.authEyeBtn.innerHTML = svgIcon("eye", 18);
    registerServiceWorker();

    try {
      const rawSession = sessionStorage.getItem(SESSION_KEY);
      if (rawSession) {
        const saved = JSON.parse(rawSession);
        if (saved && saved.username && saved.token) {
          await completeLogin(saved.username, saved.token, true);
          return;
        }
      }
    } catch (error) {
      clearSessionCredentials();
    }

    elements.authScreen.hidden = false;
    elements.app.hidden = true;
  }

  window.MHCashBridge = {
    getCustomers: () => state.parties.filter((p) => p.type === "customer"),
    getAllParties: () => state.parties.slice(),
    getPartyById: (id) => state.parties.find((p) => p.id === id) || null,
    getBills: () => (Array.isArray(state.bills) ? state.bills : []),
    balanceOf,
    roundMoney,
    money,
    esc,
    makeId,
    whatsappPhone,
    notify,
    openModal: modal,
    closeModal,
    saveBillAndUpdateDue: (billRecord) => {
      if (!Array.isArray(state.bills)) state.bills = [];
      let party = billRecord.customerId
        ? state.parties.find((p) => p.id === billRecord.customerId)
        : null;
      if (!party && billRecord.customerName) {
        const normBillName = String(billRecord.customerName).trim().toLowerCase();
        party = state.parties.find((p) => String(p.name || "").trim().toLowerCase() === normBillName) || null;
        if (party) billRecord.customerId = party.id;
      }
      state.bills.unshift(billRecord);

      if (party) {
        if (!Array.isArray(party.transactions)) party.transactions = [];
        const now = billRecord.createdAt || new Date().toISOString();
        const itemNames = (billRecord.items || []).map((i) => i.name + " x" + i.qty).join(", ");
        const billNet = roundMoney(billRecord.billTotal);
        const paidAmt = roundMoney(billRecord.paidAmount);

        if (billNet > 0) {
          party.transactions.push({
            id: makeId("tx"),
            type: "GAVE",
            amount: billNet,
            note: "Bill " + billRecord.invoiceNo + (itemNames ? " · " + itemNames.slice(0, 120) : ""),
            timestamp: now
          });
        }
        if (paidAmt > 0) {
          party.transactions.push({
            id: makeId("tx"),
            type: "GOT",
            amount: paidAmt,
            note: "Bill " + billRecord.invoiceNo + " paid (" + (billRecord.paymentMethod || "Cash") + ")",
            timestamp: now
          });
        }
        party.updatedAt = now;
      }

      commitChange("Bill " + billRecord.invoiceNo + " saved & synced.");
    },
    deleteBillById: (billId) => {
      if (!Array.isArray(state.bills)) return false;
      const before = state.bills.length;
      state.bills = state.bills.filter((b) => b.id !== billId);
      if (state.bills.length !== before) {
        commitChange("Bill deleted from history & synced.");
        return true;
      }
      return false;
    }
  };

  init();
})();
