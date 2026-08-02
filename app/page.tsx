"use client";

import { PointerEvent, useEffect, useMemo, useState } from "react";

type Prize = {
  id: number;
  rank: string;
  name: string;
  color: string;
};

type PrizeTemplate = Omit<Prize, "id"> & { count: number };

type HistoryEntry = Prize & { drawnAt: number };

const PRIZE_COLORS = ["#e05a47", "#f2c94c", "#5fb376", "#4d9bea", "#9b78c6", "#e58c47"];

const INITIAL_PRIZES: Prize[] = [
  { id: 1, rank: "A", name: "星光大賞", color: "#e05a47" },
  { id: 2, rank: "B", name: "雲朵抱枕", color: "#f2c94c" },
  { id: 3, rank: "B", name: "雲朵抱枕", color: "#f2c94c" },
  ...Array.from({ length: 5 }, (_, index) => ({
    id: 4 + index,
    rank: "C",
    name: "午茶馬克杯",
    color: "#5fb376",
  })),
  ...Array.from({ length: 8 }, (_, index) => ({
    id: 9 + index,
    rank: "D",
    name: "收藏小卡",
    color: "#4d9bea",
  })),
  ...Array.from({ length: 8 }, (_, index) => ({
    id: 17 + index,
    rank: "E",
    name: "幸運貼紙",
    color: "#9b78c6",
  })),
];

function secureIndex(length: number) {
  if (length <= 1) return 0;
  const values = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / length) * length;
  do crypto.getRandomValues(values); while (values[0] >= limit);
  return values[0] % length;
}

function groupPrizes(items: Prize[]): PrizeTemplate[] {
  const groups = new Map<string, PrizeTemplate>();
  items.forEach((item) => {
    const key = `${item.rank}-${item.name}-${item.color}`;
    const current = groups.get(key);
    if (current) current.count += 1;
    else groups.set(key, { rank: item.rank, name: item.name, color: item.color, count: 1 });
  });
  return Array.from(groups.values());
}

function soundEffect(enabled: boolean, kind: "draw" | "shake" | "tear") {
  if (!enabled) return;
  const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  const context = new AudioCtx();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = kind === "tear" ? "sawtooth" : "sine";
  oscillator.frequency.setValueAtTime(kind === "shake" ? 190 : kind === "draw" ? 420 : 150, context.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(kind === "tear" ? 70 : 620, context.currentTime + .12);
  gain.gain.setValueAtTime(.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(kind === "tear" ? .06 : .035, context.currentTime + .015);
  gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + .16);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + .17);
  oscillator.addEventListener("ended", () => context.close());
}

