/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: { DEFAULT: '#171719', 900: '#0E0E10', 800: '#1E1D20', 700: '#29272B' },
        crimson: { DEFAULT: '#C52E43', 600: '#A8233A', 700: '#86192D', 400: '#E04A5F' },
        ivory: { DEFAULT: '#F4EDE3', 200: '#E9DFD1' },
        slate: { DEFAULT: '#77747A', 400: '#9A979D' },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(197,46,67,.55), 0 0 24px rgba(197,46,67,.45)',
        'glow-lg': '0 0 0 2px rgba(224,74,95,.8), 0 0 48px rgba(197,46,67,.6)',
        card: '0 6px 16px rgba(0,0,0,.45), 0 1px 2px rgba(0,0,0,.4)',
      },
    },
  },
  plugins: [],
};
