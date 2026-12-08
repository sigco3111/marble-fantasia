import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); await p.setViewport({ width: 390, height: 780, isMobile: true, hasTouch: true });
const bad = []; p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); }); p.on('pageerror', (e) => bad.push('err ' + e.message));
await p.goto('http://localhost:8099/marble-fantasia/', { waitUntil: 'load' }); await new Promise((r) => setTimeout(r, 9000));
await p.screenshot({ path: '/tmp/shots/sub.png' }); console.log('bad:', bad); await b.close();
