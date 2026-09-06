'use client'

import { useTesti } from '@/lib/lingua'
import type { ColonnaCurva } from '@/lib/statistiche'

/**
 * La curva dei costi: quante carte per ogni costo, Battle sotto ed Extra
 * sopra nella stessa colonna.
 *
 * Le due parti impilate e non affiancate perché quello che conta è l'altezza
 * totale — quante carte giochi a quel costo — e la divisione è un dettaglio
 * dentro quel totale.
 */
export default function Curva({ colonne }: { colonne: ColonnaCurva[] }) {
  const t = useTesti()
  if (colonne.length === 0) return null

  const massimo = Math.max(...colonne.map((c) => c.battle + c.extra))

  return (
    <div>
      <div className="flex items-center gap-3">
        <h2 className="font-display shrink-0 text-xs uppercase tracking-[0.16em] text-[var(--color-text-secondary)]">
          {t.costruttore.curva}
        </h2>
        <span aria-hidden="true" className="h-px flex-1 bg-[var(--color-border-strong)]" />
      </div>

      <div className="mt-3 flex items-end gap-2">
        {colonne.map(({ costo, battle, extra }) => {
          const totale = battle + extra
          const alta = (n: number) => (massimo ? Math.round((n / massimo) * 64) : 0)
          return (
            <div key={costo} className="flex max-w-[36px] flex-1 flex-col items-center gap-1">
              <span className="font-display text-[10px] text-[var(--color-text-muted)]">{totale || ''}</span>
              {/* Nessun fondo dietro la barra: con un contenitore colorato una
                  colonna vuota sembrava piena, che è l'opposto di quello che
                  una curva deve raccontare. Il posto lo tiene la riga sotto. */}
              <span className="flex w-full flex-col justify-end" style={{ height: 64 }}>
                <span className="w-full rounded-t-sm bg-[var(--color-accent)]" style={{ height: alta(extra) }} />
                <span
                  className={`w-full bg-[var(--color-text-dim)] ${extra === 0 ? 'rounded-t-sm' : ''}`}
                  style={{ height: alta(battle) }}
                />
              </span>
              <span
                className={`font-display w-full rounded-sm text-center text-[10px] ${
                  totale > 0
                    ? 'bg-[var(--color-surface-3)] text-[var(--color-text-muted)]'
                    : 'text-[var(--color-text-faint)]'
                }`}
              >
                {costo}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
