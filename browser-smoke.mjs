import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.error('PAGE ERROR:', e.stack); });
page.on('console', m => {
  if (m.type() === 'error') errors.push(m.text());
});
await page.goto('http://127.0.0.1:5173', { waitUntil: 'networkidle' });
await page.evaluate(async () => {
  const { HorrorGame } = await import('/src/game.js');
  // The default game is already rendering; use its test hook instead of creating another loop.
});
await page.waitForFunction(() => Boolean(window.__wardTest), null, { timeout: 20000 });
await page.evaluate(() => window.__wardTest.startGame('peaceful'));
await page.waitForTimeout(4000);
await fs.mkdir('artifacts', { recursive: true });
await page.evaluate(() => { window.__wardTest.state = "PAUSED"; });
await page.screenshot({ timeout: 90000, animations: "disabled", path: 'artifacts/peaceful.png' });
const result = await page.evaluate(async () => {
  const g = window.__wardTest;
  const { doorBlocksSight, updateDoors } = await import('/src/physical-ward.js');
  const d = g.wardDoors[0];
  const x = d.position.x, z = d.position.z;
  const blocked = doorBlocksSight([d], x, z - 2, x, z + 2);
  d.target = 1;
  for (let i = 0; i < 180; i++) updateDoors([d], 1 / 60, { x: 0, z: 0 }, null);
  const opened = !doorBlocksSight([d], x, z - 2, x, z + 2);
  return { blocked, opened, doors: g.wardDoors.length, shadow: g.flashlight.castShadow,
    maps: g.level.levelGroup.children.filter(o => o.material?.normalMap?.image).length };
});
assert.ok(result.blocked && result.opened);
assert.equal(result.doors, 8);
assert.ok(result.maps > 0, 'Photographic normal maps must load');
await page.evaluate(() => { window.__wardTest.returnToMenu(); window.__wardTest.startGame('normal'); });
await page.waitForTimeout(3000);
await page.evaluate(() => { window.__wardTest.state = "PAUSED"; });
await page.screenshot({ timeout: 90000, animations: "disabled", path: 'artifacts/horror.png' });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(1000);
await page.evaluate(() => { window.__wardTest.state = "PAUSED"; });
await page.screenshot({ timeout: 90000, animations: "disabled", path: 'artifacts/mobile.png' });
// Drive the capture clock deterministically so software WebGL cannot skip the close-up.
const capture = await page.evaluate(() => {
  const g = window.__wardTest;
  g.playJumpscareDemo();
  g._updateJumpscare(0.4);
  const hiddenDuringHold = !g.monster.mesh.visible;
  g._updateJumpscare(1.06);
  const revealed = g.monster.mesh.visible && g.jsScreamed;
  const jaw = g.monster.jawGroup.rotation.x;
  g.state = 'PAUSED';
  return { hiddenDuringHold, revealed, jaw };
});
assert.ok(capture.hiddenDuringHold && capture.revealed && capture.jaw > 0.5);
await page.screenshot({ timeout: 90000, animations: 'disabled', path: 'artifacts/patient-capture.png' });
await page.evaluate(() => {
  const g = window.__wardTest;
  g.state = 'JUMPSCARE';
  g._updateJumpscare(1.1);
  if (g.state !== 'MENU') throw new Error('Demo did not release control');
});
assert.deepEqual(errors, [], 'Browser / WebGL errors');
console.log('PASS browser smoke', result);
await browser.close();