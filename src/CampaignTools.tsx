import { useRef, useState, useEffect, type ReactNode } from 'react';
import { Plus, Search, Save, Trash2, Play, Swords, Users, BookOpen, Check, ArrowUpRight, Copy, Dices, Upload, ImagePlus, Sparkles, ChevronUp, ChevronDown, Crop, Minus, X, ArrowLeft, Pencil, FileText } from 'lucide-react';
import { useSaved } from './storage';
import { uid, type Encounter, type Character, type WikiPage, type WikiImage, type Combatant, type Ruleset } from './models';
import { monsterToCombatant, readLibraryRecords, readMeta } from './compendiumData';
import { getCloudCompendiumMeta, getCloudCompendiumRecords } from './supabaseCloud';
import { crToXP, difficulties, evaluateEncounter, randomizeMonsterRecords, recordXP } from './encounterBalance';
import { MAX_WIKI_IMAGES, prepareWikiImage } from './wikiImages';
import { WikiGraph } from './WikiGraph';
import { ImageCropModal } from './ImageCropModal';
import { CompendiumMonsterModal } from './CompendiumMonsterModal';
import { type CompendiumRecord, type EntryIndex } from './compendiumData';
import { readHomebrew } from './homebrewData';
import { CharacterSheet } from './CharacterSheet';
import { DND_CONDITIONS } from './conditions';
import { Card } from './components/ui/card';
import { Badge } from './components/ui/badge';
import CompendiumDrawer from './CompendiumDrawer';

type Props = { page: string, campaign: string, campaignLabel?: string, onStart: (encounter: Encounter) => void, onUpdate: (encounter: Encounter) => void, activeEncounterId: string, battleActive: boolean, notify: (text: string) => void, focusCharacterId?: string, onFocusHandled?: () => void ;};
function DeleteButton({ onDelete, label }: { onDelete: () => void, label: string ;}) { const [confirm, setConfirm] = useState(false); return confirm ? <div className="inline"><span className="delete-warning">Delete this {label}?</span><button className="danger" onClick={onDelete}>Delete</button><button className="secondary" onClick={() => setConfirm(false)}>Cancel</button></div> : <button className="secondary danger-text" onClick={() => setConfirm(true)}><Trash2 size={14} />Delete {label}</button> ;}
function Field({ label, children }: { label: string, children: ReactNode ;}) { return <label className="editor-field"><span>{label}</span>{children}</label> ;}
function Empty({ title, text }: { title: string, text: string ;}) { return <div className="tool-empty"><BookOpen size={32} /><h3>{title}</h3><p>{text}</p></div> ;}
export default function CampaignTools(props: Props) { return props.page === 'Encounters' ? <Encounters {...props} /> : props.page === 'Characters & NPCs' ? <Characters {...props} /> : <Wiki {...props} /> ;}

