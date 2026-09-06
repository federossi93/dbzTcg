'use client'

import Image from 'next/image'
import { useMemo, useState } from 'react'
import { puoAggiungere, type CartaPool, type Mazzo } from '@/lib/mazzo'
import { DettagliCarta, useAnteprima } from '@/components/AnteprimaCarta'
import { TIPI_CARTA } from '@/lib/etichette'
import { useTesti } from '@/lib/lingua'
import type { CartaDelPool } from '@/lib/queries/mazzo'
import { COSTI, FILTRI_POOL_VUOTI, TIPI_POOL, filtraPool, ordinaPool, type FiltriPool } from '@/lib/pool'

/**
 * Il pool che il Leader consente, a sinistra. Ogni carta chiede a
 * `puoAggiungere` se si può: quando la risposta è una stringa, il pulsante è
 * spento e **quella stringa è il `title`**. Il motivo si legge, non si indovina.
 */
export default function PoolCarte({
  mazzo,
  pool,
  errore,
  coloreLeader,
  onAggiungi,
}: {
  mazzo: Mazzo
  pool: CartaDelPool[] | null
  errore: boolean
  coloreLeader: string | null
  onAggiungi: (cardNo: string) => void
}) {
  const [filtri, setFiltri] = useState<FiltriPool>(FILTRI_POOL_VUOTI)
  const t = useTesti()
  const agganci = useAnteprima()

  const perNumero = useMemo(
    () => new Map<string, CartaPool>((pool ?? []).map((c) => [c.cardNo, c])),
    [pool],
  )

  // L'ordinamento si fa una volta sull'intero pool, non a ogni filtrata: il
  // filtro conserva l'ordine di ciò che gli passi.
  const ordinato = useMemo(() => (pool ? ordinaPool(pool) : []), [pool])
  const visibili = useMemo(() => filtraPool(ordinato, filtri), [ordinato, filtri])

  /** Una pastiglia già premuta si spegne: è come si azzera un singolo filtro. */
  function commuta<K extends 'costi' | 'tipi'>(chiave: K, valore: FiltriPool[K][number]) {
    setFiltri((f) => {
      const lista = f[chiave] as FiltriPool[K][number][]
      return { ...f, [chiave]: lista.includes(valore) ? lista.filter((v) => v !== valore) : [...lista, valore] }
    })
  }

  const attivi = filtri.costi.length + filtri.tipi.length

  if (errore) {
    return (
      <p className="mt-8 text-[var(--color-text-muted)]">
        {t.costruttore.errorePool}
      </p>
    )
  }

  if (!pool) {
    return <p className="mt-8 text-[var(--color-text-muted)]">{t.costruttore.carico}</p>
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--color-border)] pt-6">
        <input
          type="text"
          value={filtri.query}
          onChange={(e) => setFiltri((f) => ({ ...f, query: e.target.value }))}
          placeholder={t.costruttore.cercaPool}
          aria-label={t.costruttore.cercaPoolAria}
          className="w-full max-w-sm rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-faint)] focus:border-[var(--color-accent)] focus:outline-none"
        />
        <span className="font-display text-sm tracking-[0.08em] text-[var(--color-text-muted)]">
          {t.costruttore.giocabili(visibili.length)}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Gruppo etichetta={t.costruttore.filtroTipo}>
          {TIPI_POOL.map((tipo) => (
            <button
              key={tipo}
              type="button"
              className="chip"
              aria-pressed={filtri.tipi.includes(tipo)}
              onClick={() => commuta('tipi', tipo)}
            >
              {TIPI_CARTA[tipo] ?? tipo}
            </button>
          ))}
        </Gruppo>

        <Gruppo etichetta={t.costruttore.filtroCosto}>
          {COSTI.map((costo) => (
            <button
              key={costo}
              type="button"
              className="chip !px-3"
              aria-pressed={filtri.costi.includes(costo)}
              onClick={() => commuta('costi', costo)}
            >
              {costo}
            </button>
          ))}
        </Gruppo>

        {attivi > 0 ? (
          <button
            type="button"
            onClick={() => setFiltri((f) => ({ ...FILTRI_POOL_VUOTI, query: f.query }))}
            className="font-display text-xs uppercase tracking-[0.12em] text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
          >
            {t.costruttore.azzeraFiltri} ({attivi})
          </button>
        ) : null}
      </div>

      <ul className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-5">
        {visibili.map((c) => {
          const esito = puoAggiungere(mazzo, c, coloreLeader, perNumero)
          const quante = mazzo.carte[c.cardNo] ?? 0
          return (
            <li key={c.cardNo} className="relative">
              <button
                type="button"
                // `aria-disabled` e non `disabled`: un pulsante disabilitato
                // non emette eventi del mouse e non riceve il focus, quindi
                // proprio le carte già al massimo — quelle che vuoi
                // ricontrollare — resterebbero senza anteprima e il motivo del
                // rifiuto sarebbe irraggiungibile da tastiera.
                aria-disabled={esito !== true}
                // Anche sul focus e non solo sull'hover: nel pool le abilità
                // non si leggono da nessun'altra parte, e lasciarle al solo
                // mouse le renderebbe irraggiungibili da tastiera.
                {...agganci(c.cardNo)}
                onClick={() => esito === true && onAggiungi(c.cardNo)}
                title={esito === true ? t.costruttore.aggiungi(c.nome) : t.regole.motivo(esito)}
                className="block w-full text-left aria-disabled:cursor-not-allowed"
              >
                <span
                  className={`relative block aspect-[63/88] w-full overflow-hidden rounded-lg bg-[var(--color-placeholder)] ring-1 transition ${
                    esito === true
                      ? 'ring-[var(--color-border)] hover:ring-[var(--color-accent)]'
                      : 'opacity-40 ring-[var(--color-border)]'
                  }`}
                >
                  {c.immagine ? (
                    <Image
                      src={c.immagine}
                      alt={`${c.cardNo} ${c.nome}`}
                      fill
                      sizes="(max-width: 640px) 30vw, 200px"
                      quality={70}
                      className="object-cover"
                    />
                  ) : null}
                  {quante > 0 ? (
                    <span className="font-display absolute right-1 top-1 rounded bg-[var(--color-accent)] px-1.5 py-0.5 text-xs font-semibold text-black">
                      {quante}×
                    </span>
                  ) : null}
                </span>
                <span className="font-display mt-1.5 block truncate text-xs tracking-[0.06em] text-[var(--color-text-muted)]">
                  {c.cardNo}
                  {esito !== true && esito.regola === 'copie' ? t.costruttore.alMassimo : ''}
                </span>
              </button>
              <DettagliCarta cardNo={c.cardNo} className="absolute bottom-6 right-0 bg-[var(--color-surface)]/95 ring-1 ring-[var(--color-border-strong)]" />
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Etichetta a sinistra, pastiglie a destra: lo stesso schema del catalogo. */
function Gruppo({ etichetta, children }: { etichetta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-display text-xs uppercase tracking-[0.14em] text-[var(--color-text-dim)]">
        {etichetta}
      </span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  )
}
