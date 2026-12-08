#!/usr/bin/env node
/**
 * Simulador de TV LG para testar o NX Connect no navegador do notebook.
 *
 * Faz o notebook "virar uma TV" para o Controle-LG:
 *   - responde a descoberta SSDP (a TV aparece em "TVs encontradas" no celular);
 *   - fala SSAP na porta 3000 (pareamento automático, volume, lista de apps, launch);
 *   - serve o app (nx-connect-webos) em http://IP:3000/ e repassa ao navegador as ordens
 *     de launch e os botões do direcional como se fossem do controle remoto.
 *
 * Uso (da pasta SaimoPlayer):   node tools/simulador-tv.js
 * Depois: abra http://localhost:3000 no Chrome e, no celular, conecte na "TV" que aparecer.
 *
 * Sem dependências externas (só módulos do Node). Variáveis: SIM_IP, SIM_PORTA.
 */
"use strict";

const http = require("http");
const dgram = require("dgram");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

const RAIZ_APP = path.join(__dirname, "..", "nx-connect-webos");
const PORTA = parseInt(process.env.SIM_PORTA || "3000", 10);
const NX_ID = "com.nxconnect.tv";
const GUID_WS = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const UUID = crypto.createHash("md5").update(os.hostname() + "nx-sim").digest("hex")
  .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, "$1-$2-$3-$4-$5");

function ipLocal() {
  if (process.env.SIM_IP) return process.env.SIM_IP;
  const itens = [];
  const ifs = os.networkInterfaces();
  Object.keys(ifs).forEach((nome) => {
    if (/vethernet|virtual|vmware|vbox|wsl|docker|loopback/i.test(nome)) return;
    ifs[nome].forEach((a) => {
      if (a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")) itens.push(a.address);
    });
  });
  return itens.find((a) => a.startsWith("192.168.")) || itens[0] || "127.0.0.1";
}
const IP = ipLocal();

function log(...a) {
  console.log(new Date().toLocaleTimeString("pt-BR"), ...a);
}

/* ------------------------------------------------------------ WebSocket mínimo */

function enviarFrame(sock, texto) {
  const payload = Buffer.from(texto, "utf8");
  const n = payload.length;
  let cab;
  if (n < 126) cab = Buffer.from([0x81, n]);
  else if (n < 65536) cab = Buffer.from([0x81, 126, n >> 8, n & 0xff]);
  else {
    cab = Buffer.alloc(10);
    cab[0] = 0x81;
    cab[1] = 127;
    cab.writeBigUInt64BE(BigInt(n), 2);
  }
  try { sock.write(Buffer.concat([cab, payload])); } catch (e) { /* socket caiu */ }
}

/** Lê frames do cliente (mascarados) e chama aoTexto / aoFechar. */
function lerFrames(sock, aoTexto, aoFechar) {
  let buf = Buffer.alloc(0);
  let partes = [];
  sock.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = (buf[0] & 0x80) !== 0;
      const op = buf[0] & 0x0f;
      const mascara = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (buf.length < off + (mascara ? 4 : 0) + len) return;
      let dados = buf.subarray(off + (mascara ? 4 : 0), off + (mascara ? 4 : 0) + len);
      if (mascara) {
        const m = buf.subarray(off, off + 4);
        dados = Buffer.from(dados.map((b, i) => b ^ m[i % 4]));
      }
      buf = buf.subarray(off + (mascara ? 4 : 0) + len);
      if (op === 8) { try { sock.end(); } catch (e) {} aoFechar(); return; }
      if (op === 9) { try { sock.write(Buffer.concat([Buffer.from([0x8a, dados.length]), dados])); } catch (e) {} continue; }
      if (op === 1 || op === 0) {
        partes.push(dados);
        if (fin) { aoTexto(Buffer.concat(partes).toString("utf8")); partes = []; }
      }
    }
  });
  sock.on("close", aoFechar);
  sock.on("error", () => {});
}

/* ------------------------------------------------------------------- estado */

const paginas = new Set(); // navegadores abertos com o app
const clientesSsap = new Set();
const estado = { volume: 12, mudo: false, appAtivo: NX_ID };

function paraPaginas(obj) {
  const t = JSON.stringify(obj);
  paginas.forEach((s) => enviarFrame(s, t));
}

function empurrar(tipo) {
  // atualização de inscrição: mesmo id da inscrição
  clientesSsap.forEach((c) => {
    (c.inscricoes[tipo] || []).forEach((id) => {
      enviarFrame(c.sock, JSON.stringify({ type: "response", id, payload: payloadDe(tipo) }));
    });
  });
}

function payloadDe(tipo) {
  if (tipo === "volume") {
    return {
      returnValue: true,
      volumeStatus: { volume: estado.volume, muteStatus: estado.mudo },
      volume: estado.volume,
      muted: estado.mudo,
    };
  }
  return { returnValue: true, appId: estado.appAtivo };
}

