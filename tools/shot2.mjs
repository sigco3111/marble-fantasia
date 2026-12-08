import puppeteer from 'puppeteer-core';
const [th, mode] = [process.argv[2], process.argv[3]];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const p = await b.newPage();
await p.setViewport({ width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
p.on('pageerror', (e) => console.log('pageerror:', e.message));
await p.goto(`http://localhost:4173/?seed=ABC123&theme=${th}&n=12`, { waitUntil: 'load' });
await sleep(8000);
if (mode === 'menu') { await p.screenshot({ path: `/tmp/shots/h-${th}-menu.png` }); await b.close(); process.exit(); }
await p.click('.card[data-i="1"]').catch(()=>{}); await sleep(500);
if (mode === 'bet') await p.screenshot({ path: `/tmp/shots/h-${th}-bet.png`});
if (mode === 'race') { await p.click('#startBtn'); await sleep(12000); await p.screenshot({ path: `/tmp/shots/h-${th}-race.png` }); }
await b.close();
