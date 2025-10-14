"use client";

import { useState, useEffect, useRef } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { v4 as uuidv4 } from "uuid";

type MarketType = "BURSA" | "CRYPTO";

interface Point {
  time: number;
  value: number;
}

export default function Page() {
  const [dirtyMoney, setDirtyMoney] = useState(1_400_000);
  const [cleanMoney, setCleanMoney] = useState(0);
  const [market, setMarket] = useState<MarketType>("BURSA");
  const [amount, setAmount] = useState(100_000);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(60);
  const [chartData, setChartData] = useState<Point[]>([]);
  const [currentPercent, setCurrentPercent] = useState(0);
  const [hash, setHash] = useState("");
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const generateHash = () => {
    const hash = uuidv4().replace(/-/g, "") + Math.random().toString(36).substring(2);
    setHash(hash);
    return hash;
  };

  const generateNextValue = (prev: number): number => {
    const volatility = market === "BURSA" ? 0.003 : 0.008;
    const noise = (Math.random() - 0.5) * 2 * volatility * 100;
    let newVal = prev + noise;
    newVal = Math.max(60, Math.min(100, newVal));
    return parseFloat(newVal.toFixed(2));
  };

  const startSimulation = () => {
    if (isRunning || amount <= 0 || dirtyMoney < amount) return;
    generateHash();
    setIsRunning(true);
    setProgress(0);
    setChartData([{ time: 0, value: 100 }]);
    setCurrentPercent(100);
    const startTime = Date.now();
    const totalDuration = duration * 1000;
    const lossMin = market === "BURSA" ? 0.29 : 0.20;
    const lossMax = market === "BURSA" ? 0.32 : 0.40;

    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, (elapsed / totalDuration) * 100);
      setProgress(pct);
      setChartData((prev) => {
        const last = prev[prev.length - 1]?.value || 100;
        const next = generateNextValue(last);
        return [...prev, { time: pct, value: next }].slice(-100);
      });
      const lossNow = lossMin + (lossMax - lossMin) * (pct / 100);
      const currentVal = (1 - lossNow) * 100;
      setCurrentPercent(currentVal);
      if (pct >= 100) {
        clearInterval(intervalRef.current!);
        finishProcess(lossMax, lossMin);
      }
    }, 400);
  };

  const finishProcess = (lossMax: number, lossMin: number) => {
    const loss = lossMin + Math.random() * (lossMax - lossMin);
    const clean = amount * (1 - loss);
    setDirtyMoney((m) => m - amount);
    setCleanMoney((m) => m + clean);
    setIsRunning(false);
  };

  const handleWithdraw = () => {
    if (!isRunning) return;
    if (intervalRef.current) clearInterval(intervalRef.current);
    const pctDone = progress / 100;
    const lossMin = market === "BURSA" ? 0.29 : 0.20;
    const lossMax = market === "BURSA" ? 0.32 : 0.40;
    const lossNow = lossMin + (lossMax - lossMin) * pctDone;
    const clean = amount * (1 - lossNow) * pctDone;
    const unwashed = amount - clean;
    const returnDirty = unwashed * 0.96;
    setDirtyMoney((m) => m - amount + returnDirty);
    setCleanMoney((m) => m + clean);
    setIsRunning(false);
  };

  const handleReset = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsRunning(false);
    setProgress(0);
    setChartData([]);
  };

  return (
    <div className="min-h-screen flex flex-col items-center p-6 gap-4">
      <div className="w-full max-w-4xl bg-neutral-800 p-6 rounded-xl shadow-lg">
        {/* Wallet */}
        <div className="flex justify-between items-center text-lg font-semibold mb-6">
          <div>
            Murdari: <span className="text-red-400">${dirtyMoney.toLocaleString()}</span>
          </div>
          <div>
            Curăți: <span className="text-green-400">${cleanMoney.toLocaleString()}</span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap justify-center gap-3">
          <select
            value={market}
            onChange={(e) => setMarket(e.target.value as MarketType)}
            className="bg-neutral-700 p-2 rounded"
          >
            <option value="BURSA">BURSĂ (1h)</option>
            <option value="CRYPTO">CRYPTO (2h)</option>
          </select>

          <input
            type="number"
            min={1000}
            max={dirtyMoney}
            value={amount}
            onChange={(e) => setAmount(parseFloat(e.target.value))}
            className="bg-neutral-700 p-2 rounded w-32 text-center"
          />

          <select
            value={duration}
            onChange={(e) => setDuration(parseInt(e.target.value))}
            className="bg-neutral-700 p-2 rounded"
          >
            <option value={30}>1 zi = 30 sec</option>
            <option value={60}>1 zi = 1 min</option>
            <option value={300}>1 zi = 5 min</option>
          </select>

          {!isRunning ? (
            <button
              onClick={startSimulation}
              className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded font-bold"
            >
              Start
            </button>
          ) : (
            <button
              onClick={handleWithdraw}
              className="bg-yellow-500 hover:bg-yellow-600 px-4 py-2 rounded font-bold"
            >
              Withdraw Early
            </button>
          )}

          <button
            onClick={handleReset}
            className="bg-red-700 hover:bg-red-800 px-4 py-2 rounded font-bold"
          >
            Reset
          </button>
        </div>

        {/* Hash */}
        {hash && (
          <div className="text-sm text-gray-400 mt-2 text-center">
            <span className="font-mono">hash: {hash.slice(0, 12)}...</span>
          </div>
        )}

        {/* Chart */}
        <div className="w-full h-64 bg-neutral-900 rounded-lg mt-4 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <XAxis dataKey="time" hide />
              <YAxis domain={[60, 100]} hide />
              <Tooltip />
              <Line type="monotone" dataKey="value" stroke="#22c55e" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Progress */}
        <div className="mt-4 text-center">
          {isRunning ? (
            <p>
              ⏳ Progres: {progress.toFixed(1)}% | Randament curent:{" "}
              <span className="text-green-400">{currentPercent.toFixed(2)}%</span>
            </p>
          ) : (
            <p className="text-gray-400">Apasă Start pentru a începe simularea.</p>
          )}
        </div>
      </div>
    </div>
  );
}
