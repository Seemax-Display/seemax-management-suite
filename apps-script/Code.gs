/**
 * SEEMAX MANAGEMENT SUITE + QUOTATION PLANNER
 * Backend Google Apps Script compatibile con GitHub Pages.
 *
 * INSTALLAZIONE RAPIDA
 * 1. Apri il Foglio Google > Estensioni > Apps Script.
 * 2. Sostituisci Code.gs con questo file.
 * 3. Nuovo database: setupSeemaxDatabase(). Esistente >=2.24: nessuna migrazione; precedente: upgradeSeemaxV2240().
 * 4. Autorizza lo script e distribuisci una nuova versione della Web App come "Me", accesso "Chiunque".
 * 5. Copia l'URL /exec in assets/js/config.js soltanto se il deployment è cambiato.
 */

var SEEMAX_VERSION = "seemax-management-suite-2.29.0";
// Contesto limitato alla richiesta corrente, azzerato a ogni ingresso HTTP/RPC.
var RUNTIME_MAINTENANCE_REQUEST_ = null;
var SEEMAX_PERFORMANCE_OPTIONS_ = {
  diagnostics: true,
  routineUpsertLogs: false,
  settingsCacheSeconds: 90,
  logLockWaitMs: 40
};
var SEEMAX_FRONTEND_ORIGINS_ = [
  "https://seemax-display.github.io"
];
var SEEMAX_BRIDGE_ACTIONS_ = {
  nextquote: true,
  savequote: true,
  listquotes: true,
  loadquote_agent: true,
  deletequote_agent: true,
  management_upsert: true,
  management_remove: true,
  management_save_settings: true,
  management_save_admin_content: true,
  management_mark_message_seen: true,
  management_save_profile: true,
  management_set_maintenance: true,
  management_user_credential: true,
  management_create_from_quote: true,
  management_mark_notifications_read: true,
  management_update_practice_documents: true,
  management_inventory_adjust: true,
  management_inventory: true,
  management_upload_document: true,
  management_upload_and_save_document: true,
  management_set_practice_stock_warning: true
};
var RUNTIME_DB_CACHE_ = null;
var RUNTIME_SHEET_CACHE_ = {};
var RUNTIME_TABLE_CACHE_ = {};
var RUNTIME_HEADER_CACHE_ = {};
var RUNTIME_ROW_LOOKUP_CACHE_ = {};
var RUNTIME_DEFERRED_EMAILS_ = [];
var RUNTIME_DEFERRED_LOGS_ = [];
var RUNTIME_MUTATION_LOCK_HELD_ = false;
var RUNTIME_INVENTORY_CHANGED_ = {};
var RUNTIME_PERFORMANCE_ = null;
var ENTITY_SHEETS = {
  products: "PRODOTTI_LED",
  clients: "CLIENTI",
  practices: "PRATICHE",
  documents: "DOCUMENTI",
  users: "AGENTI",
  movements: "MOVIMENTI_MAGAZZINO"
};

/* Campi esclusivamente locali/di trasporto. Non devono mai diventare colonne
   del database: in v2.20.0 alcuni di essi venivano aggiunti automaticamente
   a PRATICHE e facevano riapparire lo stato "Da verificare" dopo il bootstrap. */
var SEEMAX_TRANSIENT_RECORD_FIELDS_ = {
  __notifications: true,
  __sync_state: true,
  __sync_started_at: true,
  __sync_new_record: true,
  __sync_error: true,
  nuova_pratica: true,
  recovery_request_token: true,
  cliente_display: true,
  agente_display: true
};

var SHEET_SCHEMAS = {
  AGENTI: ["username", "chiave_id_agente", "nome_visualizzato", "prefisso_pratica", "email", "telefono", "stato", "ruolo", "data_creazione", "ultimo_accesso", "note", "nome_profilo", "descrizione_profilo", "tema_profilo", "colore_profilo", "icona_profilo", "bacheca_trofei_json", "trofei_reset_il", "welcome_seen_revision", "patch_seen_revision", "id", "aggiornatoIl", "record_version", "request_token", "aggiornato_da"],
  PRODOTTI_LED: ["nome", "cabX", "cabY", "prezzoAgente", "prezzoCliente", "prezzoCina", "prezzoPromoAgenti", "prezzoPromoClienti", "infoAdmin", "infoAgenti", "icon", "attivo", "id", "sku", "categoria", "catalogo_tab", "tipo_calcolo", "unita_magazzino", "formato_label", "installazione_opzioni_json", "installazione_predefinita", "descrizione", "immagine_url", "scheda_url", "giacenza_iniziale", "giacenza_attuale", "stato_giacenza", "promo_attiva", "tech_pixel_pitch", "tech_certificazione", "tech_utilizzo", "tech_densita_pixel", "tech_led_standard", "tech_materiale_cabinet", "tech_peso_cabinet", "tech_scala_grigi", "tech_temperatura", "tech_misura", "tech_ip", "tech_consumo_medio", "tech_consumo_massimo", "tech_vita_media", "tech_visibilita", "tech_luminosita", "tech_refresh", "aggiornatoIl", "record_version", "request_token", "aggiornato_da"],
  CLIENTI: ["id", "ragioneSociale", "referente", "piva", "codice_fiscale", "sdi", "pec", "piva_formalmente_valida", "piva_vies_valida", "piva_vies_nome", "piva_vies_esito", "piva_verifica_ade", "piva_verifica_ade_data", "iban", "iban_valido", "email", "telefono", "telefono_paese", "telefono_prefisso", "telefono_valido", "regione", "provincia", "comune", "cap", "localita", "indirizzo", "civico", "citta", "condiviso", "creato_da_username", "creato_da_nome", "condiviso_il", "note", "creatoIl", "agent_username", "aggiornatoIl", "record_version", "request_token", "aggiornato_da"],
  PRATICHE: ["id", "numero", "clientId", "cliente", "titolo", "stato", "finanziaria", "tipo_pratica", "destinatario_ordine", "intestatario_nome", "intestatario_email", "intestatario_telefono", "valore", "valore_provvigione", "numero_rate", "periodicita_pagamento", "indirizzo_installazione_tipo", "installazione_regione", "installazione_provincia", "installazione_comune", "installazione_cap", "installazione_localita", "installazione_indirizzo", "installazione_civico", "gestione_ledwall", "sim_richiesta", "predisposizione_elettrica", "cloud_username", "cloud_password", "documenti_richiesti_json", "documenti_caricati_json", "agente", "agent_username", "scadenza", "prossimoPasso", "note", "preventivo_id", "origine", "modelli_display", "misure_display", "bifacciale", "cabinet_da_sottrarre", "righe_magazzino_json", "ledwall_configurazioni_json", "p391_unificato", "p391_cabinet_50100", "p391_cabinet_5050", "righe_json", "avviso_giacenza", "giacenza_insufficiente", "dettaglio_giacenza", "magazzino_applicato", "magazzino_in_attesa", "magazzino_applicato_il", "magazzino_stornato_il", "archiviata", "archiviata_il", "completataIl", "aggiornatoIl", "creatoIl", "record_version", "request_token", "aggiornato_da"],
  DOCUMENTI: ["id", "practiceId", "pratica", "cliente", "nome", "tipo", "tipo_pratica_documento", "url", "file_id", "file_name", "file_type", "file_size", "data", "note", "agent_username", "aggiornatoIl", "record_version", "request_token", "aggiornato_da"],
  IMPOSTAZIONI: ["chiave", "valore", "note"],
  PATCH_NOTES: ["chiave", "valore"],
  PATCH_ITEMS: ["emoji", "title", "text", "attivo"],
  ARCHIVIO_PREVENTIVI: ["id_preventivo", "data_salvataggio", "quote_scope", "agent_username", "agent_display_name", "numero_preventivo", "data_preventivo", "cliente_azienda", "cliente_referente", "prodotto_principale", "misura_principale_cm", "led_count", "totale_led_cliente", "totale_led_agente", "totale_installazione", "totale_provvigione", "totale_trasferta", "finanziaria_selezionata", "assistenza_integrata", "costo_assistenza_integrato", "base_assistenza_prodotti", "percentuale_assistenza", "durata_assistenza_mesi", "valore_minimo_finanziato", "totale_margine_cliente", "totale_margine_agente", "totale_preventivo_riferimento", "agente", "cliente_visibile", "payload_criptato", "salt", "iv", "versione_planner", "versione_config", "note", "saved_by_login", "login_enabled", "password_visibile", "id_preventivo_visibile", "payload_json_completo", "led_json", "sequence_protected", "deleted_at", "delete_note", "save_request_token"],
  MOVIMENTI_MAGAZZINO: ["id", "data", "practiceId", "numero_pratica", "cliente", "product_id", "sku", "prodotto", "quantita", "tipo_movimento", "giacenza_prima", "giacenza_dopo", "username", "note", "request_token"],
  NOTIFICHE: ["id", "data", "recipient_username", "recipient_name", "practiceId", "numero_pratica", "stato_precedente", "nuovo_stato", "titolo", "messaggio", "letta", "letta_il", "actor_username"],
  EMAIL_CODA: ["id", "created_at", "status", "attempts", "next_attempt_at", "to", "subject", "sender_name", "body", "html_body", "notification_id", "actor_username", "last_error", "sent_at"],
  LOG: ["data", "username", "ruolo", "azione", "entita", "record_id", "dettaglio"]
};

/* Le tabelle operative restano visibili per rendere il database semplice da
   consultare. Quelle tecniche sono indispensabili al sistema ma vengono
   nascoste: il codice continua a leggerle e scriverle normalmente. */
var SEEMAX_VISIBLE_SHEETS_V2160_ = {
  AGENTI: true,
  PRODOTTI_LED: true,
  CLIENTI: true,
  PRATICHE: true,
  DOCUMENTI: true,
  IMPOSTAZIONI: true,
  MOVIMENTI_MAGAZZINO: true
};

/* Queste colonne possono contenere il placeholder amministrativo 0000.
   Il formato testo impedisce a Google Fogli di convertirlo nel numero 0. */
var ADMIN_UNKNOWN_TEXT_COLUMNS = {
  CLIENTI: ["ragioneSociale", "referente", "piva", "codice_fiscale", "sdi", "pec", "email", "iban", "telefono", "regione", "provincia", "comune", "cap", "localita", "indirizzo", "civico", "citta"],
  PRATICHE: ["installazione_regione", "installazione_provincia", "installazione_comune", "installazione_cap", "installazione_localita", "installazione_indirizzo", "installazione_civico", "cloud_username", "cloud_password"]
};

function setupSeemaxDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Apri questo script dal Foglio Google da utilizzare come database.");
  PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", ss.getId());
  Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
  seedSettings_();
  prepareCommunicationsV2144_();
  ensureEmailQueueTriggerV2151_();
  migrateRevenueTargetV151_();
  seedProducts_();
  initializeInventoryV11_();
  backfillPracticeInventoryV12_();
  backfillPracticeStockWarningsV2100_();
  backfillLedwallConfigurationsV2120_();
  migratePracticeStatusesV13_();
  migrateClientFiscalV17_();
  migrateClientSharingV18_();
  managementDocumentsFolder_();
  seedPlaceholderAdmin_();
  backfillExistingIds_();
  assignUniquePracticePrefixesV2162_();
  rebuildPracticeCountersV2140_();
  normalizeAdminUnknownPlaceholdersV2121_();
  styleSheets_();
  organizeActiveSheetsForReleaseV2160_();
  return "DATABASE SEEMAX 2.24.0 configurato: magazzino sincronizzato, Planner con nuova sessione e protezione GRENKE sulla durata massima selezionata.";
}


function upgradeSeemaxV11() {
  var ss = db_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
  seedSettings_();
  migrateRevenueTargetV151_();
  initializeInventoryV11_();
  backfillPracticeInventoryV12_();
  migratePracticeStatusesV13_();
  migrateClientFiscalV17_();
  migrateClientSharingV18_();
  managementDocumentsFolder_();
  setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.9.0 · Archivio pratiche concluse, import Planner evidenziato e assegnazione agente ADMIN.");
  styleSheets_();
  return "SEEMAX v2.9.0 configurato: pratiche concluse protette e assegnazione agente attiva.";
}

function upgradeSeemaxV24() {
  var ss = db_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
  setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.9.0 · Archivio pratiche concluse, import Planner evidenziato e assegnazione agente ADMIN.");
  styleSheets_();
  return "SEEMAX v2.9.0 configurato: pratiche concluse protette e assegnazione agente attiva.";
}

function upgradeSeemaxV28() {
  return upgradeSeemaxV24();
}

function upgradeSeemaxV281() {
  return upgradeSeemaxV24();
}

function upgradeSeemaxV282() {
  return upgradeSeemaxV24();
}

function upgradeSeemaxV283() {
  var ss = db_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
  seedSettings_();
  setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.9.0 · Archivio pratiche concluse, import Planner evidenziato e assegnazione agente ADMIN.");
  styleSheets_();
  return "SEEMAX v2.9.0 configurato: pratiche concluse protette e assegnazione agente attiva.";
}

function upgradeSeemaxV290() {
  return upgradeSeemaxV2100();
}

function upgradeSeemaxV2100() {
  var ss = db_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
  seedSettings_();
  backfillPracticeStockWarningsV2100_();
  setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.10.0 · Deroga ADMIN 0000, avvisi giacenza, movimenti manuali e organizzazione pratiche.");
  styleSheets_();
  return "SEEMAX v2.10.0 configurato: deroga ADMIN, avvisi giacenza e carico/scarico magazzino attivi.";
}

function upgradeSeemaxV2110() {
  var ss = db_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
  seedSettings_();
  setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.11.0 · Paginazione a 6 elementi, ordinamento cronologico e assegnazione clienti agli agenti.");
  styleSheets_();
  return "SEEMAX v2.11.0 configurato: elenchi paginati e assegnazione clienti ADMIN attivi.";
}

function upgradeSeemaxV2120() {
  var ss = db_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
  seedSettings_();
  backfillLedwallConfigurationsV2120_();
  setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.12.0 · Pratiche multi-Ledwall e gestione non bloccante delle giacenze insufficienti.");
  styleSheets_();
  return "SEEMAX v2.12.0 configurato: pratiche multi-Ledwall e impegni magazzino in attesa attivi.";
}

function upgradeSeemaxV2121() {
  var ss = db_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
  seedSettings_();
  backfillExistingIds_();
  normalizeAdminUnknownPlaceholdersV2121_();
  setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.12.1 · Placeholder ADMIN 0000 preservati negli indirizzi e durante l'inserimento delle pratiche.");
  styleSheets_();
  return "SEEMAX v2.12.1 configurato: placeholder 0000 normalizzati e indirizzi con dati sconosciuti compatibili con le pratiche.";
}

function upgradeSeemaxV2130() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    /* Consolida eventuali righe prodotto legacy senza sostituire i valori
       presenti nel foglio. PRODOTTI_LED resta l'unica fonte delle giacenze. */
    initializeInventoryV11_();
    backfillPracticeStockWarningsV2100_();
    setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.13.0 · connessione resiliente, giacenze PRODOTTI_LED e controllo avvisi per ADMIN.");
    styleSheets_();
    return "SEEMAX v2.13.0 configurato: sincronizzazione affidabile e controllo amministrativo degli avvisi giacenza attivi.";
  });
}

function upgradeSeemaxV2140() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    rebuildPracticeCountersV2140_();
    setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.14.0 · salvataggi diretti, letture mirate e diagnostica prestazioni.");
    styleSheets_();
    return "SEEMAX v2.14.0 configurato: percorso rapido per clienti e pratiche, contatori pratica e diagnostica tempi attivi.";
  });
}

function upgradeSeemaxV2141() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.14.1 · risposta POST diretta, iframe compatibile e fallback rapido.");
    return "SEEMAX v2.14.1 configurato: risposta immediata del salvataggio e conferma rapida di sicurezza attive.";
  });
}

function upgradeSeemaxV2142() {
  return upgradeSeemaxV2144();
}


function upgradeSeemaxV2143() {
  return upgradeSeemaxV2144();
}
function upgradeSeemaxV2144() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.14.4 · editor unificato del Benvenuto Beta e sorgenti comunicazioni ripulite.");
    styleSheets_();
    return "SEEMAX v2.14.4 configurato: unico Benvenuto Beta editabile, patch notes centralizzate e chiavi obsolete rimosse.";
  });
}

function upgradeSeemaxV2151() {
  return upgradeSeemaxV2152();
}

function upgradeSeemaxV2152() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    rebuildQuoteCountersV2151_();
    setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.15.2 · preventivi e documenti in background con conferma nativa.");
    styleSheets_();
    return "SEEMAX v2.15.2 configurato: salvataggio preventivi confermato e upload documenti non bloccante attivi.";
  });
}

function upgradeSeemaxV2153() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    rebuildQuoteCountersV2151_();
    var resetResult = resetAgentProfilesForLaunchV2153_();
    setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.15.3 · nome PDF, pubblicazione Patch Notes e azzeramento profili agenti.");
    styleSheets_();
    return "SEEMAX v2.15.3 configurato: nome PDF corretto, Patch Notes ripubblicabili e " + resetResult.message;
  });
}

function upgradeSeemaxV2160() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();

    /* La copia completa viene creata prima della rimozione delle schede
       obsolete e prima dell'azzeramento definitivo dei profili agente. */
    var sheetResult = cleanupUnusedSheetsForReleaseV2160_();
    var resetResult = resetAgentProfilesForOfficialReleaseV2160_();
    setSetting_("versione_config", SEEMAX_VERSION, "Upgrade Management Suite v2.16.0 · preparazione al rilascio ufficiale, fogli ordinati e trofei agenti azzerati.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.16.0 pronto per il rilascio: " + resetResult.message + " " + sheetResult.message;
  });
}

function upgradeSeemaxV2161() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    var removedArchiveKeys = clearArchivedQuoteKeysV2161_();
    setSetting_("versione_config", SEEMAX_VERSION, "Aggiornamento correttivo v2.16.1 · caricamento preventivi agenti per ADMIN, autore e ordinamento archivio.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.16.1 configurato: l’ADMIN può caricare, filtrare e ordinare i preventivi di tutti gli agenti. Chiavi archivio rimosse: " + removedArchiveKeys + ".";
  });
}

function upgradeSeemaxV2162() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    var prefixResult = assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    var removedArchiveKeys = clearArchivedQuoteKeysV2161_();
    setSetting_("versione_config", SEEMAX_VERSION, "Aggiornamento correttivo v2.16.2 · prefissi pratica univoci per agente e numerazione definitiva esclusivamente server-side.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.16.2 configurato: " + prefixResult.updated + " prefissi agente riallineati; numerazione pratiche protetta da collisioni. Chiavi archivio rimosse: " + removedArchiveKeys + ".";
  });
}

function upgradeSeemaxV2170() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    setSetting_("versione_config", SEEMAX_VERSION, "Aggiornamento v2.17.0 · documenti visualizzabili e scaricabili nelle pratiche operative, commessa d'ordine locale riservata agli ADMIN.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.17.0 configurato: documenti delle pratiche consultabili e generazione locale delle commesse d'ordine attiva per gli ADMIN.";
  });
}

function upgradeSeemaxV2180() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    /* Consolida i prodotti esistenti senza sovrascrivere prezzi, promozioni
       o giacenze già modificati dall'amministratore e aggiunge i nuovi
       articoli con disponibilità iniziale pari a zero. */
    initializeInventoryV11_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    setSetting_("versione_config", SEEMAX_VERSION, "Aggiornamento v2.18.0 · catalogo Ledwall, Croci e Altri Led, Schermi LCD e configuratore pratiche multiprodotto.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.18.0 configurato: nuovi prodotti a giacenza zero, tre sezioni Catalogo e calcolo pratiche multiprodotto attivi.";
  });
}

function upgradeSeemaxV2190() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    /* Completa i prezzi cliente dei prodotti introdotti nella v2.18.0.
       Eventuali valori non vuoti già personalizzati dall'ADMIN prevalgono
       sui nuovi valori predefiniti durante il consolidamento. */
    initializeInventoryV11_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    setSetting_("versione_config", SEEMAX_VERSION, "Aggiornamento v2.19.0 · Quotation Planner multiprodotto con Ledwall, Croci e LED Extra, Schermi LCD e listini agente/cliente distinti.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.19.0 configurato: Planner Prodotti, nuovi prezzi cliente e creazione pratiche multiprodotto attivi.";
  });
}

function upgradeSeemaxV2200() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    /* Aggiunge i tre nuovi LCD senza sovrascrivere prezzi, promozioni o
       giacenze eventualmente già personalizzati. Le modalità di posa sono
       proprietà del singolo prodotto e vengono lette dal Quotation Planner. */
    initializeInventoryV11_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    setSetting_("versione_config", SEEMAX_VERSION, "Aggiornamento v2.20.0 · Window Shop LCD, LCD Rotating Display e LCD Wall Board con modalità di installazione dedicate.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.20.0 configurato: tre nuovi LCD a giacenza zero e installazioni POSIZIONATO A TERRA, SOLO FORNITURA e A PARETE attive nel Planner.";
  });
}

function upgradeSeemaxV2210() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    initializeInventoryV11_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    var cleanup = removeTransientPracticeColumnsV2210_();
    setSetting_("versione_config", SEEMAX_VERSION, "Aggiornamento correttivo v2.21.0 · recupero pratiche, campi di sincronizzazione locali, caricamento progressivo e interfaccia mobile.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.21.0 configurato: " + cleanup.columns + " colonne tecniche rimosse (" + cleanup.cells + " valori locali); pratiche, caricamento e aggiornamenti non distruttivi attivi.";
  });
}

function upgradeSeemaxV2211() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    initializeInventoryV11_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    var cleanup = removeTransientPracticeColumnsV2210_();
    setSetting_("versione_config", SEEMAX_VERSION, "Aggiornamento correttivo v2.21.1 · ripresa mobile automatica, cache resiliente e riconnessione non distruttiva.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.21.1 configurato: ripresa mobile automatica attiva; " + cleanup.columns + " eventuali colonne tecniche rimosse (" + cleanup.cells + " valori locali).";
  });
}

function upgradeSeemaxV2220() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    initializeInventoryV11_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    var cleanup = removeTransientPracticeColumnsV2210_();
    setSetting_("versione_config", SEEMAX_VERSION, "Aggiornamento v2.22.0 · attività locali, classifiche utenti, pratiche S.Q.P. guidate e Quotation Planner commerciale persistente.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.22.0 configurato: agenda locale, classifiche, importazione S.Q.P. controllata e Planner commerciale attivi; " + cleanup.columns + " eventuali colonne tecniche rimosse (" + cleanup.cells + " valori locali).";
  });
}

function upgradeSeemaxV2221() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    initializeInventoryV11_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    var cleanup = removeTransientPracticeColumnsV2210_();
    setSetting_("versione_config", SEEMAX_VERSION, "Hotfix v2.22.1 · avvio a freddo del Quotation Planner offline e ripristino reale del comando Riprova.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.22.1 configurato: Quotation Planner disponibile al primo avvio offline e comando Riprova ripristinabile; " + cleanup.columns + " eventuali colonne tecniche rimosse (" + cleanup.cells + " valori locali).";
  });
}

function upgradeSeemaxV2222() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    initializeInventoryV11_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    var cleanup = removeTransientPracticeColumnsV2210_();
    setSetting_("versione_config", SEEMAX_VERSION, "Hotfix v2.22.2 · sessione Quotation Planner persistente e assistenza progressiva calcolata esclusivamente sul valore prodotti.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.22.2 configurato: sessione Planner protetta dai refresh in background e assistenza progressiva 15%-19% sul solo valore prodotti; " + cleanup.columns + " eventuali colonne tecniche rimosse (" + cleanup.cells + " valori locali).";
  });
}

function upgradeSeemaxV2223() {
  return withMutationLock_(function () {
    var ss = db_();
    Object.keys(SHEET_SCHEMAS).forEach(function (name) { ensureSheet_(ss, name, SHEET_SCHEMAS[name]); });
    seedSettings_();
    prepareCommunicationsV2144_();
    ensureEmailQueueTriggerV2151_();
    initializeInventoryV11_();
    assignUniquePracticePrefixesV2162_();
    rebuildPracticeCountersV2140_();
    rebuildQuoteCountersV2151_();
    clearArchivedQuoteKeysV2161_();
    var cleanup = removeTransientPracticeColumnsV2210_();
    setSetting_("versione_config", SEEMAX_VERSION, "Hotfix v2.22.3 · protezione GRENKE sulla durata massima selezionata, controllo visibile e verifica automatica prima dell'uscita operativa.");
    styleSheets_();
    organizeActiveSheetsForReleaseV2160_();
    return "SEEMAX v2.22.3 configurato: assistenza GRENKE determinata dalla durata massima selezionata e verificata prima di stampa, salvataggio o invio pratica; " + cleanup.columns + " eventuali colonne tecniche rimosse (" + cleanup.cells + " valori locali).";
  });
}

function upgradeSeemaxV2240() {
  return withMutationLock_(function () {
    setSetting_("versione_config", SEEMAX_VERSION, "Magazzino aggiornato automaticamente, composizione P3.91 disponibile, Planner con nuova sessione e numerazione corrente.");
    rebuildQuoteCountersV2151_();
    var properties = PropertiesService.getScriptProperties();
    if (properties.getProperty("SEEMAX_INVENTORY_REVISION") === null) properties.setProperty("SEEMAX_INVENTORY_REVISION", "0");
    return "SEEMAX 2.24.0 configurato. Dati, giacenze, pratiche, trofei e personalizzazioni conservati.";
  });
}

function removeTransientPracticeColumnsV2210_() {
  var sheet = sheet_("PRATICHE");
  var headers = sheetHeaders_(sheet);
  var lastRow = sheet.getLastRow();
  var removable = [];
  var populatedCells = 0;
  Object.keys(SEEMAX_TRANSIENT_RECORD_FIELDS_).forEach(function (field) {
    var columnIndex = headers.indexOf(field);
    if (columnIndex < 0) return;
    if (lastRow > 1) {
      populatedCells += sheet.getRange(2, columnIndex + 1, lastRow - 1, 1).getDisplayValues().reduce(function (count, row) {
        return count + (String(row[0] || "").trim() ? 1 : 0);
      }, 0);
    }
    removable.push(columnIndex + 1);
  });
  /* Si eliminano da destra verso sinistra per non invalidare gli indici
     successivi. Sono campi locali duplicati o tecnici, mai dati aziendali. */
  removable.sort(function (left, right) { return right - left; }).forEach(function (column) { sheet.deleteColumn(column); });
  invalidateTable_("PRATICHE");
  delete RUNTIME_HEADER_CACHE_.PRATICHE;
  return { columns: removable.length, cells: populatedCells };
}

function clearArchivedQuoteKeysV2161_() {
  var archiveSheet = sheet_("ARCHIVIO_PREVENTIVI");
  var headers = sheetHeaders_(archiveSheet);
  var keyColumn = headers.indexOf("agent_key");
  var lastRow = archiveSheet.getLastRow();
  if (keyColumn < 0 || lastRow < 2) return 0;
  var range = archiveSheet.getRange(2, keyColumn + 1, lastRow - 1, 1);
  var values = range.getDisplayValues();
  var populated = values.reduce(function (count, row) { return count + (String(row[0] || "").trim() ? 1 : 0); }, 0);
  if (populated) range.clearContent();
  invalidateTable_("ARCHIVIO_PREVENTIVI");
  return populated;
}

/* Azzeramento di lancio eseguito una sola volta. Non modifica identità,
   credenziali, ruoli, contatti, pratiche o clienti. Gli ADMIN conservano le
   proprie personalizzazioni e ottengono comunque tutti i trofei dal controllo
   autorizzativo, mentre gli agenti ripartono dai dati creati dopo questo istante. */
function resetAgentProfilesForLaunchV2153_() {
  return resetNonAdminProfilesForRelease_({
    marker: "reset_profili_v2153_eseguito",
    markerAt: "reset_profili_v2153_il",
    actor: "SYSTEM_V2153",
    note: "Azzeramento profili agenti per avvio operativo v2.15.3"
  });
}

function resetAgentProfilesForOfficialReleaseV2160_() {
  return resetNonAdminProfilesForRelease_({
    marker: "reset_profili_v2160_eseguito",
    markerAt: "reset_profili_v2160_il",
    actor: "SYSTEM_V2160",
    note: "Azzeramento definitivo profili e trofei agenti per rilascio ufficiale v2.16.0"
  });
}

function resetNonAdminProfilesForRelease_(options) {
  options = options || {};
  var marker = String(options.marker || "reset_profili_eseguito");
  var markerAt = String(options.markerAt || marker + "_il");
  var actor = String(options.actor || "SYSTEM_RELEASE");
  var note = String(options.note || "Azzeramento profili agenti per rilascio");
  var settings = getSettings_(true);
  if (normalizeYesNo_(settings[marker], "NO") === "SI") {
    if (normalizeYesNo_(settings.beta_sblocca_trofei, "NO") !== "NO") {
      upsertSettingsBatch_({ beta_sblocca_trofei: "NO" }, "Trofei beta disattivati per il lancio");
    }
    return { reset: false, agents: 0, reset_at: String(settings[markerAt] || ""), message: "reset profili già eseguito in precedenza." };
  }

  var agentsSheet = sheet_("AGENTI");
  var headers = sheetHeaders_(agentsSheet);
  var rowCount = Math.max(0, agentsSheet.getLastRow() - 1);
  var usernameIndex = headers.indexOf("username");
  var roleIndex = headers.indexOf("ruolo");
  var resetAt = new Date().toISOString();
  var resetCount = 0;

  if (rowCount > 0 && usernameIndex >= 0 && roleIndex >= 0) {
    var usernames = agentsSheet.getRange(2, usernameIndex + 1, rowCount, 1).getDisplayValues();
    var roles = agentsSheet.getRange(2, roleIndex + 1, rowCount, 1).getDisplayValues();
    var resetRows = usernames.map(function (row, index) {
      var hasUser = String(row[0] || "").trim() !== "";
      var isAgent = String(roles[index][0] || "AGENTE").trim().toUpperCase() !== "ADMIN";
      if (hasUser && isAgent) resetCount += 1;
      return hasUser && isAgent;
    });
    var defaults = {
      nome_profilo: "",
      descrizione_profilo: "",
      tema_profilo: "gradient",
      colore_profilo: "#0B5EC4",
      icona_profilo: "",
      bacheca_trofei_json: "[]",
      trofei_reset_il: resetAt
    };
    Object.keys(defaults).forEach(function (field) {
      var columnIndex = headers.indexOf(field);
      if (columnIndex < 0) throw new Error("Colonna AGENTI mancante durante il reset: " + field);
      var range = agentsSheet.getRange(2, columnIndex + 1, rowCount, 1);
      var values = range.getValues();
      resetRows.forEach(function (shouldReset, index) {
        if (shouldReset) values[index][0] = defaults[field];
      });
      range.setValues(values);
    });

    var metadataDefaults = {
      aggiornatoIl: function () { return resetAt; },
      aggiornato_da: function () { return actor; },
      request_token: function (index) { return "profile-reset-" + actor.toLowerCase() + "-" + String(usernames[index][0] || "utente").toLowerCase().replace(/[^a-z0-9._-]+/g, "-"); }
    };
    Object.keys(metadataDefaults).forEach(function (field) {
      var columnIndex = headers.indexOf(field);
      if (columnIndex < 0) return;
      var range = agentsSheet.getRange(2, columnIndex + 1, rowCount, 1);
      var values = range.getValues();
      resetRows.forEach(function (shouldReset, index) {
        if (shouldReset) values[index][0] = metadataDefaults[field](index);
      });
      range.setValues(values);
    });

    var versionIndex = headers.indexOf("record_version");
    if (versionIndex >= 0) {
      var versionRange = agentsSheet.getRange(2, versionIndex + 1, rowCount, 1);
      var versionValues = versionRange.getValues();
      resetRows.forEach(function (shouldReset, index) {
        if (shouldReset) versionValues[index][0] = Math.max(0, Number(versionValues[index][0] || 0)) + 1;
      });
      versionRange.setValues(versionValues);
    }
    invalidateTable_("AGENTI");
  }

  var resetSettings = { beta_sblocca_trofei: "NO" };
  resetSettings[marker] = "SI";
  resetSettings[markerAt] = resetAt;
  upsertSettingsBatch_(resetSettings, note);
  return { reset: true, agents: resetCount, reset_at: resetAt, message: resetCount + " profili agente azzerati per il lancio." };
}

/* Crea una copia integrale recuperabile del database una sola volta, quindi
   elimina dal file operativo esclusivamente i fogli non presenti nello schema
   applicativo. Tutti i fogli attivi sono determinati da SHEET_SCHEMAS: non
   esistono liste manuali divergenti tra lettura, scrittura e pulizia. */
function cleanupUnusedSheetsForReleaseV2160_() {
  var ss = db_();
  var activeNames = Object.keys(SHEET_SCHEMAS);
  var activeMap = {};
  activeNames.forEach(function (name) { activeMap[name] = true; });
  var unusedSheets = ss.getSheets().filter(function (sheet) { return !activeMap[sheet.getName()]; });
  var unusedNames = unusedSheets.map(function (sheet) { return sheet.getName(); });
  var settings = getSettings_(true);
  var preReleaseBackupId = String(settings.backup_pre_rilascio_v2160_id || "");
  var backupId = preReleaseBackupId;
  var backupUrl = String(settings.backup_pre_rilascio_v2160_url || "");
  var backupAt = String(settings.backup_pre_rilascio_v2160_il || "");

  /* Alla prima esecuzione il backup protegge anche il reset dei profili. Se
     in futuro compaiono nuove schede estranee, una nuova copia le protegge
     prima di rimuoverle invece di affidarsi al vecchio backup di rilascio. */
  if (!preReleaseBackupId || unusedSheets.length) {
    SpreadsheetApp.flush();
    var createdAt = new Date();
    var stamp = Utilities.formatDate(createdAt, Session.getScriptTimeZone() || "Europe/Rome", "yyyy-MM-dd_HH-mm-ss");
    var backupFile = DriveApp.getFileById(ss.getId()).makeCopy(ss.getName() + " - BACKUP PRE-RILASCIO 2.16.0 - " + stamp);
    backupId = backupFile.getId();
    backupUrl = "https://docs.google.com/spreadsheets/d/" + backupId + "/edit";
    backupAt = createdAt.toISOString();
    var backupSettings = {
      backup_pulizia_v2160_ultimo_id: backupId,
      backup_pulizia_v2160_ultimo_url: backupUrl,
      backup_pulizia_v2160_ultimo_il: backupAt
    };
    if (!preReleaseBackupId) {
      backupSettings.backup_pre_rilascio_v2160_id = backupId;
      backupSettings.backup_pre_rilascio_v2160_url = backupUrl;
      backupSettings.backup_pre_rilascio_v2160_il = backupAt;
    }
    upsertSettingsBatch_(backupSettings, "Copia integrale automatica precedente alla pulizia e al reset v2.16.0");
  }

  unusedSheets.forEach(function (sheet) { ss.deleteSheet(sheet); });
  RUNTIME_SHEET_CACHE_ = {};
  RUNTIME_HEADER_CACHE_ = {};
  resetRequestDataCaches_();
  upsertSettingsBatch_({
    pulizia_fogli_v2160_eseguita_il: new Date().toISOString(),
    pulizia_fogli_v2160_rimossi: unusedNames.join(", "),
    pulizia_fogli_v2160_backup_url: backupUrl
  }, "Pulizia sicura delle schede non utilizzate dal sistema");
  return {
    removed: unusedNames,
    backup_id: backupId,
    backup_url: backupUrl,
    backup_at: backupAt,
    message: unusedNames.length ? unusedNames.length + " fogli non utilizzati rimossi dopo il backup completo." : "Nessun foglio estraneo allo schema attivo rilevato."
  };
}

function organizeActiveSheetsForReleaseV2160_() {
  var ss = db_();
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet) return;
    if (SEEMAX_VISIBLE_SHEETS_V2160_[name]) sheet.showSheet();
    else sheet.hideSheet();
  });
}

function auditSheetStructureV2160() {
  var ss = db_();
  var activeMap = {};
  Object.keys(SHEET_SCHEMAS).forEach(function (name) { activeMap[name] = true; });
  var sheets = ss.getSheets();
  return {
    version: SEEMAX_VERSION,
    active: sheets.filter(function (sheet) { return activeMap[sheet.getName()]; }).map(function (sheet) { return sheet.getName(); }),
    unused: sheets.filter(function (sheet) { return !activeMap[sheet.getName()]; }).map(function (sheet) { return sheet.getName(); }),
    visible: sheets.filter(function (sheet) { return !sheet.isSheetHidden(); }).map(function (sheet) { return sheet.getName(); }),
    hidden_technical: sheets.filter(function (sheet) { return activeMap[sheet.getName()] && sheet.isSheetHidden(); }).map(function (sheet) { return sheet.getName(); })
  };
}



/* ATTIVITA non viene piu usato come tabella condivisa: la sezione e locale
   sul dispositivo. Questa utility elimina soltanto un vecchio foglio vuoto,
   così nessun dato storico può essere cancellato per errore. */
function removeEmptyLegacyActivitySheetV2130() {
  return withMutationLock_(function () {
    var ss = db_();
    var legacy = ss.getSheetByName("ATTIVITA");
    if (!legacy) return "Il foglio legacy ATTIVITA non esiste.";
    if (legacy.getLastRow() > 1) {
      throw new Error("ATTIVITA contiene righe storiche. Esportale o eliminale manualmente prima di rimuovere il foglio.");
    }
    ss.deleteSheet(legacy);
    resetRuntimeCaches_();
    return "Foglio legacy ATTIVITA vuoto rimosso. Le attività continuano a essere salvate localmente sui dispositivi.";
  });
}

