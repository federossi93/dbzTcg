'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import CardDialog from '@/components/CardDialog'
import CardGrid from '@/components/CardGrid'
import SetSelector from '@/components/SetSelector'
import type { Printing } from '@/lib/queries/cards'
import Tendina, { Freccia } from '@/components/Tendina'
import { RARITA, TIPI_CARTA } from '@/lib/etichette'
import { FILTRI_VUOTI, MIN_TESTO, filtra, normalizza, suggerimenti, type Filtri } from '@/lib/search'
import { idStampa, useCollezione } from '@/lib/collezione'
import { useTesti } from '@/lib/lingua'

// I colori del gioco nel loro ordine canonico: il selettore deve presentarli
// come li presenta il gioco, non in ordine alfabetico né in ordine di quante
// carte capita che ce ne siano nel set aperto.
const COLORI = [
  { nome: 'Red', hex: '#d8342c' },
  { nome: 'Blue', hex: '#2f7fd4' },
  { nome: 'Green', hex: '#35a35a' },
  { nome: 'Yellow', hex: '#e8c020' },
  { nome: 'Black', hex: '#2b3038' },
]

function Gruppo({ etichetta, children }: { etichetta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="font-display text-xs uppercase tracking-[0.14em] text-[var(--color-text-dim)]">
        {etichetta}
      </span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  )
}

