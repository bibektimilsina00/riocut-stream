import { generateTVMetadata, generateTVJSONLD } from '@/lib/seo'
import { getDetail } from '@/lib/tmdb-server'
import type { TVDetails } from '@/lib/api/tmdb'

// Cached for an hour (ISR). No titles at build time: each is rendered on its first visit.
export const revalidate = 3600
export function generateStaticParams() { return [] }

interface Props {
    children: React.ReactNode
    params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props) {
    const { id } = await params
    return generateTVMetadata(await getDetail<TVDetails>('tv', Number(id)))
}

export default async function TVLayout({ children, params }: Props) {
    const { id } = await params
    const jsonLd = generateTVJSONLD(await getDetail<TVDetails>('tv', Number(id)))
    return (
        <>
            {jsonLd && (
                // Plain <script>: next/script would inject it after load, out of sight of crawlers.
                <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
            )}
            {children}
        </>
    )
}
