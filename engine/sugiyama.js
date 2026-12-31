/**
 * ArchForge Sugiyama Layered Graph Layout & Orthogonal Bus Edge Router
 * Pure zero-dependency ES module:
 *  1. DFS cycle breaking (marks feedback edges as dashed return loops)
 *  2. Semantic + Longest-Path Topological Layer Assignment
 *  3. Multi-pass Barycenter Crossing Minimization
 *  4. Clean Centered Grid Placement + Staggered Orthogonal Rounded-Corner Routing
 */

const SEMANTIC_RANK = {
  edge: 0,
  client: 0,
  app: 1,
  service: 1,
  worker: 2,
  queue: 2,
  cache: 2,
  data: 3,
  storage: 3,
  external: 3
};

export function computeSugiyamaLayout(graph, options = {}) {
  const nodes = (graph?.nodes || []).map((n) => ({ ...n }));
  const rawEdges = (graph?.edges || []).map((e) => ({ ...e }));

  if (nodes.length === 0) {
    return { width: 960, height: 540, layers: [], nodes: [], edges: [], tierBands: [] };
  }

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const validEdges = rawEdges.filter((e) => nodeById.has(e.from) && nodeById.has(e.to) && e.from !== e.to);

  // ---- Step 1: DFS Cycle Breaking ----
  const adj = new Map(nodes.map((n) => [n.id, []]));
  validEdges.forEach((e, idx) => adj.get(e.from).push({ to: e.to, idx }));

  const color = new Map(); // 0=unvisited, 1=visiting, 2=done
  const reversedEdgeIdx = new Set();

  function dfs(u) {
    color.set(u, 1);
    for (const { to, idx } of adj.get(u) || []) {
      const st = color.get(to) || 0;
      if (st === 1) {
        reversedEdgeIdx.add(idx);
      } else if (st === 0) {
        dfs(to);
      }
    }
    color.set(u, 2);
  }
  for (const n of nodes) {
    if (!color.get(n.id)) dfs(n.id);
  }

  const dagEdges = validEdges.map((e, idx) => {
    if (reversedEdgeIdx.has(idx)) {
      return { ...e, dagFrom: e.to, dagTo: e.from, isFeedback: true };
    }
    return { ...e, dagFrom: e.from, dagTo: e.to, isFeedback: false };
  });

  // ---- Step 2: Longest-Path Layering (blended with semantic tier hints) ----
  const useSemanticTiers = options.respectTiers !== false && nodes.some((n) => n.tier && SEMANTIC_RANK[n.tier] !== undefined);
  const rank = new Map();

  if (useSemanticTiers) {
    for (const n of nodes) {
      rank.set(n.id, SEMANTIC_RANK[n.tier] ?? 1);
    }
    // Refine within semantic tiers if a node feeds another node in the same or earlier tier
    for (let pass = 0; pass < nodes.length; pass++) {
      let changed = false;
      for (const e of dagEdges) {
        if (e.isFeedback) continue;
        const rU = rank.get(e.dagFrom);
        const rV = rank.get(e.dagTo);
        if (rV <= rU && rU < 5) {
          rank.set(e.dagTo, rU + 1);
          changed = true;
        }
      }
      if (!changed) break;
    }
  } else {
    // Pure Kahn topological longest-path ranking
    const inDeg = new Map(nodes.map((n) => [n.id, 0]));
    const outMap = new Map(nodes.map((n) => [n.id, []]));
    for (const e of dagEdges) {
      inDeg.set(e.dagTo, inDeg.get(e.dagTo) + 1);
      outMap.get(e.dagFrom).push(e.dagTo);
    }
    const queue = [];
    for (const n of nodes) {
      rank.set(n.id, 0);
      if (inDeg.get(n.id) === 0) queue.push(n.id);
    }
    while (queue.length > 0) {
      const u = queue.shift();
      for (const v of outMap.get(u)) {
        rank.set(v, Math.max(rank.get(v), rank.get(u) + 1));
        inDeg.set(v, inDeg.get(v) - 1);
        if (inDeg.get(v) === 0) queue.push(v);
      }
    }
  }

  // Compact empty ranks so there are zero blank bands
  const uniqueRanks = Array.from(new Set(rank.values())).sort((a, b) => a - b);
  const rankRemap = new Map(uniqueRanks.map((r, i) => [r, i]));
  const layers = uniqueRanks.map(() => []);
  for (const n of nodes) {
    const lr = rankRemap.get(rank.get(n.id));
    n.layer = lr;
    layers[lr].push(n);
  }

  // ---- Step 3: Multi-Pass Barycenter Crossing Minimization ----
  const parentsOf = new Map(nodes.map((n) => [n.id, []]));
  const childrenOf = new Map(nodes.map((n) => [n.id, []]));
  for (const e of dagEdges) {
    childrenOf.get(e.dagFrom).push(e.dagTo);
    parentsOf.get(e.dagTo).push(e.dagFrom);
  }

  const orderIndex = new Map();
  const refreshOrder = () => {
    layers.forEach((layer) => layer.forEach((n, idx) => orderIndex.set(n.id, idx)));
  };
  refreshOrder();

  for (let sweep = 0; sweep < 6; sweep++) {
    // Downward sweep
    for (let l = 1; l < layers.length; l++) {
      layers[l].sort((a, b) => barycenter(a.id, parentsOf, orderIndex) - barycenter(b.id, parentsOf, orderIndex));
      refreshOrder();
    }
    // Upward sweep
    for (let l = layers.length - 2; l >= 0; l--) {
      layers[l].sort((a, b) => barycenter(a.id, childrenOf, orderIndex) - barycenter(b.id, childrenOf, orderIndex));
      refreshOrder();
    }
  }

  // ---- Step 4: Coordinate Placement ----
  const nodeW = options.nodeWidth || 224;
  const nodeH = options.nodeHeight || 74;
  const gapX = options.gapX || 52;
  const gapY = options.gapY || 92;
  const marginX = 76;
  const headerReserve = 128;
  const footerReserve = 74;

  const maxLayerCount = Math.max(...layers.map((l) => l.length), 1);
  const contentW = maxLayerCount * nodeW + Math.max(0, maxLayerCount - 1) * gapX;
  const totalW = Math.max(1060, contentW + marginX * 2);
  const totalH = Math.max(620, headerReserve + layers.length * nodeH + Math.max(0, layers.length - 1) * gapY + footerReserve);

  const tierBands = [];
  const defaultLayerNames = ['EDGE & CLIENT LAYER', 'APPLICATION & API LAYER', 'ASYNC / CACHE / MESSAGING', 'DATA & STORAGE LAYER', 'EXTERNAL SYSTEMS'];

  layers.forEach((layer, lIdx) => {
    const rowW = layer.length * nodeW + Math.max(0, layer.length - 1) * gapX;
    const startX = (totalW - rowW) / 2;
    const y = headerReserve + lIdx * (nodeH + gapY);

    tierBands.push({
      layer: lIdx,
      label: graph.format === 'sql'
        ? `SCHEMA LEVEL ${lIdx + 1}`
        : inferLayerBandName(layer, defaultLayerNames[lIdx] || `TIER ${lIdx + 1}`),
      x: marginX - 24,
      y: y - 22,
      width: totalW - (marginX - 24) * 2,
      height: nodeH + 38
    });

    layer.forEach((n, idx) => {
      n.x = Math.round(startX + idx * (nodeW + gapX));
      n.y = Math.round(y);
      n.width = nodeW;
      n.height = nodeH;
      n.cx = n.x + nodeW / 2;
      n.cy = n.y + nodeH / 2;
    });
  });

  // ---- Step 5: Staggered Orthogonal Rounded-Corner Edge Routing ----
  const routedEdges = [];
  const laneCounter = new Map();

  // Group outgoing/incoming ports per node to spread attachment points evenly
  const outCounts = new Map();
  const inCounts = new Map();
  for (const e of dagEdges) {
    outCounts.set(e.from, (outCounts.get(e.from) || 0) + 1);
    inCounts.set(e.to, (inCounts.get(e.to) || 0) + 1);
  }
  const outSeen = new Map();
  const inSeen = new Map();

  for (const e of dagEdges) {
    const src = nodeById.get(e.from);
    const dst = nodeById.get(e.to);

    const oIdx = outSeen.get(e.from) || 0;
    outSeen.set(e.from, oIdx + 1);
    const iIdx = inSeen.get(e.to) || 0;
    inSeen.set(e.to, iIdx + 1);

    const oTotal = outCounts.get(e.from) || 1;
    const iTotal = inCounts.get(e.to) || 1;

    const srcX = src.x + ((oIdx + 1) / (oTotal + 1)) * src.width;
    const dstX = dst.x + ((iIdx + 1) / (iTotal + 1)) * dst.width;

    const goingDown = dst.y >= src.y;
    const srcY = goingDown ? src.y + src.height : src.y;
    const dstY = goingDown ? dst.y : dst.y + dst.height;

    const channelKey = `${Math.min(src.layer, dst.layer)}-${Math.max(src.layer, dst.layer)}`;
    const lane = laneCounter.get(channelKey) || 0;
    laneCounter.set(channelKey, lane + 1);

    const midBase = goingDown
      ? src.y + src.height + gapY * 0.42
      : dst.y + dst.height + gapY * 0.58;
    const offset = ((lane % 5) - 2) * 8;
    const midY = Math.round(midBase + offset);

    let pts;
    if (Math.abs(srcX - dstX) < 4 && Math.abs(dst.layer - src.layer) === 1) {
      pts = [{ x: srcX, y: srcY }, { x: dstX, y: dstY }];
    } else if (src.layer === dst.layer) {
      const archY = src.y - 24 - (lane % 3) * 10;
      pts = [
        { x: srcX, y: src.y },
        { x: srcX, y: archY },
        { x: dstX, y: archY },
        { x: dstX, y: dst.y }
      ];
    } else {
      pts = [
        { x: srcX, y: srcY },
        { x: srcX, y: midY },
        { x: dstX, y: midY },
        { x: dstX, y: dstY }
      ];
    }

    const pathD = buildRoundedOrthogonalPath(pts, 9);
    const labelPos = pts.length === 2
      ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
      : { x: pts[1].x * 0.35 + pts[2].x * 0.65, y: pts[1].y };

    routedEdges.push({
      ...e,
      pathD,
      points: pts,
      labelPos
    });
  }

  // De-collide nearby edge pills so two labels never overlap
  for (let i = 0; i < routedEdges.length; i++) {
    for (let j = i + 1; j < routedEdges.length; j++) {
      const a = routedEdges[i].labelPos;
      const b = routedEdges[j].labelPos;
      if (Math.abs(a.y - b.y) < 18 && Math.abs(a.x - b.x) < 68) {
        b.y += 18;
      }
    }
  }

  return { width: totalW, height: totalH, layers, nodes, edges: routedEdges, tierBands };
}

