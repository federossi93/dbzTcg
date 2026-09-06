'use client'

import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { COOKIE_LINGUA, type Lingua } from '@/lib/testi/cookie'
import { en } from '@/lib/testi/en'
import { it, type Testi } from '@/lib/testi/it'

export type { Lingua }

type Valore = { lingua: Lingua; testi: Testi; imposta: (l: Lingua) => void }

const Contesto = createContext<Valore | null>(null)

/**
 * La lingua arriva dal layout, che l'ha letta dal cookie: server e client
 * partono dallo stesso valore, quindi non c'è disallineamento all'idratazione
 * e nessuna pagina bilingue.
 *
 * Qui c'era un negozio di modulo con `useSyncExternalStore` su localStorage.
 * Non poteva reggere: durante l'SSR un client component usa
 * `getServerSnapshot`, che il cookie della richiesta non può leggerlo — non
 * c'è `document`, e `cookies()` di `next/headers` è server-only. Il primo
 * paint sarebbe stato bilingue: le pagine server in inglese e tutto il resto
 * in italiano fino all'idratazione.
 */
export function ProvvistaLingua({ lingua: iniziale, children }: { lingua: Lingua; children: ReactNode }) {
  const [lingua, setLingua] = useState<Lingua>(iniziale)
  const router = useRouter()

  const imposta = useCallback(
    (nuova: Lingua) => {
      setLingua(nuova)
      // `path=/` non è un dettaglio: senza, un cookie scritto su /decks non
      // sarebbe visibile su /espansioni.
      document.cookie = `${COOKIE_LINGUA}=${nuova}; path=/; max-age=31536000; SameSite=Lax`
      // I client component si sono già aggiornati con setLingua; questo serve
      // ai server component, che il cookie devono rileggerlo. Non perde lo
      // stato client: il mazzo sta in localStorage e il pool in useState.
      router.refresh()
    },
    [router],
  )

  const valore = useMemo(() => ({ lingua, testi: lingua === 'en' ? en : it, imposta }), [lingua, imposta])
  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>
}

function useContesto(): Valore {
  const v = useContext(Contesto)
  if (!v) throw new Error('useLingua fuori da <ProvvistaLingua>')
  return v
}

export const useLingua = (): Lingua => useContesto().lingua
export const useTesti = (): Testi => useContesto().testi
export const useImpostaLingua = () => useContesto().imposta
