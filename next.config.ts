import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    // AVIF per primo: a parita di resa e sensibilmente piu piccolo del WebP.
    // Il browser che non lo supporta ricade su WebP.
    formats: ['image/avif', 'image/webp'],
    // Larghezze realmente usate dalla griglia. Senza questo elenco Next
    // genererebbe varianti molto piu grandi del necessario.
    imageSizes: [96, 128, 200, 256, 320, 420],
    deviceSizes: [640, 828, 1080, 1200],
    // Un file scaricato non cambia mai: la variante ottimizzata puo essere
    // memorizzata per sempre, cosi il costo di conversione e una tantum.
    minimumCacheTTL: 31536000,
    // In produzione le carte stanno su Cloudflare R2 (`CardImage.localPath` e un
    // URL assoluto; Blob resta consentito finche il database non e migrato); in locale sono ancora file sotto /cards.
    remotePatterns: [
      { protocol: 'https', hostname: '*.public.blob.vercel-storage.com' },
      { protocol: 'https', hostname: 'pub-d429f268d7ad42bdb54afe45b0bf97c8.r2.dev' },
    ],
    // Next 16 accetta solo le qualità dichiarate qui (default: 75) e avvisa a
    // OGNI richiesta per quelle non elencate. La griglia chiede 70; teniamo
    // anche 75 perché è il default di <Image> quando la prop viene omessa, e 85
    // per le miniature dei mazzi, piccole e dense di testo: a 70 si impastano.
    qualities: [70, 75, 85],
  },
}

export default nextConfig
