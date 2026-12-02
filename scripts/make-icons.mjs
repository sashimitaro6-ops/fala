// アイコン生成：吹き出しの中に「Fala!」。`npm run icons` で public/icons/ に出力する。
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';

// アプリ本体の配色に合わせる：アクセント緑の背景に白い吹き出し、文字も緑（白地に対して5.5:1）
const GREEN = '#007A33', WHITE = '#FFFFFF';
const FONT = "'Arial Rounded MT Bold', 'Nunito', 'Helvetica Neue', sans-serif";

// pad: マスカブル用に中身を縮める割合
function svg({ pad = 0, rounded = false } = {}) {
  const s = 512, inner = s * (1 - pad * 2), o = s * pad, k = inner / 512;
  const t = (x, y) => `${o + x * k},${o + y * k}`;
  // 吹き出し（角丸の四角＋左下のしっぽ）
  const bubble = `
    <path d="M${t(64, 136)}
      Q${t(64, 96)} ${t(104, 96)}
      L${t(408, 96)} Q${t(448, 96)} ${t(448, 136)}
      L${t(448, 328)} Q${t(448, 368)} ${t(408, 368)}
      L${t(208, 368)} L${t(120, 440)} L${t(136, 368)}
      L${t(104, 368)} Q${t(64, 368)} ${t(64, 328)} Z"
      fill="${WHITE}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
    <rect width="${s}" height="${s}" rx="${rounded ? 112 : 0}" fill="${GREEN}"/>
    ${bubble}
    <text x="${o + 256 * k}" y="${o + 274 * k}" text-anchor="middle"
      font-family="${FONT}" font-weight="900" font-size="${124 * k}" fill="${GREEN}">Fala!</text>
  </svg>`;
}

mkdirSync('public/icons', { recursive: true });
const plain = Buffer.from(svg());
const maskable = Buffer.from(svg({ pad: 0.1 }));
await sharp(plain).resize(192).png().toFile('public/icons/icon-192.png');
await sharp(plain).resize(512).png().toFile('public/icons/icon-512.png');
await sharp(plain).resize(180).png().toFile('public/icons/apple-touch-icon.png');
await sharp(maskable).resize(512).png().toFile('public/icons/icon-maskable-512.png');
writeFileSync('public/icons/favicon.svg', svg({ rounded: true }));
console.log('icons written to public/icons/');
