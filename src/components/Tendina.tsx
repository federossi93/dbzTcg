'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * La meccanica di una tendina: apertura, chiusura con Esc, chiusura quando il
 * focus esce, navigazione con le frecce e ritorno del focus al pulsante.
 *
 * Vive qui perche i due selettori del catalogo — espansione e lingua — la
 * usano identica, e riscriverla la seconda volta significava rifare gli stessi
 * errori: la prima freccia che apriva senza entrare nella lista, e Esc che
 * lasciava cadere il focus sul <body>.
 *
 * Le opzioni sono bottoni veri con `role="option"`: basta spostare il focus fra
 * fratelli, senza un array di ref da tenere allineato alla lista.
 */
export default function Tendina({
  etichetta,
  pulsante,
  larghezzaLista = 'w-full',
  children,
}: {
  /** Nome del controllo per chi non vede la tendina. */
  etichetta: string
  /** Contenuto del pulsante, dato lo stato di apertura. */
  pulsante: (aperta: boolean) => React.ReactNode
  larghezzaLista?: string
  /** Le opzioni. `chiudi` va chiamata quando se ne sceglie una. */
  children: (chiudi: () => void) => React.ReactNode
}) {
  const [aperta, setAperta] = useState(false)
  const bottone = useRef<HTMLButtonElement>(null)
  const contenitore = useRef<HTMLDivElement>(null)
  // Da quale estremo entrare nella lista quando la si apre con una freccia.
  // La <ul> non esiste ancora quando il tasto viene premuto, quindi il focus
  // va rimandato al render successivo: senza, la prima freccia apriva soltanto
  // e ne serviva una seconda per entrare.
  const entrataDa = useRef<'primo' | 'ultimo' | null>(null)

  const voci = () => [...(contenitore.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])]

  useEffect(() => {
    if (!aperta || !entrataDa.current) return
    const lista = voci()
    const bersaglio = entrataDa.current === 'primo' ? lista[0] : lista[lista.length - 1]
    entrataDa.current = null
    bersaglio?.focus()
  }, [aperta])

  // Chiudendo, il focus deve tornare al pulsante: lasciarlo cadere sul <body>
  // fa ricominciare la navigazione da capo.
  function chiudi() {
    setAperta(false)
    bottone.current?.focus()
  }

  return (
    <div
      ref={contenitore}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape') return chiudi()
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
        e.preventDefault()
        const daPrimo = e.key === 'ArrowDown'
        if (!aperta) {
          entrataDa.current = daPrimo ? 'primo' : 'ultimo'
          return setAperta(true)
        }
        const lista = voci()
        if (lista.length === 0) return
        const corrente = lista.indexOf(document.activeElement as HTMLButtonElement)
        const passo = daPrimo ? 1 : -1
        const prossimo =
          corrente < 0 ? (daPrimo ? 0 : lista.length - 1) : (corrente + passo + lista.length) % lista.length
        lista[prossimo]!.focus()
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setAperta(false)
      }}
    >
      <button
        ref={bottone}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={aperta}
        aria-label={etichetta}
        onClick={() => setAperta((a) => !a)}
        className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-left transition hover:border-[var(--color-accent)] focus:border-[var(--color-accent)] focus:outline-none"
      >
        {pulsante(aperta)}
      </button>

      {aperta ? (
        <ul
          role="listbox"
          aria-label={etichetta}
          className={`absolute right-0 z-20 mt-2 max-h-80 overflow-auto rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-2)] py-1 shadow-2xl shadow-black/50 ${larghezzaLista}`}
        >
          {children(() => setAperta(false))}
        </ul>
      ) : null}
    </div>
  )
}

/** Freccia del pulsante, che si gira quando la tendina e aperta. */
export function Freccia({ aperta }: { aperta: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`size-4 shrink-0 text-[var(--color-text-muted)] transition-transform ${aperta ? 'rotate-180' : ''}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}
