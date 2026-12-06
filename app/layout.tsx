import './globals.css'

import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { RegisterServiceWorker } from '@/components/RegisterServiceWorker'

const interfaceFont = localFont({
  src: '../public/fonts/manrope-latin.woff2',
  variable: '--font-interface',
  display: 'swap',
  weight: '400 700',
})

const editorialFont = localFont({
  src: '../public/fonts/newsreader-latin.woff2',
  variable: '--font-editorial',
  display: 'swap',
  weight: '400 700',
})

export const metadata: Metadata = {
  metadataBase: new URL('https://plaenc.vercel.app'),
  title: { default: 'PlaENC', template: '%s | PlaENC' },
  description: 'Registra tus movimientos y entiende tu plata en contexto.',
  openGraph: {
    type: 'website',
    locale: 'es_CO',
    siteName: 'PlaENC',
    title: 'PlaENC | Tu plata, en contexto',
    description: 'Registra tus movimientos y entiende dónde está tu plata y para qué la separaste.',
    url: 'https://plaenc.vercel.app/inicio',
    images: [{ url: '/icons/icon-512.png?v=coffee-plant-1', width: 512, height: 512, alt: 'PlaENC' }],
  },
  twitter: {
    card: 'summary',
    title: 'PlaENC | Tu plata, en contexto',
    description: 'Registra tus movimientos y entiende dónde está tu plata y para qué la separaste.',
    images: ['/icons/icon-512.png?v=coffee-plant-1'],
  },
  manifest: '/manifest.webmanifest?v=coffee-plant-1',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'PlaENC' },
  icons: {
    icon: [
      { url: '/favicon.svg?v=coffee-plant-1', type: 'image/svg+xml' },
      { url: '/icons/favicon-16.png?v=coffee-plant-1', sizes: '16x16', type: 'image/png' },
      { url: '/icons/favicon-32.png?v=coffee-plant-1', sizes: '32x32', type: 'image/png' },
    ],
    shortcut: '/favicon.ico?v=coffee-plant-1',
    apple: '/icons/apple-touch-icon.png?v=coffee-plant-1',
  },
}

export const viewport: Viewport = {
  themeColor: '#304828',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-CO">
      <body className={`${interfaceFont.variable} ${editorialFont.variable}`}>
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  )
}