function doGet(e) {
  resetRuntimeCaches_();
  var p = (e && e.parameter) || {};
  if (String(p.action || "") === "management_bridge") return managementBridgeOutput_(p);
  var callback = sanitizeCallback_(p.callback);
  try {
    var action = String(p.action || "ping");
    if (action === "maintenance_receipt") {
      var receiptKey = maintenanceReceiptKey_(p.receipt);
      var saved = receiptKey && CacheService.getScriptCache().get(receiptKey);
      return output_({ ok: true, result: saved ? JSON.parse(saved) : null }, callback);
    }
    var policy = maintenanceStatus_();
    var result = action === "maintenance_status" ? { ok: true, maintenance: policy } :
        !maintenanceRequestAllowed_(policy, p) ? maintenanceBlocked_(policy) : routeGet_(action, p);
    if (result.ok === undefined) result.ok = true;
    return output_(result, callback);
  } catch (error) {
    return output_({ ok: false, error: String(error && error.message ? error.message : error) }, callback);
  }
}

function doPost(e) {
  resetRuntimeCaches_();
  var p = (e && e.parameter) || {};
  var action = String(p.action || "");
  var requestId = String(p.requestId || "").slice(0, 180);
  var result = executeManagementRequest_(action, p, requestId);
  if ((action === "management_set_maintenance" || action === "maintenance_admin_login") && maintenanceReceiptKey_(p.receipt)) {
    // La ricevuta contiene soltanto esito e modalità. Nessun dato dell'account.
    var receipt = result.ok ? { ok: true, maintenance: result.maintenance } :
      { ok: false, error: result.error };
    CacheService.getScriptCache().put(maintenanceReceiptKey_(p.receipt), JSON.stringify(receipt), 300);
    return output_({ ok: true }, "");
  }
  return postResponseOutput_(requestId, result, p.response_origin);
}

function maintenanceReceiptKey_(receipt) {
  return /^[a-f0-9]{32}$/.test(String(receipt || "")) ? "maintenance_receipt_" + receipt : "";
}

function maintenanceStatus_() {
  var raw = PropertiesService.getScriptProperties().getProperty("SEEMAX_MAINTENANCE");
  return raw ? JSON.parse(raw) : { mode: "off", revision: 0 };
}

function maintenanceBlocked_(status) {
  return { ok: false, error: "Seemax Management Suite è in manutenzione.", maintenance: status };
}

function maintenanceAdmin_(p) {
  if (!p || typeof p.agent_username !== "string" || !p.agent_username.trim() ||
      typeof p.agent_key !== "string" || !p.agent_key.trim()) return false;
  var actor = findRowObject_("AGENTI", "username", String(p.agent_username).trim());
  return !!actor && String(actor.chiave_id_agente || "") === String(p.agent_key) &&
    String(actor.stato || "ATTIVO").toUpperCase() === "ATTIVO" && isAdmin_(actor);
}

function maintenanceRequestAllowed_(policy, p) {
  if (policy.mode === "off") return true;
  if (!p || String(p.maintenance_revision) !== String(policy.revision) || !maintenanceAdmin_(p)) return false;
  RUNTIME_MAINTENANCE_REQUEST_ = { agent_username: p.agent_username, agent_key: p.agent_key, maintenance_revision: policy.revision };
  return true;
}

function setMaintenance_(p) {
  var mode = String(p.mode || "");
  if (["off", "calculator", "closed"].indexOf(mode) < 0) throw new Error("Modalità non valida.");
  return withMutationLock_(function () {
    if (!maintenanceAdmin_(p)) {
      throw new Error("Sono necessarie credenziali di un amministratore attivo.");
    }
    var current = maintenanceStatus_();
    if (current.mode === mode) return { ok: true, maintenance: current };
    if (String(current.revision) !== String(p.expected_revision)) throw new Error("La modalità è cambiata. Verifica lo stato aggiornato e riprova.");
    var next = { mode: mode, revision: current.revision + 1 };
    PropertiesService.getScriptProperties().setProperty("SEEMAX_MAINTENANCE", JSON.stringify(next));
    return { ok: true, maintenance: next };
  }, true);
}

function executeManagementRequest_(action, p, requestId) {
  RUNTIME_MAINTENANCE_REQUEST_ = null;
  try {
    if (action === "management_set_maintenance") return setMaintenance_(p);
    var policy = maintenanceStatus_();
    if (action === "maintenance_admin_login") {
      if (!maintenanceAdmin_(p)) throw new Error("Sono necessarie le credenziali di un amministratore attivo.");
      if (policy.mode === "off" || String(p.expected_revision) !== String(policy.revision)) {
        throw new Error("La modalità di manutenzione è cambiata. Verifica lo stato e riprova.");
      }
      return { ok: true, maintenance: policy };
    }
    if (!maintenanceRequestAllowed_(policy, p)) return maintenanceBlocked_(policy);
  } catch (error) { return { ok: false, error: String(error.message || error) }; }
  /* La chiave non entra nella cache esiti né nel recupero delle mutazioni.
     Questa lettura è disponibile nel ponte/POST, mai nel router GET/JSONP. */
  if (action === "management_user_credential") {
    try { return managementUserCredential_(p); }
    catch (error) { return { ok: false, error: String(error && error.message ? error.message : error) }; }
  }
  performanceStart_(action || "post");
  var result;
  try {
    /* Se il browser riprende un POST che sembrava interrotto, lo stesso
       requestId restituisce l'esito precedente senza eseguire di nuovo la
       mutazione. */
    var cacheStarted = new Date().getTime();
    var cachedResult = requestId ? CacheService.getScriptCache().get(managementRequestCacheKey_(requestId)) : "";
    performanceEvent_("cache", "management_request", new Date().getTime() - cacheStarted, { hit: !!cachedResult });
    var cachedPayload = cachedResult ? parseJson_(cachedResult, {}) : null;
    /* Una risposta molto grande viene rappresentata in cache da un marker.
       La mutazione viene quindi richiamata: il request_token scritto nel
       record la rende idempotente e consente di ricostruire la risposta
       completa senza superare il limite di CacheService. */
    if (cachedPayload && !cachedPayload.recover_by_token) result = cachedPayload;
    else if (action === "savequote") result = saveQuotation_(p);
    else result = routeGet_(action, p);
    if (result.ok === undefined) result.ok = true;
  } catch (error) {
    result = { ok: false, error: String(error && error.message ? error.message : error) };
  }
  if (SEEMAX_PERFORMANCE_OPTIONS_.diagnostics && result && typeof result === "object") {
    result.performance = performanceSnapshot_();
  }
  cacheManagementRequestResult_(requestId, result);
  return result;
}

function managementBridgeRpc(request) {
  resetRuntimeCaches_();
  var envelope = request && typeof request === "object" ? request : {};
  var action = String(envelope.action || "");
  if (!SEEMAX_BRIDGE_ACTIONS_[action]) return { ok: false, error: "Azione non consentita dal ponte nativo." };
  var p = envelope.params && typeof envelope.params === "object" ? envelope.params : {};
  var requestId = String(envelope.requestId || p.requestId || "").slice(0, 180);
  p.requestId = requestId;
  /* google.script.run non serializza Date annidate. Il passaggio JSON rende
     la risposta equivalente a quella del percorso HTTP/JSONP. */
  return parseJson_(JSON.stringify(executeManagementRequest_(action, p, requestId)), { ok: false, error: "Risposta non serializzabile." });
}

function allowedFrontendOrigin_(value) {
  var origin = String(value || "").trim().replace(/\/$/, "");
  if (SEEMAX_FRONTEND_ORIGINS_.indexOf(origin) >= 0) return origin;
  if (/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)) return origin;
  return "";
}

function managementBridgeOutput_(p) {
  var parentOrigin = allowedFrontendOrigin_(p.parent_origin);
  var nonce = String(p.bridge_nonce || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 180);
  if (!parentOrigin || nonce.length < 20) {
    return HtmlService.createHtmlOutput("<!doctype html><meta charset='utf-8'><title>Ponte non disponibile</title>")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  var originJson = inlineJsonForScript_(parentOrigin);
  var nonceJson = inlineJsonForScript_(nonce);
  var versionJson = inlineJsonForScript_(SEEMAX_VERSION);
  var html = "<!doctype html><html><head><meta charset='utf-8'><title>Seemax Bridge</title></head><body><script>" +
    "(function(){'use strict';var C='seemax-management-rpc-v1',O=" + originJson + ",N=" + nonceJson + ",V=" + versionJson + ";" +
    "function eachParent(fn){for(var w=window;w.parent!==w;){w=w.parent;fn(w);}}" +
    "function send(m,recipient){var msg=Object.assign({channel:C,nonce:N},m);function post(w){try{w.postMessage(msg,O);}catch(e){}}if(recipient)post(recipient);else eachParent(post);}" +
    "window.addEventListener('message',function(e){var d=e.data||{};if(e.origin!==O||d.channel!==C||d.nonce!==N||d.type!=='request')return;" +
    "var owner=false;eachParent(function(w){if(w===e.source)owner=true;});if(!owner)return;var recipient=e.source;" +
    "var id=String(d.id||''),r=d.request||{};google.script.run.withSuccessHandler(function(x){send({type:'response',id:id,payload:x||{ok:true}},recipient);}).withFailureHandler(function(err){send({type:'response',id:id,payload:{ok:false,error:String(err&&err.message||err||'Errore ponte nativo.')}},recipient);}).managementBridgeRpc(r);});" +
    "send({type:'ready',version:V});setTimeout(function(){send({type:'ready',version:V});},250);" +
    "})();</script></body></html>";
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function inlineJsonForScript_(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function sanitizeResponseOrigin_(value) {
  var origin = String(value || "").trim();
  if (/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(origin)) return origin;
  if (/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)) return origin;
  return "*";
}

function postResponseOutput_(requestId, result, requestedOrigin) {
  var message = inlineJsonForScript_({ requestId: requestId, payload: result });
  var targetOrigin = inlineJsonForScript_(sanitizeResponseOrigin_(requestedOrigin));
  /* HtmlService applica per impostazione predefinita protezioni che possono
     impedire a una risposta POST di essere eseguita dentro l'iframe nascosto
     di GitHub Pages. Questa pagina non contiene interfaccia o comandi: serve
     soltanto a recapitare l'esito autenticato al chiamante. */
  var html = "<!doctype html><html><head><meta charset='utf-8'></head><body><script>" +
    "(function(){var m=" + message + ",o=" + targetOrigin + ";" +
    "function s(w){try{if(w&&w.postMessage)w.postMessage(m,o);}catch(e){}}" +
    "s(window.parent);s(window.top);" +
    "setTimeout(function(){s(window.parent);s(window.top);},60);" +
    "setTimeout(function(){s(window.parent);s(window.top);},240);" +
    "})();</script></body></html>";
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}


function routeGet_(action, p) {
  switch (action) {
    case "ping": return { ok: true, version: SEEMAX_VERSION, serverTime: new Date().toISOString() };
    case "management_login": return managementLogin_(p);
    case "management_health": return managementHealth_(p);
    case "management_bootstrap": return managementBootstrap_(p);
    case "management_list": return managementList_(p);
    case "management_upsert": return managementUpsert_(p);
    case "management_remove": return managementRemove_(p);
    case "management_settings": return managementSettings_(p);
    case "management_save_settings": return managementSaveSettings_(p);
    case "management_admin_content": return managementAdminContent_(p);
    case "management_save_admin_content": return managementSaveAdminContent_(p);
    case "management_mark_message_seen": return managementMarkMessageSeen_(p);
    case "management_save_profile": return managementSaveProfile_(p);
    case "management_create_from_quote": return managementCreateFromQuote_(p);
    case "management_mark_notifications_read": return managementMarkNotificationsRead_(p);
    case "management_upload_document": return managementUploadDocument_(p);
    case "management_upload_and_save_document": return managementUploadAndSaveDocument_(p);
    case "management_upload_status": return managementUploadStatus_(p);
    case "management_mutation_status": return managementMutationStatus_(p);
    case "management_update_practice_documents": return managementUpdatePracticeDocuments_(p);
    case "management_verify_vat": return managementVerifyVat_(p);
    case "management_inventory_adjust": return managementInventoryAdjust_(p);
    case "management_inventory": return managementInventory_(p);
    case "management_set_practice_stock_warning": return managementSetPracticeStockWarning_(p);
    case "config": return plannerConfig_();
    case "version": return { ok: true, version: String(getSettings_().versione_config || SEEMAX_VERSION) };
    case "agentlogin": return plannerAgentLogin_(p);
    case "nextquote": return nextQuote_(p);
    case "listquotes": return listQuotes_(p);
    case "loadquote_agent": return loadQuoteAgent_(p);
    case "deletequote_agent": return deleteQuoteAgent_(p);
    case "loadquote": return loadQuotePublic_(p);
    default: throw new Error("Azione non riconosciuta: " + action);
  }
}

/* ========================= MANAGEMENT APP ========================= */

function managementLogin_(p) {
  /* Il login e una lettura e non deve restare bloccato dietro a un upload o
     a un salvataggio di un altro agente. L'ultimo accesso viene aggiornato
     separatamente, con un lock breve e senza impedire l'accesso. */
  return managementLoginLocked_(p);
}

function managementLoginLocked_(p) {
  var authenticatedUser = authenticate_(p.agent_username, p.agent_key);
  /* La riga viene riletta dal foglio: la cache di autenticazione non deve
     falsare il controllo del primo accesso né lo stato corrente dell'account. */
  var user = findRowObject_("AGENTI", "username", authenticatedUser.username);
  if (!user || String(user.chiave_id_agente || "") !== String(p.agent_key || "") || String(user.stato || "ATTIVO").toUpperCase() !== "ATTIVO") throw new Error("Nome utente o Chiave ID non corretti.");
  var lastAccess = String(user.ultimo_accesso || "").trim();
  var firstAccess = !lastAccess;
  var visibleUser = publicUser_(user);
  visibleUser.primo_accesso = firstAccess;
  touchLoginBestEffort_(user.username);
  return { ok: true, user: visibleUser, first_access: firstAccess, version: SEEMAX_VERSION };
}

function managementBootstrap_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  /* Lettura diretta ad ogni bootstrap: nessuna cache persistente puo
     sostituire giacenza_attuale del foglio PRODOTTI_LED. */
  var inventoryLock = LockService.getScriptLock();
  var inventoryLocked = inventoryLock.tryLock(1200);
  var inventoryRevisionAtRead = inventoryLocked ? Number(PropertiesService.getScriptProperties().getProperty("SEEMAX_INVENTORY_REVISION") || 0) : -1;
  var products;
  try { products = inventoryProductsForRead_(); }
  finally { if (inventoryLocked) inventoryLock.releaseLock(); }
  var allPractices = rowsToObjects_(sheet_("PRATICHE")).map(stripTransientRecordFields_);
  var allClients = rowsToObjects_(sheet_("CLIENTI"));
  var allUsers = rowsToObjects_(sheet_("AGENTI"));
  /* authenticate_ puo usare una cache breve. Per le revisioni dei messaggi
     usiamo invece la riga appena letta dal Foglio, cosi la visualizzazione
     rimane coerente anche passando da un dispositivo a un altro. */
  var currentUserRow = allUsers.filter(function (row) { return String(row.username || "") === String(user.username || ""); })[0] || user;
  var linkedClientIds = {};
  allPractices.forEach(function (practice) { if (practice.clientId) linkedClientIds[String(practice.clientId)] = true; });
  var clients = allClients.filter(function (row) { return canAccessClient_(row, user); }).map(function (row) {
    row.ha_pratiche_collegate = linkedClientIds[String(row.id)] ? "SI" : "NO";
    row.puo_modificare = canEditClient_(row, user) ? "SI" : "NO";
    return row;
  });
  var practices = isAdmin_(user) ? allPractices : allPractices.filter(function (row) { return String(row.agent_username || "") === String(user.username); });
  var allDocuments = rowsToObjects_(sheet_("DOCUMENTI"));
  var documents = isAdmin_(user) ? allDocuments : allDocuments.filter(function (row) { return String(row.agent_username || "") === String(user.username); });
  var activities = [];
  var users = isAdmin_(user) ? allUsers.map(publicUser_) : [publicUser_(currentUserRow)];
  var settings = getSettings_(true);
  var notifications = listNotificationsForUser_(user);
  var movements = isAdmin_(user) ? rowsToObjects_(sheet_("MOVIMENTI_MAGAZZINO")).sort(function (a, b) { return String(b.data || "").localeCompare(String(a.data || "")); }).slice(0, 100) : [];
  var data = { products: products, clients: clients, practices: practices, documents: documents, activities: activities, users: users, rankings: managementRankings_(allUsers, allPractices, allClients), movements: movements, settings: settings, notifications: notifications };
  /* Le patch notes pubbliche vengono caricate anche nella shell principale,
     così la regola Una volta/Sempre vale all'apertura dell'intero sistema e
     non soltanto quando si entra nel Quotation Planner. */
  data.patchNotes = patchNotesContent_(false);
  data.messageState = messageStateForUser_(currentUserRow, settings, data.patchNotes);
  if (isAdmin_(user)) data.adminContent = adminContent_(settings);
  data.dashboard = dashboard_(data, currentUserRow, allPractices, allClients, allUsers);
  return {
    ok: true,
    data: data,
    user: publicUser_(currentUserRow),
    version: SEEMAX_VERSION,
    database_meta: {
      loaded_at: new Date().toISOString(),
      inventory_source: "PRODOTTI_LED.giacenza_attuale",
      inventory_revision: inventoryRevisionAtRead,
      inventory_pending: !inventoryLocked,
      products_count: products.length
    }
  };
}

function managementHealth_(p) {
  var started = new Date().getTime();
  var user = authenticate_(p.agent_username, p.agent_key);
  var ss = db_();
  var required = ["AGENTI", "CLIENTI", "PRATICHE", "PRODOTTI_LED", "DOCUMENTI", "IMPOSTAZIONI"];
  var sheets = {};
  var missing = [];
  required.forEach(function (name) {
    var current = ss.getSheetByName(name);
    if (!current) missing.push(name);
    else sheets[name] = Math.max(0, current.getLastRow() - 1);
  });
  return {
    ok: missing.length === 0,
    version: SEEMAX_VERSION,
    database_name: ss.getName(),
    spreadsheet_suffix: String(ss.getId()).slice(-6),
    sheets: sheets,
    missing_sheets: missing,
    user: user.username,
    inventory_source: "PRODOTTI_LED.giacenza_attuale",
    elapsed_ms: new Date().getTime() - started
  };
}

function managementList_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  var entity = String(p.entity || "");
  var rows = listEntity_(entity, user);
  if (entity === "users") rows = rows.map(publicUser_);
  return { ok: true, rows: rows };
}

function managementUpsert_(p) {
  /* Autenticazione e parsing avvengono prima del lock globale. In questo modo
     gli altri agenti restano in attesa soltanto durante la parte che legge o
     modifica dati condivisi. */
  var user = authenticate_(p.agent_username, p.agent_key);
  var entity = String(p.entity || "");
  assertWritePermission_(entity, user);
  var payload = parseJson_(p.payload, {});
  if (!payload || typeof payload !== "object") throw new Error("Dati non validi.");
  return withMutationLock_(function () { return managementUpsertLocked_(p, user, entity, payload); });
}

function managementUpsertLocked_(p, preparedUser, preparedEntity, preparedPayload) {
  var user = preparedUser || authenticate_(p.agent_username, p.agent_key);
  var entity = preparedEntity || String(p.entity || "");
  assertWritePermission_(entity, user);
  var payload = preparedPayload || parseJson_(p.payload, {});
  if (!payload || typeof payload !== "object") throw new Error("Dati non validi.");
  /* Se il browser conserva una nuova pratica dopo un timeout, il token della
     prima creazione identifica la riga eventualmente già registrata. La nuova
     richiesta diventa quindi un normale aggiornamento versionato, invece di
     essere ignorata come duplicato della creazione originaria. */
  var recoveryRequestToken = entity === "practices" ? String(payload.recovery_request_token || "").trim() : "";
  if (recoveryRequestToken) {
    var recoveredPractice = findRowObject_("PRATICHE", "request_token", recoveryRequestToken);
    if (recoveredPractice) {
      if (!isAdmin_(user) && String(recoveredPractice.agent_username || "") !== String(user.username || "")) throw new Error("Record non autorizzato.");
      payload.id = recoveredPractice.id;
      payload.numero = recoveredPractice.numero;
      payload.expected_record_version = Number(recoveredPractice.record_version || 0);
      delete payload.nuova_pratica;
    }
  }
  delete payload.recovery_request_token;
  var earlyRequestToken = String(payload.request_token || "").trim();
  if (earlyRequestToken && ENTITY_SHEETS[entity]) {
    var earlyDuplicate = findRowObject_(ENTITY_SHEETS[entity], "request_token", earlyRequestToken);
    if (earlyDuplicate) {
      if (entity === "practices" && !isAdmin_(user) && String(earlyDuplicate.agent_username || "") !== String(user.username)) throw new Error("Record non autorizzato.");
      if (entity === "clients" && !canEditClient_(earlyDuplicate, user)) throw new Error("Record non autorizzato.");
      return {
        ok: true,
        row: entity === "users" ? publicUser_(earlyDuplicate) : stripTransientRecordFields_(earlyDuplicate),
        duplicate: true
      };
    }
  }
  var isNewPractice = entity === "practices" && String(payload.nuova_pratica || "NO").toUpperCase() === "SI";
  if (isNewPractice) {
    /* Numero e ID mostrati nel modulo sono soltanto un'anteprima. Una nuova
       pratica non deve mai essere scambiata per una riga storica con lo
       stesso prefisso: il numero definitivo viene assegnato più avanti,
       sotto lo stesso ScriptLock che protegge tutte le scritture. */
    payload.id = "";
    payload.expected_record_version = 0;
  }
  if (["clients", "practices"].indexOf(entity) >= 0) assertAdminUnknownUsage_(payload, user);
  if (["clients", "practices", "documents"].indexOf(entity) >= 0) {
    var ownedRecord = entity === "practices" && payload.id ? findRowObject_("PRATICHE", "id", payload.id) : null;
    payload.agent_username = payload.agent_username || (ownedRecord && ownedRecord.agent_username) || user.username;
  }
  payload.aggiornatoIl = new Date().toISOString();
  if (entity === "practices") {
    var previousPractice = payload.id ? findRowObject_("PRATICHE", "id", payload.id) : null;
    if (previousPractice && normalizePracticeStatus_(previousPractice.stato || "Inserita") === "Completata") {
      throw new Error("La pratica è completata e può essere consultata soltanto in modalità archivio. Per eventuali correzioni intervieni direttamente dal Foglio Google.");
    }
    if (!isAdmin_(user) && previousPractice && String(previousPractice.agent_username || "") !== String(user.username)) {
      throw new Error("Non sei autorizzato a modificare questa pratica.");
    }
    var assignedUser = resolvePracticeAssignee_(user, payload.agent_username, previousPractice);
    payload.agent_username = assignedUser.username;
    payload.agente = userDisplayName_(assignedUser);
    if (!isAdmin_(user) && previousPractice && normalizePracticeStatus_(previousPractice.stato || "Inserita") !== normalizePracticeStatus_(payload.stato || previousPractice.stato || "Inserita")) {
      throw new Error("Solo l'amministratore può modificare lo stato di una pratica.");
    }
    if (!isAdmin_(user) && !previousPractice) payload.stato = "Inserita";
    var isPersonalPurchase = String(payload.tipo_pratica || "").toUpperCase() === "ACQUISTO" && String(payload.destinatario_ordine || "").toUpperCase() === "PER ME";
    var practiceClient = findRowObject_("CLIENTI", "id", payload.clientId || previousPractice && previousPractice.clientId || "");
    if (!isPersonalPurchase && (!practiceClient || !canAccessClient_(practiceClient, user))) throw new Error("Cliente non disponibile o non autorizzato.");
    if (isPersonalPurchase) {
      payload.clientId = "";
      payload.cliente = userDisplayName_(assignedUser);
      payload.intestatario_nome = userDisplayName_(assignedUser);
      payload.intestatario_email = String(assignedUser.email || "");
      payload.intestatario_telefono = String(assignedUser.telefono || "");
      payload.valore_provvigione = 0;
    }
    normalizePracticeLedwallConfigurations_(payload, previousPractice);
    completeClientFromPractice_(payload, user);
    validatePracticeRequiredFields_(payload);
    var practiceRow = upsertPracticeWithInventory_(payload, user, assignedUser);
    if (previousPractice && String(previousPractice.stato || "") !== String(practiceRow.stato || "")) {
      createPracticeStatusNotification_(previousPractice, practiceRow, user);
      log_(user, "STATUS_CHANGE", entity, practiceRow.id || "", String(previousPractice.stato || "") + " -> " + String(practiceRow.stato || ""));
    } else {
      logRoutineUpsert_(user, entity, practiceRow.id || "", "Pratica aggiornata con controllo magazzino");
    }
    /* Le notifiche non vengono rilette dopo ogni salvataggio: il bootstrap e
       la campanella restano le fonti dedicate. Questo elimina una lettura
       completa di NOTIFICHE dal percorso critico della pratica. */
    return { ok: true, row: stripTransientRecordFields_(practiceRow) };
  }
  if (entity === "clients") {
    var existingClient = payload.id ? findRowObject_("CLIENTI", "id", payload.id) : null;
    if (existingClient && !canEditClient_(existingClient, user)) throw new Error("Questo cliente può essere modificato soltanto dal creatore o da un amministratore.");
    var clientOwner = user;
    if (existingClient) {
      var existingOwnerUsername = String(existingClient.creato_da_username || existingClient.agent_username || user.username);
      clientOwner = findRowObject_("AGENTI", "username", existingOwnerUsername) || {
        username: existingOwnerUsername,
        nome_visualizzato: existingClient.creato_da_nome || existingOwnerUsername,
        ruolo: "AGENTE",
        stato: "ATTIVO"
      };
    } else if (isAdmin_(user)) {
      var requestedOwnerUsername = String(payload.client_owner_username || payload.creato_da_username || user.username).trim();
      /* L'utente autenticato è già disponibile: evitiamo una seconda ricerca
         AGENTI quando l'ADMIN assegna il nuovo cliente a sé stesso. */
      var requestedOwner = String(requestedOwnerUsername) === String(user.username)
        ? user
        : findRowObject_("AGENTI", "username", requestedOwnerUsername);
      if (!requestedOwner || String(requestedOwner.stato || "ATTIVO").toUpperCase() !== "ATTIVO") throw new Error("L’utente scelto per il cliente non è disponibile o non è attivo.");
      if (isAdmin_(requestedOwner) && String(requestedOwner.username) !== String(user.username)) throw new Error("Il cliente può essere associato a un agente oppure al tuo profilo amministratore.");
      clientOwner = requestedOwner;
    }
    delete payload.client_owner_username;
    payload.creato_da_username = clientOwner.username;
    payload.creato_da_nome = userDisplayName_(clientOwner);
    payload.agent_username = clientOwner.username;
    payload.creatoIl = existingClient && existingClient.creatoIl || new Date().toISOString();
    payload.condiviso = String(payload.condiviso || existingClient && existingClient.condiviso || "NO").toUpperCase() === "SI" ? "SI" : "NO";
    payload.condiviso_il = payload.condiviso === "SI" ? (existingClient && existingClient.condiviso_il || new Date().toISOString()) : "";
    validateClientFiscalData_(payload, user);
  }
  if (entity === "users") {
    payload.id = payload.username;
    var existingAccount = findRowObject_("AGENTI", "username", payload.username);
    if (!payload.chiave_id_agente) {
      if (existingAccount) payload.chiave_id_agente = existingAccount.chiave_id_agente;
    }
    if (!existingAccount) {
      payload.nome_profilo = "";
      payload.descrizione_profilo = "";
      payload.tema_profilo = "gradient";
      payload.colore_profilo = "#0B5EC4";
      payload.icona_profilo = "";
      payload.bacheca_trofei_json = "[]";
      payload.trofei_reset_il = new Date().toISOString();
    }
    payload.prefisso_pratica = validatePracticePrefixForAccountV2162_(payload, existingAccount);
  }
  var row = upsertEntity_(entity, payload, user);
  if (entity === "clients") logRoutineUpsert_(user, entity, row.id || "", "Salvataggio da Management Suite");
  else log_(user, "UPSERT", entity, row.id || row.username || "", "Salvataggio da Management Suite");
  return { ok: true, row: entity === "users" ? publicUser_(row) : stripTransientRecordFields_(row) };
}


function messagePublicationState_(messageType, settingsOverride, patchOverride) {
  var type = String(messageType || "").trim().toUpperCase();
  var settings = settingsOverride || getSettings_(true);
  if (["WELCOME", "BENVENUTO"].indexOf(type) >= 0) {
    var welcomeRevision = Math.max(1, Number(settings.welcome_message_revision || 1));
    return {
      type: "WELCOME",
      seen_field: "welcome_seen_revision",
      revision: welcomeRevision,
      publication_key: String(settings.welcome_message_publication_key || publicationKeyFromRevisionV2144_("welcome", welcomeRevision, SEEMAX_VERSION))
    };
  }
  if (["PATCH", "PATCH_NOTES", "PATCHNOTES"].indexOf(type) >= 0) {
    /* PATCH_NOTES è l'unica sorgente runtime delle patch notes. */
    var patch = patchOverride || getKeyValueSheet_("PATCH_NOTES");
    var patchRevision = Math.max(1, Number(patch.publication_revision || 1));
    return {
      type: "PATCH_NOTES",
      seen_field: "patch_seen_revision",
      revision: patchRevision,
      publication_key: String(patch.publication_key || publicationKeyFromRevisionV2144_("patch", patchRevision, patch.version || SEEMAX_VERSION))
    };
  }
  throw new Error("Tipo di messaggio non riconosciuto.");
}


function messageStateForUser_(user, settingsOverride, patchOverride) {
  var settings = settingsOverride || getSettings_(true);
  var welcome = messagePublicationState_("WELCOME", settings, patchOverride);
  var patch = messagePublicationState_("PATCH_NOTES", settings, patchOverride);
  return {
    welcome_seen_revision: Number(user && user.welcome_seen_revision || 0),
    patch_seen_revision: Number(user && user.patch_seen_revision || 0),
    welcome_publication_revision: welcome.revision,
    patch_publication_revision: patch.revision
  };
}

function managementMarkMessageSeen_(p) {
  var authenticatedUser = authenticate_(p.agent_username, p.agent_key);
  return withMutationLock_(function () {
    return managementMarkMessageSeenLocked_(authenticatedUser, p);
  });
}

function managementMarkMessageSeenLocked_(authenticatedUser, p) {
  var user = findRowObject_("AGENTI", "username", authenticatedUser.username);
  if (!user) throw new Error("Utente non trovato.");
  var settings = getSettings_(true);
  var patch = getKeyValueSheet_("PATCH_NOTES");
  var publication = messagePublicationState_(p.message_type || p.type, settings, patch);
  var requestedKey = String(p.publication_key || "").trim();
  var requestedRevision = Number(p.publication_revision || 0);

  /* Un popup aperto mentre l'ADMIN ripubblica non deve marcare come vista la
     nuova edizione. In tal caso la richiesta vecchia viene ignorata. */
  if ((requestedKey && requestedKey !== publication.publication_key) ||
      (requestedRevision > 0 && requestedRevision !== publication.revision)) {
    return {
      ok: true,
      stale: true,
      message_type: publication.type,
      publication_revision: publication.revision,
      message_state: messageStateForUser_(user, settings, patch),
      user: publicUser_(user)
    };
  }

  var alreadySeen = Number(user[publication.seen_field] || 0);
  if (alreadySeen < publication.revision) {
    var update = { username: user.username };
    update[publication.seen_field] = publication.revision;
    user = upsertObject_("AGENTI", "username", user.username, update);
  }
  return {
    ok: true,
    stale: false,
    message_type: publication.type,
    publication_revision: publication.revision,
    message_state: messageStateForUser_(user, settings, patch),
    user: publicUser_(user)
  };
}

function managementSaveProfile_(p) {
  return withMutationLock_(function () {
    var user = authenticate_(p.agent_username, p.agent_key);
    var payload = parseJson_(p.payload, {});
    var current = findRowObject_("AGENTI", "username", user.username);
    if (!current) throw new Error("Profilo utente non trovato.");
    var owns = function (field) { return Object.prototype.hasOwnProperty.call(payload, field); };
    var updated = [];
    if (owns("bacheca_trofei_json")) {
      var allowedAchievements = ["month_1", "month_streak_3", "practice_50k", "practice_100k", "clients_10", "purchase_5", "rental_5", "leasing_5", "completed_10", "revenue_250k"];
      if (!isAdmin_(user)) {
        var achievementData = agentOfMonth_(rowsToObjects_(sheet_("PRATICHE")), rowsToObjects_(sheet_("CLIENTI")), user, rowsToObjects_(sheet_("AGENTI")));
        allowedAchievements = (achievementData.achievements || []).filter(function (achievement) { return achievement.unlocked; }).map(function (achievement) { return achievement.id; });
      }
      var board = parseJson_(String(payload.bacheca_trofei_json || "[]"), []);
      if (!Array.isArray(board)) board = [];
      board = board.map(function (id) { return String(id); });
      board = board.filter(function (id, index) { return allowedAchievements.indexOf(id) >= 0 && board.indexOf(id) === index; }).slice(0, 8);
      current.bacheca_trofei_json = JSON.stringify(board);
      updated.push("bacheca");
    }
    if (owns("nome_profilo")) { current.nome_profilo = String(payload.nome_profilo || "").trim().slice(0, 80); updated.push("nome pubblico"); }
    if (owns("descrizione_profilo")) { current.descrizione_profilo = String(payload.descrizione_profilo || "").trim().slice(0, 420); updated.push("descrizione"); }
    if (owns("tema_profilo")) {
      var allowedThemes = ["gradient", "classic", "spotlight", "minimal"];
      var theme = String(payload.tema_profilo || "gradient").toLowerCase();
      current.tema_profilo = allowedThemes.indexOf(theme) >= 0 ? theme : "gradient";
      updated.push("tema");
    }
    if (owns("colore_profilo")) {
      var allowedColors = ["#0B5EC4", "#6D28D9", "#047857", "#B42318", "#A66F00", "#334155"];
      var color = String(payload.colore_profilo || "#0B5EC4").toUpperCase();
      current.colore_profilo = allowedColors.indexOf(color) >= 0 ? color : "#0B5EC4";
      updated.push("colore");
    }
    if (owns("icona_profilo")) {
      var allowedIcons = ["", "👤", "💼", "🚀", "🏆", "🧠", "🎯", "⚡", "🖥️"];
      var icon = String(payload.icona_profilo || "");
      current.icona_profilo = allowedIcons.indexOf(icon) >= 0 ? icon : "";
      updated.push("icona");
    }
    current.aggiornatoIl = new Date().toISOString();
    current.aggiornato_da = user.username;
    current.expected_record_version = Number(current.record_version || 0);
    current.request_token = "profile-" + user.username + "-" + new Date().getTime();
    var row = upsertEntity_("users", current, user);
    log_(user, "UPDATE_PROFILE", "users", user.username, "Aggiornati: " + (updated.join(", ") || "nessun campo"));
    return { ok: true, user: publicUser_(row) };
  });
}

