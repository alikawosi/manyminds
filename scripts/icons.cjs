// Redraws the PNG icons from public/icon.svg. Needs Playwright: node scripts/icons.cjs
const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");
(async () => {
  const svg = readFileSync("public/icon.svg", "utf8");
  const square = svg.replace('rx="14"', 'rx="0"');
  const b = await chromium.launch();
  for (const [file, size, art] of [["icon-180", 180, square], ["icon-192", 192, svg], ["icon-512", 512, svg], ["icon-maskable-512", 512, square]]) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw}</style>${art}`);
    await p.screenshot({ path: `public/${file}.png`, omitBackground: true });
  }
  await b.close();
})();
