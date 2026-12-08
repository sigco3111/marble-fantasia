import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const th of ['space', 'dungeon', 'city']) {
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  p.on('pageerror', (e) => console.log('pageerror:', e.message));
  await p.goto(`http://localhost:4173/?seed=ABC123&theme=${th}&n=12`, { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 5000));
  await p.screenshot({ path: `/tmp/shots/t-${th}.png` });
  if (th === 'city') {
    await p.click('.card[data-i="1"]'); await p.click('#stakes .chip[data-s="50"]'); await p.click('#startBtn');
    // speed up: fast-forward physics directly
    await new Promise((r) => setTimeout(r, 3000));
    await p.evaluate(() => { const g = __game; let n = 0; while (!g.sim.done && n++ < 20000) g.sim.step(1 / 60); });
    await new Promise((r) => setTimeout(r, 1500));
    await p.screenshot({ path: '/tmp/shots/t-result.png' });
    console.log(await p.evaluate(() => __game.S.phase + ' coins ' + __game.S.coins));
  }
  await p.close();
}
await b.close();