function managementUploadDocument_(p) {
  var requestId = String(p.requestId || "");
  try {
    var user = authenticate_(p.agent_username, p.agent_key);
    var cachedUpload = requestId ? parseJson_(CacheService.getScriptCache().get(managementUploadCacheKey_(requestId)), null) : null;
    if (cachedUpload && cachedUpload.ok && cachedUpload.file_id) return cachedUpload;
    var filename = String(p.filename || "documento").replace(/[\\\/:*?"<>|]+/g, "_");
    var mimeType = String(p.mimeType || "application/octet-stream");
    var raw = String(p.fileBase64 || "");
    var comma = raw.indexOf(",");
    if (comma >= 0) raw = raw.substring(comma + 1);
    if (!raw) throw new Error("File mancante.");
    var bytes = Utilities.base64Decode(raw);
    if (bytes.length > 8 * 1024 * 1024) throw new Error("Il file supera il limite di 8 MB.");
    var folder = managementDocumentsFolder_();
    var file = folder.createFile(Utilities.newBlob(bytes, mimeType, filename));
    file.setDescription("Caricato da " + (user.nome_visualizzato || user.username) + " tramite Seemax Management Suite");
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (sharingError) { /* alcuni domini Workspace impediscono la condivisione pubblica */ }
    var upload = { ok: true, url: file.getUrl(), file_id: file.getId(), file_name: filename, file_size: bytes.length };
    cacheUploadResult_(requestId, upload);
    return upload;
  } catch (error) {
    cacheUploadResult_(requestId, { ok: false, error: String(error && error.message ? error.message : error) });
    throw error;
  }
}

function managementUploadAndSaveDocument_(p) {
  var user=authenticate_(p.agent_username,p.agent_key),payload=parseJson_(p.payload,{});
  if(!payload||typeof payload!=="object"||!payload.request_token)throw new Error("Dati documento non validi.");
  var duplicate=findRowObject_("DOCUMENTI","request_token",payload.request_token);
  if(duplicate){
    if(!isAdmin_(user)&&String(duplicate.agent_username||"")!==String(user.username))throw new Error("Documento non autorizzato.");
    return {ok:true,row:duplicate,duplicate:true};
  }
  var current=payload.id?findRowObject_("DOCUMENTI","id",payload.id):null;
  if(current&&!isAdmin_(user)&&String(current.agent_username||"")!==String(user.username))throw new Error("Documento non autorizzato.");
  if(payload.practiceId){
    var practice=findRowObject_("PRATICHE","id",payload.practiceId);
    if(!practice||(!isAdmin_(user)&&String(practice.agent_username||"")!==String(user.username)))throw new Error("Pratica non autorizzata per il documento.");
  }
  var upload=managementUploadDocument_(p);
  payload.url=upload.url;payload.file_id=upload.file_id;payload.file_size=upload.file_size;payload.file_name=upload.file_name;
  delete payload.file_base64;
  return managementUpsert_({agent_username:p.agent_username,agent_key:p.agent_key,entity:"documents",payload:JSON.stringify(payload)});
}


function managementDocumentsFolder_() {
  var properties = PropertiesService.getScriptProperties();
  var cachedId = String(properties.getProperty("MANAGEMENT_DOCUMENTS_FOLDER_ID") || "");
  if (cachedId) {
    try { return DriveApp.getFolderById(cachedId); } catch (error) { properties.deleteProperty("MANAGEMENT_DOCUMENTS_FOLDER_ID"); }
  }
  var folderName = "SEEMAX MANAGEMENT DOCUMENTI";
  var folders = DriveApp.getFoldersByName(folderName);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);
  properties.setProperty("MANAGEMENT_DOCUMENTS_FOLDER_ID", folder.getId());
  return folder;
}

function managementVerifyVat_(p) {
  authenticate_(p.agent_username, p.agent_key);
  var vatNumber = String(p.vatNumber || "").replace(/\D/g, "");
  if (!validItalianVat_(vatNumber)) throw new Error("Partita IVA formalmente non valida.");
  var response = UrlFetchApp.fetch("https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number", {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ countryCode: "IT", vatNumber: vatNumber }),
    muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  var body = parseJson_(response.getContentText(), {});
  if (code < 200 || code >= 300) throw new Error(body.message || "Servizio VIES temporaneamente non disponibile.");
  return {
    ok: true,
    valid: body.valid === true,
    countryCode: String(body.countryCode || "IT"),
    vatNumber: String(body.vatNumber || vatNumber),
    name: String(body.name || body.traderName || "").trim(),
    address: String(body.address || "").trim(),
    requestDate: body.requestDate || new Date().toISOString()
  };
}

function isAdminUnknownValue_(value) {
  return typeof value === "string" && String(value).trim() === "0000";
}

function isLegacySheetUnknownValue_(value) {
  return value === 0 || (typeof value === "string" && String(value).trim() === "0");
}

function normalizeAdminUnknownTextValue_(value) {
  return isAdminUnknownValue_(value) || isLegacySheetUnknownValue_(value) ? "0000" : value;
}

function hasStoredTextValue_(value) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

function clientStoredTextValue_(client, key) {
  var value = client && client[key];
  if (!hasStoredTextValue_(value) && key === "comune") value = client && client.citta;
  return normalizeAdminUnknownTextValue_(value);
}

function assertAdminUnknownUsage_(payload, user) {
  var containsPlaceholder = (function containsUnknown(value, depth) {
    if (depth > 8) return false;
    if (isAdminUnknownValue_(value)) return true;
    if (Array.isArray(value)) return value.some(function (item) { return containsUnknown(item, depth + 1); });
    if (value && typeof value === "object") {
      return Object.keys(value).some(function (key) { return containsUnknown(value[key], depth + 1); });
    }
    /* Alcuni campi complessi arrivano come JSON serializzato. Anche in quel
       caso la deroga 0000 deve restare esclusivamente amministrativa. */
    if (typeof value === "string" && /^[\[{]/.test(value.trim())) {
      var parsed = parseJson_(value, null);
      return parsed !== null && containsUnknown(parsed, depth + 1);
    }
    return false;
  })(payload || {}, 0);
  if (containsPlaceholder && !isAdmin_(user)) {
    throw new Error("Il valore 0000 come dato non disponibile è riservato agli amministratori.");
  }
}

function validateClientFiscalData_(payload, user) {
  var vatRaw = String(payload.piva || "").trim();
  var ibanRaw = String(payload.iban || "").trim();
  var sdiRaw = String(payload.sdi || "").trim();
  var pecRaw = String(payload.pec || "").trim();
  var emailRaw = String(payload.email || "").trim();
  var vatUnknown = isAdmin_(user) && isAdminUnknownValue_(vatRaw);
  var ibanUnknown = isAdmin_(user) && isAdminUnknownValue_(ibanRaw);
  var sdiUnknown = isAdmin_(user) && isAdminUnknownValue_(sdiRaw);
  var pecUnknown = isAdmin_(user) && isAdminUnknownValue_(pecRaw);
  var emailUnknown = isAdmin_(user) && isAdminUnknownValue_(emailRaw);
  var phoneUnknown = isAdmin_(user) && isAdminUnknownValue_(payload.telefono);
  var vat = vatUnknown ? "0000" : vatRaw.replace(/\D/g, "");
  var iban = ibanUnknown ? "0000" : ibanRaw.replace(/\s+/g, "").toUpperCase();
  var sdi = sdiUnknown ? "0000" : sdiRaw.replace(/\s+/g, "").toUpperCase();
  var pec = pecUnknown ? "0000" : pecRaw.toLowerCase();
  var email = emailUnknown ? "0000" : emailRaw.toLowerCase();
  var emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!String(payload.ragioneSociale || "").trim()) throw new Error("Ragione sociale obbligatoria.");
  if (!sdi && !pec) throw new Error("Inserisci almeno uno tra Codice SDI e PEC.");
  if (sdi && !sdiUnknown && !/^[A-Z0-9]{7}$/.test(sdi)) throw new Error("Il Codice SDI deve contenere esattamente 7 caratteri alfanumerici.");
  if (pec && !pecUnknown && !emailPattern.test(pec)) throw new Error("Indirizzo PEC non valido.");
  if (email && !emailUnknown && !emailPattern.test(email)) throw new Error("Indirizzo e-mail non valido.");
  if (!String(payload.telefono || "").trim() || (!phoneUnknown && String(payload.telefono_valido || "NO").toUpperCase() !== "SI")) throw new Error("Numero di cellulare obbligatorio e non valido.");
  if (vat && !vatUnknown && !validItalianVat_(vat)) throw new Error("Partita IVA formalmente non valida.");
  if (iban && !ibanUnknown && !validIban_(iban)) throw new Error("IBAN formalmente non valido.");
  if (vat && !vatUnknown) {
    var duplicate = findRowObjectsByNormalizedDigits_("CLIENTI", "piva", vat, 25).filter(function (row) {
      return canAccessClient_(row, user) && String(row.id || "") !== String(payload.id || "");
    })[0];
    if (duplicate) throw new Error("Partita IVA già associata al cliente " + (duplicate.ragioneSociale || duplicate.id) + ".");
  }
  payload.piva = vat;
  payload.sdi = sdi;
  payload.pec = pec;
  payload.email = email;
  payload.codice_fiscale = String(payload.codice_fiscale || "").replace(/\s+/g, "").toUpperCase();
  payload.piva_formalmente_valida = vatUnknown ? "DEROGA ADMIN" : (vat ? "SI" : "NO");
  payload.iban = iban;
  payload.iban_valido = ibanUnknown ? "DEROGA ADMIN" : (iban ? "SI" : "NO");
  if (phoneUnknown) {
    payload.telefono = "0000";
    payload.telefono_valido = "DEROGA ADMIN";
  }
  payload.citta = payload.comune || payload.citta || "";
}

function completeClientFromPractice_(practice, user) {
  var clientId = String(practice.clientId || "");
  if (!clientId) return;
  var client = findRowObject_("CLIENTI", "id", clientId);
  if (!client) throw new Error("Cliente selezionato non trovato.");
  var updates = {
    codice_fiscale: practice.client_update_codice_fiscale,
    piva: practice.client_update_piva,
    email: practice.client_update_email,
    iban: practice.client_update_iban
  };
  var practiceType = String(practice.tipo_pratica || "").toUpperCase();
  var requiredClientFields = practiceType === "ACQUISTO" ? ["piva", "email"] : ["codice_fiscale", "piva", "email", "iban"];
  requiredClientFields.forEach(function (key) {
    if (!hasStoredTextValue_(clientStoredTextValue_(client, key)) && !hasStoredTextValue_(updates[key])) throw new Error("Completa il dato cliente mancante: " + key.replace(/_/g, " ") + ".");
  });
  if (String(updates.email || "").trim() && !isAdminUnknownValue_(updates.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(updates.email).trim())) throw new Error("Indirizzo e-mail del cliente non valido.");
  if (String(updates.piva || "").trim() && !isAdminUnknownValue_(updates.piva) && !validItalianVat_(String(updates.piva).replace(/\D/g, ""))) throw new Error("Partita IVA del cliente formalmente non valida.");
  if (String(updates.iban || "").trim() && !isAdminUnknownValue_(updates.iban) && !validIban_(String(updates.iban).replace(/\s+/g, "").toUpperCase())) throw new Error("IBAN del cliente formalmente non valido.");
  var changed = false;
  Object.keys(updates).forEach(function (key) {
    if (!hasStoredTextValue_(clientStoredTextValue_(client, key)) && hasStoredTextValue_(updates[key])) {
      client[key] = String(updates[key]).trim();
      if (key === "piva" && isAdminUnknownValue_(updates[key])) client.piva_formalmente_valida = "DEROGA ADMIN";
      if (key === "iban" && isAdminUnknownValue_(updates[key])) client.iban_valido = "DEROGA ADMIN";
      changed = true;
    }
    delete practice["client_update_" + key];
  });
  var installationUsesClient = String(practice.indirizzo_installazione_tipo || "").toUpperCase() === "COME INDIRIZZO CLIENTE";
  var requiredAddressKeys = ["regione", "provincia", "comune", "cap", "indirizzo", "civico"];
  var allAddressKeys = ["regione", "provincia", "comune", "cap", "localita", "indirizzo", "civico"];
  allAddressKeys.forEach(function (key) {
    var practiceKey = "installazione_" + key;
    if (isLegacySheetUnknownValue_(practice[practiceKey])) practice[practiceKey] = "0000";
  });
  var clientAddressComplete = requiredAddressKeys.every(function (key) { return hasStoredTextValue_(clientStoredTextValue_(client, key)); });
  /* Importa ogni dato disponibile singolarmente. Prima veniva eseguita la
     copia soltanto se l'intera anagrafica era completa: bastava un civico
     mancante perché anche regione/provincia già presenti risultassero vuote. */
  if (installationUsesClient) {
    allAddressKeys.forEach(function (key) {
      var practiceKey = "installazione_" + key;
      if (!hasStoredTextValue_(practice[practiceKey])) practice[practiceKey] = clientStoredTextValue_(client, key) || "";
    });
  }
  var syncAddress = String(practice.sync_installation_to_client || "NO").toUpperCase() === "SI" || (installationUsesClient && !clientAddressComplete);
  if (installationUsesClient && !clientAddressComplete) {
    var missingAddressKeys = requiredAddressKeys.filter(function (key) { return !hasStoredTextValue_(normalizeAdminUnknownTextValue_(practice["installazione_" + key])); });
    if (missingAddressKeys.length) throw new Error("Indirizzo cliente assente: completa " + missingAddressKeys.join(", ") + " dell’installazione.");
  }
  if (syncAddress && !clientAddressComplete) {
    allAddressKeys.forEach(function (key) {
      var value = normalizeAdminUnknownTextValue_(practice["installazione_" + key]);
      if (!hasStoredTextValue_(clientStoredTextValue_(client, key)) && hasStoredTextValue_(value)) { client[key] = value; changed = true; }
    });
    client.citta = client.comune || client.citta || "";
  }
  delete practice.sync_installation_to_client;
  if (!changed) return;
  client.expected_record_version = Number(client.record_version || 0);
  client.request_token = "practice-client-" + String(practice.request_token || Utilities.getUuid());
  client.aggiornatoIl = new Date().toISOString();
  prepareVersionedRecord_("CLIENTI", "id", client.id, client, user);
  upsertObject_("CLIENTI", "id", client.id, client);
}

function createP391Planner() {
  "use strict";
  function integer(value) { var n=Number(value);return Number.isFinite(n)?Math.max(0,Math.floor(n)):0; }
  function geometry(raw) {
    var cols=integer(raw.cols),rows=integer(raw.rows),faces=Number(raw.faces)===2?2:1;
    if(!cols||!rows||cols>4000||rows>4000)throw new Error("Dimensioni P3.91 non valide.");
    return {cols:cols,rows:rows,faces:faces,cells:cols*rows*faces,maxRect:Math.floor(cols*rows/2)*faces};
  }
  function allocate(configurations,stock) {
    var grids=(configurations||[]).map(geometry),cells=0,capacity=0;
    grids.forEach(function(g){cells+=g.cells;capacity+=g.maxRect;});
    var availableRect=integer(stock&&stock.rect),availableSquare=integer(stock&&stock.square);
    var chosen=Math.min(capacity,availableRect),feasible=cells-2*chosen<=availableSquare;
    if(!feasible)chosen=capacity;
    var left=chosen;
    var plans=grids.map(function(g){
      var rect=Math.min(left,g.maxRect);left-=rect;
      return {cols:g.cols,rows:g.rows,faces:g.faces,cells:g.cells,rect:rect,square:g.cells-2*rect,feasible:feasible};
    });
    return {feasible:feasible,rect:chosen,square:cells-2*chosen,plans:plans,availableRect:availableRect,availableSquare:availableSquare};
  }
  function plan(cols,rows,faces,rectStock,squareStock) {
    return allocate([{cols:cols,rows:rows,faces:faces}],{rect:rectStock,square:squareStock}).plans[0];
  }
  function tiles(cols,rows,rectCount) {
    var g=geometry({cols:cols,rows:rows}),needed=integer(rectCount);
    if(needed>g.maxRect)throw new Error("Composizione P3.91 non valida.");
    if(g.cells>1600)return null;
    var pairs=[];
    for(var y=0;y+1<rows;y+=2)for(var x=0;x<cols;x++)pairs.push({x:x,y:y,w:1,h:2});
    if(rows%2)for(var x2=0;x2+1<cols;x2+=2)pairs.push({x:x2,y:rows-1,w:2,h:1});
    var used={},result=[];
    pairs.slice(0,needed).forEach(function(t){
      result.push(t);
      for(var dy=0;dy<t.h;dy++)for(var dx=0;dx<t.w;dx++)used[(t.x+dx)+":"+(t.y+dy)]=true;
    });
    for(var cy=0;cy<rows;cy++)for(var cx=0;cx<cols;cx++)if(!used[cx+":"+cy])result.push({x:cx,y:cy,w:1,h:1});
    return result;
  }
  return {allocate:allocate,plan:plan,tiles:tiles};
}

function normalizePracticeLedwallConfigurations_(practice, previousPractice) {
  var configurations = parseJson_(practice.ledwall_configurazioni_json, []);
  if (!Array.isArray(configurations) || !configurations.length) return;
  var grouped = {};
  var models = [];
  var measures = [];
  var anyBifacial = false;
  var p391Rectangular = 0;
  var p391Square = 0;
  var normalized = configurations.map(function (raw, index) {
    var item = raw && typeof raw === "object" ? raw : {};
    var requestedProductId = String(item.product_id || "").trim();
    var requestedCanonicalId = canonicalProductId_(requestedProductId || item.modello_display || item.prodotto, item.cabX, item.cabY);
    var unifiedP391 = requestedProductId.toUpperCase() === "P391_UNIFIED" || ["p391-50100", "p391-5050"].indexOf(requestedCanonicalId) >= 0;
    var canonicalId = unifiedP391 ? "P391_UNIFIED" : (canonicalProductId_(requestedProductId || item.modello_display || item.prodotto, item.cabX, item.cabY) || requestedProductId);
    var product = unifiedP391 ? null : findInventoryProduct_(canonicalId);
    var calculationMode = unifiedP391 ? "MODULARE" : productCalculationMode_(product || item);
    var inventoryUnit = unifiedP391 ? "CABINET" : productInventoryUnit_(product || item);
    var formatLabel = unifiedP391 ? "Composizione 50×100 + 50×50 cm" : productFormatLabel_(product || item);
    var width = item.larghezza;
    var height = item.altezza;
    var quantityValue = item.quantita_unita !== undefined && item.quantita_unita !== "" ? item.quantita_unita : item.cabinet_necessari;
    var unknownConfiguration = calculationMode === "UNITA" ? isAdminUnknownValue_(quantityValue) : (isAdminUnknownValue_(width) || isAdminUnknownValue_(height));
    if (calculationMode === "UNITA") {
      if (!unknownConfiguration && (!Number.isInteger(Number(quantityValue)) || Number(quantityValue) <= 0)) throw new Error("Prodotto " + (index + 1) + ": quantità non valida.");
    } else {
      if (!isAdminUnknownValue_(width) && (!Number(width) || Number(width) <= 0)) throw new Error("Prodotto " + (index + 1) + ": larghezza non valida.");
      if (!isAdminUnknownValue_(height) && (!Number(height) || Number(height) <= 0)) throw new Error("Prodotto " + (index + 1) + ": altezza non valida.");
      if (!unknownConfiguration && calculationMode === "MODULARE_ESATTO" && product) {
        var exactStepX = Number(product.cabX || 0) / 100;
        var exactStepY = Number(product.cabY || 0) / 100;
        if (!exactModuleMultiple_(width, exactStepX) || !exactModuleMultiple_(height, exactStepY)) {
          throw new Error("Prodotto " + (index + 1) + ": le misure devono essere multipli esatti di " + exactStepX + "×" + exactStepY + " m.");
        }
      }
    }
    var addressType = index === 0 ? "INDIRIZZO UNICO" : String(item.indirizzo_tipo || "INDIRIZZO UNICO").toUpperCase();
    if (["INDIRIZZO UNICO", "PRESSO ALTRO INDIRIZZO"].indexOf(addressType) < 0) addressType = "INDIRIZZO UNICO";
    if (addressType === "PRESSO ALTRO INDIRIZZO") {
      var missing = ["regione", "provincia", "comune", "cap", "indirizzo", "civico"].filter(function (key) {
        return !String(item["installazione_" + key] || "").trim();
      });
      if (missing.length) throw new Error("Prodotto " + (index + 1) + ": completa " + missing.join(", ") + " dell'indirizzo alternativo.");
    }
    var normalizedLines = [];
    var model = String((product && product.nome) || item.modello_display || item.prodotto || "Prodotto").trim();
    var bifacial = calculationMode === "UNITA" ? "NO" : (String(item.bifacciale || "NO").toUpperCase() === "SI" ? "SI" : "NO");
    var faces = bifacial === "SI" ? 2 : 1;
    if (!unknownConfiguration && calculationMode === "UNITA" && product) {
      normalizedLines.push({ product_id: product.id, quantita: Number(quantityValue), descrizione: model });
    } else if (!unknownConfiguration && unifiedP391) {
      var cellsWide = Math.max(1, Math.ceil((Number(width) - 0.00000001) / 0.5));
      var cellsHigh = Math.max(1, Math.ceil((Number(height) - 0.00000001) / 0.5));
      var rectangularCount = cellsWide * Math.floor(cellsHigh / 2) * faces;
      var squareCount = cellsWide * (cellsHigh % 2) * faces;
      if (rectangularCount) normalizedLines.push({ product_id: "p391-50100", quantita: rectangularCount, descrizione: "P3.91 · cabinet 50×100 cm" });
      if (squareCount) normalizedLines.push({ product_id: "p391-5050", quantita: squareCount, descrizione: "P3.91 · cabinet 50×50 cm" });
    } else if (!unknownConfiguration && product) {
      var stepX = Number(product.cabX || 50) / 100;
      var stepY = Number(product.cabY || 50) / 100;
      var count = Math.max(1, Math.ceil((Number(width) - 0.00000001) / stepX)) * Math.max(1, Math.ceil((Number(height) - 0.00000001) / stepY)) * faces;
      normalizedLines.push({ product_id: product.id, quantita: count, descrizione: model });
    } else if (!unknownConfiguration) {
      /* Compatibilità per eventuali prodotti personalizzati creati prima
         della v2.18.0 e non riconducibili a un ID canonico. */
      (Array.isArray(item.stock_lines) ? item.stock_lines : []).forEach(function (line) {
        var fallbackId = canonicalProductId_(line.product_id || line.modello_display, line.cabX, line.cabY) || String(line.product_id || "").trim();
        var fallbackQuantity = Number(line.quantita || 0);
        if (fallbackId && Number.isFinite(fallbackQuantity) && fallbackQuantity > 0) normalizedLines.push({ product_id: fallbackId, quantita: fallbackQuantity, descrizione: String(line.descrizione || line.modello_display || fallbackId) });
      });
    }
    normalizedLines.forEach(function (line) {
      if (!grouped[line.product_id]) grouped[line.product_id] = { product_id: line.product_id, quantita: 0, descrizione: line.descrizione };
      grouped[line.product_id].quantita += Number(line.quantita || 0);
      if (line.product_id === "p391-50100") p391Rectangular += Number(line.quantita || 0);
      if (line.product_id === "p391-5050") p391Square += Number(line.quantita || 0);
    });
    models.push(model);
    measures.push(calculationMode === "UNITA" ? "Prodotto " + (index + 1) + ": " + formatLabel + " · " + String(quantityValue) + " pezzi" : "Prodotto " + (index + 1) + ": " + String(width) + "x" + String(height) + " m");
    if (bifacial === "SI") anyBifacial = true;
    return {
      id: String(item.id || "product-" + (index + 1)), product_id: canonicalId, modello_display: model,
      larghezza: width, altezza: height, bifacciale: bifacial,
      quantita_unita: calculationMode === "UNITA" ? quantityValue : "",
      tipo_calcolo: calculationMode, unita_magazzino: inventoryUnit, formato_label: formatLabel,
      catalogo_tab: unifiedP391 ? "LEDWALL" : productCatalogTab_(product || item),
      cabinet_necessari: unknownConfiguration ? "0000" : normalizedLines.reduce(function (sum, line) { return sum + Number(line.quantita || 0); }, 0),
      stock_lines: normalizedLines, indirizzo_tipo: addressType,
      installazione_regione: String(item.installazione_regione || ""), installazione_provincia: String(item.installazione_provincia || ""),
      installazione_comune: String(item.installazione_comune || ""), installazione_cap: String(item.installazione_cap || ""),
      installazione_localita: String(item.installazione_localita || ""), installazione_indirizzo: String(item.installazione_indirizzo || ""),
      installazione_civico: String(item.installazione_civico || "")
    };
  });
  resolveP391Configurations_(normalized, previousPractice);
  grouped = {}; p391Rectangular = 0; p391Square = 0;
  normalized.forEach(function (item) {
    (item.stock_lines || []).forEach(function (line) {
      if (!grouped[line.product_id]) grouped[line.product_id] = { product_id: line.product_id, quantita: 0, descrizione: line.descrizione };
      grouped[line.product_id].quantita += Number(line.quantita || 0);
      if (line.product_id === "p391-50100") p391Rectangular += Number(line.quantita || 0);
      if (line.product_id === "p391-5050") p391Square += Number(line.quantita || 0);
    });
  });
  var inventoryRows = Object.keys(grouped).map(function (key) { return grouped[key]; });
  practice.ledwall_configurazioni_json = JSON.stringify(normalized);
  practice.righe_magazzino_json = JSON.stringify(inventoryRows);
  practice.modelli_display = models.join(" | ");
  practice.misure_display = measures.join(" | ");
  practice.bifacciale = anyBifacial ? "SI" : "NO";
  practice.cabinet_da_sottrarre = inventoryRows.length ? inventoryRows.map(function (line) { return line.descrizione + ": " + line.quantita; }).join(" | ") : "0000";
  practice.p391_unificato = p391Rectangular || p391Square ? "SI" : "NO";
  practice.p391_cabinet_50100 = p391Rectangular;
  practice.p391_cabinet_5050 = p391Square;
}

function normalizeAdminUnknownPlaceholdersV2121_() {
  Object.keys(ADMIN_UNKNOWN_TEXT_COLUMNS).forEach(function (sheetName) {
    rowsToObjects_(sheet_(sheetName)).forEach(function (record) {
      var changed = false;
      ADMIN_UNKNOWN_TEXT_COLUMNS[sheetName].forEach(function (field) {
        if (!isLegacySheetUnknownValue_(record[field])) return;
        record[field] = "0000";
        changed = true;
      });
      if (sheetName === "CLIENTI") {
        if (record.piva === "0000" && record.piva_formalmente_valida !== "DEROGA ADMIN") { record.piva_formalmente_valida = "DEROGA ADMIN"; changed = true; }
        if (record.iban === "0000" && record.iban_valido !== "DEROGA ADMIN") { record.iban_valido = "DEROGA ADMIN"; changed = true; }
        if (record.telefono === "0000" && record.telefono_valido !== "DEROGA ADMIN") { record.telefono_valido = "DEROGA ADMIN"; changed = true; }
      }
      if (sheetName === "PRATICHE") {
        var configurations = parseJson_(record.ledwall_configurazioni_json, []);
        if (Array.isArray(configurations) && configurations.length) {
          configurations.forEach(function (configuration) {
            ["installazione_regione", "installazione_provincia", "installazione_comune", "installazione_cap", "installazione_localita", "installazione_indirizzo", "installazione_civico"].forEach(function (field) {
              if (isLegacySheetUnknownValue_(configuration[field])) { configuration[field] = "0000"; changed = true; }
            });
          });
          if (changed) record.ledwall_configurazioni_json = JSON.stringify(configurations);
        }
      }
      if (changed && record.id) upsertObject_(sheetName, "id", record.id, record);
    });
  });
}

function migrateClientFiscalV17_() {
  rowsToObjects_(sheet_("CLIENTI")).forEach(function (client) {
    var previous = String(client.piva || "").replace(/\s+/g, "").toUpperCase();
    if (/^[A-Z0-9]{16}$/.test(previous) && /[A-Z]/.test(previous) && !client.codice_fiscale) {
      client.codice_fiscale = previous;
      client.piva = "";
      client.piva_formalmente_valida = "NO";
      upsertObject_("CLIENTI", "id", client.id, client);
    }
  });
}

function migrateClientSharingV18_() {
  rowsToObjects_(sheet_("CLIENTI")).forEach(function (client) {
    var changed = false;
    if (!client.creato_da_username && client.agent_username) { client.creato_da_username = client.agent_username; changed = true; }
    if (!client.creato_da_username) { client.creato_da_username = "admin"; changed = true; }
    if (!client.creato_da_nome) {
      client.creato_da_nome = userDisplayName_(findRowObject_("AGENTI", "username", client.creato_da_username) || { username: client.creato_da_username });
      changed = true;
    }
    if (!client.condiviso) { client.condiviso = "NO"; changed = true; }
    if (changed) upsertObject_("CLIENTI", "id", client.id, client);
  });
}

function validItalianVat_(vat) {
  if (!/^\d{11}$/.test(String(vat || ""))) return false;
  var sum = 0;
  for (var index = 0; index < 10; index++) {
    var number = Number(vat.charAt(index));
    if (index % 2 === 1) {
      number *= 2;
      if (number > 9) number -= 9;
    }
    sum += number;
  }
  return (10 - (sum % 10)) % 10 === Number(vat.charAt(10));
}

function validIban_(value) {
  var iban = String(value || "").replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban) || iban.length < 15 || iban.length > 34) return false;
  var rearranged = iban.substring(4) + iban.substring(0, 4);
  var remainder = 0;
  for (var index = 0; index < rearranged.length; index++) {
    var char = rearranged.charAt(index);
    var expanded = /\d/.test(char) ? char : String(char.charCodeAt(0) - 55);
    for (var digit = 0; digit < expanded.length; digit++) remainder = (remainder * 10 + Number(expanded.charAt(digit))) % 97;
  }
  return remainder === 1;
}

function cacheUploadResult_(requestId, result) {
  if (!requestId) return;
  try { CacheService.getScriptCache().put(managementUploadCacheKey_(requestId), JSON.stringify(result), 600); }
  catch (error) { /* la verifica puo essere ripetuta dal documento salvato */ }
}

function hashedCacheKey_(prefix, requestId) {
  var text = String(requestId || "");
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return prefix + Utilities.base64EncodeWebSafe(digest).replace(/=+$/g, "");
}

function managementRequestCacheKey_(requestId) {
  return hashedCacheKey_("management_request_", requestId);
}

function managementUploadCacheKey_(requestId) { return hashedCacheKey_("management_upload_", requestId); }

function cacheManagementRequestResult_(requestId, result) {
  /* Gli errori di convalida non vengono memorizzati: l'utente deve poter
     correggere lo stesso modulo e reinviarlo subito. I successi, invece,
     restano recuperabili e idempotenti. */
  if (!requestId || !result || result.ok === false) return;
  var serialized;
  try { serialized = JSON.stringify(result); }
  catch (error) { serialized = JSON.stringify({ ok: false, error: "Risposta non serializzabile." }); }
  /* CacheService accetta valori limitati. Il marker conserva lo stato della
     richiesta senza permettere a un risultato grande di far fallire il POST;
     al retry il backend ricostruisce il record attraverso request_token. */
  /* Usiamo una soglia prudenziale: il limite di CacheService e espresso in
     byte, mentre String.length misura unita UTF-16. Testi accentati e dati
     JSON possono quindi occupare piu byte dei caratteri conteggiati. */
  if (serialized.length > 70000) serialized = JSON.stringify({ ok: true, recover_by_token: true });
  try { CacheService.getScriptCache().put(managementRequestCacheKey_(requestId), serialized, 600); }
  catch (error) { /* La cache e un aiuto al trasporto, non il dato definitivo. */ }
}

function managementMutationStatus_(p) {
  authenticate_(p.agent_username, p.agent_key);
  var requestId = String(p.requestId || "").slice(0, 180);
  if (!requestId) throw new Error("Identificativo salvataggio mancante.");
  var waitMs = Math.max(0, Math.min(3000, Number(p.wait_ms || 0)));
  var started = new Date().getTime();
  var raw = "";
  var cache = CacheService.getScriptCache();
  do {
    raw = cache.get(managementRequestCacheKey_(requestId));
    if (raw || !waitMs || new Date().getTime() - started >= waitMs) break;
    Utilities.sleep(100);
  } while (true);
  var result = raw ? parseJson_(raw, {}) : null;
  return {
    ok: true,
    completed: !!raw && !(result && result.recover_by_token),
    result: result && !result.recover_by_token ? result : null,
    recover_by_token: !!(result && result.recover_by_token),
    waited_ms: new Date().getTime() - started
  };
}

function managementUploadStatus_(p) {
  authenticate_(p.agent_username, p.agent_key);
  var requestId = String(p.requestId || "");
  if (!requestId) throw new Error("Identificativo upload mancante.");
  var raw = CacheService.getScriptCache().get(managementUploadCacheKey_(requestId));
  return { ok: true, completed: !!raw, upload: raw ? parseJson_(raw, {}) : null };
}

function managementUpdatePracticeDocuments_(p) {
  return withMutationLock_(function () { return managementUpdatePracticeDocumentsLocked_(p); });
}

function managementUpdatePracticeDocumentsLocked_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  var practiceId = String(p.practice_id || "");
  var practice = findRowObject_("PRATICHE", "id", practiceId);
  if (!practice) throw new Error("Pratica non trovata.");
  if (!isAdmin_(user) && String(practice.agent_username || "") !== String(user.username)) throw new Error("Non sei autorizzato ad aggiornare questa pratica.");
  var requestToken = String(p.request_token || "").trim() || Utilities.getUuid();
  if (String(practice.request_token || "") === requestToken) return { ok: true, row: practice, duplicate: true };
  practice.documenti_caricati_json = String(p.documenti_caricati_json || "[]");
  practice.expected_record_version = Number(practice.record_version || 0);
  practice.request_token = requestToken;
  var version = prepareVersionedRecord_("PRATICHE", "id", practice.id, practice, user);
  if (version.duplicate) return { ok: true, row: version.duplicate, duplicate: true };
  var saved = upsertObject_("PRATICHE", "id", practice.id, practice);
  log_(user, "UPDATE_DOCUMENTS", "practices", practice.id, "Riepilogo allegati pratica aggiornato");
  return { ok: true, row: saved };
}

function managementSetPracticeStockWarning_(p) {
  return withMutationLock_(function () { return managementSetPracticeStockWarningLocked_(p); });
}

function managementSetPracticeStockWarningLocked_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  if (!isAdmin_(user)) throw new Error("Funzione riservata all'amministratore.");
  var practiceId = String(p.practice_id || p.id || "").trim();
  var visibility = String(p.visible || p.avviso_giacenza || "SI").trim().toUpperCase();
  if (!practiceId) throw new Error("Identificativo pratica mancante.");
  if (["SI", "NO"].indexOf(visibility) < 0) throw new Error("Impostazione avviso non valida.");
  var practice = findRowObject_("PRATICHE", "id", practiceId);
  if (!practice) throw new Error("Pratica non trovata.");
  var status = normalizePracticeStatus_(practice.stato || "Inserita");
  if (["Inserita", "Sospesa", "Completata"].indexOf(status) < 0) {
    throw new Error("L'avviso puo essere gestito nelle pratiche Inserite, Sospese o Completate.");
  }
  practice.expected_record_version = Number(p.expected_record_version || practice.record_version || 0);
  practice.request_token = String(p.request_token || Utilities.getUuid());
  practice.avviso_giacenza = visibility;
  var assessment = practiceInventoryAssessment_(practice, String(practice.magazzino_applicato || "NO").toUpperCase() === "SI");
  practice.giacenza_insufficiente = assessment.insufficient ? "SI" : "NO";
  practice.dettaglio_giacenza = assessment.detail;
  var version = prepareVersionedRecord_("PRATICHE", "id", practice.id, practice, user);
  if (version.duplicate) return { ok: true, row: version.duplicate, duplicate: true };
  var saved = upsertObject_("PRATICHE", "id", practice.id, practice);
  log_(user, visibility === "SI" ? "SHOW_STOCK_WARNING" : "HIDE_STOCK_WARNING", "practices", practice.id, "Avviso giacenza " + visibility);
  return { ok: true, row: saved };
}

function managementCreateFromQuote_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  var payload = parseJson_(p.payload, {});
  return withMutationLock_(function () { return managementCreateFromQuoteLocked_(p, user, payload); });
}

function managementCreateFromQuoteLocked_(p, preparedUser, preparedPayload) {
  var user = preparedUser || authenticate_(p.agent_username, p.agent_key);
  var payload = preparedPayload || parseJson_(p.payload, {});
  var requestToken = String(payload.request_token || "").trim() || Utilities.getUuid();
  payload.request_token = requestToken;
  var type = String(payload.tipo_pratica || "").toUpperCase();
  if (["ACQUISTO", "NOLEGGIO", "LEASING"].indexOf(type) < 0) throw new Error("Scegli Acquisto, Noleggio o Leasing.");
  var company = String(payload.cliente_azienda || payload.cliente_referente || "").trim();
  if (!company) throw new Error("Inserisci almeno la ragione sociale o il referente cliente nel S.Q.P.");
  var items = Array.isArray(payload.righe) ? payload.righe : [];
  if (!items.length) throw new Error("Il preventivo non contiene prodotti selezionati.");
  var quoteId = String(payload.preventivo_id || "").trim();
  var tokenPractice = findRowObject_("PRATICHE", "request_token", requestToken);
  if (tokenPractice) {
    return { ok: true, existing: true, duplicate: true, practice: tokenPractice, client: findRowObject_("CLIENTI", "id", tokenPractice.clientId) || {} };
  }
  if (quoteId) {
    var existingPractice = findRowObjectsByField_("PRATICHE", "preventivo_id", quoteId, 25).filter(function (row) {
      return String(row.agent_username || "") === String(user.username);
    })[0];
    if (existingPractice) return { ok: true, existing: true, practice: existingPractice, client: findRowObject_("CLIENTI", "id", existingPractice.clientId) || {} };
  }
  /* Il cliente viene creato/aggiornato soltanto dopo i controlli di
     idempotenza: una conferma tardiva non deve incrementarne nuovamente la
     versione né ripetere una scrittura. */
  var client = findClientForQuote_(payload, user);
  var finance = type === "ACQUISTO" ? "Acquisto diretto" : (type === "NOLEGGIO" ? "Grenke" : "IFIS");
  var number = nextPracticeIdentifier_(user);
  var title = items.map(function (item) {
    return String(item.prodotto || "Prodotto") + " " + String(item.misura_m || item.misura_cm || "");
  }).join(" + ");
  var practice = {
    id: "PR-" + number,
    numero: number,
    clientId: client.id,
    cliente: client.ragioneSociale,
    titolo: title,
    stato: "Inserita",
    finanziaria: finance,
    tipo_pratica: type,
    destinatario_ordine: type === "ACQUISTO" ? "PER CLIENTE" : "",
    valore: Number(payload.valore || 0),
    valore_provvigione: Number(payload.valore_provvigione || 0),
    numero_rate: String(payload.numero_rate || ""),
    periodicita_pagamento: String(payload.periodicita_pagamento || ""),
    indirizzo_installazione_tipo: type === "ACQUISTO" ? "PRESSO ALTRO INDIRIZZO" : "COME INDIRIZZO CLIENTE",
    installazione_comune: String(payload.cliente_localita || ""),
    gestione_ledwall: "",
    documenti_richiesti_json: JSON.stringify(requiredDocumentsForPractice_(type)),
    documenti_caricati_json: "[]",
    agente: user.nome_visualizzato || user.username,
    agent_username: user.username,
    prossimoPasso: type === "ACQUISTO" ? "Attendere accettazione cliente" : "Raccogliere documentazione finanziaria",
    note: String(payload.note || ""),
    preventivo_id: quoteId,
    origine: "SEEMAX QUOTATION PLANNER",
    modelli_display: items.map(function (item) { return String(item.modello_display || item.prodotto || ""); }).filter(Boolean).join(" | "),
    misure_display: items.map(function (item) { return String(item.misura_display || item.misura_m || item.misura_cm || ""); }).filter(Boolean).join(" | "),
    bifacciale: items.some(function (item) { return String(item.bifacciale || "NO").toUpperCase() === "SI"; }) ? "SI" : "NO",
    cabinet_da_sottrarre: items.map(function (item) { return String(item.cabinet_da_sottrarre || item.cabinet || ""); }).filter(Boolean).join(" | "),
    righe_magazzino_json: JSON.stringify(buildInventoryRowsFromItems_(items)),
    ledwall_configurazioni_json: JSON.stringify(buildLedwallConfigurationsFromItems_(items)),
    righe_json: JSON.stringify(items),
    request_token: requestToken,
    avviso_giacenza: "SI",
    magazzino_applicato: "NO",
    magazzino_in_attesa: "NO",
    creatoIl: new Date().toISOString(),
    aggiornatoIl: new Date().toISOString()
  };
  normalizePracticeLedwallConfigurations_(practice);
  var quoteInventoryAssessment = practiceInventoryAssessment_(practice, false);
  practice.giacenza_insufficiente = quoteInventoryAssessment.insufficient ? "SI" : "NO";
  practice.dettaglio_giacenza = quoteInventoryAssessment.detail;
  var version = prepareVersionedRecord_("PRATICHE", "id", practice.id, practice, user);
  if (version.duplicate) practice = version.duplicate;
  else practice = upsertObject_("PRATICHE", "id", practice.id, practice);
  logRoutineAction_(user, "CREATE_FROM_QUOTE", "practices", practice.id, "Pratica " + type + " creata dal S.Q.P. preventivo " + practice.preventivo_id);
  return { ok: true, practice: practice, client: client };
}

