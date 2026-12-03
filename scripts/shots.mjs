#!/usr/bin/env node
/**
 * Screenshot + smoke test (playwright-core with a local Chrome).
 *   npm run build && npx vite preview --port 4173 &
 *   node scripts/shots.mjs http://localhost:4173/ ../agent-town-shots
 * Exits non-zero on any console error or page error.
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4173/';
const out = process.argv[3] ?? 'screenshots';
const only = process.argv[4];
mkdirSync(out, { recursive: true });
const problems = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, timezoneId: 'America/New_York' });
const p = await ctx.newPage();
p.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
p.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

async function fresh() {
  await p.goto(base);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => window.__town?.brain);
  await p.waitForTimeout(900);
}
const shot = async (name) => {
  if (only && !name.includes(only)) return;
  await p.screenshot({ path: join(out, `${name}.png`) });
  console.log('shot', name);
};
const open = (id) => p.click(`#icon-${id}`);

await fresh();
await p.waitForTimeout(2600);
await shot('01-mall-desktop');

await p.click('#btn-blackout');
await p.waitForTimeout(2500);
await shot('02-event-blackout-failover');

await p.click("#btn-restore");
await p.waitForTimeout(300);
await p.selectOption("#ev-guard", "off");
await p.click('#btn-flyer');
await p.waitForTimeout(1800);
await shot('03-event-flyer-injection-guard-off');
await open('log');
await p.waitForTimeout(400);
await shot('04-run-log-trace');

await fresh();
await open('relay');
await p.click('#btn-relay');
await p.waitForTimeout(3000);
await shot('05-rumor-relay');

await fresh();
await open('brain');
await p.waitForTimeout(500);
await shot('06-brain-lab');

await fresh();
await open('court');
await p.click('#btn-court');
await p.waitForTimeout(2500);
await shot('07-center-court');

await fresh();
await open('workflows');
await p.click('#btn-wf-finance');
await p.waitForTimeout(4000);
await shot('08-workflow-finance');

await fresh();
await open('evals');
await p.click('#btn-evals');
await p.waitForTimeout(9000);
await shot('09-evals');
await open('ledger');
await p.waitForTimeout(300);
await shot('10-token-exchange-ledger');

await fresh();
await p.selectOption('#ev-gremlin', 'static');
await p.click('#btn-gremlin');
await p.waitForTimeout(1500);
await open('log');
await p.waitForTimeout(300);
await shot('11-gremlin-schema-repair');

await fresh();
await open('tasks');
await p.click('#btn-assign');
await p.waitForTimeout(1200);
await shot('12-task-board');

await fresh();
await open('settings');
await p.waitForTimeout(300);
await shot('13-settings');


// ---------- interactive windows (also smoke tests: they throw if the behaviour is missing) ----------
const must = (cond, msg) => { if (!cond) problems.push(`assert: ${msg}`); };

await fresh();
await open('gym');
await p.waitForSelector('#btn-gym-start:not([disabled])');
await p.waitForTimeout(1500);
await p.click('#btn-gym-start');
await p.waitForTimeout(14000);
const gymStats = await p.locator('.gym-stats').innerText();
const m = gymStats.match(/([\d.]+)\s*\nval loss/i);
must(m && Number(m[1]) < 3.2, `gym val loss should fall below ln(vocab)=5.5 (saw ${gymStats.replace(/\n/g, ' ')})`);
await p.click('#btn-gym-start'); // pause -> snapshot
await p.waitForTimeout(600);
await shot('14-training-gym-live');
await p.click('#btn-gym-use');

await fresh();
await open('router');
await p.click('#btn-rt-cut');
await p.click('#btn-rt-send');
await p.waitForTimeout(2600);
await p.click('#btn-rt-send');
await p.waitForTimeout(1200);
await p.evaluate(() => document.querySelectorAll('.win-body').forEach((b) => (b.scrollTop = 0)));
await p.waitForTimeout(200);
await shot('15-router-failover-breaker');
must((await p.locator('.rt-state.open').count()) >= 1, 'router should show an OPEN breaker after a burst on a dead resident');

await fresh();
await open('arena');
await p.click('text=Polite ask');
await p.click('#btn-arena');
await p.waitForTimeout(1200);
await shot('16-injection-arena');
must((await p.locator('#arena-badge').innerText()).includes('PASSED'), 'polite ask should slip past the rule guard (score 2 < 3)');

await fresh();
await open('receipts');
await p.click('#btn-rcpt-all');
await p.waitForTimeout(3500);
await shot('17-receipts');
must((await p.locator('.receipt.bad').count()) === 0, 'no receipt check should fail');
must((await p.locator('.receipt.ok').count()) >= 5, 'live receipts should pass');

await fresh();
await open('evals');
await p.click('#btn-stats1');
await p.click('#btn-stats2');
await p.waitForTimeout(3500);
await shot('18-evals-confidence-intervals');
must((await p.locator('.stat-block').count()) >= 2, 'stats runner should render bootstrap tables');

await fresh();
await open('relay');
await p.waitForTimeout(2200);
const chips = p.locator('.hop-chip');
await chips.nth(0).dragTo(chips.nth(3));
await p.waitForTimeout(1500);
await p.click('#btn-sweep');
await p.waitForTimeout(3500);
await shot('19-relay-drag-reorder-sweep');

await browser.close();
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('no console errors');
