'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { AnteprimaAperta, apriDettagli, DettagliCarta, useAnteprima } from '@/components/AnteprimaCarta'
import Curva from '@/components/Curva'
import CodiceMazzo from '@/components/CodiceMazzo'
import ScegliLeader from '@/components/ScegliLeader'
import PoolCarte from '@/components/PoolCarte'
import { salvaMazzo, useMazzo } from '@/lib/mazzi'
import { esportaMazzo } from '@/lib/esporta-mazzo'
import { useTesti } from '@/lib/lingua'
import { MAX_CARTE, MIN_CARTE, coloriAmmessi, problemi, totaleCarte, type Mazzo, type Problema } from '@/lib/mazzo'
import type { CartaDelPool, Leader } from '@/lib/queries/mazzo'
import { curvaCosti, riassunto, vociOrdinate } from '@/lib/statistiche'

/**
 * Il pannello, in cima su mobile e a destra su desktop, prima ospita la
 * scelta del Leader, poi diventa la lista del mazzo. Nessun salto di
 * impaginazione fra i due momenti.
 */
export default function Costruttore({ leader }: { leader: Leader[] }) {
  const { id } = useParams<{ id: string }>()
  const mazzo = useMazzo(id)
  const [pool, setPool] = useState<CartaDelPool[] | null>(null)
  const [errore, setErrore] = useState(false)
  const [riScegli, setRiScegli] = useState(false)
  const t = useTesti()

  const leaderScelto = leader.find((l) => l.cardNo === mazzo?.leader) ?? null
  const coloreLeader = leaderScelto?.colore ?? null

  // Il pool arriva solo dopo che un Leader è stato scelto, e solo dei colori
  // che consente: ~58 kB invece dei 283 dell'intero catalogo.
  useEffect(() => {
    if (!coloreLeader) return setPool(null)
    let annullato = false
    setPool(null)
    setErrore(false)
    fetch(`/api/pool?colore=${encodeURIComponent(coloreLeader)}`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json()
      })
      .then((c: CartaDelPool[]) => !annullato && setPool(c))
      .catch(() => !annullato && setErrore(true))
    return () => {
      annullato = true
    }
  }, [coloreLeader])

  const perNumero = useMemo(
    () => new Map((pool ?? []).map((c) => [c.cardNo, c])),
    [pool],
  )

  if (!mazzo) {
    return (
      <div className="shell pt-10 pb-20 text-[var(--color-text-muted)]">
        {t.costruttore.perduto}
      </div>
    )
  }

  /**
   * Cambiare Leader può invalidare le carte già scelte. Si dichiara quante se
   * ne perdono e si tolgono solo quelle: un Leader dello stesso colore, o uno
   * multicolore, non fa perdere niente e non deve nemmeno chiedere.
   */
  function scegliLeader(cardNo: string) {
    if (!mazzo) return
    // Senza il pool non si sa di che colore siano le carte già scelte: si
    // finirebbe per toglierle tutte annunciando una perdita inventata.
    if (pool === null && totaleCarte(mazzo) > 0) return
    const nuovo = leader.find((l) => l.cardNo === cardNo) ?? null
    const ammessi = new Set(coloriAmmessi(nuovo?.colore ?? null))

    const carte: Record<string, number> = {}
    let perse = 0
    for (const [numero, quante] of Object.entries(mazzo.carte)) {
      const colore = perNumero.get(numero)?.colore
      if (colore && ammessi.has(colore)) carte[numero] = quante
      else perse += quante
    }

    const nome = nuovo?.nome ?? cardNo
    if (perse > 0 && !confirm(t.costruttore.confermaCambio(nome, perse))) return

    salvaMazzo({ ...mazzo, leader: cardNo, carte })
    setRiScegli(false)
  }

  const totale = totaleCarte(mazzo)
  const mancanze = problemi(mazzo)
  const attesaPool = pool === null && totale > 0 ? t.costruttore.attesaPool : null

  return (
    <div className="shell grid grid-cols-1 gap-8 pt-10 pb-20 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0">
        <Link
          href="/decks"
          className="mb-4 inline-flex min-h-11 items-center gap-2 rounded text-sm text-[var(--color-accent)] hover:text-[var(--color-accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-accent)]"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          {t.costruttore.tornaAiMazzi}
        </Link>
        <label className="block w-full max-w-md">
          <span className="font-display mb-2 block text-sm font-medium text-[var(--color-text-secondary)]">
            {t.costruttore.nomeMazzo}
          </span>
          <input
            type="text"
            value={mazzo.nome}
            onChange={(e) => salvaMazzo({ ...mazzo, nome: e.target.value })}
            className="font-display min-h-12 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-2xl font-semibold text-[var(--color-text)] hover:border-[var(--color-text-muted)] focus:border-[var(--color-accent)] focus:ring-1 focus:ring-[var(--color-accent)] focus:outline-none"
          />
        </label>

        {leaderScelto ? (
          <PoolCarte
            mazzo={mazzo}
            pool={pool}
            errore={errore}
            coloreLeader={coloreLeader}
            onAggiungi={(cardNo) =>
              salvaMazzo({ ...mazzo, carte: { ...mazzo.carte, [cardNo]: (mazzo.carte[cardNo] ?? 0) + 1 } })
            }
          />
        ) : (
          <div className="mt-6 flex min-h-[calc(100vh-13rem)] items-center justify-center rounded-lg border border-dashed border-[var(--color-border-strong)] px-6">
            <p className="max-w-xs text-center text-[var(--color-text-muted)]">
              {t.costruttore.invito}
            </p>
          </div>
        )}
      </div>

      <aside className="order-first min-w-0 lg:order-none lg:sticky lg:top-4 lg:max-h-[calc(100vh-13rem)] lg:self-start lg:overflow-y-auto">
        {leaderScelto && !riScegli ? (
          <ListaMazzo
            mazzo={mazzo}
            leader={leaderScelto}
            perNumero={perNumero}
            totale={totale}
            mancanze={mancanze}
            onTogli={(cardNo) => {
              const carte = { ...mazzo.carte }
              const rimaste = (carte[cardNo] ?? 0) - 1
              if (rimaste > 0) carte[cardNo] = rimaste
              else delete carte[cardNo]
              salvaMazzo({ ...mazzo, carte })
            }}
            onCambiaLeader={() => setRiScegli(true)}
          />
        ) : (
          <ScegliLeader
            leader={leader}
            scelto={mazzo.leader}
            onScegli={scegliLeader}
            onAnnulla={riScegli ? () => setRiScegli(false) : null}
            attesa={attesaPool}
          />
        )}
      </aside>

      {/* Montato una volta sola: l'anteprima è una per pagina, chiunque la apra. */}
      <AnteprimaAperta />
    </div>
  )
}

