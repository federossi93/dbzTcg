'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Tendina, { Freccia } from '@/components/Tendina'
import { useImpostaLingua, useLingua, useTesti, type Lingua } from '@/lib/lingua'

const LINGUE: { codice: Lingua; sigla: string; nome: string }[] = [
  { codice: 'it', sigla: 'IT', nome: 'Italiano' },
  { codice: 'en', sigla: 'EN', nome: 'English' },
]

export default function NavBar() {
  const lingua = useLingua()
  const impostaLingua = useImpostaLingua()
  const t = useTesti()
  const percorso = usePathname()
  const suEspansioni = percorso.startsWith('/espansioni')
  const suDecks = percorso.startsWith('/decks')

  return (
    <div className="border-b-2 border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text)]">
      {/* Su mobile le sezioni occupano una seconda riga per non allargare
          il viewport. Su desktop la navigazione resta centrata nella barra. */}
      <div className="shell grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-5 md:grid-cols-[1fr_auto_1fr] md:gap-6">
        <Link href="/espansioni/fb01" className="font-display justify-self-start text-2xl tracking-[0.06em]">
          <span className="mr-2 rounded-lg bg-[var(--color-accent)] px-2.5 py-1.5 font-semibold">DBZ</span>
          FUSION<span className="text-[var(--color-accent)]">WORLD</span>
        </Link>

        <nav aria-label={t.nav.sezioni} className="col-span-2 row-start-2 justify-self-center md:col-span-1 md:col-start-2 md:row-start-1">
          <ul className="font-display flex gap-2 text-lg uppercase tracking-[0.12em]">
            <li>
              {/* La pagina in cui ci si trova si dichiara in tre modi che si
                  rinforzano: `aria-current` per chi non vede, il colore acceso,
                  e la barra sotto. Il solo colore non bastava a distinguerla. */}
              <Link
                href="/espansioni/fb01"
                aria-current={suEspansioni ? 'page' : undefined}
                className={`block border-b-2 px-3 pb-1.5 transition ${
                  suEspansioni
                    ? 'border-[var(--color-accent)] text-[var(--color-text)]'
                    : 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {t.nav.espansioni}
              </Link>
            </li>
            <li>
              <Link
                href="/decks"
                aria-current={suDecks ? 'page' : undefined}
                className={`block border-b-2 px-3 pb-1.5 transition ${
                  suDecks
                    ? 'border-[var(--color-accent)] text-[var(--color-text)]'
                    : 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {t.nav.decks}
              </Link>
            </li>
          </ul>
        </nav>

        <div className="col-start-2 row-start-1 justify-self-end md:col-start-3">
        {/* Decide la lingua di tutta l'applicazione, interfaccia e testi
            delle carte. La scheda ha lo stesso comando perché, essendo una
            modale, copre questa barra e la rende inerte: è lo stesso stato,
            non un secondo. */}
        <Tendina
          etichetta={t.nav.lingua}
          larghezzaLista="w-40"
          pulsante={(aperta) => (
            <span className="font-display flex items-center gap-2 px-3 py-2 text-sm tracking-[0.14em]">
              {LINGUE.find((l) => l.codice === lingua)?.sigla}
              <Freccia aperta={aperta} />
            </span>
          )}
        >
          {(chiudi) =>
            LINGUE.map((l) => (
              <li key={l.codice} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={l.codice === lingua}
                  onClick={() => {
                    chiudi()
                    impostaLingua(l.codice)
                  }}
                  className={`flex w-full items-baseline gap-3 px-3 py-2 text-left hover:bg-[var(--color-surface-3)] focus:bg-[var(--color-surface-3)] focus:outline-none ${
                    l.codice === lingua ? 'bg-[var(--color-accent-soft)]' : ''
                  }`}
                >
                  <span
                    className={`font-display w-7 shrink-0 font-semibold tracking-[0.08em] ${
                      l.codice === lingua ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {l.sigla}
                  </span>
                  <span className="text-sm text-[var(--color-text-secondary)]">{l.nome}</span>
                </button>
              </li>
            ))
          }
        </Tendina>
        </div>
      </div>
    </div>
  )
}
