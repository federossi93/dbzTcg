import { ImageResponse } from 'next/og'

export const alt = 'DBZ Fusion World — catalogo carte'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const stella = (cx: number, cy: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const k = i % 2 ? 3.9 : 9.5
    return `${(cx + k * Math.cos(a)).toFixed(1)},${(cy + k * Math.sin(a)).toFixed(1)}`
  }).join(' ')

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 56,
          background: '#0e1116',
          color: '#e9edf2',
        }}
      >
        <svg width="320" height="320" viewBox="0 0 100 100">
          <defs>
            <radialGradient id="b" cx="35%" cy="30%" r="75%">
              <stop offset="0" stopColor="#ffe27a" />
              <stop offset=".45" stopColor="#ffa51f" />
              <stop offset="1" stopColor="#d9610a" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="48" fill="url(#b)" />
          {[[39, 39], [61, 39], [39, 61], [61, 61]].map(([x, y]) => (
            <polygon key={`${x}-${y}`} fill="#c8102e" points={stella(x, y)} />
          ))}
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 104, fontWeight: 700, lineHeight: 1 }}>
          <div style={{ display: 'flex' }}>
            DBZ <span style={{ color: '#f26b1d', marginLeft: 24 }}>FUSION</span>
          </div>
          <div style={{ display: 'flex', color: '#f26b1d' }}>WORLD</div>
          <div style={{ display: 'flex', fontSize: 36, fontWeight: 400, marginTop: 28, color: '#8b95a5' }}>
            Catalogo carte
          </div>
        </div>
      </div>
    ),
    size,
  )
}