export default function Home() {
  const [prizes, setPrizes] = useState(INITIAL_PRIZES);
  const [sourcePrizes, setSourcePrizes] = useState(INITIAL_PRIZES);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selected, setSelected] = useState<Prize | null>(null);
  const [tearProgress, setTearProgress] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [activeModal, setActiveModal] = useState<"settings" | "list" | null>(null);
  const [draftPrizes, setDraftPrizes] = useState<PrizeTemplate[]>(() => groupPrizes(INITIAL_PRIZES));
  const [storageReady, setStorageReady] = useState(false);

  const visibleTickets = useMemo(() => prizes.slice(0, 30), [prizes]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("open-ticket-state-v1");
      if (saved) {
        const data = JSON.parse(saved) as { prizes?: Prize[]; sourcePrizes?: Prize[]; history?: HistoryEntry[]; soundOn?: boolean };
        if (Array.isArray(data.prizes)) setPrizes(data.prizes);
        if (Array.isArray(data.sourcePrizes) && data.sourcePrizes.length) {
          setSourcePrizes(data.sourcePrizes);
          setDraftPrizes(groupPrizes(data.sourcePrizes));
        }
        if (Array.isArray(data.history)) setHistory(data.history);
        if (typeof data.soundOn === "boolean") setSoundOn(data.soundOn);
      }
    } catch {
      localStorage.removeItem("open-ticket-state-v1");
    }
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    localStorage.setItem("open-ticket-state-v1", JSON.stringify({ prizes, sourcePrizes, history, soundOn }));
  }, [prizes, sourcePrizes, history, soundOn, storageReady]);

  function drawPrize() {
    if (!prizes.length || selected) return;
    const prize = prizes[secureIndex(prizes.length)];
    setSelected(prize);
    setTearProgress(0);
    setRevealed(false);
    soundEffect(soundOn, "draw");
  }

  function shake() {
    if (isShaking || selected || !prizes.length) return;
    setIsShaking(true);
    setShakeKey((value) => value + 1);
    window.setTimeout(() => setIsShaking(false), 720);
    soundEffect(soundOn, "shake");
  }

  function beginTear(event: PointerEvent<HTMLButtonElement>) {
    if (revealed) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragStart(event.clientX - (tearProgress / 100) * 250);
  }

  function moveTear(event: PointerEvent<HTMLButtonElement>) {
    if (dragStart === null || revealed) return;
    const next = Math.max(0, Math.min(100, ((event.clientX - dragStart) / 250) * 100));
    setTearProgress(next);
  }

  function endTear() {
    if (dragStart === null || revealed) return;
    setDragStart(null);
    if (tearProgress >= 68) {
      setTearProgress(100);
      setRevealed(true);
      if (selected) {
        setPrizes((items) => items.filter((item) => item.id !== selected.id));
        setHistory((items) => [{ ...selected, drawnAt: Date.now() }, ...items].slice(0, 100));
      }
      soundEffect(soundOn, "tear");
      navigator.vibrate?.(35);
      return;
    }
    setTearProgress(0);
  }

  function collectPrize() {
    setSelected(null);
    setTearProgress(0);
    setRevealed(false);
  }

  function cancelDraw() {
    if (revealed) return;
    setSelected(null);
    setTearProgress(0);
  }

  function reset() {
    setPrizes(sourcePrizes);
    setHistory([]);
    setSelected(null);
    setTearProgress(0);
    setRevealed(false);
  }

  function openSettings() {
    setDraftPrizes(groupPrizes(sourcePrizes));
    setActiveModal("settings");
  }

  function updateDraft(index: number, field: keyof PrizeTemplate, value: string | number) {
    setDraftPrizes((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row));
  }

  function addDraftPrize() {
    setDraftPrizes((rows) => [
      ...rows,
      { rank: String.fromCharCode(65 + Math.min(rows.length, 25)), name: "新獎項", color: PRIZE_COLORS[rows.length % PRIZE_COLORS.length], count: 1 },
    ]);
  }

  function applySettings() {
    const normalized = draftPrizes
      .map((row) => ({ ...row, rank: row.rank.trim().slice(0, 3) || "賞", name: row.name.trim(), count: Math.max(0, Math.min(99, Number(row.count) || 0)) }))
      .filter((row) => row.name && row.count > 0);
    const total = normalized.reduce((sum, row) => sum + row.count, 0);
    if (!total) return;
    let nextId = 1;
    let remainingSlots = 200;
    const next = normalized.flatMap((row) => {
      const count = Math.min(row.count, remainingSlots);
      remainingSlots -= count;
      return Array.from({ length: count }, () => ({ id: nextId++, rank: row.rank, name: row.name, color: row.color }));
    });
    setSourcePrizes(next);
    setPrizes(next);
    setHistory([]);
    setSelected(null);
    setActiveModal(null);
  }

  return (
    <main className="prize-app">
      <header className="topbar">
        <div className="brand" aria-label="開籤">
          <span>開</span><span>籤</span><b>!</b>
        </div>
        <div className="top-actions">
          <button className="icon-button" type="button" aria-label="查看獎項與紀錄" onClick={() => setActiveModal("list")}>☷</button>
          <button className="icon-button" type="button" aria-label={soundOn ? "關閉聲音" : "開啟聲音"} onClick={() => setSoundOn((value) => !value)}>{soundOn ? "♪" : "–"}</button>
          <button className="icon-button" type="button" aria-label="重新開始" onClick={reset}>↻</button>
        </div>
      </header>

      <section className="ticket-stage" aria-label="賞籤池">
        <div className="count-pill" aria-live="polite">
          <span>剩餘</span><strong>{prizes.length}</strong><span>張</span>
        </div>

        <div key={shakeKey} className={`ticket-pool ${isShaking ? "is-shaking" : ""}`}>
          <div className="pool-shadow" />
          {visibleTickets.map((ticket, index) => {
            const angle = ((index * 31 + shakeKey * 17) % 34) - 17;
            const x = ((index * 71 + shakeKey * 43) % 600) - 300;
            const y = ((index * 47 + shakeKey * 29) % 250) - 115;
            return (
              <button
                key={ticket.id}
                className="pool-ticket"
                style={{
                  "--x": `${x}px`,
                  "--y": `${y}px`,
                  "--r": `${angle}deg`,
                  "--delay": `${(index % 7) * 24}ms`,
                } as React.CSSProperties}
                type="button"
                aria-label="選一張籤"
                onClick={drawPrize}
              >
                <span className="ticket-mark">?</span>
                <i />
              </button>
            );
          })}
          {!prizes.length && (
            <div className="empty-state">
              <strong>抽完了！</strong>
              <button type="button" onClick={reset}>再來一次</button>
            </div>
          )}
        </div>
      </section>

      <nav className="bottom-controls" aria-label="抽籤控制">
        <button className="round-control control-settings" type="button" onClick={openSettings}>設定</button>
        <button className="round-control control-shake" type="button" onClick={shake} disabled={!!selected || !prizes.length}>
          搖一搖
        </button>
        <button className="round-control control-draw" type="button" onClick={drawPrize} disabled={!!selected || !prizes.length}>
          抽一張
        </button>
      </nav>

      {selected && (
        <div className={`reveal-overlay ${revealed ? "is-revealed" : ""}`} role="dialog" aria-modal="true" aria-label="開籤">
          <button className="close-reveal" type="button" onClick={cancelDraw} disabled={revealed} aria-label="取消">×</button>
          <div className="reveal-ticket" style={{ "--prize-color": selected.color } as React.CSSProperties}>
            <div className="prize-layer">
              <span className="prize-label">{selected.rank} 賞</span>
              <strong>{selected.name}</strong>
              <div className="prize-spark">✦</div>
            </div>
            <div className="ticket-cover" style={{ clipPath: `inset(0 0 0 ${tearProgress}%)` }}>
              <div className="cover-logo">開籤!</div>
              <div className="cover-lines"><span /><span /><span /></div>
            </div>
            {!revealed && (
              <button
                className="tear-handle"
                type="button"
                style={{ left: `calc(${Math.max(6, tearProgress)}% - 25px)` }}
                onPointerDown={beginTear}
                onPointerMove={moveTear}
                onPointerUp={endTear}
                onPointerCancel={endTear}
                aria-label="向右拖曳撕開籤紙"
              >
                <span>›</span>
              </button>
            )}
          </div>
          <p className="tear-hint">{revealed ? "恭喜！" : "向右拖曳撕開"}</p>
          {revealed && <button className="collect-button" type="button" onClick={collectPrize}>收下</button>}
        </div>
      )}

      {activeModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={activeModal === "settings" ? "獎池設定" : "獎項與紀錄"}>
          <section className="simple-modal">
            <header>
              <strong>{activeModal === "settings" ? "獎池設定" : "獎項"}</strong>
              <button type="button" onClick={() => setActiveModal(null)} aria-label="關閉">×</button>
            </header>

            {activeModal === "settings" ? (
              <>
                <div className="prize-editor">
                  {draftPrizes.map((row, index) => (
                    <div className="prize-row" key={`${index}-${row.color}`}>
                      <input className="rank-input" value={row.rank} onChange={(event) => updateDraft(index, "rank", event.target.value)} aria-label={`第 ${index + 1} 項等級`} />
                      <input className="name-input" value={row.name} onChange={(event) => updateDraft(index, "name", event.target.value)} aria-label={`第 ${index + 1} 項名稱`} />
                      <input className="count-input" type="number" min="0" max="99" value={row.count} onChange={(event) => updateDraft(index, "count", event.target.valueAsNumber)} aria-label={`第 ${index + 1} 項數量`} />
                      <button type="button" className="remove-row" aria-label={`移除第 ${index + 1} 項`} onClick={() => setDraftPrizes((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}>×</button>
                    </div>
                  ))}
                </div>
                <div className="modal-actions">
                  <button className="add-row" type="button" onClick={addDraftPrize}>＋ 獎項</button>
                  <button className="apply-settings" type="button" onClick={applySettings}>套用</button>
                </div>
              </>
            ) : (
              <div className="list-columns">
                <div>
                  <h2>剩餘</h2>
                  <ul className="compact-list">
                    {groupPrizes(prizes).map((row) => <li key={`${row.rank}-${row.name}`}><i style={{ background: row.color }} /> <b>{row.rank}</b><span>{row.name}</span><strong>×{row.count}</strong></li>)}
                    {!prizes.length && <li className="muted-row">沒有剩餘獎項</li>}
                  </ul>
                </div>
                <div>
                  <h2>紀錄</h2>
                  <ul className="compact-list history-list">
                    {history.map((item) => <li key={item.drawnAt}><i style={{ background: item.color }} /> <b>{item.rank}</b><span>{item.name}</span></li>)}
                    {!history.length && <li className="muted-row">尚未開籤</li>}
                  </ul>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
