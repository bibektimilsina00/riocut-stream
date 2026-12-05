import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import SessionProvider from '@riocut/auth/components/SessionProvider'

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' })

// The admin is private: no indexing, no social cards, no third-party scripts.
export const metadata: Metadata = {
    title: { default: 'Riocut Admin', template: '%s · Riocut Admin' },
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
    icons: {
        icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/favicon.ico', sizes: '32x32' }],
        apple: '/apple-touch-icon.png',
    },
}

export const viewport: Viewport = { themeColor: '#0f0f10', colorScheme: 'dark', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" className="dark">
            <body className={`${inter.className} bg-canvas text-fg antialiased`} suppressHydrationWarning>
                <SessionProvider>
                    {children}
                </SessionProvider>
            </body>
        </html>
    )
}
