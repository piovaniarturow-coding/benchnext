# Primo avvio di BenchNext

1. Installa Node.js 22.13 o successivo e apri un terminale nella cartella del progetto.
2. Esegui `npm start` e apri `http://127.0.0.1:3210` nel browser. Su Windows puoi aprire anche `Launch-BenchNext.cmd`. Su macOS o Linux puoi eseguire `sh Launch-BenchNext.command`.
3. Crea uno spazio di lavoro, imposta una password e carica il lotto di esempio. Puoi cambiare lingua dalla barra degli strumenti o dalle impostazioni.

## Prova il lotto di esempio

Apri il piano di recupero e prendi nota dei due schermi da acquistare. Nella panoramica, registra un esito positivo per il test del ricambio `LCD-03`. Torna al piano e verifica che ora preveda un solo schermo da acquistare e assegni il ricambio testato a una riparazione.

## Conserva i dati

BenchNext crea `data/` al primo avvio. Per eseguire un backup, arresta l’applicazione e copia l’intera cartella, inclusa la chiave locale che protegge le credenziali salvate. Conserva quella copia in uno spazio privato.

Per installazione su un server, importazione dei lotti o diagnostica, consulta la [guida al deployment](Deployment.md), la [guida operativa](Operator-Guide.md) e le note sulla [diagnostica hardware](Hardware-Diagnostics.md).