function Encounters({ campaign, onStart, onUpdate, activeEncounterId, battleActive, notify }: Props) {
  const [items, setItems] = useSaved<Encounter[]>(`wf-encounters:${campaign}`, []);
  const [characters] = useSaved<Character[]>(`wf-characters:${campaign}`, []);
  const [selected, setSelected] = useState(items[0]?.id || ''), [query, setQuery] = useState(''), [filter, setFilter] = useState('All'), [importError, setImportError] = useState(''), [randomizing, setRandomizing] = useState(false), [balanceError, setBalanceError] = useState(''), [pickerOpen, setPickerOpen] = useState(false), [compendiumMeta, setCompendiumMeta] = useState<{ generation: string; index: EntryIndex[] } | null>(null);
  const [homebrewMonsters, setHomebrewMonsters] = useState<CompendiumRecord[]>(() => readHomebrew(campaign).filter(r => r.kind === 'monster'));
  const [referenceFocus, setReferenceFocus] = useState('');

  useEffect(() => {
    const updateHb = () => {
      setHomebrewMonsters(readHomebrew(campaign).filter(r => r.kind === 'monster'));
    };
    updateHb();
    window.addEventListener('archeron-homebrew-changed', updateHb);
    window.addEventListener('planarch-homebrew-changed', updateHb);
    return () => {
      window.removeEventListener('archeron-homebrew-changed', updateHb);
      window.removeEventListener('planarch-homebrew-changed', updateHb);
    };
  }, [campaign]);

  const openCompendiumPicker = async () => {
    try {
      const currentHb = readHomebrew(campaign).filter(r => r.kind === 'monster');
      setHomebrewMonsters(currentHb);
      let meta = null;
      try {
        meta = await readMeta();
        if (!meta) meta = await getCloudCompendiumMeta();
        if (meta) {
          setCompendiumMeta({ generation: meta.generation, index: meta.index });
        }
      } catch {
        meta = null;
      }
      if (!meta && currentHb.length === 0) {
        throw Error('Please import a sourcebook in Compendium first or create a homebrew monster.');
      }
      setPickerOpen(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load compendium monsters');
    }
  };
  const item = items.find(e => e.id === selected);
  const update = (patch: Partial<Encounter>) => setItems(items.map(e => e.id === selected ? { ...e, ...patch } : e));
  const member = (id: string, patch: Partial<Combatant>) => item && update({ members: item.members.map(m => m.id === id ? { ...m, ...patch } : m) });
  const moveMember = (id: string, direction: number) => { if (!item) return; const from = item.members.findIndex(member => member.id === id), to = Math.max(0, Math.min(item.members.length - 1, from + direction)); if (from < 0 || from === to) return; const members = [...item.members], picked = members.splice(from, 1)[0]; members.splice(to, 0, picked); update({ members }) ;};
  const add = () => { const e: Encounter = { id: uid(), name: 'Untitled encounter', description: '', environment: '', difficulty: 'Medium', ruleset: '2014', partyLevel: 3, partySize: 7, members: [], status: 'Prepared' }; setItems([...items, e]); setSelected(e.id) ;};
  const addMember = (role: 'Player' | 'Monster') => item && update({ members: [...item.members, { id: uid(), name: role === 'Monster' ? 'New monster' : 'New player', role, hp: 20, maxHp: 20, initiative: 10, modifier: 0, conditions: '', concentration: '', ...(role === 'Monster' ? { cr: '1', xp: 200 } : {}) }] });
  const ruleset: Ruleset = item?.ruleset || '2014', balance = item ? evaluateEncounter(item) : null;
  const changeRuleset = (next: Ruleset) => { if (!item) return; const map: Record<string, string> = { Easy: 'Low', Medium: 'Moderate', Hard: 'High', Deadly: 'High', Low: 'Easy', Moderate: 'Medium', High: 'Hard', Custom: 'Custom' }; update({ ruleset: next, difficulty: map[item.difficulty] || difficulties[next][1] }) ;};
  const generate = async () => { if (!item || item.difficulty === 'Custom') return; setRandomizing(true); setBalanceError(''); try { const meta = (await readMeta()) || (await getCloudCompendiumMeta()); if (!meta) throw Error('Import the sourcebook in Compendium before generating an encounter.'); let records = await readLibraryRecords(meta.generation).catch(()=>[]); if (!records.length) { records = await getCloudCompendiumRecords().catch(()=>[]); } if (!records.length) throw Error('No monster records available.'); const chosen = randomizeMonsterRecords(records, { ruleset, difficulty: item.difficulty, partyLevel: item.partyLevel, partySize: item.partySize, environment: item.environment }); const monsters = chosen.map(record => { const monster = monsterToCombatant(record, uid()); return { ...monster, xp: recordXP(record), initiative: 1 + Math.floor(Math.random() * 20) + monster.modifier } ;}); update({ members: [...item.members.filter(member => member.role === 'Player'), ...monsters] }); notify(`Generated ${monsters.length} ${item.difficulty.toLowerCase()} monsters${item.environment ? ` for ${item.environment}` : ''}`) ;} catch (error) { setBalanceError(error instanceof Error ? error.message : 'The encounter could not be generated.') ;} finally { setRandomizing(false) ;} };
  return <><div className="tool-toolbar"><div className="tool-search"><Search size={16} /><input aria-label="Search encounters" placeholder="Search encounters…" value={query} onChange={e => setQuery(e.target.value)} /></div><div className="tabs">{['All', 'Prepared', 'Completed'].map(f => <button key={f} className={filter === f ? 'selected' : ''} onClick={() => setFilter(f)}>{f}</button>)}</div><label className="secondary file-label"><Upload size={15} />Import JSON<input type="file" accept="application/json" onChange={async e => { try { const f = e.target.files?.[0]; if (!f) return; const raw = JSON.parse(await f.text()); const arr = Array.isArray(raw) ? raw : [raw]; if (!arr.length || arr.length > 100) throw Error(); const fresh: Encounter[] = arr.map((v: any) => { if (typeof v.name !== 'string' || !Array.isArray(v.members)) throw Error(); const importedRuleset: Ruleset = v.ruleset === '2024' ? '2024' : '2014'; return { id: uid(), name: v.name, description: String(v.description || ''), environment: String(v.environment || ''), difficulty: String(v.difficulty || (importedRuleset === '2024' ? 'Moderate' : 'Medium')), ruleset: importedRuleset, partyLevel: Math.min(20, Math.max(1, Number(v.partyLevel) || 3)), partySize: Math.max(1, Number(v.partySize) || 7), status: 'Prepared', members: v.members.map((m: any) => { if (typeof m.name !== 'string' || !Number.isFinite(m.hp) || m.hp < 0) throw Error(); const cr = String(m.cr || ''); return { id: uid(), name: m.name, role: m.role === 'Player' ? 'Player' : 'Monster', hp: m.hp, maxHp: Math.max(m.hp, Number(m.maxHp) || m.hp), initiative: Number(m.initiative) || 10, modifier: Number(m.modifier) || 0, conditions: String(m.conditions || ''), concentration: String(m.concentration || ''), cr, xp: Number(m.xp) || crToXP(cr) } ;}) } ;}); setItems([...items, ...fresh]); setSelected(fresh[0].id); setImportError(''); notify(`${fresh.length} encounter(s) imported`) ;} catch { setImportError('Import needs a name and a members array; each member needs name and numeric hp.') ;} }} /></label><button className="primary" onClick={add}><Plus size={16} />New encounter</button></div>{importError && <p className="form-error">{importError}</p>}<div className="tool-layout"><aside className="record-list"><div className="record-list-title">ENCOUNTER LIBRARY <span>{items.length}</span></div>{items.filter(e => (filter === 'All' || e.status === filter) && (`${e.name} ${e.environment}`.toLowerCase().includes(query.toLowerCase()))).map(e => <button className={`record-row ${e.id === selected ? 'selected' : ''}`} key={e.id} onClick={() => setSelected(e.id)}><div className="record-icon"><Swords size={19} /></div><div><strong>{e.name}</strong><small>{e.environment || 'Location not set'}</small><span className="record-meta">{e.members.filter(m => m.role === 'Monster').length} monsters · {e.ruleset || '2014'} rules</span></div></button>)}{!items.length && <Empty title="No encounters" text="Create an encounter to start." />}</aside>{item ? <section className="record-editor"><div className="editor-title"><span className="eyebrow">ENCOUNTER PREPARATION</span><span className="inline"><Check size={12} />Autosaved</span></div><input className="title-input" aria-label="Encounter name" value={item.name} onChange={e => update({ name: e.target.value })} /><div className="editor-fields two"><Field label="Environment / location"><input list="encounter-environments" value={item.environment} onChange={e => update({ environment: e.target.value })} placeholder="Forest" /><datalist id="encounter-environments">{['Arctic', 'Coastal', 'Desert', 'Forest', 'Grassland', 'Hill', 'Mountain', 'Swamp', 'Underdark', 'Underwater', 'Urban'].map(value => <option value={value} key={value} />)}</datalist></Field><Field label="Status"><select value={item.status} onChange={e => update({ status: e.target.value as Encounter['status'] })}><option>Prepared</option><option>Completed</option></select></Field></div><Field label="Encounter notes & monster abilities"><textarea value={item.description} onChange={e => update({ description: e.target.value })} placeholder="Goals, tactics, stat blocks, rewards…" rows={4} /></Field><div className="party-settings encounter-rules"><Field label="Ruleset"><select aria-label="Encounter ruleset" value={ruleset} onChange={e => changeRuleset(e.target.value as Ruleset)}><option value="2014">2014 DMG</option><option value="2024">2024 DMG</option></select></Field><Field label="Party level"><input type="number" min={1} max={20} value={item.partyLevel} onChange={e => update({ partyLevel: Math.min(20, Math.max(1, +e.target.value)) })} /></Field><Field label="Party size"><input type="number" min={1} max={30} value={item.partySize} onChange={e => update({ partySize: Math.min(30, Math.max(1, +e.target.value)) })} /></Field><Field label="Target difficulty"><select aria-label="Encounter difficulty" value={item.difficulty} onChange={e => update({ difficulty: e.target.value })}>{[...difficulties[ruleset], 'Custom'].map(f => <option key={f}>{f}</option>)}</select></Field></div>{balance && <div className="balance-panel" aria-label="Encounter balance"><div><span className="eyebrow">AUTOMATED {ruleset} BALANCE</span><strong>{balance.rating}</strong><small>{balance.totalXP.toLocaleString()} base XP{ruleset === '2014' ? ` · ×${balance.multiplier} = ${balance.adjustedXP.toLocaleString()} adjusted XP` : ' · no monster-count multiplier'}</small></div><div className="balance-budgets">{Object.entries(balance.budgets).map(([name, xp]) => <span key={name}>{name}<strong>{xp.toLocaleString()}</strong></span>)}</div>{balance.unrated > 0 && <small className="balance-warning">{balance.unrated} monster{balance.unrated === 1 ? ' is' : 's are'} unrated. Add a CR to include {balance.unrated === 1 ? 'it' : 'them'}.</small>}</div>}<div className="section-heading member-heading"><h3>Participants <span>{item.members.length}</span></h3><div className="inline wrap"><button className="secondary small" disabled={randomizing || item.difficulty === 'Custom'} onClick={generate}><Sparkles size={14} />{randomizing ? 'Building…' : 'Generate balanced encounter'}</button><button className="secondary small" onClick={() => { update({ members: item.members.map(m => m.role === 'Monster' ? { ...m, initiative: 1 + Math.floor(Math.random() * 20) + m.modifier } : m) }); notify('Monster initiative rolled; player values kept') ;}}><Dices size={14} />Roll monsters</button></div></div>{balanceError && <p role="alert" className="form-error">{balanceError}</p>}<div className="participant-list">
        {item.members.length > 0 && (
          <div className="participant-table-head">
            <span className="col-role">TYPE</span>
            <span className="col-name">NAME</span>
            <span className="col-hp">HP / MAX</span>
            <span className="col-init">INIT</span>
            <span className="col-mod">MOD</span>
            <span className="col-cr">CR</span>
            <span className="col-actions">ACTIONS</span>
          </div>
        )}
        {item.members.map((m, index) => (
          <div className="participant-editor" key={m.id}>
            <div className="participant-row-main">
              <select className="participant-role-select" aria-label={`${m.name} type`} value={m.role} onChange={e => member(m.id, { role: e.target.value as Combatant['role'] })}>
                <option>Player</option>
                <option>Monster</option>
              </select>
              <div className="participant-name-col">
                <input aria-label="Participant name" value={m.name} onChange={e => member(m.id, { name: e.target.value })} />
                {m.reference && (
                  <button className="icon-button member-ref-btn" aria-label={`Read ${m.name} compendium stat block`} title="Read compendium stat block" onClick={() => setReferenceFocus(m.reference!.id)}>
                    <BookOpen size={13} />
                  </button>
                )}
              </div>
              <div className="participant-hp-group" title="Current / Max HP">
                <input type="number" min={0} value={m.hp} onChange={e => member(m.id, { hp: Math.max(0, +e.target.value), maxHp: Math.max(m.maxHp, +e.target.value) })} />
                <span>/</span>
                <input type="number" min={m.hp} value={m.maxHp} onChange={e => member(m.id, { maxHp: Math.max(m.hp, +e.target.value) })} />
              </div>
              <div className="participant-num-col" title="Initiative">
                <input type="number" value={m.initiative} onChange={e => member(m.id, { initiative: +e.target.value })} />
              </div>
              <div className="participant-num-col" title="Dex modifier">
                <input type="number" value={m.modifier} onChange={e => member(m.id, { modifier: +e.target.value })} />
              </div>
              <div className="participant-num-col cr-col" title="Challenge rating">
                {m.role === 'Monster' ? (
                  <input aria-label={`${m.name} challenge rating`} value={m.cr || ''} onChange={e => member(m.id, { cr: e.target.value, xp: crToXP(e.target.value) })} placeholder="-" />
                ) : (
                  <span className="dim-dash">-</span>
                )}
              </div>
              <div className="participant-row-actions">
                <button className="icon-button" aria-label={`Move ${m.name} up`} disabled={index === 0} onClick={() => moveMember(m.id, -1)} title="Move up">
                  <ChevronUp size={13} />
                </button>
                <button className="icon-button" aria-label={`Move ${m.name} down`} disabled={index === item.members.length - 1} onClick={() => moveMember(m.id, 1)} title="Move down">
                  <ChevronDown size={13} />
                </button>
                <button className="icon-button danger-text" aria-label={`Remove ${m.name}`} onClick={() => update({ members: item.members.filter(p => p.id !== m.id) })} title="Remove">
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
            <details className="participant-row-drawer" open={Boolean(m.conditions || m.concentration)}>
              <summary className="participant-drawer-summary">
                {(m.conditions || m.concentration) ? (
                  <span className="drawer-tags">
                    {m.conditions && <span className="drawer-tag">{m.conditions}</span>}
                    {m.concentration && <span className="drawer-tag conc">◈ {m.concentration}</span>}
                  </span>
                ) : (
                  <span className="drawer-empty-hint">+ Conditions / Concentration</span>
                )}
              </summary>
              <div className="participant-drawer-fields">
                <label>
                  <span>Conditions</span>
                  <input aria-label={`${m.name} conditions`} value={m.conditions} onChange={e => member(m.id, { conditions: e.target.value })} placeholder="Prone, poisoned…" />
                </label>
                <label>
                  <span>Concentration</span>
                  <input aria-label={`${m.name} concentration`} value={m.concentration} onChange={e => member(m.id, { concentration: e.target.value })} placeholder="Spell name" />
                </label>
              </div>
            </details>
          </div>
        ))}
      </div><div className="inline wrap encounter-add-row"><button className="primary" onClick={openCompendiumPicker}><BookOpen size={14} />Add from compendium</button><details className="add-participant-menu"><summary className="secondary">+ Custom / Party</summary><div className="add-participant-popover"><button type="button" onClick={e => { addMember('Monster'); (e?.currentTarget?.closest?.('details') as HTMLDetailsElement | null)?.removeAttribute('open'); }}><Plus size={14} />Add monster</button><button type="button" onClick={e => { addMember('Player'); (e?.currentTarget?.closest?.('details') as HTMLDetailsElement | null)?.removeAttribute('open'); }}><Plus size={14} />Add player</button><button type="button" disabled={!characters.some(c => c.kind === 'Player')} onClick={e => { update({ members: [...item.members, ...characters.filter(c => c.kind === 'Player').map(c => ({ id: uid(), sourceCharacterId: c.id, name: c.name, role: 'Player' as const, hp: c.hp, maxHp: c.maxHp ?? c.hp, initiative: 10, modifier: c.initiative, conditions: '', concentration: '' }))] }); (e?.currentTarget?.closest?.('details') as HTMLDetailsElement | null)?.removeAttribute('open'); }}><Users size={14} />Add campaign players</button></div></details></div><div className="editor-actions"><button className="primary" disabled={!item.members.length || !item.name.trim()} onClick={() => onStart(item)}><Play size={16} />Run encounter</button>{battleActive && activeEncounterId === item.id && <button className="secondary update-encounter-button" onClick={() => onUpdate(item)}><Save size={15} />Update active encounter</button>}<button className="secondary" onClick={() => { const copy = { ...item, id: uid(), name: item.name + ' (copy)', members: item.members.map(m => ({ ...m, id: uid() })) }; setItems([...items, copy]); setSelected(copy.id) ;}}><Copy size={14} />Duplicate</button><DeleteButton label="encounter" onDelete={() => { setItems(items.filter(e => e.id !== item.id)); setSelected(''); notify('Encounter deleted') ;}} /></div></section> : <section className="record-editor"><Empty title="No encounter selected" text="Select or create an encounter." /></section>}</div>{pickerOpen && (compendiumMeta || homebrewMonsters.length > 0) && <CompendiumMonsterModal generation={compendiumMeta?.generation} indexEntries={compendiumMeta?.index} homebrewRecords={homebrewMonsters} onAdd={combatants => { if (item) { update({ members: [...item.members, ...combatants] }); notify(`Added ${combatants.length} monster(s) to encounter`); } }} onClose={() => setPickerOpen(false)} />}<CompendiumDrawer open={Boolean(referenceFocus)} focus={referenceFocus} campaign={campaign} onClose={() => setReferenceFocus('')} /></>;
}

function formatSigned(value: number) {
  return value > 0 ? `+${value}` : String(value);
}

function CharacterStatCard({
  character,
  onUpdate,
  onEdit,
  onOpenSheet,
}: {
  character: Character;
  onUpdate: (patch: Partial<Character>) => void;
  onEdit: () => void;
  onOpenSheet: () => void;
}) {
  const [hpDelta, setHpDelta] = useState('');
  const [conditionOpen, setConditionOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const conditionPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!conditionOpen || typeof document === 'undefined' || !document.addEventListener) return;
    const handleOutside = (event: MouseEvent) => {
      if (conditionPickerRef.current && !conditionPickerRef.current.contains(event.target as Node)) {
        setConditionOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [conditionOpen]);

  const hasMaxHp = typeof character.maxHp === 'number' && character.maxHp > 0;
  const effectiveMaxHp = hasMaxHp ? character.maxHp! : Math.max(1, character.hp);
  const hpRatio = character.hp <= 0 ? 0 : character.hp / effectiveMaxHp;
  const hpPct = Math.max(0, Math.min(100, Math.round(hpRatio * 100)));
  const hpState = !hasMaxHp
    ? (character.hp <= 0 ? 'critical' : 'healthy')
    : (character.hp <= 0 || hpRatio <= 0.25 ? 'critical' : hpRatio <= 0.5 ? 'bloodied' : 'healthy');
  const tempHp = typeof character.tempHp === 'number' && character.tempHp > 0 ? character.tempHp : 0;
  const conditions = (character.conditions || []).filter(Boolean);
  const availableConditions = DND_CONDITIONS.filter(cond => !conditions.includes(cond));

  const parseAmount = () => {
    const parsed = parseInt(hpDelta, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  };

  const applyDamage = () => {
    const amount = parseAmount();
    let nextTemp = tempHp;
    let nextHp = character.hp;
    if (nextTemp > 0) {
      if (amount <= nextTemp) {
        nextTemp -= amount;
      } else {
        nextHp = Math.max(0, nextHp - (amount - nextTemp));
        nextTemp = 0;
      }
      onUpdate({ hp: nextHp, tempHp: nextTemp });
    } else {
      nextHp = Math.max(0, nextHp - amount);
      onUpdate({ hp: nextHp });
    }
    setHpDelta('');
  };

  const applyHeal = () => {
    const amount = parseAmount();
    const nextHp = hasMaxHp ? Math.min(character.maxHp!, character.hp + amount) : character.hp + amount;
    onUpdate({ hp: nextHp });
    setHpDelta('');
  };

  const addCondition = (cond: string) => {
    if (!conditions.includes(cond)) {
      onUpdate({ conditions: [...conditions, cond] });
    }
    setConditionOpen(false);
  };

  const removeCondition = (cond: string) => {
    onUpdate({ conditions: conditions.filter(entry => entry !== cond) });
  };

  const roleText = (character.role || character.className || '').trim();
  const noteLines = (character.notes || '').split('\n').map(line => line.trim()).filter(Boolean);
  const notePreview = noteLines[0] || '';
  const hasMoreContent = Boolean(
    character.personality?.trim() ||
    character.motivation?.trim() ||
    character.relationships?.trim() ||
    (character.notes && character.notes.trim() !== notePreview)
  );

  return (
    <Card className="dm-card" role="region" aria-label={`${character.name} stat card`}>
      <div className="dm-card-head">
        {character.portrait ? (
          <img className="dm-card-portrait" src={character.portrait} alt={`Portrait of ${character.name}`} />
        ) : (
          <div className="dm-card-avatar" aria-hidden="true">
            {(character.name || '?').slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="dm-card-identity">
          <div className="dm-card-title-row">
            <h2 className="dm-card-name">{character.name || 'Unnamed character'}</h2>
            <Badge variant={character.kind === 'Player' ? 'default' : 'secondary'} className="dm-card-kind">
              {character.kind}
            </Badge>
          </div>
          {roleText && <p className="dm-card-role">{roleText}</p>}
        </div>
      </div>

      <div className="dm-card-vitals">
        <div className={`dm-vital dm-vital-hp hp-${hpState}`}>
          <div className="dm-vital-top">
            <span className="dm-vital-label">HP</span>
            <span className="dm-vital-value">
              {character.hp}
              {hasMaxHp && <span className="dm-vital-max">/{character.maxHp}</span>}
              {tempHp > 0 && <span className="dm-vital-temp">+{tempHp} temp</span>}
            </span>
          </div>
          <div className="party-hp-track dm-card-hp-track" aria-hidden="true">
            <span className={`party-hp-fill hp-${hpState}`} style={{ width: `${hpPct}%` }} />
          </div>
          <div className="dm-hp-controls">
            <button
              type="button"
              className="dm-hp-btn"
              aria-label={`Subtract ${hpDelta ? parseAmount() : 1} HP`}
              onClick={applyDamage}
            >
              <Minus size={14} />
            </button>
            <input
              type="number"
              min={1}
              inputMode="numeric"
              className="dm-hp-input"
              aria-label="Adjust HP amount"
              placeholder="1"
              value={hpDelta}
              onChange={e => setHpDelta(e.target.value)}
            />
            <button
              type="button"
              className="dm-hp-btn"
              aria-label={`Add ${hpDelta ? parseAmount() : 1} HP`}
              onClick={applyHeal}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        <div className="dm-vital">
          <span className="dm-vital-label">AC</span>
          <span className="dm-vital-value">{typeof character.ac === 'number' ? character.ac : '—'}</span>
        </div>

        <div className="dm-vital">
          <span className="dm-vital-label">Init</span>
          <span className="dm-vital-value">{typeof character.initiative === 'number' ? formatSigned(character.initiative) : '—'}</span>
        </div>

        <div className="dm-vital">
          <span className="dm-vital-label">PP</span>
          <span className="dm-vital-value">{typeof character.passivePerception === 'number' ? character.passivePerception : '—'}</span>
        </div>
      </div>

      <div className="dm-card-conditions" aria-label="Active conditions">
        {conditions.map(cond => (
          <span key={cond} className="dm-condition-chip">
            <span>{cond}</span>
            <button
              type="button"
              className="dm-condition-remove"
              aria-label={`Remove ${cond} condition`}
              onClick={() => removeCondition(cond)}
            >
              <X size={13} />
            </button>
          </span>
        ))}
        {availableConditions.length > 0 && (
          <div className="dm-condition-picker-wrap" ref={conditionPickerRef}>
            <button
              type="button"
              className="dm-condition-add"
              aria-expanded={conditionOpen}
              onClick={() => setConditionOpen(open => !open)}
              onKeyDown={e => { if (e.key === 'Escape') setConditionOpen(false); }}
            >
              <Plus size={13} /> Condition
            </button>
            {conditionOpen && (
              <div
                className="dm-condition-popover"
                role="menu"
                aria-label="Add condition"
                onKeyDown={e => { if (e.key === 'Escape') setConditionOpen(false); }}
              >
                {availableConditions.map(cond => (
                  <button key={cond} type="button" role="menuitem" onClick={() => addCondition(cond)}>
                    {cond}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {notePreview && (
        <div className="dm-card-note">
          <span className="dm-card-note-label">DM note</span>
          <p>{notePreview}</p>
        </div>
      )}

      {moreOpen && hasMoreContent && (
        <div className="dm-card-more">
          {character.personality?.trim() && (
            <div className="dm-card-detail">
              <span className="dm-card-note-label">Personality</span>
              <p>{character.personality}</p>
            </div>
          )}
          {character.motivation?.trim() && (
            <div className="dm-card-detail">
              <span className="dm-card-note-label">Motivation</span>
              <p>{character.motivation}</p>
            </div>
          )}
          {character.relationships?.trim() && (
            <div className="dm-card-detail">
              <span className="dm-card-note-label">Relationships</span>
              <p>{character.relationships}</p>
            </div>
          )}
          {character.notes && character.notes.trim() !== notePreview && (
            <div className="dm-card-detail">
              <span className="dm-card-note-label">Full DM notes</span>
              <p>{character.notes}</p>
            </div>
          )}
        </div>
      )}

      <div className="dm-card-footer">
        <button type="button" className="secondary dm-card-action" onClick={onEdit}>
          <Pencil size={14} /> Edit details
        </button>
        <div className="dm-card-footer-end">
          {hasMoreContent && (
            <button
              type="button"
              className="secondary dm-card-action"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(open => !open)}
            >
              {moreOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {moreOpen ? 'Less' : 'More'}
            </button>
          )}
          <button type="button" className="secondary dm-card-action" onClick={onOpenSheet}>
            <FileText size={14} /> Full sheet
          </button>
        </div>
      </div>
    </Card>
  );
}

function Characters({ campaign, campaignLabel, notify, focusCharacterId, onFocusHandled }: Props) {
  const [items, setItems] = useSaved<Character[]>(`wf-characters:${campaign}`, []);
  const [selected, setSelected] = useState(() => (focusCharacterId && items.some(c => c.id === focusCharacterId)) ? focusCharacterId : (items[0]?.id || ''));
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const item = items.find(c => c.id === selected);
  const [charView, setCharView] = useState<'card' | 'edit' | 'sheet'>('card');
  useEffect(() => {
    if (!focusCharacterId) return;
    if (items.some(c => c.id === focusCharacterId)) {
      setSelected(focusCharacterId);
      setCharView('card');
      setFilter('All');
      setQuery('');
    }
    onFocusHandled?.();
  }, [focusCharacterId, items]);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const update = (patch: Partial<Character>) => setItems(items.map(c => c.id === selected ? { ...c, ...patch } : c));
  const selectCharacter = (id: string) => {
    setSelected(id);
    setCharView('card');
  };
  const add = () => {
    const c: Character = { id: uid(), name: 'Unnamed character', kind: 'NPC', role: '', portrait: '', personality: '', motivation: '', relationships: '', notes: '', hp: 20, maxHp: 20, initiative: 0, ac: 10, passivePerception: 10 };
    setItems([...items, c]);
    setSelected(c.id);
    setCharView('edit');
  };
  return (
    <>
      <div className="tool-toolbar">
        <div className="tool-search">
          <Search size={16} />
          <input aria-label="Search characters" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search people, roles, relationships…" />
        </div>
        <div className="tabs">
          {['All', 'Player', 'NPC'].map(f => (
            <button key={f} className={f === filter ? 'selected' : ''} onClick={() => setFilter(f)}>
              {f === 'Player' ? 'Players' : f === 'NPC' ? 'NPCs' : f}
            </button>
          ))}
        </div>
        <button className="primary" onClick={add}><Plus size={16} />New character</button>
      </div>
      <div className="tool-layout">
        <aside className="record-list">
          <div className="record-list-title">PEOPLE OF {(campaignLabel || campaign).toUpperCase()} <span>{items.length}</span></div>
          {items.filter(c => (filter === 'All' || c.kind === filter) && `${c.name} ${c.role} ${c.relationships}`.toLowerCase().includes(query.toLowerCase())).map(c => (
            <button key={c.id} className={`record-row ${selected === c.id ? 'selected' : ''}`} onClick={() => selectCharacter(c.id)}>
              {c.portrait ? <img className="record-portrait" src={c.portrait} alt="" /> : <div className="record-icon">{c.name.slice(0, 1)}</div>}
              <div>
                <strong>{c.name}</strong>
                <small>{c.role || 'No role set'}</small>
                <span className="record-meta">{c.kind}</span>
              </div>
            </button>
          ))}
          {!items.length && <Empty title="No characters" text="Add a player or NPC." />}
        </aside>
        {item ? (
          <section className="record-editor">
            <div className="editor-title">
              <div className="inline dm-view-nav">
                {charView === 'card' ? (
                  <span className="dm-view-label">Stat card</span>
                ) : (
                  <button type="button" className="secondary dm-card-action" onClick={() => setCharView('card')}>
                    <ArrowLeft size={14} /> Back to card
                  </button>
                )}
                {charView === 'sheet' && (
                  <button type="button" className="secondary dm-card-action" onClick={() => setCharView('edit')}>
                    <Pencil size={14} /> Edit details
                  </button>
                )}
                {charView === 'edit' && (
                  <button type="button" className="secondary dm-card-action" onClick={() => setCharView('sheet')}>
                    <FileText size={14} /> Full sheet
                  </button>
                )}
              </div>
              <span className="inline"><Check size={12} />Autosaved</span>
            </div>
            {charView === 'card' ? (
              <CharacterStatCard
                character={item}
                onUpdate={update}
                onEdit={() => setCharView('edit')}
                onOpenSheet={() => setCharView('sheet')}
              />
            ) : charView === 'sheet' ? (
              <CharacterSheet character={item} onUpdate={update} notify={notify} campaign={campaign} />
            ) : (
              <>
                <div className="character-profile-head">
                  {item.portrait ? (
                    <div><img className="profile-portrait" src={item.portrait} alt={`Portrait of ${item.name}`} /></div>
                  ) : (
                    <div className="profile-placeholder"><Users size={35} /></div>
                  )}
                  <div className="profile-text">
                    <input className="title-input" aria-label="Character name" value={item.name} onChange={e => update({ name: e.target.value })} />
                    <input aria-label="Character role" value={item.role} onChange={e => update({ role: e.target.value })} placeholder="Class, ancestry, occupation…" />
                    <div className="inline wrap portrait-actions">
                      <label className="secondary file-label">
                        <Upload size={13} />Upload portrait
                        <input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 15 * 1024 * 1024) { notify('Choose a portrait smaller than 15 MB'); return; } setCropFile(f); e.target.value = ''; }} />
                      </label>
                      {item.portrait && <button className="secondary danger-text" onClick={() => update({ portrait: '' })}>Remove portrait</button>}
                    </div>
                  </div>
                </div>
                <div className="party-settings">
                  <Field label="Character type">
                    <select value={item.kind} onChange={e => update({ kind: e.target.value as Character['kind'] })}>
                      <option>NPC</option>
                      <option>Player</option>
                    </select>
                  </Field>
                  <Field label="HP">
                    <input type="number" min={0} value={item.hp} onChange={e => update({ hp: Math.max(0, +e.target.value) })} />
                  </Field>
                  <Field label="Max HP">
                    <input type="number" min={0} value={item.maxHp ?? ''} onChange={e => update({ maxHp: e.target.value === '' ? undefined : Math.max(0, +e.target.value) })} />
                  </Field>
                  <Field label="Armor Class (AC)">
                    <input type="number" min={0} value={item.ac ?? ''} onChange={e => update({ ac: e.target.value === '' ? undefined : Math.max(0, +e.target.value) })} />
                  </Field>
                  <Field label="Passive Perception">
                    <input type="number" min={0} value={item.passivePerception ?? ''} onChange={e => update({ passivePerception: e.target.value === '' ? undefined : Math.max(0, +e.target.value) })} />
                  </Field>
                  <Field label="Initiative modifier">
                    <input type="number" value={item.initiative} onChange={e => update({ initiative: +e.target.value })} />
                  </Field>
                </div>
                <div className="editor-fields two">
                  <Field label="Personality">
                    <textarea rows={4} value={item.personality} onChange={e => update({ personality: e.target.value })} placeholder="Voice, mannerisms, ideals, flaws…" />
                  </Field>
                  <Field label="Motivation">
                    <textarea rows={4} value={item.motivation} onChange={e => update({ motivation: e.target.value })} placeholder="What do they want? What do they fear?" />
                  </Field>
                </div>
                <Field label="Relationships">
                  <textarea rows={3} value={item.relationships} onChange={e => update({ relationships: e.target.value })} placeholder="Allies, enemies, factions, connections…" />
                </Field>
                <Field label="Private DM notes">
                  <textarea rows={5} value={item.notes} onChange={e => update({ notes: e.target.value })} placeholder="Secrets, hooks, abilities, session developments…" />
                </Field>
                <div className="editor-actions">
                  <span className="badge subtle">Saved to {campaign}</span>
                  <DeleteButton label="character" onDelete={() => { setItems(items.filter(c => c.id !== item.id)); setSelected(''); setCharView('card'); notify('Character deleted'); }} />
                </div>
              </>
            )}
          </section>
        ) : (
          <section className="record-editor"><Empty title="No character selected" text="Select or add a character." /></section>
        )}
      </div>
      {cropFile && (
        <ImageCropModal
          file={cropFile}
          aspectRatio={1}
          title={`Crop portrait: ${item?.name || 'Character'}`}
          onComplete={(dataUrl) => { update({ portrait: dataUrl }); setCropFile(null); notify('Portrait updated'); }}
          onCancel={() => setCropFile(null)}
        />
      )}
    </>
  );
}

function Wiki({ campaign, notify }: Props) {
  const [items, setItems] = useSaved<WikiPage[]>(`wf-wiki:${campaign}`, []); const [selected, setSelected] = useState(items[0]?.id || ''), [query, setQuery] = useState(''), [category, setCategory] = useState('All'), [view, setView] = useState('Edit'), [imageBusy, setImageBusy] = useState(false), [selectMode, setSelectMode] = useState(false), [selectedIds, setSelectedIds] = useState<Set<string>>(new Set()), [bulkConfirm, setBulkConfirm] = useState(false); const bodyRef = useRef<HTMLTextAreaElement>(null), item = items.find(p => p.id === selected), categories = ['Location', 'Lore', 'Faction', 'Item', 'Session log'];
  const [wikiCropQueue, setWikiCropQueue] = useState<{ file: File; mode: 'thumbnail' | 'content' }[]>([]);
  const update = (patch: Partial<WikiPage>) => setItems(items.map(p => p.id === selected ? { ...p, ...patch, updated: new Date().toISOString() } : p));
  const add = () => { const p: WikiPage = { id: uid(), title: 'Untitled page', category: 'Lore', body: '', tags: '', updated: new Date().toISOString(), images: [] }; setItems([...items, p]); setSelected(p.id); setView('Edit') ;};
  const toggleSelect = (id: string, e: React.MouseEvent | React.ChangeEvent) => {
    e.stopPropagation();
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };
  const deleteSelected = () => {
    if (!selectedIds.size) return;
    const count = selectedIds.size;
    setItems(items.filter(p => !selectedIds.has(p.id)));
    if (selectedIds.has(selected)) setSelected('');
    setSelectedIds(new Set());
    setSelectMode(false);
    setBulkConfirm(false);
    notify(`${count} wiki page${count === 1 ? '' : 's'} deleted`);
  };
  const imageFor = (page: WikiPage, id?: string) => (page.images || []).find(image => image.id === id);
  const uploadThumbnail = (files: FileList | null) => {
    if (!item || !files?.length) return;
    const file = files[0];
    if (!item.thumbnail && (item.images?.length || 0) >= MAX_WIKI_IMAGES) {
      notify(`A wiki page can hold up to ${MAX_WIKI_IMAGES} images`);
      return;
    }
    setWikiCropQueue(prev => [...prev, { file, mode: 'thumbnail' }]);
  };
  const addImages = async (files: FileList | null) => {
    if (!item || !files?.length) return;
    const remaining = MAX_WIKI_IMAGES - (item.images?.length || 0);
    if (remaining <= 0) {
      notify(`A wiki page can hold up to ${MAX_WIKI_IMAGES} images`);
      return;
    }
    const chosen = Array.from(files).slice(0, remaining).map(file => ({ file, mode: 'content' as const }));
    setWikiCropQueue(prev => [...prev, ...chosen]);
  };
  const handleCropComplete = (dataUrl: string, fileName: string) => {
    if (!item) return;
    const current = wikiCropQueue[0];
    const addedImage: WikiImage = { id: uid(), name: fileName, data: dataUrl, caption: '' };
    if (current?.mode === 'thumbnail') {
      const oldThumbId = item.thumbnail;
      const keepOldThumb = oldThumbId && item.body.includes(`[[image:${oldThumbId}]]`);
      const baseImages = keepOldThumb || !oldThumbId
        ? (item.images || [])
        : (item.images || []).filter(img => img.id !== oldThumbId);
      update({ images: [...baseImages, addedImage], thumbnail: addedImage.id });
      notify(`Thumbnail updated for ${item.title}`);
    } else {
      const images = [...(item.images || []), addedImage];
      const token = `[[image:${addedImage.id}]]`;
      const textarea = bodyRef.current;
      const start = textarea?.selectionStart ?? item.body.length;
      const end = textarea?.selectionEnd ?? start;
      const before = item.body.slice(0, start);
      const after = item.body.slice(end);
      const prefix = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
      const suffix = after.length > 0 && !after.startsWith('\n') ? '\n' : '';
      update({ images, body: `${before}${prefix}${token}${suffix}${after}` });
      notify(`Image inserted into ${item.title}`);
    }
    setWikiCropQueue(prev => prev.slice(1));
  };
  const removeThumbnail = () => {
    if (!item || !item.thumbnail) return;
    const oldThumbId = item.thumbnail;
    const usedInBody = item.body.includes(`[[image:${oldThumbId}]]`);
    const images = usedInBody ? (item.images || []) : (item.images || []).filter(img => img.id !== oldThumbId);
    update({ images, thumbnail: undefined });
  };
  const insertImage = (image: WikiImage) => { if (!item) return; const token = `[[image:${image.id}]]`, textarea = bodyRef.current, start = textarea?.selectionStart ?? item.body.length, end = textarea?.selectionEnd ?? start; update({ body: item.body.slice(0, start) + token + item.body.slice(end) }); notify('Image placed in the post') ;};
  const removeImage = (image: WikiImage) => { if (!item) return; const images = (item.images || []).filter(candidate => candidate.id !== image.id), escaped = image.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), body = item.body.replace(new RegExp(`\\[\\[image:${escaped}\\]\\]`, 'g'), ''); update({ images, body, thumbnail: item.thumbnail === image.id ? images[0]?.id : item.thumbnail }) ;};
  const renderBody = (page: WikiPage) => page.body.split(/(\[\[[^\]]+\]\])/g).map((part, i) => { if (part.startsWith('[[') && part.endsWith(']]')) { const token = part.slice(2, -2); if (token.startsWith('image:')) { const image = imageFor(page, token.slice(6)); return image ? <figure className="wiki-inline-image" key={`${image.id}-${i}`}><img src={image.data} alt={image.caption || image.name} />{image.caption && <figcaption>{image.caption}</figcaption>}</figure> : <span key={i} className="wiki-missing-image">[Missing image]</span> ;} const target = items.find(p => p.title.toLowerCase() === token.toLowerCase()); return <button key={i} className={`wiki-inline-link ${target ? '' : 'missing'}`} onClick={() => { if (target) setSelected(target.id); else notify(`No page titled “${token}” yet`) ;}}>{token}</button> ;} return <span key={i}>{part}</span> ;});
  const visibleItems = [...items].filter(p => (category === 'All' || category === p.category) && `${p.title} ${p.body} ${p.tags}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => b.updated.localeCompare(a.updated));
  return <><div className="tool-toolbar"><div className="tool-search"><Search size={16} /><input aria-label="Search wiki" placeholder="Search titles, notes, tags…" value={query} onChange={e => setQuery(e.target.value)} /></div><select className="category-select" aria-label="Wiki category filter" value={category} onChange={e => setCategory(e.target.value)}>{['All', ...categories].map(c => <option key={c}>{c}</option>)}</select><button className="secondary" aria-label="Toggle multi-select" onClick={() => { setSelectMode(!selectMode); setSelectedIds(new Set()); setBulkConfirm(false); }}>{selectMode ? 'Cancel selection' : 'Select'}</button><button className="primary" onClick={add}><Plus size={16} />New page</button></div>{selectMode && <div className="bulk-actions-bar inline between" style={{ padding: '8px 12px', background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: '8px', marginBottom: '12px' }}><div className="inline"><strong>{selectedIds.size} selected</strong><button className="secondary" onClick={() => setSelectedIds(selectedIds.size === visibleItems.length ? new Set() : new Set(visibleItems.map(p => p.id)))}>{selectedIds.size === visibleItems.length ? 'Deselect all' : 'Select all'}</button></div>{selectedIds.size > 0 && (bulkConfirm ? <div className="inline"><span style={{ fontSize: '13px', color: '#f87171' }}>Delete {selectedIds.size} pages?</span><button className="danger" onClick={deleteSelected}>Confirm delete</button><button className="secondary" onClick={() => setBulkConfirm(false)}>Cancel</button></div> : <button className="secondary danger-text" onClick={() => setBulkConfirm(true)}><Trash2 size={14} />Delete ({selectedIds.size})</button>)}</div>}<div className="tool-layout"><aside className="record-list"><div className="record-list-title">CAMPAIGN WIKI <span>{items.length}</span></div>{visibleItems.map(p => { const thumbnail = imageFor(p, p.thumbnail); return <button className={`record-row ${p.id === selected && !selectMode ? 'selected' : ''}`} key={p.id} onClick={(e) => { if (selectMode) toggleSelect(p.id, e); else setSelected(p.id); }}>{selectMode && <input type="checkbox" aria-label={`Select ${p.title}`} checked={selectedIds.has(p.id)} onChange={(e) => toggleSelect(p.id, e)} onClick={(e) => e.stopPropagation()} style={{ marginRight: '6px', cursor: 'pointer', width: '16px', height: '16px', accentColor: 'var(--accent)' }} />}{thumbnail ? <img className="record-portrait wiki-record-thumb" src={thumbnail.data} alt="" /> : <div className="record-icon"><BookOpen size={19} /></div>}<div><strong>{p.title}</strong><small>{p.category} · {new Date(p.updated).toLocaleDateString()}</small><span className="record-meta">{p.tags || 'No tags'}</span></div></button> ;})}{!items.length && <Empty title="No wiki pages" text="Create a page to start." />}</aside>{item ? <section className="record-editor"><div className="editor-title"><span className="eyebrow">{campaign.toUpperCase()} · PRIVATE KNOWLEDGE</span><div className="tabs">{['Edit', 'Read', 'Graph'].map(v => <button key={v} className={view === v ? 'selected' : ''} onClick={() => setView(v)}>{v}</button>)}</div></div>{view === 'Graph' ? <WikiGraph items={items} onSelectPage={(id) => { setSelected(id); setView('Read'); }} activeId={selected} /> : view === 'Edit' ? <><input className="title-input" aria-label="Wiki page title" value={item.title} onChange={e => update({ title: e.target.value })} /><div className="editor-fields two"><Field label="Category"><select value={item.category} onChange={e => update({ category: e.target.value })}>{categories.map(c => <option key={c}>{c}</option>)}</select></Field><Field label="Tags"><input value={item.tags} onChange={e => update({ tags: e.target.value })} placeholder="ruins, island, secret" /></Field></div><div className="wiki-media-editor">
  <div className="between wrap" style={{ gap: '10px', paddingBottom: '10px', marginBottom: '10px', borderBottom: '1px solid var(--line)' }}>
    <div className="inline" style={{ gap: '10px' }}>
      {imageFor(item, item.thumbnail) && (
        <img
          src={imageFor(item, item.thumbnail)!.data}
          alt={imageFor(item, item.thumbnail)!.caption || `${item.title} thumbnail`}
          style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--line)' }}
        />
      )}
      <div>
        <h3>Wiki thumbnail (1:1)</h3>
        <small>Square cover image shown in the wiki list and page header.</small>
      </div>
    </div>
    <div className="inline" style={{ gap: '8px' }}>
      <label className={`secondary file-label ${imageBusy ? 'disabled' : ''}`}>
        <ImagePlus size={14} />
        {item.thumbnail ? 'Change thumbnail' : 'Set thumbnail'}
        <input
          aria-label="Upload wiki thumbnail"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={imageBusy}
          onChange={e => { uploadThumbnail(e.target.files); e.target.value = ''; }}
        />
      </label>
      {item.thumbnail && (
        <button type="button" className="icon-button danger-text" aria-label="Remove wiki thumbnail" onClick={removeThumbnail}>
          <Trash2 size={14} />
        </button>
      )}
    </div>
  </div>
  <div className="between">
    <div>
      <h3>Content images</h3>
      <small>Add up to {MAX_WIKI_IMAGES} images. Crop freely or pick an aspect ratio to insert into page content.</small>
    </div>
    <label className={`secondary file-label ${imageBusy ? 'disabled' : ''}`}>
      <ImagePlus size={14} />
      {imageBusy ? 'Optimizing…' : 'Add image to content'}
      <input
        aria-label="Upload wiki images"
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        disabled={imageBusy || (item.images?.length || 0) >= MAX_WIKI_IMAGES}
        onChange={async e => { await addImages(e.target.files); e.target.value = ''; }}
      />
    </label>
  </div>
  {(item.images || []).filter(image => image.id !== item.thumbnail).length > 0 && (
    <div className="wiki-image-grid">
      {(item.images || []).filter(image => image.id !== item.thumbnail).map(image => (
        <div className="wiki-image-card" key={image.id}>
          <img src={image.data} alt={image.caption || image.name} />
          <input
            aria-label={`${image.name} caption`}
            value={image.caption}
            onChange={e => update({ images: (item.images || []).map(candidate => candidate.id === image.id ? { ...candidate, caption: e.target.value } : candidate) })}
            placeholder="Image caption"
          />
          <div className="inline wrap">
            <button className="secondary small" onClick={() => insertImage(image)}>Insert in post</button>
            <button className="icon-button danger-text" aria-label={`Remove ${image.name}`} onClick={() => removeImage(image)}><Trash2 size={13} /></button>
          </div>
        </div>
      ))}
    </div>
  )}
</div><Field label="Page content"><textarea ref={bodyRef} className="wiki-body" value={item.body} onChange={e => update({ body: e.target.value })} placeholder="Write your world here… Link another page with [[Page title]]." /></Field><p className="field-help">Link pages with [[Page title]].</p></> : <>{imageFor(item, item.thumbnail) && <img className="wiki-hero" src={imageFor(item, item.thumbnail)!.data} alt={imageFor(item, item.thumbnail)!.caption || item.title} />}<h2 className="wiki-read-title">{item.title}</h2><div className="inline"><span className="badge subtle">{item.category}</span><small>{item.tags}</small></div><div className="wiki-reading">{renderBody({ ...item, body: item.body || 'This page is waiting for its story.' })}</div>{(item.images || []).some(image => image.id !== item.thumbnail && !item.body.includes(`[[image:${image.id}]]`)) && <div className="wiki-attachments"><h3>Attached images</h3><div className="wiki-gallery">{(item.images || []).filter(image => image.id !== item.thumbnail && !item.body.includes(`[[image:${image.id}]]`)).map(image => <figure key={image.id}><img src={image.data} alt={image.caption || image.name} />{image.caption && <figcaption>{image.caption}</figcaption>}</figure>)}</div></div>}<div className="wiki-backlinks"><h3>Linked from</h3>{items.filter(p => p.body.toLowerCase().includes(`[[${item.title.toLowerCase()}]]`)).map(p => <button key={p.id} className="secondary small wiki-backlink-btn" onClick={() => setSelected(p.id)}>{p.title}<ArrowUpRight size={13} /></button>)}</div></>}<div className="editor-actions"><span className="inline autosave-note"><Check size={12} />Autosaved</span><DeleteButton label="page" onDelete={() => { setItems(items.filter(p => p.id !== item.id)); setSelected(''); notify('Page deleted') ;}} /></div></section> : <section className="record-editor"><Empty title="No page selected" text="Select or create a page." /></section>}</div>{wikiCropQueue.length > 0 && (
  <ImageCropModal
    file={wikiCropQueue[0].file}
    aspectRatio={wikiCropQueue[0].mode === 'thumbnail' ? 1 : undefined}
    circularFrame={false}
    title={
      wikiCropQueue[0].mode === 'thumbnail'
        ? 'Crop wiki thumbnail (1:1)'
        : `Crop content image (${wikiCropQueue.length} remaining)`
    }
    onComplete={handleCropComplete}
    onCancel={() => setWikiCropQueue(prev => prev.slice(1))}
  />
)}</>;
}
