import test from 'node:test';
import assert from 'node:assert/strict';
import { autoParseArchitecture, parseCodeFiles } from '../engine/parsers.js';
import { computeSugiyamaLayout } from '../engine/sugiyama.js';
import { renderArchitectureSvg } from '../engine/svgRenderer.js';
import { ARCH_THEMES } from '../engine/themes.js';
import { ARCH_PRESETS } from '../src/presets.js';

test('autoParseArchitecture parses Docker Compose, SQL DDL, Wrangler JSONC, and DSL', () => {
  const d = autoParseArchitecture(ARCH_PRESETS.docker_ai_saas.code);
  assert.equal(d.format, 'docker');
  assert.equal(d.nodes.length, 8);
  assert.ok(d.edges.length >= 8);

  const s = autoParseArchitecture(ARCH_PRESETS.sql_saas_er.code);
  assert.equal(s.format, 'sql');
  assert.equal(s.nodes.length, 5);
  assert.equal(s.edges.length, 4);

  const w = autoParseArchitecture(ARCH_PRESETS.cloudflare_edge.code);
  assert.equal(w.format, 'wrangler');
  assert.equal(w.nodes.length, 8);
  assert.equal(w.edges.length, 7);

  const dsl = autoParseArchitecture(ARCH_PRESETS.dsl_agent_mesh.code);
  assert.equal(dsl.format, 'dsl');
  assert.equal(dsl.nodes.length, 7);
  assert.equal(dsl.edges.length, 6);
});

test('parseCodeFiles resolves relative ES imports cleanly', () => {
  const g = parseCodeFiles([
    { path: 'src/app.js', content: "import { run } from './engine/core.js';" },
    { path: 'src/engine/core.js', content: "import { db } from './store.js';" },
    { path: 'src/engine/store.js', content: 'export const db = {};' }
  ]);
  assert.equal(g.nodes.length, 3);
  assert.equal(g.edges.length, 2);
});

test('computeSugiyamaLayout handles cyclic graphs without infinite loops and marks feedback edges', () => {
  const cyclic = {
    nodes: [
      { id: 'a', label: 'A', tier: 'edge' },
      { id: 'b', label: 'B', tier: 'app' },
      { id: 'c', label: 'C', tier: 'data' }
    ],
    edges: [
      { from: 'a', to: 'b', label: 'HTTP' },
      { from: 'b', to: 'c', label: 'SQL' },
      { from: 'c', to: 'a', label: 'Webhook' }
    ]
  };
  const layout = computeSugiyamaLayout(cyclic);
  assert.equal(layout.nodes.length, 3);
  assert.equal(layout.edges.filter((e) => e.isFeedback).length, 1);
});

test('renderArchitectureSvg produces valid NaN-free SVG for all presets x all 3 themes', () => {
  for (const p of Object.values(ARCH_PRESETS)) {
    const graph = autoParseArchitecture(p.code, p.mode);
    const layout = computeSugiyamaLayout(graph);
    for (const themeId of Object.keys(ARCH_THEMES)) {
      const svg = renderArchitectureSvg(layout, { themeId, title: p.title, subtitle: p.subtitle });
      assert.ok(svg.startsWith('<svg '));
      assert.ok(svg.endsWith('</svg>'));
      assert.ok(!svg.includes('NaN'), `NaN found in ${p.label}/${themeId}`);
      assert.ok(!svg.includes('undefined'), `undefined found in ${p.label}/${themeId}`);
    }
  }
});
