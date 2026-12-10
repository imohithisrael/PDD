/** Colours come from CSS variables (src/styles/index.css) so light and dark themes share one set of class names. */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class'],
  theme: {
    extend: {
      colors: {
        primary: v('primary'),
        'primary-ink': v('primary-ink'),
        secondary: v('secondary'),
        accent: v('accent'),
        bg: v('bg'),
        surface: v('surface'),
        sunken: v('sunken'),
        ink: v('ink'),
        muted: v('muted'),
        line: v('line'),
        warn: v('warn'),
        danger: v('danger'),
        good: v('good'),
        amber: v('amber'),
        plate: v('plate'),
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        brand: ['Poppins', 'Inter', 'sans-serif'],
      },
      fontSize: {
        xs: ['0.75rem', { lineHeight: '1.1rem' }],
        sm: ['0.875rem', { lineHeight: '1.35rem' }],
        base: ['1rem', { lineHeight: '1.6rem' }],
        lg: ['1.125rem', { lineHeight: '1.7rem' }],
        xl: ['1.375rem', { lineHeight: '1.9rem' }],
        '2xl': ['1.75rem', { lineHeight: '2.2rem' }],
        '3xl': ['2.5rem', { lineHeight: '2.9rem' }],
      },
      borderRadius: { DEFAULT: '6px', md: '8px', lg: '12px' },
      maxWidth: { prose: '68ch' },
    },
  },
  plugins: [],
};
