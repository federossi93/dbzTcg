'use client'

import { Check, Copy } from 'lucide-react'
import { useId, useState } from 'react'
import { useTesti } from '@/lib/lingua'

export default function CodiceMazzo({ codice }: { codice: string }) {
  const id = useId()
  const t = useTesti().costruttore
  const [stato, setStato] = useState<'pronto' | 'attesa' | 'copiato' | 'errore'>('pronto')

  async function copia() {
    setStato('attesa')
    try {
      await navigator.clipboard.writeText(codice)
      setStato('copiato')
    } catch {
      setStato('errore')
    }
  }

  return (
    <section className="mt-4 border-t border-[var(--color-border)] pt-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <label htmlFor={id} className="font-display text-sm text-[var(--color-text-secondary)]">
          {t.codiceMazzo}
        </label>
        <button
          type="button"
          onClick={copia}
          disabled={!codice || stato === 'attesa'}
          className="inline-flex min-h-11 min-w-24 shrink-0 items-center justify-center gap-2 rounded border border-[var(--color-border-strong)] px-3 text-sm text-[var(--color-accent)] hover:bg-[var(--color-surface-3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:opacity-50"
        >
          {stato === 'copiato' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {stato === 'copiato' ? t.codiceCopiato : t.copiaCodice}
        </button>
      </div>
      <textarea
        id={id}
        value={codice}
        readOnly
        spellCheck={false}
        className="block h-32 w-full resize-none rounded border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-3 font-mono text-sm leading-6 text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
      />
      <p role="status" className={stato === 'errore' ? 'mt-2 text-xs text-[var(--color-text-secondary)]' : 'sr-only'}>
        {stato === 'errore' ? t.erroreCopiaCodice : stato === 'copiato' ? t.codiceCopiato : ''}
      </p>
    </section>
  )
}