function requiredDocumentsForPractice_(type) {
  var normalized = String(type || "").toUpperCase();
  var settings = getSettings_();
  var fields = normalized === "NOLEGGIO"
    ? ["documento_identita", "tessera_sanitaria", "visura", "altra_documentazione"]
    : normalized === "LEASING"
      ? ["documento_identita", "tessera_sanitaria", "preventivo_seemax", "preventivo_ifis", "visura", "altra_documentazione"]
      : [];
  return fields.filter(function (field) { return practiceRequired_(normalized, field, settings); });
}

function findClientForQuote_(payload, user) {
  var selectedId = String(payload.cliente_id_gestionale || "").trim();
  var selected = selectedId ? findRowObject_("CLIENTI", "id", selectedId) : null;
  if (selected && !canAccessClient_(selected, user)) selected = null;
  /* Nel percorso integrato l'anagrafica è già stata validata e salvata dal
     Management Suite. Non sovrascriviamo quindi i dati completi con i pochi
     campi presenti nel preventivo. */
  if (selected) return selected;
  var vat = normalizeKey_(payload.cliente_piva_cf);
  var email = normalizeKey_(payload.cliente_email);
  var company = normalizeKey_(payload.cliente_azienda || payload.cliente_referente);
  var accessibleFirst = function (rows) {
    return (rows || []).filter(function (row) { return canAccessClient_(row, user); })[0] || null;
  };
  var found = selected;
  if (!found && vat) found = accessibleFirst(findRowObjectsByNormalizedText_("CLIENTI", "piva", vat, 25));
  if (!found && email) found = accessibleFirst(findRowObjectsByNormalizedText_("CLIENTI", "email", email, 25));
  if (!found && company) found = accessibleFirst(findRowObjectsByNormalizedText_("CLIENTI", "ragioneSociale", company, 25));
  var record = found || {
    id: uid_("cli"), creatoIl: new Date().toISOString(), condiviso: "NO",
    creato_da_username: user.username, creato_da_nome: userDisplayName_(user)
  };
  record.ragioneSociale = String(payload.cliente_azienda || payload.cliente_referente || record.ragioneSociale || "Cliente S.Q.P.");
  record.referente = String(payload.cliente_referente || record.referente || "");
  record.piva = String(payload.cliente_piva_cf || record.piva || "");
  record.email = String(payload.cliente_email || record.email || "");
  record.telefono = String(payload.cliente_telefono || record.telefono || "");
  record.citta = String(payload.cliente_localita || record.citta || "");
  record.agent_username = record.agent_username || user.username;
  record.creato_da_username = record.creato_da_username || record.agent_username || user.username;
  record.creato_da_nome = record.creato_da_nome || userDisplayName_(user);
  record.expected_record_version = Number(record.record_version || 0);
  prepareVersionedRecord_("CLIENTI", "id", record.id, record, user);
  return upsertObject_("CLIENTI", "id", record.id, record);
}

function practiceNumberValues_() {
  var cached = RUNTIME_TABLE_CACHE_.PRATICHE;
  if (cached) return cached.objects.map(function (row) { return String(row.numero || ""); });
  var sheet = sheet_("PRATICHE");
  var headers = sheetHeaders_(sheet);
  var numberIndex = headers.indexOf("numero");
  var lastRow = sheet.getLastRow();
  if (numberIndex < 0 || lastRow < 2) return [];
  var started = new Date().getTime();
  var values = sheet.getRange(2, numberIndex + 1, lastRow - 1, 1).getDisplayValues().map(function (row) { return String(row[0] || ""); });
  performanceEvent_("read", "PRATICHE.numero", new Date().getTime() - started, { rows: values.length, columns: 1 });
  return values;
}

function nextPracticeNumber_() {
  var year = String(new Date().getFullYear()).slice(-2);
  var nums = practiceNumberValues_().map(function (value) {
    return parseInt(String(value || "0").split("-")[0], 10) || 0;
  });
  var next = (nums.length ? Math.max.apply(null, nums) : 0) + 1;
  return String(next).padStart(3, "0") + "-" + year;
}

function normalizePracticePrefixV2162_(value) {
  var text = String(value || "").trim().toUpperCase();
  try { text = text.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (error) { /* runtime legacy */ }
  return text.replace(/[^A-Z0-9]/g, "").substring(0, 6);
}

function practicePrefixCandidatesV2162_(user) {
  var source = String(user && (user.nome_visualizzato || user.displayName || user.username) || "SM").trim().toUpperCase();
  try { source = source.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (error) { /* runtime legacy */ }
  var parts = source.replace(/[^A-Z0-9]+/g, " ").trim().split(/\s+/).filter(String);
  var first = parts[0] || "S";
  var last = parts.length > 1 ? parts[parts.length - 1] : first;
  var raw = [];
  var explicit = normalizePracticePrefixV2162_(user && user.prefisso_pratica);
  if (explicit) raw.push(explicit);
  if (parts.length > 1) {
    raw.push(first.charAt(0) + last.charAt(0));
    raw.push(first.charAt(0) + last.substring(0, 2));
    raw.push(first.substring(0, 2) + last.charAt(0));
    raw.push(first.charAt(0) + last.substring(0, 3));
    raw.push(first.substring(0, 2) + last.substring(0, 2));
  } else {
    raw.push(first.substring(0, 2));
    raw.push(first.substring(0, 3));
    raw.push(first.substring(0, 4));
  }
  var username = normalizePracticePrefixV2162_(user && user.username);
  if (username) raw.push(username.substring(0, Math.max(2, Math.min(6, username.length))));
  var seen = {};
  return raw.map(normalizePracticePrefixV2162_).filter(function (prefix) {
    if (prefix.length < 2 || seen[prefix]) return false;
    seen[prefix] = true;
    return true;
  });
}

function practicePrefixFromNumberV2162_(number) {
  var match = String(number || "").trim().toUpperCase().match(/^([A-Z][A-Z0-9]{0,5})(\d{4})$/);
  return match ? match[1] : "";
}

function allocatePracticePrefixesV2162_(users, practices) {
  var rows = (users || []).filter(function (user) { return String(user && user.username || "").trim(); });
  var nameOwners = {};
  var knownUsernames = {};
  rows.forEach(function (user) {
    knownUsernames[String(user.username)] = true;
    var nameKey = normalizeKey_(user.nome_visualizzato || user.displayName || user.username);
    if (!nameOwners[nameKey]) nameOwners[nameKey] = [];
    nameOwners[nameKey].push(String(user.username));
  });
  var history = {};
  var historicalOwner = {};
  (practices || []).forEach(function (practice, practiceIndex) {
    var username = String(practice.agent_username || "").trim();
    if (!username || !knownUsernames[username]) {
      var owners = nameOwners[normalizeKey_(practice.agente || "")] || [];
      if (owners.length === 1) username = owners[0];
    }
    var prefix = practicePrefixFromNumberV2162_(practice.numero);
    if (!username || !knownUsernames[username] || !prefix) return;
    if (!history[username]) history[username] = {};
    history[username][prefix] = Number(history[username][prefix] || 0) + 1;
    var suffixMatch = String(practice.numero || "").trim().toUpperCase().match(/(\d{4})$/);
    var sequence = suffixMatch ? Number(suffixMatch[1]) : 999999;
    var owner = historicalOwner[prefix];
    if (!owner || sequence < owner.sequence || (sequence === owner.sequence && practiceIndex < owner.index)) {
      historicalOwner[prefix] = { username: username, sequence: sequence, index: practiceIndex };
    }
  });
  var ranked = rows.map(function (user, index) {
    var counts = history[String(user.username)] || {};
    var historicalTotal = Object.keys(counts).reduce(function (total, prefix) { return total + Number(counts[prefix] || 0); }, 0);
    return { user: user, index: index, historicalTotal: historicalTotal, explicit: normalizePracticePrefixV2162_(user.prefisso_pratica) ? 1 : 0 };
  }).sort(function (left, right) {
    return right.historicalTotal - left.historicalTotal || right.explicit - left.explicit || left.index - right.index;
  });
  var used = {};
  var assignments = {};
  ranked.forEach(function (entry) {
    var user = entry.user;
    var username = String(user.username);
    var counts = history[username] || {};
    var historical = Object.keys(counts).filter(function (prefix) {
      return historicalOwner[prefix] && historicalOwner[prefix].username === username;
    }).sort(function (left, right) { return Number(counts[right] || 0) - Number(counts[left] || 0) || left.localeCompare(right); });
    var candidates = historical.concat(practicePrefixCandidatesV2162_(user));
    var available = function (prefix) {
      var owner = historicalOwner[prefix];
      return prefix && !used[prefix] && (!owner || owner.username === username);
    };
    var chosen = candidates.filter(available)[0] || "";
    if (!chosen) {
      var base = practicePrefixCandidatesV2162_(user)[0] || "SM";
      var suffix = 2;
      chosen = normalizePracticePrefixV2162_(base + suffix);
      while (!available(chosen)) {
        suffix += 1;
        chosen = normalizePracticePrefixV2162_(base.substring(0, Math.max(2, 6 - String(suffix).length)) + suffix);
      }
    }
    assignments[username] = chosen;
    used[chosen] = username;
  });
  return assignments;
}

function assignUniquePracticePrefixesV2162_() {
  var agentSheet = sheet_("AGENTI");
  var headers = sheetHeaders_(agentSheet);
  var prefixIndex = headers.indexOf("prefisso_pratica");
  var lastRow = agentSheet.getLastRow();
  if (prefixIndex < 0 || lastRow < 2) return { updated: 0, assignments: {} };
  var values = agentSheet.getRange(2, 1, lastRow - 1, headers.length).getDisplayValues();
  var users = values.map(function (row) { return objectFromValues_(headers, row); });
  var assignments = allocatePracticePrefixesV2162_(users, rowsToObjects_(sheet_("PRATICHE")));
  var prefixValues = values.map(function (row) {
    var user = objectFromValues_(headers, row);
    return [assignments[String(user.username || "")] || String(row[prefixIndex] || "")];
  });
  var updated = prefixValues.reduce(function (count, row, index) {
    return count + (String(row[0] || "") !== String(values[index][prefixIndex] || "") ? 1 : 0);
  }, 0);
  if (updated) agentSheet.getRange(2, prefixIndex + 1, prefixValues.length, 1).setValues(prefixValues);
  invalidateTable_("AGENTI");
  return { updated: updated, assignments: assignments };
}

function validatePracticePrefixForAccountV2162_(payload, existingAccount) {
  var username = String(payload.username || existingAccount && existingAccount.username || "").trim();
  var existingPrefix = normalizePracticePrefixV2162_(existingAccount && existingAccount.prefisso_pratica);
  var requested = normalizePracticePrefixV2162_(payload.prefisso_pratica || existingPrefix);
  var users = rowsToObjects_(sheet_("AGENTI"));
  if (!requested) {
    var candidate = {};
    Object.keys(existingAccount || {}).forEach(function (key) { candidate[key] = existingAccount[key]; });
    Object.keys(payload || {}).forEach(function (key) { candidate[key] = payload[key]; });
    var found = false;
    users = users.map(function (user) {
      if (String(user.username || "") !== username) return user;
      found = true;
      return candidate;
    });
    if (!found) users.push(candidate);
    requested = allocatePracticePrefixesV2162_(users, rowsToObjects_(sheet_("PRATICHE")))[username] || "";
  }
  if (requested.length < 2 || requested.length > 6) throw new Error("Il prefisso pratiche deve contenere da 2 a 6 lettere o numeri.");
  var duplicate = users.filter(function (user) {
    return String(user.username || "") !== username && normalizePracticePrefixV2162_(user.prefisso_pratica) === requested;
  })[0];
  if (duplicate) throw new Error("Il prefisso pratiche " + requested + " è già assegnato a " + String(duplicate.nome_visualizzato || duplicate.username) + ".");
  if (existingPrefix && requested !== existingPrefix && findRowObject_("PRATICHE", "agent_username", username)) {
    throw new Error("Il prefisso pratiche non può essere modificato perché l’agente possiede già pratiche registrate.");
  }
  return requested;
}

function practiceInitials_(user) {
  var explicit = normalizePracticePrefixV2162_(user && user.prefisso_pratica);
  if (explicit.length >= 2) return explicit;
  var username = String(user && user.username || "").trim();
  if (username) {
    try {
      var fallbackAssignments = allocatePracticePrefixesV2162_(rowsToObjects_(sheet_("AGENTI")), rowsToObjects_(sheet_("PRATICHE")));
      if (fallbackAssignments[username]) return fallbackAssignments[username];
    } catch (error) { /* l'upgrade resta il percorso principale */ }
  }
  return practicePrefixCandidatesV2162_(user)[0] || "SM";
}

function practiceCounterPropertyKey_(prefix) {
  return "SEEMAX_PRACTICE_COUNTER_V2140_" + String(prefix || "SM").replace(/[^A-Z0-9]/gi, "").toUpperCase();
}

function discoverPracticeCounter_(prefix, values) {
  var pattern = new RegExp("^" + String(prefix || "") + "(\\d{4})$", "i");
  return (values || practiceNumberValues_()).reduce(function (current, value) {
    var match = String(value || "").match(pattern);
    return match ? Math.max(current, Number(match[1]) || 0) : current;
  }, 0);
}

function nextPracticeIdentifier_(user) {
  var prefix = practiceInitials_(user);
  var properties = PropertiesService.getScriptProperties();
  var propertyKey = practiceCounterPropertyKey_(prefix);
  var counterReadStarted = new Date().getTime();
  var stored = properties.getProperty(propertyKey);
  performanceEvent_("service", "PropertiesService.practice_counter.get", new Date().getTime() - counterReadStarted, { hit: stored !== null && stored !== "" });
  var current = stored === null || stored === "" ? discoverPracticeCounter_(prefix) : Number(stored || 0);
  var next = Math.max(0, current) + 1;
  var candidate = prefix + String(next).padStart(4, "0");
  /* Se una pratica e stata inserita manualmente nel Foglio, il controllo
     puntuale evita collisioni senza rileggere tutte le colonne di PRATICHE. */
  while (findRowObject_("PRATICHE", "numero", candidate)) {
    next += 1;
    candidate = prefix + String(next).padStart(4, "0");
  }
  var counterWriteStarted = new Date().getTime();
  properties.setProperty(propertyKey, String(next));
  performanceEvent_("service", "PropertiesService.practice_counter.set", new Date().getTime() - counterWriteStarted, {});
  return candidate;
}

function rebuildPracticeCountersV2140_() {
  var counters = {};
  practiceNumberValues_().forEach(function (value) {
    var match = String(value || "").toUpperCase().match(/^([A-Z][A-Z0-9]{0,5})(\d{4})$/);
    if (!match) return;
    counters[match[1]] = Math.max(Number(counters[match[1]] || 0), Number(match[2]) || 0);
  });
  var properties = PropertiesService.getScriptProperties();
  Object.keys(counters).forEach(function (prefix) {
    properties.setProperty(practiceCounterPropertyKey_(prefix), String(counters[prefix]));
  });
  return counters;
}

function rebuildPracticeCountersV2140() {
  return withMutationLock_(function () { return rebuildPracticeCountersV2140_(); });
}

function upsertPracticeWithInventory_(payload, user, identifierUser) {
  var numberingUser = identifierUser || user;
  if (String(payload.nuova_pratica || "NO").toUpperCase() === "SI") {
      payload.numero = nextPracticeIdentifier_(numberingUser);
      payload.id = "PR-" + payload.numero;
      delete payload.nuova_pratica;
  }
  if (!payload.numero || String(payload.numero).toUpperCase() === "AUTO") payload.numero = nextPracticeIdentifier_(numberingUser);
  payload.id = payload.id || "PR-" + payload.numero;
  if (!payload.id) payload.id = uid_("pra");
  var version = prepareVersionedRecord_("PRATICHE", "id", payload.id, payload, user);
  if (version.duplicate) return version.duplicate;
  var existing = version.existing;
    payload.creatoIl = existing && existing.creatoIl || new Date().toISOString();
    var wasApplied = String(existing && existing.magazzino_applicato || "NO").toUpperCase() === "SI";
    var nextStatus = normalizePracticeStatus_(payload.stato || existing && existing.stato || "Inserita");
    payload.stato = nextStatus;
    if (nextStatus === "Completata") {
      payload.completataIl = existing && String(existing.stato || "") === "Completata" && existing.completataIl ? existing.completataIl : new Date().toISOString();
    } else if (existing) payload.completataIl = existing.completataIl || "";
    payload.archiviata = nextStatus === "Bocciata" ? "SI" : "NO";
    payload.archiviata_il = nextStatus === "Bocciata" ? (existing && existing.archiviata_il || new Date().toISOString()) : "";
    var inferredType = String(payload.finanziaria || existing && existing.finanziaria || "") === "Grenke" ? "NOLEGGIO" : (String(payload.finanziaria || existing && existing.finanziaria || "") === "IFIS" ? "LEASING" : "ACQUISTO");
    var practiceType = String(payload.tipo_pratica || existing && existing.tipo_pratica || inferredType).toUpperCase();
    payload.tipo_pratica = practiceType;
    if (nextStatus === "Bocciata" && practiceType === "ACQUISTO") throw new Error("Lo stato Bocciata è disponibile solo per pratiche di noleggio o leasing.");
    var inventorySource = {};
    Object.keys(existing || {}).forEach(function (key) { inventorySource[key] = existing[key]; });
    Object.keys(payload || {}).forEach(function (key) { inventorySource[key] = payload[key]; });
    var hasInventoryRows = inventoryLinesFromPractice_(inventorySource).length > 0;
    var requiresStock = ["Accettata", "Completata"].indexOf(nextStatus) >= 0;
    var releasesStock = ["Inserita", "Sospesa", "Bocciata"].indexOf(nextStatus) >= 0;
    var shouldReverse = releasesStock && wasApplied;
    var requestedWarningVisibility = String(payload.avviso_giacenza || "").toUpperCase();
    payload.avviso_giacenza = existing && !isAdmin_(user)
      ? String(existing.avviso_giacenza || "SI").toUpperCase()
      : (["SI", "NO"].indexOf(requestedWarningVisibility) >= 0
        ? requestedWarningVisibility
        : String(existing && existing.avviso_giacenza || "SI").toUpperCase());
    var inventoryAssessment = practiceInventoryAssessment_(inventorySource, wasApplied);
    payload.giacenza_insufficiente = inventoryAssessment.insufficient ? "SI" : "NO";
    payload.dettaglio_giacenza = inventoryAssessment.detail;
    var shouldApply = requiresStock && !wasApplied && hasInventoryRows && !inventoryAssessment.insufficient;
    payload.magazzino_in_attesa = requiresStock && !wasApplied && (!hasInventoryRows || inventoryAssessment.insufficient) ? "SI" : "NO";
    /* Dopo uno scarico confronta soltanto l'impegno reale di magazzino.
       Il JSON può cambiare ordine/formattazione oppure contenere un nuovo
       indirizzo senza che cabinet e quantità siano stati modificati. */
    var compositionChanged = existing && inventorySignature_(inventorySource) !== inventorySignature_(existing);
    if (wasApplied && compositionChanged && !shouldReverse) {
      throw new Error("La composizione Ledwall non può essere modificata dopo l'impegno di magazzino. Annulla prima la pratica.");
    }
    if (shouldApply) {
      applyInventoryForPractice_(payload, user, -1, "SCARICO_PRATICA_" + nextStatus.toUpperCase());
      payload.magazzino_applicato = "SI";
      payload.magazzino_in_attesa = "NO";
      payload.magazzino_applicato_il = new Date().toISOString();
      payload.magazzino_stornato_il = "";
    } else if (shouldReverse) {
      applyInventoryForPractice_(existing || payload, user, 1, "STORNO_PRATICA");
      payload.magazzino_applicato = "NO";
      payload.magazzino_in_attesa = "NO";
      payload.magazzino_stornato_il = new Date().toISOString();
    } else if (existing) {
      payload.magazzino_applicato = existing.magazzino_applicato || "NO";
      payload.magazzino_applicato_il = existing.magazzino_applicato_il || "";
      payload.magazzino_stornato_il = existing.magazzino_stornato_il || "";
    } else {
      payload.magazzino_applicato = "NO";
    }
  return upsertObject_("PRATICHE", "id", payload.id, payload);
}

function resolveP391Configurations_(configurations, previousPractice) {
  var previous=parseJson_(previousPractice&&previousPractice.ledwall_configurazioni_json,[]);
  var alreadyApplied=String(previousPractice&&previousPractice.magazzino_applicato||"NO").toUpperCase()==="SI";
  var flexible=[],positions=[];
  configurations.forEach(function(item,index){
    if(String(item.product_id).toUpperCase()!=="P391_UNIFIED"||isAdminUnknownValue_(item.cabinet_necessari))return;
    var old=previous[index];
    if(alreadyApplied&&old&&(String(old.product_id).toUpperCase()==="P391_UNIFIED"||["p391-50100","p391-5050"].indexOf(canonicalProductId_(old.product_id))>=0)&&Number(old.larghezza)===Number(item.larghezza)&&Number(old.altezza)===Number(item.altezza)&&String(old.bifacciale||"NO")===String(item.bifacciale||"NO")&&Array.isArray(old.stock_lines)&&old.stock_lines.length){
      item.stock_lines=old.stock_lines;item.cabinet_necessari=old.stock_lines.reduce(function(sum,line){return sum+Number(line.quantita||0);},0);return;
    }
    positions.push(index);
    flexible.push({cols:Math.max(1,Math.ceil((Number(item.larghezza)-1e-8)/0.5)),rows:Math.max(1,Math.ceil((Number(item.altezza)-1e-8)/0.5)),faces:item.bifacciale==="SI"?2:1});
  });
  if(!flexible.length)return;
  var rect=findInventoryProduct_("p391-50100"),square=findInventoryProduct_("p391-5050");
  var allocation=createP391Planner().allocate(flexible,{rect:Number(rect&&rect.giacenza_attuale||0),square:Number(square&&square.giacenza_attuale||0)});
  allocation.plans.forEach(function(plan,index){
    var item=configurations[positions[index]],lines=[];
    if(plan.rect)lines.push({product_id:"p391-50100",quantita:plan.rect,descrizione:"P3.91 · cabinet 50×100 cm"});
    if(plan.square)lines.push({product_id:"p391-5050",quantita:plan.square,descrizione:"P3.91 · cabinet 50×50 cm"});
    item.stock_lines=lines;item.cabinet_necessari=plan.rect+plan.square;
  });
}


function normalizePracticeStatus_(status) {
  var value = String(status || "").trim().toLowerCase();
  var map = {
    "nuova": "Inserita", "preventivo": "Inserita", "documenti": "Inserita", "istruttoria": "Inserita", "delibera": "Inserita", "inserita": "Inserita",
    "accettata": "Accettata", "sospesa": "Sospesa", "annullata": "Sospesa",
    "rifiutata": "Bocciata", "bocciata": "Bocciata",
    "contratto": "Completata", "installazione": "Completata", "chiusa": "Completata", "completata": "Completata"
  };
  if (!map[value]) throw new Error("Stato pratica non valido.");
  return map[value];
}

function migratePracticeStatusesV13_() {
  rowsToObjects_(sheet_("PRATICHE")).forEach(function (practice) {
    var normalized;
    try { normalized = normalizePracticeStatus_(practice.stato || "Inserita"); } catch (error) { normalized = "Inserita"; }
    var changed = practice.stato !== normalized;
    practice.stato = normalized;
    if (!practice.tipo_pratica) { practice.tipo_pratica = practice.finanziaria === "Grenke" ? "NOLEGGIO" : (practice.finanziaria === "IFIS" ? "LEASING" : "ACQUISTO"); changed = true; }
    if (changed) upsertObject_("PRATICHE", "id", practice.id, practice);
  });
}

function listNotificationsForUser_(user) {
  return rowsToObjects_(sheet_("NOTIFICHE")).filter(function (row) {
    return String(row.recipient_username || "") === String(user.username || "");
  }).sort(function (a, b) { return String(b.data || "").localeCompare(String(a.data || "")); }).slice(0, 50);
}

function managementMarkNotificationsRead_(p) {
  return withMutationLock_(function () { return managementMarkNotificationsReadLocked_(p); });
}

function managementMarkNotificationsReadLocked_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  var sheet = sheet_("NOTIFICHE");
  var headers = sheetHeaders_(sheet);
  var recipientIndex = headers.indexOf("recipient_username"), readIndex = headers.indexOf("letta"), readAtIndex = headers.indexOf("letta_il");
  var lastRow = sheet.getLastRow();
  var now = new Date().toISOString();
  if (lastRow > 1 && recipientIndex >= 0 && readIndex >= 0) {
    var found = sheet.getRange(2, recipientIndex + 1, lastRow - 1, 1)
      .createTextFinder(String(user.username || ""))
      .matchCase(true).matchEntireCell(true).useRegularExpression(false).findAll();
    var readValues = sheet.getRange(2, readIndex + 1, lastRow - 1, 1).getValues();
    var unreadRows = found.map(function (range) { return range.getRow(); }).filter(function (rowIndex) {
      return String(readValues[rowIndex - 2][0] || "NO").toUpperCase() !== "SI";
    });
    if (unreadRows.length) {
      sheet.getRangeList(unreadRows.map(function (rowIndex) { return sheet.getRange(rowIndex, readIndex + 1).getA1Notation(); })).setValue("SI");
      if (readAtIndex >= 0) sheet.getRangeList(unreadRows.map(function (rowIndex) { return sheet.getRange(rowIndex, readAtIndex + 1).getA1Notation(); })).setValue(now);
      invalidateTable_("NOTIFICHE");
    }
  }
  return { ok: true, notifications: listNotificationsForUser_(user) };
}

function createPracticeStatusNotification_(before, after, actor) {
  var recipientUsername = String(after.agent_username || before.agent_username || "");
  if (!recipientUsername) return;
  var recipient = findRowObject_("AGENTI", "username", recipientUsername) || {};
  var title = "Pratica " + String(after.numero || after.id || "") + ": " + String(after.stato || "");
  var message = "La pratica " + String(after.numero || after.id || "") + " di " + String(after.cliente || "cliente") + " è passata da " + String(before.stato || "—") + " a " + String(after.stato || "—") + ".";
  var recipientEmail = String(recipient.email || "").trim();
  var outcomeState = String(after.stato || "");
  var shouldPrepareEmail = !!recipientEmail && ["Accettata", "Completata", "Bocciata", "Sospesa"].indexOf(outcomeState) >= 0;
  var id = uid_("not");
  upsertObject_("NOTIFICHE", "id", id, {
    id: id, data: new Date().toISOString(), recipient_username: recipientUsername,
    recipient_name: recipient.nome_visualizzato || recipientUsername, practiceId: after.id,
    numero_pratica: after.numero || "", stato_precedente: before.stato || "", nuovo_stato: after.stato || "",
    titolo: title, messaggio: message, letta: "NO", letta_il: "", actor_username: actor.username || ""
  });
  if (shouldPrepareEmail) {
    try {
      var state = outcomeState;
      var outcome = state.toUpperCase();
      var practiceId = String(after.numero || after.id || "");
      var clientName = String(after.cliente || "cliente");
      var recipientName = userDisplayName_(recipient);
      var subject = "ESITO PRATICA " + practiceId + " - Seemax Management Suite";
      var emailText = "";
      if (state === "Accettata" || state === "Completata") {
        emailText = "Gentile " + recipientName + ", siamo felici di informarti che la pratica " + practiceId + " intestata a " + clientName + " ha avuto esito: " + outcome + ".\n\nPuoi dunque continuare a monitorare lo stato della pratica direttamente in App o dal gestionale.";
      } else if (state === "Bocciata") {
        emailText = "Gentile " + recipientName + ", ci dispiace informarti che la pratica " + practiceId + " intestata a " + clientName + " ha avuto esito: " + outcome + ".\n\nPertanto non sarà più possibile continuare e la pratica sarà automaticamente archiviata.";
      } else if (state === "Sospesa") {
        emailText = "Gentile " + recipientName + ", ti informiamo che la pratica " + practiceId + " intestata a " + clientName + " è stata temporaneamente sospesa.\n\nRiceverai una nuova comunicazione quando lo stato della pratica verrà aggiornato.";
      }
      if (emailText) {
        RUNTIME_DEFERRED_EMAILS_.push({ actor: actor, notificationId: id, message: {
          to: recipientEmail,
          subject: subject,
          name: "Seemax Management Suite",
          body: emailText,
          htmlBody: "<p>" + escapeHtml_(emailText).replace(/\n\n/g, "</p><p>").replace(/\n/g, "<br>") + "</p>"
        } });
      }
    } catch (error) { log_(actor, "EMAIL_NOTIFICATION_ERROR", "notifications", id, String(error && error.message || error)); }
  }
}

function escapeHtml_(value) {
  return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
}

function applyInventoryForPractice_(practice, user, direction, movementType) {
  var lines = inventoryLinesFromPractice_(practice);
  if (!lines.length) throw new Error("La pratica non contiene righe prodotto valide per il magazzino.");
  var products = {};
  var movements = [];
  lines.forEach(function (line) {
    var product = findInventoryProduct_(line.product_id);
    if (!product) throw new Error("Prodotto magazzino non trovato: " + line.product_id);
    products[line.product_id] = product;
    var available = Number(product.giacenza_attuale || 0);
    if (direction < 0 && available < line.quantita) throw new Error("Giacenza insufficiente per " + (product.nome || line.product_id) + ": disponibili " + available + ", richiesti " + line.quantita + ".");
  });
  lines.forEach(function (line) {
    var product = products[line.product_id];
    var before = Number(product.giacenza_attuale || 0);
    var delta = direction * Number(line.quantita || 0);
    var after = before + delta;
    product.giacenza_attuale = after;
    product.expected_record_version = Number(product.record_version || 0);
    prepareVersionedRecord_("PRODOTTI_LED", "id", product.id, product, user);
    upsertObject_("PRODOTTI_LED", "id", product.id, product);
    var movementId = uid_("mov");
    movements.push({
      id: movementId, data: new Date().toISOString(), practiceId: practice.id,
      numero_pratica: practice.numero || "", cliente: practice.cliente || "", product_id: product.id,
      sku: product.sku || product.id, prodotto: product.nome + " · " + productFormatLabel_(product),
      quantita: delta, tipo_movimento: movementType, giacenza_prima: before, giacenza_dopo: after,
      username: user.username, note: "Movimento automatico da stato pratica"
    });
  });
  appendNewObjects_("MOVIMENTI_MAGAZZINO", movements);
}

function practiceInventoryAssessment_(practice, alreadyApplied) {
  if (alreadyApplied || String(practice.magazzino_applicato || "NO").toUpperCase() === "SI") {
    return { insufficient: false, detail: "", shortages: [] };
  }
  var configurations = parseJson_(practice.ledwall_configurazioni_json, []);
  var undefinedConfiguration = Array.isArray(configurations) && configurations.some(function (item) {
    return isAdminUnknownValue_(item && item.cabinet_necessari) || !Array.isArray(item && item.stock_lines) || !item.stock_lines.length;
  });
  if (undefinedConfiguration) {
    return { insufficient: true, detail: "Composizione di uno o più prodotti ancora da completare.", shortages: [] };
  }
  var shortages = [];
  var lines = inventoryLinesFromPractice_(practice);
  if (!lines.length && isAdminUnknownValue_(practice.cabinet_da_sottrarre)) {
    return { insufficient: true, detail: "Composizione prodotti da completare: dato registrato con deroga amministratore.", shortages: [] };
  }
  lines.forEach(function (line) {
    var product = findInventoryProduct_(line.product_id);
    var available = product ? Number(product.giacenza_attuale || 0) : 0;
    var requested = Number(line.quantita || 0);
    if (!product || available < requested) {
      shortages.push({
        product_id: line.product_id,
        product: product ? String(product.nome || line.product_id) : String(line.product_id),
        available: available,
        requested: requested,
        missing: Math.max(0, requested - available)
      });
    }
  });
  return {
    insufficient: shortages.length > 0,
    shortages: shortages,
    detail: shortages.map(function (row) {
      return row.product + ": disponibili " + row.available + ", necessari " + row.requested;
    }).join(" | ")
  };
}

function inventorySnapshotRow_(product) {
  return {id:product.id,nome:product.nome,sku:product.sku,giacenza_attuale:Number(product.giacenza_attuale||0),stato_giacenza:product.stato_giacenza||"",record_version:Number(product.record_version||0),aggiornatoIl:product.aggiornatoIl||""};
}
function managementInventory_(p) {
  authenticate_(p.agent_username,p.agent_key);
  var properties=PropertiesService.getScriptProperties(),revision=Number(properties.getProperty("SEEMAX_INVENTORY_REVISION")||0);
  if(String(p.force||"")!=="SI"&&String(p.since_revision||"")===String(revision))return {ok:true,unchanged:true,inventory:{revision:revision,products:[]}};
  var lock=LockService.getScriptLock();
  if(!lock.tryLock(1200))return {ok:true,pending:true};
  try {
    resetRequestDataCaches_();
    revision=Number(properties.getProperty("SEEMAX_INVENTORY_REVISION")||0);
    return {ok:true,inventory:{revision:revision,complete:true,products:inventoryProductsForRead_().map(inventorySnapshotRow_)}};
  } finally {lock.releaseLock();}
}
function appendNewObjects_(sheetName,records) {
  if(!records||!records.length)return;
  var target=sheet_(sheetName),headers=sheetHeaders_(target),first=Math.max(2,target.getLastRow()+1);
  var values=records.map(function(record){return headers.map(function(header){return record[header]===undefined?"":record[header];});});
  target.getRange(first,1,values.length,headers.length).setValues(values);
  invalidateTable_(sheetName);
}


function managementInventoryAdjust_(p) {
  return withMutationLock_(function () { return managementInventoryAdjustLocked_(p); });
}

function managementInventoryAdjustLocked_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  if (!isAdmin_(user)) throw new Error("Funzione riservata all'amministratore.");
  var payload = parseJson_(p.payload, {});
  var requestToken = String(payload.request_token || "").trim() || uid_("stock-req");
  var previousMovement = findRowObject_("MOVIMENTI_MAGAZZINO", "request_token", requestToken);
  if (previousMovement) {
    return {
      ok: true,
      product: findInventoryProduct_(previousMovement.product_id) || {},
      movement: previousMovement,
      duplicate: true
    };
  }
  var productId = canonicalProductId_(payload.product_id || "") || String(payload.product_id || "");
  var operation = String(payload.operazione || payload.operation || "").trim().toUpperCase();
  var quantity = Number(payload.quantita || payload.quantity || 0);
  var note = String(payload.descrizione || payload.note || "").trim();
  if (["CARICO", "SCARICO"].indexOf(operation) < 0) throw new Error("Seleziona CARICO oppure SCARICO.");
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error("La quantità deve essere un numero intero maggiore di zero.");
  if (!note) throw new Error("Inserisci una descrizione del movimento.");
  var product = findInventoryProduct_(productId);
  if (!product) throw new Error("Prodotto magazzino non trovato: " + productId);
  var before = Number(product.giacenza_attuale || 0);
  var delta = operation === "CARICO" ? quantity : -quantity;
  var after = before + delta;
  if (after < 0) throw new Error("Lo scarico supera la giacenza disponibile: " + before + " unità.");
  product.giacenza_attuale = after;
  if (after <= 0 && String(product.stato_giacenza || "").toUpperCase() === "DISPONIBILE") product.stato_giacenza = "NON DISPONIBILE";
  if (after > 0 && ["NON DISPONIBILE", "DA CONFIGURARE"].indexOf(String(product.stato_giacenza || "").toUpperCase()) >= 0) product.stato_giacenza = "DISPONIBILE";
  product.expected_record_version = Number(product.record_version || 0);
  product.request_token = requestToken;
  var version = prepareVersionedRecord_("PRODOTTI_LED", "id", product.id, product, user);
  if (version.duplicate) return { ok: true, product: version.duplicate, duplicate: true };
  var savedProduct = upsertObject_("PRODOTTI_LED", "id", product.id, product);
  /* Verifica la stessa cella che verra letta dal Catalogo. */
  invalidateTable_("PRODOTTI_LED");
  savedProduct = findInventoryProduct_(product.id) || savedProduct;
  if (Number(savedProduct.giacenza_attuale || 0) !== after) {
    throw new Error("La giacenza non e stata confermata nel foglio PRODOTTI_LED.");
  }
  var movementId = uid_("mov");
  var movement = upsertObject_("MOVIMENTI_MAGAZZINO", "id", movementId, {
    id: movementId,
    data: new Date().toISOString(),
    practiceId: "",
    numero_pratica: "",
    cliente: "",
    product_id: savedProduct.id,
    sku: savedProduct.sku || savedProduct.id,
    prodotto: String(savedProduct.nome || savedProduct.id) + " · " + productFormatLabel_(savedProduct),
    quantita: delta,
    tipo_movimento: operation + "_MANUALE",
    giacenza_prima: before,
    giacenza_dopo: after,
    username: user.username,
    note: note,
    request_token: requestToken
  });
  log_(user, operation, "movements", movementId, note + " · " + savedProduct.id + " · " + delta);
  return { ok: true, product: savedProduct, movement: movement, inventory_source: "PRODOTTI_LED.giacenza_attuale" };
}

