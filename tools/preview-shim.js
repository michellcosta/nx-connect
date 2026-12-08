/* So no preview do localhost (nunca vai no IPK). Troca qualquer stream por videos de exemplo
 * com CORS liberado, para ver o player/OSD funcionando sem depender do servidor IPTV.
 * Ligue com ?teste=1 na URL. Ao vivo -> HLS de exemplo (hls.js); filme/serie -> MP4 de exemplo. */
(function () {
  if (location.search.indexOf('teste=1') === -1) return;
  var HLS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';
  var MP4 = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';
  function nosso(u) { return !u || /^(blob:|data:)/.test(u) || u === HLS || u === MP4; }
  /* o app manda os streams por /api/proxy?url=... (Worker que nao existe no localhost): vai direto */
  function semProxy(u) {
    var m = /\/api\/proxy\?url=([^&]+)/.exec(String(u));
    return m ? decodeURIComponent(m[1]) : u;
  }
  var xo = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { arguments[1] = semProxy(u); return xo.apply(this, arguments); };
  var ff = window.fetch;
  if (ff) window.fetch = function (u, o) { return ff.call(this, typeof u === 'string' ? semProxy(u) : u, o); };
  var d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
  Object.defineProperty(HTMLMediaElement.prototype, 'src', {
    get: d.get,
    set: function (u) { d.set.call(this, nosso(String(u || '')) ? u : MP4); }
  });
  var t = setInterval(function () {
    if (!window.Hls || !Hls.prototype || Hls.prototype.__shim) return;
    var o = Hls.prototype.loadSource;
    Hls.prototype.loadSource = function (u) { return o.call(this, nosso(u) ? u : HLS); };
    Hls.prototype.__shim = 1;
    clearInterval(t);
  }, 200);
  var b = document.createElement('div');
  b.textContent = 'MODO TESTE: streams trocados por video de exemplo';
  b.style.cssText = 'position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:99999;background:#e5484d;color:#fff;font:700 14px sans-serif;padding:3px 12px;border-radius:12px;pointer-events:none';
  document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(b); });
})();
