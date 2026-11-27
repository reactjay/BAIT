// Sprites connector gateway helper.
// Inside a Sprite, connectors are reached at
//   https://api.sprites.dev/v1/gateway/<provider>/<connection_id>/<path>
// with NO auth header (the gateway identifies the Sprite and injects the credential).
// Base URLs can be pinned with env vars (GATEWAY_ANTHROPIC, GATEWAY_OLLAMA, GATEWAY_TYPESAFEAI,
// GATEWAY_PINECONE, GATEWAY_AGENTMAIL ...) or discovered from /v1/gateway/list.
const LIST_URL = 'https://api.sprites.dev/v1/gateway/list';
let listCache = null;
let listAt = 0;

function collect(node, acc = []) {
  if (Array.isArray(node)) node.forEach((n) => collect(n, acc));
  else if (node && typeof node === 'object') {
    if (node.gateway_base_url) acc.push(node);
    Object.values(node).forEach((v) => collect(v, acc));
  }
  return acc;
}

export async function gatewayList() {
  if (listCache && Date.now() - listAt < 60000) return listCache;
  try {
    const r = await fetch(LIST_URL, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    listCache = collect(await r.json());
    listAt = Date.now();
  } catch (e) {
    listCache = [];
  }
  return listCache;
}

export async function gatewayBase(provider) {
  const env = process.env['GATEWAY_' + provider.toUpperCase().replace(/[^A-Z0-9]/g, '')];
  if (env) return env.replace(/\/$/, '');
  const list = await gatewayList();
  const p = provider.toLowerCase();
  const hit = list.find((e) =>
    Object.entries(e).some(([k, v]) => k !== 'usage_snippet' && typeof v === 'string' && v.toLowerCase().includes(p))
  );
  return hit ? hit.gateway_base_url.replace(/\/$/, '') : null;
}

export async function gatewayStatus() {
  const names = ['anthropic', 'gemini', 'openrouter', 'ollama', 'typesafe', 'pinecone', 'agentmail'];
  const out = {};
  for (const n of names) out[n] = Boolean(await gatewayBase(n));
  return out;
}
