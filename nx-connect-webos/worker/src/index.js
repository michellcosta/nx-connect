/**
 * Proxy CORS (guiadetv, meuguia, TMDB) + ranking + EPG magro.
 *
 *   npx wrangler kv namespace create RANKING
 *   # cola o id em wrangler.toml
 *   npx wrangler deploy
 *
 * EPG: nx-conexao.pages.dev/epg.json (Action no repo Pages). KV só espelha.
 */
import { epgGet, atualizarEpg } from "./epg.js";
const ALLOW = new Set([
  "www.guiadetv.com",
  "guiadetv.com",
  "meuguia.tv",
  "www.meuguia.tv",
  "api.themoviedb.org"
]);

const UA = "Mozilla/5.0 (WebOS; SaimoTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";
const KEY = "hosts";

/* Limite por IP (melhor esforço: vale por instância do Worker). Segura
   rajadas e chute de código; não substitui Rate Limiting da Cloudflare. */
const LIMITES = new Map();
function ip(request) {
  return request.headers.get("CF-Connecting-IP") || "?";
}
function estourou(request, grupo, max, janelaMs) {
  const agora = Date.now();
  const k = grupo + ":" + ip(request);
  let b = LIMITES.get(k);
  if (!b || agora > b.ate) {
    b = { n: 0, ate: agora + janelaMs };
    LIMITES.set(k, b);
    if (LIMITES.size > 5000) {
      LIMITES.forEach(function (v, kk) {
        if (agora > v.ate) LIMITES.delete(kk);
      });
    }
  }
  b.n += 1;
  return b.n > max;
}
function muitos() {
  return json({ error: "muitas tentativas" }, 429);
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400"
  };
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...corsHeaders() }
  });
}

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch (e) {
    return "";
  }
}

function chaveTmdb(env) {
  return String((env && env.TMDB_KEY) || "").trim();
}

function pathTmdbOk(path) {
  const p = String(path || "").split("?")[0];
  return /^\/(movie|tv|search|trending|collection|company|genre|configuration)/.test(p);
}

async function tmdb(request, env) {
  if (estourou(request, "tmdb", 120, 60000)) return muitos();
  const url = new URL(request.url);
  let path = url.searchParams.get("p") || url.searchParams.get("path") || "";
  if (path.charAt(0) !== "/") path = "/" + path;
  if (!pathTmdbOk(path)) return json({ error: "path" }, 400);
  const key = chaveTmdb(env);
  if (!key) return json({ error: "sem tmdb" }, 501);
  const alvo = new URL("https://api.themoviedb.org/3" + path);
  url.searchParams.forEach((v, k) => {
    if (k === "p" || k === "path" || k === "api_key") return;
    alvo.searchParams.set(k, v);
  });
  alvo.searchParams.set("api_key", key);
  const res = await fetch(alvo.toString(), {
    headers: { "User-Agent": UA, Accept: "application/json" },
    redirect: "follow"
  });
  const headers = new Headers(corsHeaders());
  headers.set("content-type", res.headers.get("content-type") || "application/json; charset=utf-8");
  headers.set("cache-control", "public, max-age=300");
  return new Response(res.body, { status: res.status, headers });
}

async function buscarPermitido(alvo, headers) {
  /* Segue redirects na mão: cada salto tem que continuar na lista de hosts. */
  let atual = alvo;
  for (let i = 0; i < 4; i++) {
    const res = await fetch(atual.toString(), { headers, redirect: "manual" });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      let prox;
      try {
        prox = new URL(res.headers.get("location"), atual);
      } catch (e) {
        return null;
      }
      if (!ALLOW.has(prox.hostname.toLowerCase())) return null;
      if (prox.protocol !== "https:" && prox.protocol !== "http:") return null;
      atual = prox;
      continue;
    }
    return res;
  }
  return null;
}

