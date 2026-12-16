'use client'
// The moving words of the homepage section. Three treatments, one job each:
//  colour:   the colours of the clothes slide together into one line (the headline)
//  dust:   fine grains gather into a word (who she is today)
//  voice:  the letters rise and fall like speech, then settle (what she says)
import { useEffect, useRef, type ElementType } from 'react'

export type Treatment = 'colour' | 'dust' | 'voice'
const COLOURS = ['#9b1c2e', '#4a68b5', '#a9794f'] // red top, blue stripe, mocha

function play(h: HTMLElement, treatment: Treatment, wait: number) {
    let frame = 0, stopped = false
    const made: Element[] = [], running: Animation[] = []
    const text = h.querySelector<HTMLElement>('.di-text')!
    const letters = [...h.querySelectorAll<HTMLElement>('.di-text i')]
    const run = (e: Element, f: Keyframe[], o: KeyframeAnimationOptions) => { const a = e.animate(f, { fill: 'backwards', ...o }); running.push(a); return a }

    const colour = () => {
      COLOURS.forEach((c, n) => {
        const copy = text.cloneNode(true) as HTMLElement
        copy.className = 'di-text di-ghost'
        copy.style.color = c
        h.append(copy); made.push(copy)
        const from = [-1, 0.55, 1.15][n]
        copy.querySelectorAll('i').forEach((e, i) => run(e, [
          { transform: `translate(${from * 0.85}em,${[0.1, -0.16, 0.06][n]}em)`, opacity: 0 },
          { opacity: 0.85, offset: 0.3 },
          { transform: 'none', opacity: 0.85, offset: 0.86 },
          { transform: 'none', opacity: 0 },
        ], { duration: 1900, delay: wait + i * 38, easing: 'cubic-bezier(.2,.75,.15,1)', fill: 'both' }))
      })
      letters.forEach((e, i) => run(e, [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: 1500, delay: wait + i * 38, easing: 'ease-in' }))
    }

    const voice = () => letters.forEach((e, i) => {
      const loud = 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + 0.6))
      const f: Keyframe[] = [{ transform: 'scaleY(0.04)', opacity: 0 }]
      for (let k = 0; k < 7; k++) f.push({ transform: `scaleY(${1 + Math.sin(k * 2.1 + i * 0.9) * loud * 0.62 * (1 - k / 7)})`, opacity: 1, offset: 0.16 + k * 0.12 })
      run(e, [...f, { transform: 'none', opacity: 1 }], { duration: 1700, delay: wait + i * 34, easing: 'ease-in-out' })
    })

    const dust = () => {
      const box = h.getBoundingClientRect(), pad = 70, r = Math.min(2, devicePixelRatio || 1)
      const W = Math.ceil(box.width + pad * 2), H = Math.ceil(box.height + pad * 2)
      const shape = document.createElement('canvas'); shape.width = W * r; shape.height = H * r
      const s = shape.getContext('2d', { willReadFrequently: true }), cv = document.createElement('canvas')
      cv.width = W * r; cv.height = H * r; cv.className = 'di-dust'; cv.style.cssText = `left:-${pad}px;top:-${pad}px;width:${W}px;height:${H}px`
      const x = cv.getContext('2d')
      if (!s || !x) return
      const css = getComputedStyle(text)
      letters.forEach(e => {
        const b = e.getBoundingClientRect(), l = getComputedStyle(e)
        s.font = `${l.fontStyle} ${l.fontWeight} ${parseFloat(l.fontSize) * r}px ${l.fontFamily}`; s.textBaseline = 'middle'
        s.fillText(e.textContent || '', (b.left - box.left + pad) * r, ((b.top + b.bottom) / 2 - box.top + pad) * r)
      })
      const d = s.getImageData(0, 0, W * r, H * r).data, step = Math.max(1, Math.round(1.2 * r)), P: number[][] = []
      for (let py = 0; py < H * r; py += step) for (let px = 0; px < W * r; px += step) if (d[(py * Math.round(W * r) + px) * 4 + 3] > 110) {
        const a = Math.random() * 6.28, q = (40 + Math.random() * 150) * r
        P.push([px, py, px + Math.cos(a) * q - 60 * r, py + Math.sin(a) * q * 0.6, wait + 350 * (px / (W * r)) + Math.random() * 450, Math.random()])
      }
      h.append(cv); made.push(cv)
      letters.forEach(e => run(e, [{ opacity: 0 }, { opacity: 0, offset: 0.78 }, { opacity: 1 }], { duration: 2100, delay: wait }))
      const t0 = performance.now(), size = step * 0.95
      const tick = (t: number) => {
        if (stopped) return
        const el = t - t0
        x.clearRect(0, 0, cv.width, cv.height)
        const out = 1 - Math.max(0, Math.min(1, (el - wait - 1650) / 450))
        for (const [tx, ty, sx, sy, delay, tone] of P) {
          const u = Math.max(0, Math.min(1, (el - delay) / 1050)), k = 1 - (1 - u) ** 4
          x.globalAlpha = Math.min(1, u * 3) * out
          x.fillStyle = tone > 0.8 && k < 0.97 ? '#a9794f' : css.color
          x.fillRect(sx + (tx - sx) * k, sy + (ty - sy) * k, size, size)
        }
        if (el < wait + 2150) frame = requestAnimationFrame(tick); else cv.remove()
      }
      frame = requestAnimationFrame(tick)
    }

    ;({ colour, dust, voice })[treatment]()
    return () => { stopped = true; cancelAnimationFrame(frame); running.forEach(a => a.cancel()); made.forEach(e => e.remove()) }
}

interface Props { as?: ElementType; id?: string; className: string; lines: string[]; treatment: Treatment; wait?: number }

export default function MovingText({ as: Tag = 'p', id, className, lines, treatment, wait = 0 }: Props) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const h = ref.current
    if (!h || !h.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const text = h.querySelector<HTMLElement>('.di-text')!
    let stop = () => {}, off = false
    text.style.visibility = 'hidden'
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      document.fonts.ready.then(() => { if (off) return; text.style.visibility = ''; stop = play(h, treatment, wait) })
    }, { threshold: 0.5 })
    io.observe(h)
    return () => { off = true; io.disconnect(); stop(); text.style.visibility = '' }
  }, [treatment, wait])

  return (
    <Tag id={id} ref={ref} className={className} aria-label={lines.join(' ')}>
      <span className="di-text" aria-hidden="true">
        {lines.map((l, n) => (
          <span key={l} className={n ? 'di-l2' : ''}>
            {l.split(' ').flatMap((w, k) => [k ? ' ' : '', <span key={k} className="di-word">{[...w].map((c, i) => <i key={i}>{c}</i>)}</span>])}
          </span>
        ))}
      </span>
    </Tag>
  )
}
