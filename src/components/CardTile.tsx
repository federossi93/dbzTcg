'use client'

import { memo, useState } from 'react'
import Image from 'next/image'
import { Check, ExternalLink } from 'lucide-react'
import { urlCardmarket } from '@/lib/cardmarket'
import { commutaPossesso, idStampa, usePosseduta } from '@/lib/collezione'
import { altArtLabel } from '@/lib/etichette'
import { useTesti } from '@/lib/lingua'
import type { Printing } from '@/lib/queries/cards'

/**
 * `memo`, e non per eleganza: su «Tutte» i riquadri sono 3.341, e senza memo
 * OGNI setState della pagina — aprire una scheda, un tasto nella ricerca — li
 * ridisegnava tutti. Misurato: ~15 secondi di thread bloccato per aprire una
 * modale, quasi tutti dentro next/image che ricalcolava 3.341 volte le sue
 * props. Perché il memo regga, ogni prop deve essere stabile: `printing` lo è
 * (il payload non cambia identità fra i render) e il chiamante mantiene
 * `onDettagli` stabile finché non cambia l'elenco filtrato.
 */
function CardTile({ printing, onDettagli }: { printing: Printing; onDettagli: (p: Printing) => void }) {
  const { card, image, isAlternate } = printing
  const face = printing.front
  const id = idStampa(card.cardNo, image.variant)
  const posseduta = usePosseduta(id)
  const t = useTesti()
  // Le immagini arrivano pigramente scorrendo: senza un segno, un riquadro
  // che sta caricando è identico a uno che resterà vuoto.
  const [caricata, setCaricata] = useState(false)

  return (
    <li className="group">
      <div
        className={`relative aspect-[63/88] w-full overflow-hidden rounded-lg bg-[var(--color-placeholder)] transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--color-accent)] ${
          posseduta ? 'posseduta' : 'ring-1 ring-[var(--color-border)] group-hover:ring-[var(--color-accent)]'
        } ${image?.localPath && !caricata ? 'segnaposto' : ''}`}
      >
        <button
          type="button"
          onClick={() => onDettagli(printing)}
          aria-label={t.carta.dettagliDi(card.cardNo)}
          aria-haspopup="dialog"
          className="absolute inset-0 cursor-pointer rounded-lg focus-visible:outline-none"
        >
          {image?.localPath ? (
            <Image
              src={image.localPath}
              // Il nome non compare piu sotto la carta: e' leggibile
              // sull'illustrazione, ma qui resta l'unico posto in cui lo trova
              // chi l'illustrazione non la vede.
              alt={`${card.cardNo} ${face?.name ?? ''}${isAlternate ? ` (${altArtLabel(image.variant)})` : ''}`}
              onLoad={() => setCaricata(true)}
              fill
              // Deve rispecchiare le colonne reali della griglia: se `sizes` e
              // troppo generoso il browser scarica una variante piu grande del
              // necessario, vanificando il ridimensionamento.
              sizes="(min-width: 2000px) 280px, (min-width: 64rem) calc(15vw - 1.25rem), (min-width: 48rem) calc(22.5vw - 1.125rem), (min-width: 40rem) calc(30vw - 1rem), calc(45vw - 0.75rem)"
              quality={70}
              className="object-cover"
            />
          ) : null}
        </button>

        {/* Azioni sorelle del pulsante principale: nessun controllo annidato.
            Lo spazio tra i comandi lascia passare il click alla carta. */}
        <div className="pointer-events-none absolute bottom-2 right-2 flex gap-2 opacity-0 transition-opacity group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 [@media(hover:none)]:opacity-100">
          <button
            type="button"
            className="azione-carta pointer-events-auto !size-11"
            aria-pressed={posseduta}
            aria-label={posseduta ? t.carta.togliDallaCollezione : t.carta.segnaPossedutaAria}
            title={posseduta ? t.carta.nellaCollezione : t.carta.segnaPosseduta}
            onClick={() => commutaPossesso(id)}
          >
            <Check aria-hidden="true" className="size-5" />
          </button>
          {/* Un <a> e non un <button>: porta fuori dal sito, e come link
              risponde al tasto centrale e al ctrl-click come ci si aspetta. */}
          <a
            href={urlCardmarket(card.cardNo)}
            target="_blank"
            rel="noopener noreferrer"
            className="azione-carta pointer-events-auto !size-11"
            aria-label={t.carta.cardmarketDi(card.cardNo)}
            title={t.carta.cardmarket}
          >
            <ExternalLink aria-hidden="true" className="size-5" />
          </a>
        </div>
      </div>

      {/* Seriale e rarità si allineano ai due bordi della carta, così le
          colonne che ne nascono si leggono per scansione verticale invece di
          frastagliarsi al variare della lunghezza del seriale. */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="font-display shrink-0 text-sm font-semibold tracking-[0.08em] text-[var(--color-text-secondary)]">
          {card.cardNo}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {card.rarity ? (
            <span className={`rarity rarity-${card.rarity.toLowerCase()}`}>{card.rarity}</span>
          ) : null}
          {isAlternate ? <span className="alt-chip">{altArtLabel(image.variant)}</span> : null}
        </div>
      </div>
    </li>
  )
}

export default memo(CardTile)
