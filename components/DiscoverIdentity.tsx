'use client'
// Homepage: one line on the left, her in the centre, the next looks softly out of focus on the right.
import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from 'react'
import Link from 'next/link'
import MovingText from '@/components/MovingText'
import type { EntranceLook } from '@/lib/entrance'

const mod = (n: number, by: number) => ((n % by) + by) % by

export default function DiscoverIdentity({ looks }: { looks: EntranceLook[] }) {
  const [cur, setCur] = useState(0)
  const count = looks.length
  const start = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)
  const wheel = useRef({ timer: 0, sum: 0, done: false })
  useEffect(() => { const w = wheel.current; return () => window.clearTimeout(w.timer) }, [])
  if (!count) return null
  const look = looks[cur]
  const move = (by: number) => setCur(c => mod(c + by, count))
  const href = `/wardrobe?look=${look.key}`

  const onDown = (e: PointerEvent) => { start.current = { x: e.clientX, y: e.clientY }; swiped.current = false }
  const onUp = (e: PointerEvent) => {
    const s = start.current
    start.current = null
    if (!s) return
    const dx = e.clientX - s.x
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(e.clientY - s.y)) { swiped.current = true; move(dx < 0 ? 1 : -1) }
  }
  const onWheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
    const w = wheel.current
    w.sum += e.deltaX
    if (!w.done && Math.abs(w.sum) > 30) { w.done = true; move(Math.sign(w.sum)) }
    window.clearTimeout(w.timer)
    w.timer = window.setTimeout(() => { w.sum = 0; w.done = false }, 120)
  }

  return (
    <section className="di" aria-labelledby="di-h">
      <div className="di-copy">
        <p className="di-eyebrow">How do you want to show up?</p>
        <MovingText as="h2" id="di-h" className="di-title" lines={['Discover your', 'identity']} treatment="colour" />
        <Link href={href} className="di-cta">Shop now</Link>
      </div>

      <div className="di-stage" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { start.current = null }} onWheel={onWheel}>
        {looks.map((l, i) => {
          const d = mod(i - cur + 1, count) - 1 // -1 just left, 0 centre, 1.. waiting on the right
          return (
            <div key={l.key} className="di-photo" data-d={Math.min(d, 4)} aria-hidden={d !== 0}>
              <Link href={`/wardrobe?look=${l.key}`} tabIndex={d === 0 ? 0 : -1} draggable={false} aria-label={`${l.identity}. ${l.line} Shop this look`}
                onClick={e => { if (swiped.current || d !== 0) { e.preventDefault(); if (!swiped.current && d > 0) move(d) } }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={l.image} alt="" width={1102} height={1984} loading="lazy" draggable={false} />
              </Link>
            </div>
          )
        })}
        {/* The wall stays still while she changes: the name gathers, then she says her line */}
        <div key={look.key} className="di-wall" aria-hidden="true">
          <MovingText className="di-name" lines={[look.identity]} treatment="dust" wait={cur ? 250 : 1500} />
          <MovingText className="di-line" lines={[look.line]} treatment="voice" wait={cur ? 1500 : 2750} />
        </div>
        <button type="button" className="di-arrow di-prev" aria-label="Previous look" onClick={() => move(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3l-9 9 9 9" /></svg></button>
        <button type="button" className="di-arrow di-next" aria-label="Next look" onClick={() => move(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3l9 9-9 9" /></svg></button>
        <p className="stl-hidden" aria-live="polite">{look.identity}. {look.line}</p>
      </div>
    </section>
  )
}
