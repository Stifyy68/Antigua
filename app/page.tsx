"use client";

import React, { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";

/** Types */
type Market = "BURSA" | "CRYPTO";
type Tab = "TRADING" | "SIMULARE" | "SETTINGS";

type TxType =
  | "PROCESS_START"
  | "PROCESS_COMPLETE"
  | "WITHDRAW_EARLY"
  | "BANK_TRANSFER"
  | "CASH_OUT"
  | "DIRTY_RETURN";

type Tx = {
  id: string;
  ts: number;
  type: TxType;
  market?: Market;
  amountDirty?: number;
  amountClean?: number;
  note?: string;
};

/** —— SETTINGS schimbat la intervale întregi —— */
type Settings = {
  bursaMin: number;   // %
  bursaMax: number;   // %
  cryptoMin: number;  // %
  cryptoMax: number;  // %
};

const SETTINGS_KEY = "stifyy_settings_range_v2";

/** Helpers */
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const randInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

/** Tweened numbers for premium feel */
function useTweenedNumber(value: number, duration = 450) {
  const [display, setDisplay] = useState(value);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    const from = display;
    if (Math.abs(value - from) < 0.5) {
      setDisplay(value);
      return;
    }
    const d = Math.max(120, duration);
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / d);
      const e = 1 - Math.pow(1 - p, 3); // easeOutCubic
      setDisplay(from + (value - from) * e);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return display;
}

const loadSettings = (): Settings => {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<Settings>;
      const s: Settings = {
        bursaMin: clamp(Math.round(v.bursaMin ?? 29), 0, 100),
        bursaMax: clamp(Math.round(v.bursaMax ?? 32), 0, 100),
        cryptoMin: clamp(Math.round(v.cryptoMin ?? 20), 0, 100),
        cryptoMax: clamp(Math.round(v.cryptoMax ?? 40), 0, 100),
      };
      if (s.bursaMin > s.bursaMax) [s.bursaMin, s.bursaMax] = [s.bursaMax, s.bursaMin];
      if (s.cryptoMin > s.cryptoMax) [s.cryptoMin, s.cryptoMax] = [s.cryptoMax, s.cryptoMin];
      return s;
    }
  } catch {}
  // implicit
  return { bursaMin: 29, bursaMax: 32, cryptoMin: 20, cryptoMax: 40 };
};
const saveSettings = (s: Settings) => {
  const norm = { ...s };
  norm.bursaMin = clamp(Math.round(norm.bursaMin), 0, 100);
  norm.bursaMax = clamp(Math.round(norm.bursaMax), 0, 100);
  norm.cryptoMin = clamp(Math.round(norm.cryptoMin), 0, 100);
  norm.cryptoMax = clamp(Math.round(norm.cryptoMax), 0, 100);
  if (norm.bursaMin > norm.bursaMax) [norm.bursaMin, norm.bursaMax] = [norm.bursaMax, norm.bursaMin];
  if (norm.cryptoMin > norm.cryptoMax) [norm.cryptoMin, norm.cryptoMax] = [norm.cryptoMax, norm.cryptoMin];
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(norm));
};

/* =========================
   Intro Auto-Login Overlay
   ========================= */
type IntroPhase = "idle" | "typingUser" | "typingPass" | "connecting" | "verifying" | "granted" | "done";

function IntroLogin({
  username = "Stifyy Wade",
  showOnce = false,            // ALWAYS play on refresh by default (you can flip to true if needed)
  storageKey = "stifyy_intro_seen_v2",
  forcePlay = false,
  onFinish,
}: {
  username?: string;
  showOnce?: boolean;
  storageKey?: string;
  forcePlay?: boolean;
  onFinish?: () => void;
}) {
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<IntroPhase>("idle");
  const [typedUser, setTypedUser] = useState("");
  const [passLen, setPassLen] = useState(0);
  const [status, setStatus] = useState<"" | "Connecting…" | "Verifying…" | "Access Granted">("");
  const [caretInUser, setCaretInUser] = useState(true);

  const timeouts = useRef<number[]>([]);
  const reduceMotion = typeof window !== "undefined" &&
    "matchMedia" in window &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clearAll = () => {
    timeouts.current.forEach((id) => window.clearTimeout(id));
    timeouts.current = [];
  };

  const skip = () => {
    clearAll();
    setPhase("done");
    if (showOnce) {
      try { localStorage.setItem(storageKey, "1"); } catch {}
    }
    setActive(false);
    onFinish?.();
  };

  useEffect(() => {
    // Decide to show
    if (forcePlay) {
      setActive(true);
    } else if (showOnce) {
      try {
        const seen = localStorage.getItem(storageKey) === "1";
        if (!seen) setActive(true);
        else onFinish?.();
      } catch {
        setActive(true);
      }
    } else {
      // always show on refresh
      setActive(true);
    }

    // Keyboard skip
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "s" || k === "enter" || k === "escape") skip();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!active) return;

    if (reduceMotion) {
      setTypedUser(username);
      setPassLen(10);
      setStatus("Access Granted");
      const id = window.setTimeout(() => skip(), 300);
      timeouts.current.push(id as unknown as number);
      return;
    }

    setPhase("typingUser");
    setCaretInUser(true);

    const text = username;
    let i = 0;

    const typeUser = () => {
      if (i < text.length) {
        // Slower typing: 80–180ms per char (previously ~40–110ms)
        const jitter = 80 + Math.random() * 100;
        const id = window.setTimeout(() => {
          // one tiny hiccup
          if (i === Math.floor(text.length * 0.6) && Math.random() < 0.6) {
            setTypedUser((p) => p + text[i]); i++;
            const id2 = window.setTimeout(() => {
              setTypedUser((p) => p.slice(0, -1));
              const id3 = window.setTimeout(() => {
                setTypedUser((p) => p + text[i - 1]);
                typeUser();
              }, 100); // a bit slower
              timeouts.current.push(id3 as unknown as number);
            }, 110);
            timeouts.current.push(id2 as unknown as number);
          } else {
            setTypedUser((p) => p + text[i]); i++;
            typeUser();
          }
        }, jitter);
        timeouts.current.push(id as unknown as number);
      } else {
        // Password
        setPhase("typingPass");
        setCaretInUser(false);
        let p = 0;
        const total = 12 + Math.floor(Math.random() * 4); // 12–15 bullets
        const typePass = () => {
          if (p < total) {
            // Slower bullets: 60–100ms (previously ~28–58ms)
            const id = window.setTimeout(() => {
              setPassLen(p + 1); p++; typePass();
            }, 60 + Math.random() * 40);
            timeouts.current.push(id as unknown as number);
          } else {
            // Status flow (same)
            setPhase("connecting"); setStatus("Connecting…");
            const idA = window.setTimeout(() => {
              setPhase("verifying"); setStatus("Verifying…");
              const idB = window.setTimeout(() => {
                setPhase("granted"); setStatus("Access Granted");
                const idC = window.setTimeout(() => {
                  setPhase("done");
                  if (showOnce) { try { localStorage.setItem(storageKey, "1"); } catch {} }
                  setActive(false);
                  onFinish?.();
                }, 650);
                timeouts.current.push(idC as unknown as number);
              }, 380);
              timeouts.current.push(idB as unknown as number);
            }, 400);
            timeouts.current.push(idA as unknown as number);
          }
        };
        typePass();
      }
    };

    typeUser();
    return clearAll;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  if (!active) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Auto Login Cinematic"
      onClick={skip}
      style={introStyles.backdrop}
    >
      <style>{introCss}</style>

      <div style={introStyles.hud}>
        <span style={{ opacity: 0.9 }}>Init boot · build 1.0.3 · europe-west4</span>
        <span style={{ opacity: 0.6 }}>· Press S to skip</span>
      </div>

      <div style={introStyles.shell} className="intro-card gradient-line">
        <div style={introStyles.headerRow}>
          <div style={introStyles.logo}>¥</div>
          <div style={introStyles.title}>Stifyy Core Node</div>
        </div>

        <div style={{ height: 10 }} />

        <label style={introStyles.label}>Utilizator</label>
        <div style={introStyles.inputShell}>
          <span style={introStyles.inputText} className="mono">{typedUser}</span>
          {caretInUser && <span className="caret" />}
        </div>

        <div style={{ height: 10 }} />

        <label style={introStyles.label}>Parolă</label>
        <div style={introStyles.inputShell}>
          <span style={introStyles.inputText} className="mono">
            {passLen > 0 ? "•".repeat(passLen) : ""}
          </span>
          {!caretInUser && <span className="caret" />}
        </div>

        <div style={{ height: 14 }} />

        <button type="button" style={introStyles.loginBtn} className="btn-sheen">
          Log In
        </button>

        <div style={{ height: 12 }} />

        <div aria-live="polite" className={`status ${phase === "granted" ? "granted" : ""}`}>
          {status}
        </div>

        {phase === "granted" && <div className="scanline">Access Granted</div>}
      </div>
    </div>
  );
}

