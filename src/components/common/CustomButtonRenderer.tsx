import React from 'react';
import {
  Bookmark,
  BookOpen,
  Calculator,
  Compass,
  Download,
  ExternalLink,
  FileText,
  FolderInput,
  FolderPlus,
  FunctionSquare,
  Globe,
  Highlighter,
  Keyboard,
  Layers,
  Link2,
  ListTree,
  Maximize2,
  Minimize2,
  Palette,
  Pencil,
  Ruler,
  Search,
  Settings,
  Sigma,
  Sparkles,
  Star,
  SunMoon,
  Tag,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { sanitizeSvgMarkup } from '../../services/buttonActions';
import type { ButtonIconSpec, ButtonShape, ButtonSize } from '../../types/library';

const LUCIDE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  BookOpen,
  Calculator,
  Download,
  ExternalLink,
  FileText,
  FolderPlus,
  Bookmark,
  Highlighter,
  Search,
  ListTree,
  Maximize2,
  Minimize2,
  Sparkles,
  Compass,
  Globe,
  Sigma,
  FunctionSquare,
  Ruler,
  Layers,
  SunMoon,
  Keyboard,
  Star,
  Pencil,
  FolderInput,
  Tag,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
  Settings,
  Palette,
  Link2,
};

export const ButtonIconGlyph: React.FC<{
  icon: ButtonIconSpec;
  className?: string;
}> = ({ icon, className = 'w-4 h-4 shrink-0' }) => {
  if (icon.kind === 'glyph') {
    return (
      <span className="inline-flex items-center justify-center font-bold text-xs leading-none shrink-0 min-w-[16px]">
        {icon.text || '★'}
      </span>
    );
  }
  if (icon.kind === 'svg') {
    const safe = sanitizeSvgMarkup(icon.markup);
    if (safe) {
      return (
        <span
          className={`inline-flex items-center justify-center shrink-0 [&>svg]:w-4 [&>svg]:h-4 ${className}`}
          dangerouslySetInnerHTML={{ __html: safe }}
        />
      );
    }
  }
  const IconComp =
    (icon.kind === 'lucide' && LUCIDE_ICON_MAP[icon.name]) || Sparkles;
  return <IconComp className={className} />;
};

interface CustomButtonViewProps {
  label: string;
  icon: ButtonIconSpec;
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
  size: ButtonSize;
  shape: ButtonShape;
  shortcut?: string;
  active?: boolean;
  fullWidth?: boolean;
  showLabel?: boolean;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[32px] px-2 py-1 text-[11px] gap-1',
  md: 'min-h-[38px] px-2.5 py-1.5 text-xs gap-1.5',
  lg: 'min-h-[44px] px-3.5 py-2 text-sm gap-2',
};

const SHAPE_CLASSES: Record<ButtonShape, string> = {
  rounded: 'rounded-xl',
  square: 'rounded-md',
  compact: 'rounded-lg px-2',
};

export const CustomButtonView: React.FC<CustomButtonViewProps> = ({
  label,
  icon,
  bgColor,
  textColor,
  borderColor,
  size,
  shape,
  shortcut,
  active = false,
  fullWidth = false,
  showLabel = true,
  onClick,
}) => {
  const titleText = shortcut ? `${label} (${shortcut})` : label;

  return (
    <button
      type="button"
      onClick={onClick}
      title={titleText}
      aria-label={label}
      className={`glass-tile inline-flex items-center ${
        active ? 'glass-tile-active' : ''
      } ${
        fullWidth ? 'w-full justify-between' : 'justify-center'
      } font-semibold whitespace-nowrap cursor-pointer ${
        SIZE_CLASSES[size]
      } ${SHAPE_CLASSES[shape]}`}
      style={{
        ...(bgColor && !active ? { background: bgColor } : {}),
        ...(textColor && !active ? { color: textColor } : {}),
        ...(borderColor && !active ? { borderColor } : {}),
      }}
    >
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <ButtonIconGlyph icon={icon} />
        {showLabel && <span className="truncate">{label}</span>}
      </span>
      {shortcut && fullWidth && (
        <kbd
          className="text-[10px] font-mono-num px-1.5 py-0.5 rounded border opacity-75"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          {shortcut}
        </kbd>
      )}
    </button>
  );
};
