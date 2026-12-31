/**
 * ArchForge Publication-Grade Vector SVG Architecture Renderer
 * Renders Sugiyama-laid-out nodes, tier containers, and rounded orthogonal routed edges.
 */
import { getArchTheme } from './themes.js';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function trunc(s, max) {
  const str = String(s || '');
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

export function renderArchitectureSvg(layout, options = {}) {
  const theme = getArchTheme(options.themeId || 'linear_blueprint');
  const W = layout.width || 1060;
  const H = layout.height || 620;
  const title = options.title || 'System Architecture Topology';
  const subtitle = options.subtitle || 'Auto-computed via Sugiyama topological layering & orthogonal bus routing';
  const showBands = options.showBands !== false;
  const showGrid = options.showGrid !== false;
  const isPro = Boolean(options.isPro);
  const sealText = (options.sealText || '构图').slice(0, 2);

  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}">`);

  // Defs: dot grid pattern, arrowheads, optional Xuan paper noise
  parts.push('<defs>');
  parts.push(`
    <pattern id="arch-dots" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="${theme.dotColor}"/>
    </pattern>
    <marker id="arrow-main" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="${theme.edgeStroke}"/>
    </marker>
    <marker id="arrow-fb" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="${theme.edgeFeedback}"/>
    </marker>`);
  if (theme.isGuofeng) {
    parts.push(`
      <filter id="arch-xuan" x="0%" y="0%" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" stitchTiles="stitch" result="n"/>
        <feColorMatrix type="saturate" values="0" in="n" result="m"/>
        <feComponentTransfer in="m"><feFuncA type="linear" slope="0.04"/></feComponentTransfer>
      </filter>`);
  }
  parts.push('</defs>');

  // Canvas Background + Dot Grid
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${theme.bg}"/>`);
  if (theme.isGuofeng) {
    parts.push(`<rect x="0" y="0" width="${W}" height="${H}" filter="url(#arch-xuan)"/>`);
  }
  if (showGrid) {
    parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="url(#arch-dots)"/>`);
  }

  // Guofeng Song-Dynasty Double-Rule Frame
  if (theme.isGuofeng) {
    const m = 18;
    const inn = 24;
    parts.push(`<rect x="${m}" y="${m}" width="${W - m * 2}" height="${H - m * 2}" fill="none" stroke="${theme.ink}" stroke-opacity="0.30" stroke-width="1.5"/>`);
    parts.push(`<rect x="${inn}" y="${inn}" width="${W - inn * 2}" height="${H - inn * 2}" fill="none" stroke="${theme.ink}" stroke-opacity="0.16" stroke-width="0.75"/>`);
    const cl = 14;
    for (const [cx, cy, dx, dy] of [[inn, inn, 1, 1], [W - inn, inn, -1, 1], [inn, H - inn, 1, -1], [W - inn, H - inn, -1, -1]]) {
      parts.push(`<path d="M ${cx} ${cy + dy * cl} L ${cx} ${cy} L ${cx + dx * cl} ${cy}" fill="none" stroke="${theme.seal}" stroke-width="1.5" stroke-opacity="0.7"/>`);
    }
  }

  // Header Block
  const hdrX = 52;
  parts.push(`<text x="${hdrX}" y="54" fill="${theme.ink}" font-family="${esc(theme.fontTitle)}" font-size="26" font-weight="700" letter-spacing="-0.3">${esc(title)}</text>`);
  parts.push(`<text x="${hdrX}" y="78" fill="${theme.inkSoft}" font-family="${esc(theme.fontBody)}" font-size="13.5">${esc(subtitle)}</text>`);
  const statBadge = `${layout.nodes.length} NODES · ${layout.edges.length} EDGES · ${layout.layers.length} LAYERS`;
  parts.push(`<text x="${W - hdrX}" y="54" text-anchor="end" fill="${theme.muted}" font-family="${esc(theme.fontMono)}" font-size="11.5" font-weight="600" letter-spacing="0.8">${statBadge}</text>`);
  parts.push(`<line x1="${hdrX}" y1="94" x2="${W - hdrX}" y2="94" stroke="${theme.bandStroke}" stroke-width="1"/>`);

  // Semantic Tier Bands
  if (showBands) {
    for (const b of layout.tierBands) {
      parts.push(`<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" rx="10" fill="${theme.bandFill}" stroke="${theme.bandStroke}" stroke-width="1" stroke-dasharray="${theme.isGuofeng ? '4 4' : 'none'}"/>`);
      parts.push(`<text x="${b.x + 14}" y="${b.y + 14}" fill="${theme.muted}" font-family="${esc(theme.fontMono)}" font-size="10" font-weight="700" letter-spacing="1.2">${esc(b.label)}</text>`);
    }
  }

  // Orthogonal Routed Edges (drawn below nodes for crisp layering)
  for (const e of layout.edges) {
    const stroke = e.isFeedback ? theme.edgeFeedback : theme.edgeStroke;
    const marker = e.isFeedback ? 'url(#arrow-fb)' : 'url(#arrow-main)';
    const dash = e.isFeedback ? 'stroke-dasharray="5 4"' : '';
    parts.push(`<path d="${e.pathD}" fill="none" stroke="${stroke}" stroke-width="1.65" ${dash} marker-end="${marker}"/>`);
  }

  // Edge Protocol Pills (drawn cleanly over lines)
  for (const e of layout.edges) {
    if (!e.label) continue;
    const text = trunc(e.label, 14);
    const pw = Math.max(38, text.length * 6.8 + 14);
    const px = e.labelPos.x - pw / 2;
    const py = e.labelPos.y - 9;
    parts.push(`<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${pw.toFixed(1)}" height="18" rx="9" fill="${theme.pillFill}" stroke="${theme.pillStroke}" stroke-width="1"/>`);
    parts.push(`<text x="${e.labelPos.x.toFixed(1)}" y="${(e.labelPos.y + 3.5).toFixed(1)}" text-anchor="middle" fill="${theme.pillText}" font-family="${esc(theme.fontMono)}" font-size="10" font-weight="600">${esc(text)}</text>`);
  }

  // Architecture Node Cards
  for (const n of layout.nodes) {
    const accent = theme.tierColors[n.tier] || theme.tierColors.app;
    const rx = theme.isGuofeng ? 4 : 8;
    parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="${rx}" fill="${theme.cardFill}" stroke="${theme.cardStroke}" stroke-width="1.25"/>`);
    // Left semantic accent bar
    parts.push(`<rect x="${n.x}" y="${n.y + 10}" width="3.5" height="${n.height - 20}" rx="2" fill="${accent}"/>`);
    // Top-right badge
    const badge = trunc(n.badge || n.tier || 'SVC', 9).toUpperCase();
    const bw = Math.max(36, badge.length * 6.2 + 12);
    parts.push(`<rect x="${n.x + n.width - bw - 10}" y="${n.y + 10}" width="${bw}" height="17" rx="4" fill="${accent}" fill-opacity="0.16"/>`);
    parts.push(`<text x="${n.x + n.width - bw / 2 - 10}" y="${n.y + 21.5}" text-anchor="middle" fill="${accent}" font-family="${esc(theme.fontMono)}" font-size="9.5" font-weight="700">${esc(badge)}</text>`);
    // Title & Metadata
    parts.push(`<text x="${n.x + 14}" y="${n.y + 30}" fill="${theme.ink}" font-family="${esc(theme.fontBody)}" font-size="13.5" font-weight="700">${esc(trunc(n.label, 16))}</text>`);
    parts.push(`<text x="${n.x + 14}" y="${n.y + 52}" fill="${theme.inkSoft}" font-family="${esc(theme.fontMono)}" font-size="10.8">${esc(trunc(n.meta || '', 26))}</text>`);
  }

  // Footer Credit & Optional Guofeng Seal
  const footY = H - 24;
  parts.push(`<text x="${hdrX}" y="${footY}" fill="${theme.muted}" font-family="${esc(theme.fontMono)}" font-size="11">100% Local Static Analysis · Sugiyama Layered Orthogonal Layout</text>`);
  if (!isPro) {
    const wx = theme.isGuofeng ? W - hdrX - 42 : W - hdrX;
    parts.push(`<text x="${wx}" y="${footY}" text-anchor="end" fill="${theme.muted}" font-family="${esc(theme.fontBody)}" font-size="11.5" font-weight="700">ArchForge Studio</text>`);
  }
  if (theme.isGuofeng && sealText) {
    const sz = 28;
    const sx = W - hdrX - sz;
    const sy = footY - sz + 5;
    parts.push(`<rect x="${sx}" y="${sy}" width="${sz}" height="${sz}" rx="3" fill="${theme.seal}" fill-opacity="0.92"/>`);
    parts.push(`<text x="${sx + sz / 2}" y="${sy + 12.5}" text-anchor="middle" fill="${theme.bg}" font-family="${esc(theme.fontTitle)}" font-size="10" font-weight="700">${esc(sealText[0] || '')}</text>`);
    parts.push(`<text x="${sx + sz / 2}" y="${sy + 23.5}" text-anchor="middle" fill="${theme.bg}" font-family="${esc(theme.fontTitle)}" font-size="10" font-weight="700">${esc(sealText[1] || '')}</text>`);
  }

  parts.push('</svg>');
  return parts.join('\n');
}
