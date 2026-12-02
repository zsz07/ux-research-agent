import { handleOptions, getUserFromRequest, json } from "./_lib.js";

export async function onRequestOptions() {
  return handleOptions();
}

export async function onRequestGet({ request, env }) {
  if (!env.CHAT_KV) {
    return json({ error: "存储未启用" }, 500);
  }
  const user = await getUserFromRequest(request, env);
  if (!user) {
    return json({ error: "未登录" }, 401);
  }
  try {
    const raw = await env.CHAT_KV.get(`punch:${user.username}`);
    const stats = raw ? JSON.parse(raw) : { totalHits: 0, totalSessions: 0, maxCombo: 0, lastAt: 0 };
    return json({ username: user.username, ...stats });
  } catch (e) {
    return json({ error: `读取失败: ${e.message}` }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.CHAT_KV) {
    return json({ error: "存储未启用" }, 500);
  }
  const user = await getUserFromRequest(request, env);
  if (!user) {
    return json({ error: "未登录" }, 401);
  }
  try {
    const body = await request.json();
    const hits = Math.max(0, Math.min(9999, parseInt(body.hits) || 0));
    const combo = Math.max(0, Math.min(999, parseInt(body.maxCombo) || 0));
    if (hits <= 0) {
      return json({ error: "hits 必须大于 0" }, 400);
    }

    const key = `punch:${user.username}`;
    const raw = await env.CHAT_KV.get(key);
    const prev = raw ? JSON.parse(raw) : { totalHits: 0, totalSessions: 0, maxCombo: 0, lastAt: 0 };
    const now = Math.floor(Date.now() / 1000);
    const next = {
      totalHits: prev.totalHits + hits,
      totalSessions: prev.totalSessions + 1,
      maxCombo: Math.max(prev.maxCombo, combo),
      lastAt: now,
    };
    await env.CHAT_KV.put(key, JSON.stringify(next));
    return json({ username: user.username, ...next });
  } catch (e) {
    return json({ error: `保存失败: ${e.message}` }, 500);
  }
}
