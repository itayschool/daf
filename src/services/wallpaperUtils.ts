/**
 * Utilities for resolving lightweight wallpaper preview thumbnails
 * and downscaling user-uploaded custom wallpaper previews.
 */

import type { WallpaperResolution } from '../types/library';

export const WALLPAPER_PREVIEW_MAX_WIDTH = 640;
export const WALLPAPER_RES_CACHE_NAME = 'wallpapers-res-cache';

export const WALLPAPER_RESOLUTIONS: Array<{
  id: WallpaperResolution;
  label: string;
  widthHint: string;
}> = [
  { id: '720p', label: '720p', widthHint: '1280px' },
  { id: '1080p', label: '1080p', widthHint: '1920px' },
  { id: '1440p', label: '1440p', widthHint: '2560px' },
  { id: '4k', label: '4K', widthHint: 'Original' },
];

export function stripWallpaperExtension(filename: string): string {
  const clean = filename.replace(/^\.\/wallpapers\//, '').replace(/^wallpapers\//, '');
  return clean.replace(/\.(png|jpg|jpeg|webp)$/i, '');
}

export function getWallpaperFullPath(filename: string): string {
  const clean = filename.replace(/^\.\/wallpapers\//, '').replace(/^wallpapers\//, '');
  return `./wallpapers/${clean}`;
}

export function getWallpaperThumbPath(filename: string): string {
  const base = stripWallpaperExtension(filename);
  return `./wallpapers/thumbs/${base}.jpg`;
}

export function getWallpaperUrlForResolution(
  filename: string,
  resolution: WallpaperResolution = '1080p'
): string {
  if (!filename) return '';
  if (resolution === '4k') {
    return getWallpaperFullPath(filename);
  }
  const base = stripWallpaperExtension(filename);
  return `./wallpapers/res/${resolution}/${base}.jpg`;
}

/**
 * Deletes cached wallpaper files from other resolution tiers so only the active
 * resolution remains stored on disk / cache memory.
 */
export async function purgeOtherWallpaperResolutions(
  activeResolution: WallpaperResolution
): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  let removed = 0;
  try {
    const cache = await caches.open(WALLPAPER_RES_CACHE_NAME);
    const keys = await cache.keys();
    for (const req of keys) {
      const url = new URL(req.url);
      const path = decodeURIComponent(url.pathname);
      const isResFile = /\/wallpapers\/res\/(720p|1080p|1440p)\//i.test(path);
      const isOrigFile =
        /\/wallpapers\/[^/]+\.(png|jpg|jpeg|webp)$/i.test(path) &&
        !/\/wallpapers\/(thumbs|res)\//i.test(path);

      const keep =
        activeResolution === '4k'
          ? isOrigFile
          : path.includes(`/wallpapers/res/${activeResolution}/`);

      if ((isResFile || isOrigFile) && !keep) {
        await cache.delete(req);
        removed += 1;
      }
    }
  } catch {
    // Ignore Cache API errors on restricted browsers.
  }
  return removed;
}

export function computePreviewDimensions(
  width: number,
  height: number,
  maxWidth: number = WALLPAPER_PREVIEW_MAX_WIDTH
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: Math.max(1, Math.round(maxWidth)), height: Math.max(1, Math.round((maxWidth * 10) / 16)) };
  }
  if (width <= maxWidth) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const ratio = maxWidth / width;
  return {
    width: Math.round(maxWidth),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

/**
 * Creates a lightweight downscaled JPEG preview URL (<= maxWidth px wide)
 * so tiny gallery tiles never decode full 4K/8K user-uploaded wallpapers.
 */
export async function createDownscaledPreviewUrl(
  file: Blob,
  maxWidth: number = WALLPAPER_PREVIEW_MAX_WIDTH
): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return '';
  }

  try {
    if (typeof createImageBitmap === 'function') {
      const probe = await createImageBitmap(file);
      const { width, height } = computePreviewDimensions(probe.width, probe.height, maxWidth);
      probe.close();

      let bitmap: ImageBitmap;
      try {
        bitmap = await createImageBitmap(file, {
          resizeWidth: width,
          resizeHeight: height,
          resizeQuality: 'medium',
        });
      } catch {
        bitmap = await createImageBitmap(file);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();
        const thumbBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.82)
        );
        if (thumbBlob) {
          return URL.createObjectURL(thumbBlob);
        }
      } else {
        bitmap.close();
      }
    }
  } catch {
    // Fallback to raw object URL below if canvas/createImageBitmap fails.
  }

  return URL.createObjectURL(file);
}
