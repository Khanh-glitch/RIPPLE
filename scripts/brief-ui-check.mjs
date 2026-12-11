// End-to-end UI regression: use the actual map -> brief -> gameplay buttons.
// Requires Playwright with Chromium/WebKit installed. Run against npm run preview.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const modulePath = process.env.RIPPLE_PLAYWRIGHT_MODULE;
const playwright = await import(modulePath ? pathToFileURL(modulePath).href : 'playwright');
const url = process.env.RIPPLE_TEST_URL || 'http://127.0.0.1:4173';
const engines = (process.env.RIPPLE_TEST_BROWSERS || 'chromium,webkit').split(',');
const data = await build({ stdin: {contents:'export {ALL_LEVELS} from "./src/engine/levels"; export {OBJECTS} from "./src/engine/defs";',resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false });
const { ALL_LEVELS, OBJECTS } = await import(`data:text/javascript;base64,${Buffer.from(data.outputFiles[0].text).toString('base64')}`);
const ids = ALL_LEVELS.map(level => level.id);
const results = [];

for (const engine of engines) {
  console.log(`Checking ${engine} at ${url}`);
  const browser = await playwright[engine].launch({ headless: true,
    executablePath: process.env[`RIPPLE_TEST_${engine.toUpperCase()}_EXECUTABLE`] });
  try {
    for (const lang of ['vi', 'en']) {
      const context = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await context.addInitScript(({ ids, lang }) => localStorage.setItem('ripple.revision3.save.v1', JSON.stringify({
        v: 1, levels: Object.fromEntries(ids.map(id => [id, { stars: 3, best: 999 }])),
        loadout: [], seen: [], settings: { lang, sfx: 0, music: 0, haptics: false, quality: 'auto' },
      })), { ids, lang });
      const page = await context.newPage(), errors = [], crashes = [];
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(60000);
      page.on('pageerror', error => errors.push(error.stack || String(error)));
      page.on('crash', () => crashes.push('page crash'));
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.locator('.home').waitFor({ timeout: 60000 });
      await page.locator('#boot').waitFor({ state: 'detached', timeout: 60000 });
      await page.evaluate(() => { window.__briefTestGL = document.querySelector('#stage canvas').getContext('webgl2'); });
      await page.locator('.home-link').first().click();
      // Check the reported level first; then cover every level and locale.
      for (const index of [16, ...ids.map((_, i) => i).filter(i => i !== 16)]) {
        await page.locator('.lvcard').nth(index).click();
        try { await page.locator('.brief').waitFor({ timeout: 3000 }); }
        catch {
          const state = await page.evaluate(() => ({ rootChildren: document.getElementById('root').childElementCount,
            canvasCount: document.querySelectorAll('canvas').length, background: getComputedStyle(document.body).backgroundColor,
            contextLost: window.__briefTestGL.isContextLost(), glError: window.__briefTestGL.getError() }));
          throw new Error(JSON.stringify({ engine, lang, level: index + 1, state, errors, crashes }, null, 2));
        }
        const brief = page.locator('.brief');
        assert.equal(await brief.locator('h2').count(), 1);
        assert.equal(await page.locator('#stage canvas').count(), 2);
        const text = await brief.innerText();
        if (ALL_LEVELS[index].stars.flat().some(c => c.k === 'assist' && c.kind === 'wind')) {
          assert.match(text, lang === 'vi' ? /Gió đưa bóng/ : /Wind carries/);
        }
        const requirement = ALL_LEVELS[index].stars.flat().find(c => c.k === 'object' || (c.k === 'assist' && c.kind !== 'wind'));
        if (requirement) {
          const name = OBJECTS[requirement.kind].name[lang];
          const toy = brief.locator('.tool-pick button').filter({ hasText: name });
          if ((await toy.getAttribute('class'))?.includes('sel')) await toy.click();
          const reminder = brief.locator('.chip').filter({hasText: lang === 'vi' ? 'Để đạt 3 sao, hãy mang' : 'For 3 stars, equip'});
          assert((await reminder.innerText()).includes(name), 'real toy requirement reminder missing');
        }
        // Actual Start button: the former GPU-only tests skipped the brief.
        await brief.locator('.btn-primary').click();
        await page.locator('.play-hud').waitFor();
        assert.equal(await page.locator('#stage canvas').count(), 2);
        await page.getByRole('button', { name: lang === 'vi' ? 'Tạm dừng' : 'Pause', exact: true }).click();
        await page.locator('.pause-goals').waitFor();
        await page.locator('.scrim').getByRole('button', { name: lang === 'vi' ? /Chọn màn$/ : /Levels$/ }).click();
        await page.locator('.levels-grid').first().waitFor();
        assert.deepEqual(errors, [], 'uncaught UI error'); assert.deepEqual(crashes, [], 'browser crash');
        const gpu = await page.evaluate(() => ({ contextLost: window.__briefTestGL.isContextLost(), glError: window.__briefTestGL.getError() }));
        assert.deepEqual(gpu, { contextLost: false, glError: 0 });
        results.push({ engine, lang, level: index + 1, route: 'map -> brief -> play -> pause -> map', errors: 0, ...gpu });
      }
      console.log(`PASS ${engine}/${lang}: all 20 complete UI routes`);
      await context.close();
    }
  } finally { await browser.close(); }
}
if (process.env.RIPPLE_TEST_OUTPUT) {
  writeFileSync(process.env.RIPPLE_TEST_OUTPUT, JSON.stringify(results, null, 2) + '\n');
  console.log(`PASS: ${results.length} complete routes`);
} else console.log(JSON.stringify(results, null, 2));
