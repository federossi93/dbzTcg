'use client'

import { useRouter } from 'next/navigation'
import Tendina, { Freccia } from '@/components/Tendina'
import { useTesti } from '@/lib/lingua'

type Option = { code: string; name: string }

export default function SetSelector({ sets, current }: { sets: Option[]; current: string }) {
  const router = useRouter()
  const t = useTesti()

  // Un set senza stampe FRONT (es. EVENT) resta fuori da `sets` (listSets), ma
  // la sua pagina esiste ed e' raggiungibile via URL diretto. Il pulsante deve
  // comunque dire il vero su cosa si sta guardando, quindi ripiega sul codice
  // nudo invece di mostrare la prima voce della lista.
  // «Tutte le espansioni» è una voce d'interfaccia, non un set di Bandai: il
  // nome vive nel dizionario e cambia lingua; il codice TUTTE no.
  const opzioni = [{ code: 'TUTTE', name: t.catalogo.tutte }, ...sets]
  const attuale = opzioni.find((s) => s.code === current)

  return (
    <div>
      <span className="font-display mb-1.5 block text-xs uppercase tracking-[0.14em] text-[var(--color-text-dim)]">
        {t.catalogo.espansione}
      </span>
      <Tendina
        etichetta={t.catalogo.espansione}
        pulsante={(aperta) => (
          <span className="flex w-full min-w-64 items-center justify-between gap-4 px-4 py-2.5">
            <span className="truncate">
              <span className="font-display font-semibold tracking-[0.08em] text-[var(--color-accent)]">
                {current}
              </span>
              {attuale ? (
                <span className="ml-2 text-sm text-[var(--color-text-secondary)]">{attuale.name}</span>
              ) : null}
            </span>
            <Freccia aperta={aperta} />
          </span>
        )}
      >
        {(chiudi) =>
          opzioni.map((s) => (
            <li key={s.code} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={s.code === current}
                onClick={() => {
                  chiudi()
                  router.push(`/espansioni/${s.code.toLowerCase()}`)
                }}
                className={`flex w-full items-baseline gap-3 px-4 py-2 text-left hover:bg-[var(--color-surface-3)] focus:bg-[var(--color-surface-3)] focus:outline-none ${
                  s.code === current ? 'bg-[var(--color-accent-soft)]' : ''
                }`}
              >
                <span
                  className={`font-display w-16 shrink-0 font-semibold tracking-[0.08em] ${
                    s.code === current ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-muted)]'
                  }`}
                >
                  {s.code}
                </span>
                <span className="truncate text-sm text-[var(--color-text-secondary)]">{s.name}</span>
              </button>
            </li>
          ))
        }
      </Tendina>
    </div>
  )
}
