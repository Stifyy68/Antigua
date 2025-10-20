"use client";

import React, { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";

// Overlays (din components)
import DarkWebIntro from "./components/DarkWebIntro";
import IntroLogin from "./components/IntroLogin";
import GreetingToast from "./components/GreetingToast";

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
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    roundRect(ctx, leftPad, railY, railW, railH, 4);
    ctx.fill();

    // Progress
    const progW = Math.max(0, Math.min(railW, (railW * pct) / 100));
    const grad = ctx.createLinearGradient(leftPad, 0, leftPad + progW, 0);
    grad.addColorStop(0, "#1dd1a1");
    grad.addColorStop(1, "#22c55e");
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
    if (amount <= 0) return alert("Introdu o sumă pozitivă.");
    if (amount > dirtyMoney) return alert("Nu ai suficienți bani murdari.");

    // REȚINEM BANII LA START (escrow)
    setDirtyMoney((d) => d - amount);

    // Resetăm ratele
    lossSumRef.current = 0;
    lossCountRef.current = 0;
    hasEwmaRef.current = false;
    lossEwmaRef.current = 0;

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

  return (
    <div
      ref={rootRef}
      onMouseMove={onMouseMove}
      style={styles.page}
      className="aurora has-spotlight animate-fade-in"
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

      {/* Header */}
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
              {/* Eliminat progress-rail-ul DOM de jos; acum bara e desenată în canvas mai sus */}
              <div style={{ marginTop: 8, color: "#94a3b8" }}>
                Progres: <b style={{ color: "white" }}>{progressPct.toFixed(1)}%</b> &nbsp; | &nbsp;
                {isRunning ? (
                  <>Rata curentă: <b style={{ color: "#34d399" }}>{Math.round(currentDisplayLossPct())}%</b></>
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
              currentLoss={currentLossFracForUI()}
              fmt={fmt}
              lossPctInteger={Math.round(currentDisplayLossPct())}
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
              <div style={styles.hint}>Se mapează din grafic (close 60–100) invers în acest interval.</div>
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
              <div style={styles.hint}>Close mai mare ⇒ pierdere mai mică. UI folosește EWMA pentru a fi mai “vie”.</div>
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
            Valorile alese se păstrează pe toată sesiunea curentă.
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
        Rata Conversie: <b style={{ color: "#34d399" }}>{lossPctInteger}%</b>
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
