import type { ThemeId } from '../types/drt';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  isDark: boolean;
  bg: string;
  text: string;
  primary: string;
  secondary: string;
}

export const THEMES: ThemeDefinition[] = [
  {
    id: 'neon-developer',
    name: 'Neon Developer',
    description: 'High-contrast dark terminal aesthetic with neon emerald & lime accents.',
    isDark: true,
    bg: '#0B0F0C',
    text: '#E8F5EC',
    primary: '#39FF88',
    secondary: '#D4FF3F'
  },
  {
    id: 'white',
    name: 'White',
    description: 'Crisp daylight surface with deep forest emerald and warm amber accents.',
    isDark: false,
    bg: '#FFFFFF',
    text: '#1C1917',
    primary: '#047857',
    secondary: '#B45309'
  },
  {
    id: 'amber-charcoal',
    name: 'Amber and Charcoal',
    description: 'Warm charcoal studio surface with rich amber and burnt orange accents.',
    isDark: true,
    bg: '#1D1B19',
    text: '#F7F1E6',
    primary: '#F5A524',
    secondary: '#E76F2E'
  },
  {
    id: 'sage-forest',
    name: 'Sage and Forest Green',
    description: 'Calm botanical sage backdrop with grounded forest green accents.',
    isDark: false,
    bg: '#F1F4EE',
    text: '#1F2A22',
    primary: '#2F5D3A',
    secondary: '#8AA67E'
  },
  {
    id: 'terracotta',
    name: 'Terracotta',
    description: 'Warm sand-clay canvas with terracotta and desert copper accents.',
    isDark: false,
    bg: '#FBF3EE',
    text: '#3A241C',
    primary: '#A8472B',
    secondary: '#D9895B'
  },
  {
    id: 'monochrome',
    name: 'Monochrome',
    description: 'Editorial pure black-and-ash minimal contrast.',
    isDark: false,
    bg: '#FAFAFA',
    text: '#111111',
    primary: '#111111',
    secondary: '#6B6B6B'
  }
];

export const DEFAULT_THEME: ThemeId = 'white';

export function getThemeDefinition(id: ThemeId): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? THEMES[1];
}

export function applyThemeToDocument(themeId: ThemeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', themeId);
  const def = getThemeDefinition(themeId);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', def.bg);
  }
}