const introStyles: Record<string, React.CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background:
      "radial-gradient(80% 60% at 20% 10%, rgba(99,102,241,0.22), transparent 60%), radial-gradient(80% 60% at 80% 90%, rgba(14,165,233,0.18), transparent 60%), rgba(2,6,23,0.92)",
    zIndex: 9999,
    display: "grid",
    placeItems: "center",
    cursor: "pointer",
  },
  hud: {
    position: "fixed",
    top: 12,
    left: 12,
    fontSize: 12,
    color: "#9fb3c8",
    display: "flex",
    gap: 8,
    userSelect: "none",
    pointerEvents: "none",
    fontFamily:
      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
  shell: {
    width: 440,
    maxWidth: "92vw",
    background: "rgba(7,16,41,0.88)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 14,
    padding: 16,
    boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
    backdropFilter: "blur(6px)",
    position: "relative",
  },
  headerRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 10,
    background: "#10b981",
    display: "grid",
    placeItems: "center",
    color: "#012018",
    fontWeight: 900,
    boxShadow: "0 8px 20px rgba(16,185,129,0.25), inset 0 1px 0 rgba(255,255,255,0.25)",
  },
  title: {
    fontWeight: 800,
    color: "#cfe9df",
    fontSize: 18,
    letterSpacing: 0.3,
  },
  label: {
    color: "#cbd5e1",
    fontSize: 12,
    userSelect: "none",
  },
  inputShell: {
    height: 40,
    borderRadius: 10,
    background: "#0b1734",
    border: "1px solid rgba(255,255,255,0.08)",
    display: "flex",
    alignItems: "center",
    padding: "0 12px",
    position: "relative",
    overflow: "hidden",
  },
  inputText: {
    color: "#e6edf3",
    fontSize: 14,
    letterSpacing: 0.1,
  },
  loginBtn: {
    height: 42,
    width: "100%",
    borderRadius: 10,
    background: "linear-gradient(135deg, #0ea5a4, #22c55e, #6366f1)",
    border: "0",
    color: "white",
    fontWeight: 800,
    letterSpacing: 0.4,
    cursor: "pointer",
    boxShadow: "0 8px 22px rgba(0,0,0,0.35)",
  },
};

const introCss = `
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace; }

  .caret {
    width: 10px; height: 18px; margin-left: 6px; border-radius: 2px;
    background: linear-gradient(180deg, rgba(99,102,241,0.9), rgba(14,165,233,0.9));
    filter: drop-shadow(0 0 6px rgba(14,165,233,0.6));
    animation: caretBlink 0.55s step-end infinite;
  }
  @keyframes caretBlink { 50% { opacity: 0; } }

  .gradient-line::before {
    content: ""; position: absolute; inset: 0;
    border-radius: 14px; padding: 1px;
    background: linear-gradient(135deg, rgba(99,102,241,0.35), rgba(20,184,166,0.35), rgba(14,165,233,0.35));
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor; mask-composite: exclude;
    pointer-events: none;
  }

  .btn-sheen { position: relative; overflow: hidden; }
  .btn-sheen::after {
    content:""; position:absolute; inset:0;
    background: linear-gradient(120deg, rgba(255,255,255,0.18), transparent 40%, rgba(255,255,255,0.18) 60%, transparent 100%);
    background-size: 200% 100%; transform: translateX(-30%);
    opacity: 0; transition: opacity .2s ease, transform .6s ease;
    pointer-events:none;
  }
  .btn-sheen:hover::after { opacity: 1; transform: translateX(10%); }

  .status {
    color: #9fb3c8; font-size: 12.5px; user-select: none;
    text-shadow: 0 1px 0 rgba(0,0,0,0.4);
  }
  .status.granted {
    color: #34d399;
    text-shadow: 0 0 10px rgba(52,211,153,0.35), 0 0 2px rgba(0,0,0,0.4);
  }

  .scanline {
    position: absolute; inset: 10px; border-radius: 10px;
    display: grid; place-items: center; font-weight: 900; letter-spacing: 1px;
    color: #d9ffe9; text-shadow:
      0 0 12px rgba(34,197,94,0.6),
      -1px 0 rgba(34,197,94,0.4),
      1px 0 rgba(14,165,233,0.4);
    mix-blend-mode: screen;
    pointer-events: none;
    animation: grantedPop .35s ease-out both;
  }
  @keyframes grantedPop {
    from { transform: scale(0.98); opacity: 0; filter: blur(2px) saturate(1.15); }
    to   { transform: scale(1);    opacity: 1; filter: blur(0)   saturate(1); }
  }
`;

