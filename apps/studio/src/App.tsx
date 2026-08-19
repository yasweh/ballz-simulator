import { lazy, Suspense, useMemo, useState, type FormEvent } from "react";
import { fighterList } from "@republic-rumble/content";
import type { BatchSimulationResult, RankedBattle } from "@republic-rumble/sim";
import { ReplayErrorBoundary } from "./ReplayErrorBoundary.js";
import { ReferenceApp } from "./ReferencePages.js";

const PixiReplay = lazy(() => import("./PixiReplay.js"));
interface ApiError { error?: string; }
const fighterName = (id: string): string => fighterList.find((fighter) => fighter.id === id)?.shortName ?? id;
const fighterOf = (id: string) => fighterList.find((fighter) => fighter.id === id);
const formatDuration = (seconds: number): string => `${seconds.toFixed(2)}s`;

function BattleStudioPage(): React.JSX.Element {
  const first = fighterList[0]; const second = fighterList[1]; if (first === undefined || second === undefined) throw new Error("Studio membutuhkan minimal dua fighter");
  const [fighterA, setFighterA] = useState(first.id); const [fighterB, setFighterB] = useState(second.id); const [battleCount, setBattleCount] = useState(100); const [result, setResult] = useState<BatchSimulationResult | null>(null); const [selectedRank, setSelectedRank] = useState(1); const [isRunning, setIsRunning] = useState(false); const [playing, setPlaying] = useState(true); const [restartToken, setRestartToken] = useState(0); const [error, setError] = useState<string | null>(null);
  const selectedBattle = useMemo(() => result?.topBattles.find((battle) => battle.rank === selectedRank) ?? result?.topBattles[0], [result, selectedRank]);

  async function startBatch(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault(); setIsRunning(true); setError(null);
    try { const response = await fetch("/api/simulations/batch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fighterA, fighterB, battleCount }) }); const payload = (await response.json()) as BatchSimulationResult | ApiError; if (!response.ok) throw new Error((payload as ApiError).error ?? "Batch gagal"); setResult(payload as BatchSimulationResult); setSelectedRank(1); setPlaying(true); setRestartToken((value) => value + 1); }
    catch (caught: unknown) { setError(caught instanceof Error ? caught.message : String(caught)); } finally { setIsRunning(false); }
  }
  function selectReplay(battle: RankedBattle): void { setSelectedRank(battle.rank); setPlaying(true); setRestartToken((value) => value + 1); }

  return <main className="studio-shell">
    <header className="topbar"><a className="brand" href="/" aria-label="Republic Rumble Studio"><span className="brand-mark">RR</span><span><strong>REPUBLIC RUMBLE</strong><small>SIMULATION STUDIO</small></span></a><nav className="main-nav"><a className="active" href="/">Battle</a><a href="/references">Reference Lab</a><a href="/knowledge-bible">Knowledge Bible</a></nav><p className="disclosure">FIKSI PARODI · TIDAK RESMI</p></header>
    <section className="hero" id="top"><div><p className="eyebrow">MALAM PENGHITUNGAN / LOCAL-FIRST</p><h1>Adu ribuan skenario.<br /><em>Temukan yang paling sengit.</em></h1></div><p className="hero-copy">Setiap karakter punya satu serangan khas yang dilepas pada interval tetap. Pilih dua, jalankan simulasi fisika paralel, lalu bedah lima replay paling dramatis.</p></section>
    <section className="workspace">
      <aside className="control-panel panel"><div className="panel-heading"><span>01</span><div><p>SETUP</p><h2>Pilih petarung</h2></div></div><form onSubmit={(event) => void startBatch(event)}>
        <label>Fighter A<span className="fighter-select-wrap"><i style={{ background: fighterList.find((fighter) => fighter.id === fighterA)?.portrait.color }} /><select value={fighterA} onChange={(event) => setFighterA(event.target.value)}>{fighterList.map((fighter) => <option key={fighter.id} value={fighter.id} disabled={fighter.id === fighterB}>{fighter.displayName}</option>)}</select></span></label>
        <div className="versus-line"><span />VS<span /></div>
        <label>Fighter B<span className="fighter-select-wrap"><i style={{ background: fighterList.find((fighter) => fighter.id === fighterB)?.portrait.color }} /><select value={fighterB} onChange={(event) => setFighterB(event.target.value)}>{fighterList.map((fighter) => <option key={fighter.id} value={fighter.id} disabled={fighter.id === fighterA}>{fighter.displayName}</option>)}</select></span></label>
        <div className="field-grid"><label>Jumlah simulasi<input type="number" min="5" max="10000" step="5" value={battleCount} onChange={(event) => setBattleCount(Number(event.target.value))} /></label><label>Ranking mode<input value="Drama + close" readOnly /></label></div>
        <div className="attack-cards">{[fighterA, fighterB].map((id, index) => { const entry = fighterOf(id); if (entry === undefined) return null; return <div className="attack-card" key={`${id}-${String(index)}`}><i style={{ background: entry.portrait.color }} /><div><strong>{entry.attack.name}</strong><small>{entry.attack.shape} · {entry.attack.behavior} · tiap {entry.attack.intervalSeconds.toFixed(1)}s</small></div></div>; })}</div>
        <button className="run-button" type="submit" disabled={isRunning || fighterA === fighterB}><span>{isRunning ? "MENJALANKAN BATCH…" : "START SIMULATION"}</span><b>{isRunning ? "◌" : "→"}</b></button>{error !== null && <p className="error-message">{error}</p>}<p className="control-note">runId unik · maksimum 8 worker lokal</p>
      </form></aside>
      <section className="arena-panel panel"><div className="arena-header"><div><p>LIVE REPLAY</p><h2>{selectedBattle === undefined ? "Arena menunggu" : `Run ${selectedBattle.replay.runId.slice(0, 8)}`}</h2></div>{selectedBattle !== undefined && <span className="rank-badge">TOP {selectedBattle.rank}</span>}</div><div className="arena-stage">
        {selectedBattle === undefined ? <div className="empty-arena"><div className="empty-orbs"><i /><i /></div><strong>Belum ada replay</strong><span>Atur matchup lalu mulai simulasi.</span></div> : <ReplayErrorBoundary key={`${selectedBattle.replay.resultHash}:${restartToken}`}><Suspense fallback={<div className="empty-arena"><strong>Menyiapkan arena…</strong></div>}><PixiReplay replay={selectedBattle.replay} playing={playing} restartToken={restartToken} /></Suspense></ReplayErrorBoundary>}
      </div><div className="playback-bar"><button type="button" onClick={() => { setRestartToken((value) => value + 1); setPlaying(true); }} disabled={selectedBattle === undefined}>↺</button><button className="play-button" type="button" onClick={() => setPlaying((value) => !value)} disabled={selectedBattle === undefined}>{playing ? "Ⅱ" : "▶"}</button><div className="playback-meta"><span>{selectedBattle === undefined ? "0.00s" : formatDuration(selectedBattle.replay.durationSeconds)}</span><i><b style={{ width: selectedBattle === undefined ? "0%" : "100%" }} /></i></div></div></section>
      <aside className="results-panel panel"><div className="panel-heading"><span>02</span><div><p>RANKING</p><h2>Top 5 dramatis</h2></div></div>{result === null ? <div className="empty-results"><span>5</span><p>Replay terbaik akan muncul di sini.</p></div> : <><div className="batch-summary"><div><strong>{result.battleCount}</strong><span>battles</span></div><div><strong>{(result.elapsedMilliseconds / 1000).toFixed(1)}s</strong><span>compute</span></div><div><strong>{result.workerCount}</strong><span>workers</span></div></div><div className="ranking-list">{result.topBattles.map((battle) => <button className={battle.rank === selectedBattle?.rank ? "ranking-card active" : "ranking-card"} key={battle.replay.resultHash} type="button" onClick={() => selectReplay(battle)}><span className="ranking-number">0{battle.rank}</span><span className="ranking-main"><strong>{fighterName(battle.replay.winner)} menang</strong><small>Drama {battle.dramaScore.toFixed(1)} · {formatDuration(battle.replay.durationSeconds)}</small></span><span className="hp-gap"><small>Δ HP</small><b>{Math.round(battle.hpDifference)}</b></span></button>)}</div><div className="win-split"><p><span>Win distribution</span><strong>{result.winnerCounts[fighterA] ?? 0} — {result.winnerCounts[fighterB] ?? 0}</strong></p><div><i style={{ width: `${((result.winnerCounts[fighterA] ?? 0) / result.battleCount) * 100}%` }} /></div><p><span>{fighterName(fighterA)}</span><span>{fighterName(fighterB)}</span></p></div></> }</aside>
    </section>
    <footer><span>REPUBLIC RUMBLE / BUILD 003</span><p>FICTIONAL POLITICAL PARODY — Abilities and events are invented for comedy. Hasil ditentukan engine fisika, bukan LLM. Setiap karakter punya satu serangan khas dengan interval tetap.</p></footer>
  </main>;
}

export function App(): React.JSX.Element {
  return window.location.pathname === "/" ? <BattleStudioPage /> : <ReferenceApp pathname={window.location.pathname} />;
}
