// LLM access. Order: Claude -> Gemini -> Ollama Cloud -> OpenRouter (all via Sprites connectors) ->
// Anthropic with a local ANTHROPIC_API_KEY (dev) -> null (callers fall back to canned text).
import Anthropic from '@anthropic-ai/sdk';
import { gatewayBase } from './gateway.js';

const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
let ollamaModel = process.env.OLLAMA_MODEL || null;

// Pick a model the Ollama Cloud account can actually use (prefers gpt-oss).
async function pickOllamaModel(base) {
  if (ollamaModel) return ollamaModel;
  try {
    const r = await fetch(base + '/api/tags', { signal: AbortSignal.timeout(8000) });
    const names = ((await r.json())?.models || []).map((m) => m.name || m.model).filter(Boolean);
    ollamaModel = names.find((n) => /gpt-oss:20b/.test(n)) || names.find((n) => /gpt-oss/.test(n)) || names[0] || 'gpt-oss:20b';
  } catch {
    ollamaModel = 'gpt-oss:20b';
  }
  return ollamaModel;
}

// Gemini: prefer a current "flash" model that supports generateContent (free tier friendly).
let geminiModel = process.env.GEMINI_MODEL || null;
async function pickGeminiModel(base) {
  if (geminiModel) return geminiModel;
  try {
    const r = await fetch(base + '/v1beta/models?pageSize=200', { signal: AbortSignal.timeout(8000) });
    const ms = ((await r.json())?.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));
    geminiModel =
      ms.find((n) => /^gemini-flash-latest$/.test(n)) ||
      ms.find((n) => /flash/.test(n) && !/lite|image|tts|live|exp/.test(n)) ||
      ms[0] ||
      'gemini-flash-latest';
  } catch {
    geminiModel = 'gemini-flash-latest';
  }
  return geminiModel;
}

// OpenRouter: find the chat path the gateway expects and a free model.
let orChoice = process.env.OPENROUTER_MODEL ? { path: '/api/v1/chat/completions', model: process.env.OPENROUTER_MODEL } : null;
async function pickOpenRouter(base) {
  if (orChoice) return orChoice;
  for (const prefix of ['/api/v1', '/v1', '']) {
    try {
      const r = await fetch(base + prefix + '/models', { signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      const data = (await r.json())?.data || [];
      const free = data.filter(
        (m) => m.id?.endsWith(':free') || (m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0)
      );
      const pick = free.find((m) => /llama|gemma|mistral|qwen|deepseek/i.test(m.id)) || free[0];
      orChoice = { path: prefix + '/chat/completions', model: pick?.id || 'openrouter/auto' };
      return orChoice;
    } catch {}
  }
  orChoice = { path: '/api/v1/chat/completions', model: 'openrouter/auto' };
  return orChoice;
}

async function viaClaude(client, system, user, maxTokens) {
  const msg = await client.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: maxTokens,
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: user }],
  });
  if (msg.stop_reason === 'refusal') return null;
  return (
    msg.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim() || null
  );
}

// Which provider last answered (shown on the page so it never over-claims).
export const aiHealth = { last_ok: null, last_errors: [] };

export async function chat(system, user, opts = {}) {
  const res = await chatInner(system, user, opts);
  if (res) aiHealth.last_ok = res.provider.replace(/ via Sprites connector| \(local key\)/, '');
  return res;
}

async function chatInner(system, user, { maxTokens = 2000 } = {}) {
  const tried = [];
  const anthropicGw = await gatewayBase('anthropic');
  if (anthropicGw) {
    try {
      // The gateway injects the real key; the SDK just needs a placeholder value.
      const client = new Anthropic({ baseURL: anthropicGw, apiKey: 'sprites-gateway' });
      const text = await viaClaude(client, system, user, maxTokens);
      if (text) return { text, provider: 'Claude via Sprites connector' };
    } catch (e) {
      tried.push('anthropic-gw: ' + e.message);
    }
  }
  const geminiGw = (await gatewayBase('gemini')) || (await gatewayBase('google'));
  if (geminiGw) {
    try {
      const model = await pickGeminiModel(geminiGw);
      const call = (gen) =>
        fetch(`${geminiGw}/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: user }] }],
            generationConfig: gen,
          }),
          signal: AbortSignal.timeout(60000),
        });
      // Thinking off is much faster; some models refuse that setting, so fall back.
      let r = await call({ maxOutputTokens: maxTokens, thinkingConfig: { thinkingBudget: 0 } });
      if (r.status === 400) r = await call({ maxOutputTokens: maxTokens });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + JSON.stringify(j).slice(0, 200));
      const text = (j?.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || '')
        .join('')
        .trim();
      if (text) return { text, provider: `Gemini (${model}) via Sprites connector` };
    } catch (e) {
      tried.push('gemini-gw: ' + e.message);
    }
  }
  const ollamaGw = await gatewayBase('ollama');
  if (ollamaGw) {
    try {
      const model = await pickOllamaModel(ollamaGw);
      const r = await fetch(ollamaGw + '/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
        signal: AbortSignal.timeout(60000),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const text = j?.message?.content?.trim();
      if (text) return { text, provider: `Ollama Cloud (${model}) via Sprites connector` };
    } catch (e) {
      tried.push('ollama-gw: ' + e.message);
    }
  }
  const orGw = await gatewayBase('openrouter');
  if (orGw) {
    try {
      const { path, model } = await pickOpenRouter(orGw);
      const r = await fetch(orGw + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
        signal: AbortSignal.timeout(60000),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + JSON.stringify(j).slice(0, 200));
      const text = j?.choices?.[0]?.message?.content?.trim();
      if (text) return { text, provider: `OpenRouter (${model}) via Sprites connector` };
    } catch (e) {
      tried.push('openrouter-gw: ' + e.message);
    }
  }
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const text = await viaClaude(new Anthropic(), system, user, maxTokens);
      if (text) return { text, provider: 'Claude (local key)' };
    } catch (e) {
      tried.push('anthropic-local: ' + e.message);
    }
  }
  if (tried.length) {
    aiHealth.last_errors = tried.map((t) => t.slice(0, 160));
    console.warn('[llm] all providers failed:', tried.join(' | '));
  }
  return null;
}