function inventoryLinesFromPractice_(practice) {
  var explicit = parseJson_(practice.righe_magazzino_json, []);
  var items = parseJson_(practice.righe_json, []);
  var grouped = {};
  explicit.forEach(function (line) {
    var id = canonicalProductId_(line.product_id || line.modello_display, line.cabX, line.cabY);
    var qty = Number(line.quantita || line.cabinet_da_sottrarre || 0);
    if (id && qty > 0) grouped[id] = (grouped[id] || 0) + qty;
  });
  if (!explicit.length) items.forEach(function (item) {
    var stock = Array.isArray(item.stock_lines) ? item.stock_lines : [];
    if (!stock.length) stock = buildInventoryRowsFromItems_([item]);
    stock.forEach(function (line) {
      var id = canonicalProductId_(line.product_id || line.modello_display || item.modello_display || item.prodotto, line.cabX, line.cabY);
      var qty = Number(line.quantita || 0);
      if (id && qty > 0) grouped[id] = (grouped[id] || 0) + qty;
    });
  });
  return Object.keys(grouped).map(function (id) { return { product_id: id, quantita: grouped[id] }; });
}

function inventorySignature_(practice) {
  return inventoryLinesFromPractice_(practice || {}).map(function (line) {
    return String(line.product_id) + ":" + String(Number(line.quantita || 0));
  }).sort().join("|");
}

function findInventoryProduct_(productId) {
  var canonicalId = canonicalProductId_(productId || "") || String(productId || "");
  return inventoryProductsForRead_().filter(function (row) {
    return String(row.id || "") === canonicalId;
  })[0] || null;
}

/* I valori iniziali servono esclusivamente a risolvere vecchie righe
   duplicate. Non vengono mai usati come disponibilita del Catalogo: dopo la
   migrazione la quantita continua a provenire da PRODOTTI_LED. Se una riga
   contiene una quantita diversa dal vecchio valore iniziale, la consideriamo
   una modifica operativa e le diamo precedenza rispetto a una riga seed. */
function inventoryDefaultValue_(productId, field) {
  var defaults = {
    "p19-50100": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "p25-6464": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "p3-5757": { giacenza_iniziale: 60, giacenza_attuale: 60 },
    "p391-50100": { giacenza_iniziale: 56, giacenza_attuale: 56 },
    "p391-5050": { giacenza_iniziale: 64, giacenza_attuale: 64 },
    "p4-9696": { giacenza_iniziale: 8, giacenza_attuale: 8 },
    "p4-6464": { giacenza_iniziale: 4, giacenza_attuale: 4 },
    "cross-p5-6464": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "cross-p10-9696": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "cross-p10-128128": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "floor-led-50100": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "transparent-led-100100": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "lcd-totem-smx-430-cp": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "lcd-window-shop-high-brightness": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "lcd-rotating-display-32": { giacenza_iniziale: 0, giacenza_attuale: 0 },
    "lcd-wall-board": { giacenza_iniziale: 0, giacenza_attuale: 0 }
  };
  var product = defaults[String(productId || "")] || {};
  return Object.prototype.hasOwnProperty.call(product, field) ? product[field] : null;
}

function inventoryFieldPriority_(row, originalId, canonicalId, field, value) {
  var priority = String(originalId || "").toLowerCase() === String(canonicalId || "") ? 20 : 10;
  priority += Math.max(0, Math.min(9999, Number(row.record_version || 0))) * 100;
  if (["giacenza_iniziale", "giacenza_attuale"].indexOf(field) >= 0) {
    var initialValue = inventoryDefaultValue_(canonicalId, field);
    if (initialValue !== null && Number(value) !== Number(initialValue)) priority += 1000000;
  }
  return priority;
}

function inventoryProductsForRead_() {
  var rows = rowsToObjects_(sheet_("PRODOTTI_LED"));
  var result = [];
  var indexByCanonicalId = {};
  var fieldPriorityByCanonicalId = {};
  rows.forEach(function (sourceRow) {
    var row = {};
    Object.keys(sourceRow).forEach(function (key) { row[key] = sourceRow[key]; });
    var originalId = String(row.id || "").trim();
    var canonicalId = canonicalProductId_(originalId || row.nome, row.cabX, row.cabY);
    if (!canonicalId) {
      result.push(row);
      return;
    }
    /* I dati non vuoti delle righe legacy vengono uniti. A parita di campo,
       la riga con ID canonico (quella modificata dal carico/scarico) ha
       precedenza. In questo modo un ID canonico incompleto non nasconde una
       giacenza valorizzata nella vecchia riga. */
    if (indexByCanonicalId[canonicalId] === undefined) {
      indexByCanonicalId[canonicalId] = result.length;
      fieldPriorityByCanonicalId[canonicalId] = {};
      result.push({ id: canonicalId });
    }
    var target = result[indexByCanonicalId[canonicalId]];
    var priorities = fieldPriorityByCanonicalId[canonicalId];
    Object.keys(row).forEach(function (key) {
      var value = row[key];
      if (key === "id" || value === "" || value === null || value === undefined) return;
      var score = inventoryFieldPriority_(row, originalId, canonicalId, key, value);
      if (priorities[key] === undefined || score >= priorities[key]) {
        target[key] = value;
        priorities[key] = score;
      }
    });
    target.id = canonicalId;
  });
  return result;
}

function buildInventoryRowsFromItems_(items) {
  var out = [];
  (items || []).forEach(function (item) {
    if (Array.isArray(item.stock_lines) && item.stock_lines.length) {
      item.stock_lines.forEach(function (line) { out.push(line); });
      return;
    }
    var qty = Number(item.cabinet_da_sottrarre || item.cabinet || 0);
    var id = canonicalProductId_(item.product_id || item.modello_display || item.prodotto, item.cabX, item.cabY);
    if (id && qty > 0) out.push({ product_id: id, modello_display: item.modello_display || item.prodotto || "", quantita: qty });
  });
  return out;
}

function measurePartsFromItem_(item) {
  var source = String(item.misura_display || item.misura_m || item.misura_cm || item.misura || "").replace(/,/g, ".");
  var match = source.match(/([\d.]+)\s*[x×]\s*([\d.]+)/i);
  if (!match) return { width: "", height: "" };
  var width = Number(match[1]);
  var height = Number(match[2]);
  if (/cm/i.test(source) || width > 20 || height > 20) { width = width / 100; height = height / 100; }
  return { width: width, height: height };
}

function buildLedwallConfigurationsFromItems_(items) {
  return (items || []).map(function (item, index) {
    var stock = Array.isArray(item.stock_lines) && item.stock_lines.length ? item.stock_lines : buildInventoryRowsFromItems_([item]);
    var canonicalIds = stock.map(function (line) { return canonicalProductId_(line.product_id || line.modello_display || item.modello_display || item.prodotto, line.cabX, line.cabY); }).filter(Boolean);
    var unifiedP391 = canonicalIds.some(function (id) { return id === "p391-50100" || id === "p391-5050"; });
    var measure = measurePartsFromItem_(item);
    var model = String(item.modello_display || item.prodotto || "").replace(/^Ledwall\s+Display\s+/i, "").trim();
    return {
      id: String(item.id || "ledwall-" + (index + 1)),
      product_id: unifiedP391 ? "P391_UNIFIED" : String(canonicalIds[0] || item.product_id || ""),
      modello_display: unifiedP391 ? "P3.91" : model,
      larghezza: measure.width,
      altezza: measure.height,
      bifacciale: String(item.bifacciale || "NO").toUpperCase() === "SI" ? "SI" : "NO",
      cabinet_necessari: stock.reduce(function (sum, line) { return sum + Number(line.quantita || 0); }, 0),
      stock_lines: stock,
      indirizzo_tipo: "INDIRIZZO UNICO",
      installazione_regione: "", installazione_provincia: "", installazione_comune: "", installazione_cap: "",
      installazione_localita: "", installazione_indirizzo: "", installazione_civico: ""
    };
  });
}

function backfillLedwallConfigurationsV2120_() {
  rowsToObjects_(sheet_("PRATICHE")).forEach(function (practice) {
    var configurations = parseJson_(practice.ledwall_configurazioni_json, []);
    var changed = false;
    if (!Array.isArray(configurations) || !configurations.length) {
      var items = parseJson_(practice.righe_json, []);
      configurations = buildLedwallConfigurationsFromItems_(items);
      if (!configurations.length && String(practice.modelli_display || practice.misure_display || practice.righe_magazzino_json || "").trim()) {
        var stock = parseJson_(practice.righe_magazzino_json, []);
        configurations = buildLedwallConfigurationsFromItems_([{
          id: "ledwall-1", prodotto: practice.modelli_display, modello_display: practice.modelli_display,
          misura_display: practice.misure_display, bifacciale: practice.bifacciale, stock_lines: stock,
          cabinet_da_sottrarre: stock.reduce(function (sum, line) { return sum + Number(line.quantita || 0); }, 0)
        }]);
      }
      practice.ledwall_configurazioni_json = JSON.stringify(configurations);
      changed = true;
    }
    var applied = String(practice.magazzino_applicato || "NO").toUpperCase() === "SI";
    var requiresStock = ["Accettata", "Completata"].indexOf(String(practice.stato || "")) >= 0;
    var assessment = practiceInventoryAssessment_(practice, applied);
    var pending = requiresStock && !applied && (assessment.insufficient || !inventoryLinesFromPractice_(practice).length) ? "SI" : "NO";
    if (String(practice.magazzino_in_attesa || "") !== pending) { practice.magazzino_in_attesa = pending; changed = true; }
    if (changed) upsertObject_("PRATICHE", "id", practice.id, practice);
  });
}

function backfillPracticeInventoryV12_() {
  rowsToObjects_(sheet_("PRATICHE")).forEach(function (practice) {
    var items = parseJson_(practice.righe_json, []);
    if (!items.length) return;
    var changed = false;
    if (!practice.modelli_display) { practice.modelli_display = items.map(function (item) { return item.modello_display || item.prodotto || ""; }).filter(Boolean).join(" | "); changed = true; }
    if (!practice.misure_display) { practice.misure_display = items.map(function (item) { return item.misura_display || item.misura_m || item.misura_cm || ""; }).filter(Boolean).join(" | "); changed = true; }
    if (!practice.righe_magazzino_json) { practice.righe_magazzino_json = JSON.stringify(buildInventoryRowsFromItems_(items)); changed = true; }
    if (!practice.cabinet_da_sottrarre) {
      practice.cabinet_da_sottrarre = buildInventoryRowsFromItems_(items).map(function (line) { return (line.descrizione || line.modello_display || line.product_id) + ": " + Number(line.quantita || 0); }).join(" | ");
      changed = true;
    }
    if (changed) upsertObject_("PRATICHE", "id", practice.id, practice);
  });
}

function backfillPracticeStockWarningsV2100_() {
  rowsToObjects_(sheet_("PRATICHE")).forEach(function (practice) {
    var assessment = practiceInventoryAssessment_(practice, String(practice.magazzino_applicato || "NO").toUpperCase() === "SI");
    var changed = false;
    if (!String(practice.avviso_giacenza || "").trim()) { practice.avviso_giacenza = "SI"; changed = true; }
    var insufficient = assessment.insufficient ? "SI" : "NO";
    if (String(practice.giacenza_insufficiente || "") !== insufficient) { practice.giacenza_insufficiente = insufficient; changed = true; }
    if (String(practice.dettaglio_giacenza || "") !== assessment.detail) { practice.dettaglio_giacenza = assessment.detail; changed = true; }
    if (changed) upsertObject_("PRATICHE", "id", practice.id, practice);
  });
}

function canonicalProductId_(value, cabX, cabY) {
  var raw = String(value || "").toLowerCase().replace(/,/g, ".").replace(/p3[-_ ]91/g, "p3.91").replace(/p2[-_ ]5/g, "p2.5").replace(/p1[-_ ]9/g, "p1.9");
  /* I prodotti speciali P3.91 vengono riconosciuti prima della famiglia
     Ledwall P3.91, evitando che Floor e Transparent confluiscano nel
     prodotto unificato 50x100/50x50. */
  if (/floor-led-50100|floor\s*led|dance\s*floor/.test(raw)) return "floor-led-50100";
  if (/transparent-led-100100|transparent\s*led/.test(raw)) return "transparent-led-100100";
  if (/lcd-window-shop-high-brightness|window\s*shop\s*lcd|lcd\s*window\s*shop/.test(raw)) return "lcd-window-shop-high-brightness";
  if (/lcd-rotating-display-32|lcd\s*rotating\s*display|rotating\s*display/.test(raw)) return "lcd-rotating-display-32";
  if (/lcd-wall-board|lcd\s*wall\s*board|wall\s*board/.test(raw)) return "lcd-wall-board";
  if (/lcd-totem-smx-430-cp|smx[\s-]*430[\s-]*cp|totem\s*lcd/.test(raw)) return "lcd-totem-smx-430-cp";
  if (/cross-p5-6464|croce.*p5/.test(raw)) return "cross-p5-6464";
  if (/cross-p10-128128|croce.*p10.*(128x128|1\.28x1\.28)/.test(raw) || (/croce.*p10/.test(raw) && Number(cabX) === 128)) return "cross-p10-128128";
  if (/cross-p10-9696|croce.*p10/.test(raw)) return Number(cabX) === 128 ? "cross-p10-128128" : "cross-p10-9696";
  if (/p391-50100|p3\.91.*(0\.50x1\.00|50x100)/.test(raw)) return "p391-50100";
  if (/p391-5050|p3\.91.*(0\.50x0\.50|50x50)/.test(raw)) return "p391-5050";
  if (raw.indexOf("p3.91") >= 0) return Number(cabY) === 50 ? "p391-5050" : "p391-50100";
  if (/p19-50100|p1\.9/.test(raw)) return "p19-50100";
  if (/p25-6464|p2\.5/.test(raw)) return "p25-6464";
  if (/p3-5757|(^|[^0-9])p3([^0-9]|$)/.test(raw)) return "p3-5757";
  if (/p4-6464|p4.*(0\.64x0\.64|64x64)/.test(raw) || (raw.indexOf("p4") >= 0 && Number(cabX) === 64)) return "p4-6464";
  if (/p4-9696|p4/.test(raw)) return "p4-9696";
  return "";
}

function productCatalogTab_(product) {
  var explicit = String(product && product.catalogo_tab || "").trim().toUpperCase();
  if (["LEDWALL", "ALTRI_LED", "LCD"].indexOf(explicit) >= 0) return explicit;
  var source = String((product && (product.id || product.nome || product.categoria)) || "").toLowerCase();
  if (/lcd|totem/.test(source)) return "LCD";
  if (/croce|cross|floor|transparent/.test(source)) return "ALTRI_LED";
  return "LEDWALL";
}

function productCalculationMode_(product) {
  var explicit = String(product && product.tipo_calcolo || "").trim().toUpperCase();
  if (["MODULARE", "MODULARE_ESATTO", "UNITA"].indexOf(explicit) >= 0) return explicit;
  var source = String((product && (product.id || product.nome)) || "").toLowerCase();
  if (/floor|transparent/.test(source)) return "MODULARE_ESATTO";
  if (productCatalogTab_(product) === "LCD" || /croce|cross/.test(source)) return "UNITA";
  return "MODULARE";
}

function productInventoryUnit_(product) {
  var explicit = String(product && product.unita_magazzino || "").trim().toUpperCase();
  return explicit === "PEZZI" ? "PEZZI" : "CABINET";
}

function productFormatLabel_(product) {
  var explicit = String(product && product.formato_label || "").trim();
  if (explicit) return explicit;
  var x = Number(product && product.cabX || 0);
  var y = Number(product && product.cabY || 0);
  return x > 0 && y > 0 ? String(x) + "×" + String(y) + " cm" : "Formato non indicato";
}

function exactModuleMultiple_(value, step) {
  var ratio = Number(value) / Number(step);
  return Number.isFinite(ratio) && Math.abs(ratio - Math.round(ratio)) < 0.000001;
}

function normalizeKey_(value) { return String(value || "").trim().toLowerCase().replace(/\s+/g, " "); }

function managementRemove_(p) {
  return withMutationLock_(function () { return managementRemoveLocked_(p); });
}

function managementRemoveLocked_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  var entity = String(p.entity || "");
  assertWritePermission_(entity, user);
  var id = String(p.id || "");
  if (!id) throw new Error("ID mancante.");
  var sheetName = ENTITY_SHEETS[entity];
  var idField = entity === "users" ? "username" : "id";
  var currentRecord = sheetName ? findRowObject_(sheetName, idField, id) : null;
  var currentVersion = Number(currentRecord && currentRecord.record_version || 0);
  var expectedVersion = Number(p.expected_record_version || 0);
  if (currentRecord && currentVersion > 0 && currentVersion !== expectedVersion) throw new Error("CONFLICT_RECORD: l'elemento è stato modificato prima dell'eliminazione.");
  if (entity === "users" && id === user.username) throw new Error("Non puoi eliminare l'account attualmente collegato.");
  if (entity === "practices") {
    var practice = findRowObject_("PRATICHE", "id", id);
    if (practice && String(practice.stato || "") === "Completata") throw new Error("Le pratiche completate possono essere eliminate solo dal Foglio Google.");
    if (practice && String(practice.magazzino_applicato || "NO").toUpperCase() === "SI") throw new Error("Prima di eliminare la pratica, impostala come Sospesa per ripristinare le giacenze.");
  }
  if (entity === "clients") {
    var clientToRemove = findRowObject_("CLIENTI", "id", id);
    if (clientToRemove && !canEditClient_(clientToRemove, user)) throw new Error("Questo cliente può essere eliminato soltanto dal creatore o da un amministratore.");
    var linkedPractice = findRowObject_("PRATICHE", "clientId", id);
    if (linkedPractice) throw new Error("Il cliente è collegato a una pratica e non può essere eliminato dal Management Suite.");
  }
  var removed = removeEntity_(entity, id, user);
  log_(user, "DELETE", entity, id, "Eliminazione da Management Suite");
  return { ok: removed };
}

function managementSettings_(p) {
  authenticate_(p.agent_username, p.agent_key);
  return { ok: true, settings: getSettings_(true) };
}

function managementSaveSettings_(p) {
  return withMutationLock_(function () { return managementSaveSettingsLocked_(p); });
}

function managementSaveSettingsLocked_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  if (!isAdmin_(user)) throw new Error("Funzione riservata all'amministratore.");
  var values = parseJson_(p.payload, {});
  var currentSettings = getSettings_(true);
  var currentRevision = Number(currentSettings.settings_revision || 0);
  var expectedRevision = Number(values.expected_settings_revision || 0);
  if (currentRevision > 0 && expectedRevision !== currentRevision) throw new Error("CONFLICT_RECORD: le impostazioni sono state aggiornate da un altro amministratore.");
  delete values.expected_settings_revision;
  values.settings_revision = currentRevision + 1;
  var settings = upsertSettingsBatch_(values, "Aggiornato da Management Suite");
  log_(user, "UPDATE", "settings", "IMPOSTAZIONI", "Impostazioni generali aggiornate");
  return { ok: true, settings: settings };
}

function managementAdminContent_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  if (!isAdmin_(user)) throw new Error("Funzione riservata all'amministratore.");
  return { ok: true, content: adminContent_() };
}

function managementSaveAdminContent_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  if (!isAdmin_(user)) throw new Error("Funzione riservata all'amministratore.");
  var payload = parseJson_(p.payload, {});
  if (!payload || typeof payload !== "object") throw new Error("Contenuti amministrativi non validi.");
  return withMutationLock_(function () { return managementSaveAdminContentLocked_(user, payload); });
}

function managementSaveAdminContentLocked_(user, payload) {
  var settings = getSettings_(true);
  var currentRevision = Number(settings.admin_content_revision || 0);
  var expectedRevision = Number(payload.expected_revision || 0);
  if (currentRevision > 0 && expectedRevision !== currentRevision) {
    throw new Error("CONFLICT_RECORD: benvenuto o patch notes sono stati aggiornati da un altro amministratore.");
  }

  var section = String(payload.section || "ALL").trim().toUpperCase();
  var updateWelcome = ["ALL", "WELCOME", "BENVENUTO"].indexOf(section) >= 0;
  var updatePatch = ["ALL", "PATCH", "PATCHNOTES", "PATCH_NOTES"].indexOf(section) >= 0;
  if (!updateWelcome && !updatePatch) throw new Error("Sezione comunicazioni non riconosciuta.");
  var republish = payload.republish === true || String(payload.republish || "NO").toUpperCase() === "SI";
  var nextRevision = currentRevision + 1;
  var now = new Date().toISOString();
  var logParts = [];
  var settingsValues = { admin_content_revision: nextRevision };

  if (updateWelcome) {
    var welcome = payload.welcome && typeof payload.welcome === "object" ? payload.welcome : {};
    var defaults = defaultBetaWelcomeContent_();
    var existingWelcomeKey = String(settings.welcome_message_publication_key || "").trim();
    var currentWelcomeRevision = Math.max(1, Number(settings.welcome_message_revision || 1));
    var welcomePublicationRevision = republish ? currentWelcomeRevision + 1 : currentWelcomeRevision;
    var welcomePublicationKey = republish || !existingWelcomeKey ? uid_("welcome-pub") : existingWelcomeKey;
    var publishWelcomeNow = republish || !existingWelcomeKey;
    var take = function (field, fallback, limit) {
      var value = Object.prototype.hasOwnProperty.call(welcome, field) ? welcome[field] : fallback;
      return String(value === undefined || value === null ? "" : value).trim().slice(0, limit);
    };

    settingsValues.welcome_message_enabled = normalizeYesNo_(welcome.enabled, settings.welcome_message_enabled || "SI");
    settingsValues.welcome_message_frequency = normalizeMessageDisplayMode_(welcome.display_mode || settings.welcome_message_frequency || "ONCE");
    settingsValues.welcome_message_publication_key = welcomePublicationKey;
    settingsValues.welcome_message_revision = welcomePublicationRevision;
    settingsValues.welcome_message_published_at = publishWelcomeNow ? now : String(settings.welcome_message_published_at || "");
    settingsValues.welcome_message_published_by = publishWelcomeNow ? String(user.username || "") : String(settings.welcome_message_published_by || "");
    settingsValues.welcome_message_modal_title = take("modal_title", settings.welcome_message_modal_title || defaults.modal_title, 120);
    settingsValues.welcome_message_modal_subtitle = take("modal_subtitle", settings.welcome_message_modal_subtitle || defaults.modal_subtitle, 260);
    settingsValues.welcome_message_badge = take("badge", settings.welcome_message_badge || defaults.badge, 160);
    settingsValues.welcome_message_title = take("title", settings.welcome_message_title || defaults.title, 180);
    settingsValues.welcome_message_body = take("message", settings.welcome_message_body || defaults.message, 2400);
    settingsValues.welcome_message_feature_1_title = take("feature_one_title", settings.welcome_message_feature_1_title !== undefined ? settings.welcome_message_feature_1_title : defaults.feature_one_title, 160);
    settingsValues.welcome_message_feature_1_body = take("feature_one_message", settings.welcome_message_feature_1_body !== undefined ? settings.welcome_message_feature_1_body : defaults.feature_one_message, 1600);
    settingsValues.welcome_message_feature_2_title = take("feature_two_title", settings.welcome_message_feature_2_title !== undefined ? settings.welcome_message_feature_2_title : defaults.feature_two_title, 160);
    settingsValues.welcome_message_feature_2_body = take("feature_two_message", settings.welcome_message_feature_2_body !== undefined ? settings.welcome_message_feature_2_body : defaults.feature_two_message, 1600);
    settingsValues.welcome_message_warning_title = take("warning_title", settings.welcome_message_warning_title !== undefined ? settings.welcome_message_warning_title : defaults.warning_title, 120);
    settingsValues.welcome_message_warning_body = take("warning_message", settings.welcome_message_warning_body !== undefined ? settings.welcome_message_warning_body : defaults.warning_message, 1800);
    settingsValues.welcome_message_feedback_body = take("feedback_message", settings.welcome_message_feedback_body !== undefined ? settings.welcome_message_feedback_body : defaults.feedback_message, 1800);
    settingsValues.welcome_message_button = take("primary_button", settings.welcome_message_button || defaults.primary_button, 70);
    logParts.push("Benvenuto Beta" + (republish ? " ripubblicato" : " aggiornato"));
  }

  if (updatePatch) {
    var currentNotes = getKeyValueSheet_("PATCH_NOTES");
    var patch = payload.patchNotes && typeof payload.patchNotes === "object" ? payload.patchNotes : {};
    var existingPatchKey = String(currentNotes.publication_key || "").trim();
    var currentPatchRevision = Math.max(1, Number(currentNotes.publication_revision || 1));
    var patchValues = {
      enabled: normalizeYesNo_(patch.enabled, currentNotes.enabled || "NO"),
      display_mode: normalizeMessageDisplayMode_(patch.display_mode || currentNotes.display_mode || "ONCE"),
      version: String(patch.version !== undefined ? patch.version : currentNotes.version || SEEMAX_VERSION).trim().slice(0, 120),
      label: String(patch.label !== undefined ? patch.label : currentNotes.label || "SEEMAX MANAGEMENT SUITE").trim().slice(0, 160),
      title: String(patch.title !== undefined ? patch.title : currentNotes.title || "Aggiornamento").trim().slice(0, 220),
      intro: String(patch.intro !== undefined ? patch.intro : currentNotes.intro || "").trim().slice(0, 1600),
      footer: String(patch.footer !== undefined ? patch.footer : currentNotes.footer || "").trim().slice(0, 1600)
    };
    var sourceItems = Array.isArray(patch.items) ? patch.items : rowsToObjects_(sheet_("PATCH_ITEMS"));
    var items = normalizePatchItemsForSaveV2153_(sourceItems);
    var currentItems = normalizePatchItemsForSaveV2153_(rowsToObjects_(sheet_("PATCH_ITEMS")));
    var contentChanged = patchContentFingerprintV2153_(patchValues, items) !== patchContentFingerprintV2153_(currentNotes, currentItems);
    /* Una modifica reale alle Patch Notes è una nuova pubblicazione. In
       precedenza il pulsante Salva poteva aggiornare il foglio lasciando la
       stessa revisione, quindi tutti gli utenti che l'avevano già letta non
       vedevano alcun popup. Il backend ora garantisce il riarmo anche ai
       frontend meno recenti. */
    var publishPatchNow = republish || contentChanged || !existingPatchKey;
    patchValues.publication_revision = publishPatchNow ? currentPatchRevision + 1 : currentPatchRevision;
    patchValues.publication_key = publishPatchNow ? uid_("patch-pub") : existingPatchKey;
    patchValues.published_at = publishPatchNow ? now : String(currentNotes.published_at || "");
    patchValues.published_by = publishPatchNow ? String(user.username || "") : String(currentNotes.published_by || "");
    writePatchContentBatch_(patchValues, items);
    logParts.push("patch notes" + (publishPatchNow ? " pubblicate" : " confermate senza variazioni"));
  }

  upsertSettingsBatch_(settingsValues, "Comunicazioni aggiornate da Management Suite");
  log_(user, "UPDATE", "admin_content", section, logParts.join(" e "));
  return { ok: true, content: adminContent_() };
}


function normalizeYesNo_(value, fallback) {
  var source = value === undefined || value === null || value === "" ? fallback : value;
  if (source === true) return "SI";
  if (source === false) return "NO";
  var normalized = String(source === undefined || source === null ? "NO" : source).trim().toUpperCase();
  return ["NO", "N", "FALSE", "0", "OFF", "DISATTIVO", "DISABILITATO"].indexOf(normalized) >= 0 ? "NO" : "SI";
}

function normalizeMessageDisplayMode_(value) {
  var mode = String(value || "ONCE").trim().toUpperCase().replace(/[\s-]+/g, "_");
  return ["ALWAYS", "SEMPRE", "OGNI_APERTURA"].indexOf(mode) >= 0 ? "ALWAYS" : "ONCE";
}

function normalizePatchItemsForSaveV2153_(sourceItems) {
  return (Array.isArray(sourceItems) ? sourceItems : []).slice(0, 12).map(function (item) {
    item = item && typeof item === "object" ? item : {};
    return {
      emoji: String(item.emoji || "✨").trim().slice(0, 16),
      title: String(item.title || "").trim().slice(0, 180),
      text: String(item.text || "").trim().slice(0, 900),
      attivo: normalizeYesNo_(item.attivo !== undefined ? item.attivo : item.active, "SI")
    };
  }).filter(function (item) { return item.title || item.text; });
}

function patchContentFingerprintV2153_(notes, items) {
  var source = notes || {};
  return JSON.stringify({
    enabled: normalizeYesNo_(source.enabled, "NO"),
    display_mode: normalizeMessageDisplayMode_(source.display_mode || "ONCE"),
    version: String(source.version || "").trim(),
    label: String(source.label || "").trim(),
    title: String(source.title || "").trim(),
    intro: String(source.intro || "").trim(),
    footer: String(source.footer || "").trim(),
    items: normalizePatchItemsForSaveV2153_(items)
  });
}

function publicationKeyFromRevisionV2144_(prefix, revision, fallback) {
  var normalized = String(revision === undefined || revision === null ? "" : revision).trim().replace(/[^0-9A-Za-z._-]+/g, "-");
  return prefix + "-legacy-" + (normalized || String(fallback || SEEMAX_VERSION).replace(/[^0-9A-Za-z._-]+/g, "-"));
}

function parseLegacyPatchItemsForMigrationV2144_(value) {
  return String(value || "").split(/\r?\n/).map(function (line) {
    var parts = String(line || "").split("|");
    if (parts.length < 2) return null;
    return {
      emoji: String(parts.shift() || "✨").trim().slice(0, 16),
      title: String(parts.shift() || "").trim().slice(0, 180),
      text: String(parts.join("|") || "").trim().slice(0, 900),
      attivo: "SI"
    };
  }).filter(function (item) { return item && (item.title || item.text); }).slice(0, 12);
}


function adminContent_(settingsOverride) {
  var settings = settingsOverride || getSettings_(true);
  var defaults = defaultBetaWelcomeContent_();
  var welcomeRevision = Math.max(1, Number(settings.welcome_message_revision || 1));
  return {
    revision: Number(settings.admin_content_revision || settings.settings_revision || 0),
    welcome: {
      enabled: normalizeYesNo_(settings.welcome_message_enabled, "SI"),
      display_mode: normalizeMessageDisplayMode_(settings.welcome_message_frequency || "ONCE"),
      publication_key: String(settings.welcome_message_publication_key || publicationKeyFromRevisionV2144_("welcome", welcomeRevision, SEEMAX_VERSION)),
      publication_revision: welcomeRevision,
      published_at: String(settings.welcome_message_published_at || ""),
      published_by: String(settings.welcome_message_published_by || ""),
      modal_title: String(settings.welcome_message_modal_title !== undefined ? settings.welcome_message_modal_title : defaults.modal_title),
      modal_subtitle: String(settings.welcome_message_modal_subtitle !== undefined ? settings.welcome_message_modal_subtitle : defaults.modal_subtitle),
      badge: String(settings.welcome_message_badge !== undefined ? settings.welcome_message_badge : defaults.badge),
      title: String(settings.welcome_message_title !== undefined ? settings.welcome_message_title : defaults.title),
      message: String(settings.welcome_message_body !== undefined ? settings.welcome_message_body : defaults.message),
      feature_one_title: String(settings.welcome_message_feature_1_title !== undefined ? settings.welcome_message_feature_1_title : defaults.feature_one_title),
      feature_one_message: String(settings.welcome_message_feature_1_body !== undefined ? settings.welcome_message_feature_1_body : defaults.feature_one_message),
      feature_two_title: String(settings.welcome_message_feature_2_title !== undefined ? settings.welcome_message_feature_2_title : defaults.feature_two_title),
      feature_two_message: String(settings.welcome_message_feature_2_body !== undefined ? settings.welcome_message_feature_2_body : defaults.feature_two_message),
      warning_title: String(settings.welcome_message_warning_title !== undefined ? settings.welcome_message_warning_title : defaults.warning_title),
      warning_message: String(settings.welcome_message_warning_body !== undefined ? settings.welcome_message_warning_body : defaults.warning_message),
      feedback_message: String(settings.welcome_message_feedback_body !== undefined ? settings.welcome_message_feedback_body : defaults.feedback_message),
      primary_button: String(settings.welcome_message_button !== undefined ? settings.welcome_message_button : defaults.primary_button)
    },
    patchNotes: patchNotesContent_(true)
  };
}


function patchNotesContent_(includeInactive) {
  var notes = getKeyValueSheet_("PATCH_NOTES");
  var items = rowsToObjects_(sheet_("PATCH_ITEMS")).map(function (row) {
    return {
      emoji: String(row.emoji || "✨"),
      title: String(row.title || ""),
      text: String(row.text || ""),
      attivo: normalizeYesNo_(row.attivo, "SI")
    };
  }).filter(function (item) { return item.title || item.text; });
  if (!includeInactive) items = items.filter(function (item) { return item.attivo !== "NO"; });
  var noteVersion = String(notes.version || SEEMAX_VERSION);
  var revision = Math.max(1, Number(notes.publication_revision || 1));
  return {
    enabled: normalizeYesNo_(notes.enabled, "NO"),
    display_mode: normalizeMessageDisplayMode_(notes.display_mode || "ONCE"),
    publication_key: String(notes.publication_key || publicationKeyFromRevisionV2144_("patch", revision, noteVersion)),
    publication_revision: revision,
    published_at: String(notes.published_at || ""),
    published_by: String(notes.published_by || ""),
    version: noteVersion,
    label: String(notes.label || "SEEMAX MANAGEMENT SUITE"),
    title: String(notes.title || "Aggiornamento"),
    intro: String(notes.intro || ""),
    footer: String(notes.footer || ""),
    items: items
  };
}


function defaultBetaWelcomeContent_() {
  return {
    modal_title: "Benvenuto nella Beta",
    modal_subtitle: "La nuova esperienza di lavoro entra ufficialmente nella fase di prova",
    badge: "SEEMAX MANAGEMENT SUITE · VERSIONE BETA",
    title: "BENVENUTO NELLA FASE DI TEST",
    message: "Stai utilizzando Seemax Management Suite in modalità di prova. Il sistema entra ora nella sua fase di test operativo e resterà accessibile nei prossimi giorni per permetterti di conoscerlo e metterlo alla prova.",
    feature_one_title: "Esplora il tuo nuovo spazio di lavoro",
    feature_one_message: "Crea clienti, inserisci pratiche, prepara preventivi con il Quotation Planner e consulta catalogo e giacenze: tutto è finalmente raccolto in un unico ambiente. Seemax Management Suite è l’evoluzione definitiva del tuo spazio di lavoro.",
    feature_two_title: "Personalizza profilo e bacheca",
    feature_two_message: "Personalizza il tuo profilo e costruisci la bacheca con i riconoscimenti che sbloccherai attraverso il lavoro operativo.",
    warning_title: "Ambiente di prova",
    warning_message: "I dati e le pratiche inseriti saranno registrati nel database esclusivamente per il collaudo e le prove di carico del sistema. Non saranno riportati nella versione definitiva. I progressi già ottenuti in Seemax For You verranno invece importati in Seemax Management Suite.",
    feedback_message: "Il tuo contributo è prezioso: segnala all’amministratore Seemax impressioni, anomalie e suggerimenti emersi durante l’utilizzo, sia da PC sia da smartphone. Il tuo feedback ci aiuterà a plasmare la versione finale.",
    primary_button: "🚀 Inizia a esplorare"
  };
}


