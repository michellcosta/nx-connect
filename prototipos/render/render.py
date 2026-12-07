"""Renderiza a abertura do NX Connect em MP4 (1920x1080, 30 fps, com som).

Uso (da pasta SaimoPlayer):  python prototipos/render/render.py

- Quadros: abre quadros.html no Chrome headless e fotografa cada passo da
  animação (determinística, com sementes fixas).
- Som: roda a mesma síntese aprovada (Web Audio) em um OfflineAudioContext.
- Junta tudo com o ffmpeg do imageio-ffmpeg em H.264 + AAC.
"""
import os, struct, subprocess, sys, wave
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, '..', '..'))
FRAMES = os.path.join(AQUI, 'frames')
SAIDA = os.path.join(RAIZ, 'nx-connect-webos', 'abertura.mp4')
FPS = 30
DURACAO = 4.55
N = int(round(DURACAO * FPS))
SR = 48000

AUDIO_JS = r'''
async () => {
  const SR = %d, DUR = %f;
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * DUR), SR);
  const T = 0;
  const mestre = ctx.createGain(); mestre.gain.value = 0.55;
  const comp = ctx.createDynamicsCompressor(); mestre.connect(comp); comp.connect(ctx.destination);
  const tam = Math.floor(SR * 2.4), ir = ctx.createBuffer(2, tam, SR);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < tam; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / tam, 2.6); }
  const rev = ctx.createConvolver(); rev.buffer = ir;
  const revG = ctx.createGain(); revG.gain.value = 0.55; rev.connect(revG); revG.connect(mestre);
  const ruido = (dur) => { const n = Math.floor(SR * dur), b = ctx.createBuffer(1, n, SR), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; };
  const env = (g, t, a, pico, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pico, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  const osc = (tipo, f0, f1, t, a, dec, pico, reverb) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo;
    o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + a + dec);
    env(g, t, a, pico, dec); o.connect(g); g.connect(mestre); if (reverb) g.connect(rev); o.start(t); o.stop(t + a + dec + 0.1);
  };
  const sopro = (t, dur, tipo, f0, f1, q, pico, a) => {
    const n = ctx.createBufferSource(); n.buffer = ruido(dur + 0.2);
    const f = ctx.createBiquadFilter(); f.type = tipo; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); env(g, t, a, pico, dur - a);
    n.connect(f); f.connect(g); g.connect(mestre); g.connect(rev); n.start(t); n.stop(t + dur + 0.2);
  };
  osc('sine', 48, 120, T + 0.3, 1.0, 0.02, 0.22);
  sopro(T + 0.3, 1.0, 'lowpass', 120, 2600, 1, 0.25, 0.9);
  sopro(T + 0.6, 1.1, 'bandpass', 500, 5200, 4, 0.16, 0.6);
  osc('sine', 92, 34, T + 1.3, 0.005, 1.5, 0.95);
  sopro(T + 1.3, 0.5, 'highpass', 2500, 9000, 0.7, 0.35, 0.004);
  osc('triangle', 220, 110, T + 1.3, 0.005, 0.6, 0.18);
  [1568, 2093, 2349, 2794, 3136, 4186].forEach((f, k) => osc('sine', f, null, T + 1.9 + k * 0.17, 0.004, 1.4, 0.07, true));
  for (let k = 0; k < 7; k++) osc('sine', 1180 + k * 70, null, T + 2.5 + k * 0.075, 0.004, 0.09, 0.06, true);
  [220, 329.6, 440, 659.3].forEach((f) => osc('sine', f, null, T + 3.0, 0.5, 1.4, 0.055, true));
  mestre.gain.setValueAtTime(0.55, T + 3.95);
  mestre.gain.linearRampToValueAtTime(0, T + 4.5);
  const buf = await ctx.startRendering();
  const L = buf.getChannelData(0), Rr = buf.getChannelData(1), out = new Array(L.length * 2);
  for (let i = 0; i < L.length; i++) { out[2 * i] = Math.round(Math.max(-1, Math.min(1, L[i])) * 32767); out[2 * i + 1] = Math.round(Math.max(-1, Math.min(1, Rr[i])) * 32767); }
  return out;
}
''' % (SR, DURACAO)


def main():
    os.makedirs(FRAMES, exist_ok=True)
    refazer = len([f for f in os.listdir(FRAMES) if f.endswith('.png')]) != N
    if refazer:
        for f in os.listdir(FRAMES):
            os.remove(os.path.join(FRAMES, f))
    with sync_playwright() as p:
        nav = p.chromium.launch(channel='chrome', headless=True)
        pg = nav.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)
        pg.goto('file:///' + os.path.join(AQUI, 'quadros.html').replace('\\', '/'))
        pg.evaluate('window.pronto')
        for i in range(N if refazer else 0):
            pg.evaluate('window.passo(%d)' % i)
            pg.screenshot(path=os.path.join(FRAMES, 'f%04d.png' % i))
            if i % 20 == 0:
                print('quadro', i, '/', N, flush=True)
        amostras = pg.evaluate(AUDIO_JS)
        nav.close()
    wav = os.path.join(AQUI, 'som.wav')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(struct.pack('<%dh' % len(amostras), *[int(x or 0) for x in amostras]))
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [ff, '-y', '-framerate', str(FPS), '-i', os.path.join(FRAMES, 'f%04d.png'), '-i', wav,
           '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.0', '-pix_fmt', 'yuv420p',
           '-preset', 'slow', '-crf', '19', '-maxrate', '6M', '-bufsize', '12M', '-g', '30',
           '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-shortest', '-movflags', '+faststart', SAIDA]
    subprocess.check_call(cmd)
    print('gerado', SAIDA, os.path.getsize(SAIDA) // 1024, 'KB')


if __name__ == '__main__':
    sys.exit(main())
