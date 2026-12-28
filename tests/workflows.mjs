globalThis.document = globalThis.document || { documentElement: { scrollLeft: 0, scrollTop: 0 }, body: { scrollLeft: 0, scrollTop: 0 } };
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import React from 'react';
import 'fake-indexeddb/auto';
import TestRenderer,{act} from 'react-test-renderer';
const out=path.resolve('.sites-runtime/test-modules');fs.mkdirSync(out,{recursive:true});
function transpileDir(dir, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      transpileDir(path.join(dir, entry.name), path.join(targetDir, entry.name));
    } else if (/\.tsx?$/.test(entry.name) && entry.name !== 'main.tsx') {
      let code = ts.transpileModule(fs.readFileSync(path.join(dir, entry.name), 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX }
      }).outputText;
      code = code.replace(/import ['"]\.\/[^'"]+\.css['"];?/g, '')
                 .replace(/from ['"]@\/components\/ui\/([^'"]+)['"]/g, (_, n) => {
                   let rel = path.relative(targetDir, path.join(out, 'components', 'ui', n.replace(/\.js$/, '') + '.js')).replace(/\\/g, '/');
                   if (!rel.startsWith('.')) rel = './' + rel;
                   return `from '${rel}'`;
                 })
                 .replace(/from ['"]@\/lib\/([^'"]+)['"]/g, (_, n) => {
                   let rel = path.relative(targetDir, path.join(out, 'lib', n.replace(/\.js$/, '') + '.js')).replace(/\\/g, '/');
                   if (!rel.startsWith('.')) rel = './' + rel;
                   return `from '${rel}'`;
                 })
                 .replace(/from ['"]\.\/([^'"]+?)(?:\.js)?['"]/g, (_, n) => `from './${n}.js'`);
      fs.writeFileSync(path.join(targetDir, entry.name.replace(/\.tsx?$/, '.js')), code);
    }
  }
}
transpileDir('src', out);
const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k),key:i=>[...store.keys()][i],get length(){return store.size}};
globalThis.window={addEventListener(){},removeEventListener(){},dispatchEvent(){}};globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const {parseProviderSource}=await import(pathToFileURL(path.join(out,'sources.js')).href);
const conditionRules=await import(pathToFileURL(path.join(out,'conditions.js')).href);
assert.deepEqual(conditionRules.DND_CONDITIONS,['Blinded','Charmed','Deafened','Exhaustion','Frightened','Grappled','Incapacitated','Invisible','Paralyzed','Petrified','Poisoned','Prone','Restrained','Stunned','Unconscious']);
assert.equal(conditionRules.setCondition('Prone','Exhaustion 3'),'Prone, Exhaustion 3');assert.equal(conditionRules.setCondition('Prone, Exhaustion 3','Exhaustion 5'),'Prone, Exhaustion 5');assert.equal(conditionRules.removeCondition('Prone, Poisoned','Prone'),'Poisoned');
console.log('PASS conditions: complete official 2014/2024 list, exhaustion levels and custom-compatible helpers');
assert.equal(parseProviderSource('https://youtu.be/M7lc1UVf-VE?t=10').identity,'youtube:M7lc1UVf-VE');
assert.equal(parseProviderSource('https://www.youtube.com/playlist?list=PL1234567890abcd').embed,'https://www.youtube.com/embed/videoseries?list=PL1234567890abcd');
assert.equal(parseProviderSource('https://open.spotify.com/intl-id/track/0Lr4kGOYn9l83EjuK6cZFQ').identity,'spotify:track:0Lr4kGOYn9l83EjuK6cZFQ');
for(const link of ['https://www.youtube.com/not-a-video','https://open.spotify.com/track/bad','javascript:alert(1)','https://youtube.com.evil.test/watch?v=M7lc1UVf-VE','https://example.com/audio'])assert.throws(()=>parseProviderSource(link));
console.log('PASS source parsing: supported videos, playlists and Spotify links; malformed or unsafe links rejected');
store.set('wf-campaign',JSON.stringify('Sagara'));
store.set('wf-encounters:Sagara',JSON.stringify([{id:'treeline'}]));
store.set('wf-characters:Sagara',JSON.stringify([{id:'cen'},{id:'rubikainen'}]));
store.set('wf-wiki:Sagara',JSON.stringify([{id:'shore'},{id:'copy'}]));
const {default:App}=await import(pathToFileURL(path.join(out,'App.js')).href);
const storage=await import(pathToFileURL(path.join(out,'storage.js')).href);
let render;await act(async()=>{render=TestRenderer.create(React.createElement(App))});
const text=node=>typeof node==='string'?node:node?.children?.map(text).join('')||'';
const root=()=>render.root;
const button=(label)=>{const all=root().findAllByType('button').filter(n=>text(n).trim()===label);assert.ok(all.length,`Missing button: ${label}`);return all[0]};
const click=async label=>act(()=>button(label).props.onClick());
const field=key=>root().findByProps({'aria-label':key});
const change=async(node,value)=>act(()=>node.props.onChange({target:{value}}));
const saved=key=>JSON.parse(store.get(key)||'null');
assert.ok(root().findByProps({'aria-label':'campaign'}));assert.equal(saved('wf-campaigns').length,0);assert.deepEqual(saved('wf-encounters:Sagara'),[]);assert.deepEqual(saved('wf-characters:Sagara'),[]);assert.deepEqual(saved('wf-wiki:Sagara'),[]);
await change(field('New campaign name'),'Sagara');await click('Create and activate');assert.deepEqual(saved('wf-campaigns'),['Sagara']);assert.equal(saved('wf-campaign'),'Sagara');assert.deepEqual(saved('wf-battle:Sagara'),[]);
assert.equal(root().findAll(el=>el.props?.className?.includes?.('breadcrumb')).length,0);
assert.equal(root().findAll(el=>text(el).includes('Ready to plan')).length,0);
assert.equal(root().findAll(el=>el.props?.className==='campaign-status').length,0);
assert.ok(root().findAllByType('div')[0].props.className.includes('theme-charcoal'));const themeToggleBtn=root().findAllByType('button').find(b=>b.props.className&&b.props.className.includes('theme-toggle'));await act(()=>themeToggleBtn.props.onClick());assert.equal(saved('wf-theme'),'light');assert.ok(root().findAllByType('div')[0].props.className.includes('theme-light'));await act(()=>themeToggleBtn.props.onClick());assert.equal(saved('wf-theme'),'dark');assert.ok(root().findAllByType('div')[0].props.className.includes('theme-dark'));await act(()=>field('Settings & backup').props.onClick());assert.ok(root().findAll(el=>text(el).includes('Your workspace')).length>0);await act(()=>field('Close dialog').props.onClick());
console.log('PASS clean launch: no bundled campaign records; first campaign is created and activated');
await click('Atmosphere Studio');await click('Add your first scene');await change(field('Scene name'),'Storm soundtrack');await click('YouTube / Spotify');
await change(root().findByProps({placeholder:'YouTube video / playlist or Spotify link'}),'https://youtu.be/M7lc1UVf-VE');
await click('Add to scene library');assert.equal(saved('wf-custom').length,1);assert.equal(saved('wf-custom')[0].name,'Storm soundtrack');assert.equal(saved('wf-youtube-deck-a'),'youtube:M7lc1UVf-VE');assert.ok(root().findByProps({'aria-label':'YouTube two-channel mixer'}));
await act(()=>field('Load Storm soundtrack to YouTube deck B').props.onClick());assert.equal(saved('wf-youtube-deck-b'),'youtube:M7lc1UVf-VE');
await change(field('YouTube deck A volume'),35);await change(field('YouTube deck B volume'),65);await change(field('YouTube crossfader'),40);await change(field('YouTube mixer master volume'),70);assert.equal(saved('wf-youtube-volume-a'),35);assert.equal(saved('wf-youtube-volume-b'),65);assert.equal(saved('wf-youtube-crossfade'),40);assert.equal(saved('wf-youtube-master'),70);assert.ok(field('Play both YouTube decks'));assert.ok(field('Pause both YouTube decks'));
await click('Characters & NPCs');assert.ok(root().findByProps({'aria-label':'YouTube two-channel mixer'}));
assert.equal(root().find(el=>el.props?.className==='campaign-hero-eyebrow').props.children,'Sagara');
assert.equal(root().find(el=>el.props?.className?.includes?.('campaign-hero-header')).findAll(el=>el.props?.className?.includes?.('badge subtle')).length,0);
await click('Atmosphere Studio');await click('Add scene');await click('YouTube / Spotify');await change(root().findByProps({placeholder:'YouTube video / playlist or Spotify link'}),'https://www.youtube.com/watch?v=M7lc1UVf-VE');await click('Add to scene library');assert.equal(saved('wf-custom').length,1);
await click('Add scene');await change(field('Scene name'),'Spotify ambience');await click('YouTube / Spotify');await change(root().findByProps({placeholder:'YouTube video / playlist or Spotify link'}),'https://open.spotify.com/playlist/0Lr4kGOYn9l83EjuK6cZFQ');assert.equal(root().findAllByType('label').some(n=>text(n).includes('Keep the Spotify embed')),false);assert.ok(button('Find YouTube matches'));await act(()=>field('Close dialog').props.onClick());assert.equal(saved('wf-custom').length,1);
console.log('PASS atmosphere: dual YouTube decks, persisted mix controls, link deduplication and artwork-free Spotify matching');
await click('Characters & NPCs');await click('New character');await change(field('Character name'),'Captain Mira');await change(field('Character role'),'Castaway captain');assert.ok(saved('wf-characters:Sagara').some(c=>c.name==='Captain Mira'));
await click('New campaign');await change(field('New campaign name'),'Icewind Dale');await click('Create and activate');assert.equal(saved('wf-campaign'),'Icewind Dale');assert.equal(saved('wf-characters:Icewind Dale'),null);await click('Characters & NPCs');await click('New character');await change(field('Character name'),'Tundra guide');await change(field('Active campaign'),'Sagara');assert.ok(saved('wf-characters:Sagara').some(c=>c.name==='Captain Mira'));assert.equal(saved('wf-characters:Icewind Dale')[0].name,'Tundra guide');
console.log('PASS campaign library: create/activate campaigns and preserve separate character records');
await click('New campaign');await change(field('New campaign name'),'Disposable Realm');await click('Create and activate');await click('Campaign wiki');await click('New page');await change(field('Wiki page title'),'Temporary lore');await act(()=>field('Delete active campaign').props.onClick());assert.equal(button('Delete campaign permanently').props.disabled,true);await change(field('Confirm campaign deletion'),'Disposable Realm');await click('Delete campaign permanently');assert.equal(saved('wf-campaign'),'Sagara');assert.ok(!saved('wf-campaigns').includes('Disposable Realm'));assert.deepEqual(saved('wf-wiki:Disposable Realm'),[]);assert.deepEqual(saved('wf-encounters:Disposable Realm'),[]);
console.log('PASS campaign deletion: typed confirmation clears scoped records and activates a remaining campaign');
await click('Encounters');await click('New encounter');await change(field('Encounter name'),'Shore ambush');await click('Add monster');await click('Add player');
const participants=root().findAllByProps({className:'participant-editor'});
await change(participants[0].findByProps({'aria-label':'Participant name'}),'Skeleton');
let current=root().findAllByProps({className:'participant-editor'});await change(current[0].findAllByType('input')[3],18);
current=root().findAllByProps({className:'participant-editor'});await change(current[1].findByProps({'aria-label':'Participant name'}),'Mira');await change(current[1].findAllByType('input')[3],12);
await click('Run encounter');assert.equal(saved('wf-battle:Sagara')[0].name,'Skeleton');assert.equal(saved('wf-turn:Sagara'),0);assert.equal(saved('wf-round:Sagara'),1);
assert.ok(root().findAll(el=>el.props?.className==='campaign-status'&&text(el).includes('Encounter in progress')).length>0);
await act(()=>field('Manage conditions for Skeleton').props.onClick?.() ?? field('Manage conditions for Skeleton').parent.props.onClick?.());
const skeletonCondButtons = root().findAll(el => el.type === 'button' && el.children?.includes('Prone'));
await act(()=>skeletonCondButtons[0].props.onClick());assert.equal(saved('wf-battle:Sagara')[0].conditions,'Prone');await change(field('Exhaustion level for Skeleton'),3);
const skeletonExhaustionBtn = root().findAll(el => el.type === 'button' && el.children?.includes('Exhaustion'));
await act(()=>skeletonExhaustionBtn[0].props.onClick());assert.equal(saved('wf-battle:Sagara')[0].conditions,'Prone, Exhaustion 3');await change(field('Custom condition for Skeleton'),'Marked');await click('Add custom');assert.equal(saved('wf-battle:Sagara')[0].conditions,'Prone, Exhaustion 3, Marked');
let hpInput=field('Current HP for Skeleton');await act(()=>hpInput.props.onChange({target:{value:''}}));assert.equal(saved('wf-battle:Sagara')[0].hp,20);hpInput=field('Current HP for Skeleton');await act(()=>hpInput.props.onBlur());assert.equal(saved('wf-battle:Sagara')[0].hp,20);assert.equal(field('Current HP for Skeleton').props.value,'20');
await change(field('Custom HP amount for Skeleton'),20);await act(()=>field('Apply damage to Skeleton').props.onClick());assert.equal(saved('wf-battle:Sagara')[0].hp,0);
await click('Next turn');await click('Next turn');assert.equal(saved('wf-round:Sagara'),2);
await click('Encounters');await act(()=>field('Move Mira up').props.onClick());await click('Add monster');current=root().findAllByProps({className:'participant-editor'});await change(current[2].findByProps({'aria-label':'Participant name'}),'Reinforcement');await change(field('Mira conditions'),'Poisoned');await change(field('Mira concentration'),'Bless');await click('Update active encounter');assert.equal(saved('wf-round:Sagara'),2);assert.equal(saved('wf-turn:Sagara'),0);assert.deepEqual(saved('wf-battle:Sagara').map(member=>member.name),['Mira','Skeleton','Reinforcement']);assert.equal(saved('wf-battle:Sagara').find(member=>member.name==='Skeleton').hp,0);assert.equal(saved('wf-battle:Sagara').find(member=>member.name==='Mira').conditions,'Poisoned');assert.equal(saved('wf-battle:Sagara').find(member=>member.name==='Mira').concentration,'Bless');await act(()=>field('Remove Reinforcement').props.onClick());await click('Update active encounter');assert.equal(saved('wf-battle:Sagara').some(member=>member.name==='Reinforcement'),false);await click('Dashboard');
await click('End encounter');assert.equal(saved('wf-encounters:Sagara').find(e=>e.name==='Shore ambush').status,'Completed');assert.equal(saved('wf-battle:Sagara').length,0);assert.ok(saved('wf-note:Sagara').includes('Defeated monsters: Skeleton'));assert.ok(saved('wf-wiki:Sagara').some(p=>p.body.includes('Defeated monsters: Skeleton')));
console.log('PASS encounters: inline HP, live add/remove/reorder, and metadata updates preserve HP, active turn and round; completion logs to journal/wiki');
await click('Campaign wiki');await click('New page');await change(field('Wiki page title'),'The eastern shore');await click('New page');await change(field('Wiki page title'),'Hidden cove');const areas=root().findAllByType('textarea');await change(areas[0],'A route toward [[The eastern shore]].');const wiki=saved('wf-wiki:Sagara'),hidden=wiki.find(page=>page.title==='Hidden cove');hidden.images=[{id:'coast-image',name:'coast.webp',data:'data:image/webp;base64,AAAA',caption:'The hidden coast'}];hidden.thumbnail='coast-image';hidden.body+='\n[[image:coast-image]]';await act(()=>storage.writeSavedValue('wf-wiki:Sagara',wiki));await click('Read');assert.ok(root().findByProps({className:'wiki-hero'}));assert.ok(root().findByProps({className:'wiki-inline-image'}));await click('The eastern shore');assert.equal(root().findByProps({className:'wiki-read-title'}).children[0],'The eastern shore');
console.log('PASS wiki: create/edit, thumbnail and inline images, read view, and linked pages');
await act(()=>render.unmount());await act(async()=>{render=TestRenderer.create(React.createElement(App))});assert.ok(saved('wf-custom').some(s=>s.name==='Storm soundtrack'));assert.ok(saved('wf-characters:Sagara').some(c=>c.name==='Captain Mira'));
await click('Atmosphere Studio');await click('Add scene');await click('YouTube / Spotify');await change(root().findByProps({placeholder:'YouTube video / playlist or Spotify link'}),'https://open.spotify.com/track/0Lr4kGOYn9l83EjuK6cZFQ');
const originalFetch=globalThis.fetch;globalThis.fetch=async url=>{assert.ok(String(url).startsWith('https://open.spotify.com/oembed'));return Response.json({title:'Test Song — Test Artist'})};
await click('Find YouTube matches');assert.equal(field('Song title and artist').props.value,'Test Song — Test Artist');assert.ok(root().findAllByType('a').some(n=>n.props.href.includes('youtube.com/results')));
await change(root().findByProps({placeholder:'Paste the matching YouTube video link'}),'https://www.youtube.com/watch?v=abcdefghijk');await click('Use chosen YouTube video');assert.equal(saved('wf-custom').at(-1).source.provider,'YouTube');assert.ok(saved('wf-custom').at(-1).spotifyOriginal.includes('/track/'));
await click('Settings & backup');await change(field('YouTube API key'),'test-restricted-key');await act(()=>field('Close dialog').props.onClick());await click('Add scene');await click('YouTube / Spotify');await change(root().findByProps({placeholder:'YouTube video / playlist or Spotify link'}),'https://open.spotify.com/track/0Lr4kGOYn9l83EjuK6cZFQ');
globalThis.fetch=async url=>String(url).startsWith('https://open.spotify.com')?Response.json({title:'Matched Song'}):Response.json({items:[{id:{videoId:'lmnopqrstuv'},snippet:{title:'Matched Song Official Audio',channelTitle:'Artist Official'}}]});
await click('Find YouTube matches');assert.ok(button('Use this version'));await click('Use this version');assert.equal(saved('wf-custom').at(-1).source.identity,'youtube:lmnopqrstuv');assert.ok(field('Load Matched Song to YouTube deck A'));assert.ok(field('Load Matched Song to YouTube deck B'));globalThis.fetch=originalFetch;
console.log('PASS Spotify → YouTube: metadata lookup, no-key fallback, API result confirmation and YouTube source saving');
const data=await import(pathToFileURL(path.join(out,'compendiumData.js')).href);const parser=await import(pathToFileURL(path.join(out,'compendiumParser.js')).href);
const sample=parser.parseCompendium('<compendium><monster><name>Test Beast (Legacy)</name><hp>59 (7d10+21)</hp><dex>13</dex><cr>1</cr><environment>Forest, Urban</environment><action><name>Claw</name><text>Attack action</text></action><action><name>Bite</name><text>Another action</text></action></monster><spell><name>Test Spell [5.5e]</name><level>1</level><school>EV</school><time>1 action</time><range>60 feet</range><text>A spell</text></spell><item><name>Test Blade</name><type>M</type><detail>rare</detail><dmg1>1d8</dmg1><dmgType>S</dmgType><text>A magic blade.</text></item><class><name>Test Class</name><hd>10</hd><trait><name>Overview</name><text>Class overview.</text></trait><autolevel level="1"><feature><name>First Feature</name><text>Level one feature.</text></feature></autolevel></class><race><name>Test Ancestry</name><size>M</size><speed>30</speed><ability>Dex +2</ability><trait><name>Quick Step</name><text>Ancestry feature.</text></trait></race><feat><name>Test Feat</name><prerequisite>Level 4</prerequisite><text>A feat benefit.</text></feat><background><name>Test Background</name><proficiency>Insight</proficiency><trait><name>Feature</name><text>A background feature.</text></trait></background></compendium>');assert.equal(sample.length,7);assert.equal(sample[0].edition,'Legacy');assert.equal(sample[1].edition,'5.5e');assert.equal(sample[0].fields.action.length,2);assert.equal(data.monsterToCombatant(sample[0],'test').hp,59);assert.equal(data.monsterToCombatant(sample[0],'test').modifier,1);assert.equal(data.monsterToCombatant(sample[0],'test').cr,'1');assert.throws(()=>parser.parseCompendium('<compendium>'));assert.throws(()=>parser.parseCompendium('<!DOCTYPE compendium [<!ENTITY x "bad">]><compendium/>'));
const balance=await import(pathToFileURL(path.join(out,'encounterBalance.js')).href);assert.equal(balance.crToXP('1/2'),100);assert.deepEqual(balance.encounterBudgets('2024',5,4),{Low:2000,Moderate:3000,High:4400});const generated2014=balance.randomizeMonsterRecords(sample,{ruleset:'2014',difficulty:'Easy',partyLevel:2,partySize:4,environment:'Forest',rng:()=>0});assert.equal(generated2014[0].name,'Test Beast (Legacy)');assert.throws(()=>balance.randomizeMonsterRecords(sample,{ruleset:'2024',difficulty:'Low',partyLevel:2,partySize:4,environment:'Arctic',rng:()=>0}),/No rated monsters/);const rated=balance.evaluateEncounter({ruleset:'2014',difficulty:'Easy',partyLevel:2,partySize:4,members:[{...data.monsterToCombatant(sample[0],'rated'),xp:200}]});assert.equal(rated.rating,'Easy');
console.log('PASS encounter balance: official 2014/2024 budgets, CR XP, environment filters and random generation');
await data.writeBatch('test-generation',sample);const counts=Object.fromEntries(sample.map(entry=>[entry.kind,(sample.filter(candidate=>candidate.kind===entry.kind).length)]));const sampleMeta={generation:'test-generation',name:'sample.xml',count:sample.length,counts,index:sample.map(data.indexRecord)};await data.activateLibrary(sampleMeta);assert.equal((await data.readRecord('test-generation',sample[0].id)).name,'Test Beast (Legacy)');
await click('Compendium');
assert.equal(root().find(el=>el.props?.className==='campaign-hero-eyebrow').props.children,'Sagara');
assert.equal(root().find(el=>el.props?.className?.includes?.('campaign-hero-header')).findAll(el=>el.props?.className?.includes?.('badge subtle')).length,0);
assert.ok(root().findAllByType('button').some(n=>text(n).includes('Test Beast')));const selectBeast=root().findAllByType('button').find(n=>text(n).includes('Test Beast'));await act(()=>selectBeast.props.onClick());const statBlock=field('Test Beast (Legacy) monster stat block');assert.equal(statBlock.findAllByType('details').length,0);assert.ok(text(statBlock).includes('DEX13 (+1)'));assert.ok(text(statBlock).includes('Actions'));await click('Add monster');assert.ok(saved('wf-encounters:Sagara').some(e=>e.members.some(m=>m.reference?.name==='Test Beast (Legacy)'&&m.hp===59)));
for(const [name,expected] of [['Test Spell [5.5e]','Casting Time'],['Test Blade','Damage'],['Test Class','Class Progression'],['Test Ancestry','Ancestry Traits'],['Test Feat','Prerequisite'],['Test Background','Background Features']]){const select=root().findAllByType('button').find(node=>node.findAllByType('strong').some(label=>text(label)===name));await act(()=>select.props.onClick());await act(async()=>{await new Promise(resolve=>setTimeout(resolve,50))});const reference=field(`${name} D&D reference`);assert.equal(reference.findAllByType('details').length,0);assert.ok(text(reference).includes(expected),`${name} should show ${expected}`)}
console.log('PASS XML schema and continuous D&D references for monsters, spells, items, classes, ancestries, feats and backgrounds');
assert.equal(data.importIncluded,undefined);await assert.rejects(()=>data.restoreLibrary([{kind:'invalid'}],'bad.xml'));assert.equal((await data.readMeta()).generation,'test-generation');
console.log('PASS failed import keeps the previous active compendium');
const themeToggleBtn2=root().findAllByType('button').find(b=>b.props.className&&b.props.className.includes('theme-toggle'));await act(()=>themeToggleBtn2.props.onClick());await act(()=>render.unmount());await act(async()=>{render=TestRenderer.create(React.createElement(App))});assert.ok(root().findAllByType('div')[0].props.className.includes('theme-light'));const themeToggleBtn3=root().findAllByType('button').find(b=>b.props.className&&b.props.className.includes('theme-toggle'));await act(()=>themeToggleBtn3.props.onClick());assert.ok(root().findAllByType('div')[0].props.className.includes('theme-dark'));console.log('PASS reload and theme persistence');
await act(async()=>{render=TestRenderer.create(React.createElement(App))});
assert.ok(field('Rename active campaign'));
await act(()=>field('Rename active campaign').props.onClick());
assert.ok(field('Rename campaign'));
await change(field('Rename campaign'),'');
assert.ok(root().findAllByProps({className:'primary rename-campaign-submit'})[0].props.disabled);
await change(field('Rename campaign'),'A'.repeat(81));
await click('Save display name');
assert.ok(root().findAllByProps({className:'form-error'}).some(e=>text(e).includes('80')));
await change(field('Rename campaign'),'icewind dale');
await click('Save display name');
assert.ok(root().findAllByProps({className:'form-error'}).some(e=>text(e).includes('already exists')||text(e).includes('in use')));
await change(field('Rename campaign'),'Sagara Prime');
await click('Save display name');
assert.deepEqual(saved('wf-campaign-labels'),{Sagara:'Sagara Prime'});
assert.equal(saved('wf-campaign'),'Sagara');
assert.ok(saved('wf-characters:Sagara').some(c=>c.name==='Captain Mira'));
assert.equal(saved('wf-characters:Sagara Prime'),null);
assert.ok(root().findAllByType('option').some(o=>text(o)==='Sagara Prime'));
await click('New campaign');
await change(field('New campaign name'),'sagara prime');
await click('Create and activate');
assert.ok(root().findAllByProps({className:'form-error'}).some(e=>text(e).includes('already exists')));
await act(()=>field('Close dialog').props.onClick());
await change(field('Active campaign'),'Icewind Dale');
assert.equal(saved('wf-campaign'),'Icewind Dale');
await change(field('Active campaign'),'Sagara');
assert.equal(saved('wf-campaign'),'Sagara');
assert.ok(root().findAllByType('option').some(o=>text(o)==='Sagara Prime'));
await click('Encounters');
assert.equal(root().find(el=>el.props?.className==='campaign-hero-eyebrow').props.children,'Sagara Prime');
await act(()=>render.unmount());
await act(async()=>{render=TestRenderer.create(React.createElement(App))});
assert.ok(root().findAllByType('option').some(o=>text(o)==='Sagara Prime'));
assert.equal(saved('wf-campaign'),'Sagara');
await click('New campaign');
await change(field('New campaign name'),'Temp Land');
await click('Create and activate');
assert.equal(saved('wf-campaign'),'Temp Land');
await act(()=>field('Rename active campaign').props.onClick());
await change(field('Rename campaign'),'Temporary Renamed');
await click('Save display name');
assert.equal(saved('wf-campaign-labels')['Temp Land'],'Temporary Renamed');
assert.equal(saved('wf-campaign-labels')['Sagara'],'Sagara Prime');
await act(()=>field('Delete active campaign').props.onClick());
await change(field('Confirm campaign deletion'),'Temporary Renamed');
await click('Delete campaign permanently');
assert.equal(saved('wf-campaign-labels')['Temp Land'],undefined);
assert.equal(saved('wf-campaign-labels')['Sagara'],'Sagara Prime');
await click('Settings & backup');
const backupInput=root().findAllByType('input').find(n=>n.props.accept==='application/json');
const badBackup=new Blob([JSON.stringify({'wf-campaign':'Sagara','wf-campaigns':['Sagara'],'wf-campaign-labels':{Sagara:'X'.repeat(81)}})],{type:'application/json'});
await act(async()=>backupInput.props.onChange({target:{files:[badBackup]}}));
assert.equal(saved('wf-campaign-labels')['Sagara'],'Sagara Prime');
const validBackup=new Blob([JSON.stringify({'wf-campaign':'Sagara','wf-campaigns':['Sagara'],'wf-campaign-labels':{Sagara:'Sagara Restored'}})],{type:'application/json'});
await act(async()=>backupInput.props.onChange({target:{files:[validBackup]}}));
assert.equal(saved('wf-campaign-labels')['Sagara'],'Sagara Restored');
const oldBackup=new Blob([JSON.stringify({'wf-campaign':'Sagara','wf-campaigns':['Sagara']})],{type:'application/json'});
await act(async()=>backupInput.props.onChange({target:{files:[oldBackup]}}));
assert.deepEqual(saved('wf-campaign-labels')||{},{});
await act(()=>field('Close dialog').props.onClick());
await act(()=>render.unmount());
console.log('PASS campaign display-name mapping: rename validation, scoped record stability, switch/reload persistence, deletion cleanup, and backup round-trip');

