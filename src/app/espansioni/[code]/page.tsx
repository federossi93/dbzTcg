import { notFound } from 'next/navigation'
import CardBrowser from '@/components/CardBrowser'
import { catalogoCompleto, getSetWithCards, listSets } from '@/lib/queries/cards'
import { testiServer } from '@/lib/testi/server'

/**
 * `tutte` è un codice riservato: la griglia di tutto il catalogo. Non può
 * collidere con un set vero — i codici di Bandai sono maiuscoli e la rotta
 * li normalizza, ma nessun set si chiama TUTTE.
 *
 * L'intestazione (titolo, conteggi, selettore) la rende CardBrowser: il
 * conteggio delle possedute vive in localStorage, quindi è client, e si
 * calcola dalle stampe — che CardBrowser riceve già. Renderla qui
 * significherebbe passargliele due volte.
 */
export default async function EspansionePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const [{ code }, { q: qGrezzo }] = await Promise.all([params, searchParams])
  // `?q=a&q=b` arriva come array: si prende la prima, non si fa esplodere
  // `normalizza` con un tipo che non si aspetta.
  const q = Array.isArray(qGrezzo) ? qGrezzo[0] : qGrezzo
  const tutte = code === 'tutte'
  const [printings, set, sets, t] = await Promise.all([
    tutte ? catalogoCompleto() : null,
    tutte ? null : getSetWithCards(code),
    listSets(),
    testiServer(),
  ])

  if (!tutte && !set) notFound()

  return (
    <div className="shell pt-10 pb-20">
      <span className="font-display text-sm uppercase tracking-[0.22em] text-[var(--color-accent)]">
        {t.catalogo.occhiello}
      </span>
      <CardBrowser
        printings={printings ?? set!.printings}
        setCode={set?.code ?? 'TUTTE'}
        set={set ? { code: set.code, name: set.name } : null}
        sets={sets}
        queryIniziale={q ?? ''}
      />
    </div>
  )
}
