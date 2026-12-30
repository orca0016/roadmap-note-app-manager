// Generates every Android icon / splash resource + the web icon from SVG.
// Usage: node scripts/generate-icons.mjs
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const RES = "android/app/src/main/res";
const W = 1024;

const defs = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1a1247"/>
      <stop offset="0.55" stop-color="#5b3df5"/>
      <stop offset="1" stop-color="#27b4ff"/>
    </linearGradient>
    <linearGradient id="cur" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffd166"/>
      <stop offset="1" stop-color="#ff7a59"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffd166" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#ffd166" stop-opacity="0"/>
    </radialGradient>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#0b0630" flood-opacity="0.35"/>
    </filter>
  </defs>`;

const foreground = `
  <g filter="url(#sh)">
    <path d="M460 325 C 660 325, 670 340, 670 447" fill="none" stroke="#ffffff" stroke-opacity="0.92" stroke-width="30" stroke-linecap="round"/>
    <path d="M670 577 C 670 699, 640 699, 460 699" fill="none" stroke="#ffffff" stroke-opacity="0.92" stroke-width="30" stroke-linecap="round"/>
    <circle cx="670" cy="512" r="150" fill="url(#glow)"/>
    <rect x="250" y="255" width="215" height="140" rx="40" fill="#ffffff"/>
    <rect x="565" y="442" width="215" height="140" rx="40" fill="url(#cur)"/>
    <rect x="250" y="629" width="215" height="140" rx="40" fill="#ffffff" fill-opacity="0.9"/>
  </g>
  <path d="M310 328 l32 32 l66 -66" fill="none" stroke="#5b3df5" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="672" cy="512" r="30" fill="#ffffff"/>
  <rect x="300" y="672" width="115" height="20" rx="10" fill="#5b3df5" fill-opacity="0.55"/>
  <rect x="300" y="710" width="75" height="20" rx="10" fill="#5b3df5" fill-opacity="0.35"/>`;

const svgFg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}">${defs}${foreground}</svg>`;
const svgBg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}">${defs}<rect width="${W}" height="${W}" fill="url(#bg)"/>
  <circle cx="860" cy="140" r="260" fill="#ffffff" fill-opacity="0.07"/><circle cx="120" cy="930" r="300" fill="#000000" fill-opacity="0.12"/></svg>`;
// Legacy full icon: fg scaled up a little inside the bg
const svgFull = (round) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}">${defs}
  <clipPath id="c">${round ? `<circle cx="512" cy="512" r="512"/>` : `<rect width="${W}" height="${W}" rx="230"/>`}</clipPath>
  <g clip-path="url(#c)"><rect width="${W}" height="${W}" fill="url(#bg)"/>
  <circle cx="860" cy="140" r="260" fill="#ffffff" fill-opacity="0.07"/><circle cx="120" cy="930" r="300" fill="#000000" fill-opacity="0.12"/>
  <g transform="translate(512 512) scale(1.18) translate(-512 -512)">${foreground}</g></g></svg>`;

const svgNotif = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <path d="M30 26 H44 C58 26 58 48 58 48" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
  <path d="M58 48 C58 70 52 70 44 70" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
  <rect x="8" y="14" width="30" height="24" rx="8" fill="#fff"/>
  <rect x="50" y="36" width="34" height="24" rx="8" fill="#fff"/>
  <rect x="8" y="58" width="30" height="24" rx="8" fill="#fff"/></svg>`;

const out = (p, buf) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, buf);
};
const png = async (svg, size) =>
  sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();

const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

for (const [d, s] of Object.entries(densities)) {
  const dir = `${RES}/mipmap-${d}`;
  out(`${dir}/ic_launcher.png`, await png(svgFull(false), Math.round(48 * s)));
  out(`${dir}/ic_launcher_round.png`, await png(svgFull(true), Math.round(48 * s)));
  out(`${dir}/ic_launcher_foreground.png`, await png(svgFg, Math.round(108 * s)));
  out(`${dir}/ic_launcher_background.png`, await png(svgBg, Math.round(108 * s)));
  out(`${RES}/drawable-${d}/ic_stat_notify.png`, await png(svgNotif, Math.round(24 * s)));
}

// adaptive icon definitions
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
out(`${RES}/mipmap-anydpi-v26/ic_launcher.xml`, adaptive);
out(`${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`, adaptive);

// remove the default Capacitor placeholders
for (const f of [
  `${RES}/drawable/ic_launcher_background.xml`,
  `${RES}/drawable-v24/ic_launcher_foreground.xml`,
  `${RES}/values/ic_launcher_background.xml`,
]) {
  if (fs.existsSync(f)) fs.rmSync(f);
}
for (const e of fs.readdirSync(RES)) {
  if (/^drawable-(land|port)-/.test(e)) fs.rmSync(`${RES}/${e}`, { recursive: true, force: true });
}
if (fs.existsSync(`${RES}/drawable/splash.png`)) fs.rmSync(`${RES}/drawable/splash.png`);
if (fs.existsSync(`${RES}/drawable-v24`) && fs.readdirSync(`${RES}/drawable-v24`).length === 0)
  fs.rmSync(`${RES}/drawable-v24`, { recursive: true });

// splash
out(`${RES}/drawable-nodpi/splash_logo.png`, await png(svgFull(false), 432));
out(
  `${RES}/drawable/splash.xml`,
  `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item><shape android:shape="rectangle"><solid android:color="#0f1020"/></shape></item>
    <item android:width="160dp" android:height="160dp" android:gravity="center">
        <bitmap android:src="@drawable/splash_logo" android:gravity="fill"/>
    </item>
</layer-list>
`
);

// web icons
out("src/app/icon.png", await png(svgFull(false), 512));
out("src/app/apple-icon.png", await png(svgFull(false), 180));
out("assets/icon-1024.png", await png(svgFull(false), 1024));
out("assets/icon.svg", Buffer.from(svgFull(false)));
console.log("icons generated");
