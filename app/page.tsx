"use client";

import React, { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";

/** Types */
type Market = "BURSA" | "CRYPTO";
type Tab = "TRADING" | "SIMULARE";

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

export default function Page() {
  /** WALLET */
  const [dirtyMoney, setDirtyMoney] = useState<number>(10_000_000);
  const [cleanMoney, setCleanMoney] = useState<number>(0);
  const [bankBalance, setBankBalance] = useState<number>(0);

  /** UI */
  const [tab, setTab] = useState<Tab>("TRADING");

  /** TRADING STATE */
  const [market, setMarket] = useState<Market>("CRYPTO"); // default CRYPTO
  const [amount, setAmount] = useState<number>(1_000_000); // default 1M
  const [daySeconds, setDaySeconds] = useState<number>(10); // 1 „zi” = 10s
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [hash, setHash] = useState<string>("");

  // loss random bounded
  const lossValRef = useRef<number>(0);
  const currentLossRef = useRef<number>(0);
  const processedFracRef = useRef<number>(0);

  // timer (resume corect)
  const baseStartMsRef = useRef<number>(0);

  // chart
  const [candles, setCandles] = useState<
    { t: number; open: number; high: number; low: number; close: number }[]
  >([]);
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

  const lossRange = (m: Market) => (m === "BURSA" ? { min: 0.29, max: 0.32 } : { min: 0.20, max: 0.40 });
  const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

  /** CANDLE GENERATOR */
  const nextCandle = (prev: any, marketSel: Market) => {
    const base = prev ? prev.close : 80;
    const vol = marketSel === "BURSA" ? 0.6 : 1.6;
    const delta = (Math.random() - 0.5) * 2 * vol;
    thead; const open = base;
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

    // progress
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(0, H - 6, (W * progressPct) / 100, 6);
  };

  useEffect(() => {
    drawChart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, progressPct, market]);

  /** LOOP: progres + loss RANDOM bounded */
  useEffect(() => {
    if (!isRunning) return;

    const totalMs = daySeconds * 1000;
    baseStartMsRef.current = performance.now() - processedFracRef.current * totalMs;

    const { min, max } = lossRange(market);
    if (!lossValRef.current) lossValRef.current = min + Math.random() * (max - min);
    currentLossRef.current = lossValRef.current;

    const stepStrength = market === "BURSA" ? (max - min) * 0.06 : (max - min) * 0.14;

    const tick = () => {
      const now = performance.now();
      const elapsed = now - baseStartMsRef.current;
      const frac = clamp(elapsed / totalMs, 0, 1);

      processedFracRef.current = frac;
      setProgressPct(frac * 100);

      // random walk bounded
      let lv = lossValRef.current + (Math.random() - 0.5) * 2 * stepStrength;
      if (lv < min) lv = min + (min - lv) * 0.25;
      if (lv > max) lv = max - (lv - max) * 0.25;
      lv = clamp(lv, min, max);
      lossValRef.current = lv;
      currentLossRef.current = lv;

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

    setHash(uuidv4().replace(/-/g, "") + Math.random().toString(36).slice(2));
    setCandles([{ t: 0, open: 80, high: 82, low: 78, close: 80 }]);
    processedFracRef.current = 0;

    const { min, max } = lossRange(market);
    const initLoss = min + Math.random() * (max - min);
    lossValRef.current = initLoss;
    currentLossRef.current = initLoss;

    setProgressPct(0);
    setIsRunning(true);

    pushTx({
      id: uuidv4(),
      ts: Date.now(),
      type: "PROCESS_START",
      market,
      amountDirty: amount,
      note: `Start procesare ${market} — reținut $${fmt(amount)} din Murdari.`,
    });
  };

  const openPayoutModalEarly = () => {
    const frac = processedFracRef.current;
    const loss = currentLossRef.current;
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
    const finalLoss = currentLossRef.current;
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
    currentLossRef.current = 0;
    lossValRef.current = 0;
    setHash("");
  };

  /** SIMULARE TAB */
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
    // cap la 100001
    const runs = Math.max(1, Math.min(100_001, Math.floor(simRuns)));
    const { min, max } = lossRange(simMarket);
    const rows: SimRow[] = new Array(runs);

    for (let i = 0; i < runs; i++) {
      const loss = min + Math.random() * (max - min);
      const clean = simAmount * (1 - loss);
      rows[i] = { clean, lossPct: loss * 100 };
    }

    // sort DESC by clean
    rows.sort((a, b) => b.clean - a.clean);

    // stats
    let total = 0, totalLoss = 0;
    let minVal = rows[0].clean, maxVal = rows[0].clean;
    let minLoss = rows[0].lossPct, maxLoss = rows[0].lossPct;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      total += r.clean;
      totalLoss += r.lossPct;
      if (r.clean < minVal) minVal = r.clean;
      if (r.clean > maxVal) maxVal = r.clean;
      if (r.lossPct < minLoss) minLoss = r.lossPct;
      if (r.lossPct > maxLoss) maxLoss = r.lossPct;
    }

    setSimResults(rows); // ATENȚIE: poate fi mare, dar asta ai cerut
    setSimStats({
      total,
      avg: total / rows.length,
      min: minVal,
      max: maxVal,
      avgLossPct: totalLoss / rows.length,
      minLossPct: minLoss,
      maxLossPct: maxLoss,
      count: rows.length,
    });
  };

  /** CLEANUP RAF */
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  /** RENDER */
  return (
    <div style={styles.page}>
      {/* Header minimal (fără text suplimentar) */}
      <header style={styles.header}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={styles.logo}>¥</div>
          <div style={{ fontWeight: 800, color: "#a7f3d0", fontSize: 20 }}>Stifyy Trading</div>
        </div>

        <div style={styles.wallet}>
          <div style={{ color: "#f87171" }}>Murdari: <b>${fmt(dirtyMoney)}</b></div>
          <div style={{ color: "#34d399" }}>Curăți: <b>${fmt(cleanMoney)}</b></div>
          <div style={{ color: "#60a5fa" }}>Banca: <b>${fmt(bankBalance)}</b></div>
        </div>
      </header>

      {/* Tabs */}
      <div style={styles.tabs}>
        <button onClick={() => setTab("TRADING")} style={{ ...styles.tabBtn, ...(tab === "TRADING" ? styles.tabActive : {}) }}>
          Trading
        </button>
        <button onClick={() => setTab("SIMULARE")} style={{ ...styles.tabBtn, ...(tab === "SIMULARE" ? styles.tabActive : {}) }}>
          Simulare
        </button>
      </div>

      {tab === "TRADING" ? (
        <main style={styles.card}>
          {/* Controls */}
          <div style={styles.controlsRow}>
            <label style={styles.label}>Piață
              <select value={market} onChange={(e) => setMarket(e.target.value as Market)} style={styles.input}>
                <option value="CRYPTO">CRYPTO (loss 20–40%)</option>
                <option value="BURSA">BURSĂ (loss 29–32%)</option>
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
              <button onClick={startProcess} style={{ ...styles.btn, background: "#16a34a" }}>Start</button>
            ) : (
              <button onClick={withdrawEarly} style={{ ...styles.btn, background: "#f59e0b" }}>Întrerupe & plătește</button>
            )}

            <button onClick={resetSession} style={{ ...styles.btn, background: "#ef4444" }}>Reset</button>
          </div>

          {/* Hash */}
          <div style={{ marginTop: 6, color: "#94a3b8", fontSize: 12 }}>
            {hash ? <>seed: <span style={{ fontFamily: "monospace" }}>{hash.slice(0, 18)}...</span></> : "—"}
          </div>

          {/* Chart + Panel */}
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginTop: 12 }}>
            <div style={styles.chartCard}>
              <canvas ref={canvasRef} width={900} height={380} style={{ width: "100%", height: 380, borderRadius: 8 }} />
              <div style={{ marginTop: 8, color: "#94a3b8" }}>
                Progres: <b style={{ color: "white" }}>{progressPct.toFixed(1)}%</b> &nbsp; | &nbsp;
                Loss curent: <b style={{ color: "#34d399" }}>{(currentLossRef.current * 100).toFixed(2)}%</b>
              </div>
            </div>

            <SessionPanel
              amount={amount}
              processedFrac={processedFracRef.current}
              currentLoss={currentLossRef.current}
              fmt={fmt}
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
                  <div key={tx.id} style={styles.txRow}>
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
      ) : (
        <main style={styles.card}>
          <div style={styles.controlsRow}>
            <label style={styles.label}>Piață
              <select value={simMarket} onChange={(e) => setSimMarket(e.target.value as Market)} style={styles.input}>
                <option value="CRYPTO">CRYPTO (20–40%)</option>
                <option value="BURSA">BURSĂ (29–32%)</option>
              </select>
            </label>
            <label style={styles.label}>Suma per simulare
              <input type="number" value={simAmount} onChange={(e) => setSimAmount(Number(e.target.value))} style={{ ...styles.input, width: 160 }} />
            </label>
            <label style={styles.label}>Număr simulări
              <input type="number" value={simRuns} min={1} max={100001} onChange={(e) => setSimRuns(Number(e.target.value))} style={{ ...styles.input, width: 130 }} />
            </label>
            <button onClick={runSimulation} style={{ ...styles.btn, background: "#0ea5a4" }}>Rulează</button>
          </div>

          {simStats && (
            <div style={styles.simStats}>
              <div>Total curat: <b>${fmt(simStats.total)}</b></div>
              <div>Medie/simulare: <b>${fmt(simStats.avg)}</b></div>
              <div>Min: <b>${fmt(simStats.min)}</b></div>
              <div>Max: <b>${fmt(simStats.max)}</b></div>
              <div>| Pierdere medie: <b>{simStats.avgLossPct.toFixed(2)}%</b></div>
              <div>Min pierdere: <b>{simStats.minLossPct.toFixed(2)}%</b></div>
              <div>Max pierdere: <b>{simStats.maxLossPct.toFixed(2)}%</b></div>
              <div>| Rulari: <b>{simStats.count.toLocaleString()}</b></div>
            </div>
          )}

          {simResults.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 700, color: "#cbd5e1", marginBottom: 8 }}>
                Rezultate (descrescător după curat)
              </div>
              {/* listă simplă (mai ușoară decât grid de carduri) */}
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
                        <td style={{ ...td, color: "#94a3b8" }}>{r.lossPct.toFixed(2)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      )}

      {/* POP-UP payout */}
      {payoutModal.visible && (
        <div style={styles.modalBackdrop}>
          <div style={styles.modalCard}>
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
              <button onClick={handlePayoutCash} disabled={modalBusy} style={{ ...styles.btn, background: modalBusy ? "#16a34aaa" : "#16a34a", pointerEvents: modalBusy ? "none" : "auto" }}>
                Cash
              </button>
              <button onClick={handlePayoutBank} disabled={modalBusy} style={{ ...styles.btn, background: modalBusy ? "#0ea5a4aa" : "#0ea5a4", pointerEvents: modalBusy ? "none" : "auto" }}>
                Transfer Bancar (−4%)
              </button>
              <button onClick={handlePayoutCancel} disabled={modalBusy} style={{ ...styles.btn, background: "#374151" }}>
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

function SessionPanel({
  amount,
  processedFrac,
  currentLoss,
  fmt,
}: {
  amount: number;
  processedFrac: number;
  currentLoss: number;
  fmt: (n: number) => string;
}) {
  const processedAmt = amount * processedFrac;
  const cleanNow = processedAmt * (1 - currentLoss);
  const unprocessed = amount - processedAmt;
  const dirtyReturnIfEarly = unprocessed * 0.96;
  const totalIfEarlyNow = cleanNow + dirtyReturnIfEarly;
  const profitOnProcessedNow = cleanNow - processedAmt;

  return (
    <div style={styles.panel}>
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
        Loss curent: <b style={{ color: "#34d399" }}>{(currentLoss * 100).toFixed(2)}%</b>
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
    borderRadius: 10,
    padding: 10,
  },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 8,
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
    borderRadius: 10,
    padding: 6,
  },
  tabBtn: {
    background: "transparent",
    border: "1px solid rgba(255,255,255,0.05)",
    color: "#cbd5e1",
    padding: "8px 12px",
    borderRadius: 8,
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
    borderRadius: 10,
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
    padding: "8px 12px",
    borderRadius: 8,
    border: "none",
    color: "white",
    fontWeight: 800,
    cursor: "pointer",
  },
  chartCard: {
    background: "#061021",
    border: "1px solid rgba(255,255,255,0.04)",
    borderRadius: 10,
    padding: 10,
  },
  panel: {
    background: "#061021",
    border: "1px solid rgba(255,255,255,0.04)",
    borderRadius: 10,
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
  modalBackdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.55)",
    display: "grid",
    placeItems: "center",
    zIndex: 50,
  },
  modalCard: {
    width: 460,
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
    borderRadius: 8,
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
