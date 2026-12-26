import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  HardDrive,
  Image as ImageIcon,
  Keyboard,
  Palette,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { BUNDLED_WALLPAPERS } from '../../data/themes';
import { libraryDb } from '../../db/libraryDb';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  applyBackupRestore,
  exportLibraryZipBackup,
  parseAndValidateBackupZip,
  type ParsedBackupPreview,
} from '../../services/backupService';
import {
  CALCULATOR_COLOR_PRESETS,
  CURATED_ACCENTS,
  DEFAULT_CALCULATOR_COLOR,
  UI_FONTS,
  matchesThemeCategory,
} from '../../services/glassTheme';
import type {
  CornerStyle,
  FontScale,
  GlassIntensity,
  ReaderPaperFilter,
  SettingsTab,
  ThemePreset,
  TileStyle,
  UiFontId,
  WallpaperResolution,
} from '../../types/library';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { ModalDialog } from '../common/ModalDialog';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { ButtonEditorSection } from './ButtonEditorSection';
import { motion } from 'framer-motion';
import {
  WALLPAPER_RESOLUTIONS,
  createDownscaledPreviewUrl,
  getWallpaperFullPath,
  getWallpaperThumbPath,
  purgeOtherWallpaperResolutions,
} from '../../services/wallpaperUtils';
import { LIQUID_SPRING, LiquidSlider } from '../glass/LiquidGlass';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const NativeSwitch: React.FC<{
  checked: boolean;
  onToggle: () => void;
  label: string;
}> = ({ checked, onToggle, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onToggle}
    className="w-[46px] h-[28px] rounded-full p-[2px] transition-colors cursor-pointer shrink-0 flex items-center"
    style={{
      backgroundColor: checked ? '#34C759' : 'var(--fill-tertiary)',
    }}
  >
    <span
      className={`w-[24px] h-[24px] rounded-full bg-white shadow-sm transition-transform ${
        checked ? 'ltr:translate-x-[18px] rtl:-translate-x-[18px]' : 'translate-x-0'
      }`}
    />
  </button>
);