// Test first-launch onboarding bypass and persistence
store.clear();
let freshRender;
await act(async () => { freshRender = TestRenderer.create(React.createElement(App)); });
const freshRoot = () => freshRender.root;
assert.ok(freshRoot().findByProps({ 'aria-label': 'campaign' }));
const closeBtn = freshRoot().findByProps({ 'aria-label': 'Close dialog' });
assert.ok(closeBtn);
await act(() => closeBtn.props.onClick());
assert.equal(freshRoot().findAllByProps({ 'aria-label': 'campaign' }).length, 0);
assert.equal(JSON.parse(store.get('wf-campaign-modal-dismissed') || 'false'), true);
await act(() => freshRender.unmount());

// On reload with 0 campaigns, dismissed state keeps modal closed
await act(async () => { freshRender = TestRenderer.create(React.createElement(App)); });
assert.equal(freshRender.root.findAllByProps({ 'aria-label': 'campaign' }).length, 0);
// Clicking 'New campaign' still opens it cleanly
const newCampaignBtn = freshRender.root.findAllByType('button').find(b => text(b).includes('New campaign'));
assert.ok(newCampaignBtn);
await act(() => newCampaignBtn.props.onClick());
assert.ok(freshRender.root.findByProps({ 'aria-label': 'campaign' }));
await act(() => freshRender.unmount());
console.log('PASS first-launch campaign modal bypass and dismissal persistence');