function writePatchContentBatch_(notes, items) {
  var notesSheet = sheet_("PATCH_NOTES");
  var noteRows = ["enabled", "display_mode", "publication_key", "publication_revision", "published_at", "published_by", "version", "label", "title", "intro", "footer"].map(function (key) { return [key, notes[key] || ""]; });
  var noteLastRow = notesSheet.getLastRow();
  if (noteLastRow > 1) notesSheet.getRange(2, 1, noteLastRow - 1, Math.max(2, notesSheet.getLastColumn())).clearContent();
  if (noteRows.length) notesSheet.getRange(2, 1, noteRows.length, 2).setValues(noteRows);
  invalidateTable_("PATCH_NOTES");

  var itemsSheet = sheet_("PATCH_ITEMS");
  var itemLastRow = itemsSheet.getLastRow();
  if (itemLastRow > 1) itemsSheet.getRange(2, 1, itemLastRow - 1, Math.max(4, itemsSheet.getLastColumn())).clearContent();
  if (items.length) {
    itemsSheet.getRange(2, 1, items.length, 4).setValues(items.map(function (item) {
      return [item.emoji, item.title, item.text, item.attivo];
    }));
  }
  invalidateTable_("PATCH_ITEMS");
}

function listEntity_(entity, user) {
  var sheetName = ENTITY_SHEETS[entity];
  if (!sheetName) throw new Error("Entità non supportata: " + entity);
  if (entity === "users" && !isAdmin_(user)) return [publicUser_(user)];
  if (entity === "movements" && !isAdmin_(user)) return [];
  var rows = entity === "products" ? inventoryProductsForRead_() : rowsToObjects_(sheet_(sheetName));
  if (entity === "clients") {
    var linkedClientIds = {};
    rowsToObjects_(sheet_("PRATICHE")).forEach(function (practice) { if (practice.clientId) linkedClientIds[String(practice.clientId)] = true; });
    rows = rows.filter(function (row) { return canAccessClient_(row, user); }).map(function (row) {
      row.ha_pratiche_collegate = linkedClientIds[String(row.id)] ? "SI" : "NO";
      row.puo_modificare = canEditClient_(row, user) ? "SI" : "NO";
      return row;
    });
  }
  if (!isAdmin_(user) && ["practices", "documents"].indexOf(entity) >= 0) {
    rows = rows.filter(function (row) { return String(row.agent_username || "") === String(user.username); });
  }
  return rows;
}

function upsertEntity_(entity, record, user) {
  var sheetName = ENTITY_SHEETS[entity];
  var idField = entity === "users" ? "username" : "id";
  if (!sheetName) throw new Error("Entità non supportata.");
  if (!record[idField]) record[idField] = uid_(entity.substring(0, 3));
  var version = prepareVersionedRecord_(sheetName, idField, String(record[idField]), record, user);
  if (version.duplicate) return version.duplicate;
  return upsertObject_(sheetName, idField, String(record[idField]), record);
}

function removeEntity_(entity, id, user) {
  var sheetName = ENTITY_SHEETS[entity];
  var idField = entity === "users" ? "username" : "id";
  var record = findRowRecord_(sheetName, idField, id);
  if (!record) return false;
  var stored = record.object || {};
  if (!isAdmin_(user) && stored.agent_username && String(stored.agent_username) !== String(user.username)) throw new Error("Record non autorizzato.");
  sheet_(sheetName).deleteRow(record.rowIndex);
  invalidateTable_(sheetName);
  return true;
}

function managementRankings_(userRows, practiceRows, clientRows) {
  var users = (userRows || []).filter(function (user) { return String(user.stato || "ATTIVO").toUpperCase() === "ATTIVO"; });
  var practices = practiceRows || [];
  var clients = clientRows || [];
  return users.map(function (user) {
    var username = String(user.username || "");
    var own = practices.filter(function (practice) { return String(practice.agent_username || "") === username; });
    var completed = own.filter(function (practice) { return String(practice.stato || "") === "Completata"; });
    var lifetimeRevenue = completed.reduce(function (sum, practice) { return sum + (Number(practice.valore || 0) || 0); }, 0);
    var latest = own.slice().sort(function (left, right) {
      return String(right.creatoIl || right.aggiornatoIl || "").localeCompare(String(left.creatoIl || left.aggiornatoIl || ""));
    })[0] || {};
    var publicProfile = publicUser_(user);
    /* La classifica è visibile a tutti gli utenti, ma non deve trasformarsi
       in una rubrica: contatti, note tecniche e revisioni interne restano
       esclusi dal profilo pubblico. */
    delete publicProfile.email;
    delete publicProfile.telefono;
    delete publicProfile.note;
    delete publicProfile.welcome_seen_revision;
    delete publicProfile.patch_seen_revision;
    delete publicProfile.record_version;
    delete publicProfile.aggiornato_da;
    var achievementData = agentOfMonth_(practices, clients, user, users);
    publicProfile.nome = publicProfile.nome_visualizzato;
    publicProfile.fatturato_complessivo = lifetimeRevenue;
    publicProfile.pratiche_totali = own.length;
    publicProfile.pratiche_completate = completed.length;
    publicProfile.miglior_fatturato = lifetimeRevenue;
    publicProfile.miglior_periodo = "Totale delle pratiche completate";
    publicProfile.ultima_pratica_data = latest.creatoIl || latest.aggiornatoIl || "";
    publicProfile.ultima_pratica_numero = latest.numero || latest.id || "";
    publicProfile.achievements = (achievementData.achievements || []).map(function (achievement) {
      if (!isAdmin_(user)) return achievement;
      var adminAchievement = {}; Object.keys(achievement).forEach(function (key) { adminAchievement[key] = achievement[key]; });
      adminAchievement.current = Math.max(Number(adminAchievement.current || 0), Number(adminAchievement.target || 0));
      adminAchievement.unlocked = true;
      return adminAchievement;
    });
    return publicProfile;
  });
}

function dashboard_(data, user, allPracticeRows, allClientRows, allUserRows) {
  var practices = data.practices || [];
  var activities = data.activities || [];
  var open = practices.filter(function (p) { return ["Bocciata", "Completata"].indexOf(String(p.stato)) < 0; });
  var statuses = ["Inserita", "Accettata", "Sospesa", "Bocciata", "Completata"];
  var pipeline = statuses.map(function (status) {
    var rows = practices.filter(function (p) { return String(p.stato) === status; });
    return { status: status, count: rows.length, value: rows.reduce(function (sum, p) { return sum + Number(p.valore || 0); }, 0) };
  });
  var allPractices = allPracticeRows || rowsToObjects_(sheet_("PRATICHE"));
  var completedAll = allPractices.filter(function (p) { return String(p.stato) === "Completata"; });
  var completedPersonal = completedAll.filter(function (p) { return String(p.agent_username || "") === String(user.username || ""); });
  var target = Number((data.settings || {}).obiettivo_fatturato || 0);
  return {
    totals: { clients: (data.clients || []).length, practices: open.length, value: open.reduce(function (sum, p) { return sum + Number(p.valore || 0); }, 0), activities: activities.filter(function (a) { return String(a.stato) !== "Completata"; }).length },
    revenue: {
      personal: completedPersonal.reduce(function (sum, p) { return sum + Number(p.valore || 0); }, 0),
      company: completedAll.reduce(function (sum, p) { return sum + Number(p.valore || 0); }, 0),
      target: target
    },
    recentPractices: practices.slice().sort(function (a, b) { return String(b.aggiornatoIl || "").localeCompare(String(a.aggiornatoIl || "")); }).slice(0, 5),
    nextActivities: activities.filter(function (a) { return String(a.stato) !== "Completata"; }).sort(function (a, b) { return String(a.scadenza || "").localeCompare(String(b.scadenza || "")); }).slice(0, 6),
    pipeline: pipeline,
    agentOfMonth: agentOfMonth_(allPractices, allClientRows || rowsToObjects_(sheet_("CLIENTI")), user, allUserRows)
  };
}

function practiceCompletionDate_(practice) {
  var raw = practice.completataIl || practice.aggiornatoIl || practice.creatoIl || "";
  var date = raw ? new Date(raw) : null;
  return date && !isNaN(date.getTime()) ? date : null;
}

function trophyResetDate_(user) {
  var raw = String(user && user.trofei_reset_il || "").trim();
  var date = raw ? new Date(raw) : null;
  return date && !isNaN(date.getTime()) ? date : null;
}

function achievementRecordDate_(record, fields) {
  var source = record || {};
  var names = fields || [];
  for (var i = 0; i < names.length; i++) {
    var raw = String(source[names[i]] || "").trim();
    if (!raw) continue;
    var date = new Date(raw);
    if (!isNaN(date.getTime())) return date;
  }
  return null;
}

function achievementAfterReset_(date, resetDate) {
  if (!resetDate) return true;
  return !!date && date.getTime() >= resetDate.getTime();
}

function monthKey_(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}

function monthLabel_(key) {
  var parts = String(key).split("-");
  var months = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
  return (months[Number(parts[1]) - 1] || key) + " " + parts[0];
}

function agentOfMonth_(practices, clients, currentUser, userRows) {
  var completed = (practices || []).filter(function (practice) {
    return String(practice.stato || "") === "Completata" && practiceCompletionDate_(practice);
  });
  var users = {};
  (userRows || rowsToObjects_(sheet_("AGENTI"))).forEach(function (row) { users[String(row.username || "")] = row.nome_visualizzato || row.username; });
  var grouped = {};
  completed.forEach(function (practice) {
    var date = practiceCompletionDate_(practice);
    var key = monthKey_(date);
    var username = String(practice.agent_username || practice.agente || "Non assegnato");
    var groupKey = key + "|" + username;
    if (!grouped[groupKey]) grouped[groupKey] = { period: key, agent_username: username, agent: users[username] || practice.agente || username, total: 0, count: 0, practices: [] };
    grouped[groupKey].total += Number(practice.valore || 0);
    grouped[groupKey].count += 1;
    grouped[groupKey].practices.push({ id: practice.numero || practice.id || "—", client: practice.cliente || "—", type: String(practice.tipo_pratica || "ACQUISTO").toUpperCase(), value: Number(practice.valore || 0) });
  });
  var byMonth = {};
  Object.keys(grouped).forEach(function (key) {
    var row = grouped[key];
    row.practices.sort(function (a, b) { return b.value - a.value; });
    row.topPractice = row.practices[0] || null;
    if (!byMonth[row.period]) byMonth[row.period] = [];
    byMonth[row.period].push(row);
  });
  var history = Object.keys(byMonth).sort().reverse().map(function (period) {
    var ranking = byMonth[period].sort(function (a, b) { return b.total - a.total || b.count - a.count || String(a.agent).localeCompare(String(b.agent)); });
    var winner = ranking[0];
    return { period: period, label: monthLabel_(period), agent: winner.agent, agent_username: winner.agent_username, total: winner.total, count: winner.count, topPractice: winner.topPractice };
  });
  var now = new Date();
  var previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  var previousKey = monthKey_(previous);
  var referenceCompleted = completed.filter(function (practice) { return monthKey_(practiceCompletionDate_(practice)) === previousKey; });
  var types = ["ACQUISTO", "NOLEGGIO", "LEASING"];
  var leaders = {};
  types.concat(["COMPLESSIVO"]).forEach(function (type) {
    var totals = {};
    referenceCompleted.filter(function (practice) { return type === "COMPLESSIVO" || String(practice.tipo_pratica || "ACQUISTO").toUpperCase() === type; }).forEach(function (practice) {
      var username = String(practice.agent_username || practice.agente || "Non assegnato");
      if (!totals[username]) totals[username] = { agent: users[username] || practice.agente || username, total: 0, count: 0 };
      totals[username].total += Number(practice.valore || 0);
      totals[username].count += 1;
    });
    leaders[type] = Object.keys(totals).map(function (username) { var value = totals[username]; value.agent_username = username; return value; }).sort(function (a, b) { return b.total - a.total || b.count - a.count; })[0] || null;
    if (leaders[type]) {
      var leaderPractices = referenceCompleted.filter(function (practice) { return String(practice.agent_username || practice.agente || "Non assegnato") === leaders[type].agent_username && (type === "COMPLESSIVO" || String(practice.tipo_pratica || "ACQUISTO").toUpperCase() === type); }).sort(function (a, b) { return Number(b.valore || 0) - Number(a.valore || 0); });
      var leaderPractice = leaderPractices[0];
      leaders[type].topPractice = leaderPractice ? { id: leaderPractice.numero || leaderPractice.id || "—", client: leaderPractice.cliente || "—", value: Number(leaderPractice.valore || 0) } : null;
    }
  });
  var award = history.filter(function (row) { return row.period === previousKey; })[0] || null;
  var username = String(currentUser && currentUser.username || "");
  var resetDate = trophyResetDate_(currentUser);
  var ownCompleted = completed.filter(function (practice) {
    return String(practice.agent_username || "") === username && achievementAfterReset_(practiceCompletionDate_(practice), resetDate);
  });
  var ownPractices = (practices || []).filter(function (practice) {
    var created = achievementRecordDate_(practice, ["creatoIl", "aggiornatoIl"]);
    return String(practice.agent_username || "") === username && achievementAfterReset_(created, resetDate);
  });
  var ownClients = (clients || []).filter(function (client) {
    var created = achievementRecordDate_(client, ["creatoIl", "aggiornatoIl"]);
    return String(client.creato_da_username || client.agent_username || "") === username && achievementAfterReset_(created, resetDate);
  });
  var ownWinningPeriods = history.filter(function (row) {
    if (String(row.agent_username || "") !== username) return false;
    if (!resetDate) return true;
    var parts = String(row.period || "").split("-");
    var periodEnd = parts.length === 2 ? new Date(Number(parts[0]), Number(parts[1]), 1) : null;
    return periodEnd && !isNaN(periodEnd.getTime()) && periodEnd.getTime() > resetDate.getTime();
  }).map(function (row) { return row.period; }).sort();
  var maxStreak = 0, streak = 0, previousIndex = null;
  ownWinningPeriods.forEach(function (period) {
    var parts = period.split("-");
    var index = Number(parts[0]) * 12 + Number(parts[1]);
    streak = previousIndex !== null && index === previousIndex + 1 ? streak + 1 : 1;
    maxStreak = Math.max(maxStreak, streak); previousIndex = index;
  });
  var countType = function (type) { return ownPractices.filter(function (practice) { return String(practice.tipo_pratica || "ACQUISTO").toUpperCase() === type; }).length; };
  var maxValue = ownCompleted.reduce(function (max, practice) { return Math.max(max, Number(practice.valore || 0)); }, 0);
  var ownRevenue = ownCompleted.reduce(function (sum, practice) { return sum + Number(practice.valore || 0); }, 0);
  var achievements = [
    { id: "month_1", icon: "🏆", title: "Agente del mese", description: "Conquista il primo posto in un mese.", current: ownWinningPeriods.length, target: 1 },
    { id: "month_streak_3", icon: "👑", title: "Tripletta d’oro", description: "Agente del mese per 3 mesi consecutivi.", current: maxStreak, target: 3 },
    { id: "practice_50k", icon: "💎", title: "Pratica Elite", description: "Completa una pratica da almeno 50.000 €.", current: maxValue, target: 50000, currency: true },
    { id: "practice_100k", icon: "🚀", title: "Pratica Legend", description: "Completa una pratica da almeno 100.000 €.", current: maxValue, target: 100000, currency: true },
    { id: "clients_10", icon: "🤝", title: "Network Builder", description: "Crea 10 clienti.", current: ownClients.length, target: 10 },
    { id: "purchase_5", icon: "🛒", title: "Specialista Acquisto", description: "Inserisci 5 pratiche di acquisto.", current: countType("ACQUISTO"), target: 5 },
    { id: "rental_5", icon: "🔄", title: "Specialista Noleggio", description: "Inserisci 5 pratiche di noleggio.", current: countType("NOLEGGIO"), target: 5 },
    { id: "leasing_5", icon: "🏦", title: "Specialista Leasing", description: "Inserisci 5 pratiche di leasing.", current: countType("LEASING"), target: 5 },
    { id: "completed_10", icon: "✅", title: "Closer", description: "Completa 10 pratiche.", current: ownCompleted.length, target: 10 },
    { id: "revenue_250k", icon: "🌟", title: "Quarto di milione", description: "Raggiungi 250.000 € di fatturato completato.", current: ownRevenue, target: 250000, currency: true }
  ].map(function (achievement) { achievement.unlocked = Number(achievement.current || 0) >= achievement.target; return achievement; });
  return { currentPeriod: monthKey_(now), awardPeriod: previousKey, referenceLabel: monthLabel_(previousKey), award: award, history: history, leaders: leaders, isCurrentUserWinner: !!award && String(award.agent_username || "") === username, achievements: achievements };
}

/* ========================= QUOTATION PLANNER ========================= */

function plannerConfig_() {
  var settings = getSettings_();
  return {
    ok: true,
    version: String(settings.versione_config || SEEMAX_VERSION),
    impostazioni: settings,
    prodotti: inventoryProductsForRead_().filter(function (row) { return String(row.attivo || "SI").toUpperCase() !== "NO"; }),
    patchNotes: patchNotesContent_(false)
  };
}

function plannerAgentLogin_(p) {
  var authenticatedUser = authenticate_(p.agent_username, p.agent_key);
  var user = findRowObject_("AGENTI", "username", authenticatedUser.username) || authenticatedUser;
  touchLoginBestEffort_(user.username);
  return { ok: true, username: user.username, displayName: user.nome_visualizzato, nome_visualizzato: user.nome_visualizzato, email: user.email || "", telefono: user.telefono || "", ruolo: String(user.ruolo || "AGENTE").toUpperCase(), welcome_seen_revision: Number(user.welcome_seen_revision || 0), patch_seen_revision: Number(user.patch_seen_revision || 0) };
}

function nextQuote_(p) {
  var scope = String(p.quote_scope || "AGENTE").toUpperCase();
  if (scope !== "ADMIN") scope = "AGENTE";
  var settings = getSettings_();
  var start = Number(scope === "ADMIN" ? settings.numero_preventivo_admin_iniziale : settings.numero_preventivo_agenti_iniziale) || 1;
  var properties = PropertiesService.getScriptProperties();
  var key = quoteCounterPropertyKey_(scope);
  var stored = properties.getProperty(key);
  var current = Math.max(Number(stored || 0), discoverQuoteCounter_(scope));
  var next = Math.max(start - 1, current) + 1;
  var year = String(new Date().getFullYear()).slice(-2);
  return { ok: true, next_num: String(next), next_id: String(next) + "-" + year, quote_scope: scope };
}

function quoteCounterPropertyKey_(scope) {
  return "SEEMAX_QUOTE_COUNTER_V2151_" + (String(scope || "AGENTE").toUpperCase() === "ADMIN" ? "ADMIN" : "AGENTE");
}

function quoteCounterNumber_(value) {
  return parseInt(String(value || "0").split("-")[0], 10) || 0;
}

function discoverQuoteCounters_() {
  var quoteSheet = sheet_("ARCHIVIO_PREVENTIVI");
  var headers = sheetHeaders_(quoteSheet);
  var fields = ["id_preventivo", "quote_scope", "numero_preventivo"];
  var indexes = fields.map(function (field) { return headers.indexOf(field); });
  var counters = { ADMIN: 0, AGENTE: 0 };
  if (indexes.some(function (index) { return index < 0; }) || quoteSheet.getLastRow() < 2) return counters;
  var firstColumn = Math.min.apply(null, indexes);
  var lastColumn = Math.max.apply(null, indexes);
  var values = quoteSheet.getRange(2, firstColumn + 1, quoteSheet.getLastRow() - 1, lastColumn - firstColumn + 1).getValues();
  values.forEach(function (row) {
    var scope = String(row[indexes[1] - firstColumn] || "AGENTE").toUpperCase() === "ADMIN" ? "ADMIN" : "AGENTE";
    var number = quoteCounterNumber_(row[indexes[2] - firstColumn] || row[indexes[0] - firstColumn]);
    counters[scope] = Math.max(counters[scope], number);
  });
  return counters;
}

function discoverQuoteCounter_(scope) {
  var normalized = String(scope || "AGENTE").toUpperCase() === "ADMIN" ? "ADMIN" : "AGENTE";
  return Number(discoverQuoteCounters_()[normalized] || 0);
}

function rememberQuoteCounter_(scope, value) {
  var normalized = String(scope || "AGENTE").toUpperCase() === "ADMIN" ? "ADMIN" : "AGENTE";
  var properties = PropertiesService.getScriptProperties();
  var key = quoteCounterPropertyKey_(normalized);
  var stored = properties.getProperty(key);
  var current = stored === null || stored === "" ? discoverQuoteCounter_(normalized) : Number(stored || 0);
  var next = Math.max(current, quoteCounterNumber_(value));
  properties.setProperty(key, String(next));
  return next;
}

function rebuildQuoteCountersV2151_() {
  var counters = discoverQuoteCounters_();
  var properties = PropertiesService.getScriptProperties();
  properties.setProperty(quoteCounterPropertyKey_("ADMIN"), String(counters.ADMIN || 0));
  properties.setProperty(quoteCounterPropertyKey_("AGENTE"), String(counters.AGENTE || 0));
  return counters;
}

function rebuildQuoteCountersV2151() {
  return withMutationLock_(function () { return rebuildQuoteCountersV2151_(); });
}

function saveQuotation_(p) {
  return withMutationLock_(function () { return saveQuotationLocked_(p); });
}

function saveQuotationLocked_(p) {
  var savedByLogin = String(p.saved_by_login || "").toUpperCase() === "SI";
  var allowOverwrite = String(p.overwrite_existing || "").toUpperCase() === "SI";
  var user = null;
  if (savedByLogin) user = authenticate_(p.agent_username, p.agent_key);
  var id = String(p.id_preventivo || p.id_preventivo_visibile || "");
  if (!id) throw new Error("Codice preventivo mancante.");
  var requestToken = String(p.save_request_token || "").trim();
  var existing = findRowObject_("ARCHIVIO_PREVENTIVI", "id_preventivo", id);
  /* Un retry del medesimo comando deve restituire il record già confermato,
     senza riscriverlo, incrementare contatori o duplicare il log. */
  if (existing && requestToken && String(existing.save_request_token || "") === requestToken) {
    rememberQuoteCounter_(p.quote_scope, existing.numero_preventivo || existing.id_preventivo || id);
    return { ok: true, id_preventivo: id, save_request_token: requestToken, duplicate: true };
  }
  if (existing && allowOverwrite) {
    if (!savedByLogin || !user) throw new Error("La sovrascrittura di un preventivo richiede un accesso autenticato.");
    var existingOwner = String(existing.agent_username || "");
    if (!isAdmin_(user) && existingOwner !== String(user.username || "")) throw new Error("Preventivo non autorizzato.");
    var expectedExistingToken = String(p.expected_existing_token || "").trim();
    if (!expectedExistingToken || expectedExistingToken !== String(existing.save_request_token || "")) {
      return { ok: false, error: "Il preventivo è stato aggiornato da un altro utente. Ricaricalo prima di salvare.", error_code: "QUOTE_UPDATED" };
    }
  } else if (existing) {
    rememberQuoteCounter_(p.quote_scope, existing.numero_preventivo || existing.id_preventivo || id);
    var next = nextQuote_({ quote_scope: p.quote_scope });
    return { ok: false, error: "Numero preventivo già utilizzato.", error_code: "QUOTE_NUMBER_CHANGED", next_num: next.next_num, next_id: next.next_id };
  }
  var record = {};
  /* agent_key autentica la richiesta ma non deve mai diventare un dato del
     preventivo né essere scritto nel Foglio. */
  Object.keys(p).forEach(function (key) {
    if (["action", "requestId", "agent_key", "overwrite_existing", "expected_existing_token"].indexOf(key) < 0) record[key] = p[key];
  });
  if (sheetHeaders_("ARCHIVIO_PREVENTIVI").indexOf("agent_key") >= 0) record.agent_key = "";
  record.id_preventivo = id;
  record.data_salvataggio = new Date().toISOString();
  record.agent_username = record.agent_username || (user ? user.username : "");
  record.agent_display_name = record.agent_display_name || (user ? user.nome_visualizzato : record.agente || "");
  if (existing && allowOverwrite && isAdmin_(user) && String(existing.agent_username || "")) {
    record.agent_username = existing.agent_username;
    record.agent_display_name = existing.agent_display_name || existing.agente || existing.agent_username;
    record.agente = existing.agente || record.agent_display_name;
  }
  upsertObject_("ARCHIVIO_PREVENTIVI", "id_preventivo", id, record);
  rememberQuoteCounter_(record.quote_scope, record.numero_preventivo || id);
  log_(user || { username: "ACCESSO_CON_CHIAVE", ruolo: "ESTERNO" }, allowOverwrite ? "UPDATE" : "SAVE", "ARCHIVIO_PREVENTIVI", id, allowOverwrite ? "Sovrascrittura controllata preventivo S.Q.P." : "Salvataggio preventivo S.Q.P.");
  return { ok: true, id_preventivo: id, save_request_token: record.save_request_token || "", overwritten: !!allowOverwrite };
}

function listQuotes_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  var adminView = isAdmin_(user);
  var rows = rowsToObjects_(sheet_("ARCHIVIO_PREVENTIVI")).filter(function (row) { return !row.deleted_at && (adminView || String(row.agent_username || "") === String(user.username)); });
  rows.sort(function (a, b) { return String(b.data_salvataggio || "").localeCompare(String(a.data_salvataggio || "")); });
  return {
    ok: true,
    admin_view: adminView,
    quotes: rows.slice(0, 200).map(function (row) {
      var item = {
        id_preventivo: row.id_preventivo,
        cliente_visibile: row.cliente_visibile || row.cliente_azienda,
        data_salvataggio: row.data_salvataggio,
        data_preventivo: row.data_preventivo,
        totale_preventivo_riferimento: row.totale_preventivo_riferimento,
        finanziaria_selezionata: row.finanziaria_selezionata
      };
      /* I metadati di attribuzione servono esclusivamente alla vista ADMIN.
         L'archivio personale degli agenti mantiene la risposta precedente. */
      if (adminView) {
        item.agent_username = String(row.agent_username || "");
        item.agent_display_name = String(row.agent_display_name || row.agente || row.agent_username || "Accesso esterno");
        item.quote_scope = String(row.quote_scope || "AGENTE");
      }
      return item;
    })
  };
}

function loadQuoteAgent_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  var row = findRowObject_("ARCHIVIO_PREVENTIVI", "id_preventivo", p.id_preventivo);
  if (!row || row.deleted_at) throw new Error("Preventivo non trovato.");
  var adminView = isAdmin_(user);
  var ownerUsername = String(row.agent_username || "");
  var foreignQuote = ownerUsername !== String(user.username || "");
  if (!adminView && foreignQuote) throw new Error("Preventivo non autorizzato.");

  var response = {
    ok: true,
    id_preventivo: row.id_preventivo,
    agent_username: ownerUsername,
    agent_display_name: String(row.agent_display_name || row.agente || ownerUsername || "Accesso esterno"),
    save_request_token: row.save_request_token || "",
    requested_by_admin: adminView,
    foreign_quote: foreignQuote
  };
  /* I preventivi autenticati sono cifrati nel browser con la chiave del loro
     autore. Un ADMIN non possiede quella chiave: dopo il controllo del ruolo
     il backend gli consegna la copia JSON completa già salvata insieme al
     record. Gli agenti continuano invece a ricevere soltanto il payload
     cifrato del proprio archivio. */
  if (adminView && foreignQuote) {
    var authorizedPayload = String(row.payload_json_completo || "").trim();
    if (!authorizedPayload) throw new Error("Questo preventivo storico non contiene i dati completi necessari al caricamento amministrativo.");
    response.authorized_payload_json = authorizedPayload;
  } else {
    response.payload_criptato = row.payload_criptato;
    response.salt = row.salt;
    response.iv = row.iv;
  }
  return response;
}

function loadQuotePublic_(p) {
  var row = findRowObject_("ARCHIVIO_PREVENTIVI", "id_preventivo", p.id_preventivo);
  if (!row || row.deleted_at) throw new Error("Preventivo non trovato.");
  if (String(row.saved_by_login || "").toUpperCase() === "SI") throw new Error("Preventivo protetto da account. Accedi al Planner per caricarlo.");
  /* Il percorso con password deve ricevere soltanto il contenuto cifrato:
     password, JSON completo e campi gestionali non sono dati pubblici. */
  return {
    ok: true,
    id_preventivo: row.id_preventivo,
    payload_criptato: row.payload_criptato,
    salt: row.salt,
    iv: row.iv,
    versione_planner: row.versione_planner,
    versione_config: row.versione_config,
    save_request_token: row.save_request_token || ""
  };
}

function deleteQuoteAgent_(p) {
  return withMutationLock_(function () { return deleteQuoteAgentLocked_(p); });
}

function deleteQuoteAgentLocked_(p) {
  var user = authenticate_(p.agent_username, p.agent_key);
  var row = findRowObject_("ARCHIVIO_PREVENTIVI", "id_preventivo", p.id_preventivo);
  if (!row || row.deleted_at) throw new Error("Preventivo non trovato.");
  if (!isAdmin_(user) && String(row.agent_username || "") !== String(user.username)) throw new Error("Preventivo non autorizzato.");
  row.deleted_at = new Date().toISOString();
  row.delete_note = "Eliminato da " + user.username;
  upsertObject_("ARCHIVIO_PREVENTIVI", "id_preventivo", p.id_preventivo, row);
  log_(user, "DELETE", "ARCHIVIO_PREVENTIVI", p.id_preventivo, "Eliminazione logica preventivo");
  return { ok: true };
}

/* ========================= DATABASE HELPERS ========================= */

function db_() {
  if (RUNTIME_DB_CACHE_) return RUNTIME_DB_CACHE_;
  var propertyStarted = new Date().getTime();
  var properties = PropertiesService.getScriptProperties();
  var id = properties.getProperty("SPREADSHEET_ID");
  performanceEvent_("service", "PropertiesService.SPREADSHEET_ID", new Date().getTime() - propertyStarted, { hit: !!id });
  if (id) {
    var openStarted = new Date().getTime();
    RUNTIME_DB_CACHE_ = SpreadsheetApp.openById(id);
    performanceEvent_("service", "SpreadsheetApp.openById", new Date().getTime() - openStarted, {});
    return RUNTIME_DB_CACHE_;
  }
  var activeStarted = new Date().getTime();
  var active = SpreadsheetApp.getActiveSpreadsheet();
  performanceEvent_("service", "SpreadsheetApp.getActiveSpreadsheet", new Date().getTime() - activeStarted, { found: !!active });
  if (!active) throw new Error("Database non inizializzato. Esegui setupSeemaxDatabase().");
  properties.setProperty("SPREADSHEET_ID", active.getId());
  RUNTIME_DB_CACHE_ = active;
  return RUNTIME_DB_CACHE_;
}

function performanceStart_(action) {
  RUNTIME_PERFORMANCE_ = {
    action: String(action || ""),
    startedAt: new Date().getTime(),
    metrics: {},
    events: []
  };
}

function performanceEvent_(kind, name, elapsedMs, detail) {
  if (!RUNTIME_PERFORMANCE_ || !SEEMAX_PERFORMANCE_OPTIONS_.diagnostics) return;
  var event = {
    kind: String(kind || "step"),
    name: String(name || ""),
    elapsed_ms: Math.max(0, Number(elapsedMs || 0))
  };
  Object.keys(detail || {}).forEach(function (key) {
    var value = detail[key];
    if (["string", "number", "boolean"].indexOf(typeof value) >= 0) event[key] = value;
  });
  RUNTIME_PERFORMANCE_.events.push(event);
}

function performanceMetric_(name, value) {
  if (!RUNTIME_PERFORMANCE_ || !SEEMAX_PERFORMANCE_OPTIONS_.diagnostics) return;
  RUNTIME_PERFORMANCE_.metrics[String(name || "metric")] = Math.max(0, Number(value || 0));
}

function performanceSnapshot_() {
  if (!RUNTIME_PERFORMANCE_) return null;
  var totals = {};
  RUNTIME_PERFORMANCE_.events.forEach(function (event) {
    totals[event.kind] = Number(totals[event.kind] || 0) + Number(event.elapsed_ms || 0);
  });
  return {
    version: SEEMAX_VERSION,
    action: RUNTIME_PERFORMANCE_.action,
    total_ms: Math.max(0, new Date().getTime() - RUNTIME_PERFORMANCE_.startedAt),
    lock_wait_ms: Number(RUNTIME_PERFORMANCE_.metrics.lock_wait_ms || 0),
    lock_hold_ms: Number(RUNTIME_PERFORMANCE_.metrics.lock_hold_ms || 0),
    totals_ms: totals,
    events: RUNTIME_PERFORMANCE_.events.slice(0, 80)
  };
}

function resetRequestDataCaches_() {
  RUNTIME_TABLE_CACHE_ = {};
  RUNTIME_ROW_LOOKUP_CACHE_ = {};
}

function resetRuntimeCaches_() {
  RUNTIME_MAINTENANCE_REQUEST_ = null;
  RUNTIME_DB_CACHE_ = null;
  RUNTIME_SHEET_CACHE_ = {};
  RUNTIME_HEADER_CACHE_ = {};
  resetRequestDataCaches_();
  RUNTIME_DEFERRED_EMAILS_ = [];
  RUNTIME_DEFERRED_LOGS_ = [];
  RUNTIME_MUTATION_LOCK_HELD_ = false;
  RUNTIME_PERFORMANCE_ = null;
}

function withMutationLock_(callback, allowMaintenance) {
  var lock = LockService.getScriptLock();
  var waitStarted = new Date().getTime();
  lock.waitLock(45000);
  performanceMetric_("lock_wait_ms", new Date().getTime() - waitStarted);
  var holdStarted = new Date().getTime();
  var result;
  var failure = null;
  try {
    RUNTIME_MUTATION_LOCK_HELD_ = true;
    RUNTIME_INVENTORY_CHANGED_ = {};
    /* Le letture eseguite prima del lock, per esempio l'autenticazione, non
       possono diventare lo snapshot usato dalla mutazione. */
    resetRequestDataCaches_();
    if (!allowMaintenance && !maintenanceRequestAllowed_(maintenanceStatus_(), RUNTIME_MAINTENANCE_REQUEST_)) throw new Error("Seemax Management Suite è in manutenzione.");
    result = callback();
    if (Object.keys(RUNTIME_INVENTORY_CHANGED_).length) {
      var inventoryProperties = PropertiesService.getScriptProperties();
      var revision = Number(inventoryProperties.getProperty("SEEMAX_INVENTORY_REVISION") || 0) + 1;
      inventoryProperties.setProperty("SEEMAX_INVENTORY_REVISION", String(revision));
      if (result && typeof result === "object") result.inventory = { revision: revision, products: Object.keys(RUNTIME_INVENTORY_CHANGED_).map(function (id) { return inventorySnapshotRow_(RUNTIME_INVENTORY_CHANGED_[id]); }) };
    }
    /* Le email vengono registrate in modo durevole mentre il lock e gia
       posseduto. L'invio effettivo avviene tramite trigger e non ritarda la
       risposta dell'agente. */
    queueDeferredEmailsLocked_();
    /* Conferma le scritture pendenti prima di cedere il lock globale. In
       questo modo un secondo agente rilegge sempre lo stato già consolidato. */
    var flushStarted = new Date().getTime();
    SpreadsheetApp.flush();
    performanceEvent_("write", "SpreadsheetApp.flush", new Date().getTime() - flushStarted, { synchronized: true });
  } catch (error) {
    failure = error;
  } finally {
    RUNTIME_MUTATION_LOCK_HELD_ = false;
    performanceMetric_("lock_hold_ms", new Date().getTime() - holdStarted);
    lock.releaseLock();
  }
  if (failure) throw failure;
  flushDeferredLogs_();
  return result;
}

function writeLogRows_(rows) {
  if (!rows || !rows.length) return;
  var lock = LockService.getScriptLock();
  var waitStarted = new Date().getTime();
  if (!lock.tryLock(Number(SEEMAX_PERFORMANCE_OPTIONS_.logLockWaitMs || 1))) {
    performanceEvent_("log", "LOG skipped: lock busy", new Date().getTime() - waitStarted, { rows: rows.length });
    return;
  }
  try {
    var logSheet = sheet_("LOG");
    var writeStarted = new Date().getTime();
    logSheet.getRange(logSheet.getLastRow() + 1, 1, rows.length, 7).setValues(rows);
    performanceEvent_("write", "LOG", new Date().getTime() - writeStarted, { rows: rows.length, columns: 7 });
    invalidateTable_("LOG");
  } catch (error) { /* il log non deve bloccare l'operazione principale */ }
  finally { lock.releaseLock(); }
}

function flushDeferredLogs_() {
  var queue = RUNTIME_DEFERRED_LOGS_.splice(0);
  writeLogRows_(queue);
}

