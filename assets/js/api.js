(function () {
  "use strict";

  const config = window.SEEMAX_APP_CONFIG;
  const demo = window.SeemaxDemoStore;
  const LOCAL_ACTIVITIES_KEY = "SEEMAX_MANAGEMENT_LOCAL_ACTIVITIES_V2";
  const LEGACY_LOCAL_ACTIVITIES_KEY = "SEEMAX_MANAGEMENT_LOCAL_ACTIVITIES_V1";
  const BOOTSTRAP_CACHE_PREFIX = "SEEMAX_MANAGEMENT_BOOTSTRAP_";
  const BOOTSTRAP_LATEST_PREFIX = "SEEMAX_MANAGEMENT_BOOTSTRAP_LATEST_";
  const BOOTSTRAP_CACHE_STALE_AFTER_MS = 12 * 60 * 60 * 1000;
  const DEMO_FIRST_ACCESS_PREFIX = "SEEMAX_MANAGEMENT_DEMO_ACCESSED_V1_";
  const POST_MESSAGE_GRACE_MS = 2600;
  const MUTATION_POST_GRACE_MS = 700;
  const MUTATION_POLL_INTERVAL_MS = 500;
  const MUTATION_STATUS_WAIT_MS = 2500;
  const LATE_POST_MESSAGE_WINDOW_MS = 30000;
  const MANAGEMENT_BRIDGE_CHANNEL = "seemax-management-rpc-v1";
  const MANAGEMENT_BRIDGE_READY_TIMEOUT_MS = 8000;
  const MANAGEMENT_BRIDGE_RETRY_DELAY_MS = 60000;
  let session = demo.getSession();
  let verifiedRevision = null;
  let online = !!config.demoMode;
  let lastConnectionSuccessAt = config.demoMode ? Date.now() : 0;
  let lastConnectionFailureAt = 0;
  let serverVersion = "";
  let bootstrapPromise = null;
  let lastPerformance = null;
  const managementBridge = {
    iframe: null,
    peer: null,
    nonce: "",
    origin: "",
    ready: false,
    readyPromise: null,
    readyResolve: null,
    readyReject: null,
    readyTimer: 0,
    disabledUntil: 0,
    pending: new Map()
  };

  function bridgeToken() {
    try {
      const bytes = new Uint32Array(4);
      crypto.getRandomValues(bytes);
      return Array.from(bytes).map((value) => value.toString(36)).join("-");
    } catch (error) { return `${uid("bridge")}-${uid("nonce")}`; }
  }

  function isGoogleBridgeOrigin(origin) {
    return /^https:\/\/(?:script\.google\.com|[A-Za-z0-9.-]+\.googleusercontent\.com)$/.test(String(origin || ""));
  }

  function bridgeFailure(message, code, sent = false) {
    const error = new Error(message);
    error.code = code || "BRIDGE_UNAVAILABLE";
    error.transient = code !== "BRIDGE_SERVER_ERROR";
    error.bridgeSent = sent;
    return error;
  }

  function rejectBridgePending(error) {
    managementBridge.pending.forEach((entry) => {
      clearTimeout(entry.timer);
      entry.reject(error);
    });
    managementBridge.pending.clear();
  }

  function resetManagementBridge(error, disable = true) {
    clearTimeout(managementBridge.readyTimer);
    if (managementBridge.readyReject && error) managementBridge.readyReject(error);
    rejectBridgePending(error || bridgeFailure("Ponte nativo reimpostato.", "BRIDGE_RESET"));
    if (managementBridge.iframe) managementBridge.iframe.remove();
    managementBridge.iframe = null;
    managementBridge.peer = null;
    managementBridge.nonce = "";
    managementBridge.origin = "";
    managementBridge.ready = false;
    managementBridge.readyPromise = null;
    managementBridge.readyResolve = null;
    managementBridge.readyReject = null;
    managementBridge.readyTimer = 0;
    if (disable) managementBridge.disabledUntil = Date.now() + MANAGEMENT_BRIDGE_RETRY_DELAY_MS;
  }

  function insideBridge(source, outer) {
    // HtmlService può eseguire lo script in un secondo iframe Google.
    try {
      for (let frame = source; frame; frame = frame.parent) {
        if (frame === outer) return true;
        if (frame.parent === frame) break;
      }
    } catch (_) { /* finestra rimossa durante il caricamento */ }
    return false;
  }

  function handleManagementBridgeMessage(event) {
    const data = event.data || {};
    if (!managementBridge.iframe || !event.source) return;
    if (data.channel !== MANAGEMENT_BRIDGE_CHANNEL || data.nonce !== managementBridge.nonce) return;
    if (data.type === "ready") {
      if (managementBridge.ready || !isGoogleBridgeOrigin(event.origin) ||
          !insideBridge(event.source, managementBridge.iframe.contentWindow)) return;
      if (String(data.version || "").indexOf(String(config.version || "")) < 0) {
        resetManagementBridge(bridgeFailure("Il ponte Apps Script non è aggiornato alla versione del frontend.", "BRIDGE_VERSION_MISMATCH"));
        return;
      }
      managementBridge.peer = event.source;
      managementBridge.origin = event.origin;
      managementBridge.ready = true;
      clearTimeout(managementBridge.readyTimer);
      if (managementBridge.readyResolve) managementBridge.readyResolve(true);
      managementBridge.readyResolve = null;
      managementBridge.readyReject = null;
      return;
    }
    if (data.type !== "response" || !managementBridge.ready || event.source !== managementBridge.peer || event.origin !== managementBridge.origin) return;
    const entry = managementBridge.pending.get(String(data.id || ""));
    if (!entry) return;
    managementBridge.pending.delete(String(data.id || ""));
    clearTimeout(entry.timer);
    const payload = data.payload && typeof data.payload === "object" ? data.payload : { ok: true, value: data.payload };
    if (payload.ok === false) {
      window.SeemaxMaintenance?.noticeBlockedResponse(payload);
      const failure = bridgeFailure(payload.error || "Operazione non riuscita.", "BRIDGE_SERVER_ERROR", true);
      failure.payload = payload;
      entry.reject(failure);
    } else entry.resolve(payload);
  }

  window.addEventListener("message", handleManagementBridgeMessage);

  function ensureManagementBridge() {
    if (config.demoMode || !isConfigured()) return Promise.reject(bridgeFailure("Ponte nativo non configurato.", "BRIDGE_UNAVAILABLE"));
    if (managementBridge.ready && managementBridge.iframe && managementBridge.iframe.isConnected) return Promise.resolve(true);
    if (managementBridge.readyPromise) return managementBridge.readyPromise;
    if (Date.now() < managementBridge.disabledUntil) return Promise.reject(bridgeFailure("Ponte nativo temporaneamente non disponibile.", "BRIDGE_COOLDOWN"));
    managementBridge.nonce = bridgeToken();
    const iframe = document.createElement("iframe");
    iframe.hidden = true;
    iframe.setAttribute("aria-hidden", "true");
    iframe.name = `seemax-native-bridge-${managementBridge.nonce}`;
    const url = new URL(config.appsScriptUrl);
    url.searchParams.set("action", "management_bridge");
    url.searchParams.set("parent_origin", String(window.location.origin || ""));
    url.searchParams.set("bridge_nonce", managementBridge.nonce);
    url.searchParams.set("v", String(config.version || ""));
    iframe.src = url.toString();
    managementBridge.iframe = iframe;
    managementBridge.readyPromise = new Promise((resolve, reject) => {
      managementBridge.readyResolve = resolve;
      managementBridge.readyReject = reject;
      managementBridge.readyTimer = setTimeout(() => {
        resetManagementBridge(bridgeFailure("Il ponte Apps Script non ha risposto in tempo.", "BRIDGE_READY_TIMEOUT"));
      }, MANAGEMENT_BRIDGE_READY_TIMEOUT_MS);
    });
    document.body.appendChild(iframe);
    return managementBridge.readyPromise;
  }

  function warmManagementBridge() {
    ensureManagementBridge().catch(() => {});
  }

  function resumeConnectivity(reason) {
    if (config.demoMode || !isConfigured()) return;
    /* Gli iframe cross-origin possono restare formalmente connessi ma non più
       rispondere dopo la sospensione della scheda su Android/iOS. Ricreare il
       ponte al risveglio è sicuro: le mutazioni già inviate vengono recuperate
       tramite lo stesso requestId idempotente prima di qualsiasi fallback. */
    if (managementBridge.iframe || managementBridge.readyPromise || managementBridge.pending.size) {
      resetManagementBridge(bridgeFailure(`Ponte riattivato${reason ? `: ${reason}` : "."}`, "BRIDGE_RESUME", true), false);
    }
    managementBridge.disabledUntil = 0;
    if (typeof navigator === "undefined" || navigator.onLine !== false) warmManagementBridge();
  }

  async function callManagementBridge(action, values, requestId, timeoutMs) {
    await ensureManagementBridge();
    const started = Date.now();
    const id = uid("bridge-call");
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        managementBridge.pending.delete(id);
        reject(bridgeFailure("La conferma del ponte nativo non è arrivata in tempo.", "BRIDGE_TIMEOUT", true));
      }, Math.max(10000, Number(timeoutMs || 60000)));
      managementBridge.pending.set(id, {
        timer,
        resolve: (payload) => {
          payload.__seemax_transport = {
            mode: "native_bridge",
            bridge_wait_ms: Date.now() - started,
            post_wait_ms: Date.now() - started,
            fallback_triggered: false
          };
          resolve(payload);
        },
        reject
      });
      try {
        managementBridge.peer.postMessage({
          channel: MANAGEMENT_BRIDGE_CHANNEL,
          nonce: managementBridge.nonce,
          type: "request",
          id,
          request: {
            action,
            requestId,
            params: { ...authParams(), ...(values || {}), requestId }
          }
        }, managementBridge.origin);
      } catch (error) {
        clearTimeout(timer);
        managementBridge.pending.delete(id);
        reject(bridgeFailure("Invio al ponte nativo non riuscito.", "BRIDGE_SEND_ERROR", false));
      }
    });
  }

  function readLocal(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
    catch (error) { return fallback; }
  }

  function writeLocal(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    return value;
  }

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function localActivitiesKey() {
    return `${LOCAL_ACTIVITIES_KEY}_${String((session || {}).username || "offline")}`;
  }
  function localActivities() {
    const key = localActivitiesKey();
    const current = readLocal(key, null);
    if (Array.isArray(current)) return current;
    const legacy = readLocal(LEGACY_LOCAL_ACTIVITIES_KEY, []);
    if (Array.isArray(legacy) && legacy.length) {
      writeLocal(key, legacy);
      localStorage.removeItem(LEGACY_LOCAL_ACTIVITIES_KEY);
      return legacy;
    }
    return [];
  }
  function setLocalActivities(rows) { return writeLocal(localActivitiesKey(), rows || []); }
  function upsertLocalActivity(record) {
    const rows = localActivities();
    const value = { ...record, id: record.id || uid("act"), aggiornatoIl: new Date().toISOString() };
    const index = rows.findIndex((row) => String(row.id) === String(value.id));
    if (index >= 0) rows[index] = { ...rows[index], ...value }; else rows.unshift(value);
    setLocalActivities(rows);
    return value;
  }
  function removeLocalActivity(id) {
    const before = localActivities();
    setLocalActivities(before.filter((row) => String(row.id) !== String(id)));
    return { ok: true };
  }

  function applyPending(data) { return data || {}; }

  function isConfigured() {
    return !config.demoMode && /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(config.appsScriptUrl || "");
  }

  function transportError(message, code) {
    const error = new Error(message);
    error.code = code || "NETWORK_ERROR";
    error.transient = true;
    return error;
  }

  function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

  function markConnectionSuccess() {
    lastConnectionSuccessAt = Date.now();
    online = true;
  }

  function markConnectionFailure(requestStartedAt) {
    lastConnectionFailureAt = Date.now();
    /* Una richiesta avviata prima di un collegamento riuscito non deve poter
       riportare l'intera applicazione offline quando termina in ritardo dopo
       la sospensione del browser mobile. */
    if (!lastConnectionSuccessAt || lastConnectionSuccessAt <= Number(requestStartedAt || 0)) online = false;
  }

  function captureMutationPerformance(action, result, clientStarted, error = null, transport = {}) {
    const backend = result && result.performance ? result.performance : null;
    const clientTotalMs = Math.max(0, Date.now() - Number(clientStarted || Date.now()));
    const backendTotalMs = Number(backend && backend.total_ms || 0);
    lastPerformance = {
      action: String(action || "mutation"),
      observedAt: new Date().toISOString(),
      ok: !error,
      client_total_ms: clientTotalMs,
      backend_total_ms: backendTotalMs,
      transport_overhead_ms: Math.max(0, clientTotalMs - backendTotalMs),
      transport_mode: String(transport.mode || (error ? "error" : "unknown")),
      bridge_wait_ms: Number(transport.bridge_wait_ms || 0),
      bridge_fallback: transport.bridge_fallback === true,
      bridge_error: String(transport.bridge_error || ""),
      post_wait_ms: Number(transport.post_wait_ms || 0),
      iframe_load_ms: Number(transport.iframe_load_ms || 0),
      late_message_ms: Number(transport.late_message_ms || 0),
      status_poll_count: Number(transport.status_poll_count || 0),
      status_poll_ms: Number(transport.status_poll_ms || 0),
      status_server_wait_ms: Number(transport.status_server_wait_ms || 0),
      fallback_triggered: transport.fallback_triggered === true,
      retry_post: transport.retry_post === true,
      lock_wait_ms: Number(backend && backend.lock_wait_ms || 0),
      lock_hold_ms: Number(backend && backend.lock_hold_ms || 0),
      totals_ms: backend && backend.totals_ms || {},
      events: backend && Array.isArray(backend.events) ? backend.events : [],
      error: error ? String(error.message || error) : ""
    };
    if (config.performanceDiagnostics && window.console && typeof console.info === "function") {
      console.info("[SEEMAX PERFORMANCE]", {
        action: lastPerformance.action,
        client_total_ms: lastPerformance.client_total_ms,
        backend_total_ms: lastPerformance.backend_total_ms,
        transport_overhead_ms: lastPerformance.transport_overhead_ms,
        transport_mode: lastPerformance.transport_mode,
        bridge_wait_ms: lastPerformance.bridge_wait_ms,
        bridge_fallback: lastPerformance.bridge_fallback,
        bridge_error: lastPerformance.bridge_error,
        post_wait_ms: lastPerformance.post_wait_ms,
        iframe_load_ms: lastPerformance.iframe_load_ms,
        late_message_ms: lastPerformance.late_message_ms,
        status_poll_count: lastPerformance.status_poll_count,
        status_poll_ms: lastPerformance.status_poll_ms,
        status_server_wait_ms: lastPerformance.status_server_wait_ms,
        fallback_triggered: lastPerformance.fallback_triggered,
        lock_wait_ms: lastPerformance.lock_wait_ms,
        lock_hold_ms: lastPerformance.lock_hold_ms,
        totals_ms: lastPerformance.totals_ms,
        ok: lastPerformance.ok
      });
      if (lastPerformance.events.length && typeof console.table === "function") console.table(lastPerformance.events);
    }
    return lastPerformance;
  }

  function getLastPerformance() {
    return lastPerformance ? JSON.parse(JSON.stringify(lastPerformance)) : null;
  }

  async function retryRead(operation, attempts = 2) {
    let lastError = null;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try { return await operation(attempt); }
      catch (error) {
        lastError = error;
        if (!error || error.transient !== true || attempt === attempts - 1) throw error;
        await wait(500 + attempt * 900);
      }
    }
    throw lastError;
  }

  function jsonp(action, params = {}, timeout = 45000) {
    return new Promise((resolve, reject) => {
      if (!isConfigured()) return reject(new Error("URL Apps Script non configurato."));
      const requestStartedAt = Date.now();
      const callback = "__SEEMAX_MGMT_CB_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
      const script = document.createElement("script");
      const query = new URLSearchParams({ action, callback, t: String(Date.now()) });
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) query.set(key, typeof value === "string" ? value : JSON.stringify(value));
      });
      const cleanup = () => {
        clearTimeout(timer);
        delete window[callback];
        script.remove();
      };
      const timer = setTimeout(() => { cleanup(); markConnectionFailure(requestStartedAt); reject(transportError("Il database non ha risposto in tempo.", "TIMEOUT")); }, timeout);
      window[callback] = (response) => {
        cleanup();
        markConnectionSuccess();
        window.SeemaxMaintenance?.noticeBlockedResponse(response);
        if (response && response.ok !== false) resolve(response);
        else reject(new Error((response && response.error) || "Operazione non riuscita."));
      };
      script.onerror = () => { cleanup(); markConnectionFailure(requestStartedAt); reject(transportError("Impossibile raggiungere Google Apps Script.", "NETWORK_ERROR")); };
      script.src = config.appsScriptUrl + "?" + query.toString();
      document.head.appendChild(script);
    });
  }

  function authParams() {
    return session ? { agent_username: session.username, agent_key: session.key,
      ...(verifiedRevision !== null ? { maintenance_revision: verifiedRevision } : {}) } : {};
  }

  function bootstrapCacheKey() {
    return BOOTSTRAP_CACHE_PREFIX + String(config.version || "unknown") + "_" + String((session || {}).username || "anonymous");
  }
  function bootstrapLatestCacheKey() {
    return BOOTSTRAP_LATEST_PREFIX + String((session || {}).username || "anonymous");
  }
  function stripPersistedTransportFields(data) {
    const copy = { ...(data || {}) };
    const fields = ["__notifications", "__sync_state", "__sync_started_at", "__sync_new_record", "__sync_error", "nuova_pratica", "recovery_request_token", "cliente_display", "agente_display"];
    ["clients", "practices", "documents", "products", "users"].forEach((entity) => {
      if (!Array.isArray(copy[entity])) return;
      copy[entity] = copy[entity].map((source) => {
        const row = { ...(source || {}) };
        fields.forEach((field) => delete row[field]);
        return row;
      });
    });
    if (session && !isAdmin()) ["practices", "documents"].forEach(entity => {
      if (Array.isArray(copy[entity])) copy[entity] = copy[entity].filter(row => String(row.agent_username || "") === String(session.username || ""));
    });
    return copy;
  }
  function newestCompatibleBootstrapCache() {
    const username = String((session || {}).username || "anonymous");
    const candidates = [readLocal(bootstrapCacheKey(), null), readLocal(bootstrapLatestCacheKey(), null)];
    try {
      const suffix = `_${username}`;
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index) || "";
        if (key.startsWith(BOOTSTRAP_CACHE_PREFIX) && key.endsWith(suffix)) candidates.push(readLocal(key, null));
      }
    } catch (error) { /* l'accesso alla cache può essere limitato dal browser */ }
    return candidates.filter((item) => item && item.data).sort((left, right) => Number(right.savedAt || 0) - Number(left.savedAt || 0))[0] || null;
  }
  function bootstrapCacheInfo() {
    const cached = newestCompatibleBootstrapCache();
    if (!cached || !cached.data) return { data: null, savedAt: 0, ageMs: Infinity, stale: true };
    const savedAt = Number(cached.savedAt || 0);
    const ageMs = Math.max(0, Date.now() - savedAt);
    return {
      data: applyPending(stripPersistedTransportFields(cached.data)),
      savedAt,
      ageMs,
      stale: ageMs > BOOTSTRAP_CACHE_STALE_AFTER_MS
    };
  }
  function cachedBootstrap(maxAgeMs) {
    const cached = bootstrapCacheInfo();
    if (!cached.data) return null;
    /* Senza un limite esplicito restituiamo anche una copia datata: serve
       esclusivamente come rete di sicurezza mentre il collegamento mobile si
       riattiva. Il bootstrap remoto parte comunque immediatamente. */
    if (Number.isFinite(Number(maxAgeMs)) && cached.ageMs > Number(maxAgeMs)) return null;
    return cached.data;
  }
  function saveBootstrapCache(data) {
    const clean = stripPersistedTransportFields(data);
    const entry = { savedAt: Date.now(), data: clean };
    try {
      writeLocal(bootstrapCacheKey(), entry);
      writeLocal(bootstrapLatestCacheKey(), entry);
    } catch (error) { /* cache opzionale */ }
    return data;
  }

  async function login(username, key) {
    let user;
    if (config.demoMode) {
      user = demo.login(username, key);
      const marker = DEMO_FIRST_ACCESS_PREFIX + String(user.username || username || "");
      user = { ...user, firstAccess: localStorage.getItem(marker) !== "1", primo_accesso: localStorage.getItem(marker) !== "1" };
      localStorage.setItem(marker, "1");
    }
    else {
      const response = await retryRead((attempt) => jsonp("management_login", { agent_username: username, agent_key: key }, attempt ? 75000 : 45000), 2);
      serverVersion = String(response.version || serverVersion || "");
      const firstAccess = response.first_access === true || response.user && response.user.primo_accesso === true;
      user = { ...response.user, username, key, firstAccess, primo_accesso: firstAccess, authenticatedAt: new Date().toISOString() };
    }
    session = user;
    demo.setSession(user);
    if (!config.demoMode) warmManagementBridge();
    return user;
  }

  function logout() {
    verifiedRevision = null;
    session = null;
    demo.setSession(null);
  }

  async function ping() {
    if (config.demoMode) return { ok: true, mode: "demo" };
    const response = await retryRead((attempt) => jsonp("ping", verifiedRevision !== null ? authParams() : {}, attempt ? 60000 : 30000), 2);
    serverVersion = String(response.version || serverVersion || "");
    if (response.ok) markConnectionSuccess();
    return response;
  }

  async function health() {
    if (config.demoMode) return { ok: true, mode: "demo", version: config.version, elapsed_ms: 0 };
    const response = await retryRead((attempt) => jsonp("management_health", authParams(), attempt ? 90000 : 55000), 2);
    serverVersion = String(response.version || serverVersion || "");
    if (response.ok) markConnectionSuccess();
    return response;
  }

  let inventoryRevision = -1, inventoryEpoch = 0, inventoryPromise = null;
  const inventoryKnown = new Map();
  function consumeInventory(response, source = "server") {
    const update = response && response.inventory;
    if (!update || !Array.isArray(update.products)) return response;
    const revision = Number(update.revision || 0);
    const changed = [];
    update.products.forEach(row => {
      if (!row || !row.id) return;
      const current = inventoryKnown.get(String(row.id));
      if (current && Number(row.record_version || 0) < Number(current.record_version || 0)) return;
      const value = { id:row.id, giacenza_attuale:Number(row.giacenza_attuale || 0), stato_giacenza:row.stato_giacenza || "", record_version:Number(row.record_version || 0), aggiornatoIl:row.aggiornatoIl || "" };
      if (current && Object.keys(value).every(key => current[key] === value[key])) return;
      inventoryKnown.set(String(row.id), value);changed.push(value);
    });
    /* Una mutazione contiene solo i prodotti coinvolti. Solo uno snapshot
       completo può avanzare il cursore di sincronizzazione: due risposte
       su prodotti diversi possono arrivare in ordine inverso. */
    if (update.complete === true) inventoryRevision = Math.max(inventoryRevision, revision);
    if (changed.length) {
      inventoryEpoch += 1;
      window.dispatchEvent(new CustomEvent("seemax:inventory-updated", {detail:{products:changed,revision,complete:update.complete===true,source}}));
    }
    return response;
  }
  function reconcileInventory(data, epochAtStart) {
    data.products = (data.products || []).map(row => {
      const known = inventoryKnown.get(String(row.id));
      const older = known && (Number(row.record_version || 0) < Number(known.record_version || 0) ||
        (inventoryEpoch > epochAtStart && Number(row.record_version || 0) === Number(known.record_version || 0)));
      return older ? { ...row, ...known } : row;
    });
    const meta = data.database_meta || {};
    const revision = Number(meta.inventory_revision || 0);
    consumeInventory({inventory:{revision,complete:!meta.inventory_pending,products:data.products}});
    return data;
  }
  async function inventory(options = {}) {
    if (config.demoMode) return consumeInventory({ok:true,inventory:{revision:Date.now(),complete:true,products:demo.list("products")}});
    if (inventoryPromise) return inventoryPromise;
    const request = (async () => {
      const values={since_revision:String(inventoryRevision),force:options.force?"SI":"NO"};
      let response;
      try {
        response=await callManagementBridge("management_inventory",values,uid("inventory"),12000);
        delete response.__seemax_transport;
      } catch(error) {
        if(error && error.code==="BRIDGE_SERVER_ERROR")throw error;
        response=await jsonp("management_inventory",{...authParams(),...values},14000);
      }
      return consumeInventory(response);
    })();
    inventoryPromise=request;
    try{return await request;}finally{if(inventoryPromise===request)inventoryPromise=null;}
  }


  async function bootstrap(options = {}) {
    if (typeof options.onProgress === "function") options.onProgress(10, "Preparazione della richiesta…");
    if (config.demoMode) {
      const data = demo.bootstrap();
      const communications = demoAdminContent();
      data.database_meta = { loaded_at: new Date().toISOString(), inventory_source: "DEMO_LOCALE", products_count: (data.products || []).length };
      data.patchNotes = communications.patchNotes;
      if (isAdmin()) data.adminContent = communications;
      const local = localActivities();
      if (local.length) data.activities = local; else setLocalActivities(data.activities || []);
      if (typeof options.onProgress === "function") options.onProgress(100, "Dati dimostrativi pronti");
      return applyPending(data);
    }
    /* Anche un refresh forzato si accoda alla richiesta già attiva. Due
       bootstrap simultanei, frequenti al ritorno da background, consumano
       inutilmente Apps Script e possono completarsi in ordine inverso. */
    if (bootstrapPromise) return bootstrapPromise;
    const request = (async () => {
      const inventoryEpochAtStart = inventoryEpoch;
      if (typeof options.onProgress === "function") options.onProgress(24, "Connessione a Google Apps Script…");
      /* Durante la ripresa mobile usiamo un tentativo breve. Se la radio di
         rete non è ancora pronta, l'interfaccia conserva la cache e programma
         un nuovo controllo: non lascia il pulsante Riprova bloccato per oltre
         due minuti su due timeout consecutivi. */
      const response = options.recovery === true
        ? await jsonp("management_bootstrap", authParams(), 22000)
        : await retryRead((attempt) => jsonp("management_bootstrap", authParams(), attempt ? 90000 : 55000), 2);
      if (typeof options.onProgress === "function") options.onProgress(82, "Risposta ricevuta dal database…");
      serverVersion = String(response.version || serverVersion || "");
      if (serverVersion && !serverVersion.includes(String(config.version))) {
        const versionError = new Error(`Backend non aggiornato: atteso ${config.version}, ricevuto ${serverVersion}.`);
        versionError.code = "BACKEND_VERSION_MISMATCH";
        throw versionError;
      }
      const data = stripPersistedTransportFields(response.data);
      if (response.user && session) {
        session = { ...session, ...response.user, key: session.key };
        demo.setSession(session);
      }
      data.database_meta = response.database_meta || {};
      reconcileInventory(data, inventoryEpochAtStart);
      const local = localActivities();
      data.activities = local.length ? local : [];
      saveBootstrapCache(data);
      if (typeof options.onProgress === "function") options.onProgress(96, "Preparazione dell’interfaccia…");
      return applyPending(data);
    })();
    bootstrapPromise = request;
    try { return await request; }
    finally { if (bootstrapPromise === request) bootstrapPromise = null; }
  }

  async function list(entity) {
    if (config.demoMode) return demo.list(entity);
    const response = await retryRead((attempt) => jsonp("management_list", { ...authParams(), entity }, attempt ? 65000 : 40000), 2);
    return response.rows || [];
  }

  async function getUserCredential(username) {
    if (!isAdmin()) throw new Error("Funzione riservata all'amministratore.");
    const target = String(username || "").trim();
    if (!target) throw new Error("Seleziona un agente.");
    if (config.demoMode) {
      const user = demo.list("users").find((row) => String(row.username || "") === target);
      const account = (config.demoAccounts || []).find((row) => row.username === target);
      if (!user && !account) throw new Error("Agente non trovato.");
      return { username: target, credential: String(user?.chiave_id_agente || account?.key || "") };
    }
    try {
      // Lettura riservata: nessun JSONP, polling, bootstrap o cache locale della chiave.
      const response = await callManagementBridge("management_user_credential", { target_username: target }, uid("credential"), 30000);
      if (response.username !== target || typeof response.credential !== "string") throw new Error("Risposta credenziali non valida.");
      return { username: target, credential: response.credential };
    } catch (error) {
      if (error.code === "BRIDGE_SERVER_ERROR") throw error;
      throw new Error("Password non disponibile. Verifica che Apps Script sia aggiornato alla versione 2.26.0 e riprova online.");
    }
  }

  async function upsert(entity, record, options = {}) {
    if (entity === "activities") return upsertLocalActivity(record);
    const value = { ...record, id: record.id || uid(entity.slice(0, 3)), request_token: record.request_token || uid("save-req"), aggiornatoIl: new Date().toISOString() };
    if (config.demoMode) return demo.upsert(entity, value);
    if (typeof options.onPending === "function") options.onPending({ ...value, __sync_state: "PENDING", __sync_started_at: new Date().toISOString() });
    return remoteUpsert(entity, value, options);
  }

  async function remoteUpsert(entity, record, options = {}) {
    if (config.demoMode) return demo.upsert(entity, record);
    let value = { ...record };
    if (entity === "documents" && value.file_base64) {
      if (typeof options.onProgress === "function") options.onProgress("Trasferimento e registrazione del documento…");
      const fileBase64=value.file_base64;delete value.file_base64;
      const response=await postMutation("management_upload_and_save_document",{
        payload:JSON.stringify(value),filename:value.file_name||value.nome||"documento",
        mimeType:value.file_type||"application/octet-stream",fileBase64
      },{entity:"documents",requestToken:value.request_token,maxWait:180000});
      return response.row || {};
    }
    const response = await postMutation("management_upsert", { entity, payload: JSON.stringify(value) }, {
      entity,
      requestToken: value.request_token,
      maxWait: ["clients", "practices"].includes(entity) ? 150000 : 120000
    });
    const row = response.row || {};
    if (response.notifications) row.__notifications = response.notifications;
    return row;
  }

  async function remove(entity, id, expectedRecordVersion = 0) {
    if (entity === "activities") return removeLocalActivity(id);
    if (config.demoMode) return demo.remove(entity, id);
    const requestToken = uid("remove");
    return postMutation("management_remove", { entity, id, expected_record_version: expectedRecordVersion }, { requestToken, maxWait: 90000 });
  }

  async function getSettings() {
    if (config.demoMode) return demo.settings();
    const response = await jsonp("management_settings", authParams());
    return response.settings || {};
  }

  async function verifyVat(vatNumber) {
    if (config.demoMode) return { ok: true, valid: false, name: "", demo: true };
    return jsonp("management_verify_vat", { ...authParams(), vatNumber: String(vatNumber || "").replace(/\D/g, "") }, 30000);
  }

  async function updatePracticeDocuments(practiceId, documentsJson) {
    if (config.demoMode) {
      const current = demo.list("practices").find((row) => String(row.id) === String(practiceId)) || { id: practiceId };
      return demo.upsert("practices", { ...current, documenti_caricati_json: documentsJson, aggiornatoIl: new Date().toISOString() });
    }
    const requestToken = uid("practice-docs");
    const response = await postMutation("management_update_practice_documents", {
      practice_id: practiceId,
      documenti_caricati_json: documentsJson,
      request_token: requestToken
    }, { entity: "practices", requestToken });
    return response.row || {};
  }

  async function saveSettings(values) {
    if (config.demoMode) return demo.settings(values);
    const requestToken = uid("settings");
    const response = await postMutation("management_save_settings", { payload: JSON.stringify(values) }, { requestToken, maxWait: 90000 });
    return response.settings;
  }
  function demoAdminContent() {
    const settings = demo.settings();
    const welcomeRevision = Math.max(1, Number(settings.welcome_message_revision || 1));
    return {
      revision: Number(settings.admin_content_revision || 0),
      welcome: {
        enabled: settings.welcome_message_enabled || "SI",
        display_mode: settings.welcome_message_frequency || "ONCE",
        publication_key: settings.welcome_message_publication_key || `welcome-${config.version}`,
        publication_revision: welcomeRevision,
        published_at: settings.welcome_message_published_at || "",
        published_by: settings.welcome_message_published_by || "",
        modal_title: settings.welcome_message_modal_title || "Benvenuto nella Beta",
        modal_subtitle: settings.welcome_message_modal_subtitle || "La nuova esperienza di lavoro entra ufficialmente nella fase di prova",
        badge: settings.welcome_message_badge || "SEEMAX MANAGEMENT SUITE · VERSIONE BETA",
        title: settings.welcome_message_title || "BENVENUTO NELLA FASE DI TEST",
        message: settings.welcome_message_body || "Stai utilizzando Seemax Management Suite in modalità di prova.",
        feature_one_title: settings.welcome_message_feature_1_title || "Esplora il tuo nuovo spazio di lavoro",
        feature_one_message: settings.welcome_message_feature_1_body || "Crea clienti, inserisci pratiche e prepara preventivi da un unico ambiente.",
        feature_two_title: settings.welcome_message_feature_2_title || "Personalizza profilo e bacheca",
        feature_two_message: settings.welcome_message_feature_2_body || "Scegli i tuoi trofei e personalizza il profilo.",
        warning_title: settings.welcome_message_warning_title || "Ambiente di prova",
        warning_message: settings.welcome_message_warning_body || "I dati inseriti nella demo sono esclusivamente dimostrativi.",
        feedback_message: settings.welcome_message_feedback_body || "Condividi impressioni e suggerimenti con l’amministratore Seemax.",
        primary_button: settings.welcome_message_button || "🚀 Inizia a esplorare"
      },
      patchNotes: {
        enabled: "NO",
        display_mode: "ONCE",
        publication_key: `patch-${config.version}`,
        publication_revision: 1,
        published_at: "",
        published_by: "",
        version: config.version,
        label: "SEEMAX MANAGEMENT SUITE",
        title: "Aggiornamento",
        intro: "",
        footer: "",
        items: []
      }
    };
  }

