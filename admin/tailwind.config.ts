import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F8F6F2',
        surface: '#FFFFFF',
        ink: '#1D1E22',
        charcoal: '#4B4B4D',
        muted: '#6E6F73',
        stone: '#BDBFC1',
        hairline: '#E6E2DA',
        brand: {
          DEFAULT: '#A02B2D',
          dark: '#822022',
          light: '#FBF2F2',
          border: '#E8C5C6',
          amber: '#B06D19',
          amberLight: '#FDF6EA',
        },
      },
      fontFamily: {
        sans: ['var(--font-plus-jakarta)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains)', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
