import { motion, AnimatePresence } from 'motion/react';
import React, { useState, useEffect, useRef } from 'react';
import { Compass, LayoutDashboard, Headphones, Swords, BookOpen, Users, Dices, Settings, Search, ChevronDown, ChevronUp, ArrowUpRight, Play, Pause, Volume2, VolumeX, Plus, Minus, Grip, MoreHorizontal, Check, Save, X, Music, SlidersHorizontal, RotateCcw, Download, Trash2, PanelLeftClose, PanelLeft, SkipForward, Shield, ExternalLink, Shrink, Edit2, Sun, Moon } from 'lucide-react';
import { type Character } from './models';
import { resolvePalette, type PaletteId } from './palettes';
import './style.css';
import './features.css';
import './theme.css';
import CampaignTools from './CampaignTools';
import Compendium from './Compendium';
import CombatTracker from './CombatTracker';
import SourcePicker from './SourcePicker';
import YouTubeMixer from './YouTubeMixer';
import { FreesoundModal } from './FreesoundModal';
import { ArcheronBrand } from './ArcheronBrand';
import { type FreesoundSound } from './freesound';
import { audioEngine } from './audioEngine';
import { useSaved, writeSavedValue, readSavedValue } from './storage';
import CloudSettings, { useCloudStatus } from './CloudSettings';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Textarea } from './components/ui/textarea';
import { Badge } from './components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from './components/ui/card';
import { Slider as ShadcnSlider } from './components/ui/slider';
import { bootSupabase } from './supabaseCloud';
import { saveAudio, readAudio } from './cloudFiles';
import { parseProviderSource, type Scene } from './sources';
import { findSceneIndexById, normalizeScenes, removeSceneById, updateSceneById } from './sceneLibrary';
import { uid, type Combatant, type Encounter, type WikiPage } from './models';
import { cleanBundledCampaignTemplates } from './campaigns';
const emptyScene: Scene = { id: '', name: 'Standalone mix', tag: '', art: 'coast', desc: '', layers: [0, 0, 0, 0] };
const scenes: Scene[] = [];
const campaignPrefixes = ['encounters', 'characters', 'wiki', 'homebrew', 'battle', 'battle-title', 'battle-id', 'battle-active', 'note', 'round', 'turn', 'hp'];
function campaignHasContent(name: string) {
    for (const prefix of ['encounters', 'characters', 'wiki', 'battle'])
        try {
            const value = JSON.parse(localStorage.getItem(`wf-${prefix}:${name}`) || 'null');
            if (Array.isArray(value) && value.length)
                return true;
        }
        catch { }
    try {
        if (String(JSON.parse(localStorage.getItem(`wf-note:${name}`) || 'null') || '').trim())
            return true;
    }
    catch { }
    return false;
}
function discoverCampaigns() {
    try {
        const saved = JSON.parse(localStorage.getItem('wf-campaigns') || 'null');
        if (Array.isArray(saved))
            return [...new Set(saved.filter(name => typeof name === 'string' && name.trim()).map(name => name.trim()))];
    }
    catch { }
    const names: string[] = [];
    try {
        const active = JSON.parse(localStorage.getItem('wf-campaign') || 'null');
        if (typeof active === 'string' && active.trim())
            names.push(active.trim());
    }
    catch { }
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || '', match = key.match(new RegExp(`^wf-(?:${campaignPrefixes.join('|')}):(.+)$`));
        if (match)
            names.push(match[1]);
    }
    return [...new Set(names)].filter(name => !['Sagara', 'Icewind Dale', 'Padukuhan Waluh'].includes(name) || campaignHasContent(name));
}
cleanBundledCampaignTemplates();
const startingCampaigns = discoverCampaigns();
const defaultLayerNames = ['Rainfall', 'Forest wind', 'Ocean surf', 'Hearth fire'];
export default function App() {
    const cloud = useCloudStatus();
    useEffect(() => { void bootSupabase(); }, []);
    const [campaigns, setCampaigns] = useSaved<string[]>('wf-campaigns', startingCampaigns), [campaign, setCampaign] = useSaved('wf-campaign', startingCampaigns[0] || ''), campaignKey = campaign || '__new__';
    const [campaignModalDismissed, setCampaignModalDismissed] = useSaved<boolean>('wf-campaign-modal-dismissed', false);
    const [campaignLabels, setCampaignLabels] = useSaved<Record<string, string>>('wf-campaign-labels', {});
    const campaignLabel = campaignLabels[campaign] || campaign;
    const [renameLabel, setRenameLabel] = useState(''), [renameError, setRenameError] = useState('');
    const [page, setPage] = useState('Dashboard'), [scene, setScene] = useSaved('wf-scene', 0), [layers, setLayers] = useSaved('wf-layers', [72, 36, 48, 0]), [master, setMaster] = useSaved('wf-master', 70), [music, setMusic] = useSaved('wf-music', 45), [playing, setPlaying] = useState(false), [muted, setMuted] = useState(false), [filter, setFilter] = useState('All scenes'), [query, setQuery] = useState(''), [dashboardTabs, setDashboardTabs] = useSaved<string[]>('wf-dashboard-tabs', ['Main', 'Combat', 'Notes']), [addingTab, setAddingTab] = useState(false), [newTabName, setNewTabName] = useState(''), [layout, setLayout] = useSaved('wf-layout', 'Main'), [orders, setOrders] = useSaved<Record<string, string[]>>('wf-orders', { Main: ['combat', 'journal', 'atmosphere', 'dice'], Combat: ['combat', 'journal', 'dice', 'atmosphere'], Notes: ['journal', 'combat', 'atmosphere', 'dice'] }), [wide, setWide] = useSaved<Record<string, boolean>>('wf-wide', {}), [collapsed, setCollapsed] = useSaved<Record<string, boolean>>('wf-collapsed-widgets', {}), [diceDetached, setDiceDetached] = useSaved<boolean>('wf-dice-detached', false), [dicePos, setDicePos] = useSaved<{ x: number; y: number }>('wf-dice-pos', { x: 32, y: 120 }), [note, setNote] = useSaved(`wf-note:${campaignKey}`, ''), [round, setRound] = useSaved(`wf-round:${campaignKey}`, 1), [turn, setTurn] = useSaved(`wf-turn:${campaignKey}`, 0), [hp, setHp] = useSaved(`wf-hp:${campaignKey}`, []), [dice, setDice] = useState('1d20+3'), [roll, setRoll] = useState<number | null>(null), [history, setHistory] = useSaved<string[]>('wf-rolls', []), [rollMode, setRollMode] = useState<'normal' | 'adv' | 'disadv'>('normal'), [targetDC, setTargetDC] = useState<number | null>(null), [critState, setCritState] = useState<'nat20' | 'nat1' | null>(null), [rollOverlay, setRollOverlay] = useState<{ label: string; expression: string; total: number; breakdown: string; crit: 'nat20' | 'nat1' | null } | null>(null), [modal, setModal] = useState(() => (startingCampaigns.length || readSavedValue<boolean>('wf-campaign-modal-dismissed', false)) ? '' : 'campaign'), [toast, setToast] = useState(''), [source, setSource] = useSaved('wf-source', ''), [sourceInput, setSourceInput] = useState(''), [custom, setCustom] = useSaved<Scene[]>('wf-custom', []), [sceneName, setSceneName] = useState(''), [concentration, setConcentration] = useSaved('wf-concentration', true), [campaignName, setCampaignName] = useState(''), [campaignError, setCampaignError] = useState(''), [deleteCampaignText, setDeleteCampaignText] = useState(''), [deleteCampaignError, setDeleteCampaignError] = useState('');
    const [sourceName, setSourceName] = useState(''), [keepMix, setKeepMix] = useState(true), [providerStopped, setProviderStopped] = useState(false), [playerCollapsed, setPlayerCollapsed] = useState(false);
    const [sceneCategories, setSceneCategories] = useSaved<string[]>('wf-scene-categories', []);
    const [categoriesOpen, setCategoriesOpen] = useState(false), [newCategoryName, setNewCategoryName] = useState(''), [editingCategory, setEditingCategory] = useState<string | null>(null), [editingCategoryName, setEditingCategoryName] = useState('');
    const [sceneSelectMode, setSceneSelectMode] = useState(false), [selectedSceneIds, setSelectedSceneIds] = useState<Set<string>>(new Set()), [sceneBulkConfirm, setSceneBulkConfirm] = useState(false);
    const [sceneDraft, setSceneDraft] = useState({ name: '', tag: '', desc: '', localAudioName: '' }), [editingSceneId, setEditingSceneId] = useState<string | null>(null), [sceneError, setSceneError] = useState(''), [removeSceneId, setRemoveSceneId] = useState<string | null>(null);
    const [sceneAudioMode, setSceneAudioMode] = useState<'layers' | 'provider' | 'local'>('layers');
    const [mixUndo, setMixUndo] = useState<{ sceneIndex: number; layers: number[]; layerActive: boolean[]; label: string } | null>(null);
    const modalTriggerRef = useRef<HTMLElement | null>(null);
    const modalRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        if (!modal) return;
        modalTriggerRef.current ??= document.activeElement as HTMLElement;
        const focusFirst = () => Array.from(modalRef.current?.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])') || []).filter(element => !element.hasAttribute('disabled') && element.getAttribute('tabindex') !== '-1')[0]?.focus();
        focusFirst();
        if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(focusFirst);
        return () => {
            const trigger = modalTriggerRef.current;
            modalTriggerRef.current = null;
            setTimeout(() => trigger?.focus(), 0);
        };
    }, [modal]);
    const [layerNames, setLayerNames] = useSaved<string[]>('wf-layer-names', defaultLayerNames);
    const [editingLayerIndex, setEditingLayerIndex] = useState<number | null>(null);
    const [editingLayerName, setEditingLayerName] = useState('');
    const [customLayers, setCustomLayers] = useSaved<(FreesoundSound | null)[]>('wf-custom-layers', [null, null, null, null]), [freesoundTargetSlot, setFreesoundTargetSlot] = useState<number | null>(null);
    const customLayersRef = useRef(customLayers);
    customLayersRef.current = customLayers;
    const [layerActive, setLayerActive] = useState<boolean[]>(() => layerNames.map(() => true));
    const [youtubeDeckA, setYoutubeDeckA] = useSaved('wf-youtube-deck-a', ''), [youtubeDeckB, setYoutubeDeckB] = useSaved('wf-youtube-deck-b', ''), [youtubeVolumeA, setYoutubeVolumeA] = useSaved('wf-youtube-volume-a', 75), [youtubeVolumeB, setYoutubeVolumeB] = useSaved('wf-youtube-volume-b', 75), [youtubeMaster, setYoutubeMaster] = useSaved('wf-youtube-master', 80), [youtubeCrossfade, setYoutubeCrossfade] = useSaved('wf-youtube-crossfade', 50), [youtubeMixerOpen, setYoutubeMixerOpen] = useState(false), [youtubeStopSignal, setYoutubeStopSignal] = useState(0);
    const [battle, setBattle] = useSaved<Combatant[]>(`wf-battle:${campaignKey}`, []), [battleTitle, setBattleTitle] = useSaved(`wf-battle-title:${campaignKey}`, 'No active encounter'), [battleId, setBattleId] = useSaved(`wf-battle-id:${campaignKey}`, ''), [battleActive, setBattleActive] = useSaved(`wf-battle-active:${campaignKey}`, false);
    const preCombatView = useRef<{
        layout: string;
        wide: Record<string, boolean>;
    } | null>(null);
    useEffect(() => {
        if (layerActive.length !== layerNames.length) {
            setLayerActive(layerNames.map((_, i) => layerActive[i] ?? true));
        }
        if (layers.length < layerNames.length) {
            const next = [...layers];
            while (next.length < layerNames.length) next.push(50);
            setLayers(next);
        }
        if (customLayers.length < layerNames.length) {
            const next = [...customLayers];
            while (next.length < layerNames.length) next.push(null);
            setCustomLayers(next);
            customLayersRef.current = next;
        }
    }, [layerNames.length]);
    const [mixerCollapsed, setMixerCollapsed] = useSaved<boolean>('wf-mixer-collapsed', false);
    const [localTrackName, setLocalTrackName] = useState(''), [localPlaying, setLocalPlaying] = useState(false), [localTime, setLocalTime] = useState(0), [localDuration, setLocalDuration] = useState(0);
    const formatAudioTime = (sec: number) => {
        if (!Number.isFinite(sec) || sec < 0) return '0:00';
        const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };
    useEffect(() => {
        let blobURL = '';
        let cancelled = false;
        const load = async () => {
            const saved = await readAudio().catch(() => null);
            if (cancelled || !saved)
                return;
            setLocalTrackName(saved.name || 'Local track');
            const el = document.getElementById('local-audio') as HTMLAudioElement | null;
            if (el) {
                if (blobURL)
                    URL.revokeObjectURL(blobURL);
                blobURL = URL.createObjectURL(saved.file);
                el.src = blobURL;
            }
        };
        if (page === 'Atmosphere Studio')
            void load();
        window.addEventListener('archeron-audio-changed', load);
        window.addEventListener('planarch-audio-changed', load);
        return () => {
            cancelled = true;
            window.removeEventListener('archeron-audio-changed', load);
            window.removeEventListener('planarch-audio-changed', load);
            if (blobURL)
                URL.revokeObjectURL(blobURL);
        };
    }, [page]);
    const [compendiumFocus, setCompendiumFocus] = useState(''), [characterFocus, setCharacterFocus] = useState(''), [youtubeKey, setYoutubeKey] = useState(() => {
        try {
            return sessionStorage.getItem('archeron-youtube-key') || sessionStorage.getItem('planarch-youtube-key') || sessionStorage.getItem('wayfinder-youtube-key') || '';
        }
        catch {
            return '';
        }
    });
    const [themePref, setThemePref] = useSaved<'light' | 'dark' | PaletteId>('wf-theme', 'charcoal'), [saveError, setSaveError] = useState(false);
    const palette = resolvePalette(themePref);
    const theme = palette.mode;
    useEffect(() => {
        if (typeof document !== 'undefined' && document.documentElement) {
            document.documentElement.className = `theme-${palette.id} theme-${palette.mode}`;
        }
    }, [palette.id, palette.mode]);
    const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useSaved<boolean>('wf-sidebar-collapsed', false);
    const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth <= 900);
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
    const sidebarCollapsed = isMobileViewport ? !mobileDrawerOpen : desktopSidebarCollapsed;
    const toggleSidebar = () => {
        if (isMobileViewport) {
            setMobileDrawerOpen(open => !open);
        } else {
            setDesktopSidebarCollapsed(collapsed => !collapsed);
        }
    };
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const onResize = () => {
            const narrow = window.innerWidth <= 900;
            setIsMobileViewport(prev => {
                if (narrow && !prev) setMobileDrawerOpen(false);
                return narrow;
            });
        };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    useEffect(() => {
        let lastFailed = 0;
        const failed = () => {
            const now = Date.now();
            if (now - lastFailed < 50) return;
            lastFailed = now;
            setSaveError(true);
            notify('Browser storage is full or unavailable. Export a backup before closing.');
        };
        window.addEventListener('archeron-save-error', failed);
        window.addEventListener('planarch-save-error', failed);
        return () => {
            window.removeEventListener('archeron-save-error', failed);
            window.removeEventListener('planarch-save-error', failed);
        };
    }, []);
    const startEncounter = (e: Encounter) => { const sorted = [...e.members].sort((a, b) => b.initiative - a.initiative); preCombatView.current = { layout, wide }; setBattle(sorted); setBattleTitle(e.name); setBattleId(e.id); setBattleActive(true); setRound(1); setTurn(0); setPage('Dashboard'); setLayout('Combat'); setWide(current => ({ ...current, combat: true })); notify(`${e.name} started · combat workspace activated`); };
    const updateActiveEncounter = (e: Encounter) => {
        if (!battleActive || battleId !== e.id)
            return;
        const activeId = battle[turn]?.id;
        const next = e.members.map(prepared => {
            const active = battle.find(member => member.id === prepared.id);
            return active ? { ...prepared, hp: active.hp, maxHp: Math.max(prepared.maxHp, active.hp), turnState: active.turnState } : prepared;
        });
        setBattle(next);
        setBattleTitle(e.name);
        const activeIndex = next.findIndex(member => member.id === activeId);
        setTurn(activeIndex >= 0 ? activeIndex : Math.min(turn, Math.max(0, next.length - 1)));
        notify(`${e.name} roster updated · HP and round ${round} preserved`);
    };
    const endEncounter = () => {
        const key = `wf-encounters:${campaign}`;
        const stored: Encounter[] = JSON.parse(localStorage.getItem(key) || 'null') || [];
        writeSavedValue(key, stored.map(e => e.id === battleId ? { ...e, status: 'Completed' } : e));
        const charKey = `wf-characters:${campaign}`;
        const storedChars: Character[] = JSON.parse(localStorage.getItem(charKey) || 'null') || [];
        let syncedPlayers = 0;
        if (storedChars.length > 0) {
            const playerCombatants = battle.filter(m => m.role === 'Player');
            const updatedChars = storedChars.map(ch => {
                if (ch.kind !== 'Player') return ch;
                const match = playerCombatants.find(m => m.sourceCharacterId === ch.id)
                    || playerCombatants.find(m => !m.sourceCharacterId && m.name.trim().toLowerCase() === ch.name.trim().toLowerCase());
                if (!match) return ch;
                const nextHp = typeof ch.maxHp === 'number' && ch.maxHp > 0
                    ? Math.max(0, Math.min(ch.maxHp, match.hp))
                    : Math.max(0, match.hp);
                if (nextHp !== ch.hp) syncedPlayers++;
                return { ...ch, hp: nextHp };
            });
            if (syncedPlayers > 0) writeSavedValue(charKey, updatedChars);
        }
        const defeated = battle.filter(m => m.role === 'Monster' && m.hp === 0).map(m => m.name);
        const log = `${battleTitle} ended after ${round} rounds.\nDefeated monsters: ${defeated.join(', ') || 'None recorded'}.`;
        setNote(note + '\n\n' + log);
        const wikiKey = `wf-wiki:${campaign}`, pages: WikiPage[] = JSON.parse(localStorage.getItem(wikiKey) || 'null') || [];
        writeSavedValue(wikiKey, [...pages, { id: uid(), title: battleTitle + ' · Encounter log', category: 'Session log', body: log, tags: 'combat', updated: new Date().toISOString() }]);
        setBattleActive(false);
        setBattle([]);
        setBattleTitle('No active encounter');
        setBattleId('');
        setRound(1);
        setTurn(0);
        notify(syncedPlayers > 0
            ? `Encounter ended; synced HP for ${syncedPlayers} player${syncedPlayers === 1 ? '' : 's'}`
            : 'Encounter ended; session journal and wiki log updated');
    };
    const advanceTurn = () => {
        if (!battle.some(member => member.hp > 0))
            return;
        let next = turn, wrapped = false;
        for (let i = 0; i < battle.length; i++) {
            next = (next + 1) % battle.length;
            if (next === 0)
                wrapped = true;
            if (battle[next]?.hp > 0)
                break;
        }
        setTurn(next);
        if (wrapped)
            setRound(r => r + 1);
        setBattle(members => members.map((member, index) => index === next ? { ...member, turnState: undefined } : member));
    };
    useEffect(() => {
        if (source && !custom.some(s => s.source?.url === source)) {
            try {
                const provider = parseProviderSource(source);
                if (!custom.some(s => s.source?.identity === provider.identity))
                    setCustom(c => [...c, { name: `${provider.provider} soundtrack`, tag: '', art: 'coast', desc: 'Saved source from your previous workspace.', layers: [0, 0, 0, 0], source: provider }]);
            }
            catch { }
        }
    }, []);
    const [characterVersion, setCharacterVersion] = useState(0);
    useEffect(() => {
        if (!rollOverlay) return;
        const timer = setTimeout(() => setRollOverlay(null), 4500);
        return () => clearTimeout(timer);
    }, [rollOverlay]);
    const partyCharacters: Character[] = (() => {
        try {
            const raw = localStorage.getItem(`wf-characters:${campaignKey}`);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    })();
    const normalizedCustom = normalizeScenes(custom, 'custom');
    const allScenes = normalizedCustom;
    const active = allScenes[scene] || allScenes[0] || emptyScene;
    const youtubeSources = normalizedCustom.filter(item => item.source?.provider === 'YouTube');
    const visibleScenes = allScenes.filter(s => filter === 'All scenes' || (s.tag || '').toLowerCase() === filter.toLowerCase());
    useEffect(() => {
        if (normalizedCustom.some((item, index) => item !== custom[index])) setCustom(normalizedCustom);
        if (allScenes.length === 0) {
            if (scene !== 0) setScene(0);
            return;
        }
        const activeIndex = findSceneIndexById(allScenes, active.id);
        if (activeIndex !== scene) {
            setScene(activeIndex);
            setLayers(active.layers);
        }
    }, [custom, scene]);
    const selectScene = (id?: string, collection = allScenes) => {
        if (!collection.length) {
            setScene(0);
            return;
        }
        const index = findSceneIndexById(collection, id);
        setScene(Math.max(0, index));
        setLayers((collection[index] || emptyScene).layers);
    };
    const addSceneCategory = () => {
        const name = newCategoryName.trim();
        if (!name) return;
        if (name.toLowerCase() === 'all scenes' || sceneCategories.some(cat => cat.toLowerCase() === name.toLowerCase())) {
            notify('Category already exists');
            return;
        }
        setSceneCategories([...sceneCategories, name]);
        setNewCategoryName('');
    };
    const renameSceneCategory = (oldName: string) => {
        const nextName = editingCategoryName.trim();
        if (!nextName) return;
        if (nextName.toLowerCase() === 'all scenes' || sceneCategories.some(cat => cat !== oldName && cat.toLowerCase() === nextName.toLowerCase())) {
            notify('Category already exists');
            return;
        }
        setSceneCategories(sceneCategories.map(cat => cat === oldName ? nextName : cat));
        setCustom(custom.map(s => (s.tag || '').toLowerCase() === oldName.toLowerCase() ? { ...s, tag: nextName } : s));
        if (filter.toLowerCase() === oldName.toLowerCase()) setFilter(nextName);
        setEditingCategory(null);
        setEditingCategoryName('');
    };
    const removeSceneCategory = (oldName: string) => {
        setSceneCategories(sceneCategories.filter(cat => cat !== oldName));
        setCustom(custom.map(s => (s.tag || '').toLowerCase() === oldName.toLowerCase() ? { ...s, tag: '' } : s));
        if (filter.toLowerCase() === oldName.toLowerCase()) setFilter('All scenes');
        if (editingCategory === oldName) {
            setEditingCategory(null);
            setEditingCategoryName('');
        }
    };
    const isMixDirty = Boolean(
        allScenes.length > 0 &&
        active.id &&
        layerNames.some((_, idx) => {
            const savedVol = active.layers[idx] ?? 50;
            const curVol = layers[idx] ?? 50;
            const savedOn = active.layerActive?.[idx] ?? true;
            const curOn = layerActive[idx] ?? true;
            return savedVol !== curVol || savedOn !== curOn;
        })
    );
    const updateActiveSceneMix = () => {
        if (!allScenes.length || !active.id) return;
        const next = updateSceneById(normalizedCustom, active.id, current => ({
            ...current,
            layers: [...layers],
            layerActive: layerNames.map((_, idx) => layerActive[idx] ?? true),
        }));
        setCustom(next);
        setMixUndo(null);
        notify(`Updated ${active.name}`);
    };
    const openSceneForm = (target?: Scene) => {
        modalTriggerRef.current = document.activeElement as HTMLElement | null;
        setEditingSceneId(target?.id || null);
        setSceneDraft({ name: target?.name || '', tag: target?.tag || '', desc: target?.desc || '', localAudioName: target?.localAudioName || '' });
        setSceneAudioMode(target?.source ? 'provider' : target?.localAudioName ? 'local' : 'layers');
        setSceneError('');
        setModal('scene');
    };
    const saveScene = () => {
        const name = sceneDraft.name.trim();
        if (!name) return setSceneError('Give the scene a name.');
        if (allScenes.some(item => item.id !== editingSceneId && item.name.toLowerCase() === name.toLowerCase())) return setSceneError('Use a unique scene name.');
        const current = allScenes.find(item => item.id === editingSceneId);
        const draft: Scene = {
            ...(current || emptyScene),
            id: current ? current.id : uid(),
            name,
            tag: sceneDraft.tag,
            desc: sceneDraft.desc.trim(),
            layers: current?.layers && current.id !== active.id ? [...current.layers] : [...layers],
            layerActive: layerNames.map((_, idx) => layerActive[idx] ?? true),
            ...(sceneAudioMode === 'local' && sceneDraft.localAudioName ? { localAudioName: sceneDraft.localAudioName } : {}),
        };
        if (sceneAudioMode !== 'provider') {
            delete draft.source;
            delete draft.spotifyOriginal;
        }
        if (sceneAudioMode !== 'local') {
            delete draft.localAudioName;
        }
        const next = current ? updateSceneById(normalizedCustom, current.id!, () => draft) : [...normalizedCustom, draft];
        setCustom(next);
        selectScene(draft.id, next);
        setMixUndo(null);
        setModal('');
        notify(current ? `${name} updated` : 'Custom scene saved');
    };
    const confirmRemoveScene = (target: Scene) => {
        const nextCustom = removeSceneById(normalizedCustom, target.id!);
        setCustom(nextCustom);
        selectScene(active.id === target.id ? nextCustom[0]?.id : active.id, nextCustom);
        setRemoveSceneId(null);
        notify(`${target.name} removed`);
    };
    const deleteSelectedScenes = () => {
        if (!selectedSceneIds.size) return;
        const count = selectedSceneIds.size;
        const nextCustom = normalizeScenes(custom.filter(s => !selectedSceneIds.has(s.id!)), 'custom');
        setCustom(nextCustom);
        setSelectedSceneIds(new Set());
        setSceneSelectMode(false);
        setSceneBulkConfirm(false);
        selectScene(active.id && !selectedSceneIds.has(active.id) ? active.id : nextCustom[0]?.id, nextCustom);
        notify(`${count} scene${count === 1 ? '' : 's'} removed`);
    };
    const toggleSceneSelect = (id: string, e: React.MouseEvent | React.ChangeEvent) => {
        e.stopPropagation();
        const next = new Set(selectedSceneIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedSceneIds(next);
    };
    const notify = (s: string) => { setToast(s); setTimeout(() => setToast(''), 3000); };
    const dismissModal = () => {
        if (!campaigns.length && modal === 'campaign') {
            setCampaignModalDismissed(true);
        }
        setModal('');
    };
    const renameCampaign = () => {
        if (!campaign) return;
        const name = renameLabel.trim().replace(/\s+/g, ' ');
        if (!name) {
            setRenameError('Give the campaign a name.');
            return;
        }
        if (name.length > 80) {
            setRenameError('Use 80 characters or fewer.');
            return;
        }
        const nameLower = name.toLowerCase();
        const collides = campaigns.some(c => c !== campaign && (c.toLowerCase() === nameLower || (campaignLabels[c] || c).toLowerCase() === nameLower))
            || Object.entries(campaignLabels).some(([k, v]) => k !== campaign && (k.toLowerCase() === nameLower || v.toLowerCase() === nameLower));
        if (collides) {
            setRenameError('That campaign already exists. Choose a different name.');
            return;
        }
        const nextLabels = { ...campaignLabels, [campaign]: name };
        setCampaignLabels(nextLabels);
        setRenameLabel('');
        setRenameError('');
        setModal('');
        notify(`Campaign renamed to “${name}”`);
    };
    const createCampaign = () => {
        const name = campaignName.trim().replace(/\s+/g, ' ');
        if (!name) {
            setCampaignError('Give the campaign a name.');
            return;
        }
        if (name.length > 80) {
            setCampaignError('Use 80 characters or fewer.');
            return;
        }
        const nameLower = name.toLowerCase();
        if (campaigns.some(item => item.toLowerCase() === nameLower || (campaignLabels[item] || item).toLowerCase() === nameLower)
            || Object.entries(campaignLabels).some(([k, v]) => k.toLowerCase() === nameLower || v.toLowerCase() === nameLower)) {
            setCampaignError('That campaign already exists. Choose it from the list.');
            return;
        }
        for (const prefix of campaignPrefixes)
            localStorage.removeItem(`wf-${prefix}:__new__`);
        setCampaigns([...campaigns, name]);
        setCampaign(name);
        setCampaignName('');
        setCampaignError('');
        setModal('');
        setPage('Dashboard');
        notify(`${name} is now active`);
    };
    const deleteCampaign = () => {
        const currentLabel = campaignLabels[campaign] || campaign;
        if (!campaign || (deleteCampaignText.trim() !== currentLabel && deleteCampaignText.trim() !== campaign)) {
            setDeleteCampaignError(`Type “${currentLabel}” exactly to confirm.`);
            return;
        }
        const empty: Record<string, unknown> = { encounters: [], characters: [], wiki: [], homebrew: [], battle: [], 'battle-title': 'No active encounter', 'battle-id': '', 'battle-active': false, note: '', round: 1, turn: 0, hp: [] };
        for (const prefix of campaignPrefixes)
            writeSavedValue(`wf-${prefix}:${campaign}`, empty[prefix]);
        const nextLabels = { ...campaignLabels };
        delete nextLabels[campaign];
        setCampaignLabels(nextLabels);
        const remaining = campaigns.filter(name => name !== campaign), deleted = campaign, deletedLabel = currentLabel, next = remaining[0] || '', nextLabel = nextLabels[next] || next;
        setCampaigns(remaining);
        setCampaign(next);
        setDeleteCampaignText('');
        setDeleteCampaignError('');
        setPage('Dashboard');
        if (next) {
            setModal('');
            notify(`${deletedLabel} deleted · ${nextLabel} is now active`);
        }
        else {
            setCampaignName('');
            setModal('campaign');
            notify(`${deletedLabel} deleted`);
        }
    };
    useEffect(() => {
        const fn = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'k' && campaigns.length) {
                e.preventDefault();
                if (battleActive) {
                    window.dispatchEvent(new CustomEvent('archeron-command-open'));
                    window.dispatchEvent(new CustomEvent('planarch-command-open'));
                }
                else
                    setModal('search');
            }
            if (e.key === 'Escape')
                dismissModal();
        };
        window.addEventListener('keydown', fn);
        return () => window.removeEventListener('keydown', fn);
    }, [campaigns.length, battleActive, modal]);
    useEffect(() => {
        if (!battleActive && preCombatView.current) {
            setLayout(preCombatView.current.layout);
            setWide(preCombatView.current.wide);
            preCombatView.current = null;
        }
    }, [battleActive]);
    useEffect(() => {
        audioEngine.updateGains(layers, master, playing, muted, layerActive);
    }, [playing, muted, layers, master, layerActive]);
    useEffect(() => {
        let lastToggle = 0;
        const toggle = () => {
            const now = Date.now();
            if (now - lastToggle < 50) return;
            lastToggle = now;
            void toggleAudio();
        };
        let lastMute = 0;
        const mute = () => {
            const now = Date.now();
            if (now - lastMute < 50) return;
            lastMute = now;
            setMuted(value => !value);
        };
        const openYouTubeMixer = () => setYoutubeMixerOpen(true);
        const closeYouTubeMixer = () => setYoutubeMixerOpen(false);
        let lastRoll = 0;
        let lastRollDetail = '';
        const onCustomRoll = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (detail && detail.expression) {
                const key = `${detail.expression}|${detail.label || ''}`;
                const now = Date.now();
                if (now - lastRoll < 50 && lastRollDetail === key) return;
                lastRoll = now;
                lastRollDetail = key;
                rollDice(detail.expression, detail.label || detail.expression);
            }
        };
        window.addEventListener('archeron-audio-toggle', toggle);
        window.addEventListener('planarch-audio-toggle', toggle);
        window.addEventListener('archeron-audio-mute', mute);
        window.addEventListener('planarch-audio-mute', mute);
        window.addEventListener('archeron-youtube-mixer-open', openYouTubeMixer);
        window.addEventListener('planarch-youtube-mixer-open', openYouTubeMixer);
        window.addEventListener('archeron-youtube-mixer-close', closeYouTubeMixer);
        window.addEventListener('planarch-youtube-mixer-close', closeYouTubeMixer);
        window.addEventListener('archeron-dice-roll', onCustomRoll);
        window.addEventListener('planarch-dice-roll', onCustomRoll);
        return () => {
            window.removeEventListener('archeron-audio-toggle', toggle);
            window.removeEventListener('planarch-audio-toggle', toggle);
            window.removeEventListener('archeron-audio-mute', mute);
            window.removeEventListener('planarch-audio-mute', mute);
            window.removeEventListener('archeron-youtube-mixer-open', openYouTubeMixer);
            window.removeEventListener('planarch-youtube-mixer-open', openYouTubeMixer);
            window.removeEventListener('archeron-youtube-mixer-close', closeYouTubeMixer);
            window.removeEventListener('planarch-youtube-mixer-close', closeYouTubeMixer);
            window.removeEventListener('archeron-dice-roll', onCustomRoll);
            window.removeEventListener('planarch-dice-roll', onCustomRoll);
        };
    }, []);

    async function ensureAudio() {
        await audioEngine.ensureAudio(layerNames.length, customLayersRef.current);
    }

    async function toggleAudio() {
        await ensureAudio();
        if (!playing) {
            if (layerActive.every(a => !a)) {
                setLayerActive(layerNames.map(() => true));
            }
            setPlaying(true);
        } else {
            setPlaying(false);
        }
    }

    async function toggleLayerPlay(i: number, solo = false) {
        await ensureAudio();
        if (solo) {
            const next = layerNames.map((_, idx) => idx === i);
            setLayerActive(next);
            if ((layers[i] ?? 0) === 0) {
                setLayers(layers.map((v, j) => j === i ? (active.layers[i] || 50) : (layers[j] ?? 50)));
            }
            setPlaying(true);
            notify(`Soloing ${layerNames[i]}`);
            return;
        }

        const isCurrentlyPlaying = playing && (layerActive[i] ?? true);
        if (isCurrentlyPlaying) {
            const next = layerNames.map((_, idx) => layerActive[idx] ?? true);
            next[i] = false;
            setLayerActive(next);
            if (next.every(a => !a)) {
                setPlaying(false);
            }
        } else {
            if (!playing) {
                const next = layerNames.map((_, idx) => idx === i);
                setLayerActive(next);
            } else {
                const next = layerNames.map((_, idx) => layerActive[idx] ?? true);
                next[i] = true;
                setLayerActive(next);
            }
            if ((layers[i] ?? 0) === 0) {
                setLayers(layers.map((v, j) => j === i ? (active.layers[i] || 50) : (layers[j] ?? 50)));
            }
            setPlaying(true);
        }
    }

    const addLayer = async (name?: string) => {
        const newName = (name || `Layer ${layerNames.length + 1}`).trim();
        const nextNames = [...layerNames, newName];
        const nextLayers = [...layers, 50];
        const nextActive = [...layerActive, true];
        const nextCustom = [...customLayers, null];

        setLayerNames(nextNames);
        setLayers(nextLayers);
        setLayerActive(nextActive);
        setCustomLayers(nextCustom);
        customLayersRef.current = nextCustom;

        if (audioEngine.getContext()) {
            const isAudible = playing && !muted;
            await audioEngine.addLayer(50, master, isAudible);
        }
        notify(`Added layer "${newName}"`);
    };

    const commitRename = (i: number) => {
        const trimmed = editingLayerName.trim();
        if (trimmed && trimmed !== layerNames[i]) {
            const next = [...layerNames];
            next[i] = trimmed;
            setLayerNames(next);
            notify(`Renamed layer to "${trimmed}"`);
        }
        setEditingLayerIndex(null);
    };

    const deleteLayer = (i: number) => {
        if (layerNames.length <= 1) {
            notify('Mixer must keep at least one layer');
            return;
        }
        const removedName = layerNames[i];
        audioEngine.removeLayer(i);

        const nextNames = layerNames.filter((_, idx) => idx !== i);
        const nextLayers = layers.filter((_, idx) => idx !== i);
        const nextActive = layerActive.filter((_, idx) => idx !== i);
        const nextCustom = customLayers.filter((_, idx) => idx !== i);

        setLayerNames(nextNames);
        setLayers(nextLayers);
        setLayerActive(nextActive);
        setCustomLayers(nextCustom);
        customLayersRef.current = nextCustom;
        if (editingLayerIndex === i) {
            setEditingLayerIndex(null);
        } else if (editingLayerIndex !== null && editingLayerIndex > i) {
            setEditingLayerIndex(editingLayerIndex - 1);
        }
        notify(`Deleted layer "${removedName}"`);
    };

    const loadYouTubeDeck = (identity: string, deck: 'A' | 'B') => {
        if (deck === 'A')
            setYoutubeDeckA(identity);
        else
            setYoutubeDeckB(identity);
        setYoutubeMixerOpen(true);
        notify(`Loaded into YouTube deck ${deck}`);
    };
    const activate = (i: number) => {
        const selected = allScenes[i];
        if (!selected) return;
        if (isMixDirty && scene !== i && allScenes[scene]) {
            setMixUndo({
                sceneIndex: scene,
                layers: [...layers],
                layerActive: [...layerActive],
                label: allScenes[scene].name,
            });
        } else if (scene !== i) {
            setMixUndo(null);
        }
        setScene(i);
        setLayers(layerNames.map((_, idx) => selected.layers[idx] ?? 50));
        setLayerActive(layerNames.map((_, idx) => selected.layerActive?.[idx] ?? true));
        if (selected.source?.provider === 'YouTube') {
            if (!youtubeDeckA)
                loadYouTubeDeck(selected.source.identity, 'A');
            else if (youtubeDeckA !== selected.source.identity && !youtubeDeckB)
                loadYouTubeDeck(selected.source.identity, 'B');
            else
                setYoutubeMixerOpen(true);
        }
        else {
            setProviderStopped(false);
            setPlayerCollapsed(false);
        }
        notify(`${selected.name} loaded`);
    };
    const undoMixSwitch = () => {
        if (!mixUndo) return;
        setScene(mixUndo.sceneIndex);
        setLayers(mixUndo.layers);
        setLayerActive(mixUndo.layerActive);
        setMixUndo(null);
        notify(`Restored ${mixUndo.label}`);
    };
    const rollDice = (overrideDice?: string, rollLabel?: string) => {
        const expression = (overrideDice || dice).trim();
        const clean = expression.replace(/\s+/g, '');
        const tokens = clean.match(/([+-]?[^+-]+)/g);
        if (!tokens || !tokens.length) {
            notify('Use dice notation, such as 1d20+5d6 or 2d6+3');
            return;
        }

        let total = 0;
        const breakdowns: string[] = [];
        let singleD20Roll: number | null = null;
        let isSingleD20 = false;

        const diceTokens = tokens.filter(t => t.toLowerCase().includes('d'));
        if (tokens.length === 1 && diceTokens.length === 1) {
            const m = diceTokens[0].match(/^[+]?(\d*)d(20)$/i);
            if (m && (m[1] === '' || m[1] === '1'))
                isSingleD20 = true;
        }

        for (const token of tokens) {
            const sign = token.startsWith('-') ? -1 : 1;
            const body = token.replace(/^[+-]/, '');
            const diceMatch = body.match(/^(\d*)d(4|6|8|10|12|20|100)$/i);

            if (diceMatch) {
                const count = Number(diceMatch[1]) || 1;
                const sides = Number(diceMatch[2]);
                if (count < 1 || count > 50) {
                    notify('Max 50 dice per pool');
                    return;
                }

                if (isSingleD20 && sides === 20 && count === 1 && rollMode !== 'normal') {
                    const r1 = 1 + Math.floor(Math.random() * 20);
                    const r2 = 1 + Math.floor(Math.random() * 20);
                    const chosen = rollMode === 'adv' ? Math.max(r1, r2) : Math.min(r1, r2);
                    singleD20Roll = chosen;
                    total += sign * chosen;
                    breakdowns.push(`${sign < 0 ? '-' : (breakdowns.length ? '+' : '')}${body}(${rollMode === 'adv' ? 'ADV' : 'DIS'} [${r1}, ${r2}] = ${chosen})`);
                } else {
                    const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
                    const sum = rolls.reduce((a, b) => a + b, 0);
                    if (sides === 20 && count === 1 && !singleD20Roll)
                        singleD20Roll = rolls[0];
                    total += sign * sum;
                    const rollStr = rolls.length > 1 ? `[${rolls.join('+')}]` : `${rolls[0]}`;
                    breakdowns.push(`${sign < 0 ? '-' : (breakdowns.length ? '+' : '')}${count > 1 ? `${count}d${sides}` : `d${sides}`}(${rollStr})`);
                }
            } else if (/^\d+$/.test(body)) {
                const val = Number(body);
                total += sign * val;
                breakdowns.push(`${sign < 0 ? '-' : (breakdowns.length ? '+' : '')}${val}`);
            } else {
                notify('Invalid dice expression. Example: 1d20+5d6 or 2d6+3');
                return;
            }
        }

        setRoll(total);
        const crit = singleD20Roll !== null ? (singleD20Roll === 20 ? 'nat20' : singleD20Roll === 1 ? 'nat1' : null) : null;
        setCritState(crit);

        const entry = `${expression}: ${breakdowns.join(' ')} = ${total}`;
        setHistory(h => [entry, ...h].slice(0, 8));

        if (rollLabel) {
            setRollOverlay({
                label: rollLabel,
                expression,
                total,
                breakdown: breakdowns.join(' '),
                crit,
            });
        }
    };
    const handleDieClick = (die: number, isShift: boolean) => {
        const clean = dice.trim();
        const tokens = clean.replace(/\s+/g, '').match(/([+-]?[^+-]+)/g) || [];

        const formatTokens = (toks: string[]) => {
            return toks.map((t, i) => {
                const sign = t.startsWith('+') ? '+' : (t.startsWith('-') ? '-' : '');
                const body = t.replace(/^[+-]/, '');
                if (i === 0) return (sign === '-' ? '-' : '') + body;
                return ` ${sign === '-' ? '-' : '+'} ${body}`;
            }).join('').trim();
        };

        if (isShift) {
            if (!tokens.length) {
                setDice(`1d${die}`);
                return;
            }
            let found = false;
            const newTokens = tokens.map(t => {
                const sign = t.startsWith('-') ? '-' : (t.startsWith('+') ? '+' : '');
                const body = t.replace(/^[+-]/, '');
                const m = body.match(/^(\d*)d(\d+)$/i);
                if (m && Number(m[2]) === die && sign !== '-') {
                    found = true;
                    const count = (Number(m[1]) || 1) + 1;
                    return (sign ? sign : '') + count + 'd' + die;
                }
                return t;
            });

            if (!found) {
                const last = newTokens[newTokens.length - 1];
                if (/^[+-]?\d+$/.test(last) && !last.toLowerCase().includes('d')) {
                    newTokens.splice(newTokens.length - 1, 0, `+1d${die}`);
                } else {
                    newTokens.push(`+1d${die}`);
                }
            }
            setDice(formatTokens(newTokens));
        } else {
            const hasDie = tokens.some(t => {
                const body = t.replace(/^[+-]/, '');
                const m = body.match(/^(\d*)d(\d+)$/i);
                return m && Number(m[2]) === die;
            });

            if (hasDie) {
                const remaining = tokens.filter(t => {
                    const body = t.replace(/^[+-]/, '');
                    const m = body.match(/^(\d*)d(\d+)$/i);
                    return !(m && Number(m[2]) === die);
                });
                const hasRemainingDice = remaining.some(t => t.toLowerCase().includes('d'));
                if (!hasRemainingDice) {
                    setDice('');
                } else {
                    setDice(formatTokens(remaining));
                }
            } else {
                setDice(`1d${die}`);
            }
        }
    };
    const applyModifier = (delta: number) => {
        const trimmed = dice.trim();
        const m = trimmed.match(/^([\s\S]*?)([+-]\d+)?$/);
        const base = m && m[1] ? m[1].trim() : '1d20';
        const currentMod = m && m[2] ? Number(m[2]) : 0;
        const nextMod = currentMod + delta;
        const modStr = nextMod > 0 ? `+${nextMod}` : nextMod < 0 ? `${nextMod}` : '';
        setDice(`${base}${modStr}`);
    };
    const dragDiceRef = useRef<{ startX: number; startY: number; initX: number; initY: number } | null>(null);
    const onDicePointerDown = (e: React.PointerEvent) => {
        if ((e.target as HTMLElement).closest('button, input, select, textarea, a')) return;
        dragDiceRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            initX: dicePos.x,
            initY: dicePos.y
        };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };
    const onDicePointerMove = (e: React.PointerEvent) => {
        if (!dragDiceRef.current) return;
        const dx = e.clientX - dragDiceRef.current.startX;
        const dy = e.clientY - dragDiceRef.current.startY;
        const maxX = typeof window !== 'undefined' ? Math.max(0, window.innerWidth - 320) : 1200;
        const maxY = typeof window !== 'undefined' ? Math.max(0, window.innerHeight - 60) : 800;
        setDicePos({
            x: Math.max(8, Math.min(maxX, dragDiceRef.current.initX + dx)),
            y: Math.max(8, Math.min(maxY, dragDiceRef.current.initY + dy))
        });
    };
    const onDicePointerUp = (e: React.PointerEvent) => {
        if (dragDiceRef.current) {
            dragDiceRef.current = null;
            try {
                (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
            } catch {}
        }
    };
    const renderDiceContent = (isFloating = false) => <>
        <div className="dice-types">{[4, 6, 8, 10, 12, 20, 100].map(die => <button className={dice.toLowerCase().includes(`d${die}`) ? 'selected' : ''} key={die} onClick={e => handleDieClick(die, e.shiftKey)} title={`Click to select/deselect · Shift+Click to add/increment d${die}`}><Dices size={isFloating ? 15 : 20}/><span>d{die}</span></button>)}</div>
        <div className="dice-bar">
            <div className="dice-mode-toggle">{([['normal', isFloating ? 'Norm' : 'Normal'], ['adv', 'Adv'], ['disadv', isFloating ? 'Dis' : 'Disadv']] as const).map(([m, label]) => <button key={m} className={rollMode === m ? 'active' : ''} onClick={() => setRollMode(m)}>{label}</button>)}</div>
            {!isFloating && <div className="dice-dc-pills"><span className="dc-tag">TARGET DC</span>{([null, 10, 15, 20] as const).map(dc => <button key={String(dc)} className={targetDC === dc ? 'active' : ''} onClick={() => setTargetDC(dc)}>{dc === null ? 'Off' : dc}</button>)}</div>}
            {isFloating && <div className="dice-inline-entry">
                <input aria-label="Dice expression" value={dice} placeholder="e.g. 1d20+5" onChange={event => setDice(event.target.value)} onKeyDown={event => event.key === 'Enter' && rollDice()}/>
                {dice && <button type="button" className="dice-clear-btn" onClick={() => setDice('')} title="Clear all dice">×</button>}
                <button className="primary roll-action-btn" onClick={() => rollDice()}>Roll</button>
            </div>}
        </div>
        {!isFloating && <div className="dice-entry">
            <div className="dice-input-row">
                <input aria-label="Dice expression" value={dice} placeholder="Choose dice or type (e.g. 1d20+5d6)" onChange={event => setDice(event.target.value)} onKeyDown={event => event.key === 'Enter' && rollDice()}/>
                <button type="button" className="dice-clear-btn" onClick={() => setDice('')} title="Clear all dice">Clear</button>
                <button className="primary roll-action-btn" onClick={() => rollDice()}>Roll dice</button>
            </div>
            <div className="dice-mods-row">
                <span className="mod-label">MOD</span>
                <div className="quick-mods">{[1, 2, 3, 5].map(v => <button key={v} type="button" className="mod-btn" onClick={() => applyModifier(v)}>+{v}</button>)}<button type="button" className="mod-btn" onClick={() => applyModifier(-1)}>-1</button></div>
            </div>
        </div>}
        {isFloating && <div className="floating-mods-bar">
            <span className="mod-label">MOD</span>
            <div className="quick-mods">{[1, 2, 3, 5].map(v => <button key={v} type="button" className="mod-btn" onClick={() => applyModifier(v)}>+{v}</button>)}<button type="button" className="mod-btn" onClick={() => applyModifier(-1)}>-1</button></div>
            {!dice && <span className="floating-hint">Click dice or type</span>}
        </div>}
        <motion.div key={String(roll) + ':' + (history[0] || '')} initial={{ scale: 0.92, opacity: 0.8 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 20, stiffness: 400 }} className={`roll-result ${critState ? critState : ''} ${!isFloating && targetDC !== null && roll !== null ? (roll >= targetDC ? 'roll-pass' : 'roll-fail') : ''}`}><strong>{roll ?? '-'}</strong><div className="roll-details"><div className="roll-tags"><span>{roll === null ? 'Your next roll awaits' : 'Latest result'}</span>{critState === 'nat20' && <span className="crit-badge crit-nat20">NAT 20 · CRITICAL!</span>}{critState === 'nat1' && <span className="crit-badge crit-nat1">NAT 1 · FUMBLE!</span>}{!isFloating && targetDC !== null && roll !== null && <span className={`dc-badge ${roll >= targetDC ? 'dc-pass' : 'dc-fail'}`}>{roll >= targetDC ? `PASS (DC ${targetDC})` : `FAIL (DC ${targetDC})`}</span>}</div><small>{history[0] || 'Try 2d6+3, or choose a die above.'}</small></div></motion.div>
        <div className="roll-history">{history.slice(1, isFloating ? 3 : 4).map((entry, index) => <small key={index}>{entry}</small>)}</div>
    </>;
    const exportData = () => { const data = Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('wf-')).map(k => [k, JSON.parse(localStorage.getItem(k)!)])); const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'archeron-backup.json'; a.click(); URL.revokeObjectURL(url); notify('Backup exported'); };
    function mixer(compact = false) {
        return <div className={compact ? 'mini-mixer' : 'layer-list'}>
            {layerNames.map((n, i) => {
                const customSound = customLayers[i];
                const displayName = customSound ? customSound.name : n;
                const isLayerPlaying = playing && !muted && (layerActive[i] ?? true);
                const isEditing = editingLayerIndex === i;

                return <div className={`layer ${isLayerPlaying ? 'layer-active' : ''}`} key={i}>
                    <button
                        className={`layer-icon layer-play-btn ${isLayerPlaying ? 'playing' : ''}`}
                        aria-label={isLayerPlaying ? `Pause ${displayName}` : `Play ${displayName}`}
                        title={isLayerPlaying ? `Pause ${displayName}` : `Play ${displayName} individually (Shift+click to solo)`}
                        onClick={e => { void toggleLayerPlay(i, e.shiftKey); }}
                    >
                        {isLayerPlaying ? <Pause size={15}/> : <span className="layer-track-num">{String(i + 1).padStart(2, '0')}</span>}
                    </button>
                    <div className="layer-content">
                        <div className="between">
                            {isEditing ? (
                                <input
                                    autoFocus
                                    className="layer-rename-input"
                                    aria-label={`Edit name for layer ${i + 1}`}
                                    value={editingLayerName}
                                    onChange={e => setEditingLayerName(e.target.value)}
                                    onKeyDown={e => {
                                        if (e.key === 'Enter') commitRename(i);
                                        if (e.key === 'Escape') setEditingLayerIndex(null);
                                    }}
                                    onBlur={() => commitRename(i)}
                                />
                            ) : (
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '140px' }} title={displayName}>{displayName}</span>
                            )}
                            <small>{layers[i] ?? 50}%</small>
                        </div>
                        <input
                            aria-label={`${displayName} volume`}
                            type="range"
                            value={layers[i] ?? 50}
                            onChange={e => {
                                const val = +e.target.value;
                                setLayers(layers.map((v, j) => j === i ? val : (layers[j] ?? 50)));
                                if (val > 0 && !(layerActive[i] ?? true) && playing) {
                                    setLayerActive(la => la.map((a, j) => j === i ? true : a));
                                }
                            }}
                        />
                    </div>
                    <div className="inline" style={{ gap: '2px' }}>
                        <button
                            className={`icon-button ${isLayerPlaying ? 'primary-icon' : ''}`}
                            aria-label={isLayerPlaying ? `Pause ${displayName}` : `Play ${displayName}`}
                            title={isLayerPlaying ? `Pause ${displayName}` : `Play ${displayName} individually (Shift+click to solo)`}
                            onClick={e => { void toggleLayerPlay(i, e.shiftKey); }}
                        >
                            {isLayerPlaying ? <Pause size={15}/> : <Play size={15}/>}
                        </button>
                        <button
                            className="icon-button"
                            aria-label={`Mute ${displayName}`}
                            title={(layers[i] ?? 50) ? `Mute ${displayName}` : `Unmute ${displayName}`}
                            onClick={() => setLayers(layers.map((v, j) => j === i ? (v ? 0 : (active.layers[i] || 50)) : (layers[j] ?? 50)))}
                        >
                            {(layers[i] ?? 50) ? <Volume2 size={16}/> : <VolumeX size={16}/>}
                        </button>
                        {!compact && (
                            <button
                                className="icon-button"
                                aria-label={`Rename ${displayName}`}
                                title={`Rename ${displayName}`}
                                onClick={() => {
                                    setEditingLayerIndex(i);
                                    setEditingLayerName(layerNames[i]);
                                }}
                            >
                                <Edit2 size={13}/>
                            </button>
                        )}
                        <button className="icon-button" aria-label={`Change sound for ${displayName}`} title="Pick Freesound audio" onClick={() => setFreesoundTargetSlot(i)}>
                            <Music size={14}/>
                        </button>
                        {customSound && <button className="icon-button danger-text" aria-label={`Reset ${displayName} to default`} title="Reset to procedural" onClick={async () => {
                            const next = [...customLayers];
                            next[i] = null;
                            customLayersRef.current = next;
                            setCustomLayers(next);
                            if (audioEngine.getContext()) {
                                await audioEngine.setupLayerSource(i, null);
                            }
                            notify(`Layer ${i + 1} reset to default`);
                        }}><RotateCcw size={13}/></button>}
                        {!compact && layerNames.length > 1 && (
                            <button
                                className="icon-button danger-text"
                                aria-label={`Delete layer ${displayName}`}
                                title={`Delete layer ${displayName}`}
                                onClick={() => deleteLayer(i)}
                            >
                                <Trash2 size={13}/>
                            </button>
                        )}
                    </div>
                </div>;
            })}
            {!compact && (
                <div className="mixer-add-layer" style={{ marginTop: '8px' }}>
                    <button
                        className="secondary small"
                        aria-label="Add ambience layer"
                        onClick={() => addLayer()}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                        <Plus size={14} /> Add layer
                    </button>
                </div>
            )}
        </div>;
    }
    const widgetTitles: Record<string, string> = { combat: 'Live encounter', atmosphere: 'Atmosphere', journal: 'Session journal', dice: 'Dice tray' };
    const widgetIcon = (id: string, size: number) => id === 'combat' ? <Swords size={size}/> : id === 'atmosphere' ? <Headphones size={size}/> : id === 'journal' ? <BookOpen size={size}/> : <Dices size={size}/>;
    function widget(id: string, spanFull: boolean) {
        return <section key={id} className={`widget${spanFull ? ' span-full' : ''}`}>
      <div className="widget-head"><div className="inline">{widgetIcon(id, 17)}<h3>{widgetTitles[id]}</h3></div><div className="inline widget-controls">{id === 'dice' && <button aria-label="Detach Dice tray widget" className="icon-button" onClick={() => setDiceDetached(true)} title="Detach and float"><ExternalLink size={15}/></button>}<button aria-label={`Minimize ${id} widget`} className="icon-button" onClick={() => setCollapsed({ ...collapsed, [id]: true })} title="Minimize to dock"><Minus size={16}/></button></div></div>
      {id === 'combat' ? <CombatTracker battle={battle} setBattle={setBattle} battleTitle={battleTitle} battleActive={battleActive} round={round} setRound={setRound} turn={turn} setTurn={setTurn} campaign={campaign} onOpenEncounters={() => setPage('Encounters')} onEnd={endEncounter} notify={notify}/> : id === 'atmosphere' ? <><div className={`mini-art ${active.art}`}><div><span className="eyebrow">CURRENT SCENE</span><h2>{active.name}</h2></div><button className="play-circle" aria-label="Toggle ambience" onClick={toggleAudio}>{playing ? <Pause size={20}/> : <Play size={20}/>}</button></div>{mixer(true)}<button className="secondary small widget-link" onClick={() => setPage('Atmosphere Studio')}>Open Atmosphere Studio <ArrowUpRight size={15}/></button></> : id === 'journal' ? <><div className="between journal-meta"><span className="badge subtle">Session notes</span><small><Check size={12}/> Autosaved locally</small></div><textarea aria-label="Session journal" value={note} onChange={event => setNote(event.target.value)}/><div className="widget-bottom between"><small>Private notes · {campaignLabel}</small><button className="secondary small" onClick={() => setNote(note + '\n• ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' - ')}>+ Timestamp</button></div></> : renderDiceContent()}
    </section>;
    }
    function renderWidgetList() {
        const activeIds = (orders[layout] || ['combat', 'journal', 'atmosphere', 'dice']).filter(id => !diceDetached || id !== 'dice');
        const open = activeIds.filter(id => !collapsed[id]);
        const minimized = activeIds.filter(id => collapsed[id]);
        const restore = (id: string) => setCollapsed({ ...collapsed, [id]: false });
        return <>
            {minimized.length > 0 && <div className="minimized-widget-dock" role="group" aria-label="Minimized widgets"><span className="dock-label">MINIMIZED</span>{minimized.map(id => <button key={id} className="minimized-widget-pill" aria-label={`Restore ${id} widget`} onClick={() => restore(id)}>{widgetIcon(id, 15)}<span>{widgetTitles[id]}</span><Plus size={14}/></button>)}<button className="text-button dock-expand-all" onClick={() => setCollapsed({})}>Expand all</button></div>}
            {open.length === 0 ? <div className="widget-empty"><span>All widgets are minimized.</span><button className="secondary small" onClick={() => setCollapsed({})}>Expand all widgets</button></div> : <div className="widget-grid">{open.map((id, i) => widget(id, open.length % 2 === 1 && i === 0))}</div>}
        </>;
    }
    const commitNewTab = () => {
        const name = newTabName.trim();
        if (name && !dashboardTabs.includes(name)) {
            setDashboardTabs([...dashboardTabs, name]);
            if (!orders[name]) setOrders({ ...orders, [name]: ['combat', 'journal', 'atmosphere', 'dice'] });
            setLayout(name);
            notify(`Tab "${name}" created`);
        }
        setNewTabName('');
        setAddingTab(false);
    };
    const isLiveCommand = (raw: string) => {
        const lower = raw.trim().toLowerCase();
        if (!lower) return false;
        return ['next', 'next turn', 'previous', 'previous turn', 'prev', 'mute ambience', 'play ambience', 'pause ambience', 'toggle ambience'].includes(lower)
            || lower.startsWith('roll ')
            || /^.+\s+[+-]\d+$/.test(raw.trim())
            || /^.+\s+concentration\s+.+$/i.test(raw.trim())
            || /^.+\s+condition\s+.+$/i.test(raw.trim());
    };
    const runUnifiedCommand = (raw: string) => {
        const value = raw.trim();
        const lower = value.toLowerCase();
        if (!value) return;
        if (lower.startsWith('roll ')) {
            rollDice(value.slice(5).trim(), 'Command roll');
        } else if (['next', 'next turn'].includes(lower)) {
            advanceTurn();
        } else if (lower === 'mute ambience') {
            setMuted(true);
            notify('Ambience muted');
        } else if (['play ambience', 'pause ambience', 'toggle ambience'].includes(lower)) {
            toggleAudio();
        } else {
            window.dispatchEvent(new CustomEvent('archeron-command-exec', { detail: { command: value } }));
        }
        setQuery('');
        setModal('');
    };
    const navigateTo = (target: string) => {
        setPage(target);
        if (isMobileViewport) {
            setMobileDrawerOpen(false);
        }
    };
    return <div className={`app theme-${palette.id} theme-${palette.mode}${sidebarCollapsed ? ' sidebar-collapsed' : ''}${playing ? ' has-now-playing' : ''}`}><aside className="sidebar"><div className="brand"><button className="brand-link" aria-label="Archeron Dashboard" onClick={() => navigateTo('Dashboard')}><ArcheronBrand mode={theme} className="brand-logo" alt="Archeron" /></button></div><div className="campaign-switch"><small>ACTIVE CAMPAIGN</small><select aria-label="Active campaign" value={campaign} disabled={!campaigns.length} onChange={e => { setCampaign(e.target.value); navigateTo('Dashboard'); }}>{!campaigns.length && <option value="">No campaigns yet</option>}{campaigns.map(name => <option key={name} value={name}>{campaignLabels[name] || name}</option>)}</select><div className="campaign-actions"><button className="new-campaign-button" onClick={() => { setCampaignName(''); setCampaignError(''); setModal('campaign'); }}><Plus size={14}/>New campaign</button><button className="rename-campaign-button" disabled={!campaign} aria-label="Rename active campaign" onClick={() => { setRenameLabel(campaignLabel); setRenameError(''); setModal('rename-campaign'); }}><Edit2 size={13}/></button><button className="delete-campaign-button" disabled={!campaign} aria-label="Delete active campaign" onClick={() => { setDeleteCampaignText(''); setDeleteCampaignError(''); setModal('delete-campaign'); }}><Trash2 size={13}/></button></div>{battleActive && <span className="campaign-status">● &nbsp;Encounter in progress</span>}</div><div className="nav-label">WORKSPACE</div><nav>{[[LayoutDashboard, 'Dashboard']].map(([Icon, n]) => <button key={String(n)} className={page === n ? 'active' : ''} onClick={() => navigateTo(String(n))}>{React.createElement(Icon as typeof Compass, { size: 19 })}{String(n)}</button>)}</nav><div className="nav-label">CAMPAIGN TOOLS</div><nav className="campaign-nav">{[[Headphones, 'Atmosphere Studio'], [Swords, 'Encounters'], [Users, 'Characters & NPCs'], [BookOpen, 'Campaign wiki'], [BookOpen, 'Compendium']].map(([Icon, n]) => <button className={page === n ? 'active' : ''} key={String(n)} onClick={() => navigateTo(String(n))}>{React.createElement(Icon as typeof Compass, { size: 18 })}{String(n)}</button>)}</nav></aside>{!sidebarCollapsed && <div className="sidebar-backdrop" onClick={() => isMobileViewport ? setMobileDrawerOpen(false) : setDesktopSidebarCollapsed(true)} />}<main><header className="topbar"><button className="icon-button toggle-sidebar-button" aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleSidebar}><PanelLeft size={18}/></button>{sidebarCollapsed && <button className="topbar-brand-link" aria-label="Planarch Dashboard" onClick={() => setPage('Dashboard')}><ArcheronBrand mode={theme} compact className="topbar-brand-mark" alt="Archeron" /></button>}<button className="search-button" onClick={() => setModal('search')}><Search size={16}/> Quick search <kbd>⌘ K</kbd></button><button className="theme-toggle icon-button" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setThemePref(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}</button><button className="settings-toggle icon-button" aria-label="Settings & backup" title="Settings & backup" onClick={() => setModal('settings')}><Settings size={17}/><span className="sr-only">Settings & backup</span></button><span className="sync-status-indicator" title={saveError ? 'Storage full · export a backup' : cloud.transfer ? 'Cloud transfer in progress' : cloud.user ? (cloud.status === 'synced' ? 'Synced to Supabase' : cloud.status === 'conflict' ? 'Sync conflict' : cloud.status === 'error' ? 'Cloud sync error' : cloud.status === 'offline' ? 'Offline' : 'Syncing to Supabase') : 'Local-first workspace'}><span className={`sync-status-dot ${saveError || (cloud.user && (cloud.status === 'error' || cloud.status === 'conflict')) ? 'sync-status-red' : cloud.transfer || (cloud.user && cloud.status === 'syncing') ? 'sync-status-yellow' : 'sync-status-green'}`} /></span></header><div className="content">{page !== 'Dashboard' && <div className="campaign-hero-header page-hero-header"><div className="between wrap" style={{ gap: '16px' }}><div><div className="campaign-hero-eyebrow">{campaignLabel}</div><h1 className="campaign-hero-title">{page}</h1></div>{page === 'Atmosphere Studio' && <div className="inline">{allScenes.length > 0 && <button className="secondary" aria-label="Toggle scene multi-select" onClick={() => { setSceneSelectMode(!sceneSelectMode); setSelectedSceneIds(new Set()); setSceneBulkConfirm(false); }}>{sceneSelectMode ? 'Cancel selection' : 'Select'}</button>}<Button type="button" className="primary scene-touch-target" aria-label="Add scene" onClick={() => openSceneForm()}><Plus size={17}/> Add scene</Button></div>}</div></div>}{page === 'Dashboard' ? <>{battleActive ? <div className="session-banner battle-mode"><div className="session-emblem"><Swords size={26}/></div><div className="session-info"><div className="session-eyebrow"><span className="eyebrow">{campaignLabel.toUpperCase()}</span></div><h2>{battleTitle}</h2><div className="session-combat-meta"><span className="combat-chip round-chip">Round <strong>{round}</strong></span><span className="combat-chip turn-chip">Turn: <strong>{battle[turn]?.name || 'Initiative'}</strong></span>{battle[turn] && <span className="combat-chip hp-chip">{battle[turn].hp} / {battle[turn].maxHp} HP</span>}</div></div><div className="session-actions"><button className="primary session-action-btn" onClick={advanceTurn} title="Next turn"><SkipForward size={14}/> Next turn</button><button className="secondary session-action-btn" onClick={() => setModal('journal')} title="Session Notes"><BookOpen size={14}/> Notes</button><button className="danger-text session-action-btn" onClick={endEncounter} title="End encounter">End encounter</button></div></div> : <div className="campaign-hero-header"><div className="campaign-hero-eyebrow">ACTIVE CAMPAIGN</div><h1 className="campaign-hero-title">{campaignLabel || 'Campaign'}</h1></div>}{partyCharacters.filter(c => c.kind === 'Player').length > 0 && <div className="party-status-strip" aria-label="Party status overview"><div className="party-strip-heading"><div className="inline"><Shield size={14}/><span>PARTY VITALS</span></div><button className="secondary small party-manage-btn" onClick={() => setPage('Characters & NPCs')}>Manage party <ArrowUpRight size={13}/></button></div><div className="party-cards-grid">{partyCharacters.filter(c => c.kind === 'Player').map(pc => {
                        const hasMaxHp = typeof pc.maxHp === 'number' && pc.maxHp > 0;
                        const effectiveMaxHp = hasMaxHp ? pc.maxHp! : Math.max(1, pc.hp);
                        const hpRatio = pc.hp <= 0 ? 0 : pc.hp / effectiveMaxHp;
                        const hpPct = Math.max(0, Math.min(100, Math.round(hpRatio * 100)));
                        const hpState = !hasMaxHp ? (pc.hp <= 0 ? 'critical' : 'healthy') : (pc.hp <= 0 || hpRatio <= 0.25 ? 'critical' : hpRatio <= 0.5 ? 'bloodied' : 'healthy');
                        const tempHp = pc.tempHp && pc.tempHp > 0 ? pc.tempHp : 0;
                        const rawRole = (pc.className || pc.role || 'Player Character').trim();
                        const hasLevelInRole = Boolean(pc.level && new RegExp(`\\b(?:lv|lvl|level)?\\s*${pc.level}\\b`, 'i').test(rawRole));
                        const subtitle = [pc.level && !hasLevelInRole ? `Lv ${pc.level}` : '', rawRole].filter(Boolean).join(' · ');
                        const conditions = (pc.conditions || []).filter(Boolean);
                        const openCharacter = () => { setCharacterFocus(pc.id); setPage('Characters & NPCs'); };
                        return <Card key={pc.id} className={`party-card party-card-interactive hp-state-${hpState}`} role="button" tabIndex={0} aria-label={`Open ${pc.name} stat card`} onClick={openCharacter} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCharacter(); } }}><div className="party-card-avatar">{pc.portrait ? <img src={pc.portrait} alt="" /> : pc.name.slice(0, 1)}</div><div className="party-card-info"><strong>{pc.name}</strong><small>{subtitle}</small><div className="party-hp-track" aria-hidden="true"><span className={`party-hp-fill hp-${hpState}`} style={{ width: `${hpPct}%` }} /></div>{conditions.length > 0 && <div className="party-card-conditions">{conditions.slice(0, 2).map(cond => <span key={cond} className="party-condition-pill">{cond}</span>)}{conditions.length > 2 && <span className="party-condition-pill party-condition-more">+{conditions.length - 2}</span>}</div>}</div><div className="party-card-stats"><div className={`party-stat-col hp-col hp-${hpState}`} title={tempHp ? `Hit Points: ${pc.hp}${hasMaxHp ? `/${pc.maxHp}` : ''} (+${tempHp} temp)` : 'Hit Points'}><span className="party-stat-val">{pc.hp}{tempHp > 0 && <em className="party-temp-hp">+{tempHp}</em>}</span><span className="party-stat-sub">{hasMaxHp ? `/${pc.maxHp}` : 'HP'}</span></div><div className="party-stat-col ac-col" title="Armor Class"><span className="party-stat-val">{pc.ac ?? 10}</span><span className="party-stat-sub">AC</span></div><div className="party-stat-col pp-col" title="Passive Perception"><span className="party-stat-val">{pc.passivePerception ?? 10}</span><span className="party-stat-sub">PP</span></div></div></Card>;
                    })}</div></div>}<div className="workspace-toolbar"><div className="inline" style={{ gap: '10px', flexWrap: 'wrap' }}><div className="tabs" style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>{dashboardTabs.map(t => <div key={t} className="inline tab-pill-wrap" style={{ gap: '2px' }}><button onClick={() => setLayout(t)} className={layout === t ? 'selected' : ''}>{t}</button>{dashboardTabs.length > 1 && <button className="icon-button tab-remove-btn" aria-label={`Remove tab ${t}`} title={`Remove tab ${t}`} onClick={(e) => { e.stopPropagation(); const remaining = dashboardTabs.filter(tab => tab !== t); setDashboardTabs(remaining); if (layout === t) setLayout(remaining[0]); notify(`Tab "${t}" removed`); }}><X size={12}/></button>}</div>)}{addingTab ? <form className="inline-tab-form" onSubmit={e => { e.preventDefault(); commitNewTab(); }}><input autoFocus aria-label="New tab name" placeholder="Tab name" value={newTabName} maxLength={32} onChange={e => setNewTabName(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { setNewTabName(''); setAddingTab(false); } }} /><button type="submit" className="icon-button" aria-label="Create tab" disabled={!newTabName.trim()}><Check size={14}/></button><button type="button" className="icon-button" aria-label="Cancel new tab" onClick={() => { setNewTabName(''); setAddingTab(false); }}><X size={14}/></button></form> : <button className="icon-button" aria-label="Add tab" title="Add new dashboard tab" onClick={() => { setNewTabName(`Tab ${dashboardTabs.length + 1}`); setAddingTab(true); }} style={{ padding: '6px', border: '1px dashed var(--line)', borderRadius: '6px' }}><Plus size={14}/></button>}</div></div><button className="secondary small" onClick={() => { setOrders({ ...orders, [layout]: ['combat', 'journal', 'atmosphere', 'dice'] }); setCollapsed({}); setWide({}); notify('Layout reset'); }}>Reset layout</button></div>{renderWidgetList()}</> : page === 'Compendium' ? <Compendium campaign={campaign} campaignLabel={campaignLabel} focus={compendiumFocus} onFocusHandled={() => setCompendiumFocus('')} notify={notify}/> : page !== 'Atmosphere Studio' ? <CampaignTools key={campaign + '-' + page} page={page} campaign={campaign} campaignLabel={campaignLabel} onStart={startEncounter} onUpdate={updateActiveEncounter} activeEncounterId={battleId} battleActive={battleActive} notify={notify} focusCharacterId={characterFocus} onFocusHandled={() => setCharacterFocus('')}/> : <><div className={`studio-grid${mixerCollapsed ? ' mixer-collapsed' : ''}`}><div className="scene-library"><div className="section-heading"><h3>Scene library <span>{allScenes.length}</span></h3><span className="badge subtle">Your library</span></div><div className="scene-filters">{['All scenes', ...sceneCategories].map(f => <button className={f === filter ? 'selected' : ''} key={f} onClick={() => setFilter(f)}>{f}</button>)}<button type="button" className="scene-manage-categories-btn" aria-expanded={categoriesOpen} onClick={() => setCategoriesOpen(open => !open)}><Edit2 size={13}/> Categories</button></div>{categoriesOpen && <div className="scene-category-manager" aria-label="Manage scene categories"><form className="inline scene-category-add" onSubmit={e => { e.preventDefault(); addSceneCategory(); }}><input aria-label="New scene category" placeholder="New category name" value={newCategoryName} onChange={e => setNewCategoryName(e.target.value)} /><button type="submit" className="secondary small" disabled={!newCategoryName.trim()}><Plus size={14}/> Add</button></form>{sceneCategories.length > 0 && <ul className="scene-category-list">{sceneCategories.map(cat => <li key={cat}>{editingCategory === cat ? <form className="inline scene-category-edit" onSubmit={e => { e.preventDefault(); renameSceneCategory(cat); }}><input aria-label={`Rename ${cat}`} value={editingCategoryName} onChange={e => setEditingCategoryName(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { setEditingCategory(null); setEditingCategoryName(''); } }} autoFocus /><button type="submit" className="icon-button" aria-label="Save category name" disabled={!editingCategoryName.trim()}><Check size={14}/></button><button type="button" className="icon-button" aria-label="Cancel rename" onClick={() => { setEditingCategory(null); setEditingCategoryName(''); }}><X size={14}/></button></form> : <><span className="scene-category-name">{cat}</span><div className="inline"><button type="button" className="icon-button" aria-label={`Edit category ${cat}`} onClick={() => { setEditingCategory(cat); setEditingCategoryName(cat); }}><Edit2 size={13}/></button><button type="button" className="icon-button danger-text" aria-label={`Delete category ${cat}`} onClick={() => removeSceneCategory(cat)}><Trash2 size={13}/></button></div></>}</li>)}</ul>}</div>}{sceneSelectMode && <div className="bulk-actions-bar inline between" style={{ padding: '8px 14px', background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: '8px', marginBottom: '16px' }}><div className="inline"><strong>{selectedSceneIds.size} scenes selected</strong><button className="secondary" onClick={() => setSelectedSceneIds(selectedSceneIds.size === allScenes.length ? new Set() : new Set(allScenes.map(s => s.id!)))}>{selectedSceneIds.size === allScenes.length ? 'Deselect all' : 'Select all'}</button></div>{selectedSceneIds.size > 0 && (sceneBulkConfirm ? <div className="inline"><span style={{ fontSize: '13px', color: 'var(--status-red)' }}>Remove {selectedSceneIds.size} scene{selectedSceneIds.size === 1 ? '' : 's'}?</span><button className="danger" onClick={deleteSelectedScenes}>Confirm delete</button><button className="secondary" onClick={() => setSceneBulkConfirm(false)}>Cancel</button></div> : <button className="secondary danger-text" onClick={() => setSceneBulkConfirm(true)}><Trash2 size={14}/> Delete selected ({selectedSceneIds.size})</button>)}</div>}{allScenes.length === 0 ? <div className="scene-empty-state"><Music size={32}/><h3>No scenes yet</h3><div className="inline wrap" style={{ justifyContent: 'center', gap: '10px' }}><Button type="button" className="primary scene-touch-target" onClick={() => openSceneForm()}><Plus size={16}/> Add your first scene</Button></div></div> : visibleScenes.length === 0 ? <div className="scene-empty-state compact"><h3>No scenes in {filter}</h3><button type="button" className="secondary" onClick={() => setFilter('All scenes')}>Show all scenes</button></div> : <div className="scene-grid">{visibleScenes.map(s => { const i = allScenes.findIndex(item => item.id === s.id); return <div className="scene-wrapper" key={s.id} style={{ position: 'relative' }}>{sceneSelectMode && <input type="checkbox" aria-label={`Select ${s.name}`} checked={selectedSceneIds.has(s.id!)} onChange={e => toggleSceneSelect(s.id!, e)} onClick={e => e.stopPropagation()} style={{ position: 'absolute', top: '12px', left: '12px', zIndex: 10, width: '44px', height: '44px', accentColor: 'var(--accent)', cursor: 'pointer' }} />}<button className={`scene-card ${i === scene ? 'chosen' : ''}`} onClick={() => { if (sceneSelectMode) toggleSceneSelect(s.id!, {} as any); else activate(i); }}><div className={`scene-art ${s.art}`}><span className="art-stars">✦</span>{s.tag && <span className="scene-tag">{s.tag}</span>}{i === scene ? <div className="scene-current"><Check size={14}/> Loaded</div> : <div className="scene-play"><Play size={20}/></div>}</div><div className="scene-info"><h3>{s.name}{s.tag && <span className="scene-info-tag">{s.tag}</span>}</h3><p>{s.desc}</p><span>{s.source ? s.source.provider + ' source' : '4 ambience layers'} <span>·</span> Your library</span></div></button>{s.source?.provider === 'YouTube' && <div className="scene-deck-actions"><button aria-label={`Load ${s.name} to YouTube deck A`} onClick={() => loadYouTubeDeck(s.source!.identity, 'A')}>A</button><button aria-label={`Load ${s.name} to YouTube deck B`} onClick={() => loadYouTubeDeck(s.source!.identity, 'B')}>B</button></div>}<div className="scene-card-actions"><button className="scene-edit icon-button" aria-label={`Edit ${s.name}`} onClick={e => { e.stopPropagation(); openSceneForm(s); }}><Edit2 size={12}/></button><button className="scene-remove icon-button" aria-label={`Remove ${s.name}`} onClick={e => { e.stopPropagation(); setRemoveSceneId(s.id!); setModal('remove-scene'); }}><X size={12}/></button></div></div>; })}</div>}</div><audio id="local-audio" aria-label="Local procedural audio player" style={{ display: 'none' }} onPlay={e => { e.currentTarget.volume = music / 100; setLocalPlaying(true); }} onPause={() => setLocalPlaying(false)} onEnded={() => { setLocalPlaying(false); setLocalTime(0); }} onTimeUpdate={e => setLocalTime(e.currentTarget.currentTime || 0)} onLoadedMetadata={e => setLocalDuration(e.currentTarget.duration || 0)}/><aside className={`studio-console${mixerCollapsed ? ' collapsed' : ''}`}>{mixerCollapsed ? <div className="mixer-rail-controls"><Button type="button" variant="ghost" size="icon" className="icon-button mixer-collapse-btn" aria-label="Expand live mixer" title="Expand live mixer" onClick={() => setMixerCollapsed(false)}><PanelLeft size={16}/></Button><span className={`mixer-rail-dot ${playing ? 'on' : ''}`} title={playing ? 'Live' : 'Standby'} aria-label={playing ? 'Live' : 'Standby'} /><Button type="button" variant="ghost" size="icon" className="icon-button" aria-label={playing ? 'Pause ambience' : 'Play ambience'} title={playing ? 'Pause ambience' : 'Play ambience'} onClick={toggleAudio}>{playing ? <Pause size={16}/> : <Play size={16}/>}</Button><Button type="button" variant="ghost" size="icon" className="icon-button" aria-label={muted ? 'Unmute all' : 'Mute all'} title={muted ? 'Unmute all' : 'Mute all'} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={16}/> : <Volume2 size={16}/>}</Button></div> : <><div className="console-heading"><span className="eyebrow">LIVE MIXER</span><div className="inline" style={{ gap: '8px' }}><span className={`status-dot ${playing ? 'on' : ''}`}>{playing ? 'Live' : 'Standby'}</span><Button type="button" variant="ghost" size="icon" className="icon-button mixer-collapse-btn" aria-label="Collapse live mixer" title="Collapse live mixer" onClick={() => setMixerCollapsed(true)}><PanelLeftClose size={16}/></Button></div></div><div className={`console-art ${active.art}`}><Compass size={58}/></div><div className="mixer-title-row"><h2>{allScenes.length ? active.name : 'Ambience mixer'}</h2>{isMixDirty && <span className="mixer-modified-dot" title="Unsaved mix changes">Modified</span>}</div><p className="console-caption">{playing ? 'Ambience active.' : 'Standby.'}</p>{active.source && <div className="source-selected"><Music size={16}/><div><strong>{active.source.provider} source selected</strong><small>{active.source.provider === 'YouTube' ? 'Load into Deck A or B.' : 'Use the source player.'}</small></div><button className="secondary small" onClick={() => {
                    if (active.source?.provider === 'YouTube')
                        setYoutubeMixerOpen(true);
                    else {
                        setProviderStopped(false);
                        setPlayerCollapsed(false);
                    }
                }}>{active.source.provider === 'YouTube' ? 'Open mixer' : 'Show player'}</button></div>}<div className="playback"><button className="secondary" aria-label="Reset mix" onClick={() => { setLayers(layerNames.map((_, idx) => active.layers[idx] ?? 50)); setLayerActive(layerNames.map((_, idx) => active.layerActive?.[idx] ?? true)); }}><RotateCcw size={17}/></button><button className="primary" onClick={toggleAudio}>{playing ? <Pause size={18}/> : <Play size={18}/>} {playing ? 'Pause ambience' : active.source ? 'Play ambience' : 'Play scene'}</button><button className="secondary" aria-label={muted ? 'Unmute all' : 'Mute all'} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={17}/> : <Volume2 size={17}/>}</button></div><div className="mixer-save-row">{allScenes.length > 0 && isMixDirty && <button type="button" className="secondary small" onClick={updateActiveSceneMix}><Save size={13}/> Update scene</button>}<button type="button" className="secondary small" onClick={() => openSceneForm()}><Plus size={13}/> Save as new scene</button></div><div className="console-divider"/><div className="between"><h3>Ambience layers</h3><small>Independent mix</small></div>{mixer()}<div className="console-divider"/><div className="master"><div className="between"><h3><Volume2 size={16}/> Ambience master</h3><strong>{muted ? 'Muted' : master + '%'}</strong></div><ShadcnSlider aria-label="Ambience master volume" min={0} max={100} value={master} onChange={e => setMaster(+e.target.value)}/></div><div className="master mixer-music-master"><div className="between"><h3><Music size={16}/> Music channel</h3><strong>{music}%</strong></div><ShadcnSlider aria-label="Music volume" min={0} max={100} value={music} onChange={e => { setMusic(+e.target.value); const el = document.getElementById('local-audio') as HTMLAudioElement | null; if (el) el.volume = +e.target.value / 100; }}/></div>{youtubeSources.length > 0 && <button type="button" className="secondary small mixer-yt-btn" onClick={() => setYoutubeMixerOpen(true)}><SlidersHorizontal size={14}/> Open YouTube mixer</button>}{localTrackName && <div className="local-audio-player mixer-local-player" aria-label="Custom local audio controls"><Button type="button" variant="secondary" size="icon" className="local-audio-play-btn" aria-label={localPlaying ? 'Pause local audio' : 'Play local audio'} onClick={() => {
                const el = document.getElementById('local-audio') as HTMLAudioElement | null;
                if (!el || !el.src) {
                    notify('Upload a local audio file first');
                    return;
                }
                el.volume = music / 100;
                if (el.paused) {
                    void el.play().catch(() => {});
                    setLocalPlaying(true);
                } else {
                    el.pause();
                    setLocalPlaying(false);
                }
            }}>{localPlaying ? <Pause size={15}/> : <Play size={15}/>}</Button><div className="local-audio-body"><div className="between local-audio-meta"><strong className="local-audio-title">{localTrackName}</strong><span className="local-audio-time">{formatAudioTime(localTime)} / {formatAudioTime(localDuration)}</span></div><ShadcnSlider aria-label="Local audio seek" min={0} max={localDuration > 0 ? Math.floor(localDuration) : 100} value={Math.min(Math.floor(localTime), localDuration > 0 ? Math.floor(localDuration) : 0)} onChange={e => {
                const val = +e.target.value;
                setLocalTime(val);
                const el = document.getElementById('local-audio') as HTMLAudioElement | null;
                if (el && Number.isFinite(el.duration)) el.currentTime = val;
            }}/></div></div>}<div className="console-foot"><Button type="button" variant="destructive" className="stop-all-button danger" onClick={() => { setPlaying(false); setLayerActive(layerNames.map(() => true)); const el = document.getElementById('local-audio') as HTMLAudioElement | null; el?.pause(); setLocalPlaying(false); setProviderStopped(true); setYoutubeStopSignal(value => value + 1); notify('Audio stopped'); }}>Stop all</Button></div></>}</aside></div></>}</div>{playing && <footer className="now-playing"><button type="button" className="now-track-btn inline" onClick={() => { if (page !== 'Atmosphere Studio') setPage('Atmosphere Studio'); }} aria-label={`Current ambience: ${active.name}`}><div className={`now-art ${active.art}`}><Headphones size={19}/></div><div><strong>{active.name}</strong><small>Ambience playing <span>·</span> {campaign}</small></div></button><div className="now-center"><button aria-label="Toggle ambience playback" className="icon-button" onClick={toggleAudio}><Pause size={20}/></button><div className="equalizer animated">{[8, 18, 12, 25, 16, 22, 10, 18, 27, 15, 20, 10, 23, 17, 12, 21, 9, 18].map((h, i) => <i key={i} style={{ height: h, animationDelay: `${i * .07}s` }}/>)}</div><span>LIVE MIX</span></div><div className="inline"><button className="icon-button" aria-label="Toggle mute" onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={17}/> : <Volume2 size={17}/>}</button><input aria-label="Quick master volume" type="range" value={master} onChange={e => setMaster(+e.target.value)}/>{page !== 'Atmosphere Studio' && <button className="secondary small" onClick={() => setPage('Atmosphere Studio')}>Open mixer <ArrowUpRight size={15}/></button>}</div></footer>}</main><YouTubeMixer sources={youtubeSources} deckA={youtubeDeckA} deckB={youtubeDeckB} setDeckA={setYoutubeDeckA} setDeckB={setYoutubeDeckB} volumeA={youtubeVolumeA} volumeB={youtubeVolumeB} setVolumeA={setYoutubeVolumeA} setVolumeB={setYoutubeVolumeB} master={youtubeMaster} crossfade={youtubeCrossfade} setMaster={setYoutubeMaster} setCrossfade={setYoutubeCrossfade} open={youtubeMixerOpen} setOpen={setYoutubeMixerOpen} stopSignal={youtubeStopSignal}/>{active.source?.provider === 'Spotify' && !providerStopped && <aside className={`source-player-dock ${playerCollapsed ? 'collapsed' : ''}`} aria-label="Source playback"><div className="source-player-heading"><div><Music size={14}/><strong>{active.name}</strong><small>{active.source.provider}</small></div><button className="icon-button" aria-label={playerCollapsed ? 'Expand source player' : 'Minimize source player'} onClick={() => setPlayerCollapsed(!playerCollapsed)}><ChevronDown size={17}/></button><button className="icon-button" aria-label="Stop source player" onClick={() => setProviderStopped(true)}><X size={16}/></button></div><div className="provider-player"><iframe key={active.source.embed} src={active.source.embed} title={`${active.source.provider}: ${active.name}`} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/><a href={active.source.url} target="_blank" rel="noreferrer">Open in {active.source.provider} <ArrowUpRight size={13}/></a></div></aside>}{freesoundTargetSlot !== null && <FreesoundModal targetLayerIndex={freesoundTargetSlot} onClose={() => setFreesoundTargetSlot(null)} onSelectSound={async (sound, buffer) => {
        const slot = freesoundTargetSlot;
        const next = [...customLayers];
        next[slot] = sound;
        customLayersRef.current = next;
        setCustomLayers(next);
        setFreesoundTargetSlot(null);
        if (audioEngine.getContext()) {
            await audioEngine.setupLayerSource(slot, sound, buffer);
        }
        notify(`Loaded "${sound.name}" into slot ${slot + 1}`);
    }}/>}{toast && <motion.div role="status" className="toast" initial={{ opacity: 0, y: 16, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.95 }} transition={{ type: 'spring', damping: 25, stiffness: 350 }}><Check size={16}/>{toast}{mixUndo && <button type="button" className="secondary small toast-undo-btn" onClick={undoMixSwitch}>Undo</button>}</motion.div>}{modal && <motion.div className="modal-backdrop" onClick={dismissModal} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}><motion.div ref={modalRef} className="modal" role="dialog" aria-modal="true" aria-label={modal} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); dismissModal(); return; } if (event.key !== 'Tab') return; const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')).filter(element => !element.hasAttribute('disabled') && element.getAttribute('tabindex') !== '-1'); if (!items.length) return; const first = items[0], last = items[items.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } }} onClick={e => e.stopPropagation()} initial={{ opacity: 0, scale: 0.96, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 10 }} transition={{ type: 'spring', damping: 26, stiffness: 360 }}><button className="modal-close icon-button" aria-label="Close dialog" tabIndex={-1} onClick={dismissModal}><X size={20}/></button>{modal === 'campaign' ? <>{campaigns.length ? <div className="campaign-create-icon"><ArcheronBrand mode={theme} compact className="modal-seal-mark" alt="Archeron"/></div> : <ArcheronBrand mode={theme} variant="stacked" className="welcome-brand-logo" alt="Archeron"/>}<span className="eyebrow">{campaigns.length ? 'NEW ADVENTURE' : 'WELCOME TO ARCHERON'}</span><h2>{campaigns.length ? 'Create a campaign' : 'Name your first campaign'}</h2><p>Each campaign stores its own records.</p><label>Campaign name<input autoFocus aria-label="New campaign name" value={campaignName} maxLength={80} onChange={e => { setCampaignName(e.target.value); setCampaignError(''); }} onKeyDown={e => e.key === 'Enter' && createCampaign()} placeholder="The Shattered Crown"/></label>{campaignError && <p role="alert" className="form-error">{campaignError}</p>}<button className="primary campaign-create-submit" disabled={!campaignName.trim()} onClick={createCampaign}><Plus size={16}/>Create and activate</button></> : modal === 'rename-campaign' ? <><span className="eyebrow">RENAME CAMPAIGN</span><h2>Rename campaign</h2><label>Campaign display name<input autoFocus aria-label="Rename campaign" value={renameLabel} maxLength={80} onChange={e => { setRenameLabel(e.target.value); setRenameError(''); }} onKeyDown={e => e.key === 'Enter' && renameCampaign()} placeholder={campaignLabel}/></label>{renameError && <p role="alert" className="form-error">{renameError}</p>}<button className="primary rename-campaign-submit" disabled={!renameLabel.trim()} onClick={renameCampaign}><Save size={16}/>Save display name</button></> : modal === 'delete-campaign' ? <><div className="campaign-delete-icon"><Trash2 size={25}/></div><span className="eyebrow">DELETE CAMPAIGN</span><h2>Delete {campaignLabel}?</h2><p>This permanently deletes all encounters, characters, wiki pages, and notes in this campaign.</p><label>Type the campaign name to confirm<input autoFocus aria-label="Confirm campaign deletion" value={deleteCampaignText} onChange={e => { setDeleteCampaignText(e.target.value); setDeleteCampaignError(''); }} onKeyDown={e => e.key === 'Enter' && deleteCampaign()} placeholder={campaignLabel}/></label>{deleteCampaignError && <p role="alert" className="form-error">{deleteCampaignError}</p>}<button className="danger campaign-delete-submit" disabled={deleteCampaignText.trim() !== campaignLabel && deleteCampaignText.trim() !== campaign} onClick={deleteCampaign}><Trash2 size={16}/>Delete campaign permanently</button></> : modal === 'search' ? <><h2>Command bar</h2><input autoFocus aria-label="Command bar input" placeholder="Jump to workspace, scene, or run command (Goblin -7, next turn, roll 2d6+3)…" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && isLiveCommand(query)) { e.preventDefault(); runUnifiedCommand(query); } }}/>{isLiveCommand(query) && <button className="search-result command-exec-row" onClick={() => runUnifiedCommand(query)}><Swords size={17}/>Run command: <strong>{query.trim()}</strong><ArrowUpRight size={15}/></button>}{battleActive && <><div className="command-section-label">QUICK COMMANDS</div><div className="command-chip-row"><button type="button" className="secondary small" onClick={() => runUnifiedCommand('next turn')}>Next turn</button>{battle[turn] && <><button type="button" className="secondary small" onClick={() => runUnifiedCommand(`${battle[turn].name} -5`)}>{battle[turn].name} -5</button><button type="button" className="secondary small" onClick={() => runUnifiedCommand(`${battle[turn].name} +5`)}>{battle[turn].name} +5</button></>}<button type="button" className="secondary small" onClick={() => runUnifiedCommand('roll 1d20')}>Roll 1d20</button><button type="button" className="secondary small" onClick={() => runUnifiedCommand('mute ambience')}>Mute ambience</button></div></>}<div className="command-section-label">NAVIGATION</div>{['Dashboard', 'Atmosphere Studio', 'Encounters', 'Characters & NPCs', 'Campaign wiki', 'Compendium', ...allScenes.map(s => s.name)].filter(n => n.toLowerCase().includes(query.toLowerCase())).map(n => <button className="search-result" key={n} onClick={() => {
                        const i = allScenes.findIndex(s => s.name === n);
                        if (i >= 0) {
                            activate(i);
                            setPage('Atmosphere Studio');
                        }
                        else
                            setPage(n);
                        setQuery('');
                        setModal('');
                    }}><Compass size={17}/>{n}<ArrowUpRight size={15}/></button>)}</> : modal === 'remove-scene' ? <><h2>Remove scene?</h2><p>This deletes your custom scene permanently.</p><div className="inline wrap"><Button type="button" variant="destructive" className="danger" aria-label={`Confirm remove ${normalizedCustom.find(item => item.id === removeSceneId)?.name || 'scene'}`} onClick={() => { const target = normalizedCustom.find(item => item.id === removeSceneId); if (target) confirmRemoveScene(target); setModal(''); }}>Remove scene</Button><Button type="button" variant="secondary" className="secondary" onClick={() => { setRemoveSceneId(null); setModal(''); }}>Cancel</Button></div></> : modal === 'scene' ? <><h2>{editingSceneId ? 'Edit scene' : 'Add scene'}</h2><label>Scene name<Input autoFocus aria-label="Scene name" value={sceneDraft.name} onChange={e => { setSceneDraft({ ...sceneDraft, name: e.target.value }); setSceneError(''); }} placeholder="The forgotten sanctuary"/></label><label>Category<select aria-label="Scene category" value={sceneDraft.tag} onChange={e => setSceneDraft({ ...sceneDraft, tag: e.target.value })}><option value="">Uncategorized</option>{sceneCategories.map(tag => <option key={tag} value={tag}>{tag}</option>)}</select></label><label>Description<Textarea aria-label="Scene description" value={sceneDraft.desc} onChange={e => setSceneDraft({ ...sceneDraft, desc: e.target.value })} placeholder="What this scene should evoke"/></label><div className="scene-audio-source"><span className="scene-audio-label">Audio source</span><div className="tabs scene-audio-tabs"><button type="button" className={sceneAudioMode === 'layers' ? 'selected' : ''} onClick={() => setSceneAudioMode('layers')}>Ambience layers</button><button type="button" className={sceneAudioMode === 'provider' ? 'selected' : ''} onClick={() => setSceneAudioMode('provider')}>YouTube / Spotify</button><button type="button" className={sceneAudioMode === 'local' ? 'selected' : ''} onClick={() => setSceneAudioMode('local')}>Local audio</button></div>{sceneAudioMode === 'layers' && <p className="scene-audio-hint">Saves current mixer levels and active layers.</p>}{sceneAudioMode === 'local' && <div className="scene-local-upload"><label className="secondary file-label"><Plus size={15}/> Choose audio file<input type="file" accept="audio/*" onChange={e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 50 * 1024 * 1024) {
                        notify('Choose audio smaller than 50 MB');
                        return;
                    }
                    setLocalTrackName(file.name);
                    setSceneDraft(d => ({ ...d, localAudioName: file.name }));
                    saveAudio(file, file.name).then(() => notify(`${file.name} saved; cloud sync will upload it when connected`)).catch(() => notify('Audio could not be saved to this browser'));
                }}/></label>{sceneDraft.localAudioName && <small>{sceneDraft.localAudioName}</small>}</div>}{sceneAudioMode === 'provider' && <SourcePicker apiKey={youtubeKey} initialName={sceneDraft.name} categories={sceneCategories} embedded notify={notify} onAdd={({ provider, name, category, keepMix, spotifyOriginal }) => {
                    const exists = allScenes.findIndex(s => s.source?.identity === provider.identity);
                    if (exists >= 0) {
                        activate(exists);
                        setPage('Atmosphere Studio');
                        setFilter('All scenes');
                        setModal('');
                        notify('This source is already in your library');
                        return;
                    }
                    const added: Scene = { id: uid(), name: sceneDraft.name.trim() || name || `${provider.provider} soundtrack ${custom.filter(s => s.source).length + 1}`, tag: sceneDraft.tag || category, art: active.art, desc: sceneDraft.desc.trim() || (spotifyOriginal ? 'YouTube version matched from a Spotify song.' : `Your saved ${provider.provider} soundtrack.`), layers: keepMix ? [...layers] : [0, 0, 0, 0], layerActive: layerNames.map((_, idx) => layerActive[idx] ?? true), source: provider, spotifyOriginal };
                    setCustom([...custom, added]);
                    setScene(allScenes.length);
                    setLayers(added.layers);
                    if (provider.provider === 'YouTube') {
                        if (!youtubeDeckA)
                            setYoutubeDeckA(provider.identity);
                        else if (!youtubeDeckB)
                            setYoutubeDeckB(provider.identity);
                        setYoutubeMixerOpen(true);
                    }
                    else {
                        setProviderStopped(false);
                        setPlayerCollapsed(false);
                    }
                    setPage('Atmosphere Studio');
                    setFilter('All scenes');
                    setModal('');
                    notify('Source added to atmosphere selection');
                }}/>}</div>{sceneError && <p role="alert" className="form-error">{sceneError}</p>}{sceneAudioMode !== 'provider' && <Button type="button" className="primary" aria-label="Save scene" onClick={saveScene}><Save size={16}/> Save scene</Button>}</> : modal === 'source' ? <SourcePicker apiKey={youtubeKey} categories={sceneCategories} notify={notify} onAdd={({ provider, name, category, keepMix, spotifyOriginal }) => {
                    const exists = allScenes.findIndex(s => s.source?.identity === provider.identity);
                    if (exists >= 0) {
                        activate(exists);
                        setPage('Atmosphere Studio');
                        setFilter('All scenes');
                        setModal('');
                        notify('This source is already in your library');
                        return;
                    }
                    const added: Scene = { name: name || `${provider.provider} soundtrack ${custom.filter(s => s.source).length + 1}`, tag: category, art: active.art, desc: spotifyOriginal ? 'YouTube version matched from a Spotify song.' : `Your saved ${provider.provider} soundtrack.`, layers: keepMix ? [...layers] : [0, 0, 0, 0], source: provider, spotifyOriginal };
                    setCustom([...custom, added]);
                    setScene(allScenes.length);
                    setLayers(added.layers);
                    if (provider.provider === 'YouTube') {
                        if (!youtubeDeckA)
                            setYoutubeDeckA(provider.identity);
                        else if (!youtubeDeckB)
                            setYoutubeDeckB(provider.identity);
                        setYoutubeMixerOpen(true);
                    }
                    else {
                        setProviderStopped(false);
                        setPlayerCollapsed(false);
                    }
                    setPage('Atmosphere Studio');
                    setFilter('All scenes');
                    setModal('');
                    notify('Source added to atmosphere selection');
                }}/> : modal === 'journal' ? <><h2>{campaignLabel} · Session notes</h2><textarea value={note} onChange={e => setNote(e.target.value)} aria-label="Expanded journal"/><small>Autosaved to this browser.</small></> : <><div className="settings-brand-header"><ArcheronBrand mode={theme} className="settings-brand-logo" alt="Archeron"/></div><h2>Your workspace</h2><p>Connect Supabase to sync across devices, or export a JSON backup.</p><CloudSettings /><button className="secondary" onClick={exportData}><Download size={16}/> Export workspace backup</button><label className="secondary file-label">Import backup<input type="file" accept="application/json" onChange={async (e) => {
                    try {
                        const f = e.target.files?.[0];
                        if (!f)
                            return;
                        const data = JSON.parse(await f.text());
                        if (!data || Array.isArray(data) || typeof data !== 'object')
                            throw Error();
                        const expected: Record<string, string> = { 'wf-campaign': 'string', 'wf-campaigns': 'object', 'wf-campaign-labels': 'object', 'wf-scene': 'number', 'wf-layers': 'object', 'wf-master': 'number', 'wf-music': 'number', 'wf-layout': 'string', 'wf-orders': 'object', 'wf-wide': 'object', 'wf-note': 'string', 'wf-round': 'number', 'wf-turn': 'number', 'wf-hp': 'object', 'wf-rolls': 'object', 'wf-source': 'string', 'wf-custom': 'object', 'wf-concentration': 'boolean', 'wf-youtube-deck-a': 'string', 'wf-youtube-deck-b': 'string', 'wf-youtube-volume-a': 'number', 'wf-youtube-volume-b': 'number', 'wf-youtube-master': 'number', 'wf-youtube-crossfade': 'number', 'wf-theme': 'string' };
                        const campaignKey = (k: string) => /^wf-(encounters|characters|wiki|homebrew|battle|battle-title|battle-id|battle-active|note|round|turn|hp):/.test(k);
                        for (const [k, v] of Object.entries(data)) {
                            if (expected[k] && typeof v !== expected[k])
                                throw Error();
                        }
                        if ('wf-campaign-labels' in data) {
                            const labels = data['wf-campaign-labels'];
                            if (!labels || typeof labels !== 'object' || Array.isArray(labels))
                                throw Error();
                            for (const [lk, lv] of Object.entries(labels)) {
                                if (typeof lk !== 'string' || typeof lv !== 'string' || lv.length > 80)
                                    throw Error();
                            }
                        }
                        for (const [k, v] of Object.entries(data))
                            if (expected[k] || campaignKey(k))
                                writeSavedValue(k, v);
                        if (!('wf-campaign-labels' in data) && 'wf-campaigns' in data) {
                            writeSavedValue('wf-campaign-labels', {});
                        }
                        notify('Backup imported; cloud sync queued');
                    }
                    catch {
                        notify('Backup could not be imported');
                    }
                }}/></label><div className="youtube-settings"><h3>YouTube song matching</h3><p>Optional YouTube Data API key for automatic Spotify matching. Stored in this tab only.</p><input type="password" aria-label="YouTube API key" placeholder="YouTube Data API key (optional)" value={youtubeKey} onChange={e => {
                    setYoutubeKey(e.target.value);
                    try {
                        sessionStorage.setItem('archeron-youtube-key', e.target.value);
                    }
                    catch { }
                }}/></div><div className="settings-note">Shortcuts: Ctrl / ⌘ K to open command bar, Esc to close.</div></>}</motion.div></motion.div>}
    {rollOverlay && <div className="quick-roll-overlay" role="status" aria-live="polite">
      <div className="quick-roll-header">
        <span className="quick-roll-label">{rollOverlay.label}</span>
        <button className="quick-roll-close" onClick={() => setRollOverlay(null)} aria-label="Close roll overlay"><X size={13}/></button>
      </div>
      <div className="quick-roll-body">
        <div className={`quick-roll-total ${rollOverlay.crit ? rollOverlay.crit : ''}`}>
          {rollOverlay.total}
        </div>
        <div className="quick-roll-meta">
          {rollOverlay.crit === 'nat20' && <span className="crit-badge crit-nat20">NAT 20</span>}
          {rollOverlay.crit === 'nat1' && <span className="crit-badge crit-nat1">NAT 1</span>}
          <div className="quick-roll-expr">{rollOverlay.expression}</div>
          <small className="quick-roll-breakdown">{rollOverlay.breakdown}</small>
        </div>
      </div>
    </div>}
    {diceDetached && <aside className={`floating-dice-tray widget ${collapsed['dice'] ? 'widget-collapsed' : ''}`} style={{ position: 'fixed', left: `${dicePos.x}px`, top: `${dicePos.y}px`, zIndex: 9990 }}><div className="widget-head floating-head" onPointerDown={onDicePointerDown} onPointerMove={onDicePointerMove} onPointerUp={onDicePointerUp} onPointerCancel={onDicePointerUp}><div className="inline"><span className="drag-handle enabled" title="Drag to move"><Grip size={16}/></span><Dices size={17}/><h3>Dice tray</h3></div><div className="inline widget-controls"><button aria-label="Dock Dice tray widget" className="icon-button" onClick={() => setDiceDetached(false)} title="Dock Dice tray"><Shrink size={15}/></button><button aria-label={`${collapsed['dice'] ? 'Expand' : 'Collapse'} dice widget`} className="icon-button" onClick={() => setCollapsed({ ...collapsed, dice: !collapsed['dice'] })} title={collapsed['dice'] ? 'Expand widget' : 'Collapse widget'}>{collapsed['dice'] ? <ChevronDown size={16}/> : <ChevronUp size={16}/>}</button></div></div>{!collapsed['dice'] && renderDiceContent(true)}</aside>}
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      <button type="button" className={page === 'Dashboard' ? 'active' : ''} onClick={() => navigateTo('Dashboard')}><LayoutDashboard size={18}/><span>Dashboard</span></button>
      <button type="button" className={page === 'Encounters' ? 'active' : ''} onClick={() => navigateTo('Encounters')}><Swords size={18}/><span>Encounters</span></button>
      <button type="button" className={page === 'Compendium' ? 'active' : ''} onClick={() => navigateTo('Compendium')}><BookOpen size={18}/><span>Compendium</span></button>
      <button type="button" className={page === 'Atmosphere Studio' ? 'active' : ''} onClick={() => navigateTo('Atmosphere Studio')}><Headphones size={18}/><span>Atmosphere</span></button>
    </nav>
  </div>;
}
