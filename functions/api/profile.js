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
  const events = await getEvents(env, user.username);
  return json({ username: user.username, profile, events });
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
    const ev = await request.json();
    const ts = Math.floor(Date.now() / 1000);
    const event = {
      ts: ev.ts || ts,
      textLen: Math.max(0, Math.min(100000, parseInt(ev.textLen) || 0)),
      swearDensity: +ev.swearDensity || 0,
      emotionWordFreq: Math.max(0, parseInt(ev.emotionWordFreq) || 0),
      intensity: Math.max(0, Math.min(10, parseInt(ev.intensity) || 0)),
      userType: String(ev.userType || "").slice(0, 40),
      situation: String(ev.situation || "").slice(0, 40),
    };

    const events = await getEvents(env, user.username);
    events.push(event);
    const trimmed = events.slice(-50);
    await env.CHAT_KV.put(`events:${user.username}`, JSON.stringify(trimmed));

    const profile = await getProfile(env, user.username);
    if (event.userType) {
      profile.userTypeDist = profile.userTypeDist || {};
      profile.userTypeDist[event.userType] = (profile.userTypeDist[event.userType] || 0) + 1;
    }
    if (event.situation) {
      profile.situationDist = profile.situationDist || {};
      profile.situationDist[event.situation] = (profile.situationDist[event.situation] || 0) + 1;
    }
    profile.intensityTrend = profile.intensityTrend || [];
    profile.intensityTrend.push(event.intensity);
    if (profile.intensityTrend.length > 20) profile.intensityTrend.shift();

    profile.eventCount = (profile.eventCount || 0) + 1;
    profile.totalSwearDensity = +((profile.totalSwearDensity || 0) + event.swearDensity).toFixed(4);
    profile.totalEmotionWords = (profile.totalEmotionWords || 0) + event.emotionWordFreq;
    profile.intensitySum = (profile.intensitySum || 0) + event.intensity;
    profile.avgIntensity = +(profile.intensitySum / profile.eventCount).toFixed(2);
    profile.updatedAt = ts;

    await env.CHAT_KV.put(`profile:${user.username}`, JSON.stringify(profile));
    return json({ ok: true, profile });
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

async function getEvents(env, username) {
  const raw = await env.CHAT_KV.get(`events:${username}`);
  if (!raw) return [];
  try {
    const a = JSON.parse(raw);
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
