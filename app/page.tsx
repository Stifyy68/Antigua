"use client";

import React, { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";

type Market = "BURSA" | "CRYPTO";

type Candle = {
  t: number;      // 0..100 (progres)
  open: number;
  high: number;
  low: number;
  close: number;
};

export default function Page() {
  // Wallet
  const [dirtyMoney, setDirtyMoney] = useState<number>(10_000_000);
  const [cleanMoney, setCleanMoney] = useState<number>(0);

  // Controls
  const [market, setMarket] = useState<Market>("BURSA");
  const [amount, setAmount] = useState<number>(100_000);
  const [daySeconds, setDaySeconds] = useState<number>(60); // 1 "zi" pe site
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Session
  const [hash, setHash] = useState<string>("");
  const [progressPct, setProgressPct] = useState<number>(0); // 0..100
  const [candles, setCandles] = useState<Candle[]>([]);
  const rafRef = useRef<number | null>(null);
  const startAtRef = useRef<number>(0);

  // Procese curente
  const processedFracRef = useRef<number>(0); // 0..1 din batch
  const currentLossRef = useRef<number>(0);   // loss curent (random în [min,max])
  const lossValRef = useRef<number>(0);       // pentru random-walk neted

  // Deposit helper
  const [depositVal, setDepositVal] = useState<number>(100_000);

  // UTIL
  const fmt = (n: number) =>
    n.toLocaleString(undefined, { maximumFractionDigits: 2 });

  const lossRange = (m: Market) =>
    m === "BURSA" ? { min: 0.29, max: 0.32 } : { min: 0.20, max: 0.40 };

  // ----------------- CANDLE GENERATOR (vizual) -----------------
  const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

  const nextCandle = (prev: Candle | null): Candle => {
    const base = prev ? prev.close : 80;
    const vol = market === "BURSA" ? 0.6 : 1.6; // variație vizuală
    const drift = 0; // fără bias direcțional
    const delta = (Math.random() - 0.5) * 2 * vol + drift;
    const open = base;
    const close = clamp(open + delta, 60, 100);
    const wick = Math.abs(delta) + Math.random() * (vol * 0.6);
    const high = clamp(Math.max(open, close) + Math.random() * wick, 60, 100);
    const low = clamp(Math.min(open, close) - Math.random() * wick, 60, 100);
    const tPlot = processedFracRef.current * 100;
    return { t: tPlot, open, high, low, close };
  };

  // ----------------- CANVAS CHART -----------------
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draw = () => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;

    const W = cvs.width;
    const H = cvs.height;
    ctx.clearRect(0, 0, W, H);

    // bg
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, W, H);

    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    const gridY = 6, gridX = 10;
    for (let i = 1; i < gridY; i++) {
      const y = (H * i) / gridY;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for (let i = 1; i < gridX; i++) {
      const x = (W * i) / gridX;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }

    // scale
    const valToY = (v: number) => {
      const min = 60, max = 100;
      const p = (v - min) / (max - min);
      return H - p * H;
    };

    // candles
    const n = candles.length;
    if (!n) return;
    const pad = 16;
    const plotW = W - pad * 2;
    const candleW = Math.max(3, Math.min(14, plotW / Math.max(20, n)));
    const gap = 2;

    candles.forEach((c, i) => {
      const x = pad + i * (candleW + gap);
      const yOpen = valToY(c.open);
      const yClose = valToY(c.close);
      const yHigh = valToY(c.high);
      const yLow = valToY(c.low);
      const bullish = c.close >= c.open;

      // wick
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.moveTo(x + candleW / 2, yHigh);
      ctx.lineTo(x + candleW / 2, yLow);
      ctx.stroke();

      // body
      ctx.fillStyle = bullish ? "#22c55e" : "#ef4444";
      const top = Math.min(yOpen, yClose);
      const h = Math.max(2, Math.abs(yClose - yOpen));
      ctx.fillRect(x, top, candleW, h);
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.strokeRect(x, top, candleW, h);
    });

    // progress overlay
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fillRect(0, H - 6, (W * progressPct) / 100, 6);
  };

  useEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, progressPct, market]);

  // ----------------- LOOP: PROGRES + LOSS RANDOM -----------------
  useEffect(() => {
    if (!isRunning) return;
    const totalMs = daySeconds * 1000;
    startAtRef.current = performance.now();

    // inițializează loss random în interval
    const { min, max } = lossRange(market);
    if (lossValRef.current === 0) {
      lossValRef.current = min + Math.random() * (max - min);
    }

    const stepStrength =
      market === "BURSA"
        ? (max - min) * 0.05 // pași mici, mai stabili
        : (max - min) * 0.12; // pași mai mari, mai volatili

    const tick = () => {
      const now = performance.now();
      const elapsed = now - (startAtRef.current || now);
      const frac = clamp(elapsed / totalMs, 0, 1);
      processedFracRef.current = frac;     // DOAR progresul procesării
      setProgressPct(frac * 100);

      // >>> LOSS RANDOM în interval (random walk bounded), NU crește cu timpul
      let lv = lossValRef.current;
      lv += (Math.random() - 0.5) * 2 * stepStrength; // mică mișcare random
      // atrași ușor înapoi dacă ieșim
      if (lv < min) lv = min + (min - lv) * 0.25;
      if (lv > max) lv = max - (lv - max) * 0.25;
      lossValRef.current = clamp(lv, min, max);
      currentLossRef.current = lossValRef.current;

      // adaugă candlestick periodic
      if (candles.length === 0 || Math.random() < 0.7) {
        setCandles((prev) => [...prev, nextCandle(prev.at(-1) || null)].slice(-120));
      }

      if (frac < 1 && isRunning) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        completeProcess(); // finalizează cu loss-ul curent (random)
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, daySeconds, market]);

  // ----------------- ACTIONS -----------------
  const start = () => {
    if (isRunning) return;
    if (amount <= 0) return alert("Introdu o sumă pozitivă.");
    if (amount > dirtyMoney) return alert("Nu ai suficienți bani murdari.");

    setHash(uuidv4().replace(/-/g, "") + Math.random().toString(36).slice(2));
    setCandles([{ t: 0, open: 80, high: 82, low: 78, close: 80 }]);
    processedFracRef.current = 0;
    // setăm un loss random inițial în interval
    const { min, max } = lossRange(market);
    lossValRef.current = min + Math.random() * (max - min);
    currentLossRef.current = lossValRef.current;
    setProgressPct(0);
    setIsRunning(true);
  };

  const completeProcess = () => {
    // finalizează cu loss-ul curent (deja random)
    const finalLoss = currentLossRef.current;
    const clean = amount * (1 - finalLoss);
    setDirtyMoney((d) => d - amount);
    setCleanMoney((c) => c + clean);
    setIsRunning(false);
    setProgressPct(100);
  };

  const withdrawEarly = () => {
    if (!isRunning) return;
    setIsRunning(false);

    const frac = processedFracRef.current;      // cât din batch s-a procesat
    const loss = currentLossRef.current;        // loss random curent
    const processed = amount * frac;            // partea deja procesată
    const cleanPart = processed * (1 - loss);   // curatul obținut pe partea procesată
    const unprocessed = amount - processed;     // partea neprocesată
    const returnedDirty = unprocessed * 0.96;   // -4% fee

    setDirtyMoney((d) => d - amount + returnedDirty);
    setCleanMoney((c) => c + cleanPart);
  };

  const resetSession = () => {
    setIsRunning(false);
    setCandles([]);
    setProgressPct(0);
    processedFracRef.current = 0;
    currentLossRef.current = 0;
    lossValRef.current = 0;
    setHash("");
  };

  const depositDirty = () => {
    if (!depositVal || depositVal <= 0) return;
    setDirtyMoney((d) => d + depositVal);
  };

  // Derived display
  const processedAmt = amount * processedFracRef.current;
  const cleanNow = processedAmt * (1 - currentLossRef.current);
  const returnedIfNow = (amount - processedAmt) * 0.96;
  const totalIfWithdrawNow = cleanNow + returnedIfNow;
  const profitOnProcessedNow = cleanNow - processedAmt;

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.brand}>
          <span style={styles.logo}>¥</span>
          <span style={styles.title}>Stifyy Trading</span>
        </div>
        <div style={styles.wallet}>
          <div> Murdari: <b style={{ color: "#f87171" }}>${fmt(dirtyMoney)}</b></div>
          <div> Curăți: <b style={{ color: "#34d399" }}>${fmt(cleanMoney)}</b></div>
        </div>
      </div>

      {/* Card */}
      <div style={styles.card}>
        {/* Controls */}
        <div style={styles.controls}>
          <label> Piață&nbsp;
            <select
              value={market}
              onChange={(e) => setMarket(e.target.value as Market)}
              style={styles.input}>
              <option value="BURSA">BURSĂ (volatilitate mică)</option>
              <option value="CRYPTO">CRYPTO (volatilitate mare)</option>
            </select>
          </label>

          <label> Suma (murdar)&nbsp;
            <input
              type="number"
              min={1000}
              value={amount}
              onChange={(e) => setAmount(parseFloat(e.target.value || "0"))}
              style={{ ...styles.input, width: 140, textAlign: "right" }}
            />
          </label>

          <label> 1 zi =&nbsp;
            <select
              value={daySeconds}
              onChange={(e) => setDaySeconds(parseInt(e.target.value))}
              style={styles.input}>
              <option value={30}>30s</option>
              <option value={60}>60s</option>
              <option value={300}>5m</option>
            </select>
          </label>

          {!isRunning ? (
            <button onClick={start} style={{ ...styles.btn, background: "#16a34a" }}>Start</button>
          ) : (
            <button onClick={withdrawEarly} style={{ ...styles.btn, background: "#f59e0b" }}>Withdraw early</button>
          )}

          <button onClick={resetSession} style={{ ...styles.btn, background: "#dc2626" }}>Reset</button>
        </div>

        {/* Deposit */}
        <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="number"
            value={depositVal}
            onChange={(e) => setDepositVal(parseFloat(e.target.value || "0"))}
            style={{ ...styles.input, width: 160 }}
          />
          <button onClick={depositDirty} style={{ ...styles.btn, background: "#2563eb" }}>Depune murdar</button>
          <span style={{ fontSize: 12, color: "#94a3b8" }}>(Adaugă bani murdari în wallet)</span>
        </div>

        {/* Hash */}
        <div style={{ marginTop: 6, fontSize: 12, color: "#94a3b8" }}>
          {hash ? <>seed/hash: <span style={{ fontFamily: "monospace" }}>{hash.slice(0, 18)}...</span></> : "Nu este sesiune activă"}
        </div>

        {/* Chart + Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16, marginTop: 16 }}>
          {/* Chart */}
          <div style={styles.chartCard}>
            <div style={{ fontSize: 13, color: "#cbd5e1", marginBottom: 6 }}>Grafic (candlestick, simulare)</div>
            <canvas ref={canvasRef} width={800} height={360} style={styles.canvas} />
            <div style={{ marginTop: 8, fontSize: 12, color: "#94a3b8" }}>
              Progres: <b style={{ color: "white" }}>{progressPct.toFixed(1)}%</b> &nbsp;|&nbsp;
              Loss range {market === "BURSA" ? "29–32%" : "20–40%"} — curent ~{" "}
              {(currentLossRef.current * 100).toFixed(2)}%
            </div>
          </div>

          {/* Stats */}
          <div style={styles.statsCard}>
            <div style={styles.statRow}><span>Suma procesată</span><b>${fmt(processedAmt)}</b></div>
            <div style={styles.statRow}><span>Curat procesat (acum)</span><b style={{ color: "#34d399" }}>${fmt(cleanNow)}</b></div>
            <div style={styles.statRow}><span>Returnat murdar dacă retragi acum (după fee)</span><b style={{ color: "#f87171" }}>${fmt(returnedIfNow)}</b></div>
            <div style={styles.statRow}><span>Total estimat dacă retragi acum</span><b>${fmt(totalIfWithdrawNow)}</b></div>
            <div style={styles.statRow}><span>Profit pe partea procesată (acum)</span>
              <b style={{ color: profitOnProcessedNow >= 0 ? "#34d399" : "#f87171" }}>
                ${fmt(profitOnProcessedNow)}
              </b>
            </div>
          </div>
        </div>

        {/* Notes */}
        <ul style={{ marginTop: 14, fontSize: 13, color: "#94a3b8", lineHeight: 1.5 }}>
          <li>Loss-ul este <b>RANDOM</b> în intervalul pieței și se mișcă natural (random walk) — <u>NU crește cu timpul</u>.</li>
          <li>Progresul în timp afectează doar cât din sumă e procesată (0→100%).</li>
          <li>Retragere devreme: curatul pe partea procesată + restul murdar −4% fee.</li>
          <li>La 100%, se aplică loss-ul curent (random) pentru întreaga sumă.</li>
        </ul>
      </div>
    </div>
  );
}

