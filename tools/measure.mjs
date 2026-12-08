import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.goto('http://localhost:4173/', { waitUntil: 'load' });
await p.waitForFunction(() => window.__PROPS && Object.keys(window.__PROPS).length > 40, { timeout: 60000 });
console.log(await p.evaluate(() => Object.entries(__PROPS).map(([k, v]) => { const b = v.userData.box; return k + ' h' + v.userData.h.toFixed(2) + ' w' + (b.max.x - b.min.x).toFixed(2); }).join('\n')));
await b.close();
