(function () {
  "use strict";

  const api = window.SeemaxApi;
  const config = window.SEEMAX_APP_CONFIG;
  const $ = (id) => document.getElementById(id);
  const state = { route: "dashboard", data: null, loading: false, search: "", filterStatus: "", practiceQuery: "", practiceSort: "", practiceDirection: "desc", practicePage: 1, clientSort: "", clientDirection: "asc", clientPage: 1, practiceLayout: "", documentFolderId: "", settingsTab: "general", catalogTab: "LEDWALL", activityMonth: "", offlinePlannerOnly: false };
  let installPrompt = null;
  let heldDocumentId = "";
  let documentHoldTimer = null;
  let documentHoldStart = null;
  let pendingDocumentFolderId = "";
  let pendingDocumentFile = null;
  let clientToolsPromise = null;
  const uploadState = { batches: new Map(), expanded: false };
  const saveProgressState = { items: new Map() };
  const tutorialState = { active: false, index: 0, steps: [], previousRoute: "dashboard" };
  let pendingWelcomeMessage = false;
  let pendingPatchNotesMessage = false;
  let pendingMessageAcknowledgement = null;
  let profileBoardDraft = [];
  let deferredRouteRender = false;
  let loadingProgressTimer = 0;
  let loadingProgressHideTimer = 0;
  let loadingProgressValue = 0;
  const CONNECTION_RETRY_DELAYS_MS = [1200, 3500, 8000, 20000, 60000];
  let pageHiddenAt = 0;
  let resumeSyncPromise = null;
  let resumeRetryTimer = 0;
  let resumeRetryAttempt = 0;
  let lastResumeSyncAt = 0;
  let connectionRecoveryActive = false;
  let pendingPlannerImport = null;
  let offlinePlannerNoticeShown = false;
  const LOCAL_SQP_PRACTICES_PREFIX = "SEEMAX_LOCAL_SQP_PRACTICES_V1_";

  const NAV = [
    { id: "dashboard", icon: "🏠", label: "Dashboard", sub: "Panoramica" },
    { id: "practices", icon: "📋", label: "Pratiche", sub: "Pipeline commerciale" },
    { id: "clients", icon: "👥", label: "Clienti", sub: "Anagrafiche e contatti" },
    { id: "catalog", icon: "🖥️", label: "Catalogo", sub: "Prodotti e listini" },
    { id: "planner", icon: "🧮", label: "Quotation Planner", sub: "Preventivi multiprodotto" },
    { id: "documents", icon: "🗂️", label: "Documenti", sub: "PDF e allegati" },
    { id: "activities", icon: "✅", label: "Attività", sub: "Scadenze operative" },
    { id: "rankings", icon: "🏆", label: "Classifiche", sub: "Risultati e profili" },
    { id: "users", icon: "👤", label: "Agenti", sub: "Accessi e ruoli", adminOnly: true },
    { id: "settings", icon: "⚙️", label: "Impostazioni", sub: "Azienda e database", adminOnly: true }
  ];

  const ROUTE_META = {
    dashboard: ["Dashboard", "Panoramica commerciale e operativa"],
    practices: ["Pratiche", "Gestisci il percorso dal contatto all’installazione"],
    clients: ["Clienti", "Anagrafiche, contatti e storico commerciale"],
    catalog: ["Catalogo prodotti", "Ledwall, Croci, LED speciali e Schermi LCD"],
    planner: ["Seemax Quotation Planner", "Prodotti e operazioni commerciali"],
    documents: ["Documenti", "Preventivi, contratti e allegati collegati"],
    activities: ["Attività", "Scadenze, telefonate e appuntamenti"],
    rankings: ["Classifiche", "Risultati e profili degli utenti Seemax"],
    users: ["Agenti e accessi", "Profili, ruoli e stato degli account"],
    settings: ["Impostazioni", "Configurazione generale del gestionale"],
    profile: ["Il mio profilo", "Risultati, presentazione personale e bacheca trofei"]
  };

  const STATUSES = ["Inserita", "Accettata", "Sospesa", "Bocciata", "Completata"];
  const FINANCE = ["Da definire", "Grenke", "IFIS", "Acquisto diretto", "Altro"];
  const PROFILE_THEMES = [
    { id: "gradient", label: "Gradiente", description: "Dinamico e professionale" },
    { id: "classic", label: "Classico", description: "Pulito e istituzionale" },
    { id: "spotlight", label: "Spotlight", description: "Luminoso e moderno" },
    { id: "minimal", label: "Minimal", description: "Chiaro ed essenziale" }
  ];
  const PROFILE_COLORS = [
    { value: "#0B5EC4", label: "Blu Seemax" },
    { value: "#6D28D9", label: "Viola" },
    { value: "#047857", label: "Smeraldo" },
    { value: "#B42318", label: "Rubino" },
    { value: "#A66F00", label: "Oro" },
    { value: "#334155", label: "Ardesia" }
  ];
  const PROFILE_ICONS = [
    { value: "", label: "Iniziali" },
    { value: "👤", label: "Profilo" },
    { value: "💼", label: "Business" },
    { value: "🚀", label: "Crescita" },
    { value: "🏆", label: "Traguardi" },
    { value: "🧠", label: "Strategia" },
    { value: "🎯", label: "Obiettivi" },
    { value: "⚡", label: "Energia" },
    { value: "🖥️", label: "Ledwall" }
  ];
  const ENTITY_LABELS = { practices: "pratica", clients: "cliente", products: "prodotto", documents: "documento", activities: "attività", users: "agente" };
  const PRACTICE_DOCUMENTS = {
    NOLEGGIO: [
      ["documento_identita", "Documento di Identità"],
      ["tessera_sanitaria", "Tessera Sanitaria"],
      ["visura", "Visura"],
      ["altra_documentazione", "Altra Documentazione"]
    ],
    LEASING: [
      ["documento_identita", "Documento di Identità"],
      ["tessera_sanitaria", "Tessera Sanitaria"],
      ["preventivo_seemax", "Preventivo Seemax"],
      ["preventivo_ifis", "Preventivo IFIS (interno)"],
      ["visura", "Visura"],
      ["altra_documentazione", "Altra Documentazione"]
    ]
  };
  const TECH_SPECS = {
    "P2.5": ["Pixel pitch: 2.5", "Certificazione: CCC/CE/ROHS", "Modalità: Indoor / Outdoor", "Densità pixel: 160.000 pixel/m²", "LED: SMD1415", "Cabinet: Alluminio Rental", "Dimensioni cabinet: 0.64×0.64 m", "Peso cabinet: 4 kg / 6,3 kg", "Scala di grigi: 16384", "Temperatura: da -20° a +60°", "Protezione: IP65", "Consumo medio: 350 W/m²", "Consumo massimo: 700 W/m²", "Vita media: oltre 100.000 ore", "Visibilità: 2,5 m", "Luminosità: 4500–5000 cd/m²", "Refresh: 1920–3840 Hz"],
    "P3": ["Pixel pitch: 3", "Certificazione: CCC/CE/ROHS", "Modalità: Indoor / Outdoor", "Densità pixel: 110.592 pixel/m²", "LED: SMD1921", "Cabinet: Alluminio Rental", "Dimensioni cabinet: 0.57×0.57 m", "Peso cabinet: 9,5 kg", "Scala di grigi: 16384", "Temperatura: da -20° a +60°", "Protezione: IP65", "Consumo medio: 300 W/m²", "Consumo massimo: 700 W/m²", "Vita media: oltre 100.000 ore", "Visibilità: 3 m", "Luminosità: 5000–5500 cd/m²", "Refresh: 1920–3840 Hz"],
    "P3.91": ["Certificazione: CCC/CE/ROHS", "Modalità: Indoor / Outdoor", "Densità pixel: 65.536 pixel/m²", "LED: SMD1921", "Cabinet: Alluminio Rental", "Peso cabinet: 4 kg / 6,3 kg", "Scala di grigi: 16", "Temperatura: da -10° a +45°", "Protezione: IP65", "Consumo medio: 230 W/m²", "Consumo massimo: 800 W/m²", "Vita media: oltre 100.000 ore", "Visibilità: 3–4 m", "Luminosità: 4000–6000 cd/m²", "Refresh: 1920–3840 Hz"],
    "P4": ["Pixel pitch: 4", "Certificazione: CCC/CE/ROHS", "Modalità: Indoor / Outdoor", "Densità pixel: 62.500 pixel/m²", "LED: SMD1921", "Cabinet: Alluminio Rental", "Dimensioni cabinet: 0.96×0.96 m", "Peso cabinet: 9 kg / 11 kg", "Scala di grigi: 16", "Temperatura: da -20° a +60°", "Protezione: IP65", "Consumo medio: 280 W/m²", "Consumo massimo: 800 W/m²", "Vita media: oltre 100.000 ore", "Visibilità: 4 m", "Luminosità: 4500–5000 cd/m²", "Refresh: 1920–3840 Hz"]
  };
  const CATALOG_TABS = [
    { id: "LEDWALL", label: "Ledwall", icon: "▦" },
    { id: "ALTRI_LED", label: "Croci ed Altri Led", icon: "✚" },
    { id: "LCD", label: "Schermi LCD", icon: "▣" }
  ];

  function productCatalogTab(product) {
    const explicit = String((product || {}).catalogo_tab || "").trim().toUpperCase();
    if (["LEDWALL", "ALTRI_LED", "LCD"].includes(explicit)) return explicit;
    const source = `${(product || {}).id || ""} ${(product || {}).nome || ""} ${(product || {}).categoria || ""}`.toLowerCase();
    if (/lcd|totem/.test(source)) return "LCD";
    if (/croce|cross|floor|transparent/.test(source)) return "ALTRI_LED";
    return "LEDWALL";
  }

  function productCalculationMode(product) {
    const explicit = String((product || {}).tipo_calcolo || "").trim().toUpperCase();
    if (["MODULARE", "MODULARE_ESATTO", "UNITA"].includes(explicit)) return explicit;
    const source = `${(product || {}).id || ""} ${(product || {}).nome || ""}`.toLowerCase();
    if (/floor|transparent/.test(source)) return "MODULARE_ESATTO";
    if (productCatalogTab(product) === "LCD" || /croce|cross/.test(source)) return "UNITA";
    return "MODULARE";
  }

  function productInventoryUnit(product, quantity = 2) {
    const pieces = String((product || {}).unita_magazzino || "").trim().toUpperCase() === "PEZZI";
    if (pieces) return Number(quantity) === 1 ? "pezzo" : "pezzi";
    return "cabinet";
  }

  function productFormatLabel(product) {
    const explicit = String((product || {}).formato_label || "").trim();
    if (explicit) return explicit;
    const x = Number((product || {}).cabX || 0);
    const y = Number((product || {}).cabY || 0);
    return x > 0 && y > 0 ? `${x}×${y} cm` : "Formato non indicato";
  }

  function productOptionLabel(product) {
    if (product.unifiedP391) return `${product.nome} · composizione automatica 50×100 + 50×50 cm`;
    const mode = productCalculationMode(product);
    if (mode === "UNITA") return `${product.nome} · articolo a quantità`;
    return `${product.nome} · ${mode === "MODULARE_ESATTO" ? "modulo" : "cabinet"} ${productFormatLabel(product)}`;
  }

  function exactMultiple(value, step) {
    const ratio = Number(value) / Number(step);
    return Number.isFinite(ratio) && Math.abs(ratio - Math.round(ratio)) < 0.000001;
  }

  function snapUpToStep(value, step) {
    const numeric = Number(value);
    const unit = Number(step);
    if (!Number.isFinite(numeric) || !Number.isFinite(unit) || numeric <= 0 || unit <= 0) return unit || numeric;
    return Math.max(unit, Math.ceil((numeric - 1e-8) / unit) * unit);
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
  }

  function euros(value) {
    return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(Number(value || 0));
  }

  function dateIt(value) {
    if (!value) return "—";
    const date = new Date(String(value).length === 10 ? value + "T12:00:00" : value);
    return Number.isNaN(date.getTime()) ? esc(value) : date.toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" });
  }

  function createdTimestamp(record) {
    const raw = String((record || {}).creatoIl || (record || {}).aggiornatoIl || "").trim();
    const parsed = Date.parse(raw.length === 10 ? `${raw}T12:00:00` : raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function compactPagination(pageCount, currentPage, attribute) {
    const pages = pageCount <= 4 ? Array.from({ length: pageCount }, (_, index) => index + 1) : [1, 2, 3, "ellipsis", pageCount];
    return pages.map((page) => page === "ellipsis"
      ? `<span class="pagination-ellipsis" aria-hidden="true">…</span>`
      : `<button class="${page === currentPage ? "active" : ""}" ${attribute}="${page}" aria-label="Pagina ${page}">${page}</button>`).join("");
  }

  function resetListingStateForSession() {
    const admin = api.isAdmin();
    state.practiceSort = admin ? "created" : "numero";
    state.practiceDirection = "desc";
    state.practicePage = 1;
    state.clientSort = admin ? "created" : "name";
    state.clientDirection = admin ? "desc" : "asc";
    state.clientPage = 1;
  }

  function initials(name) {
    return String(name || "S").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  }

  function profileAppearance(user) {
    const theme = PROFILE_THEMES.some((item) => item.id === String((user || {}).tema_profilo || "")) ? String(user.tema_profilo) : "gradient";
    const requestedColor = String((user || {}).colore_profilo || "").toUpperCase();
    const color = PROFILE_COLORS.some((item) => item.value === requestedColor) ? requestedColor : PROFILE_COLORS[0].value;
    const requestedIcon = String((user || {}).icona_profilo || "");
    const icon = PROFILE_ICONS.some((item) => item.value === requestedIcon) ? requestedIcon : "";
    const rgb = color.slice(1).match(/.{2}/g).map((part) => parseInt(part, 16)).join(",");
    return { theme, color, icon, rgb };
  }

  const profilePhotoCache = new Map();
  const pendingProfilePhotos = new Set();

  function validProfilePhoto(value) {
    return typeof value === "string" && value.length <= 24023 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
  }

  function profileAvatarContent(user, fallback, draft) {
    const revision = String(user.foto_profilo_rev || "");
    const photo = draft === undefined ? profilePhotoCache.get(revision) : draft;
    if (photo) return `<img class="agent-profile-photo" src="${esc(photo)}" alt="" decoding="async">`;
    if (revision && draft === undefined) {
      return `<span data-avatar-revision="${esc(revision)}" data-avatar-user="${esc(user.username)}">${esc(fallback)}</span>`;
    }
    return esc(fallback);
  }

  function paintProfilePhoto(node) {
    const photo = profilePhotoCache.get(node.dataset.avatarRevision);
    if (!photo) return false;
    const image = document.createElement("img");
    image.className = "agent-profile-photo";
    image.alt = "";
    image.decoding = "async";
    image.src = photo;
    node.replaceWith(image);
    return true;
  }

  async function loadProfilePhotos(root) {
    const needed = new Map();
    for (const node of root.querySelectorAll("[data-avatar-revision]")) {
      const revision = node.dataset.avatarRevision;
      if (!paintProfilePhoto(node) && !pendingProfilePhotos.has(revision)) needed.set(revision, node.dataset.avatarUser);
    }
    const entries = Array.from(needed);
    for (const [revision] of entries) pendingProfilePhotos.add(revision);
    for (let start = 0; start < entries.length; start += 8) {
      const batch = new Map(entries.slice(start, start + 8));
      try {
        const photos = await api.getProfilePhotos(Array.from(batch.values()));
        for (const item of photos) {
          if (batch.get(item.revision) === item.username && validProfilePhoto(item.photo)) profilePhotoCache.set(item.revision, item.photo);
        }
        document.querySelectorAll("[data-avatar-revision]").forEach(paintProfilePhoto);
      } catch (_) {
        // La classifica resta utilizzabile con le iniziali anche durante una riconnessione.
      } finally {
        for (const revision of batch.keys()) pendingProfilePhotos.delete(revision);
      }
    }
  }

  async function makeProfilePhoto(file) {
    const supported = file.type ? ["image/jpeg", "image/png", "image/webp"].includes(file.type.toLowerCase()) : /\.(jpe?g|png|webp)$/i.test(file.name);
    if (!supported) throw new Error("Scegli una foto JPG, PNG o WebP.");
    if (!file.size || file.size > 12 * 1024 * 1024) throw new Error("Scegli un’immagine fino a 12 MB.");
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Impossibile leggere l’immagine. Prova con un altro file."));
        img.src = url;
      });
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      if (!side) throw new Error("L’immagine è vuota.");
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 192;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 192, 192);
      ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 192, 192);
      for (const quality of [0.86, 0.72, 0.55, 0.38, 0.22]) {
        const data = canvas.toDataURL("image/jpeg", quality);
        if (validProfilePhoto(data)) return data;
      }
      throw new Error("Impossibile ridimensionare la foto. Prova con un altro file.");
    } finally { URL.revokeObjectURL(url); }
  }

  async function selectProfilePhoto(input) {
    const form = input.form;
    const file = input.files[0];
    if (!file) return;
    const job = Symbol();
    form.photoJob = job;
    const submit = form.querySelector('[type="submit"]');
    const status = form.querySelector("[data-photo-status]");
    submit.disabled = true;
    status.textContent = "Preparazione dell’anteprima…";
    try {
      const photo = await makeProfilePhoto(file);
      if (!form.isConnected || form.photoJob !== job) return;
      form.photoDraft = photo;
      status.textContent = "Foto pronta. Premi Salva profilo per applicarla.";
    } catch (error) {
      if (form.isConnected && form.photoJob === job) status.textContent = error.message;
    } finally {
      if (form.isConnected && form.photoJob === job) {
        form.photoJob = null;
        submit.disabled = false;
        input.value = "";
        updateProfileCustomizerPreview();
      }
    }
  }

  function removeProfilePhoto() {
    const form = $("profileForm");
    if (!form) return;
    form.photoJob = null;
    form.photoDraft = "";
    form.querySelector('[type="submit"]').disabled = false;
    form.querySelector("#profilePhotoFile").value = "";
    form.querySelector("[data-photo-status]").textContent = "Foto rimossa dall’anteprima. Premi Salva profilo per confermare.";
    updateProfileCustomizerPreview();
  }

  function profileDisplayName(user, session) {
    return String((user || {}).nome_profilo || (user || {}).nome_visualizzato || (user || {}).displayName || (session || {}).displayName || (session || {}).username || "Utente");
  }

  function slug(value) {
    return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function badge(value) {
    const cls = slug(value || "neutro");
    return `<span class="status-badge status-${cls}">${esc(value || "—")}</span>`;
  }

  function recordSyncBadge(record) {
    const syncState = String(record && record.__sync_state || "").toUpperCase();
    if (syncState === "PENDING") return `<span class="record-sync-badge pending">↻ SINCRONIZZAZIONE</span>`;
    if (syncState === "FAILED") return `<span class="record-sync-badge failed" title="${esc(record.__sync_error || "Salvataggio da verificare")}">! DA VERIFICARE</span>`;
    return "";
  }

  function paintLoadingProgress(value, detail) {
    const percent = Math.max(0, Math.min(100, Math.round(Number(value || 0))));
    const layer = $("loadingLayer");
    const bar = $("loadingProgressBar");
    const number = $("loadingProgressPercent");
    const detailNode = $("loadingProgressDetail");
    loadingProgressValue = percent;
    if (bar) bar.style.width = `${percent}%`;
    if (number) number.textContent = `${percent}%`;
    if (detailNode && detail) detailNode.textContent = detail;
    if (layer) layer.setAttribute("aria-valuenow", String(percent));
  }

  function loadingPhase(value) {
    if (value < 22) return "Preparazione della sessione…";
    if (value < 48) return "Collegamento al database condiviso…";
    if (value < 72) return "Lettura di clienti, pratiche e catalogo…";
    if (value < 91) return "Preparazione dell’interfaccia…";
    return "Ultimi controlli…";
  }

  function setLoading(active, text, progress) {
    const layer = $("loadingLayer");
    if (!layer) return;
    clearTimeout(loadingProgressHideTimer);
    const label = $("loadingProgressTitle") || layer.querySelector("strong");
    if (active) {
      const wasActive = state.loading;
      state.loading = true;
      layer.classList.remove("is-hidden");
      if (label && text) label.textContent = text;
      if (!wasActive) paintLoadingProgress(progress === undefined ? 7 : progress, loadingPhase(progress === undefined ? 7 : progress));
      else if (progress !== undefined) paintLoadingProgress(progress, loadingPhase(progress));
      if (!loadingProgressTimer) {
        loadingProgressTimer = window.setInterval(() => {
          if (!state.loading || loadingProgressValue >= 92) return;
          const increment = loadingProgressValue < 45 ? 3 : loadingProgressValue < 75 ? 2 : 1;
          paintLoadingProgress(Math.min(92, loadingProgressValue + increment), loadingPhase(loadingProgressValue + increment));
        }, 420);
      }
      return;
    }
    state.loading = false;
    clearInterval(loadingProgressTimer);
    loadingProgressTimer = 0;
    paintLoadingProgress(100, "Operazione completata");
    loadingProgressHideTimer = window.setTimeout(() => {
      if (!state.loading) layer.classList.add("is-hidden");
    }, 180);
  }

  function toast(message, tone = "success") {
    if (tone === "danger") haptic("error");
    const item = document.createElement("div");
    item.className = `toast ${tone}`;
    item.innerHTML = `<span>${tone === "success" ? "✓" : tone === "danger" ? "!" : "i"}</span><strong>${esc(message)}</strong>`;
    $("toastRoot").appendChild(item);
    setTimeout(() => item.classList.add("show"), 20);
    setTimeout(() => { item.classList.remove("show"); setTimeout(() => item.remove(), 250); }, 3500);
  }

  function backgroundProgressDescriptor(kind, entity, record) {
    const value = record || {};
    if (kind === "delete") {
      const descriptions = {
        clients: { article: "il", entityName: "cliente", itemLabel: "Cliente", fallback: "Cliente selezionato" },
        practices: { article: "la", entityName: "pratica", itemLabel: "Pratica", fallback: "Pratica selezionata" },
        documents: { article: "il", entityName: "file", itemLabel: "File", fallback: "File caricato" }
      };
      const current = descriptions[entity] || { article: "l’", entityName: "elemento", itemLabel: "Elemento", fallback: "Elemento selezionato" };
      const name = entity === "clients"
        ? value.ragioneSociale
        : entity === "practices" ? (value.numero || value.cliente)
          : entity === "documents" ? (value.nome || value.file_name) : (value.nome || value.id);
      return {
        itemLabel: current.itemLabel,
        name: String(name || current.fallback).trim(),
        activeTitle: `Sto eliminando ${current.article} ${current.entityName}…`,
        completeTitle: "Eliminazione completata",
        initialPhase: "Preparazione dell’eliminazione…",
        successPhase: "Eliminazione confermata dal database"
      };
    }
    if (kind === "inventory") {
      const operation = String(value.operazione || value.operation || "CARICO").toUpperCase() === "SCARICO" ? "SCARICO" : "CARICO";
      const quantity = Math.max(0, Number(value.quantita || value.quantity || 0));
      const product = String(value.product_name || value.prodotto || value.nome || value.product_id || "Prodotto selezionato").trim();
      const unitLabel = String(value.unit_label || "unità");
      return {
        itemLabel: operation === "CARICO" ? "Carico merce" : "Scarico merce",
        name: `${product}${quantity ? ` · ${quantity} ${unitLabel}` : ""}`,
        activeTitle: operation === "CARICO" ? "Sto caricando la merce…" : "Sto scaricando la merce…",
        completeTitle: operation === "CARICO" ? "Carico completato" : "Scarico completato",
        initialPhase: "Preparazione del movimento…",
        successPhase: "Giacenza confermata dal database"
      };
    }
    if (kind === "quotation") {
      const quoteId = String(value.id_preventivo || value.numero || value.id || "Nuovo preventivo").trim();
      const client = String(value.cliente || value.cliente_visibile || value.cliente_azienda || "").trim();
      return {
        itemLabel: "Preventivo",
        name: client ? `${quoteId} · ${client}` : quoteId,
        activeTitle: "Sto salvando il preventivo…",
        completeTitle: "Preventivo salvato",
        initialPhase: "Preparazione del salvataggio…",
        successPhase: "Preventivo confermato dal database"
      };
    }
    if (kind === "upload") {
      return {
        itemLabel: "Documento",
        name: String(value.nome || value.file_name || "Nuovo documento").trim(),
        activeTitle: "Sto caricando il documento…",
        completeTitle: "Documento caricato",
        initialPhase: "Preparazione locale del file…",
        successPhase: "Documento confermato nel database"
      };
    }
    if (entity === "documents") {
      return {
        itemLabel: "Documento",
        name: String(value.nome || value.file_name || "Documento").trim(),
        activeTitle: "Sto salvando il documento…",
        completeTitle: "Documento salvato",
        initialPhase: "Preparazione del salvataggio…",
        successPhase: "Documento confermato dal database"
      };
    }
    const practice = entity === "practices";
    return {
      itemLabel: practice ? "Pratica" : "Cliente",
      name: String(practice ? (value.numero || value.cliente || "Nuova pratica") : (value.ragioneSociale || "Nuovo cliente")).trim(),
      activeTitle: practice ? "Sto caricando la pratica…" : "Sto caricando il cliente…",
      completeTitle: "Salvataggio completato",
      initialPhase: "Preparazione del salvataggio…",
      successPhase: "Salvataggio confermato dal database"
    };
  }

  function backgroundProgressPhase(item, progress) {
    if (item.kind === "delete") {
      if (progress < 34) return "Invio della richiesta di eliminazione…";
      if (progress < 62) return "Eliminazione dal database…";
      if (progress < 82) return "Attesa della conferma…";
      return "Verifica finale dell’eliminazione…";
    }
    if (item.kind === "inventory") {
      if (progress < 34) return "Invio del movimento al database…";
      if (progress < 62) return "Aggiornamento della giacenza…";
      if (progress < 82) return "Attesa della conferma…";
      return "Verifica finale del magazzino…";
    }
    if (item.kind === "quotation") {
      if (progress < 34) return "Invio protetto del preventivo…";
      if (progress < 62) return "Registrazione nell’archivio…";
      if (progress < 82) return "Attesa della conferma…";
      return "Verifica finale del preventivo…";
    }
    if (item.kind === "upload") {
      if (progress < 34) return "Trasferimento del file a Google Drive…";
      if (progress < 62) return "Verifica del file caricato…";
      if (progress < 82) return "Registrazione del documento…";
      return "Attesa della conferma finale…";
    }
    if (progress < 34) return "Invio dei dati al database…";
    if (progress < 62) return "Elaborazione del salvataggio…";
    if (progress < 82) return "Attesa della conferma…";
    return "Verifica finale del salvataggio…";
  }

  function startBackgroundProgress(kind, entity, record) {
    const id = `save-progress-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const descriptor = backgroundProgressDescriptor(kind, entity, record);
    const item = {
      id,
      kind,
      entity,
      recordId: String((record || {}).id || (record || {}).id_preventivo || (record || {}).username || ""),
      ...descriptor,
      progress: 9,
      phase: descriptor.initialPhase,
      status: "active",
      startedAt: Date.now(),
      timer: 0
    };
    item.timer = window.setInterval(() => {
      if (item.status !== "active") return;
      item.progress = Math.min(92, item.progress + Math.max(0.7, (92 - item.progress) * 0.085));
      item.phase = backgroundProgressPhase(item, item.progress);
      renderSaveProgressCenter();
    }, 360);
    saveProgressState.items.set(id, item);
    renderSaveProgressCenter();
    return id;
  }

  function startSaveProgress(entity, record) {
    return startBackgroundProgress("save", entity, record);
  }

  function startDeleteProgress(entity, record) {
    return startBackgroundProgress("delete", entity, record);
  }

  function startInventoryProgress(payload, product) {
    return startBackgroundProgress("inventory", "inventory", {
      ...(payload || {}),
      product_name: (product || {}).nome || (product || {}).sku || (payload || {}).product_id || "Prodotto selezionato",
      unit_label: String((product || {}).unita_magazzino || "").toUpperCase() === "PEZZI" ? (Number((payload || {}).quantita) === 1 ? "pezzo" : "pezzi") : "cabinet"
    });
  }

  function startQuotationProgress(record) {
    return startBackgroundProgress("quotation", "quotes", record);
  }

  function startDocumentUploadProgress(record) {
    return startBackgroundProgress("upload", "documents", record);
  }

  function hasActiveBackgroundProgress(kind, entity, recordId) {
    return Array.from(saveProgressState.items.values()).some((item) =>
      item.status === "active" && item.kind === kind && item.entity === entity && String(item.recordId || "") === String(recordId || "")
    );
  }

  function updateSaveProgress(id, phase) {
    const item = saveProgressState.items.get(id);
    if (!item || item.status !== "active") return;
    item.phase = phase || item.phase;
    item.progress = Math.max(item.progress, 18);
    renderSaveProgressCenter();
  }

  function settleBackgroundProgress(id, status, record, errorMessage = "") {
    const item = saveProgressState.items.get(id);
    if (!item || item.status !== "active") return;
    window.clearInterval(item.timer);
    item.timer = 0;
    item.status = status;
    if (record) item.name = backgroundProgressDescriptor(item.kind, item.entity, record).name || item.name;
    item.progress = status === "complete" ? 100 : Math.max(12, Math.min(100, item.progress));
    item.phase = status === "complete" ? item.successPhase : (errorMessage || "Operazione non confermata");
    renderSaveProgressCenter();
    window.setTimeout(() => {
      const current = saveProgressState.items.get(id);
      if (!current || current.status === "active") return;
      saveProgressState.items.delete(id);
      renderSaveProgressCenter();
    }, status === "complete" ? 2600 : 7000);
  }

  function settleSaveProgress(id, status, record, errorMessage = "") {
    settleBackgroundProgress(id, status, record, errorMessage);
  }

  function completeSaveProgress(id, record) {
    if (id) settleSaveProgress(id, "complete", record);
  }

  function failSaveProgress(id, record, error) {
    if (!id) return;
    const message = String(error && error.message || error || "Salvataggio non riuscito.");
    settleSaveProgress(id, "failed", record, message);
  }

  function completeBackgroundProgress(id, record) {
    if (id) settleBackgroundProgress(id, "complete", record);
  }

  function failBackgroundProgress(id, record, error) {
    if (!id) return;
    const message = String(error && error.message || error || "Operazione non riuscita.");
    settleBackgroundProgress(id, "failed", record, message);
  }

  window.SeemaxBackgroundOperations = {
    startQuotation: (record) => startQuotationProgress(record || {}),
    update: (id, phase) => updateSaveProgress(id, phase),
    complete: (id, record) => completeBackgroundProgress(id, record || {}),
    fail: (id, record, error) => failBackgroundProgress(id, record || {}, error)
  };

  function renderSaveProgressCenter() {
    const center = $("saveProgressCenter");
    if (!center) return;
    const items = Array.from(saveProgressState.items.values());
    center.classList.toggle("is-hidden", !items.length);
    if (!items.length) return;
    const active = items.filter((item) => item.status === "active");
    const failed = items.filter((item) => item.status === "failed");
    const primary = active[active.length - 1] || failed[failed.length - 1] || items[items.length - 1];
    const progressItems = active.length ? active : items;
    const progress = Math.round(progressItems.reduce((total, item) => total + Number(item.progress || 0), 0) / Math.max(1, progressItems.length));
    center.classList.toggle("multiple", items.length > 1);
    center.classList.toggle("complete", !active.length && !failed.length);
    center.classList.toggle("failed", !active.length && failed.length > 0);
    $("saveProgressIcon").textContent = active.length ? "↻" : failed.length ? "!" : "✓";
    $("saveProgressTitle").textContent = active.length > 1
      ? `${active.length} operazioni in corso…`
      : active.length ? primary.activeTitle
        : failed.length ? "Operazione da verificare" : primary.completeTitle;
    $("saveProgressSubtitle").textContent = `${primary.name} · ${primary.phase}`;
    $("saveProgressPercent").textContent = `${progress}%`;
    $("saveProgressBar").style.width = `${progress}%`;
    $("saveProgressTrack").setAttribute("aria-valuenow", String(progress));
    $("saveProgressItems").innerHTML = items.map((item) => {
      const icon = item.status === "active" ? "↻" : item.status === "failed" ? "!" : "✓";
      const status = item.status === "active" ? `${Math.round(item.progress)}%` : item.status === "failed" ? "Da verificare" : "Completato";
      return `<div class="save-progress-item ${esc(item.status)}"><span>${icon}</span><div><strong>${esc(item.itemLabel)}</strong><small title="${esc(item.name)}">${esc(item.name)}</small></div><em>${esc(status)}</em></div>`;
    }).join("");
  }

  function haptic(type = "tap") {
    if (!navigator.vibrate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const patterns = { tap: 7, select: 11, success: [18, 35, 24], error: [24, 38, 24] };
    try { navigator.vibrate(patterns[type] || patterns.tap); } catch (error) { /* dispositivo non compatibile */ }
  }

  function celebrateSuccess(icon, title, text) {
    const root = $("celebrationRoot");
    if (!root) return;
    haptic("success");
    root.innerHTML = `<section class="success-celebration"><div class="success-particles">${Array.from({ length: 10 }, (_, index) => `<i style="--particle:${index}"></i>`).join("")}</div><div class="success-icon"><span>${icon}</span><b>✓</b></div><small>OPERAZIONE COMPLETATA</small><h2>${esc(title)}</h2><p>${esc(text)}</p></section>`;
    const panel = root.firstElementChild;
    requestAnimationFrame(() => panel && panel.classList.add("visible"));
    setTimeout(() => { if (!panel) return; panel.classList.remove("visible"); setTimeout(() => { if (root.contains(panel)) panel.remove(); }, 300); }, 1900);
  }

  function celebrateSavedEntity(entity, saved, current) {
    const isNew = !current.id || current.__sync_new_record === true;
    if (entity === "clients" && isNew) {
      const shared = String(saved.condiviso || "NO").toUpperCase() === "SI";
      celebrateSuccess(shared ? "🤝" : "👤", shared ? "Cliente creato e condiviso" : "Cliente creato", shared ? `${saved.ragioneSociale || "Il cliente"} è ora disponibile agli utenti autorizzati.` : `${saved.ragioneSociale || "Il cliente"} è stato aggiunto alla tua anagrafica.`);
      return true;
    }
    if (entity === "clients" && String(current.condiviso || "NO").toUpperCase() !== "SI" && String(saved.condiviso || "NO").toUpperCase() === "SI") {
      celebrateSuccess("🤝", "Cliente condiviso", `${saved.ragioneSociale || "Il cliente"} è ora disponibile agli altri agenti.`);
      return true;
    }
    if (entity === "practices" && isNew) { celebrateSuccess("📋", "Pratica creata", `${saved.numero || "La nuova pratica"} è stata inserita correttamente.`); return true; }
    if (entity === "practices" && current.stato && current.stato !== saved.stato) { celebrateSuccess("🔄", "Stato aggiornato", `${saved.numero || "La pratica"} è ora ${saved.stato || "aggiornata"}.`); return true; }
    if (entity === "documents" && isNew) { celebrateSuccess("📎", "Documento archiviato", `${saved.nome || "Il documento"} è disponibile nell'archivio.`); return true; }
    if (entity === "users" && isNew) { celebrateSuccess("👤", "Agente attivato", `${saved.nome_visualizzato || saved.username || "Il nuovo agente"} può accedere al Management Suite.`); return true; }
    if (entity === "products" && isNew) { celebrateSuccess("🖥️", "Prodotto aggiunto", `${saved.nome || "Il prodotto"} è stato inserito nel catalogo.`); return true; }
    return false;
  }

  function hasActiveUploads() {
    return Array.from(uploadState.batches.values()).some((batch) => batch.status === "active");
  }

  function hasActiveDatabaseOperations() {
    return Array.from(saveProgressState.items.values()).some((item) => item.status === "active");
  }

  function startUploadBatch(practice, attachments) {
    Array.from(uploadState.batches.entries()).forEach(([batchId, batch]) => { if (batch.status !== "active") uploadState.batches.delete(batchId); });
    const id = `upload-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    uploadState.batches.set(id, {
      id, status: "active", practice: practice.numero || practice.id || "Pratica", phase: "Preparazione documenti",
      files: attachments.map((item, index) => ({ id: `${item.key}-${index}`, key: item.key, name: item.file.name, status: "pending", label: item.label }))
    });
    renderUploadCenter();
    return id;
  }

  function updateUploadFile(batchId, key, status, detail = "") {
    const batch = uploadState.batches.get(batchId);
    if (!batch) return;
    const file = batch.files.find((item) => item.key === key && !["done", "failed"].includes(item.status)) || batch.files.find((item) => item.key === key);
    if (file) { file.status = status; file.detail = detail; }
    renderUploadCenter();
  }

  function setUploadPhase(batchId, phase) {
    const batch = uploadState.batches.get(batchId);
    if (batch) { batch.phase = phase; renderUploadCenter(); }
  }

  function finishUploadBatch(batchId) {
    const batch = uploadState.batches.get(batchId);
    if (!batch) return;
    batch.status = batch.files.some((file) => file.status === "failed") ? "failed" : "complete";
    batch.phase = batch.status === "complete" ? "Tutti i documenti sono stati caricati" : "Completato con alcuni errori";
    renderUploadCenter();
  }

  function renderUploadCenter() {
    const center = $("uploadCenter");
    if (!center) return;
    const batches = Array.from(uploadState.batches.values());
    center.classList.toggle("is-hidden", !batches.length);
    if (!batches.length) return;
    const files = batches.flatMap((batch) => batch.files.map((file) => ({ ...file, practice: batch.practice })));
    const completed = files.filter((file) => ["done", "failed"].includes(file.status)).length;
    const failed = files.filter((file) => file.status === "failed").length;
    const activeBatch = batches.find((batch) => batch.status === "active") || batches[batches.length - 1];
    const percent = files.length ? Math.round(completed / files.length * 100) : 100;
    center.classList.toggle("complete", !hasActiveUploads() && !failed);
    center.classList.toggle("failed", !hasActiveUploads() && failed > 0);
    $("uploadCenterIcon").textContent = hasActiveUploads() ? "⬆️" : failed ? "⚠️" : "✅";
    $("uploadCenterTitle").textContent = hasActiveUploads() ? `Upload documenti · ${activeBatch.practice}` : failed ? "Upload terminato con errori" : "Upload completato";
    $("uploadCenterSubtitle").textContent = hasActiveUploads() ? `${activeBatch.phase} · ${Math.max(0, files.length - completed)} rimanenti` : `${completed - failed} caricati${failed ? ` · ${failed} non riusciti` : ""}`;
    $("uploadCenterPercent").textContent = `${percent}%`;
    $("uploadCenterBar").style.width = `${percent}%`;
    $("uploadCenterSummary").setAttribute("aria-expanded", uploadState.expanded ? "true" : "false");
    $("uploadCenterDetails").classList.toggle("is-hidden", !uploadState.expanded);
    $("uploadCenterList").innerHTML = files.map((file) => {
      const icon = file.status === "done" ? "✅" : file.status === "failed" ? "❌" : file.status === "uploading" ? "⏳" : "🕓";
      const label = file.status === "done" ? "Caricato" : file.status === "failed" ? (file.detail || "Errore") : file.status === "uploading" ? "In caricamento" : "In attesa";
      return `<div class="upload-file-row"><span>${icon}</span><strong title="${esc(file.name)}">${esc(file.name)}</strong><small>${esc(label)}</small></div>`;
    }).join("");
  }

  window.addEventListener("beforeunload", (event) => {
    if (!hasActiveUploads() && !hasActiveDatabaseOperations()) return;
    event.preventDefault();
    event.returnValue = "";
  });

  function download(name, content, type = "application/json") {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function loadScriptOnce(src, ready) {
    if (ready()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-lazy-src="${src}"]`);
      if (existing) { existing.addEventListener("load", resolve, { once: true }); existing.addEventListener("error", () => reject(new Error(`Risorsa non disponibile: ${src}`)), { once: true }); return; }
      const script = document.createElement("script");
      script.src = `${src}?v=${encodeURIComponent(config.version)}`;
      script.dataset.lazySrc = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Risorsa non disponibile: ${src}`));
      document.body.appendChild(script);
    });
  }

  function ensureClientTools() {
    if (window.SeemaxClientTools) return Promise.resolve();
    clientToolsPromise = clientToolsPromise || loadScriptOnce("assets/vendor/libphonenumber-min.js", () => !!window.libphonenumber)
      .then(() => loadScriptOnce("assets/js/client-tools.js", () => !!window.SeemaxClientTools));
    return clientToolsPromise;
  }

  function visibleNav() {
    if (state.offlinePlannerOnly) return NAV.filter((item) => item.id === "planner");
    return NAV.filter((item) => !item.adminOnly || api.isAdmin());
  }

  function renderNav() {
    $("mainNav").innerHTML = visibleNav().map((item) => `
      <button class="nav-item ${state.route === item.id ? "active" : ""}" data-route="${item.id}">
        <span class="nav-symbol">${item.icon}</span><span><strong>${item.label}</strong><small>${item.sub}</small></span>
      </button>`).join("");
  }

  function setConnectionState() {
    const status = api.status();
    $("databaseLabel").textContent = state.offlinePlannerOnly ? "Planner offline" : (status.demo ? "Modalità demo locale" : (connectionRecoveryActive ? "Aggiornamento dati…" : status.online ? "Database online" : "Riconnessione in corso"));
    $("databaseDot").className = status.online ? "online" : "offline";
    const banner = $("connectionBanner");
    if (state.offlinePlannerOnly) {
      banner.className = "connection-banner recovering";
      banner.innerHTML = `<strong>Modalità offline.</strong> Puoi creare, salvare localmente ed esportare un preventivo. Database, archivio online e numerazione ufficiale saranno disponibili dopo l’accesso online.${typeof navigator !== "undefined" && navigator.onLine ? `<button data-action="offline-online-login">Accedi online</button>` : ""}`;
    } else if (status.demo) {
      banner.className = "connection-banner demo";
      banner.innerHTML = `<strong>Modalità demo attiva.</strong> I dati sono salvati soltanto in questo browser. Configura Apps Script per usare il database condiviso. <button data-route="settings">Configura</button>`;
    } else if (connectionRecoveryActive) {
      banner.className = "connection-banner recovering";
      banner.innerHTML = `<strong>Aggiornamento in corso.</strong> Sto riallineando automaticamente i dati dopo la riapertura dell’app.`;
    } else if (!status.online) {
      const cachedAt = status.cacheSavedAt ? ` Ultima copia locale: ${esc(new Date(status.cacheSavedAt).toLocaleString("it-IT"))}.` : "";
      banner.className = state.data ? "connection-banner recovering" : "connection-banner danger";
      banner.innerHTML = state.data
        ? `<strong>Connessione temporaneamente interrotta.</strong> I dati restano disponibili e verranno riallineati automaticamente.${cachedAt}`
        : `<strong>Connessione al database in ripristino.</strong> Il sistema riproverà automaticamente.`;
    } else if (status.serverVersion && !String(status.serverVersion).includes(String(config.version))) {
      banner.className = "connection-banner danger";
      banner.innerHTML = `<strong>Backend non aggiornato.</strong> Il sito usa la versione ${esc(config.version)}, mentre Apps Script risponde con ${esc(status.serverVersion)}. Pubblica una nuova versione del deployment.`;
    } else banner.className = "connection-banner is-hidden";
  }

  async function loadAll(showLoader = true, options = {}) {
    if (showLoader) setLoading(true, "Caricamento database…", 12);
    try {
      state.data = await api.bootstrap({
        ...options,
        onProgress: showLoader ? (value, detail) => paintLoadingProgress(value, detail) : options.onProgress
      });
      mergeLocalPlannerPractices();
      if (showLoader) paintLoadingProgress(94, "Dati ricevuti: preparazione dell’area di lavoro…");
      updateLocalDashboard();
      applyChampionTheme();
      updateNotificationBell();
      setConnectionState();
    } catch (error) {
      setConnectionState();
      throw error;
    } finally { if (showLoader) setLoading(false); }
  }

  function applyWorkspaceSnapshot(snapshot) {
    state.data = snapshot;
    setUser();
    state.data.activities = api.localActivities ? api.localActivities() : (state.data.activities || []);
    mergeLocalPlannerPractices();
    updateLocalDashboard();
    applyChampionTheme();
    updateNotificationBell();
    setConnectionState();
  }

  function clearConnectionRetry() {
    clearTimeout(resumeRetryTimer);
    resumeRetryTimer = 0;
  }

  function scheduleConnectionRetry(delayOverride) {
    if (window.SeemaxMaintenance.blocking() || !api.getSession() || state.offlinePlannerOnly || config.demoMode) return;
    clearConnectionRetry();
    const index = Math.min(resumeRetryAttempt, CONNECTION_RETRY_DELAYS_MS.length - 1);
    const delay = Math.max(250, Number(delayOverride || CONNECTION_RETRY_DELAYS_MS[index]));
    resumeRetryAttempt = Math.min(resumeRetryAttempt + 1, CONNECTION_RETRY_DELAYS_MS.length - 1);
    resumeRetryTimer = window.setTimeout(() => {
      resumeRetryTimer = 0;
      if (document.hidden || (typeof navigator !== "undefined" && navigator.onLine === false)) {
        scheduleConnectionRetry();
        return;
      }
      void refreshSharedData({ reason: "tentativo automatico" });
    }, delay);
  }

  async function refreshSharedData(options = {}) {
    const interactive = options.interactive === true;
    if (window.SeemaxMaintenance.blocking() || !api.getSession() || state.offlinePlannerOnly || config.demoMode) return false;
    if (!interactive && (document.hidden || hasActiveUploads() || hasActiveDatabaseOperations())) {
      scheduleConnectionRetry(1800);
      return false;
    }
    if (resumeSyncPromise) return resumeSyncPromise;
    clearConnectionRetry();
    const wasOnline = api.status().online;
    connectionRecoveryActive = true;
    setConnectionState();
    if (typeof api.resumeConnectivity === "function") api.resumeConnectivity(options.reason || "ripresa applicazione");
    const run = (async () => {
      try {
        await loadAll(interactive, { force: true, recovery: true });
        resumeRetryAttempt = 0;
        lastResumeSyncAt = Date.now();
        requestRouteRender();
        if (options.announce === true || !wasOnline) toast("Dati aggiornati e connessione ripristinata.", "info");
        return true;
      } catch (error) {
        const cached = state.data || (api.cachedBootstrap ? api.cachedBootstrap() : null);
        if (!state.data && cached) {
          applyWorkspaceSnapshot(cached);
          go(location.hash.replace("#", "") || "dashboard", false);
        }
        if (!state.data) {
          $("viewContainer").innerHTML = emptyState("Connessione in ripristino", "La rete mobile o Google Apps Script non hanno ancora risposto. Il sistema riproverà automaticamente senza richiedere un refresh della pagina.", "", "");
        }
        scheduleConnectionRetry();
        if (interactive) toast("Collegamento non ancora disponibile. I dati presenti restano al sicuro e il prossimo tentativo sarà automatico.", "warning");
        return false;
      } finally {
        connectionRecoveryActive = false;
        setConnectionState();
      }
    })();
    resumeSyncPromise = run;
    try { return await run; }
    finally { if (resumeSyncPromise === run) resumeSyncPromise = null; }
  }

  let inventoryPollTimer = 0, inventoryLastFullRead = 0, inventoryChannel = null;
  async function syncInventory(force = false) {
    if (window.SeemaxMaintenance.blocking() || !state.data || !api.getSession() || config.demoMode || state.offlinePlannerOnly || document.hidden || navigator.onLine === false || !api.inventory) return;
    try {
      if (force && Date.now() - inventoryLastFullRead < 2500) return;
      const full = force || Date.now() - inventoryLastFullRead > 60000;
      const response = await api.inventory({force:full});
      if (full && response && !response.pending) inventoryLastFullRead = Date.now();
    } catch (error) { /* La riconnessione della sessione resta automatica; nessun modulo viene ricostruito. */ }
  }
  function scheduleInventoryPoll() {
    clearTimeout(inventoryPollTimer);
    if (document.hidden) return;
    inventoryPollTimer = setTimeout(async () => {
      if (["catalog","practices","planner"].includes(state.route) && !resumeSyncPromise) await syncInventory();
      scheduleInventoryPoll();
    }, 15000);
  }
  window.addEventListener("seemax:inventory-updated", event => {
    const detail=event.detail||{};
    if (detail.complete) inventoryLastFullRead = Date.now();
    if (!state.data) return;
    (detail.products||[]).forEach(row=>replaceLocalEntity("products",row));
    if (window.SEEMAX_PLANNER_RUNTIME && typeof window.SEEMAX_PLANNER_RUNTIME.updateInventory === "function") window.SEEMAX_PLANNER_RUNTIME.updateInventory(state.data.products);
    const practiceForm=document.querySelector(".entity-form[data-entity='practices']");
    if (practiceForm && typeof practiceForm.refreshInventory === "function") practiceForm.refreshInventory();
    if (state.route==="catalog") requestRouteRender();
    if (inventoryChannel && detail.source!=="broadcast") inventoryChannel.postMessage({revision:detail.revision,complete:detail.complete,products:detail.products});
  });
  if (typeof BroadcastChannel === "function") {
    inventoryChannel=new BroadcastChannel("seemax-inventory-v2240");
    inventoryChannel.onmessage=event=>{if(api.applyInventorySnapshot)api.applyInventorySnapshot(event.data||{});};
  }


  function setUser() {
    const user = api.getSession();
    if (!user) return;
    $("userName").textContent = user.displayName || user.nome_visualizzato || user.username;
    $("userRole").textContent = String(user.role || user.ruolo || "AGENTE").toUpperCase();
    const owner = (state.data?.users || []).find(item => item.username === user.username) || user;
    const avatar = $("userInitials");
    avatar.innerHTML = profileAvatarContent(owner, initials(user.displayName || user.nome_visualizzato || user.username));
    void loadProfilePhotos(avatar);
  }

  function tutorialStorageKey() {
    const user = api.getSession() || {};
    return `SEEMAX_SUPER_TUTORIAL_${user.username || "utente"}`;
  }

  function settingEnabled(key, fallback = false) {
    const settings = (state.data && state.data.settings) || {};
    if (settings[key] !== undefined && settings[key] !== "") return String(settings[key]).trim().toUpperCase() === "SI";
    return !!fallback;
  }

  function betaTrophiesUnlocked() {
    return api.isAdmin();
  }


  const MESSAGE_SEEN_STORAGE_PREFIX = "SEEMAX_MESSAGE_SEEN_V1_";
  const BETA_WELCOME_DEFAULTS = Object.freeze({
    modalTitle: "Benvenuto nella Beta",
    modalSubtitle: "La nuova esperienza di lavoro entra ufficialmente nella fase di prova",
    badge: "SEEMAX MANAGEMENT SUITE · VERSIONE BETA",
    title: "BENVENUTO NELLA FASE DI TEST",
    message: "Stai utilizzando Seemax Management Suite in modalità di prova. Il sistema entra ora nella sua fase di test operativo e resterà accessibile nei prossimi giorni per permetterti di conoscerlo e metterlo alla prova.",
    featureOneTitle: "Esplora il tuo nuovo spazio di lavoro",
    featureOneMessage: "Crea clienti, inserisci pratiche, prepara preventivi con il Quotation Planner e consulta catalogo e giacenze: tutto è finalmente raccolto in un unico ambiente. Seemax Management Suite è l’evoluzione definitiva del tuo spazio di lavoro.",
    featureTwoTitle: "Personalizza profilo e bacheca",
    featureTwoMessage: "Personalizza il tuo profilo e costruisci la bacheca con i riconoscimenti che sbloccherai attraverso il lavoro operativo.",
    warningTitle: "Ambiente di prova",
    warningMessage: "I dati e le pratiche inseriti saranno registrati nel database esclusivamente per il collaudo e le prove di carico del sistema. Non saranno riportati nella versione definitiva. I progressi già ottenuti in Seemax For You verranno invece importati in Seemax Management Suite.",
    feedbackMessage: "Il tuo contributo è prezioso: segnala all’amministratore Seemax impressioni, anomalie e suggerimenti emersi durante l’utilizzo, sia da PC sia da smartphone. Il tuo feedback ci aiuterà a plasmare la versione finale.",
    primaryButton: "🚀 Inizia a esplorare"
  });

  function normalizeMessageDisplayMode(value) {
    const mode = String(value || "ONCE").trim().toUpperCase().replace(/[\s-]+/g, "_");
    return ["ALWAYS", "SEMPRE", "OGNI_APERTURA"].includes(mode) ? "ALWAYS" : "ONCE";
  }

  function messageEnabled(value, fallback = true) {
    if (value === undefined || value === null || value === "") return !!fallback;
    return String(value).trim().toUpperCase() !== "NO";
  }

  function contentText(source, property, settings, settingKey, fallback = "") {
    if (source && source[property] !== undefined && source[property] !== null) return String(source[property]).trim();
    if (settings && settings[settingKey] !== undefined && settings[settingKey] !== null) return String(settings[settingKey]).trim();
    return String(fallback || "").trim();
  }

  function welcomeContentSettings() {
    const settings = (state.data && state.data.settings) || {};
    const adminContent = (state.data && state.data.adminContent) || {};
    const welcome = adminContent.welcome || {};
    return {
      enabled: messageEnabled(welcome.enabled !== undefined ? welcome.enabled : settings.welcome_message_enabled, true),
      displayMode: normalizeMessageDisplayMode(welcome.display_mode || settings.welcome_message_frequency || "ONCE"),
      publicationKey: String(welcome.publication_key || settings.welcome_message_publication_key || `welcome-${config.version}`),
      publicationRevision: Math.max(1, Number(welcome.publication_revision || settings.welcome_message_revision || 1)),
      publishedAt: String(welcome.published_at || settings.welcome_message_published_at || ""),
      publishedBy: String(welcome.published_by || settings.welcome_message_published_by || ""),
      modalTitle: contentText(welcome, "modal_title", settings, "welcome_message_modal_title", BETA_WELCOME_DEFAULTS.modalTitle),
      modalSubtitle: contentText(welcome, "modal_subtitle", settings, "welcome_message_modal_subtitle", BETA_WELCOME_DEFAULTS.modalSubtitle),
      badge: contentText(welcome, "badge", settings, "welcome_message_badge", BETA_WELCOME_DEFAULTS.badge),
      title: contentText(welcome, "title", settings, "welcome_message_title", BETA_WELCOME_DEFAULTS.title),
      message: contentText(welcome, "message", settings, "welcome_message_body", BETA_WELCOME_DEFAULTS.message),
      featureOneTitle: contentText(welcome, "feature_one_title", settings, "welcome_message_feature_1_title", BETA_WELCOME_DEFAULTS.featureOneTitle),
      featureOneMessage: contentText(welcome, "feature_one_message", settings, "welcome_message_feature_1_body", BETA_WELCOME_DEFAULTS.featureOneMessage),
      featureTwoTitle: contentText(welcome, "feature_two_title", settings, "welcome_message_feature_2_title", BETA_WELCOME_DEFAULTS.featureTwoTitle),
      featureTwoMessage: contentText(welcome, "feature_two_message", settings, "welcome_message_feature_2_body", BETA_WELCOME_DEFAULTS.featureTwoMessage),
      warningTitle: contentText(welcome, "warning_title", settings, "welcome_message_warning_title", BETA_WELCOME_DEFAULTS.warningTitle),
      warningMessage: contentText(welcome, "warning_message", settings, "welcome_message_warning_body", BETA_WELCOME_DEFAULTS.warningMessage),
      feedbackMessage: contentText(welcome, "feedback_message", settings, "welcome_message_feedback_body", BETA_WELCOME_DEFAULTS.feedbackMessage),
      primaryButton: contentText(welcome, "primary_button", settings, "welcome_message_button", BETA_WELCOME_DEFAULTS.primaryButton)
    };
  }

  function patchNotesContentSettings() {
    const adminContent = (state.data && state.data.adminContent) || {};
    const source = (state.data && state.data.patchNotes) || adminContent.patchNotes || {};
    return {
      enabled: messageEnabled(source.enabled, false),
      displayMode: normalizeMessageDisplayMode(source.display_mode || "ONCE"),
      publicationKey: String(source.publication_key || `patch-${source.version || config.version}`),
      publicationRevision: Math.max(1, Number(source.publication_revision || 1)),
      publishedAt: String(source.published_at || ""),
      publishedBy: String(source.published_by || ""),
      version: String(source.version || config.version || ""),
      label: String(source.label || "SEEMAX MANAGEMENT SUITE"),
      title: String(source.title || "Aggiornamento"),
      intro: String(source.intro || ""),
      footer: String(source.footer || ""),
      items: Array.isArray(source.items) ? source.items : []
    };
  }

  function messageSeenStorageKey(type) {
    const user = api.getSession() || {};
    return `${MESSAGE_SEEN_STORAGE_PREFIX}${String(type || "MESSAGE").toUpperCase()}_${encodeURIComponent(user.username || "anonymous")}`;
  }

  function messageSeenRevision(type) {
    const normalized = String(type || "").toUpperCase();
    const field = normalized === "WELCOME" ? "welcome_seen_revision" : "patch_seen_revision";
    const dataState = (state.data && state.data.messageState) || {};
    const user = api.getSession() || {};
    return Number(dataState[field] !== undefined ? dataState[field] : user[field] || 0);
  }

  function messageShouldDisplay(type, content) {
    if (!content || !content.enabled) return false;
    if (normalizeMessageDisplayMode(content.displayMode) === "ALWAYS") return true;
    const publicationRevision = Math.max(1, Number(content.publicationRevision || 1));
    const serverSeenRevision = messageSeenRevision(type);
    if (serverSeenRevision >= publicationRevision) return false;
    try {
      const locallySeen = localStorage.getItem(messageSeenStorageKey(type)) === String(content.publicationKey || "");
      if (locallySeen) {
        /* Se una precedente sincronizzazione era fallita, il refresh non
           riapre il popup sul dispositivo ma ritenta la registrazione account. */
        if (api.markMessageSeen) api.markMessageSeen(type, content).catch(() => {});
        return false;
      }
      return true;
    } catch (error) { return true; }
  }

  function markMessageSeen(type, content) {
    if (!content || normalizeMessageDisplayMode(content.displayMode) === "ALWAYS") return;
    const normalized = String(type || "").toUpperCase();
    const field = normalized === "WELCOME" ? "welcome_seen_revision" : "patch_seen_revision";
    const revision = Math.max(1, Number(content.publicationRevision || 1));
    try { localStorage.setItem(messageSeenStorageKey(type), String(content.publicationKey || "")); }
    catch (error) { /* cache locale facoltativa */ }
    if (state.data) {
      state.data.messageState = { ...(state.data.messageState || {}), [field]: Math.max(revision, Number((state.data.messageState || {})[field] || 0)) };
    }
    /* La cache locale rende immediata la chiusura; il Foglio AGENTI rende la
       memoria valida per lo stesso account anche su altri dispositivi. */
    if (api.markMessageSeen) api.markMessageSeen(normalized, content).catch(() => {});
  }

  function adminContentState() {
    const settings = (state.data && state.data.settings) || {};
    const source = (state.data && state.data.adminContent) || {};
    const welcome = source.welcome || {};
    const patch = source.patchNotes || (state.data && state.data.patchNotes) || {};
    return {
      revision: Number(source.revision || settings.admin_content_revision || 0),
      welcome: {
        enabled: messageEnabled(welcome.enabled !== undefined ? welcome.enabled : settings.welcome_message_enabled, true) ? "SI" : "NO",
        display_mode: normalizeMessageDisplayMode(welcome.display_mode || settings.welcome_message_frequency || "ONCE"),
        publication_key: String(welcome.publication_key || settings.welcome_message_publication_key || `welcome-${config.version}`),
        publication_revision: Math.max(1, Number(welcome.publication_revision || settings.welcome_message_revision || 1)),
        published_at: String(welcome.published_at || settings.welcome_message_published_at || ""),
        published_by: String(welcome.published_by || settings.welcome_message_published_by || ""),
        modal_title: contentText(welcome, "modal_title", settings, "welcome_message_modal_title", BETA_WELCOME_DEFAULTS.modalTitle),
        modal_subtitle: contentText(welcome, "modal_subtitle", settings, "welcome_message_modal_subtitle", BETA_WELCOME_DEFAULTS.modalSubtitle),
        badge: contentText(welcome, "badge", settings, "welcome_message_badge", BETA_WELCOME_DEFAULTS.badge),
        title: contentText(welcome, "title", settings, "welcome_message_title", BETA_WELCOME_DEFAULTS.title),
        message: contentText(welcome, "message", settings, "welcome_message_body", BETA_WELCOME_DEFAULTS.message),
        feature_one_title: contentText(welcome, "feature_one_title", settings, "welcome_message_feature_1_title", BETA_WELCOME_DEFAULTS.featureOneTitle),
        feature_one_message: contentText(welcome, "feature_one_message", settings, "welcome_message_feature_1_body", BETA_WELCOME_DEFAULTS.featureOneMessage),
        feature_two_title: contentText(welcome, "feature_two_title", settings, "welcome_message_feature_2_title", BETA_WELCOME_DEFAULTS.featureTwoTitle),
        feature_two_message: contentText(welcome, "feature_two_message", settings, "welcome_message_feature_2_body", BETA_WELCOME_DEFAULTS.featureTwoMessage),
        warning_title: contentText(welcome, "warning_title", settings, "welcome_message_warning_title", BETA_WELCOME_DEFAULTS.warningTitle),
        warning_message: contentText(welcome, "warning_message", settings, "welcome_message_warning_body", BETA_WELCOME_DEFAULTS.warningMessage),
        feedback_message: contentText(welcome, "feedback_message", settings, "welcome_message_feedback_body", BETA_WELCOME_DEFAULTS.feedbackMessage),
        primary_button: contentText(welcome, "primary_button", settings, "welcome_message_button", BETA_WELCOME_DEFAULTS.primaryButton)
      },
      patchNotes: {
        enabled: messageEnabled(patch.enabled, false) ? "SI" : "NO",
        display_mode: normalizeMessageDisplayMode(patch.display_mode || "ONCE"),
        publication_key: String(patch.publication_key || `patch-${patch.version || config.version}`),
        publication_revision: Math.max(1, Number(patch.publication_revision || 1)),
        published_at: String(patch.published_at || ""),
        published_by: String(patch.published_by || ""),
        version: String(patch.version || config.version || ""),
        label: String(patch.label || "SEEMAX MANAGEMENT SUITE"),
        title: String(patch.title || "Aggiornamento"),
        intro: String(patch.intro || ""),
        footer: String(patch.footer || ""),
        items: Array.isArray(patch.items) ? patch.items : []
      }
    };
  }

  function patchItemEditorMarkup(item = {}, index = 0, token = "") {
    const key = token || `patch-${index}-${Date.now().toString(36)}`;
    const active = String(item.attivo || item.active || "SI").toUpperCase() !== "NO";
    return `<article class="patch-item-editor" data-patch-item="${esc(key)}">
      <header><div><span class="section-kicker">Voce patch notes</span><strong data-patch-number>Novità ${index + 1}</strong></div><button class="icon-btn danger" type="button" data-action="remove-patch-item" data-id="${esc(key)}" aria-label="Rimuovi voce">×</button></header>
      <div class="patch-item-grid">
        <label>Emoji<input data-patch-field="emoji" value="${esc(item.emoji || "✨")}" maxlength="16" inputmode="text"></label>
        <label class="patch-active-control"><span>Visibile</span><input data-patch-field="attivo" type="checkbox" ${active ? "checked" : ""}></label>
        <label class="full">Titolo<input data-patch-field="title" value="${esc(item.title || "")}" maxlength="180" placeholder="Titolo della novità"></label>
        <label class="full">Descrizione<textarea data-patch-field="text" maxlength="900" rows="4" placeholder="Spiega cosa è cambiato">${esc(item.text || "")}</textarea></label>
      </div>
    </article>`;
  }

  function refreshPatchItemEditorState() {
    const editor = $("patchItemsEditor");
    if (!editor) return;
    const cards = Array.from(editor.querySelectorAll("[data-patch-item]"));
    cards.forEach((card, index) => {
      const label = card.querySelector("[data-patch-number]");
      if (label) label.textContent = `Novità ${index + 1}`;
    });
    const empty = editor.querySelector("[data-patch-empty]");
    if (empty) empty.hidden = cards.length > 0;
    const addButton = document.querySelector("#patchNotesForm [data-action='add-patch-item']");
    if (addButton) {
      addButton.disabled = cards.length >= 12;
      addButton.title = cards.length >= 12 ? "È possibile pubblicare al massimo 12 voci." : "";
    }
  }

  function addPatchItemEditor() {
    const editor = $("patchItemsEditor");
    if (!editor) return;
    const count = editor.querySelectorAll("[data-patch-item]").length;
    if (count >= 12) { toast("Puoi pubblicare al massimo 12 voci nelle patch notes.", "danger"); return; }
    const token = `patch-new-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const empty = editor.querySelector("[data-patch-empty]");
    if (empty) empty.insertAdjacentHTML("beforebegin", patchItemEditorMarkup({}, count, token));
    else editor.insertAdjacentHTML("beforeend", patchItemEditorMarkup({}, count, token));
    refreshPatchItemEditorState();
    const added = Array.from(editor.querySelectorAll("[data-patch-item]")).find((card) => card.dataset.patchItem === token);
    added?.querySelector("input")?.focus();
  }

  function removePatchItemEditor(id) {
    const editor = $("patchItemsEditor");
    if (!editor) return;
    const target = Array.from(editor.querySelectorAll("[data-patch-item]")).find((card) => String(card.dataset.patchItem || "") === String(id || ""));
    if (target) target.remove();
    refreshPatchItemEditorState();
  }

  function collectWelcomeMessageForm(form) {
    const field = (name) => String((form.elements[name] && form.elements[name].value) || "").trim();
    return {
      expected_revision: Number(form.dataset.revision || 0),
      section: "WELCOME",
      welcome: {
        enabled: form.elements.welcome_enabled && form.elements.welcome_enabled.checked ? "SI" : "NO",
        display_mode: field("welcome_display_mode") || "ONCE",
        modal_title: field("welcome_modal_title"),
        modal_subtitle: field("welcome_modal_subtitle"),
        badge: field("welcome_badge"),
        title: field("welcome_title"),
        message: field("welcome_message"),
        feature_one_title: field("welcome_feature_one_title"),
        feature_one_message: field("welcome_feature_one_message"),
        feature_two_title: field("welcome_feature_two_title"),
        feature_two_message: field("welcome_feature_two_message"),
        warning_title: field("welcome_warning_title"),
        warning_message: field("welcome_warning_message"),
        feedback_message: field("welcome_feedback_message"),
        primary_button: field("welcome_primary_button")
      }
    };
  }

  function collectPatchNotesForm(form) {
    const field = (name) => String((form.elements[name] && form.elements[name].value) || "").trim();
    const items = Array.from(form.querySelectorAll("[data-patch-item]")).map((card) => {
      const value = (name) => String((card.querySelector(`[data-patch-field="${name}"]`) || {}).value || "").trim();
      const active = card.querySelector('[data-patch-field="attivo"]');
      return { emoji: value("emoji") || "✨", title: value("title"), text: value("text"), attivo: active && active.checked ? "SI" : "NO" };
    }).filter((item) => item.title || item.text);
    return {
      expected_revision: Number(form.dataset.revision || 0),
      section: "PATCH_NOTES",
      patchNotes: {
        enabled: form.elements.patch_enabled && form.elements.patch_enabled.checked ? "SI" : "NO",
        display_mode: field("patch_display_mode") || "ONCE",
        version: field("patch_version"),
        label: field("patch_label"),
        title: field("patch_title"),
        intro: field("patch_intro"),
        footer: field("patch_footer"),
        items
      }
    };
  }

  function messagePolicyMarkup(prefix, mode) {
    const normalized = normalizeMessageDisplayMode(mode);
    return `<fieldset class="message-policy-fieldset"><legend>Quando deve apparire?</legend><div class="message-policy-grid">
      <label class="message-mode-card ${normalized === "ONCE" ? "selected" : ""}"><input type="radio" name="${esc(prefix)}_display_mode" value="ONCE" ${normalized === "ONCE" ? "checked" : ""}><span class="message-mode-icon">①</span><span><strong>Solo una volta</strong><small>Ogni account lo vede una sola volta, anche cambiando dispositivo. Ripubblica per mostrarlo nuovamente a tutti.</small></span></label>
      <label class="message-mode-card ${normalized === "ALWAYS" ? "selected" : ""}"><input type="radio" name="${esc(prefix)}_display_mode" value="ALWAYS" ${normalized === "ALWAYS" ? "checked" : ""}><span class="message-mode-icon">↻</span><span><strong>Sempre</strong><small>Compare a ogni apertura o aggiornamento completo del sistema.</small></span></label>
    </div></fieldset>`;
  }

  function publicationStatusMarkup(content) {
    const date = content.published_at ? new Date(content.published_at) : null;
    const validDate = date && !Number.isNaN(date.getTime());
    const published = validDate ? date.toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" }) : "Non ancora ripubblicato";
    const key = String(content.publication_key || "");
    const revision = Math.max(1, Number(content.publication_revision || 1));
    const author = content.published_by ? `da ${esc(content.published_by)}` : "La chiave viene creata al primo salvataggio.";
    return `<div class="publication-status"><div><span class="publication-status-icon">📣</span><div><small>Pubblicazione corrente</small><strong>${esc(published)}</strong><span>${author} · revisione ${revision}</span></div></div><code title="Chiave di pubblicazione">${esc(key ? key.slice(-22) : "—")}</code></div>`;
  }

  function communicationActionsMarkup(type) {
    const patchNotes = String(type || "").toLowerCase() === "patch";
    const help = patchNotes
      ? "Il salvataggio pubblica automaticamente una nuova revisione visibile secondo la frequenza selezionata."
      : "Salva modifica i contenuti senza disturbare chi li ha già letti. Salva e ripubblica crea una nuova pubblicazione visibile a tutti.";
    const buttons = patchNotes
      ? `<button class="btn ghost" type="button" data-action="preview-${esc(type)}-message">Anteprima</button><button class="btn primary" type="submit" value="republish">Salva e pubblica</button>`
      : `<button class="btn ghost" type="button" data-action="preview-${esc(type)}-message">Anteprima</button><button class="btn soft" type="submit" value="save">Salva</button><button class="btn primary" type="submit" value="republish">Salva e ripubblica</button>`;
    return `<div class="message-editor-actions"><p>${help}</p><div>${buttons}</div></div>`;
  }

  function renderWelcomeSettingsTab() {
    const content = adminContentState();
    const welcome = content.welcome;
    return `<form id="welcomeMessageForm" class="message-editor-form" data-revision="${esc(content.revision)}"><section class="panel message-editor-panel beta-welcome-editor-panel">
      <div class="panel-head"><div><span class="section-kicker">Comunicazioni</span><h3>Benvenuto Beta</h3><p>Modifica la finestra grafica “Benvenuto nella Beta” mostrata all’apertura del Management Suite. Non viene più creato un secondo messaggio di benvenuto.</p></div><label class="admin-enabled-toggle"><input name="welcome_enabled" type="checkbox" ${welcome.enabled !== "NO" ? "checked" : ""}><span>Messaggio attivo</span></label></div>
      ${messagePolicyMarkup("welcome", welcome.display_mode)}
      ${publicationStatusMarkup(welcome)}
      <div class="welcome-editor-sections">
        <section class="welcome-editor-section"><header><span>1</span><div><h4>Testata della finestra</h4><p>Titolo e sottotitolo visualizzati sopra il riquadro blu.</p></div></header><div class="form-grid">
          <label class="full">Titolo finestra<input name="welcome_modal_title" value="${esc(welcome.modal_title)}" maxlength="120" required></label>
          <label class="full">Sottotitolo finestra<input name="welcome_modal_subtitle" value="${esc(welcome.modal_subtitle)}" maxlength="260"></label>
        </div></section>
        <section class="welcome-editor-section"><header><span>2</span><div><h4>Riquadro principale</h4><p>Contenuto del banner blu nella parte alta del messaggio.</p></div></header><div class="form-grid">
          <label class="full">Etichetta Beta<input name="welcome_badge" value="${esc(welcome.badge)}" maxlength="160"></label>
          <label class="full">Titolo principale<input name="welcome_title" value="${esc(welcome.title)}" maxlength="180" required></label>
          <label class="full">Testo principale<textarea name="welcome_message" rows="6" maxlength="2400" required>${esc(welcome.message)}</textarea><small>Le interruzioni di riga vengono mantenute nell’anteprima.</small></label>
        </div></section>
        <section class="welcome-editor-section"><header><span>3</span><div><h4>Schede informative</h4><p>I due riquadri con le icone 🚀 e 🏆. Lascia titolo e testo vuoti per nascondere una scheda.</p></div></header><div class="welcome-editor-two-columns">
          <div class="welcome-editor-card"><strong>🚀 Prima scheda</strong><label>Titolo<input name="welcome_feature_one_title" value="${esc(welcome.feature_one_title)}" maxlength="160"></label><label>Testo<textarea name="welcome_feature_one_message" rows="6" maxlength="1600">${esc(welcome.feature_one_message)}</textarea></label></div>
          <div class="welcome-editor-card"><strong>🏆 Seconda scheda</strong><label>Titolo<input name="welcome_feature_two_title" value="${esc(welcome.feature_two_title)}" maxlength="160"></label><label>Testo<textarea name="welcome_feature_two_message" rows="6" maxlength="1600">${esc(welcome.feature_two_message)}</textarea></label></div>
        </div></section>
        <section class="welcome-editor-section"><header><span>4</span><div><h4>Avviso e richiesta feedback</h4><p>I riquadri giallo e azzurro visibili nella parte inferiore.</p></div></header><div class="form-grid">
          <label class="full">Titolo avviso<input name="welcome_warning_title" value="${esc(welcome.warning_title)}" maxlength="120"></label>
          <label class="full">Testo avviso<textarea name="welcome_warning_message" rows="5" maxlength="1800">${esc(welcome.warning_message)}</textarea></label>
          <label class="full">Testo feedback<textarea name="welcome_feedback_message" rows="5" maxlength="1800">${esc(welcome.feedback_message)}</textarea></label>
        </div></section>
        <section class="welcome-editor-section"><header><span>5</span><div><h4>Pulsante finale</h4><p>Il pulsante chiude il messaggio e consente di iniziare a usare il sistema.</p></div></header><div class="form-grid">
          <label class="full">Testo pulsante<input name="welcome_primary_button" value="${esc(welcome.primary_button)}" maxlength="70" required></label>
        </div></section>
      </div>
      ${communicationActionsMarkup("welcome")}
    </section></form>`;
  }

  function renderPatchNotesSettingsTab() {
    const content = adminContentState();
    const patch = content.patchNotes;
    const itemMarkup = patch.items.map((item, index) => patchItemEditorMarkup(item, index, `patch-${index}`)).join("");
    return `<form id="patchNotesForm" class="message-editor-form" data-revision="${esc(content.revision)}"><section class="panel message-editor-panel">
      <div class="panel-head"><div><span class="section-kicker">Comunicazioni</span><h3>Patch notes</h3><p>Pubblica le novità nella schermata iniziale del Management Suite e nel Quotation Planner non integrato.</p></div><label class="admin-enabled-toggle"><input name="patch_enabled" type="checkbox" ${patch.enabled !== "NO" ? "checked" : ""}><span>Messaggio attivo</span></label></div>
      ${messagePolicyMarkup("patch", patch.display_mode)}
      ${publicationStatusMarkup(patch)}
      <div class="admin-content-card patch-heading-card"><div class="form-grid">
        <label>Versione<input name="patch_version" value="${esc(patch.version)}" maxlength="120" required><small>È descrittiva: la ripubblicazione è gestita dal pulsante dedicato.</small></label>
        <label>Etichetta<input name="patch_label" value="${esc(patch.label)}" maxlength="160" required></label>
        <label class="full">Titolo<input name="patch_title" value="${esc(patch.title)}" maxlength="220" required></label>
        <label class="full">Introduzione<textarea name="patch_intro" rows="5" maxlength="1600">${esc(patch.intro)}</textarea></label>
        <label class="full">Testo finale<textarea name="patch_footer" rows="4" maxlength="1600">${esc(patch.footer)}</textarea></label>
      </div></div>
      <div class="patch-items-toolbar"><div><span class="section-kicker">Contenuto</span><h4>Voci delle patch notes</h4><p>Le voci disattivate restano salvate nell'editor ma non vengono mostrate agli utenti.</p></div><button class="btn soft" type="button" data-action="add-patch-item">+ Aggiungi voce</button></div>
      <div id="patchItemsEditor" class="patch-items-editor">${itemMarkup}<p class="patch-items-empty" data-patch-empty ${patch.items.length ? "hidden" : ""}>Non ci sono voci. Puoi pubblicare soltanto titolo e introduzione oppure aggiungere fino a 12 novità.</p></div>
      ${communicationActionsMarkup("patch")}
    </section></form>`;
  }

  function patchNotesMessageMarkup(patch, options = {}) {
    const items = (patch.items || []).filter((item) => String(item.attivo || "SI").toUpperCase() !== "NO" && (item.title || item.text));
    return `<div class="suite-patch-message ${options.preview ? "preview" : ""}"><div class="suite-patch-hero"><span class="suite-patch-icon">🚀</span><div><small>${esc(patch.label || patch.version || "AGGIORNAMENTO")}</small><h3>${esc(patch.title || "Novità Seemax")}</h3>${patch.intro ? `<p>${esc(patch.intro).replace(/\n/g, "<br>")}</p>` : ""}</div></div>${items.length ? `<div class="suite-patch-list">${items.map((item) => `<article><span>${esc(item.emoji || "✨")}</span><div><strong>${esc(item.title || "Aggiornamento")}</strong><p>${esc(item.text || "").replace(/\n/g, "<br>")}</p></div></article>`).join("")}</div>` : ""}${patch.footer ? `<p class="suite-patch-footer">${esc(patch.footer).replace(/\n/g, "<br>")}</p>` : ""}<div class="form-actions"><button class="btn primary" data-action="acknowledge-message">Ho capito</button></div></div>`;
  }

  function formatCommunicationText(value) {
    return esc(String(value || "")).replace(/\n/g, "<br>");
  }

  function betaWelcomeMessageMarkup(welcome, options = {}) {
    const featureOneVisible = !!(welcome.featureOneTitle || welcome.featureOneMessage);
    const featureTwoVisible = !!(welcome.featureTwoTitle || welcome.featureTwoMessage);
    const features = [
      featureOneVisible ? `<article><span>🚀</span><div>${welcome.featureOneTitle ? `<h4>${esc(welcome.featureOneTitle)}</h4>` : ""}${welcome.featureOneMessage ? `<p>${formatCommunicationText(welcome.featureOneMessage)}</p>` : ""}</div></article>` : "",
      featureTwoVisible ? `<article><span>🏆</span><div>${welcome.featureTwoTitle ? `<h4>${esc(welcome.featureTwoTitle)}</h4>` : ""}${welcome.featureTwoMessage ? `<p>${formatCommunicationText(welcome.featureTwoMessage)}</p>` : ""}</div></article>` : ""
    ].filter(Boolean).join("");
    return `<div class="beta-welcome ${options.preview ? "preview" : ""}">
      <section class="beta-welcome-hero">
        <div class="beta-welcome-icon" aria-hidden="true">🧪</div>
        ${welcome.badge ? `<span class="beta-welcome-pill">${esc(welcome.badge)}</span>` : ""}
        <h3>${esc(welcome.title || BETA_WELCOME_DEFAULTS.title)}</h3>
        ${welcome.message ? `<p>${formatCommunicationText(welcome.message)}</p>` : ""}
      </section>
      ${features ? `<div class="beta-welcome-grid">${features}</div>` : ""}
      ${(welcome.warningTitle || welcome.warningMessage) ? `<section class="beta-welcome-warning"><span aria-hidden="true">⚠️</span><div>${welcome.warningTitle ? `<strong>${esc(welcome.warningTitle)}</strong>` : ""}${welcome.warningMessage ? `<p>${formatCommunicationText(welcome.warningMessage)}</p>` : ""}</div></section>` : ""}
      ${welcome.feedbackMessage ? `<section class="beta-welcome-feedback"><span aria-hidden="true">💬</span><p>${formatCommunicationText(welcome.feedbackMessage)}</p></section>` : ""}
      <div class="form-actions"><button class="btn primary beta-welcome-start" data-action="acknowledge-message">${esc(welcome.primaryButton || BETA_WELCOME_DEFAULTS.primaryButton)}</button></div>
    </div>`;
  }

  function welcomePreviewContent(source) {
    return {
      modalTitle: String(source.modal_title || BETA_WELCOME_DEFAULTS.modalTitle),
      modalSubtitle: String(source.modal_subtitle || ""),
      badge: String(source.badge || ""),
      title: String(source.title || BETA_WELCOME_DEFAULTS.title),
      message: String(source.message || ""),
      featureOneTitle: String(source.feature_one_title || ""),
      featureOneMessage: String(source.feature_one_message || ""),
      featureTwoTitle: String(source.feature_two_title || ""),
      featureTwoMessage: String(source.feature_two_message || ""),
      warningTitle: String(source.warning_title || ""),
      warningMessage: String(source.warning_message || ""),
      feedbackMessage: String(source.feedback_message || ""),
      primaryButton: String(source.primary_button || BETA_WELCOME_DEFAULTS.primaryButton)
    };
  }

  function previewWelcomeMessage() {
    const form = $("welcomeMessageForm");
    if (!form) return;
    const welcome = welcomePreviewContent(collectWelcomeMessageForm(form).welcome);
    openModal(welcome.modalTitle, betaWelcomeMessageMarkup(welcome, { preview: true }), { wide: true, kicker: "Seemax Management Suite", subtitle: welcome.modalSubtitle, panelClass: "beta-welcome-modal" });
  }

  function previewPatchNotesMessage() {
    const form = $("patchNotesForm");
    if (!form) return;
    const source = collectPatchNotesForm(form).patchNotes;
    openModal("Anteprima patch notes", patchNotesMessageMarkup(source, { preview: true }), { wide: true, kicker: "Anteprima amministratore" });
  }

  function tutorialSteps() {
    const steps = [
      { chapter: "Per iniziare", route: "dashboard", selector: ".topbar", title: "La barra principale", text: "Da qui puoi cercare informazioni, cambiare modalità di lavoro, creare una pratica, consultare le notifiche e aprire il tuo profilo." },
      { chapter: "Per iniziare", selector: ".global-search", title: "Ricerca globale", text: "Cerca rapidamente una pratica tramite identificativo o intestazione e trova i clienti senza cambiare pagina." },
      { chapter: "Per iniziare", selector: "#quickAddButton", title: "Nuova pratica", text: "Questo comando apre subito la scelta tra Acquisto, Noleggio e Leasing. Il modulo si adatta automaticamente alla tipologia selezionata." },
      { chapter: "Per iniziare", selector: "#notificationButton", title: "Centro notifiche", text: "Il pallino rosso segnala novità. Qui riceverai, tra le altre cose, gli aggiornamenti sullo stato delle pratiche di cui sei responsabile." },
      { chapter: "Per iniziare", selector: "#userMenuButton", title: "Profilo connesso", text: "Mostra l'utente attualmente connesso, il suo ruolo e l'eventuale emblema Agente del mese." },
      { chapter: "Navigazione", selector: ".main-nav", title: "Tutto in un unico menu", text: "Il menu laterale raccoglie ogni strumento del Management Suite. Le voci amministrative sono mostrate soltanto agli utenti autorizzati." },
      { chapter: "Dashboard", route: "dashboard", selector: ".welcome-panel", title: "Il tuo centro operativo", text: "La Dashboard riassume ciò che richiede attenzione e offre accesso immediato alla creazione delle pratiche e al Quotation Planner." },
      { chapter: "Dashboard", selector: ".kpi-grid", title: "Indicatori principali", text: "Controlla clienti registrati, pratiche aperte, valore della pipeline e attività ancora da completare." },
      { chapter: "Dashboard", selector: ".revenue-panel", title: "Obiettivi di fatturato", text: "Le barre confrontano il fatturato personale e aziendale con l'obiettivo impostato. Vengono considerate le pratiche in stato COMPLETATA." },
      { chapter: "Dashboard", selector: ".agent-month-dashboard", title: "Agente del mese e trofei", text: "Consulta il vincitore del mese di riferimento, le classifiche mensili e la tua bacheca degli obiettivi raggiunti." },
      { chapter: "Dashboard", selector: ".dashboard-grid", title: "Pipeline, agenda e aggiornamenti", text: "Questa zona riunisce lo stato delle pratiche, le prossime attività e le pratiche aggiornate più recentemente." },
      { chapter: "Profilo", route: "profile", selector: ".profile-hero", title: "Il tuo spazio personale", text: "Qui trovi nome, ruolo, descrizione ed eventuale riconoscimento Agente del mese. Usa Personalizza profilo per aggiornare la tua presentazione." },
      { chapter: "Profilo", selector: ".profile-stats-grid", title: "Le tue statistiche", text: "Questi indicatori considerano esclusivamente le pratiche COMPLETATE e mostrano schermo più utilizzato, pratica maggiore, tipologia preferita e provvigioni ottenute." },
      { chapter: "Profilo", selector: ".profile-trophy-board", title: "Bacheca trofei personalizzabile", text: "Aggiungi fino a otto trofei sbloccati e disponili nell'ordine che preferisci. I progressi vengono aggiornati dal lavoro operativo." },
      { chapter: "Pratiche", route: "practices", selector: ".view-toolbar", title: "Gestione delle pratiche", text: "Crea una nuova pratica e filtra immediatamente l'archivio per Inserita, Accettata, Sospesa, Bocciata o Completata." },
      { chapter: "Pratiche", selector: ".practice-controls", title: "Ricerca e ordinamento", text: "Cerca per ID o intestazione e ordina per esito, identificativo, cliente, tipologia, finanziaria, valore e, per gli amministratori, agente." },
      { chapter: "Pratiche", selector: ".practice-result-count", title: "Risultati e pagine", text: "Sono mostrati dieci elementi per pagina. Il contatore indica sempre quali risultati stai visualizzando." },
      { chapter: "Pratiche", selector: ".panel", title: "Archivio pratiche", text: "Il contorno comunica visivamente lo stato. Apri una pratica per consultarla; solo un amministratore può modificarne l'esito." },
      { chapter: "Clienti", route: "clients", selector: ".view-toolbar", title: "Anagrafiche clienti", text: "Crea un cliente completo di dati fiscali, contatti, IBAN e indirizzo. Puoi scegliere se condividerlo con gli altri agenti." },
      { chapter: "Clienti", selector: ".card-grid", title: "Clienti personali e condivisi", text: "Le schede indicano chi ha creato il cliente e quante pratiche personali sono collegate. Un cliente collegato a una pratica non può essere eliminato." },
      { chapter: "Catalogo", route: "catalog", selector: ".product-grid", title: "Catalogo e giacenze", text: "Consulta immagini, prezzi, promozioni, formati dei cabinet e disponibilità. Apri la scheda tecnica per tutti i dettagli del prodotto." },
      { chapter: "Quotation Planner", route: "planner", selector: ".planner-shell", title: "Preventivi completamente integrati", text: "Configura Ledwall, Croci, LED Extra o Schermi LCD, verifica quantità e giacenze, calcola Acquisto, Grenke o IFIS e inserisci la pratica senza uscire dal Management Suite." },
      { chapter: "Documenti", route: "documents", selector: ".document-toolbar", title: "Caricamento dei documenti", text: "Carica PDF, immagini e file Office. I trasferimenti avvengono in background e il centro upload mostra avanzamento e file rimanenti." },
      { chapter: "Documenti", selector: ".document-breadcrumb", title: "Cartelle locali", text: "Le cartelle organizzano visivamente i documenti su questo dispositivo senza modificare la loro posizione generale nell'archivio." },
      { chapter: "Documenti", selector: ".document-drop-zone", title: "Trascina e organizza", text: "Trascina un documento dentro una cartella con il mouse oppure tienilo premuto per due secondi sullo smartphone." },
      { chapter: "Attività", route: "activities", selector: ".view-toolbar", title: "Agenda operativa", text: "Crea telefonate, appuntamenti e promemoria. Questa sezione resta locale per offrire una risposta immediata." },
      { chapter: "Attività", selector: ".activity-columns", title: "Da fare e completate", text: "Spunta le attività concluse e consulta separatamente quelle ancora aperte e lo storico delle completate." }
    ];
    if (api.isAdmin()) steps.push(
      { chapter: "Amministrazione", route: "users", selector: ".view-toolbar", title: "Agenti e accessi", text: "Crea e gestisci gli account, assegna i ruoli e attiva o disattiva l'accesso degli utenti." },
      { chapter: "Amministrazione", selector: ".panel", title: "Elenco degli account", text: "Consulta username, contatti, ruolo e stato di ogni agente. Le modifiche sono riservate agli amministratori." },
      { chapter: "Amministrazione", route: "settings", selector: ".admin-settings-tabs", title: "Impostazioni organizzate", text: "Le schede separano dati generali, campi obbligatori, Benvenuto Beta, patch notes e diagnostica del sistema." }
    );
    steps.push({ chapter: "Hai concluso", route: "dashboard", selector: "#tutorialButton", title: "Il tutorial rimane sempre disponibile", text: "Puoi riaprire questa guida in qualsiasi momento tramite il piccolo pulsante Tutorial nella barra superiore. Buon lavoro con Seemax Management Suite!" });
    return steps;
  }

  function showWelcomeMessage() {
    const welcome = welcomeContentSettings();
    if (!messageShouldDisplay("WELCOME", welcome)) return false;
    openModal(welcome.modalTitle, betaWelcomeMessageMarkup(welcome), { wide: true, kicker: "Seemax Management Suite", subtitle: welcome.modalSubtitle, panelClass: "beta-welcome-modal" });
    pendingMessageAcknowledgement = { type: "WELCOME", content: welcome };
    return true;
  }

  function showPatchNotesMessage(force = false) {
    const patch = patchNotesContentSettings();
    if (!force && !messageShouldDisplay("PATCH_NOTES", patch)) return false;
    if (!patch.enabled) return false;
    openModal("Novità Seemax", patchNotesMessageMarkup(patch), { wide: true, kicker: patch.version || "Patch notes", panelClass: "suite-patch-modal" });
    pendingMessageAcknowledgement = { type: "PATCH_NOTES", content: patch };
    return true;
  }

  function showNextStartupMessage() {
    if (tutorialState.active || $("modalRoot").children.length) return false;
    if (pendingWelcomeMessage) {
      pendingWelcomeMessage = false;
      if (showWelcomeMessage()) return true;
    }
    if (pendingPatchNotesMessage) {
      pendingPatchNotesMessage = false;
      if (showPatchNotesMessage()) return true;
    }
    return false;
  }

  function scheduleStartupExperience() {
    pendingWelcomeMessage = messageShouldDisplay("WELCOME", welcomeContentSettings());
    pendingPatchNotesMessage = messageShouldDisplay("PATCH_NOTES", patchNotesContentSettings());
    setTimeout(() => {
      if (showMonthlyAwardIfNeeded()) return;
      showNextStartupMessage();
    }, 350);
    setTimeout(showActivityReminders, 1300);
  }

  function showActivityReminders() {
    if (state.offlinePlannerOnly || !state.data || $("modalRoot").children.length) return;
    const now = Date.now();
    const due = (state.data.activities || []).filter((item) => {
      if (!item.promemoria || ["FATTO", "ANNULLATA"].includes(activityStatus(item))) return false;
      const when = Date.parse(item.promemoria);
      if (!Number.isFinite(when) || when > now + 15 * 60 * 1000) return false;
      return localStorage.getItem(`SEEMAX_ACTIVITY_REMINDER_${item.id}_${item.promemoria}`) !== "1";
    });
    if (!due.length) return;
    due.forEach((item) => localStorage.setItem(`SEEMAX_ACTIVITY_REMINDER_${item.id}_${item.promemoria}`, "1"));
    const body = `<div class="activity-reminder-list">${due.map((item) => `<article><span>🔔</span><div><strong>${esc(item.titolo)}</strong><p>${esc(item.tipo || "Attività")} · scadenza ${dateIt(item.scadenza || item.data)}</p>${item.practiceLabel ? `<small>${esc(item.practiceLabel)}</small>` : ""}</div></article>`).join("")}</div><div class="form-actions"><button class="btn ghost" data-action="close-modal">Più tardi</button><button class="btn primary" data-action="open-activities">Apri agenda</button></div>`;
    openModal(due.length === 1 ? "Promemoria attività" : `${due.length} promemoria attività`, body, { kicker: "Agenda personale" });
  }

  function startTutorial() {
    closeModal();
    tutorialState.active = true;
    tutorialState.index = 0;
    tutorialState.steps = tutorialSteps();
    tutorialState.previousRoute = state.route;
    localStorage.setItem(tutorialStorageKey(), JSON.stringify({ status: "started", index: 0 }));
    showTutorialStep();
  }

  function stopTutorial(completed = false) {
    tutorialState.active = false;
    $("tutorialRoot").innerHTML = "";
    document.body.classList.remove("tutorial-active");
    setSidebarOpen(false);
    localStorage.setItem(tutorialStorageKey(), JSON.stringify({ status: completed ? "completed" : "interrupted", index: tutorialState.index }));
    if (completed) { go("dashboard"); toast("Super Tutorial completato. Potrai riaprirlo quando vuoi."); }
    setTimeout(() => { if (!showMonthlyAwardIfNeeded()) showNextStartupMessage(); }, 500);
  }

  function showTutorialStep() {
    if (!tutorialState.active) return;
    const step = tutorialState.steps[tutorialState.index];
    if (!step) { stopTutorial(true); return; }
    if (step.route && state.route !== step.route) go(step.route);
    const root = $("tutorialRoot");
    root.innerHTML = `<div class="tutorial-layer" role="dialog" aria-modal="true" aria-label="Super Tutorial"><div class="tutorial-spotlight"></div><section class="tutorial-card"><header><span>${esc(step.chapter)}</span><strong>${tutorialState.index + 1} / ${tutorialState.steps.length}</strong></header><div class="tutorial-progress"><i style="width:${Math.round((tutorialState.index + 1) / tutorialState.steps.length * 100)}%"></i></div><h2>${esc(step.title)}</h2><p>${esc(step.text)}</p><footer><button class="btn ghost" data-action="stop-tutorial">Interrompi</button><div><button class="btn soft" data-action="tutorial-previous" ${tutorialState.index === 0 ? "disabled" : ""}>← Indietro</button><button class="btn primary" data-action="tutorial-next">${tutorialState.index === tutorialState.steps.length - 1 ? "Concludi" : "Avanti →"}</button></div></footer></section></div>`;
    document.body.classList.add("tutorial-active");
    const mobileNav = window.matchMedia("(max-width: 800px)").matches && step.selector === ".main-nav";
    setSidebarOpen(mobileNav);
    setTimeout(() => positionTutorialSpotlight(step.selector), step.route === "planner" ? 180 : 40);
  }

  function positionTutorialSpotlight(selector) {
    if (!tutorialState.active) return;
    const target = document.querySelector(selector);
    const spotlight = $("tutorialRoot").querySelector(".tutorial-spotlight");
    if (!target || !spotlight) { spotlight && spotlight.classList.add("is-hidden"); return; }
    target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    setTimeout(() => {
      if (!tutorialState.active || !spotlight) return;
      const rect = target.getBoundingClientRect();
      const pad = 8;
      spotlight.style.left = `${Math.max(6, rect.left - pad)}px`;
      spotlight.style.top = `${Math.max(6, rect.top - pad)}px`;
      spotlight.style.width = `${Math.min(innerWidth - 12, rect.width + pad * 2)}px`;
      spotlight.style.height = `${Math.min(innerHeight - 12, rect.height + pad * 2)}px`;
    }, 180);
  }

  function moveTutorial(direction) {
    const next = tutorialState.index + direction;
    if (next >= tutorialState.steps.length) { stopTutorial(true); return; }
    tutorialState.index = Math.max(0, next);
    localStorage.setItem(tutorialStorageKey(), JSON.stringify({ status: "started", index: tutorialState.index }));
    showTutorialStep();
  }

  async function showApp(options = {}) {
    state.offlinePlannerOnly = false;
    document.body.classList.remove("offline-planner-only");
    state.practiceLayout = "";
    expandedRankingUser = "";
    rankingLayout = "list";
    try { if (localStorage.getItem(rankingLayoutKey()) === "cards") rankingLayout = "cards"; } catch (_) { /* La memoria locale è facoltativa. */ }
    resetListingStateForSession();
    $("loginScreen").classList.add("is-hidden");
    $("app").classList.remove("is-hidden");
    setUser();
    renderNav();
    /* Anche durante un refresh manuale proviamo prima il database. La copia
       locale resta però disponibile come rete di sicurezza: un rallentamento
       momentaneo di Apps Script non deve lasciare l'utente davanti a una
       schermata vuota. */
    const fallbackCached = !config.demoMode && api.cachedBootstrap ? api.cachedBootstrap() : null;
    /* La cache validata viene mostrata subito anche dopo F5. Il refresh reale
       prosegue in background e non blocca l'accesso né ricostruisce un modulo
       che l'utente abbia già iniziato a compilare. */
    const cached = fallbackCached;
    let openingCheck;
    try {
      if (!cached) {
        await loadAll(true, { force: !!options.forceFresh });
        go(location.hash.replace("#", "") || "dashboard", false);
      } else {
        applyWorkspaceSnapshot(cached);
        go(location.hash.replace("#", "") || "dashboard", false);
        /* Non attendiamo il bootstrap remoto: la schermata di accesso puo
           chiudersi subito usando la cache validata. La sincronizzazione
           prosegue davvero in background e aggiorna la vista soltanto quando
           non esiste un modulo attivo. */
        openingCheck = loadAll(false, { force: !!options.forceFresh, recovery: true }).then(() => {
          requestRouteRender();
          return true;
        }).catch(() => {
          setConnectionState();
          toast("Dati locali disponibili. Il database verrà aggiornato al prossimo collegamento.", "warning");
          return false;
        });
      }
      if (options.opening) await window.SeemaxLaunchIntro?.playOnce(openingCheck);
      scheduleStartupExperience();
    } catch (error) {
      if (fallbackCached && String(error.code || "") !== "BACKEND_VERSION_MISMATCH") {
        applyWorkspaceSnapshot(fallbackCached);
        go(location.hash.replace("#", "") || "dashboard", false);
        toast(`Database temporaneamente non raggiungibile. Stai visualizzando l'ultima copia locale: ${error.message}`, "warning");
      } else {
        toast(error.message, "danger");
        const versionMismatch = String(error.code || "") === "BACKEND_VERSION_MISMATCH";
        $("viewContainer").innerHTML = emptyState(versionMismatch ? "Backend da aggiornare" : "Connessione in ripristino", versionMismatch ? `Pubblica Code.gs ${esc(config.version)} come nuova versione del deployment Apps Script, quindi ricarica la pagina.` : "La rete mobile o Google Apps Script non hanno ancora risposto. Il sistema riproverà automaticamente senza richiedere un refresh della pagina.", versionMismatch ? "Ricarica" : "Riprova ora", "reload");
        if (!versionMismatch) scheduleConnectionRetry();
      }
    }
  }

  function isInstalledApp() {
    return !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  }

  function showOfflinePlannerWelcome() {
    if (offlinePlannerNoticeShown) return;
    offlinePlannerNoticeShown = true;
    const body = `<div class="offline-planner-welcome-content"><span aria-hidden="true">🧮</span><p><strong>Attualmente sei senza connessione.</strong> Riconnettiti a una rete per avere accesso completo al Seemax Management Suite. Utilizza il Planner per creare ed esportare un preventivo.</p></div><div class="form-actions"><button type="button" class="btn primary" data-action="close-modal">CONFERMA</button></div>`;
    openModal("MODALITÀ PLANNER ATTIVA", body, {
      kicker: "Seemax Quotation Planner",
      subtitle: "Funzionamento locale disponibile",
      panelClass: "offline-planner-welcome",
      dismissible: false
    });
  }

  function openOfflinePlanner() {
    state.offlinePlannerOnly = true;
    document.body.classList.add("offline-planner-only");
    const cached = api.cachedBootstrap ? api.cachedBootstrap() : null;
    state.data = cached || { noOfflineCatalog: true, clients: [], practices: [], products: [], documents: [], activities: [], users: [], rankings: [], notifications: [], movements: [], settings: {}, patchNotes: {}, dashboard: { totals: {}, revenue: {}, pipeline: [], recentPractices: [], nextActivities: [] } };
    state.data.activities = [];
    $("loginScreen").classList.add("is-hidden");
    $("app").classList.remove("is-hidden");
    renderNav();
    go("planner", false);
    setConnectionState();
    requestAnimationFrame(showOfflinePlannerWelcome);
  }

  function showLogin() {
    document.body.classList.remove("planner-route");
    if (window.SeemaxPixelLab) window.SeemaxPixelLab.reset();
    if (window.SeemaxNativePlanner) window.SeemaxNativePlanner.resetSession();
    $("app").classList.add("is-hidden");
    $("loginScreen").classList.remove("is-hidden");
    $("loginError").textContent = "";
    const keyInput = $("loginKey");
    const visibilityButton = document.querySelector("[data-action='toggle-login-password']");
    if (keyInput) keyInput.type = "password";
    if (visibilityButton) {
      visibilityButton.classList.remove("is-visible");
      visibilityButton.setAttribute("aria-pressed", "false");
      visibilityButton.setAttribute("aria-label", "Mostra Chiave ID");
    }
    if (config.demoMode) {
      $("demoCredentials").innerHTML = `<strong>Accessi dimostrativi</strong><button type="button" data-demo-login="admin">ADMIN · admin.demo / DEMO-ADMIN</button><button type="button" data-demo-login="agent">AGENTE · agente.demo / DEMO-AGENTE</button>`;
    } else $("demoCredentials").innerHTML = "";
  }

  function go(route, updateHash = true) {
    const allowed = route === "profile" || visibleNav().some((item) => item.id === route);
    const nextRoute = allowed ? route : (state.offlinePlannerOnly ? "planner" : "dashboard");
    const changed = state.route !== nextRoute;
    const applyRoute = () => {
      state.route = nextRoute;
      if (state.route !== "documents") heldDocumentId = "";
      if (updateHash) history.replaceState(null, "", "#" + state.route);
      const meta = ROUTE_META[state.route];
      $("pageTitle").textContent = meta[0];
      $("pageSubtitle").textContent = meta[1];
      $("pageEyebrow").textContent = state.route === "planner" ? "Strumento integrato" : "Seemax Management";
      renderNav();
      renderRoute(true);
      if (["catalog", "practices", "planner"].includes(state.route)) void syncInventory(true);
      setSidebarOpen(false);
      $("viewContainer").focus({ preventScroll: true });
    };
    if (changed && document.startViewTransition && !tutorialState.active) document.startViewTransition(applyRoute);
    else applyRoute();
  }

  function renderRoute(animate = false, options = {}) {
    document.body.classList.toggle("planner-route",state.route === "planner");
    if (!state.data && state.route !== "settings") return;
    const mountedPlanner = $("nativePlannerRoot");
    /* Gli aggiornamenti del bootstrap e le operazioni concluse in background
       non devono ricostruire lo Shadow DOM del Planner mentre l'utente sta
       lavorando. Il remount resta disponibile soltanto tramite Riprova. */
    if (state.route === "planner" && mountedPlanner && mountedPlanner.dataset.plannerMounted === "1" && !options.forcePlannerRemount) return;
    if (mountedPlanner && window.SEEMAX_PLANNER_RUNTIME && typeof window.SEEMAX_PLANNER_RUNTIME.persistActiveSession === "function") {
      try { window.SEEMAX_PLANNER_RUNTIME.persistActiveSession(); } catch (error) { /* il salvataggio locale non blocca la navigazione */ }
    }
    const renders = { dashboard: renderDashboard, practices: renderPractices, clients: renderClients, catalog: renderCatalog, planner: renderPlanner, documents: renderDocuments, activities: renderActivities, rankings: renderRankings, users: renderUsers, settings: renderSettings, profile: renderProfile };
    $("viewContainer").innerHTML = renders[state.route]();
    if (state.route === "rankings" || state.route === "profile") void loadProfilePhotos($("viewContainer"));
    if (state.route === "planner" && window.SeemaxNativePlanner) {
      window.SeemaxNativePlanner.mount($("nativePlannerRoot"), {
        session: api.getSession(),
        clients: state.data.clients || [],
        products: state.data.products || [],
        settings: state.data.settings || {},
        patchNotes: state.data.patchNotes || {},
        version: config.version,
        offlineOnly: state.offlinePlannerOnly,
        hasCatalogSnapshot: !state.data.noOfflineCatalog
      });
    }
    if (animate) {
      const view = $("viewContainer");
      view.classList.remove("route-enter");
      void view.offsetWidth;
      view.classList.add("route-enter");
      setTimeout(() => view.classList.remove("route-enter"), 360);
    }
  }

  function emptyState(title, text, button, action) {
    return `<div class="empty-state"><span>✨</span><h3>${esc(title)}</h3><p>${esc(text)}</p>${button ? `<button class="btn primary" data-action="${action}">${esc(button)}</button>` : ""}</div>`;
  }

  function viewToolbar(label, action, extra = "") {
    return `<div class="view-toolbar"><div>${extra}</div>${action ? `<button class="btn primary" data-action="${action}">＋ ${esc(label)}</button>` : ""}</div>`;
  }

  function renderDashboard() {
    const d = state.data.dashboard || {};
    const totals = d.totals || {};
    const revenue = d.revenue || {};
    const maxPipeline = Math.max(1, ...(d.pipeline || []).map((item) => item.count));
    return `
      <div class="welcome-panel">
        <div><span class="eyebrow light">Centro operativo</span><h2>Buon lavoro, ${esc((api.getSession() || {}).displayName || "Utente")}.</h2><p>Qui trovi ciò che richiede attenzione oggi e l’andamento delle pratiche commerciali.</p></div>
        <div class="welcome-actions"><button class="btn white" data-action="new-practice">＋ Nuova pratica</button><button class="btn glass" data-route="planner">Apri Quotation Planner</button></div>
      </div>
      <div class="kpi-grid">
        ${kpi("Clienti registrati", totals.clients, "👥", "blue", "clients")}
        ${kpi("Pratiche aperte", totals.practices, "📋", "violet", "practices")}
        ${kpi("Valore pipeline", euros(totals.value), "💶", "green", "practices")}
        ${kpi("Attività aperte", totals.activities, "✅", "orange", "activities")}
      </div>
      <section class="revenue-panel">
        <div class="panel-head"><div><span class="section-kicker">Fatturato</span><h3>Avanzamento verso l’obiettivo</h3></div><span class="revenue-target">Obiettivo ${euros(revenue.target || 0)}</span></div>
        <div class="revenue-grid">
          ${revenueCard("Il tuo fatturato", revenue.personal, revenue.target, "Pratiche completate assegnate a te")}
          ${revenueCard("Fatturato complessivo Seemax", revenue.company, revenue.target, "Tutte le pratiche completate")}
        </div>
      </section>
      ${agentOfMonthDashboardCard(d.agentOfMonth)}
      <div class="dashboard-grid">
        <section class="panel span-7">
          <div class="panel-head"><div><span class="section-kicker">Pipeline</span><h3>Stato delle pratiche</h3></div><button class="text-button" data-route="practices">Vedi tutte →</button></div>
          <div class="pipeline-chart">${(d.pipeline || []).map((item) => `<div class="pipeline-row"><span>${esc(item.status)}</span><div><i style="width:${Math.max(4, item.count / maxPipeline * 100)}%"></i></div><strong>${item.count}</strong></div>`).join("")}</div>
        </section>
        <section class="panel span-5">
          <div class="panel-head"><div><span class="section-kicker">Agenda</span><h3>Prossime attività</h3></div><button class="text-button" data-action="new-activity">＋ Aggiungi</button></div>
          <div class="activity-list">${(d.nextActivities || []).length ? d.nextActivities.map(activityItem).join("") : emptyState("Nessuna attività", "Non risultano attività aperte.")}</div>
        </section>
        <section class="panel span-12">
          <div class="panel-head"><div><span class="section-kicker">Aggiornamenti</span><h3>Pratiche recenti</h3></div><button class="text-button" data-route="practices">Archivio pratiche →</button></div>
          ${practiceTable(d.recentPractices || [], true)}
        </section>
      </div>`;
  }

  function revenueCard(label, value, target, note) {
    const amount = Number(value || 0);
    const goal = Number(target || 0);
    const ratio = goal > 0 ? Math.min(1, amount / goal) : 0;
    const percent = Math.round(ratio * 100);
    const hue = Math.round(ratio * 120);
    return `<article class="revenue-card" style="--revenue-hue:${hue};--revenue-progress:${percent}%"><div><span>${esc(label)}</span><strong>${euros(amount)}</strong><small>${esc(note)}</small></div><em>${percent}%</em><div class="revenue-progress"><i></i></div></article>`;
  }

  function agentOfMonthDashboardCard(data) {
    const award = data && data.award;
    return `<section class="agent-month-dashboard ${data && data.isCurrentUserWinner ? "personal-win" : ""}"><div class="agent-month-medal">🏆</div><div><span class="section-kicker">Agente del mese</span><h3>${award ? esc(award.agent) : "Classifica mensile"}</h3><p>${award ? `${esc(award.label)} · ${euros(award.total)} di fatturato completato` : "Lo storico si popolerà con le pratiche completate."}</p></div><div class="agent-month-actions"><button class="btn ghost" data-action="trophy-board">Bacheca trofei</button><button class="btn soft" data-action="agent-month-details">Maggiori dettagli</button></div></section>`;
  }

  function applyChampionTheme() {
    const winner = !!(state.data && state.data.dashboard && state.data.dashboard.agentOfMonth && state.data.dashboard.agentOfMonth.isCurrentUserWinner);
    $("app").classList.toggle("agent-month-champion", winner);
    $("userMenuButton").classList.toggle("month-champion", winner);
    $("userMenuButton").title = winner ? "Agente del mese · Emblema Gold" : "Profilo utente";
  }

  function showMonthlyAwardIfNeeded() {
    const data = state.data && state.data.dashboard && state.data.dashboard.agentOfMonth;
    if (!data || !data.award) return false;
    const session = api.getSession() || {};
    const key = `SEEMAX_AGENT_MONTH_SEEN_${session.username || "user"}_${data.currentPeriod}`;
    if (localStorage.getItem(key) === "1") return false;
    localStorage.setItem(key, "1");
    openAgentMonthWelcome();
    return true;
  }

  function openAgentMonthWelcome() {
    const data = state.data && state.data.dashboard && state.data.dashboard.agentOfMonth;
    const award = data && data.award;
    if (!award) { openAgentMonthDetails(); return; }
    const top = award.topPractice || {};
    const body = `<div class="agent-month-welcome"><div class="agent-month-trophy">🏆</div><span class="agent-month-label">AGENTE DEL MESE</span><h3>${esc(award.agent)}</h3><p class="agent-month-period">Risultato di ${esc(award.label)}</p><div class="agent-month-winning-practice"><small>PRATICA DI MAGGIOR VALORE</small><strong>${esc(top.id || "—")} · ${esc(top.client || "—")}</strong><span>${euros(top.value || 0)}</span></div><div class="agent-month-total"><span>Fatturato totale completato</span><strong>${euros(award.total)}</strong><small>${award.count} ${award.count === 1 ? "pratica completata" : "pratiche completate"}</small></div><div class="form-actions"><button class="btn ghost" data-action="close-modal">Continua</button><button class="btn primary" data-action="agent-month-details">Maggiori dettagli</button></div></div>`;
    openModal("Benvenuto nel nuovo mese!", body, { wide: true, kicker: "Seemax celebra i risultati" });
  }

  function openAgentMonthDetails() {
    const data = state.data && state.data.dashboard && state.data.dashboard.agentOfMonth;
    if (!data) return;
    const leaderNames = { ACQUISTO: "Acquisto", NOLEGGIO: "Noleggio", LEASING: "Leasing", COMPLESSIVO: "Complessivo" };
    const leaders = Object.keys(leaderNames).map((type) => {
      const row = (data.leaders || {})[type];
      return `<article class="agent-leader-card ${type.toLowerCase()}"><span>${type === "ACQUISTO" ? "🛒" : type === "NOLEGGIO" ? "🔄" : type === "LEASING" ? "🏦" : "🏆"}</span><div><small>${leaderNames[type]}</small><strong>${row ? esc(row.agent) : "Nessun risultato"}</strong><em>${row ? euros(row.total) : "—"}</em>${row ? `<p>${row.count} pratiche completate${row.topPractice ? ` · Top ${esc(row.topPractice.id)} (${euros(row.topPractice.value)})` : ""}</p>` : ""}</div></article>`;
    }).join("");
    const history = (data.history || []).map((row) => `<tr><td><strong>${esc(row.label)}</strong></td><td>${esc(row.agent)}</td><td>${esc((row.topPractice || {}).id || "—")}<small>${esc((row.topPractice || {}).client || "")}</small></td><td>${row.count}</td><td><strong>${euros(row.total)}</strong></td></tr>`).join("");
    const referenceLabel = data.referenceLabel || (data.award && data.award.label) || "mese precedente";
    const body = `<div class="agent-month-details"><div class="agent-detail-actions"><button class="btn gold" data-action="trophy-board">🏅 Apri la mia bacheca trofei</button></div><section><span class="section-kicker">Mese di riferimento</span><h3>Risultati di ${esc(referenceLabel)}</h3><div class="agent-leaders-grid">${leaders}</div></section><section><span class="section-kicker">Storico mensile</span><h3>Agenti del mese</h3>${history ? `<div class="table-wrap"><table><thead><tr><th>Mese</th><th>Agente</th><th>Pratica principale</th><th>Pratiche</th><th>Fatturato</th></tr></thead><tbody>${history}</tbody></table></div>` : emptyState("Nessun mese disponibile", "Completa una pratica per iniziare la classifica.")}</section><p class="agent-month-note">Ogni risultato considera esclusivamente le pratiche COMPLETATE nel mese indicato. Le pratiche di mesi diversi e le provvigioni non vengono conteggiate.</p></div>`;
    openModal("Agente del mese", body, { wide: true, kicker: "Classifiche Seemax", subtitle: `Risultati di ${referenceLabel} e storico mensile` });
  }

  function openTrophyBoard() {
    const achievements = profileAchievements();
    const unlocked = achievements.filter((item) => item.unlocked).length;
    const cards = achievements.map((item) => {
      const percent = Math.min(100, Math.round(Number(item.current || 0) / Number(item.target || 1) * 100));
      const progress = item.currency ? `${euros(item.current)} / ${euros(item.target)}` : `${item.current} / ${item.target}`;
      return `<article class="trophy-slot ${item.unlocked ? "unlocked" : "locked"}"><div class="trophy-icon">${item.unlocked ? item.icon : "🔒"}</div><div><small>${item.betaUnlocked ? "DISPONIBILE PER ADMIN" : item.unlocked ? "TROFEO SBLOCCATO" : "OBIETTIVO IN CORSO"}</small><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p><div class="trophy-progress"><i style="width:${percent}%"></i></div><strong>${progress}</strong></div></article>`;
    }).join("");
    const body = `<div class="trophy-board"><div class="trophy-board-head"><span>🏅</span><div><h3>${unlocked} trofei disponibili su ${achievements.length}</h3><p>${betaTrophiesUnlocked() ? "L’account ADMIN può verificare e utilizzare tutti i riconoscimenti." : "Ogni risultato viene aggiornato automaticamente dai dati delle tue pratiche e dei tuoi clienti successivi all’avvio operativo."}</p></div></div><div class="trophy-grid">${cards}</div></div>`;
    openModal("La mia bacheca trofei", body, { wide: true, kicker: "Obiettivi e riconoscimenti" });
  }

  function currentProfileUser() {
    const session = api.getSession() || {};
    return (state.data.users || []).find((user) => String(user.username || "") === String(session.username || "")) || session;
  }

  function profileAchievements() {
    const source = (((state.data || {}).dashboard || {}).agentOfMonth || {}).achievements || [];
    const adminUnlock = betaTrophiesUnlocked();
    return source.map((item) => ({ ...item, betaUnlocked: adminUnlock && !item.unlocked, unlocked: adminUnlock ? true : !!item.unlocked }));
  }

  function parseProfileBoard(user, achievements) {
    let selected = [];
    try { selected = JSON.parse(user.bacheca_trofei_json || "[]"); } catch (error) { selected = []; }
    const available = new Set(achievements.filter((item) => item.unlocked).map((item) => item.id));
    selected = selected.filter((id, index) => available.has(id) && selected.indexOf(id) === index).slice(0, 8);
    return selected;
  }

  function profileStatistics() {
    const session = api.getSession() || {};
    const username = String(session.username || "");
    const displayName = String(session.displayName || session.nome_visualizzato || "");
    const completed = (state.data.practices || []).filter((practice) => practice.stato === "Completata" && (String(practice.agent_username || "") === username || (!practice.agent_username && String(practice.agente || "") === displayName)));
    const displayTotals = {};
    completed.forEach((practice) => {
      let inventory = [];
      try { inventory = JSON.parse(practice.righe_magazzino_json || "[]"); } catch (error) { inventory = []; }
      if (inventory.length) inventory.forEach((line) => {
        const raw = String(line.modello_display || line.descrizione || line.prodotto || line.product_id || "");
        const match = raw.match(/P(?:1\.9|2\.5|3\.91|3|4)/i);
        const model = match ? match[0].toUpperCase() : raw || "Non indicato";
        displayTotals[model] = (displayTotals[model] || 0) + Math.max(1, Number(line.quantita || line.quantity || 1));
      });
      else {
        const models = String(practice.modelli_display || "").match(/P(?:1\.9|2\.5|3\.91|3|4)/ig) || [];
        models.forEach((model) => { const key = model.toUpperCase(); displayTotals[key] = (displayTotals[key] || 0) + 1; });
      }
    });
    const favoriteDisplay = Object.entries(displayTotals).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    const typeTotals = {};
    completed.forEach((practice) => { const type = String(practice.tipo_pratica || "Non indicata").toUpperCase(); typeTotals[type] = (typeTotals[type] || 0) + 1; });
    const favoriteType = Object.entries(typeTotals).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    const highest = completed.slice().sort((a, b) => Number(b.valore || 0) - Number(a.valore || 0))[0] || null;
    return {
      completed: completed.length,
      favoriteDisplay: favoriteDisplay ? favoriteDisplay[0] : "—",
      favoriteDisplayCount: favoriteDisplay ? favoriteDisplay[1] : 0,
      favoriteType: favoriteType ? favoriteType[0] : "—",
      favoriteTypeCount: favoriteType ? favoriteType[1] : 0,
      highest,
      commissions: completed.reduce((sum, practice) => sum + Number(practice.valore_provvigione || 0), 0)
    };
  }

  function renderProfile() {
    const session = api.getSession() || {};
    const user = currentProfileUser();
    const appearance = profileAppearance(user);
    const displayName = profileDisplayName(user, session);
    const achievements = profileAchievements();
    const boardIds = parseProfileBoard(user, achievements);
    const byId = Object.fromEntries(achievements.map((item) => [item.id, item]));
    const stats = profileStatistics();
    const board = boardIds.map((id, index) => {
      const item = byId[id];
      if (!item) return "";
      return `<article class="profile-trophy" style="--trophy-delay:${index * 55}ms"><span>${item.icon}</span><div><small>RICONOSCIMENTO</small><strong>${esc(item.title)}</strong><p>${esc(item.description)}</p></div></article>`;
    }).join("");
    const highest = stats.highest;
    return `<div class="profile-page">
      <section class="profile-hero profile-theme-${appearance.theme} ${(((state.data.dashboard || {}).agentOfMonth || {}).isCurrentUserWinner) ? "gold" : ""}" style="--profile-accent:${appearance.color};--profile-accent-rgb:${appearance.rgb}">
        <div class="profile-avatar ${appearance.icon ? "uses-icon" : ""}">${profileAvatarContent(user, appearance.icon || initials(displayName))}</div>
        <div class="profile-identity"><span class="section-kicker">Profilo Seemax</span><h2>${esc(displayName)}</h2><p>${esc(user.descrizione_profilo || "Aggiungi una descrizione per raccontare il tuo ruolo, il tuo metodo di lavoro o i tuoi obiettivi professionali.")}</p><div><span>${badge(user.ruolo || user.role || "AGENTE")}</span>${((state.data.dashboard || {}).agentOfMonth || {}).isCurrentUserWinner ? `<em>🏆 AGENTE DEL MESE</em>` : ""}</div></div>
        <button class="btn white profile-edit-button" data-action="edit-profile">✦ Personalizza profilo</button>
      </section>
      <section class="profile-stats-grid">
        <article><span>🖥️</span><div><small>Schermo più utilizzato</small><strong>${esc(stats.favoriteDisplay)}</strong><p>${stats.favoriteDisplayCount ? `${stats.favoriteDisplayCount} cabinet in pratiche completate` : "Nessun dato disponibile"}</p></div></article>
        <article><span>💼</span><div><small>Pratica dal valore più alto</small><strong>${highest ? euros(highest.valore) : "—"}</strong><p>${highest ? `${esc(highest.numero || highest.id)} · ${esc(highest.cliente || "Cliente")}` : "Nessuna pratica completata"}</p></div></article>
        <article><span>📊</span><div><small>Tipologia preferita</small><strong>${esc(stats.favoriteType)}</strong><p>${stats.favoriteTypeCount ? `${stats.favoriteTypeCount} pratiche completate` : "Nessun dato disponibile"}</p></div></article>
        <article><span>💰</span><div><small>Provvigioni ottenute finora</small><strong>${euros(stats.commissions)}</strong><p>Calcolate su ${stats.completed} pratiche completate</p></div></article>
      </section>
      <section class="panel profile-board-panel"><div class="panel-head"><div><span class="section-kicker">La tua collezione</span><h3>Bacheca trofei</h3><p>${betaTrophiesUnlocked() ? "L’account ADMIN può organizzare e mostrare fino a otto riconoscimenti tra quelli disponibili." : "Organizza e mostra fino a otto riconoscimenti tra quelli che hai sbloccato."}</p></div><button class="btn gold" data-action="edit-profile-board">🏅 Modifica bacheca</button></div>
        <div class="profile-trophy-board">${board || `<div class="profile-board-empty"><span>✨</span><h3>Sembra un po’ vuoto qui.</h3><p>Perché non lo abbellisci con i tuoi traguardi?</p></div>`}</div>
      </section>
    </div>`;
  }

  function openProfileEditor() {
    const user = currentProfileUser();
    const session = api.getSession() || {};
    const appearance = profileAppearance(user);
    const officialName = String(user.nome_visualizzato || user.displayName || session.displayName || session.username || "Utente");
    const displayName = profileDisplayName(user, session);
    const themeOptions = PROFILE_THEMES.map((item) => `<label class="profile-theme-choice"><input type="radio" name="tema_profilo" value="${item.id}" ${appearance.theme === item.id ? "checked" : ""}><span class="profile-theme-swatch profile-theme-${item.id}" style="--profile-accent:${appearance.color};--profile-accent-rgb:${appearance.rgb}"><i></i></span><strong>${esc(item.label)}</strong><small>${esc(item.description)}</small></label>`).join("");
    const colorOptions = PROFILE_COLORS.map((item) => `<label class="profile-color-choice" title="${esc(item.label)}"><input type="radio" name="colore_profilo" value="${item.value}" ${appearance.color === item.value ? "checked" : ""}><span style="--choice-color:${item.value}"></span><small>${esc(item.label)}</small></label>`).join("");
    const iconOptions = PROFILE_ICONS.map((item) => `<label class="profile-icon-choice" title="${esc(item.label)}"><input type="radio" name="icona_profilo" value="${esc(item.value)}" ${appearance.icon === item.value ? "checked" : ""}><span>${item.value ? esc(item.value) : esc(initials(displayName))}</span><small>${esc(item.label)}</small></label>`).join("");
    const body = `<form id="profileForm">
      <div id="profileCustomizerPreview" class="profile-customizer-preview profile-theme-${appearance.theme}" style="--profile-accent:${appearance.color};--profile-accent-rgb:${appearance.rgb}"><div class="profile-avatar ${appearance.icon ? "uses-icon" : ""}" data-profile-preview-avatar>${profileAvatarContent(user, appearance.icon || initials(displayName))}</div><div><span>ANTEPRIMA PROFILO</span><h3 data-profile-preview-name>${esc(displayName)}</h3><p data-profile-preview-description>${esc(user.descrizione_profilo || "Aggiungi una descrizione personale.")}</p></div></div>
      <fieldset class="profile-customizer-section profile-photo-controls"><legend>Foto profilo</legend>
        <label for="profilePhotoFile">Carica una foto</label><small id="profilePhotoHint">JPG, PNG o WebP fino a 12 MB. La foto è visibile agli altri utenti nella classifica.</small>
        <div><input id="profilePhotoFile" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-describedby="profilePhotoHint"><button type="button" class="btn ghost" data-action="remove-profile-photo" ${user.foto_profilo_rev ? "" : "hidden"}>Rimuovi foto</button></div>
        <p data-photo-status role="status" aria-live="polite"></p></fieldset>
      <div class="profile-personal-fields">
        <label>Nome mostrato nel profilo<input name="nome_profilo" maxlength="80" value="${esc(user.nome_profilo || "")}" placeholder="${esc(officialName)}"><small>Lascia vuoto per utilizzare il nome ufficiale: ${esc(officialName)}.</small></label>
        <label>La tua descrizione<textarea name="descrizione_profilo" maxlength="420" placeholder="Racconta qualcosa di te…">${esc(user.descrizione_profilo || "")}</textarea><small>Massimo 420 caratteri.</small></label>
      </div>
      <fieldset class="profile-customizer-section"><legend>Tema della card</legend><div class="profile-theme-grid">${themeOptions}</div></fieldset>
      <fieldset class="profile-customizer-section"><legend>Colore principale</legend><div class="profile-color-grid">${colorOptions}</div></fieldset>
      <fieldset class="profile-customizer-section"><legend>Icona profilo</legend><div class="profile-icon-grid">${iconOptions}</div></fieldset>
      <div class="form-actions"><button class="btn ghost" type="button" data-action="close-modal">Annulla</button><button class="btn primary" type="submit">Salva profilo</button></div>
    </form>`;
    openModal("Personalizza il tuo profilo", body, { wide: true, kicker: "Spazio personale", subtitle: "Nome pubblico, descrizione e stile della card" });
  }

  function updateProfileCustomizerPreview() {
    const form = document.querySelector("#profileForm");
    const preview = document.querySelector("#profileCustomizerPreview");
    if (!form || !preview) return;
    const user = currentProfileUser();
    const session = api.getSession() || {};
    const officialName = String(user.nome_visualizzato || user.displayName || session.displayName || session.username || "Utente");
    const selected = profileAppearance({
      tema_profilo: form.elements.tema_profilo.value,
      colore_profilo: form.elements.colore_profilo.value,
      icona_profilo: form.elements.icona_profilo.value
    });
    const name = String(form.elements.nome_profilo.value || "").trim() || officialName;
    const description = String(form.elements.descrizione_profilo.value || "").trim() || "Aggiungi una descrizione personale.";
    preview.className = `profile-customizer-preview profile-theme-${selected.theme}`;
    preview.style.setProperty("--profile-accent", selected.color);
    preview.style.setProperty("--profile-accent-rgb", selected.rgb);
    const avatar = preview.querySelector("[data-profile-preview-avatar]");
    avatar.innerHTML = profileAvatarContent(user, selected.icon || initials(name), form.photoDraft);
    const hasPhoto = form.photoDraft === undefined ? !!user.foto_profilo_rev : !!form.photoDraft;
    form.querySelector('[data-action="remove-profile-photo"]').hidden = !hasPhoto;
    void loadProfilePhotos(avatar);
    avatar.classList.toggle("uses-icon", !!selected.icon);
    preview.querySelector("[data-profile-preview-name]").textContent = name;
    preview.querySelector("[data-profile-preview-description]").textContent = description;
  }

  function profileBoardOrderedMarkup(available) {
    const ordered = profileBoardDraft.map((id, index) => {
      const item = available.find((entry) => entry.id === id);
      return item ? `<article class="profile-board-sort-item" draggable="true" data-profile-trophy-id="${esc(id)}"><span>${item.icon}</span><strong>${index + 1}. ${esc(item.title)}</strong><div><button type="button" data-action="profile-board-move" data-id="${esc(id)}" data-direction="-1" ${index === 0 ? "disabled" : ""}>↑</button><button type="button" data-action="profile-board-move" data-id="${esc(id)}" data-direction="1" ${index === profileBoardDraft.length - 1 ? "disabled" : ""}>↓</button><button type="button" data-action="profile-board-toggle" data-id="${esc(id)}">×</button></div></article>` : "";
    }).join("");
    return ordered || `<div class="profile-sort-empty">La bacheca è vuota. Aggiungi un trofeo oppure salvala così.</div>`;
  }

  function openProfileBoardEditor(preserveDraft = false) {
    const user = currentProfileUser();
    const achievements = profileAchievements();
    if (!preserveDraft) profileBoardDraft = parseProfileBoard(user, achievements);
    const available = achievements.filter((item) => item.unlocked);
    const renderAvailable = available.map((item) => `<button type="button" class="profile-available-trophy ${profileBoardDraft.includes(item.id) ? "selected" : ""}" data-action="profile-board-toggle" data-id="${esc(item.id)}"><span>${item.icon}</span><div><strong>${esc(item.title)}</strong><small>${profileBoardDraft.includes(item.id) ? "Nella bacheca" : "Aggiungi"}</small></div></button>`).join("");
    const body = `<form id="profileBoardForm"><div class="profile-editor-grid"><section><span class="section-kicker">Trofei disponibili</span><h3>${available.length} riconoscimenti ${betaTrophiesUnlocked() ? "disponibili" : "sbloccati"}</h3><div class="profile-available-grid">${renderAvailable || "Nessun trofeo ancora disponibile."}</div></section><section><span class="section-kicker">Ordine in bacheca</span><h3 data-profile-board-count>${profileBoardDraft.length} di 8 posizioni occupate</h3><p>Trascina i trofei o usa le frecce per cambiarne l’ordine. Puoi anche salvarla completamente vuota.</p><div class="profile-board-sort" id="profileBoardSort">${profileBoardOrderedMarkup(available)}</div></section></div><div class="form-actions"><button class="btn ghost" type="button" data-action="close-modal">Annulla</button><button class="btn primary" type="submit">Salva bacheca</button></div></form>`;
    openModal("Modifica la bacheca", body, { wide: true, kicker: "Trofei in evidenza", subtitle: api.isAdmin() ? "Modalità ADMIN: tutti i trofei sono disponibili" : "Scegli e ordina fino a otto traguardi" });
  }

  function refreshProfileBoardEditor() {
    const form = document.querySelector("#profileBoardForm");
    if (!form) return;
    const available = profileAchievements().filter((item) => item.unlocked);
    const count = form.querySelector("[data-profile-board-count]");
    if (count) count.textContent = `${profileBoardDraft.length} di 8 posizioni occupate`;
    form.querySelectorAll(".profile-available-trophy[data-id]").forEach((button) => {
      const selected = profileBoardDraft.includes(button.dataset.id);
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
      const label = button.querySelector("small");
      if (label) label.textContent = selected ? "Nella bacheca" : "Aggiungi";
    });
    const ordered = form.querySelector("#profileBoardSort");
    if (!ordered) return;
    ordered.innerHTML = profileBoardOrderedMarkup(available);
    ordered.classList.remove("is-updating");
    void ordered.offsetWidth;
    ordered.classList.add("is-updating");
  }

  function updateProfileBoardDraft(id, direction) {
    const achievements = profileAchievements();
    if (direction === "toggle") {
      const index = profileBoardDraft.indexOf(id);
      if (index >= 0) profileBoardDraft.splice(index, 1);
      else if (profileBoardDraft.length < 8 && achievements.some((item) => item.id === id && item.unlocked)) profileBoardDraft.push(id);
      else if (profileBoardDraft.length >= 8) { toast("La bacheca può contenere al massimo 8 trofei.", "danger"); return; }
    } else {
      const index = profileBoardDraft.indexOf(id);
      const target = index + Number(direction || 0);
      if (index >= 0 && target >= 0 && target < profileBoardDraft.length) [profileBoardDraft[index], profileBoardDraft[target]] = [profileBoardDraft[target], profileBoardDraft[index]];
    }
    refreshProfileBoardEditor();
  }

  function applySavedProfile(saved) {
    const session = api.getSession() || {};
    const index = (state.data.users || []).findIndex((user) => String(user.username || "") === String(session.username || ""));
    if (index >= 0) state.data.users[index] = { ...state.data.users[index], ...(saved || {}) };
    const ranking = (state.data.rankings || []).find(row => row.username === session.username);
    if (ranking && saved) {
      for (const field of ["nome_profilo", "descrizione_profilo", "tema_profilo", "colore_profilo", "icona_profilo", "bacheca_trofei_json", "foto_profilo_rev"]) {
        if (Object.prototype.hasOwnProperty.call(saved, field)) ranking[field] = saved[field];
      }
    }
    Object.assign(session, saved || {});
    setUser();
    scheduleBootstrapCache();
  }

  function kpi(label, value, icon, tone, route) {
    return `<button class="kpi-card" data-route="${route}"><span class="kpi-icon ${tone}">${icon}</span><div><small>${esc(label)}</small><strong>${esc(value)}</strong><em>Apri sezione →</em></div></button>`;
  }

  function activityItem(item) {
    const overdue = item.scadenza && item.scadenza < new Date().toISOString().slice(0, 10);
    return `<button class="activity-item" data-action="edit-activity" data-id="${esc(item.id)}"><i class="${overdue ? "overdue" : ""}"></i><div><strong>${esc(item.titolo)}</strong><span>${esc(item.tipo)} · ${dateIt(item.scadenza)}</span></div>${badge(item.stato)}</button>`;
  }

  function isCompletedPractice(practice) {
    return String(practice && practice.stato || "").trim().toLowerCase() === "completata";
  }

  function isAdminUnknown(value) {
    return api.isAdmin() && String(value == null ? "" : value).trim() === "0000";
  }

  function storedUnknownText(value) {
    return value === 0 || (typeof value === "string" && value.trim() === "0") ? "0000" : (value == null ? "" : value);
  }

  function hasStoredText(value) {
    return String(storedUnknownText(value)).trim() !== "";
  }

  function isPlannerPracticePending(practice) {
    const origin = String(practice && practice.origine || "").toUpperCase();
    return !isCompletedPractice(practice) && (origin.includes("QUOTATION PLANNER") || origin.includes("S.Q.P"));
  }

  function isLocalPlannerPractice(practice) {
    return String(practice && practice.__local_import || "").toUpperCase() === "SI";
  }

  function localPlannerPracticeKey() {
    const session = api.getSession() || {};
    return `${LOCAL_SQP_PRACTICES_PREFIX}${String(session.username || "offline")}`;
  }

  function readLocalPlannerPractices() {
    try {
      const rows = JSON.parse(localStorage.getItem(localPlannerPracticeKey()) || "[]");
      return Array.isArray(rows) ? rows.filter(isLocalPlannerPractice) : [];
    } catch (error) { return []; }
  }

  function writeLocalPlannerPractices(rows) {
    localStorage.setItem(localPlannerPracticeKey(), JSON.stringify((rows || []).filter(isLocalPlannerPractice)));
  }

  function mergeLocalPlannerPractices() {
    if (!state.data || state.offlinePlannerOnly) return;
    const remote = (state.data.practices || []).filter((row) => !isLocalPlannerPractice(row));
    const session = api.getSession() || {};
    const local = readLocalPlannerPractices().filter((row) => {
      const alreadyRemote = remote.some((serverRow) =>
        (row.request_token && String(serverRow.request_token || "") === String(row.request_token)) ||
        (row.preventivo_id && String(serverRow.preventivo_id || "") === String(row.preventivo_id) && String(serverRow.agent_username || "") === String(session.username || ""))
      );
      return !alreadyRemote;
    });
    writeLocalPlannerPractices(local);
    state.data.practices = [...local, ...remote];
  }

  function saveLocalPlannerPractice(practice) {
    const rows = readLocalPlannerPractices();
    const index = rows.findIndex((row) => String(row.id) === String(practice.id));
    if (index >= 0) rows[index] = practice;
    else rows.unshift(practice);
    writeLocalPlannerPractices(rows);
    mergeLocalPlannerPractices();
    updateLocalDashboard();
    scheduleBootstrapCache();
  }

  function removeLocalPlannerPractice(id) {
    writeLocalPlannerPractices(readLocalPlannerPractices().filter((row) => String(row.id) !== String(id)));
    if (state.data) state.data.practices = (state.data.practices || []).filter((row) => String(row.id) !== String(id));
    updateLocalDashboard();
    scheduleBootstrapCache();
  }

  function plannerInventoryRows(items) {
    const rows = [];
    (items || []).forEach((item) => {
      const source = Array.isArray(item.stock_lines) ? item.stock_lines : Array.isArray(item.righe_magazzino) ? item.righe_magazzino : [];
      if (source.length) source.forEach((line) => rows.push({ product_id: line.product_id || line.id || "", quantita: Number(line.quantita || line.quantity || 0), descrizione: line.descrizione || item.prodotto || "Prodotto" }));
      else if (item.product_id && Number(item.cabinet || item.quantita_unita || 0) > 0) rows.push({ product_id: item.product_id, quantita: Number(item.cabinet || item.quantita_unita || 0), descrizione: item.prodotto || item.modello_display || "Prodotto" });
    });
    return rows.filter((row) => row.product_id && row.quantita > 0);
  }

  function plannerConfigurations(items) {
    return (items || []).map((item, index) => {
      const measure = String(item.misura_display || item.misura_m || item.misura_cm || "").replace(/,/g, ".").match(/([\d.]+)\s*[x×]\s*([\d.]+)/i);
      let width = measure ? Number(measure[1]) : 0;
      let height = measure ? Number(measure[2]) : 0;
      if (width > 20 || height > 20) { width /= 100; height /= 100; }
      return {
        id: `sqp-local-${index + 1}`,
        product_id: item.product_id || "",
        modello_display: item.modello_display || item.prodotto || "Prodotto S.Q.P.",
        larghezza: width || "",
        altezza: height || "",
        bifacciale: String(item.bifacciale || "NO").toUpperCase() === "SI" ? "SI" : "NO",
        quantita_unita: Number(item.quantita_unita || item.cabinet || 1),
        tipo_calcolo: item.tipo_calcolo || "MODULARE",
        unita_magazzino: item.unita_magazzino || "CABINET",
        formato_label: item.formato_label || item.misura_cm || item.misura_m || "",
        stock_lines: Array.isArray(item.stock_lines) ? item.stock_lines : []
      };
    });
  }

  function buildLocalPlannerPractice(payload) {
    const session = api.getSession() || {};
    const items = Array.isArray(payload.righe) ? payload.righe : [];
    const createdAt = new Date().toISOString();
    const localId = `LOCAL-SQP-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const type = String(payload.tipo_pratica || "ACQUISTO").toUpperCase();
    return {
      id: localId,
      numero: `LOCALE-${String(payload.preventivo_id || Date.now().toString(36)).replace(/\s+/g, "-")}`,
      clientId: "",
      cliente: payload.cliente_azienda || payload.cliente_referente || "Cliente da completare",
      titolo: items.map((item) => `${item.prodotto || item.modello_display || "Prodotto"} ${item.misura_m || item.misura_cm || ""}`.trim()).join(" + "),
      stato: "Inserita",
      finanziaria: type === "NOLEGGIO" ? "Grenke" : type === "LEASING" ? "IFIS" : "Acquisto diretto",
      tipo_pratica: type,
      valore: Number(payload.valore || 0),
      valore_provvigione: Number(payload.valore_provvigione || 0),
      numero_rate: payload.numero_rate || "",
      periodicita_pagamento: payload.periodicita_pagamento || "",
      agente: session.displayName || session.nome_visualizzato || session.username || "Utente locale",
      agent_username: session.username || "",
      note: payload.note || "",
      preventivo_id: payload.preventivo_id || "",
      origine: "SEEMAX QUOTATION PLANNER",
      modelli_display: items.map((item) => item.modello_display || item.prodotto || "").filter(Boolean).join(" | "),
      misure_display: items.map((item) => item.misura_display || item.misura_m || item.misura_cm || "").filter(Boolean).join(" | "),
      bifacciale: items.some((item) => String(item.bifacciale || "NO").toUpperCase() === "SI") ? "SI" : "NO",
      righe_json: JSON.stringify(items),
      righe_magazzino_json: JSON.stringify(plannerInventoryRows(items)),
      ledwall_configurazioni_json: JSON.stringify(plannerConfigurations(items)),
      request_token: payload.request_token || newRequestToken(),
      creatoIl: createdAt,
      aggiornatoIl: createdAt,
      __local_import: "SI",
      __source_payload: { ...payload }
    };
  }

  function practiceStockWarning(practice) {
    if (String(practice.avviso_giacenza || "SI").toUpperCase() === "NO") return null;
    if (String(practice.magazzino_applicato || "NO").toUpperCase() === "SI") return null;
    let lines = [];
    try { lines = JSON.parse(practice.righe_magazzino_json || "[]"); } catch (error) { lines = []; }
    const grouped = {};
    lines.forEach((line) => {
      const id = String(line.product_id || "").toLowerCase();
      const quantity = Number(line.quantita || line.cabinet_da_sottrarre || 0);
      if (id && quantity > 0) grouped[id] = (grouped[id] || 0) + quantity;
    });
    const shortages = Object.entries(grouped).map(([id, requested]) => {
      const product = (state.data.products || []).find((item) => String(item.id || "").toLowerCase() === id);
      const available = Number(product && product.giacenza_attuale || 0);
      return !product || available < requested ? { id, name: product && product.nome || id, available, requested } : null;
    }).filter(Boolean);
    if (!shortages.length) {
      if (!Object.keys(grouped).length && String(practice.giacenza_insufficiente || "NO").toUpperCase() === "SI") {
        return { detail: practice.dettaglio_giacenza || "Giacenza non disponibile per la configurazione indicata." };
      }
      return null;
    }
    return { detail: shortages.map((row) => `${row.name}: ${row.available} disponibili, ${row.requested} necessari`).join(" · ") };
  }

  function canManagePracticeStockWarning(practice) {
    return api.isAdmin() && practice && practice.id && ["Inserita", "Sospesa", "Completata"].includes(String(practice.stato || ""));
  }

  function practiceStockWarningAdminControl(practice) {
    if (!canManagePracticeStockWarning(practice)) return "";
    const visible = String(practice.avviso_giacenza || "SI").toUpperCase() !== "NO";
    const actualIssue = String(practice.giacenza_insufficiente || "NO").toUpperCase() === "SI" || !!practiceStockWarning({ ...practice, avviso_giacenza: "SI" });
    return `<section class="practice-stock-admin-control ${visible ? "visible" : "hidden"}">
      <span>${visible ? "⚠️" : "🔕"}</span><div><small>CONTROLLO ADMIN GIACENZA</small><strong>Avviso ${visible ? "visibile" : "nascosto"} su questa pratica</strong><p>${actualIssue ? esc(practice.dettaglio_giacenza || "Il sistema rileva una possibile insufficienza di cabinet.") : "Al momento il calcolo non rileva una carenza effettiva."}</p></div>
      <button type="button" class="btn ${visible ? "ghost" : "soft"}" data-action="toggle-practice-stock-warning" data-id="${esc(practice.id)}" data-visible="${visible ? "NO" : "SI"}">${visible ? "Nascondi avviso" : "Mostra avviso"}</button>
    </section>`;
  }

  function practiceLayoutKey() {
    return `SEEMAX_PRACTICE_LAYOUT_V1_${String((api.getSession() || {}).username || "local")}`;
  }

  function currentPracticeLayout() {
    if (!state.practiceLayout) state.practiceLayout = localStorage.getItem(practiceLayoutKey()) === "type" ? "type" : "table";
    return state.practiceLayout;
  }

  function practiceTable(rows, compact = false, showAgent = false) {
    if (!rows.length) return emptyState("Nessuna pratica", "Crea la prima pratica per iniziare.", "Nuova pratica", "new-practice");
    return `<div class="table-wrap mobile-records"><table class="practice-table" role="table" aria-label="Elenco pratiche"><thead><tr><th>Pratica</th><th>Cliente</th><th>Tipologia</th><th>Stato</th><th>Finanziaria</th><th>Valore</th>${showAgent ? "<th>Agente</th>" : ""}<th><span class="sr-only">Azioni</span></th></tr></thead><tbody>${rows.map((p) => {
      const plannerPending = isPlannerPracticePending(p);
      const completed = isCompletedPractice(p);
      const stockWarning = practiceStockWarning(p);
      const syncing = String(p.__sync_state || "").toUpperCase() === "PENDING";
      const importedFlag = isLocalPlannerPractice(p)
        ? `<span class="planner-practice-flag local" title="Pratica locale: completa l'anagrafica per inviarla">✦ IMPORTATA LOCALMENTE: ANAGRAFICA ASSENTE</span>`
        : plannerPending ? `<span class="planner-practice-flag" title="Importata dal Seemax Quotation Planner">✦ S.Q.P.</span>` : "";
      return `<tr class="practice-row practice-${slug(p.stato)} ${stockWarning ? "practice-stock-shortage" : ""} ${syncing ? "record-sync-pending" : ""}" role="row"><td class="record-primary" role="cell"><strong>${esc(p.numero)}</strong>${recordSyncBadge(p)}${importedFlag}${completed ? `<span class="completed-practice-flag">🔒 ARCHIVIO CONCLUSO</span>` : ""}${stockWarning ? `<span class="stock-practice-flag" title="${esc(stockWarning.detail)}">⚠ GIACENZA INSUFFICIENTE</span>` : ""}<small>${dateIt(completed ? p.completataIl || p.aggiornatoIl : p.aggiornatoIl)}</small></td><td class="record-client" role="cell" data-label="Cliente"><span class="record-value">${esc(p.cliente || "—")}</span></td><td role="cell" data-label="Tipologia"><span class="record-value">${esc(p.tipo_pratica || "—")}</span></td><td role="cell" data-label="Stato"><span class="record-value">${badge(p.stato)}</span></td><td role="cell" data-label="Finanziaria"><span class="record-value">${esc(p.finanziaria || "—")}</span></td><td role="cell" data-label="Valore"><strong class="record-value">${euros(p.valore)}</strong></td>${showAgent ? `<td role="cell" data-label="Agente"><span class="record-value">${esc(p.agente || p.agent_username || "—")}</span></td>` : ""}<td class="record-actions" role="cell"><button aria-label="${completed ? "Consulta" : "Apri"} pratica ${esc(p.numero || p.id)}" class="table-action ${completed ? "completed" : ""}" data-action="edit-practice" data-id="${esc(p.id)}" ${syncing ? "disabled" : ""}>${syncing ? "Attendi" : completed ? "Consulta" : "Apri"}</button>${compact || completed || syncing ? "" : `<button class="more-action" data-action="delete-practice" data-id="${esc(p.id)}" aria-label="Elimina">⋮</button>`}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  }

  function renderPractices() {
    const allPractices = state.data.practices || [];
    const statusCounts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
    allPractices.forEach((practice) => {
      const status = String(practice.stato || "");
      if (Object.prototype.hasOwnProperty.call(statusCounts, status)) statusCounts[status] += 1;
    });
    let rows = allPractices.slice();
    const query = String(state.practiceQuery || "").trim().toLowerCase();
    const searchableFields = api.isAdmin() ? ["numero", "id", "cliente", "titolo", "agente", "agent_username"] : ["numero", "id", "cliente", "titolo"];
    if (query) rows = rows.filter((row) => searchableFields.some((key) => String(row[key] || "").toLowerCase().includes(query)));
    if (state.filterStatus) rows = rows.filter((p) => p.stato === state.filterStatus);
    const sortKey = state.practiceSort || (api.isAdmin() ? "created" : "numero");
    const direction = state.practiceDirection === "asc" ? 1 : -1;
    const statusOrder = Object.fromEntries(STATUSES.map((status, index) => [status, index]));
    rows.sort((left, right) => {
      if (sortKey === "valore") return (Number(left.valore || 0) - Number(right.valore || 0)) * direction;
      if (sortKey === "stato") return ((statusOrder[left.stato] ?? 99) - (statusOrder[right.stato] ?? 99)) * direction;
      if (sortKey === "created") {
        const difference = createdTimestamp(left) - createdTimestamp(right);
        if (difference) return difference * direction;
        return String(left.numero || left.id || "").localeCompare(String(right.numero || right.id || ""), "it", { numeric: true, sensitivity: "base" }) * direction;
      }
      const value = (record) => sortKey === "numero" ? record.numero : sortKey === "cliente" ? record.cliente : sortKey === "tipo" ? record.tipo_pratica : sortKey === "finanziaria" ? record.finanziaria : record.agente || record.agent_username;
      return String(value(left) || "").localeCompare(String(value(right) || ""), "it", { numeric: true, sensitivity: "base" }) * direction;
    });
    const pageSize = 6;
    const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
    state.practicePage = Math.min(Math.max(1, Number(state.practicePage || 1)), pageCount);
    const start = (state.practicePage - 1) * pageSize;
    const visibleRows = rows.slice(start, start + pageSize);
    const layout = currentPracticeLayout();
    const chips = STATUSES.map((s) => `<button class="filter-chip ${state.filterStatus === s ? "active" : ""}" data-filter-status="${esc(s)}">${esc(s)} <strong>${statusCounts[s] || 0}</strong></button>`).join("");
    const sortOptions = [
      ["created", "Data creazione"], ["stato", "Esito / stato"], ["numero", "ID pratica"], ["cliente", "Nome cliente"],
      ["tipo", "Tipologia"], ["finanziaria", "Finanziaria"], ["valore", "Valore"]
    ].concat(api.isAdmin() ? [["agente", "Agente"]] : []);
    const controls = `<div class="practice-controls">
      <label class="practice-search"><span>⌕</span><input id="practiceSearch" value="${esc(state.practiceQuery || "")}" placeholder="${api.isAdmin() ? "Cerca per ID, intestazione o agente…" : "Cerca per ID o intestazione…"}" aria-label="Cerca pratiche"></label>
      <label>Ordina per<select id="practiceSort">${sortOptions.map(([value, label]) => `<option value="${value}" ${state.practiceSort === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
      <label>Ordine<select id="practiceDirection"><option value="asc" ${state.practiceDirection === "asc" ? "selected" : ""}>Crescente</option><option value="desc" ${state.practiceDirection === "desc" ? "selected" : ""}>Decrescente</option></select></label>
    </div>`;
    const layoutControls = `<div class="practice-layout-toolbar"><div><strong>Organizzazione pratiche</strong><span>Preferenza salvata soltanto su questo dispositivo</span></div><div class="practice-layout-switch"><button class="${layout === "table" ? "active" : ""}" data-action="set-practice-layout" data-layout="table" aria-label="Visualizza le pratiche in dettaglio">☷ IN DETTAGLIO</button><button class="${layout === "type" ? "active" : ""}" data-action="set-practice-layout" data-layout="type" aria-label="Visualizza le pratiche per tipologia">▦ PER TIPOLOGIA</button></div></div>`;
    const pagination = rows.length > pageSize ? `<nav class="practice-pagination" aria-label="Pagine pratiche">
      <button class="btn ghost" data-practice-page="${state.practicePage - 1}" ${state.practicePage === 1 ? "disabled" : ""}>← Precedente</button>
      <div>${compactPagination(pageCount, state.practicePage, "data-practice-page")}</div>
      <button class="btn ghost" data-practice-page="${state.practicePage + 1}" ${state.practicePage === pageCount ? "disabled" : ""}>Successiva →</button>
    </nav>` : "";
    const range = rows.length ? `${start + 1}–${Math.min(start + pageSize, rows.length)} di ${rows.length} pratiche` : "0 pratiche";
    const typeCounts = { ACQUISTO: 0, NOLEGGIO: 0, LEASING: 0 };
    rows.forEach((practice) => {
      const type = String(practice.tipo_pratica || "ACQUISTO").toUpperCase();
      if (Object.prototype.hasOwnProperty.call(typeCounts, type)) typeCounts[type] += 1;
    });
    const resultBody = layout === "type" && visibleRows.length
      ? ["ACQUISTO", "NOLEGGIO", "LEASING"].map((type) => {
        const group = visibleRows.filter((practice) => String(practice.tipo_pratica || "ACQUISTO").toUpperCase() === type);
        if (!group.length) return "";
        const totalCount = typeCounts[type] || 0;
        const icon = type === "ACQUISTO" ? "🛒" : type === "NOLEGGIO" ? "🔄" : "🏦";
        return `<section class="practice-type-group type-${type.toLowerCase()}"><header><span>${icon}</span><div><strong>${type}</strong><small>${totalCount} ${totalCount === 1 ? "pratica" : "pratiche"} nei risultati</small></div></header>${practiceTable(group, false, api.isAdmin())}</section>`;
      }).join("")
      : (visibleRows.length ? practiceTable(visibleRows, false, api.isAdmin()) : emptyState("Nessuna pratica trovata", "Modifica ricerca, filtro o ordinamento.", "", ""));
    return `${viewToolbar("Nuova pratica", "new-practice", `<div class="filter-strip"><button class="filter-chip ${state.filterStatus ? "" : "active"}" data-filter-status="">Tutte <strong>${allPractices.length}</strong></button>${chips}</div>`)}${layoutControls}${controls}<section class="panel"><div class="practice-result-count">${range}</div>${resultBody}${pagination}</section>`;
  }

  function renderClients() {
    const practiceCountByClient = new Map();
    (state.data.practices || []).forEach((practice) => {
      const clientId = String(practice.clientId || "");
      if (clientId) practiceCountByClient.set(clientId, (practiceCountByClient.get(clientId) || 0) + 1);
    });
    const rows = filterRows(state.data.clients, ["ragioneSociale", "referente", "piva", "email", "telefono", "citta", "creato_da_nome", "creato_da_username"]).slice();
    const sortKey = state.clientSort || (api.isAdmin() ? "created" : "name");
    const direction = state.clientDirection === "desc" ? -1 : 1;
    rows.sort((left, right) => {
      if (sortKey === "created") {
        const difference = createdTimestamp(left) - createdTimestamp(right);
        if (difference) return difference * direction;
        return String(left.id || "").localeCompare(String(right.id || ""), "it", { numeric: true, sensitivity: "base" }) * direction;
      }
      const value = (record) => sortKey === "location"
        ? record.comune || record.citta || record.provincia
        : sortKey === "sharing"
          ? record.condiviso
          : sortKey === "agent"
            ? record.creato_da_nome || record.creato_da_username || record.agent_username
            : record.ragioneSociale;
      return String(value(left) || "").localeCompare(String(value(right) || ""), "it", { numeric: true, sensitivity: "base" }) * direction;
    });
    const pageSize = 6;
    const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
    state.clientPage = Math.min(Math.max(1, Number(state.clientPage || 1)), pageCount);
    const start = (state.clientPage - 1) * pageSize;
    const visibleRows = rows.slice(start, start + pageSize);
    const sortOptions = [["created", "Data creazione"], ["name", "Ragione sociale"], ["location", "Località"], ["sharing", "Condivisione"]].concat(api.isAdmin() ? [["agent", "Agente associato"]] : []);
    const controls = `<div class="practice-controls client-controls">
      <label>Ordina per<select id="clientSort">${sortOptions.map(([value, label]) => `<option value="${value}" ${sortKey === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
      <label>Ordine<select id="clientDirection"><option value="asc" ${state.clientDirection === "asc" ? "selected" : ""}>Crescente</option><option value="desc" ${state.clientDirection === "desc" ? "selected" : ""}>Decrescente</option></select></label>
    </div>`;
    const pagination = rows.length > pageSize ? `<nav class="practice-pagination" aria-label="Pagine clienti">
      <button class="btn ghost" data-client-page="${state.clientPage - 1}" ${state.clientPage === 1 ? "disabled" : ""}>← Precedente</button>
      <div>${compactPagination(pageCount, state.clientPage, "data-client-page")}</div>
      <button class="btn ghost" data-client-page="${state.clientPage + 1}" ${state.clientPage === pageCount ? "disabled" : ""}>Successiva →</button>
    </nav>` : "";
    const range = rows.length ? `${start + 1}–${Math.min(start + pageSize, rows.length)} di ${rows.length} clienti` : "0 clienti";
    return `${viewToolbar("Nuovo cliente", "new-client", `<p class="toolbar-note">${range}</p>`)}${controls}<div class="card-grid">${visibleRows.length ? visibleRows.map((c) => {
      const count = practiceCountByClient.get(String(c.id || "")) || 0;
      const locked = String(c.ha_pratiche_collegate || "NO").toUpperCase() === "SI" || count > 0;
      const canEdit = api.isAdmin() || String(c.puo_modificare || "NO").toUpperCase() === "SI";
      const shared = String(c.condiviso || "NO").toUpperCase() === "SI";
      const ownerLabel = c.creato_da_nome || c.creato_da_username || c.agent_username || "Utente Seemax";
      const syncing = String(c.__sync_state || "").toUpperCase() === "PENDING";
      const contact = String(c.referente || "").trim();
      return `<article class="client-card ${shared ? "shared-client" : ""} ${syncing ? "record-sync-pending" : ""}"><div class="client-top"><span class="avatar">${initials(c.ragioneSociale)}</span><div><h3>${esc(c.ragioneSociale)} ${shared ? `<span class="shared-client-badge">CONDIVISO</span>` : ""}${recordSyncBadge(c)}</h3>${contact ? `<p>${esc(contact)}</p>` : ""}${api.isAdmin() ? `<small>Associato a: ${esc(ownerLabel)}</small>` : shared ? `<small>Creato da: ${esc(ownerLabel)}</small>` : ""}</div>${syncing ? `<span class="locked-record" title="Salvataggio in corso">↻</span>` : locked ? `<span class="locked-record" title="Cliente collegato a una pratica: eliminazione disabilitata">🔒</span>` : canEdit ? `<button class="more-action" data-action="delete-client" data-id="${esc(c.id)}">⋮</button>` : `<span class="locked-record" title="Cliente consultabile ma modificabile soltanto dal creatore">◉</span>`}</div><dl><div><dt>Località</dt><dd>${esc(c.citta || "—")}</dd></div><div><dt>Telefono</dt><dd>${esc(c.telefono || "—")}</dd></div><div><dt>Email</dt><dd>${esc(c.email || "—")}</dd></div><div><dt>Pratiche personali</dt><dd>${count}</dd></div></dl><div class="card-actions"><button class="btn soft" data-action="edit-client" data-id="${esc(c.id)}" ${syncing ? "disabled" : ""}>${syncing ? "Attendi conferma" : canEdit ? "Apri anagrafica" : "Consulta anagrafica"}</button><button class="btn ghost" data-action="new-practice-client" data-id="${esc(c.id)}" ${syncing ? "disabled" : ""}>＋ Pratica</button></div></article>`;
    }).join("") : emptyState("Nessun cliente", "Aggiungi la prima anagrafica.", "Nuovo cliente", "new-client")}</div>${pagination}`;
  }

  function renderCatalog() {
    if (!CATALOG_TABS.some((tab) => tab.id === state.catalogTab)) state.catalogTab = "LEDWALL";
    const allRows = filterRows(state.data.products, ["nome", "categoria", "descrizione", "sku"]);
    const rows = allRows.filter((product) => productCatalogTab(product) === state.catalogTab);
    const activeTab = CATALOG_TABS.find((tab) => tab.id === state.catalogTab) || CATALOG_TABS[0];
    const inventoryAction = (state.catalogTab !== "LCD" ? `<button class="btn soft" data-action="open-pixel-lab">▦ PARAGONA · Pixel Lab</button>` : "") + (api.isAdmin() ? `<button class="btn inventory-button" data-action="inventory-adjust">📦 Carico / Scarico</button>` : "");
    const source = state.data.database_meta && state.data.database_meta.inventory_source;
    const tabs = `<nav class="catalog-tabs" aria-label="Categorie catalogo">${CATALOG_TABS.map((tab) => {
      const count = (state.data.products || []).filter((product) => productCatalogTab(product) === tab.id).length;
      return `<button type="button" class="catalog-tab ${tab.id === state.catalogTab ? "active" : ""}" data-action="set-catalog-tab" data-catalog-tab="${tab.id}" aria-pressed="${tab.id === state.catalogTab}"><span>${tab.icon}</span><strong>${esc(tab.label)}</strong><small>${count}</small></button>`;
    }).join("")}</nav>`;
    return `${viewToolbar("Nuovo prodotto", api.isAdmin() ? "new-product" : "", `<div class="catalog-toolbar-info"><p class="toolbar-note">${esc(activeTab.label)} · ${rows.length} ${rows.length === 1 ? "prodotto" : "prodotti"}${source ? " · Giacenze sincronizzate" : ""}</p>${inventoryAction}</div>`)}${tabs}<div class="product-grid">${rows.length ? rows.map((p) => {
      const promo = Number(p.prezzoPromoAgenti || 0);
      const price = promo || Number(p.prezzoAgente || 0);
      const promoActive = promo || String(p.promo_attiva || "NO").toUpperCase() === "SI";
      const stock = Number(p.giacenza_attuale || 0);
      const stockLabel = p.stato_giacenza || (stock > 0 ? "DISPONIBILE" : "NON DISPONIBILE");
      const unit = productInventoryUnit(p, stock);
      const image = p.immagine_url ? `<img src="${esc(p.immagine_url)}" alt="${esc(p.nome)}" loading="lazy"><span class="product-image-label">${esc(p.nome)}</span>` : `<div class="pixel-pattern"></div><span>${esc(p.nome)}</span>`;
      return `<article class="product-card"><div class="product-visual ${p.immagine_url ? "has-image" : ""}">${image}${promoActive ? `<em>PROMO</em>` : ""}</div><div class="product-body"><div class="product-title"><div><span>${esc(p.categoria || "Prodotto Seemax")}</span><h3>${esc(p.nome)} · ${esc(productFormatLabel(p))}</h3></div>${badge(String(p.attivo || "SI").toUpperCase() === "SI" ? "Attivo" : "Non attivo")}</div><div class="stock-summary"><div><small>${esc(stockLabel)}</small><strong>${stock} ${esc(unit)}</strong></div><span>${esc(p.sku || p.id || "")}</span></div><p>${esc(p.descrizione || p.infoAgenti || "Scheda tecnica disponibile nel catalogo.")}</p><div class="price-grid"><div><small>Prezzo agente</small><strong>${price ? euros(price) : "Da definire"}</strong>${promo ? `<del>${euros(p.prezzoAgente)}</del>` : ""}</div>${api.isAdmin() ? `<div><small>Prezzo cliente</small><strong>${Number(p.prezzoPromoClienti || p.prezzoCliente || 0) ? euros(p.prezzoPromoClienti || p.prezzoCliente) : "Da definire"}</strong></div><div><small>Costo base</small><strong>${Number(p.prezzoCina || 0) ? euros(p.prezzoCina) : "—"}</strong></div>` : ""}</div><div class="card-actions"><button class="btn soft" data-action="product-tech" data-id="${esc(p.id)}">Scheda tecnica</button>${api.isAdmin() ? `<button class="btn ghost" data-action="edit-product" data-id="${esc(p.id)}">Modifica</button>` : ""}</div></div></article>`;
    }).join("") : emptyState(`Nessun prodotto in ${activeTab.label}`, "I prodotti di questa categoria appariranno qui dopo la configurazione.", api.isAdmin() ? "Nuovo prodotto" : "", "new-product")}</div>`;
  }

  function renderPlanner() {
    return `${state.offlinePlannerOnly ? `<div class="planner-fast-notice"><strong>Quotation Planner offline</strong><span>Calcoli, bozze locali ed esportazione PDF restano disponibili. Archivio online, database e pratiche sono disattivati finché non torna la connessione.</span></div>` : ""}<div id="nativePlannerRoot" class="planner-shell planner-native-root" aria-label="Seemax Quotation Planner integrato"></div>`;
  }

  function openPixelLab() {
    if (!window.SeemaxPixelLab) { toast("Pixel Lab non disponibile. Riapri il gestionale online per aggiornare i file dell’app.", "danger"); return; }
    window.SeemaxPixelLab.open({ products: (state.data || {}).products || [], offlineOnly: state.offlinePlannerOnly, username: String((api.getSession() || {}).username || "offline") });
  }

  function documentLibraryKey() {
    const session = api.getSession() || {};
    return `SEEMAX_DOCUMENT_LIBRARY_V1_${session.username || "local"}`;
  }

  function documentLibrary() {
    try {
      const value = JSON.parse(localStorage.getItem(documentLibraryKey()) || "{}");
      return { folders: Array.isArray(value.folders) ? value.folders : [], placements: value.placements && typeof value.placements === "object" ? value.placements : {} };
    } catch (error) { return { folders: [], placements: {} }; }
  }

  function saveDocumentLibrary(value) {
    localStorage.setItem(documentLibraryKey(), JSON.stringify(value));
  }

  function moveDocumentLocal(documentId, folderId) {
    const library = documentLibrary();
    if (folderId) library.placements[documentId] = folderId;
    else delete library.placements[documentId];
    saveDocumentLibrary(library);
    heldDocumentId = "";
    renderRoute();
    toast(folderId ? "Documento spostato nella cartella." : "Documento spostato nell’archivio principale.");
  }

  function documentEmoji(document) {
    const value = String(document.file_type || document.nome || "").toLowerCase();
    if (value.includes("pdf")) return "📕";
    if (/\.(png|jpe?g|webp|gif)$/.test(value) || value.includes("image")) return "🖼️";
    if (/\.(xls|xlsx|csv)$/.test(value) || value.includes("sheet")) return "📊";
    if (/\.(doc|docx)$/.test(value) || value.includes("word")) return "📝";
    return "📄";
  }

  function openDocumentFolderModal() {
    openModal("Nuova cartella", `<form id="documentFolderForm" class="form-grid"><label class="full">Nome della cartella<input name="folder_name" maxlength="60" required autofocus placeholder="Es. Contratti 2026"></label><p class="field-help full">La cartella organizza visivamente i documenti soltanto su questo dispositivo. I file nel Drive non vengono spostati.</p><div class="form-actions full"><button class="btn ghost" type="button" data-action="close-modal">Annulla</button><button class="btn primary" type="submit">Crea cartella</button></div></form>`, { kicker: "Archivio locale" });
  }

  function renderDocuments() {
    const allRows = filterRows(state.data.documents, ["nome", "tipo", "pratica", "cliente", "note"]);
    const library = documentLibrary();
    const currentFolder = library.folders.find((folder) => folder.id === state.documentFolderId);
    if (state.documentFolderId && !currentFolder) state.documentFolderId = "";
    const rows = allRows.filter((document) => String(library.placements[document.id] || "") === String(state.documentFolderId || ""));
    const uploadNote = `<p class="toolbar-note">Carica PDF, immagini o file Office direttamente nell’archivio Seemax</p>`;
    const toolbar = `<div class="view-toolbar document-toolbar"><div>${uploadNote}</div><div class="document-toolbar-actions"><button class="btn ghost" data-action="new-document-folder">📁 Nuova cartella</button><button class="btn primary" data-action="new-document" data-folder-id="${esc(state.documentFolderId)}">＋ Carica documento</button></div></div>`;
    const breadcrumb = `<div class="document-breadcrumb"><button data-action="document-root" class="${state.documentFolderId ? "" : "active"}">🗂️ Documenti</button>${currentFolder ? `<span>›</span><strong>📁 ${esc(currentFolder.name)}</strong>` : ""}${heldDocumentId ? `<button class="cancel-document-move" data-action="cancel-document-move">✕ Annulla spostamento</button>` : `<small>Trascina con il mouse oppure premi per 2 secondi su smartphone.</small>`}</div>`;
    const folders = !state.documentFolderId ? `<div class="document-folder-grid">${library.folders.map((folder) => {
      const count = state.data.documents.filter((document) => library.placements[document.id] === folder.id).length;
      return `<article class="document-folder ${heldDocumentId ? "awaiting-drop" : ""}" data-action="open-document-folder" data-folder-id="${esc(folder.id)}" data-document-folder="${esc(folder.id)}"><span>📁</span><div><strong>${esc(folder.name)}</strong><small>${count} ${count === 1 ? "elemento" : "elementi"}</small></div><button class="folder-delete" data-action="delete-document-folder" data-folder-id="${esc(folder.id)}" aria-label="Elimina cartella">×</button></article>`;
    }).join("")}${library.folders.length ? "" : `<div class="folder-empty"><span>📂</span><p>Crea cartelle per organizzare visivamente i documenti.</p></div>`}</div>` : "";
    const rootDrop = currentFolder ? `<div class="current-folder-head"><button class="btn ghost" data-action="document-root">← Archivio principale</button><div><span>📁</span><strong>${esc(currentFolder.name)}</strong><small>Trascina qui file esterni oppure documenti già caricati.</small></div></div>` : "";
    const list = rows.length ? rows.map((d) => {
      const syncing = !!d.__sync_state;
      return `<article class="document-row document-draggable ${heldDocumentId === d.id ? "picked-up" : ""} ${syncing ? "record-sync-pending" : ""}" draggable="${syncing ? "false" : "true"}" data-document-drag="${esc(d.id)}"><span class="file-icon document-emoji">${documentEmoji(d)}</span><div><strong>${esc(d.nome)} ${recordSyncBadge(d)}</strong><span>${esc(d.tipo)} · Pratica ${esc(d.pratica || "—")} · ${esc(d.cliente || "—")}</span><small>${dateIt(d.data)}${d.file_size ? ` · ${Math.round(Number(d.file_size) / 1024)} KB` : ""}${d.note ? " · " + esc(d.note) : ""}</small></div><div class="document-actions">${syncing ? `<span class="placeholder-pill">Caricamento in corso</span>` : documentActionMarkup(d)}<button class="btn ghost" data-action="edit-document" data-id="${esc(d.id)}" ${syncing ? "disabled" : ""}>${syncing ? "Attendi" : "Modifica"}</button><button class="icon-btn danger" data-action="delete-document" data-id="${esc(d.id)}" ${syncing ? "disabled" : ""}>×</button></div></article>`;
    }).join("") : emptyState("Cartella vuota", "Carica o trascina qui il primo file.", "Carica documento", "new-document");
    return `${toolbar}${breadcrumb}${folders}<section class="panel document-drop-zone" data-document-folder="${esc(state.documentFolderId)}">${rootDrop}<div class="document-list">${list}</div></section>`;
  }

  function renderActivities() {
    const rows = filterRows(state.data.activities || [], ["titolo", "tipo", "stato", "practiceLabel"]);
    const today = new Date();
    if (!state.activityMonth) state.activityMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    const [year, month] = state.activityMonth.split("-").map(Number);
    const first = new Date(year, month - 1, 1);
    const monthLabel = first.toLocaleDateString("it-IT", { month: "long", year: "numeric" });
    const days = new Date(year, month, 0).getDate();
    const lead = (first.getDay() + 6) % 7;
    const cells = Array.from({ length: lead + days }, (_, index) => {
      if (index < lead) return `<span class="agenda-day empty"></span>`;
      const day = index - lead + 1;
      const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const activities = rows.filter((item) => String(item.data || item.scadenza || "").slice(0, 10) === iso);
      const isToday = iso === new Date().toISOString().slice(0, 10);
      return `<button type="button" class="agenda-day ${isToday ? "today" : ""} ${activities.length ? "has-items" : ""}" data-action="new-activity-date" data-date="${iso}"><strong>${day}</strong>${activities.slice(0, 3).map((item) => `<i class="status-${slug(activityStatus(item))}" title="${esc(item.titolo)}"></i>`).join("")}${activities.length > 3 ? `<small>+${activities.length - 3}</small>` : ""}</button>`;
    }).join("");
    const active = rows.filter((item) => !["FATTO", "ANNULLATA"].includes(activityStatus(item))).sort((a, b) => String(a.scadenza || a.data || "").localeCompare(String(b.scadenza || b.data || "")));
    const archived = rows.filter((item) => ["FATTO", "ANNULLATA"].includes(activityStatus(item))).sort((a, b) => String(b.aggiornatoIl || "").localeCompare(String(a.aggiornatoIl || "")));
    return `${viewToolbar("Nuova attività", "new-activity", `<p class="toolbar-note">Agenda privata · ${active.length} attività attive</p>`)}
      <section class="agenda-layout"><article class="panel agenda-calendar"><header><button class="icon-btn" data-action="activity-month" data-direction="-1">←</button><div><span class="section-kicker">Calendario locale</span><h3>${esc(monthLabel)}</h3></div><button class="icon-btn" data-action="activity-month" data-direction="1">→</button></header><div class="agenda-weekdays">${["Lun","Mar","Mer","Gio","Ven","Sab","Dom"].map((day) => `<span>${day}</span>`).join("")}</div><div class="agenda-days">${cells}</div><p class="field-help">Tocca un giorno per pianificare rapidamente una nuova attività.</p></article>
      <div class="agenda-lists"><section class="panel"><div class="panel-head"><div><span class="section-kicker">Da organizzare</span><h3>Attività personali</h3></div></div><div class="task-list">${active.length ? active.map(taskCard).join("") : emptyState("Agenda libera", "Non ci sono attività aperte.")}</div></section><section class="panel"><div class="panel-head"><div><span class="section-kicker">Storico locale</span><h3>Fatte e annullate</h3></div></div><div class="task-list compact">${archived.length ? archived.map(taskCard).join("") : emptyState("Nessuno storico", "Le attività concluse appariranno qui.")}</div></section></div></section>`;
  }

  function activityStatus(activity) {
    const value = String((activity || {}).stato || "DA FARE").toUpperCase();
    if (value === "COMPLETATA") return "FATTO";
    if (value === "APERTA" || value === "IN CORSO") return "DA FARE";
    return ["DA FARE", "FATTO", "SOSPESA", "ANNULLATA"].includes(value) ? value : "DA FARE";
  }

  function taskCard(a) {
    const status = activityStatus(a);
    const linked = a.practiceLabel || ((state.data.practices || []).find((practice) => String(practice.id) === String(a.practiceId || "")) || {}).cliente || "";
    return `<article class="task-card agenda-status-${slug(status)}"><div class="task-main"><span class="task-type">${status === "FATTO" ? "✓" : status === "SOSPESA" ? "Ⅱ" : status === "ANNULLATA" ? "×" : "○"}</span><div><strong>${esc(a.titolo)}</strong><span>${esc(a.tipo || "Attività")} · ${dateIt(a.data || a.scadenza)}${a.scadenza && a.scadenza !== a.data ? ` → ${dateIt(a.scadenza)}` : ""}</span>${linked ? `<small>Pratica: ${esc(linked)}</small>` : ""}${a.promemoria ? `<small>🔔 Promemoria ${dateIt(a.promemoria)}</small>` : ""}</div><button class="more-action" data-action="edit-activity" data-id="${esc(a.id)}">⋮</button></div><div class="task-status-actions"><button data-action="set-activity-status" data-id="${esc(a.id)}" data-status="FATTO">Fatto</button><button data-action="set-activity-status" data-id="${esc(a.id)}" data-status="SOSPESA">Sospesa</button><button data-action="set-activity-status" data-id="${esc(a.id)}" data-status="ANNULLATA">Annullata</button></div></article>`;
  }

  function shiftActivityMonth(direction) {
    const [year, month] = String(state.activityMonth || new Date().toISOString().slice(0, 7)).split("-").map(Number);
    const next = new Date(year, month - 1 + Number(direction || 0), 1);
    state.activityMonth = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
    renderRoute();
  }

  let expandedRankingUser = "";
  let rankingLayout = "list";

  function rankingLayoutKey() {
    return `SEEMAX_RANKING_LAYOUT_${String((api.getSession() || {}).username || "")}`;
  }

  function setRankingLayout(layout) {
    rankingLayout = layout === "cards" ? "cards" : "list";
    try { localStorage.setItem(rankingLayoutKey(), rankingLayout); } catch (_) { /* La scelta resta valida nella sessione. */ }
    renderRoute();
    document.querySelector(`[data-action="ranking-layout"][data-layout="${rankingLayout}"]`)?.focus({ preventScroll: true });
  }

  function toggleRankingDetails(username) {
    expandedRankingUser = expandedRankingUser === username ? "" : username;
    for (const button of document.querySelectorAll('[data-action="ranking-details"]')) {
      const expanded = button.dataset.id === expandedRankingUser;
      button.setAttribute("aria-expanded", String(expanded));
      $(button.getAttribute("aria-controls")).hidden = !expanded;
    }
  }

  function rankingListRow(row, index, appearance, publicName, trophies) {
    const name = row.nome || row.nome_visualizzato || publicName;
    const expanded = expandedRankingUser === row.username;
    const count = value => value == null ? "—" : String(Number(value) || 0);
    const detailId = `rank-details-${index + 1}`;
    return `<li class="rank-line" style="--profile-accent:${appearance.color};--profile-accent-rgb:${appearance.rgb}">
      <button type="button" class="rank-line-button" data-action="ranking-details" data-id="${esc(row.username)}" aria-controls="${detailId}" aria-expanded="${expanded}">
        <span class="rank-line-place" aria-label="Posizione ${index + 1}">${index + 1}°</span>
        <span class="rank-line-avatar" aria-hidden="true">${profileAvatarContent(row, appearance.icon || initials(name))}</span>
        <span class="rank-line-name"><strong>${esc(name)}</strong><small>@${esc(row.username)}</small></span>
        <span class="rank-line-stats">
        <span class="rank-line-stat rank-line-revenue"><small>Fatturato</small><strong>${euros(row.miglior_fatturato || 0)}</strong></span>
        <span class="rank-line-stat rank-line-total"><small>Pratiche totali</small><strong>${count(row.pratiche_totali)}</strong></span>
        <span class="rank-line-stat rank-line-complete"><small>Completate</small><strong>${count(row.pratiche_completate)}</strong></span>
        </span>
        <span class="rank-chevron" aria-hidden="true">⌄</span>
      </button>
      <div class="rank-details" id="${detailId}" ${expanded ? "" : "hidden"}>
        <dl><div><dt>Ultima pratica</dt><dd>${row.ultima_pratica_data ? dateIt(row.ultima_pratica_data) : "—"}${row.ultima_pratica_numero ? ` · ${esc(row.ultima_pratica_numero)}` : ""}</dd></div><div><dt>Trofei sbloccati</dt><dd>${count(trophies)}</dd></div><div><dt>Ruolo</dt><dd>${esc(row.ruolo || "AGENTE")}</dd></div></dl>
        <button type="button" class="btn soft" data-action="open-ranking-profile" data-id="${esc(row.username)}">Apri profilo <span aria-hidden="true">→</span></button>
      </div></li>`;
  }

  function renderRankings() {
    const rows = (state.data.rankings || []).slice().sort((a, b) => Number(b.miglior_fatturato || 0) - Number(a.miglior_fatturato || 0) || String(a.nome || a.username || "").localeCompare(String(b.nome || b.username || ""), "it"));
    const cards = rows.map((row, index) => {
      const appearance = profileAppearance(row);
      const name = row.nome_profilo || row.nome || row.nome_visualizzato || row.username || "Utente";
      const trophies = Array.isArray(row.achievements) ? row.achievements.filter((item) => item.unlocked).length : null;
      if (rankingLayout === "list") return rankingListRow(row, index, appearance, name, trophies);
      const practiceStats = row.pratiche_totali != null ? `<div><dt>Pratiche totali</dt><dd>${Number(row.pratiche_totali) || 0}<small>${Number(row.pratiche_completate) || 0} completate</small></dd></div>` : "";
      return `<button class="ranking-card profile-theme-${appearance.theme}" style="--profile-accent:${appearance.color};--profile-accent-rgb:${appearance.rgb}" data-action="open-ranking-profile" data-id="${esc(row.username)}"><span class="ranking-position" aria-label="Posizione ${index + 1}">${index + 1}</span><span class="profile-avatar ${appearance.icon ? "uses-icon" : ""}">${profileAvatarContent(row, appearance.icon || initials(name))}</span><div class="ranking-identity"><small>${esc(row.ruolo || "AGENTE")}</small><h3>${esc(name)}</h3><p>@${esc(row.username || "utente")}</p></div><dl><div><dt>Fatturato complessivo</dt><dd>${euros(row.miglior_fatturato || 0)}</dd></div>${practiceStats}<div><dt>Ultima pratica</dt><dd>${dateIt(row.ultima_pratica_data)}${row.ultima_pratica_numero ? `<small>${esc(row.ultima_pratica_numero)}</small>` : ""}</dd></div>${trophies != null ? `<div><dt>Trofei sbloccati</dt><dd>${trophies}</dd></div>` : ""}</dl><em>Apri profilo</em></button>`;
    }).join("");
    return `<section class="ranking-intro"><span>🏆</span><div><span class="section-kicker">Community Seemax</span><h2>Classifiche e profili</h2><p>Consulta i risultati pubblici, le bacheche e i traguardi degli utenti del Management Suite.</p></div></section>
      <div class="ranking-toolbar"><p><strong>${rows.length}</strong> ${rows.length === 1 ? "partecipante" : "partecipanti"}</p><div class="rank-view-options" role="group" aria-label="Visualizzazione classifica">
        <button type="button" data-action="ranking-layout" data-layout="list" aria-pressed="${rankingLayout === "list"}"><span aria-hidden="true">📋</span> Elenco</button>
        <button type="button" data-action="ranking-layout" data-layout="cards" aria-pressed="${rankingLayout === "cards"}"><span aria-hidden="true">🗂️</span> Schede</button>
      </div></div>
      ${!rows.length ? emptyState("Classifica in preparazione", "I profili appariranno dopo il prossimo aggiornamento del database.") : rankingLayout === "list" ? `<ol class="ranking-list" aria-label="Classifica per fatturato">${cards}</ol>` : `<div class="ranking-grid">${cards}</div>`}`;
  }

  function openRankingProfile(username) {
    const row = (state.data.rankings || []).find((item) => String(item.username || "") === String(username || ""));
    if (!row) { toast("Profilo non disponibile.", "danger"); return; }
    const appearance = profileAppearance(row);
    const name = row.nome_profilo || row.nome || row.nome_visualizzato || row.username || "Utente";
    const achievements = Array.isArray(row.achievements) ? row.achievements : [];
    const unlocked = new Set(achievements.filter((item) => item.unlocked).map((item) => item.id));
    let boardIds = [];
    try { boardIds = JSON.parse(row.bacheca_trofei_json || "[]"); } catch (error) { boardIds = []; }
    const board = boardIds.filter((id) => unlocked.has(id)).map((id) => achievements.find((item) => item.id === id)).filter(Boolean).map((item) => `<article class="profile-trophy"><span>${esc(item.icon || "🏅")}</span><div><small>RICONOSCIMENTO</small><strong>${esc(item.title)}</strong><p>${esc(item.description)}</p></div></article>`).join("");
    const body = `<div class="public-profile"><section class="profile-hero profile-theme-${appearance.theme}" style="--profile-accent:${appearance.color};--profile-accent-rgb:${appearance.rgb}"><div class="profile-avatar ${appearance.icon ? "uses-icon" : ""}">${profileAvatarContent(row, appearance.icon || initials(name))}</div><div class="profile-identity"><span class="section-kicker">Profilo Seemax</span><h2>${esc(name)}</h2><p>${esc(row.descrizione_profilo || "Profilo professionale Seemax.")}</p><div>${badge(row.ruolo || "AGENTE")}</div></div></section><section class="profile-stats-grid"><article><span>💶</span><div><small>Fatturato complessivo</small><strong>${euros(row.miglior_fatturato || 0)}</strong><p>${esc(row.miglior_periodo || "Totale delle pratiche completate")}</p></div></article><article><span>📋</span><div><small>Ultima pratica inserita</small><strong>${dateIt(row.ultima_pratica_data)}</strong><p>${esc(row.ultima_pratica_numero || "Nessuna pratica")}</p></div></article></section><section class="panel profile-board-panel"><div class="panel-head"><div><span class="section-kicker">Bacheca pubblica</span><h3>Trofei</h3></div></div><div class="profile-trophy-board">${board || `<div class="profile-board-empty"><span>✨</span><h3>Nessun trofeo in evidenza</h3><p>La bacheca di questo utente è ancora vuota.</p></div>`}</div></section></div>`;
    openModal(name, body, { wide: true, kicker: "Profilo utente" });
  }

  function renderUsers() {
    if (!api.isAdmin()) return "";
    const rows = filterRows(state.data.users, ["username", "nome_visualizzato", "email", "telefono", "ruolo", "stato"]);
    return `${viewToolbar("Nuovo agente", "new-user", `<p class="toolbar-note">${rows.filter((u) => u.stato === "ATTIVO").length} account attivi</p>`)}<section class="panel"><div class="table-wrap mobile-records"><table class="agent-table" role="table" aria-label="Agenti e accessi"><thead><tr><th>Agente</th><th>Username</th><th>Contatti</th><th>Ruolo</th><th>Stato</th><th><span class="sr-only">Azioni</span></th></tr></thead><tbody>${rows.map((u) => `<tr role="row"><td class="record-primary" role="cell"><div class="agent-cell"><span class="avatar small">${initials(u.nome_visualizzato)}</span><strong>${esc(u.nome_visualizzato || u.username)}</strong></div></td><td role="cell" data-label="Username"><span class="record-value">${esc(u.username)}${u.prefisso_pratica ? `<small>Prefisso pratiche: ${esc(u.prefisso_pratica)}</small>` : ""}</span></td><td role="cell" data-label="Contatti"><span class="record-value">${esc(u.email || "—")}<small>${esc(u.telefono || "")}</small></span></td><td role="cell" data-label="Ruolo"><span class="record-value">${badge(String(u.ruolo).toUpperCase())}</span></td><td role="cell" data-label="Stato"><span class="record-value">${badge(u.stato)}</span></td><td class="record-actions" role="cell"><button class="table-action" data-action="edit-user" data-id="${esc(u.id || u.username)}" aria-label="Apri scheda agente ${esc(u.nome_visualizzato || u.username)}">Scheda / Modifica</button></td></tr>`).join("")}</tbody></table></div></section>`;
  }

  function settingsTabsMarkup() {
    const tabs = [
      ["general", "🏢", "Generali", "Azienda e parametri"],
      ["practices", "📋", "Pratiche", "Campi obbligatori"],
      ["welcome", "👋", "Benvenuto Beta", "Finestra iniziale"],
      ["patch", "🚀", "Patch notes", "Novità e release"],
      ["maintenance", "🌐", "Manutenzione", "Accesso al gestionale"],
      ["system", "⚙️", "Sistema", "Database e diagnostica"]
    ];
    return `<nav class="admin-settings-tabs" role="tablist" aria-label="Sezioni impostazioni amministrative">${tabs.map(([id, icon, label, sub]) => `<button type="button" role="tab" aria-selected="${state.settingsTab === id ? "true" : "false"}" class="admin-settings-tab ${state.settingsTab === id ? "active" : ""}" data-action="settings-tab" data-id="${id}"><span>${icon}</span><div><strong>${label}</strong><small>${sub}</small></div></button>`).join("")}</nav>`;
  }

  function renderGeneralSettingsTab() {
    const s = state.data ? state.data.settings : {};
    return `<form id="settingsForm"><section class="panel admin-settings-panel"><div class="panel-head"><div><span class="section-kicker">Azienda</span><h3>Dati generali</h3><p>Parametri commerciali condivisi dal Management Suite e dal Quotation Planner.</p></div></div><div class="form-grid"><label>Ragione sociale<input name="legalName" value="${esc(config.company.legalName)}" disabled></label><label>Brand<input name="brand" value="${esc(config.company.brand)}" disabled></label><label class="full">Obiettivo fatturato aziendale (€)<input name="obiettivo_fatturato" type="number" min="0" step="1000" value="${esc(s.obiettivo_fatturato || 500000)}"><small>Usato dalle barre di avanzamento nella Dashboard.</small></label><label>Telefono commerciale<input name="telefono_commerciale" value="${esc(s.telefono_commerciale || "")}"></label><label>IVA (%)<input name="iva_percentuale" type="number" value="${esc(s.iva_percentuale || 22)}"></label><label>Acconto predefinito (%)<input name="acconto_percentuale" type="number" value="${esc(s.acconto_percentuale || 30)}"></label><label>Validità preventivo (giorni)<input name="validita_preventivo_giorni" type="number" value="${esc(s.validita_preventivo_giorni || 15)}"></label></div><div class="form-actions"><button class="btn primary" type="submit">Salva dati generali</button></div></section></form>`;
  }

  function practiceRequirementGroups() {
    return {
      ACQUISTO: [["destinatario_ordine", "Destinatario ordine"], ["clientid", "Cliente (se Per Cliente)"], ["valore", "Valore pratica"], ["valore_provvigione", "Valore provvigione"], ["installazione_regione", "Regione installazione"], ["installazione_provincia", "Provincia installazione"], ["installazione_comune", "Comune installazione"], ["installazione_cap", "CAP installazione"], ["installazione_localita", "Località installazione"], ["installazione_indirizzo", "Indirizzo installazione"], ["installazione_civico", "Civico installazione"], ["gestione_ledwall", "Gestione Ledwall"], ["sim_richiesta", "SIM per traffico rete"], ["predisposizione_elettrica", "Predisposizione elettrica"], ["cloud_username", "Username Cloud"], ["cloud_password", "Password Cloud"], ["note", "Note installazione"]],
      NOLEGGIO: [["clientid", "Cliente"], ["valore", "Valore pratica"], ["valore_provvigione", "Valore provvigione"], ["numero_rate", "Numero rate"], ["periodicita_pagamento", "Mensilità"], ["indirizzo_installazione_tipo", "Scelta indirizzo installazione"], ["installazione_regione", "Regione alternativa"], ["installazione_provincia", "Provincia alternativa"], ["installazione_comune", "Comune alternativo"], ["installazione_cap", "CAP alternativo"], ["installazione_localita", "Località alternativa"], ["installazione_indirizzo", "Indirizzo alternativo"], ["installazione_civico", "Civico alternativo"], ["gestione_ledwall", "Gestione Ledwall"], ["sim_richiesta", "SIM per traffico rete"], ["predisposizione_elettrica", "Predisposizione elettrica"], ["cloud_username", "Username Cloud"], ["cloud_password", "Password Cloud"], ...PRACTICE_DOCUMENTS.NOLEGGIO],
      LEASING: [["clientid", "Cliente"], ["valore", "Valore pratica"], ["valore_provvigione", "Valore provvigione"], ["numero_rate", "Numero rate"], ["periodicita_pagamento", "Mensilità"], ["indirizzo_installazione_tipo", "Scelta indirizzo installazione"], ["installazione_regione", "Regione alternativa"], ["installazione_provincia", "Provincia alternativa"], ["installazione_comune", "Comune alternativo"], ["installazione_cap", "CAP alternativo"], ["installazione_localita", "Località alternativa"], ["installazione_indirizzo", "Indirizzo alternativo"], ["installazione_civico", "Civico alternativo"], ["gestione_ledwall", "Gestione Ledwall"], ["sim_richiesta", "SIM per traffico rete"], ["predisposizione_elettrica", "Predisposizione elettrica"], ["cloud_username", "Username Cloud"], ["cloud_password", "Password Cloud"], ...PRACTICE_DOCUMENTS.LEASING]
    };
  }

  function renderPracticeSettingsTab() {
    const s = state.data ? state.data.settings : {};
    const requirements = Object.entries(practiceRequirementGroups()).map(([type, fields]) => `<fieldset class="required-settings-group"><legend>${type}</legend><div class="required-settings-list">${fields.map(([key, label]) => {
      const settingKey = `req_${type.toLowerCase()}_${key}`;
      const checked = String(s[settingKey] || "NO").toUpperCase() === "SI";
      return `<label><input type="hidden" name="${esc(settingKey)}" value="NO"><input type="checkbox" name="${esc(settingKey)}" value="SI" ${checked ? "checked" : ""}><span><strong>${esc(label)}</strong><small>${checked ? "Attualmente obbligatorio" : "Attualmente facoltativo"}</small></span></label>`;
    }).join("")}</div></fieldset>`).join("");
    return `<form id="settingsForm"><section class="panel admin-settings-panel"><div class="panel-head"><div><span class="section-kicker">Configurazione pratiche</span><h3>Campi obbligatori</h3><p>Definisci separatamente i dati richiesti per Acquisto, Noleggio e Leasing.</p></div></div><div class="required-settings-grid">${requirements}</div><div class="form-actions"><button class="btn primary" type="submit">Salva campi obbligatori</button></div></section></form>`;
  }

  function renderSystemSettingsTab() {
    const status = api.status();
    const meta = (state.data && state.data.database_meta) || {};
    return `<div class="settings-grid"><section class="panel admin-settings-panel"><div class="panel-head"><div><span class="section-kicker">Collegamento</span><h3>Database condiviso</h3></div>${badge(status.demo ? "Demo" : status.online ? "Online" : "Offline")}</div><div class="config-summary"><dl><div><dt>Modalità</dt><dd>${status.demo ? "Demo locale" : status.online ? "Online condivisa" : "Offline"}</dd></div><div><dt>Versione frontend</dt><dd>${esc(config.uiVersion || config.version)}</dd></div><div><dt>Fonte magazzino</dt><dd>${esc(meta.inventory_source || "PRODOTTI_LED")}</dd></div></dl><p>Le Attività restano locali. Le altre sezioni comunicano con Google Apps Script e con il Foglio condiviso.</p><div class="stack-actions"><button class="btn soft" type="button" data-action="test-database">Verifica collegamento</button></div></div></section><section class="panel admin-settings-panel"><div class="panel-head"><div><span class="section-kicker">Diagnostica</span><h3>Stato tecnico</h3></div></div><div class="config-summary"><dl><div><dt>Prodotti caricati</dt><dd>${Number(meta.products_count || (state.data.products || []).length)}</dd></div><div><dt>Ultimo caricamento</dt><dd>${meta.loaded_at ? esc(new Date(meta.loaded_at).toLocaleString("it-IT")) : "—"}</dd></div><div><dt>Comunicazioni</dt><dd>Revisioni per account</dd></div></dl><p>La modalità “Solo una volta” viene registrata nella riga dell’agente e affiancata da una cache locale: lo stesso account non rivede il messaggio neppure cambiando dispositivo. “Ripubblica” crea una nuova revisione per tutti.</p></div></section></div>`;
  }

  function renderSettings() {
    const allowed = ["general", "practices", "welcome", "patch", "maintenance", "system"];
    if (!allowed.includes(state.settingsTab)) state.settingsTab = "general";
    const content = {
      general: renderGeneralSettingsTab,
      practices: renderPracticeSettingsTab,
      welcome: renderWelcomeSettingsTab,
      patch: renderPatchNotesSettingsTab,
      maintenance: () => api.isAdmin() ? window.SeemaxMaintenance.settingsMarkup() : "",
      system: renderSystemSettingsTab
    }[state.settingsTab]();
    return `<div class="admin-settings-shell">${settingsTabsMarkup()}<section class="admin-settings-content" role="tabpanel">${content}</section></div>`;
  }

  function filterRows(rows, fields) {
    const query = state.search.trim().toLowerCase();
    if (!query) return rows || [];
    return (rows || []).filter((row) => fields.some((field) => String(row[field] || "").toLowerCase().includes(query)));
  }

  function openModal(title, body, options = {}) {
    hideUserCredential();
    pendingMessageAcknowledgement = null;
    const panelClasses = ["modal-panel", options.wide ? "wide" : "", options.panelClass || ""].filter(Boolean).join(" ");
    const closeButton = options.dismissible === false ? "" : `<button class="icon-btn" data-action="close-modal" aria-label="Chiudi">×</button>`;
    $("modalRoot").innerHTML = `<div class="modal-layer"><section class="${esc(panelClasses)}" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><header><div><span class="section-kicker">${esc(options.kicker || "Seemax Management")}</span><h2 id="modalTitle">${esc(title)}</h2>${options.subtitle ? `<p>${esc(options.subtitle)}</p>` : ""}</div>${closeButton}</header><div class="modal-body">${body}</div></section></div>`;
    document.body.classList.add("modal-open");
    void loadProfilePhotos($("modalRoot"));
    setTimeout(() => $("modalRoot").querySelector("input,select,textarea,button")?.focus(), 30);
  }

  function closeModal() {
    hideUserCredential();
    const plannerImportModal = pendingPlannerImport && pendingPlannerImport.stage !== "sending" && $("modalRoot") && ($("modalRoot").querySelector(".planner-import-choice") || $("modalRoot").querySelector("form[data-planner-import='1']"));
    if (plannerImportModal) rejectPendingPlannerImport("Inserimento pratica annullato.");
    pendingMessageAcknowledgement = null;
    $("modalRoot").innerHTML = "";
    document.body.classList.remove("modal-open");
    if (deferredRouteRender) window.setTimeout(() => requestRouteRender({ force: true }), 0);
    if (pendingWelcomeMessage || pendingPatchNotesMessage) setTimeout(showNextStartupMessage, 280);
  }

  function hasActiveEditor() {
    const root = $("modalRoot");
    return !!(root && root.querySelector("form")) || document.body.classList.contains("planner-modal-open");
  }

  function requestRouteRender(options = {}) {
    if (!options.force && hasActiveEditor()) {
      deferredRouteRender = true;
      return false;
    }
    deferredRouteRender = false;
    renderRoute();
    return true;
  }

  function closeSubmittedForm(form) {
    if (form && form.isConnected && form.closest("#modalRoot")) closeModal();
  }

  function acknowledgeMessage() {
    const acknowledgement = pendingMessageAcknowledgement;
    pendingMessageAcknowledgement = null;
    if (acknowledgement) markMessageSeen(acknowledgement.type, acknowledgement.content);
    closeModal();
  }

  function field(label, name, value = "", options = {}) {
    const attrs = [options.required ? "required" : "", options.readonly ? "readonly" : "", options.min !== undefined ? `min="${options.min}"` : "", options.step ? `step="${options.step}"` : "", options.autocomplete ? `autocomplete="${esc(options.autocomplete)}"` : ""].filter(Boolean).join(" ");
    const cls = options.full ? "full" : "";
    const marker = options.required ? requiredMark(true) : "";
    if (options.type === "textarea") return `<label class="${cls}">${esc(label)}${marker}<textarea name="${name}" ${attrs}>${esc(value)}</textarea></label>`;
    if (options.options) return `<label class="${cls}">${esc(label)}${marker}<select name="${name}" ${attrs}>${options.options.map((opt) => `<option value="${esc(opt)}" ${String(opt) === String(value) ? "selected" : ""}>${esc(opt)}</option>`).join("")}</select></label>`;
    return `<label class="${cls}">${esc(label)}${marker}<input name="${name}" type="${options.type || "text"}" value="${esc(value)}" ${attrs}></label>`;
  }

  function newRequestToken() {
    return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function formShell(entity, id, fields, submitLabel = "Salva", recordVersion = 0) {
    return `<form class="entity-form form-grid" data-entity="${entity}" data-id="${esc(id || "")}" data-record-version="${Number(recordVersion || 0)}" data-request-token="${newRequestToken()}">${fields}<div class="form-actions full"><button class="btn ghost" type="button" data-action="close-modal">Annulla</button><button class="btn primary" type="submit">${esc(submitLabel)}</button></div></form>`;
  }

  function activateFormPanelFor(element) {
    const panel = element && element.closest("[data-form-panel]");
    if (!panel) return;
    const form = panel.closest("form");
    const name = panel.dataset.formPanel;
    form.querySelectorAll("[data-form-panel]").forEach((node) => node.classList.toggle("active", node.dataset.formPanel === name));
    form.querySelectorAll("[data-form-tab]").forEach((node) => node.classList.toggle("active", node.dataset.formTab === name));
  }

  function practiceRequired(type, field) {
    return String((state.data.settings || {})[`req_${String(type || "").toLowerCase()}_${String(field || "").toLowerCase()}`] || "NO").toUpperCase() === "SI";
  }

  function requiredMark(required) {
    return required ? `<em class="required-mark">Obbligatorio</em>` : `<em class="optional-mark">Facoltativo</em>`;
  }

  function openPracticeTypeChooser(clientId) {
    const body = `<div class="practice-type-intro"><p>Scegli la tipologia da inserire. Il modulo mostrerà soltanto i dati necessari per quella pratica.</p></div>
      <div class="practice-type-grid">
        <button type="button" class="practice-type-card purchase" data-action="choose-practice-type" data-type="ACQUISTO" data-client-id="${esc(clientId || "")}"><span>🛒</span><strong>Pratica di acquisto</strong><small>Ordine per il cliente oppure intestato all’agente.</small></button>
        <button type="button" class="practice-type-card rental" data-action="choose-practice-type" data-type="NOLEGGIO" data-client-id="${esc(clientId || "")}"><span>🔄</span><strong>Pratica di noleggio</strong><small>Contratto Grenke da 24 a 60 mesi.</small></button>
        <button type="button" class="practice-type-card leasing" data-action="choose-practice-type" data-type="LEASING" data-client-id="${esc(clientId || "")}"><span>🏦</span><strong>Pratica di leasing</strong><small>Leasing IFIS da 32 a 72 mesi.</small></button>
      </div>`;
    openModal("Nuova pratica", body, { wide: true, kicker: "Scegli la tipologia", subtitle: "Acquisto, Noleggio operativo o Leasing" });
  }

  function practiceAssignees() {
    const session = api.getSession() || {};
    const users = (state.data.users || []).filter((user) => {
      const active = String(user.stato || "ATTIVO").toUpperCase() === "ATTIVO";
      const role = String(user.ruolo || user.role || "AGENTE").toUpperCase();
      return active && (String(user.username || "") === String(session.username || "") || role === "AGENTE");
    });
    if (session.username && !users.some((user) => String(user.username) === String(session.username))) users.unshift(session);
    return users.filter((user, index, rows) => user.username && rows.findIndex((candidate) => String(candidate.username) === String(user.username)) === index).sort((left, right) => {
      if (String(left.username) === String(session.username)) return -1;
      if (String(right.username) === String(session.username)) return 1;
      return String(left.nome_visualizzato || left.displayName || left.username).localeCompare(String(right.nome_visualizzato || right.displayName || right.username), "it", { sensitivity: "base" });
    });
  }

  function nextPracticeIdentifierPreview(user) {
    const source = user && (user.nome_visualizzato || user.displayName || user.username) || "SM";
    const configuredPrefix = String(user && user.prefisso_pratica || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    const prefix = configuredPrefix || initials(source).replace(/[^A-Z0-9]/g, "").slice(0, 2) || "SM";
    const existingNumbers = (state.data.practices || []).filter((practice) => !practice.agent_username || String(practice.agent_username) === String(user && user.username || "")).map((practice) => String(practice.numero || "")).filter((number) => number.startsWith(prefix)).map((number) => Number(number.slice(prefix.length))).filter(Number.isFinite);
    return prefix + String((existingNumbers.length ? Math.max(...existingNumbers) : 0) + 1).padStart(4, "0");
  }

  function safeDocumentUrl(documentRecord) {
    const raw = String(documentRecord && documentRecord.url || "").trim();
    if (!raw) return "";
    try {
      const parsed = new URL(raw, window.location.href);
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
    } catch (error) { return ""; }
  }

  function documentDriveFileId(documentRecord) {
    const direct = String(documentRecord && documentRecord.file_id || "").trim();
    if (/^[A-Za-z0-9_-]{10,}$/.test(direct)) return direct;
    const url = safeDocumentUrl(documentRecord);
    if (!url) return "";
    try {
      const parsed = new URL(url);
      const queryId = String(parsed.searchParams.get("id") || "").trim();
      if (/^[A-Za-z0-9_-]{10,}$/.test(queryId)) return queryId;
      const pathMatch = parsed.pathname.match(/\/d\/([A-Za-z0-9_-]{10,})/);
      return pathMatch ? pathMatch[1] : "";
    } catch (error) { return ""; }
  }

  function documentActionMarkup(documentRecord, unavailableLabel = "File non disponibile") {
    const viewUrl = safeDocumentUrl(documentRecord);
    if (!viewUrl) return `<span class="placeholder-pill">${esc(unavailableLabel)}</span>`;
    const fileId = documentDriveFileId(documentRecord);
    const downloadUrl = fileId ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}` : viewUrl;
    return `<span class="practice-document-actions"><a class="btn soft" href="${esc(viewUrl)}" target="_blank" rel="noopener noreferrer">Visualizza ↗</a><a class="btn ghost" href="${esc(downloadUrl)}" target="_blank" rel="noopener noreferrer" download>Scarica ↓</a></span>`;
  }

  function practiceDocumentListMarkup(documents) {
    const rows = Array.isArray(documents) ? documents : [];
    if (!rows.length) return `<div class="practice-document-empty"><span>🗂️</span><div><strong>Nessun documento ancora caricato</strong><small>Gli allegati associati alla pratica appariranno qui appena confermati.</small></div></div>`;
    return `<div class="practice-existing-documents"><div class="practice-existing-documents-heading"><div><span>📎</span><strong>Documenti già caricati</strong></div><small>${rows.length} ${rows.length === 1 ? "allegato disponibile" : "allegati disponibili"}</small></div><ul class="practice-document-list">${rows.map((documentRecord) => {
      const syncing = String(documentRecord.__sync_state || "").toUpperCase() === "PENDING";
      return `<li class="${syncing ? "record-sync-pending" : ""}"><span class="practice-document-icon">${documentEmoji(documentRecord)}</span><div><strong>${esc(documentRecord.nome || documentRecord.file_name || "Documento")}${recordSyncBadge(documentRecord)}</strong><small>${esc(documentRecord.tipo || "Documento")} · ${dateIt(documentRecord.data || documentRecord.aggiornatoIl)}</small></div>${syncing ? `<span class="placeholder-pill">Caricamento in corso</span>` : documentActionMarkup(documentRecord)}</li>`;
    }).join("")}</ul></div>`;
  }

  function recordArray(value) {
    try {
      const parsed = typeof value === "string" ? JSON.parse(value || "[]") : value;
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) { return []; }
  }

  function workOrderMeasure(width, height, fallback) {
    const format = (value) => Number(value).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (Number(width) > 0 && Number(height) > 0) return `${format(width)} x ${format(height)} m`;
    return String(fallback || "").trim() || "-";
  }

  function workOrderProducts(record) {
    const inventoryRows = recordArray(record.righe_magazzino_json);
    let configurations = recordArray(record.ledwall_configurazioni_json);
    if (!configurations.length) configurations = recordArray(record.righe_json);
    if (!configurations.length) configurations = [{
      product_id: inventoryRows[0] && inventoryRows[0].product_id,
      modello_display: record.modelli_display,
      misura_display: record.misure_display,
      bifacciale: record.bifacciale,
      cabinet_necessari: record.cabinet_da_sottrarre,
      stock_lines: inventoryRows
    }];
    return configurations.map((configuration, index) => {
      const stockLines = Array.isArray(configuration.stock_lines) ? configuration.stock_lines : Array.isArray(configuration.righe_magazzino) ? configuration.righe_magazzino : [];
      const product = (state.data.products || []).find((item) => String(item.id) === String(configuration.product_id || "")) || {};
      const lineProducts = stockLines.map((line) => (state.data.products || []).find((item) => String(item.id) === String(line.product_id || "")) || line);
      const codes = [...new Set(lineProducts.map((item) => String(item.sku || item.product_id || item.id || "").trim()).filter(Boolean))];
      const cabinetTotal = Number(configuration.cabinet_necessari || configuration.cabinet_da_sottrarre || configuration.cabinet || 0) || stockLines.reduce((sum, line) => sum + Number(line.quantita || 0), 0);
      const rawName = configuration.modello_display || configuration.prodotto || product.nome || (String(configuration.product_id || "").toUpperCase() === "P391_UNIFIED" ? "P3.91" : "") || record.modelli_display || `Ledwall ${index + 1}`;
      const unitMode = productCalculationMode(configuration.tipo_calcolo ? configuration : product) === "UNITA";
      const ledwallProduct = productCatalogTab(configuration.catalogo_tab ? configuration : product) === "LEDWALL";
      const displayName = ledwallProduct && !/^ledwall/i.test(String(rawName)) ? `Ledwall Display ${rawName}` : String(rawName);
      return {
        name: displayName,
        code: codes.join(" + ") || product.sku || configuration.sku || configuration.product_id || "-",
        size: unitMode ? (configuration.formato_label || productFormatLabel(product)) : workOrderMeasure(configuration.larghezza, configuration.altezza, configuration.misura_display || configuration.misura || record.misure_display),
        configuration: unitMode ? "Articolo a quantità" : (String(configuration.bifacciale || record.bifacciale || "NO").toUpperCase() === "SI" ? "Bifacciale" : "Monofacciale"),
        cabinets: cabinetTotal ? `${cabinetTotal} ${productInventoryUnit(product, cabinetTotal)}` : "-"
      };
    });
  }

  function workOrderAddress(client, record) {
    const clientAddress = [client.indirizzo, client.civico, client.cap, client.localita || client.comune || client.citta, client.provincia].filter((part) => String(part || "").trim());
    if (clientAddress.length) return clientAddress.join(", ");
    return [record.installazione_indirizzo, record.installazione_civico, record.installazione_cap, record.installazione_localita || record.installazione_comune, record.installazione_provincia].filter((part) => String(part || "").trim()).join(", ");
  }

  function workOrderPayload(record) {
    const client = (state.data.clients || []).find((item) => String(item.id) === String(record.clientId || "")) || {};
    const agentUser = (state.data.users || []).find((item) => String(item.username) === String(record.agent_username || "")) || {};
    return {
      generatedAt: new Date(),
      company: config.company || {},
      practice: { number: record.numero || record.id, stato: record.stato, agente: record.agente, gestione_ledwall: record.gestione_ledwall || "", cloud_username: record.cloud_username || "", cloud_password: record.cloud_password || "" },
      client: {
        name: record.cliente || record.intestatario_nome || client.ragioneSociale,
        contact: client.referente || record.intestatario_nome,
        phone: record.intestatario_telefono || client.telefono,
        email: record.intestatario_email || client.email,
        address: workOrderAddress(client, record)
      },
      agent: {
        name: record.agente || agentUser.nome_visualizzato || agentUser.displayName || record.agent_username,
        contact: agentUser.email || agentUser.telefono || "Agente commerciale"
      },
      products: workOrderProducts(record)
    };
  }

  function generateWorkOrder(id) {
    if (!api.isAdmin()) { toast("La commessa d’ordine è riservata agli amministratori.", "danger"); return; }
    const record = (state.data.practices || []).find((item) => String(item.id) === String(id));
    if (!record) { toast("Pratica non trovata.", "danger"); return; }
    if (String(record.stato || "").trim().toUpperCase() !== "ACCETTATA") { toast("La commessa può essere generata soltanto per una pratica Accettata.", "danger"); return; }
    if (String(record.__sync_state || "").toUpperCase() === "PENDING") { toast("Attendi la conferma della pratica prima di generare la commessa.", "danger"); return; }
    if (!window.SeemaxWorkOrder || typeof window.SeemaxWorkOrder.open !== "function") { toast("Generatore della commessa non disponibile. Aggiorna la pagina e riprova.", "danger"); return; }
    try {
      const generated = window.SeemaxWorkOrder.open(workOrderPayload(record));
      toast(`Commessa ${generated.fileName} pronta per la stampa.`);
    } catch (error) { toast(error.message || "Impossibile aprire la commessa d’ordine.", "danger"); }
  }

  function openCompletedPractice(record) {
    const client = (state.data.clients || []).find((item) => String(item.id) === String(record.clientId || "")) || {};
    const documents = (state.data.documents || []).filter((document) => String(document.practiceId || "") === String(record.id || ""));
    let inventoryRows = [];
    try { inventoryRows = JSON.parse(record.righe_magazzino_json || "[]"); } catch (error) { inventoryRows = []; }
    let ledwallConfigurations = [];
    try { ledwallConfigurations = JSON.parse(record.ledwall_configurazioni_json || "[]"); } catch (error) { ledwallConfigurations = []; }
    const value = (content, fallback = "—") => String(content === undefined || content === null ? "" : content).trim() ? esc(content) : fallback;
    const item = (label, content, options = {}) => `<div class="completed-detail ${options.wide ? "wide" : ""}"><small>${esc(label)}</small><strong>${options.html ? content : value(content)}</strong></div>`;
    const addressSource = String(record.indirizzo_installazione_tipo || "").toUpperCase() === "COME INDIRIZZO CLIENTE" ? client : {
      regione: record.installazione_regione, provincia: record.installazione_provincia, comune: record.installazione_comune,
      cap: record.installazione_cap, localita: record.installazione_localita, indirizzo: record.installazione_indirizzo, civico: record.installazione_civico
    };
    const address = [addressSource.indirizzo, addressSource.civico, addressSource.cap, addressSource.localita || addressSource.comune || addressSource.citta, addressSource.provincia, addressSource.regione].filter((entry) => String(entry || "").trim()).join(", ");
    const ledwallArchive = ledwallConfigurations.length ? `<div class="completed-ledwall-list">${ledwallConfigurations.map((configuration, index) => {
      const product = (state.data.products || []).find((item) => String(item.id) === String(configuration.product_id || "")) || configuration;
      const unitMode = productCalculationMode(configuration.tipo_calcolo ? configuration : product) === "UNITA";
      const quantity = Number(configuration.quantita_unita || configuration.cabinet_necessari || 0);
      const specificAddress = String(configuration.indirizzo_tipo || "INDIRIZZO UNICO") === "PRESSO ALTRO INDIRIZZO"
        ? [configuration.installazione_indirizzo, configuration.installazione_civico, configuration.installazione_cap, configuration.installazione_localita || configuration.installazione_comune, configuration.installazione_provincia, configuration.installazione_regione].filter((entry) => String(entry || "").trim()).join(", ")
        : address;
      const configurationText = unitMode ? `${value(configuration.formato_label || productFormatLabel(product))} · ${quantity} ${productInventoryUnit(product, quantity)}` : `${value(configuration.larghezza)}×${value(configuration.altezza)} m · ${Number(configuration.cabinet_necessari || 0)} cabinet · ${configuration.bifacciale === "SI" ? "Bifacciale" : "Monofacciale"}`;
      return `<article><span>${index + 1}</span><div><small>PRODOTTO ${index + 1}</small><strong>${value(configuration.modello_display)}</strong><p>${configurationText}</p><em>📍 ${value(specificAddress, "Indirizzo unico della pratica")}</em></div></article>`;
    }).join("")}</div>` : "";
    const inventory = inventoryRows.length ? inventoryRows.map((row) => { const product = (state.data.products || []).find((item) => String(item.id) === String(row.product_id || "")) || {}; return `<li><span>${value(row.descrizione || row.product_id)}</span><strong>${Number(row.quantita || 0)} ${esc(productInventoryUnit(product, row.quantita))}</strong></li>`; }).join("") : `<li><span>${value(record.cabinet_da_sottrarre, "Composizione non indicata")}</span></li>`;
    const documentList = documents.length ? documents.map((document) => `<li><span class="completed-document-icon">📄</span><div><strong>${value(document.nome || document.file_name)}</strong><small>${value(document.tipo || "Documento")} · ${dateIt(document.data || document.aggiornatoIl)}</small></div>${documentActionMarkup(document, "Non disponibile")}</li>`).join("") : `<li class="empty"><span>🗂️</span><div><strong>Nessun allegato registrato</strong><small>La pratica resta consultabile come archivio definitivo.</small></div></li>`;
    const origin = String(record.origine || "").toUpperCase().includes("QUOTATION PLANNER") ? "Importata dal Seemax Quotation Planner" : record.origine || "Creata nel Management Suite";
    const body = `<article class="completed-practice-view">
      <header class="completed-practice-hero"><span class="completed-seal">✓</span><div><small>PRATICA CONCLUSA</small><h3>${value(record.numero)}</h3><p>${value(record.cliente)} · ${value(record.tipo_pratica || record.finanziaria)}</p></div><div class="completed-lock"><span>🔒</span><strong>Sola lettura</strong><small>Archivio non modificabile</small></div></header>
      <div class="completed-practice-message"><span>✓</span><div><strong>Iter commerciale completato</strong><p>La pratica è stata conclusa e consolidata. Dati, assegnazione e composizione di magazzino sono ora protetti da modifiche accidentali.</p></div></div>
      <section class="completed-summary-grid">${item("Stato", badge("Completata"), { html: true })}${item("Completata il", dateIt(record.completataIl || record.aggiornatoIl))}${item("Agente responsabile", record.agente || record.agent_username)}${item("Valore pratica", euros(record.valore || 0))}${item("Provvigione", euros(record.valore_provvigione || 0))}${item("Origine", origin)}</section>
      <div class="completed-sections">
        <section><div class="completed-section-heading"><span>👤</span><div><small>INTESTAZIONE</small><h4>Cliente e destinatario</h4></div></div><div class="completed-detail-grid">${item("Cliente / intestatario", record.cliente || record.intestatario_nome)}${item("Destinatario ordine", record.destinatario_ordine || "Cliente")}${item("E-mail intestatario", record.intestatario_email || client.email)}${item("Telefono", record.intestatario_telefono || client.telefono)}</div></section>
        <section><div class="completed-section-heading"><span>🖥️</span><div><small>FORNITURA</small><h4>${ledwallConfigurations.length > 1 ? `${ledwallConfigurations.length} prodotti associati` : "Prodotto e configurazione"}</h4></div></div>${ledwallArchive || `<div class="completed-detail-grid">${item("Modello display", record.modelli_display)}${item("Misura preventivata", record.misure_display)}${item("Bifacciale", record.bifacciale || "NO")}${item("Gestione display", record.gestione_ledwall)}</div>`}<ul class="completed-inventory-list">${inventory}</ul></section>
        <section><div class="completed-section-heading"><span>📍</span><div><small>INSTALLAZIONE</small><h4>Sede e requisiti tecnici</h4></div></div><div class="completed-detail-grid">${item("Tipo indirizzo", record.indirizzo_installazione_tipo)}${item("Indirizzo completo", address, { wide: true })}${item("SIM traffico rete", record.sim_richiesta || "NO")}${item("Predisposizione elettrica", record.predisposizione_elettrica || "NO")}${item("Gestione Ledwall", record.gestione_ledwall)}${/cloud/i.test(String(record.gestione_ledwall || "")) ? item("Nome utente Cloud", record.cloud_username) + item("Password Cloud", record.cloud_password) : ""}</div></section>
        ${String(record.tipo_pratica || "").toUpperCase() === "ACQUISTO" ? "" : `<section><div class="completed-section-heading"><span>🏦</span><div><small>CONDIZIONI</small><h4>${value(record.finanziaria)} e pagamenti</h4></div></div><div class="completed-detail-grid">${item("Finanziaria", record.finanziaria)}${item("Numero rate", record.numero_rate)}${item("Periodicità", record.periodicita_pagamento)}${item("Preventivo S.Q.P.", record.preventivo_id)}</div></section>`}
        <section class="completed-documents-section"><div class="completed-section-heading"><span>🗂️</span><div><small>DOCUMENTI</small><h4>Allegati archiviati</h4></div></div><ul class="completed-document-list">${documentList}</ul></section>
        ${record.note ? `<section><div class="completed-section-heading"><span>💬</span><div><small>ANNOTAZIONI</small><h4>Note finali</h4></div></div><p class="completed-notes">${esc(record.note)}</p></section>` : ""}
      </div>
      ${practiceStockWarningAdminControl(record)}
      <footer class="completed-practice-footer"><div><span>${String(record.magazzino_in_attesa || "NO").toUpperCase() === "SI" ? "⚠" : "✓"}</span><p><strong>${String(record.magazzino_in_attesa || "NO").toUpperCase() === "SI" ? "Scarico magazzino in attesa" : "Magazzino consolidato"}</strong><small>${String(record.magazzino_applicato || "NO").toUpperCase() === "SI" ? "Le quantità previste risultano già contabilizzate." : String(record.magazzino_in_attesa || "NO").toUpperCase() === "SI" ? "La pratica è salvata; le quantità non sono state sottratte perché la giacenza è insufficiente." : "Nessun movimento di magazzino risulta applicato."}</small></p></div><button type="button" class="btn primary" data-action="close-modal">Chiudi archivio</button></footer>
    </article>`;
    openModal(`Pratica ${record.numero}`, body, { wide: true, panelClass: "completed-practice-modal", kicker: "Archivio pratiche concluse", subtitle: "Consultazione definitiva · sola lettura" });
  }

  async function openPractice(id, clientId, selectedType) {
    const record = state.data.practices.find((p) => p.id === id) || {};
    const isDraftNew = record.__sync_new_record === true;
    const isNewForm = !record.id || isDraftNew;
    if (!isNewForm && isCompletedPractice(record)) { openCompletedPractice(record); return; }
    try { await ensureClientTools(); }
    catch (error) { toast(`Impossibile preparare il modulo pratica: ${error.message}`, "danger"); return; }
    const client = state.data.clients.find((c) => c.id === (clientId || record.clientId));
    const session = api.getSession() || {};
    const assignees = practiceAssignees();
    const assigneeUsername = record.agent_username || session.username || (assignees[0] && assignees[0].username) || "";
    const assignee = assignees.find((user) => String(user.username) === String(assigneeUsername)) || (state.data.users || []).find((user) => String(user.username) === String(assigneeUsername)) || session;
    const assigneeName = assignee.nome_visualizzato || assignee.displayName || record.agente || assignee.username || "Utente Seemax";
    const number = record.numero || nextPracticeIdentifierPreview(assignee);
    const inferredType = record.finanziaria === "Grenke" ? "NOLEGGIO" : record.finanziaria === "IFIS" ? "LEASING" : "ACQUISTO";
    const practiceType = String(record.tipo_pratica || selectedType || inferredType).toUpperCase();
    const allowedStatuses = practiceType === "ACQUISTO" ? STATUSES.filter((status) => status !== "Bocciata") : STATUSES;
    const selectedClientId = record.clientId || clientId || "";
    const selectedClient = state.data.clients.find((c) => c.id === selectedClientId);
    const clientIsRequired = practiceRequired(practiceType, "clientid");
    const clientField = !isNewForm
      ? `<div class="linked-client-field"><small>Cliente</small><button type="button" data-action="open-linked-client" data-id="${esc(selectedClientId)}" ${selectedClientId ? "" : "disabled"}><span>👤</span><strong>${esc(record.cliente || (selectedClient && selectedClient.ragioneSociale) || "Cliente non collegato")}</strong><em>${selectedClientId ? "Apri anagrafica →" : "Anagrafica assente"}</em></button></div><input type="hidden" name="cliente_display" value="${esc(record.cliente || "")}"><input type="hidden" name="clientId" value="${esc(selectedClientId)}">`
      : `<label>Cliente ${requiredMark(clientIsRequired)}<select name="clientId" ${clientIsRequired ? "required" : ""}><option value="">Seleziona cliente</option>${state.data.clients.map((c) => `<option value="${esc(c.id)}" ${c.id === selectedClientId ? "selected" : ""}>${esc(c.ragioneSociale)}</option>`).join("")}</select></label>`;
    let inventoryRows = [];
    try { inventoryRows = JSON.parse(record.righe_magazzino_json || "[]"); } catch (error) { inventoryRows = []; }
    const productOptions = state.data.products.filter((p) => String(p.attivo || "SI").toUpperCase() === "SI");
    const isP391Id = (value) => ["p391-50100", "p391-5050"].includes(String(value || "").toLowerCase());
    const logicalProducts = productOptions.filter((p) => !isP391Id(p.id));
    if (productOptions.some((p) => isP391Id(p.id))) {
      logicalProducts.splice(Math.min(3, logicalProducts.length), 0, { id: "P391_UNIFIED", nome: "P3.91", cabX: 50, cabY: 50, unifiedP391: true });
    }
    const parseMeasure = (source) => {
      const text = String(source || "").replace(/,/g, ".");
      const match = text.match(/([\d.]+)\s*[x×]\s*([\d.]+)/i);
      if (!match) return {};
      let width = Number(match[1]); let height = Number(match[2]);
      if (/cm/i.test(text) || width > 20 || height > 20) { width /= 100; height /= 100; }
      return { width, height };
    };
    const resolveProductId = (raw, stockLines) => {
      const source = `${raw.product_id || ""} ${raw.modello_display || raw.prodotto || ""}`.toLowerCase().replace(/,/g, ".");
      const exact = logicalProducts.find((product) => String(product.id) === String(raw.product_id || ""));
      if (exact) return exact.id;
      const namedSpecial = logicalProducts.find((product) => {
        const candidate = `${product.id || ""} ${product.nome || ""}`.toLowerCase();
        return (/floor/.test(source) && /floor/.test(candidate)) ||
          (/transparent/.test(source) && /transparent/.test(candidate)) ||
          (/croce|cross/.test(source) && candidate.includes(String(raw.modello_display || raw.prodotto || "").toLowerCase())) ||
          (/totem|smx[\s-]*430/.test(source) && /totem|smx[\s-]*430/.test(candidate)) ||
          (/window\s*shop/.test(source) && /window\s*shop/.test(candidate)) ||
          (/rotating/.test(source) && /rotating/.test(candidate)) ||
          (/wall\s*board/.test(source) && /wall\s*board/.test(candidate));
      });
      if (namedSpecial) return namedSpecial.id;
      if (String(raw.product_id || "").toUpperCase() === "P391_UNIFIED" || source.includes("p3.91") || source.includes("p391") || (stockLines || []).some((line) => isP391Id(line.product_id))) return "P391_UNIFIED";
      const model = (source.match(/p(?:1\.9|2\.5|3\.91|3|4)/) || [])[0] || "";
      const matched = logicalProducts.find((product) => String(product.nome || "").toLowerCase().startsWith(model));
      return (matched || logicalProducts[0] || {}).id || "";
    };
    const normalizeLedwall = (raw, index) => {
      const stockLines = Array.isArray(raw.stock_lines) ? raw.stock_lines : (Array.isArray(raw.righe_magazzino) ? raw.righe_magazzino : []);
      const productId = resolveProductId(raw, stockLines);
      const product = logicalProducts.find((item) => item.id === productId) || logicalProducts[0] || {};
      const measure = parseMeasure(raw.misura_display || raw.misura_m || raw.misura_cm || raw.misura || "");
      return {
        id: raw.id || `ledwall-${index + 1}`,
        product_id: productId,
        modello_display: raw.modello_display || raw.prodotto || product.nome || "",
        larghezza: raw.larghezza !== undefined && raw.larghezza !== "" ? raw.larghezza : (measure.width || Number(product.cabX || 50) / 100),
        altezza: raw.altezza !== undefined && raw.altezza !== "" ? raw.altezza : (measure.height || Number(product.cabY || 50) / 100),
        bifacciale: String(raw.bifacciale || "NO").toUpperCase() === "SI" ? "SI" : "NO",
        quantita_unita: Number(raw.quantita_unita || raw.quantita || raw.cabinet_necessari || raw.cabinet_da_sottrarre || raw.cabinet || 1),
        tipo_calcolo: raw.tipo_calcolo || productCalculationMode(product),
        unita_magazzino: raw.unita_magazzino || product.unita_magazzino || "CABINET",
        formato_label: raw.formato_label || productFormatLabel(product),
        catalogo_tab: raw.catalogo_tab || productCatalogTab(product),
        cabinet_necessari: Number(raw.cabinet_necessari || raw.cabinet_da_sottrarre || raw.cabinet || 0),
        stock_lines: stockLines,
        indirizzo_tipo: index === 0 ? "INDIRIZZO UNICO" : String(raw.indirizzo_tipo || "INDIRIZZO UNICO").toUpperCase(),
        installazione_regione: raw.installazione_regione || "", installazione_provincia: raw.installazione_provincia || "",
        installazione_comune: raw.installazione_comune || "", installazione_cap: raw.installazione_cap || "",
        installazione_localita: raw.installazione_localita || "", installazione_indirizzo: raw.installazione_indirizzo || "",
        installazione_civico: raw.installazione_civico || ""
      };
    };
    let storedLedwalls = [];
    try { storedLedwalls = JSON.parse(record.ledwall_configurazioni_json || "[]"); } catch (error) { storedLedwalls = []; }
    if (!Array.isArray(storedLedwalls) || !storedLedwalls.length) {
      let legacyItems = [];
      try { legacyItems = JSON.parse(record.righe_json || "[]"); } catch (error) { legacyItems = []; }
      storedLedwalls = Array.isArray(legacyItems) && legacyItems.length ? legacyItems : [{
        product_id: (inventoryRows[0] && inventoryRows[0].product_id) || "",
        modello_display: record.modelli_display || "", misura_display: record.misure_display || "",
        bifacciale: record.bifacciale || "NO", stock_lines: inventoryRows
      }];
    }
    const initialLedwalls = storedLedwalls.map(normalizeLedwall);
    const statusField = !api.isAdmin()
      ? `<input type="hidden" name="stato" value="${esc(record.stato || "Inserita")}">`
      : field("Stato", "stato", record.stato || "Inserita", { options: allowedStatuses });
    const assigneeField = api.isAdmin()
      ? !isNewForm
        ? `${field("Agente responsabile", "agente_display", record.agente || assigneeName, { readonly: true })}<input type="hidden" name="agent_username" value="${esc(assigneeUsername)}">`
        : `<label>Agente responsabile ${requiredMark(true)}<select name="agent_username" required>${assignees.map((user) => {
          const displayName = user.nome_visualizzato || user.displayName || user.username;
          const self = String(user.username) === String(session.username);
          return `<option value="${esc(user.username)}" ${String(user.username) === String(assigneeUsername) ? "selected" : ""}>${esc(displayName)}${self ? " · Il mio profilo" : ""}</option>`;
        }).join("")}</select><small>La pratica, le notifiche e il fatturato saranno associati all’agente selezionato.</small></label>`
      : `<input type="hidden" name="agent_username" value="${esc(assigneeUsername)}">`;
    const destination = String(record.destinatario_ordine || "PER CLIENTE").toUpperCase();
    const finance = practiceType === "NOLEGGIO" ? "Grenke" : practiceType === "LEASING" ? "IFIS" : "Acquisto diretto";
    const addressType = String(record.indirizzo_installazione_tipo || (practiceType === "ACQUISTO" ? "PRESSO ALTRO INDIRIZZO" : "COME INDIRIZZO CLIENTE")).toUpperCase();
    const management = record.gestione_ledwall || "";
    const req = (name) => practiceRequired(practiceType, name);
    const typeSummary = `${api.isAdmin() ? `<div class="admin-unknown-notice full"><span>🔐</span><div><strong>Deroga amministratore</strong><p>Puoi usare <b>0000</b> nei dati temporaneamente sconosciuti. La pratica verrà salvata e potrà essere completata in seguito.</p></div></div>` : ""}<div class="practice-kind-banner ${practiceType.toLowerCase()} full"><span>${practiceType === "ACQUISTO" ? "🛒" : practiceType === "NOLEGGIO" ? "🔄" : "🏦"}</span><div><small>TIPOLOGIA PRATICA</small><strong>${esc(practiceType)}</strong></div>${isNewForm ? `<button type="button" class="btn ghost" data-action="back-practice-types">Cambia tipologia</button>` : ""}</div>
      <input type="hidden" name="tipo_pratica" value="${esc(practiceType)}"><input type="hidden" name="finanziaria" value="${esc(finance)}">`;
    const purchaseDestination = practiceType !== "ACQUISTO" ? "" : `<fieldset class="practice-section full"><legend>Destinatario ordine ${requiredMark(req("destinatario_ordine"))}</legend>
      <div class="destination-grid">
        <label class="choice-card"><input type="radio" name="destinatario_ordine" value="PER ME" ${destination === "PER ME" ? "checked" : ""} ${req("destinatario_ordine") ? "required" : ""}><span><strong>Per Me</strong><small>La fattura finale sarà intestata all’agente assegnato alla pratica.</small></span></label>
        <label class="choice-card"><input type="radio" name="destinatario_ordine" value="PER CLIENTE" ${destination !== "PER ME" ? "checked" : ""}><span><strong>Per Cliente</strong><small>L’ordine e la fattura saranno intestati al cliente selezionato.</small></span></label>
      </div>
    </fieldset>`;
    const personalData = `<div class="conditional-section full" data-visible-when-destination="PER ME"><fieldset class="practice-section"><legend>Dati personali</legend><div class="form-grid">
      ${field("Intestatario ordine", "intestatario_nome", record.intestatario_nome || assigneeName, { readonly: true })}
      ${field("Email", "intestatario_email", record.intestatario_email || assignee.email || "", { readonly: true, type: "email" })}
      ${field("Telefono", "intestatario_telefono", record.intestatario_telefono || assignee.telefono || assignee.phone || "", { readonly: true })}
      <p class="field-help full">La pratica e la fattura finale saranno intestate all’agente responsabile selezionato.</p>
    </div></fieldset></div>`;
    const customerData = `<div class="conditional-section full" data-visible-when-destination="PER CLIENTE"><fieldset class="practice-section"><legend>Dati del cliente</legend><div class="form-grid">${clientField}</div></fieldset></div>`;
    const clientCompletionFields = `<div class="client-practice-completion conditional-section full" data-visible-when-destination="PER CLIENTE"><div class="client-completion-alert" id="practiceClientCompletionAlert">Se l’anagrafica selezionata è incompleta, compila qui i dati mancanti: saranno registrati automaticamente nel cliente.</div><div class="form-grid">
      <label data-client-fill-field="codice_fiscale" data-client-fill-required="${practiceType === "ACQUISTO" ? "NO" : "SI"}">Codice fiscale ${requiredMark(practiceType !== "ACQUISTO")}<input name="client_update_codice_fiscale" maxlength="16" value="${esc(storedUnknownText(selectedClient && selectedClient.codice_fiscale))}">${practiceType === "ACQUISTO" ? `<small>Facoltativo per le pratiche di acquisto.</small>` : ""}</label>
      <label data-client-fill-field="piva" data-client-fill-required="SI">Partita IVA ${requiredMark(true)}<input name="client_update_piva" inputmode="numeric" maxlength="11" value="${esc(storedUnknownText(selectedClient && selectedClient.piva))}"></label>
      <label data-client-fill-field="email" data-client-fill-required="SI">E-mail ${requiredMark(true)}<input name="client_update_email" type="email" value="${esc(storedUnknownText(selectedClient && selectedClient.email))}"></label>
      ${practiceType === "ACQUISTO" ? "" : `<label data-client-fill-field="iban" data-client-fill-required="SI">IBAN ${requiredMark(true)}<input name="client_update_iban" value="${esc(storedUnknownText(selectedClient && selectedClient.iban))}"></label>`}
    </div></div>`;
    const valueFields = `<fieldset class="practice-section full"><legend>Valori pratica</legend><div class="form-grid">
      ${field("Valore pratica (IVA esclusa)", "valore", record.valore || 0, { type: "number", min: 0, step: "0.01", required: req("valore") })}
      <label class="conditional-section" data-visible-when-commission="YES">Valore provvigione ${requiredMark(req("valore_provvigione"))}<input name="valore_provvigione" type="number" min="0" step="0.01" value="${esc(record.valore_provvigione || 0)}" ${req("valore_provvigione") ? "required" : ""}><small>Compilato automaticamente quando disponibile nel preventivo S.Q.P.</small></label>
    </div></fieldset>`;
    const standardRates = practiceType === "NOLEGGIO" ? ["24", "30", "36", "48", "60"] : ["32", "42", "48", "54", "60", "66", "72"];
    const currentRate = String(record.numero_rate || "");
    const rateOptions = currentRate && !standardRates.includes(currentRate) ? [currentRate, ...standardRates] : standardRates;
    const financeFields = practiceType === "ACQUISTO" ? "" : `<fieldset class="practice-section full"><legend>Condizioni ${practiceType === "NOLEGGIO" ? "Grenke" : "IFIS"}</legend><div class="form-grid">
      ${field("Numero di rate selezionate", "numero_rate", record.numero_rate || (practiceType === "NOLEGGIO" ? "36" : "60"), { options: rateOptions, required: req("numero_rate") })}
      ${field("Mensilità", "periodicita_pagamento", record.periodicita_pagamento || "Mensile", { options: practiceType === "NOLEGGIO" ? ["Mensile", "Trimestrale"] : ["Mensile", "Bimestrale", "Trimestrale"], required: req("periodicita_pagamento") })}
    </div></fieldset>`;
    const addressChoice = `<div class="address-choice full">
      <label class="choice-card compact" ${practiceType === "ACQUISTO" ? `data-visible-when-destination="PER CLIENTE"` : ""}><input type="radio" name="indirizzo_installazione_tipo" value="COME INDIRIZZO CLIENTE" ${addressType === "COME INDIRIZZO CLIENTE" ? "checked" : ""} ${req("indirizzo_installazione_tipo") ? "required" : ""}><span><strong>Importa dall’anagrafica cliente</strong><small>Usa direttamente la sede registrata nel cliente selezionato.</small></span></label>
      <label class="choice-card compact"><input type="radio" name="indirizzo_installazione_tipo" value="PRESSO ALTRO INDIRIZZO" ${addressType !== "COME INDIRIZZO CLIENTE" ? "checked" : ""}><span><strong>Presso altro indirizzo</strong><small>Inserisci una sede di installazione differente.</small></span></label>
    </div><div id="selectedClientAddressPreview" class="selected-client-address full is-hidden"></div>`;
    const addressFields = `<fieldset class="practice-section full"><legend>Indirizzo di installazione</legend><div class="form-grid">${addressChoice}
      <div class="form-grid full conditional-section installation-address-fields" data-visible-when-address="PRESSO ALTRO INDIRIZZO">
        <label>Regione ${requiredMark(req("installazione_regione"))}<select name="installazione_regione" ${req("installazione_regione") ? "required" : ""}><option value="${esc(record.installazione_regione || "")}">${esc(record.installazione_regione || "Seleziona regione")}</option></select></label>
        <label>Provincia ${requiredMark(req("installazione_provincia"))}<select name="installazione_provincia" ${req("installazione_provincia") ? "required" : ""}><option value="${esc(record.installazione_provincia || "")}">${esc(record.installazione_provincia || "Seleziona provincia")}</option></select></label>
        <label>Comune / Città ${requiredMark(req("installazione_comune"))}<select name="installazione_comune" ${req("installazione_comune") ? "required" : ""}><option value="${esc(record.installazione_comune || "")}">${esc(record.installazione_comune || "Seleziona comune")}</option></select></label>
        <label>CAP ${requiredMark(req("installazione_cap"))}<select name="installazione_cap" ${req("installazione_cap") ? "required" : ""}><option value="${esc(record.installazione_cap || "")}">${esc(record.installazione_cap || "Seleziona CAP")}</option></select></label>
        ${field("Località / Frazione", "installazione_localita", record.installazione_localita || "", { required: req("installazione_localita") })}
        ${field("Indirizzo", "installazione_indirizzo", record.installazione_indirizzo || "", { required: req("installazione_indirizzo") })}
        ${field("Civico", "installazione_civico", record.installazione_civico || "", { required: req("installazione_civico") })}
      </div>
      <div class="installation-sync-question full ${practiceType === "ACQUISTO" ? "" : "is-hidden"}"><strong>L’indirizzo di installazione corrisponde alla sede legale del cliente?</strong><label><input type="radio" name="sync_installation_to_client" value="SI"> Sì, completa l’anagrafica se ancora vuota</label><label><input type="radio" name="sync_installation_to_client" value="NO" checked> No</label></div>
      <div id="missingClientAddressNotice" class="client-completion-alert full is-hidden">Non esiste un indirizzo nell’anagrafica cliente. Inseriscilo adesso: verrà registrato automaticamente anche nel cliente.</div>
    </div></fieldset>`;
    const technicalManagement = `<fieldset class="practice-section full"><legend>Dettagli tecnici</legend><div class="form-grid">
      ${field("Gestione del display", "gestione_ledwall", management, { options: ["", "In locale con cavo di rete", "In locale con Wi-Fi", "Via Smartphone", "In Cloud"], required: req("gestione_ledwall") })}
      ${field("SIM per traffico rete richiesta", "sim_richiesta", record.sim_richiesta || "NO", { options: ["NO", "SI"] })}
      ${field("Predisposizione elettrica presente", "predisposizione_elettrica", record.predisposizione_elettrica || "NO", { options: ["NO", "SI"] })}
      <div class="cloud-fields form-grid full conditional-section" data-visible-when-management="IN CLOUD">
        ${field("Username Cloud", "cloud_username", record.cloud_username || "", { required: req("cloud_username") })}
        ${field("Password Cloud", "cloud_password", record.cloud_password || "", { type: "text", required: req("cloud_password") })}
        <p class="field-help full">Non hai ancora registrato un account? <a href="https://www.led-cloud.com/#/Account/Login" target="_blank" rel="noopener">Fallo adesso.</a></p>
      </div>
    </div></fieldset>`;
    const existingDocuments = !isNewForm
      ? (state.data.documents || []).filter((doc) => String(doc.practiceId || "") === String(record.id || ""))
      : [];
    const uploadFields = (PRACTICE_DOCUMENTS[practiceType] || []).map(([key, label]) => {
      const existing = existingDocuments.find((doc) => String(doc.tipo_pratica_documento || "") === key || String(doc.tipo || "").toLowerCase() === label.toLowerCase());
      const required = req(key) && !existing && String(record.stato || "Inserita") === "Inserita";
      return `<label class="practice-upload">${esc(label)} <span data-document-required-mark>${requiredMark(required)}</span>${existing ? `<small class="uploaded-file">✓ Già caricato: ${esc(existing.nome || existing.file_name)}</small>` : ""}<input type="file" name="practice_file_${esc(key)}" data-practice-document="${esc(key)}" data-document-label="${esc(label)}" data-required-if-inserted="${req(key) && !existing ? "SI" : "NO"}" ${required ? "required" : ""} accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"></label>`;
    }).join("");
    const uploadControls = uploadFields
      ? `<div class="practice-upload-grid">${uploadFields}</div>`
      : `<div class="practice-upload-help"><span>＋</span><div><strong>Aggiungi altri allegati dalla sezione Documenti</strong><small>Seleziona questa pratica nel campo di collegamento: il file apparirà automaticamente in questo elenco.</small></div></div>`;
    const uploads = `<fieldset class="practice-section full practice-documents-panel"><legend>Documentazione della pratica</legend>${practiceDocumentListMarkup(existingDocuments)}${uploadControls}</fieldset>`;
    const technicalFields = `<fieldset class="practice-configurator practice-multi-ledwall full"><legend>Prodotti della pratica</legend>
      <div class="multi-ledwall-intro"><span>🖥️</span><div><strong>Una sola pratica, più prodotti</strong><p>Aggiungi Ledwall, Croci, LED speciali o Schermi LCD. Quantità e disponibilità vengono calcolate e sommate automaticamente.</p></div></div>
      <div id="practiceLedwallList" class="practice-ledwall-list"></div>
      <button type="button" class="btn soft add-practice-ledwall" id="addPracticeLedwall"><span>＋</span> Aggiungi un altro prodotto</button>
      <div id="practiceInventorySummary" class="practice-inventory-summary"></div>
    </fieldset>`;
    const identityFields = `<fieldset class="practice-section full"><legend>Identificazione</legend><div class="form-grid">${field("Identificativo pratica", "numero", number, { required: true, readonly: true })}${statusField}${assigneeField}</div></fieldset>`;
    const tabPanel = (name, content, active) => `<section class="form-tab-panel full ${active ? "active" : ""}" data-form-panel="${name}">${content}</section>`;
    const practiceTabs = practiceType === "ACQUISTO"
      ? [["recipient", "Destinatario Ordine"], ["product", "Prodotto della pratica"], ["value", "Valore della Pratica"], ["address", "Indirizzo di Installazione"], ["technical", "Dettagli Tecnici"], ["documents", "Sezione Documenti"]]
      : [["client", "Cliente"], ["product", "Prodotto della pratica"], ["value", "Valore della Pratica"], ["finance", "Condizioni Finanziaria"], ["address", "Indirizzo di Installazione"], ["technical", "Dettagli Tecnici"], ["documents", "Sezione Documenti"]];
    const tabNavigation = `<nav class="form-tabs practice-form-tabs full" aria-label="Sezioni pratica">${practiceTabs.map(([key, label], index) => `<button type="button" class="form-tab ${index === 0 ? "active" : ""}" data-form-tab="${key}"><i></i>${label}</button>`).join("")}</nav>`;
    const tabContent = practiceType === "ACQUISTO"
      ? tabPanel("recipient", purchaseDestination + identityFields + personalData + customerData + clientCompletionFields, true) + tabPanel("product", technicalFields) + tabPanel("value", valueFields) + tabPanel("address", addressFields) + tabPanel("technical", technicalManagement + field("Note / descrizione installazione", "note", record.note || "", { type: "textarea", full: true, required: req("note") })) + tabPanel("documents", uploads)
      : tabPanel("client", identityFields + customerData + clientCompletionFields, true) + tabPanel("product", technicalFields) + tabPanel("value", valueFields) + tabPanel("finance", financeFields) + tabPanel("address", addressFields) + tabPanel("technical", technicalManagement + field("Note / descrizione installazione", "note", record.note || "", { type: "textarea", full: true, required: req("note") })) + tabPanel("documents", uploads);
    const plannerImportNotice = isLocalPlannerPractice(record)
      ? `<div class="planner-practice-notice local full"><span>✦</span><div><strong>IMPORTATA LOCALMENTE: ANAGRAFICA ASSENTE</strong><p>La pratica è visibile soltanto su questo dispositivo e non è stata inviata. Completa l'anagrafica per registrarla nel database.</p></div><button type="button" class="btn primary" data-action="complete-local-import" data-id="${esc(record.id)}">Completa anagrafica</button></div>`
      : isPlannerPracticePending(record) ? `<div class="planner-practice-notice full"><span>✦</span><div><strong>Pratica importata dal Quotation Planner</strong><p>I colori seguono lo stato operativo; il simbolo viola identifica l'origine S.Q.P.</p></div></div>` : "";
    const workOrderAction = !isNewForm && api.isAdmin() && String(record.stato || "").trim().toUpperCase() === "ACCETTATA" ? `<section class="work-order-launch full"><span>🧾</span><div><small>STRUMENTO TECNICO LOCALE</small><strong>Commessa d’ordine</strong><p>Genera il documento A4 con cliente, agente e prodotti. Nessun dato aggiuntivo viene inviato al database.</p></div><button type="button" class="btn primary" data-action="generate-work-order" data-id="${esc(record.id)}">Genera commessa</button></section>` : "";
    const fields = plannerImportNotice + typeSummary + workOrderAction + practiceStockWarningAdminControl(record) + tabNavigation + tabContent +
      (record.preventivo_id ? field("Preventivo S.Q.P.", "preventivo_id", record.preventivo_id, { readonly: true }) + field("Origine", "origine", record.origine || "S.Q.P.", { readonly: true }) : "") +
      `<input type="hidden" name="modelli_display" value="${esc(record.modelli_display || "")}"><input type="hidden" name="misure_display" value="${esc(record.misure_display || "")}"><input type="hidden" name="bifacciale" value="${esc(record.bifacciale || "NO")}"><input type="hidden" name="cabinet_da_sottrarre" value="${esc(record.cabinet_da_sottrarre || "")}"><input type="hidden" name="righe_magazzino_json" value="${esc(record.righe_magazzino_json || "[]")}"><input type="hidden" name="ledwall_configurazioni_json" value="${esc(record.ledwall_configurazioni_json || "[]")}"><input type="hidden" name="p391_unificato" value="${esc(record.p391_unificato || "NO")}"><input type="hidden" name="p391_cabinet_50100" value="${esc(record.p391_cabinet_50100 || "0")}"><input type="hidden" name="p391_cabinet_5050" value="${esc(record.p391_cabinet_5050 || "0")}">` +
      (record.righe_json ? `<input type="hidden" name="righe_json" value="${esc(record.righe_json)}">` : "");
    openModal(isNewForm ? "Nuova pratica" : `Pratica ${record.numero}`, formShell("practices", record.id, fields, isNewForm ? "Crea pratica" : "Aggiorna pratica", record.record_version), { wide: true, kicker: isNewForm ? "Nuova opportunità" : "Gestione pratica", subtitle: client ? client.ragioneSociale : "Compila le informazioni principali" });
    bindPracticeConditionalFields(practiceType);
    bindPracticeCalculator(logicalProducts, productOptions, initialLedwalls);
    void syncInventory(true);
    bindPracticeTabsAndClientCompletion(practiceType);
    const practiceForm = document.querySelector(".entity-form[data-entity='practices']");
    if (window.SeemaxClientTools && practiceForm) window.SeemaxClientTools.bindLocationFields(practiceForm, record, "installazione_").catch((error) => toast(error.message, "danger"));
  }

  function bindPracticeConditionalFields(practiceType) {
    const form = document.querySelector(".entity-form[data-entity='practices']");
    if (!form) return;
    /* Consente all'ADMIN di usare il valore letterale 0000 anche nei campi
       con validazione HTML (per esempio e-mail). La validazione completa
       resta sia qui sia sul backend, quindi gli altri valori errati non
       vengono accettati. */
    form.noValidate = true;
    const refresh = () => {
      const destination = form.querySelector("[name='destinatario_ordine']:checked")?.value || "PER CLIENTE";
      let address = form.querySelector("[name='indirizzo_installazione_tipo']:checked")?.value || form.elements.indirizzo_installazione_tipo?.value || "PRESSO ALTRO INDIRIZZO";
      if (practiceType === "ACQUISTO" && destination === "PER ME" && address === "COME INDIRIZZO CLIENTE") {
        const alternateAddress = form.querySelector("[name='indirizzo_installazione_tipo'][value='PRESSO ALTRO INDIRIZZO']");
        if (alternateAddress) alternateAddress.checked = true;
        address = "PRESSO ALTRO INDIRIZZO";
      }
      const management = String(form.elements.gestione_ledwall?.value || "").toUpperCase();
      const documentStageRequired = String(form.elements.stato?.value || "Inserita").toUpperCase() === "INSERITA";
      const selectedClient = state.data.clients.find((client) => String(client.id) === String(form.elements.clientId?.value || ""));
      const clientHasAddress = !!(selectedClient && [selectedClient.regione, selectedClient.provincia, hasStoredText(selectedClient.comune) ? selectedClient.comune : selectedClient.citta, selectedClient.cap, selectedClient.indirizzo, selectedClient.civico].every(hasStoredText));
      const needsClientAddress = address === "COME INDIRIZZO CLIENTE" && !clientHasAddress;
      form.querySelectorAll("[data-visible-when-destination]").forEach((node) => {
        const hidden = practiceType === "ACQUISTO" && node.dataset.visibleWhenDestination !== destination;
        node.classList.toggle("is-hidden", hidden);
        node.querySelectorAll("input,select,textarea").forEach((input) => {
          if (hidden) {
            if (input.dataset.wasRequired === undefined) input.dataset.wasRequired = input.required ? "1" : "0";
            input.required = false;
          } else if (input.dataset.wasRequired === "1") input.required = true;
        });
      });
      form.querySelectorAll("[data-visible-when-address]").forEach((node) => {
        const hidden = node.dataset.visibleWhenAddress !== address && !(node.classList.contains("installation-address-fields") && needsClientAddress);
        node.classList.toggle("is-hidden", hidden);
        node.querySelectorAll("input,select,textarea").forEach((input) => {
          if (hidden) { if (input.dataset.wasRequired === undefined) input.dataset.wasRequired = input.required ? "1" : "0"; input.required = false; }
          else if (input.dataset.wasRequired === "1") input.required = true;
        });
      });
      const addressNotice = form.querySelector("#missingClientAddressNotice");
      if (addressNotice) addressNotice.classList.toggle("is-hidden", !needsClientAddress);
      const addressPreview = form.querySelector("#selectedClientAddressPreview");
      if (addressPreview) {
        const parts = selectedClient ? [selectedClient.indirizzo, selectedClient.civico, selectedClient.cap, hasStoredText(selectedClient.localita) ? selectedClient.localita : (hasStoredText(selectedClient.comune) ? selectedClient.comune : selectedClient.citta), selectedClient.provincia, selectedClient.regione].map(storedUnknownText).filter(hasStoredText) : [];
        addressPreview.innerHTML = clientHasAddress && address === "COME INDIRIZZO CLIENTE" ? `<span>📍</span><div><strong>Indirizzo importato dall’anagrafica</strong><p>${parts.map(esc).join(", ")}</p></div>` : "";
        addressPreview.classList.toggle("is-hidden", !(clientHasAddress && address === "COME INDIRIZZO CLIENTE"));
      }
      const syncQuestion = form.querySelector(".installation-sync-question");
      if (syncQuestion && practiceType === "ACQUISTO") syncQuestion.classList.toggle("is-hidden", !selectedClient || clientHasAddress || destination !== "PER CLIENTE");
      if (needsClientAddress) {
        const syncYes = form.querySelector("[name='sync_installation_to_client'][value='SI']");
        if (syncYes) syncYes.checked = true;
      }
      form.querySelectorAll("[data-visible-when-management]").forEach((node) => {
        const hidden = node.dataset.visibleWhenManagement !== management;
        node.classList.toggle("is-hidden", hidden);
        node.querySelectorAll("input,select,textarea").forEach((input) => {
          if (hidden) { if (input.dataset.wasRequired === undefined) input.dataset.wasRequired = input.required ? "1" : "0"; input.required = false; }
          else if (input.dataset.wasRequired === "1") input.required = true;
        });
      });
      form.querySelectorAll("[data-visible-when-commission]").forEach((node) => {
        const hidden = practiceType === "ACQUISTO" && destination === "PER ME";
        node.classList.toggle("is-hidden", hidden);
        node.querySelectorAll("input,select,textarea").forEach((input) => {
          if (hidden) {
            if (input.dataset.wasRequired === undefined) input.dataset.wasRequired = input.required ? "1" : "0";
            input.required = false;
            if (input.name === "valore_provvigione") input.value = "0";
          } else if (input.dataset.wasRequired === "1") input.required = true;
        });
      });
      form.querySelectorAll("[data-practice-document]").forEach((input) => {
        const required = documentStageRequired && input.dataset.requiredIfInserted === "SI";
        input.required = required;
        const marker = input.closest("label") && input.closest("label").querySelector("[data-document-required-mark]");
        if (marker) marker.innerHTML = requiredMark(required);
      });
      const clientSelect = form.elements.clientId;
      if (clientSelect && practiceType === "ACQUISTO") {
        const personal = destination === "PER ME";
        if (personal) { if (clientSelect.dataset.wasRequired === undefined) clientSelect.dataset.wasRequired = clientSelect.required ? "1" : "0"; clientSelect.required = false; }
        else if (clientSelect.dataset.wasRequired === "1") clientSelect.required = true;
      }
      const selectedAssignee = (state.data.users || []).find((user) => String(user.username || "") === String(form.elements.agent_username?.value || "")) || api.getSession() || {};
      if (!form.dataset.id && form.elements.agent_username) {
        form.elements.numero.value = nextPracticeIdentifierPreview(selectedAssignee);
        if (form.elements.intestatario_nome) form.elements.intestatario_nome.value = selectedAssignee.nome_visualizzato || selectedAssignee.displayName || selectedAssignee.username || "";
        if (form.elements.intestatario_email) form.elements.intestatario_email.value = selectedAssignee.email || "";
        if (form.elements.intestatario_telefono) form.elements.intestatario_telefono.value = selectedAssignee.telefono || selectedAssignee.phone || "";
      }
    };
    form.addEventListener("change", (event) => {
      if (["destinatario_ordine", "indirizzo_installazione_tipo", "gestione_ledwall", "clientId", "agent_username", "stato"].includes(event.target.name)) refresh();
    });
    refresh();
  }

  function bindPracticeTabsAndClientCompletion(practiceType) {
    const form = document.querySelector(".entity-form[data-entity='practices']");
    if (!form) return;
    const tabs = Array.from(form.querySelectorAll("[data-form-tab]"));
    const panels = Array.from(form.querySelectorAll("[data-form-panel]"));
    const activate = (name) => {
      tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.formTab === name));
      panels.forEach((panel) => panel.classList.toggle("active", panel.dataset.formPanel === name));
    };
    tabs.forEach((tab) => tab.addEventListener("click", () => activate(tab.dataset.formTab)));

    const completionRows = Array.from(form.querySelectorAll("[data-client-fill-field]"));
    function updateClientCompletion() {
      const client = state.data.clients.find((item) => String(item.id) === String(form.elements.clientId?.value || ""));
      completionRows.forEach((row) => {
        const key = row.dataset.clientFillField;
        const input = row.querySelector("input");
        const existing = client ? String(storedUnknownText(client[key])).trim() : "";
        if (existing) input.value = existing;
        const missing = !!client && !existing;
        row.classList.toggle("is-hidden", !missing);
        input.disabled = !missing;
        input.required = missing && String(row.dataset.clientFillRequired || "SI").toUpperCase() === "SI";
      });
      const alert = form.querySelector("#practiceClientCompletionAlert");
      if (alert) alert.classList.toggle("is-hidden", !client || !completionRows.some((row) => !row.classList.contains("is-hidden")));
      updateTabs();
    }
    function updateTabs() {
      tabs.forEach((tab) => {
        const panel = panels.find((item) => item.dataset.formPanel === tab.dataset.formTab);
        if (!panel) return;
        const required = Array.from(panel.querySelectorAll("[required]")).filter((input) => !input.closest(".is-hidden"));
        const complete = required.every((input) => String(input.value || "").trim());
        tab.classList.toggle("complete", complete);
        tab.classList.toggle("incomplete", !complete);
      });
    }
    form.elements.clientId?.addEventListener("change", updateClientCompletion);
    form.addEventListener("input", updateTabs);
    form.addEventListener("change", () => setTimeout(updateTabs, 0));
    updateClientCompletion();
  }

  function bindPracticeCalculator(products, inventoryProducts, initialLedwalls) {
    const form = document.querySelector(".entity-form[data-entity='practices']");
    const list = document.getElementById("practiceLedwallList");
    const addButton = document.getElementById("addPracticeLedwall");
    const summary = document.getElementById("practiceInventorySummary");
    if (!form || !list || !addButton) return;
    form.noValidate = true;
    const committedPractice = (state.data.practices || []).find(row => String(row.id) === String(form.dataset.id || ""));
    const committed = committedPractice && String(committedPractice.magazzino_applicato || "NO").toUpperCase() === "SI";
    const committedConfigurations = committed ? recordArray(committedPractice.ledwall_configurazioni_json) : [];
    const committedLines = committed ? recordArray(committedPractice.righe_magazzino_json) : [];
    let configurations = (initialLedwalls || []).map((item, index) => ({ ...item, id: item.id || `product-${index + 1}` }));
    if (!configurations.length) configurations = [{ id: "product-1", product_id: (products[0] || {}).id || "", quantita_unita: 1, bifacciale: "NO", indirizzo_tipo: "INDIRIZZO UNICO" }];

    const productOptions = (selected) => CATALOG_TABS.map((tab) => {
      const grouped = products.filter((product) => productCatalogTab(product) === tab.id);
      return grouped.length ? `<optgroup label="${esc(tab.label)}">${grouped.map((product) => `<option value="${esc(product.id)}" ${String(product.id) === String(selected) ? "selected" : ""}>${esc(productOptionLabel(product))}</option>`).join("")}</optgroup>` : "";
    }).join("");
    const locationFields = (item, index) => `<div class="ledwall-alternate-address ${String(item.indirizzo_tipo || "") === "PRESSO ALTRO INDIRIZZO" ? "" : "is-hidden"}" data-ledwall-address-fields>
      <div class="form-grid">
        <label>Regione ${requiredMark(true)}<select name="ledwall_${index}_regione"><option value="${esc(item.installazione_regione || "")}">${esc(item.installazione_regione || "Seleziona regione")}</option></select></label>
        <label>Provincia ${requiredMark(true)}<select name="ledwall_${index}_provincia"><option value="${esc(item.installazione_provincia || "")}">${esc(item.installazione_provincia || "Seleziona provincia")}</option></select></label>
        <label>Comune / Città ${requiredMark(true)}<select name="ledwall_${index}_comune"><option value="${esc(item.installazione_comune || "")}">${esc(item.installazione_comune || "Seleziona comune")}</option></select></label>
        <label>CAP ${requiredMark(true)}<select name="ledwall_${index}_cap"><option value="${esc(item.installazione_cap || "")}">${esc(item.installazione_cap || "Seleziona CAP")}</option></select></label>
        <label>Località / Frazione<input name="ledwall_${index}_localita" value="${esc(item.installazione_localita || "")}"></label>
        <label>Indirizzo ${requiredMark(true)}<input name="ledwall_${index}_indirizzo" value="${esc(item.installazione_indirizzo || "")}"></label>
        <label>Civico ${requiredMark(true)}<input name="ledwall_${index}_civico" value="${esc(item.installazione_civico || "")}"></label>
      </div>
    </div>`;

    function render() {
      list.innerHTML = configurations.map((item, index) => {
        const product = products.find((candidate) => candidate.id === item.product_id) || products[0] || {};
        const stepX = Number(product.cabX || 50) / 100;
        const stepY = Number(product.cabY || 50) / 100;
        const unitMode = productCalculationMode(product) === "UNITA";
        const initialQuantity = Number(item.quantita_unita || item.cabinet_necessari || 1);
        const otherAddress = String(item.indirizzo_tipo || "INDIRIZZO UNICO") === "PRESSO ALTRO INDIRIZZO";
        return `<article class="practice-ledwall-card" data-ledwall-index="${index}">
          <header><div><span>PRODOTTO ${index + 1}</span><strong>${esc(item.modello_display || product.nome || "Configurazione prodotto")}</strong></div>${index ? `<button type="button" class="remove-ledwall" data-remove-ledwall="${index}" aria-label="Rimuovi prodotto">×</button>` : `<span class="primary-ledwall-pill">PRINCIPALE</span>`}</header>
          <div class="form-grid ledwall-product-grid">
            <label class="full">Prodotto di riferimento ${requiredMark(true)}<select name="ledwall_${index}_product_id" data-ledwall-product required>${productOptions(item.product_id || product.id)}</select></label>
            <div class="form-grid full product-dimension-fields ${unitMode ? "is-hidden" : ""}" data-product-dimensions>
              <label>Larghezza display (m) ${requiredMark(true)}<input name="ledwall_${index}_larghezza" data-ledwall-width type="number" min="${stepX}" step="${stepX}" value="${esc(item.larghezza || stepX)}" ${unitMode ? "" : "required"}></label>
              <label>Altezza display (m) ${requiredMark(true)}<input name="ledwall_${index}_altezza" data-ledwall-height type="number" min="${stepY}" step="${stepY}" value="${esc(item.altezza || stepY)}" ${unitMode ? "" : "required"}></label>
              <label>Bifacciale ${requiredMark(true)}<select name="ledwall_${index}_bifacciale" data-ledwall-bifacial ${unitMode ? "" : "required"}><option value="NO" ${item.bifacciale !== "SI" ? "selected" : ""}>NO</option><option value="SI" ${item.bifacciale === "SI" ? "selected" : ""}>SI</option></select></label>
            </div>
            <div class="form-grid full product-quantity-fields ${unitMode ? "" : "is-hidden"}" data-product-quantity-fields>
              <label>Quantità articoli ${requiredMark(true)}<input name="ledwall_${index}_quantita" data-product-quantity type="number" min="1" step="1" value="${initialQuantity}" ${unitMode ? "required" : ""}></label>
              <div class="unit-product-format"><small>FORMATO / MODELLO</small><strong data-product-format>${esc(productFormatLabel(product))}</strong><span>La quantità viene registrata in pezzi.</span></div>
            </div>
            <label><span data-product-count-label>${unitMode ? "Pezzi necessari" : "Cabinet necessari"}</span><input name="ledwall_${index}_cabinet" data-ledwall-cabinets value="${Number(item.cabinet_necessari || 0)}" readonly><small class="cabinet-availability" data-ledwall-availability></small></label>
            <div class="measure-validation full" data-ledwall-validation></div>
          </div>
          <div class="ledwall-address-choice">
            <div><small>SEDE DI INSTALLAZIONE</small><strong>${index === 0 ? "Indirizzo principale della pratica" : "Dove verrà installato questo prodotto?"}</strong></div>
            ${index === 0 ? `<input type="hidden" name="ledwall_${index}_indirizzo_tipo" value="INDIRIZZO UNICO"><span class="unique-address-pill">📍 INDIRIZZO UNICO</span>` : `<select name="ledwall_${index}_indirizzo_tipo" data-ledwall-address-type><option value="INDIRIZZO UNICO" ${!otherAddress ? "selected" : ""}>INDIRIZZO UNICO</option><option value="PRESSO ALTRO INDIRIZZO" ${otherAddress ? "selected" : ""}>PRESSO ALTRO INDIRIZZ.</option></select>`}
          </div>
          ${index ? locationFields(item, index) : ""}
        </article>`;
      }).join("");
      configurations.forEach((item, index) => {
        if (!index) return;
        const prefix = `ledwall_${index}_`;
        const locationRecord = {};
        ["regione", "provincia", "comune", "cap"].forEach((key) => { locationRecord[prefix + key] = item["installazione_" + key] || ""; });
        if (window.SeemaxClientTools) window.SeemaxClientTools.bindLocationFields(form, locationRecord, prefix).catch((error) => toast(error.message, "danger"));
      });
      updateAddressRequirements();
      calculateAll();
    }

    function updateAddressRequirements() {
      list.querySelectorAll("[data-ledwall-index]").forEach((card) => {
        const addressType = card.querySelector("[data-ledwall-address-type]");
        const fields = card.querySelector("[data-ledwall-address-fields]");
        if (!fields) return;
        const alternate = addressType && addressType.value === "PRESSO ALTRO INDIRIZZO";
        fields.classList.toggle("is-hidden", !alternate);
        fields.querySelectorAll("select,input").forEach((input) => { input.required = alternate && !input.name.endsWith("_localita"); });
      });
    }

    function calculateCard(card, index) {
      const productInput = card.querySelector("[data-ledwall-product]");
      const widthInput = card.querySelector("[data-ledwall-width]");
      const heightInput = card.querySelector("[data-ledwall-height]");
      const bifacialInput = card.querySelector("[data-ledwall-bifacial]");
      const quantityInput = card.querySelector("[data-product-quantity]");
      const cabinetInput = card.querySelector("[data-ledwall-cabinets]");
      const validation = card.querySelector("[data-ledwall-validation]");
      const product = products.find((item) => item.id === productInput.value) || products[0] || {};
      const calculationMode = productCalculationMode(product);
      const unitMode = calculationMode === "UNITA";
      const cardTitle = card.querySelector("header>div>strong");
      if (cardTitle) cardTitle.textContent = String(product.nome || "Configurazione prodotto");
      const stepX = Number(product.cabX || 50) / 100;
      const stepY = Number(product.cabY || 50) / 100;
      widthInput.step = String(stepX); widthInput.min = String(stepX);
      heightInput.step = String(stepY); heightInput.min = String(stepY);
      card.querySelector("[data-product-dimensions]")?.classList.toggle("is-hidden", unitMode);
      card.querySelector("[data-product-quantity-fields]")?.classList.toggle("is-hidden", !unitMode);
      widthInput.required = !unitMode; heightInput.required = !unitMode; bifacialInput.required = !unitMode; quantityInput.required = unitMode;
      if (unitMode) bifacialInput.value = "NO";
      const countLabel = card.querySelector("[data-product-count-label]");
      if (countLabel) countLabel.textContent = unitMode ? "Pezzi necessari" : "Cabinet necessari";
      const formatNode = card.querySelector("[data-product-format]");
      if (formatNode) formatNode.textContent = productFormatLabel(product);
      const addressType = card.querySelector(`[name="ledwall_${index}_indirizzo_tipo"]`)?.value || "INDIRIZZO UNICO";
      const addressValue = (key) => card.querySelector(`[name="ledwall_${index}_${key}"]`)?.value || "";
      const base = {
        ...(configurations[index] || {}), id: configurations[index]?.id || `product-${index + 1}`,
        product_id: product.id, modello_display: String(product.nome || ""),
        larghezza: widthInput.value, altezza: heightInput.value, bifacciale: unitMode ? "NO" : bifacialInput.value,
        quantita_unita: unitMode ? quantityInput.value : "", tipo_calcolo: calculationMode,
        unita_magazzino: String(product.unita_magazzino || (unitMode ? "PEZZI" : "CABINET")).toUpperCase(),
        formato_label: productFormatLabel(product), catalogo_tab: productCatalogTab(product),
        indirizzo_tipo: index === 0 ? "INDIRIZZO UNICO" : addressType,
        installazione_regione: addressValue("regione"), installazione_provincia: addressValue("provincia"),
        installazione_comune: addressValue("comune"), installazione_cap: addressValue("cap"),
        installazione_localita: addressValue("localita"), installazione_indirizzo: addressValue("indirizzo"), installazione_civico: addressValue("civico")
      };
      if (unitMode) {
        if (isAdminUnknown(quantityInput.value)) {
          cabinetInput.value = "0000";
          validation.innerHTML = `<strong>Dato non disponibile:</strong> completa la quantità prima di impegnare il magazzino.`;
          return { ...base, cabinet_necessari: "0000", stock_lines: [], unknown: true };
        }
        const quantity = Number(quantityInput.value || 0);
        const validQuantity = Number.isInteger(quantity) && quantity > 0;
        cabinetInput.value = validQuantity ? quantity : 0;
        validation.innerHTML = validQuantity ? `${quantity} ${productInventoryUnit(product, quantity)} · ${esc(productFormatLabel(product))}.` : `<strong>Quantità non valida:</strong> inserisci un numero intero maggiore di zero.`;
        return { ...base, larghezza: stepX, altezza: stepY, bifacciale: "NO", quantita_unita: quantity, cabinet_necessari: validQuantity ? quantity : 0, stock_lines: validQuantity ? [{ product_id: product.id, quantita: quantity, descrizione: product.nome }] : [], unknown: false, invalid: !validQuantity };
      }
      if (isAdminUnknown(widthInput.value) || isAdminUnknown(heightInput.value)) {
        cabinetInput.value = "0000";
        validation.innerHTML = `<strong>Dato non disponibile:</strong> completa la misura prima di impegnare il magazzino.`;
        return { ...base, cabinet_necessari: "0000", stock_lines: [], unknown: true };
      }
      const width = Number(widthInput.value || 0);
      const height = Number(heightInput.value || 0);
      const faces = bifacialInput.value === "SI" ? 2 : 1;
      const x = Math.max(1, Math.ceil((width - 1e-8) / stepX));
      const y = Math.max(1, Math.ceil((height - 1e-8) / stepY));
      const exactX = Math.abs(width / stepX - Math.round(width / stepX)) < 0.001;
      const exactY = Math.abs(height / stepY - Math.round(height / stepY)) < 0.001;
      const exactRequired = calculationMode === "MODULARE_ESATTO";
      const exactValid = exactX && exactY;
      let rows = [];
      let count = x * y * faces;
      if (product.id === "P391_UNIFIED") {
        const cellsWide = Math.max(1, Math.ceil((width - 1e-8) / 0.5));
        const cellsHigh = Math.max(1, Math.ceil((height - 1e-8) / 0.5));
        const rectangularCount = cellsWide * Math.floor(cellsHigh / 2) * faces;
        const squareCount = cellsWide * (cellsHigh % 2) * faces;
        const rectangular = inventoryProducts.find((item) => String(item.id).toLowerCase() === "p391-50100") || {};
        const square = inventoryProducts.find((item) => String(item.id).toLowerCase() === "p391-5050") || {};
        if (rectangularCount) rows.push({ product_id: rectangular.id || "p391-50100", quantita: rectangularCount, descrizione: "P3.91 · cabinet 50×100 cm" });
        if (squareCount) rows.push({ product_id: square.id || "p391-5050", quantita: squareCount, descrizione: "P3.91 · cabinet 50×50 cm" });
        count = rectangularCount + squareCount;
        const realizedWidth = cellsWide * 0.5; const realizedHeight = cellsHigh * 0.5;
        validation.innerHTML = (!exactX || !exactY) ? `<strong>Misura adattata:</strong> configurazione reale ${realizedWidth.toFixed(2)}×${realizedHeight.toFixed(2)} m. Composizione: ${rectangularCount} cabinet 50×100 e ${squareCount} cabinet 50×50${faces === 2 ? " (bifacciale)" : ""}.` : `P3.91 unificato: ${rectangularCount} cabinet 50×100 e ${squareCount} cabinet 50×50${faces === 2 ? " (bifacciale)" : ""}.`;
      } else {
        rows = [{ product_id: product.id, quantita: count, descrizione: product.nome }];
        if (exactRequired && !exactValid) validation.innerHTML = `<strong>Misura da allineare:</strong> usa multipli esatti di ${stepX.toFixed(2)}×${stepY.toFixed(2)} m. Al rilascio del campo la misura verrà portata al modulo successivo.`;
        else validation.innerHTML = (!exactValid) ? `<strong>Misura adattata:</strong> configurazione reale ${(x * stepX).toFixed(2)}×${(y * stepY).toFixed(2)} m (${count} cabinet${faces === 2 ? ", bifacciale" : ""}).` : `Misura realizzabile esattamente con ${count} cabinet.`;
      }
      cabinetInput.value = count;
      return { ...base, larghezza: width, altezza: height, cabinet_necessari: count, stock_lines: rows, unknown: false, invalid: exactRequired && !exactValid };
    }

    function calculateAll() {
      inventoryProducts = state.data.products || [];
      const cards = Array.from(list.querySelectorAll("[data-ledwall-index]"));
      configurations = cards.map((card, index) => calculateCard(card, index));
      const flexible = [], positions = [];
      configurations.forEach((item, index) => {
        if (item.product_id !== "P391_UNIFIED" || item.unknown) return;
        const old = committedConfigurations[index];
        if (old && old.product_id === "P391_UNIFIED" && Number(old.larghezza) === Number(item.larghezza) && Number(old.altezza) === Number(item.altezza) && String(old.bifacciale || "NO") === String(item.bifacciale || "NO")) {
          item.stock_lines = old.stock_lines || []; item.cabinet_necessari = item.stock_lines.reduce((sum, line) => sum + Number(line.quantita || 0), 0);
          cards[index].querySelector("[data-ledwall-cabinets]").value = item.cabinet_necessari;
          cards[index].querySelector("[data-ledwall-validation]").textContent = "Composizione già impegnata nel magazzino: " + item.stock_lines.map(line => line.descrizione + ": " + line.quantita).join(" · "); return;
        }
        positions.push(index);
        flexible.push({cols:Math.max(1, Math.ceil((Number(item.larghezza)-1e-8)/0.5)),rows:Math.max(1, Math.ceil((Number(item.altezza)-1e-8)/0.5)),faces:item.bifacciale === "SI" ? 2 : 1});
      });
      if (flexible.length && window.SeemaxP391) {
        const stock = id => Number((inventoryProducts.find(row => row.id === id) || {}).giacenza_attuale || 0);
        const allocation = window.SeemaxP391.allocate(flexible, {rect:stock("p391-50100"),square:stock("p391-5050")});
        allocation.plans.forEach((plan, offset) => {
          const index = positions[offset], item = configurations[index];
          item.stock_lines = [{product_id:"p391-50100",quantita:plan.rect,descrizione:"P3.91 · cabinet 50×100 cm"},{product_id:"p391-5050",quantita:plan.square,descrizione:"P3.91 · cabinet 50×50 cm"}].filter(line => line.quantita > 0);
          item.cabinet_necessari = plan.rect + plan.square;
          cards[index].querySelector("[data-ledwall-cabinets]").value = item.cabinet_necessari;
          cards[index].querySelector("[data-ledwall-validation]").textContent = `P3.91: ${plan.rect} cabinet 50×100 e ${plan.square} cabinet 50×50. ${allocation.feasible ? "Composizione disponibile, con rotazione se necessaria." : "Disponibilità da integrare."}`;
        });
      }
      const grouped = {};
      configurations.forEach((configuration) => (configuration.stock_lines || []).forEach((line) => {
        const id = String(line.product_id || "");
        if (!id) return;
        if (!grouped[id]) grouped[id] = { product_id: id, quantita: 0, descrizione: line.descrizione || id };
        grouped[id].quantita += Number(line.quantita || 0);
      }));
      const inventoryRows = Object.values(grouped);
      const shortages = inventoryRows.map((line) => {
        const product = inventoryProducts.find((item) => String(item.id).toLowerCase() === String(line.product_id).toLowerCase());
        const available = Number(product && product.giacenza_attuale || 0) + committedLines.filter(row => String(row.product_id) === String(line.product_id)).reduce((sum, row) => sum + Number(row.quantita || 0), 0);
        return { ...line, available, missing: Math.max(0, Number(line.quantita || 0) - available) };
      });
      cards.forEach((card, index) => {
        const availability = card.querySelector("[data-ledwall-availability]");
        const cardRows = configurations[index].stock_lines || [];
        const configuredProduct = products.find((product) => String(product.id) === String(configurations[index].product_id)) || {};
        const unit = productInventoryUnit(configuredProduct, 2);
        const relevant = cardRows.map((row) => shortages.find((entry) => String(entry.product_id).toLowerCase() === String(row.product_id).toLowerCase())).filter(Boolean);
        const insufficient = relevant.some((row) => row.missing > 0);
        card.classList.toggle("stock-insufficient", insufficient);
        availability.className = `cabinet-availability ${insufficient ? "insufficient" : "available"}`;
        availability.textContent = configurations[index].unknown ? "Quantità da definire" : relevant.map((row) => `${row.descrizione}: ${row.available} ${unit} disponibili · ${row.quantita} richiesti`).join(" · ");
        if (insufficient) card.querySelector("[data-ledwall-validation]").innerHTML += `<div class="ledwall-shortage-warning">⚠ Giacenza insufficiente. La pratica può comunque essere salvata.</div>`;
      });
      const hasShortage = shortages.some((row) => row.missing > 0);
      summary.className = `practice-inventory-summary ${hasShortage ? "insufficient" : "available"}`;
      summary.innerHTML = inventoryRows.length ? `<div><span>${hasShortage ? "⚠" : "✓"}</span><div><strong>${hasShortage ? "Giacenza insufficiente, salvataggio consentito" : "Composizione disponibile"}</strong><p>${shortages.map((row) => `${esc(row.descrizione)}: ${row.quantita} richiesti / ${row.available} disponibili${row.missing ? ` · mancanti ${row.missing}` : ""}`).join(" · ")}</p></div></div><small>${configurations.length} ${configurations.length === 1 ? "prodotto" : "prodotti"} · ${configurations.reduce((sum, item) => sum + Number(item.cabinet_necessari || 0), 0)} unità di magazzino</small>` : `<div><span>⚠</span><div><strong>Composizione da completare</strong><p>Definisci misure o quantità dei prodotti prima dell’impegno di magazzino.</p></div></div>`;
      form.elements.modelli_display.value = configurations.map((item) => item.modello_display).filter(Boolean).join(" | ");
      form.elements.misure_display.value = configurations.map((item, index) => productCalculationMode(item) === "UNITA" ? `Prodotto ${index + 1}: ${item.formato_label} · ${item.quantita_unita} pezzi` : `Prodotto ${index + 1}: ${item.larghezza}x${item.altezza} m`).join(" | ");
      form.elements.bifacciale.value = configurations.some((item) => item.bifacciale === "SI") ? "SI" : "NO";
      form.elements.cabinet_da_sottrarre.value = configurations.some((item) => item.unknown) && !inventoryRows.length ? "0000" : inventoryRows.map((line) => `${line.descrizione}: ${line.quantita}`).join(" | ");
      form.elements.righe_magazzino_json.value = JSON.stringify(inventoryRows);
      form.elements.ledwall_configurazioni_json.value = JSON.stringify(configurations.map(({ unknown, invalid, ...item }) => item));
      const rectangular = grouped["p391-50100"] || grouped["P391-50100"];
      const square = grouped["p391-5050"] || grouped["P391-5050"];
      form.elements.p391_unificato.value = rectangular || square ? "SI" : "NO";
      form.elements.p391_cabinet_50100.value = String(rectangular ? rectangular.quantita : 0);
      form.elements.p391_cabinet_5050.value = String(square ? square.quantita : 0);
    }

    list.addEventListener("input", (event) => {
      if (event.target.matches("[data-ledwall-width],[data-ledwall-height],[data-product-quantity]")) calculateAll();
    });
    list.addEventListener("change", (event) => {
      if (event.target.matches("[data-ledwall-address-type]")) updateAddressRequirements();
      const card = event.target.closest("[data-ledwall-index]");
      if (card && event.target.matches("[data-ledwall-product]")) {
        const product = products.find((item) => item.id === event.target.value) || products[0] || {};
        const stepX = Number(product.cabX || 50) / 100;
        const stepY = Number(product.cabY || 50) / 100;
        card.querySelector("[data-ledwall-width]").value = stepX;
        card.querySelector("[data-ledwall-height]").value = stepY;
        card.querySelector("[data-ledwall-bifacial]").value = "NO";
        card.querySelector("[data-product-quantity]").value = 1;
      }
      if (card && event.target.matches("[data-ledwall-width],[data-ledwall-height]")) {
        const selected = products.find((item) => item.id === card.querySelector("[data-ledwall-product]").value) || {};
        if (productCalculationMode(selected) === "MODULARE_ESATTO" && !isAdminUnknown(event.target.value)) {
          const step = event.target.matches("[data-ledwall-width]") ? Number(selected.cabX || 50) / 100 : Number(selected.cabY || 50) / 100;
          const snapped = snapUpToStep(event.target.value, step);
          event.target.value = Number(snapped.toFixed(4));
        }
      }
      calculateAll();
    });
    list.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-remove-ledwall]");
      if (!remove) return;
      configurations.splice(Number(remove.dataset.removeLedwall), 1);
      render();
    });
    addButton.addEventListener("click", () => {
      const product = products[0] || {};
      configurations.push({ id: `product-${Date.now()}`, product_id: product.id || "", modello_display: product.nome || "", larghezza: Number(product.cabX || 50) / 100, altezza: Number(product.cabY || 50) / 100, quantita_unita: 1, bifacciale: "NO", indirizzo_tipo: "INDIRIZZO UNICO" });
      render();
      list.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    form.refreshInventory = calculateAll;
    render();
  }

  function updateNotificationBell() {
    const unread = ((state.data && state.data.notifications) || []).filter((item) => String(item.letta || "NO").toUpperCase() !== "SI").length;
    const dot = $("notificationDot");
    if (dot) { dot.classList.toggle("visible", unread > 0); dot.textContent = unread > 9 ? "9+" : (unread || ""); }
  }

  async function openNotifications() {
    const notes = (state.data.notifications || []).slice(0, 30);
    const body = `<div class="notification-list">${notes.length ? notes.map((note) => `<article class="notification-item ${String(note.letta || "NO").toUpperCase() === "SI" ? "" : "unread"}"><span>${badge(note.nuovo_stato)}</span><div><strong>${esc(note.titolo)}</strong><p>${esc(note.messaggio)}</p><small>${dateIt(note.data)}</small></div></article>`).join("") : `<div class="empty-state"><span>♢</span><h3>Nessuna notifica</h3><p>Le variazioni delle tue pratiche appariranno qui.</p></div>`}</div>`;
    openModal("Notifiche", body, { kicker: "Aggiornamenti pratiche" });
    if (notes.some((note) => String(note.letta || "NO").toUpperCase() !== "SI")) {
      try { state.data.notifications = await api.markNotificationsRead(); updateNotificationBell(); } catch (error) { toast(error.message, "danger"); }
    }
  }

  function plannerClientSeed(payload) {
    const fiscal = String(payload.cliente_piva_cf || "").replace(/\s+/g, "").toUpperCase();
    const digitsOnly = fiscal.replace(/\D/g, "");
    return {
      ragioneSociale: payload.cliente_azienda || payload.cliente_referente || "",
      referente: payload.cliente_referente || "",
      piva: digitsOnly.length === 11 ? digitsOnly : "",
      codice_fiscale: fiscal.length === 16 ? fiscal : "",
      email: payload.cliente_email || "",
      telefono: payload.cliente_telefono || "",
      telefono_numero: payload.cliente_telefono || "",
      comune: payload.cliente_localita || "",
      citta: payload.cliente_localita || ""
    };
  }

  function rejectPendingPlannerImport(message) {
    const pending = pendingPlannerImport;
    pendingPlannerImport = null;
    if (pending && typeof pending.reject === "function") pending.reject(new Error(message || "Inserimento pratica annullato."));
  }

  async function completePlannerImportWithClient(client) {
    const pending = pendingPlannerImport;
    if (!pending || !client || !client.id) return null;
    pending.stage = "sending";
    const response = await api.createPracticeFromQuote({ ...pending.payload, cliente_id_gestionale: client.id });
    if (pending.localPracticeId) removeLocalPlannerPractice(pending.localPracticeId);
    if (response && response.practice) replaceLocalEntity("practices", response.practice);
    pendingPlannerImport = null;
    if (typeof pending.resolve === "function") pending.resolve(response);
    requestRouteRender();
    return response;
  }

  function createLocalPlannerImport() {
    const pending = pendingPlannerImport;
    if (!pending) return;
    const localPractice = buildLocalPlannerPractice(pending.payload);
    saveLocalPlannerPractice(localPractice);
    pendingPlannerImport = null;
    closeModal();
    requestRouteRender();
    pending.resolve({ ok: true, local_only: true, practice: localPractice });
    toast("La tua pratica è stata salvata ma non è possibile inviarla in quanto l'anagrafica principale non è completa.", "warning");
  }

  async function continuePlannerImportWithAnagraphic() {
    const pending = pendingPlannerImport;
    if (!pending) return;
    pending.stage = "client";
    const existingId = String(pending.payload.cliente_id_gestionale || "");
    const existing = (state.data.clients || []).find((client) => String(client.id) === existingId);
    if (existing) {
      const session = api.getSession() || {};
      const owner = String(existing.creato_da_username || existing.agent_username || "");
      const canEdit = api.isAdmin() || String(existing.puo_modificare || "NO").toUpperCase() === "SI" || owner === String(session.username || "");
      if (!canEdit) {
        try { await completePlannerImportWithClient(existing); }
        catch (error) { rejectPendingPlannerImport(error.message); toast(error.message, "danger"); }
        return;
      }
    }
    await openClient(existing && existing.id, plannerClientSeed(pending.payload), { plannerImport: true });
  }

  function requestPracticeImport(payload) {
    if (state.offlinePlannerOnly || !api.getSession()) return Promise.reject(new Error("In modalità offline puoi creare ed esportare il preventivo, ma non inviare una pratica al database."));
    if (pendingPlannerImport) return Promise.reject(new Error("È già in corso l'inserimento di una pratica dal Quotation Planner."));
    return new Promise((resolve, reject) => {
      pendingPlannerImport = { payload: { ...(payload || {}), request_token: (payload && payload.request_token) || newRequestToken() }, resolve, reject, stage: "choice", localPracticeId: "" };
      const body = `<div class="planner-import-choice"><span class="planner-import-symbol">✦</span><h3>Si sta tentando di inserire una pratica istantanea dal Seemax Quotation Planner.</h3><p>Devi prima completare l'anagrafica vuoi farlo ora?</p><div class="planner-import-outcomes"><article><strong>SÌ</strong><span>Apri l’anagrafica precompilata, completa i campi obbligatori e invia la pratica.</span></article><article><strong>NO</strong><span>Conserva la pratica soltanto su questo dispositivo finché l’anagrafica non sarà completata.</span></article></div><div class="form-actions"><button type="button" class="btn ghost" data-action="planner-import-no">No</button><button type="button" class="btn primary" data-action="planner-import-yes">Sì, completa ora</button></div></div>`;
      openModal("Completa l’anagrafica cliente", body, { kicker: "Importazione S.Q.P.", subtitle: "La pratica viene inviata solo dopo la conferma dei dati cliente" });
    });
  }

  async function completeLocalPlannerImport(id) {
    const practice = (state.data.practices || []).find((row) => String(row.id) === String(id));
    if (!practice || !isLocalPlannerPractice(practice)) return;
    if (pendingPlannerImport) { toast("Concludi prima l'inserimento già aperto.", "danger"); return; }
    const payload = { ...(practice.__source_payload || {}), request_token: practice.request_token || newRequestToken() };
    pendingPlannerImport = { payload, resolve: () => {
      celebrateSuccess("📋", "Pratica inviata", "L'anagrafica è completa e la pratica è ora disponibile nel database condiviso.");
    }, reject: () => {}, stage: "client", localPracticeId: practice.id };
    await openClient(null, plannerClientSeed(payload), { plannerImport: true });
  }

  async function openClient(id, seed = {}, options = {}) {
    setLoading(true, "Preparazione anagrafica cliente…");
    try { await ensureClientTools(); }
    catch (error) { toast(error.message, "danger"); return; }
    finally { setLoading(false); }
    const existing = state.data.clients.find((c) => c.id === id);
    const r = existing || { ...(seed || {}) };
    const isDraftNew = r.__sync_new_record === true;
    const isNewForm = !r.id || isDraftNew;
    const session = api.getSession() || {};
    const owner = String(r.creato_da_username || r.agent_username || "");
    const canEdit = isNewForm || api.isAdmin() || String(r.puo_modificare || "NO").toUpperCase() === "SI" || owner === String(session.username || "");
    const ownerAssignment = api.isAdmin() && isNewForm ? (() => {
      const assignees = practiceAssignees();
      return `<div class="client-owner-assignment full"><span>👤</span><label>Associa il cliente a ${requiredMark(true)}<select name="client_owner_username" required>${assignees.map((user) => {
        const name = user.nome_visualizzato || user.displayName || user.username;
        const mine = String(user.username || "") === String(session.username || "");
        return `<option value="${esc(user.username)}" ${mine ? "selected" : ""}>${esc(name)}${mine ? " (Tu)" : ""}</option>`;
      }).join("")}</select><small>Il cliente risulterà creato e gestito dall’utente selezionato.</small></label></div>`;
    })() : "";
    const adminUnknownNotice = api.isAdmin() && canEdit ? `<div class="admin-unknown-notice full"><span>🔐</span><div><strong>Deroga amministratore</strong><p>Se un dato non è ancora disponibile, inserisci <b>0000</b>. Il cliente potrà essere salvato e il valore resterà riconoscibile come dato da completare.</p></div></div>` : "";
    const fields = ownerAssignment + adminUnknownNotice + window.SeemaxClientTools.renderFields(r);
    openModal(isNewForm ? "Nuovo cliente" : (canEdit ? "Modifica cliente" : "Anagrafica condivisa"), formShell("clients", r.id, fields, canEdit ? "Salva cliente" : "Consultazione", r.record_version), { wide: true, kicker: canEdit ? "Anagrafica cliente" : "Cliente condiviso", subtitle: !canEdit ? `Creato da ${r.creato_da_nome || "un altro utente"}. Puoi utilizzarlo nelle tue pratiche, ma non modificarlo.` : "" });
    const form = document.querySelector(".entity-form[data-entity='clients']");
    if (form) {
      if (options.plannerImport) {
        form.dataset.plannerImport = "1";
        const cancel = form.querySelector(".form-actions .btn.ghost");
        if (cancel) cancel.dataset.action = "cancel-planner-import";
      }
      window.SeemaxClientTools.bind(form, r, state.data.clients, api, toast, !canEdit);
    }
  }

  function openProduct(id) {
    const r = state.data.products.find((p) => p.id === id) || { attivo: "SI", categoria: "Ledwall Outdoor", catalogo_tab: state.catalogTab || "LEDWALL", tipo_calcolo: "MODULARE", unita_magazzino: "CABINET" };
    const canonical = String(r.nome || "").startsWith("P3.91") ? "P3.91" : String(r.nome || "").startsWith("P4") ? "P4" : r.nome;
    const specs = TECH_SPECS[canonical] || [];
    const spec = (key, prefix) => r[key] || ((specs.find((line) => line.toLowerCase().startsWith(prefix.toLowerCase())) || "").split(":").slice(1).join(":").trim());
    const section = (title, content) => `<fieldset class="product-form-section full"><legend>${esc(title)}</legend><div class="form-grid">${content}</div></fieldset>`;
    const fields =
      section("Dettagli", field("Nome prodotto", "nome", r.nome, { required: true }) + field("SKU", "sku", r.sku) + field("Categoria", "categoria", r.categoria) + field("Sezione catalogo", "catalogo_tab", productCatalogTab(r), { options: ["LEDWALL", "ALTRI_LED", "LCD"] }) + field("Tipo di calcolo", "tipo_calcolo", productCalculationMode(r), { options: ["MODULARE", "MODULARE_ESATTO", "UNITA"] }) + field("Unità di magazzino", "unita_magazzino", String(r.unita_magazzino || "CABINET").toUpperCase(), { options: ["CABINET", "PEZZI"] }) + field("Formato visualizzato", "formato_label", r.formato_label || productFormatLabel(r)) + field("Descrizione", "descrizione", r.descrizione, { type: "textarea", full: true }) + field("Larghezza modulo / articolo (cm)", "cabX", r.cabX ?? 50, { type: "number" }) + field("Altezza modulo / articolo (cm)", "cabY", r.cabY ?? 50, { type: "number" })) +
      section("Costi", field("Prezzo agente", "prezzoAgente", r.prezzoAgente || 0, { type: "number", step: "0.01" }) + field("Prezzo cliente", "prezzoCliente", r.prezzoCliente || 0, { type: "number", step: "0.01" }) + field("Costo base", "prezzoCina", r.prezzoCina || 0, { type: "number", step: "0.01" }) + field("Promo agente", "prezzoPromoAgenti", r.prezzoPromoAgenti || "", { type: "number", step: "0.01" }) + field("Promo cliente", "prezzoPromoClienti", r.prezzoPromoClienti || "", { type: "number", step: "0.01" }) + field("Promo attiva", "promo_attiva", r.promo_attiva || "NO", { options: ["SI", "NO"] })) +
      section("Quotation Planner", field("Opzioni installazione (JSON)", "installazione_opzioni_json", r.installazione_opzioni_json || "", { type: "textarea", full: true }) + field("Opzione predefinita", "installazione_predefinita", r.installazione_predefinita || "", { full: true })) +
      section("Giacenze", field("Giacenza iniziale", "giacenza_iniziale", r.giacenza_iniziale || 0, { type: "number", min: 0 }) + field("Giacenza attuale", "giacenza_attuale", r.giacenza_attuale || 0, { type: "number", min: 0 }) + field("Stato giacenza", "stato_giacenza", r.stato_giacenza || "DA CONFIGURARE", { options: ["DA CONFIGURARE", "DISPONIBILE", "IN ARRIVO", "SOLO SU ORDINAZIONE", "NON DISPONIBILE"] })) +
      section("Scheda tecnica", field("Pixel pitch", "tech_pixel_pitch", spec("tech_pixel_pitch", "Pixel pitch")) + field("Certificazione", "tech_certificazione", spec("tech_certificazione", "Certificazione")) + field("Modalità di utilizzo", "tech_utilizzo", spec("tech_utilizzo", "Modalità")) + field("Densità pixel", "tech_densita_pixel", spec("tech_densita_pixel", "Densità pixel")) + field("LED standard", "tech_led_standard", spec("tech_led_standard", "LED")) + field("Materiale cabinet", "tech_materiale_cabinet", spec("tech_materiale_cabinet", "Cabinet")) + field("Peso cabinet", "tech_peso_cabinet", spec("tech_peso_cabinet", "Peso cabinet")) + field("Scala di grigi", "tech_scala_grigi", spec("tech_scala_grigi", "Scala di grigi")) + field("Temperatura operativa", "tech_temperatura", spec("tech_temperatura", "Temperatura")) + field("Misura tecnica", "tech_misura", r.tech_misura || spec("tech_misura", "Dimensioni")) + field("Valore IP", "tech_ip", spec("tech_ip", "Protezione")) + field("Consumo medio", "tech_consumo_medio", spec("tech_consumo_medio", "Consumo medio")) + field("Consumo massimo", "tech_consumo_massimo", spec("tech_consumo_massimo", "Consumo massimo")) + field("Vita media", "tech_vita_media", spec("tech_vita_media", "Vita media")) + field("Visibilità", "tech_visibilita", spec("tech_visibilita", "Visibilità")) + field("Luminosità", "tech_luminosita", spec("tech_luminosita", "Luminosità")) + field("Frequenza aggiornamento", "tech_refresh", spec("tech_refresh", "Refresh"))) +
      section("Altro", field("Immagine prodotto", "immagine_url", r.immagine_url, { full: true }) + field("Link scheda tecnica", "scheda_url", r.scheda_url, { full: true }) + field("Informazioni agenti", "infoAgenti", r.infoAgenti, { type: "textarea", full: true }) + field("Informazioni amministrative", "infoAdmin", r.infoAdmin, { type: "textarea", full: true }) + field("Prodotto attivo", "attivo", r.attivo || "SI", { options: ["SI", "NO"] }));
    openModal(r.id ? "Modifica prodotto" : "Nuovo prodotto", formShell("products", r.id, fields, "Salva", r.record_version), { wide: true, kicker: "Catalogo prodotti" });
  }

  function openInventoryAdjustment() {
    if (!api.isAdmin()) return;
    const products = (state.data.products || []).filter((product) => String(product.attivo || "SI").toUpperCase() !== "NO");
    if (!products.length) { toast("Nessun prodotto disponibile in catalogo.", "danger"); return; }
    const recent = (state.data.movements || []).slice(0, 12);
    const body = `<form id="inventoryAdjustmentForm" class="inventory-adjustment-form" data-request-token="${newRequestToken()}">
      <div class="inventory-current-card"><span>📦</span><div><small>GIACENZA ATTUALE</small><strong id="inventoryCurrentStock">${Number(products[0].giacenza_attuale || 0)} ${esc(productInventoryUnit(products[0], products[0].giacenza_attuale))}</strong><p id="inventoryCurrentProduct">${esc(products[0].nome)} · ${esc(productFormatLabel(products[0]))}</p></div></div>
      <div class="form-grid">
        <label class="full">Prodotto ${requiredMark(true)}<select name="product_id" required>${products.map((product) => `<option value="${esc(product.id)}">${esc(product.nome)} · ${esc(productFormatLabel(product))} · ${Number(product.giacenza_attuale || 0)} ${esc(productInventoryUnit(product, product.giacenza_attuale))}</option>`).join("")}</select></label>
        <fieldset class="inventory-operation full"><legend>Tipo di movimento ${requiredMark(true)}</legend><div class="destination-grid"><label class="choice-card load"><input type="radio" name="operazione" value="CARICO" checked><span><strong>＋ Carico</strong><small>Aumenta la giacenza disponibile.</small></span></label><label class="choice-card unload"><input type="radio" name="operazione" value="SCARICO"><span><strong>− Scarico</strong><small>Riduce la giacenza disponibile.</small></span></label></div></fieldset>
        <label>Quantità ${requiredMark(true)}<input name="quantita" type="number" min="1" step="1" value="1" required><small id="inventoryQuantityUnit">Unità da registrare nel magazzino</small></label>
        <label class="full">Descrizione del movimento ${requiredMark(true)}<textarea name="descrizione" required maxlength="500" placeholder="Es. Arrivo merce ordine 125, rettifica inventario, cabinet destinati a demo…"></textarea></label>
      </div>
      <div class="form-actions"><button class="btn ghost" type="button" data-action="close-modal">Annulla</button><button class="btn primary" type="submit">Registra movimento</button></div>
    </form>
    <section class="inventory-history"><div class="panel-head"><div><span class="section-kicker">Registro condiviso</span><h3>Ultimi movimenti</h3></div></div>${recent.length ? `<div class="inventory-history-list">${recent.map((movement) => `<article><span class="movement-delta ${Number(movement.quantita || 0) >= 0 ? "positive" : "negative"}">${Number(movement.quantita || 0) >= 0 ? "+" : ""}${Number(movement.quantita || 0)}</span><div><strong>${esc(movement.prodotto || movement.product_id)}</strong><p>${esc(movement.note || movement.tipo_movimento || "Movimento magazzino")}</p><small>${dateIt(movement.data)} · ${esc(movement.username || "Sistema")} · ${Number(movement.giacenza_prima || 0)} → ${Number(movement.giacenza_dopo || 0)}</small></div></article>`).join("")}</div>` : `<p class="field-help">Nessun movimento ancora registrato.</p>`}</section>`;
    openModal("Carico / Scarico magazzino", body, { wide: true, kicker: "Amministrazione giacenze", subtitle: "Aggiorna direttamente PRODOTTI_LED.giacenza_attuale; ogni variazione viene registrata con autore, data e descrizione." });
    const form = document.getElementById("inventoryAdjustmentForm");
    const refreshCurrent = () => {
      const product = products.find((item) => String(item.id) === String(form.elements.product_id.value)) || products[0];
      const stock = document.getElementById("inventoryCurrentStock");
      const label = document.getElementById("inventoryCurrentProduct");
      if (stock) stock.textContent = `${Number(product.giacenza_attuale || 0)} ${productInventoryUnit(product, product.giacenza_attuale)}`;
      if (label) label.textContent = `${product.nome} · ${productFormatLabel(product)}`;
      const quantityUnit = document.getElementById("inventoryQuantityUnit");
      if (quantityUnit) quantityUnit.textContent = `Unità registrata: ${productInventoryUnit(product, 2)}`;
    };
    form.elements.product_id.addEventListener("change", refreshCurrent);
  }

  function openProductTech(id) {
    const p = state.data.products.find((product) => product.id === id);
    if (!p) return;
    const canonical = String(p.nome || "").startsWith("P3.91") ? "P3.91" : String(p.nome || "").startsWith("P4") ? "P4" : p.nome;
    const summary = String(p.infoAgenti || p.descrizione || "").split("|").map((line) => line.trim()).filter(Boolean);
    const editableSpecs = [["Pixel pitch",p.tech_pixel_pitch],["Certificazione",p.tech_certificazione],["Modalità",p.tech_utilizzo],["Densità pixel",p.tech_densita_pixel],["LED",p.tech_led_standard],["Cabinet",p.tech_materiale_cabinet],["Peso cabinet",p.tech_peso_cabinet],["Scala di grigi",p.tech_scala_grigi],["Temperatura",p.tech_temperatura],["Misura",p.tech_misura],["Protezione",p.tech_ip],["Consumo medio",p.tech_consumo_medio],["Consumo massimo",p.tech_consumo_massimo],["Vita media",p.tech_vita_media],["Visibilità",p.tech_visibilita],["Luminosità",p.tech_luminosita],["Refresh",p.tech_refresh]].filter((entry) => entry[1]).map((entry) => `${entry[0]}: ${entry[1]}`);
    const details = [...summary, ...(editableSpecs.length ? editableSpecs : (TECH_SPECS[canonical] || []))].filter((line, index, all) => all.indexOf(line) === index);
    const stock = Number(p.giacenza_attuale || 0);
    const body = `<div class="tech-sheet"><div class="tech-sheet-image">${p.immagine_url ? `<img src="${esc(p.immagine_url)}" alt="${esc(p.nome)}">` : `<div class="pixel-pattern"></div>`}</div><div><span class="section-kicker">${esc(p.sku || p.id || "Prodotto")}</span><h3>${esc(p.nome)} · ${esc(productFormatLabel(p))}</h3><div class="tech-spec-grid">${details.length ? details.map((line) => { const parts = line.split(":"); return `<div><small>${esc(parts.length > 1 ? parts.shift() : "SPECIFICA")}</small><strong>${esc(parts.join(":").trim() || line)}</strong></div>`; }).join("") : `<p>Scheda tecnica da completare.</p>`}</div><div class="stock-summary"><div><small>${esc(p.stato_giacenza || (stock ? "DISPONIBILE" : "NON DISPONIBILE"))}</small><strong>${stock} ${esc(productInventoryUnit(p, stock))}</strong></div><span>${String(p.promo_attiva || "NO").toUpperCase() === "SI" ? "PROMO ATTIVA" : "LISTINO ORDINARIO"}</span></div></div></div>`;
    openModal(`Scheda tecnica ${p.nome}`, body, { wide: true, kicker: "Catalogo Seemax" });
  }

  function openDocument(id, folderId = state.documentFolderId, droppedFile = null) {
    const r = state.data.documents.find((d) => d.id === id) || {};
    if (!id) { pendingDocumentFolderId = folderId || ""; pendingDocumentFile = droppedFile || null; }
    const fileField = `<label class="full upload-field">File dal dispositivo${r.url ? `<small>Il file attuale resta invariato se non ne selezioni uno nuovo.</small>` : `<small>Massimo 8 MB. Il file sarà archiviato nel Drive Seemax.</small>`}<input name="document_file" type="file" ${r.url ? "" : "required"} accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp,.txt"></label>`;
    const fields = field("Nome documento", "nome", r.nome, { required: true, full: true }) + field("Tipo", "tipo", r.tipo || "Preventivo", { options: ["Preventivo", "Contratto", "Documento cliente", "Documento finanziaria", "Installazione", "Altro"] }) + field("Pratica", "practiceId", r.practiceId || "", { options: ["", ...state.data.practices.map((p) => p.id)] }) + fileField + field("Data", "data", r.data || new Date().toISOString().slice(0, 10), { type: "date" }) + field("Note", "note", r.note, { type: "textarea", full: true });
    openModal(r.id ? "Modifica documento" : "Nuovo documento", formShell("documents", r.id, fields, "Salva", r.record_version), { wide: true, kicker: "Archivio documentale" });
    if (!id && pendingDocumentFile) requestAnimationFrame(() => {
      const form = document.querySelector(".entity-form[data-entity='documents']");
      const input = form && form.elements.document_file;
      if (!input) return;
      const transfer = new DataTransfer();
      transfer.items.add(pendingDocumentFile);
      input.files = transfer.files;
      if (!form.elements.nome.value) form.elements.nome.value = pendingDocumentFile.name;
    });
  }

  function openActivity(id, presetDate = "") {
    const r = state.data.activities.find((a) => a.id === id) || {};
    const selectedDate = r.data || presetDate || new Date().toISOString().slice(0, 10);
    const practiceOptions = `<label class="full">Pratica collegata<select name="practiceId"><option value="">Nessuna pratica</option>${(state.data.practices || []).filter((practice) => !isLocalPlannerPractice(practice)).map((practice) => `<option value="${esc(practice.id)}" ${String(practice.id) === String(r.practiceId || "") ? "selected" : ""}>${esc(practice.cliente || "Cliente")} · ${esc(practice.numero || practice.id)}</option>`).join("")}</select><small>Il collegamento viene mostrato usando la ragione sociale del cliente.</small></label>`;
    const fields = field("Titolo attività", "titolo", r.titolo, { required: true, full: true }) + field("Tipo", "tipo", r.tipo || "Telefonata", { options: ["Fare preventivo", "Telefonata", "Email", "Appuntamento", "Verifica", "Installazione", "Altro"] }) + field("Stato", "stato", activityStatus(r), { options: ["DA FARE", "FATTO", "SOSPESA", "ANNULLATA"] }) + field("Data attività", "data", selectedDate, { type: "date", required: true }) + field("Scadenza", "scadenza", r.scadenza || selectedDate, { type: "date" }) + field("Promemoria", "promemoria", String(r.promemoria || "").slice(0, 16), { type: "datetime-local" }) + practiceOptions;
    openModal(r.id ? "Modifica attività" : "Nuova attività", formShell("activities", r.id, fields), { wide: true, kicker: "Agenda operativa" });
  }

  function openUser(id) {
    if (!api.isAdmin()) return;
    const r = state.data.users.find((u) => (u.id || u.username) === id) || { ruolo: "AGENTE", stato: "ATTIVO" };
    const credential = r.username ? `<section class="agent-credential full" data-credential-user="${esc(r.username)}"><label for="agentCurrentCredential">Password attuale · Chiave ID</label><div class="agent-credential-controls"><input id="agentCurrentCredential" type="password" readonly autocomplete="off" placeholder="Premi Mostra password" aria-describedby="agentCredentialStatus"><button type="button" class="btn soft" data-action="toggle-user-credential" aria-pressed="false" aria-controls="agentCurrentCredential">Mostra password</button></div><small id="agentCredentialStatus" role="status">Visibile solo all’amministratore su richiesta.</small><p>Per sostituirla usa il campo Nuova password. Lasciandolo vuoto mantieni quella attuale.</p></section>` : "";
    const fields = credential + field("Nome visualizzato", "nome_visualizzato", r.nome_visualizzato, { required: true }) + field("Username", "username", r.username, { required: true, readonly: !!r.username }) + field("Prefisso pratiche", "prefisso_pratica", r.prefisso_pratica || "", { required: !!r.id }) + field(r.id ? "Nuova password / Chiave ID (facoltativa)" : "Password / Chiave ID", "chiave_id_agente", "", { required: !r.id, type: "password", autocomplete: "new-password" }) + field("Ruolo", "ruolo", r.ruolo, { options: ["AGENTE", "ADMIN"] }) + field("Email", "email", r.email, { type: "email" }) + field("Telefono", "telefono", r.telefono) + field("Stato", "stato", r.stato, { options: ["ATTIVO", "SOSPESO"] }) + `<p class="field-help full">Il prefisso identifica la sequenza delle pratiche dell’agente (es. MPL → MPL0001). Deve essere univoco; dopo la prima pratica non può più essere modificato.</p>` + field("Note", "note", r.note, { type: "textarea", full: true });
    openModal(r.id ? "Modifica agente" : "Nuovo agente", formShell("users", r.id, fields, "Salva", r.record_version), { wide: true, kicker: "Accessi S.Q.P." });
  }

  let credentialReadRevision = 0;

  function hideUserCredential() {
    credentialReadRevision++;
    const panel = $("modalRoot").querySelector(".agent-credential");
    if (!panel) return;
    const input = panel.querySelector("input");
    input.value = "";
    input.type = "password";
    const button = panel.querySelector("button");
    button.disabled = false;
    button.textContent = "Mostra password";
    button.setAttribute("aria-pressed", "false");
    panel.querySelector("[role=status]").textContent = "Visibile solo all’amministratore su richiesta.";
  }

  async function toggleUserCredential() {
    if (!api.isAdmin()) return;
    const panel = $("modalRoot").querySelector(".agent-credential");
    if (!panel) return;
    const button = panel.querySelector("button");
    const input = panel.querySelector("input");
    if (button.getAttribute("aria-pressed") === "true") { hideUserCredential(); return; }
    if (button.disabled) return;
    const revision = ++credentialReadRevision;
    const username = panel.dataset.credentialUser;
    button.disabled = true;
    button.textContent = "Caricamento…";
    panel.querySelector("[role=status]").textContent = "Lettura della password attuale…";
    try {
      const result = await api.getUserCredential(username);
      if (revision !== credentialReadRevision || !panel.isConnected || !api.isAdmin() || document.hidden) return;
      input.type = "text";
      input.value = result.credential;
      button.textContent = "Nascondi password";
      button.setAttribute("aria-pressed", "true");
      panel.querySelector("[role=status]").textContent = "Password attuale. Verrà nascosta chiudendo la scheda o lasciando la pagina.";
    } catch (error) {
      if (revision !== credentialReadRevision || !panel.isConnected) return;
      panel.querySelector("[role=status]").textContent = error.message || "Password non disponibile. Riprova.";
      button.textContent = "Riprova";
    } finally {
      if (panel.isConnected && revision === credentialReadRevision) button.disabled = false;
    }
  }

  function serializeForm(form) {
    const record = {};
    new FormData(form).forEach((value, key) => { record[key] = value; });
    form.querySelectorAll('input[type="number"]').forEach((input) => {
      record[input.name] = input.value === "" ? "" : (isAdminUnknown(input.value) ? "0000" : Number(input.value));
    });
    return record;
  }

  function updateLocalDashboard() {
    const practices = state.data.practices || [];
    const activities = state.data.activities || [];
    const open = practices.filter((p) => !["Completata", "Bocciata"].includes(p.stato));
    const session = api.getSession() || {};
    const completed = practices.filter((p) => p.stato === "Completata");
    const previousRevenue = (state.data.dashboard && state.data.dashboard.revenue) || {};
    state.data.dashboard = {
      totals: { clients: (state.data.clients || []).length, practices: open.length, value: open.reduce((sum, p) => sum + Number(p.valore || 0), 0), activities: activities.filter((a) => !["FATTO", "ANNULLATA"].includes(activityStatus(a))).length },
      revenue: {
        personal: completed.filter((p) => String(p.agent_username || "") === String(session.username || "") || (!p.agent_username && p.agente === (session.displayName || session.nome_visualizzato))).reduce((sum, p) => sum + Number(p.valore || 0), 0),
        company: api.isAdmin() ? completed.reduce((sum, p) => sum + Number(p.valore || 0), 0) : Number(previousRevenue.company || 0),
        target: Number((state.data.settings || {}).obiettivo_fatturato || previousRevenue.target || 0)
      },
      recentPractices: practices.slice().sort((a, b) => String(b.aggiornatoIl || "").localeCompare(String(a.aggiornatoIl || ""))).slice(0, 5),
      nextActivities: activities.filter((a) => !["FATTO", "ANNULLATA"].includes(activityStatus(a))).sort((a, b) => String(a.scadenza || "").localeCompare(String(b.scadenza || ""))).slice(0, 6),
      pipeline: STATUSES.map((status) => ({ status, count: practices.filter((p) => p.stato === status).length, value: practices.filter((p) => p.stato === status).reduce((sum, p) => sum + Number(p.valore || 0), 0) })),
      agentOfMonth: state.data.dashboard && state.data.dashboard.agentOfMonth
    };
    (state.data.rankings || []).forEach(row => {
      if (!api.isAdmin() && String(row.username || "") !== String(session.username || "")) return;
      const own = practices.filter(practice => String(practice.agent_username || "") === String(row.username || ""));
      const total = own.filter(practice => practice.stato === "Completata" && !practice.__sync_new_record).reduce((sum, practice) => sum + (Number(practice.valore || 0) || 0), 0);
      row.fatturato_complessivo = row.miglior_fatturato = total;
      row.miglior_periodo = "Totale delle pratiche completate";
    });
  }

  function replaceLocalEntity(entity, row) {
    row = row && row.__sync_state ? { ...row } : stripBrowserOnlyFields(row);
    const rows = state.data[entity] || (state.data[entity] = []);
    const requestToken = String(row.request_token || "");
    const index = rows.findIndex((item) =>
      String(item.id || item.username) === String(row.id || row.username) ||
      (!!requestToken && String(item.request_token || "") === requestToken)
    );
    if (index >= 0) {
      const currentVersion = Number(rows[index].record_version || 0);
      const incomingVersion = Number(row.record_version || 0);
      /* Due risposte concorrenti possono arrivare in ordine inverso. La riga
         con record_version maggiore resta sempre autorevole nel browser. */
      if (currentVersion > 0 && incomingVersion > 0 && incomingVersion < currentVersion) return;
      const merged = { ...rows[index], ...row };
      if (!row.__sync_state) {
        delete merged.__sync_state;
        delete merged.__sync_started_at;
        delete merged.__sync_error;
        delete merged.__sync_new_record;
      }
      rows[index] = merged;
    } else rows.unshift(row);
    if (["practices", "clients", "activities", "users"].includes(entity)) updateLocalDashboard();
    scheduleBootstrapCache();
  }

  function stripBrowserOnlyFields(source) {
    const clean = { ...(source || {}) };
    ["__notifications", "__sync_state", "__sync_started_at", "__sync_new_record", "__sync_error", "nuova_pratica", "recovery_request_token", "cliente_display", "agente_display"].forEach((field) => delete clean[field]);
    return clean;
  }

  function markLocalEntitySyncFailed(entity, pendingRow, error) {
    const rows = state.data[entity] || [];
    const token = String(pendingRow && pendingRow.request_token || "");
    const index = rows.findIndex((item) =>
      String(item.id || item.username) === String(pendingRow && (pendingRow.id || pendingRow.username) || "") ||
      (!!token && String(item.request_token || "") === token)
    );
    if (index < 0) return;
    rows[index] = {
      ...rows[index],
      __sync_state: "FAILED",
      __sync_error: String(error && error.message || error || "Salvataggio non riuscito."),
      __sync_new_record: pendingRow.__sync_new_record === true
    };
    updateLocalDashboard();
  }

  let bootstrapCacheTimer = 0;
  function scheduleBootstrapCache() {
    if (config.demoMode || !api.saveBootstrapCache) return;
    const hasTransientRows = ["clients", "practices", "documents", "products", "users"].some((entity) =>
      (state.data[entity] || []).some((row) => !!row.__sync_state)
    );
    if (hasTransientRows) return;
    clearTimeout(bootstrapCacheTimer);
    bootstrapCacheTimer = setTimeout(() => api.saveBootstrapCache(state.data), 250);
  }

  async function saveEntity(form) {
    const entity = form.dataset.entity;
    const current = (state.data[entity] || []).find((item) => String(item.id) === String(form.dataset.id)) || {};
    const isNewRecord = !current.id || current.__sync_new_record === true;
    const plannerImportClient = entity === "clients" && form.dataset.plannerImport === "1";
    const documentFolderAtSave = entity === "documents" ? pendingDocumentFolderId : "";
    const pendingDocumentFileAtSave = entity === "documents" ? pendingDocumentFile : null;
    if (entity === "practices" && isCompletedPractice(current)) {
      toast("La pratica è completata e può essere soltanto consultata nell’archivio.", "danger");
      closeModal();
      openCompletedPractice(current);
      return;
    }
    if (entity === "practices" && isLocalPlannerPractice(current)) {
      toast("Completa prima l'anagrafica: la pratica locale non può essere inviata come una normale modifica.", "warning");
      closeModal();
      await completeLocalPlannerImport(current.id);
      return;
    }
    const missing = Array.from(form.querySelectorAll("[required]")).find((element) => !String(element.value || "").trim());
    if (missing) {
      toast("Compila tutti i campi obbligatori prima di proseguire.", "danger");
      activateFormPanelFor(missing);
      missing.focus();
      return;
    }
    if (entity === "practices") {
      let ledwalls = [];
      try { ledwalls = JSON.parse(form.elements.ledwall_configurazioni_json?.value || "[]"); } catch (error) { ledwalls = []; }
      if (!ledwalls.length) { toast("Inserisci almeno un prodotto nella pratica.", "danger"); return; }
      const invalidProduct = ledwalls.find((item) => {
        if (String(item.tipo_calcolo || "").toUpperCase() === "UNITA") return !isAdminUnknown(item.quantita_unita) && (!Number.isInteger(Number(item.quantita_unita)) || Number(item.quantita_unita) <= 0);
        return !isAdminUnknown(item.larghezza) && !isAdminUnknown(item.altezza) && (Number(item.larghezza || 0) <= 0 || Number(item.altezza || 0) <= 0);
      });
      if (invalidProduct) { toast("Controlla misure e quantità di tutti i prodotti.", "danger"); return; }
      const invalidExactProduct = ledwalls.find((item) => {
        if (String(item.tipo_calcolo || "").toUpperCase() !== "MODULARE_ESATTO" || isAdminUnknown(item.larghezza) || isAdminUnknown(item.altezza)) return false;
        const product = (state.data.products || []).find((candidate) => String(candidate.id) === String(item.product_id)) || {};
        return !exactMultiple(item.larghezza, Number(product.cabX || 50) / 100) || !exactMultiple(item.altezza, Number(product.cabY || 50) / 100);
      });
      if (invalidExactProduct) { toast("Le misure di Floor Led e Transparent Led devono rispettare multipli esatti dei rispettivi cabinet.", "danger"); return; }
    }
    const practiceAttachments = entity === "practices"
      ? Array.from(form.querySelectorAll("[data-practice-document]")).filter((input) => input.files && input.files[0]).map((input) => ({
        key: input.dataset.practiceDocument,
        label: input.dataset.documentLabel,
        file: input.files[0],
        input
      }))
      : [];
    const oversizedAttachment = practiceAttachments.find((item) => item.file.size > (item.file.type.startsWith("image/") ? 20 : 8) * 1024 * 1024);
    if (oversizedAttachment) {
      toast(`${oversizedAttachment.label}: il file supera il limite di 8 MB.`, "danger");
      return;
    }
    if (entity === "clients") {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const sdi = String(form.elements.sdi?.value || "").trim().toUpperCase();
      const pec = String(form.elements.pec?.value || "").trim().toLowerCase();
      if (!String(form.elements.sdi?.value || "").trim() && !String(form.elements.pec?.value || "").trim()) {
        activateFormPanelFor(form.elements.sdi);
        toast("Inserisci almeno uno tra Codice SDI e PEC.", "danger");
        form.elements.sdi.focus();
        return;
      }
      if (sdi && !isAdminUnknown(sdi) && !/^[A-Z0-9]{7}$/.test(sdi)) {
        activateFormPanelFor(form.elements.sdi);
        toast("Il Codice SDI deve contenere esattamente 7 caratteri alfanumerici.", "danger");
        form.elements.sdi.focus();
        return;
      }
      if (pec && !isAdminUnknown(pec) && !emailPattern.test(pec)) {
        activateFormPanelFor(form.elements.pec);
        toast("Inserisci un indirizzo PEC valido.", "danger");
        form.elements.pec.focus();
        return;
      }
      if (form.elements.email?.value && !isAdminUnknown(form.elements.email.value) && !emailPattern.test(String(form.elements.email.value).trim())) {
        activateFormPanelFor(form.elements.email);
        toast("Inserisci un indirizzo e-mail valido.", "danger");
        form.elements.email.focus();
        return;
      }
      if (!form.elements.telefono_numero?.value || (!["SI", "DEROGA ADMIN"].includes(form.elements.telefono_valido?.value) && !isAdminUnknown(form.elements.telefono_numero?.value))) {
        activateFormPanelFor(form.elements.telefono_numero);
        toast("Il numero di cellulare è obbligatorio e deve essere valido.", "danger");
        form.elements.telefono_numero.focus();
        return;
      }
      if (form.elements.piva?.value && !isAdminUnknown(form.elements.piva.value) && (form.elements.piva_formalmente_valida?.value !== "SI" || form.elements.piva_duplicata?.value === "SI")) {
        toast("La Partita IVA non è formalmente valida oppure è già presente nel gestionale.", "danger");
        form.elements.piva.focus();
        return;
      }
      if (form.elements.iban?.value && !isAdminUnknown(form.elements.iban.value) && form.elements.iban_valido?.value !== "SI") {
        toast("Controlla l’IBAN: il codice inserito non supera la verifica MOD-97.", "danger");
        form.elements.iban.focus();
        return;
      }
      if (form.elements.telefono_numero?.value && !isAdminUnknown(form.elements.telefono_numero.value) && form.elements.telefono_valido?.value !== "SI") {
        toast("Controlla il numero di cellulare e il prefisso internazionale.", "danger");
        form.elements.telefono_numero.focus();
        return;
      }
    }
    const recoveryRequestToken = current.__sync_new_record === true ? String(current.request_token || "") : "";
    const record = { ...stripBrowserOnlyFields(current), ...serializeForm(form) };
    let backgroundSaveNotice = false;
    let saveProgressId = "";
    record.expected_record_version = Number(form.dataset.recordVersion || 0);
    record.request_token = form.dataset.requestToken || newRequestToken();
    if (recoveryRequestToken) record.recovery_request_token = recoveryRequestToken;
    Object.keys(record).filter((key) => key.startsWith("practice_file_")).forEach((key) => delete record[key]);
    delete record.cabinet_calculated;
    delete record.display_width;
    delete record.display_height;
    delete record.product_id;
    delete record.stato_display;
    Object.keys(record).filter((key) => /^ledwall_\d+_/.test(key)).forEach((key) => delete record[key]);
    if (form.dataset.id) record.id = form.dataset.id;
    const nowIso = new Date().toISOString();
    const now = nowIso.slice(0, 10);
    if (entity === "clients") record.creatoIl = record.creatoIl || nowIso;
    if (entity === "clients") {
      if (isNewRecord && api.isAdmin()) {
        const assignedOwner = practiceAssignees().find((user) => String(user.username || "") === String(record.client_owner_username || "")) || api.getSession() || {};
        record.creato_da_username = assignedOwner.username || "";
        record.creato_da_nome = assignedOwner.nome_visualizzato || assignedOwner.displayName || assignedOwner.username || "";
        record.agent_username = assignedOwner.username || "";
      }
      delete record.telefono_numero;
      delete record.piva_duplicata;
      record.piva = String(record.piva || "").replace(/\D/g, "");
      record.codice_fiscale = String(record.codice_fiscale || "").replace(/\s+/g, "").toUpperCase();
      record.sdi = String(record.sdi || "").replace(/\s+/g, "").toUpperCase();
      record.pec = String(record.pec || "").trim().toLowerCase();
      record.iban = String(record.iban || "").replace(/\s+/g, "").toUpperCase();
      record.citta = record.comune || record.citta || "";
    }
    if (entity === "practices") {
      const session = api.getSession() || {};
      const selectedAssignee = (state.data.users || []).find((user) => String(user.username || "") === String(record.agent_username || "")) || (String(record.agent_username || "") === String(session.username || "") ? session : null) || session;
      const selectedAssigneeName = selectedAssignee.nome_visualizzato || selectedAssignee.displayName || selectedAssignee.username || session.displayName || "";
      const client = state.data.clients.find((c) => c.id === record.clientId);
      const personalPurchase = record.tipo_pratica === "ACQUISTO" && record.destinatario_ordine === "PER ME";
      record.cliente = personalPurchase ? (record.intestatario_nome || selectedAssigneeName) : (client ? client.ragioneSociale : record.cliente);
      if (personalPurchase) {
        record.clientId = "";
        record.valore_provvigione = 0;
        record.intestatario_nome = selectedAssigneeName;
        record.intestatario_email = selectedAssignee.email || "";
        record.intestatario_telefono = selectedAssignee.telefono || selectedAssignee.phone || "";
      }
      record.agent_username = current.agent_username || record.agent_username || session.username || "";
      record.agente = current.agente || selectedAssigneeName;
      record.finanziaria = record.tipo_pratica === "NOLEGGIO" ? "Grenke" : record.tipo_pratica === "LEASING" ? "IFIS" : (record.finanziaria || "Da definire");
      if (!api.isAdmin() && isNewRecord) record.stato = "Inserita";
      if (isNewRecord) record.creatoIl = record.creatoIl || nowIso;
      record.aggiornatoIl = now;
      if (isNewRecord) {
        /* L'identificativo mostrato nel modulo è solo un'anteprima. Il record
           ottimistico usa un ID provvisorio univoco; numero e ID definitivi
           vengono assegnati dal backend sotto ScriptLock. */
        record.id = "TMP-" + record.request_token;
        record.nuova_pratica = "SI";
      } else record.id = record.id || "PR-" + record.numero;
      record.documenti_richiesti_json = JSON.stringify((PRACTICE_DOCUMENTS[record.tipo_pratica] || []).filter(([key]) => practiceRequired(record.tipo_pratica, key)).map(([key]) => key));
    }
    if (entity === "documents") {
      delete record.document_file;
      const practice = state.data.practices.find((p) => p.id === record.practiceId);
      record.pratica = practice ? practice.numero : "";
      record.cliente = practice ? practice.cliente : "";
      const file = form.elements.document_file && form.elements.document_file.files[0];
      if (file) {
        if (file.size > (file.type.startsWith("image/") ? 20 : 8) * 1024 * 1024) { toast("Il file supera il limite consentito.", "danger"); return; }
        backgroundSaveNotice = true;
        saveProgressId = startDocumentUploadProgress({ ...record, nome: record.nome || file.name, file_name: file.name });
        closeModal();
        let preparedFile;
        try {
          updateSaveProgress(saveProgressId, file.type.startsWith("image/") ? "Ottimizzazione locale del file…" : "Preparazione locale del file…");
          preparedFile = await prepareFileForUpload(file);
        } catch (error) {
          failSaveProgress(saveProgressId, record, error);
          toast(error.message || "Impossibile preparare il documento.", "danger");
          return;
        }
        if (preparedFile.size > 8 * 1024 * 1024) {
          const error = new Error("Non è stato possibile ridurre il file sotto il limite di 8 MB.");
          failSaveProgress(saveProgressId, record, error);
          toast(error.message, "danger");
          return;
        }
        record.file_base64 = preparedFile.dataUrl;
        record.file_name = preparedFile.name;
        record.file_type = preparedFile.type;
        record.file_size = preparedFile.size;
        if (!record.nome) record.nome = file.name;
        updateSaveProgress(saveProgressId, "File pronto: avvio del trasferimento…");
      }
    }
    if (entity === "activities") {
      const linkedPractice = (state.data.practices || []).find((practice) => String(practice.id) === String(record.practiceId || ""));
      record.practiceLabel = linkedPractice ? String(linkedPractice.cliente || linkedPractice.numero || "") : "";
      record.stato = activityStatus(record);
      delete record.assegnatoA;
    }
    if (entity === "users") {
      record.id = record.id || record.username;
      if (!record.chiave_id_agente) delete record.chiave_id_agente;
    }
    if (!backgroundSaveNotice) {
      backgroundSaveNotice = ["clients", "practices", "documents"].includes(entity);
      saveProgressId = backgroundSaveNotice ? startSaveProgress(entity, record) : "";
    }
    if (!backgroundSaveNotice) setLoading(true, `Salvataggio ${ENTITY_LABELS[entity] || "dato"}…`);
    let activeUploadBatchId = "";
    let celebrationShown = false;
    let optimisticRow = null;
    let optimisticVisible = false;
    try {
      const preparedAttachmentsPromise = entity === "practices" && practiceAttachments.length
        ? Promise.all(practiceAttachments.map(async (attachment) => ({
          ...attachment,
          preparedFile: await prepareFileForUpload(attachment.file)
        })))
        : Promise.resolve([]);
      let saved = await api.upsert(entity, record, {
        onPending: (pending) => {
          if (!["clients", "practices", "documents"].includes(entity)) return;
          const visiblePending = { ...pending };
          delete visiblePending.file_base64;
          delete visiblePending.recovery_request_token;
          /* Una pratica realmente presente nel Foglio puo essere arrivata al
             browser con i vecchi marcatori locali di v2.20. Durante il retry
             manteniamo il suo ID reale nella sola vista ottimistica: cosi la
             riga viene sostituita e non affiancata da un duplicato TMP. */
          if (recoveryRequestToken && current.id && !String(current.id).startsWith("TMP-")) visiblePending.id = current.id;
          optimisticRow = { ...visiblePending, __sync_new_record: isNewRecord };
          optimisticVisible = true;
          replaceLocalEntity(entity, optimisticRow);
          closeSubmittedForm(form);
          requestRouteRender();
          updateSaveProgress(saveProgressId, entity === "documents" ? "Caricamento in background…" : "Salvataggio in background…");
        },
        onProgress: (phase) => updateSaveProgress(saveProgressId, phase)
      });
      if (plannerImportClient) {
        updateSaveProgress(saveProgressId, "Anagrafica confermata: invio della pratica…");
        await completePlannerImportWithClient(saved);
      }
      completeSaveProgress(saveProgressId, saved);
      if (entity === "practices" && practiceAttachments.length) {
        const uploadBatchId = startUploadBatch(saved, practiceAttachments);
        activeUploadBatchId = uploadBatchId;
        replaceLocalEntity(entity, saved);
        requestRouteRender();
        if (!backgroundSaveNotice) setLoading(false);
        celebrationShown = celebrateSavedEntity(entity, saved, current);
        toast(`Pratica salvata. Caricamento di ${practiceAttachments.length} documenti in background: non chiudere la pagina.`, "info");
        const preparedAttachments = await preparedAttachmentsPromise;
        let completedUploads = 0;
        const uploadResults = await mapWithConcurrency(preparedAttachments, 3, async (attachment) => {
          updateUploadFile(uploadBatchId, attachment.key, "uploading");
          const documentRecord = {
            practiceId: saved.id,
            pratica: saved.numero,
            cliente: saved.cliente,
            nome: attachment.file.name,
            tipo: attachment.label,
            tipo_pratica_documento: attachment.key,
            data: new Date().toISOString().slice(0, 10),
            agent_username: saved.agent_username,
            file_base64: attachment.preparedFile.dataUrl,
            file_name: attachment.preparedFile.name,
            file_type: attachment.preparedFile.type,
            file_size: attachment.preparedFile.size,
            note: `Allegato ${saved.tipo_pratica || "pratica"}`
          };
          try {
            const uploadedDocument = await api.upsert("documents", documentRecord);
            attachment.input.value = "";
            replaceLocalEntity("documents", uploadedDocument);
            updateUploadFile(uploadBatchId, attachment.key, "done");
            return { ok: true, attachment, document: uploadedDocument };
          } catch (error) {
            updateUploadFile(uploadBatchId, attachment.key, "failed", error.message || "Errore");
            return { ok: false, attachment, error };
          } finally {
            completedUploads += 1;
            toast(`Documenti pratica: ${completedUploads} di ${preparedAttachments.length} completati.`, "info");
          }
        });
        const successfulUploads = uploadResults.filter((result) => result.ok);
        const failedUploads = uploadResults.filter((result) => !result.ok);
        const uploaded = successfulUploads.map(({ attachment, document }) => ({ tipo: attachment.key, document_id: document.id, nome: document.nome, url: document.url }));
        const previousUploaded = (() => { try { return JSON.parse(saved.documenti_caricati_json || "[]"); } catch (error) { return []; } })();
        const mergedUploads = previousUploaded.filter((previous) => !uploaded.some((currentUpload) => currentUpload.tipo === previous.tipo)).concat(uploaded);
        setUploadPhase(uploadBatchId, "Finalizzazione pratica");
        saved = await api.updatePracticeDocuments(saved.id, JSON.stringify(mergedUploads));
        finishUploadBatch(uploadBatchId);
        activeUploadBatchId = "";
        if (failedUploads.length) {
          replaceLocalEntity(entity, saved);
          setConnectionState();
          requestRouteRender();
          toast(`Pratica salvata. Non è stato possibile caricare: ${failedUploads.map((result) => result.attachment.label).join(", ")}. Riapri la pratica per riprovare.`, "danger");
          return;
        }
      }
      if (saved.__notifications) { state.data.notifications = saved.__notifications; delete saved.__notifications; updateNotificationBell(); }
      if (entity === "documents" && !form.dataset.id) {
        const library = documentLibrary();
        if (documentFolderAtSave) library.placements[saved.id] = documentFolderAtSave;
        saveDocumentLibrary(library);
        if (pendingDocumentFolderId === documentFolderAtSave) pendingDocumentFolderId = "";
        if (pendingDocumentFile === pendingDocumentFileAtSave) pendingDocumentFile = null;
      }
      replaceLocalEntity(entity, saved);
      setConnectionState();
      closeSubmittedForm(form);
      requestRouteRender();
      if (!backgroundSaveNotice) setLoading(false);
      if (!celebrationShown) celebrationShown = celebrateSavedEntity(entity, saved, current);
      if (!celebrationShown) toast(`${ENTITY_LABELS[entity] || "Elemento"} salvato correttamente.`);
    } catch (error) {
      if (plannerImportClient && pendingPlannerImport) rejectPendingPlannerImport(error.message || "Inserimento pratica non riuscito.");
      failSaveProgress(saveProgressId, record, error);
      if (activeUploadBatchId) {
        const failedBatch = uploadState.batches.get(activeUploadBatchId);
        if (failedBatch) failedBatch.files.forEach((file) => { if (!["done", "failed"].includes(file.status)) { file.status = "failed"; file.detail = "Trasferimento interrotto"; } });
        finishUploadBatch(activeUploadBatchId);
      }
      if (String(error.message || "").includes("CONFLICT_RECORD")) {
        toast("Questo elemento è stato modificato da un altro utente. I dati sono stati aggiornati: riaprilo e applica nuovamente la modifica.", "danger");
        closeSubmittedForm(form);
        try { await loadAll(false); requestRouteRender(); } catch (refreshError) { /* conserva i dati già visibili */ }
      } else if (optimisticVisible && optimisticRow) {
        markLocalEntitySyncFailed(entity, optimisticRow, error);
        requestRouteRender();
        toast(`${error.message} I dati inseriti sono conservati: riapri l'elemento “Da verificare” per correggerli.`, "danger");
      } else toast(error.message, "danger");
    }
    finally { if (!backgroundSaveNotice) setLoading(false); }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Impossibile leggere il file selezionato."));
      reader.readAsDataURL(file);
    });
  }

  async function prepareFileForUpload(file) {
    const original = async () => ({ dataUrl: await readFileAsDataUrl(file), name: file.name, type: file.type || "application/octet-stream", size: file.size });
    if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < 900 * 1024 || !window.createImageBitmap) return original();
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d", { alpha: false });
      context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
      if (!blob || blob.size >= file.size || blob.size > 8 * 1024 * 1024) return original();
      const baseName = file.name.replace(/\.[^.]+$/, "");
      return { dataUrl: await readFileAsDataUrl(blob), name: `${baseName}.jpg`, type: "image/jpeg", size: blob.size };
    } catch (error) { return original(); }
  }

  async function mapWithConcurrency(items, concurrency, worker) {
    const results = new Array(items.length);
    let nextIndex = 0;
    const runners = Array.from({ length: Math.min(Math.max(1, concurrency), items.length) }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await worker(items[index], index);
      }
    });
    await Promise.all(runners);
    return results;
  }

  async function removeEntity(entity, id) {
    const label = ENTITY_LABELS[entity] || "elemento";
    if (hasActiveBackgroundProgress("delete", entity, id)) {
      toast(`L’eliminazione di questo ${label} è già in corso.`, "info");
      return;
    }
    const existing = (state.data[entity] || []).find((item) => String(item.id || item.username) === String(id));
    if (!confirm(`Eliminare definitivamente questo ${label}?`)) return;
    if (entity === "practices" && isLocalPlannerPractice(existing)) {
      removeLocalPlannerPractice(id);
      requestRouteRender();
      toast("Pratica locale eliminata dal dispositivo.");
      return;
    }
    const backgroundDeleteNotice = ["clients", "practices", "documents"].includes(entity);
    const deleteProgressId = backgroundDeleteNotice ? startDeleteProgress(entity, existing || { id }) : "";
    if (!backgroundDeleteNotice) setLoading(true, "Eliminazione…");
    try {
      updateSaveProgress(deleteProgressId, "Eliminazione in background…");
      await api.remove(entity, id, Number(existing && existing.record_version || 0));
      completeBackgroundProgress(deleteProgressId, existing || { id });
      state.data[entity] = (state.data[entity] || []).filter((item) => String(item.id || item.username) !== String(id));
      if (entity === "documents") { const library = documentLibrary(); delete library.placements[id]; saveDocumentLibrary(library); }
      updateLocalDashboard(); scheduleBootstrapCache(); requestRouteRender(); toast(`${label} eliminato.`);
    }
    catch (error) {
      failBackgroundProgress(deleteProgressId, existing || { id }, error);
      if (String(error.message || "").includes("CONFLICT_RECORD")) {
        toast("L'elemento è cambiato prima dell'eliminazione. I dati sono stati aggiornati e nulla è stato cancellato.", "danger");
        try { await loadAll(false); requestRouteRender(); } catch (refreshError) { /* mantiene la vista corrente */ }
      } else toast(error.message, "danger");
    }
    finally { if (!backgroundDeleteNotice) setLoading(false); }
  }

  async function setActivityStatus(id, status) {
    const record = state.data.activities.find((a) => a.id === id);
    if (!record) return;
    const saved = await api.upsert("activities", { ...record, stato: ["FATTO", "SOSPESA", "ANNULLATA", "DA FARE"].includes(String(status || "").toUpperCase()) ? String(status).toUpperCase() : "DA FARE" });
    replaceLocalEntity("activities", saved); renderRoute(); toast("Attività aggiornata.");
  }

  function toggleLoginPassword() {
    const input = $("loginKey");
    const button = document.querySelector("[data-action='toggle-login-password']");
    if (!input || !button) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.classList.toggle("is-visible", show);
    button.setAttribute("aria-pressed", String(show));
    button.setAttribute("aria-label", show ? "Nascondi Chiave ID" : "Mostra Chiave ID");
    input.focus({ preventScroll: true });
  }

  function searchEverywhere(query) {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return;
    const clients = state.data.clients.filter((c) => [c.ragioneSociale, c.referente, c.piva].some((v) => String(v || "").toLowerCase().includes(q))).slice(0, 6);
    const practices = state.data.practices.filter((p) => [p.numero, p.cliente, p.titolo].some((v) => String(v || "").toLowerCase().includes(q))).slice(0, 8);
    openModal("Risultati ricerca", `<div class="search-results"><h3>Pratiche</h3>${practices.length ? practices.map((p) => `<button data-action="edit-practice" data-id="${esc(p.id)}"><span>📋</span><div><strong>${esc(p.numero)} · ${esc(p.cliente)}</strong><small>${esc(p.titolo)}</small></div>${badge(p.stato)}</button>`).join("") : `<p>Nessuna pratica trovata.</p>`}<h3>Clienti</h3>${clients.length ? clients.map((c) => `<button data-action="edit-client" data-id="${esc(c.id)}"><span>👥</span><div><strong>${esc(c.ragioneSociale)}</strong><small>${esc(c.referente || c.citta || "")}</small></div></button>`).join("") : `<p>Nessun cliente trovato.</p>`}</div>`, { wide: true, kicker: `Ricerca: ${query}` });
  }

  async function handleAction(action, id, data = {}) {
    const handlers = {
      "new-practice": () => openPracticeTypeChooser(), "edit-practice": () => openPractice(id), "delete-practice": () => removeEntity("practices", id),
      "new-client": () => openClient(), "edit-client": () => openClient(id), "delete-client": () => removeEntity("clients", id), "new-practice-client": () => openPracticeTypeChooser(id),
      "open-linked-client": () => { closeModal(); return openClient(id); },
      "complete-local-import": () => { closeModal(); return completeLocalPlannerImport(id); },
      "planner-import-yes": continuePlannerImportWithAnagraphic,
      "planner-import-no": createLocalPlannerImport,
      "cancel-planner-import": () => { rejectPendingPlannerImport("Inserimento pratica annullato."); closeModal(); },
      "choose-practice-type": () => openPractice(null, data.clientId || "", data.type),
      "back-practice-types": () => openPracticeTypeChooser(),
      "generate-work-order": () => generateWorkOrder(id),
      "new-product": () => openProduct(), "edit-product": () => openProduct(id), "product-tech": () => openProductTech(id), "delete-product": () => removeEntity("products", id),
      "set-catalog-tab": () => { state.catalogTab = data.catalogTab || "LEDWALL"; renderRoute(); },
      "inventory-adjust": openInventoryAdjustment,
      "toggle-practice-stock-warning": async () => {
        const practice = (state.data.practices || []).find((item) => String(item.id) === String(id));
        if (!practice || !api.isAdmin()) return;
        const visible = String(data.visible || "SI").toUpperCase() === "SI";
        setLoading(true, visible ? "Attivazione avviso giacenza…" : "Disattivazione avviso giacenza…");
        try {
          const saved = await api.setPracticeStockWarning(practice, visible);
          replaceLocalEntity("practices", saved);
          closeModal();
          requestRouteRender({ force: true });
          if (isCompletedPractice(saved)) openCompletedPractice(saved); else await openPractice(saved.id);
          toast(visible ? "Avviso giacenza reso visibile sulla pratica." : "Avviso giacenza nascosto sulla pratica.");
        } catch (error) {
          if (String(error.message || "").includes("CONFLICT_RECORD")) {
            toast("La pratica è stata aggiornata da un altro utente. Ricarico i dati prima di riprovare.", "danger");
            try { await loadAll(false, { force: true }); requestRouteRender(); } catch (refreshError) { /* mantiene i dati visibili */ }
          } else toast(error.message, "danger");
        } finally { setLoading(false); }
      },
      "set-practice-layout": () => {
        const layout = data.layout === "type" ? "type" : "table";
        state.practiceLayout = layout;
        state.practicePage = 1;
        localStorage.setItem(practiceLayoutKey(), layout);
        renderRoute();
      },
      "new-document": () => openDocument(null, data.folderId || state.documentFolderId), "edit-document": () => openDocument(id), "delete-document": () => removeEntity("documents", id),
      "new-document-folder": openDocumentFolderModal,
      "open-document-folder": () => {
        if (heldDocumentId) moveDocumentLocal(heldDocumentId, data.folderId);
        else { state.documentFolderId = data.folderId || ""; renderRoute(); }
      },
      "document-root": () => {
        if (heldDocumentId) moveDocumentLocal(heldDocumentId, "");
        else { state.documentFolderId = ""; renderRoute(); }
      },
      "cancel-document-move": () => { heldDocumentId = ""; renderRoute(); },
      "delete-document-folder": () => {
        const library = documentLibrary();
        const folder = library.folders.find((item) => item.id === data.folderId);
        if (!folder || !confirm(`Eliminare la cartella “${folder.name}”? I documenti torneranno nell’archivio principale.`)) return;
        library.folders = library.folders.filter((item) => item.id !== data.folderId);
        Object.keys(library.placements).forEach((documentId) => { if (library.placements[documentId] === data.folderId) delete library.placements[documentId]; });
        saveDocumentLibrary(library); renderRoute(); toast("Cartella locale eliminata.");
      },
      "new-activity": () => openActivity(), "new-activity-date": () => openActivity(null, data.date || ""), "edit-activity": () => openActivity(id), "delete-activity": () => removeEntity("activities", id),
      "set-activity-status": () => setActivityStatus(id, data.status), "activity-month": () => shiftActivityMonth(Number(data.direction || 0)),
      "open-activities": () => { closeModal(); go("activities"); },
      "ranking-layout": () => setRankingLayout(data.layout),
      "ranking-details": () => toggleRankingDetails(id),
      "remove-profile-photo": removeProfilePhoto,
      "open-ranking-profile": () => openRankingProfile(id),
      "toggle-user-credential": toggleUserCredential,
      "new-user": () => openUser(), "edit-user": () => openUser(id), "delete-user": () => removeEntity("users", id),
      "settings-tab": () => { state.settingsTab = ["general", "practices", "welcome", "patch", "maintenance", "system"].includes(id) ? id : "general"; renderRoute(); },
      "preview-welcome-message": previewWelcomeMessage,
      "preview-patch-message": previewPatchNotesMessage,
      "add-patch-item": addPatchItemEditor,
      "remove-patch-item": () => removePatchItemEditor(id),
      "acknowledge-message": acknowledgeMessage,
      "close-modal": closeModal,
      "toggle-login-password": toggleLoginPassword,
      "open-notifications": openNotifications,
      "agent-month-details": openAgentMonthDetails,
      "trophy-board": openTrophyBoard,
      "edit-profile": openProfileEditor,
      "edit-profile-board": () => openProfileBoardEditor(false),
      "profile-board-toggle": () => updateProfileBoardDraft(id, "toggle"),
      "profile-board-move": () => updateProfileBoardDraft(id, Number(data.direction || 0)),
      "start-tutorial": startTutorial,
      "disable-tutorial": () => { localStorage.setItem(tutorialStorageKey(), JSON.stringify({ status: "disabled" })); closeModal(); setTimeout(showMonthlyAwardIfNeeded, 250); toast("Tutorial automatico disattivato. Puoi riaprirlo quando vuoi."); },
      "stop-tutorial": () => stopTutorial(false),
      "tutorial-previous": () => moveTutorial(-1),
      "tutorial-next": () => moveTutorial(1),
      "toggle-upload-center": () => { uploadState.expanded = !uploadState.expanded; renderUploadCenter(); },
      "dismiss-upload-center": () => {
        Array.from(uploadState.batches.entries()).forEach(([batchId, batch]) => { if (batch.status !== "active") uploadState.batches.delete(batchId); });
        uploadState.expanded = false; renderUploadCenter();
      },
      "reload": async () => { await refreshSharedData({ interactive: true, announce: true, reason: "richiesta manuale" }); },
      "offline-online-login": () => window.location.reload(),
      "reload-planner": () => { if (state.route === "planner") renderRoute(false, { forcePlannerRemount: true }); },
      "open-pixel-lab": openPixelLab,
      "test-database": async () => { setLoading(true, "Verifica database…"); try { const response = await api.health(); setConnectionState(); toast(response.ok ? `Database collegato · ${response.elapsed_ms || 0} ms.` : `Database incompleto: ${(response.missing_sheets || []).join(", ")}.`, response.ok ? "success" : "danger"); } catch (e) { toast(e.message, "danger"); } finally { setLoading(false); } },
      "export-demo": () => download(`seemax-demo-${new Date().toISOString().slice(0, 10)}.json`, api.exportDemo()),
      "reset-demo": async () => { if (confirm("Ripristinare tutti i dati dimostrativi?")) { api.resetDemo(); await loadAll(); renderRoute(); toast("Dati demo ripristinati."); } }
    };
    if (handlers[action]) await handlers[action]();
  }

  document.addEventListener("click", async (event) => {
    const interactive = event.target.closest("button:not(:disabled), a[href], [data-action], [data-route], .choice-card");
    if (interactive) haptic(interactive.matches("[data-route], .choice-card") ? "select" : "tap");
    const filterTarget = event.target.closest("[data-filter-status]");
    if (filterTarget) { state.filterStatus = filterTarget.dataset.filterStatus || ""; state.practicePage = 1; renderRoute(); return; }
    const practicePageTarget = event.target.closest("[data-practice-page]");
    if (practicePageTarget && !practicePageTarget.disabled) { state.practicePage = Number(practicePageTarget.dataset.practicePage || 1); renderRoute(); return; }
    const clientPageTarget = event.target.closest("[data-client-page]");
    if (clientPageTarget && !clientPageTarget.disabled) { state.clientPage = Number(clientPageTarget.dataset.clientPage || 1); renderRoute(); return; }
    const routeTarget = event.target.closest("[data-route]");
    if (routeTarget) { go(routeTarget.dataset.route); return; }
    const actionTarget = event.target.closest("[data-action]");
    if (actionTarget) { await handleAction(actionTarget.dataset.action, actionTarget.dataset.id, actionTarget.dataset); return; }
    const demoTarget = event.target.closest("[data-demo-login]");
    if (demoTarget) {
      const account = config.demoAccounts[demoTarget.dataset.demoLogin === "admin" ? 0 : 1];
      $("loginUsername").value = account.username; $("loginKey").value = account.key; $("loginForm").requestSubmit();
    }
  });

  document.addEventListener("input", (event) => {
    if (event.target.closest("#profileForm")) { updateProfileCustomizerPreview(); return; }
    if (event.target.id !== "practiceSearch") return;
    state.practiceQuery = event.target.value;
    state.practicePage = 1;
    renderRoute();
    requestAnimationFrame(() => {
      const input = $("practiceSearch");
      if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    });
  });

  document.addEventListener("change", (event) => {
    if (event.target.matches("select,input[type='file']") || (event.target.matches("input[type='checkbox'],input[type='radio']") && !event.target.closest(".choice-card"))) haptic("select");
    if (event.target.id === "profilePhotoFile") { void selectProfilePhoto(event.target); return; }
    if (event.target.closest("#profileForm")) { updateProfileCustomizerPreview(); return; }
    if (event.target.id === "practiceSort") { state.practiceSort = event.target.value; state.practicePage = 1; renderRoute(); }
    if (event.target.id === "practiceDirection") { state.practiceDirection = event.target.value; state.practicePage = 1; renderRoute(); }
    if (event.target.id === "clientSort") { state.clientSort = event.target.value; state.clientPage = 1; renderRoute(); }
    if (event.target.id === "clientDirection") { state.clientDirection = event.target.value; state.clientPage = 1; renderRoute(); }
  });

  document.addEventListener("pointerdown", (event) => {
    const row = event.target.closest("[data-document-drag]");
    if (!row || event.target.closest("button,a,input,select,textarea")) return;
    if (event.pointerType === "mouse") return;
    clearTimeout(documentHoldTimer);
    documentHoldStart = { x: event.clientX, y: event.clientY };
    documentHoldTimer = setTimeout(() => {
      heldDocumentId = row.dataset.documentDrag;
      row.classList.add("picked-up");
      document.querySelectorAll("[data-document-folder]").forEach((folder) => folder.classList.add("awaiting-drop"));
      if (navigator.vibrate) navigator.vibrate(45);
      toast("Documento selezionato: trascinalo o tocca una cartella.", "info");
    }, 2000);
  });

  document.addEventListener("pointermove", (event) => {
    if (!documentHoldStart || heldDocumentId) return;
    if (Math.hypot(event.clientX - documentHoldStart.x, event.clientY - documentHoldStart.y) > 12) {
      clearTimeout(documentHoldTimer); documentHoldStart = null;
    }
  });

  ["pointerup", "pointercancel"].forEach((type) => document.addEventListener(type, () => {
    clearTimeout(documentHoldTimer); documentHoldTimer = null; documentHoldStart = null;
  }));

  document.addEventListener("dragstart", (event) => {
    const profileTrophy = event.target.closest("[data-profile-trophy-id]");
    if (profileTrophy) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/seemax-profile-trophy", profileTrophy.dataset.profileTrophyId);
      profileTrophy.classList.add("dragging");
      return;
    }
    const row = event.target.closest("[data-document-drag]");
    if (!row || event.target.closest("button,a,input,select,textarea")) { event.preventDefault(); return; }
    heldDocumentId = row.dataset.documentDrag;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/seemax-document", heldDocumentId);
    row.classList.add("dragging");
    document.querySelectorAll("[data-document-folder]").forEach((folder) => folder.classList.add("awaiting-drop"));
  });

  document.addEventListener("dragend", (event) => {
    const profileTrophy = event.target.closest("[data-profile-trophy-id]");
    if (profileTrophy) { profileTrophy.classList.remove("dragging"); return; }
    const row = event.target.closest("[data-document-drag]");
    if (row) row.classList.remove("dragging");
    document.querySelectorAll("[data-document-folder]").forEach((folder) => folder.classList.remove("awaiting-drop", "drag-over"));
    heldDocumentId = "";
  });

  document.addEventListener("dragover", (event) => {
    const profileTarget = event.target.closest("[data-profile-trophy-id]");
    if (profileTarget && Array.from(event.dataTransfer.types || []).includes("text/seemax-profile-trophy")) { event.preventDefault(); profileTarget.classList.add("drag-over"); return; }
    const folder = event.target.closest("[data-document-folder]");
    if (!folder) return;
    event.preventDefault(); folder.classList.add("drag-over");
  });

  document.addEventListener("dragleave", (event) => {
    const profileTarget = event.target.closest("[data-profile-trophy-id]");
    if (profileTarget) profileTarget.classList.remove("drag-over");
    const folder = event.target.closest("[data-document-folder]");
    if (folder) folder.classList.remove("drag-over");
  });

  document.addEventListener("drop", (event) => {
    const profileTarget = event.target.closest("[data-profile-trophy-id]");
    const draggedProfileId = event.dataTransfer.getData("text/seemax-profile-trophy");
    if (profileTarget && draggedProfileId) {
      event.preventDefault();
      const targetId = profileTarget.dataset.profileTrophyId;
      const from = profileBoardDraft.indexOf(draggedProfileId);
      const to = profileBoardDraft.indexOf(targetId);
      if (from >= 0 && to >= 0 && from !== to) { profileBoardDraft.splice(from, 1); profileBoardDraft.splice(to, 0, draggedProfileId); }
      updateProfileBoardDraft("", 0);
      return;
    }
    const folder = event.target.closest("[data-document-folder]");
    if (!folder) return;
    event.preventDefault();
    const folderId = folder.dataset.documentFolder || "";
    if (event.dataTransfer.files && event.dataTransfer.files[0]) {
      heldDocumentId = "";
      openDocument(null, folderId, event.dataTransfer.files[0]);
      return;
    }
    const documentId = event.dataTransfer.getData("text/seemax-document") || heldDocumentId;
    if (documentId) moveDocumentLocal(documentId, folderId);
  });

  async function saveAdminCommunicationForm(form, section, republish) {
    const payload = section === "WELCOME" ? collectWelcomeMessageForm(form) : collectPatchNotesForm(form);
    const publishNow = section === "PATCH_NOTES" ? true : republish;
    payload.republish = publishNow ? "SI" : "NO";
    setLoading(true, publishNow ? "Salvataggio e pubblicazione…" : "Salvataggio comunicazione…");
    try {
      const saved = await api.saveAdminContent(payload);
      state.data.adminContent = saved || state.data.adminContent || {};
      if (saved && saved.patchNotes) state.data.patchNotes = { ...saved.patchNotes, items: (saved.patchNotes.items || []).filter((item) => String(item.attivo || "SI").toUpperCase() !== "NO") };
      if (saved) {
        state.data.settings = { ...(state.data.settings || {}), admin_content_revision: Number(saved.revision || payload.expected_revision + 1) };
      }
      if (section === "PATCH_NOTES" && saved && saved.patchNotes) {
        const revision = Math.max(1, Number(saved.patchNotes.publication_revision || 1));
        state.data.messageState = {
          ...(state.data.messageState || {}),
          patch_seen_revision: Math.min(Number((state.data.messageState || {}).patch_seen_revision || 0), revision - 1),
          patch_publication_revision: revision
        };
        try { localStorage.removeItem(messageSeenStorageKey("PATCH_NOTES")); } catch (error) { /* memoria locale facoltativa */ }
      }
      scheduleBootstrapCache();
      renderRoute();
      const label = section === "WELCOME" ? "Benvenuto Beta" : "Patch notes";
      toast(publishNow ? `${label} salvato e pubblicato.` : `${label} salvato senza nuova pubblicazione.`);
      if (section === "PATCH_NOTES" && saved && saved.patchNotes && messageEnabled(saved.patchNotes.enabled, false)) {
        setTimeout(() => showPatchNotesMessage(true), 180);
      }
    } catch (error) {
      if (String(error.message || "").includes("CONFLICT_RECORD")) {
        toast("Le comunicazioni sono state modificate da un altro amministratore. Ricarico i dati aggiornati.", "danger");
        try { await loadAll(false, { force: true }); renderRoute(); } catch (refreshError) { /* mantiene la vista corrente */ }
      } else toast(error.message, "danger");
    } finally { setLoading(false); }
  }

  document.addEventListener("submit", async (event) => {
    if (event.target.id === "loginForm") {
      event.preventDefault();
      $("loginError").textContent = "";
      setLoading(true, "Verifica accesso…");
      try { await api.login($("loginUsername").value, $("loginKey").value); await showApp({ forceFresh: false }); }
      catch (error) { $("loginError").textContent = error.message; }
      finally { setLoading(false); }
      return;
    }
    if (event.target.id === "documentFolderForm") {
      event.preventDefault();
      const name = String(event.target.elements.folder_name.value || "").trim();
      if (!name) return;
      const library = documentLibrary();
      library.folders.push({ id: `folder-${Date.now().toString(36)}`, name, createdAt: new Date().toISOString() });
      saveDocumentLibrary(library);
      closeModal(); renderRoute(); toast("Cartella creata sul dispositivo.");
      return;
    }
    if (event.target.id === "inventoryAdjustmentForm") {
      event.preventDefault();
      const form = event.target;
      const payload = serializeForm(form);
      payload.request_token = form.dataset.requestToken || newRequestToken();
      if (!String(payload.descrizione || "").trim()) { toast("Inserisci una descrizione del movimento.", "danger"); return; }
      const product = (state.data.products || []).find((item) => String(item.id) === String(payload.product_id));
      const inventoryProgressId = startInventoryProgress(payload, product);
      updateSaveProgress(inventoryProgressId, "Movimento magazzino in background…");
      closeModal();
      try {
        const result = await api.adjustInventory(payload);
        const savedInventoryProduct = result.product || product || {};
        completeBackgroundProgress(inventoryProgressId, { ...payload, product_name: savedInventoryProduct.nome || (product || {}).nome, unit_label: productInventoryUnit(savedInventoryProduct, payload.quantita) });
        if (result.product) replaceLocalEntity("products", result.product);
        else if (Array.isArray(result.products)) {
          state.data.products = result.products;
          updateLocalDashboard();
          scheduleBootstrapCache();
        }
        if (result.movement) {
          state.data.movements ||= [];
          const movementIndex = state.data.movements.findIndex((item) => String(item.id) === String(result.movement.id));
          if (movementIndex >= 0) state.data.movements[movementIndex] = { ...state.data.movements[movementIndex], ...result.movement };
          else state.data.movements.push(result.movement);
          state.data.movements.sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));
          state.data.movements = state.data.movements.slice(0, 100);
        }
        requestRouteRender();
        celebrateSuccess(payload.operazione === "CARICO" ? "📥" : "📤", payload.operazione === "CARICO" ? "Carico registrato" : "Scarico registrato", `${Number(payload.quantita || 0)} ${productInventoryUnit(savedInventoryProduct, payload.quantita)} · ${String(payload.descrizione || "").trim()}`);
      } catch (error) {
        failBackgroundProgress(inventoryProgressId, { ...payload, product_name: (product || {}).nome }, error);
        toast(`${error.message} La giacenza visualizzata non è stata modificata.`, "danger");
      }
      return;
    }
    if (event.target.id === "profileForm") {
      event.preventDefault();
      const form = event.target;
      if (form.photoJob || form.dataset.saving === "1") return;
      form.dataset.saving = "1";
      const photoDraft = form.photoDraft;
      const description = String(form.elements.descrizione_profilo.value || "").trim();
      setLoading(true, "Salvataggio profilo…");
      try {
        const saved = await api.saveProfile({
          nome_profilo: String(event.target.elements.nome_profilo.value || "").trim(),
          descrizione_profilo: description,
          tema_profilo: event.target.elements.tema_profilo.value,
          colore_profilo: event.target.elements.colore_profilo.value,
          icona_profilo: form.elements.icona_profilo.value,
          ...(photoDraft === undefined ? {} : { foto_profilo: photoDraft })
        });
        if (photoDraft && saved.foto_profilo_rev) profilePhotoCache.set(saved.foto_profilo_rev, photoDraft);
        applySavedProfile(saved);
        closeModal(); go("profile");
        celebrateSuccess("✨", "Profilo personalizzato", "Le modifiche al tuo profilo sono state salvate.");
      } catch (error) { toast(error.message, "danger"); }
      finally { delete form.dataset.saving; setLoading(false); }
      return;
    }
    if (event.target.id === "profileBoardForm") {
      event.preventDefault();
      setLoading(true, "Salvataggio bacheca…");
      try {
        const saved = await api.saveProfile({ bacheca_trofei_json: JSON.stringify(profileBoardDraft) });
        applySavedProfile(saved);
        closeModal(); go("profile");
        celebrateSuccess("🏅", "Bacheca aggiornata", profileBoardDraft.length ? "I trofei scelti sono stati salvati nel nuovo ordine." : "La bacheca è stata salvata completamente vuota.");
      } catch (error) { toast(error.message, "danger"); }
      finally { setLoading(false); }
      return;
    }
    if (event.target.matches(".entity-form")) { event.preventDefault(); await saveEntity(event.target); return; }
    if (event.target.id === "welcomeMessageForm") {
      event.preventDefault();
      await saveAdminCommunicationForm(event.target, "WELCOME", String(event.submitter && event.submitter.value || "save") === "republish");
      return;
    }
    if (event.target.id === "patchNotesForm") {
      event.preventDefault();
      await saveAdminCommunicationForm(event.target, "PATCH_NOTES", String(event.submitter && event.submitter.value || "save") === "republish");
      return;
    }
    if (event.target.id === "maintenanceSettings") {
      event.preventDefault();
      if (!api.isAdmin()) return;
      await window.SeemaxMaintenance.submit(event.target);
      return;
    }
    if (event.target.id === "settingsForm") {
      event.preventDefault();
      try {
        const values = serializeForm(event.target);
        values.expected_settings_revision = Number((state.data.settings || {}).settings_revision || 0);
        const savedSettings = await api.saveSettings(values);
        delete values.expected_settings_revision;
        state.data.settings = { ...(state.data.settings || {}), ...values, ...(savedSettings || {}) };
        updateLocalDashboard();
        scheduleBootstrapCache();
        renderRoute();
        setConnectionState();
        toast("Impostazioni salvate.");
      }
      catch (error) {
        if (String(error.message || "").includes("CONFLICT_RECORD")) {
          toast("Le impostazioni sono state modificate da un altro amministratore. Dati aggiornati: verifica e salva nuovamente.", "danger");
          try { await loadAll(false); renderRoute(); } catch (refreshError) { /* mantiene la vista corrente */ }
        } else toast(error.message, "danger");
      }
    }
  });

  $("logoutButton").addEventListener("click", () => {
    if (hasActiveUploads() || hasActiveDatabaseOperations()) { toast("Attendi la conferma delle operazioni in corso prima di uscire.", "danger"); uploadState.expanded = true; renderUploadCenter(); renderSaveProgressCenter(); return; }
    const maintenanceSession = Number.isSafeInteger(api.getSession()?.maintenanceRevision);
    api.logout(); state.data = null; state.practiceLayout = "";
    if (maintenanceSession) { location.replace("maintenance.html"); return; }
    showLogin();
  });
  $("quickAddButton").addEventListener("click", () => openPracticeTypeChooser());
  function setSidebarOpen(open, restoreFocus = false) {
    const mobile = window.matchMedia("(max-width: 900px)").matches;
    const visible = !!open && mobile;
    $("sidebar").classList.toggle("open", visible);
    document.querySelector(".workspace").inert = visible;
    $("sidebar").inert = mobile && !visible;
    $("sidebar").setAttribute("aria-hidden", String(mobile && !visible));
    $("sidebarBackdrop").hidden = !visible;
    $("openSidebar").setAttribute("aria-expanded", String(visible));
    document.body.classList.toggle("sidebar-open", visible);
    if (visible && !tutorialState.active) $("closeSidebar").focus({ preventScroll: true });
    else if (restoreFocus && mobile) $("openSidebar").focus({ preventScroll: true });
  }
  $("openSidebar").addEventListener("click", () => setSidebarOpen(true));
  $("closeSidebar").addEventListener("click", () => setSidebarOpen(false, true));
  $("sidebarBackdrop").addEventListener("click", () => setSidebarOpen(false, true));
  window.matchMedia("(max-width: 900px)").addEventListener("change", () => setSidebarOpen(false));
  setSidebarOpen(false);
  document.addEventListener("visibilitychange", () => { if (document.hidden) hideUserCredential(); });
  window.addEventListener("pagehide", hideUserCredential);
  window.addEventListener("blur", hideUserCredential);
  $("globalSearch").addEventListener("keydown", (event) => { if (event.key === "Enter") searchEverywhere(event.currentTarget.value); });
  $("globalSearch").addEventListener("input", (event) => {
    if (["practices", "clients", "catalog", "documents", "activities", "users"].includes(state.route)) {
      state.search = event.target.value;
      if (state.route === "practices") state.practicePage = 1;
      if (state.route === "clients") state.clientPage = 1;
      renderRoute();
    }
  });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") { if (tutorialState.active) stopTutorial(false); else closeModal(); setSidebarOpen(false); } if (tutorialState.active && event.key === "ArrowRight") moveTutorial(1); if (tutorialState.active && event.key === "ArrowLeft") moveTutorial(-1); });
  window.addEventListener("resize", () => { if (tutorialState.active) positionTutorialSpotlight(tutorialState.steps[tutorialState.index].selector); });
  window.addEventListener("hashchange", () => { if (api.getSession()) go(location.hash.replace("#", "") || "dashboard", false); });
  window.addEventListener("online", () => {
    if (state.offlinePlannerOnly) { setConnectionState(); toast("Connessione ripristinata. Puoi continuare il preventivo oppure accedere al sistema online.", "info"); return; }
    if (!api.getSession()) return;
    window.setTimeout(() => { void refreshSharedData({ reason: "rete nuovamente disponibile", announce: true }); }, 350);
  });
  window.addEventListener("offline", () => {
    clearConnectionRetry();
    setConnectionState();
  });
  window.addEventListener("pagehide", () => {
    pageHiddenAt = Date.now();
    clearConnectionRetry();
    clearTimeout(inventoryPollTimer);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pageHiddenAt = Date.now();
      clearConnectionRetry();
      clearTimeout(inventoryPollTimer);
      return;
    }
    scheduleInventoryPoll();
    if (!api.getSession()) return;
    const hiddenFor = pageHiddenAt ? Date.now() - pageHiddenAt : 0;
    pageHiddenAt = 0;
    /* Il piccolo ritardo consente a Wi-Fi/4G/5G di riattivarsi prima della
       richiesta. Il rendering resta differito se l'utente ha un modulo aperto. */
    if (hiddenFor >= 2500 || Date.now() - lastResumeSyncAt > 60000) {
      window.setTimeout(() => { void refreshSharedData({ reason: "ritorno dal background" }); }, 700);
    }
  });
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted || !api.getSession()) return;
    window.setTimeout(() => { void refreshSharedData({ reason: "ripristino pagina dalla memoria" }); }, 450);
  });
  window.addEventListener("seemax:practice-created", async (event) => {
    const detail = event.detail || {};
    const practice = detail.practice || null;
    if (practice && !isLocalPlannerPractice(practice)) replaceLocalEntity("practices", practice);
    if (practice) state.practiceQuery = String(practice.numero || "");
    state.practicePage = 1;
    if (detail.localOnly || isLocalPlannerPractice(practice)) {
      toast("Pratica conservata localmente: completa l'anagrafica per inviarla.", "warning");
      return;
    }
    celebrateSuccess("📋", "Pratica creata dal Planner", `${state.practiceQuery || "La nuova pratica"} è stata inserita e collegata al preventivo.`);
    toast("Pratica inserita nel database senza interrompere il preventivo in lavorazione.");
  });
  window.addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); installPrompt = event; $("installAppButton").classList.remove("is-hidden"); });
  $("installAppButton").addEventListener("click", async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $("installAppButton").classList.add("is-hidden"); });

  async function boot() {
    if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
    const ready = await window.SeemaxMaintenance.enterSuite();
    if (!ready) return;
    window.SeemaxSuite = { requestPracticeImport };
    if (isInstalledApp() && navigator.onLine === false) {
      openOfflinePlanner();
      await window.SeemaxLaunchIntro?.playOnce();
      return;
    }
    const navigation = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    const manualReload = navigation ? navigation.type === "reload" : !!(performance.navigation && performance.navigation.type === 1);
    if (api.getSession()) {
      await showApp({ forceFresh: manualReload, opening: true });
    } else {
      showLogin();
      await window.SeemaxLaunchIntro?.playOnce();
    }
  }

  boot();
  scheduleInventoryPoll();
})();
