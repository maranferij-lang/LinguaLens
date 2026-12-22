// Draws the app icon, splash logo, favicon and Android icons from one vector mark.
// Usage: node tools/gen-icons.js [output folder]   (needs Playwright)
const path = require('path');
const { chromium } = require('playwright');

const out = path.resolve(process.argv[2] || path.join(__dirname, '../assets'));

// A speech bubble with a lens inside, centred on 512,512 in a 1024 grid
const BUBBLE = 'M512 295a217 217 0 1 1-98 411c-26 14-57 22-88 22-20 0-29-20-17-36 14-19 22-40 21-62A217 217 0 0 1 512 295Z';
const mark = (bubble, ring, dot) => `
  <path d="${BUBBLE}" fill="${bubble}"/>
  <circle cx="512" cy="512" r="109" fill="none" stroke="${ring}" stroke-width="62"/>
  <circle cx="612" cy="412" r="29" fill="${dot}" stroke="${bubble}" stroke-width="13"/>`;
const at = (k, body) => `<g transform="translate(512 512) scale(${k}) translate(-512 -512)">${body}</g>`;
const svg = (size, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
  <defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#527FFF"/><stop offset="1" stop-color="#5B4FD6"/></linearGradient></defs>${body}</svg>`;

const BG = '<rect width="1024" height="1024" fill="url(#g)"/>';
const WHITE = mark('#fff', '#4B48D6', '#5FD9A0');
const FILES = {
  'icon.png': [1024, BG + at(1.25, WHITE)],
  'splash-icon.png': [1024, at(2.1, mark('#5B4FD6', '#fff', '#5FD9A0'))],
  'splash-icon-dark.png': [1024, at(2.1, mark('#A79EFF', '#151412', '#5FD9A0'))],
  'favicon.png': [48, `<g clip-path="inset(0 round 230px)">${BG}${at(1.7, WHITE)}</g>`],
  // Android masks everything outside the central 66%, so the mark is smaller there
  'android-icon-background.png': [512, BG],
  'android-icon-foreground.png': [512, WHITE],
  'android-icon-monochrome.png': [432, `<path fill-rule="evenodd" fill="#fff" d="${BUBBLE}M512 372a140 140 0 1 0 0 280a140 140 0 1 0 0-280Z"/><circle cx="512" cy="512" r="78" fill="#fff"/>`],
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, [size, body]] of Object.entries(FILES)) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg(size, body)}`);
    await page.screenshot({ path: path.join(out, name), omitBackground: true });
  }
  await browser.close();
})();
