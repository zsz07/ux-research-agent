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
  const profile = await getProfile(env, user.username);
  return json({ username: user.username, schemeLib: profile.schemeLib || {} });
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
    const content = String(body.content || "").slice(0, 2000);
    const userType = String(body.userType || "").slice(0, 40);
    const situation = String(body.situation || "").slice(0, 40);
    const score = Math.max(1, Math.min(5, parseInt(body.score) || 5));
    if (!content) {
      return json({ error: "方案内容不能为空" }, 400);
    }

    const profile = await getProfile(env, user.username);
    profile.schemeLib = profile.schemeLib || {};
    const tag = `${userType}|${situation}`;
    const list = profile.schemeLib[tag] || [];
    const ts = Math.floor(Date.now() / 1000);
    const existing = list.findIndex((s) => s.content === content);
    if (existing >= 0) {
      list[existing].score = Math.max(list[existing].score, score);
      list[existing].uses = (list[existing].uses || 0) + 1;
      list[existing].lastUsed = ts;
    } else {
      list.push({ content, score, uses: 1, lastUsed: ts, ts });
    }
    list.sort((a, b) => b.score - a.score || b.uses - a.uses);
    if (list.length > 5) list.length = 5;
    profile.schemeLib[tag] = list;
    profile.updatedAt = ts;
    await env.CHAT_KV.put(`profile:${user.username}`, JSON.stringify(profile));
    return json({ ok: true, tag, count: list.length });
  } catch (e) {
    return json({ error: `保存失败: ${e.message}` }, 500);
  }
}

async function getProfile(env, username) {
  const raw = await env.CHAT_KV.get(`profile:${username}`);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}
