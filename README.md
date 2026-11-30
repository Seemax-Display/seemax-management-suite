# Seemax Management Suite — Aggiornamento mobile 2.26.0

Aggiornamento del pacchetto 2.25.0 con interfaccia per smartphone e consultazione delle credenziali riservata all’ADMIN. Frontend e backend ora sono **2.26.0**. Il percorso preventivi della versione 2.25 è incluso. Non servono compilazione o nuove dipendenze.

## Installazione su un gestionale esistente

1. Conserva una copia dei file attualmente pubblicati e un backup del Foglio Google.
2. Nel progetto Apps Script collegato al Foglio, sostituisci **Code.gs** con `apps-script/Code.gs` incluso. Mantieni la configurazione del database e le proprietà del progetto esistente.
3. **Distribuisci → Gestisci deployment → Modifica → Nuova versione → Esegui deployment.** Aggiorna il deployment esistente per conservare lo stesso URL `/exec`.
4. Carica su GitHub il contenuto di `seemax-management-suite-v2.26.0`, rispettando i percorsi e sostituendo i file esistenti. Non aggiungere la cartella esterna come sottocartella del sito.
5. Conserva il tuo URL `/exec` in `assets/js/config.js` se differisce da quello incluso. `version` e `uiVersion` devono essere `2.26.0`; `demoMode` rimane `false` per l’uso reale.
6. Attendi GitHub Pages e riapri con **Ctrl+F5**. Per la PWA su Android: chiudila e riaprila online per acquisire la nuova cache.

**È necessario aggiornare anche Apps Script**, perché la consultazione della password usa una nuova funzione ADMIN. Con il backend 2.24 non basta aggiornare il solo sito.

**Non inizializzare nuovamente il Foglio esistente.** Se il backend di partenza è già 2.24, non occorrono migrazioni, nuove colonne o procedure di setup. Clienti, pratiche, preventivi e magazzino restano nel Foglio attuale. Per un backend precedente alla 2.24 esegui prima una volta `upgradeSeemaxV2240()`.

## Interfaccia per smartphone

- Barra superiore con titolo flessibile: menu, titolo, notifiche e profilo rimangono entro la larghezza disponibile.
- Menu laterale con intestazione e uscita raggiungibili, elenco centrale scorrevole in verticale e sfondo bloccato durante l’apertura.
- I sei filtri delle pratiche si dispongono su più righe. Anche le sezioni del cliente e delle impostazioni sono visibili senza trascinare una riga orizzontale.
- Pratiche e pratiche recenti diventano schede verticali con ID, cliente, tipologia, stato, finanziaria, valore, agente quando previsto e pulsanti nella stessa scheda. Colori, avvisi di giacenza e archivio concluso rimangono presenti.
- Agenti e accessi adotta schede verticali con username, prefisso quando disponibile, contatti, ruolo, stato e comando **Scheda / Modifica**. Su desktop ampio resta la tabella.
- Le finestre cliente/pratica occupano l’area disponibile, con intestazione separata e contenuto scorrevole fino ai pulsanti. L’altezza segue le variazioni del viewport del browser.
- Pixel Lab occupa l’intero viewport; su telefono configuratori, anteprime e controlli si leggono in verticale. I comandi di quantità e la tabella tecnica rientrano nello spazio disponibile.
- Le classifiche mostrano card compatte con posizione, avatar, nome, username, ruolo, fatturato, pratiche totali/completate, ultima pratica e trofei sbloccati. **Apri profilo** mantiene la bacheca dettagliata.
- Anche nomi lunghi di clienti, agenti, prodotti e documenti possono andare a capo.

Le schede delle tabelle si attivano anche su tablet e finestre strette fino a 1100 px; su schermi ampi resta l’impaginazione a tabella. Le altre correzioni mobili sono delimitate dai rispettivi breakpoint e non cambiano i calcoli commerciali.

## Password attuale nella scheda agente

Percorso: **Agenti → Scheda / Modifica → Mostra password**. “Password” corrisponde alla **Chiave ID** usata per l’accesso attuale.

Il comando è riservato a un ADMIN attivo. Il server rilegge dal Foglio ruolo, stato e chiave dell’amministratore e restituisce soltanto la credenziale dell’agente selezionato. La consultazione viene registrata nel log senza riportare la password.

