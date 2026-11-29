import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    // Keep each optimised image for a year. Supabase sends a 1-hour cache header,
    // so without this Vercel re-optimises the same photo every hour and bills it again.
    // Safe because admin uploads get a new file name, so a replaced photo is a new URL.
    minimumCacheTTL: 31536000,
    // Fewer widths and one format = far fewer versions of each photo to generate
    formats: ['image/webp'],
    deviceSizes: [640, 828, 1080, 1920],
    imageSizes: [96, 256, 384],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'psdaycsuawyoqtppbgec.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/identity/:id',
        destination: '/wardrobe/:id',
        permanent: true,
      },
      {
        source: '/looks/:slug',
        destination: '/wardrobe/looks/:slug',
        permanent: true,
      },
    ]
  },
}

export default nextConfig
