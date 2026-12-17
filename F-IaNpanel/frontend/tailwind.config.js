/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: {
          50: '#FFFDF7',
          100: '#FBF6E9',
          200: '#F7F1E1',
          300: '#EDE2C8',
          400: '#E2D2AE',
        },
        tinta: {
          950: '#141210',
          900: '#1C1917',
          800: '#292524',
          700: '#44403C',
        },
        sogan: {
          DEFAULT: '#6B4226',
          dark: '#4E2F1A',
          light: '#8B5E3C',
        },
        kunyit: {
          DEFAULT: '#E2AE22',
          bright: '#F4C946',
          dark: '#C49212',
        },
        bata: {
          DEFAULT: '#B4532A',
          light: '#D46E42',
          soft: '#FBE5DC',
        },
        pandan: {
          DEFAULT: '#2D6A4F',
          light: '#40916C',
          soft: '#DDF2E7',
        },
        nila: {
          DEFAULT: '#1F3A5F',
          light: '#2E5485',
          soft: '#DDE7F5',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Plus Jakarta Sans', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
        jawa: ['Noto Sans Javanese', 'serif'],
      },
      boxShadow: {
        brutal: '4px 4px 0px #1C1917',
        'brutal-sm': '2px 2px 0px #1C1917',
        'brutal-lg': '6px 6px 0px #1C1917',
        'brutal-sogan': '4px 4px 0px #6B4226',
        'brutal-kunyit': '4px 4px 0px #D4A017',
      },
    },
  },
  plugins: [],
};
