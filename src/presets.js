/**
 * ArchForge Showcase Presets (Docker Compose, SQL ER, Cloudflare Wrangler, Microservices DSL)
 */
export const ARCH_PRESETS = {
  docker_ai_saas: {
    label: 'Docker Compose · AI SaaS',
    mode: 'docker',
    themeId: 'linear_blueprint',
    title: 'Production AI SaaS Microservices Topology',
    subtitle: 'Parsed live from docker-compose.yml — zero manual box drawing',
    code: `services:
  caddy_gateway:
    image: caddy:2-alpine
    ports:
      - "443:443"
    depends_on:
      - web_app
      - api_core

  web_app:
    image: nextjs:15-alpine
    ports:
      - "3000:3000"
    depends_on:
      - api_core

  api_core:
    image: node:22-slim
    environment:
      - DATABASE_URL=postgres://postgres_db:5432/app
      - REDIS_URL=redis://redis_cache:6379
    depends_on:
      - postgres_db
      - redis_cache
      - rag_worker

  rag_worker:
    image: python:3.12-slim
    depends_on:
      - redis_cache
      - qdrant_vector
      - minio_s3

  redis_cache:
    image: redis:7-alpine

  postgres_db:
    image: postgres:16-alpine

  qdrant_vector:
    image: qdrant/qdrant:latest

  minio_s3:
    image: minio/minio:latest`
  },

  sql_saas_er: {
    label: 'SQL Schema · ER Diagram',
    mode: 'sql',
    themeId: 'swiss_spec',
    title: 'Multi-Tenant Billing & License Schema (ER)',
    subtitle: 'Parsed directly from PostgreSQL DDL — tables, keys & foreign-key topology',
    code: `CREATE TABLE organizations (
  id UUID PRIMARY KEY,
  slug TEXT NOT NULL,
  plan TEXT NOT NULL
);

CREATE TABLE users (
  id UUID PRIMARY KEY,
  org_id UUID REFERENCES organizations(id),
  email TEXT NOT NULL
);

CREATE TABLE products (
  id UUID PRIMARY KEY,
  sku TEXT NOT NULL,
  price_cents INT NOT NULL
);

CREATE TABLE orders (
  id UUID PRIMARY KEY,
  org_id UUID REFERENCES organizations(id),
  product_id UUID REFERENCES products(id),
  amount_cents INT NOT NULL
);

CREATE TABLE license_keys (
  id UUID PRIMARY KEY,
  order_id UUID REFERENCES orders(id),
  key_hash TEXT NOT NULL,
  status TEXT NOT NULL
);`
  },

  cloudflare_edge: {
    label: 'Cloudflare Workers · 宣纸图谱',
    mode: 'wrangler',
    themeId: 'guofeng_tupu',
    title: '边缘无服务器架构图谱（Cloudflare Workers）',
    subtitle: '解析 wrangler.jsonc 绑定关系 · 五色观宣纸古籍风',
    code: `{
  "name": "edge-api-router",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "routes": [{ "pattern": "api.crismon.studio/*" }],
  "d1_databases": [
    { "binding": "DB", "database_name": "core-d1-sql" }
  ],
  "kv_namespaces": [
    { "binding": "SESSIONS", "id": "kv-sessions" }
  ],
  "r2_buckets": [
    { "binding": "ASSETS", "bucket_name": "exports-r2-bucket" }
  ],
  "durable_objects": {
    "bindings": [
      { "name": "RATE_LIMITER", "class_name": "RateLimiterDO" }
    ]
  },
  "queues": {
    "producers": [
      { "binding": "JOBS", "queue": "webhook-retry-queue" }
    ]
  },
  "ai": { "binding": "AI" }
}`
  },

  dsl_agent_mesh: {
    label: 'System DSL · MCP Agent Mesh',
    mode: 'dsl',
    themeId: 'linear_blueprint',
    title: 'Autonomous MCP Agent & Monetization Mesh',
    subtitle: 'Concise architecture DSL with semantic tiers & protocol pills',
    code: `[Edge] Claude / IDE Client (MCP Host) -> [App] Local MCP Gateway (Stdio / JSON-RPC) : Tool Call
[App] Local MCP Gateway -> [App] Apify Actor Runner (REST v2) : HTTPS
[App] Local MCP Gateway -> [App] Creem Billing API (MoR USD) : x-api-key
[App] Apify Actor Runner -> [Queue] Extraction Queue (PPE $0.002/pg) : Dispatch
[Queue] Extraction Queue -> [Data] Markdown & JSON Dataset (RAG Chunks) : PushData
[App] Creem Billing API -> [Data] License Verifier VPS (CORS 204) : Webhook`
  }
};
