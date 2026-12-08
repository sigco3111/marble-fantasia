import puppeteer from 'puppeteer-core';
const [th, race] = [process.argv[2], process.argv[3] === 'race'];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const p = await b.newPage();
await p.setViewport({ width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
p.on('pageerror', (e) => console.log('pageerror:', e.message));
await p.goto(`http://localhost:4173/?seed=ABC123&theme=${th}&n=12`, { waitUntil: 'load' });
await sleep(8000);
await p.click('.card[data-i="1"]'); await p.click('#stakes .chip[data-s="50"]'); await sleep(800);
if (race) { await p.click('#startBtn'); await sleep(13000); }
await p.screenshot({ path: `/tmp/shots/g-${th}${race ? '-race' : ''}.png` });
await b.close();