function barycenter(nodeId, neighborMap, orderIndex) {
  const nbrs = neighborMap.get(nodeId) || [];
  if (nbrs.length === 0) return orderIndex.get(nodeId) ?? 0;
  let sum = 0;
  for (const id of nbrs) sum += orderIndex.get(id) ?? 0;
  return sum / nbrs.length;
}

function inferLayerBandName(layerNodes, fallback) {
  const tiers = layerNodes.map((n) => n.tier);
  if (tiers.every((t) => t === 'edge' || t === 'client')) return 'EDGE · CLIENT · GATEWAY';
  if (tiers.every((t) => t === 'data' || t === 'storage')) return 'DATA · PERSISTENCE · STORAGE';
  if (tiers.every((t) => t === 'queue' || t === 'cache')) return 'CACHE · QUEUES · ASYNC BUS';
  if (tiers.every((t) => t === 'app' || t === 'service')) return 'APPLICATION · API SERVICES';
  return fallback;
}

export function buildRoundedOrthogonalPath(pts, radius = 8) {
  if (!pts || pts.length === 0) return '';
  if (pts.length === 2) {
    return `M ${f(pts[0].x)} ${f(pts[0].y)} L ${f(pts[1].x)} ${f(pts[1].y)}`;
  }
  let d = `M ${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const v1x = p1.x - p0.x;
    const v1y = p1.y - p0.y;
    const v2x = p2.x - p1.x;
    const v2y = p2.y - p1.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 < 1 || len2 < 1) {
      d += ` L ${f(p1.x)} ${f(p1.y)}`;
      continue;
    }
    const r = Math.min(radius, len1 / 2, len2 / 2);
    const ax = p1.x - (v1x / len1) * r;
    const ay = p1.y - (v1y / len1) * r;
    const bx = p1.x + (v2x / len2) * r;
    const by = p1.y + (v2y / len2) * r;
    d += ` L ${f(ax)} ${f(ay)} Q ${f(p1.x)} ${f(p1.y)} ${f(bx)} ${f(by)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${f(last.x)} ${f(last.y)}`;
  return d;
}

function f(n) {
  return Number(n.toFixed(2));
}
