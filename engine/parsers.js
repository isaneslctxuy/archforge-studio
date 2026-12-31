/**
 * ArchForge Multi-Format Static Architecture Analyzer (Zero Dependencies)
 * Parses:
 *  1. Docker Compose YAML (services, depends_on, ports, image, env refs)
 *  2. SQL DDL Schema (CREATE TABLE, PKs, columns, FOREIGN KEY / REFERENCES)
 *  3. Cloudflare Wrangler JSON/JSONC (Workers, D1, KV, R2, Durable Objects, Queues, AI)
 *  4. Multi-file Source Code Imports (TS/JS/Python/Go local repo folder scan)
 *  5. Concise Architecture DSL ([Tier] Source -> [Tier] Target : Protocol)
 */

const TIER_ORDER = {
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

export function detectTierFromName(name, hint = '') {
  const s = `${name} ${hint}`.toLowerCase();
  if (/(nginx|caddy|traefik|gateway|ingress|cdn|cloudflare|web|frontend|ui|client|browser|app-ui|next|react|vue|proxy)/.test(s)) return 'edge';
  if (/(redis|memcache|kafka|rabbit|nats|sqs|queue|bull|celery|pubsub|broker|event|cron|scheduler)/.test(s)) return 'queue';
  if (/(postgres|mysql|mariadb|mongo|sqlite|clickhouse|qdrant|pinecone|supabase|d1|r2|kv|s3|minio|db|database|storage|warehouse|elastic|vector)/.test(s)) return 'data';
  return 'app';
}

export function autoParseArchitecture(rawText, mode = 'auto') {
  const text = String(rawText || '').trim();
  if (!text) return { format: 'empty', nodes: [], edges: [] };

  let resolved = mode;
  if (resolved === 'auto') {
    if (/^\s*CREATE\s+TABLE/im.test(text)) resolved = 'sql';
    else if (/^\s*services\s*:/m.test(text)) resolved = 'docker';
    else if (text.startsWith('{') && /"(d1_databases|kv_namespaces|r2_buckets|durable_objects|compatibility_date|main)"/.test(text)) resolved = 'wrangler';
    else if (/->/.test(text)) resolved = 'dsl';
    else resolved = 'dsl';
  }

  switch (resolved) {
    case 'docker': return parseDockerCompose(text);
    case 'sql': return parseSqlSchema(text);
    case 'wrangler': return parseWranglerConfig(text);
    case 'dsl':
    default:
      return parseArchDsl(text);
  }
}

/* ==================== 1. DOCKER COMPOSE YAML PARSER ==================== */
export function parseDockerCompose(yaml) {
  const lines = yaml.split(/\r?\n/);
  const services = {};
  let inServices = false;
  let currentSvc = null;
  let currentSection = null;
  let serviceIndent = -1;

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+#.*$/, '');
    if (!line.trim()) continue;
    const indent = line.match(/^(\s*)/)[1].length;
    const trimmed = line.trim();

    if (/^services\s*:/.test(trimmed) && indent === 0) {
      inServices = true;
      currentSvc = null;
      serviceIndent = -1;
      continue;
    }
    if (indent === 0 && /^[a-zA-Z0-9_-]+\s*:/.test(trimmed) && !/^services\s*:/.test(trimmed)) {
      inServices = false;
      currentSvc = null;
      continue;
    }
    if (!inServices) continue;

    if (serviceIndent === -1 && /^[a-zA-Z0-9_.-]+\s*:/.test(trimmed)) {
      serviceIndent = indent;
    }

    if (indent === serviceIndent && /^([a-zA-Z0-9_.-]+)\s*:/.test(trimmed)) {
      const name = trimmed.match(/^([a-zA-Z0-9_.-]+)\s*:/)[1];
      currentSvc = name;
      currentSection = null;
      services[name] = { id: name, image: '', ports: [], dependsOn: [], envRefs: [] };
      continue;
    }

    if (!currentSvc) continue;
    const svc = services[currentSvc];

    if (/^image\s*:\s*(.+)$/.test(trimmed)) {
      svc.image = trimmed.match(/^image\s*:\s*(.+)$/)[1].replace(/^['"]|['"]$/g, '').trim();
      currentSection = null;
    } else if (/^ports\s*:/.test(trimmed)) {
      currentSection = 'ports';
    } else if (/^depends_on\s*:/.test(trimmed)) {
      currentSection = 'depends_on';
    } else if (/^environment\s*:/.test(trimmed)) {
      currentSection = 'environment';
    } else if (/^[a-zA-Z0-9_-]+\s*:/.test(trimmed) && indent <= serviceIndent + 2) {
      currentSection = null;
    } else if (currentSection === 'ports' && trimmed.startsWith('-')) {
      svc.ports.push(trimmed.replace(/^-\s*/, '').replace(/^['"]|['"]$/g, ''));
    } else if (currentSection === 'depends_on') {
      if (trimmed.startsWith('-')) {
        svc.dependsOn.push(trimmed.replace(/^-\s*/, '').replace(/^['"]|['"]$/g, '').trim());
      } else if (/^([a-zA-Z0-9_.-]+)\s*:/.test(trimmed) && indent > serviceIndent + 2) {
        svc.dependsOn.push(trimmed.match(/^([a-zA-Z0-9_.-]+)\s*:/)[1]);
      }
    } else if (currentSection === 'environment') {
      svc.envRefs.push(trimmed);
    }
  }

  const svcNames = Object.keys(services);
  const nodes = svcNames.map((name) => {
    const s = services[name];
    const tier = detectTierFromName(name, s.image);
    const meta = [];
    if (s.image) meta.push(s.image.split('/').pop().slice(0, 26));
    if (s.ports.length) meta.push(':' + s.ports[0].split(':')[0]);
    return {
      id: name,
      label: name,
      tier,
      badge: tier.toUpperCase(),
      meta: meta.join(' · ') || 'container'
    };
  });

  const edgeSet = new Set();
  const edges = [];
  for (const name of svcNames) {
    const s = services[name];
    for (const dep of s.dependsOn) {
      if (services[dep] && dep !== name) {
        const key = `${name}->${dep}`;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          edges.push({ from: name, to: dep, label: inferEdgeProtocol(name, dep, services[dep].image) });
        }
      }
    }
    // Also detect implicit env URL references (e.g. REDIS_URL=redis://redis:6379)
    const envBlob = s.envRefs.join(' ');
    for (const other of svcNames) {
      if (other === name) continue;
      const re = new RegExp(`(://|@|=)${escapeReg(other)}([:/\\s'"]|$)`, 'i');
      if (re.test(envBlob)) {
        const key = `${name}->${other}`;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          edges.push({ from: name, to: other, label: inferEdgeProtocol(name, other, services[other].image) });
        }
      }
    }
  }

  return { format: 'docker', nodes, edges };
}

function inferEdgeProtocol(from, to, targetHint = '') {
  const t = `${to} ${targetHint}`.toLowerCase();
  if (/(postgres|mysql|mariadb|sqlite|db)/.test(t)) return 'SQL';
  if (/(redis|memcache)/.test(t)) return 'RESP';
  if (/(kafka|rabbit|nats|queue|broker)/.test(t)) return 'Pub/Sub';
  if (/(s3|minio|r2|storage)/.test(t)) return 'S3 API';
  if (/(qdrant|pinecone|vector)/.test(t)) return 'gRPC / Vec';
  return 'HTTP';
}

/* ==================== 2. SQL DDL SCHEMA (ER DIAGRAM) ==================== */
export function parseSqlSchema(sql) {
  const cleaned = sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:[`"']?\w+[`"']?\.)?[`"']?(\w+)[`"']?\s*\(([\s\S]*?)\)\s*;/gi;
  const nodes = [];
  const edges = [];
  const tableMap = new Set();

  let m;
  while ((m = tableRegex.exec(cleaned)) !== null) {
    const tableName = m[1];
    const body = m[2];
    tableMap.add(tableName);

    const cols = [];
    const lines = splitTopLevelCommas(body);
    let fkCount = 0;

    for (const rawItem of lines) {
      const item = rawItem.trim();
      if (!item) continue;

      // Table-level FOREIGN KEY (col) REFERENCES target(id)
      const fkMatch = item.match(/FOREIGN\s+KEY\s*\([`"']?(\w+)[`"']?\)\s*REFERENCES\s+(?:[`"']?\w+[`"']?\.)?[`"']?(\w+)[`"']?/i);
      if (fkMatch) {
        fkCount++;
        edges.push({ from: tableName, to: fkMatch[2], label: fkMatch[1] });
        continue;
      }
      if (/^(PRIMARY\s+KEY|UNIQUE|CONSTRAINT|INDEX|KEY|CHECK)\b/i.test(item)) {
        const refInConstraint = item.match(/REFERENCES\s+(?:[`"']?\w+[`"']?\.)?[`"']?(\w+)[`"']?/i);
        if (refInConstraint) {
          fkCount++;
          edges.push({ from: tableName, to: refInConstraint[1], label: 'FK' });
        }
        continue;
      }

      const colMatch = item.match(/^[`"']?(\w+)[`"']?\s+([a-zA-Z0-9_()]+)/);
      if (colMatch) {
        const colName = colMatch[1];
        const colType = colMatch[2].toUpperCase();
        const isPk = /PRIMARY\s+KEY/i.test(item);
        cols.push(`${isPk ? 'PK ' : ''}${colName}: ${colType}`);
        const inlineRef = item.match(/REFERENCES\s+(?:[`"']?\w+[`"']?\.)?[`"']?(\w+)[`"']?/i);
        if (inlineRef) {
          fkCount++;
          edges.push({ from: tableName, to: inlineRef[1], label: colName });
        }
      }
    }

    nodes.push({
      id: tableName,
      label: tableName,
      tier: fkCount === 0 ? 'edge' : 'data',
      badge: `${cols.length} COLS`,
      meta: cols.slice(0, 3).join(' · ')
    });
  }

  const validEdges = edges.filter((e) => tableMap.has(e.from) && tableMap.has(e.to) && e.from !== e.to);
  return { format: 'sql', nodes, edges: validEdges };
}

function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

/* ==================== 3. CLOUDFLARE WRANGLER JSON/JSONC ==================== */
export function parseWranglerConfig(raw) {
  const stripped = raw
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/,\s*([}\]])/g, '$1');
  let cfg;
  try {
    cfg = JSON.parse(stripped);
  } catch {
    return { format: 'wrangler', nodes: [], edges: [] };
  }

  const workerId = cfg.name || 'cf-worker';
  const nodes = [
    { id: 'cf-edge', label: 'Cloudflare Edge', tier: 'edge', badge: 'EDGE', meta: cfg.routes?.[0]?.pattern || 'HTTPS / Global' },
    { id: workerId, label: workerId, tier: 'app', badge: 'WORKER', meta: cfg.main || 'src/index.ts' }
  ];
  const edges = [{ from: 'cf-edge', to: workerId, label: 'fetch()' }];

  const addBinding = (id, label, tier, badge, meta, edgeLabel) => {
    nodes.push({ id, label, tier, badge, meta });
    edges.push({ from: workerId, to: id, label: edgeLabel });
  };

  for (const d1 of cfg.d1_databases || []) {
    addBinding(`d1_${d1.binding}`, d1.database_name || d1.binding, 'data', 'D1 SQL', `env.${d1.binding}`, 'SQL');
  }
  for (const kv of cfg.kv_namespaces || []) {
    addBinding(`kv_${kv.binding}`, kv.binding, 'queue', 'KV', `env.${kv.binding}`, 'Read/Write');
  }
  for (const r2 of cfg.r2_buckets || []) {
    addBinding(`r2_${r2.binding}`, r2.bucket_name || r2.binding, 'data', 'R2', `env.${r2.binding}`, 'Objects');
  }
  for (const dobj of cfg.durable_objects?.bindings || []) {
    addBinding(`do_${dobj.name}`, dobj.class_name || dobj.name, 'queue', 'DO', `env.${dobj.name}`, 'State RPC');
  }
  for (const q of cfg.queues?.producers || []) {
    addBinding(`q_${q.binding}`, q.queue || q.binding, 'queue', 'QUEUE', `env.${q.binding}`, 'Enqueue');
  }
  if (cfg.ai?.binding) {
    addBinding(`ai_${cfg.ai.binding}`, 'Workers AI', 'data', 'AI', `env.${cfg.ai.binding}`, 'Inference');
  }
  for (const svc of cfg.services || []) {
    addBinding(`svc_${svc.binding}`, svc.service || svc.binding, 'app', 'SERVICE', `env.${svc.binding}`, 'RPC');
  }

  return { format: 'wrangler', nodes, edges };
}

/* ==================== 4. LOCAL CODEBASE FOLDER IMPORT SCANNER ==================== */
export function parseCodeFiles(files, maxNodes = 24) {
  const codeExts = /\.(js|mjs|cjs|ts|tsx|jsx|py|go)$/i;
  const ignored = /(node_modules|\.git|dist|build|\.next|__pycache__|vendor|\.min\.)/i;
  const eligible = files.filter((f) => codeExts.test(f.path) && !ignored.test(f.path));

  const norm = (p) => p.replace(/\\/g, '/').replace(/^\/+/, '');
  const pathSet = new Set(eligible.map((f) => norm(f.path)));
  const fileEntries = eligible.map((f) => ({ path: norm(f.path), content: f.content || '' }));

  // Collapse to module-level if > maxNodes files
  const collapseByDir = fileEntries.length > maxNodes;
  const nodeKeyOf = (p) => {
    if (!collapseByDir) return p;
    const parts = p.split('/');
    return parts.length >= 2 ? parts.slice(0, 2).join('/') : parts[0];
  };

  const nodeMap = new Map();
  const edgeSet = new Set();
  const edges = [];

  for (const f of fileEntries) {
    const k = nodeKeyOf(f.path);
    if (!nodeMap.has(k)) {
      const base = k.split('/').pop();
      const tier = detectTierFromName(k);
      nodeMap.set(k, {
        id: k,
        label: base,
        tier,
        badge: f.path.split('.').pop().toUpperCase(),
        meta: k.includes('/') ? k.split('/').slice(0, -1).join('/') : 'root'
      });
    }
  }

  const resolveRel = (fromPath, spec) => {
    if (!spec.startsWith('.')) return null;
    const dirParts = fromPath.split('/').slice(0, -1);
    for (const seg of spec.split('/')) {
      if (seg === '.' || seg === '') continue;
      if (seg === '..') dirParts.pop();
      else dirParts.push(seg);
    }
    const base = dirParts.join('/');
    const candidates = [base, `${base}.js`, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, `${base}/index.js`, `${base}/index.ts`];
    return candidates.find((c) => pathSet.has(c)) || null;
  };

  const importRe = /(?:import\s+[\s\S]*?from\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)|from\s+(\.[a-zA-Z0-9_.]+)\s+import)/g;

  for (const f of fileEntries) {
    const fromKey = nodeKeyOf(f.path);
    let m;
    while ((m = importRe.exec(f.content)) !== null) {
      const spec = m[1] || m[2] || (m[3] ? m[3].replace(/^\./, './').replace(/\./g, '/') : '');
      const targetPath = resolveRel(f.path, spec);
      if (targetPath) {
        const toKey = nodeKeyOf(targetPath);
        if (toKey !== fromKey) {
          const ek = `${fromKey}->${toKey}`;
          if (!edgeSet.has(ek)) {
            edgeSet.add(ek);
            edges.push({ from: fromKey, to: toKey, label: 'import' });
          }
        }
      }
    }
  }

  return { format: 'codebase', nodes: Array.from(nodeMap.values()), edges };
}

/* ==================== 5. CONCISE ARCHITECTURE DSL ==================== */
export function parseArchDsl(text) {
  const nodeMap = new Map();
  const edges = [];

  const ensureNode = (rawToken) => {
    const m = rawToken.trim().match(/^(?:\[([^\]]+)\]\s*)?(.+?)(?:\s*\(([^)]+)\))?$/);
    const tierRaw = (m?.[1] || '').trim().toLowerCase();
    const label = (m?.[2] || rawToken).trim();
    const meta = (m?.[3] || '').trim();
    const id = label.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '_');
    if (!nodeMap.has(id)) {
      const tier = TIER_ORDER[tierRaw] !== undefined ? tierRaw : detectTierFromName(label, meta);
      nodeMap.set(id, {
        id,
        label,
        tier,
        badge: (tierRaw || tier).toUpperCase(),
        meta: meta || tier
      });
    } else if (meta && !nodeMap.get(id).meta) {
      nodeMap.get(id).meta = meta;
    }
    return id;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\/\/.*$/, '').trim();
    if (!line || line.startsWith('#')) continue;
    const edgeMatch = line.match(/^(.+?)\s*->\s*(.+?)(?:\s*:\s*(.+))?$/);
    if (edgeMatch) {
      const from = ensureNode(edgeMatch[1]);
      const to = ensureNode(edgeMatch[2]);
      const label = (edgeMatch[3] || '').trim();
      if (from !== to) edges.push({ from, to, label });
    } else {
      ensureNode(line);
    }
  }

  return { format: 'dsl', nodes: Array.from(nodeMap.values()), edges };
}

function escapeReg(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