export default function CardBrowser({
  printings,
  setCode,
  set,
  sets,
  queryIniziale,
}: {
  printings: Printing[]
  /** 'TUTTE' per il catalogo completo. */
  setCode: string
  /** `null` per «Tutte le espansioni»: il titolo viene dal dizionario. */
  set: { code: string; name: string } | null
  sets: { code: string; name: string }[]
  /** Il `?q=` con cui si arriva dal link «Cerca in tutte le espansioni». */
  queryIniziale: string
}) {
  const [filtri, setFiltri] = useState<Filtri>({ ...FILTRI_VUOTI, query: queryIniziale })
  // Una sola modale per la pagina: montarne una per riquadro significherebbe
  // duemila <dialog> nel DOM per mostrarne uno alla volta.
  const [dettaglio, setDettaglio] = useState<{ carte: Printing[]; indice: number } | null>(null)
  const t = useTesti()
  const [suggerimentiAperti, setSuggerimentiAperti] = useState(false)
  const [evidenziato, setEvidenziato] = useState(-1)

  // Le opzioni vengono dalle stampe di QUESTO set, non da una lista fissa: un
  // set senza Leader non deve offrire un filtro Leader che restituisce zero.
  const opzioni = useMemo(() => {
    const colori = new Set<string>()
    const tipi = new Set<string>()
    const costi = new Set<number>()
    const rarita = new Set<string>()
    const tratti = new Set<string>()
    for (const p of printings) {
      const face = p.front
      if (face?.color && face.color !== 'ALL') colori.add(face.color)
      if (face?.cost != null) costi.add(face.cost)
      tipi.add(p.card.cardType)
      if (p.card.rarity) rarita.add(p.card.rarity)
      for (const nome of face?.tratti ?? []) tratti.add(nome)
    }
    return {
      colori: COLORI.filter((c) => colori.has(c.nome)),
      tipi: Object.keys(TIPI_CARTA).filter((t) => tipi.has(t)),
      costi: [...costi].sort((a, b) => a - b),
      rarita: RARITA.filter((r) => rarita.has(r)),
      tratti: [...tratti].sort(),
    }
  }, [printings])

  const [testo, setTesto] = useState('')
  const [perTesto, setPerTesto] = useState<ReadonlySet<string> | null>(null)

  /**
   * La ricerca nel testo è l'unico filtro che costa una richiesta: 300 ms di
   * debounce, e sotto MIN_TESTO caratteri normalizzati non parte proprio —
   * l'endpoint risponderebbe comunque vuoto. `annullato` scarta la risposta di
   * una query ormai vecchia: senza, due risposte fuori ordine mostrerebbero i
   * risultati della query sbagliata.
   */
  useEffect(() => {
    if (normalizza(testo).length < MIN_TESTO) {
      setPerTesto(null)
      return
    }
    let annullato = false
    const timer = setTimeout(() => {
      fetch(`/api/ricerca-testo?q=${encodeURIComponent(testo.trim())}`)
        .then((r) => (r.ok ? (r.json() as Promise<{ carte: string[] }>) : { carte: [] }))
        .then((d) => !annullato && setPerTesto(new Set(d.carte)))
        .catch(() => !annullato && setPerTesto(null))
    }, 300)
    return () => {
      annullato = true
      clearTimeout(timer)
    }
  }, [testo])

  const possedute = useCollezione()
  const nPossedute = useMemo(
    () => printings.reduce((n, p) => n + (possedute.has(idStampa(p.card.cardNo, p.image.variant)) ? 1 : 0), 0),
    [printings, possedute],
  )

  const visibili = useMemo(
    () => filtra(printings, filtri, possedute, perTesto),
    [printings, filtri, possedute, perTesto],
  )
  // Conserva ordine e filtri all'apertura, anche se il possesso cambia nel modale.
  const apriDettaglio = useCallback((printing: Printing) => {
    const indice = visibili.indexOf(printing)
    if (indice >= 0) setDettaglio({ carte: visibili, indice })
  }, [visibili])

  function scorriDettaglio(passo: -1 | 1) {
    setDettaglio((attuale) => {
      if (!attuale) return null
      const indice = attuale.indice + passo
      if (indice < 0 || indice >= attuale.carte.length) return attuale
      return { ...attuale, indice }
    })
  }
  // Calcolati sulla query, non sull'apertura: se dipendessero da
  // `suggerimentiAperti` sarebbero vuoti a lista chiusa, e le frecce
  // uscirebbero subito senza riaprirla.
  const proposte = useMemo(() => suggerimenti(printings, filtri.query), [printings, filtri.query])
  const listaVisibile = suggerimentiAperti && proposte.length > 0

  const attivi =
    filtri.colori.length +
    filtri.tipi.length +
    filtri.costi.length +
    filtri.rarita.length +
    filtri.tratti.length +
    (filtri.query ? 1 : 0) +
    (normalizza(testo).length >= MIN_TESTO ? 1 : 0) +
    (filtri.possesso !== 'tutte' ? 1 : 0)
  const carteUniche = useMemo(() => new Set(printings.map((p) => p.card.cardNo)).size, [printings])

  function commuta<K extends 'colori' | 'tipi' | 'costi' | 'rarita' | 'tratti'>(chiave: K, valore: Filtri[K][number]) {
    setFiltri((f) => {
      const lista = f[chiave] as Filtri[K][number][]
      const nuova = lista.includes(valore) ? lista.filter((v) => v !== valore) : [...lista, valore]
      return { ...f, [chiave]: nuova }
    })
  }

  function scriviQuery(query: string) {
    setFiltri((f) => ({ ...f, query }))
    setSuggerimentiAperti(true)
    setEvidenziato(-1)
  }

  function accetta(nome: string) {
    setFiltri((f) => ({ ...f, query: nome }))
    setSuggerimentiAperti(false)
    setEvidenziato(-1)
  }

  function tastiRicerca(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      setSuggerimentiAperti(false)
      // Senza questo `aria-activedescendant` resta puntato a un id che il DOM
      // non contiene più.
      return setEvidenziato(-1)
    }
    if (proposte.length === 0) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      // A lista chiusa la freccia la riapre invece di non fare niente.
      if (!suggerimentiAperti) return setSuggerimentiAperti(true)
      const passo = e.key === 'ArrowDown' ? 1 : -1
      setEvidenziato((i) =>
        i < 0 ? (passo > 0 ? 0 : proposte.length - 1) : (i + passo + proposte.length) % proposte.length,
      )
    }
    if (e.key === 'Enter' && evidenziato >= 0) {
      e.preventDefault()
      accetta(proposte[evidenziato]!)
    }
  }

  // Un set vuoto (EVENT) non ha niente da cercare né da filtrare: la barra
  // resta nascosta. Ma l'intestazione col selettore si rende comunque, o da
  // quella pagina non ci sarebbe modo di andarsene se non con la navbar.
  const vuoto = printings.length === 0

  return (
    <>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-6 text-[var(--color-text)]">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-[0.02em]">
            {set ? (
              <>
                <span className="text-[var(--color-accent)]">{set.code}</span> {set.name}
              </>
            ) : (
              t.catalogo.tutte
            )}
          </h1>
          <div className="text-[var(--color-text-muted)] mt-1">
            {t.catalogo.conteggio(carteUniche, printings.length)} · {t.catalogo.possedute(nPossedute, printings.length)}
          </div>
        </div>
        <SetSelector sets={sets} current={setCode} />
      </div>

      {vuoto ? null : (
      <div className="mt-8 border-t border-[var(--color-border)] pt-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div
            className="relative w-full max-w-sm"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) {
                setSuggerimentiAperti(false)
                setEvidenziato(-1)
              }
            }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="pointer-events-none absolute left-3 top-[19px] size-4 -translate-y-1/2 text-[var(--color-text-dim)]"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.6-3.6" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              role="combobox"
              aria-expanded={listaVisibile}
              aria-controls="suggerimenti-carte"
              aria-autocomplete="list"
              // Senza questo lo screen reader non annuncia quale suggerimento
              // le frecce hanno evidenziato: `aria-selected` cambia su nodi
              // che il focus non tocca mai.
              aria-activedescendant={
                listaVisibile && evidenziato >= 0 ? `suggerimento-${evidenziato}` : undefined
              }
              autoComplete="off"
              value={filtri.query}
              onChange={(e) => scriviQuery(e.target.value)}
              onFocus={() => setSuggerimentiAperti(true)}
              onKeyDown={tastiRicerca}
              placeholder={t.catalogo.cerca}
              aria-label={t.catalogo.cercaAria}
              className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] py-2.5 pl-10 pr-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-faint)] focus:border-[var(--color-accent)] focus:outline-none"
            />
            {listaVisibile ? (
              <ul
                id="suggerimenti-carte"
                role="listbox"
                className="absolute left-0 right-0 z-20 mt-1.5 overflow-hidden rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-2)] py-1 shadow-2xl shadow-black/50"
              >
                {proposte.map((nome, i) => (
                  <li key={nome} role="presentation">
                    <button
                      type="button"
                      role="option"
                      id={`suggerimento-${i}`}
                      aria-selected={i === evidenziato}
                      onMouseEnter={() => setEvidenziato(i)}
                      onClick={() => accetta(nome)}
                      className={`w-full truncate px-4 py-2 text-left text-sm text-[var(--color-text-secondary)] focus:outline-none ${
                        i === evidenziato ? 'bg-[var(--color-surface-3)] text-[var(--color-text)]' : ''
                      }`}
                    >
                      {nome}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <input
            type="text"
            value={testo}
            onChange={(e) => setTesto(e.target.value)}
            placeholder={t.catalogo.cercaTesto}
            aria-label={t.catalogo.cercaTestoAria}
            className="w-full max-w-xs rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-faint)] focus:border-[var(--color-accent)] focus:outline-none"
          />

          {attivi > 0 ? (
            <span className="font-display text-sm tracking-[0.08em] text-[var(--color-text-muted)]">
              {t.catalogo.risultati(visibili.length, printings.length)}
            </span>
          ) : null}

          {attivi > 0 ? (
            <button
              type="button"
              onClick={() => {
                setFiltri(FILTRI_VUOTI)
                setTesto('')
              }}
              className="font-display ml-auto text-sm uppercase tracking-[0.12em] text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
            >
              {t.catalogo.azzera(attivi)}
            </button>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-7 gap-y-3">
          {opzioni.colori.length > 1 ? (
            <Gruppo etichetta={t.catalogo.gruppoColore}>
              {opzioni.colori.map((c) => (
                <button
                  key={c.nome}
                  type="button"
                  className="chip"
                  aria-pressed={filtri.colori.includes(c.nome)}
                  onClick={() => commuta('colori', c.nome)}
                >
                  <span className="chip-dot" style={{ background: c.hex }} />
                  {c.nome}
                </button>
              ))}
            </Gruppo>
          ) : null}

          {opzioni.tipi.length > 1 ? (
            <Gruppo etichetta={t.catalogo.gruppoTipo}>
              {opzioni.tipi.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="chip"
                  aria-pressed={filtri.tipi.includes(t)}
                  onClick={() => commuta('tipi', t)}
                >
                  {TIPI_CARTA[t]}
                </button>
              ))}
            </Gruppo>
          ) : null}

          {opzioni.costi.length > 1 ? (
            <Gruppo etichetta={t.catalogo.gruppoCosto}>
              {opzioni.costi.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="chip w-9 justify-center"
                  aria-pressed={filtri.costi.includes(c)}
                  onClick={() => commuta('costi', c)}
                >
                  {c}
                </button>
              ))}
            </Gruppo>
          ) : null}

          {opzioni.rarita.length > 1 ? (
            <Gruppo etichetta={t.catalogo.gruppoRarita}>
              {opzioni.rarita.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="chip"
                  aria-pressed={filtri.rarita.includes(r)}
                  onClick={() => commuta('rarita', r)}
                >
                  {r}
                </button>
              ))}
            </Gruppo>
          ) : null}

          {opzioni.tratti.length > 0 ? (
            <Gruppo etichetta={t.catalogo.gruppoTratto}>
              <Tendina
                etichetta={t.catalogo.gruppoTratto}
                larghezzaLista="w-64"
                pulsante={(aperta) => (
                  <span className="flex min-w-40 items-center justify-between gap-3 px-3 py-1.5 text-sm text-[var(--color-text-secondary)]">
                    <span className="truncate">
                      {filtri.tratti.length === 0
                        ? t.catalogo.tuttiITratti
                        : filtri.tratti.length === 1
                          ? filtri.tratti[0]
                          : t.catalogo.trattiScelti(filtri.tratti.length)}
                    </span>
                    <Freccia aperta={aperta} />
                  </span>
                )}
              >
                {() =>
                  opzioni.tratti.map((nome) => (
                    <li key={nome} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={filtri.tratti.includes(nome)}
                        onClick={() => commuta('tratti', nome)}
                        className={`w-full px-4 py-2 text-left text-sm hover:bg-[var(--color-surface-3)] focus:bg-[var(--color-surface-3)] focus:outline-none ${
                          filtri.tratti.includes(nome) ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-secondary)]'
                        }`}
                      >
                        {nome}
                      </button>
                    </li>
                  ))
                }
              </Tendina>
            </Gruppo>
          ) : null}

          <Gruppo etichetta={t.catalogo.gruppoCollezione}>
            {(
              [
                ['tutte', t.catalogo.possessoTutte],
                ['possedute', t.catalogo.possessoPossedute],
                ['mancanti', t.catalogo.possessoMancanti],
              ] as const
            ).map(([stato, etichetta]) => (
              <button
                key={stato}
                type="button"
                className="chip"
                aria-pressed={filtri.possesso === stato}
                onClick={() => setFiltri((f) => ({ ...f, possesso: stato }))}
              >
                {etichetta}
              </button>
            ))}
          </Gruppo>
        </div>
      </div>

      )}

      {/* `chiave` sui filtri, non sull'array: cambiando filtro la paginazione
          riparte dall'alto, ma spuntare una carta come posseduta — che
          rigenera `visibili` senza cambiare i filtri — non la fa ricominciare. */}
      <CardGrid
        chiave={`${JSON.stringify(filtri)}|${normalizza(testo)}`}
        printings={visibili}
        totale={printings.length}
        setCode={setCode}
        query={filtri.query}
        onDettagli={apriDettaglio}
      />
      <CardDialog
        printing={dettaglio?.carte[dettaglio.indice] ?? null}
        indice={dettaglio?.indice ?? 0}
        totale={dettaglio?.carte.length ?? 0}
        onNavigate={scorriDettaglio}
        onClose={() => setDettaglio(null)}
        onTratto={(nome) => {
          // Un click su un tratto È la domanda «che altre carte con questo
          // tratto ci sono?»: quel tratto diventa l'unico filtro e si chiude.
          setFiltri((f) => ({ ...f, tratti: [nome] }))
          setDettaglio(null)
        }}
      />
    </>
  )
}
