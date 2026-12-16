import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import Nav from '@/components/Nav'
import ShopTheLook from '@/components/ShopTheLook'
import WardrobeLooks from '@/components/WardrobeLooks'
import { buildEntrance } from '@/lib/entrance'
import { supabase } from '@/lib/supabase'
import type { Product } from '@/lib/types'

export const metadata: Metadata = {
  alternates: { canonical: '/wardrobe' },
  title: 'The Wardrobe — How do you want to show up? | Formelle',
  description: 'Identity-led workwear. Choose the energy — Confident, Authoritative, Composed, Bold, Magnetic, Effortless — and Formelle curates the looks.',
}

export const revalidate = 60

export default async function WardrobePage() {
  const { data } = await supabase.from('products').select('*').eq('is_active', true)
  const looks = buildEntrance((data || []) as Product[])
  return (
    <>
      <Nav />

      <Suspense fallback={<ShopTheLook looks={looks} heading="h1" />}>
        <WardrobeLooks looks={looks} />
      </Suspense>

      <div style={{ textAlign: 'center', padding: '56px 24px 80px' }}>
        <Link href="/shop" className="btn-shop-collection">Shop the Full Collection</Link>
      </div>
    </>
  )
}
