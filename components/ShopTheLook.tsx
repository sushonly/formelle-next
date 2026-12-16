'use client'
// The Entrance: she walks into the boardroom, and each swipe changes only what she wears.
// Phone: photo above, pieces and one button below. Laptop: photo left, pieces right.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useCart } from '@/lib/CartContext'
import { preloadBagDrop } from '@/lib/bagDrop'
import { track, gaItem } from '@/lib/analytics'
import { ALL_SIZES } from '@/lib/stock'
import { kindOf, useMySize } from '@/lib/mySize'
import type { EntranceLook, EntrancePiece } from '@/lib/entrance'

const rs = (n: number) => `₹${n.toLocaleString('en-IN')}`
const PHOTO_W = 1102, PHOTO_H = 1984
const KIND_LABEL = { top: 'Top', trouser: 'Trouser', blazer: 'Blazer', set: 'Set' }
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const isWide = () => window.matchMedia('(min-width: 900px)').matches

// Finished garment measurements, as in the size guide
function measures(kind: string, size: string) {
  const i = ALL_SIZES.indexOf(size) * 2
  return kind === 'trouser' ? `waist ${28 + i}, hip ${38 + i}, inseam 29` : `bust ${34 + i}, waist ${28 + i}`
}

function Sheet({ open, onClose, label, className = '', children }: { open: boolean; onClose: () => void; label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) { d.showModal(); d.scrollTop = 0 }
    if (!open && d?.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className={`stl-sheet ${className}`} aria-label={label} onClose={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <button type="button" className="stl-x" aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
      </button>
      {children}
    </dialog>
  )
}

function SizeRow({ piece, value, onPick }: { piece: EntrancePiece; value?: string; onPick: (size: string) => void }) {
  return (
    <div className="stl-sizes" role="group" aria-label={`Size, ${piece.short}`}>
      {ALL_SIZES.map(s => (
        <button key={s} type="button" aria-pressed={value === s} disabled={piece.soldOut.includes(s)}
          aria-label={piece.soldOut.includes(s) ? `${s}, sold out` : s} onClick={() => onPick(s)}><span>{s}</span></button>
      ))}
    </div>
  )
}

export default function ShopTheLook({ looks }: { looks: EntranceLook[] }) {
  const { items, addLook, openCart } = useCart()
  const { sizeFor, setSize } = useMySize()
  const [cur, setCur] = useState(0)
  const [owned, setOwned] = useState<number[]>([]) // pieces she already has
  const [layered, setLayered] = useState<string[]>([]) // looks where the extra layer is on
  const [detail, setDetail] = useState<EntrancePiece | null>(null)
  const [needSize, setNeedSize] = useState(false)
  const [asking, setAsking] = useState<EntrancePiece[] | null>(null)
  const [stage, setStage] = useState('')

  const root = useRef<HTMLElement>(null)
  const swipe = useRef<HTMLDivElement>(null)
  const photos = useRef<(HTMLDivElement | null)[]>([])
  const words = useRef<(HTMLDivElement | null)[]>([])
  const strip = useRef<HTMLDivElement>(null)
  const gallery = useRef<HTMLDivElement>(null)
  const peek = useRef({ by: 0, frame: 0 })
  const drag = useRef({ on: false, x: 0, from: 0 })
  const tap = useRef({ x: 0, y: 0 })

  const last = looks.length - 1
  const look = looks[Math.min(cur, last)]
  const hasLayer = !!look?.extra && layered.includes(look.key)

  // The room never moves: a swipe only wipes one outfit into the next
  const draw = useCallback(() => {
    const s = swipe.current
    if (!s || !s.clientWidth) return
    const at = s.scrollLeft / s.clientWidth
    const x = at + peek.current.by
    photos.current.forEach((e, i) => {
      if (!e) return
      e.style.clipPath = i ? `inset(0 0 0 ${Math.max(0, Math.min(1, i - x)) * 100}%)` : ''
      e.style.visibility = i - x >= 1 ? 'hidden' : ''
    })
    words.current.forEach((e, i) => {
      if (!e) return
      const d = Math.abs(i - x)
      e.style.opacity = String(Math.max(0, 1 - d * 2.4))
      e.style.visibility = d > 0.42 ? 'hidden' : ''
    })
    setCur(Math.max(0, Math.min(last, Math.round(at))))
  }, [last])

  const stopPeek = useCallback(() => {
    if (!peek.current.frame) return
    cancelAnimationFrame(peek.current.frame)
    peek.current = { by: 0, frame: 0 }
    draw()
  }, [draw])

  const go = (i: number) => {
    stopPeek()
    const s = swipe.current
    s?.scrollTo({ left: Math.max(0, Math.min(last, i)) * s.clientWidth, behavior: still() ? 'auto' : 'smooth' })
  }

  useEffect(() => {
    const s = swipe.current
    if (!s) return
    draw()
    // keep the same look in view when the screen turns or resizes
    let width = s.clientWidth, index = 0
    const onScroll = () => { if (s.clientWidth === width) index = Math.round(s.scrollLeft / width); draw() }
    const ro = new ResizeObserver(() => {
      if (s.clientWidth !== width) { width = s.clientWidth; s.scrollLeft = index * width }
      draw()
    })
    s.addEventListener('scroll', onScroll, { passive: true })
    ro.observe(s)
    return () => { s.removeEventListener('scroll', onScroll); ro.disconnect() }
  }, [draw])

  // She walks in when the section comes into view, then the next outfit peeks once to show the swipe
  useEffect(() => {
    const e = root.current
    if (!e || still()) return
    const timers: number[] = []
    const io = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.3) { setStage('wait'); return }
      io.disconnect()
      setStage('in')
      timers.push(window.setTimeout(() => setStage(''), 2800))
      timers.push(window.setTimeout(() => {
        if (swipe.current?.scrollLeft || document.querySelector('dialog[open], .bagdrop, .cart-sidebar.open')) return
        const t0 = performance.now()
        const step = (t: number) => {
          const u = Math.min(1, (t - t0) / 1500)
          peek.current.by = u < 1 ? 0.46 * Math.sin(Math.PI * u) ** 2 : 0
          peek.current.frame = u < 1 ? requestAnimationFrame(step) : 0
          draw()
        }
        peek.current.frame = requestAnimationFrame(step)
      }, 3000))
    }, { threshold: [0, 0.3] })
    io.observe(e)
    const p = peek.current
    return () => { io.disconnect(); timers.forEach(clearTimeout); cancelAnimationFrame(p.frame) }
  }, [draw])

  useEffect(() => {
    strip.current?.scrollTo({ left: 0 })
    if (look) preloadBagDrop([...look.pieces, ...(look.extra ? [look.extra.piece] : [])].map(p => p.id))
  }, [look])

  if (!look) return null

  // ── What she is taking ──
  const all = look.extra ? [...look.pieces, look.extra.piece] : look.pieces
  const taking = (hasLayer ? all : look.pieces).filter(p => !owned.includes(p.id))
  const sizeOf = (p: EntrancePiece) => sizeFor(kindOf(p.category))
  const soldOut = (p: EntrancePiece) => p.soldOut.includes(sizeOf(p) || '')
  const inBag = (p: EntrancePiece) => items.some(i => i.key === `${p.id}-${sizeOf(p)}`)
  const rest = taking.filter(p => !inBag(p))
  const blocked = rest.find(soldOut)
  const identity = hasLayer && look.extra ? look.extra.identity : look.identity
  const what = rest.length === all.length ? 'the entire look'
    : rest.length === 1 ? 'this piece'
    : look.extra && !hasLayer && rest.length === look.pieces.length ? 'the look' : 'these pieces'
  const label = !taking.length ? 'You have this look'
    : !rest.length ? 'View your bag'
    : blocked ? `Sold out in ${sizeOf(blocked)}. Change size`
    : `Shop ${what}, ${rs(rest.reduce((n, p) => n + p.price, 0))}`

  const add = (pieces: EntrancePiece[]) => addLook(
    pieces.map(p => ({ id: p.id, name: p.name, slug: p.slug, size: sizeOf(p)!, price: p.price, img: p.photo })),
    `Tomorrow, you walk in ${identity}.`,
  )
  const shop = () => {
    stopPeek()
    if (!rest.length) return openCart()
    if (blocked || rest.some(p => !sizeOf(p))) return setAsking(rest)
    add(rest)
  }
  const openDetail = (p: EntrancePiece) => {
    setNeedSize(false); setDetail(p)
    gallery.current?.scrollTo({ left: 0 })
    track('view_item', { currency: 'INR', value: p.price, items: [gaItem(p)] })
  }
  const toggleLayer = () => {
    if (!look.extra) return
    const id = look.extra.piece.id
    setLayered(v => v.includes(look.key) ? v.filter(k => k !== look.key) : [...v, look.key])
    setOwned(v => v.filter(x => x !== id))
  }

  // ── Touch and mouse on the photo ──
  const onDown = (e: PointerEvent) => {
    stopPeek()
    tap.current = { x: e.clientX, y: e.clientY }
    if (e.pointerType === 'mouse' && swipe.current) {
      drag.current = { on: true, x: e.clientX, from: swipe.current.scrollLeft }
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  }
  const onMove = (e: PointerEvent) => {
    const s = swipe.current
    if (!drag.current.on || !s) return
    s.classList.add('is-dragging')
    s.scrollLeft = drag.current.from + drag.current.x - e.clientX
  }
  const onUp = () => {
    const s = swipe.current
    if (!drag.current.on || !s) return
    drag.current.on = false
    const moved = s.scrollLeft - drag.current.from
    if (Math.abs(moved) > 2) go(Math.round(drag.current.from / s.clientWidth) + (Math.abs(moved) > 40 ? Math.sign(moved) : 0))
    window.setTimeout(() => s.classList.remove('is-dragging'), still() ? 0 : 450)
  }
  // Tapping a garment on her opens its details
  const onPhotoClick = (e: MouseEvent) => {
    if (Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) > 8) return
    const b = e.currentTarget.getBoundingClientRect()
    const k = Math.max(b.width / PHOTO_W, b.height / PHOTO_H)
    const end = b.height - PHOTO_H * k
    const top = isWide() ? end : Math.max(-0.118 * b.width, -66, end)
    const x = (e.clientX - b.left - (b.width - PHOTO_W * k) / 2) / k
    const y = (e.clientY - b.top - top) / k
    if (hasLayer && look.extra && y > 440 && y < 1085 && x > 285 && x < 775 && !(x > 490 && x < 592)) return openDetail(look.extra.piece)
    const split = look.waist || 960
    if (y > 450 && y < split && x > 285 && x < 775) openDetail(look.pieces[0])
    else if (y >= split && y < 1800 && x > 350 && x < 730) openDetail(look.pieces[look.waist ? 1 : 0])
  }

  const dSize = detail ? sizeOf(detail) : undefined
  const dGone = !!detail && soldOut(detail)
  const dInBag = !!detail && inBag(detail)

  return (
    <section ref={root} className={`stl${stage ? ` stl-${stage}` : ''}`} id="shop-the-look" aria-labelledby="stl-h">
      <h2 id="stl-h" className="stl-hidden">How do you want to show up? Shop the look</h2>

      <div className="stl-scene">
        {looks.map((l, i) => (
          <div key={l.key} className="stl-photo" ref={e => { photos.current[i] = e }} style={i ? { clipPath: 'inset(0 0 0 100%)', visibility: 'hidden' } : undefined}>
            {/* Already sized and compressed, so these skip the image optimizer */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.image} alt={`${l.identity}: she wears ${l.pieces.map(p => p.short).join(' and ')}`} width={PHOTO_W} height={PHOTO_H} loading="lazy" draggable={false} />
            {l.extra && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={l.extra.image} alt="" width={PHOTO_W} height={PHOTO_H} loading="lazy" draggable={false} className={`stl-layer${layered.includes(l.key) ? ' is-on' : ''}`} />
            )}
          </div>
        ))}
        <div ref={swipe} className="stl-swipe" tabIndex={0} role="group" aria-label="Swipe, or use the arrow keys, to change what she wears"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClick={onPhotoClick}
          onKeyDown={e => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); go(cur + d) } }}>
          {looks.map(l => <i key={l.key} />)}
        </div>
        <div className="stl-wall" aria-live="polite">
          {looks.map((l, i) => {
            const on = l.extra && layered.includes(l.key) ? l.extra : l
            return (
              <div key={l.key} ref={e => { words.current[i] = e }} style={i ? { opacity: 0, visibility: 'hidden' } : undefined}>
                <div key={on.identity} className="stl-words"><p className="stl-identity">{on.identity}</p><p className="stl-line">{on.line}</p></div>
              </div>
            )
          })}
        </div>
        <button type="button" className="stl-arrow stl-prev" aria-label="Previous look" disabled={cur === 0} onClick={() => go(cur - 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3l-9 9 9 9" /></svg></button>
        <button type="button" className="stl-arrow stl-next" aria-label="Next look" disabled={cur === last} onClick={() => go(cur + 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3l9 9-9 9" /></svg></button>
      </div>

      <div className="stl-panel">
        <div className="stl-tabs" role="group" aria-label="All looks">
          {looks.map((l, i) => <button key={l.key} type="button" aria-current={i === cur} onClick={() => go(i)}><span>{l.identity}</span></button>)}
        </div>
        <p className="stl-title">The look</p>

        <div ref={strip} className={`stl-pieces${look.extra ? ' has-extra' : ''}`}>
          {all.map(p => {
            const isExtra = p === look.extra?.piece
            const have = owned.includes(p.id)
            return (
              <div key={p.id} className={`stl-piece${have ? ' is-owned' : ''}`}>
                <button type="button" className="stl-open" aria-label={`${p.short}, ${rs(p.price)}, see details`} onClick={() => { stopPeek(); openDetail(p) }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.cutout} alt="" loading="lazy" style={{ background: p.tile }} />
                  <span><u>{p.short}</u><br />{p.was && <s>{rs(p.was)}</s>}{rs(p.price)}</span>
                </button>
                {all.length > 1 && (inBag(p) && !have
                  ? <span className="stl-note">In your bag</span>
                  : isExtra
                    ? <button type="button" className="stl-note is-add" aria-pressed={hasLayer} onClick={toggleLayer}>{hasLayer ? 'Take it off' : 'Add this'}</button>
                    : <button type="button" className="stl-note" aria-pressed={have} onClick={() => setOwned(v => have ? v.filter(x => x !== p.id) : [...v, p.id])}>{have ? 'Add it back' : 'I have this'}</button>)}
                {!have && <SizeRow piece={p} value={sizeOf(p)} onPick={s => setSize(kindOf(p.category), s)} />}
              </div>
            )
          })}
        </div>
        <button type="button" className="stl-cta" disabled={!taking.length} onClick={shop}>{label}</button>
      </div>

      <Sheet open={!!asking} onClose={() => setAsking(null)} label="Choose your size" className="stl-ask">
        {asking && <>
          <p className="stl-sheet-title">Your size, once.</p>
          <p>We remember it on this device. After this, every look is one tap.</p>
          {asking.map(p => (
            <div key={p.id} className="stl-ask-row">
              <p className="stl-label">{KIND_LABEL[kindOf(p.category)]}</p>
              <SizeRow piece={p} value={sizeOf(p)} onPick={s => setSize(kindOf(p.category), s)} />
              {soldOut(p) && <p role="status">Sold out in {sizeOf(p)}. Choose another size to continue.</p>}
            </div>
          ))}
          <button type="button" className="stl-cta" disabled={asking.some(p => !sizeOf(p) || soldOut(p))}
            onClick={() => { setAsking(null); add(asking) }}>Add to bag, {rs(asking.reduce((n, p) => n + p.price, 0))}</button>
        </>}
      </Sheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} label={detail?.name || 'Product details'} className="stl-detail">
        {detail && <>
          <div ref={gallery} className="stl-gallery" tabIndex={0} role="group" aria-label="Photos">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={detail.worn} alt={`${detail.short}, worn`} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={detail.hanger} alt={`${detail.short}, on a hanger`} />
          </div>
          <div className="stl-block">
            <h3 className="stl-detail-name">{detail.name}</h3>
            <p className="stl-price">{detail.was && <s>{rs(detail.was)}</s>}{rs(detail.price)}</p>
            <p className="stl-desc">{detail.description}</p>
            <Link href={`/product/${detail.slug}`} className="stl-full">See all photos</Link>
          </div>
          <div className="stl-block stl-sand">
            <h4>Your size</h4>
            <SizeRow piece={detail} value={dSize} onPick={s => { setNeedSize(false); setSize(kindOf(detail.category), s) }} />
            <p className="stl-measure" role="status">{needSize && !dSize ? 'Choose a size first.' : dGone ? `Sold out in ${dSize}` : dSize ? `${dSize} measures: ${measures(kindOf(detail.category), dSize)} inches` : ''}</p>
          </div>
          {(detail.fabric || detail.fit) && (
            <div className="stl-block stl-two" style={{ '--tile': detail.tile } as CSSProperties}>
              {detail.fabric && <div><h4>Fabric</h4>{detail.fabric}</div>}
              {detail.fit && <div><h4>Fit</h4>{detail.fit}</div>}
            </div>
          )}
          {detail.details.length > 0 && <div className="stl-block stl-dark"><h4>The details</h4><ul>{detail.details.map(d => <li key={d}>{d}</li>)}</ul></div>}
          {detail.care.length > 0 && <div className="stl-block"><h4>Care</h4><ul>{detail.care.map(c => <li key={c}>{c}</li>)}</ul></div>}
          <div className="stl-block stl-sand"><h4>Delivery and returns</h4><p>Free delivery across India. Free returns within 3 days and free exchanges within 7 days of delivery, for unworn pieces with tags attached.</p></div>
          <div className="stl-buy">
            <button type="button" className="stl-cta" disabled={dGone}
              onClick={() => { if (!dSize) { setNeedSize(true); return } setDetail(null); if (dInBag) openCart(); else add([detail]) }}>
              {dGone ? `Sold out in ${dSize}` : dInBag ? 'View your bag' : dSize ? `Shop only this piece, ${rs(detail.price)}` : 'Choose a size'}
            </button>
          </div>
        </>}
      </Sheet>
    </section>
  )
}
