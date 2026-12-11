# Seemax Management Suite 2.32.1

Il PACK contiene la Suite, il Quotation Planner, Pixel Lab, le risorse offline e Apps Script. Le istruzioni per pubblicare l’aggiornamento sono in **ISTRUZIONI.txt** alla radice dello ZIP.

## Icona e apertura della Suite

L’emblema SEEMAX con la lente turchese identifica l’app installata e la scheda del browser. La schermata di accesso e quella di manutenzione usano il logo per fondi chiari, mentre il menu laterale usa il logo per fondi scuri.

A ogni apertura da app chiusa o ricaricamento completo della pagina, la Suite verifica la disponibilità e mostra la sigla di 3,6 secondi. Con il login già salvato, la Dashboard si apre al termine della sigla. Un telefono che avvia la pagina in background attende il primo fotogramma visibile. Passando a un’altra app e tornando alla schermata ancora aperta, oppure cambiando sezione, si prosegue direttamente con il lavoro.

Con il movimento ridotto appare il marchio per circa 0,6 secondi. Durante un blocco per manutenzione gli agenti vedono subito l’avviso di servizio.

## Quotation Planner

- Dalla schermata iniziale scegli **Carica un preventivo**, seleziona un preventivo registrato e conferma con **Carica**. L’archivio richiede il collegamento al database.
- **← Inizio Planner** riporta alla scelta iniziale. **Continua a modificare** riprende il preventivo aperto nella sessione, anche dopo un calcolo rapido Grenke o IFIS.
- Su telefono le fasi, le modalità di consegna, i canoni e le scelte di stampa si adattano allo spazio disponibile. Trovi il **Tutorial** in **Opzioni Planner**.

## Classifiche e foto profilo

In **Classifiche** puoi scegliere **Elenco** o **Schede**. L’elenco è la vista iniziale. La Suite ricorda la scelta per ciascun account sul dispositivo.

Ogni riga riporta posizione, nome dell’agente, fatturato, pratiche totali e completate. Il fatturato comprende le pratiche completate. L’ordine è decrescente per fatturato e alfabetico a parità di importo. Tocca una riga per vedere ultima pratica, trofei e ruolo. Da **Apri profilo** puoi consultare la presentazione e la bacheca dell’agente. **Schede** mostra la griglia della versione precedente.

Per aggiungere una foto apri **Il mio profilo → Personalizza profilo → Carica una foto**. Scegli un JPG, PNG o WebP fino a 12 MB, controlla il ritaglio nell’anteprima e premi **Salva profilo**. Puoi sostituirla o usare **Rimuovi foto** e salvare per tornare all’icona o alle iniziali. Gli altri utenti della Suite vedono la foto nella classifica e nel profilo pubblico. Nel database viene salvata una miniatura quadrata da 192 pixel. I campi necessari vengono aggiunti al primo salvataggio della foto.

## Quotation Planner · versione 2.30.2

- Le sezioni hanno transizioni dedicate. Il Planner rispetta la preferenza di movimento ridotto del dispositivo.
- Su un LED, scegliere **Nessuno** conferma lo staffaggio a 0 € e apre le opzioni dell’ordine. Se richiedi l’installazione con staffe fornite dal cliente, puoi indicare il tipo di posa per applicare il listino. Se lo lasci da definire, la voce compare come **DA DEFINIRE**.
- Per gli LCD lo staffaggio è disattivato. La posa costa **200 € per schermo LCD** o **400 € per Wallboard**, moltiplicati per la quantità. La trasferta è distinta. Ritiro e spedizione escludono il costo di posa.
- Le soluzioni usano gli articoli attivi del Catalogo con le rispettive dimensioni, giacenze e voci di listino. Due P4 da 64 × 64 cm formano un display da 128 × 64 cm e 320 × 160 pixel per faccia. Se compare **Prezzo da impostare**, l’amministratore può completare il listino nel Catalogo o assegnare il prezzo cliente per il singolo preventivo.

## Documentazione storica delle funzionalità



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
3. **Gestione.** Per i LED conferma lo staffaggio, anche scegliendo Nessuno. Per gli LCD scegli direttamente Spedizione, Installazione o Ritiro cliente.
4. **Provvigione:** importo in euro per ciascun prodotto; zero è consentito.
5. **Riepilogo prodotti:** card con immagine, misure, configurazione, servizi, provincia e importi. Le tre azioni finali sono CALCOLA NOLEGGIO, CALCOLA LEASING e PROCEDI CON LA VENDITA.

Le tab permettono di passare tra i prodotti nella fase corrente. Il percorso controlla la completezza prima di avanzare. La scelta del modello e i prezzi cliente personalizzati dall’ADMIN vengono mantenuti quando si modificano servizi e provvigione.

Sono incluse animazioni di costruzione e accensione del display, rotazione per il bifacciale, ingresso delle card e reazione al passaggio del mouse. Le animazioni rispettano la preferenza del dispositivo per il movimento ridotto.

## Servizi e tariffe in uso

I prezzi dei servizi sono IVA esclusa. Per i LED il Planner usa un listino per tipo di posa e superficie. Le superfici frazionarie passano alla fascia superiore. Oltre le soglie previste, il Planner presenta l’avviso e riporta l’installazione come **DA DEFINIRE**. Se il cliente fornisce lo staffaggio, il costo delle staffe è zero.

L’installazione è disponibile nelle province siciliane. Per la spedizione si può scegliere una provincia in tutta Italia. La trasferta è calcolata dalla distanza convenzionale della provincia da Catania. Il ritiro cliente azzera il costo di consegna.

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
