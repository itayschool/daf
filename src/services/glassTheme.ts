import type {
  CornerStyle,
  FontScale,
  GlassIntensity,
  ThemePreset,
  TileStyle,
  WorkspacePreferences,
} from '../types/library';

export const GLASS_BLUR_PX: Record<GlassIntensity, number> = {
  clear: 10,
  subtle: 16,
  balanced: 22,
  frosted: 32,
};

export const GLASS_SATURATE_PCT: Record<GlassIntensity, number> = {
  clear: 125,
  subtle: 150,
  balanced: 185,
  frosted: 215,
};

export const CORNER_RADII: Record<
  CornerStyle,
  { panel: string; tile: string; card: string; input: string; inner: string }
> = {
  sharp: {
    panel: '10px',
    tile: '8px',
    card: '12px',
    input: '8px',
    inner: '6px',
  },
  rounded: {
    panel: '20px',
    tile: '14px',
    card: '18px',
    input: '14px',
    inner: '10px',
  },
  squircle: {
    panel: '28px',
    tile: '18px',
    card: '24px',
    input: '16px',
    inner: '14px',
  },
};

export const FONT_SCALE_PX: Record<FontScale, string> = {
  compact: '15px',
  default: '16px',
  comfortable: '17.5px',
};

export const CURATED_ACCENTS: Array<{ id: string; hex: string; labelEn: string; labelHe: string }> = [
  { id: 'theme', hex: '', labelEn: 'Theme Default', labelHe: 'ברירת מחדל' },
  { id: 'sapphire', hex: '#2563EB', labelEn: 'Sapphire', labelHe: 'ספיר' },
  { id: 'indigo', hex: '#5B67F1', labelEn: 'Iris', labelHe: 'איריס' },
  { id: 'teal', hex: '#0D9488', labelEn: 'Lagoon', labelHe: 'לגונה' },
  { id: 'emerald', hex: '#059669', labelEn: 'Jade', labelHe: 'ירקן' },
  { id: 'amber', hex: '#D97706', labelEn: 'Amber', labelHe: 'ענבר' },
  { id: 'coral', hex: '#E11D48', labelEn: 'Rose', labelHe: 'ורד' },
  { id: 'violet', hex: '#7C3AED', labelEn: 'Amethyst', labelHe: 'אחלמה' },
  { id: 'graphite', hex: '#334155', labelEn: 'Slate', labelHe: 'צפחה' },
];

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return null;
}

function relativeLuminance({ r, g, b }: { r: number; g: number; b: number }): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Picks high-contrast foreground text (#FFFFFF or #0B0F17) for any custom hex accent.
 */
export function computeContrastText(hex: string, fallback = '#FFFFFF'): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return fallback;
  const lum = relativeLuminance(rgb);
  const whiteContrast = 1.05 / (lum + 0.05);
  const darkContrast = (lum + 0.05) / (0.004 + 0.05);
  return darkContrast > whiteContrast ? '#0B0F17' : '#FFFFFF';
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  if (!rgb) return `rgba(59, 130, 246, ${clamped})`;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${clamped})`;
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function isValidHexColor(hex: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim());
}

export interface ComputedGlassVars {
  accentPrimary: string;
  accentText: string;
  accentSoft: string;
  accentGlow: string;
  glassBlur: string;
  glassSaturate: string;
  surfaceAlpha: string;
  surfaceStrongAlpha: string;
  tileAlpha: string;
  borderAlpha: string;
  specularAlpha: string;
  radiusPanel: string;
  radiusTile: string;
  radiusCard: string;
  radiusInput: string;
  radiusInner: string;
  fontScale: string;
  meshA: string;
  meshB: string;
  meshC: string;
  tileStyle: TileStyle;
}

export function computeGlassVars(
  theme: ThemePreset,
  prefs: Pick<
    WorkspacePreferences,
    'glassIntensity' | 'surfaceOpacity' | 'cornerStyle' | 'tileStyle' | 'accentOverride' | 'fontScale'
  >
): ComputedGlassVars {
  const t = theme.tokens;
  const hasValidOverride = Boolean(prefs.accentOverride && isValidHexColor(prefs.accentOverride));
  const accentPrimary = hasValidOverride ? prefs.accentOverride.trim() : t.accentPrimary;
  const accentText = hasValidOverride
    ? computeContrastText(accentPrimary, t.accentText)
    : t.accentText;
  const accentSoft = hasValidOverride
    ? hexToRgba(accentPrimary, t.isDark ? 0.22 : 0.13)
    : t.accentSoft;
  const accentGlow = hexToRgba(accentPrimary, t.isDark ? 0.34 : 0.22);

  const opacity = clampNumber(prefs.surfaceOpacity, 45, 96, t.isDark ? 72 : 76);
  const strongOpacity = Math.min(97, opacity + 14);
  const tileOpacity = prefs.tileStyle === 'outlined' ? Math.max(18, opacity - 36) : Math.max(36, opacity - 8);

  const radii = CORNER_RADII[prefs.cornerStyle] ?? CORNER_RADII.squircle;
  const blur = GLASS_BLUR_PX[prefs.glassIntensity] ?? GLASS_BLUR_PX.balanced;
  const saturate = GLASS_SATURATE_PCT[prefs.glassIntensity] ?? GLASS_SATURATE_PCT.balanced;

  const borderAlpha = t.isDark
    ? prefs.tileStyle === 'outlined'
      ? '26%'
      : '16%'
    : prefs.tileStyle === 'outlined'
    ? '18%'
    : '58%';

  const specularAlpha = t.isDark ? '22%' : '82%';

  return {
    accentPrimary,
    accentText,
    accentSoft,
    accentGlow,
    glassBlur: `${blur}px`,
    glassSaturate: `${saturate}%`,
    surfaceAlpha: `${Math.round(opacity)}%`,
    surfaceStrongAlpha: `${Math.round(strongOpacity)}%`,
    tileAlpha: `${Math.round(tileOpacity)}%`,
    borderAlpha,
    specularAlpha,
    radiusPanel: radii.panel,
    radiusTile: radii.tile,
    radiusCard: radii.card,
    radiusInput: radii.input,
    radiusInner: radii.inner,
    fontScale: FONT_SCALE_PX[prefs.fontScale] ?? FONT_SCALE_PX.default,
    meshA: t.meshA ?? hexToRgba(accentPrimary, t.isDark ? 0.22 : 0.16),
    meshB: t.meshB ?? (t.isDark ? 'rgba(99, 102, 241, 0.14)' : 'rgba(147, 197, 253, 0.22)'),
    meshC: t.meshC ?? (t.isDark ? 'rgba(20, 184, 166, 0.10)' : 'rgba(251, 207, 232, 0.18)'),
    tileStyle: prefs.tileStyle,
  };
}

export function computeWallpaperVeilGradient(dimPct: number, isDark: boolean): string {
  const clamped = clampNumber(dimPct, 0, 85, isDark ? 55 : 42);
  const topPct = Math.max(0, Math.round(clamped * 0.85));
  const bottomPct = Math.min(92, Math.round(clamped * 1.12));
  return `linear-gradient(160deg, color-mix(in srgb, var(--bg-canvas) ${topPct}%, transparent), color-mix(in srgb, var(--bg-canvas) ${bottomPct}%, transparent))`;
}

export function matchesThemeCategory(
  theme: ThemePreset,
  category: 'all' | 'glass' | 'light' | 'dark'
): boolean {
  if (category === 'all') return true;
  if (category === 'glass') return theme.category === 'glass';
  if (category === 'dark') return theme.tokens.isDark;
  return !theme.tokens.isDark;
}
