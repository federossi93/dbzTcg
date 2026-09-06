'use client'

import Image from 'next/image'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { urlCardmarket } from '@/lib/cardmarket'
import { commutaPossesso, idStampa, usePosseduta } from '@/lib/collezione'
import { altArtLabel, TIPI_CARTA } from '@/lib/etichette'
import { useImpostaLingua, useLingua, useTesti } from '@/lib/lingua'
import RigheAbilita from '@/components/Abilita'
import { chiedi } from '@/components/AnteprimaCarta'
import type { SchedaCarta } from '@/lib/queries/carta'
import type { Printing } from '@/lib/queries/cards'

/**
 * Intestazione di sezione: etichetta a sinistra, filo che corre fino al bordo
 * destro. Prima le sezioni erano separate solo da spazio bianco e da
 * un'etichetta da 12px in grigio scuro — leggibile solo se la cercavi.
 *
 * Il filo, e non una barra accento a sinistra: quella e gia il segno delle
 * righe di abilita, e riusarla per due cose diverse toglierebbe significato a
 * entrambe. `azioni` ospita il commutatore IT/EN senza spezzare la riga.
 */
function Sezione({
  titolo,
  azioni,
  children,
}: {
  titolo: string
  azioni?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="mt-8 first:mt-0">
      <div className="flex items-center gap-3">
        <h3 className="font-display shrink-0 text-xs uppercase tracking-[0.16em] text-[var(--color-text-secondary)]">
          {titolo}
        </h3>
        <span aria-hidden="true" className="h-px flex-1 bg-[var(--color-border-strong)]" />
        {azioni}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Dato({ etichetta, children }: { etichetta: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="font-display text-xs uppercase tracking-[0.14em] text-[var(--color-text-dim)]">
        {etichetta}
      </div>
      <div className="mt-0.5 text-[var(--color-text)]">{children}</div>
    </div>
  )
}

export default function CardDialog({
  printing,
  indice,
  totale,
  onNavigate,
  onClose,
  onTratto,
}: {
  printing: Printing | null
  indice: number
  totale: number
  onNavigate: (passo: -1 | 1) => void
  onClose: () => void
  onTratto: (nome: string) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const contenuto = useRef<HTMLDivElement>(null)
  // Dove è iniziato il click: selezionare testo dentro la scheda e rilasciare
  // sul backdrop non deve chiudere la modale.
  const iniziatoSulBackdrop = useRef(false)
  const [awakened, setAwakened] = useState(false)
  // La lingua non e stato di questa scheda: e la stessa che comanda la navbar.
  const italiano = useLingua() === 'it'
  const impostaLingua = useImpostaLingua()
  const t = useTesti()
  // Tutti gli hook prima di qualunque uscita anticipata: con la modale chiusa
  // `printing` è null, ma l'ordine degli hook deve restare identico fra un
  // render e l'altro.
  const id = printing ? idStampa(printing.card.cardNo, printing.image.variant) : ''
  const posseduta = usePosseduta(id)
  const [scheda, setScheda] = useState<SchedaCarta | null>(null)
  const [inCarico, setInCarico] = useState(false)

  // La scheda arriva da /api/carta quando la modale si apre. `chiedi` è la
  // stessa cache dell'anteprima del costruttore: una carta già guardata di là
  // non si richiede di qua, e viceversa.
  useEffect(() => {
    if (!printing) return
    let annullato = false
    setScheda(null)
    setInCarico(true)
    chiedi(printing.card.cardNo).then((s) => {
      if (annullato) return
      setScheda(s)
      setInCarico(false)
    })
    return () => {
      annullato = true
    }
  }, [printing])

  // `showModal()` non è replicabile in React: focus trap, inertizzazione del
  // resto della pagina, Esc e backdrop li dà il browser. Qui si sincronizza
  // solo l'apertura con lo stato.
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (printing) {
      setAwakened(false)
      if (contenuto.current) contenuto.current.scrollTop = 0
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [printing])

  if (!printing) return <dialog ref={ref} className="modale" onClose={onClose} />

  const { card, image, isAlternate, front, backImage } = printing
  // Solo i Leader hanno un retro: il fronte è la carta normale, il retro la
  // sua versione Awakened. Il testo del retro viene dalla scheda; la SUA
  // illustrazione dalla stampa, perché un'alt-art ha il proprio retro.
  const retro = scheda?.retro ?? null
  const giravolta = Boolean(retro && backImage?.localPath)
  const faccia = awakened && retro ? retro : scheda
  const illustrazione = awakened && backImage?.localPath ? backImage.localPath : image.localPath
  const nome = (awakened ? retro?.nome : null) ?? front?.name ?? '—'

  return (
    <dialog
      ref={ref}
      className="modale overflow-hidden open:flex open:flex-col"
      onClose={onClose}
      aria-labelledby="dettaglio-carta-nome"
      // Il click sul backdrop ha come bersaglio il <dialog> stesso: se il
      // bersaglio è un discendente, il click è sul contenuto e non chiude.
      onMouseDown={(e) => {
        iniziatoSulBackdrop.current = e.target === ref.current
      }}
      onClick={(e) => {
        if (e.target === ref.current && iniziatoSulBackdrop.current) onClose()
      }}
    >
      <div ref={contenuto} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6 sm:p-9">
        <div className="flex flex-col gap-9 md:flex-row">
          <div className="mx-auto w-full max-w-[360px] md:mx-0 md:w-[360px] md:shrink-0">
            <div className="relative aspect-[63/88] w-full overflow-hidden rounded-lg bg-[var(--color-placeholder)] ring-1 ring-[var(--color-border)]">
              {illustrazione ? (
                <Image
                  src={illustrazione}
                  alt={`${card.cardNo} ${nome}`}
                  fill
                  // Il dettaglio mostra il WebP locale a risoluzione piena:
                  // alcune varianti dell'ottimizzatore possono restare in attesa.
                  unoptimized
                  loading="eager"
                  className="object-cover"
                />
              ) : null}

              {giravolta ? (
                <button
                  type="button"
                  onClick={() => setAwakened((a) => !a)}
                  className="azione-carta absolute bottom-3 right-3"
                  aria-label={t.carta.giraAria(awakened)}
                  title={t.carta.giraTitolo(awakened)}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20.5 9A8.5 8.5 0 0 0 5.2 6.6L3.5 8.5" />
                    <path d="M3.5 15A8.5 8.5 0 0 0 18.8 17.4l1.7-1.9" />
                    <path d="M3.5 4.2v4.3h4.3M20.5 19.8v-4.3h-4.3" />
                  </svg>
                </button>
              ) : null}
            </div>

            <button
              type="button"
              className="chip mt-3 w-full justify-center"
              aria-pressed={posseduta}
              onClick={() => commutaPossesso(id)}
            >
              {posseduta ? t.carta.nellaCollezione : t.carta.segnaPosseduta}
            </button>

            <a
              href={urlCardmarket(card.cardNo)}
              target="_blank"
              rel="noopener noreferrer"
              className="chip mt-1.5 w-full justify-center"
            >
              {t.carta.cardmarket}
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 4h6v6M20 4l-9 9" />
              </svg>
            </a>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-semibold tracking-[0.08em] text-[var(--color-text-secondary)]">
                {card.cardNo}
              </span>
              {card.rarity ? <span className={`rarity rarity-${card.rarity.toLowerCase()}`}>{card.rarity}</span> : null}
              {isAlternate ? <span className="alt-chip">{altArtLabel(image.variant)}</span> : null}
            </div>

            {/* Il nome è già in griglia: compare subito, senza aspettare la scheda. */}
            <h2 id="dettaglio-carta-nome" className="font-display mt-2 text-4xl leading-tight font-semibold">
              {nome}
            </h2>

            {faccia ? (
              <>
                <Sezione titolo={t.carta.statistiche}>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
                    <Dato etichetta={t.carta.tipo}>{TIPI_CARTA[card.cardType] ?? card.cardType}</Dato>
                    <Dato etichetta={t.carta.colore}>{faccia.colore ?? '—'}</Dato>
                    <Dato etichetta={t.carta.costo}>
                      {faccia.costo ?? '—'}
                      {faccia.costoSpecificato.length ? (
                        <span className="ml-1.5 text-[var(--color-text-muted)]">{faccia.costoSpecificato.join(' ')}</span>
                      ) : null}
                    </Dato>
                    <Dato etichetta={t.carta.potenza}>{faccia.potenza?.toLocaleString(t.locale, { useGrouping: 'always' }) ?? '—'}</Dato>
                    <Dato etichetta={t.carta.potenzaCombo}>{faccia.potenzaCombo?.toLocaleString(t.locale, { useGrouping: 'always' }) ?? '—'}</Dato>
                  </div>
                </Sezione>

                {faccia.tratti.length ? (
                  <Sezione titolo={t.carta.tratti}>
                    <div className="flex flex-wrap gap-1.5">
                      {faccia.tratti.map((nomeTratto) => (
                        <button
                          key={nomeTratto}
                          type="button"
                          onClick={() => onTratto(nomeTratto)}
                          title={t.carta.filtraTratto(nomeTratto)}
                          className="rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-2)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent)] hover:text-[var(--color-text)]"
                        >
                          {nomeTratto}
                        </button>
                      ))}
                    </div>
                  </Sezione>
                ) : null}

                {faccia.skills.length ? (
                  <Sezione
                    titolo={t.carta.abilita}
                    azioni={
                      /* Le traduzioni sono nostre, non ufficiali: l'originale
                         inglese deve restare raggiungibile senza cercarlo. */
                      <div className="flex shrink-0 gap-1">
                        <button type="button" className="chip !px-2 !py-1 !text-[11px]" aria-pressed={italiano} onClick={() => impostaLingua('it')}>
                          IT
                        </button>
                        <button type="button" className="chip !px-2 !py-1 !text-[11px]" aria-pressed={!italiano} onClick={() => impostaLingua('en')}>
                          EN
                        </button>
                      </div>
                    }
                  >
                    <RigheAbilita skills={faccia.skills} skillsIt={faccia.skillsIt} />
                  </Sezione>
                ) : null}

                {scheda?.ottenutaDa ? (
                  <Sezione titolo={t.carta.ottenutaDa}>
                    <p className="text-sm text-[var(--color-text-secondary)]">{scheda.ottenutaDa}</p>
                  </Sezione>
                ) : null}
              </>
            ) : (
              <p className="mt-8 text-sm text-[var(--color-text-muted)]">
                {inCarico ? t.carta.carico : t.carta.nonDisponibile}
              </p>
            )}
          </div>
        </div>
      </div>

      <nav aria-label={t.carta.navigazione} className="flex shrink-0 items-center justify-center gap-4 border-t border-[var(--color-border-strong)] bg-[var(--color-surface)] px-6 py-3">
        <button
          type="button"
          onClick={() => onNavigate(-1)}
          disabled={indice === 0}
          aria-label={t.carta.precedente}
          title={t.carta.precedente}
          className="chip size-11 justify-center !p-0 disabled:cursor-default disabled:opacity-30 disabled:hover:border-[var(--color-border-strong)] disabled:hover:text-[var(--color-text-muted)]"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <span aria-live="polite" aria-atomic="true" className="min-w-24 text-center text-sm tabular-nums text-[var(--color-text-secondary)]">
          {indice + 1} / {totale}
        </span>
        <button
          type="button"
          onClick={() => onNavigate(1)}
          disabled={indice >= totale - 1}
          aria-label={t.carta.successiva}
          title={t.carta.successiva}
          className="chip size-11 justify-center !p-0 disabled:cursor-default disabled:opacity-30 disabled:hover:border-[var(--color-border-strong)] disabled:hover:text-[var(--color-text-muted)]"
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </nav>

      <button
        type="button"
        onClick={onClose}
        aria-label={t.carta.chiudi}
        className="absolute right-3 top-3 rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-3)] hover:text-[var(--color-text)]"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
    </dialog>
  )
}