/* ======================
   Greeting Toast (Hello)
   ====================== */
function GreetingToast({
  name = "Mr Stifyy",
  sub = "Welcome Back",
  duration = 3200,
}: {
  name?: string;
  sub?: string;
  duration?: number;
}) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setShow(false), duration);
    return () => window.clearTimeout(id);
  }, [duration]);

  if (!show) return null;

  return (
    <div style={toastOuter}>
      <style>{toastCss}</style>
      <div style={toastCard} className="toast">
        <div style={toastLine1}>Hello {name}</div>
        <div style={toastLine2}>{sub}</div>
      </div>
    </div>
  );
}
const toastOuter: React.CSSProperties = {
  position: "fixed",
  top: 18,
  right: 18,
  zIndex: 60000,
  pointerEvents: "none",
};
const toastCard: React.CSSProperties = {
  background: "linear-gradient(180deg, rgba(11,23,52,0.95), rgba(7,16,41,0.95))",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 12,
  padding: "12px 14px",
  minWidth: 240,
  boxShadow: "0 10px 26px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.04)",
  backdropFilter: "blur(6px)",
};
const toastLine1: React.CSSProperties = {
  color: "#cfe9df",
  fontWeight: 900,
  letterSpacing: 0.3,
  fontSize: 16,
  textShadow: "0 0 10px rgba(52,211,153,0.25)",
};
const toastLine2: React.CSSProperties = {
  color: "#9fb3c8",
  fontWeight: 600,
  marginTop: 2,
  letterSpacing: 0.2,
  fontSize: 13,
};
const toastCss = `
.toast { animation: toastIn .35s ease-out both; }
@keyframes toastIn { from { transform: translateY(-8px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
`;

/* ======================
   Pagina principală
   ====================== */
