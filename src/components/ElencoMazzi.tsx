'use client'

import Link from 'next/link'
import Image from 'next/image'
import { ImageOff, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTesti } from '@/lib/lingua'
import { creaMazzo, eliminaMazzo, useMazzi } from '@/lib/mazzi'
import { MIN_CARTE, problemi, totaleCarte } from '@/lib/mazzo'
import type { Leader } from '@/lib/queries/mazzo'

export default function ElencoMazzi({ leader }: { leader: Pick<Leader, 'cardNo' | 'nome' | 'immagine'>[] }) {
  const router = useRouter()
  const mazzi = useMazzi()
  const t = useTesti()

  function nuovo() {
    const m = creaMazzo('Mazzo senza nome')
    router.push(`/decks/${m.id}`)
  }

  return (
    <div className="shell pt-10 pb-20">
      <span className="font-display text-sm uppercase tracking-[0.22em] text-[var(--color-accent)]">{t.decks.occhiello}</span>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-6 text-[var(--color-text)]">
        <h1 className="font-display text-4xl font-semibold tracking-[0.02em]">{t.decks.titolo}</h1>
        <button type="button" onClick={nuovo} className="chip !px-4 !py-2.5">
          {t.decks.nuovo}
        </button>
      </div>

      {mazzi.length === 0 ? (
        // Un invito, non una tabella vuota: qui non c'è niente da leggere,
        // c'è qualcosa da fare.
        <p className="mt-10 text-[var(--color-text-muted)]">
          {t.decks.vuoto}
        </p>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {mazzi.map((m) => {
            const mancanze = problemi(m)
            const scelto = leader.find((l) => l.cardNo === m.leader)
            return (
              <li
                key={m.id}
                className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/decks/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-accent)]">
                    <span className="relative flex aspect-[63/88] w-20 shrink-0 items-center justify-center overflow-hidden rounded bg-[var(--color-placeholder)] ring-1 ring-[var(--color-border-strong)] lg:w-24">
                      {scelto?.immagine ? (
                        <Image src={scelto.immagine} alt={`${scelto.cardNo} ${scelto.nome}`} fill sizes="(min-width: 1024px) 96px, 80px" quality={85} className="object-contain" />
                      ) : (
                        <ImageOff size={28} aria-hidden="true" className="text-[var(--color-text-faint)]" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="font-display block break-words text-xl leading-snug font-semibold text-[var(--color-text)]">
                        {m.nome}
                      </span>
                      <span className="mt-2 block break-words text-sm text-[var(--color-text-secondary)]">
                        {scelto?.nome ?? (m.leader || t.decks.senzaLeader)}
                      </span>
                      {scelto ? <span className="font-display mt-0.5 block text-xs text-[var(--color-text-muted)]">{scelto.cardNo}</span> : null}
                      <span className="font-display mt-2 block text-sm text-[var(--color-text-muted)]">
                        {totaleCarte(m)} / {MIN_CARTE}
                      </span>
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => confirm(t.decks.confermaElimina(m.nome)) && eliminaMazzo(m.id)}
                    aria-label={t.decks.elimina(m.nome)}
                    title={t.decks.elimina(m.nome)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[var(--color-text-faint)] hover:bg-[var(--color-surface-3)] hover:text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </div>
                <p
                  className={`font-display mt-3 text-xs uppercase tracking-[0.12em] ${
                    mancanze.length === 0 ? 'text-[#3ddc84]' : 'text-[var(--color-text-dim)]'
                  }`}
                >
                  {mancanze.length === 0 ? t.decks.legale : t.regole.problema(mancanze[0]!)}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
