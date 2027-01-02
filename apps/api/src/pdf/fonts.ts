import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Font } from '@react-pdf/renderer';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// apps/api/src/pdf -> repo root (../../../../)
const REPO_ROOT = path.resolve(HERE, '../../../../');
const FONTS_DIR = path.join(REPO_ROOT, 'assets', 'fonts');
const DEFAULT_LOGO_PATH = path.join(REPO_ROOT, 'assets', 'brand', 'falgus-logo.png');

export const FONT_LATIN = 'NunitoSans';
export const FONT_DEVANAGARI = 'NotoSansDevanagari';

let fontsRegistered = false;
let cachedDefaultLogoUri: string | null = null;

function requireFontFile(filename: string): string {
  const fullPath = path.join(FONTS_DIR, filename);
  if (!existsSync(fullPath)) {
    throw new Error(`Required PDF font file is missing: ${fullPath}`);
  }
  return fullPath;
}

/**
 * Registers bundled static TTF fonts for Nunito Sans (Latin, digits, ₹) and
 * Noto Sans Devanagari (Hindi script, ₹) once per process.
 */
export function registerPdfFonts(): void {
  if (fontsRegistered) return;

  Font.register({
    family: FONT_LATIN,
    fonts: [
      { src: requireFontFile('NunitoSans-Regular.ttf'), fontWeight: 400 },
      { src: requireFontFile('NunitoSans-SemiBold.ttf'), fontWeight: 600 },
      { src: requireFontFile('NunitoSans-Bold.ttf'), fontWeight: 700 },
      { src: requireFontFile('NunitoSans-ExtraBold.ttf'), fontWeight: 800 },
    ],
  });

  Font.register({
    family: FONT_DEVANAGARI,
    fonts: [
      { src: requireFontFile('NotoSansDevanagari-Regular.ttf'), fontWeight: 400 },
      { src: requireFontFile('NotoSansDevanagari-SemiBold.ttf'), fontWeight: 600 },
      { src: requireFontFile('NotoSansDevanagari-Bold.ttf'), fontWeight: 700 },
    ],
  });

  // Prevent awkward mid-word hyphenation in invoice numbers, GSTINs, and Hindi text
  Font.registerHyphenationCallback((word) => [word]);

  fontsRegistered = true;
}

/**
 * Loads the bundled Falgus PNG logo as a base64 data URI once per process.
 */
export async function loadDefaultLogoDataUri(): Promise<string> {
  if (cachedDefaultLogoUri !== null) return cachedDefaultLogoUri;
  if (!existsSync(DEFAULT_LOGO_PATH)) {
    cachedDefaultLogoUri = '';
    return cachedDefaultLogoUri;
  }
  const logo = await readFile(DEFAULT_LOGO_PATH);
  cachedDefaultLogoUri = `data:image/png;base64,${logo.toString('base64')}`;
  return cachedDefaultLogoUri;
}

/**
 * @react-pdf/renderer natively supports PNG and JPEG data URIs in <Image>.
 * If a business logo uses another format (e.g. WebP or relative URL path),
 * gracefully fall back to the bundled PNG logo so PDF rendering never fails.
 */
export function resolveLogoDataUri(logo: string | undefined, defaultLogoSrc: string): string {
  const value = (logo || '').trim();
  if (/^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value;
  }
  return defaultLogoSrc;
}
