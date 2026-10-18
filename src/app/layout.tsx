import type { Metadata } from 'next'
import { Barlow, Barlow_Condensed } from 'next/font/google'
import NavBar from '@/components/NavBar'
import { ProvvistaLingua } from '@/lib/lingua'
import { linguaDaCookie, testiServer } from '@/lib/testi/server'
import './globals.css'

const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-barlow',
})

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-barlow-condensed',
})

// `metadata` statico non può leggere il cookie: titolo e descrizione seguono
// la lingua solo se calcolati per richiesta.
export async function generateMetadata(): Promise<Metadata> {
  const t = await testiServer()
  return {
    title: t.meta.titolo,
    description: t.meta.descrizione,
    icons: { icon: '/favicon.svg' },
    // L'immagine arriva da `opengraph-image.tsx`; `metadataBase` non serve su
    // Vercel (usa l'URL del deploy), va impostato solo con un dominio proprio.
    openGraph: { title: t.meta.titolo, description: t.meta.descrizione, type: 'website' },
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lingua = await linguaDaCookie()
  return (
    <html lang={lingua} className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body>
        <ProvvistaLingua lingua={lingua}>
          <NavBar />
          {children}
        </ProvvistaLingua>
      </body>
    </html>
  )
}