const APPS = [
  { id: NX_ID, title: "NX Connect", icon: "/icon.png" },
  { id: "netflix", title: "Netflix" },
  { id: "youtube.leanback.v4", title: "YouTube" },
  { id: "com.webos.app.browser", title: "Navegador Web" },
];

/* --------------------------------------------------------------------- SSAP */

function tratarSsap(cliente, msg) {
  const { type, id, uri } = msg;
  const resp = (payload) => enviarFrame(cliente.sock, JSON.stringify({ type: "response", id, payload }));
  if (type === "register") {
    log("celular pareou (simulador aceita sem pedir PIN)");
    enviarFrame(cliente.sock, JSON.stringify({ type: "registered", id, payload: { "client-key": "simulador-nx-" + UUID } }));
    return;
  }
  if (type !== "request" && type !== "subscribe") return;
  const p = msg.payload || {};
  switch (uri) {
    case "ssap://audio/getVolume":
      if (type === "subscribe") (cliente.inscricoes.volume = cliente.inscricoes.volume || []).push(id);
      return resp(payloadDe("volume"));
    case "ssap://com.webos.applicationManager/getForegroundAppInfo":
      if (type === "subscribe") (cliente.inscricoes.app = cliente.inscricoes.app || []).push(id);
      return resp(payloadDe("app"));
    case "ssap://audio/volumeUp":
      estado.volume = Math.min(100, estado.volume + 1);
      resp({ returnValue: true });
      return empurrar("volume");
    case "ssap://audio/volumeDown":
      estado.volume = Math.max(0, estado.volume - 1);
      resp({ returnValue: true });
      return empurrar("volume");
    case "ssap://audio/setVolume":
      estado.volume = Math.max(0, Math.min(100, parseInt(p.volume, 10) || 0));
      resp({ returnValue: true });
      return empurrar("volume");
    case "ssap://audio/setMute":
      estado.mudo = !!p.mute;
      resp({ returnValue: true });
      return empurrar("volume");
    case "ssap://system/getSystemInfo":
      return resp({ returnValue: true, modelName: "SIMULADOR-NX", productName: "Simulador NX Connect" });
    case "ssap://com.webos.applicationManager/listLaunchPoints":
      return resp({ returnValue: true, launchPoints: APPS.map((a) => Object.assign({ largeIcon: a.icon || "" }, a)) });
    case "ssap://com.webos.applicationManager/launch": {
      estado.appAtivo = p.id || estado.appAtivo;
      log("launch", p.id, p.params ? JSON.stringify(p.params).slice(0, 160) : "");
      if (p.id === NX_ID && p.params) paraPaginas({ launch: p.params });
      resp({ returnValue: true, appId: p.id, launchPointId: p.id });
      return empurrar("app");
    }
    case "ssap://com.webos.service.networkinput/getPointerInputSocket":
      return resp({ returnValue: true, socketPath: "ws://" + cliente.host + "/pointer" });
    case "ssap://system/ping":
    default:
      return resp({ returnValue: true });
  }
}

/* ------------------------------------------------------------------ servidor */

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
  ".mp4": "video/mp4", ".woff": "font/woff", ".woff2": "font/woff2", ".ico": "image/x-icon",
};

const SHIM = `(function(){
  /* Simulador: finge o webOS (launchParams / webOSRelaunch) e recebe os botões do controle. */
  var ORIGEM = document.currentScript && document.currentScript.src;
  window.webOSSystem = { launchParams: "", activate: function(){}, deactivate: function(){} };
  var CODIGOS = { UP:38, DOWN:40, LEFT:37, RIGHT:39, ENTER:13, BACK:461, EXIT:27 };
  function tecla(nome) {
    var cod = CODIGOS[nome] || (/^\\d$/.test(nome) ? 48 + parseInt(nome, 10) : 0);
    if (!cod) return;
    ["keydown","keyup"].forEach(function(tipo){
      var e = new KeyboardEvent(tipo, { bubbles: true, cancelable: true, key: nome === "ENTER" ? "Enter" : nome === "BACK" ? "Back" : nome });
      Object.defineProperty(e, "keyCode", { get: function(){ return cod; } });
      Object.defineProperty(e, "which", { get: function(){ return cod; } });
      (document.activeElement || document.body).dispatchEvent(e);
    });
  }
  function ligar() {
    /* a página pode estar em outra porta (ex.: preview em :8772): o WebSocket vai para quem serviu este script */
    var host = location.host;
    try { if (ORIGEM) host = new URL(ORIGEM).host; } catch (e) {}
    var ws = new WebSocket("ws://" + host + "/__pagina");
    ws.onmessage = function(ev){
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.launch) {
        window.webOSSystem.launchParams = JSON.stringify(m.launch);
        document.dispatchEvent(new Event("webOSRelaunch"));
      } else if (m.tecla) tecla(m.tecla);
    };
    ws.onclose = function(){ setTimeout(ligar, 1500); };
  }
  ligar();
})();`;

