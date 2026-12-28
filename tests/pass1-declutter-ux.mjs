import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('src/App.tsx', 'utf-8');
const combat = fs.readFileSync('src/CombatTracker.tsx', 'utf-8');
const tools = fs.readFileSync('src/CampaignTools.tsx', 'utf-8');
const style = fs.readFileSync('src/style.css', 'utf-8');
const theme = fs.readFileSync('src/theme.css', 'utf-8');

assert.doesNotMatch(app, /collapse-sidebar-button/, 'Duplicate sidebar collapse button removed');
assert.doesNotMatch(app, /className="sidebar-bottom"/, 'Duplicate sidebar footer Settings button removed');
assert.doesNotMatch(app, /\bprompt\s*\(/, 'Native browser prompt() replaced with inline tab creation');
assert.match(app, /className="inline-tab-form"/, 'Inline dashboard tab creation form present');
assert.match(app, /archeron-command-exec/, 'Unified command bar dispatches archeron-command-exec');
assert.match(app, /page !== 'Atmosphere Studio' && <button[\s\S]*?>Open mixer/, 'Open mixer hidden when already in Atmosphere Studio');

assert.match(combat, /archeron-command-exec/, 'CombatTracker listens for archeron-command-exec');
assert.match(combat, /className="row-overflow-menu"/, 'Combatant secondary actions collapsed into overflow menu');
assert.doesNotMatch(combat, /className="combat-footer">[\s\S]*?Next turn/, 'Duplicate Next turn removed from CombatTracker footer');
assert.doesNotMatch(combat, /className="combat-footer">[\s\S]*?End encounter/, 'Duplicate End encounter removed from CombatTracker footer');

assert.match(tools, /className="add-participant-menu"/, 'Encounter participant actions grouped in + Custom / Party menu');
assert.doesNotMatch(tools, /aria-label="Remove portrait"[^>]*>[\s\S]*?Clear/, 'Duplicate portrait Clear button removed');
assert.match(tools, /battleActive && activeEncounterId === item\.id && <button className="secondary update-encounter-button"/, 'Update active encounter shown contextually');

assert.match(style, /overflow-x:\s*clip/, 'html,body sets overflow-x: clip');
assert.doesNotMatch(style, /button:hover\{filter:brightness/, 'Global button brightness filter removed');
assert.doesNotMatch(theme, /transition:\s*all\b/, 'No transition: all in theme.css');

console.log('PASS pass1 declutter, smooth UX, and Hallmark Floor checks');
