// Sunete generate cu WebAudio (fără fișiere). Browserul permite sunet doar după
// un gest al utilizatorului (click / tastă): intro-ul are un ecran de start care îl oferă.
const KEY = "stifyy_sfx_v1";
let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let master: AudioNode | null = null;
const keyBufs: Record<string, AudioBuffer[]> = {};

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // lanț master: compresor (ține volumul egal când se cumulează sunete) -> volum general
      const comp = ctx!.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 4;
      comp.attack.value = 0.003; comp.release.value = 0.15;
      const mg = ctx!.createGain();
      mg.gain.value = 0.95;
      comp.connect(mg); mg.connect(ctx!.destination);
      master = comp;
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

if (typeof window !== "undefined") {
  const unlock = () => { getCtx(); };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

export function isSfxOn(): boolean {
  try { return localStorage.getItem(KEY) !== "0"; } catch { return true; }
}
export function setSfxOn(v: boolean) {
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch {}
}
/** true dacă browserul lasă deja sunetul să pornească (fără gest) */
export function audioReady(): boolean {
  const c = getCtx();
  return !!c && c.state === "running";
}
export function unlockAudio() { getCtx(); }

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function running(): AudioContext | null {
  if (!isSfxOn()) return null;
  const c = getCtx();
  return c && c.state === "running" ? c : null;
}

function noise(c: AudioContext) {
  if (!noiseBuf) {
    const n = Math.floor(c.sampleRate * 0.5);
    noiseBuf = c.createBuffer(1, n, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/** O tastă mecanică sintetizată o singură dată: tranzient scurt + „thock” care coboară ușor în ton + rezonanță de carcasă. */
function synthKey(c: AudioContext, f0: number, decay: number, amp: number, seed: number): AudioBuffer {
  const sr = c.sampleRate;
  const len = Math.floor(sr * 0.13);
  const buf = c.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  let x = seed * 9301 + 49297;
  const rnd = () => { x = (x * 9301 + 49297) % 233280; return x / 233280 * 2 - 1; };
  let prev = 0, phase = 0, phase2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    // tranzient: zgomot trecut printr-un high-pass simplu, dispare în ~4ms
    const n = rnd();
    const hp = n - prev; prev = n;
    const click = hp * Math.exp(-t / 0.0035) * 0.55;
    // thock: sinus cu frecvența în scădere
    const f = f0 * (1 - 0.35 * Math.min(1, t / 0.05));
    phase += (2 * Math.PI * f) / sr;
    const thock = Math.sin(phase) * Math.exp(-t / decay) * 0.9;
    // rezonanță de plastic (mai sus, scurtă)
    phase2 += (2 * Math.PI * (f0 * 4.6)) / sr;
    const ring = Math.sin(phase2) * Math.exp(-t / 0.007) * 0.22;
    d[i] = (click + thock + ring) * amp;
  }
  // normalizează vârful ca toate tastele să aibă același nivel
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak > 0) for (let i = 0; i < len; i++) d[i] = (d[i] / peak) * 0.9;
  return buf;
}

function keyBuffers(c: AudioContext, kind: "key" | "enter" | "dot"): AudioBuffer[] {
  if (!keyBufs[kind]) {
    if (kind === "key") keyBufs[kind] = [186, 172, 200, 180].map((f, i) => synthKey(c, f, 0.02, 1, i + 1));
    else if (kind === "enter") keyBufs[kind] = [112, 104].map((f, i) => synthKey(c, f, 0.04, 1, i + 11));
    else keyBufs[kind] = [250, 236, 262].map((f, i) => synthKey(c, f, 0.014, 1, i + 21));
  }
  return keyBufs[kind];
}

let lastKey = -1;
function playKey(kind: "key" | "enter" | "dot", vol: number, rate = 1) {
  const c = running();
  if (!c) return;
  const bufs = keyBuffers(c, kind);
  let i = Math.floor(Math.random() * bufs.length);
  if (i === lastKey && bufs.length > 1) i = (i + 1) % bufs.length; // nu repeta aceeași variantă de două ori la rând
  lastKey = i;
  const src = c.createBufferSource();
  src.buffer = bufs[i];
  src.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
  const g = c.createGain();
  g.gain.value = vol * (0.92 + Math.random() * 0.16);
  src.connect(g);
  g.connect(master || c.destination);
  src.start();
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slideTo?: number) {
  const c = running();
  if (!c) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master || c.destination);
  o.start(t); o.stop(t + dur + 0.03);
}

// rafală de zgomot filtrată: baza sunetului de tastă / click
function burst(freq: number, q: number, dur: number, vol: number, when = 0, freqTo?: number) {
  const c = running();
  if (!c) return;
  const t = c.currentTime + when;
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master || c.destination);
  src.start(t, Math.random() * 0.2, dur + 0.05);
}

export const sfx = {
  /** tastă mecanică (litere) */
  tick() { playKey("key", 0.55); },
  /** punct de parolă, mai moale */
  dot() { playKey("dot", 0.4); },
  /** Enter / confirmare tastă mare */
  enter() { playKey("enter", 0.8); },
  /** hover pe folder; tonul urcă cu indexul */
  blip(i = 0) {
    // notă dintr-o gamă pentatonică: hover-ul peste foldere sună melodic, nu ca un bip
    const SCALE = [392, 440, 523, 587, 659, 784, 880, 1047, 1175];
    const f = SCALE[((i % SCALE.length) + SCALE.length) % SCALE.length];
    tone(f, 0.16, "sine", 0.05);
    tone(f * 2, 0.09, "triangle", 0.015);
  },
  whoosh() { burst(300, 0.7, 0.5, 0.12, 0, 4200); },
  click() { playKey("enter", 0.9, 1.1); tone(70, 0.14, "sine", 0.07); },
  boot() { burst(150, 0.8, 0.7, 0.1, 0, 2200); tone(110, 0.6, "sawtooth", 0.025, 0, 440); },
  grant() {
    [523, 659, 784, 1047].forEach((f, i) => { tone(f, 0.22, "triangle", 0.06, i * 0.085); tone(f * 2, 0.16, "sine", 0.02, i * 0.085); });
    burst(5000, 2, 0.4, 0.04, 0.3);
  },
  confirm() { tone(660, 0.1, "triangle", 0.06); tone(990, 0.16, "triangle", 0.06, 0.09); },
  error() { tone(200, 0.18, "sawtooth", 0.05, 0, 110); },
  /** ambient pentru fluxul de cod: bâzâit jos + beep-uri rare. Returnează funcția de oprire. */
  stream() {
    const c = running();
    if (!c) return () => {};
    const o = c.createOscillator();
    const lp = c.createBiquadFilter();
    const g = c.createGain();
    o.type = "sawtooth"; o.frequency.value = 55;
    lp.type = "lowpass"; lp.frequency.value = 220;
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.03, c.currentTime + 0.3);
    o.connect(lp); lp.connect(g); g.connect(master || c.destination);
    o.start();
    const iv = window.setInterval(() => {
      if (Math.random() < 0.55) tone(rand(1600, 4200), 0.018, "square", 0.012);
    }, 65);
    return () => {
      window.clearInterval(iv);
      try {
        g.gain.cancelScheduledValues(c.currentTime);
        g.gain.setValueAtTime(g.gain.value, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.25);
        o.stop(c.currentTime + 0.3);
      } catch {}
    };
  },
};