async function proxy(request, env) {
  if (estourou(request, "proxy", 120, 60000)) return muitos();
  const u = new URL(request.url).searchParams.get("u") || "";
  const h = hostOf(u);
  if (!h || !ALLOW.has(h)) return json({ error: "host nao permitido" }, 400);
  const alvo = new URL(u);
  if (alvo.protocol !== "https:" && alvo.protocol !== "http:") {
    return json({ error: "url invalida" }, 400);
  }
  if (h === "api.themoviedb.org") {
    const key = chaveTmdb(env);
    if (!key) return json({ error: "sem tmdb" }, 501);
    if (!pathTmdbOk(alvo.pathname.replace(/^\/3/, ""))) return json({ error: "path" }, 400);
    alvo.searchParams.delete("api_key");
    alvo.searchParams.set("api_key", key);
  }
  const res = await buscarPermitido(alvo, {
    "User-Agent": UA,
    Accept: request.headers.get("Accept") || "text/html,application/json,*/*"
  });
  if (!res) return json({ error: "redirect nao permitido" }, 400);
  const headers = new Headers(corsHeaders());
  const ct = res.headers.get("content-type") || "text/plain; charset=utf-8";
  headers.set("content-type", ct);
  headers.set("cache-control", "public, max-age=300");
  return new Response(res.body, { status: res.status, headers });
}

async function lerHosts(env) {
  if (!env.RANKING) return {};
  try {
    return JSON.parse((await env.RANKING.get(KEY)) || "{}") || {};
  } catch (e) {
    return {};
  }
}

async function rankingGet(env) {
  return json({ hosts: await lerHosts(env) });
}

const HOST_OK = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/;
const MAX_HOSTS = 2000;
const MAX_CONTAGEM = 1000000;

async function rankingPost(request, env) {
  if (!env.RANKING) return json({ ok: false, error: "sem KV" }, 501);
  if (estourou(request, "rank", 30, 60000)) return muitos();
  const tam = parseInt(request.headers.get("content-length") || "0", 10);
  if (tam > 2048) return json({ error: "grande demais" }, 413);
  let corpo = {};
  try {
    corpo = await request.json();
  } catch (e) {
    return json({ error: "json" }, 400);
  }
  const type = String(corpo.type || "");
  let h = String(corpo.host || "").toLowerCase();
  if (h.indexOf("www.") === 0) h = h.slice(4);
  if (!h || !HOST_OK.test(h) || (type !== "play_ok" && type !== "source_fail")) {
    return json({ ok: true, ignored: true });
  }
  const hosts = await lerHosts(env);
  if (!hosts[h] && Object.keys(hosts).length >= MAX_HOSTS) {
    return json({ ok: true, ignored: true });
  }
  const cur = hosts[h] || { ok: 0, fail: 0 };
  if (type === "play_ok") cur.ok = Math.min(MAX_CONTAGEM, cur.ok + 1);
  else cur.fail = Math.min(MAX_CONTAGEM, cur.fail + 1);
  hosts[h] = cur;
  await env.RANKING.put(KEY, JSON.stringify(hosts));
  return json({ ok: true });
}

const PAREAR_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PAREAR_LEN = 8;

/* Aleatório de verdade (crypto), não Math.random. 256 % 32 == 0: sem viés. */
function codigoParear() {
  const b = new Uint8Array(PAREAR_LEN);
  crypto.getRandomValues(b);
  let s = "";
  for (let i = 0; i < PAREAR_LEN; i++) s += PAREAR_ABC[b[i] % PAREAR_ABC.length];
  return s;
}

function codigoOk(code) {
  return /^[A-Z0-9]{6,8}$/.test(String(code || "").toUpperCase());
}

function urlHttp(u) {
  try {
    const p = new URL(u).protocol;
    return p === "http:" || p === "https:";
  } catch (e) {
    return false;
  }
}

async function parearCriar(request, env) {
  if (!env.RANKING) return json({ error: "sem KV" }, 501);
  if (estourou(request, "pcriar", 10, 60000)) return muitos();
  for (let i = 0; i < 12; i++) {
    const code = codigoParear();
    const key = "parear:" + code;
    const existe = await env.RANKING.get(key);
    if (existe) continue;
    await env.RANKING.put(key, JSON.stringify({ pending: true }), { expirationTtl: 400 });
    return json({ code: code, expira: 360 });
  }
  return json({ error: "não criou código" }, 500);
}

