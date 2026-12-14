'use client'
import { useEffect, useState } from 'react'
import { useCart } from '@/lib/CartContext'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import type { Product } from '@/lib/types'  
import CouponInput from '@/components/CouponInput'
import { checkCoupon } from '@/lib/coupons'
import { track, gaItem, newOrderRef } from '@/lib/analytics'
import { sessionId, logCheckoutOpen, openWhatsApp, saveCheckoutDraft } from '@/lib/funnel'
import Img from '@/components/Img'
import { getAttribution } from '@/lib/attribution'

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']
const WHATSAPP = '919989674894'
const INDIAN_STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Other']

const SG_DATA: Record<string, { headers: string[]; rows: string[][] }> = {
  tops: {
    // Finished garment measurements (XXXL continues the same steps)
    headers: ['Size', 'Bust (in)', 'Waist (in)', 'Shoulder (in)', 'Length (in)'],
    rows: [['XS','34','28','13','21.5'],['S','36','30','13.5','22'],['M','38','32','14','22.5'],['L','40','34','14.5','23'],['XL','42','36','15','23.5'],['XXL','44','38','15.5','24'],['XXXL','46','40','16','24.5']],
  },
  trousers: {
    headers: ['Size', 'Waist (in)', 'Hip (in)', 'Inseam (in)'],
    // Garment measurements of the straight trouser (XXL and XXXL follow the same 2-inch steps)
    rows: [['XS','28','38','29'],['S','30','40','29'],['M','32','42','29'],['L','34','44','29'],['XL','36','46','29'],['XXL','38','48','29'],['XXXL','40','50','29']],
  },
  dresses: {
    headers: ['Size', 'Bust (in)', 'Waist (in)', 'Hip (in)'],
    rows: [['XS','32-33','24-25','33-34'],['S','34-35','26-27','35-36'],['M','36-37','28-29','37-38'],['L','38-40','30-32','39-41'],['XL','41-43','33-35','42-44'],['XXL','44-46','36-38','45-47'],['XXXL','47-49','39-41','48-50']],
  },
}
const CAT_LABELS: Record<string, string> = { top: 'Top', trouser: 'Trouser', dress: 'Dress', blazer: 'Blazer' }
const WEIGHT_COPY: Record<string, [string, string]> = {
  light:      ['Light',      'Fluid drape, minimal structure.'],
  mid:        ['Mid',        'Holds a clean line without stiffness.'],
  structured: ['Structured', 'Firm hand. Keeps its shape through the day.'],
}
const SG_CAT_MAP: Record<string, string> = { trouser: 'trousers', dress: 'dresses' }