export const SettingsView: React.FC<{
  initialTab?: SettingsTab;
  onOpenShortcuts: () => void;
}> = ({ initialTab = 'appearance', onOpenShortcuts }) => {
  const {
    preferences,
    updatePreferences,
    allThemes,
    activeTheme,
    copy,
    books,
    refreshLibrary,
    deleteBookForever,
    emptyTrash,
    pushToast,
  } = useWorkspace();

  const isOnline = useOnlineStatus();
  const isHe = preferences.language === 'he';
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [themeCategory, setThemeCategory] = useState<'all' | 'glass' | 'light' | 'dark'>('all');

  // Custom theme studio state
  const [customName, setCustomName] = useState('');
  const [customBg, setCustomBg] = useState('#F2F2F7');
  const [customSurface, setCustomSurface] = useState('#FFFFFF');
  const [customText, setCustomText] = useState('#1C1C1E');
  const [customAccent, setCustomAccent] = useState('#007AFF');
  const [customIsDark, setCustomIsDark] = useState(false);
  const [customWallpaper, setCustomWallpaper] = useState('');
  const [customWallpaperAssetId, setCustomWallpaperAssetId] = useState<string | undefined>(
    undefined
  );
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | undefined>(undefined);

  // Storage estimate state
  const [storageEstimate, setStorageEstimate] = useState<{
    usage: number;
    quota: number;
  } | null>(null);
  const [confirmEmptyTrashOpen, setConfirmEmptyTrashOpen] = useState(false);

  // Backup state
  const [isExporting, setIsExporting] = useState(false);
  const [restorePreview, setRestorePreview] = useState<ParsedBackupPreview | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const backupFileInputRef = useRef<HTMLInputElement>(null);
  const customStudioRef = useRef<HTMLElement>(null);
  const customNameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(uploadedPreviewUrl);
    };
  }, [uploadedPreviewUrl]);

  useEffect(() => {
    if (tab !== 'storage') return;
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      navigator.storage
        .estimate()
        .then((est) => {
          setStorageEstimate({
            usage: est.usage ?? 0,
            quota: est.quota ?? 0,
          });
        })
        .catch(() => undefined);
    }
  }, [tab, books]);

  const filteredThemes = useMemo(
    () => allThemes.filter((t) => matchesThemeCategory(t, themeCategory)),
    [allThemes, themeCategory]
  );

  const sortedBySize = useMemo(
    () => [...books].sort((a, b) => (b.byteSize || 0) - (a.byteSize || 0)),
    [books]
  );

  const totalBookBytes = useMemo(
    () => books.reduce((acc, b) => acc + (b.byteSize || 0), 0),
    [books]
  );

  const trashedCount = useMemo(
    () => books.filter((b) => b.deletedAt !== null).length,
    [books]
  );

  const usagePct =
    storageEstimate && storageEstimate.quota > 0
      ? Math.min(100, Math.round((storageEstimate.usage / storageEstimate.quota) * 100))
      : 0;

  const handleSaveCustomTheme = (e: React.FormEvent) => {
    e.preventDefault();
    const label = customName.trim() || 'Custom Theme';
    const id = `custom-${Date.now()}`;
    const newTheme: ThemePreset = {
      id,
      nameHe: label,
      nameEn: label,
      category: customIsDark ? 'dark' : 'light',
      isCustom: true,
      wallpaper: customWallpaperAssetId ? undefined : customWallpaper || undefined,
      wallpaperAssetId: customWallpaperAssetId,
      tokens: {
        bgCanvas: customBg,
        bgSurface: customSurface,
        bgSubtle: customIsDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
        borderHairline: customIsDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)',
        textPrimary: customText,
        textSecondary: `color-mix(in srgb, ${customText} 74%, ${customBg})`,
        textMuted: customIsDark ? 'rgba(255,255,255,0.58)' : 'rgba(0,0,0,0.55)',
        accentPrimary: customAccent,
        accentText: customIsDark ? '#0B0F17' : '#FFFFFF',
        accentSoft: `${customAccent}1F`,
        isDark: customIsDark,
        meshA: 'transparent',
        meshB: 'transparent',
        meshC: 'transparent',
      },
    };
    updatePreferences({
      customThemes: [...preferences.customThemes, newTheme],
      themeId: id,
    });
    setCustomName('');
    pushToast(label, 'success');
  };

  const handleWallpaperUpload = async (file: File, applyGlobally = false) => {
    const id = `wallpaper-${Date.now()}`;
    await libraryDb.assets.put({
      id,
      kind: 'wallpaper',
      blob: file,
      name: file.name,
      createdAt: Date.now(),
    });
    const preview = await createDownscaledPreviewUrl(file);
    setUploadedPreviewUrl((prev) => {
      if (prev?.startsWith('blob:')) URL.revokeObjectURL(prev);
      return preview;
    });
    setCustomWallpaperAssetId(id);
    setCustomWallpaper('');
    if (applyGlobally) {
      updatePreferences({
        wallpaperAssetId: id,
        wallpaperId: '',
      });
    }
  };

  const handleResetAppearance = () => {
    updatePreferences({
      themeId: 'obsidian-glass',
      glassIntensity: 'clear',
      surfaceOpacity: 60,
      cornerStyle: 'squircle',
      tileStyle: 'glass',
      accentOverride: '',
      wallpaperId: './wallpapers/Blue and Purple Dark.png',
      wallpaperAssetId: undefined,
      wallpaperResolution: '1080p',
      wallpaperBlur: 0,
      wallpaperDim: 0,
      buttonBlur: 18,
      buttonDim: 26,
      uiFont: 'default',
      calculatorColor: DEFAULT_CALCULATOR_COLOR,
      splashEnabled: true,
      splashDurationMs: 1000,
      fontScale: 'default',
      floatingChrome: true,
    });
    pushToast(copy.resetAppearance, 'info');
  };

  const handleExportZip = async () => {
    setIsExporting(true);
    try {
      const { blob, filename, counts } = await exportLibraryZipBackup(preferences);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      pushToast(`${filename} (${counts.books})`, 'success');
    } catch {
      pushToast(copy.importError, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelectBackupZip = async (file: File) => {
    try {
      const preview = await parseAndValidateBackupZip(file);
      setRestorePreview(preview);
      setRestoreMode('merge');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : copy.importError, 'error');
    }
  };

  const executeRestore = async () => {
    if (!restorePreview) return;
    setIsRestoring(true);
    try {
      const res = await applyBackupRestore(restorePreview, restoreMode);
      if (restoreMode === 'replace' && restorePreview.metadata.preferences) {
        updatePreferences(restorePreview.metadata.preferences);
      }
      await refreshLibrary();
      setRestorePreview(null);
      setConfirmReplaceOpen(false);
      pushToast(`${res.importedBooks} / ${res.importedAnnotations}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : copy.importError, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="flex-1 px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
      <div className="max-w-5xl mx-auto space-y-7">
        {/* Bold Rockstar Settings Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 pt-1">
          <div>
            <p className="rs-section-kicker text-[var(--text-muted)]">
              {preferences.language === 'he' ? 'מערכת · התאמה אישית' : 'SYSTEM · CUSTOMIZATION'}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.035em] leading-[1.02] mt-1">
              {copy.settings}
            </h1>
          </div>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="lg-optical-pill rounded-full inline-flex items-center gap-2 px-4 h-10 text-[13px] font-semibold cursor-pointer text-[var(--text-primary)] hover:bg-white/20"
          >
            <Keyboard className="w-4 h-4 text-[var(--text-secondary)]" />
            <span>{copy.shortcutsTitle}</span>
          </button>
        </div>

        {/* Animated Liquid Glass Capsule Tab Bar */}
        <div className="glass-segmented rounded-full inline-flex flex-wrap gap-0.5 max-w-full">
          {(
            [
              { id: 'appearance', label: copy.appearanceTab, Icon: Palette },
              { id: 'buttons', label: copy.buttonsTab, Icon: SlidersHorizontal },
              { id: 'storage', label: copy.storageTab, Icon: HardDrive },
              { id: 'backup', label: copy.backupTab, Icon: Archive },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative inline-flex items-center gap-1.5 rounded-full px-4 sm:px-5 h-9.5 text-[13px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  active
                    ? 'text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settingsTabActivePill"
                    transition={LIQUID_SPRING}
                    className="absolute inset-0 rounded-full bg-white shadow-[0_4px_16px_rgba(0,0,0,0.2)]"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        {/* ── Appearance Tab (Authentic iOS 26 / One UI 9 Grouped Inset Lists) ── */}
        {tab === 'appearance' && (
          <div className="space-y-7">
            {/* Group 1: Display & Material */}
            <section className="space-y-2">
              <div className="flex items-center justify-between px-2">
                <h2
                  className="text-[12.5px] font-medium tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {copy.glassStudioTitle}
                </h2>
                <button
                  type="button"
                  onClick={handleResetAppearance}
                  className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer hover:opacity-80"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{copy.resetAppearance}</span>
                </button>
              </div>

              <div className="lg-grouped-list">
                {/* Language */}
                <div className="lg-grouped-row">
                  <span className="text-[14.5px] font-medium">{copy.languageLabel}</span>
                  <select
                    value={preferences.language}
                    onChange={(e) =>
                      updatePreferences({ language: e.target.value as 'he' | 'en' })
                    }
                    className="glass-input px-3 py-1.5 text-[13.5px] min-h-[34px] min-w-[152px] cursor-pointer"
                  >
                    <option value="he">{copy.hebrew}</option>
                    <option value="en">{copy.english}</option>
                  </select>
                </div>

                {/* Reader Paper Filter */}
                <div className="lg-grouped-row">
                  <span className="text-[14.5px] font-medium">{copy.paperFilter}</span>
                  <select
                    value={preferences.paperFilter}
                    onChange={(e) =>
                      updatePreferences({ paperFilter: e.target.value as ReaderPaperFilter })
                    }
                    className="glass-input px-3 py-1.5 text-[13.5px] min-h-[34px] min-w-[152px] cursor-pointer"
                  >
                    <option value="original">{copy.paperOriginal}</option>
                    <option value="warm">{copy.paperWarm}</option>
                    <option value="dark-invert">{copy.paperDark}</option>
                  </select>
                </div>

                {/* Interface Scale */}
                <div className="lg-grouped-row flex-wrap">
                  <span className="text-[14.5px] font-medium">{copy.fontScaleLabel}</span>
                  <div className="glass-segmented rounded-full inline-flex gap-0.5 text-xs">
                    {(
                      [
                        { id: 'compact', label: copy.fontCompact },
                        { id: 'default', label: copy.fontDefault },
                        { id: 'comfortable', label: copy.fontComfortable },
                      ] as Array<{ id: FontScale; label: string }>
                    ).map((opt) => {
                      const active = preferences.fontScale === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updatePreferences({ fontScale: opt.id })}
                          aria-pressed={active}
                          className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all whitespace-nowrap ${
                            active ? 'lg-seg-active font-semibold' : ''
                          }`}
                          style={!active ? { color: 'var(--text-secondary)' } : undefined}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Corner Geometry */}
                <div className="lg-grouped-row flex-wrap">
                  <span className="text-[14.5px] font-medium">{copy.cornerStyleLabel}</span>
                  <div className="glass-segmented rounded-full inline-flex gap-0.5 text-xs">
                    {(
                      [
                        { id: 'sharp', label: copy.cornerSharp },
                        { id: 'rounded', label: copy.cornerRounded },
                        { id: 'squircle', label: copy.cornerSquircle },
                      ] as Array<{ id: CornerStyle; label: string }>
                    ).map((opt) => {
                      const active = preferences.cornerStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updatePreferences({ cornerStyle: opt.id })}
                          aria-pressed={active}
                          className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all whitespace-nowrap ${
                            active ? 'lg-seg-active font-semibold' : ''
                          }`}
                          style={!active ? { color: 'var(--text-secondary)' } : undefined}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Control Style */}
                <div className="lg-grouped-row flex-wrap">
                  <span className="text-[14.5px] font-medium">{copy.tileStyleLabel}</span>
                  <div className="glass-segmented rounded-full inline-flex gap-0.5 text-xs">
                    {(
                      [
                        { id: 'glass', label: preferences.language === 'he' ? 'מלא' : 'Fill' },
                        { id: 'soft', label: preferences.language === 'he' ? 'משטח' : 'Card' },
                        { id: 'outlined', label: preferences.language === 'he' ? 'קו' : 'Line' },
                      ] as Array<{ id: TileStyle; label: string }>
                    ).map((opt) => {
                      const active = preferences.tileStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updatePreferences({ tileStyle: opt.id })}
                          aria-pressed={active}
                          className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all whitespace-nowrap ${
                            active ? 'lg-seg-active font-semibold' : ''
                          }`}
                          style={!active ? { color: 'var(--text-secondary)' } : undefined}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Glass Blur Intensity */}
                <div className="lg-grouped-row flex-wrap">
                  <span className="text-[14.5px] font-medium">{copy.glassIntensityLabel}</span>
                  <div className="glass-segmented rounded-full inline-flex gap-0.5 text-xs">
                    {(
                      [
                        { id: 'clear', label: copy.glassClear },
                        { id: 'subtle', label: copy.glassSubtle },
                        { id: 'balanced', label: copy.glassBalanced },
                        { id: 'frosted', label: copy.glassFrosted },
                      ] as Array<{ id: GlassIntensity; label: string }>
                    ).map((opt) => {
                      const active = preferences.glassIntensity === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updatePreferences({ glassIntensity: opt.id })}
                          aria-pressed={active}
                          className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all whitespace-nowrap ${
                            active ? 'lg-seg-active font-semibold' : ''
                          }`}
                          style={!active ? { color: 'var(--text-secondary)' } : undefined}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Surface Opacity — Signature Apple Liquid Glass Slider */}
                <div className="p-3.5 sm:p-4 border-t border-[var(--separator)]">
                  <LiquidSlider
                    label={copy.surfaceOpacityLabel}
                    valueLabel={`${preferences.surfaceOpacity}%`}
                    value={preferences.surfaceOpacity}
                    min={45}
                    max={96}
                    onChange={(v) => updatePreferences({ surfaceOpacity: v })}
                  />
                </div>

                {/* Floating Chrome Switch */}
                <div className="lg-grouped-row">
                  <span className="text-[14.5px] font-medium">{copy.floatingChromeLabel}</span>
                  <NativeSwitch
                    checked={preferences.floatingChrome}
                    label={copy.floatingChromeLabel}
                    onToggle={() =>
                      updatePreferences({ floatingChrome: !preferences.floatingChrome })
                    }
                  />
                </div>

                {/* Reduce Motion Switch */}
                <div className="lg-grouped-row">
                  <span className="text-[14.5px] font-medium">{copy.reduceMotion}</span>
                  <NativeSwitch
                    checked={preferences.reduceMotion}
                    label={copy.reduceMotion}
                    onToggle={() =>
                      updatePreferences({ reduceMotion: !preferences.reduceMotion })
                    }
                  />
                </div>

                {/* Accent Color Swatches */}
                <div className="lg-grouped-row flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[14.5px] font-medium">{copy.accentOverrideLabel}</span>
                    {preferences.accentOverride && (
                      <button
                        type="button"
                        onClick={() => updatePreferences({ accentOverride: '' })}
                        className="text-xs font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        {copy.accentResetDefault}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {CURATED_ACCENTS.map((swatch) => {
                      const active = (preferences.accentOverride || '') === swatch.hex;
                      const bg = swatch.hex || activeTheme.tokens.accentPrimary;
                      return (
                        <button
                          key={swatch.id}
                          type="button"
                          onClick={() => updatePreferences({ accentOverride: swatch.hex })}
                          title={preferences.language === 'he' ? swatch.labelHe : swatch.labelEn}
                          aria-label={preferences.language === 'he' ? swatch.labelHe : swatch.labelEn}
                          aria-pressed={active}
                          className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-105"
                          style={{
                            backgroundColor: bg,
                            boxShadow: active
                              ? '0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--text-primary)'
                              : undefined,
                          }}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                        </button>
                      );
                    })}
                    <label
                      title={copy.accentOverrideLabel}
                      className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center cursor-pointer relative bg-[var(--fill-tertiary)]"
                    >
                      <input
                        type="color"
                        value={preferences.accentOverride || activeTheme.tokens.accentPrimary}
                        onChange={(e) => updatePreferences({ accentOverride: e.target.value })}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                      <Palette className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                    </label>
                  </div>
                </div>

                {/* UI Font Picker (affects buttons & app text, not PDF content) */}
                <div className="lg-grouped-row flex-wrap">
                  <div className="min-w-0">
                    <span className="text-[14.5px] font-medium block">
                      {isHe ? 'גופן ממשק וכפתורים' : 'Interface & Button Font'}
                    </span>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                      {isHe
                        ? 'משפיע על הממשק בלבד (לא על הטקסט בתוך קובצי PDF)'
                        : 'Applies to buttons & app UI only (PDF content stays untouched)'}
                    </span>
                  </div>
                  <select
                    value={preferences.uiFont}
                    onChange={(e) => updatePreferences({ uiFont: e.target.value as UiFontId })}
                    className="glass-input px-3 py-1.5 text-[13.5px] min-h-[36px] min-w-[190px] cursor-pointer"
                  >
                    {UI_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {isHe ? f.labelHe : f.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Calculator Casing Color */}
                <div className="lg-grouped-row flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[14.5px] font-medium">
                      {isHe ? 'צבע מחשבון מדעי' : 'Calculator Color'}
                    </span>
                    {preferences.calculatorColor !== DEFAULT_CALCULATOR_COLOR && (
                      <button
                        type="button"
                        onClick={() => updatePreferences({ calculatorColor: DEFAULT_CALCULATOR_COLOR })}
                        className="text-xs font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        {isHe ? 'איפוס' : 'Reset'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {CALCULATOR_COLOR_PRESETS.map((preset) => {
                      const active =
                        preferences.calculatorColor.toLowerCase() === preset.hex.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => updatePreferences({ calculatorColor: preset.hex })}
                          title={isHe ? preset.labelHe : preset.labelEn}
                          aria-label={isHe ? preset.labelHe : preset.labelEn}
                          aria-pressed={active}
                          className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-105 border border-white/25"
                          style={{
                            backgroundColor: preset.hex,
                            boxShadow: active
                              ? '0 0 0 2px var(--bg-surface), 0 0 0 3.5px var(--text-primary)'
                              : undefined,
                          }}
                        >
                          {active && (
                            <Check
                              className={`w-3.5 h-3.5 drop-shadow ${
                                preset.id === 'silver' || preset.id === 'cream'
                                  ? 'text-slate-900'
                                  : 'text-white'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                    <label
                      title={isHe ? 'בחירת צבע חופשי' : 'Custom color wheel'}
                      className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center cursor-pointer relative bg-[var(--fill-tertiary)] border border-white/25"
                    >
                      <input
                        type="color"
                        value={preferences.calculatorColor}
                        onChange={(e) => updatePreferences({ calculatorColor: e.target.value })}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                      <Palette className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                    </label>
                  </div>
                </div>

                {/* Splash Screen Controls */}
                <div className="lg-grouped-row">
                  <div className="min-w-0">
                    <span className="text-[14.5px] font-medium block">
                      {isHe ? 'מסך פתיחה (Atlas Splash)' : 'Opening Splash Screen'}
                    </span>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                      {isHe
                        ? 'הצגת מסך הפתיחה בעליית האפליקציה'
                        : 'Show the Atlas opening screen before revealing the homepage'}
                    </span>
                  </div>
                  <NativeSwitch
                    checked={preferences.splashEnabled}
                    label={isHe ? 'מסך פתיחה' : 'Opening Splash Screen'}
                    onToggle={() =>
                      updatePreferences({ splashEnabled: !preferences.splashEnabled })
                    }
                  />
                </div>

                {preferences.splashEnabled && (
                  <div className="p-3.5 sm:p-4 border-t border-[var(--separator)]">
                    <LiquidSlider
                      label={isHe ? 'משך מסך הפתיחה' : 'Splash Duration'}
                      valueLabel={`${(preferences.splashDurationMs / 1000).toFixed(1)}s`}
                      value={preferences.splashDurationMs}
                      min={400}
                      max={4000}
                      step={100}
                      onChange={(v) => updatePreferences({ splashDurationMs: v })}
                    />
                  </div>
                )}

                {/* PWA App Install Row */}
                <div className="lg-grouped-row flex-wrap">
                  <div className="min-w-0">
                    <span className="text-[14.5px] font-medium block">
                      {isHe ? 'התקנה כאפליקציה (Offline PWA)' : 'Install as App (Offline Ready)'}
                    </span>
                    <span className="text-xs block" style={{ color: 'var(--text-muted)' }}>
                      {isHe
                        ? 'התקן את Atlas למכשיר לעבודה מהירה גם ללא חיבור לאינטרנט'
                        : 'Install Atlas on your device for fast offline access'}
                    </span>
                  </div>
                  <PWAInstallButton compact />
                </div>
              </div>
            </section>

            {/* Group 2: Themes */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-2">
                <h2
                  className="text-[12.5px] font-medium tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {copy.themesTitle}
                </h2>
                <div className="glass-segmented rounded-full inline-flex gap-0.5 text-xs">
                  {(
                    [
                      { id: 'all', label: copy.themeFilterAll },
                      { id: 'glass', label: copy.themeFilterGlass },
                      { id: 'light', label: copy.themeFilterLight },
                      { id: 'dark', label: copy.themeFilterDark },
                    ] as const
                  ).map((cat) => {
                    const active = themeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setThemeCategory(cat.id)}
                        className={`rounded-full px-3 h-7 font-medium cursor-pointer transition-all ${
                          active ? 'lg-seg-active font-semibold' : ''
                        }`}
                        style={!active ? { color: 'var(--text-secondary)' } : undefined}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg-grouped-list p-3.5 sm:p-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {filteredThemes.map((t) => {
                    const selected = activeTheme.id === t.id;
                    return (
                      <div
                        key={t.id}
                        className="rounded-[16px] border p-2.5 flex flex-col gap-2 transition-colors"
                        style={{
                          backgroundColor: t.tokens.bgCanvas,
                          borderColor: selected
                            ? t.tokens.accentPrimary
                            : 'rgba(128,128,128,0.20)',
                          boxShadow: selected ? `0 0 0 1px ${t.tokens.accentPrimary}` : undefined,
                          color: t.tokens.textPrimary,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => updatePreferences({ themeId: t.id })}
                          className="text-start cursor-pointer space-y-2"
                        >
                          <div
                            className="h-10 rounded-[10px] border p-2 flex items-center justify-between"
                            style={{
                              backgroundColor: t.tokens.bgSurface,
                              borderColor: 'rgba(128,128,128,0.16)',
                            }}
                          >
                            <div className="space-y-1">
                              <span
                                className="block w-9 h-1.5 rounded-full"
                                style={{ backgroundColor: t.tokens.textPrimary, opacity: 0.75 }}
                              />
                              <span
                                className="block w-5 h-1 rounded-full"
                                style={{ backgroundColor: t.tokens.textSecondary, opacity: 0.45 }}
                              />
                            </div>
                            <span
                              className="w-4 h-4 rounded-full shrink-0"
                              style={{ backgroundColor: t.tokens.accentPrimary }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-1.5 px-0.5">
                            <span className="text-xs font-medium truncate">
                              {preferences.language === 'he' ? t.nameHe : t.nameEn}
                            </span>
                            {selected && (
                              <Check
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: t.tokens.accentPrimary }}
                              />
                            )}
                          </div>
                        </button>

                        {t.recommendedWallpaper && selected && (
                          <button
                            type="button"
                            onClick={() =>
                              updatePreferences({
                                wallpaperId: t.recommendedWallpaper!,
                                wallpaperAssetId: undefined,
                              })
                            }
                            className="text-[11px] font-medium text-start hover:underline cursor-pointer px-0.5"
                            style={{ color: t.tokens.accentPrimary }}
                          >
                            {copy.recommendedWallpaperBtn}
                          </button>
                        )}

                        {t.isCustom && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (t.wallpaperAssetId) {
                                await libraryDb.assets
                                  .delete(t.wallpaperAssetId)
                                  .catch(() => undefined);
                              }
                              const remaining = preferences.customThemes.filter(
                                (ct) => ct.id !== t.id
                              );
                              updatePreferences({
                                customThemes: remaining,
                                themeId: activeTheme.id === t.id ? 'liquid-frost' : activeTheme.id,
                              });
                            }}
                            className="text-[11px] text-red-500 text-start hover:underline cursor-pointer px-0.5"
                          >
                            {copy.deleteTheme}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {themeCategory === 'all' && (
                    <button
                      type="button"
                      onClick={() => {
                        customStudioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        setTimeout(() => customNameInputRef.current?.focus(), 350);
                      }}
                      className="rounded-[16px] border border-dashed border-[var(--lg-rim)] bg-[var(--fill-quaternary)] hover:bg-[var(--fill-tertiary)] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer min-h-[96px]"
                    >
                      <span className="w-8 h-8 rounded-full bg-[var(--fill-tertiary)] flex items-center justify-center text-[var(--accent-primary)]">
                        <Plus className="w-4 h-4" />
                      </span>
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {preferences.language === 'he' ? 'ערכת נושא חדשה' : 'Custom Theme'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Group 3: Wallpaper (Fast 640px Thumbnails) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-2">
                <h2
                  className="text-[12.5px] font-medium tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {copy.wallpaperGalleryTitle}
                </h2>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:opacity-80" style={{ color: 'var(--accent-primary)' }}>
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>{copy.uploadWallpaper}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleWallpaperUpload(f, true);
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="lg-grouped-list">
                <div className="p-3.5 sm:p-4">
                  <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        updatePreferences({ wallpaperId: '', wallpaperAssetId: undefined });
                        setCustomWallpaper('');
                        setCustomWallpaperAssetId(undefined);
                      }}
                      className={`glass-tile aspect-[16/10] rounded-[12px] flex flex-col items-center justify-center text-[11px] font-medium p-1.5 cursor-pointer ${
                        !preferences.wallpaperId && !preferences.wallpaperAssetId
                          ? 'glass-tile-active'
                          : ''
                      }`}
                    >
                      <span>{copy.noWallpaper}</span>
                    </button>

                    {uploadedPreviewUrl &&
                      (preferences.wallpaperAssetId || customWallpaperAssetId) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (customWallpaperAssetId) {
                              updatePreferences({
                                wallpaperAssetId: customWallpaperAssetId,
                                wallpaperId: '',
                              });
                            }
                          }}
                          className="relative aspect-[16/10] rounded-[12px] border-2 overflow-hidden cursor-pointer"
                          style={{ borderColor: 'var(--accent-primary)' }}
                        >
                          <img
                            src={uploadedPreviewUrl}
                            alt="Custom wallpaper"
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}

                    {BUNDLED_WALLPAPERS.map((wp) => {
                      const wpPath = getWallpaperFullPath(wp);
                      const thumbPath = getWallpaperThumbPath(wp);
                      const selected =
                        preferences.wallpaperId === wpPath && !preferences.wallpaperAssetId;
                      return (
                        <button
                          key={wp}
                          type="button"
                          onClick={() => {
                            updatePreferences({ wallpaperId: wpPath, wallpaperAssetId: undefined });
                            setCustomWallpaperAssetId(undefined);
                            setCustomWallpaper(wpPath);
                          }}
                          title={wp.replace(/\.(png|jpg|jpeg|webp)$/i, '')}
                          className="group relative aspect-[16/10] rounded-[12px] overflow-hidden cursor-pointer border"
                          style={{
                            borderColor: selected
                              ? 'var(--accent-primary)'
                              : 'rgba(128,128,128,0.18)',
                            boxShadow: selected ? '0 0 0 1.5px var(--accent-primary)' : undefined,
                          }}
                        >
                          <img
                            src={encodeURI(thumbPath)}
                            alt={wp.replace(/\.(png|jpg|jpeg|webp)$/i, '')}
                            width={640}
                            height={400}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Separate Button Blur & Button Dim Sliders */}
                <div className="p-3.5 sm:p-4 border-t border-[var(--separator)] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LiquidSlider
                    label={isHe ? 'טשטוש כפתורים ולוחות' : 'Button & Panel Blur'}
                    valueLabel={`${preferences.buttonBlur}px`}
                    value={preferences.buttonBlur}
                    min={0}
                    max={40}
                    onChange={(v) => updatePreferences({ buttonBlur: v })}
                  />
                  <LiquidSlider
                    label={isHe ? 'החשכת כפתורים ולוחות' : 'Button & Panel Dim'}
                    valueLabel={`${preferences.buttonDim}%`}
                    value={preferences.buttonDim}
                    min={0}
                    max={85}
                    onChange={(v) => updatePreferences({ buttonDim: v })}
                  />
                </div>

                {/* Multi-Resolution Wallpaper Selector (disabled offline) */}
                <div
                  className={`lg-grouped-row flex-wrap transition-opacity ${
                    !isOnline ? 'opacity-55' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-[14.5px] font-medium block">
                      {isHe ? 'רזולוציית טפט' : 'Wallpaper Resolution'}
                    </span>
                    <span
                      className="text-xs block"
                      style={{ color: isOnline ? 'var(--text-muted)' : '#f59e0b' }}
                    >
                      {isOnline
                        ? isHe
                          ? 'החלפת רזולוציה מוחקת אוטומטית גרסאות ישנות מהמטמון לחיסכון במקום ובזיכרון'
                          : 'Switching clears previously cached resolutions to keep memory and storage lean'
                        : isHe
                          ? 'יש להתחבר לאינטרנט תחילה כדי לשנות רזולוציית רקע'
                          : 'Connect to the internet first to change wallpaper resolution'}
                    </span>
                  </div>
                  <div
                    className={`glass-segmented rounded-full inline-flex gap-0.5 text-xs ${
                      !isOnline ? 'pointer-events-none grayscale' : ''
                    }`}
                  >
                    {WALLPAPER_RESOLUTIONS.map((res) => {
                      const active = preferences.wallpaperResolution === res.id;
                      return (
                        <button
                          key={res.id}
                          type="button"
                          disabled={!isOnline}
                          aria-pressed={active}
                          onClick={async () => {
                            if (!isOnline) return;
                            updatePreferences({ wallpaperResolution: res.id as WallpaperResolution });
                            await purgeOtherWallpaperResolutions(res.id as WallpaperResolution);
                            pushToast(
                              isHe
                                ? `רזולוציית הרקע שונתה ל-${res.label}`
                                : `Wallpaper resolution set to ${res.label}`,
                              'success'
                            );
                          }}
                          className={`rounded-full px-3 h-7 font-semibold transition-all whitespace-nowrap ${
                            isOnline ? 'cursor-pointer' : 'cursor-not-allowed'
                          } ${active ? 'lg-seg-active' : ''}`}
                          style={!active ? { color: 'var(--text-secondary)' } : undefined}
                        >
                          {res.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Group 4: Custom Theme Studio */}
            <section ref={customStudioRef} className="space-y-2 scroll-mt-24">
              <h2
                className="text-[12.5px] font-medium tracking-wide px-2"
                style={{ color: 'var(--text-muted)' }}
              >
                {copy.customThemeStudio}
              </h2>
              <form onSubmit={handleSaveCustomTheme} className="lg-grouped-list">
                <div className="lg-grouped-row flex-wrap">
                  <span className="text-[14.5px] font-medium">{copy.themeName}</span>
                  <input
                    ref={customNameInputRef}
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder={copy.themeName}
                    maxLength={40}
                    className="glass-input px-3 py-1.5 text-[13.5px] min-h-[36px] w-full sm:w-60"
                  />
                </div>

                <div className="lg-grouped-row">
                  <span className="text-[14.5px] font-medium">{copy.darkModePalette}</span>
                  <NativeSwitch
                    checked={customIsDark}
                    label={copy.darkModePalette}
                    onToggle={() => setCustomIsDark((v) => !v)}
                  />
                </div>

                <div className="lg-grouped-row flex-wrap">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
                    {[
                      { label: copy.bgColor, value: customBg, setter: setCustomBg },
                      { label: copy.surfaceColor, value: customSurface, setter: setCustomSurface },
                      { label: copy.textColor, value: customText, setter: setCustomText },
                      { label: copy.accentColor, value: customAccent, setter: setCustomAccent },
                    ].map((field) => (
                      <label
                        key={field.label}
                        className="flex items-center justify-between gap-2 text-xs font-medium cursor-pointer"
                      >
                        <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                          {field.label}
                        </span>
                        <input
                          type="color"
                          value={field.value}
                          onChange={(e) => field.setter(e.target.value)}
                          className="w-7 h-7 rounded-md cursor-pointer border-0 bg-transparent"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="lg-grouped-row justify-end">
                  <button
                    type="submit"
                    className="glass-tile-primary rounded-full px-5 h-9 text-[13.5px] font-semibold cursor-pointer"
                  >
                    {copy.saveTheme}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {/* Button Editor Studio Tab */}
        {tab === 'buttons' && <ButtonEditorSection />}

        {/* Storage Management Tab */}
        {tab === 'storage' && (
          <div className="space-y-6">
            <section className="space-y-2">
              <div className="flex items-center justify-between px-2">
                <h2
                  className="text-[12.5px] font-medium tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {copy.storageTitle}
                </h2>
                {trashedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrashOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 cursor-pointer hover:opacity-80"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{copy.emptyTrashBtn}</span>
                  </button>
                )}
              </div>

              <div className="lg-grouped-list p-4 sm:p-5 space-y-4">
                <div
                  className="rounded-[12px] p-3 flex items-start gap-2.5 text-xs leading-relaxed"
                  style={{
                    backgroundColor: 'var(--fill-quaternary)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{copy.storageNotice}</span>
                </div>

                {usagePct >= 75 && (
                  <div className="rounded-[12px] border border-red-400/40 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
                    {copy.storageWarningHigh}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span>
                      {copy.storageUsed}: {formatBytes(storageEstimate?.usage ?? totalBookBytes)}
                    </span>
                    {storageEstimate && storageEstimate.quota > 0 && (
                      <span style={{ color: 'var(--text-muted)' }}>
                        {copy.storageQuota}: {formatBytes(storageEstimate.quota)} ({usagePct}%)
                      </span>
                    )}
                  </div>
                  <div className="lg-slider-track h-2.5">
                    <div
                      className="lg-slider-fill"
                      style={{
                        width: `${Math.max(3, usagePct)}%`,
                        background: usagePct >= 75 ? '#EF4444' : undefined,
                      }}
                    />
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-2">
              <h2
                className="text-[12.5px] font-medium tracking-wide px-2"
                style={{ color: 'var(--text-muted)' }}
              >
                {copy.storagePerDoc}
              </h2>
              <div className="lg-grouped-list">
                {sortedBySize.length === 0 ? (
                  <p className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    {copy.emptyLibraryTitle}
                  </p>
                ) : (
                  sortedBySize.map((b) => (
                    <div key={b.id ?? b.contentHash} className="lg-grouped-row text-sm">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{b.displayName || b.title}</div>
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {b.contentType.toUpperCase()}
                          {b.deletedAt !== null ? ` · ${copy.trash}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className="text-xs font-mono-num"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {formatBytes(b.byteSize)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            typeof b.id === 'number' && void deleteBookForever(b.id)
                          }
                          aria-label={copy.deleteForever}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-red-500 cursor-pointer hover:bg-red-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* ZIP Backup & Restore Tab */}
        {tab === 'backup' && (
          <section className="space-y-2">
            <h2
              className="text-[12.5px] font-medium tracking-wide px-2"
              style={{ color: 'var(--text-muted)' }}
            >
              {copy.backupTitle}
            </h2>
            <div className="lg-grouped-list p-5 space-y-5">
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {copy.backupDesc}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExportZip()}
                  className="glass-tile-primary rounded-full inline-flex items-center gap-2 px-5 h-10 text-sm font-semibold cursor-pointer"
                >
                  <Archive className="w-4 h-4" />
                  <span>{copy.exportBackupBtn}</span>
                </button>

                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void handleSelectBackupZip(file);
                      e.target.value = '';
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => backupFileInputRef.current?.click()}
                  className="glass-tile rounded-full inline-flex items-center gap-2 px-5 h-10 text-sm font-medium cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{copy.restoreBackupBtn}</span>
                </button>
              </div>

              {restorePreview && (
                <div
                  className="rounded-[14px] p-4 space-y-4"
                  style={{ backgroundColor: 'var(--fill-quaternary)' }}
                >
                  <div className="text-xs font-mono-num space-y-1">
                    <div>
                      v{restorePreview.manifest.formatVersion} ·{' '}
                      {restorePreview.manifest.exportedAt.slice(0, 10)}
                    </div>
                    <div style={{ color: 'var(--text-secondary)' }}>
                      {restorePreview.manifest.counts.books} docs ·{' '}
                      {restorePreview.manifest.counts.annotations} notes/highlights ·{' '}
                      {restorePreview.duplicateCount} duplicates
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="radio"
                        name="restore-mode"
                        checked={restoreMode === 'merge'}
                        onChange={() => setRestoreMode('merge')}
                      />
                      <span>{copy.restoreModeMerge}</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="radio"
                        name="restore-mode"
                        checked={restoreMode === 'replace'}
                        onChange={() => setRestoreMode('replace')}
                      />
                      <span className="text-red-600 dark:text-red-400">
                        {copy.restoreModeReplace}
                      </span>
                    </label>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRestorePreview(null)}
                      className="glass-tile rounded-full px-4 h-9 text-sm font-medium cursor-pointer"
                    >
                      {copy.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={isRestoring}
                      onClick={() => {
                        if (restoreMode === 'replace') setConfirmReplaceOpen(true);
                        else void executeRestore();
                      }}
                      className="glass-tile-primary rounded-full px-5 h-9 text-sm font-semibold cursor-pointer"
                    >
                      {copy.confirm}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Confirm Empty Trash Modal */}
      <ModalDialog
        open={confirmEmptyTrashOpen}
        title={copy.emptyTrashBtn}
        onClose={() => setConfirmEmptyTrashOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {copy.emptyTrashConfirm}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmEmptyTrashOpen(false)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmEmptyTrashOpen(false);
                void emptyTrash();
              }}
              className="rounded-full px-5 h-10 text-sm font-semibold bg-red-600 text-white cursor-pointer"
            >
              {copy.confirm}
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Confirm Replace Restore Modal */}
      <ModalDialog
        open={confirmReplaceOpen}
        title={copy.restoreBackupBtn}
        onClose={() => setConfirmReplaceOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {copy.restoreConfirmReplace}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmReplaceOpen(false)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="button"
              disabled={isRestoring}
              onClick={() => void executeRestore()}
              className="rounded-full px-5 h-10 text-sm font-semibold bg-red-600 text-white cursor-pointer"
            >
              {copy.confirm}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
