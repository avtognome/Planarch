import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('src/App.tsx', 'utf-8');
const style = fs.readFileSync('src/style.css', 'utf-8');
const theme = fs.readFileSync('src/theme.css', 'utf-8');

assert.match(app, /className="mobile-bottom-nav"/, 'Phone bottom navigation bar exists in App.tsx');
for (const label of ['Dashboard', 'Encounters', 'Compendium', 'Atmosphere']) {
  assert.match(app, new RegExp(`mobile-bottom-nav[\\s\\S]*?<span>${label}</span>`), `Phone bottom nav includes ${label}`);
}
assert.match(app, /has-now-playing/, 'App wrapper toggles has-now-playing class');
assert.match(app, /const navigateTo = \(target: string\) =>/, 'Auto-closing mobile navigateTo helper present');

assert.doesNotMatch(style, /\.campaign-switch,\.nav-label,\.future-nav,\.sidebar-bottom\{display:none\}/, 'Phone CSS no longer hides campaign switcher');
assert.doesNotMatch(style, /\.search-button\{font-size:0\}/, 'Phone search button no longer uses font-size:0 hack');
assert.match(style, /@media\(max-width:700px\)[\s\S]*?\.ability-scores\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/, 'Phone compendium ability grid uses 3 columns');

assert.match(theme, /--bottom-stack-offset:/, 'Shared bottom stack offset token defined');
assert.match(theme, /@media \(pointer: coarse\)[\s\S]*?\.search-button kbd[\s\S]*?display:\s*none/, 'Coarse pointers hide desktop Cmd+K hint');
assert.match(theme, /@media \(max-width: 900px\)[\s\S]*?\.floating-dice-tray/, 'Floating dice tray becomes bottom sheet on tablet/phone');
assert.match(theme, /@media \(max-width: 700px\)[\s\S]*?\.mobile-bottom-nav/, 'Phone bottom nav activates at <=700px');

console.log('PASS pass2 tablet and phone UX checks');
