"use client";

import React, { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";

/**
 * Stifyy Trading — single file app/page.tsx
 * - wallet client-side
 * - process BURSĂ / CRYPTO (loss random bounded)
 * - withdraw early
 * - bank transfers with -4% fee
 * - police raid chance -> pending transfer -> cooldown 10m OR fast (scaled)
 * - transaction history (statement)
 * - default 1 "day" = 10s (quick test)
 *
 * Copy/paste exact în app/page.tsx
 */

/* ---------------- types ---------------- */
type Market = "BURSA" | "CRYPTO";
type TxType = 
  | "PROCESS_START"
  | "PROCESS_COMPLETE"
  | "WITHDRAW_EARLY"
  | "BANK_TRANSFER"
  | "BANK_PENDING"
  | "BANK_RELEASED"
  | "RAID_TRIGGERED"
  | "DEPOSIT";

type Tx = {
  id: string;
  ts: number;
  type: TxType;
  market?: Market;
  amountDirty?: number; // murdar
  amountClean?: number; // curat
  note?: string;
};

/* ---------------- App ---------------- */
export default function Page() {
  // Wallet
  const [dirtyMoney, setDirtyMoney] = useState<number>(10_000_000); // start 10M murdar
  const [cleanMoney, setCleanMoney] = useState<number>(0);
  const [bankBalance, setBankBalance] = useState<number>(0); // funds in bank (released)
  const [bankPending, setBankPending] = useState<{ id: string; amount: number; releaseAt?: number } | null>(null);

  // Process controls
  const [market, setMarket] = useState<Market>("BURSA");
  const [amount, setAmount] = useState<number>(100_000);
  const [daySeconds, setDaySeconds] = useState<number>(10); // default 10s per "zi"
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Raid / bank settings
  const [raidChancePercent, setRaidChancePercent] = useState<number>(15); // % chance on transfer
  const [fastCooldown, setFastCooldown] = useState<boolean>(true); // scale cooldown to sim speed
  const COOLDOWN_MINUTES = 10; // nominal 10 minutes

  // Simulation state
  const [progressPct, setProgressPct] = useState<number>(0);
  const [hash, setHash] = useState<string>("");
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const rafRef = useRef<number | null>(null);
  const startAtRef = useRef<number>(0);
  const processedFracRef = useRef<number>(0);
  const currentLossRef = useRef<number>(0);
  const lossValRef = useRef<number>(0);
  const [candles, setCandles] = useState<
    { t: number; open: number; high: number; low: number; close: number }[]
  >([]);

  // helper format
  const fmt = (n: number) =>
    n >= 1000000
      ? `${(n / 1000000).toFixed(2)}M`
      : n >= 1000
      ? `${Math.round(n / 1000)}k`
      : n.toFixed(2);

  // loss ranges
  const lossRange = (m: Market) => (m === "BURSA" ? { min: 0.29, max: 0.32 } : { min: 0.2, max: 0.4 });

  /* ---------------- transactions helper ---------------- */
  const pushTx = (tx: Tx) => setTransactions((t) => [tx, ...t].slice(0, 200));

  /* ---------------- random walk + chart ---------------- */
  const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
  const nextCandle = (prev: any) => {
    const base = prev ? prev.close : 80;
    const vol = market === "BURSA" ? 0.6 : 1.6;
    const delta = (Math.random() - 0.5) * 2 * vol;
    const open = base;
    const close = clamp(open + delta, 60, 100);
    const wick = Math.abs(delta) + Math.random() * (vol * 0.6);
    const high = clamp(Math.max(open, close) + Math.random() * wick, 60, 100);
    const low = clamp(Math.min(open, close) - Math.random() * wick, 60, 100);
    const tPlot = processedFracRef.current * 100;
    return { t: tPlot, open, high, low, close };
  };

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const drawChart = () => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;
    const W = cvs.width;
    const H = cvs.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#071029";
    ctx.fillRect(0, 0, W, H);
    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    const rows = 6;
    for (let i = 1; i < rows; i++) {
      const y = (H * i) / rows;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    // draw candles
    if (!candles.length) return;
    const pad = 12;
    const plotW = W - pad * 2;
    const candleW = Math.max(3, Math.min(16, plotW / Math.max(20, candles.length)));
    const gap = 2;
    const valToY = (v: number) => {
      const min = 60,
        max = 100;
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
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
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
    // progress bar
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(0, H - 6, (W * progressPct) / 100, 6);
  };

  useEffect(() => {
    drawChart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, progressPct, market]);

  /* ---------------- simulation loop ---------------- */
  useEffect(() => {
    if (!isRunning) return;
    const totalMs = daySeconds * 1000;
    startAtRef.current = performance.now();
    const { min, max } = lossRange(market);
    // init lossVal
    if (!lossValRef.current) lossValRef.current = min + Math.random() * (max - min);
    currentLossRef.current = lossValRef.current;
    const stepStrength = market === "BURSA" ? (max - min) * 0.06 : (max - min) * 0.14;

    const tick = () => {
      const now = performance.now();
      const elapsed = now - startAtRef.current;
      const frac = clamp(elapsed / totalMs, 0, 1);
      processedFracRef.current = frac;
      setProgressPct(frac * 100);

      // random walk for loss (bounded)
      let lv = lossValRef.current + (Math.random() - 0.5) * 2 * stepStrength;
      if (lv < min) lv = min + (min - lv) * 0.25;
      if (lv > max) lv = max - (lv - max) * 0.25;
      lv = clamp(lv, min, max);
      lossValRef.current = lv;
      currentLossRef.current = lv;

      // occasionally add candle
      if (!candles.length || Math.random() < 0.7) {
        setCandles((prev) => [...prev, nextCandle(prev[prev.length - 1] || null)].slice(-140));
      }

      if (frac < 1 && isRunning) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        // finish using the currentLossRef as final
        finalizeProcess();
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, daySeconds, market]);

  /* ---------------- process actions ---------------- */
  const startProcess = () => {
    if (isRunning) return;
    if (amount <= 0) return alert("Introdu o sumă pozitivă.");
    if (amount > dirtyMoney) return alert("Nu ai suficienți bani murdari.");
    setHash(uuidv4().replace(/-/g, "") + Math.random().toString(36).slice(2));
    setCandles([{ t: 0, open: 80, high: 82, low: 78, close: 80 }]);
    processedFracRef.current = 0;
    // init loss random
    const { min, max } = lossRange(market);
    lossValRef.current = min + Math.random() * (max - min);
    currentLossRef.current = lossValRef.current;
    setProgressPct(0);
    setIsRunning(true);
    // log tx
    pushTx({
      id: uuidv4(),
      ts: Date.now(),
      type: "PROCESS_START",
      market,
      amountDirty: amount,
      note: `Start procesare ${market}`,
    });
  };

  const finalizeProcess = () => {
    const finalLoss = currentLossRef.current;
    const clean = amount * (1 - finalLoss);
    setDirtyMoney((d) => d - amount);
    setCleanMoney((c) => c + clean);
    setIsRunning(false);
    setProgressPct(100);
    pushTx({
      id: uuidv4(),
      ts: Date.now(),
      type: "PROCESS_COMPLETE",
      market,
      amountDirty: amount,
      amountClean: clean,
      note: `Procesare finalizată — loss ${Math.round(finalLoss * 10000) / 100}%`,
    });
  };

  const withdrawEarly = () => {
    if (!isRunning) return;
    const frac = processedFracRef.current;
    const loss = currentLossRef.current;
    const processed = amount * frac;
    const cleanProcessed = processed * (1 - loss);
    const unprocessed = amount - processed;
    const returnedDirty = unprocessed * 0.96; // -4% fee on unprocessed returned
    setDirtyMoney((d) => d - amount + returnedDirty);
    setCleanMoney((c) => c + cleanProcessed);
    setIsRunning(false);
    setProgressPct(frac * 100);
    pushTx({
      id: uuidv4(),
      ts: Date.now(),
      type: "WITHDRAW_EARLY",
      market,
      amountDirty: amount,
      amountClean: cleanProcessed,
      note: `Retragere devreme — processed ${(frac * 100).toFixed(1)}%`,
    });
  };

  /* ---------------- Bank transfer ---------------- */
  // compute cooldown seconds (either real 10 min or scaled to sim)
  const computeCooldownSeconds = () => {
    if (!fastCooldown) return COOLDOWN_MINUTES * 60; // real seconds
    // scale: map 10 minutes into (10 minutes / 60) * daySeconds * 60 ? Simpler: 10 minutes represented as 10 * daySeconds
    // We'll define: scaledCooldown = COOLDOWN_MINUTES * daySeconds (seconds)
    // Example: daySeconds=10 => cooldown=10*10 = 100s
    return COOLDOWN_MINUTES * daySeconds;
  };

  const sendToBank = (amountToSend?: number) => {
    const send = amountToSend ?? cleanMoney;
    if (send <= 0) return alert("Nu ai bani curați de trimis.");
    // fee 4% applied on amountToSend
    const fee = send * 0.04;
    const net = send - fee;
    // remove from cleanMoney immediately (money moved)
    setCleanMoney((c) => c - send);

    // determine raid
    const chance = Math.random() * 100;
    const raidTriggered = chance < raidChancePercent;

    const txId = uuidv4();
    pushTx({
      id: txId,
      ts: Date.now(),
      type: "BANK_TRANSFER",
      amountDirty: undefined,
      amountClean: net,
      note: `Transfer bancar initiated. Fee 4% (${fmt(fee)}).`,
    });

    if (!raidTriggered) {
      // instant release
      setBankBalance((b) => b + net);
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "BANK_RELEASED",
        amountClean: net,
        note: `Transfer eliberat în cont (fee ${Math.round(100 * fee / send)}%).`,
      });
    } else {
      // pending, set cooldown
      const cooldownSec = computeCooldownSeconds();
      const releaseAt = Date.now() + cooldownSec * 1000;
      setBankPending({ id: txId, amount: net, releaseAt });
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "RAID_TRIGGERED",
        amountClean: net,
        note: `RAID! Transfer pus pe hold. Cooldown ${cooldownSec}s`,
      });
      pushTx({
        id: uuidv4(),
        ts: Date.now(),
        type: "BANK_PENDING",
        amountClean: net,
        note: `Transfer pending — va fi eliberat la ${new Date(releaseAt).toLocaleTimeString()}`,
      });
      // schedule automatic release
      setTimeout(() => {
        // check still pending and release
        setBankPending((pending) => {
          if (!pending || pending.id !== txId) return pending;
          setBankBalance((b) => b + pending.amount);
          pushTx({
            id: uuidv4(),
            ts: Date.now(),
            type: "BANK_RELEASED",
            amountClean: pending.amount,
            note: `Transfer eliberat după cooldown.`,
          });
          return null;
        });
      }, cooldownSec * 1000);
    }
  };

  const abortPending = () => {
    // cancel pending transfer: return money back to cleanMoney? We'll return to cleanMoney minus 4% extra penalty? keep simple: return full pending to cleanMoney.
    if (!bankPending) return;
    const amt = bankPending.amount;
    setCleanMoney((c) => c + amt);
    pushTx({
      id: uuidv4(),
      ts: Date.now(),
      type: "BANK_PENDING",
      amountClean: amt,
      note: `Pending transfer aborted by user — returned to wallet.`,
    });
    setBankPending(null);
  };

  /* ---------------- Deposit dirty ---------------- */
  const [depositVal, setDepositVal] = useState<number>(100_000);
  const depositDirty = () => {
    if (!depositVal || depositVal <= 0) return;
    setDirtyMoney((d) => d + depositVal);
    pushTx({
      id: uuidv4(),
      ts: Date.now(),
      type: "DEPOSIT",
      amountDirty: depositVal,
      note: `Depus murdar ${fmt(depositVal)}`,
    });
  };

  /* ---------------- UI derived ---------------- */
  const processedAmt = amount * processedFracRef.current;
  const cleanNow = processedAmt * (1 - currentLossRef.current);
  const returnedIfNow = (amount - processedAmt) * 0.96;
  const estimatedTotalIfWithdrawNow = cleanNow + returnedIfNow;
  const profitOnProcessedNow = cleanNow - processedAmt;

  /* ---------------- cleanup ---------------- */
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  /* ---------------- render ---------------- */
  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div style={styles.logo}>¥</div>
          <div>
            <div style={{ fontWeight: 800, color: "#a7f3d0" }}>Stifyy Trading</div>
            <div style={{ fontSize: 12, color: "#94a3b8" }}>
              (Test simulator — poveste: un chinez din Rusia ne-a dat un mic sistem. Folosește cu responsabilitate.)
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
          <div style={{ color: "#f87171" }}>Murdari: <b>${fmt(dirtyMoney)}</b></div>
          <div style={{ color: "#34d399" }}>Curăți: <b>${fmt(cleanMoney)}</b></div>
          <div style={{ color: "#60a5fa" }}>Bank: <b>${fmt(bankBalance)}</b></div>
        </div>
      </header>

      <main style={styles.card}>
        {/* controls */}
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <label style={styles.label}>Piață
            <select value={market} onChange={(e) => setMarket(e.target.value as Market)} style={styles.input}>
              <option value="BURSA">BURSĂ (29–32%)</option>
              <option value="CRYPTO">CRYPTO (20–40%)</option>
            </select>
          </label>

          <label style={styles.label}>Suma (murdar)
            <input type="number" value={amount} min={1000} max={dirtyMoney} onChange={(e) => setAmount(Number(e.target.value))}
              style={{ ...styles.input, width: 140 }} />
          </label>

          <label style={styles.label}>1 zi =
            <select value={daySeconds} onChange={(e) => setDaySeconds(Number(e.target.value))} style={styles.input}>
              <option value={10}>10s (fast test)</option>
              <option value={30}>30s</option>
              <option value={60}>60s</option>
            </select>
          </label>

          {!isRunning ? (
            <button onClick={startProcess} style={{ ...styles.btn, background: "#16a34a" }}>Start procesare</button>
          ) : (
            <button onClick={withdrawEarly} style={{ ...styles.btn, background: "#f59e0b" }}>Retrage devreme</button>
          )}

          <button onClick={() => { setIsRunning(false); setProgressPct(0); }} style={{ ...styles.btn, background: "#ef4444" }}>Stop</button>
        </div>

        {/* deposit + bank controls */}
        <div style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center" }}>
          <input type="number" value={depositVal} onChange={(e) => setDepositVal(Number(e.target.value))} style={{ ...styles.input, width: 160 }} />
          <button onClick={depositDirty} style={{ ...styles.btn, background: "#2563eb" }}>Depune murdar</button>

          <div style={{ marginLeft: 20, display: "flex", gap: 10, alignItems: "center" }}>
            <button onClick={() => sendToBank()} style={{ ...styles.btn, background: "#0ea5a4" }}>Trimite tot la Bancă (−4%)</button>
            <button onClick={() => sendToBank(cleanMoney)} style={{ ...styles.btn, background: "#0891b2" }}>Trimite curat specific</button>
            {bankPending ? (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div style={{ color: "#f59e0b" }}>Pending: ${fmt(bankPending.amount)}</div>
                <div style={{ color: "#94a3b8", fontSize: 12 }}>eliberare la: {bankPending.releaseAt ? new Date(bankPending.releaseAt).toLocaleTimeString() : "—"}</div>
                <button onClick={abortPending} style={{ ...styles.btn, background: "#7c3aed" }}>Abort</button>
              </div>
            ) : null}
          </div>
        </div>

        {/* raid settings */}
        <div style={{ marginTop: 12, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <label style={{ color: "#94a3b8" }}>Șansă razie (%)
            <input type="number" min={0} max={100} value={raidChancePercent} onChange={(e) => setRaidChancePercent(Number(e.target.value))} style={{ ...styles.input, width: 80 }} />
          </label>

          <label style={{ color: "#94a3b8", display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={fastCooldown} onChange={(e) => setFastCooldown(e.target.checked)} />
            Fast cooldown (scale 10m → shorter for tests)
          </label>

          <div style={{ color: "#94a3b8" }}>
            Cooldown (sec): {computeCooldownSeconds()}
          </div>
        </div>

        {/* chart + session panel */}
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginTop: 14 }}>
          <div style={{ background: "#071029", padding: 10, borderRadius: 8 }}>
            <canvas ref={canvasRef} width={900} height={380} style={{ width: "100%", height: 380, borderRadius: 8 }} />
            <div style={{ marginTop: 8, color: "#94a3b8" }}>
              Progres proces: <b style={{ color: "white" }}>{progressPct.toFixed(1)}%</b> &nbsp; | &nbsp; Loss curent: <b style={{ color: "#34d399" }}>{(currentLossRef.current * 100).toFixed(2)}%</b>
            </div>
          </div>

          <div style={{ background: "#071029", padding: 12, borderRadius: 8 }}>
            <div style={{ marginBottom: 8, color: "#c7d2fe", fontWeight: 700 }}>Sesiune curentă</div>
            <div style={{ fontSize: 13, color: "#94a3b8" }}>Suma selectată: <b>${fmt(amount)}</b></div>
            <div style={{ fontSize: 13, color: "#94a3b8" }}>Procesată: <b>${fmt(processedAmt)}</b></div>
            <div style={{ fontSize: 13, color: "#34d399" }}>Curat obținut (acum): <b>${fmt(cleanNow)}</b></div>
            <div style={{ fontSize: 13, color: "#ef4444" }}>Returnat murdar (dacă retragi acum, după -4%): <b>${fmt(returnedIfNow)}</b></div>
            <div style={{ marginTop: 8 }}>
              <button onClick={() => { navigator.clipboard?.writeText(hash || ""); alert("Hash copiat (pentru debug)."); }} style={{ ...styles.btn, background: "#2563eb" }}>Copiază seed</button>
            </div>

            <div style={{ marginTop: 12, color: "#94a3b8", fontSize: 12 }}>
              Lore: "Sistemul a fost creat de un chinez aflat în Rusia — ne-a dat o mică 'favor' în schimbul unui ajutor. Folosește-l doar în test."
            </div>
          </div>
        </div>

        {/* statement / transactions */}
        <div style={{ marginTop: 14 }}>
          <div style={{ fontWeight: 700, color: "#cbd5e1", marginBottom: 8 }}>Extras tranzacții (ultimele)</div>
          <div style={{ maxHeight: 260, overflow: "auto", paddingRight: 8 }}>
            {transactions.length === 0 ? (
              <div style={{ color: "#94a3b8" }}>Nu există tranzacții</div>
            ) : (
              transactions.map((tx) => (
                <div key={tx.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 6px", borderBottom: "1px solid rgba(255,255,255,0.02)" }}>
                  <div>
                    <div style={{ fontSize: 13, color: "#e6edf3" }}>{tx.type} {tx.market ? `· ${tx.market}` : ""}</div>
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
    </div>
  );
}

/* ---------------- styles inline ---------------- */
const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#020617",
    color: "white",
    padding: 20,
    fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
    display: "flex",
    flexDirection: "column",
    gap: 12,
    alignItems: "center",
  },
  header: {
    width: "100%",
    maxWidth: 1100,
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    background: "#071029",
    borderRadius: 10,
    border: "1px solid rgba(255,255,255,0.03)",
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 8,
    background: "#10b981",
    display: "inline-grid",
    placeItems: "center",
    color: "#012018",
    fontWeight: 900,
  },
  card: {
    width: "100%",
    maxWidth: 1100,
    padding: 16,
    borderRadius: 12,
    background: "#071029",
    border: "1px solid rgba(255,255,255,0.03)",
  },
  input: {
    background: "#071129",
    color: "white",
    border: "1px solid rgba(255,255,255,0.03)",
    padding: "8px 10px",
    borderRadius: 8,
    marginLeft: 8,
    outline: "none",
  },
  btn: {
    padding: "8px 12px",
    borderRadius: 8,
    border: "none",
    color: "white",
    fontWeight: 700,
    cursor: "pointer",
  },
  label: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    color: "#cbd5e1",
    fontSize: 13,
  },
};