function servirEstatico(req, res) {
  let rel = decodeURIComponent((req.url || "/").split("?")[0]);
  if (rel === "/") rel = "/index.html";
  if (rel === "/__sim.js") {
    res.writeHead(200, { "Content-Type": MIME[".js"], "Cache-Control": "no-store" });
    return res.end(SHIM);
  }
  const arq = path.normalize(path.join(RAIZ_APP, rel));
  if (!arq.startsWith(RAIZ_APP)) { res.writeHead(403); return res.end(); }
  fs.stat(arq, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end("não encontrado"); }
    const tipo = MIME[path.extname(arq).toLowerCase()] || "application/octet-stream";
    if (rel === "/index.html") {
      let html = fs.readFileSync(arq, "utf8");
      html = html.replace(/<head([^>]*)>/i, '<head$1><script src="/__sim.js"></script>');
      res.writeHead(200, { "Content-Type": tipo, "Cache-Control": "no-store" });
      return res.end(html);
    }
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
    if (range) {
      const ini = range[1] ? parseInt(range[1], 10) : 0;
      const fim = range[2] ? Math.min(parseInt(range[2], 10), st.size - 1) : st.size - 1;
      res.writeHead(206, {
        "Content-Type": tipo, "Content-Range": "bytes " + ini + "-" + fim + "/" + st.size,
        "Accept-Ranges": "bytes", "Content-Length": fim - ini + 1, "Cache-Control": "no-store",
      });
      return fs.createReadStream(arq, { start: ini, end: fim }).pipe(res);
    }
    res.writeHead(200, { "Content-Type": tipo, "Content-Length": st.size, "Accept-Ranges": "bytes", "Cache-Control": "no-store" });
    fs.createReadStream(arq).pipe(res);
  });
}

const servidor = http.createServer(servirEstatico);

servidor.on("upgrade", (req, sock) => {
  const chave = req.headers["sec-websocket-key"];
  if (!chave) { sock.destroy(); return; }
  const aceite = crypto.createHash("sha1").update(chave + GUID_WS).digest("base64");
  sock.write(
    "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
      "Sec-WebSocket-Accept: " + aceite + "\r\n\r\n",
  );
  const rota = (req.url || "/").split("?")[0];
  if (rota === "/__pagina") {
    paginas.add(sock);
    log("navegador conectado (" + paginas.size + ")");
    lerFrames(sock, () => {}, () => { paginas.delete(sock); log("navegador saiu (" + paginas.size + ")"); });
  } else if (rota === "/pointer") {
    lerFrames(sock, (t) => {
      const kv = {};
      t.split("\n").forEach((l) => { const i = l.indexOf(":"); if (i > 0) kv[l.slice(0, i)] = l.slice(i + 1); });
      if (kv.type === "button" && kv.name) paraPaginas({ tecla: kv.name });
      else if (kv.type === "click") paraPaginas({ tecla: "ENTER" });
    }, () => {});
  } else {
    const cliente = { sock, host: req.headers.host || (IP + ":" + PORTA), inscricoes: {} };
    clientesSsap.add(cliente);
    log("celular conectou (SSAP)");
    lerFrames(sock, (t) => { try { tratarSsap(cliente, JSON.parse(t)); } catch (e) { log("mensagem inválida", e.message); } },
      () => { clientesSsap.delete(cliente); log("celular desconectou"); });
  }
});

servidor.listen(PORTA, "0.0.0.0", () => {
  console.log("");
  console.log("  Simulador de TV do NX Connect");
  console.log("  Navegador (notebook):  http://localhost:" + PORTA);
  console.log("  IP da \"TV\" na rede:    " + IP + ":" + PORTA);
  console.log("  No celular: Procurar de novo -> escolha a TV " + IP + " (ou digite o IP)");
  console.log("");
});
servidor.on("error", (e) => { console.error("Erro no servidor:", e.message); process.exit(1); });

/* --------------------------------------------------------------------- SSDP */

const ssdp = dgram.createSocket({ type: "udp4", reuseAddr: true });
ssdp.on("message", (msg, rinfo) => {
  const t = msg.toString("utf8");
  if (!/^M-SEARCH/i.test(t) || !/webos-second-screen|ssdp:all|upnp:rootdevice/i.test(t)) return;
  const st = "urn:lge-com:service:webos-second-screen:1";
  const resposta =
    "HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=1800\r\nEXT:\r\n" +
    "LOCATION: http://" + IP + ":" + PORTA + "/\r\n" +
    "SERVER: Linux/4.4 UPnP/1.0 webOS/6.0 Simulador\r\n" +
    "ST: " + st + "\r\nUSN: uuid:" + UUID + "::" + st + "\r\n\r\n";
  ssdp.send(Buffer.from(resposta), rinfo.port, rinfo.address);
});
ssdp.on("error", (e) => {
  console.warn("SSDP indisponível (" + e.message + "). O celular não vai achar a TV sozinho: digite o IP " + IP + " nele.");
});
ssdp.bind(1900, "0.0.0.0", () => {
  try { ssdp.addMembership("239.255.255.250", IP); } catch (e) { console.warn("Multicast:", e.message); }
});
