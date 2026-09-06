@AGENTS.md

# Flusso di lavoro: pianifica, scrivi e rivedi — per ora tutto con Opus

Fable consuma troppo usage di sessione: finché vale questa scelta, ogni
passaggio usa il modello `opus`. La struttura in tre passi resta, perché il
punto non è il modello ma l'indipendenza: chi scrive il codice non deve essere
anche l'unico a rivederlo.

1. **Pianificazione e review preliminare.** Piano e scelte di progetto prima
   di toccare il codice.
2. **Scrittura del codice.** L'implementazione segue il piano approvato.
3. **Review finale del codice.** A implementazione conclusa, il codice viene
   riletto da un agente SEPARATO, lanciato con il tool Agent senza override di
   modello (eredita opus). Il mandato resta lo stesso: verificare eseguendo,
   non leggendo, e riportare difetti con file:riga, riproduzione e gravità.

Quando l'usage lo permetterà di nuovo, i passi 1 e 3 potranno tornare a
`model: "fable"` — la versione precedente di questa regola.

Questa regola sta qui e non in `AGENTS.md` perché quel file viene rigenerato
da `next dev`.
