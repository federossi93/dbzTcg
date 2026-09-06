'use client'

import Image from 'next/image'
import { Info, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import RigheAbilita from '@/components/Abilita'
import { TIPI_CARTA } from '@/lib/etichette'
import { useTesti } from '@/lib/lingua'
import { posiziona } from '@/lib/anteprima'
import type { FacciaCarta, SchedaCarta } from '@/lib/queries/carta'

export const LARGHEZZA = 1120
/** Solo la stima del primo fotogramma: l'altezza vera si misura e si corregge. */
const ALTEZZA_STIMATA = 610

/** Il ritardo prima di aprire: sotto, scorrere il pool sarebbe uno sfarfallio. */
const RITARDO = 180

/**
 * Una carta chiesta una volta sola per sessione. La cache sta nel modulo e non
 * in uno stato: sopravvive al montaggio e smontaggio del pannello, che avviene
 * a ogni passaggio del mouse.
 *
 * Si ricorda la PROMESSA e non il risultato: due richieste per la stessa carta
 * possono partire prima che la prima risponda — in sviluppo lo fa da sola la
 * modalità stretta di React, che esegue gli effetti due volte — e ricordare
 * solo il risultato le lascerebbe passare entrambe.
 *
 * `null` è un valore legittimo, non un errore: FP-022 e FP-023 esistono
 * nell'elenco ufficiale ma non hanno scheda pubblicata, e vanno ricordati come
 * gli altri o si richiederebbero all'infinito.
 */
const cache = new Map<string, Promise<SchedaCarta | null>>()

export function chiedi(cardNo: string): Promise<SchedaCarta | null> {
  const gia = cache.get(cardNo)
  if (gia) return gia

  const attesa = fetch(`/api/carta/${encodeURIComponent(cardNo)}`)
    .then((r) => {
      if (r.ok) return r.json() as Promise<SchedaCarta>
      // Un 404 è una risposta definitiva — FP-022 e FP-023 non hanno scheda
      // pubblicata — e si ricorda. Un 500 è passeggero: dimenticarlo permette
      // al passaggio successivo di riprovare, invece di lasciare quella carta
      // muta fino al ricaricamento della pagina.
      if (r.status !== 404) cache.delete(cardNo)
      return null
    })
    .catch(() => {
      // Rete caduta: come sopra, non si ricorda.
      cache.delete(cardNo)
      return null
    })

  cache.set(cardNo, attesa)
  return attesa
}

/**
 * L'anteprima che compare passando su una carta del pool: l'illustrazione
 * originale a sinistra, il testo nella lingua scelta a destra.
 *
 * Le due cose insieme e non una sola: l'immagine è la carta vera, stampata in
 * inglese, e nessuna traduzione la cambia; il pannello accanto è ciò che
 * serviva per leggerla.
 */
function AnteprimaCarta({ cardNo, ancora, retro, modale = false }: { cardNo: string; ancora: DOMRect; retro: boolean; modale?: boolean }) {
  const t = useTesti()
  const [scheda, setScheda] = useState<SchedaCarta | null>(null)
  const [inCarico, setInCarico] = useState(true)
  const riquadro = useRef<HTMLDivElement>(null)
  const [altezza, setAltezza] = useState(ALTEZZA_STIMATA)

  /**
   * Il pannello è alto quanto il suo testo: una carta prolissa supera la
   * stima iniziale, e posizionarlo sulla stima lo faceva sforare sotto
   * la finestra — tagliando proprio la coda del testo che l'anteprima esiste
   * per far leggere. Si misura quello vero e si corregge prima del disegno.
   */
  useLayoutEffect(() => {
    const h = Math.ceil(riquadro.current?.getBoundingClientRect().height ?? 0)
    if (h && h !== altezza) setAltezza(h)
    // Dipende dal contenuto, non da ogni render: l'altezza cambia solo quando
    // cambia la carta o la faccia mostrata.
  }, [scheda, retro, altezza])

  useEffect(() => {
    let annullato = false
    setScheda(null)
    setInCarico(true)
    chiedi(cardNo).then((s) => {
      if (!annullato) {
        setScheda(s)
        setInCarico(false)
      }
    })
    return () => {
      annullato = true
    }
  }, [cardNo])

  if (!scheda) return modale ? <p className="p-4 text-sm text-[var(--color-text-muted)]" role="status">{inCarico ? t.carta.carico : t.carta.nonDisponibile}</p> : null

  // Sul retro cambiano nome, illustrazione, potenza e abilità: tutto tranne il
  // numero di serie e il tipo, che appartengono alla carta e non alla faccia.
  const faccia: FacciaCarta = (retro && scheda.retro) || scheda

  // Sui portatili resta proporzionato alla viewport; 1120px e solo il tetto
  // per i monitor grandi.
  const larghezza = Math.min(LARGHEZZA, window.innerWidth * 0.7)
  const { sinistra, alto } = posiziona(ancora, { larghezza, altezza }, {
    larghezza: window.innerWidth,
    altezza: window.innerHeight,
  })

  return (
    <div
      // `pointer-events-none`: il pannello compare sotto il mouse e non deve
      // mai rubare l'hover alla carta che lo ha aperto, o lampeggerebbe.
      ref={riquadro}
      role={modale ? undefined : 'tooltip'}
      className={modale
        ? 'flex flex-col gap-4 p-4 sm:flex-row'
        : 'pointer-events-none fixed z-50 flex gap-6 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-2)] p-6 shadow-2xl'}
      style={modale ? undefined : { left: sinistra, top: alto, width: larghezza }}
    >
      <span className={`relative block aspect-[63/88] shrink-0 self-start overflow-hidden rounded bg-[var(--color-placeholder)] ${modale ? 'mx-auto w-[180px] max-w-full sm:w-[150px]' : 'w-[min(400px,calc((100dvh-72px)*63/88))] max-w-[40%]'}`}>
        {faccia.immagine ? (
          <Image src={faccia.immagine} alt="" fill sizes={modale ? '180px' : '400px'} unoptimized={modale} className="object-cover" />
        ) : null}
      </span>

      <div className="min-w-0 flex-1">
        <p className={`font-display break-words font-semibold text-[var(--color-text)] ${modale ? 'text-lg' : 'text-3xl'}`}>{faccia.nome}</p>
        <p className={`font-display text-[var(--color-text-muted)] ${modale ? 'text-xs tracking-[0.08em]' : 'text-base'}`}>
          {scheda.cardNo} · {TIPI_CARTA[scheda.tipo] ?? scheda.tipo}
          {faccia.colore ? ` · ${faccia.colore}` : ''}
        </p>

        <p className={`mt-2 flex flex-wrap gap-4 text-[var(--color-text-secondary)] ${modale ? 'text-sm' : 'text-lg'}`}>
          {faccia.costo !== null ? (
            <span>
              <span className="text-[var(--color-text-dim)]">{t.carta.costo}</span> {faccia.costo}
            </span>
          ) : null}
          {faccia.potenza !== null ? (
            <span>
              <span className="text-[var(--color-text-dim)]">{t.carta.potenza}</span>{' '}
              {faccia.potenza.toLocaleString(t.locale, { useGrouping: 'always' })}
            </span>
          ) : null}
        </p>

        {faccia.tratti.length > 0 ? (
          <p className={`mt-1 text-[var(--color-text-muted)] ${modale ? 'text-xs' : 'text-base'}`}>{faccia.tratti.join(' · ')}</p>
        ) : null}

        {faccia.skills.length > 0 ? (
          <div className={modale ? 'mt-3' : 'mt-4 [&_li]:text-lg'}>
            <RigheAbilita skills={faccia.skills} skillsIt={faccia.skillsIt} compatto={modale} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Quale carta si sta guardando, in tutta la pagina.
 *
 * Uno stato solo e non uno per componente: il pool, la lista del mazzo e il
 * ritratto del Leader mostrano tutti l'anteprima, e con tre stati separati due
 * pannelli potevano restare aperti insieme — uno per colonna — quando
 * l'evento di uscita di uno dei due si perdeva. Stesso schema del resto del
 * progetto (`collezione.ts`, `mazzi.ts`): negozio di modulo, niente context.
 */
let guardata: { cardNo: string; ancora: DOMRect; retro: boolean; elemento: HTMLElement; modale?: boolean } | null = null
const ascoltatori = new Set<() => void>()

function mostra(nuova: typeof guardata) {
  if (guardata?.modale && nuova && !nuova.modale) return
  guardata = nuova
  for (const avvisa of ascoltatori) avvisa()
}

export function apriDettagli(cardNo: string, elemento: HTMLElement, retro = false) {
  mostra({ cardNo, elemento, ancora: elemento.getBoundingClientRect(), retro, modale: true })
}

export function DettagliCarta({ cardNo, className = '' }: { cardNo: string; className?: string }) {
  const t = useTesti()
  return (
    <button
      type="button"
      aria-label={t.carta.dettagliDi(cardNo)}
      title={t.carta.dettagliDi(cardNo)}
      aria-haspopup="dialog"
      onClick={(e) => apriDettagli(cardNo, e.currentTarget)}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded text-[var(--color-text-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] [@media(hover:hover)_and_(pointer:fine)]:hidden ${className}`}
    >
      <Info size={18} aria-hidden="true" />
    </button>
  )
}

function DialogAnteprima({ carta }: { carta: NonNullable<typeof guardata> }) {
  const ref = useRef<HTMLDialogElement>(null)
  const backdrop = useRef(false)
  const t = useTesti()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      dialog.close()
      if (carta.elemento.isConnected) carta.elemento.focus({ preventScroll: true })
    }
  }, [carta.elemento])

  return (
    <dialog
      ref={ref}
      aria-label={t.carta.dettagliDi(carta.cardNo)}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-2)] text-[var(--color-text)] shadow-2xl backdrop:bg-black/70 open:flex open:flex-col"
      onClose={(e) => {
        // In Strict Mode una chiusura di cleanup puo arrivare dopo la riapertura.
        if (!e.currentTarget.open) mostra(null)
      }}
      onPointerDown={(e) => { backdrop.current = e.target === e.currentTarget }}
      onClick={(e) => {
        if (backdrop.current && e.target === e.currentTarget) mostra(null)
      }}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border)] pl-4 pr-2 py-1">
        <h2 className="font-display text-sm">{t.carta.dettagli} · {carta.cardNo}</h2>
        <button type="button" aria-label={t.carta.chiudi} title={t.carta.chiudi} onClick={() => mostra(null)} className="flex h-11 w-11 items-center justify-center rounded focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <AnteprimaCarta key={`${carta.cardNo}-${carta.retro}`} {...carta} modale />
      </div>
    </dialog>
  )
}

function useGuardata() {
  return useSyncExternalStore(
    (avvisa) => {
      ascoltatori.add(avvisa)
      return () => void ascoltatori.delete(avvisa)
    },
    () => guardata,
    () => null,
  )
}

/**
 * Il pannello, montato UNA volta dal costruttore. Chi mostra le carte non lo
 * rende: si limita ad aprire e chiudere con `useAnteprima`.
 */
export function AnteprimaAperta() {
  const g = useGuardata()

  /**
   * Quando l'elemento sotto il cursore viene RIMOSSO — l'ultima copia tolta
   * dal mazzo, la ricerca che svuota la griglia, il cambio di Leader — il
   * browser non emette nessun evento di uscita: il mouse non si è mosso, è
   * sparito quello che stava sotto. Senza questo, il pannello resta appeso su
   * una carta che non c'è più.
   *
   * Si osserva la rimozione invece di controllare a intervalli: costa solo
   * finché un pannello è aperto.
   */
  useEffect(() => {
    if (!g || g.modale) return
    const osservatore = new MutationObserver(() => {
      if (!document.contains(g.elemento)) mostra(null)
    })
    osservatore.observe(document.body, { childList: true, subtree: true })

    // Scorrendo, la carta si muove ma l'ancora è la misura presa all'ingresso:
    // il pannello resterebbe fermo, staccato da ciò che descrive.
    const viaScorrendo = () => mostra(null)
    window.addEventListener('scroll', viaScorrendo, { passive: true, capture: true })

    return () => {
      osservatore.disconnect()
      window.removeEventListener('scroll', viaScorrendo, { capture: true })
    }
  }, [g])

  return g ? (g.modale ? <DialogAnteprima carta={g} /> : <AnteprimaCarta key={`${g.cardNo}-${g.retro}`} cardNo={g.cardNo} ancora={g.ancora} retro={g.retro} />) : null
}

/**
 * L'aggancio dell'anteprima, condiviso da chi la mostra: il pool, la riga del
 * mazzo e il ritratto del Leader.
 *
 * La parte delicata è il ritardo prima di aprire — senza, scorrendo si
 * aprirebbe un pannello per ogni carta che passa sotto il cursore — e il timer
 * da spegnere quando il componente sparisce.
 *
 * `agganci` restituisce anche `onFocus`/`onBlur`: le abilità di una carta nel
 * costruttore non si leggono da nessun'altra parte, e legarle al solo mouse le
 * renderebbe irraggiungibili da tastiera.
 */
export function useAnteprima() {
  const attesa = useRef<ReturnType<typeof setTimeout> | null>(null)

  const smetti = useCallback(() => {
    if (attesa.current) clearTimeout(attesa.current)
    if (!guardata?.modale) mostra(null)
  }, [])

  const guarda = useCallback((cardNo: string, elemento: HTMLElement, retro: boolean) => {
    if (attesa.current) clearTimeout(attesa.current)
    const ancora = elemento.getBoundingClientRect()
    attesa.current = setTimeout(() => {
      if (document.contains(elemento)) mostra({ cardNo, ancora, retro, elemento })
    }, RITARDO)
  }, [])

  // Se il componente sparisce mentre il timer corre — cambio Leader, ricerca
  // che svuota la griglia, carta tolta dal mazzo — il pannello resterebbe
  // aperto su una carta che non c'è più.
  useEffect(() => () => {
    if (attesa.current) clearTimeout(attesa.current)
    mostra(null)
  }, [])

  return useCallback(
    (cardNo: string, retro = false) => ({
      onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerType === 'mouse') guarda(cardNo, e.currentTarget, retro)
      },
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerType !== 'mouse') smetti()
      },
      onFocus: (e: React.FocusEvent<HTMLElement>) => {
        if (e.currentTarget.matches(':focus-visible')) guarda(cardNo, e.currentTarget, retro)
      },
      onPointerLeave: smetti,
      onPointerCancel: smetti,
      onBlur: smetti,
    }),
    [guarda, smetti],
  )
}
