import { autoParseArchitecture, parseCodeFiles } from '../engine/parsers.js';
import { computeSugiyamaLayout } from '../engine/sugiyama.js';
import { ARCH_THEMES } from '../engine/themes.js';
import { renderArchitectureSvg } from '../engine/svgRenderer.js';
import { ARCH_PRESETS } from './presets.js';

const VERIFY_URL = 'https://citeready.crismon.studio/api/license/verify';
const STORAGE_KEY = 'archforge_pro_key_v1';
const FREE_NODE_CAP = 12;

const state = {
  presetKey: 'docker_ai_saas',
  themeId: 'linear_blueprint',
  mode: 'docker',
  title: '',
  subtitle: '',
  showBands: true,
  showGrid: true,
  respectTiers: true,
  sourceText: '',
  scannedGraph: null,
  isPro: Boolean(localStorage.getItem(STORAGE_KEY)),
  lastSvg: '',
  lastLayout: null
};

const el = (id) => document.getElementById(id);

function init() {
  renderPresets();
  renderThemes();
  bindEvents();
  updateProUi();
  loadPreset('docker_ai_saas');
}

function renderPresets() {
  const host = el('presetBar');
  host.innerHTML = '';
  for (const [k, p] of Object.entries(ARCH_PRESETS)) {
    const b = document.createElement('button');
    b.className = 'p-btn';
    b.dataset.k = k;
    b.textContent = p.label;
    b.onclick = () => loadPreset(k);
    host.appendChild(b);
  }
}

function renderThemes() {
  const host = el('themeRow');
  host.innerHTML = '';
  for (const t of Object.values(ARCH_THEMES)) {
    const b = document.createElement('button');
    b.className = 't-card';
    b.dataset.t = t.id;
    b.textContent = t.shortName;
    b.onclick = () => { state.themeId = t.id; syncActive(); render(); };
    host.appendChild(b);
  }
}

function loadPreset(key) {
  const p = ARCH_PRESETS[key];
  if (!p) return;
  state.presetKey = key;
  state.mode = p.mode;
  state.themeId = p.themeId;
  state.title = p.title;
  state.subtitle = p.subtitle;
  state.sourceText = p.code;
  state.scannedGraph = null;

  el('selMode').value = state.mode;
  el('inpTitle').value = state.title;
  el('inpSubtitle').value = state.subtitle;
  el('txtSource').value = state.sourceText;
  syncActive();
  render();
}

function syncActive() {
  document.querySelectorAll('.p-btn').forEach((b) => b.classList.toggle('active', b.dataset.k === state.presetKey));
  document.querySelectorAll('.t-card').forEach((b) => b.classList.toggle('active', b.dataset.t === state.themeId));
}

