import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const root = process.cwd();
const iconSrc = path.join(root, 'public', 'lingying-icon.png');
const bg = { r: 20, g: 13, b: 34, alpha: 1 }; // #140d22 LingYing plum canvas

const androidDensities = [
  { name: 'mdpi', launcher: 48, foreground: 108 },
  { name: 'hdpi', launcher: 72, foreground: 162 },
  { name: 'xhdpi', launcher: 96, foreground: 216 },
  { name: 'xxhdpi', launcher: 144, foreground: 324 },
  { name: 'xxxhdpi', launcher: 192, foreground: 432 },
];

async function renderSquareIcon(size, dest, paddingRatio = 0.1) {
  const inner = Math.round(size * (1 - paddingRatio * 2));
  const fg = await sharp(iconSrc).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: fg, gravity: 'center' }])
    .png()
    .toFile(dest);
}

async function renderForeground(size, dest) {
  const inner = Math.round(size * 0.62);
  const fg = await sharp(iconSrc).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fg, gravity: 'center' }])
    .png()
    .toFile(dest);
}

async function renderSplash(width, height, dest) {
  const logoSize = Math.round(Math.min(width, height) * 0.28);
  const fg = await sharp(iconSrc).resize(logoSize, logoSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp({ create: { width, height, channels: 4, background: bg } })
    .composite([{ input: fg, gravity: 'center' }])
    .png()
    .toFile(dest);
}

const androidRes = path.join(root, 'mobile', 'android', 'app', 'src', 'main', 'res');
for (const d of androidDensities) {
  const dir = path.join(androidRes, `mipmap-${d.name}`);
  await mkdir(dir, { recursive: true });
  await renderSquareIcon(d.launcher, path.join(dir, 'ic_launcher.png'), 0.08);
  await renderSquareIcon(d.launcher, path.join(dir, 'ic_launcher_round.png'), 0.12);
  await renderForeground(d.foreground, path.join(dir, 'ic_launcher_foreground.png'));
}

// Update Android adaptive icon background to LingYing deep plum (#140d22)
const valuesDir = path.join(androidRes, 'values');
await mkdir(valuesDir, { recursive: true });
await writeFile(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#140D22</color>\n</resources>\n`,
);

// Update Android splash drawables
const androidSplashes = [
  ['drawable', 480, 800],
  ['drawable-port-mdpi', 320, 480],
  ['drawable-port-hdpi', 480, 800],
  ['drawable-port-xhdpi', 720, 1280],
  ['drawable-port-xxhdpi', 960, 1600],
  ['drawable-port-xxxhdpi', 1280, 1920],
  ['drawable-land-mdpi', 480, 320],
  ['drawable-land-hdpi', 800, 480],
  ['drawable-land-xhdpi', 1280, 720],
  ['drawable-land-xxhdpi', 1600, 960],
  ['drawable-land-xxxhdpi', 1920, 1280],
];
for (const [folder, w, h] of androidSplashes) {
  const dir = path.join(androidRes, folder);
  await mkdir(dir, { recursive: true });
  await renderSplash(w, h, path.join(dir, 'splash.png'));
}

// iOS AppIcon (1024x1024 universal single-size AppIcon used by Xcode 15+/Capacitor 7) & Splash
const iosAssets = path.join(root, 'mobile', 'ios', 'App', 'App', 'Assets.xcassets');
await renderSquareIcon(1024, path.join(iosAssets, 'AppIcon.appiconset', 'AppIcon-512@2x.png'), 0.08);
for (const splashName of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  await renderSplash(2732, 2732, path.join(iosAssets, 'Splash.imageset', splashName));
}

console.log('Generated official LingYing phoenix Android & iOS icons and splash screens.');
