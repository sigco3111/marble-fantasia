import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const th of ['castle', 'forest', 'crystal', 'dragon']) {
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  p.on('pageerror', (e) => console.log('pageerror:', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text().slice(0, 160)); });
  await p.goto(`http://localhost:4173/?seed=ABC123&theme=${th}&n=12`, { waitUntil: 'load' });
  await sleep(9000);
  if (th === 'castle') { await p.screenshot({ path: '/tmp/shots/f-menu.png' }); }
  await p.click('.card[data-i="1"]'); await p.click('#stakes .chip[data-s="50"]');
  await sleep(1500);
  await p.screenshot({ path: `/tmp/shots/f-${th}-bet.png` });
  if (th === 'castle' || th === 'forest') {
    await p.click('#startBtn'); await sleep(14000);
    await p.screenshot({ path: `/tmp/shots/f-${th}-race.png` });
  }
  await p.close();
}
await b.close();
