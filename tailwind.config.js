/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--drt-bg)',
        surface: 'var(--drt-surface)',
        'surface-2': 'var(--drt-surface-2)',
        sidebar: 'var(--drt-sidebar)',
        text: 'var(--drt-text)',
        muted: 'var(--drt-muted)',
        border: 'var(--drt-border)',
        primary: 'var(--drt-primary)',
        'primary-fg': 'var(--drt-primary-fg)',
        secondary: 'var(--drt-secondary)',
        'secondary-fg': 'var(--drt-secondary-fg)',
        danger: 'var(--drt-danger)',
        warning: 'var(--drt-warning)',
        success: 'var(--drt-success)'
      }
    }
  },
  plugins: []
};