La password non viene aggiunta a elenchi, classifiche, bootstrap o cache locali. È richiesta tramite il ponte nativo solo al clic e cancellata dal campo con **Nascondi password**, alla chiusura della scheda o quando si lascia la pagina. Le risposte arrivate dopo la chiusura o il cambio di scheda vengono ignorate.

Il campo password attuale è separato dalla modifica: visualizzarla non la riscrive nel Foglio. Per cambiarla resta il campo **Nuova password / Chiave ID**; lasciarlo vuoto mantiene la credenziale esistente. La consultazione richiede il backend aggiornato e una connessione online.

## Apertura del Planner

La schermata iniziale mostra **“Seleziona un opzione per continuare.”** e quattro scelte:

- **NUOVO PREVENTIVO:** aggiorna catalogo e impostazioni, richiede al database il prossimo numero disponibile e poi ripulisce il calcolatore. Il server considera il massimo effettivo dell’archivio. Se le letture falliscono, il lavoro corrente viene conservato.
- **CONTINUA A MODIFICARE:** riprende il preventivo nella sessione corrente, con cliente, prodotti, configurazioni e identità del documento. È disabilitato se non c’è lavoro da riprendere.
- **CALCOLO RAPIDO NOLEGGIO:** apre Grenke per una simulazione libera.
- **CALCOLO RAPIDO LEASING:** apre IFIS per una simulazione libera.

I calcoli rapidi mantengono separati importi e condizioni finanziarie dal preventivo in lavorazione. Il ritorno alle opzioni ripristina il lavoro precedente.

Il pulsante **Opzioni Planner** riapre questa schermata. L’archivio rimane disponibile nella barra del Planner. Sono rimossi i tre tag di stato richiesti e la precedente modalità rapida del configuratore prodotti.

Il lavoro corrente viene conservato passando tra le sezioni della suite. Non viene introdotto un ripristino automatico dei vecchi preventivi dopo la chiusura completa dell’app: per conservare un documento occorre salvarlo nell’archivio.

## Percorso prodotti

1. **Prodotti:** scelta da uno a tre prodotti e della tipologia di ciascuno: Ledwall, Croci e LED Extra, Schermi LCD.
2. **Misure:** base e altezza in centimetri, configurazione Monofacciale/Bifacciale dall’elenco a discesa, oppure quantità per prodotti a formato fisso. I vincoli modulari esistenti restano applicati. Compaiono le card delle soluzioni.
3. **Gestione:** staffaggio e scelta tra Spedizione, Installazione e Ritiro cliente per ogni prodotto.
4. **Provvigione:** importo in euro per ciascun prodotto; zero è consentito.
5. **Riepilogo prodotti:** card con immagine, misure, configurazione, servizi, provincia e importi. Le tre azioni finali sono CALCOLA NOLEGGIO, CALCOLA LEASING e PROCEDI CON LA VENDITA.

Le tab permettono di passare tra i prodotti nella fase corrente. Il percorso controlla la completezza prima di avanzare. La scelta del modello e i prezzi cliente personalizzati dall’ADMIN vengono mantenuti quando si modificano servizi e provvigione.

Sono incluse animazioni di costruzione e accensione del display, rotazione per il bifacciale, ingresso delle card e reazione al passaggio del mouse. Le animazioni rispettano la preferenza del dispositivo per il movimento ridotto.

## Prezzi provvisori

I seguenti importi sono **placeholder richiesti per l’aggiornamento**, tutti IVA esclusa, e non costituiscono il listino definitivo.

| Staffaggio | Prezzo provvisorio per prodotto |
| --- | ---: |
| Per parete | € 200 |
| Per bandiera | € 350 |
| Per totem | € 450 |
| Su palo | € 300 |
| Nessuno | € 0 |

| Gestione ordine | Calcolo provvisorio |
| --- | --- |
| Spedizione | € 45 + € 0,18 × distanza convenzionale della provincia da Catania |
| Installazione | € 300 + € 75 × superficie del prodotto in m², più € 1 × distanza convenzionale |
| Ritiro cliente | Nessun costo di spedizione, installazione o trasferta |

