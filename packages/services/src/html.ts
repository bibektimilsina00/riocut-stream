import sanitizeHtml from 'sanitize-html';

/**
 * Clean blog post HTML: keeps what the admin editor produces (text formatting, headings, lists,
 * tables, images, YouTube/Vimeo embeds, <video>, Tailwind classes) and drops scripts, event
 * handlers, `javascript:` links, inline styles and iframes from any other host.
 * Run on save (admin) and on render (blog), so older posts are covered too.
 */
export function sanitizePostHtml(html: string): string {
    return sanitizeHtml(html ?? '', {
        allowedTags: [
            'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'blockquote', 'pre', 'code',
            'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'sub', 'sup', 'small', 'span', 'div',
            'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'a', 'img', 'figure', 'figcaption', 'picture', 'source',
            'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'iframe', 'video',
            'details', 'summary',
        ],
        allowedAttributes: {
            '*': ['class', 'id', 'title', 'aria-label'],
            a: ['href', 'target', 'rel', 'name'],
            img: ['src', 'srcset', 'alt', 'width', 'height', 'loading', 'decoding'],
            source: ['src', 'srcset', 'type', 'media'],
            video: ['src', 'controls', 'poster', 'width', 'height', 'preload', 'muted', 'loop', 'playsinline'],
            iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder', 'loading', 'referrerpolicy'],
            th: ['colspan', 'rowspan', 'scope'],
            td: ['colspan', 'rowspan'],
            ol: ['start', 'type'],
        },
        allowedSchemes: ['http', 'https', 'mailto'],
        allowedSchemesByTag: { img: ['http', 'https', 'data'] },
        allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
        allowProtocolRelative: false,
        transformTags: {
            // External links open safely in a new tab.
            a: (tag, attribs) => {
                const external = /^https?:\/\//i.test(attribs.href ?? '') && !/^https?:\/\/([a-z0-9-]+\.)*riocut\.com/i.test(attribs.href ?? '');
                return { tagName: 'a', attribs: external ? { ...attribs, target: '_blank', rel: 'noopener noreferrer nofollow' } : attribs };
            },
        },
    });
}