function queueDeferredEmailsLocked_() {
  var queue = RUNTIME_DEFERRED_EMAILS_.splice(0);
  if (!queue.length) return;
  try {
    var emailSheet = sheet_("EMAIL_CODA");
    var headers = sheetHeaders_(emailSheet);
    var createdAt = new Date().toISOString();
    var rows = queue.map(function (item) {
      var message = item.message || {};
      var object = {
        id: uid_("mail"), created_at: createdAt, status: "PENDING", attempts: 0, next_attempt_at: createdAt,
        to: message.to || "", subject: message.subject || "", sender_name: message.name || "Seemax Management Suite",
        body: message.body || "", html_body: message.htmlBody || "", notification_id: item.notificationId || "",
        actor_username: item.actor && item.actor.username || "", last_error: "", sent_at: ""
      };
      return headers.map(function (header) { return object[header] === undefined ? "" : object[header]; });
    });
    var started = new Date().getTime();
    emailSheet.getRange(Math.max(2, emailSheet.getLastRow() + 1), 1, rows.length, headers.length).setValues(rows);
    performanceEvent_("write", "EMAIL_CODA", new Date().getTime() - started, { rows: rows.length, columns: headers.length });
    invalidateTable_("EMAIL_CODA");
  } catch (error) {
    performanceEvent_("email", "EMAIL_CODA enqueue", 0, { ok: false, error: String(error && error.message || error) });
  }
}

function ensureEmailQueueTriggerV2151_() {
  var exists = ScriptApp.getProjectTriggers().some(function (trigger) {
    return trigger.getHandlerFunction() === "processEmailQueueV2151";
  });
  if (!exists) ScriptApp.newTrigger("processEmailQueueV2151").timeBased().everyMinutes(1).create();
}

function claimNextEmailV2151_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return null;
  try {
    resetRequestDataCaches_();
    var sheet = sheet_("EMAIL_CODA");
    var table = tableData_(sheet);
    var headers = table.headers;
    var statusIndex = headers.indexOf("status");
    var attemptsIndex = headers.indexOf("attempts");
    var nextIndex = headers.indexOf("next_attempt_at");
    var now = new Date();
    for (var index = 1; index < table.values.length; index++) {
      var row = table.values[index];
      var status = String(row[statusIndex] || "PENDING").toUpperCase();
      var due = row[nextIndex] ? new Date(row[nextIndex]) : new Date(0);
      var attempts = Number(row[attemptsIndex] || 0);
      if (["PENDING", "IN_CORSO"].indexOf(status) < 0 || attempts >= 5 || (due && !isNaN(due.getTime()) && due > now)) continue;
      var record = objectFromValues_(headers, row);
      record.status = "IN_CORSO";
      record.attempts = attempts + 1;
      record.next_attempt_at = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
      var saved = upsertObject_("EMAIL_CODA", "id", record.id, record);
      SpreadsheetApp.flush();
      return saved;
    }
    return null;
  } finally {
    lock.releaseLock();
  }
}

function finishEmailQueueItemV2151_(item, error) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    resetRequestDataCaches_();
    var current = findRowObject_("EMAIL_CODA", "id", item.id);
    if (!current) return;
    if (!error) {
      current.status = "COMPLETATA";
      current.sent_at = new Date().toISOString();
      current.last_error = "";
      current.next_attempt_at = "";
    } else {
      var attempts = Number(current.attempts || item.attempts || 1);
      current.status = attempts >= 5 ? "ERRORE" : "PENDING";
      current.last_error = String(error && error.message || error).slice(0, 1000);
      current.next_attempt_at = attempts >= 5 ? "" : new Date(new Date().getTime() + attempts * attempts * 5 * 60 * 1000).toISOString();
    }
    upsertObject_("EMAIL_CODA", "id", current.id, current);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function processEmailQueueV2151() {
  resetRuntimeCaches_();
  var processed = 0;
  while (processed < 10) {
    var item = claimNextEmailV2151_();
    if (!item) break;
    var failure = null;
    try {
      MailApp.sendEmail({
        to: String(item.to || ""), subject: String(item.subject || ""), name: String(item.sender_name || "Seemax Management Suite"),
        body: String(item.body || ""), htmlBody: String(item.html_body || "")
      });
    } catch (error) { failure = error; }
    finishEmailQueueItemV2151_(item, failure);
    processed += 1;
  }
  return { processed: processed };
}

function prepareVersionedRecord_(sheetName, keyField, keyValue, record, user) {
  /* withMutationLock_ azzera gli snapshot appena acquisisce il lock. Non
     invalidiamo nuovamente la tabella: la stessa richiesta puo quindi
     riutilizzare il record gia letto per token, permessi e controllo versione. */
  var existing = findRowObject_(sheetName, keyField, keyValue);
  var requestToken = String(record.request_token || "");
  if (!existing && requestToken) {
    var duplicate = findRowObject_(sheetName, "request_token", requestToken);
    if (duplicate) return { duplicate: duplicate, existing: duplicate };
  }
  var currentVersion = Number(existing && existing.record_version || 0);
  var expectedVersion = Number(record.expected_record_version || 0);
  if (existing && requestToken && String(existing.request_token || "") === requestToken && expectedVersion < currentVersion) {
    return { duplicate: existing, existing: existing };
  }
  if (existing && currentVersion > 0 && expectedVersion !== currentVersion) {
    throw new Error("CONFLICT_RECORD: l'elemento è stato aggiornato da " + String(existing.aggiornato_da || "un altro utente") + ".");
  }
  delete record.expected_record_version;
  record.record_version = currentVersion + 1;
  record.aggiornato_da = String(user && (user.nome_visualizzato || user.username) || "Sistema");
  record.aggiornatoIl = new Date().toISOString();
  return { duplicate: null, existing: existing };
}

function sheet_(name) {
  if (RUNTIME_SHEET_CACHE_[name]) return RUNTIME_SHEET_CACHE_[name];
  var ss = db_();
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ensureSheet_(ss, name, SHEET_SCHEMAS[name] || []);
  RUNTIME_SHEET_CACHE_[name] = sheet;
  return sheet;
}

function ensureSheet_(ss, name, schema) {
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  var lastColumn = sheet.getLastColumn();
  var headers = lastColumn ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(String) : [];
  if (!headers.length || headers.every(function (h) { return !h; })) {
    if (schema.length) sheet.getRange(1, 1, 1, schema.length).setValues([schema]);
    headers = schema.slice();
  } else {
    schema.forEach(function (header) {
      if (headers.indexOf(header) < 0) {
        headers.push(header);
        sheet.getRange(1, headers.length).setValue(header);
      }
    });
  }
  if (headers.length) {
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setBackground("#0A3570").setFontColor("#FFFFFF").setFontWeight("bold").setWrap(true);
    enforceAdminUnknownTextColumns_(sheet, name, headers);
  }
  RUNTIME_HEADER_CACHE_[name] = headers.slice();
  return sheet;
}

function enforceAdminUnknownTextColumns_(sheet, name, headers) {
  var fields = ADMIN_UNKNOWN_TEXT_COLUMNS[name] || [];
  var rowCount = Math.max(1, sheet.getMaxRows() - 1);
  fields.forEach(function (field) {
    var index = headers.indexOf(field);
    if (index >= 0) sheet.getRange(2, index + 1, rowCount, 1).setNumberFormat("@");
  });
}

function cloneObject_(source) {
  var copy = {};
  Object.keys(source || {}).forEach(function (key) { copy[key] = source[key]; });
  return copy;
}

function stripTransientRecordFields_(source) {
  var copy = cloneObject_(source || {});
  Object.keys(SEEMAX_TRANSIENT_RECORD_FIELDS_).forEach(function (field) { delete copy[field]; });
  return copy;
}

function objectFromValues_(headers, values) {
  var object = {};
  (headers || []).forEach(function (header, index) {
    if (header) object[header] = serializable_((values || [])[index]);
  });
  return object;
}

function rowLookupCacheKey_(field, value) {
  return String(field || "") + "\u001f" + String(value === null || value === undefined ? "" : value);
}

function rowLookupBucket_(sheetName) {
  if (!RUNTIME_ROW_LOOKUP_CACHE_[sheetName]) RUNTIME_ROW_LOOKUP_CACHE_[sheetName] = {};
  return RUNTIME_ROW_LOOKUP_CACHE_[sheetName];
}

function cloneRowRecord_(record) {
  if (!record) return null;
  return { rowIndex: record.rowIndex, values: record.values.slice(), object: cloneObject_(record.object) };
}

function cacheRowRecord_(sheetName, field, value, record) {
  var bucket = rowLookupBucket_(sheetName);
  bucket[rowLookupCacheKey_(field, value)] = record ? {
    rowIndex: record.rowIndex,
    values: record.values.slice(),
    object: cloneObject_(record.object)
  } : false;
}

function cacheRowRecordAliases_(sheetName, headers, record) {
  ["id", "username", "request_token", "numero", "chiave", "id_preventivo"].forEach(function (field) {
    if ((headers || []).indexOf(field) >= 0 && record.object[field] !== undefined && String(record.object[field]) !== "") {
      cacheRowRecord_(sheetName, field, record.object[field], record);
    }
  });
}

function sheetHeaders_(sheetOrName) {
  var sheet = typeof sheetOrName === "string" ? sheet_(sheetOrName) : sheetOrName;
  var name = sheet.getName();
  if (RUNTIME_TABLE_CACHE_[name]) return RUNTIME_TABLE_CACHE_[name].headers.slice();
  if (RUNTIME_HEADER_CACHE_[name]) return RUNTIME_HEADER_CACHE_[name].slice();
  var lastColumn = sheet.getLastColumn();
  if (!lastColumn) return [];
  var started = new Date().getTime();
  var headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(String);
  performanceEvent_("read", name + ".headers", new Date().getTime() - started, { rows: 1, columns: lastColumn });
  RUNTIME_HEADER_CACHE_[name] = headers.slice();
  return headers;
}

function findRowRecord_(sheetName, keyField, keyValue) {
  if (keyValue === null || keyValue === undefined || String(keyValue) === "") return null;
  var sheet = sheet_(sheetName);
  var cachedTable = RUNTIME_TABLE_CACHE_[sheetName];
  if (cachedTable) {
    var cachedIndex = cachedTable.headers.indexOf(keyField);
    if (cachedIndex < 0) return null;
    for (var tableIndex = 1; tableIndex < cachedTable.values.length; tableIndex++) {
      if (String(cachedTable.values[tableIndex][cachedIndex]) === String(keyValue)) {
        var tableRecord = {
          rowIndex: tableIndex + 1,
          values: cachedTable.values[tableIndex].slice(),
          object: objectFromValues_(cachedTable.headers, cachedTable.values[tableIndex])
        };
        cacheRowRecord_(sheetName, keyField, keyValue, tableRecord);
        return cloneRowRecord_(tableRecord);
      }
    }
    return null;
  }
  var bucket = rowLookupBucket_(sheetName);
  var lookupKey = rowLookupCacheKey_(keyField, keyValue);
  if (Object.prototype.hasOwnProperty.call(bucket, lookupKey)) {
    return bucket[lookupKey] ? cloneRowRecord_(bucket[lookupKey]) : null;
  }
  var headers = sheetHeaders_(sheet);
  var columnIndex = headers.indexOf(keyField);
  var lastRow = sheet.getLastRow();
  if (columnIndex < 0 || lastRow < 2) {
    bucket[lookupKey] = false;
    return null;
  }
  var lookupStarted = new Date().getTime();
  var found = sheet.getRange(2, columnIndex + 1, lastRow - 1, 1)
    .createTextFinder(String(keyValue))
    .matchCase(true)
    .matchEntireCell(true)
    .useRegularExpression(false)
    .findNext();
  performanceEvent_("lookup", sheetName + "." + keyField, new Date().getTime() - lookupStarted, { found: !!found, rows: lastRow - 1 });
  if (!found) {
    bucket[lookupKey] = false;
    return null;
  }
  var rowIndex = found.getRow();
  var readStarted = new Date().getTime();
  var values = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
  performanceEvent_("read", sheetName + ".row", new Date().getTime() - readStarted, { rows: 1, columns: headers.length });
  var record = { rowIndex: rowIndex, values: values.slice(), object: objectFromValues_(headers, values) };
  cacheRowRecord_(sheetName, keyField, keyValue, record);
  return cloneRowRecord_(record);
}

function findRowObject_(sheetName, keyField, keyValue) {
  var record = findRowRecord_(sheetName, keyField, keyValue);
  return record ? cloneObject_(record.object) : null;
}

function findRowObjectsByField_(sheetName, keyField, keyValue, limit) {
  var maximum = Math.max(1, Number(limit || 25));
  var cachedTable = RUNTIME_TABLE_CACHE_[sheetName];
  if (cachedTable) {
    return cachedTable.objects.filter(function (row) { return String(row[keyField]) === String(keyValue); }).slice(0, maximum).map(cloneObject_);
  }
  var sheet = sheet_(sheetName);
  var headers = sheetHeaders_(sheet);
  var columnIndex = headers.indexOf(keyField);
  var lastRow = sheet.getLastRow();
  if (columnIndex < 0 || lastRow < 2) return [];
  var started = new Date().getTime();
  var found = sheet.getRange(2, columnIndex + 1, lastRow - 1, 1)
    .createTextFinder(String(keyValue))
    .matchCase(true)
    .matchEntireCell(true)
    .useRegularExpression(false)
    .findAll();
  performanceEvent_("lookup", sheetName + "." + keyField + ".all", new Date().getTime() - started, { found: found.length, rows: lastRow - 1 });
  var records = found.slice(0, maximum).map(function (range) {
    var rowIndex = range.getRow();
    var readStarted = new Date().getTime();
    var values = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
    performanceEvent_("read", sheetName + ".row", new Date().getTime() - readStarted, { rows: 1, columns: headers.length });
    var record = { rowIndex: rowIndex, values: values.slice(), object: objectFromValues_(headers, values) };
    cacheRowRecordAliases_(sheetName, headers, record);
    return record;
  });
  /* Il campo cercato puo non essere univoco (per esempio preventivo_id tra
     agenti diversi): lo memorizziamo come lookup singolo solo quando esiste
     esattamente una corrispondenza, evitando che la cache punti all'ultima. */
  if (records.length === 1 && found.length === 1) cacheRowRecord_(sheetName, keyField, keyValue, records[0]);
  return records.map(function (record) { return cloneObject_(record.object); });
}

function findRowObjectsByNormalizedDigits_(sheetName, keyField, digits, limit) {
  var normalized = String(digits || "").replace(/\D/g, "");
  if (!normalized) return [];
  var maximum = Math.max(1, Number(limit || 25));
  var cachedTable = RUNTIME_TABLE_CACHE_[sheetName];
  if (cachedTable) {
    return cachedTable.objects.filter(function (row) {
      return String(row[keyField] || "").replace(/\D/g, "") === normalized;
    }).slice(0, maximum).map(cloneObject_);
  }
  var sheet = sheet_(sheetName);
  var headers = sheetHeaders_(sheet);
  var columnIndex = headers.indexOf(keyField);
  var lastRow = sheet.getLastRow();
  if (columnIndex < 0 || lastRow < 2) return [];
  var columnStarted = new Date().getTime();
  var columnValues = sheet.getRange(2, columnIndex + 1, lastRow - 1, 1).getDisplayValues();
  performanceEvent_("read", sheetName + "." + keyField, new Date().getTime() - columnStarted, { rows: columnValues.length, columns: 1 });
  var rowIndexes = [];
  for (var index = 0; index < columnValues.length && rowIndexes.length < maximum; index++) {
    if (String(columnValues[index][0] || "").replace(/\D/g, "") === normalized) rowIndexes.push(index + 2);
  }
  return rowIndexes.map(function (rowIndex) {
    var readStarted = new Date().getTime();
    var values = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
    performanceEvent_("read", sheetName + ".row", new Date().getTime() - readStarted, { rows: 1, columns: headers.length });
    var record = { rowIndex: rowIndex, values: values.slice(), object: objectFromValues_(headers, values) };
    cacheRowRecordAliases_(sheetName, headers, record);
    return cloneObject_(record.object);
  });
}

function findRowObjectsByNormalizedText_(sheetName, keyField, value, limit) {
  var normalized = normalizeKey_(value);
  if (!normalized) return [];
  var maximum = Math.max(1, Number(limit || 25));
  var cachedTable = RUNTIME_TABLE_CACHE_[sheetName];
  if (cachedTable) {
    return cachedTable.objects.filter(function (row) {
      return normalizeKey_(row[keyField]) === normalized;
    }).slice(0, maximum).map(cloneObject_);
  }
  var sheet = sheet_(sheetName);
  var headers = sheetHeaders_(sheet);
  var columnIndex = headers.indexOf(keyField);
  var lastRow = sheet.getLastRow();
  if (columnIndex < 0 || lastRow < 2) return [];
  var columnStarted = new Date().getTime();
  var columnValues = sheet.getRange(2, columnIndex + 1, lastRow - 1, 1).getDisplayValues();
  performanceEvent_("read", sheetName + "." + keyField + ".normalized", new Date().getTime() - columnStarted, { rows: columnValues.length, columns: 1 });
  var rowIndexes = [];
  for (var index = 0; index < columnValues.length && rowIndexes.length < maximum; index++) {
    if (normalizeKey_(columnValues[index][0]) === normalized) rowIndexes.push(index + 2);
  }
  return rowIndexes.map(function (rowIndex) {
    var readStarted = new Date().getTime();
    var values = sheet.getRange(rowIndex, 1, 1, headers.length).getValues()[0];
    performanceEvent_("read", sheetName + ".row", new Date().getTime() - readStarted, { rows: 1, columns: headers.length });
    var record = { rowIndex: rowIndex, values: values.slice(), object: objectFromValues_(headers, values) };
    cacheRowRecordAliases_(sheetName, headers, record);
    return cloneObject_(record.object);
  });
}

function tableData_(sheet) {
  var name = sheet.getName();
  if (RUNTIME_TABLE_CACHE_[name]) return RUNTIME_TABLE_CACHE_[name];
  var lastRow = sheet.getLastRow();
  var lastColumn = sheet.getLastColumn();
  var values = [];
  if (lastRow > 0 && lastColumn > 0) {
    var started = new Date().getTime();
    values = sheet.getRange(1, 1, lastRow, lastColumn).getValues();
    performanceEvent_("read", name + ".table", new Date().getTime() - started, { rows: lastRow, columns: lastColumn });
  }
  var headers = values.length ? values[0].map(String) : [];
  var objects = values.length < 2 ? [] : values.slice(1).filter(function (row) { return row.some(function (cell) { return cell !== "" && cell !== null; }); }).map(function (row) {
    return objectFromValues_(headers, row);
  });
  RUNTIME_HEADER_CACHE_[name] = headers.slice();
  RUNTIME_TABLE_CACHE_[name] = { values: values, headers: headers, objects: objects };
  return RUNTIME_TABLE_CACHE_[name];
}

function refreshTableObjects_(table) {
  var headers = table.headers;
  table.objects = table.values.slice(1).filter(function (row) { return row.some(function (cell) { return cell !== "" && cell !== null; }); }).map(function (row) {
    return objectFromValues_(headers, row);
  });
  return table;
}

function invalidateLookupCache_(sheetName) { delete RUNTIME_ROW_LOOKUP_CACHE_[sheetName]; }

function invalidateTable_(sheetName) {
  delete RUNTIME_TABLE_CACHE_[sheetName];
  invalidateLookupCache_(sheetName);
}

function rowsToObjects_(sheet) {
  var table = tableData_(sheet);
  if (table.values.length < 2) return [];
  return table.objects.map(stripTransientRecordFields_);
}

function serializable_(value) {
  if (Object.prototype.toString.call(value) === "[object Date]") return value.toISOString();
  return value;
}

function updateTableCacheAfterWrite_(sheetName, rowIndex, headers, values) {
  var table = RUNTIME_TABLE_CACHE_[sheetName];
  if (!table) return;
  table.headers = headers.slice();
  while (table.values.length < rowIndex - 1) table.values.push(headers.map(function () { return ""; }));
  if (table.values.length >= rowIndex) table.values[rowIndex - 1] = values.slice();
  else table.values.push(values.slice());
  refreshTableObjects_(table);
}

function upsertObject_(sheetName, keyField, keyValue, record) {
  var sheet = sheet_(sheetName);
  var headers = sheetHeaders_(sheet);
  var schema = SHEET_SCHEMAS[sheetName] || null;
  var newHeaders = Object.keys(record).filter(function (key) {
    if (SEEMAX_TRANSIENT_RECORD_FIELDS_[key]) return false;
    if (headers.indexOf(key) >= 0) return false;
    /* Per le tabelle ufficiali sono ammesse soltanto colonne dichiarate. Le
       migrazioni aggiungono prima la colonna allo schema tramite ensureSheet_. */
    return !schema || schema.indexOf(key) >= 0;
  });
  if (newHeaders.length) {
    var startColumn = headers.length + 1;
    headers = headers.concat(newHeaders);
    var headerStarted = new Date().getTime();
    sheet.getRange(1, startColumn, 1, newHeaders.length).setValues([newHeaders]).setBackground("#0A3570").setFontColor("#FFFFFF").setFontWeight("bold");
    performanceEvent_("write", sheetName + ".headers", new Date().getTime() - headerStarted, { rows: 1, columns: newHeaders.length });
    RUNTIME_HEADER_CACHE_[sheetName] = headers.slice();
    var table = RUNTIME_TABLE_CACHE_[sheetName];
    if (table) table.values.forEach(function (row) { while (row.length < headers.length) row.push(""); });
    invalidateLookupCache_(sheetName);
  }
  var existingRecord = findRowRecord_(sheetName, keyField, keyValue);
  var existingValues = existingRecord ? existingRecord.values : [];
  while (existingValues.length < headers.length) existingValues.push("");
  var values = headers.map(function (header, index) {
    if (SEEMAX_TRANSIENT_RECORD_FIELDS_[header]) return "";
    if (record[header] !== undefined) return record[header];
    return existingValues[index] !== undefined ? existingValues[index] : "";
  });
  var rowIndex = existingRecord ? existingRecord.rowIndex : Math.max(2, sheet.getLastRow() + 1);
  var writeStarted = new Date().getTime();
  sheet.getRange(rowIndex, 1, 1, headers.length).setValues([values]);
  performanceEvent_("write", sheetName + ".row", new Date().getTime() - writeStarted, { rows: 1, columns: headers.length, insert: !existingRecord });
  var result = stripTransientRecordFields_(objectFromValues_(headers, values));
  if (sheetName === "PRODOTTI_LED" && record.giacenza_attuale !== undefined) RUNTIME_INVENTORY_CHANGED_[String(result.id)] = cloneObject_(result);
  updateTableCacheAfterWrite_(sheetName, rowIndex, headers, values);
  invalidateLookupCache_(sheetName);
  var rowRecord = { rowIndex: rowIndex, values: values.slice(), object: result };
  cacheRowRecord_(sheetName, keyField, keyValue, rowRecord);
  cacheRowRecordAliases_(sheetName, headers, rowRecord);
  return cloneObject_(result);
}

function authenticate_(username, key) {
  username = String(username || "").trim();
  key = String(key || "").trim();
  if (!username || !key) throw new Error("Credenziali mancanti.");
  var digest = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, username + "|" + key)).replace(/=+$/g, "");
  var cacheKey = "auth_" + digest;
  var authCacheStarted = new Date().getTime();
  var cached = CacheService.getScriptCache().get(cacheKey);
  performanceEvent_("cache", "authentication", new Date().getTime() - authCacheStarted, { hit: !!cached });
  if (cached) {
    var cachedUser = parseJson_(cached, null);
    if (cachedUser && String(cachedUser.stato || "ATTIVO").toUpperCase() === "ATTIVO") {
      /* La cache non contiene la chiave in chiaro, ma la richiesta corrente
         ha già prodotto lo stesso digest username|chiave. */
      return cachedUser;
    }
  }
  var user = findRowObject_("AGENTI", "username", username);
  if (!user || String(user.chiave_id_agente || "") !== key || String(user.stato || "ATTIVO").toUpperCase() !== "ATTIVO") throw new Error("Nome utente o Chiave ID non corretti.");
  var cacheUser = {}; Object.keys(user).forEach(function (field) { if (field !== "chiave_id_agente") cacheUser[field] = user[field]; });
  CacheService.getScriptCache().put(cacheKey, JSON.stringify(cacheUser), 45);
  return user;
}

function publicUser_(user) {
  return { id: user.id || user.username, username: user.username, displayName: user.nome_visualizzato || user.username, nome_visualizzato: user.nome_visualizzato || user.username, prefisso_pratica: practiceInitials_(user), email: user.email || "", telefono: user.telefono || "", stato: user.stato || "ATTIVO", role: String(user.ruolo || "AGENTE").toUpperCase(), ruolo: String(user.ruolo || "AGENTE").toUpperCase(), ultimo_accesso: user.ultimo_accesso || "", primo_accesso: false, note: user.note || "", nome_profilo: user.nome_profilo || "", descrizione_profilo: user.descrizione_profilo || "", tema_profilo: user.tema_profilo || "gradient", colore_profilo: user.colore_profilo || "#0B5EC4", icona_profilo: user.icona_profilo || "", bacheca_trofei_json: user.bacheca_trofei_json || "[]", trofei_reset_il: user.trofei_reset_il || "", welcome_seen_revision: Number(user.welcome_seen_revision || 0), patch_seen_revision: Number(user.patch_seen_revision || 0), record_version: Number(user.record_version || 0), aggiornatoIl: user.aggiornatoIl || "", aggiornato_da: user.aggiornato_da || "" };
}

function managementUserCredential_(p) {
  var authenticated = authenticate_(p.agent_username, p.agent_key);
  // Il ruolo e la chiave dell'admin sono riletti dal Foglio anche con auth in cache.
  var actor = findRowObject_("AGENTI", "username", authenticated.username);
  if (!actor || String(actor.stato || "ATTIVO").toUpperCase() !== "ATTIVO" ||
      String(actor.chiave_id_agente || "") !== String(p.agent_key || "").trim() || !isAdmin_(actor)) {
    throw new Error("Funzione riservata a un amministratore attivo.");
  }
  var username = String(p.target_username || "").trim();
  if (!username) throw new Error("Seleziona un agente.");
  var target = findRowObject_("AGENTI", "username", username);
  if (!target) throw new Error("Agente non trovato.");
  log_(actor, "VIEW_USER_CREDENTIAL", "users", username, "Consultazione credenziale dalla scheda amministrativa");
  return { ok: true, username: username, credential: String(target.chiave_id_agente || "") };
}

function isAdmin_(user) { return String(user && user.ruolo || "AGENTE").toUpperCase() === "ADMIN"; }

function resolvePracticeAssignee_(actor, requestedUsername, previousPractice) {
  if (previousPractice) {
    var existingUsername = String(previousPractice.agent_username || actor.username || "");
    var existingUser = existingUsername ? findRowObject_("AGENTI", "username", existingUsername) : null;
    return existingUser || {
      username: existingUsername || actor.username,
      nome_visualizzato: previousPractice.agente || userDisplayName_(actor),
      email: "",
      telefono: "",
      ruolo: "AGENTE",
      stato: "ATTIVO"
    };
  }
  if (!isAdmin_(actor)) return actor;
  var username = String(requestedUsername || actor.username || "").trim();
  if (username === String(actor.username || "")) return actor;
  var candidate = findRowObject_("AGENTI", "username", username);
  if (!candidate || String(candidate.stato || "ATTIVO").toUpperCase() !== "ATTIVO" || String(candidate.ruolo || "AGENTE").toUpperCase() !== "AGENTE") {
    throw new Error("L’agente selezionato non esiste oppure non è attivo.");
  }
  return candidate;
}

function userDisplayName_(user) {
  return String(user && (user.nome_visualizzato || user.displayName || user.username) || "Utente");
}

function clientOwner_(client) {
  return String(client && (client.creato_da_username || client.agent_username) || "");
}

function canAccessClient_(client, user) {
  if (isAdmin_(user)) return true;
  return clientOwner_(client) === String(user && user.username || "") || String(client && client.condiviso || "NO").toUpperCase() === "SI";
}

function canEditClient_(client, user) {
  return isAdmin_(user) || clientOwner_(client) === String(user && user.username || "");
}

function assertWritePermission_(entity, user) {
  if (["products", "users", "movements"].indexOf(entity) >= 0 && !isAdmin_(user)) throw new Error("Funzione riservata all'amministratore.");
  if (!ENTITY_SHEETS[entity]) throw new Error("Entità non supportata.");
}

function touchLogin_(username) {
  var user = findRowObject_("AGENTI", "username", username);
  if (user) { user.ultimo_accesso = new Date().toISOString(); upsertObject_("AGENTI", "username", username, user); }
}

function touchLoginBestEffort_(username) {
  try {
    /* ultimo_accesso e una singola cella non critica: una scrittura mirata
       evita che il login aspetti il lock globale o sovrascriva altri campi. */
    var record = findRowRecord_("AGENTI", "username", username);
    if (!record) return false;
    var headers = sheetHeaders_("AGENTI");
    var columnIndex = headers.indexOf("ultimo_accesso");
    if (columnIndex < 0) return false;
    sheet_("AGENTI").getRange(record.rowIndex, columnIndex + 1).setValue(new Date().toISOString());
    invalidateTable_("AGENTI");
    return true;
  } catch (error) {
    return false;
  }
}

function settingsCacheKey_() { return "SEEMAX_SETTINGS_" + SEEMAX_VERSION; }

function invalidateSettingsCache_() {
  try { CacheService.getScriptCache().remove(settingsCacheKey_()); } catch (error) { /* cache opzionale */ }
}

function getSettings_(forceFresh) {
  var cache = CacheService.getScriptCache();
  if (!forceFresh) {
    var cacheStarted = new Date().getTime();
    var cached = cache.get(settingsCacheKey_());
    performanceEvent_("cache", "IMPOSTAZIONI", new Date().getTime() - cacheStarted, { hit: !!cached });
    if (cached) {
      var parsed = parseJson_(cached, null);
      if (parsed && typeof parsed === "object") return parsed;
    }
  }
  var settings = getKeyValueSheet_("IMPOSTAZIONI");
  var ttl = Math.max(0, Number(SEEMAX_PERFORMANCE_OPTIONS_.settingsCacheSeconds || 0));
  if (ttl) {
    try { cache.put(settingsCacheKey_(), JSON.stringify(settings), ttl); } catch (error) { /* cache opzionale */ }
  }
  return settings;
}

function getKeyValueSheet_(sheetName) {
  var rows = rowsToObjects_(sheet_(sheetName));
  var out = {};
  rows.forEach(function (row) { var key = row.chiave; if (key) out[key] = row.valore; });
  return out;
}

function setSetting_(key, value, note) {
  var result = upsertObject_("IMPOSTAZIONI", "chiave", key, { chiave: key, valore: value, note: note || "" });
  invalidateSettingsCache_();
  return result;
}

function upsertSettingsBatch_(values, note) {
  var sheet = sheet_("IMPOSTAZIONI");
  var table = tableData_(sheet);
  var headers = table.headers;
  var keyIndex = headers.indexOf("chiave"), valueIndex = headers.indexOf("valore"), noteIndex = headers.indexOf("note");
  if (keyIndex < 0 || valueIndex < 0) throw new Error("Foglio IMPOSTAZIONI non configurato correttamente.");
  var rowByKey = {};
  for (var rowIndex = 1; rowIndex < table.values.length; rowIndex++) rowByKey[String(table.values[rowIndex][keyIndex] || "")] = rowIndex;
  Object.keys(values || {}).forEach(function (key) {
    var index = rowByKey[key];
    if (index === undefined) {
      var row = headers.map(function () { return ""; });
      row[keyIndex] = key; table.values.push(row); index = table.values.length - 1; rowByKey[key] = index;
    }
    table.values[index][valueIndex] = values[key];
    if (noteIndex >= 0) table.values[index][noteIndex] = note || "";
  });
  if (table.values.length > 1) sheet.getRange(2, 1, table.values.length - 1, headers.length).setValues(table.values.slice(1));
  refreshTableObjects_(table);
  var result = {};
  table.objects.forEach(function (row) { if (row.chiave) result[row.chiave] = row.valore; });
  invalidateSettingsCache_();
  return result;
}

function practiceRequired_(type, field, settings) {
  var key = "req_" + String(type || "").toLowerCase() + "_" + String(field || "").toLowerCase();
  return String((settings || getSettings_())[key] || "NO").toUpperCase() === "SI";
}

function validatePracticeRequiredFields_(practice) {
  var type = String(practice.tipo_pratica || "").toUpperCase();
  var settings = getSettings_();
  var labels = {
    destinatario_ordine: "Destinatario ordine", clientId: "Cliente", valore: "Valore pratica",
    valore_provvigione: "Valore provvigione", numero_rate: "Numero di rate",
    periodicita_pagamento: "Mensilità", indirizzo_installazione_tipo: "Scelta indirizzo di installazione",
    installazione_regione: "Regione di installazione", installazione_provincia: "Provincia di installazione",
    installazione_comune: "Comune di installazione", installazione_cap: "CAP di installazione",
    installazione_localita: "Località di installazione", installazione_indirizzo: "Indirizzo di installazione",
    installazione_civico: "Civico di installazione",
    gestione_ledwall: "Gestione del Ledwall", sim_richiesta: "SIM per traffico rete", predisposizione_elettrica: "Predisposizione elettrica", cloud_username: "Username Cloud", cloud_password: "Password Cloud"
  };
  var fields = Object.keys(labels);
  fields.forEach(function (field) {
    if (!practiceRequired_(type, field, settings)) return;
    if (field === "clientId" && type === "ACQUISTO" && String(practice.destinatario_ordine || "").toUpperCase() === "PER ME") return;
    if (field === "valore_provvigione" && type === "ACQUISTO" && String(practice.destinatario_ordine || "").toUpperCase() === "PER ME") return;
    if (field.indexOf("installazione_") === 0 && field !== "indirizzo_installazione_tipo" && String(practice.indirizzo_installazione_tipo || "").toUpperCase() === "COME INDIRIZZO CLIENTE") return;
    if ((field === "cloud_username" || field === "cloud_password") && String(practice.gestione_ledwall || "").toUpperCase() !== "IN CLOUD") return;
    /* Lo zero e un valore numerico valido (per esempio provvigione pari a
       zero) ed e accettato anche dal modulo HTML con min="0". Il precedente
       uso di `value || ""` lo trasformava erroneamente in campo vuoto e
       impediva il cambio stato di pratiche perfettamente compilate. */
    var value = practice[field];
    if (value === null || value === undefined || String(value).trim() === "") throw new Error("Campo obbligatorio mancante: " + labels[field] + ".");
  });
}

function migrateRevenueTargetV151_() {
  var current = Number(getSettings_().obiettivo_fatturato || 0);
  if (!current || current === 100000) setSetting_("obiettivo_fatturato", 500000, "Obiettivo iniziale Management Suite v1.5.1");
}

function log_(user, action, entity, id, detail) {
  var row = [new Date().toISOString(), user && user.username || "", user && user.ruolo || "", action, entity, id, detail || ""];
  /* Il flag appartiene alla singola esecuzione ed evita di interrogare una
     nuova istanza di LockService, il cui hasLock() non rappresenterebbe in
     modo affidabile il lock acquisito da withMutationLock_. */
  if (RUNTIME_MUTATION_LOCK_HELD_) RUNTIME_DEFERRED_LOGS_.push(row);
  else writeLogRows_([row]);
}

function logRoutineAction_(user, action, entity, id, detail) {
  /* I log di normale salvataggio sono facoltativi: disattivarli elimina una
     seconda scrittura Google Sheets dal percorso percepito dall'utente. Gli
     eventi sensibili (stato, cancellazioni, errori, magazzino) restano loggati. */
  if (SEEMAX_PERFORMANCE_OPTIONS_.routineUpsertLogs) log_(user, action, entity, id, detail);
}

function logRoutineUpsert_(user, entity, id, detail) {
  logRoutineAction_(user, "UPSERT", entity, id, detail);
}

function uid_(prefix) { return prefix + "-" + new Date().getTime().toString(36) + "-" + Math.random().toString(36).substring(2, 8); }
function parseJson_(value, fallback) { try { return JSON.parse(String(value || "")); } catch (error) { return fallback; } }
function sanitizeCallback_(value) { var callback = String(value || ""); return /^[A-Za-z_$][0-9A-Za-z_$\.]*$/.test(callback) ? callback : ""; }

function output_(data, callback) {
  var json = JSON.stringify(data).replace(/</g, "\\u003c");
  return ContentService.createTextOutput(callback ? callback + "(" + json + ");" : json).setMimeType(callback ? ContentService.MimeType.JAVASCRIPT : ContentService.MimeType.JSON);
}

/* ========================= INITIAL DATA ========================= */