function bindEvents() {
  el('selMode').addEventListener('change', (e) => { state.mode = e.target.value; state.scannedGraph = null; render(); });
  el('inpTitle').addEventListener('input', (e) => { state.title = e.target.value; render(); });
  el('inpSubtitle').addEventListener('input', (e) => { state.subtitle = e.target.value; render(); });
  el('txtSource').addEventListener('input', (e) => { state.sourceText = e.target.value; state.scannedGraph = null; render(); });
  el('chkBands').addEventListener('change', (e) => { state.showBands = e.target.checked; render(); });
  el('chkGrid').addEventListener('change', (e) => { state.showGrid = e.target.checked; render(); });
  el('chkTiers').addEventListener('change', (e) => { state.respectTiers = e.target.checked; render(); });

  // Local codebase folder scanner (100% offline in browser RAM)
  el('folderInput').addEventListener('change', async (e) => {
    const fileList = Array.from(e.target.files || []);
    if (!fileList.length) return;
    setStatus(`Scanning ${fileList.length} files locally...`);
    const codeFiles = [];
    for (const f of fileList) {
      if (f.size > 400_000) continue;
      if (!/\.(js|mjs|cjs|ts|tsx|jsx|py|go)$/i.test(f.name)) continue;
      const content = await f.text();
      codeFiles.push({ path: f.webkitRelativePath || f.name, content });
    }
    const maxN = state.isPro ? 48 : FREE_NODE_CAP;
    const graph = parseCodeFiles(codeFiles, maxN);
    state.scannedGraph = graph;
    state.title = (fileList[0].webkitRelativePath || 'Local Repository').split('/')[0] + ' — Codebase Architecture';
    state.subtitle = `Scanned ${codeFiles.length} source files locally (${graph.nodes.length} modules, ${graph.edges.length} imports)`;
    el('inpTitle').value = state.title;
    el('inpSubtitle').value = state.subtitle;
    setStatus(`Scanned ${codeFiles.length} files offline -> ${graph.nodes.length} nodes.`);
    render();
  });

  // Exports
  el('btnPngFree').onclick = () => exportPng(1.5);
  el('btnPng4k').onclick = () => { if (requirePro()) exportPng(3); };
  el('btnSvg').onclick = () => {
    if (!requirePro()) return;
    const blob = new Blob([state.lastSvg], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${slug(state.title)}.svg`);
    setStatus('Exported 100% editable vector SVG.');
  };
  el('btnCopySvg').onclick = async () => {
    if (!requirePro()) return;
    await navigator.clipboard.writeText(state.lastSvg);
    setStatus('Copied raw SVG markup to clipboard.');
  };

  // License Modal
  el('btnLicense').onclick = () => { el('licenseModal').hidden = false; };
  el('btnCloseModal').onclick = () => { el('licenseModal').hidden = true; };
  el('btnVerifyKey').onclick = () => verifyKey();
}

function render() {
  let graph = state.scannedGraph || autoParseArchitecture(state.sourceText, state.mode);
  const truncated = !state.isPro && graph.nodes.length > FREE_NODE_CAP;
  if (truncated) {
    const keep = new Set(graph.nodes.slice(0, FREE_NODE_CAP).map((n) => n.id));
    graph = {
      ...graph,
      nodes: graph.nodes.slice(0, FREE_NODE_CAP),
      edges: graph.edges.filter((e) => keep.has(e.from) && keep.has(e.to))
    };
  }

  const layout = computeSugiyamaLayout(graph, { respectTiers: state.respectTiers });
  const svg = renderArchitectureSvg(layout, {
    themeId: state.themeId,
    title: state.title,
    subtitle: state.subtitle,
    showBands: state.showBands,
    showGrid: state.showGrid,
    isPro: state.isPro
  });

  state.lastLayout = layout;
  state.lastSvg = svg;
  el('svgHost').innerHTML = svg;

  const feedbackCnt = layout.edges.filter((e) => e.isFeedback).length;
  el('metaStrip').innerHTML = `
    <span>Format: <strong>${graph.format.toUpperCase()}</strong></span>
    <span>Nodes: <strong>${layout.nodes.length}</strong>${truncated ? ' (Free cap 12)' : ''}</span>
    <span>Edges: <strong>${layout.edges.length}</strong>${feedbackCnt ? ` (${feedbackCnt} cycle)` : ''}</span>
    <span>Layers: <strong>${layout.layers.length}</strong></span>
    <span>Canvas: <strong>${layout.width}×${layout.height}</strong></span>
  `;
}

function exportPng(scale) {
  const layout = state.lastLayout;
  if (!layout) return;
  setStatus(`Rendering ${Math.round(layout.width * scale)}×${Math.round(layout.height * scale)} PNG...`);
  const blob = new Blob([state.lastSvg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = Math.round(layout.width * scale);
    c.height = Math.round(layout.height * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, layout.width, layout.height);
    URL.revokeObjectURL(url);
    c.toBlob((outBlob) => {
      triggerDownload(outBlob, `${slug(state.title)}_${c.width}x${c.height}.png`);
      setStatus(`Exported ${c.width}×${c.height} PNG locally.`);
    }, 'image/png');
  };
  img.src = url;
}

function triggerDownload(blob, filename) {
  const a = document.createElement('a');
  const u = URL.createObjectURL(blob);
  a.href = u; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1500);
}

function slug(s) {
  return String(s || 'archforge-diagram').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-').slice(0, 44) || 'archforge';
}

function setStatus(msg) { el('statusTxt').textContent = msg; }
function requirePro() { if (state.isPro) return true; el('licenseModal').hidden = false; return false; }

function updateProUi() {
  if (state.isPro) {
    el('btnLicense').textContent = '★ Pro Active';
    el('btnUpgrade').style.display = 'none';
    document.querySelectorAll('.pro').forEach((p) => { p.style.display = 'none'; });
  }
}

async function verifyKey() {
  const key = el('inpKey').value.trim();
  if (key.length < 8) { el('licenseMsg').textContent = 'Please enter a valid Creem license key.'; return; }
  el('licenseMsg').textContent = 'Verifying license key...';
  try {
    const res = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, instanceName: 'archforge-web', product: 'archforge' })
    });
    const data = await res.json();
    if (data.valid || data.status === 'active') {
      localStorage.setItem(STORAGE_KEY, key);
      state.isPro = true;
      updateProUi();
      render();
      el('licenseMsg').textContent = 'Unlocked! Unlimited nodes & SVG/4K exports active.';
      setTimeout(() => { el('licenseModal').hidden = true; }, 800);
    } else {
      el('licenseMsg').textContent = data.error || 'Invalid license key.';
    }
  } catch (err) {
    el('licenseMsg').textContent = 'Network error: ' + err.message;
  }
}

init();
