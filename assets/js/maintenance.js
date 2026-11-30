(function () {
  "use strict";
  const config = window.SEEMAX_APP_CONFIG;
  const root = new URL("../../", document.currentScript.src);
  const key = "SEEMAX_MAINTENANCE_" + root.pathname + (config.demoMode ? "_demo" : "_live");
  const labels = {
    off: "Manutenzione OFF",
    calculator: "Manutenzione – Calcolatore disponibile",
    closed: "Manutenzione – Calcolatore non disponibile"
  };
  const modes = Object.keys(labels);
  let current = readCached();
  let pending, listener, monitoring = false;

  function valid(value) {
    return value && modes.includes(value.mode) && Number.isSafeInteger(value.revision) && value.revision >= 0;
  }
  function readCached() {
    try {
      const stored = JSON.parse(localStorage.getItem(key));
      return valid(stored) ? stored : null;
    } catch (_) { return null; }
  }
  function accept(value) {
    if (!valid(value)) throw new Error("Stato del servizio non riconosciuto. Verifica il deployment Apps Script.");
    if (current && current.revision > value.revision) return current;
    const changed = !current || current.mode !== value.mode || current.revision !== value.revision;
    current = { mode: value.mode, revision: value.revision };
    if (changed) {
      try { localStorage.setItem(key, JSON.stringify(current)); } catch (_) { /* Cache facoltativa. */ }
      if (listener) listener(current);
    }
    return current;
  }

  function readServer() {
    if (config.demoMode) return Promise.resolve(readCached() || { mode: "off", revision: 0 });
    if (!config.appsScriptUrl || navigator.onLine === false) return Promise.reject(new Error("Connessione assente."));
    return new Promise((resolve, reject) => {
      const callback = "__SEEMAX_STATUS_" + Math.random().toString(36).slice(2);
      const script = document.createElement("script");
      const finish = () => { clearTimeout(timer); script.remove(); delete window[callback]; };
      const fail = () => { finish(); reject(new Error("Impossibile verificare lo stato del gestionale.")); };
      const timer = setTimeout(fail, 10000);
      window[callback] = result => {
        finish();
        if (result && result.ok && valid(result.maintenance)) resolve(result.maintenance);
        else reject(new Error("Verifica che Apps Script sia aggiornato alla versione 2.27."));
      };
      script.onerror = fail;
      const url = new URL(config.appsScriptUrl);
      url.search = new URLSearchParams({ action: "maintenance_status", callback, t: String(Date.now()) });
      script.src = url.href;
      document.head.appendChild(script);
    });
  }
  function refresh() {
    if (!pending) pending = readServer().then(accept).finally(() => { pending = null; });
    return pending;
  }
  function monitor(onChange) {
    listener = onChange;
    if (monitoring) return;
    monitoring = true;
    const poll = () => { if (!document.hidden && navigator.onLine !== false) refresh().catch(() => {}); };
    setInterval(poll, 30000);
    document.addEventListener("visibilitychange", poll);
    window.addEventListener("online", poll);
    window.addEventListener("pageshow", event => { if (event.persisted) poll(); });
    window.addEventListener("storage", event => {
      if (event.key === key) {
        const saved = readCached();
        if (saved) accept(saved);
      }
    });
  }
  function toMaintenance() {
    try { window.SEEMAX_PLANNER_RUNTIME?.persistActiveSession?.(); } catch (_) { /* Bozza locale facoltativa. */ }
    const directPlanner = !window.SeemaxApi && /\/quotation-planner\/(?:index\.html)?$/.test(location.pathname);
    location.replace(new URL(directPlanner ? "index.html#planner" : "maintenance.html", root).href);
  }
  let curtain = null;
  function adminWorking(){
    return !!current && !!window.SeemaxApi?.hasMaintenanceAccess?.(current.revision);
  }
  function updateAdminBanner() {
    const banner = document.getElementById("maintenanceAdminBanner");
    if (banner) banner.hidden = !(adminWorking() && current.mode !== "off");
  }
  function coverWorkspace() {
    if (curtain) return;
    curtain = document.createElement("dialog");
    curtain.setAttribute("aria-label", "Manutenzione Seemax Management Suite");
    Object.assign(curtain.style, { position: "fixed", inset: "0", padding: "0", margin: "0", border: "0",
      width: "100%", maxWidth: "none", height: "100%", maxHeight: "none", background: "#eef3f9" });
    const frame = document.createElement("iframe");
    frame.title = "Stato del servizio Seemax";
    frame.src = new URL("maintenance.html?panel=1", root).href;
    frame.style.cssText = "width:100%;height:100%;border:0;display:block";
    curtain.appendChild(frame);
    document.body.appendChild(curtain);
    curtain.addEventListener("cancel", event => event.preventDefault());
    if (typeof curtain.showModal === "function") curtain.showModal(); else toMaintenance();
  }
  window.addEventListener("message", event => {
    if (!curtain || event.origin !== location.origin || event.source !== curtain.firstChild.contentWindow ||
        !["seemax-maintenance-finished", "seemax-maintenance-admin"].includes(event.data)) return;
    if (event.data === "seemax-maintenance-admin") {
      location.replace(new URL("index.html", root).href);
      return;
    }
    const verify = current?.mode === "off" ? Promise.resolve(current) : refresh();
    void verify.then(value => {
      if (value.mode !== "off" || !curtain) return;
      curtain.close();
      curtain.remove();
      curtain = null;
      const form = document.getElementById("maintenanceSettings");
      if (form) {
        form.elements.mode.value = value.mode;
        form.dataset.revision = String(value.revision);
        form.querySelector('[role="status"]').textContent = "Gestionale nuovamente disponibile.";
      }
    }).catch(() => {});
  });
  async function enter(onReady, onUnknown) {
    let waiting = true, started = false;
    const api = window.SeemaxApi;
    const saved = api?.getSession?.();
    if (Number.isSafeInteger(saved?.maintenanceRevision)) {
      try {
        await api.openMaintenanceSession(saved.username, saved.key, saved.maintenanceRevision);
      } catch (_) {
        api.logout();
        toMaintenance();
        return false;
      }
    }
    monitor(value => {
      updateAdminBanner();
      if (adminWorking()) return;
      if (Number.isSafeInteger(api?.getSession?.()?.maintenanceRevision)) {
        api.logout();
        if (value.mode === "off") location.replace(new URL("index.html", root).href);
        else toMaintenance();
        return;
      }
      if (value.mode !== "off") { if (started) coverWorkspace(); else toMaintenance(); }
      else if (!waiting && !started) location.reload();
    });
    if (current && current.mode !== "off" && !adminWorking()) { toMaintenance(); return false; }
    try { await refresh(); } catch (error) { if (!current) onUnknown(error); }
    waiting = false;
    if (!current || (current.mode !== "off" && !adminWorking())) return false;
    updateAdminBanner();
    started = true;
    onReady();
    return true;
  }
  function enterSuite() {
    return enter(() => document.body.classList.remove("checking-maintenance"), error => {
      const node = document.getElementById("maintenanceCheck");
      node.textContent = error.message + " ";
      const retry = document.createElement("button");
      retry.className = "btn soft"; retry.textContent = "Riprova";
      retry.onclick = () => location.reload(); node.appendChild(retry);
    });
  }
  function enterStandalone() {
    return enter(() => {
      document.documentElement.inert = false;
      document.documentElement.style.visibility = "";
    }, toMaintenance);
  }
  function settingsMarkup(recovery = false) {
    const options = modes.map(mode => '<option value="' + mode + '"' + (current?.mode === mode ? ' selected' : '') + '>' + labels[mode] + '</option>').join("");
    return `<form id="${recovery ? "maintenanceRecovery" : "maintenanceSettings"}" class="panel maintenance-form" data-revision="${current?.revision ?? ''}">
      <h2>${recovery ? "Gestisci la manutenzione" : "Manutenzione"}</h2>
      <p>${recovery ? "Accedi per lavorare e testare le modifiche durante la manutenzione. Gli agenti continuano a vedere l’avviso." : "La scelta si applica a tutti gli agenti. Con il calcolatore disponibile si possono preparare preventivi ed esportarli in PDF sul dispositivo."}</p>
      ${recovery ? '<label>Nome utente amministratore<input name="username" autocomplete="username" required></label><label>Chiave ID<input name="key" type="password" autocomplete="current-password" required></label>' : ""}
      ${recovery ? '<button class="btn primary" type="submit" value="enter">Accedi al gestionale</button>' : ""}
      <label>Modalità<select name="mode" required>${options}</select></label>
      <button class="btn primary" type="submit">Applica modalità</button><span role="status" aria-live="polite"></span></form>`;
  }
  async function submit(form, enterAdmin = false) {
    const output = form.querySelector('[role="status"]');
    const buttons = Array.from(form.querySelectorAll('[type="submit"]'));
    if (buttons.some(button => button.disabled)) return;
    buttons.forEach(button => { button.disabled = true; });
    output.textContent = enterAdmin ? "Verifica delle credenziali…" : "Salvataggio in corso…";
    try {
      if (!current || !form.dataset.revision) throw new Error("Attendi la verifica dello stato e riprova.");
      const credentials = form.elements.username ? { agent_username: form.elements.username.value.trim(), agent_key: form.elements.key.value } : undefined;
      if (enterAdmin) {
        await window.SeemaxApi.openMaintenanceSession(credentials.agent_username, credentials.agent_key, Number(form.dataset.revision));
        form.elements.key.value = "";
        if (window.parent !== window && new URLSearchParams(location.search).get("panel") === "1") {
          window.parent.postMessage("seemax-maintenance-admin", location.origin);
        } else location.replace(new URL("index.html", root).href);
        return;
      }
      const next = await window.SeemaxApi.setMaintenance(form.elements.mode.value, form.dataset.revision, credentials);
      if (form.elements.key) form.elements.key.value = "";
      accept(next);
      form.dataset.revision = String(current.revision);
      output.textContent = "Modalità applicata.";
    } catch (error) {
      output.textContent = error.message;
      try {
        await refresh();
        if (current && form.dataset.revision !== String(current.revision)) {
          form.dataset.revision = String(current.revision);
          form.elements.mode.value = current.mode;
        }
      } catch (_) { /* Il messaggio di errore resta disponibile. */ }
    } finally { buttons.forEach(button => { button.disabled = false; }); }
  }

  function initPage() {
    const $ = id => document.getElementById(id);
    const card = $("maintenanceCard"), area = $("localWorkspace"), open = $("openCalculator");
    const message = $("maintenanceMessage"), status = $("checkMessage"), settings = $("recovery");
    function closePlanner() {
      if (area.hidden) return;
      try { window.SEEMAX_PLANNER_RUNTIME?.persistActiveSession?.(); } catch (_) {}
      window.SeemaxPixelLab?.reset();
      $("localPlanner").replaceChildren();
      area.hidden = true; card.hidden = false;
      $("maintenanceTitle").focus();
    }
    function returnToSuite() {
      if (window.parent !== window && new URLSearchParams(location.search).get("panel") === "1") {
        window.parent.postMessage("seemax-maintenance-finished", location.origin);
      } else location.replace(new URL("index.html", root).href);
    }
    function render(value) {
      if (value.mode === "off") {
        if (area.hidden) returnToSuite();
        else {
          $("localTitle").textContent = "Gestionale online · calcolo locale aperto";
          $("leaveCalculator").textContent = "Torna al gestionale";
        }
        return;
      }
      $("localTitle").textContent = "Quotation Planner offline";
      $("leaveCalculator").textContent = "Torna all’avviso";
      if (value.mode !== "calculator") closePlanner();
      $("maintenanceTitle").textContent = "Il gestionale è momentaneamente offline.";
      message.textContent = "Stiamo aggiornando Seemax Management Suite. " + (value.mode === "calculator"
        ? "Nel frattempo puoi preparare un preventivo sul dispositivo con il Quotation Planner."
        : "Anche il Quotation Planner è temporaneamente sospeso. Potrai riprendere il lavoro al termine della manutenzione.");
      open.hidden = value.mode !== "calculator";
      status.textContent = "";
      if (!settings.firstElementChild) settings.innerHTML = settingsMarkup(true);
      else {
        const form = settings.firstElementChild;
        form.elements.mode.value = value.mode;
        form.dataset.revision = String(value.revision);
      }
    }
    async function check() {
      const button = $("checkAgain");
      button.disabled = true;
      try {
        const value = await refresh();
        if (value.mode === "off") render(value);
        else status.textContent = "Manutenzione ancora attiva.";
      }
      catch (error) { if (current?.mode === "off") { render(current); return; } status.textContent = current ? "Stato non aggiornato. È in uso l’ultima modalità ricevuta." : error.message; }
      finally { button.disabled = false; }
    }
    open.onclick = () => {
      if (!current || current.mode !== "calculator") return;
      const cached = window.SeemaxApi.cachedBootstrap() || {};
      card.hidden = true; area.hidden = false;
      const host = document.createElement("div");
      $("localPlanner").replaceChildren(host);
      window.SeemaxNativePlanner.mount(host, { session: window.SeemaxApi.getSession(), products: cached.products || [],
        settings: cached.settings || {}, clients: [], patchNotes: {}, offlineOnly: true, version: config.version });
      $("leaveCalculator").focus();
    };
    $("localPlanner").addEventListener("click", event => {
      if (event.target.closest('[data-action="reload-planner"]')) open.onclick();
    });
    $("leaveCalculator").onclick = () => { if (current?.mode === "off") returnToSuite(); else closePlanner(); };
    $("checkAgain").onclick = check;
    settings.addEventListener("submit", event => { event.preventDefault(); void submit(event.target, event.submitter?.value === "enter"); });
    monitor(render);
    if (current && current.mode !== "off") render(current);
    void check();
  }
  function saveDemo(mode, revision) {
    const existing = readCached() || { mode: "off", revision: 0 };
    if (!modes.includes(mode) || String(existing.revision) !== String(revision)) throw new Error("Stato cambiato. Aggiorna la pagina.");
    return { mode, revision: existing.revision + Number(mode !== existing.mode) };
  }
  function noticeBlockedResponse(response) {
    if (response?.ok !== false || !valid(response.maintenance) || response.maintenance.mode === "off") return;
    if (adminWorking()) {
      window.SeemaxApi.logout();
      toMaintenance();
    }
    accept(response.maintenance);
  }
  window.SeemaxMaintenance = { refresh, noticeBlockedResponse, blocking: () => !!curtain || (!!current && current.mode !== "off" && !adminWorking()), enterSuite, enterStandalone, initPage, settingsMarkup, submit, saveDemo };
  if (document.getElementById("maintenanceCard")) initPage();
})();
