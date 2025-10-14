"use client";

import { useEffect, useRef, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { v4 as uuidv4 } from "uuid";

type MarketType = "BURSA" | "CRYPTO";

interface Point {
  time: number; // pct of process (0..100)
  value: number; // market visual value (60..100 scale)
}

export default function Page() {
  // Wallet / balances
  const [dirtyMoney, setDirtyMoney] = useState<number>(10_000_000); // start 10M murdar
  const [cleanMoney, setCleanMoney] = useState<number>(0);

  // Controls / session
  const [market, setMarket] = useState<MarketType>("BURSA");
  const [amount, setAmount] = useState<number>(100_000);
  const [duration, setDuration] = useState<number>(60); // seconds for full cycle (testable)
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Simulation state
  const [progress, setProgress] = useState<number>(0); // 0..100
  const [chartData, setChartData] = useState<Point[]>([]);
  const [hash, setHash] = useState<string>("");
  const intervalRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const currentLossRef = useRef<number>(0); // store last computed lossNow
  const processedPortionRef = useRef<number>(0); // fraction processed (0..1)
  const sessionIdRef = useRef<string | null>(null);

  // Info display derived
  const processedAmount = amount * processedPortionRef.current; // how much of the batch has been processed
  const unprocessedAmount = amount - processedAmount;
  const currentLoss = currentLossRef.current; // fraction (e.g., 0.29)
  const currentCleanProcessed = processedAmount * (1 - currentLoss);
  const returnedDirtyIfWithdraw = unprocessedAmount * 0.96; // -4% fee on unprocessed dirty returned

  // Market loss ranges
  const getLossRange = (m: MarketType) =>
    m === "BURSA" ? { min: 0.29, max: 0.32 } : { min: 0.20, max: 0.40 };

  // Helpers
  const fmt = (v: number) =>
    v >= 1_000_000 ? `${(v / 1_000_000).toFixed(2)}M` : v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v.toFixed(2);

  const generateHash = () => {
    const h = uuidv4().replace(/-/g, "") + Math.random().toString(36).slice(2);
    setHash(h);
    return h;
  };

  // Market visual generator (simple noise; deterministic-ish per session hash could be added)
  const generateNextValue = (prev: number, marketType: MarketType) => {
    const volatility = marketType === "BURSA" ? 0.0025 : 0.0075;
    const noise = (Math.random() - 0.5) * 2 * volatility * 100;
    let next = prev + noise;
    if (next < 55) next = 55;
    if (next > 105) next = 105;
    return parseFloat(next.toFixed(2));
  };

  // Start processing a batch
  const startSimulation = () => {
    if (isRunning) return;
    if (amount <= 0) return alert("Introdu o sumă pozitivă.");
    if (amount > dirtyMoney) return alert("Nu ai suficienți bani murdari.");

    // init session
    const _hash = generateHash();
    sessionIdRef.current = _hash;
    setIsRunning(true);
    setProgress(0);
    setChartData([{ time: 0, value: 100 }]);
    startTimeRef.current = Date.now();

    // reset refs
    processedPortionRef.current = 0;
    currentLossRef.current = getLossRange(market).min;

    // Step interval
    const totalMs = duration * 1000;
    const stepMs = 400; // update every 400ms
    const start = Date.now();

    // store loss range
    const { min: lossMin, max: lossMax } = getLossRange(market);

    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    intervalRef.current = window.setInterval(() => {
      const now = Date.now();
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      setProgress(pct);

      // update chart
      setChartData((prev) => {
        const last = prev.length ? prev[prev.length - 1].value : 100;
        const nextVal = generateNextValue(last, market);
        const next = [...prev, { time: pct, value: nextVal }];
        return next.slice(-150);
      });

      // update loss and processed refs
      const frac = Math.min(1, elapsed / totalMs);
      processedPortionRef.current = frac;
      // linearly interpolate loss between min and max as processing completes
      const lossNow = lossMin + (lossMax - lossMin) * frac;
      currentLossRef.current = lossNow;

      // finish if complete
      if (pct >= 100) {
        // finalize: compute final loss random within range near max
        finalizeProcess();
      }
    }, stepMs);
  };

  // Final complete processing (100%)
  const finalizeProcess = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    // final loss chosen randomly within full interval
    const { min: lossMin, max: lossMax } = getLossRange(market);
    const finalLoss = lossMin + Math.random() * (lossMax - lossMin);
    currentLossRef.current = finalLoss;
    processedPortionRef.current = 1;

    // compute clean payout
    const clean = amount * (1 - finalLoss);
    setDirtyMoney((d) => d - amount);
    setCleanMoney((c) => c + clean);

    // reset running
    setIsRunning(false);
    setProgress(100);
    sessionIdRef.current = null;
  };

  // Withdraw early: pay processed clean, return unprocessed dirty minus 4% fee
  const withdrawEarly = () => {
    if (!isRunning) return;
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    const frac = processedPortionRef.current;
    const lossNow = currentLossRef.current;
    // amount processed -> cleaned
    const processed = amount * frac;
    const cleanProcessed = processed * (1 - lossNow);
    // unprocessed returned with fee
    const unprocessed = amount - processed;
    const returnedDirty = unprocessed * 0.96;

    // update wallet
    setDirtyMoney((d) => d - amount + returnedDirty);
    setCleanMoney((c) => c + cleanProcessed);

    // stop
    setIsRunning(false);
    setProgress(frac * 100);
    sessionIdRef.current = null;
  };

  // Deposit dirty money manually
  const [depositVal, setDepositVal] = useState<number>(100_000);
  const depositDirty = () => {
    if (!depositVal || depositVal <= 0) return;
    setDirtyMoney((d) => d + depositVal);
  };

  // Reset all (wallet stays)
  const resetSimulation = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsRunning(false);
    setProgress(0);
    setChartData([]);
    sessionIdRef.current = null;
    processedPortionRef.current = 0;
    currentLossRef.current = 0;
    setHash("");
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
      }
    };
  }, []);

  // Derived displayed vals
  const displayedProcessedAmount = processedAmount;
  const displayedCurrentCleanProcessed = currentCleanProcessed;
  const displayedReturnedDirtyIfWithdraw = returnedDirtyIfWithdraw;
  const displayedEstimatedTotalIfWithdrawNow =
    displayedCurrentCleanProcessed + displayedReturnedDirtyIfWithdraw;

  const displayedProfitIfWithdrawNow =
    displayedCurrentCleanProcessed - displayedProcessedAmount; // negative means loss vs processed part

  return (
    <div className="min-h-screen bg-neutral-900 text-white p-6 flex flex-col items-center gap-6">
      <header className="w-full max-w-5xl flex items-center justify-between bg-neutral-800 p-4 rounded-lg border border-neutral-700">
        <div className="flex items-center gap-3">
          <div className="text-2xl font-bold text-green-400">💹 Stifyy Trading</div>
          <div className="text-sm text-neutral-400">Simulator test — Bursă & Crypto</div>
        </div>

        <div className="flex gap-6 items-center">
          <div className="text-sm text-neutral-300">
            Murdari: <span className="text-red-400 font-semibold">${dirtyMoney.toLocaleString()}</span>
          </div>
          <div className="text-sm text-neutral-300">
            Curăți: <span className="text-green-400 font-semibold">${cleanMoney.toLocaleString()}</span>
          </div>
        </div>
      </header>

      <main className="w-full max-w-5xl bg-neutral-800 p-6 rounded-xl border border-neutral-700">
        {/* Controls */}
        <div className="flex flex-wrap gap-3 items-center">
          <label className="text-sm text-neutral-300">Piață</label>
          <select
            value={market}
            onChange={(e) => setMarket(e.target.value as MarketType)}
            className="bg-neutral-700 p-2 rounded"
          >
            <option value="BURSA">BURSĂ (volatilitate mică)</option>
            <option value="CRYPTO">CRYPTO (volatilitate mare)</option>
          </select>

          <label className="text-sm text-neutral-300">Suma (murdar)</label>
          <input
            type="number"
            min={1000}
            max={dirtyMoney}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="bg-neutral-700 p-2 rounded w-36 text-right"
          />

          <label className="text-sm text-neutral-300">Viteză (1 zi)</label>
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="bg-neutral-700 p-2 rounded"
          >
            <option value={30}>30s</option>
            <option value={60}>60s</option>
            <option value={300}>5m</option>
          </select>

          {!isRunning ? (
            <button
              onClick={startSimulation}
              className="bg-green-600 px-4 py-2 rounded font-bold hover:bg-green-700"
            >
              Start procesare
            </button>
          ) : (
            <button
              onClick={withdrawEarly}
              className="bg-yellow-500 px-4 py-2 rounded font-bold hover:bg-yellow-600"
            >
              Retrage devreme
            </button>
          )}

          <button
            onClick={resetSimulation}
            className="bg-red-700 px-4 py-2 rounded font-bold hover:bg-red-800"
          >
            Reset sesiune
          </button>
        </div>

        {/* Deposit */}
        <div className="mt-4 flex gap-3 items-center">
          <input
            type="number"
            min={0}
            value={depositVal}
            onChange={(e) => setDepositVal(Number(e.target.value))}
            className="bg-neutral-700 p-2 rounded w-40"
          />
          <button onClick={depositDirty} className="bg-blue-600 px-4 py-2 rounded hover:bg-blue-700">
            Depune murdar
          </button>
          <div className="text-xs text-neutral-400">(Adaugă bani murdari în wallet)</div>
        </div>

        {/* Hash / session id */}
        <div className="mt-3 text-xs text-neutral-400">
          {hash ? (
            <span className="font-mono">seed/hash: {hash.slice(0, 16)}...</span>
          ) : (
            <span>Nu este sesiune activă</span>
          )}
        </div>

        {/* Chart + stats */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="col-span-2 bg-neutral-900 rounded p-3">
            <div className="text-sm text-neutral-300 mb-2">Grafic piață (simulare)</div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid stroke="#1f2937" />
                  <XAxis dataKey="time" hide />
                  <YAxis domain={[50, 110]} hide />
                  <Tooltip
                    itemStyle={{ color: "#fff" }}
                    formatter={(value: any) => `${value}`}
                    labelFormatter={(label) => `Progres: ${label.toFixed(1)}%`}
                  />
                  <Line type="monotone" dataKey="value" stroke="#22c55e" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-neutral-900 rounded p-4 flex flex-col gap-3">
            <div className="text-sm text-neutral-300">Sesiune curentă</div>

            <div className="text-xs text-neutral-400">
              <div>Progres: <span className="font-semibold text-white">{progress.toFixed(1)}%</span></div>
            </div>

            <div className="text-sm">
              <div className="text-neutral-300">Suma procesată (din batch):</div>
              <div className="text-white font-bold">${displayedProcessedAmount.toLocaleString()}</div>
            </div>

            <div className="text-sm">
              <div className="text-neutral-300">Estimare curat procesat acum:</div>
              <div className="text-green-400 font-bold">${displayedCurrentCleanProcessed.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
            </div>

            <div className="text-sm">
              <div className="text-neutral-300">Returnat murdar (dacă retragi acum, după fee):</div>
              <div className="text-red-400 font-bold">${displayedReturnedDirtyIfWithdraw.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
            </div>

            <div className="text-sm">
              <div className="text-neutral-300">Estimare total la retragere acum:</div>
              <div className="text-white font-bold">${displayedEstimatedTotalIfWithdrawNow.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
            </div>

            <div className="text-sm">
              <div className="text-neutral-300">Profit (curat procesat − suma procesată):</div>
              <div className={displayedProfitIfWithdrawNow >= 0 ? "text-green-400 font-bold" : "text-red-400 font-bold"}>
                ${displayedProfitIfWithdrawNow.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </div>
            </div>

            <div className="text-xs text-neutral-400 mt-2">
              <div>Loss range ({market === "BURSA" ? "29–32%" : "20–40%"}): current ~ {(currentLoss * 100).toFixed(2)}%</div>
            </div>

            <div className="mt-2 text-xs text-neutral-400">
              <div>Sesiune ID: <span className="font-mono">{sessionIdRef.current ? sessionIdRef.current.slice(0, 12) : "—"}</span></div>
            </div>
          </div>
        </div>

        {/* Footer / actions */}
        <div className="mt-6 text-sm text-neutral-400">
          <div>Explicație scurtă:</div>
          <ul className="list-disc pl-6 mt-2">
            <li>
              Când pornești, batch-ul intră în procesare. Pe măsură ce procesul avansează, o parte din sumă devine „curată” (procesată).
            </li>
            <li>
              Dacă retragi devreme, primești partea curată deja procesată + restul banilor murdari ți se returnează cu <strong>-4% fee</strong>.
            </li>
            <li>La final (100%), primești toți banii curați conform rezultatul final.</li>
          </ul>
        </div>
      </main>
    </div>
  );
}