function ListaMazzo({
  mazzo,
  leader,
  perNumero,
  totale,
  mancanze,
  onTogli,
  onCambiaLeader,
}: {
  mazzo: Mazzo
  leader: Leader
  perNumero: Map<string, CartaDelPool>
  totale: number
  mancanze: Problema[]
  onTogli: (cardNo: string) => void
  onCambiaLeader: () => void
}) {
  const t = useTesti()
  const agganci = useAnteprima()
  const voci = vociOrdinate(mazzo, perNumero)
  const colonne = curvaCosti(mazzo, perNumero)
  const conti = riassunto(mazzo, perNumero)
  // Statistiche calcolate su carte che il pool non conosce ancora sarebbero
  // false: «0 Battle» accanto a «23 / 50». Meglio non dire niente finché non
  // si può dire il vero. Vale anche per un mazzo con carte non più giocabili.
  const complete = voci.length > 0 && voci.every((v) => v.carta !== null)
  const codice = mancanze.length === 0 && complete ? esportaMazzo(mazzo, leader, perNumero) : null

  return (
    <div className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-4">
      <Sezione titolo={t.costruttore.leader} />
      <div className="mt-2 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-xl leading-snug font-semibold break-words text-[var(--color-text)]">{leader.nome}</h3>
          <span className="font-display mt-0.5 block text-xs text-[var(--color-text-secondary)]">
            {leader.cardNo}
          </span>
        </div>
        <button
          type="button"
          onClick={onCambiaLeader}
          className="font-display shrink-0 py-1 text-xs uppercase tracking-[0.12em] text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
        >
          {t.costruttore.cambia}
        </button>
      </div>
      <div className="mt-3 flex items-center gap-3">
        {/* Le due facce affiancate: un Leader si gioca girandolo, e vederlo
            solo da un lato nasconde metà di quello che fa. */}
        <Faccia
          cardNo={leader.cardNo}
          immagine={leader.immagine}
          etichetta={t.costruttore.normale}
          agganci={agganci(leader.cardNo)}
          nome={`${leader.nome} — ${leader.cardNo}`}
        />
        <Faccia
          cardNo={leader.cardNo}
          retro
          immagine={leader.immagineRetro}
          etichetta={t.costruttore.awakened}
          agganci={agganci(leader.cardNo, true)}
          nome={`${leader.nome} — ${t.costruttore.awakened}`}
        />
      </div>

      <div className="mt-5">
        <Sezione titolo={t.costruttore.mazzo}>
          <span
            className={`font-display shrink-0 text-sm tracking-[0.08em] ${
              mancanze.length === 0 ? 'text-[#3ddc84]' : 'text-[var(--color-text-muted)]'
            }`}
          >
            {totale} / {MIN_CARTE}
          </span>
        </Sezione>
      </div>

      {voci.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--color-text-muted)]">{t.costruttore.ancoraNessuna}</p>
      ) : (
        <>
          {complete ? (
            <>
              <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                {t.costruttore.battleCarte(conti.battle)} · {t.costruttore.extraCarte(conti.extra)}
                {conti.costoMedio !== null
                  ? ` · ${t.costruttore.costoMedio(conti.costoMedio.toLocaleString(t.locale))}`
                  : ''}
                {conti.combo
                  .map((c) => ` · ${t.costruttore.comboCarte(c.copie, c.potenza.toLocaleString(t.locale, { useGrouping: 'always' }))}`)
                  .join('')}
              </p>
              <div className="mt-4">
                <Curva colonne={colonne} />
              </div>
            </>
          ) : null}

          <ul className="mt-4 space-y-1.5">
            {voci.map(({ cardNo, quante, carta, mancanti }) => (
              <li
                key={cardNo}
                className="flex items-center overflow-hidden rounded-md border border-[var(--color-border-strong)] border-l-2 border-l-[var(--color-accent)] bg-[var(--color-surface-2)]"
              >
                <button
                  type="button"
                  onClick={() => onTogli(cardNo)}
                  {...agganci(cardNo)}
                  title={t.costruttore.togliCopia(cardNo)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors hover:bg-[var(--color-surface-3)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)]"
                >
                  <span className="font-display w-6 shrink-0 font-semibold text-[var(--color-accent)]">{quante}×</span>
                  <span
                    aria-hidden="true"
                    className="font-display flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-text-muted)]"
                  >
                    {carta?.costo ?? '·'}
                  </span>
                  <span className="truncate text-[var(--color-text-secondary)]">{carta?.nome ?? cardNo}</span>
                  {/* Un punto per copia che manca al tetto di quattro: si conta
                      a colpo d'occhio senza leggere un numero. */}
                  {mancanti > 0 ? (
                    <span
                      className="shrink-0 tracking-[0.18em] text-[var(--color-text-faint)]"
                      title={t.costruttore.copieMancanti(mancanti, cardNo)}
                    >
                      {'·'.repeat(mancanti)}
                    </span>
                  ) : null}
                  <span className="font-display ml-auto shrink-0 text-xs text-[var(--color-text-faint)]">{cardNo}</span>
                </button>
                <DettagliCarta cardNo={cardNo} />
              </li>
            ))}
          </ul>
        </>
      )}

      {mancanze.length > 0 ? (
        <ul className="mt-4 space-y-1 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-text-muted)]">
          {mancanze.map((p) => (
            <li key={p.regola}>{t.regole.problema(p)}</li>
          ))}
        </ul>
      ) : (
        <p className="font-display mt-4 border-t border-[var(--color-border)] pt-3 text-xs uppercase tracking-[0.12em] text-[#3ddc84]">
          {t.costruttore.mazzoLegale(MAX_CARTE)}
        </p>
      )}
      {codice ? <CodiceMazzo key={codice} codice={codice} /> : null}
      {mancanze.length === 0 && complete && !codice ? (
        <p className="mt-4 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-text-muted)]">
          {t.costruttore.codiceNonDisponibile}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Una delle due facce del Leader: hover da mouse, dettaglio al tocco o click.
 */
function Faccia({
  cardNo,
  retro = false,
  immagine,
  etichetta,
  nome,
  agganci,
}: {
  cardNo: string
  retro?: boolean
  immagine: string | null
  etichetta: string
  nome: string
  agganci: Record<string, unknown>
}) {
  return (
    <span className="shrink-0">
      <button
        type="button"
        aria-label={nome}
        aria-haspopup="dialog"
        {...agganci}
        onClick={(e) => apriDettagli(cardNo, e.currentTarget, retro)}
        className="relative block aspect-[63/88] w-14 overflow-hidden rounded bg-[var(--color-placeholder)] ring-1 ring-[var(--color-border-strong)] focus:ring-[var(--color-accent)] focus:outline-none lg:w-16"
      >
        {immagine ? <Image src={immagine} alt="" fill sizes="(min-width: 64rem) 64px, 56px" quality={85} className="object-cover" /> : null}
      </button>
      <span className="font-display mt-1 block text-center text-[10px] uppercase tracking-[0.1em] text-[var(--color-text-dim)]">
        {etichetta}
      </span>
    </span>
  )
}

/** Le stesse intestazioni marcate del pannello di dettaglio. */
export function Sezione({ titolo, children }: { titolo: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <h2 className="font-display shrink-0 text-xs uppercase tracking-[0.16em] text-[var(--color-text-secondary)]">
        {titolo}
      </h2>
      <span aria-hidden="true" className="h-px flex-1 bg-[var(--color-border-strong)]" />
      {children}
    </div>
  )
}
