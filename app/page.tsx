"use client";

import React, { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";

type Market = "BURSA" | "CRYPTO";
type Method = "CASH" | "TRANSFER";
type TabKey = "TRADING" | "SIMS";

type Candle = {
  t: number;      // 0..100 (progres)
  open: number;
  high: number;
  low: number;
  close: number;
};

type Statement = {
  id: string;
  time: number;           // ms
  market: Market;
  method: Method;
  grossClean: number;     // suma curată înainte de fee
  fee: number;            // fee aplicat (0 sau 4% din grossClean pt transfer)
  net: number;            // ce primești efectiv
  lossPct: number;        // loss aplicat (0.22..0.40)
  status: "SETTLED" | "PENDING";
  policeFlag: boolean;    // transfer -> true (vizibil pt poliție)
  releaseAt?: number;     // ms când se eliberează dacă e PENDING
  note?: string;
};

/* =========================  APP  ========================= */

export default function Page() {
  const [activeTab, setActiveTab] = useState<TabKey>("TRADING");

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.brand}>
          <span style={styles.logo}>¥</span>
          <span style={styles.title}>Stifyy Trading</span>
        </div>

        {/* Tabs */}
        <div style={styles.tabs}>
          <button
            onClick={() => setActiveTab("TRADING")}
            style={{
              ...styles.tabBtn,
              background: activeTab === "TRADING" ? "#16a34a" : "#111827",
            }}
          >
            Trading
          </button>
          <button
            onClick={() => setActiveTab("SIMS")}
            style={{
              ...styles.tabBtn,
              background: activeTab === "SIMS" ? "#2563eb" : "#111827",
            }}
          >
            Simulări
          </button>
        </div>
      </div>

      {activeTab === "TRADING" ? <TradingView /> : <SimsView />}
    </div>
  );
}

/* =========================  TRADING VIEW  ========================= */

