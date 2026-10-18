'use client'

import Image from 'next/image'
import { useState } from 'react'
import { useTesti } from '@/lib/lingua'
import { COLORI } from '@/lib/mazzo'
import type { CartaDelPool } from '@/lib/queries/mazzo'

const PALLINO: Record<string, string> = {
  Red: '#d8342c',
  Blue: '#2f7fd4',
  Green: '#35a35a',
  Yellow: '#e8c020',
  Black: '#2b3038',
}

/** Il passo 1: la colonna destra ospita i Leader. */
export default function ScegliLeader({
  leader,
  scelto,
  onScegli,
  onAnnulla,
  attesa,
}: {
  leader: CartaDelPool[]
  scelto: string
  onScegli: (cardNo: string) => void
  onAnnulla: (() => void) | null
  attesa: string | null
}) {
  const [colore, setColore] = useState<string | null>(null)
  const t = useTesti()
  // FP-030 gioca in tutti i colori: nessun filtro deve nasconderlo.
  const visibili = colore ? leader.filter((l) => l.colore === colore || l.colore === 'ALL') : leader

  return (
    <div className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4">
      <div className="flex items-center gap-3">
        <h2 className="font-display shrink-0 text-xs uppercase tracking-[0.16em] text-[var(--color-text-secondary)]">
          {t.costruttore.leader}
        </h2>
        <span aria-hidden="true" className="h-px flex-1 bg-[var(--color-border-strong)]" />
        {onAnnulla ? (
          <button
            type="button"
            onClick={onAnnulla}
            className="font-display shrink-0 text-xs uppercase tracking-[0.12em] text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
          >
            {t.costruttore.annulla}
          </button>
        ) : (
          <span className="font-display shrink-0 text-sm text-[var(--color-text-muted)]">{visibili.length}</span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {COLORI.map((c) => (
          <button
            key={c}
            type="button"
            className="chip !px-2 !py-1.5"
            aria-pressed={colore === c}
            onClick={() => setColore(colore === c ? null : c)}
          >
            <span className="chip-dot" style={{ background: PALLINO[c] }} />
            {c}
          </button>
        ))}
      </div>

      {attesa ? <p className="mt-3 text-xs text-[var(--color-text-muted)]">{attesa}</p> : null}

      <ul className={`mt-4 grid grid-cols-3 gap-2 ${attesa ? 'opacity-40' : ''}`}>
        {visibili.map((l) => (
          <li key={l.cardNo}>
            <button
              type="button"
              onClick={() => onScegli(l.cardNo)}
              disabled={attesa !== null}
              title={attesa ?? `${l.nome} — ${l.cardNo}`}
              aria-current={l.cardNo === scelto ? 'true' : undefined}
              className={`block w-full overflow-hidden rounded transition focus:outline-none ${
                l.cardNo === scelto
                  ? 'ring-2 ring-[var(--color-accent)]'
                  : 'ring-1 ring-[var(--color-border)] hover:ring-[var(--color-accent)] focus:ring-[var(--color-accent)]'
              }`}
            >
              <span className="relative block aspect-[63/88] w-full bg-[var(--color-placeholder)]">
                {l.immagine ? (
                  <Image src={l.immagine} alt={`${l.cardNo} ${l.nome}`} fill sizes="100px" quality={85} className="object-cover" />
                ) : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