async function parearLer(request, env, code) {
  if (!env.RANKING) return json({ error: "sem KV" }, 501);
  if (!codigoOk(code)) return json({ error: "código inválido ou vencido" }, 404);
  /* A TV consulta a cada 2 s (30/min); sobra folga, e chute em massa trava. */
  if (estourou(request, "pler", 60, 60000)) return muitos();
  const key = "parear:" + String(code || "").toUpperCase();
  const raw = await env.RANKING.get(key);
  if (!raw) {
    if (estourou(request, "pmiss", 15, 60000)) return muitos();
    return json({ error: "código inválido ou vencido" }, 404);
  }
  let item = {};
  try { item = JSON.parse(raw); } catch (e) { item = {}; }
  if (item.pending) return json({ pending: true, code: String(code || "").toUpperCase() });
  await env.RANKING.delete(key);
  return json(item);
}

async function parearGravar(request, env, code) {
  if (!env.RANKING) return json({ error: "sem KV" }, 501);
  if (!codigoOk(code)) return json({ error: "código inválido ou vencido" }, 404);
  if (estourou(request, "pgrav", 20, 60000)) return muitos();
  const key = "parear:" + String(code || "").toUpperCase();
  const raw = await env.RANKING.get(key);
  if (!raw) {
    /* Errar código é o sinal de chute: poucas chances por minuto. */
    if (estourou(request, "pmiss", 15, 60000)) return muitos();
    return json({ error: "código inválido ou vencido" }, 404);
  }
  let atual = {};
  try { atual = JSON.parse(raw); } catch (e) { atual = {}; }
  /* Só preenche código ainda pendente: ninguém sobrescreve o que já foi enviado. */
  if (!atual.pending) return json({ error: "código já usado" }, 409);
  let corpo = {};
  try { corpo = await request.json(); } catch (e) { return json({ error: "json" }, 400); }
  const tipo = String(corpo.tipo || "");
  if (tipo !== "xtream" && tipo !== "m3u_url" && tipo !== "m3u_txt") {
    return json({ error: "tipo inválido" }, 400);
  }
  const item = { tipo: tipo, pending: false };
  if (tipo === "xtream") {
    item.host = String(corpo.host || "").slice(0, 300);
    item.user = String(corpo.user || "").slice(0, 200);
    item.pass = String(corpo.pass || "").slice(0, 200);
    if (!item.host || !item.user) return json({ error: "dados incompletos" }, 400);
  } else if (tipo === "m3u_url") {
    item.url = String(corpo.url || "").trim().slice(0, 2000);
    if (!urlHttp(item.url)) return json({ error: "link inválido" }, 400);
  } else {
    const texto = String(corpo.texto || "");
    if (texto.length > 400000) return json({ error: "arquivo grande demais" }, 413);
    item.nome = String(corpo.nome || "lista.m3u").slice(0, 120);
    item.texto = texto;
  }
  await env.RANKING.put(key, JSON.stringify(item), { expirationTtl: 400 });
  return json({ ok: true });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    if (url.pathname === "/epg" && request.method === "GET") return epgGet(env, ctx, json);
    if (url.pathname === "/proxy" && request.method === "GET") return proxy(request, env);
    if (url.pathname === "/tmdb" && request.method === "GET") return tmdb(request, env);
    if (url.pathname === "/v1/ranking" && request.method === "GET") return rankingGet(env);
    if ((url.pathname === "/v1/event" || url.pathname === "/v1/ranking") && request.method === "POST") {
      return rankingPost(request, env);
    }
    if (url.pathname === "/v1/parear/criar" && request.method === "POST") return parearCriar(request, env);
    if (url.pathname.startsWith("/v1/parear/") && url.pathname !== "/v1/parear/criar") {
      const code = url.pathname.split("/").pop();
      if (request.method === "GET") return parearLer(request, env, code);
      if (request.method === "POST") return parearGravar(request, env, code);
    }
    return json({ ok: true, service: "saimo-webos" });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(atualizarEpg(env).catch(function () {}));
  }
};