export default function ProductDetail({ product, relatedProducts }: { product: Product; relatedProducts: Product[] }) {
  const { addItem } = useCart()
  const [activeImg, setActiveImg] = useState(0)
  const [selectedSize, setSelectedSize] = useState<string | null>(null)
  const [sizeError, setSizeError] = useState(false)
  const [openAcc, setOpenAcc] = useState<number | null>(null)
  const [sgOpen, setSgOpen] = useState(false)
  const [sgTab, setSgTab] = useState('tops')
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [notifySize, setNotifySize] = useState('')
  const [notifyEmail, setNotifyEmail] = useState('')
  const [notifyPhone, setNotifyPhone] = useState('')
  const [notifyError, setNotifyError] = useState(false)
  const [notifySubmitting, setNotifySubmitting] = useState(false)
  const [notifySuccess, setNotifySuccess] = useState(false)
  const [toast, setToast] = useState('')

  // Checkout modal state
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [address1, setAddress1] = useState('')
  const [address2, setAddress2] = useState('')
  const [city, setCity] = useState('')
  const [pincode, setPincode] = useState('')
  const [state, setState] = useState('')
  const [formError, setFormError] = useState(false)

  const images = product.images?.filter(Boolean) || []
  const catLabel = CAT_LABELS[product.category] || product.category
  const sgCat = SG_CAT_MAP[product.category] || 'tops'
  const price = product.price.toLocaleString('en-IN')
  const [couponCode, setCouponCode] = useState<string | null>(null)
  const coupon = couponCode ? checkCoupon(couponCode, product.price).coupon ?? null : null
  const discount = coupon?.discount || 0
  const finalTotal = product.price - discount
  const finalPrice = finalTotal.toLocaleString('en-IN')
    // Save what she types, so an unfinished checkout can be followed up
  useEffect(() => {
    if (!checkoutOpen) return
    saveCheckoutDraft({ firstName, lastName, phone, email, address1, address2, city, state, pincode },
      [{ name: product.name, size: selectedSize, qty: 1, price: product.price }])
  }, [checkoutOpen, firstName, lastName, phone, email, address1, address2, city, state, pincode, selectedSize, product.name, product.price])
  
  useEffect(() => {
    track('view_item', { currency: 'INR', value: product.price, items: [gaItem({ id: product.id, name: product.name, price: product.price, category: product.category })] })
  }, [product.id, product.name, product.price, product.category])
  
  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  function openNotify(size: string) {
    setNotifySize(size)
    setNotifyEmail('')
    setNotifyPhone('')
    setNotifyError(false)
    setNotifySuccess(false)
    setNotifyOpen(true)
  }

  async function submitNotify() {
    if (!notifyEmail && !notifyPhone) {
      setNotifyError(true)
      setTimeout(() => setNotifyError(false), 1500)
      return
    }
    setNotifySubmitting(true)
    try {
      await supabase.from('restock_requests').insert([{
        product_id: product.id,
        product_name: product.name,
        size: notifySize,
        email: notifyEmail || null,
        phone: notifyPhone || null,
      }])
    } catch {}
    setNotifySubmitting(false)
    setNotifySuccess(true)
    setTimeout(() => setNotifyOpen(false), 2500)
  }

  function addToBag() {
    if (!selectedSize) { setSizeError(true); return }
    addItem({
      id: product.id,
      name: product.name,
      slug: product.slug,
      size: selectedSize,
      price: product.price,
      img: product.images?.[0] || '',
    })
    showToast(`Added — ${product.name} / ${selectedSize}`)
  }

  function openCheckout() {
    if (!selectedSize) { setSizeError(true); return }
    setFormError(false)
    setCheckoutOpen(true)
    track('begin_checkout', { currency: 'INR', value: product.price, items: [gaItem({ id: product.id, name: product.name, price: product.price, size: selectedSize, category: product.category })] })
     logCheckoutOpen('product', [{ name: product.name, price: product.price }])
  }

    function sendToWhatsApp() {
    if (!firstName || !phone || !address1 || !city || !pincode || !state) {
      setFormError(true)
      return
    }

    const orderItems = [{ name: product.name, size: selectedSize, qty: 1, price: product.price }]
    const msg = `Hi Formelle, I'd like to place an order.\n\n*ORDER DETAILS*\n- ${product.name} (${selectedSize}) = Rs.${price}${coupon ? `\nDiscount (${coupon.code}) = -Rs.${discount.toLocaleString('en-IN')}` : ''}\n\n*Total: Rs.${finalPrice}*\n\n*DELIVERY ADDRESS*\n${firstName} ${lastName}\n${phone}${email ? '\n' + email : ''}\n${address1}${address2 ? ', ' + address2 : ''}\n${city}, ${state} - ${pincode}\n\n*To complete payment*\nPay Rs.${finalPrice} by UPI to *sushonly@okhdfcbank*\nor GPay / PhonePe to *96434 54955*.\n\nWe'll confirm your order once payment is received. Card and netbanking payments are coming soon. Thank you.`

    // Save the order in the background, then open WhatsApp straight from the tap
    const saving = supabase.from('orders').insert([{
      customer_name: `${firstName} ${lastName}`.trim(),
      phone,
      email: email || null,
      address: `${address1}${address2 ? ', ' + address2 : ''}`,
      city,
      state,
      pincode,
      items: orderItems,
      subtotal: product.price,
      shipping: 0,
      discount_code: coupon?.code || null,
      discount_amount: discount,
      total: finalTotal,
      status: 'pending',
      notes: null,
      session_id: sessionId(),
      ...getAttribution(),
    }]).then(() => {}, () => {})

    track('purchase', {
      transaction_id: newOrderRef(),
      currency: 'INR',
      value: finalTotal,
      ...(coupon ? { coupon: coupon.code } : {}),
      items: [gaItem({ id: product.id, name: product.name, price: product.price, size: selectedSize, category: product.category })],
    })

    openWhatsApp(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, saving)
    setCheckoutOpen(false)
    showToast('Order saved — WhatsApp opened, please send your order')
  }
  const accordions = [
    (product.fabric || product.fabric_weight) ? {
      title: 'Fabric & Material',
      content: product.fabric,
      tags: product.fabric_tags,
      jsx: product.fabric_weight && WEIGHT_COPY[product.fabric_weight] ? (
        <div style={{ marginTop: product.fabric ? '12px' : 0, padding: '10px 12px', background: 'rgba(140,115,85,0.1)', borderLeft: '2px solid var(--accent)' }}>
          <strong>Weight:</strong> {WEIGHT_COPY[product.fabric_weight][0]} — {WEIGHT_COPY[product.fabric_weight][1]}
        </div>
      ) : null,
    } : null,
    product.fit_notes ? { title: 'Fit & Sizing', content: product.fit_notes } : null,
    product.details?.length ? { title: 'Product Details', list: product.details } : null,
    product.care?.length ? { title: 'Care Instructions', list: product.care } : null,
  ].filter(Boolean) as { title: string; content?: string; list?: string[]; tags?: string[]; jsx?: React.ReactNode }[]

  return (
    <main>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span>/</span>
        <Link href="/shop">Shop</Link> <span>/</span>
        <span>{product.name}</span>
      </nav>

      <div className="product-page">
        <div className="product-gallery">
          <div className="thumb-strip">
            {images.map((img, i) => (
              <div key={i} className={`thumb ${i === activeImg ? 'active' : ''}`} onClick={() => setActiveImg(i)}>
                <Img src={img} alt={`${product.name} thumbnail ${i + 1}`} sizes="96px" />
              </div>
            ))}
          </div>
          <div className="main-img-area">
            {images.map((img, i) => (
              <div key={i} className={`main-img-slide ${i === activeImg ? 'active' : ''}`}>
                <Img src={img} alt={i === 0 ? product.name : `${product.name}, view ${i + 1} of ${images.length}`} sizes="(max-width: 900px) 100vw, 50vw" preload={i === 0} />
              </div>
            ))}
            {images.length > 1 && <div className="img-counter">{activeImg + 1} / {images.length}</div>}
          </div>
          <div className="mobile-carousel">
            <div className="carousel-track" style={{ transform: `translateX(-${activeImg * 100}%)` }}>
              {images.map((img, i) => (
                <div key={i} className="carousel-slide"><Img src={img} alt={i === 0 ? product.name : `${product.name}, view ${i + 1} of ${images.length}`} sizes="(max-width: 900px) 100vw, 50vw" preload={i === 0} /></div>
              ))}
            </div>
            {images.length > 1 && <>
              <button className="carousel-arrow prev" onClick={() => setActiveImg((activeImg - 1 + images.length) % images.length)}>‹</button>
              <button className="carousel-arrow next" onClick={() => setActiveImg((activeImg + 1) % images.length)}>›</button>
              <div className="carousel-dots">
                {images.map((_, i) => <div key={i} className={`carousel-dot ${i === activeImg ? 'active' : ''}`} onClick={() => setActiveImg(i)} />)}
              </div>
            </>}
          </div>
        </div>

        <div className="product-info-detail">
          <div className="product-tag-row">
            {product.tag && <span className="ptag">{product.tag}</span>}
            <span className="pcategory">{catLabel}</span>
          </div>
          <h1 className="product-name-h1">{product.name}</h1>
         <div className="product-price-large">
  {product.original_price && product.original_price > product.price ? (
    <>
      <span style={{ fontSize: '20px', color: 'rgba(44,44,42,0.4)', textDecoration: 'line-through', marginRight: '12px' }}>
        ₹{product.original_price.toLocaleString('en-IN')}
      </span>
      <span style={{ color: '#c0392b' }}>₹{price}</span>
    </>
  ) : (
    <span>₹{price}</span>
  )}
</div>
          <p className="product-short-desc">{product.description}</p>

          <div className="size-section">
            <div className="size-row-head">
              <span className="size-heading">Select Size</span>
              <button className="size-guide-btn" onClick={() => { setSgTab(sgCat); setSgOpen(true) }}>Size Guide</button>
            </div>
            <div className="size-chips">
              {ALL_SIZES.map(sz => {
                const soldOut = (product.sold_out_sizes || []).includes(sz)
                return soldOut ? (
                  <div key={sz} className="size-chip sold-out" onClick={() => openNotify(sz)}>
                    {sz}
                    <span className="notify-badge">Notify me</span>
                  </div>
                ) : (
                  <button key={sz} className={`size-chip ${selectedSize === sz ? 'active' : ''}`} onClick={() => { setSelectedSize(sz); setSizeError(false) }}>
                    {sz}
                  </button>
                )
              })}
            </div>
            {sizeError && <p className="size-error">Please select a size to continue</p>}
            {selectedSize && <p className="selected-size-display">Selected: {selectedSize}</p>}
          </div>

          <div className="cta-row">
            <button className="btn-add-bag" onClick={addToBag}>Add to Bag</button>
            <button className="btn-whatsapp-order" onClick={openCheckout}>💬 &nbsp; Order on WhatsApp</button>
          </div>

          <div className="policy-strip">
            <p><span>Delivery</span>Free across India. 5–7 days outside Hyderabad.</p>
            <p><span>Returns</span>Free returns within 3 days, free exchanges within 7 days of delivery, for unworn pieces with tags attached. <a href="/shipping-and-exchange" style={{ textDecoration: 'underline' }}>Details</a></p>
          </div>

          <div className="accordion">
            {accordions.map((acc, i) => (
              <div key={i} className="acc-item">
                <div className="acc-trigger" onClick={() => setOpenAcc(openAcc === i ? null : i)}>
                  <span>{acc.title}</span>
                  <span className="acc-icon" style={{ transform: openAcc === i ? 'rotate(45deg)' : 'rotate(0deg)' }}>+</span>
                </div>
                <div style={{ maxHeight: openAcc === i ? '400px' : '0px', overflow: 'hidden', transition: 'max-height 0.4s ease' }}>
                  <div className="acc-content">
                    {acc.content}
                    {acc.jsx}
                    {acc.tags && acc.tags.length > 0 && (
                      <div className="fabric-tags">{acc.tags.map((t, ti) => <span key={ti} className="fabric-tag">{t}</span>)}</div>
                    )}
                    {acc.list && <ul>{acc.list.map((li, li_i) => <li key={li_i}>{li}</li>)}</ul>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {relatedProducts.length > 0 && (
        <section className="also-like">
          <div className="also-header">
            <h2 className="also-title">You may <em>also like</em></h2>
          
          <Link href="/shop" style={{ fontSize: '10px', letterSpacing: '2.5px', textTransform: 'uppercase', color: 'var(--charcoal)', fontWeight: 500, textDecoration: 'underline' }}>View all</Link>
          </div>
          <div className="also-grid">
            {relatedProducts.slice(0, 4).map(p => (
              <Link key={p.id} href={`/product/${p.slug}`} className="also-card">
                <div className="also-img">
                  {p.images?.[0] && <Img src={p.images[0]} alt={p.name} sizes="(max-width: 900px) 50vw, 25vw" />}
                </div>
                <div className="also-info">
                  <div className="also-cat">{CAT_LABELS[p.category] || p.category}</div>
                  <div className="also-name">{p.name}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* SIZE GUIDE MODAL */}
      {sgOpen && (
        <div className="sg-overlay" onClick={(e) => e.target === e.currentTarget && setSgOpen(false)}>
          <div className="sg-modal">
            <div className="sg-head">
              <div className="sg-head-title">Size Guide</div>
              <button className="sg-close" onClick={() => setSgOpen(false)}>✕</button>
            </div>
            <div className="sg-body">
              <div className="sg-tabs">
                {['tops', 'trousers', 'dresses'].map(t => (
                  <button key={t} className={`sg-tab ${sgTab === t ? 'active' : ''}`} onClick={() => setSgTab(t)}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>
              <table className="sg-table">
                <thead><tr>{SG_DATA[sgTab].headers.map(h => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>
                  {SG_DATA[sgTab].rows.map((row, ri) => (
                    <tr key={ri}>{row.map((cell, ci) => <td key={ci}>{cell}</td>)}</tr>
                  ))}
                </tbody>
              </table>
              {sgTab !== 'dresses' && <p className="sg-note">Measurements are of the finished garment, in inches.</p>}
              <p className="sg-note">If between sizes, size up for a relaxed fit.</p>
            </div>
          </div>
        </div>
      )}

      {/* NOTIFY ME MODAL */}
      {notifyOpen && (
        <div className="notify-overlay" onClick={(e) => e.target === e.currentTarget && setNotifyOpen(false)}>
          <div className="notify-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '24px', fontWeight: 300 }}>Notify Me</h3>
              <button onClick={() => setNotifyOpen(false)} style={{ fontSize: '20px', color: 'rgba(44,44,42,0.5)' }}>✕</button>
            </div>
            <p style={{ fontSize: '10px', letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--accent)', margin: '18px 0 6px' }}>{product.name} — Size {notifySize}</p>
            <p style={{ fontSize: '12px', color: 'rgba(44,44,42,0.6)', lineHeight: 1.7, marginBottom: '24px' }}>We&apos;ll reach out the moment this is back in stock.</p>
            {!notifySuccess ? (
              <>
                <label className="notify-label">Email</label>
                <input type="email" className={`notify-input ${notifyError ? 'error' : ''}`} placeholder="your@email.com" value={notifyEmail} onChange={e => setNotifyEmail(e.target.value)} />
                <label className="notify-label">Phone <span style={{ fontWeight: 300, textTransform: 'none', letterSpacing: 0 }}>(optional)</span></label>
                <input type="tel" className="notify-input" placeholder="+91 98765 43210" value={notifyPhone} onChange={e => setNotifyPhone(e.target.value)} />
                <button className="notify-btn" onClick={submitNotify} disabled={notifySubmitting}>
                  {notifySubmitting ? 'Saving…' : 'Notify Me'}
                </button>
                <p style={{ fontSize: '10px', color: 'rgba(44,44,42,0.4)', textAlign: 'center', marginTop: '10px' }}>No spam. One message when it&apos;s ready.</p>
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px 0 8px' }}>
                <p style={{ fontFamily: 'var(--font-display)', fontSize: '22px', fontStyle: 'italic', color: 'var(--accent)', marginBottom: '8px' }}>You&apos;re on the list.</p>
                <p style={{ fontSize: '12px', color: 'rgba(44,44,42,0.6)' }}>We&apos;ll reach out as soon as it&apos;s back in stock.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHECKOUT MODAL — delivery details before WhatsApp */}
      {checkoutOpen && (
        <div className="checkout-overlay" onClick={(e) => e.target === e.currentTarget && setCheckoutOpen(false)}>
          <div className="checkout-modal">
            <div className="checkout-header">
              <div className="checkout-logo">Formelle</div>
              <button className="checkout-close" onClick={() => setCheckoutOpen(false)}>✕</button>
            </div>
            <div className="checkout-body">
              <p className="checkout-section-title">Delivery Details</p>
              <div className="form-row">
                <div className="form-group"><label>First Name *</label><input type="text" value={firstName} onChange={e => setFirstName(e.target.value)} /></div>
                <div className="form-group"><label>Last Name</label><input type="text" value={lastName} onChange={e => setLastName(e.target.value)} /></div>
              </div>
                          <div className="form-group"><label>Phone *</label><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} /><p className="form-hint" style={{ fontSize: '11px', color: 'rgba(44,44,42,0.55)', marginTop: '4px' }}>We&rsquo;ll use this to confirm your order on WhatsApp.</p></div>
              <div className="form-group"><label>Email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
              <div className="form-group"><label>Address Line 1 *</label><input type="text" placeholder="Flat / Building / Street" value={address1} onChange={e => setAddress1(e.target.value)} /></div>
              <div className="form-group"><label>Address Line 2</label><input type="text" placeholder="Area / Landmark (optional)" value={address2} onChange={e => setAddress2(e.target.value)} /></div>
              <div className="form-row">
                <div className="form-group"><label>City *</label><input type="text" value={city} onChange={e => setCity(e.target.value)} /></div>
                <div className="form-group"><label>Pincode *</label><input type="text" inputMode="numeric" maxLength={6} value={pincode} onChange={e => setPincode(e.target.value)} /></div>
              </div>
              <div className="form-group">
                <label>State *</label>
                <select value={state} onChange={e => setState(e.target.value)}>
                  <option value="">Select State</option>
                  {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              {formError && <p className="size-error" style={{ marginBottom: '12px' }}>Please fill in all required fields</p>}
              <hr className="divider" />
              <p className="checkout-section-title">Order Summary</p>
              <div className="order-summary-item"><span>{product.name} ({selectedSize})</span><span style={{ fontFamily: 'var(--font-display)', fontSize: '18px' }}>₹{price}</span></div>
              <CouponInput subtotal={product.price} applied={coupon} onApply={setCouponCode} onRemove={() => setCouponCode(null)} />
              {coupon && (
                <div className="price-line"><span>Discount ({coupon.code})</span><span>−₹{discount.toLocaleString('en-IN')}</span></div>
              )}
              <div className="order-grand"><span>Total</span><span>₹{finalPrice}</span></div>
              <hr className="divider" />
              <p className="checkout-section-title">Payment</p>
              <div className="wa-info">
                <div className="wa-info-icon">💬</div>
                <div className="wa-info-text"><strong>How it works</strong>WhatsApp opens with your order and our payment details.</div>
              </div>
              <p className="secure-note" style={{ marginBottom: '12px' }}>Free returns within 3 days and free exchanges within 7 days of delivery.</p>
              <button className="btn-wa" onClick={sendToWhatsApp}>✅ &nbsp; Confirm Order on WhatsApp</button>
              <p className="secure-note">Zero extra charges · Pay via UPI after confirmation</p>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast show">{toast}</div>}
    </main>
  )
}