function seedSettings_() {
  var defaults = {
    versione_config: SEEMAX_VERSION,
    iva_percentuale: 22,
    acconto_percentuale: 30,
    validita_preventivo_giorni: 15,
    telefono_commerciale: "INSERISCI_TELEFONO",
    numero_preventivo_iniziale: 1,
    numero_preventivo_admin_iniziale: 1,
    numero_preventivo_agenti_iniziale: 1,
    obiettivo_fatturato: 500000,
    beta_sblocca_trofei: "NO",
    req_acquisto_destinatario_ordine: "SI",
    req_acquisto_clientid: "SI",
    req_acquisto_valore: "SI",
    req_acquisto_valore_provvigione: "NO",
    req_acquisto_installazione_regione: "NO",
    req_acquisto_installazione_provincia: "NO",
    req_acquisto_installazione_comune: "SI",
    req_acquisto_installazione_cap: "SI",
    req_acquisto_installazione_localita: "NO",
    req_acquisto_installazione_indirizzo: "SI",
    req_acquisto_installazione_civico: "SI",
    req_acquisto_gestione_ledwall: "SI",
    req_acquisto_sim_richiesta: "NO",
    req_acquisto_predisposizione_elettrica: "NO",
    req_acquisto_cloud_username: "NO",
    req_acquisto_cloud_password: "NO",
    req_acquisto_note: "NO",
    req_noleggio_clientid: "SI",
    req_noleggio_valore: "SI",
    req_noleggio_valore_provvigione: "SI",
    req_noleggio_numero_rate: "SI",
    req_noleggio_periodicita_pagamento: "SI",
    req_noleggio_indirizzo_installazione_tipo: "SI",
    req_noleggio_installazione_regione: "NO",
    req_noleggio_installazione_provincia: "NO",
    req_noleggio_installazione_comune: "SI",
    req_noleggio_installazione_cap: "SI",
    req_noleggio_installazione_localita: "NO",
    req_noleggio_installazione_indirizzo: "SI",
    req_noleggio_installazione_civico: "SI",
    req_noleggio_gestione_ledwall: "SI",
    req_noleggio_sim_richiesta: "NO",
    req_noleggio_predisposizione_elettrica: "NO",
    req_noleggio_cloud_username: "NO",
    req_noleggio_cloud_password: "NO",
    req_noleggio_documento_identita: "SI",
    req_noleggio_tessera_sanitaria: "SI",
    req_noleggio_visura: "SI",
    req_noleggio_altra_documentazione: "NO",
    req_leasing_clientid: "SI",
    req_leasing_valore: "SI",
    req_leasing_valore_provvigione: "SI",
    req_leasing_numero_rate: "SI",
    req_leasing_periodicita_pagamento: "SI",
    req_leasing_indirizzo_installazione_tipo: "SI",
    req_leasing_installazione_regione: "NO",
    req_leasing_installazione_provincia: "NO",
    req_leasing_installazione_comune: "SI",
    req_leasing_installazione_cap: "SI",
    req_leasing_installazione_localita: "NO",
    req_leasing_installazione_indirizzo: "SI",
    req_leasing_installazione_civico: "SI",
    req_leasing_gestione_ledwall: "SI",
    req_leasing_sim_richiesta: "NO",
    req_leasing_predisposizione_elettrica: "NO",
    req_leasing_cloud_username: "NO",
    req_leasing_cloud_password: "NO",
    req_leasing_documento_identita: "SI",
    req_leasing_tessera_sanitaria: "SI",
    req_leasing_preventivo_seemax: "SI",
    req_leasing_preventivo_ifis: "SI",
    req_leasing_visura: "SI",
    req_leasing_altra_documentazione: "NO"
  };
  var current = getSettings_(true);
  Object.keys(defaults).forEach(function (key) { if (current[key] === undefined || current[key] === "") setSetting_(key, defaults[key], "Valore iniziale Seemax Management Suite"); });
}


function firstDefinedValueV2144_(source, keys, fallback) {
  var object = source && typeof source === "object" ? source : {};
  for (var i = 0; i < keys.length; i++) {
    if (Object.prototype.hasOwnProperty.call(object, keys[i])) return object[keys[i]];
  }
  return fallback;
}

function deleteSettingKeysV2144_(keys) {
  var remove = {};
  (keys || []).forEach(function (key) { remove[String(key)] = true; });
  var settingsSheet = sheet_("IMPOSTAZIONI");
  var lastRow = settingsSheet.getLastRow();
  var lastColumn = Math.max(3, settingsSheet.getLastColumn());
  if (lastRow < 2) return [];
  var range = settingsSheet.getRange(2, 1, lastRow - 1, lastColumn);
  var values = range.getValues();
  var kept = [];
  var removed = [];
  values.forEach(function (row) {
    var key = String(row[0] || "");
    if (remove[key]) removed.push(key);
    else if (row.some(function (value) { return value !== "" && value !== null; })) kept.push(row);
  });
  if (!removed.length) return [];
  range.clearContent();
  if (kept.length) settingsSheet.getRange(2, 1, kept.length, lastColumn).setValues(kept);
  invalidateTable_("IMPOSTAZIONI");
  invalidateSettingsCache_();
  return removed;
}

function prepareCommunicationsV2144_() {
  var settings = getSettings_(true);
  var defaults = defaultBetaWelcomeContent_();
  var welcomeRevision = Math.max(1, Number(firstDefinedValueV2144_(settings, ["welcome_message_revision"], 1)));
  var welcomePublicationKey = String(firstDefinedValueV2144_(settings, ["welcome_message_publication_key", "welcome_publication_key"], publicationKeyFromRevisionV2144_("welcome", welcomeRevision, SEEMAX_VERSION)) || "");
  var welcomeValues = {
    welcome_message_enabled: normalizeYesNo_(firstDefinedValueV2144_(settings, ["welcome_message_enabled", "welcome_enabled"], "SI"), "SI"),
    welcome_message_frequency: normalizeMessageDisplayMode_(firstDefinedValueV2144_(settings, ["welcome_message_frequency", "welcome_display_mode"], "ONCE")),
    welcome_message_publication_key: welcomePublicationKey || publicationKeyFromRevisionV2144_("welcome", welcomeRevision, SEEMAX_VERSION),
    welcome_message_revision: welcomeRevision,
    welcome_message_published_at: String(firstDefinedValueV2144_(settings, ["welcome_message_published_at", "welcome_published_at"], "") || ""),
    welcome_message_published_by: String(firstDefinedValueV2144_(settings, ["welcome_message_published_by", "welcome_published_by"], "") || ""),
    welcome_message_modal_title: String(firstDefinedValueV2144_(settings, ["welcome_message_modal_title"], defaults.modal_title)),
    welcome_message_modal_subtitle: String(firstDefinedValueV2144_(settings, ["welcome_message_modal_subtitle"], defaults.modal_subtitle)),
    welcome_message_badge: String(firstDefinedValueV2144_(settings, ["welcome_message_badge"], defaults.badge)),
    /* Le vecchie chiavi welcome_title/welcome_message appartenevano al
       secondo popup introdotto per errore. Vengono usate solo come ripiego
       quando il messaggio Beta originario non possiede ancora i propri dati. */
    welcome_message_title: String(firstDefinedValueV2144_(settings, ["welcome_message_title", "welcome_title"], defaults.title)),
    welcome_message_body: String(firstDefinedValueV2144_(settings, ["welcome_message_body", "welcome_message"], defaults.message)),
    welcome_message_feature_1_title: String(firstDefinedValueV2144_(settings, ["welcome_message_feature_1_title"], defaults.feature_one_title)),
    welcome_message_feature_1_body: String(firstDefinedValueV2144_(settings, ["welcome_message_feature_1_body"], defaults.feature_one_message)),
    welcome_message_feature_2_title: String(firstDefinedValueV2144_(settings, ["welcome_message_feature_2_title"], defaults.feature_two_title)),
    welcome_message_feature_2_body: String(firstDefinedValueV2144_(settings, ["welcome_message_feature_2_body"], defaults.feature_two_message)),
    welcome_message_warning_title: String(firstDefinedValueV2144_(settings, ["welcome_message_warning_title"], defaults.warning_title)),
    welcome_message_warning_body: String(firstDefinedValueV2144_(settings, ["welcome_message_warning_body"], defaults.warning_message)),
    welcome_message_feedback_body: String(firstDefinedValueV2144_(settings, ["welcome_message_feedback_body"], defaults.feedback_message)),
    welcome_message_button: String(firstDefinedValueV2144_(settings, ["welcome_message_button", "welcome_primary_button"], defaults.primary_button)),
    admin_content_revision: Math.max(0, Number(settings.admin_content_revision || 0))
  };
  upsertSettingsBatch_(welcomeValues, "Comunicazioni canoniche v2.14.4");

  /* PATCH_NOTES e PATCH_ITEMS diventano le sole sorgenti delle patch notes.
     Le vecchie chiavi IMPOSTAZIONI vengono lette solo in questa migrazione. */
  var notes = getKeyValueSheet_("PATCH_NOTES");
  var patchRevision = Math.max(1, Number(firstDefinedValueV2144_(notes, ["publication_revision"], firstDefinedValueV2144_(settings, ["patch_notes_revision"], 1))));
  var patchVersion = String(firstDefinedValueV2144_(notes, ["version"], SEEMAX_VERSION));
  var patchValues = {
    enabled: normalizeYesNo_(firstDefinedValueV2144_(notes, ["enabled"], firstDefinedValueV2144_(settings, ["patch_notes_enabled"], "NO")), "NO"),
    display_mode: normalizeMessageDisplayMode_(firstDefinedValueV2144_(notes, ["display_mode"], firstDefinedValueV2144_(settings, ["patch_notes_frequency"], "ONCE"))),
    publication_key: String(firstDefinedValueV2144_(notes, ["publication_key"], publicationKeyFromRevisionV2144_("patch", patchRevision, patchVersion))),
    publication_revision: patchRevision,
    published_at: String(firstDefinedValueV2144_(notes, ["published_at"], "") || ""),
    published_by: String(firstDefinedValueV2144_(notes, ["published_by"], "") || ""),
    version: patchVersion,
    label: String(firstDefinedValueV2144_(notes, ["label"], firstDefinedValueV2144_(settings, ["patch_notes_label"], "SEEMAX MANAGEMENT SUITE"))),
    title: String(firstDefinedValueV2144_(notes, ["title"], firstDefinedValueV2144_(settings, ["patch_notes_title"], "Aggiornamento"))),
    intro: String(firstDefinedValueV2144_(notes, ["intro"], firstDefinedValueV2144_(settings, ["patch_notes_intro"], ""))),
    footer: String(firstDefinedValueV2144_(notes, ["footer"], firstDefinedValueV2144_(settings, ["patch_notes_footer"], "")))
  };
  var currentItems = rowsToObjects_(sheet_("PATCH_ITEMS")).map(function (item) {
    return {
      emoji: String(item.emoji || "✨").trim().slice(0, 16),
      title: String(item.title || "").trim().slice(0, 180),
      text: String(item.text || "").trim().slice(0, 900),
      attivo: normalizeYesNo_(item.attivo, "SI")
    };
  }).filter(function (item) { return item.title || item.text; }).slice(0, 12);
  if (!currentItems.length) currentItems = parseLegacyPatchItemsForMigrationV2144_(settings.patch_notes_items);
  writePatchContentBatch_(patchValues, currentItems);

  var obsoleteKeys = [
    "beta_test_attiva",
    "welcome_enabled", "welcome_display_mode", "welcome_publication_key", "welcome_published_at", "welcome_published_by",
    "welcome_kicker", "welcome_title", "welcome_message", "welcome_primary_button",
    "patch_notes_enabled", "patch_notes_frequency", "patch_notes_revision", "patch_notes_label", "patch_notes_title",
    "patch_notes_intro", "patch_notes_items", "patch_notes_footer", "versione_patch_notes"
  ];
  var removed = deleteSettingKeysV2144_(obsoleteKeys);
  resetRequestDataCaches_();
  return { removed_settings: removed, welcome_revision: welcomeRevision, patch_revision: patchRevision };
}

function auditCommunicationsV2144() {
  var settings = getSettings_(true);
  var obsolete = [
    "beta_test_attiva", "welcome_enabled", "welcome_display_mode", "welcome_publication_key", "welcome_published_at", "welcome_published_by",
    "welcome_kicker", "welcome_title", "welcome_message", "welcome_primary_button",
    "patch_notes_enabled", "patch_notes_frequency", "patch_notes_revision", "patch_notes_label", "patch_notes_title", "patch_notes_intro", "patch_notes_items", "patch_notes_footer", "versione_patch_notes"
  ].filter(function (key) { return Object.prototype.hasOwnProperty.call(settings, key); });
  return {
    version: SEEMAX_VERSION,
    welcome: adminContent_(settings).welcome,
    patch_notes: patchNotesContent_(true),
    obsolete_settings_still_present: obsolete
  };
}



/* Utility amministrativa: mostra le righe prodotto effettivamente restituite
   al Catalogo e la sorgente della quantità. È utile per un collaudo rapido
   dopo il deployment senza modificare il database. */
function auditInventorySourceV2130() {
  return inventoryProductsForRead_().map(function (product) {
    return {
      id: product.id,
      sku: product.sku || "",
      nome: product.nome || "",
      cabinet: String(product.cabX || "") + "x" + String(product.cabY || ""),
      giacenza_attuale: Number(product.giacenza_attuale || 0),
      sorgente: "PRODOTTI_LED.giacenza_attuale"
    };
  });
}

/* Collaudo automatico della sola regola di merge: non accede al Foglio e
   non modifica dati. Conferma che una vecchia riga P2.5 con giacenza 60 abbia
   priorita su una riga seed canonica ancora ferma a zero. */
function selfTestInventoryMergeV2130() {
  var canonical = { id: "p25-6464", giacenza_attuale: 0, record_version: 0 };
  var operational = { id: "prod-ledwall-display-p2-5-64-64", giacenza_attuale: 60, record_version: 0 };
  var canonicalPriority = inventoryFieldPriority_(canonical, canonical.id, "p25-6464", "giacenza_attuale", canonical.giacenza_attuale);
  var operationalPriority = inventoryFieldPriority_(operational, operational.id, "p25-6464", "giacenza_attuale", operational.giacenza_attuale);
  if (operationalPriority <= canonicalPriority) throw new Error("Test merge giacenza non superato.");
  return {
    ok: true,
    product_id: "p25-6464",
    canonical_seed_stock: 0,
    operational_stock: 60,
    merged_stock: 60,
    message: "Test merge giacenza superato: P2.5 operativo 60 prevale sul seed 0."
  };
}

function productDefaultsV2180_() {
  var crossCommon = {
    categoria: "Croce farmacia Outdoor", catalogo_tab: "ALTRI_LED", tipo_calcolo: "UNITA", unita_magazzino: "PEZZI",
    giacenza_iniziale: 0, giacenza_attuale: 0, stato_giacenza: "DA CONFIGURARE", promo_attiva: "NO", attivo: "SI",
    immagine_url: "assets/catalog/croce-farmacia.jpg", tech_utilizzo: "Outdoor", tech_scala_grigi: "16348",
    tech_temperatura: "da -20° a +60°", tech_ip: "IP65", tech_consumo_medio: "350 W/m²", tech_consumo_massimo: "700 W/m²",
    tech_vita_media: "> 100.000 ore", tech_certificazione: "CCC/CE/ROHS", tech_visibilita: "5,00 m / 10 m", tech_luminosita: "> 4500 cd/m²"
  };
  function cross(overrides) {
    var row = {};
    Object.keys(crossCommon).forEach(function (key) { row[key] = crossCommon[key]; });
    Object.keys(overrides).forEach(function (key) { row[key] = overrides[key]; });
    row.descrizione = "Croce farmacia " + row.tech_pixel_pitch + " · formato " + row.formato_label + " · utilizzo outdoor.";
    row.infoAgenti = "Croce farmacia " + row.tech_pixel_pitch + " | Misura croce: " + row.tech_misura + " | Outdoor IP65 | Luminosità superiore a 4500 cd/m²";
    row.infoAdmin = "Nuovo prodotto v2.18.0 | Prezzo di listino agente: " + row.prezzoAgente + " euro | Giacenza iniziale: 0";
    return row;
  }
  var modularCommon = {
    categoria: "LED speciale Indoor / Outdoor", catalogo_tab: "ALTRI_LED", tipo_calcolo: "MODULARE_ESATTO", unita_magazzino: "CABINET",
    giacenza_iniziale: 0, giacenza_attuale: 0, stato_giacenza: "DA CONFIGURARE", promo_attiva: "NO", attivo: "SI",
    tech_pixel_pitch: "3.91", tech_utilizzo: "Indoor / Outdoor", tech_densita_pixel: "65.536 pixel/m²", tech_led_standard: "SMD1415",
    tech_scala_grigi: "16348", tech_temperatura: "da -20° a +60°", tech_consumo_medio: "280 W/m²", tech_consumo_massimo: "800 W/m²",
    tech_vita_media: "> 100.000 ore", tech_certificazione: "CCC/CE/ROHS", tech_visibilita: "3,00 m", tech_luminosita: "> 4500 cd/m²", tech_refresh: "1920 - 3840 Hz"
  };
  function modular(overrides) {
    var row = {};
    Object.keys(modularCommon).forEach(function (key) { row[key] = modularCommon[key]; });
    Object.keys(overrides).forEach(function (key) { row[key] = overrides[key]; });
    row.infoAdmin = "Nuovo prodotto v2.18.0 | Prezzo per cabinet: " + row.prezzoAgente + " euro | Giacenza iniziale: 0";
    return row;
  }
  return [
    cross({ id: "cross-p5-6464", sku: "SMX-CROSS-P5-6464", nome: "Croce Farmacia P5 64×64", cabX: 64, cabY: 64, formato_label: "64×64 cm", prezzoAgente: 999, prezzoCliente: 1099, tech_pixel_pitch: "5", tech_densita_pixel: "16.384 pixel/m²", tech_misura: "0,64×0,64 m" }),
    cross({ id: "cross-p10-9696", sku: "SMX-CROSS-P10-9696", nome: "Croce Farmacia P10 96×96", cabX: 96, cabY: 96, formato_label: "96×96 cm", prezzoAgente: 1099, prezzoCliente: 1299, tech_pixel_pitch: "10", tech_densita_pixel: "9.216 pixel/m²", tech_misura: "0,96×0,96 m" }),
    cross({ id: "cross-p10-128128", sku: "SMX-CROSS-P10-128128", nome: "Croce Farmacia P10 128×128", cabX: 128, cabY: 128, formato_label: "128×128 cm", prezzoAgente: 1449, prezzoCliente: 1799, tech_pixel_pitch: "10", tech_densita_pixel: "16.384 pixel/m²", tech_misura: "1,28×1,28 m" }),
    modular({
      id: "floor-led-50100", sku: "SMX-FLOOR-P391-50100", nome: "Floor Led P3.91", cabX: 50, cabY: 100, formato_label: "50×100 cm", prezzoAgente: 1800, prezzoCliente: 2000,
      immagine_url: "assets/catalog/floor-led.jpg", tech_misura: "0,50×1,00 m",
      descrizione: "Pavimento LED modulare Indoor / Outdoor con cabinet 0,50×1,00 m.",
      infoAgenti: "Floor Led P3.91 | Cabinet 0,50×1,00 m | Incrementi esatti di 0,50×1,00 m | Indoor / Outdoor | Luminosità superiore a 4500 cd/m²"
    }),
    modular({
      id: "transparent-led-100100", sku: "SMX-TRANSPARENT-P391-100100", nome: "Transparent Led P3.91", cabX: 100, cabY: 100, formato_label: "100×100 cm", prezzoAgente: 1200, prezzoCliente: 1500,
      immagine_url: "assets/catalog/transparent-led.png", tech_misura: "1,00×1,00 m",
      descrizione: "Transparent LED modulare Indoor / Outdoor con cabinet 1,00×1,00 m.",
      infoAgenti: "Transparent Led P3.91 | Cabinet 1,00×1,00 m | Dimensioni configurabili esclusivamente a multipli di 1 m | Indoor / Outdoor | Luminosità superiore a 4500 cd/m²"
    }),
    {
      id: "lcd-totem-smx-430-cp", sku: "SMX-430-CP", nome: "Totem LCD Indoor", categoria: "Schermo LCD Indoor", catalogo_tab: "LCD", tipo_calcolo: "UNITA", unita_magazzino: "PEZZI", formato_label: "SMX 430-CP",
      cabX: 100, cabY: 100, prezzoAgente: 2000, prezzoCliente: 2200, giacenza_iniziale: 0, giacenza_attuale: 0, stato_giacenza: "DA CONFIGURARE", promo_attiva: "NO", attivo: "SI",
      installazione_opzioni_json: '[{"value":"floor","label":"POSIZIONATO A TERRA","cost":0}]', installazione_predefinita: "floor",
      immagine_url: "assets/catalog/totem-lcd-indoor.png", descrizione: "Totem LCD touch Indoor SMX 430-CP con sistema operativo Android 10.",
      infoAgenti: "SMX 430-CP è la soluzione INDOOR pensata per chi ricerca un dispositivo di rapida risposta e tecnologicamente avanzato. | Capacitive Touch tattile e altamente responsivo, con esperienza paragonabile ai dispositivi cellulari. | Retroilluminazione LED per migliore uniformità e colori più vividi. | Dissipazione del calore ottimizzata e lunga durata in funzionamento continuo. | Design con bordi sottili, elegante e robusto. | Vetro temperato rinforzato da 4 mm con serigrafia. | Pannello con durata fino a 30.000 ore. | Supporto Android e Windows, con opzioni a scelta. | Connettività: ingresso AC, modulo Wi-Fi integrato, antenna Wi-Fi e altre opzioni. | Semplice da controllare, gestire e personalizzare. | Sistema operativo Android 10.",
      infoAdmin: "Nuovo prodotto v2.18.0 | Prezzo di listino agente: 2000 euro | Giacenza iniziale: 0"
    }
  ];
}

function productDefaultsV2200_() {
  var floorOptions = '[{"value":"floor","label":"POSIZIONATO A TERRA","cost":0}]';
  var wallOptions = '[{"value":"supply","label":"SOLO FORNITURA","cost":0},{"value":"wall_lcd","label":"A PARETE","cost":350}]';
  var common = {
    categoria: "Schermo LCD Indoor", catalogo_tab: "LCD", tipo_calcolo: "UNITA", unita_magazzino: "PEZZI",
    giacenza_iniziale: 0, giacenza_attuale: 0, stato_giacenza: "DA CONFIGURARE", promo_attiva: "NO", attivo: "SI", icon: "📺"
  };
  function lcd(overrides) {
    var row = {};
    Object.keys(common).forEach(function (key) { row[key] = common[key]; });
    Object.keys(overrides).forEach(function (key) { row[key] = overrides[key]; });
    return row;
  }
  return [
    lcd({
      id: "lcd-window-shop-high-brightness", sku: "SMX-LCD-WINDOW-SHOP", nome: "Window Shop LCD", formato_label: "65×176 cm", cabX: 65, cabY: 176,
      prezzoCina: 1000, prezzoAgente: 1500, prezzoCliente: 1800,
      installazione_opzioni_json: floorOptions, installazione_predefinita: "floor",
      immagine_url: "assets/catalog/window-shop-lcd.webp",
      descrizione: "LCD Full HD ad alta luminosità progettato per vetrine e spazi retail.",
      tech_utilizzo: "Indoor · vetrine e retail", tech_luminosita: "2000 cd/m²", tech_misura: "65 × 176 × 7 cm · area schermo 112 cm · base 44 cm",
      infoAgenti: "Qualità Full HD | Sistema operativo Android | Luminosità 2000 candele | Larghezza totale 65 cm | Altezza totale 176 cm | Area schermo 112 cm | Base 44 cm | Spessore 7 cm | Ideale per vetrine, negozi, showroom e brand",
      infoAdmin: "Nuovo prodotto v2.20.0 | Costo Cina: 1000 euro | Prezzo agente: 1500 euro + IVA | Prezzo cliente: 1800 euro + IVA | Giacenza iniziale: 0"
    }),
    lcd({
      id: "lcd-rotating-display-32", sku: "SMX-LCD-ROTATING-32", nome: "LCD Rotating Display", formato_label: "32 pollici", cabX: 0, cabY: 0,
      prezzoAgente: 1300, prezzoCliente: 1500,
      installazione_opzioni_json: floorOptions, installazione_predefinita: "floor",
      immagine_url: "assets/catalog/lcd-rotating-display.webp",
      descrizione: "Display LCD touch Full HD da 32 pollici con orientamento verticale/orizzontale, base mobile e batteria integrata.",
      tech_utilizzo: "Indoor", tech_misura: "Display touch 32 pollici · orientamento verticale/orizzontale",
      infoAgenti: "Display touch Full HD da 32 pollici | Schermo ruotabile in verticale e orizzontale | Sistema operativo Android 13 | 8 GB RAM | 128 GB di memoria | Batteria integrata per utilizzo senza collegamento continuo alla rete | Base circolare con ruote per uno spostamento semplice | Esperienza touch fluida e immediata",
      infoAdmin: "Nuovo prodotto v2.20.0 | Prezzo agente: 1300 euro + IVA | Prezzo cliente: 1500 euro + IVA | Costo Cina non comunicato | Giacenza iniziale: 0"
    }),
    lcd({
      id: "lcd-wall-board", sku: "SMX-LCD-WALL-BOARD", nome: "LCD Wall Board", formato_label: "Display interattivo touch", cabX: 0, cabY: 0,
      prezzoAgente: 1800, prezzoCliente: 2300,
      installazione_opzioni_json: wallOptions, installazione_predefinita: "supply",
      immagine_url: "assets/catalog/lcd-wall-board.webp",
      descrizione: "Display interattivo a parete per scuole, sale riunioni e ambienti informativi, con doppio sistema Android e Windows.",
      tech_utilizzo: "Indoor · scuole, sale riunioni e ambienti informativi", tech_misura: "Formato non comunicato",
      infoAgenti: "Display interattivo touch a parete | Passaggio tra Android 13 e Windows 10 Pro 64 bit 22H2 | Processore Intel Core i7-8550U fino a circa 2,0 GHz | 16 GB RAM | Grafica Intel UHD Graphics 620 | DirectX 12 | Supporto touch fino a 20 punti | Connessioni frontali USB Touch, HDMI, tre USB e USB-C | Adatto a didattica, riunioni, presentazioni e comunicazione informativa",
      infoAdmin: "Nuovo prodotto v2.20.0 | Prezzo agente: 1800 euro + IVA | Prezzo cliente: 2300 euro + IVA | Costo Cina non comunicato | Giacenza iniziale: 0"
    })
  ];
}

function seedProducts_() {
  var sheet = sheet_("PRODOTTI_LED");
  if (rowsToObjects_(sheet).length) return;
  var products = [
    { id: "p19-50100", sku: "SMX-P19-50100", nome: "P1.9", categoria: "Ledwall Indoor", cabX: 50, cabY: 100, prezzoAgente: 850, prezzoCliente: 950, prezzoCina: 560, attivo: "SI", immagine_url: "assets/catalog/p19.png" },
    { id: "p25-6464", sku: "SMX-P25-6464", nome: "P2.5", categoria: "Ledwall Indoor/Outdoor", cabX: 64, cabY: 64, prezzoAgente: 700, prezzoCliente: 890, prezzoCina: 450, attivo: "SI", immagine_url: "assets/catalog/p25.png" },
    { id: "p3-5757", sku: "SMX-P3-5757", nome: "P3", categoria: "Ledwall Indoor/Outdoor", cabX: 57, cabY: 57, prezzoAgente: 410, prezzoCliente: 550, prezzoCina: 250, attivo: "SI", immagine_url: "assets/catalog/p3.jpg" },
    { id: "p391-50100", sku: "SMX-P391-50100", nome: "P3.91", categoria: "Ledwall Indoor/Outdoor", cabX: 50, cabY: 100, prezzoAgente: 550, prezzoCliente: 650, prezzoCina: 280, attivo: "SI", immagine_url: "assets/catalog/p391-50100.png" },
    { id: "p391-5050", sku: "SMX-P391-5050", nome: "P3.91 - 0.50x0.50", categoria: "Ledwall Indoor/Outdoor", cabX: 50, cabY: 50, prezzoAgente: 295, prezzoCliente: 335, prezzoCina: 150, attivo: "SI", immagine_url: "assets/catalog/p391-5050.jpg" },
    { id: "p4-9696", sku: "SMX-P4-9696", nome: "P4", categoria: "Ledwall Outdoor", cabX: 96, cabY: 96, prezzoAgente: 860, prezzoCliente: 1080, prezzoCina: 580, attivo: "SI", immagine_url: "assets/catalog/p4-9696.jpg" }
  ];
  products.concat(productDefaultsV2180_(), productDefaultsV2200_()).forEach(function (product) { upsertObject_("PRODOTTI_LED", "id", product.id, product); });
}

function initializeInventoryV11_() {
  var defaults = [
    { id: "p19-50100", sku: "SMX-P19-50100", nome: "P1.9", cabX: 50, cabY: 100, prezzoAgente: 850, prezzoCliente: 950, prezzoCina: 560, giacenza_iniziale: 0, giacenza_attuale: 0, stato_giacenza: "SOLO SU ORDINAZIONE", promo_attiva: "NO", immagine_url: "assets/catalog/p19.png", descrizione: "Ledwall indoor ad alta definizione.", infoAgenti: "Ledwall Display P1.9 | Misura Cabinet: 0.50x1.00 | Qualità elevata da medie e lunghe distanze; ottimo a distanze ravvicinate | Utilizzabile solo per installazioni indoor", infoAdmin: "Ledwall Display P1.9 | 0.50x1.00 | Indoor | Costo Cina: 560 euro (incluso 30% spedizione)" },
    { id: "p25-6464", sku: "SMX-P25-6464", nome: "P2.5", cabX: 64, cabY: 64, giacenza_iniziale: 0, giacenza_attuale: 0, stato_giacenza: "IN ARRIVO", promo_attiva: "NO", immagine_url: "assets/catalog/p25.png", descrizione: "Ledwall indoor/outdoor, formato 0.64x0.64.", infoAgenti: "Ledwall Display P2.5 | Misura Cabinet: 0.64x0.64 | Qualità eccellente da medie e lunghe distanze; buono a distanze ravvicinate | Utilizzabile indoor e outdoor | Adatto per vetrina o installazioni totem", infoAdmin: "Ledwall Display P2.5 | 0.64x0.64 | Indoor/Outdoor | Costo Cina: 450 euro (incluso 30% spedizione)" },
    { id: "p3-5757", sku: "SMX-P3-5757", nome: "P3", cabX: 57, cabY: 57, giacenza_iniziale: 60, giacenza_attuale: 60, stato_giacenza: "DISPONIBILE", promo_attiva: "SI", immagine_url: "assets/catalog/p3.jpg", descrizione: "Ledwall indoor/outdoor, formato 0.57x0.57.", infoAgenti: "Ledwall Display P3 | Misura Cabinet: 0.57x0.57 | Qualità eccellente da medie e lunghe distanze | Utilizzabile indoor e outdoor | Adatto per installazioni a parete e a bandiera", infoAdmin: "Ledwall Display P3 | 0.57x0.57 | Indoor/Outdoor | Costo Cina: 250 euro" },
    { id: "p391-50100", sku: "SMX-P391-50100", nome: "P3.91", cabX: 50, cabY: 100, giacenza_iniziale: 56, giacenza_attuale: 56, stato_giacenza: "DISPONIBILE", promo_attiva: "NO", immagine_url: "assets/catalog/p391-50100.png", descrizione: "Ledwall indoor/outdoor, cabinet rettangolare.", infoAgenti: "Ledwall Display P3.91 | Misura Cabinet: 0.50x1.00 | Qualità ottima da medie e lunghe distanze | Utilizzabile indoor e outdoor | Adatto per installazioni a parete e a bandiera", infoAdmin: "Ledwall Display P3.91 | 0.50x1.00 | Indoor/Outdoor | Costo Cina: 280 euro" },
    { id: "p391-5050", sku: "SMX-P391-5050", nome: "P3.91 - 0.50x0.50", cabX: 50, cabY: 50, prezzoAgente: 295, prezzoCliente: 335, prezzoCina: 150, giacenza_iniziale: 64, giacenza_attuale: 64, stato_giacenza: "DISPONIBILE", promo_attiva: "NO", immagine_url: "assets/catalog/p391-5050.jpg", descrizione: "Ledwall indoor/outdoor, cabinet quadrato.", infoAgenti: "Ledwall Display P3.91 | Misura Cabinet: 0.50x0.50 | Qualità ottima da medie e lunghe distanze | Utilizzabile indoor e outdoor | Adatto per installazioni a parete e a bandiera", infoAdmin: "Ledwall Display P3.91 | 0.50x0.50 | Indoor/Outdoor | Costo Cina: 150 euro" },
    { id: "p4-9696", sku: "SMX-P4-9696", nome: "P4", cabX: 96, cabY: 96, giacenza_iniziale: 8, giacenza_attuale: 8, stato_giacenza: "DISPONIBILE", promo_attiva: "NO", immagine_url: "assets/catalog/p4-9696.jpg", descrizione: "Ledwall outdoor, formato 0.96x0.96.", infoAgenti: "Ledwall Display P4 | Misura Cabinet: 0.96x0.96 | Qualità buona da medie e lunghe distanze | Utilizzabile prevalentemente outdoor | Adatto per installazioni a parete e a bandiera", infoAdmin: "Ledwall Display P4 | 0.96x0.96 | Outdoor | Costo Cina: 580 euro" },
    { id: "p4-6464", sku: "SMX-P4-6464", nome: "P4 - 0.64x0.64", cabX: 64, cabY: 64, giacenza_iniziale: 4, giacenza_attuale: 4, stato_giacenza: "DISPONIBILE", promo_attiva: "SI", attivo: "SI", categoria: "Ledwall Outdoor", descrizione: "Prodotto catalogo: prezzo promozionale da completare.", immagine_url: "assets/catalog/p4-9696.jpg" }
  ].map(function (entry) {
    entry.catalogo_tab = entry.catalogo_tab || "LEDWALL";
    entry.tipo_calcolo = entry.tipo_calcolo || "MODULARE";
    entry.unita_magazzino = entry.unita_magazzino || "CABINET";
    entry.formato_label = entry.formato_label || String(entry.cabX) + "×" + String(entry.cabY) + " cm";
    return entry;
  }).concat(productDefaultsV2180_(), productDefaultsV2200_());
  defaults.forEach(function (entry) { consolidateProductRows_(entry); });
}

function consolidateProductRows_(entry) {
  var productSheet = sheet_("PRODOTTI_LED");
  invalidateTable_("PRODOTTI_LED");
  var values = productSheet.getDataRange().getValues();
  var headers = values[0].map(String);
  var matches = [];
  for (var i = 1; i < values.length; i++) {
    var row = {};
    headers.forEach(function (header, index) { row[header] = values[i][index]; });
    if (canonicalProductId_(row.id || row.nome, row.cabX, row.cabY) === entry.id) matches.push({ sheetRow: i + 1, row: row });
  }
  var merged = {};
  var fieldPriorities = {};
  Object.keys(entry).forEach(function (key) { merged[key] = entry[key]; });
  matches.forEach(function (match) {
    var originalId = String(match.row.id || "").trim();
    Object.keys(match.row).forEach(function (key) {
      var value = match.row[key];
      if (value === "" || value === null || value === undefined || key === "id") return;
      var priority = inventoryFieldPriority_(match.row, originalId, entry.id, key, value);
      if (fieldPriorities[key] === undefined || priority >= fieldPriorities[key]) {
        merged[key] = value;
        fieldPriorities[key] = priority;
      }
    });
  });
  merged.id = entry.id;
  merged.sku = entry.sku;
  merged.nome = entry.nome;
  merged.cabX = entry.cabX;
  merged.cabY = entry.cabY;
  merged.attivo = merged.attivo || "SI";
  matches.map(function (match) { return match.sheetRow; }).sort(function (a, b) { return b - a; }).forEach(function (sheetRow) { productSheet.deleteRow(sheetRow); });
  /* Le cancellazioni cambiano gli indici fisici delle righe; la cache della
     richiesta va invalidata prima di riscrivere il prodotto consolidato. */
  invalidateTable_("PRODOTTI_LED");
  upsertObject_("PRODOTTI_LED", "id", entry.id, merged);
}

function seedPlaceholderAdmin_() {
  if (rowsToObjects_(sheet_("AGENTI")).length) return;
  upsertObject_("AGENTI", "username", "admin.seemax", {
    id: "admin.seemax", username: "admin.seemax", chiave_id_agente: "CAMBIA_QUESTA_CHIAVE",
    nome_visualizzato: "Amministratore Seemax", email: "INSERISCI_EMAIL", telefono: "INSERISCI_TELEFONO",
    stato: "ATTIVO", ruolo: "ADMIN", data_creazione: new Date().toISOString(), note: "ACCOUNT PLACEHOLDER: cambiare chiave prima dell'uso"
  });
}

function backfillExistingIds_() {
  fillMissingIds_("PRODOTTI_LED", "id", function (row) {
    return "prod-" + slugId_((row.nome || "ledwall") + "-" + (row.cabX || "x") + "-" + (row.cabY || "y"));
  });
  fillMissingIds_("AGENTI", "id", function (row) { return String(row.username || uid_("usr")); });
  fillMissingIds_("CLIENTI", "id", function () { return uid_("cli"); });
  fillMissingIds_("PRATICHE", "id", function (row) { return row.numero ? "PR-" + row.numero : uid_("pra"); });
  fillMissingIds_("DOCUMENTI", "id", function () { return uid_("doc"); });
}

function fillMissingIds_(sheetName, idField, factory) {
  var sheet = sheet_(sheetName);
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return;
  var headers = values[0].map(String);
  var idIndex = headers.indexOf(idField);
  if (idIndex < 0) return;
  for (var i = 1; i < values.length; i++) {
    if (!values[i][idIndex] && values[i].some(function (cell) { return cell !== "" && cell !== null; })) {
      var row = {};
      headers.forEach(function (header, index) { row[header] = values[i][index]; });
      sheet.getRange(i + 1, idIndex + 1).setValue(factory(row));
    }
  }
}

function slugId_(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function styleSheets_() {
  Object.keys(SHEET_SCHEMAS).forEach(function (name) {
    var sheet = sheet_(name);
    if (sheet.getLastColumn()) sheet.autoResizeColumns(1, Math.min(sheet.getLastColumn(), 18));
  });
}
