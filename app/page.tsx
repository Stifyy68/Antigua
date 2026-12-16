"use client";

import React, { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";

// Overlays (din components)
import DarkWebIntro from "./components/DarkWebIntro";
import IntroLogin from "./components/IntroLogin";
import GreetingToast from "./components/GreetingToast";
import { sfx, isSfxOn, setSfxOn } from "./components/sfx";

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

type Settings = {
  bursaMin: number;   // %
  bursaMax: number;   // %
  cryptoMin: number;  // %
  cryptoMax: number;  // %
};

type Candle = { t: number; open: number; high: number; low: number; close: number };

const SETTINGS_KEY = "stifyy_settings_range_v2";

/** Helpers */
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const randInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

/** Tweened numbers for nicer UI */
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

export default function Page() {
  /** Intro-uri în lanț: DarkWebIntro -> IntroLogin -> Greeting */
  const [showPrelude, setShowPrelude] = useState(true);      // DarkWebIntro
  const [showMainIntro, setShowMainIntro] = useState(false); // IntroLogin
  const [showGreeting, setShowGreeting] = useState(false);   // Toast după intro

  // Opțional: query ?intro=1 ca să forțezi IntroLogin (debug)
  const [forceIntro, setForceIntro] = useState(false);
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

  // Numbers with easing
  const tDirty = useTweenedNumber(dirtyMoney);
  const tClean = useTweenedNumber(cleanMoney);
  const tBank = useTweenedNumber(bankBalance);

  /** SETTINGS (intervale întregi) */
  const [settings, setSettings] = useState<Settings>({ bursaMin: 29, bursaMax: 32, cryptoMin: 20, cryptoMax: 40 });
  useEffect(() => { setSettings(loadSettings()); }, []);

  /** UI */
  const [tab, setTab] = useState<Tab>("TRADING");

  // mesaje scurte (în loc de alert)
  const [notice, setNotice] = useState<{ msg: string; kind: "ok" | "err" } | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const flash = (msg: string, kind: "ok" | "err" = "ok") => {
    setNotice({ msg, kind });
    if (kind === "err") sfx.error(); else sfx.confirm();
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600);
  };

  // sunet on/off
  const [sound, setSound] = useState<boolean>(true);
  useEffect(() => { setSound(isSfxOn()); }, []);
  const toggleSound = () => {
    const v = !sound;
    setSound(v);
    setSfxOn(v);
    if (v) sfx.confirm();
  };

  // blocăm scroll-ul paginii cât rulează intro-urile (altfel apar barele de scroll peste ele)
  useEffect(() => {
    const lock = showPrelude || showMainIntro;
    if (!lock) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [showPrelude, showMainIntro]);

  /** TRADING STATE */
  const [market, setMarket] = useState<Market>("CRYPTO"); // default CRYPTO
  const [amount, setAmount] = useState<number>(1_000_000); // default 1M
  const [daySeconds, setDaySeconds] = useState<number>(10); // 1 „zi” = 10s
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [hash, setHash] = useState<string>("");

  // “Rata de Conversie” din lumânări
  // - final/early payout: media aritmetică (stabilă și corectă)
  // - UI (curent): EWMA mai reactivă, pentru variabilitate
  const lossSumRef = useRef<number>(0);    // sumă L_i (în procente)
  const lossCountRef = useRef<number>(0);  // număr L_i
  const lossEwmaRef = useRef<number>(0);   // EWMA în procente
  const hasEwmaRef = useRef<boolean>(false);

  const currentAvgLossPct = () => (lossCountRef.current > 0 ? (lossSumRef.current / lossCountRef.current) : 0);
  const currentDisplayLossPct = () => (hasEwmaRef.current ? lossEwmaRef.current : currentAvgLossPct());
  const currentLossFracForPayout = () => currentAvgLossPct() / 100; // payout folosește media stabilă
  const currentLossFracForUI = () => currentDisplayLossPct() / 100; // UI afisează EWMA

  const processedFracRef = useRef<number>(0);
  const baseStartMsRef = useRef<number>(0);

  // chart
  const [candles, setCandles] = useState<Candle[]>([]);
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

  const [modalBusy, setModalBusy] = useState<boolean>(false);

  /** UTILS */
  const fmt = (n: number) =>
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : n.toFixed(2);

  /** Intervalele curente (din Settings) */
  const rangeFor = (m: Market) =>
    m === "BURSA"
      ? { min: settings.bursaMin, max: settings.bursaMax }
      : { min: settings.cryptoMin, max: settings.cryptoMax };

  /** Mapare lumânare -> L_i (pierdere instantanee %) în intervalul pieței curente, cu variabilitate mai mare */
  const lossFromCandle = (c: Candle, m: Market) => {
    const { min, max } = rangeFor(m);
    const lo = Math.min(min, max), hi = Math.max(min, max);
    const span = hi - lo || 1;

    // normalize close din [60..100] -> [0..1]
    let t = (c.close - 60) / 40;
    t = clamp(t, 0, 1);
    // invers: close mare => pierdere mică
    t = 1 - t;

    // bază în [lo..hi]
    let base = lo + t * span;

    // direcție: bearish -> crește pierderea, bullish -> scade
    const dir = (c.open - c.close) / 40; // ~ -1..1
    const dirAdj = dir * span * 0.35;    // impact mai pronunțat

    // jitter mai puternic, legat de wick/corp și cu componentă aleatoare
    const body = Math.abs(c.close - c.open); // ~0..vol
    const wick = c.high - c.low;             // ~0..(vol + extra)
    const volFactor = clamp((wick + body) / 8, 0, 1); // 0..1
    const noise = (Math.random() * 2 - 1) * span * (0.12 + volFactor * 0.22); // până la ~34% din span

    let li = base + dirAdj + noise;
    li = clamp(li, lo, hi);
    return li; // păstrăm zecimalele intern; afișăm la întreg
  };

  /** CANDLE GENERATOR — CRYPTO mai volatil + impulsuri ocazionale */
  const nextCandle = (prev: Candle | null, marketSel: Market): Candle => {
    const base = prev ? prev.close : 80;

    // Volatilitate mai mare pentru CRYPTO
    let volBase = marketSel === "BURSA" ? 0.9 : 2.8;
    let delta = (Math.random() - 0.5) * 2 * volBase;

    // impuls ocazional pe crypto (întărește variabilitatea)
    if (marketSel === "CRYPTO" && Math.random() < 0.22) {
      delta *= 1.6;
    }

    const open = base;
    const close = clamp(open + delta, 60, 100);
    const wick = Math.abs(delta) + Math.random() * (volBase * 0.9);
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
    ctx.fillStyle = "#050b18";
    ctx.fillRect(0, 0, W, H);

    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.045)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const y = (H * i) / 6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    if (!candles.length) {
      drawProgressBar(ctx, W, H, progressPct); // rail vizibil chiar și fără lumânări
      return;
    }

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
      ctx.strokeStyle = bullish ? "rgba(52,224,161,0.55)" : "rgba(251,113,133,0.55)";
      ctx.beginPath();
      ctx.moveTo(x + candleW / 2, yH);
      ctx.lineTo(x + candleW / 2, yL);
      ctx.stroke();

      // body
      ctx.fillStyle = bullish ? "#34e0a1" : "#fb7185";
      const top = Math.min(yO, yC);
      const height = Math.max(2, Math.abs(yC - yO));
      ctx.fillRect(x, top, candleW, height);
      
    });

    // Progress bar – mutată mai sus (nu mai atinge marginea de jos)
    drawProgressBar(ctx, W, H, progressPct);
  };

  // Helper: bară de progres poziționată mai sus (nu cade sub acest prag)
  function drawProgressBar(ctx: CanvasRenderingContext2D, W: number, H: number, pct: number) {
    const leftPad = 12;
    const rightPad = 12;
    const railW = W - leftPad - rightPad;
    const railH = 8;

    // Poziție Y fixată mai sus: ~88% din înălțime (ajustează între 0.85–0.92 dacă vrei)
    const railY = Math.round(H * 0.88);

    // Rail
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    roundRect(ctx, leftPad, railY, railW, railH, 4);
    ctx.fill();

    // Progress
    const progW = Math.max(0, Math.min(railW, (railW * pct) / 100));
    const grad = ctx.createLinearGradient(leftPad, 0, leftPad + progW, 0);
    grad.addColorStop(0, "#34e0a1");
    grad.addColorStop(1, "#38bdf8");
    ctx.fillStyle = grad;
    roundRect(ctx, leftPad, railY, progW, railH, 4);
    ctx.fill();
    ctx.restore();
  }

  function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    const rr = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  useEffect(() => {
    drawChart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, progressPct, market]);

  /** LOOP: progres + la fiecare lumânare nouă -> actualizezi media (payout) și EWMA (UI) */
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

      // adăugăm lumânări din când în când
      if (!candles.length || Math.random() < 0.7) {
        setCandles((prev) => {
          const last = prev[prev.length - 1] || null;
          const nc = nextCandle(last, market);
          // calculează L_i din lumânarea nouă
          const li = lossFromCandle(nc, market);

          // media aritmetică pentru payout (stabilă)
          lossSumRef.current += li;
          lossCountRef.current += 1;

          // EWMA pentru UI (variabilă)
          const alpha = 0.28; // reactivitate: mai mare => mai variabil
          if (hasEwmaRef.current) {
            lossEwmaRef.current = alpha * li + (1 - alpha) * lossEwmaRef.current;
          } else {
            lossEwmaRef.current = li;
            hasEwmaRef.current = true;
          }

          return [...prev, nc].slice(-160);
        });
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
    if (amount <= 0) return flash("Introdu o sumă pozitivă.", "err");
    if (amount > dirtyMoney) return flash("Nu ai suficienți bani murdari.", "err");

    // REȚINEM BANII LA START (escrow)
    setDirtyMoney((d) => d - amount);

    // Resetăm ratele
    lossSumRef.current = 0;
    lossCountRef.current = 0;
    hasEwmaRef.current = false;
    lossEwmaRef.current = 0;

    sfx.click();
    setHash(uuidv4().replace(/-/g, "") + Math.random().toString(36).slice(2));
    setCandles([{ t: 0, open: 80, high: 82, low: 78, close: 80 }]);
    processedFracRef.current = 0;

    setProgressPct(0);
    setIsRunning(true);

    pushTx({
      id: uuidv4(),
      ts: Date.now(),
      type: "PROCESS_START",
      market,
      amountDirty: amount,
      note: `Start procesare ${market} — reținut $${fmt(amount)} din Murdari. Rata curentă pornește din grafic.`,
    });
  };

  const openPayoutModalEarly = () => {
    const frac = processedFracRef.current;
    const loss = currentLossFracForPayout(); // media până acum (0..1)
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
    // Rata finală (media tuturor L_i)
    const finalLossPct = currentAvgLossPct();
    const finalLoss = finalLossPct / 100;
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
      setCleanMoney((c) => c + cleanAmount);
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "PROCESS_COMPLETE",
        market,
        amountClean: cleanAmount,
        note: `Final 100% — CASH. Rată finală: ${Math.round(currentAvgLossPct())}%.`,
      });
      finishAndClose();
      resetSession();
    } else {
      // EARLY
      setCleanMoney((c) => c + cleanAmount);
      setDirtyMoney((d) => d + dirtyReturn);
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "CASH_OUT",
        market,
        amountClean: cleanAmount,
        note: `Early CASH — curat ${fmt(cleanAmount)} (rata curentă ~ ${Math.round(currentAvgLossPct())}%).`,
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
        note: `Final 100% → Transfer Bancar: net $${fmt(net)} (taxa 4%: $${fmt(feeTransfer)}). Rată finală: ${Math.round(currentAvgLossPct())}%.`,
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
        note: `Early → Transfer Bancar: net $${fmt(net)} (taxa 4%: $${fmt(feeTransfer)}). Rată curentă ~ ${Math.round(currentAvgLossPct())}%.`,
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
    // reset rate
    lossSumRef.current = 0;
    lossCountRef.current = 0;
    hasEwmaRef.current = false;
    lossEwmaRef.current = 0;
    setHash("");
  };

  /** SIMULARE TAB (nemodificat) */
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
    const { min, max } = rangeFor(simMarket);
    const runs = Math.max(1, Math.min(100_001, Math.floor(simRuns)));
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
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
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

  const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
    {
      id: "TRADING",
      label: "Trading",
      icon: (<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M4 18V9m5 9V5m5 13v-7m5 7V8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>),
    },
    {
      id: "SIMULARE",
      label: "Simulare",
      icon: (<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M5 4v16M5 20h14M8 15l4-4 3 3 4-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>),
    },
    {
      id: "SETTINGS",
      label: "Settings",
      icon: (<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden><path d="M4 7h10M18 7h2M4 17h2M10 17h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="16" cy="7" r="2.2" stroke="currentColor" strokeWidth="2" /><circle cx="8" cy="17" r="2.2" stroke="currentColor" strokeWidth="2" /></svg>),
    },
  ];

  const rangeLabel = (m: Market) =>
    m === "BURSA" ? `${settings.bursaMin}–${settings.bursaMax}%` : `${settings.cryptoMin}–${settings.cryptoMax}%`;

  return (
    <div
      ref={rootRef}
      onMouseMove={onMouseMove}
      className="app aurora has-spotlight animate-fade-in"
    >
      {/* 1) Dark Web Prelude (rulează automat la fiecare refresh) */}
      {showPrelude && (
        <DarkWebIntro
          showOnce={false}
          username="D169cm"
          onFinish={() => {
            setShowPrelude(false);
            setShowMainIntro(true);
          }}
        />
      )}

      {/* 2) Auto-login cinematic (după prelude) */}
      {showMainIntro && !showPrelude && (
        <IntroLogin
          username="Stifyy Wade"
          showOnce={false}     // ALWAYS show on refresh
          forcePlay={forceIntro}
          onFinish={() => {
            setShowMainIntro(false);
            setShowGreeting(true);
            setTimeout(() => setShowGreeting(false), 3200);
          }}
        />
      )}

      {/* 3) Greeting după intro */}
      {showGreeting && <GreetingToast name="Mr Stifyy" sub="Welcome Back" />}

      <div className="ui-noise" />

      <div className="shell">
        {/* Header */}
        <header className="topbar ui-card">
          <div className="brand">
            <div className="brand-logo logo-pulse">¥</div>
            <div>
              <div className="brand-name">Stifyy <b>Trading</b></div>
              <div className="brand-sub">Simulare bursă &amp; crypto</div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "stretch", flexWrap: "wrap" }}>
            <div className="wallet">
              <div className="stat tone-rose"><div className="stat-k">Murdari</div><div className="stat-v num">${fmt(tDirty)}</div></div>
              <div className="stat tone-em"><div className="stat-k">Curăți</div><div className="stat-v num">${fmt(tClean)}</div></div>
              <div className="stat tone-cy"><div className="stat-k">Banca</div><div className="stat-v num">${fmt(tBank)}</div></div>
            </div>
            <button className="icon-btn" onClick={toggleSound} title={sound ? "Sunet pornit" : "Sunet oprit"} aria-label="Comută sunetul">
              {sound ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 10v4h3.5L12 18V6L7.5 10H4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 10v4h3.5L12 18V6L7.5 10H4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M16 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              )}
            </button>
          </div>
        </header>

        {/* Tabs */}
        <nav className="seg ui-card" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`tab-btn ${tab === t.id ? "is-active" : ""}`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        {tab === "TRADING" ? (
          <>
            {/* Controls */}
            <section className="ui-card card-pad animate-fade-in-slow">
              <div className="controls">
                <div className="field">
                  <span className="field-l">Piață</span>
                  <div className="toggle tall">
                    <button className={market === "CRYPTO" ? "on" : ""} onClick={() => setMarket("CRYPTO")}>
                      Crypto<small>{rangeLabel("CRYPTO")}</small>
                    </button>
                    <button className={market === "BURSA" ? "on" : ""} onClick={() => setMarket("BURSA")}>
                      Bursă<small>{rangeLabel("BURSA")}</small>
                    </button>
                  </div>
                </div>

                <div className="field">
                  <span className="field-l">Suma (murdar)</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <div className="inp-wrap">
                      <span>$</span>
                      <input
                        className="inp num"
                        type="number"
                        min={1000}
                        max={dirtyMoney}
                        value={amount}
                        onChange={(e) => setAmount(Number(e.target.value))}
                      />
                    </div>
                    <div className="chips">
                      {[25, 50, 100].map((pc) => (
                        <button
                          key={pc}
                          className="chip"
                          disabled={isRunning}
                          onClick={() => setAmount(Math.floor((dirtyMoney * pc) / 100))}
                        >
                          {pc === 100 ? "MAX" : `${pc}%`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="field">
                  <span className="field-l">1 zi =</span>
                  <div className="toggle">
                    {[10, 30, 60].map((sec) => (
                      <button key={sec} className={daySeconds === sec ? "on" : ""} onClick={() => setDaySeconds(sec)}>
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 10, marginLeft: "auto", flexWrap: "wrap" }}>
                  {!isRunning ? (
                    <button onClick={startProcess} className="btn btn-go btn-lg">Start</button>
                  ) : (
                    <button onClick={withdrawEarly} className="btn btn-warn btn-lg">Întrerupe &amp; plătește</button>
                  )}
                  <button onClick={resetSession} className="btn btn-danger btn-lg">Reset</button>
                </div>
              </div>
            </section>

            {/* Chart + Panel */}
            <div className="trade-grid animate-fade-in-slow">
              <section className="ui-card card-pad">
                <div className="chart-head">
                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <span className={`pill ${isRunning ? "live" : ""}`}>
                      {isRunning && <i className="live-dot" />}
                      {market === "BURSA" ? "Bursă" : "Crypto"} · {isRunning ? "live" : "idle"}
                    </span>
                  </div>
                  <div className="kv num">
                    <span>Progres<b>{progressPct.toFixed(1)}%</b></span>
                    {isRunning ? (
                      <span>Rata curentă<b className="em">{Math.round(currentDisplayLossPct())}%</b></span>
                    ) : (
                      <span>Interval<b className="em">{rangeLabel(market)}</b></span>
                    )}
                  </div>
                </div>

                <div className="chart-shell">
                  <canvas ref={canvasRef} width={900} height={380} />
                </div>

                <div className="seed mono">
                  {hash ? <>seed · {hash.slice(0, 18)}…</> : "seed · —"}
                </div>
              </section>

              <SessionPanel
                amount={amount}
                processedFrac={processedFracRef.current}
                currentLoss={currentLossFracForUI()}
                fmt={fmt}
                lossPctInteger={Math.round(currentDisplayLossPct())}
              />
            </div>

            {/* Extrase */}
            <section className="ui-card card-pad animate-fade-in-slow">
              <div className="section-t">Extrase <small>{transactions.length} tranzacții</small></div>
              {transactions.length === 0 ? (
                <div className="empty">Nu există tranzacții încă. Pornește o procesare.</div>
              ) : (
                <div className="tx-list">
                  {transactions.map((tx) => {
                    const meta = TX_META[tx.type];
                    const amt = tx.amountClean ?? tx.amountDirty;
                    return (
                      <div key={tx.id} className={`tx-row tone-${meta.tone}`}>
                        <div className="tx-l">
                          <i className="tx-dot" />
                          <div>
                            <div className="tx-t">{meta.label} {tx.market ? <span>· {tx.market}</span> : null}</div>
                            <div className="tx-n">{tx.note}</div>
                          </div>
                        </div>
                        <div className="tx-r">
                          <div className="tx-amt num">{amt ? `$${fmt(amt)}` : ""}</div>
                          <div className="tx-time num">{new Date(tx.ts).toLocaleTimeString()}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : tab === "SIMULARE" ? (
          <section className="ui-card card-pad animate-fade-in-slow">
            <div className="controls">
              <div className="field">
                <span className="field-l">Piață</span>
                <div className="toggle tall">
                  <button className={simMarket === "CRYPTO" ? "on" : ""} onClick={() => setSimMarket("CRYPTO")}>
                    Crypto<small>{rangeLabel("CRYPTO")}</small>
                  </button>
                  <button className={simMarket === "BURSA" ? "on" : ""} onClick={() => setSimMarket("BURSA")}>
                    Bursă<small>{rangeLabel("BURSA")}</small>
                  </button>
                </div>
              </div>
              <div className="field">
                <span className="field-l">Suma per simulare</span>
                <div className="inp-wrap">
                  <span>$</span>
                  <input className="inp num" type="number" value={simAmount} onChange={(e) => setSimAmount(Number(e.target.value))} />
                </div>
              </div>
              <div className="field">
                <span className="field-l">Număr simulări</span>
                <input className="inp num" style={{ width: 130 }} type="number" value={simRuns} min={1} max={100001} onChange={(e) => setSimRuns(Number(e.target.value))} />
              </div>
              <button onClick={runSimulation} className="btn btn-teal btn-lg" style={{ marginLeft: "auto" }}>Rulează</button>
            </div>

            {simStats && (
              <div className="stat-grid">
                <div className="stat tone-em"><div className="stat-k">Total curat</div><div className="stat-v num">${fmt(simStats.total)}</div></div>
                <div className="stat tone-cy"><div className="stat-k">Medie / simulare</div><div className="stat-v num">${fmt(simStats.avg)}</div></div>
                <div className="stat tone-rose"><div className="stat-k">Min</div><div className="stat-v num">${fmt(simStats.min)}</div></div>
                <div className="stat tone-em"><div className="stat-k">Max</div><div className="stat-v num">${fmt(simStats.max)}</div></div>
                <div className="stat tone-amber"><div className="stat-k">Pierdere medie</div><div className="stat-v num">{Math.round(simStats.avgLossPct)}%</div></div>
                <div className="stat tone-ind"><div className="stat-k">Range</div><div className="stat-v num">{Math.round(simStats.minLossPct)}–{Math.round(simStats.maxLossPct)}%</div></div>
                <div className="stat"><div className="stat-k">Rulări</div><div className="stat-v num">{simStats.count.toLocaleString()}</div></div>
              </div>
            )}

            {simResults.length > 0 ? (
              <div style={{ marginTop: 18 }}>
                <div className="section-t">Rezultate <small>descrescător după curat</small></div>
                <div className="tbl-wrap">
                  <table className="tbl num">
                    <thead>
                      <tr><th>#</th><th>Curat ($)</th><th>Pierdere (%)</th></tr>
                    </thead>
                    <tbody>
                      {simResults.map((r, i) => (
                        <tr key={i}>
                          <td className="c-mut" style={{ color: "var(--mut)" }}>{i + 1}</td>
                          <td className="c-em">${fmt(r.clean)}</td>
                          <td style={{ color: "var(--mut)" }}>{Math.round(r.lossPct)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="empty" style={{ marginTop: 18 }}>Alege parametrii și apasă „Rulează”.</div>
            )}
          </section>
        ) : (
          /* SETTINGS — intervale întregi */
          <section className="ui-card card-pad animate-fade-in-slow">
            <div className="section-t">Setări <small>procentaje, intervale fără zecimale</small></div>
            <div className="set-grid">
              <div className="set-box">
                <div className="field-l" style={{ marginBottom: 10 }}>Bursă · interval (%)</div>
                <div className="range">
                  <input
                    className="inp num"
                    type="number"
                    min={0}
                    max={100}
                    value={settings.bursaMin}
                    onChange={(e) => setSettings((st) => {
                      const v = clamp(Math.round(Number(e.target.value)), 0, 100);
                      return { ...st, bursaMin: v > st.bursaMax ? st.bursaMax : v };
                    })}
                  />
                  <span style={{ color: "var(--mut)" }}>–</span>
                  <input
                    className="inp num"
                    type="number"
                    min={0}
                    max={100}
                    value={settings.bursaMax}
                    onChange={(e) => setSettings((st) => {
                      const v = clamp(Math.round(Number(e.target.value)), 0, 100);
                      return { ...st, bursaMax: v < st.bursaMin ? st.bursaMin : v };
                    })}
                  />
                </div>
                <div className="hint">Se mapează din grafic (close 60–100) invers în acest interval.</div>
              </div>

              <div className="set-box">
                <div className="field-l" style={{ marginBottom: 10 }}>Crypto · interval (%)</div>
                <div className="range">
                  <input
                    className="inp num"
                    type="number"
                    min={0}
                    max={100}
                    value={settings.cryptoMin}
                    onChange={(e) => setSettings((st) => {
                      const v = clamp(Math.round(Number(e.target.value)), 0, 100);
                      return { ...st, cryptoMin: v > st.cryptoMax ? st.cryptoMax : v };
                    })}
                  />
                  <span style={{ color: "var(--mut)" }}>–</span>
                  <input
                    className="inp num"
                    type="number"
                    min={0}
                    max={100}
                    value={settings.cryptoMax}
                    onChange={(e) => setSettings((st) => {
                      const v = clamp(Math.round(Number(e.target.value)), 0, 100);
                      return { ...st, cryptoMax: v < st.cryptoMin ? st.cryptoMin : v };
                    })}
                  />
                </div>
                <div className="hint">Close mai mare ⇒ pierdere mai mică. UI folosește EWMA pentru a fi mai „vie”.</div>
              </div>
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
              <button
                onClick={() => { saveSettings(settings); flash("Setări salvate"); }}
                className="btn btn-teal btn-lg"
              >
                Salvează
              </button>
              <button
                onClick={() => {
                  const def = { bursaMin: 29, bursaMax: 32, cryptoMin: 20, cryptoMax: 40 };
                  setSettings(def); saveSettings(def);
                  flash("Valori implicite restaurate");
                }}
                className="btn btn-ghost btn-lg"
              >
                Reset la implicit
              </button>
            </div>
            <div className="hint">Valorile alese se păstrează pe toată sesiunea curentă.</div>
          </section>
        )}

        {/* POP-UP payout */}
        {payoutModal.visible && (
          <div className="modal-backdrop">
            <div className="modal-card-pop ui-card">
              <div className="m-title">
                {payoutModal.mode === "FINAL" ? "Ai terminat spălarea" : "Ai întrerupt spălatul"}
              </div>
              <div className="m-sub">{payoutModal.mode === "FINAL" ? "Procesare 100%" : "Plată anticipată"}</div>

              <div className="m-big">
                <div className="k">{payoutModal.mode === "FINAL" ? "Curat disponibil" : "Curat procesat"}</div>
                <div className="v num">${fmt(payoutModal.cleanAmount)}</div>
              </div>

              {payoutModal.mode === "FINAL" ? (
                <div className="panel-inner" style={{ padding: "6px 14px" }}>
                  <div className="row"><span>Taxă transfer bancar (4%)</span><b className="c-rose num">${fmt(payoutModal.feeTransfer)}</b></div>
                  <div className="row"><span>Primești în bancă</span><b className="c-em num">${fmt(payoutModal.cleanAmount - payoutModal.feeTransfer)}</b></div>
                </div>
              ) : (
                <div className="panel-inner" style={{ padding: "6px 14px" }}>
                  <div className="row"><span>Return murdar (după −4%)</span><b className="num">${fmt(payoutModal.dirtyReturn)}</b></div>
                  <div className="row"><span>Taxă early pe murdar neprocesat (4%)</span><b className="c-rose num">${fmt(payoutModal.feeDirtyReturn || 0)}</b></div>
                  <div className="row"><span>Taxă transfer (4%, dacă alegi Bancă)</span><b className="c-rose num">${fmt(payoutModal.feeTransfer)}</b></div>
                </div>
              )}

              <div className="m-sub" style={{ margin: "16px 0 0" }}>Dorești plata</div>
              <div className="m-actions">
                <button onClick={() => { sfx.confirm(); handlePayoutCash(); }} disabled={modalBusy} className="btn btn-go btn-lg">Cash</button>
                <button onClick={() => { sfx.confirm(); handlePayoutBank(); }} disabled={modalBusy} className="btn btn-teal btn-lg">Bancar (−4%)</button>
                <button onClick={handlePayoutCancel} disabled={modalBusy} className="btn btn-ghost btn-lg">Anulează</button>
              </div>
            </div>
          </div>
        )}

        {/* FOOTER */}
        <footer className="foot">
          Made by <b>Stifyy</b> in colaboration with <b>Mr Yobeu</b>.
        </footer>
      </div>

      {notice && <div className={`notice ${notice.kind}`}>{notice.msg}</div>}
    </div>
  );
}

const TX_META: Record<TxType, { label: string; tone: string }> = {
  PROCESS_START: { label: "Start procesare", tone: "cy" },
  PROCESS_COMPLETE: { label: "Procesare finalizată", tone: "em" },
  WITHDRAW_EARLY: { label: "Întrerupt", tone: "amber" },
  BANK_TRANSFER: { label: "Transfer bancar", tone: "cy" },
  CASH_OUT: { label: "Cash", tone: "em" },
  DIRTY_RETURN: { label: "Return murdar", tone: "rose" },
};

/** Session side panel */
function SessionPanel({
  amount,
  processedFrac,
  currentLoss,         // fracție 0..1 (EWMA pentru UI)
  fmt,
  lossPctInteger,      // afiș pentru % întreg (EWMA)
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

  return (
    <section className="ui-card card-pad">
      <div className="sess-title">Sesiune curentă</div>

      <div className="hero">
        <div className="hero-k">Total dacă oprești acum</div>
        <div className="hero-v num">${fmt(totalIfEarlyNow)}</div>
      </div>

      <Row k="Suma selectată" v={`$${fmt(amount)}`} />
      <Row k="Procesată" v={`$${fmt(processedAmt)}`} />
      <Row k="Curat (acum)" v={`$${fmt(cleanNow)}`} accent="green" />
      <Row k="Return murdar (acum, −4%)" v={`$${fmt(dirtyReturnIfEarly)}`} accent="red" />
      <Row
        k="P/L pe partea procesată"
        v={`${profitOnProcessedNow >= 0 ? "+" : "−"}$${fmt(Math.abs(profitOnProcessedNow))}`}
        accent={profitOnProcessedNow >= 0 ? "green" : "red"}
      />
      <Row k="Rata conversie" v={`${lossPctInteger}%`} accent="green" />
    </section>
  );
}

function Row({ k, v, accent }: { k: string; v: string; accent?: "green" | "red" }) {
  return (
    <div className="row">
      <span>{k}</span>
      <b className={`num ${accent === "green" ? "c-em" : accent === "red" ? "c-rose" : ""}`}>{v}</b>
    </div>
  );
}
