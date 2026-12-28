import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('src/App.tsx', 'utf-8');
const combat = fs.readFileSync('src/CombatTracker.tsx', 'utf-8');
const tools = fs.readFileSync('src/CampaignTools.tsx', 'utf-8');
const cloud = fs.readFileSync('src/CloudSettings.tsx', 'utf-8');
const compendium = fs.readFileSync('src/Compendium.tsx', 'utf-8');

for (const verbose of [
  'Bring your own soundtrack',
  'Controls local audio. Provider players use their own volume controls.',
  'Use the A/B buttons on any YouTube scene card',
  'e.g. The Shattered Crown',
  'No key? You can still open a title search',
]) {
  assert.ok(!app.includes(verbose), `Verbose copy removed from App.tsx: ${verbose}`);
}
assert.ok(app.includes('Salt in the air. Something beneath the waves.'), 'Built-in scene flavor preserved');

assert.ok(!combat.includes('Start an encounter, then manage HP and initiative here'), 'Verbose combat empty copy removed');

for (const verbose of [
  'Generation replaces existing monsters',
  'Run encounter replaces the active tracker',
  'Inserted image tokens stay in place',
  'All changes saved locally and queued for cloud sync',
]) {
  assert.ok(!tools.includes(verbose), `Verbose copy removed from CampaignTools.tsx: ${verbose}`);
}
assert.ok(tools.includes('Link pages with [[Page title]].'), 'Wiki syntax hint preserved');

assert.ok(!cloud.includes('By default, existing cloud records are restored'), 'Verbose cloud sync help removed');
assert.ok(!cloud.includes('Offline changes remain on this device until Supabase confirms'), 'Verbose cloud status footnote removed');
assert.ok(!compendium.includes('Select an entry to read its full details.'), 'Verbose compendium empty copy tightened');

console.log('PASS show-not-tell ASD-STE100 copy checks');
