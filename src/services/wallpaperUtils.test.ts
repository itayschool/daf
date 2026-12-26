import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { BUNDLED_WALLPAPERS } from '../data/themes';
import {
  computePreviewDimensions,
  getWallpaperFullPath,
  getWallpaperThumbPath,
  getWallpaperUrlForResolution,
  stripWallpaperExtension,
} from './wallpaperUtils';

test('stripWallpaperExtension handles names, paths, and extensions', () => {
  assert.equal(stripWallpaperExtension('Edubloom Light.png'), 'Edubloom Light');
  assert.equal(stripWallpaperExtension('Monochrome.jpg'), 'Monochrome');
  assert.equal(stripWallpaperExtension('./wallpapers/Orange Dark.PNG'), 'Orange Dark');
});

test('getWallpaperThumbPath maps every wallpaper to thumbs/*.jpg', () => {
  assert.equal(
    getWallpaperThumbPath('Blue and Purple Light.png'),
    './wallpapers/thumbs/Blue and Purple Light.jpg'
  );
  assert.equal(
    getWallpaperThumbPath('Monochrome.jpg'),
    './wallpapers/thumbs/Monochrome.jpg'
  );
  assert.equal(
    getWallpaperFullPath('Edubloom Dark.png'),
    './wallpapers/Edubloom Dark.png'
  );
});

test('getWallpaperUrlForResolution resolves 720p, 1080p, 1440p, and 4k originals', () => {
  assert.equal(
    getWallpaperUrlForResolution('Edubloom Dark.png', '720p'),
    './wallpapers/res/720p/Edubloom Dark.jpg'
  );
  assert.equal(
    getWallpaperUrlForResolution('Edubloom Dark.png', '1080p'),
    './wallpapers/res/1080p/Edubloom Dark.jpg'
  );
  assert.equal(
    getWallpaperUrlForResolution('Edubloom Dark.png', '1440p'),
    './wallpapers/res/1440p/Edubloom Dark.jpg'
  );
  assert.equal(
    getWallpaperUrlForResolution('Edubloom Dark.png', '4k'),
    './wallpapers/Edubloom Dark.png'
  );
});

test('computePreviewDimensions preserves aspect ratio and caps width', () => {
  assert.deepEqual(computePreviewDimensions(8192, 4612, 640), { width: 640, height: 360 });
  assert.deepEqual(computePreviewDimensions(3840, 2400, 640), { width: 640, height: 400 });
  assert.deepEqual(computePreviewDimensions(480, 300, 640), { width: 480, height: 300 });
});

test('every bundled wallpaper has matching thumbnail and multi-resolution files on disk', () => {
  const root = process.cwd();
  for (const wp of BUNDLED_WALLPAPERS) {
    const rel = getWallpaperThumbPath(wp).replace(/^\.\//, '');
    const full = path.join(root, 'public', rel);
    assert.ok(fs.existsSync(full), `Missing thumbnail for ${wp}: ${full}`);
    const stat = fs.statSync(full);
    assert.ok(stat.size > 0 && stat.size < 200 * 1024, `Thumbnail ${wp} too large: ${stat.size} bytes`);

    for (const res of ['720p', '1080p', '1440p'] as const) {
      const resRel = getWallpaperUrlForResolution(wp, res).replace(/^\.\//, '');
      const resFull = path.join(root, 'public', resRel);
      assert.ok(fs.existsSync(resFull), `Missing ${res} wallpaper for ${wp}: ${resFull}`);
      assert.ok(fs.statSync(resFull).size > 0, `Empty ${res} wallpaper for ${wp}`);
    }
  }
});
