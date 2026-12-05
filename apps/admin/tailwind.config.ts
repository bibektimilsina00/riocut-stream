import type { Config } from 'tailwindcss'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const preset = require('@riocut/config/tailwind/preset')

// Linear's dark neutrals with the Riocut brand teal as accent. `gray` is redefined so every admin
// page picks up the neutrals; new code should use the named tokens below. Change ACCENT to rebrand.
const ACCENT = {
    50: '#f0fdfa', 100: '#ccfbf1', 200: '#99f6e4', 300: '#5eead4', 400: '#2dd4bf',
    500: '#14b8a6', 600: '#0d9488', 700: '#0f766e', 800: '#115e59', 900: '#134e4a', 950: '#042f2e',
    // Riocut brand teal (logo #2dd4bf). Bright, so text on it is dark (accent-fg).
    DEFAULT: '#2dd4bf', hover: '#5eead4', fg: '#042f2e',
}

const config: Config = {
    presets: [preset],
    content: [
        './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
        './src/components/**/*.{js,ts,jsx,tsx,mdx}',
        './src/app/**/*.{js,ts,jsx,tsx,mdx}',
        '../../packages/ui/src/**/*.{js,ts,jsx,tsx,mdx}',
        '../../packages/auth/src/**/*.{js,ts,jsx,tsx,mdx}',
        '../../packages/realtime/src/**/*.{js,ts,jsx,tsx,mdx}',
    ],
    theme: {
        extend: {
            colors: {
                gray: {
                    50: '#ededef', 100: '#e2e2e5', 200: '#c9c9ce', 300: '#a8a8ae', 400: '#8b8b92',
                    500: '#6b6b72', 600: '#45454b', 700: '#2f2f34', 800: '#26262a', 900: '#151517', 950: '#0f0f10',
                },
                teal: ACCENT,
                accent: ACCENT,
                // Named surfaces (Linear): page, panels/sidebar, raised rows/hover, hairline borders.
                // Neutral greys from Linear's current dark UI: sidebar/outer, main panel, cards, hover.
                canvas: '#0f0f10',
                panel: '#151517',
                raised: { DEFAULT: '#1a1a1c', hover: '#222225' },
                line: { DEFAULT: '#26262a', strong: '#323237' },
                fg: { DEFAULT: '#ededef', 2: '#c9c9ce', 3: '#8b8b92', 4: '#6b6b72' },
            },
            // The shared preset reads var(--radius), which the admin doesn't define (everything came out
            // square). Fixed values instead, close to Linear.
            // Linear: labels 4, controls 8, cards 12, dialogs/popovers 16, icon buttons full.
            borderRadius: { sm: '4px', DEFAULT: '4px', md: '8px', lg: '10px', xl: '12px', '2xl': '16px' },
            fontSize: { '2xs': ['11px', '16px'], 13: ['13px', '20px'] },
            boxShadow: { pop: '0 0 0 1px #2a2a2e, 0 16px 48px -12px rgba(0,0,0,0.7)' },
        },
    },
}

export default config
