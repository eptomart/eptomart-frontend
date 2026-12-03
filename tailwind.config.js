/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // ── Primary orange — exact #F4941C from logo ─────────────
        // Theme-able: values live in CSS variables (index.css :root) so a festival theme can recolour the whole app.
        primary: {
          50: 'rgb(var(--c-primary-50) / <alpha-value>)',
          100: 'rgb(var(--c-primary-100) / <alpha-value>)',
          200: 'rgb(var(--c-primary-200) / <alpha-value>)',
          300: 'rgb(var(--c-primary-300) / <alpha-value>)',
          400: 'rgb(var(--c-primary-400) / <alpha-value>)',
          500: 'rgb(var(--c-primary-500) / <alpha-value>)',
          600: 'rgb(var(--c-primary-600) / <alpha-value>)',
          700: 'rgb(var(--c-primary-700) / <alpha-value>)',
          800: 'rgb(var(--c-primary-800) / <alpha-value>)',
          900: 'rgb(var(--c-primary-900) / <alpha-value>)',
        },
        // ── Brand green — exact #6DB651 from logo ────────────────
        green: {
          50: 'rgb(var(--c-green-50) / <alpha-value>)',
          100: 'rgb(var(--c-green-100) / <alpha-value>)',
          200: 'rgb(var(--c-green-200) / <alpha-value>)',
          300: 'rgb(var(--c-green-300) / <alpha-value>)',
          400: 'rgb(var(--c-green-400) / <alpha-value>)',
          500: 'rgb(var(--c-green-500) / <alpha-value>)',
          600: 'rgb(var(--c-green-600) / <alpha-value>)',
          700: 'rgb(var(--c-green-700) / <alpha-value>)',
          800: 'rgb(var(--c-green-800) / <alpha-value>)',
          900: 'rgb(var(--c-green-900) / <alpha-value>)',
        },
        // ── Navy — exact #0B1928 from logo background ─────────────
        navy: {
          50: 'rgb(var(--c-navy-50) / <alpha-value>)',
          100: 'rgb(var(--c-navy-100) / <alpha-value>)',
          200: 'rgb(var(--c-navy-200) / <alpha-value>)',
          300: 'rgb(var(--c-navy-300) / <alpha-value>)',
          400: 'rgb(var(--c-navy-400) / <alpha-value>)',
          500: 'rgb(var(--c-navy-500) / <alpha-value>)',
          600: 'rgb(var(--c-navy-600) / <alpha-value>)',
          700: 'rgb(var(--c-navy-700) / <alpha-value>)',
          800: 'rgb(var(--c-navy-800) / <alpha-value>)',
          900: 'rgb(var(--c-navy-900) / <alpha-value>)',
        },
        // Express brand colour — theme-able (defaults below are Tailwind's own indigo)
        indigo: {
          50: 'rgb(var(--c-indigo-50) / <alpha-value>)',
          100: 'rgb(var(--c-indigo-100) / <alpha-value>)',
          200: 'rgb(var(--c-indigo-200) / <alpha-value>)',
          300: 'rgb(var(--c-indigo-300) / <alpha-value>)',
          400: 'rgb(var(--c-indigo-400) / <alpha-value>)',
          500: 'rgb(var(--c-indigo-500) / <alpha-value>)',
          600: 'rgb(var(--c-indigo-600) / <alpha-value>)',
          700: 'rgb(var(--c-indigo-700) / <alpha-value>)',
          800: 'rgb(var(--c-indigo-800) / <alpha-value>)',
          900: 'rgb(var(--c-indigo-900) / <alpha-value>)',
          950: 'rgb(var(--c-indigo-950) / <alpha-value>)',
        },
        brand: '#f4941c',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      screens: {
        xs: '375px',
      },
      boxShadow: {
        // Layered, soft "premium marketplace" shadows
        card:        '0 1px 2px rgba(11,25,40,0.04), 0 2px 8px rgba(11,25,40,0.04)',
        'card-hover':'0 4px 12px rgba(11,25,40,0.08), 0 12px 32px rgba(11,25,40,0.10)',
        float:       '0 8px 30px rgba(11,25,40,0.12)',
        glow:        '0 0 0 3px rgba(244,148,28,0.15)',
        'top-bar':   '0 -8px 24px rgba(11,25,40,0.10)',
      },
      keyframes: {
        'fade-in-up': {
          '0%':   { opacity: 0, transform: 'translateY(12px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%':   { opacity: 0 },
          '100%': { opacity: 1 },
        },
        'scale-in': {
          '0%':   { opacity: 0, transform: 'scale(0.96)' },
          '100%': { opacity: 1, transform: 'scale(1)' },
        },
        'slide-up': {
          '0%':   { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.45s cubic-bezier(0.16,1,0.3,1) both',
        'fade-in':    'fade-in 0.35s ease both',
        'scale-in':   'scale-in 0.25s cubic-bezier(0.16,1,0.3,1) both',
        'slide-up':   'slide-up 0.35s cubic-bezier(0.16,1,0.3,1) both',
      },
    },
  },
  plugins: [],
};