export default function Page() {
  /** Intro cinematic + greeting */
  const [showIntro, setShowIntro] = useState(true);
  const [forceIntro, setForceIntro] = useState(false);
  const [showGreeting, setShowGreeting] = useState(false);
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      setForceIntro(q.has("intro"));
    } catch {}
  }, []);

  /** WALLET */
  const [dirtyMoney, setDirtyMoney] = useState<number>(10_000_000);
  const [cleanMoney, setCleanMoney] = useState<number>(0);
  const [bankBalance, setBankBalance] = useState<number>(0);

  // Premium: animate displayed numbers
  const tDirty = useTweenedNumber(dirtyMoney);
  const tClean = useTweenedNumber(cleanMoney);
  const tBank = useTweenedNumber(bankBalance);

  /** SETTINGS (intervale întregi) */
  const [settings, setSettings] = useState<Settings>({ bursaMin: 29, bursaMax: 32, cryptoMin: 20, cryptoMax: 40 });
  useEffect(() => { setSettings(loadSettings()); }, []);

  /** UI */
  const [tab, setTab] = useState<Tab>("TRADING");

  /** TRADING STATE */
  const [market, setMarket] = useState<Market>("CRYPTO"); // default CRYPTO
  const [amount, setAmount] = useState<number>(1_000_000); // default 1M
  const [daySeconds, setDaySeconds] = useState<number>(10); // 1 „zi” = 10s
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [hash, setHash] = useState<string>("");

  // pierdere aleasă RANDOM ÎNTREAGĂ pe sesiune — salvată și ca fracție
  const chosenLossPctRef = useRef<number>(0); // întreg %
  const lossFixedRef = useRef<number>(0);     // fracție 0..1
  const processedFracRef = useRef<number>(0);

  // timer (resume corect)
  const baseStartMsRef = useRef<number>(0);

  // chart
  const [candles, setCandles] = useState<{ t: number; open: number; high: number; low: number; close: number }[]>([]);
  const rafRef = useRef<number | null>(null);

  /** TRANSACTIONS */
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const pushTx = (tx: Tx) => setTransactions((t) => [tx, ...t].slice(0, 300));

  /** PAYOUT MODAL */
  const [payoutModal, setPayoutModal] = useState<{
    visible: boolean;
    mode: "FINAL" | "EARLY";
    cleanAmount: number;
    dirtyReturn: number;
    feeTransfer: number;
    feeDirtyReturn?: number;
  }>({ visible: false, mode: "FINAL", cleanAmount: 0, dirtyReturn: 0, feeTransfer: 0, feeDirtyReturn: 0 });

  // PREVINE MULTI-CLICK în pop-up
  const [modalBusy, setModalBusy] = useState<boolean>(false);

  /** UTILS */
  const fmt = (n: number) =>
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : n.toFixed(2);

  /** Intervalele curente */
  const rangeFor = (m: Market) =>
    m === "BURSA"
      ? { min: settings.bursaMin, max: settings.bursaMax }
      : { min: settings.cryptoMin, max: settings.cryptoMax };

  /** CANDLE GENERATOR */
  const nextCandle = (prev: any, marketSel: Market) => {
    const base = prev ? prev.close : 80;
    const vol = marketSel === "BURSA" ? 0.6 : 1.6;
    const delta = (Math.random() - 0.5) * 2 * vol;
    const open = base;
    const close = clamp(open + delta, 60, 100);
    const wick = Math.abs(delta) + Math.random() * (vol * 0.6);
    const high = clamp(Math.max(open, close) + Math.random() * wick, 60, 100);
    const low = clamp(Math.min(open, close) - Math.random() * wick, 60, 100);
    const tPlot = processedFracRef.current * 100;
    return { t: tPlot, open, high, low, close };
  };

  /** CHART (canvas) */
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawChart = () => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;
    const W = cvs.width;
    const H = cvs.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#061021";
    ctx.fillRect(0, 0, W, H);

    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    for (let i = 1; i < 6; i++) {
      const y = (H * i) / 6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    if (!candles.length) return;

    const pad = 14;
    const plotW = W - pad * 2;
    const candleW = Math.max(3, Math.min(16, plotW / Math.max(25, candles.length)));
    const gap = 2;

    const valToY = (v: number) => {
      const min = 60, max = 100;
      const p = (v - min) / (max - min);
      return H - p * H;
    };

    candles.forEach((c, i) => {
      const x = pad + i * (candleW + gap);
      const yO = valToY(c.open);
      const yC = valToY(c.close);
      const yH = valToY(c.high);
      const yL = valToY(c.low);
      const bullish = c.close >= c.open;

      // wick
      ctx.strokeStyle = "rgba(255,255,255,0.2)";
      ctx.beginPath();
      ctx.moveTo(x + candleW / 2, yH);
      ctx.lineTo(x + candleW / 2, yL);
      ctx.stroke();

      // body
      ctx.fillStyle = bullish ? "#16a34a" : "#ef4444";
      const top = Math.min(yO, yC);
      const height = Math.max(2, Math.abs(yC - yO));
      ctx.fillRect(x, top, candleW, height);
      ctx.strokeStyle = "rgba(0,0,0,0.3)";
      ctx.strokeRect(x, top, candleW, height);
    });

    // progress (în canvas — pentru continuitate vizuală)
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(0, H - 6, (W * progressPct) / 100, 6);
  };

  useEffect(() => {
    drawChart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, progressPct, market]);

  /** LOOP: doar progres (loss rămâne cel ales) */
  useEffect(() => {
    if (!isRunning) return;

    const totalMs = daySeconds * 1000;
    baseStartMsRef.current = performance.now() - processedFracRef.current * totalMs;

    const tick = () => {
      const now = performance.now();
      const elapsed = now - baseStartMsRef.current;
      const frac = clamp(elapsed / totalMs, 0, 1);

      processedFracRef.current = frac;
      setProgressPct(frac * 100);

      // candles „însuflețite”
      if (!candles.length || Math.random() < 0.7) {
        setCandles((prev) => [...prev, nextCandle(prev[prev.length - 1] || null, market)].slice(-160));
      }

      if (frac < 1 && isRunning) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        openPayoutModalFinal(); // 100%
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, daySeconds, market]);

  /** ACTIONS */
  const startProcess = () => {
    if (isRunning) return;
    if (amount <= 0) return alert("Introdu o sumă pozitivă.");
    if (amount > dirtyMoney) return alert("Nu ai suficienți bani murdari.");

    // REȚINEM BANII LA START (escrow)
    setDirtyMoney((d) => d - amount);

    // Alege RANDOM ÎNTREG din intervalul pieței și păstrează pe toată sesiunea
    const { min, max } = rangeFor(market);
    const chosen = randInt(Math.min(min, max), Math.max(min, max));
    chosenLossPctRef.current = chosen;
    lossFixedRef.current = chosen / 100;

    setHash(uuidv4().replace(/-/g, "") + Math.random().toString(36).slice(2));
    setCandles([{ t: 0, open: 80, high: 82, low: 78, close: 80 }]);
    processedFracRef.current = 0;

    setProgressPct(0);
    setIsRunning(true);

    // Notă start: Rata Conversie (inversă) = pierderea aleasă (nu 100 - pierdere)
    pushTx({
      id: uuidv4(),
      ts: Date.now(),
      type: "PROCESS_START",
      market,
      amountDirty: amount,
      note: `Start procesare ${market} — reținut $${fmt(amount)} din Murdari. Rata Conversie: ${chosen}%.`,
    });
  };

  const openPayoutModalEarly = () => {
    const frac = processedFracRef.current;
    const loss = lossFixedRef.current;
    const processed = amount * frac;
    const cleanProcessed = processed * (1 - loss);
    const unprocessed = amount - processed;
    const dirtyReturn = unprocessed * 0.96;      // după -4%
    const feeDirtyReturn = unprocessed * 0.04;   // pierderea pe murdar
    const feeTransfer = cleanProcessed * 0.04;   // dacă alegi bancă

    setPayoutModal({
      visible: true,
      mode: "EARLY",
      cleanAmount: cleanProcessed,
      dirtyReturn,
      feeDirtyReturn,
      feeTransfer,
    });
    setModalBusy(false);
  };

  const openPayoutModalFinal = () => {
    const finalLoss = lossFixedRef.current;
    const cleanFinal = amount * (1 - finalLoss);
    const feeTransfer = cleanFinal * 0.04;

    setPayoutModal({
      visible: true,
      mode: "FINAL",
      cleanAmount: cleanFinal,
      dirtyReturn: 0,
      feeTransfer,
      feeDirtyReturn: 0,
    });
    setModalBusy(false);
  };

  const withdrawEarly = () => {
    if (!isRunning) return;
    setIsRunning(false);
    setProgressPct(processedFracRef.current * 100);
    openPayoutModalEarly();
    pushTx({
      id: uuidv4(),
      ts: Date.now(),
      type: "WITHDRAW_EARLY",
      market,
      amountDirty: amount,
      note: `Întrerupt la ${progressPct.toFixed(1)}%.`,
    });
  };

  /** PAYOUT HANDLERS */
  const finishAndClose = () => {
    setPayoutModal({ visible: false, mode: "FINAL", cleanAmount: 0, dirtyReturn: 0, feeTransfer: 0, feeDirtyReturn: 0 });
    setModalBusy(false);
  };

  const handlePayoutCash = () => {
    if (modalBusy) return;
    setModalBusy(true);

    const { mode, cleanAmount, dirtyReturn } = payoutModal;

    if (mode === "FINAL") {
      // murdarii au fost deja reținuți la start
      setCleanMoney((c) => c + cleanAmount);
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "PROCESS_COMPLETE",
        market,
        amountClean: cleanAmount,
        note: `Final 100% — CASH.`,
      });
      finishAndClose();
      resetSession();
    } else {
      // EARLY: curat procesat → Cash; murdar neprocesat → se întoarce (−4%)
      setCleanMoney((c) => c + cleanAmount);
      setDirtyMoney((d) => d + dirtyReturn);
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "CASH_OUT",
        market,
        amountClean: cleanAmount,
        note: `Early CASH — curat ${fmt(cleanAmount)}.`,
      });
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "DIRTY_RETURN",
        market,
        amountDirty: dirtyReturn,
        note: `Early return murdar — pierdere fee 4%: $${fmt((amount - amount * (processedFracRef.current)) * 0.04)}.`,
      });
      finishAndClose();
      resetSession();
    }
  };

  const handlePayoutBank = () => {
    if (modalBusy) return;
    setModalBusy(true);

    const { mode, cleanAmount, dirtyReturn } = payoutModal;
    const feeTransfer = cleanAmount * 0.04;
    const net = cleanAmount - feeTransfer;

    if (mode === "FINAL") {
      setBankBalance((b) => b + net);
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "BANK_TRANSFER",
        market,
        amountClean: net,
        note: `Final 100% → Transfer Bancar: net $${fmt(net)} (pierdere taxa 4%: $${fmt(feeTransfer)}).`,
      });
      finishAndClose();
      resetSession();
    } else {
      const feeDirtyReturn = (amount - amount * processedFracRef.current) * 0.04;
      setBankBalance((b) => b + net);
      setDirtyMoney((d) => d + dirtyReturn);
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "BANK_TRANSFER",
        market,
        amountClean: net,
        note: `Early → Transfer Bancar: net $${fmt(net)} (pierdere taxa 4%: $${fmt(feeTransfer)}).`,
      });
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "DIRTY_RETURN",
        market,
        amountDirty: dirtyReturn,
        note: `Early return murdar — pierdere fee 4%: $${fmt(feeDirtyReturn)}.`,
      });
      finishAndClose();
      resetSession();
    }
  };

  // Anulează: dacă era EARLY → reia spălarea; dacă era FINAL → doar închide
  const handlePayoutCancel = () => {
    if (modalBusy) return;
    const wasEarly = payoutModal.mode === "EARLY";
    finishAndClose();
    if (wasEarly) setIsRunning(true);
  };

  const resetSession = () => {
    setIsRunning(false);
    setProgressPct(0);
    setCandles([]);
    processedFracRef.current = 0;
    lossFixedRef.current = 0;
    chosenLossPctRef.current = 0;
    setHash("");
  };

  /** SIMULARE TAB (intervale întregi aleatoare) */
  const [simMarket, setSimMarket] = useState<Market>("CRYPTO");
  const [simAmount, setSimAmount] = useState<number>(1_000_000);
  const [simRuns, setSimRuns] = useState<number>(50);

  type SimRow = { clean: number; lossPct: number };
  const [simResults, setSimResults] = useState<SimRow[]>([]);
  const [simStats, setSimStats] = useState<{
    total: number;
    avg: number;
    min: number;
    max: number;
    avgLossPct: number;
    minLossPct: number;
    maxLossPct: number;
    count: number;
  } | null>(null);

  const runSimulation = () => {
    const runs = Math.max(1, Math.min(100_001, Math.floor(simRuns)));
    const { min, max } = rangeFor(simMarket);
    const a = Math.min(min, max), b = Math.max(min, max);

    const rows: SimRow[] = new Array(runs);

    let total = 0;
    let lossSum = 0;
    let minVal = Infinity, maxVal = -Infinity;
    let minLoss = Infinity, maxLoss = -Infinity;

    for (let i = 0; i < runs; i++) {
      const lossPct = randInt(a, b);            // PROCENT ÎNTREG
      const clean = simAmount * (1 - lossPct / 100);
      rows[i] = { clean, lossPct };
      total += clean;
      lossSum += lossPct;
      if (clean < minVal) minVal = clean;
      if (clean > maxVal) maxVal = clean;
      if (lossPct < minLoss) minLoss = lossPct;
      if (lossPct > maxLoss) maxLoss = lossPct;
    }

    // sort DESC by clean
    rows.sort((a, b) => b.clean - a.clean);

    setSimResults(rows);
    setSimStats({
      total,
      avg: total / runs,
      min: minVal,
      max: maxVal,
      avgLossPct: lossSum / runs,
      minLossPct: minLoss,
      maxLossPct: maxLoss,
      count: runs,
    });
  };

  /** CLEANUP RAF */
  useEffect(() => {
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, []);

  /** Spotlight CSS vars for background (if you kept aurora classes in globals) */
  const rootRef = useRef<HTMLDivElement | null>(null);
  const onMouseMove = (e: React.MouseEvent) => {
    const el = rootRef.current; if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left; const y = e.clientY - rect.top;
    el.style.setProperty("--mx", `${x}px`);
    el.style.setProperty("--my", `${y}px`);
  };

  return (
    <div
      ref={rootRef}
      onMouseMove={onMouseMove}
      style={styles.page}
      className="aurora has-spotlight animate-fade-in"
    >
      {/* Intro cinematic (auto, every refresh). Click/S/Enter to skip */}
      {showIntro && (
        <IntroLogin
          username="Stifyy Wade"
          showOnce={false}     // ALWAYS show on refresh
          forcePlay={forceIntro}
          onFinish={() => {
            setShowIntro(false);
            setShowGreeting(true);
            setTimeout(() => setShowGreeting(false), 3200);
          }}
        />
      )}
      {/* Greeting toast */}
      {showGreeting && <GreetingToast name="Mr Stifyy" sub="Welcome Back" />}

      <div className="ui-noise" />

      {/* Header minimal */}
      <header style={styles.header} className="ui-card header-glow gradient-border">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={styles.logo} className="logo-pulse">¥</div>
          <div style={{ fontWeight: 800, color: "#a7f3d0", fontSize: 20 }}>Stifyy Trading</div>
        </div>

        <div style={styles.wallet}>
          <div style={{ color: "#f87171" }}>Murdari: <b>${fmt(tDirty)}</b></div>
          <div style={{ color: "#34d399" }}>Curăți: <b>${fmt(tClean)}</b></div>
          <div style={{ color: "#60a5fa" }}>Banca: <b>${fmt(tBank)}</b></div>
        </div>
      </header>

      {/* Tabs */}
      <div style={styles.tabs} className="ui-card tabs gradient-border">
        <button
          onClick={() => setTab("TRADING")}
          style={{ ...styles.tabBtn, ...(tab === "TRADING" ? styles.tabActive : {}) }}
          className={`tab-btn ui-pressable ${tab === "TRADING" ? "is-active" : ""}`}
        >
          Trading
        </button>
        <button
          onClick={() => setTab("SIMULARE")}
          style={{ ...styles.tabBtn, ...(tab === "SIMULARE" ? styles.tabActive : {}) }}
          className={`tab-btn ui-pressable ${tab === "SIMULARE" ? "is-active" : ""}`}
        >
          Simulare
        </button>
        <button
          onClick={() => setTab("SETTINGS")}
          style={{ ...styles.tabBtn, ...(tab === "SETTINGS" ? styles.tabActive : {}) }}
          className={`tab-btn ui-pressable ${tab === "SETTINGS" ? "is-active" : ""}`}
        >
          Settings
        </button>
      </div>

      {tab === "TRADING" ? (
        <main style={styles.card} className="ui-card animate-fade-in-slow gradient-border">
          {/* Controls */}
          <div style={styles.controlsRow}>
            <label style={styles.label}>Piață
              <select value={market} onChange={(e) => setMarket(e.target.value as Market)} style={styles.input}>
                <option value="CRYPTO">CRYPTO (interval: {settings.cryptoMin}–{settings.cryptoMax}%)</option>
                <option value="BURSA">BURSĂ (interval: {settings.bursaMin}–{settings.bursaMax}%)</option>
              </select>
            </label>

            <label style={styles.label}>Suma (murdar)
              <input
                type="number"
                min={1000}
                max={dirtyMoney}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                style={{ ...styles.input, width: 160 }}
              />
            </label>

            <label style={styles.label}>1 zi =
              <select value={daySeconds} onChange={(e) => setDaySeconds(Number(e.target.value))} style={styles.input}>
                <option value={10}>10s</option>
                <option value={30}>30s</option>
                <option value={60}>60s</option>
              </select>
            </label>

            {!isRunning ? (
              <button
                onClick={startProcess}
                style={{ ...styles.btn, background: "#16a34a" }}
                className="ui-btn ui-pressable"
              >
                Start
              </button>
            ) : (
              <button
                onClick={withdrawEarly}
                style={{ ...styles.btn, background: "#f59e0b" }}
                className="ui-btn ui-pressable"
              >
                Întrerupe & plătește
              </button>
            )}

            <button
              onClick={resetSession}
              style={{ ...styles.btn, background: "#ef4444" }}
              className="ui-btn ui-pressable"
            >
              Reset
            </button>
          </div>

          {/* Hash */}
          <div style={{ marginTop: 6, color: "#94a3b8", fontSize: 12 }}>
            {hash ? <>seed: <span style={{ fontFamily: "monospace" }}>{hash.slice(0, 18)}...</span></> : "—"}
          </div>

          {/* Chart + Panel */}
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginTop: 12 }}>
            <div className="chart-shell">
              <canvas
                ref={canvasRef}
                width={900}
                height={380}
                style={{ width: "100%", height: 380, borderRadius: 8 }}
                className="canvas-glow"
              />
              {/* Progress rail sincronizat 1:1 (transform, fără tranziții) */}
              <div className="progress-rail">
                <div className="progress-glow" style={{ transform: `scaleX(${progressPct / 100})` }} />
              </div>
              <div style={{ marginTop: 8, color: "#94a3b8" }}>
                Progres: <b style={{ color: "white" }}>{progressPct.toFixed(1)}%</b> &nbsp; | &nbsp;
                {isRunning ? (
                  // Rata Conversie (inversă) = pierderea fixă a sesiunii (nu 100 - pierdere)
                  <>Rata Conversie: <b style={{ color: "#34d399" }}>
                    {chosenLossPctRef.current || 0}%
                  </b></>
                ) : (
                  <>Interval: <b style={{ color: "#34d399" }}>
                    {market === "BURSA" ? `${settings.bursaMin}–${settings.bursaMax}` : `${settings.cryptoMin}–${settings.cryptoMax}`}%
                  </b></>
                )}
              </div>
            </div>

            <SessionPanel
              amount={amount}
              processedFrac={processedFracRef.current}
              currentLoss={lossFixedRef.current || (rangeFor(market).min/100)}
              fmt={fmt}
              lossPctInteger={chosenLossPctRef.current || Math.min(...Object.values(rangeFor(market)))}
            />
          </div>

          {/* Extrase */}
          <div style={{ marginTop: 16 }}>
            <div style={{ fontWeight: 700, color: "#cbd5e1", marginBottom: 8 }}>Extrase</div>
            <div style={{ maxHeight: 260, overflow: "auto" }}>
              {transactions.length === 0 ? (
                <div style={{ color: "#94a3b8" }}>Nu există tranzacții.</div>
              ) : (
                transactions.map((tx) => (
                  <div key={tx.id} style={styles.txRow} className="tx-row">
                    <div>
                      <div style={{ fontSize: 13, color: "#e6edf3" }}>
                        {tx.type} {tx.market ? `· ${tx.market}` : ""}
                      </div>
                      <div style={{ fontSize: 12, color: "#94a3b8" }}>{tx.note}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 14, color: "#fff" }}>
                        {tx.amountClean ? `$${fmt(tx.amountClean)}` : tx.amountDirty ? `$${fmt(tx.amountDirty)}` : ""}
                      </div>
                      <div style={{ fontSize: 11, color: "#94a3b8" }}>{new Date(tx.ts).toLocaleTimeString()}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </main>
      ) : tab === "SIMULARE" ? (
        <main style={styles.card} className="ui-card animate-fade-in-slow gradient-border">
          <div style={styles.controlsRow}>
            <label style={styles.label}>Piață
              <select value={simMarket} onChange={(e) => setSimMarket(e.target.value as Market)} style={{ ...styles.input }}>
                <option value="CRYPTO">CRYPTO (interval: {settings.cryptoMin}–{settings.cryptoMax}%)</option>
                <option value="BURSA">BURSĂ (interval: {settings.bursaMin}–{settings.bursaMax}%)</option>
              </select>
            </label>
            <label style={styles.label}>Suma per simulare
              <input type="number" value={simAmount} onChange={(e) => setSimAmount(Number(e.target.value))} style={{ ...styles.input, width: 160 }} />
            </label>
            <label style={styles.label}>Număr simulări
              <input type="number" value={simRuns} min={1} max={100001} onChange={(e) => setSimRuns(Number(e.target.value))} style={{ ...styles.input, width: 130 }} />
            </label>
            <button onClick={runSimulation} style={{ ...styles.btn, background: "#0ea5a4" }} className="ui-btn ui-pressable">Rulează</button>
          </div>

          {simStats && (
            <div style={styles.simStats}>
              <div>Total curat: <b>${fmt(simStats.total)}</b></div>
              <div>Medie/simulare: <b>${fmt(simStats.avg)}</b></div>
              <div>Min: <b>${fmt(simStats.min)}</b></div>
              <div>Max: <b>${fmt(simStats.max)}</b></div>
              <div>| Pierdere medie: <b>{Math.round(simStats.avgLossPct)}%</b></div>
              <div>Range: <b>{Math.round(simStats.minLossPct)}–{Math.round(simStats.maxLossPct)}%</b></div>
              <div>| Rulari: <b>{simStats.count.toLocaleString()}</b></div>
            </div>
          )}

          {simResults.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 700, color: "#cbd5e1", marginBottom: 8 }}>
                Rezultate (descrescător după curat)
              </div>
              <div style={{ maxHeight: 480, overflow: "auto", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 8 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "#0b1a3a", color: "#cbd5e1" }}>
                      <th style={th}>#</th>
                      <th style={th}>Curat ($)</th>
                      <th style={th}>Pierdere (%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {simResults.map((r, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                        <td style={td}>{i + 1}</td>
                        <td style={{ ...td, color: "#e2e8f0" }}>${fmt(r.clean)}</td>
                        <td style={{ ...td, color: "#94a3b8" }}>{Math.round(r.lossPct)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      ) : (
        /* SETTINGS — intervale întregi */
        <main style={styles.card} className="ui-card animate-fade-in-slow gradient-border">
          <div style={{ fontWeight: 800, marginBottom: 10, color: "#cbd5e1" }}>Setări — Procentaje (intervale, fără zecimale)</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 12 }}>
            <div style={styles.settingsBox}>
              <div style={styles.settingsLabel}>BURSĂ — interval (%)</div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.bursaMin}
                  onChange={(e) => setSettings((s) => {
                    const v = clamp(Math.round(Number(e.target.value)), 0, 100);
                    return { ...s, bursaMin: v > s.bursaMax ? s.bursaMax : v };
                  })}
                  style={{ ...styles.input, width: "100%" }}
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.bursaMax}
                  onChange={(e) => setSettings((s) => {
                    const v = clamp(Math.round(Number(e.target.value)), 0, 100);
                    return { ...s, bursaMax: v < s.bursaMin ? s.bursaMin : v };
                  })}
                  style={{ ...styles.input, width: "100%" }}
                />
              </div>
              <div style={styles.hint}>Se alege aleator un <b>întreg</b> între aceste valori la Start.</div>
            </div>
            <div style={styles.settingsBox}>
              <div style={styles.settingsLabel}>CRYPTO — interval (%)</div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.cryptoMin}
                  onChange={(e) => setSettings((s) => {
                    const v = clamp(Math.round(Number(e.target.value)), 0, 100);
                    return { ...s, cryptoMin: v > s.cryptoMax ? s.cryptoMax : v };
                  })}
                  style={{ ...styles.input, width: "100%" }}
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.cryptoMax}
                  onChange={(e) => setSettings((s) => {
                    const v = clamp(Math.round(Number(e.target.value)), 0, 100);
                    return { ...s, cryptoMax: v < s.cryptoMin ? s.cryptoMin : v };
                  })}
                  style={{ ...styles.input, width: "100%" }}
                />
              </div>
              <div style={styles.hint}>Ex.: 22–39 → sistemul alege 22..39% (întreg).</div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
            <button
              onClick={() => { saveSettings(settings); alert("Setări salvate ✅"); }}
              style={{ ...styles.btn, background: "#0ea5a4" }}
              className="ui-btn ui-pressable"
            >
              Salvează
            </button>
            <button
              onClick={() => {
                const def = { bursaMin: 29, bursaMax: 32, cryptoMin: 20, cryptoMax: 40 };
                setSettings(def); saveSettings(def);
              }}
              style={{ ...styles.btn, background: "#374151" }}
              className="ui-btn ui-pressable"
            >
              Reset la implicit
            </button>
          </div>
          <div style={{ marginTop: 10, color: "#94a3b8", fontSize: 12 }}>
            Valorile alese se păstrează pe toată sesiunea curentă. Procentele se afișează fără zecimale.
          </div>
        </main>
      )}

      {/* POP-UP payout */}
      {payoutModal.visible && (
        <div style={styles.modalBackdrop} className="modal-backdrop">
          <div style={styles.modalCard} className="modal-card-pop gradient-border ui-card">
            <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>
              {payoutModal.mode === "FINAL" ? "Ai terminat spălarea" : "Ai întrerupt spălatul"}
            </div>

            {payoutModal.mode === "FINAL" ? (
              <>
                <div style={styles.modalLine}>
                  Curat disponibil: <b>${fmt(payoutModal.cleanAmount)}</b>
                </div>
                <div style={{ ...styles.modalBox }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>Dacă alegi Transfer Bancar:</div>
                  <div>Taxă transfer (4%): <b style={{ color: "#f87171" }}>${fmt(payoutModal.feeTransfer)}</b></div>
                  <div>Vei primi în bancă: <b style={{ color: "#34d399" }}>
                    ${fmt(payoutModal.cleanAmount - payoutModal.feeTransfer)}
                  </b></div>
                </div>
              </>
            ) : (
              <>
                <div style={styles.modalLine}>
                  Curat procesat: <b>${fmt(payoutModal.cleanAmount)}</b>
                </div>
                <div style={styles.modalLine}>
                  Return murdar (după -4%): <b>${fmt(payoutModal.dirtyReturn)}</b>
                </div>
                <div style={{ ...styles.modalBox, marginTop: 8 }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>Pierderi asociate:</div>
                  <div>Taxă early pe murdar neprocesat (4%): <b style={{ color: "#f87171" }}>
                    ${fmt(payoutModal.feeDirtyReturn || 0)}
                  </b></div>
                  <div>Taxă transfer (4%, dacă alegi Bancă): <b style={{ color: "#f87171" }}>
                    ${fmt(payoutModal.feeTransfer)}
                  </b></div>
                </div>
              </>
            )}

            <div style={{ fontSize: 14, color: "#94a3b8", margin: "12px 0 8px" }}>
              Dorești plata:
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button onClick={handlePayoutCash} disabled={modalBusy} style={{ ...styles.btn, background: modalBusy ? "#16a34aaa" : "#16a34a", pointerEvents: modalBusy ? "none" : "auto" }} className="ui-btn ui-pressable">
                Cash
              </button>
              <button onClick={handlePayoutBank} disabled={modalBusy} style={{ ...styles.btn, background: modalBusy ? "#0ea5a4aa" : "#0ea5a4", pointerEvents: modalBusy ? "none" : "auto" }} className="ui-btn ui-pressable">
                Transfer Bancar (−4%)
              </button>
              <button onClick={handlePayoutCancel} disabled={modalBusy} style={{ ...styles.btn, background: "#374151" }} className="ui-btn ui-pressable">
                Anulează
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer style={styles.footer}>
        Made by <b>Stifyy</b> in colaboration with <b>Mr Yobeu</b>.
      </footer>
    </div>
  );
}

/** Session side panel */
function SessionPanel({
  amount,
  processedFrac,
  currentLoss,         // fracție 0..1
  fmt,
  lossPctInteger,      // pierdere întreagă (%)
}: {
  amount: number;
  processedFrac: number;
  currentLoss: number;
  fmt: (n: number) => string;
  lossPctInteger: number;
}) {
  const processedAmt = amount * processedFrac;
  const cleanNow = processedAmt * (1 - currentLoss);
  const unprocessed = amount - processedAmt;
  const dirtyReturnIfEarly = unprocessed * 0.96;
  const totalIfEarlyNow = cleanNow + dirtyReturnIfEarly;
  const profitOnProcessedNow = cleanNow - processedAmt;

  // Rata Conversie (inversă) = pierderea curentă în %
  const conversionPct = (() => {
    const byFrac = Math.round(currentLoss * 100);
    const byIntFallback = lossPctInteger || 0;
    const val = Number.isFinite(byFrac) && byFrac >= 0 ? byFrac : byIntFallback;
    return Math.max(0, val);
  })();

  return (
    <div style={styles.panel} className="panel-elevated ui-card gradient-border">
      <div style={styles.panelTitle}>Sesiune curentă</div>
      <Row k="Suma selectată" v={`$${fmt(amount)}`} />
      <Row k="Procesată" v={`$${fmt(processedAmt)}`} />
      <Row k="Curat (acum)" v={`$${fmt(cleanNow)}`} accent="green" />
      <Row k="Return murdar (acum, −4%)" v={`$${fmt(dirtyReturnIfEarly)}`} accent="red" />
      <Row k="Total dacă oprești acum" v={`$${fmt(totalIfEarlyNow)}`} />
      <Row
        k="P/L pe partea procesată"
        v={`$${fmt(profitOnProcessedNow)}`}
        accent={profitOnProcessedNow >= 0 ? "green" : "red"}
      />
      <div style={{ marginTop: 8, color: "#94a3b8", fontSize: 12 }}>
        Rata Conversie: <b style={{ color: "#34d399" }}>{conversionPct}%</b>
      </div>
    </div>
  );
}

function Row({ k, v, accent }: { k: string; v: string; accent?: "green" | "red" }) {
  return (
    <div style={styles.row}>
      <span style={{ color: "#cbd5e1" }}>{k}</span>
      <b style={{ color: accent === "green" ? "#34d399" : accent === "red" ? "#f87171" : "#fff" }}>{v}</b>
    </div>
  );
}

/** tiny table styles for simulation */
const th: React.CSSProperties = { textAlign: "left", padding: "8px 10px" };
const td: React.CSSProperties = { padding: "6px 10px" };

/** Styles */
const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#020617",
    color: "white",
    padding: 12,
    fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
    display: "flex",
    flexDirection: "column",
    gap: 10,
    alignItems: "center",
  },
  header: {
    width: "100%",
    maxWidth: 1200,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    background: "#071029",
    border: "1px solid rgba(255,255,255,0.05)",
    borderRadius: 12,
    padding: 12,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 10,
    background: "#10b981",
    display: "grid",
    placeItems: "center",
    color: "#012018",
    fontWeight: 900,
  },
  wallet: {
    display: "flex",
    gap: 16,
    alignItems: "center",
    fontSize: 14,
  },
  tabs: {
    width: "100%",
    maxWidth: 1200,
    display: "flex",
    gap: 6,
    background: "#071029",
    border: "1px solid rgba(255,255,255,0.05)",
    borderRadius: 12,
    padding: 6,
  },
  tabBtn: {
    background: "transparent",
    border: "1px solid rgba(255,255,255,0.05)",
    color: "#cbd5e1",
    padding: "10px 12px",
    borderRadius: 10,
    cursor: "pointer",
    fontWeight: 700,
    flex: 1,
  },
  tabActive: {
    background: "#0b1a3a",
    color: "#e2e8f0",
    borderColor: "rgba(99,102,241,0.5)",
  },
  card: {
    width: "100%",
    maxWidth: 1200,
    background: "#071029",
    border: "1px solid rgba(255,255,255,0.05)",
    borderRadius: 12,
    padding: 12,
  },
  controlsRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: 10,
    alignItems: "center",
  },
  label: {
    color: "#cbd5e1",
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 13,
  },
  input: {
    background: "#0a1631",
    color: "white",
    border: "1px solid rgba(255,255,255,0.08)",
    padding: "8px 10px",
    borderRadius: 8,
    outline: "none",
  },
  btn: {
    padding: "10px 14px",
    borderRadius: 10,
    border: "none",
    color: "white",
    fontWeight: 800,
    cursor: "pointer",
  },
  chartCard: {
    background: "#061021",
    border: "1px solid rgba(255,255,255,0.04)",
    borderRadius: 12,
    padding: 12,
  },
  panel: {
    background: "#061021",
    border: "1px solid rgba(255,255,255,0.04)",
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
  },
  panelTitle: {
    color: "#c7d2fe",
    fontWeight: 800,
    marginBottom: 8,
  },
  row: {
    display: "flex",
    justifyContent: "space-between",
    padding: "6px 0",
    borderBottom: "1px dashed rgba(255,255,255,0.06)",
  },
  txRow: {
    display: "flex",
    justifyContent: "space-between",
    padding: "8px 6px",
    borderBottom: "1px solid rgba(255,255,255,0.04)",
  },
  simStats: {
    display: "flex",
    gap: 16,
    alignItems: "center",
    color: "#cbd5e1",
    marginTop: 12,
    fontSize: 14,
    flexWrap: "wrap",
  },
  settingsBox: {
    background: "#0a1631",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 10,
    padding: 10,
  },
  settingsLabel: {
    color: "#cbd5e1",
    marginBottom: 6,
    fontSize: 13,
  },
  hint: {
    color: "#94a3b8",
    fontSize: 12,
    marginTop: 6,
  },
  modalBackdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.55)",
    display: "grid",
    placeItems: "center",
    zIndex: 50,
  },
  modalCard: {
    width: 480,
    background: "#071029",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 12,
    padding: 16,
  },
  modalLine: {
    color: "#cbd5e1",
    marginBottom: 6,
  },
  modalBox: {
    background: "#0a1631",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 10,
    padding: 10,
    color: "#cbd5e1",
  },
  footer: {
    width: "100%",
    maxWidth: 1200,
    color: "#8aa0b6",
    fontSize: 12,
    textAlign: "center",
    padding: "10px 0 14px",
  },
};
