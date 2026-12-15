// Membuat public/og-image.webp (1200x630) dari SVG buatan sendiri. Jalankan: npm run og
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../public/og-image.webp', import.meta.url));

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="vig" cx="50%" cy="45%" r="75%">
      <stop offset="45%" stop-color="#0E0F14" stop-opacity="0"/>
      <stop offset="100%" stop-color="#050508"/>
    </radialGradient>
    <radialGradient id="corona" cx="50%" cy="50%" r="50%">
      <stop offset="70%" stop-color="#C9A55C" stop-opacity="0"/>
      <stop offset="80%" stop-color="#C9A55C" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#C9A55C" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="rule" x1="0" x2="1">
      <stop offset="0" stop-color="#C9A55C" stop-opacity="0"/>
      <stop offset=".5" stop-color="#C9A55C" stop-opacity=".8"/>
      <stop offset="1" stop-color="#C9A55C" stop-opacity="0"/>
    </linearGradient>
    <filter id="glow"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>
  <rect width="1200" height="630" fill="#0E0F14"/>
  <circle cx="600" cy="290" r="250" fill="url(#corona)"/>
  <circle cx="600" cy="290" r="200" fill="none" stroke="#C9A55C" stroke-opacity=".45" stroke-width="6" filter="url(#glow)"/>
  <circle cx="600" cy="290" r="200" fill="#08090C" stroke="#C9A55C" stroke-opacity=".5" stroke-width="1.5"/>
  <text x="600" y="320" text-anchor="middle" font-family="Cinzel, 'Times New Roman', serif" font-size="96"
        letter-spacing="22" fill="#E8E4DA">ASCENDANT</text>
  <rect x="440" y="360" width="320" height="1.5" fill="url(#rule)"/>
  <text x="600" y="545" text-anchor="middle" font-family="'Cormorant Garamond', Georgia, serif" font-style="italic"
        font-size="28" fill="#A39E93">The tale of a broken idealist who lost everything he believed in.</text>
  <rect width="1200" height="630" fill="url(#vig)"/>
</svg>`;

await sharp(Buffer.from(svg)).webp({ quality: 88 }).toFile(out);
console.log('OG image ->', out);