La scelta di uno staffaggio mantiene il suo prezzo anche con ritiro cliente. Per Spedizione e Installazione è obbligatorio selezionare la provincia.

Le province sono quelle dell’anagrafica italiana già inclusa nel gestionale. Le distanze sono parametri indicativi per il listino provvisorio, non percorsi stradali o preventivi di un corriere. La tariffa cresce con la distanza.

I parametri sono concentrati in `PLANNER_ORDER_PRICING`, nel file `quotation-planner/index.html`. Anche il documento stampabile segnala i prezzi provvisori dei servizi.

Staffaggio, installazione, spedizione/trasferta e provvigione sono sommati una sola volta. Il calcolo dell’assistenza finanziaria continua a considerare il valore dei prodotti, escludendo questi servizi e la provvigione.

## Confronto Pixel Lab

L’icona **COMPARA** sulle card Ledwall apre la selezione di due soluzioni. Non è possibile selezionarne più di due. Pixel Lab riceve i modelli e le dimensioni, i pixel e i conteggi cabinet effettivi del Planner, comprese le composizioni miste P3.91.

Il render del laboratorio rappresenta una faccia; per un bifacciale il conteggio cabinet importato è indicato come complessivo. Le dimensioni importate sono mantenute nel confronto. Cambiare modello nel laboratorio avvia una simulazione libera.

Il confronto non cambia la soluzione scelta nel preventivo. L’accesso già presente dal Catalogo continua a funzionare.

## Riepilogo e salvataggio

Nel riepilogo stampa sono rimossi i pulsanti Modifica dati, Modifica prodotti, Operazione commerciale e Stampa / Salva PDF.

**SALVA PREVENTIVO** mostra l’animazione del floppy dal computer al mondo e una finestra di caricamento bloccante. Il dialogo nativo blocca l’interazione con il Planner e la navigazione della suite; Escape non lo chiude. Il browser può richiedere conferma se si tenta di chiudere o ricaricare durante il salvataggio.

Solo dopo la conferma del database compaiono:

- **Inserisci Pratica**
- **Stampa / Genera PDF**
- **Modifica ancora**

Il pulsante diventa **ALTRE OPZIONI** e riapre queste azioni senza risalvare. Una modifica ai dati del documento lo trasforma in **SOVRASCRIVI PREVENTIVO**. La sovrascrittura conserva l’identità del documento e usa il controllo di versione esistente, evitando di sovrascrivere modifiche più recenti di altri utenti.

Un errore di rete o un conflitto non mostra il menu di successo e non elimina il lavoro. I clic ripetuti durante il salvataggio non inviano ulteriori comandi.

La stampa locale rimane disponibile quando si utilizza il Planner offline. Numerazione ufficiale, archivio online e invio pratiche richiedono la connessione.

## Compatibilità e controlli

- I preventivi precedenti mantengono le tariffe di posa e trasferta; i nuovi placeholder vengono applicati modificando esplicitamente la gestione del prodotto.
- I campi del Planner rimangono nei payload e nelle righe JSON esistenti; nessuna nuova colonna per questo aggiornamento.
- Il file del Quotation Planner e i coefficienti Grenke/IFIS sono mantenuti dalla 2.25. Il backend aggiunge soltanto la consultazione credenziali ADMIN e i conteggi sintetici della classifica.
- Superati **223 controlli funzionali del Planner**, inclusi montaggio nativo, tre prodotti, calcoli, salvataggio, errore, retry, sovrascrittura, conflitti, archivio e confronto Pixel Lab.
- Superati **91 controlli aggiuntivi** su schede, filtri, credenziali, permessi, dati pubblici, chiusura/cambio scheda durante una lettura e mancata persistenza delle password visualizzate.
- Verificati nel browser i layout a larghezze mobili da 320 a 430 px, il comportamento desktop, i pulsanti cliente con altezza ridotta a 420 px, il menu e il riempimento del viewport di Pixel Lab. Dati esclusivamente dimostrativi.
- Non è stato eseguito un test fisico sul Samsung Galaxy S22+ né un collegamento al database di produzione. Dopo la pubblicazione rimane utile un controllo sul telefono reale, in particolare con la tastiera Android aperta.
