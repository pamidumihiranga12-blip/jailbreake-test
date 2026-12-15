/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './src/renderer/index.html',
    './src/renderer/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#090C11',
        surface: '#0E131B',
        card: '#121822',
        cardHover: '#161E2B',
        inset: '#0B0F16',
        borderSubtle: '#1E2736',
        borderStrong: '#2C394F',
        accent: {
          DEFAULT: '#38BDF8',
          hover: '#7DD3FC',
          muted: 'rgba(56, 189, 248, 0.12)',
        },
        status: {
          ok: '#10B981',
          warn: '#F59E0B',
          err: '#F43F5E',
          info: '#38BDF8',
          muted: '#64748B',
        },
      },
      fontFamily: {
        sans: ['"Segoe UI Variable Text"', '"Segoe UI"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Cascadia Code"', '"JetBrains Mono"', 'Consolas', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 0 0 rgba(255,255,255,0.03) inset, 0 8px 24px -12px rgba(0,0,0,0.65)',
        glow: '0 0 0 1px rgba(56, 189, 248, 0.35), 0 0 20px -4px rgba(56, 189, 248, 0.25)',
      },
    },
  },
  plugins: [],
};