function TradingView() {
  // Wallet
  const [dirtyMoney, setDirtyMoney] = useState<number>(10_000_000);
  const [cleanCash, setCleanCash] = useState<number>(0);
  const [bankBalance, setBankBalance] = useState<number>(0);

  // Controls
  const [market, setMarket] = useState<Market>("BURSA");
  const [amount, setAmount] = useState<number>(100_000);
  const [daySeconds, setDaySeconds] = useState<number>(60); // 1 "zi" pe site
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Raid / cooldown
  const [cooldownSec, setCooldownSec] = useState<number>(600); // 10m default
  const [forceRaidNext, setForceRaidNext] = useState<boolean>(false);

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

  // Extrase / statements
  const [statements, setStatements] = useState<Statement[]>([]);

  // Modal (payout)
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const modalPayloadRef = useRef<{
    context: "COMPLETE" | "EARLY";
    cleanGross: number;
    returnedDirty?: number;
    processed?: number;
  } | null>(null);

  // Deposit helper
  const [depositVal, setDepositVal] = useState<number>(100_000);

  // UTIL
  const fmt = (n: number) =>
    n.toLocaleString(undefined, { maximumFractionDigits: 2 });

  const lossRange = (m: Market | "CLASIC") => {
    if (m === "BURSA") return { min: 0.29, max: 0.32 };
    if (m === "CRYPTO") return { min: 0.20, max: 0.40 };
    // CLASIC (pentru referință aici dacă vei avea nevoie)
    return { min: 0.22, max: 0.29 };
  };

  const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

  // ----------------- CANDLE (vizual) -----------------
  const nextCandle = (prev: Candle | null): Candle => {
    const base = prev ? prev.close : 80;
    const vol = market === "BURSA" ? 0.6 : 1.6; // vizual
    const delta = (Math.random() - 0.5) * 2 * vol;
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

    const W = cvs.width, H = cvs.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0f172a"; ctx.fillRect(0, 0, W, H);

    // grid
    ctx.strokeStyle = "rgba(255,255,255,0.06)"; ctx.lineWidth = 1;
    const gridY = 6, gridX = 10;
    for (let i = 1; i < gridY; i++) {
      const y = (H * i) / gridY; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    for (let i = 1; i < gridX; i++) {
      const x = (W * i) / gridX; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }

    // scale
    const valToY = (v: number) => {
      const min = 60, max = 100; const p = (v - min) / (max - min);
      return H - p * H;
    };

    // candles
    const n = candles.length; if (!n) return;
    const pad = 16; const plotW = W - pad * 2;
    const candleW = Math.max(3, Math.min(14, plotW / Math.max(20, n)));
    const gap = 2;

    candles.forEach((c, i) => {
      const x = pad + i * (candleW + gap);
      const yOpen = valToY(c.open), yClose = valToY(c.close);
      const yHigh = valToY(c.high), yLow = valToY(c.low);
      const bullish = c.close >= c.open;

      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath(); ctx.moveTo(x + candleW / 2, yHigh); ctx.lineTo(x + candleW / 2, yLow); ctx.stroke();

      ctx.fillStyle = bullish ? "#22c55e" : "#ef4444";
      const top = Math.min(yOpen, yClose); const h = Math.max(2, Math.abs(yClose - yOpen));
      ctx.fillRect(x, top, candleW, h);
      ctx.strokeStyle = "rgba(0,0,0,0.25)"; ctx.strokeRect(x, top, candleW, h);
    });

    // progress
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fillRect(0, H - 6, (W * progressPct) / 100, 6);
  };

  useEffect(() => { draw(); /* eslint-disable-next-line */ }, [candles, progressPct, market]);

  // ----------------- LOOP: PROGRES + LOSS RANDOM -----------------
  useEffect(() => {
    if (!isRunning) return;
    const totalMs = daySeconds * 1000;
    startAtRef.current = performance.now();

    const { min, max } = lossRange(market);
    if (lossValRef.current === 0) lossValRef.current = min + Math.random() * (max - min);

    const stepStrength = market === "BURSA" ? (max - min) * 0.05 : (max - min) * 0.12;

    const tick = () => {
      const now = performance.now();
      const elapsed = now - (startAtRef.current || now);
      const frac = clamp(elapsed / totalMs, 0, 1);
      processedFracRef.current = frac; setProgressPct(frac * 100);

      // loss random bounded
      let lv = lossValRef.current + (Math.random() - 0.5) * 2 * stepStrength;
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
        openPayoutModal("COMPLETE");
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, daySeconds, market]);

  // ----------------- PAYOUT MODAL LOGIC -----------------
  const openPayoutModal = (context: "COMPLETE" | "EARLY") => {
    const loss = currentLossRef.current;
    if (context === "COMPLETE") {
      const cleanGross = amount * (1 - loss);
      modalPayloadRef.current = { context, cleanGross };
      setModalOpen(true);
    } else {
      const frac = processedFracRef.current;
      const processed = amount * frac;
      const cleanGross = processed * (1 - loss);
      const returnedDirty = (amount - processed) * 0.96; // fee early pe murdar
      modalPayloadRef.current = { context, cleanGross, returnedDirty, processed };
      setModalOpen(true);
    }
  };

  const confirmPayout = (method: Method) => {
    const payload = modalPayloadRef.current;
    if (!payload) return;

    const loss = currentLossRef.current;
    const gross = payload.cleanGross;
    const fee = method === "TRANSFER" ? gross * 0.04 : 0;
    const net = gross - fee;

    let missing = 0;
    if (payload.context === "COMPLETE") {
      missing = amount * loss;
    } else {
      const processed = payload.processed || 0;
      missing = processed * loss;
    }

    if (payload.context === "COMPLETE") {
      setDirtyMoney((d) => d - amount);
    } else {
      const returnedDirty = payload.returnedDirty || 0;
      setDirtyMoney((d) => d - amount + returnedDirty);
    }

    const isRaid = forceRaidNext || Math.random() < 0.15;
    setForceRaidNext(false);

    const now = Date.now();
    const stmt: Statement = {
      id: uuidv4(),
      time: now,
      market,
      method,
      grossClean: gross,
      fee,
      net,
      lossPct: loss,
      status: (isRaid ? "PENDING" : "SETTLED") as const,
      policeFlag: method === "TRANSFER",
      releaseAt: isRaid ? now + cooldownSec * 1000 : undefined,
      note:
        payload.context === "EARLY"
          ? "Retragere devreme: restul murdar returnat cu -4% fee."
          : "Proces finalizat 100%.",
    };

    if (isRaid) {
      setStatements((s) => [stmt, ...s]);
    } else {
      if (method === "CASH") setCleanCash((c) => c + net);
      else setBankBalance((b) => b + net);
      setStatements((s) => [stmt, ...s]);
    }

    setModalOpen(false);
    stopSessionUI();
    alert(
      `A fost spălat la ${(loss * 100).toFixed(2)}%.\n` +
      `Ai primit prin ${method === "CASH" ? "Cash" : "Transfer (-4%)"}: $${fmt(net)}.\n` +
      `Îți „lipsește”: $${fmt(missing)}${isRaid ? `\n⚠️ RAZIE: banii se eliberează după cooldown (${cooldownSec}s).` : ""}`
    );
  };

  const stopSessionUI = () => {
    setIsRunning(false);
    setProgressPct(0);
    setCandles([]);
    processedFracRef.current = 0;
    currentLossRef.current = 0;
    lossValRef.current = 0;
    setHash("");
  };

  // ----------------- ACTIONS -----------------
  const start = () => {
    if (isRunning) return;
    if (amount <= 0) return alert("Introdu o sumă pozitivă.");
    if (amount > dirtyMoney) return alert("Nu ai suficienți bani murdari.");

    setHash(uuidv4().replace(/-/g, "") + Math.random().toString(36).slice(2));
    setCandles([{ t: 0, open: 80, high: 82, low: 78, close: 80 }]);
    processedFracRef.current = 0;
    const { min, max } = lossRange(market);
    lossValRef.current = min + Math.random() * (max - min);
    currentLossRef.current = lossValRef.current;
    setProgressPct(0);
    setIsRunning(true);
  };

  const withdrawEarly = () => {
    if (!isRunning) return;
    openPayoutModal("EARLY");
  };

  const resetSession = () => {
    stopSessionUI();
  };

  const depositDirty = () => {
    if (!depositVal || depositVal <= 0) return;
    setDirtyMoney((d) => d + depositVal);
  };

  // ----------------- PENDING RELEASE CHECKER -----------------
  useEffect(() => {
    const timer = setInterval(() => {
      setStatements((prev): Statement[] => {
        const now = Date.now();
        const updated: Statement[] = prev.map((st) => {
          if (st.status === "PENDING" && st.releaseAt && now >= st.releaseAt) {
            if (st.method === "CASH") setCleanCash((c) => c + st.net);
            else setBankBalance((b) => b + st.net);
            return { ...st, status: "SETTLED" as const };
          }
          return st;
        });
        return updated;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Derived display
  const processedAmt = amount * processedFracRef.current;
  const cleanNow = processedAmt * (1 - currentLossRef.current);
  const returnedIfNow = (amount - processedAmt) * 0.96;
  const totalIfWithdrawNow = cleanNow + returnedIfNow;
  const profitOnProcessedNow = cleanNow - processedAmt;

  return (
    <div style={{ width: "100%", maxWidth: 1100 }}>
      {/* Wallet row */}
      <div style={styles.walletBar}>
        <div>Murdari: <b style={{ color: "#f87171" }}>${fmt(dirtyMoney)}</b></div>
        <div>Cash (curat): <b style={{ color: "#34d399" }}>${fmt(cleanCash)}</b></div>
        <div>Banca (curat): <b style={{ color: "#60a5fa" }}>${fmt(bankBalance)}</b></div>
      </div>

      {/* Card */}
      <div style={styles.card}>
        {/* Controls */}
        <div style={styles.controls}>
          <label> Piață&nbsp;
            <select value={market} onChange={(e) => setMarket(e.target.value as Market)} style={styles.input}>
              <option value="BURSA">BURSĂ (volatilitate mică)</option>
              <option value="CRYPTO">CRYPTO (volatilitate mare)</option>
            </select>
          </label>

          <label> Suma (murdar)&nbsp;
            <input
              type="number" min={1000} value={amount}
              onChange={(e) => setAmount(parseFloat(e.target.value || "0"))}
              style={{ ...styles.input, width: 140, textAlign: "right" }}
            />
          </label>

          <label> 1 zi =&nbsp;
            <select value={daySeconds} onChange={(e) => setDaySeconds(parseInt(e.target.value))} style={styles.input}>
              <option value={30}>30s</option>
              <option value={60}>60s</option>
              <option value={300}>5m</option>
            </select>
          </label>

          <label> Cooldown razie&nbsp;
            <select value={cooldownSec} onChange={(e) => setCooldownSec(parseInt(e.target.value))} style={styles.input}>
              <option value={30}>30s (test)</option>
              <option value={60}>1m</option>
              <option value={600}>10m</option>
            </select>
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" checked={forceRaidNext} onChange={(e) => setForceRaidNext(e.target.checked)} />
            <span style={{ fontSize: 13, color: "#cbd5e1" }}>Forțează razie la următoarea plată</span>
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
          <TradingChart
            candles={candles}
            progressPct={progressPct}
            currentLossPct={currentLossRef.current}
            market={market}
            canvasRef={canvasRef}
          />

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

        {/* Statements */}
        <StatementsTable statements={statements} />
      </div>

      {/* MODAL payout */}
      {modalOpen && (
        <PayoutModal
          lossPct={currentLossRef.current}
          context={modalPayloadRef.current?.context || "COMPLETE"}
          cleanGross={modalPayloadRef.current?.cleanGross || 0}
          onCancel={() => setModalOpen(false)}
          onCash={() => confirmPayout("CASH")}
          onTransfer={() => confirmPayout("TRANSFER")}
        />
      )}
    </div>
  );
}

/* =========================  SIMS VIEW  ========================= */

type SimScenarioKey = "CLASIC" | "BURSA" | "CRYPTO";
type SimResult = {
  scenario: SimScenarioKey;
  runs: number;
  amountPerRun: number;
  totalDirty: number;
  totalClean: number;
  totalLost: number;
  avgLossPct: number;
  minLossPct: number;
  maxLossPct: number;
};

function SimsView() {
  const [runsClasic, setRunsClasic] = useState<number>(0);
  const [runsBursa, setRunsBursa] = useState<number>(0);
  const [runsCrypto, setRunsCrypto] = useState<number>(0);
  const [amountPerRun, setAmountPerRun] = useState<number>(1_400_000);
  const [results, setResults] = useState<SimResult[]>([]);

  const lossRange = (key: SimScenarioKey) => {
    if (key === "CLASIC") return { min: 0.22, max: 0.29 };
    if (key === "BURSA")  return { min: 0.29, max: 0.32 };
    return { min: 0.20, max: 0.40 }; // CRYPTO
  };

  const runSim = (key: SimScenarioKey, runs: number, amt: number): SimResult | null => {
    if (runs <= 0) return null;
    const { min, max } = lossRange(key);
    let totalClean = 0;
    let totalDirty = runs * amt;
    const losses: number[] = [];
    for (let i = 0; i < runs; i++) {
      const loss = min + Math.random() * (max - min); // random uniform per run
      losses.push(loss);
      const clean = amt * (1 - loss);
      totalClean += clean;
    }
    const totalLost = totalDirty - totalClean;
    const avgLossPct = losses.reduce((a, b) => a + b, 0) / losses.length;
    const minLossPct = Math.min(...losses);
    const maxLossPct = Math.max(...losses);
    return {
      scenario: key,
      runs,
      amountPerRun: amt,
      totalDirty,
      totalClean,
      totalLost,
      avgLossPct,
      minLossPct,
      maxLossPct,
    };
  };

  const simulateAll = () => {
    const res: SimResult[] = [];
    const r1 = runSim("CLASIC", runsClasic, amountPerRun);
    const r2 = runSim("BURSA", runsBursa, amountPerRun);
    const r3 = runSim("CRYPTO", runsCrypto, amountPerRun);
    if (r1) res.push(r1);
    if (r2) res.push(r2);
    if (r3) res.push(r3);
    setResults(res);
  };

  const fmt = (n: number) =>
    n.toLocaleString(undefined, { maximumFractionDigits: 2 });

  const grandDirty = results.reduce((s, r) => s + r.totalDirty, 0);
  const grandClean = results.reduce((s, r) => s + r.totalClean, 0);
  const grandLost = results.reduce((s, r) => s + r.totalLost, 0);
  const grandAvgLossPct =
    results.length
      ? results.reduce((s, r) => s + r.avgLossPct, 0) / results.length
      : 0;

  return (
    <div style={{ width: "100%", maxWidth: 1100 }}>
      <div style={styles.card}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
          <div style={styles.simGroup}>
            <div style={styles.simLabel}>Simulări CLASIC (22–29%)</div>
            <input
              type="number"
              min={0}
              value={runsClasic}
              onChange={(e) => setRunsClasic(parseInt(e.target.value || "0"))}
              style={{ ...styles.input, width: 120 }}
            />
          </div>

          <div style={styles.simGroup}>
            <div style={styles.simLabel}>Simulări BURSĂ (29–32%)</div>
            <input
              type="number"
              min={0}
              value={runsBursa}
              onChange={(e) => setRunsBursa(parseInt(e.target.value || "0"))}
              style={{ ...styles.input, width: 120 }}
            />
          </div>

          <div style={styles.simGroup}>
            <div style={styles.simLabel}>Simulări CRYPTO (20–40%)</div>
            <input
              type="number"
              min={0}
              value={runsCrypto}
              onChange={(e) => setRunsCrypto(parseInt(e.target.value || "0"))}
              style={{ ...styles.input, width: 120 }}
            />
          </div>

          <div style={styles.simGroup}>
            <div style={styles.simLabel}>Sumă / simulare (murdar)</div>
            <input
              type="number"
              min={1}
              value={amountPerRun}
              onChange={(e) => setAmountPerRun(parseFloat(e.target.value || "0"))}
              style={{ ...styles.input, width: 180, textAlign: "right" }}
            />
          </div>

          <button onClick={simulateAll} style={{ ...styles.btn, background: "#2563eb" }}>
            Rulează simulările
          </button>
        </div>

        {/* Results */}
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 14, color: "#cbd5e1", marginBottom: 6 }}>Rezultate pe scenariu</div>
          <div style={styles.table}>
            <div style={styles.trHeader}>
              <span>Scenariu</span>
              <span>Runde</span>
              <span>Sumă/run</span>
              <span>Total murdar</span>
              <span>Total curat</span>
              <span>Total pierdut</span>
              <span>Loss mediu</span>
              <span>Loss min</span>
              <span>Loss max</span>
            </div>

            {results.length === 0 && (
              <div style={styles.tr}>
                <span style={{ gridColumn: "1 / -1", color: "#94a3b8" }}>
                  Nicio simulare încă. Setează numărul de runde și apasă „Rulează simulările”.
                </span>
              </div>
            )}

            {results.map((r) => (
              <div key={r.scenario} style={styles.tr}>
                <span>{r.scenario}</span>
                <span>{r.runs.toLocaleString()}</span>
                <span>${fmt(r.amountPerRun)}</span>
                <span>${fmt(r.totalDirty)}</span>
                <span>${fmt(r.totalClean)}</span>
                <span>${fmt(r.totalLost)}</span>
                <span>{(r.avgLossPct * 100).toFixed(2)}%</span>
                <span>{(r.minLossPct * 100).toFixed(2)}%</span>
                <span>{(r.maxLossPct * 100).toFixed(2)}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* Totals */}
        <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
          <div style={styles.kpiBox}>
            <div style={styles.kpiLabel}>Total murdar simulat</div>
            <div style={styles.kpiValue}>${fmt(grandDirty)}</div>
          </div>
          <div style={styles.kpiBox}>
            <div style={styles.kpiLabel}>Total curat rezultat</div>
            <div style={{ ...styles.kpiValue, color: "#34d399" }}>${fmt(grandClean)}</div>
          </div>
          <div style={styles.kpiBox}>
            <div style={styles.kpiLabel}>Total pierdut</div>
            <div style={{ ...styles.kpiValue, color: "#f87171" }}>${fmt(grandLost)}</div>
          </div>
          <div style={styles.kpiBox}>
            <div style={styles.kpiLabel}>Loss mediu (pe scenarii)</div>
            <div style={styles.kpiValue}>{(grandAvgLossPct * 100).toFixed(2)}%</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================  SUBCOMPONENTS  ========================= */

function TradingChart({
  candles,
  progressPct,
  currentLossPct,
  market,
  canvasRef,
}: {
  candles: Candle[];
  progressPct: number;
  currentLossPct: number;
  market: Market;
  canvasRef: React.RefObject<HTMLCanvasElement>;
}) {
  // redrawing is handled by parent; just render container
  return (
    <div style={styles.chartCard}>
      <div style={{ fontSize: 13, color: "#cbd5e1", marginBottom: 6 }}>
        Grafic (candlestick, simulare)
      </div>
      <canvas ref={canvasRef} width={800} height={360} style={styles.canvas} />
      <div style={{ marginTop: 8, fontSize: 12, color: "#94a3b8" }}>
        Progres: <b style={{ color: "white" }}>{progressPct.toFixed(1)}%</b> &nbsp;|&nbsp;
        Loss range {market === "BURSA" ? "29–32%" : "20–40%"} — curent ~ {(currentLossPct * 100).toFixed(2)}%
      </div>
    </div>
  );
}

function StatementsTable({ statements }: { statements: Statement[] }) {
  const fmt = (n: number) =>
    n.toLocaleString(undefined, { maximumFractionDigits: 2 });

  return (
    <div style={{ marginTop: 18 }}>
      <div style={{ fontSize: 14, color: "#cbd5e1", marginBottom: 6 }}>Extrase (tranzacții)</div>
      <div style={styles.table}>
        <div style={styles.trHeader}>
          <span>Data</span><span>Piață</span><span>Metodă</span><span>Loss%</span><span>Curat</span><span>Fee</span><span>Net</span><span>Status</span><span>Flag</span>
        </div>
        {statements.length === 0 && (
          <div style={styles.tr}><span style={{ gridColumn: "1 / -1", color: "#94a3b8" }}>Nu ai tranzacții încă.</span></div>
        )}
        {statements.map((s) => (
          <div key={s.id} style={styles.tr}>
            <span>{new Date(s.time).toLocaleTimeString()}</span>
            <span>{s.market}</span>
            <span>{s.method}</span>
            <span>{(s.lossPct * 100).toFixed(2)}%</span>
            <span>${fmt(s.grossClean)}</span>
            <span>${fmt(s.fee)}</span>
            <span>${fmt(s.net)}</span>
            <span style={{ color: s.status === "PENDING" ? "#f59e0b" : "#34d399" }}>{s.status}</span>
            <span style={{ color: s.policeFlag ? "#f87171" : "#94a3b8" }}>{s.policeFlag ? "POLICE" : "-"}</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 6, fontSize: 12, color: "#94a3b8" }}>
        * Transferurile au flag <b>POLICE</b> (vizibile în extrase). În caz de razie, tranzacția devine <b>PENDING</b> și se deblochează automat după cooldown.
      </div>
    </div>
  );
}

function PayoutModal({
  lossPct,
  context,
  cleanGross,
  onCancel,
  onCash,
  onTransfer,
}: {
  lossPct: number;
  context: "COMPLETE" | "EARLY";
  cleanGross: number;
  onCancel: () => void;
  onCash: () => void;
  onTransfer: () => void;
}) {
  const fmt = (n: number) =>
    n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return (
    <div style={styles.modalBackdrop}>
      <div style={styles.modal}>
        <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>Finalizează plata</div>
        <div style={{ fontSize: 13, color: "#cbd5e1" }}>
          A fost spălat la <b>{(lossPct * 100).toFixed(2)}%</b>.
        </div>
        <div style={{ fontSize: 13, color: "#cbd5e1", marginTop: 4 }}>
          {context === "EARLY" ? (
            <>Retragere devreme: <b>curat acum ${fmt(cleanGross)}</b>, restul murdar se returnează cu <b>-4% fee</b>.</>
          ) : (
            <>Final 100%: curat total estimat <b>${fmt(cleanGross)}</b>.</>
          )}
        </div>

        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <button onClick={onCash} style={{ ...styles.btn, background: "#16a34a" }}>Cash</button>
          <button onClick={onTransfer} style={{ ...styles.btn, background: "#2563eb" }}>
            Transfer bancă (−4%)
          </button>
          <button onClick={onCancel} style={{ ...styles.btn, background: "#6b7280" }}>Anulează</button>
        </div>

        <div style={{ marginTop: 10, fontSize: 12, color: "#94a3b8" }}>
          * Dacă e razie, plata intră în <b>PENDING</b> și se deblochează automat după cooldown (configurat în tab-ul „Trading”).
        </div>
      </div>
    </div>
  );
}

/* =========================  STYLES  ========================= */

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
  tabs: { display: "flex", gap: 8 },
  tabBtn: {
    color: "white",
    border: "1px solid #1f2937",
    padding: "8px 14px",
    borderRadius: 10,
    cursor: "pointer",
    fontWeight: 700,
  },
  walletBar: {
    display: "flex",
    gap: 18,
    fontSize: 14,
    color: "#cbd5e1",
    marginBottom: 10,
  },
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
  table: {
    width: "100%",
    border: "1px solid #1f2937",
    borderRadius: 12,
    overflow: "hidden",
  },
  trHeader: {
    display: "grid",
    gridTemplateColumns: "repeat(9, 1fr)",
    background: "#0b1220",
    borderBottom: "1px solid #1f2937",
    padding: "8px 10px",
    fontSize: 13,
    color: "#cbd5e1",
    fontWeight: 700,
  },
  tr: {
    display: "grid",
    gridTemplateColumns: "repeat(9, 1fr)",
    padding: "8px 10px",
    borderBottom: "1px solid #1f2937",
    fontSize: 13,
    color: "#e5e7eb",
  },
  simGroup: { display: "flex", flexDirection: "column", gap: 6 },
  simLabel: { fontSize: 12, color: "#cbd5e1" },
  kpiBox: {
    background: "#0b1220",
    border: "1px solid #1f2937",
    borderRadius: 12,
    padding: 12,
  },
  kpiLabel: { fontSize: 12, color: "#94a3b8" },
  kpiValue: { fontSize: 18, fontWeight: 800, color: "white", marginTop: 4 },
  modalBackdrop: {
    position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
    display: "grid", placeItems: "center",
  },
  modal: {
    width: 520, background: "#0f172a", border: "1px solid #1f2937",
    borderRadius: 14, padding: 16,
  },
};
