import React, { useRef } from 'react';
import { motion } from 'framer-motion';

export const LIQUID_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.72,
};

export const CINEMA_EASE = [0.22, 1, 0.36, 1] as const;

interface LiquidSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: 'panel' | 'pill' | 'card';
  interactive?: boolean;
  glare?: boolean;
}

/**
 * Refractive Apple Liquid Glass surface with cursor-tracked specular glare.
 */
export const LiquidSurface: React.FC<LiquidSurfaceProps> = ({
  children,
  variant = 'panel',
  interactive = false,
  glare = true,
  className = '',
  onPointerMove,
  ...rest
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (glare && hostRef.current) {
      const rect = hostRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
      hostRef.current.style.setProperty('--mx', `${x.toFixed(1)}%`);
      hostRef.current.style.setProperty('--my', `${y.toFixed(1)}%`);
    }
    onPointerMove?.(e);
  };

  const baseClass =
    variant === 'pill'
      ? 'lg-optical-pill'
      : variant === 'card'
        ? 'glass-card'
        : 'lg-optical-panel';

  return (
    <div
      ref={hostRef}
      onPointerMove={handlePointerMove}
      className={`${baseClass} ${glare ? 'lg-glare-host' : ''} ${
        interactive ? 'glass-card-interactive' : ''
      } ${className}`}
      {...rest}
    >
      {children}
      {glare && <span aria-hidden="true" className="lg-specular-glare" />}
    </div>
  );
};

interface LiquidOrbProps {
  children: React.ReactNode;
  active?: boolean;
  size?: 'sm' | 'md' | 'lg';
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Circular Liquid Glass orb matching the macOS Tahoe Control Center (Bluetooth / AirDrop / Utilities).
 */
export const LiquidOrb: React.FC<LiquidOrbProps> = ({
  children,
  active = false,
  size = 'md',
  label,
  onClick,
  disabled = false,
  className = '',
}) => {
  const sizeClass =
    size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-14 w-14' : 'h-11 w-11';

  return (
    <motion.button
      type="button"
      whileHover={disabled ? undefined : { scale: 1.07 }}
      whileTap={disabled ? undefined : { scale: 0.91 }}
      transition={LIQUID_SPRING}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={`lg-glass-orb ${active ? 'lg-orb-active' : ''} ${sizeClass} shrink-0 cursor-pointer disabled:opacity-40 ${className}`}
    >
      {children}
    </motion.button>
  );
};

interface LiquidFocusPillProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  trailing?: React.ReactNode;
}

/**
 * Wide Liquid Glass capsule with a luminous white circular icon badge (Wi-Fi / Focus style).
 */
export const LiquidFocusPill: React.FC<LiquidFocusPillProps> = ({
  icon,
  title,
  subtitle,
  active = false,
  onClick,
  className = '',
  trailing,
}) => {
  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      transition={LIQUID_SPRING}
      onClick={onClick}
      className={`lg-focus-pill w-full cursor-pointer px-2.5 py-2 text-start ${className}`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
          active
            ? 'bg-white text-[var(--accent-primary)] shadow-[0_0_20px_rgba(255,255,255,0.4)]'
            : 'bg-white/20 text-white border border-white/25'
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold leading-tight text-[var(--text-primary)]">
          {title}
        </span>
        {subtitle && (
          <span className="block truncate text-[11px] leading-tight text-[var(--text-muted)]">
            {subtitle}
          </span>
        )}
      </span>
      {trailing}
    </motion.button>
  );
};

interface LiquidSliderProps {
  label: string;
  valueLabel?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  startIcon?: React.ReactNode;
  endIcon?: React.ReactNode;
  onChange: (value: number) => void;
  className?: string;
  compact?: boolean;
}

/**
 * Signature macOS Tahoe Liquid Glass Display/Sound capsule slider with solid white filled progress track.
 */
export const LiquidSlider: React.FC<LiquidSliderProps> = ({
  label,
  valueLabel,
  value,
  min,
  max,
  step = 1,
  startIcon,
  endIcon,
  onChange,
  className = '',
  compact = false,
}) => {
  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(1, max - min)) * 100));

  return (
    <div
      className={`lg-slider-shell ${compact ? 'px-3.5 py-2.5' : 'px-4 py-3'} ${className}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold tracking-tight text-[var(--text-primary)]">
          {label}
        </span>
        {valueLabel && (
          <span className="font-mono-num text-[11px] font-medium text-[var(--text-muted)]">
            {valueLabel}
          </span>
        )}
      </div>
      <div className="relative flex items-center gap-2.5">
        {startIcon && (
          <span className="shrink-0 text-[var(--text-secondary)] opacity-85">
            {startIcon}
          </span>
        )}
        <div className={`lg-slider-track relative flex-1 ${compact ? 'h-3.5' : 'h-4'}`}>
          <div
            className="lg-slider-fill"
            style={{ width: `${pct}%` }}
          />
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            aria-label={label}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
        {endIcon && (
          <span className="shrink-0 text-[var(--text-secondary)] opacity-90">
            {endIcon}
          </span>
        )}
      </div>
    </div>
  );
};

interface CinemaRevealProps {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}

/**
 * Rockstar Games scroll-choreographed reveal primitive.
 */
export const CinemaReveal: React.FC<CinemaRevealProps> = ({
  children,
  delay = 0,
  y = 28,
  className = '',
}) => (
  <motion.div
    initial={{ opacity: 0, y }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 0.14 }}
    transition={{ duration: 0.62, delay, ease: CINEMA_EASE }}
    className={className}
  >
    {children}
  </motion.div>
);