/* --------------------- styles (inline) --------------------- */
const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#0b1220",
    color: "white",
    padding: 20,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 16,
    fontFamily:
      "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
  },
  header: {
    width: "100%",
    maxWidth: 1100,
    background: "#0f172a",
    border: "1px solid #1f2937",
    borderRadius: 14,
    padding: 12,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: { display: "flex", alignItems: "center", gap: 10 },
  logo: {
    display: "inline-grid",
    placeItems: "center",
    width: 28,
    height: 28,
    borderRadius: 6,
    background: "#10b981",
    color: "#052e2b",
    fontWeight: 900,
  },
  title: { fontSize: 22, fontWeight: 800, color: "#a7f3d0" },
  wallet: { display: "flex", gap: 18, fontSize: 14, color: "#cbd5e1" },
  card: {
    width: "100%",
    maxWidth: 1100,
    background: "#0f172a",
    border: "1px solid #1f2937",
    borderRadius: 14,
    padding: 16,
  },
  controls: {
    display: "flex",
    flexWrap: "wrap",
    gap: 10,
    alignItems: "center",
    fontSize: 14,
  },
  input: {
    background: "#111827",
    color: "white",
    border: "1px solid #374151",
    padding: "8px 10px",
    borderRadius: 8,
    outline: "none",
  },
  btn: {
    color: "white",
    border: "none",
    padding: "8px 12px",
    borderRadius: 10,
    cursor: "pointer",
    fontWeight: 700,
  },
  chartCard: {
    background: "#0b1220",
    borderRadius: 12,
    padding: 10,
    border: "1px solid #1f2937",
  },
  statsCard: {
    background: "#0b1220",
    borderRadius: 12,
    padding: 12,
    border: "1px solid #1f2937",
    display: "flex",
    flexDirection: "column",
    gap: 8,
    fontSize: 14,
  },
  statRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  canvas: {
    width: "100%",
    height: 360,
    borderRadius: 8,
    display: "block",
  },
};
