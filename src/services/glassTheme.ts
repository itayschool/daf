import type {
  CornerStyle,
  FontScale,
  GlassIntensity,
  ThemePreset,
  TileStyle,
  UiFontId,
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

export const DEFAULT_CALCULATOR_COLOR = '#1E222A';

export const CALCULATOR_COLOR_PRESETS: Array<{ id: string; hex: string; labelEn: string; labelHe: string }> = [
  { id: 'graphite', hex: '#1E222A', labelEn: 'Obsidian', labelHe: 'אובסידיאן' },
  { id: 'midnight', hex: '#14213D', labelEn: 'Midnight', labelHe: 'חצות' },
  { id: 'forest', hex: '#163029', labelEn: 'Forest', labelHe: 'יער' },
  { id: 'plum', hex: '#2B193D', labelEn: 'Plum', labelHe: 'שזיף' },
  { id: 'crimson', hex: '#4A1822', labelEn: 'Burgundy', labelHe: 'בורדו' },
  { id: 'steel', hex: '#334155', labelEn: 'Slate', labelHe: 'צפחה' },
  { id: 'silver', hex: '#CBD5E1', labelEn: 'Silver', labelHe: 'כסף' },
  { id: 'cream', hex: '#EFECE6', labelEn: 'Ivory', labelHe: 'שנהב' },
];

export const UI_FONTS: Array<{
  id: UiFontId;
  labelEn: string;
  labelHe: string;
  sans: string;
  display: string;
}> = [
  {
    id: 'default',
    labelEn: 'Atlas Default',
    labelHe: 'ברירת מחדל (Atlas)',
    sans: "'Noto Sans Hebrew', 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif",
    display: "'Space Grotesk', 'Noto Sans Hebrew', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  {
    id: 'inter',
    labelEn: 'Inter',
    labelHe: 'Inter (נקי)',
    sans: "'Inter', 'Noto Sans Hebrew', -apple-system, BlinkMacSystemFont, sans-serif",
    display: "'Inter', 'Noto Sans Hebrew', -apple-system, BlinkMacSystemFont, sans-serif",
  },
  {
    id: 'heebo',
    labelEn: 'Heebo',
    labelHe: 'Heebo (עברי מודרני)',
    sans: "'Heebo', 'Inter', system-ui, sans-serif",
    display: "'Heebo', 'Space Grotesk', system-ui, sans-serif",
  },
  {
    id: 'assistant',
    labelEn: 'Assistant',
    labelHe: 'Assistant (קריא)',
    sans: "'Assistant', 'Inter', system-ui, sans-serif",
    display: "'Assistant', 'Space Grotesk', system-ui, sans-serif",
  },
  {
    id: 'rubik',
    labelEn: 'Rubik',
    labelHe: 'Rubik (מעוגל)',
    sans: "'Rubik', 'Inter', system-ui, sans-serif",
    display: "'Rubik', 'Space Grotesk', system-ui, sans-serif",
  },
  {
    id: 'ibm-plex',
    labelEn: 'IBM Plex',
    labelHe: 'IBM Plex (מדעי)',
    sans: "'IBM Plex Sans Hebrew', 'Inter', system-ui, sans-serif",
    display: "'IBM Plex Sans Hebrew', 'Space Grotesk', system-ui, sans-serif",
  },
  {
    id: 'serif',
    labelEn: 'Serif Editorial',
    labelHe: 'סריף (עיתונאי)',
    sans: "Georgia, 'Frank Ruhl Libre', 'Times New Roman', serif",
    display: "Georgia, 'Frank Ruhl Libre', 'Times New Roman', serif",
  },
  {
    id: 'mono',
    labelEn: 'Monospace',
    labelHe: 'מונו (טכני)',
    sans: "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace",
    display: "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace",
  },
];

export function getUiFontStacks(fontId: UiFontId): { sans: string; display: string } {
  const found = UI_FONTS.find((f) => f.id === fontId) ?? UI_FONTS[0];
  return { sans: found.sans, display: found.display };
}

export interface CalculatorPalette {
  baseHex: string;
  topHex: string;
  bottomHex: string;
  borderHex: string;
  isLight: boolean;
  textColor: string;
  mutedTextColor: string;
  bezelBg: string;
  accentBg: string;
}

function shiftHex(hex: string, delta: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n + delta)));
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function computeCalculatorPalette(customHex?: string): CalculatorPalette {
  const baseHex = customHex && isValidHexColor(customHex) ? customHex.trim() : DEFAULT_CALCULATOR_COLOR;
  const rgb = parseHexRgb(baseHex) ?? { r: 30, g: 34, b: 42 };
  const lum = relativeLuminance(rgb);
  const isLight = lum > 0.42;

  return {
    baseHex,
    topHex: shiftHex(baseHex, isLight ? 14 : 18),
    bottomHex: shiftHex(baseHex, isLight ? -18 : -16),
    borderHex: isLight ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.22)',
    isLight,
    textColor: isLight ? '#0F172A' : '#F8FAFC',
    mutedTextColor: isLight ? '#475569' : '#CBD5E1',
    bezelBg: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(0, 0, 0, 0.28)',
    accentBg: isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.07)',
  };
}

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
  btnDimBg: string;
  btnDimStrength: string;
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
  > & { buttonBlur?: number; buttonDim?: number }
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
  const fallbackBlur = GLASS_BLUR_PX[prefs.glassIntensity] ?? GLASS_BLUR_PX.balanced;
  const blur =
    typeof prefs.buttonBlur === 'number' && Number.isFinite(prefs.buttonBlur)
      ? clampNumber(prefs.buttonBlur, 0, 40, fallbackBlur)
      : fallbackBlur;
  const dim = clampNumber(prefs.buttonDim, 0, 85, t.isDark ? 22 : 42);
  const dimAlpha = (dim / 100).toFixed(2);
  const btnDimBg = t.isDark
    ? `rgba(8, 12, 24, ${dimAlpha})`
    : `rgba(255, 255, 255, ${Math.min(0.92, Math.max(0.12, dim / 100)).toFixed(2)})`;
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
    btnDimBg,
    btnDimStrength: `${Math.round(dim)}%`,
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
