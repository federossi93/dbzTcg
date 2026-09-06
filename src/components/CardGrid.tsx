import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import CardTile from '@/components/CardTile'
import { useTesti } from '@/lib/lingua'
import type { Printing } from '@/lib/queries/cards'

// Il Release Event Pack non ha zero carte: il sito ufficiale si rifiuta di
// elencarlo (troppi risultati per la sua ricerca). "Nessuna carta in questa
// espansione" per questo set specifico direbbe il contrario del vero, quindi
// merita un messaggio distinto da quello di un set genuinamente vuoto.
const SET_NON_ENUMERABILI = new Set(['EVENT'])

/**
 * Quante stampe montare per volta.
 *
 * Su «Tutte» sono 3.341, e montarle tutte insieme costava NOVE SECONDI in cui
 * la griglia era già disegnata ma nessun click funzionava: React doveva ancora
 * idratare un riquadro alla volta.
 *
 * 60 e non 120: a schermo intero se ne vedono due dozzine, 60 sono già due
 * schermate e mezzo, e il costo si paga a ogni tasto della ricerca quando i
 * risultati cambiano — misurato sul tasto peggiore, 289 ms contro 526.
 *
 * I filtri continuano a lavorare sull'insieme intero — questo taglia solo
 * quanto si MONTA, non quanto si cerca — quindi conteggi e risultati non
 * cambiano di una virgola.
 */
const PAGINA = 60

/**
 * `printings` sono le stampe da mostrare, `totale` quelle che il set contiene:
 * servono entrambe perché "vuoto" ha due cause diverse — il set non ha carte,
 * oppure i filtri non ne lasciano passare nessuna — e il messaggio giusto è
 * l'unica cosa che dice al visitatore cosa fare dopo.
 */
export default function CardGrid({
  printings,
  totale,
  setCode,
  query,
  chiave,
  onDettagli,
}: {
  printings: Printing[]
  totale: number
  setCode: string
  query: string
  /** Cambia quando cambiano i filtri: la paginazione riparte dall'alto. */
  chiave: string
  onDettagli: (printing: Printing) => void
}) {
  // Nessun 'use client' qui: il file è importato da CardBrowser, che ce l'ha,
  // quindi fa già parte del bundle client e gli hook vi funzionano.
  const t = useTesti()
  const [quante, setQuante] = useState(PAGINA)
  const sentinella = useRef<HTMLLIElement>(null)
  const griglia = useRef<HTMLUListElement>(null)

  /**
   * Cambiando filtro la paginazione riparte, e la griglia torna in cima anche
   * a schermo: restare a metà pagina dopo un filtro significa guardare un
   * punto che non vuol più dire niente, e per giunta la sentinella si
   * troverebbe già in vista e caricherebbe subito una pagina di troppo.
   *
   * Un effetto su `chiave` e non una `key` sul componente: la `key` lo
   * RIMONTA, e rimontare 120 riquadri a ogni tasto della ricerca costava 700
   * ms di thread bloccato. Azzerare uno stato non costa niente, e i riquadri
   * memoizzati sopravvivono.
   *
   * Lo scorrimento si muove solo se si è scesi sotto la griglia: al primo
   * caricamento, e filtrando dall'alto, non salta niente.
   */
  useEffect(() => {
    setQuante(PAGINA)
    const alto = griglia.current?.offsetTop ?? 0
    if (window.scrollY > alto) window.scrollTo({ top: alto })
  }, [chiave])

  /**
   * Una pagina in più quando la sentinella in fondo entra in vista, con un
   * margine che la anticipa di uno schermo: così le carte ci sono già quando
   * ci arrivi, e lo scorrimento non si interrompe mai.
   *
   * Lo stato riparte da solo a ogni cambio di filtro perché `CardBrowser`
   * cambia la `key` di questo componente: spuntare una carta come posseduta,
   * che i filtri non li tocca, NON fa ricominciare da capo.
   */
  useEffect(() => {
    const bersaglio = sentinella.current
    if (!bersaglio) return
    const osservatore = new IntersectionObserver(
      ([voce]) => {
        if (voce?.isIntersecting) setQuante((q) => q + PAGINA)
      },
      { rootMargin: '800px' },
    )
    osservatore.observe(bersaglio)
    return () => osservatore.disconnect()
  }, [quante, printings.length])

  if (totale === 0) {
    if (SET_NON_ENUMERABILI.has(setCode)) {
      return (
        <p className="mt-10 text-[var(--color-text-muted)]">
          {t.catalogo.vuotoNonEnumerabile}
        </p>
      )
    }
    return <p className="mt-10 text-[var(--color-text-muted)]">{t.catalogo.vuotoEspansione}</p>
  }

  if (printings.length === 0) {
    return (
      <p className="mt-10 text-[var(--color-text-muted)]">
        {query.trim() ? t.catalogo.vuotoRicerca(query.trim()) : t.catalogo.vuotoFiltri}
        {/* Da un set, zero risultati non vuol dire che la carta non esiste:
            34 carte «Broly» stanno in 10 set e nessuna in FB01. Il link porta
            la stessa query sul catalogo completo. Su TUTTE non c'è un
            «altrove» più grande, quindi niente link. */}
        {query.trim() && setCode !== 'TUTTE' ? (
          <>
            {' '}
            <Link
              href={`/espansioni/tutte?q=${encodeURIComponent(query.trim())}`}
              className="text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
            >
              {t.catalogo.cercaOvunque}
            </Link>
          </>
        ) : null}
      </p>
    )
  }

  const montate = printings.slice(0, quante)

  return (
    <ul ref={griglia} className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {montate.map((printing) => (
        <CardTile
          key={`${printing.card.cardNo}${printing.image.variant}`}
          printing={printing}
          onDettagli={onDettagli}
        />
      ))}
      {/* La sentinella occupa una cella della griglia e non si vede: quando
          entra in vista arriva la pagina successiva. Sparisce quando non c'è
          più niente da montare, e con lei l'osservatore. */}
      {quante < printings.length ? <li ref={sentinella} aria-hidden="true" className="h-1" /> : null}
    </ul>
  )
}