async function getAdminContent() {
    if (!isAdmin()) throw new Error("Funzione riservata all'amministratore.");
    if (config.demoMode) return demoAdminContent();
    const response = await jsonp("management_admin_content", authParams(), 60000);
    return response.content || {};
  }

  async function saveAdminContent(content) {
    if (!isAdmin()) throw new Error("Funzione riservata all'amministratore.");
    if (config.demoMode) {
      const current = demoAdminContent();
      const source = content || {};
      const section = String(source.section || "ALL").toUpperCase();
      const republish = source.republish === true || String(source.republish || "NO").toUpperCase() === "SI";
      const next = { ...current, revision: Number(source.expected_revision || current.revision || 0) + 1 };
      if (["ALL", "WELCOME", "BENVENUTO"].includes(section)) {
        next.welcome = { ...current.welcome, ...(source.welcome || {}) };
        if (republish) {
          next.welcome.publication_key = uid("welcome-pub");
          next.welcome.publication_revision = Math.max(1, Number(current.welcome.publication_revision || 1)) + 1;
          next.welcome.published_at = new Date().toISOString();
          next.welcome.published_by = String((session || {}).username || "demo");
        }
      }
      if (["ALL", "PATCH", "PATCHNOTES", "PATCH_NOTES"].includes(section)) {
        next.patchNotes = { ...current.patchNotes, ...(source.patchNotes || {}) };
        if (republish) {
          next.patchNotes.publication_key = uid("patch-pub");
          next.patchNotes.publication_revision = Math.max(1, Number(current.patchNotes.publication_revision || 1)) + 1;
          next.patchNotes.published_at = new Date().toISOString();
          next.patchNotes.published_by = String((session || {}).username || "demo");
        }
      }
      return next;
    }
    const requestToken = uid("admin-content");
    const response = await postMutation("management_save_admin_content", {
      payload: JSON.stringify(content || {}),
      request_token: requestToken
    }, { requestToken, maxWait: 120000 });
    return response.content || content || {};
  }


  async function markMessageSeen(messageType, content = {}) {
    const normalized = String(messageType || "").toUpperCase() === "WELCOME" ? "WELCOME" : "PATCH_NOTES";
    const field = normalized === "WELCOME" ? "welcome_seen_revision" : "patch_seen_revision";
    const revision = Math.max(1, Number(content.publicationRevision || content.publication_revision || 1));
    if (!session) return { ok: false, offline: true };
    if (config.demoMode) {
      session = { ...session, [field]: Math.max(revision, Number(session[field] || 0)) };
      demo.setSession(session);
      return { ok: true, message_state: { [field]: session[field] }, user: session };
    }
    const requestToken = uid("message-seen");
    const response = await postMutation("management_mark_message_seen", {
      message_type: normalized,
      publication_key: String(content.publicationKey || content.publication_key || ""),
      publication_revision: revision
    }, { requestToken, maxWait: 60000 });
    if (response.user) {
      session = { ...session, ...response.user, key: session.key };
      demo.setSession(session);
    } else if (!response.stale) {
      session = { ...session, [field]: Math.max(revision, Number(session[field] || 0)) };
      demo.setSession(session);
    }
    return response;
  }

  async function getProfilePhotos(usernames) {
    if (!session || !usernames.length) return [];
    if (config.demoMode) {
      return demo.list("users").filter(user => usernames.includes(user.username) && String(user.stato || "ATTIVO").toUpperCase() === "ATTIVO" && user.foto_profilo_rev && user.foto_profilo)
        .map(user => ({ username: user.username, revision: user.foto_profilo_rev, photo: user.foto_profilo }));
    }
    const response = await retryRead(() => jsonp("management_profile_photos", { ...authParams(), usernames }, 30000));
    return response.photos || [];
  }

  async function saveProfile(values) {
    const source = values || {};
    const payload = {};
    const owns = (field) => Object.prototype.hasOwnProperty.call(source, field);
    if (owns("nome_profilo")) payload.nome_profilo = String(source.nome_profilo || "").slice(0, 80);
    if (owns("descrizione_profilo")) payload.descrizione_profilo = String(source.descrizione_profilo || "").slice(0, 420);
    if (owns("tema_profilo")) payload.tema_profilo = String(source.tema_profilo || "");
    if (owns("colore_profilo")) payload.colore_profilo = String(source.colore_profilo || "");
    if (owns("foto_profilo")) payload.foto_profilo = source.foto_profilo;
    if (owns("icona_profilo")) payload.icona_profilo = String(source.icona_profilo || "");
    if (owns("bacheca_trofei_json")) payload.bacheca_trofei_json = String(source.bacheca_trofei_json || "[]");
    if (config.demoMode) {
      const current = demo.list("users").find((user) => String(user.username || "") === String((session || {}).username || "")) || { username: session.username, id: session.username };
      if (owns("foto_profilo") && payload.foto_profilo !== String(current.foto_profilo || "")) {
        payload.foto_profilo_rev = payload.foto_profilo ? uid("foto") : "";
      }
      const saved = demo.upsert("users", { ...current, ...payload });
      delete saved.foto_profilo;
      session = { ...session, ...saved }; demo.setSession(session);
      return saved;
    }
    const requestToken = uid("profile");
    const response = await postMutation("management_save_profile", { payload: JSON.stringify(payload) }, { requestToken, maxWait: 90000 });
    session = { ...session, ...(response.user || {}) }; demo.setSession(session);
    return response.user || payload;
  }

  function postForm(action, values, options = {}) {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const requestId = String(values && values.requestId || uid("post"));
      const iframe = document.createElement("iframe");
      const form = document.createElement("form");
      const frameTarget = `${requestId}-${uid("frame")}`;
      const keepLateResponse = options.keepLateResponse === true;
      const graceMs = Math.max(100, Number(options.graceMs || POST_MESSAGE_GRACE_MS));
      const stats = { iframe_load_ms: 0, late_message_ms: 0, message_origin: "" };
      let submitted = false;
      let initialSettled = false;
      let finalSettled = false;
      let lateResolve = null;
      let lateReject = null;
      let expiryTimer = 0;
      const lateMessagePromise = keepLateResponse ? new Promise((lateOk, lateFail) => {
        lateResolve = lateOk;
        lateReject = lateFail;
      }) : null;

      iframe.name = frameTarget;
      iframe.hidden = true;
      iframe.setAttribute("aria-hidden", "true");
      iframe.addEventListener("load", () => {
        if (submitted && !stats.iframe_load_ms) stats.iframe_load_ms = Date.now() - started;
      });
      form.method = "POST";
      form.action = config.appsScriptUrl;
      form.target = frameTarget;
      form.hidden = true;
      const params = {
        action,
        ...authParams(),
        ...values,
        requestId,
        response_origin: String(window.location.origin || "")
      };
      Object.entries(params).forEach(([name, value]) => {
        const input = document.createElement("input");
        input.type = "hidden"; input.name = name; input.value = value == null ? "" : String(value);
        form.appendChild(input);
      });

      const cleanup = (resolveLate = false) => {
        clearTimeout(timer);
        clearTimeout(expiryTimer);
        window.removeEventListener("message", onMessage);
        form.remove(); iframe.remove();
        if (resolveLate && lateResolve) { lateResolve(null); lateResolve = null; lateReject = null; }
      };

      const cancelTransport = () => cleanup(true);

      function finish(error, result, eventOrigin = "") {
        if (finalSettled) return;
        finalSettled = true;
        stats.message_origin = String(eventOrigin || "");
        const elapsed = Date.now() - started;
        if (initialSettled) stats.late_message_ms = elapsed;
        const payload = result && typeof result === "object" ? result : { ok: true, value: result };
        payload.__seemax_transport = {
          mode: initialSettled ? "post_message_late" : "post_message",
          post_wait_ms: elapsed,
          iframe_load_ms: Number(stats.iframe_load_ms || 0),
          late_message_ms: initialSettled ? elapsed : 0,
          fallback_triggered: initialSettled,
          message_origin: stats.message_origin
        };
        if (!initialSettled) {
          initialSettled = true;
          cleanup(false);
          if (error) reject(error); else resolve(payload);
          return;
        }
        window.removeEventListener("message", onMessage);
        form.remove(); iframe.remove();
        clearTimeout(expiryTimer);
        if (error) { if (lateReject) lateReject(error); }
        else if (lateResolve) lateResolve(payload);
        lateResolve = null; lateReject = null;
      }

      function onMessage(event) {
        const data = event.data || {};
        if (data.requestId !== requestId) return;
        const payload = data.payload || {};
        if (payload.ok === false) finish(new Error(payload.error || "Caricamento non riuscito."), null, event.origin);
        else finish(null, payload, event.origin);
      }

      const timer = setTimeout(() => {
        if (finalSettled || initialSettled) return;
        initialSettled = true;
        form.remove();
        if (!keepLateResponse) {
          window.removeEventListener("message", onMessage);
          setTimeout(() => iframe.remove(), 120000);
        } else {
          expiryTimer = setTimeout(() => cleanup(true), LATE_POST_MESSAGE_WINDOW_MS);
        }
        resolve({
          ok: true,
          pending: true,
          requestId,
          __lateMessagePromise: lateMessagePromise,
          __cancelTransport: cancelTransport,
          __transportStats: stats,
          __seemax_transport: {
            mode: "status_poll_pending",
            post_wait_ms: Date.now() - started,
            iframe_load_ms: Number(stats.iframe_load_ms || 0),
            fallback_triggered: true
          }
        });
      }, graceMs);

      window.addEventListener("message", onMessage);
      document.body.append(iframe, form);
      submitted = true;
      form.submit();
    });
  }

  async function waitForMutation(requestId, options = {}) {
    const started = Date.now();
    let lastError = null;
    let statusPollCount = 0;
    let statusPollMs = 0;
    let statusServerWaitMs = 0;
    while (Date.now() - started < Number(options.maxWait || 120000)) {
      const pollStarted = Date.now();
      statusPollCount += 1;
      let response;
      try {
        response = await jsonp("management_mutation_status", {
          ...authParams(),
          requestId,
          wait_ms: Math.min(MUTATION_STATUS_WAIT_MS, Math.max(0, Number(options.maxWait || 120000) - (Date.now() - started)))
        }, 30000);
      } catch (error) {
        statusPollMs += Date.now() - pollStarted;
        if (!error.transient) throw error;
        lastError = error;
        await wait(MUTATION_POLL_INTERVAL_MS);
        continue;
      }
      statusPollMs += Date.now() - pollStarted;
      statusServerWaitMs += Number(response.waited_ms || 0);
      if (response.completed) {
        const result = response.result || {};
        if (result.ok === false) throw new Error(result.error || "Salvataggio non riuscito.");
        return {
          result,
          transport: {
            mode: "status_poll_race",
            status_poll_count: statusPollCount,
            status_poll_ms: statusPollMs,
            status_server_wait_ms: statusServerWaitMs,
            confirmation_ms: Date.now() - started,
            fallback_triggered: true
          }
        };
      }
      await wait(MUTATION_POLL_INTERVAL_MS);
    }
    if (!options.skipFallback && options.entity && options.requestToken) {
      try {
        const rows = await list(options.entity);
        const existing = rows.find((row) => String(row.request_token || "") === String(options.requestToken));
        if (existing) {
          return {
            result: { ok: true, row: existing, recovered: true },
            transport: {
              mode: "record_recovery",
              status_poll_count: statusPollCount,
              status_poll_ms: statusPollMs,
              status_server_wait_ms: statusServerWaitMs,
              confirmation_ms: Date.now() - started,
              fallback_triggered: true
            }
          };
        }
      } catch (error) { lastError = error; }
    }
    const confirmationError = new Error(lastError && lastError.message
      ? `Il salvataggio non è stato confermato: ${lastError.message}`
      : "Il salvataggio non è stato confermato dal database.");
    confirmationError.code = "MUTATION_UNCONFIRMED";
    confirmationError.transient = true;
    confirmationError.transport = {
      mode: "status_poll_timeout",
      status_poll_count: statusPollCount,
      status_poll_ms: statusPollMs,
      status_server_wait_ms: statusServerWaitMs,
      confirmation_ms: Date.now() - started,
      fallback_triggered: true
    };
    throw confirmationError;
  }

  function extractPostHandle(response) {
    const transport = { ...((response && response.__seemax_transport) || {}) };
    const lateMessagePromise = response && response.__lateMessagePromise || null;
    const cancelTransport = response && response.__cancelTransport || (() => {});
    const transportStats = response && response.__transportStats || {};
    if (response) {
      delete response.__seemax_transport;
      delete response.__lateMessagePromise;
      delete response.__cancelTransport;
      delete response.__transportStats;
    }
    return { transport, lateMessagePromise, cancelTransport, transportStats };
  }

  async function confirmPostedMutation(response, options = {}) {
    const handle = extractPostHandle(response);
    if (!response.pending) return { result: response, transport: handle.transport };
    const statusPromise = waitForMutation(response.requestId, options).then((confirmation) => ({ source: "status", confirmation }));
    const candidates = [statusPromise];
    if (handle.lateMessagePromise) {
      candidates.push(handle.lateMessagePromise.then((payload) => {
        if (!payload) return new Promise(() => {});
        const lateTransport = { ...(payload.__seemax_transport || {}) };
        delete payload.__seemax_transport;
        return { source: "message", confirmation: { result: payload, transport: lateTransport } };
      }));
    }
    try {
      const winner = await Promise.race(candidates);
      const liveStats = handle.transportStats || {};
      return {
        result: winner.confirmation.result,
        transport: {
          ...handle.transport,
          ...winner.confirmation.transport,
          mode: winner.source === "message" ? "post_message_late" : winner.confirmation.transport.mode,
          iframe_load_ms: Number(winner.confirmation.transport.iframe_load_ms || liveStats.iframe_load_ms || handle.transport.iframe_load_ms || 0),
          late_message_ms: Number(winner.confirmation.transport.late_message_ms || liveStats.late_message_ms || 0)
        }
      };
    } finally {
      handle.cancelTransport();
    }
  }

  async function postMutationLegacy(action, requestValues, options = {}) {
    let transport = {};
    let response = await postForm(action, requestValues, { keepLateResponse: true, graceMs: MUTATION_POST_GRACE_MS });
    let result;
    try {
      const confirmation = await confirmPostedMutation(response, { ...options, maxWait: Math.min(Number(options.maxWait || 120000), 18000), skipFallback: true });
      result = confirmation.result;
      transport = { ...transport, ...confirmation.transport };
    } catch (error) {
      if (!error || error.code !== "MUTATION_UNCONFIRMED") throw error;
      transport = { ...transport, ...((error && error.transport) || {}) };
      response = await postForm(action, requestValues, { keepLateResponse: true, graceMs: MUTATION_POST_GRACE_MS });
      const previousPollCount = Number(transport.status_poll_count || 0);
      const previousPollMs = Number(transport.status_poll_ms || 0);
      const previousServerWaitMs = Number(transport.status_server_wait_ms || 0);
      const confirmation = await confirmPostedMutation(response, options);
      result = confirmation.result;
      transport = {
        ...transport,
        ...confirmation.transport,
        retry_post: true,
        status_poll_count: previousPollCount + Number(confirmation.transport.status_poll_count || 0),
        status_poll_ms: previousPollMs + Number(confirmation.transport.status_poll_ms || 0),
        status_server_wait_ms: previousServerWaitMs + Number(confirmation.transport.status_server_wait_ms || 0)
      };
    }
    return { result, transport };
  }

  async function postMutation(action, values, options = {}) {
    const clientStarted = Date.now();
    const mutationRequestId = options.requestToken ? `mutation-${String(options.requestToken).replace(/[^A-Za-z0-9_-]/g, "-")}` : uid("mutation");
    const requestValues = { ...values, requestId: mutationRequestId };
    let transport = {};
    try {
      try {
        const bridgeResponse = await callManagementBridge(action, requestValues, mutationRequestId, Math.min(Number(options.maxWait || 120000), 90000));
        transport = { ...(bridgeResponse.__seemax_transport || {}) };
        delete bridgeResponse.__seemax_transport;
        markConnectionSuccess();
        captureMutationPerformance(action, bridgeResponse, clientStarted, null, transport);
        return consumeInventory(bridgeResponse);
      } catch (bridgeError) {
        if (bridgeError && bridgeError.code === "BRIDGE_SERVER_ERROR") throw bridgeError;
        transport = {
          mode: "native_bridge_fallback",
          bridge_fallback: true,
          bridge_error: String(bridgeError && bridgeError.code || "BRIDGE_UNAVAILABLE"),
          fallback_triggered: true
        };
        /* Se il messaggio era già partito, verifichiamo prima l'esito del
           medesimo requestId. Solo in assenza di conferma usiamo il POST
           legacy, che resta comunque idempotente. */
        if (bridgeError && bridgeError.bridgeSent) {
          try {
            const recovered = await waitForMutation(mutationRequestId, { ...options, maxWait: 18000, skipFallback: true });
            transport = { ...transport, ...recovered.transport, mode: "native_bridge_status_recovery", bridge_fallback: true };
            markConnectionSuccess();
            captureMutationPerformance(action, recovered.result, clientStarted, null, transport);
            return consumeInventory(recovered.result);
          } catch (recoveryError) {
            transport = { ...transport, ...((recoveryError && recoveryError.transport) || {}) };
          }
        }
      }
      const legacy = await postMutationLegacy(action, requestValues, options);
      transport = {
        ...transport,
        ...legacy.transport,
        bridge_fallback: true,
        fallback_triggered: true
      };
      markConnectionSuccess();
      captureMutationPerformance(action, legacy.result, clientStarted, null, transport);
      return consumeInventory(legacy.result);
    } catch (error) {
      transport = { ...transport, ...((error && error.transport) || {}) };
      captureMutationPerformance(action, null, clientStarted, error, transport);
      throw error;
    }
  }

  async function waitForUpload(requestId) {
    const started = Date.now();
    let lastError = null;
    while (Date.now() - started < 180000) {
      try {
        const response = await jsonp("management_upload_status", { ...authParams(), requestId }, 45000);
        if (response.completed) {
          if (response.upload && response.upload.ok !== false) return response.upload;
          throw new Error((response.upload && response.upload.error) || "Caricamento non riuscito.");
        }
      } catch (error) {
        lastError = error;
      }
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
    throw new Error(lastError && lastError.message
      ? `Il file non è stato confermato dal database: ${lastError.message}`
      : "Il file non è stato confermato dal database entro 180 secondi.");
  }

  async function adjustInventory(values) {
    if (!isAdmin()) throw new Error("Funzione riservata all'amministratore.");
    const payload = { ...(values || {}), request_token: (values && values.request_token) || uid("stock-req") };
    if (config.demoMode) {
      const previousMovement = demo.list("movements").find((row) => String(row.request_token || "") === String(payload.request_token));
      if (previousMovement) {
        return {
          product: demo.list("products").find((row) => String(row.id) === String(previousMovement.product_id)) || {},
          movement: previousMovement,
          duplicate: true
        };
      }
      const product = demo.list("products").find((row) => String(row.id) === String(payload.product_id));
      if (!product) throw new Error("Prodotto magazzino non trovato.");
      const operation = String(payload.operazione || "").toUpperCase();
      const quantity = Number(payload.quantita || 0);
      const before = Number(product.giacenza_attuale || 0);
      const after = before + (operation === "CARICO" ? quantity : -quantity);
      if (!["CARICO", "SCARICO"].includes(operation) || !Number.isInteger(quantity) || quantity <= 0) throw new Error("Movimento non valido.");
      if (after < 0) throw new Error(`Lo scarico supera la giacenza disponibile: ${before} unità.`);
      const currentStatus = String(product.stato_giacenza || "").toUpperCase();
      const nextStatus = after > 0 && ["NON DISPONIBILE", "DA CONFIGURARE"].includes(currentStatus) ? "DISPONIBILE" : after <= 0 && currentStatus === "DISPONIBILE" ? "NON DISPONIBILE" : product.stato_giacenza;
      const savedProduct = demo.upsert("products", { ...product, giacenza_attuale: after, stato_giacenza: nextStatus, aggiornatoIl: new Date().toISOString() });
      const movement = demo.upsert("movements", {
        id: uid("mov"), data: new Date().toISOString(), product_id: product.id, sku: product.sku || product.id,
        prodotto: `${product.nome || product.id} · ${product.formato_label || `${product.cabX || ""}x${product.cabY || ""}`}`,
        quantita: operation === "CARICO" ? quantity : -quantity, tipo_movimento: `${operation}_MANUALE`,
        giacenza_prima: before, giacenza_dopo: after, username: (session || {}).username || "demo", note: payload.descrizione || "",
        request_token: payload.request_token
      });
      return { product: savedProduct, movement };
    }
    const response = await postMutation("management_inventory_adjust", { payload: JSON.stringify(payload) }, {
      entity: "movements",
      requestToken: payload.request_token
    });
    /* Il backend rilegge e verifica gia la cella PRODOTTI_LED dentro il lock.
       Usare quella riga confermata evita una seconda lettura completa del
       catalogo dopo ogni movimento. */
    return { product: response.product, movement: response.movement, duplicate: response.duplicate === true };
  }

  async function nextQuoteNumber(scope) {
    const quoteScope = String(scope || "AGENTE").toUpperCase() === "ADMIN" ? "ADMIN" : "AGENTE";
    if (config.demoMode) {
      const settings = demo.settings();
      const start = Number(quoteScope === "ADMIN" ? settings.numero_preventivo_admin_iniziale : settings.numero_preventivo_agenti_iniziale) || 1;
      return { ok: true, next_num: String(start), next_id: `${start}-${String(new Date().getFullYear()).slice(-2)}`, quote_scope: quoteScope };
    }
    const requestId = uid("next-quote");
    try {
      const response = await callManagementBridge("nextquote", { quote_scope: quoteScope }, requestId, 30000);
      delete response.__seemax_transport;
      markConnectionSuccess();
      return response;
    } catch (bridgeError) {
      return retryRead((attempt) => jsonp("nextquote", { ...(verifiedRevision !== null ? authParams() : {}), quote_scope: quoteScope }, attempt ? 50000 : 30000), 2);
    }
  }

  async function saveQuotation(fields) {
    const value = { ...(fields || {}) };
    const requestToken = String(value.save_request_token || uid("quote-save"));
    value.save_request_token = requestToken;
    if (config.demoMode) return {
      ok: true,
      id_preventivo: value.id_preventivo || value.id_preventivo_visibile || "",
      save_request_token: requestToken,
      demo: true
    };
    return postMutation("savequote", value, {
      entity: "quotes",
      requestToken,
      maxWait: 150000
    });
  }

  async function listQuotations() {
    if (config.demoMode) return { ok: true, admin_view: isAdmin(), quotes: [] };
    const requestId = uid("quote-list");
    try {
      const response = await callManagementBridge("listquotes", {}, requestId, 45000);
      delete response.__seemax_transport;
      markConnectionSuccess();
      return response;
    } catch (bridgeError) {
      if (bridgeError && bridgeError.code === "BRIDGE_SERVER_ERROR") throw bridgeError;
      return retryRead((attempt) => jsonp("listquotes", authParams(), attempt ? 60000 : 40000), 2);
    }
  }

  async function loadQuotation(id) {
    if (config.demoMode) throw new Error("Archivio preventivi online non disponibile in modalità demo.");
    const requestId = uid("quote-load");
    const values = { id_preventivo: String(id || "") };
    try {
      const response = await callManagementBridge("loadquote_agent", values, requestId, 45000);
      delete response.__seemax_transport;
      markConnectionSuccess();
      return response;
    } catch (bridgeError) {
      if (bridgeError && bridgeError.code === "BRIDGE_SERVER_ERROR") throw bridgeError;
      return retryRead((attempt) => jsonp("loadquote_agent", { ...authParams(), ...values }, attempt ? 60000 : 40000), 2);
    }
  }

  async function deleteQuotation(id) {
    if (config.demoMode) return { ok: true, demo: true };
    const requestToken = uid("quote-delete");
    return postMutation("deletequote_agent", { id_preventivo: String(id || "") }, { requestToken, maxWait: 90000 });
  }

  async function setPracticeStockWarning(practice, visible) {
    if (!isAdmin()) throw new Error("Funzione riservata all'amministratore.");
    const requestToken = uid("stock-warning");
    const response = await postMutation("management_set_practice_stock_warning", {
      practice_id: practice.id,
      visible: visible ? "SI" : "NO",
      expected_record_version: Number(practice.record_version || 0),
      request_token: requestToken
    }, { entity: "practices", requestToken });
    return response.row || {};
  }

  async function createPracticeFromQuote(sourcePayload) {
    const payload = { ...(sourcePayload || {}), request_token: (sourcePayload && sourcePayload.request_token) || uid("quote-practice") };
    if (config.demoMode) {
      const sessionUser = session || {};
      const clientId = String(payload.cliente_id_gestionale || "") || uid("cli");
      let client = demo.list("clients").find((row) => String(row.id) === clientId);
      if (!client) client = demo.upsert("clients", {
        id: clientId,
        ragioneSociale: payload.cliente_azienda || payload.cliente_referente || "Cliente S.Q.P.",
        referente: payload.cliente_referente || "",
        piva: payload.cliente_piva_cf || "",
        email: payload.cliente_email || "",
        telefono: payload.cliente_telefono || "",
        comune: payload.cliente_localita || "",
        citta: payload.cliente_localita || "",
        agent_username: sessionUser.username || "",
        creato_da_username: sessionUser.username || "",
        creato_da_nome: sessionUser.displayName || sessionUser.nome_visualizzato || sessionUser.username || "",
        condiviso: "NO",
        creatoIl: new Date().toISOString()
      });
      const existing = demo.list("practices").find((row) => String(row.preventivo_id || "") === String(payload.preventivo_id || "") && String(row.agent_username || "") === String(sessionUser.username || ""));
      if (existing) return { ok: true, existing: true, practice: existing, client };
      const items = Array.isArray(payload.righe) ? payload.righe : [];
      const numero = demo.nextPracticeNumber();
      const practice = demo.upsert("practices", {
        id: `PR-${numero}`,
        numero,
        clientId: client.id,
        cliente: client.ragioneSociale,
        titolo: items.map((item) => `${item.prodotto || "Ledwall"} ${item.misura_m || item.misura_cm || ""}`).join(" + "),
        stato: "Inserita",
        tipo_pratica: payload.tipo_pratica,
        finanziaria: payload.tipo_pratica === "NOLEGGIO" ? "Grenke" : payload.tipo_pratica === "LEASING" ? "IFIS" : "Acquisto diretto",
        valore: Number(payload.valore || 0),
        valore_provvigione: Number(payload.valore_provvigione || 0),
        preventivo_id: payload.preventivo_id || "",
        origine: "SEEMAX QUOTATION PLANNER",
        agent_username: sessionUser.username || "",
        agente: sessionUser.displayName || sessionUser.nome_visualizzato || sessionUser.username || "",
        righe_json: JSON.stringify(items),
        request_token: payload.request_token,
        creatoIl: new Date().toISOString(),
        aggiornatoIl: new Date().toISOString()
      });
      return { ok: true, practice, client };
    }
    const response = await postMutation("management_create_from_quote", {
      payload: JSON.stringify(payload)
    }, { entity: "practices", requestToken: payload.request_token, maxWait: 150000 });
    /* Se la cache temporanea dell'esito e gia scaduta, postMutation puo
       recuperare la pratica dal relativo request_token. Uniformiamo tale
       risposta a quella restituita direttamente dal backend, cosi il
       Quotation Planner non deve conoscere il percorso di ripristino. */
    if (!response.practice && response.row) response.practice = response.row;
    return response;
  }

  async function markNotificationsRead() {
    if (config.demoMode) return [];
    const requestToken = uid("notifications-read");
    const response = await postMutation("management_mark_notifications_read", {}, { requestToken, maxWait: 60000 });
    return response.notifications || [];
  }

  function nextPracticeNumber() {
    return config.demoMode ? demo.nextPracticeNumber() : "AUTO";
  }

  function resetDemo() { return demo.reset(); }
  function exportDemo() { return demo.exportJson(); }
  function getSession() { return session; }
  function isFirstAccess() { return !!session && (session.firstAccess === true || session.primo_accesso === true); }
  function consumeFirstAccess() {
    const shouldShow = isFirstAccess();
    if (session && shouldShow) {
      session = { ...session, firstAccess: false, primo_accesso: false };
      demo.setSession(session);
    }
    return shouldShow;
  }
  function isAdmin() { return !!session && String(session.role || "").toUpperCase() === "ADMIN"; }
  function status() {
    const cached = newestCompatibleBootstrapCache();
    const cacheSavedAt = Number(cached && cached.savedAt || 0);
    return {
      demo: config.demoMode,
      configured: isConfigured(),
      online: online && (typeof navigator === "undefined" || navigator.onLine !== false),
      serverVersion,
      lastConnectionSuccessAt,
      lastConnectionFailureAt,
      cacheSavedAt,
      cacheAgeMs: cacheSavedAt ? Math.max(0, Date.now() - cacheSavedAt) : Infinity,
      cacheStale: !cacheSavedAt || Date.now() - cacheSavedAt > BOOTSTRAP_CACHE_STALE_AFTER_MS,
      lastPerformance: getLastPerformance()
    };
  }

  async function setMaintenance(mode, revision, credentials) {
    if (config.demoMode) {
      const actor = credentials ? demo.login(credentials.agent_username, credentials.agent_key) : session;
      if (!actor || String(actor.role).toUpperCase() !== "ADMIN") throw new Error("Sono necessarie credenziali amministrative.");
      return window.SeemaxMaintenance.saveDemo(mode, revision);
    }
    return maintenancePost("management_set_maintenance", { ...credentials, mode, expected_revision: String(revision) });
  }

  async function openMaintenanceSession(username, key, expectedRevision) {
    const credentials = { agent_username: username, agent_key: key };
    let status;
    let name = username;
    if (config.demoMode) {
      const user = demo.login(username,key);
      if (user.role !== "ADMIN") throw new Error("Sono necessarie le credenziali di un amministratore attivo.");
      name = user.displayName;
      status = await window.SeemaxMaintenance.refresh();
    } else {
      status = await maintenancePost("maintenance_admin_login", { ...credentials, expected_revision: String(expectedRevision) });
    }
    if (status.mode === "off" || status.revision !== expectedRevision) throw new Error("La modalità di manutenzione è cambiata. Verifica lo stato e riprova.");
    const next = { username, key, role: "ADMIN", ruolo: "ADMIN", displayName: name, maintenanceRevision: status.revision };
    demo.setSession(next);
    session = next;
    verifiedRevision = status.revision;
    return status;
  }

  async function maintenancePost(action, values) {
    if (!isConfigured() || navigator.onLine === false) throw new Error("Collegati alla rete per accedere alle funzioni di manutenzione.");
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const receipt = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
    const body = new URLSearchParams({ ...authParams(), ...values, action, receipt });
    // Il POST parte una sola volta. La lettura della ricevuta funziona anche
    // quando il browser non può leggere la risposta al POST tra domini.
    const controller = new AbortController();
    const deadline = Date.now() + 65000;
    const sent = fetch(config.appsScriptUrl, { method: "POST", mode: "no-cors", credentials: "omit",
      referrerPolicy: "no-referrer", body, signal: controller.signal }).catch(() => {});
    try {
      await Promise.race([sent, wait(2500)]);
      while (Date.now() < deadline) {
        let reply;
        try {
          reply = await jsonp("maintenance_receipt", { receipt }, Math.min(12000, deadline - Date.now()));
        } catch (error) {
          if (!error.transient) throw error;
        }
        if (reply?.result) {
          if (reply.result.ok === false) throw new Error(reply.result.error || "Cambio modalità rifiutato.");
          if (reply.result.ok === true && ["off","calculator","closed"].includes(reply.result.maintenance?.mode) &&
              (action !== "management_set_maintenance" || reply.result.maintenance.mode === values.mode) &&
              Number.isSafeInteger(reply.result.maintenance.revision)) return reply.result.maintenance;
          throw new Error("Conferma non valida. Verifica lo stato del gestionale.");
        }
        await wait(2000);
      }
      throw new Error("Apps Script non ha confermato la richiesta. Verifica il collegamento e riprova.");
    } finally { controller.abort(); }
  }

  window.SeemaxApi = { openMaintenanceSession, hasMaintenanceAccess: revision => verifiedRevision !== null && verifiedRevision === revision, setMaintenance, inventory, applyInventorySnapshot: (update) => consumeInventory({inventory:update}, "broadcast"), login, logout, ping, health, bootstrap, cachedBootstrap, bootstrapCacheInfo, saveBootstrapCache, resumeConnectivity, list, getUserCredential, upsert, remove, getSettings, saveSettings, getAdminContent, saveAdminContent, markMessageSeen, saveProfile, getProfilePhotos, verifyVat, updatePracticeDocuments, adjustInventory, nextQuoteNumber, saveQuotation, listQuotations, loadQuotation, deleteQuotation, setPracticeStockWarning, createPracticeFromQuote, markNotificationsRead, nextPracticeNumber, resetDemo, exportDemo, getSession, isFirstAccess, consumeFirstAccess, isAdmin, status, getLastPerformance, localActivities };
})();
