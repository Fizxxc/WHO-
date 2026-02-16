"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

type LobbyPlayer = { playerId: string; name: string; revealed: boolean; voted: boolean };
type ChatMsg = { ts: number; name: string; text: string };

export default function HostPage() {
  const [socket, setSocket] = useState<Socket | null>(null);

  const [roomCode, setRoomCode] = useState("NUSA");
  const [phase, setPhase] = useState<"lobby" | "discussion" | "voting" | "results">("lobby");
  const [roundId, setRoundId] = useState(1);
  const [minPlayers, setMinPlayers] = useState<5 | 10>(5);
  const [playerCount, setPlayerCount] = useState(0);
  const [players, setPlayers] = useState<LobbyPlayer[]>([]);
  const [spyCount, setSpyCount] = useState(1);

  const [discussionSeconds, setDiscussionSeconds] = useState(120);
  const [votingSeconds, setVotingSeconds] = useState(45);

  const [timerKind, setTimerKind] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  const [votes, setVotes] = useState<Record<string, number> | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [err, setErr] = useState("");

  const chatRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const s = io();
    setSocket(s);

    // host join (agar masuk socket.io room)
    s.emit("hostJoin", { roomCode });

    s.on("roomState", (st: any) => {
      setRoomCode(st.roomCode);
      setPhase(st.phase);
      setRoundId(st.roundId);
      setMinPlayers(st.minPlayers);
      setPlayerCount(st.playerCount);
      setPlayers(st.players || []);
      setDiscussionSeconds(st.discussionSeconds ?? 120);
      setVotingSeconds(st.votingSeconds ?? 45);
      setTimerKind(st.timer?.kind ?? null);
      setRemainingSec(st.timer?.remainingSec ?? null);
      setVotes(st.votes ?? null);
      setChat(st.chat || []);
      setSpyCount(st.spyCount ?? 1);
      setErr("");
    });

    s.on("timerTick", (t: any) => {
      setTimerKind(t.kind);
      setRemainingSec(t.remainingSec);
    });

    s.on("startDenied", (x: any) => setErr(x?.reason || "Tidak bisa start."));
    s.on("chat", (m: ChatMsg) => setChat((prev) => [...prev, m].slice(-50)));

    return () => {
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // autoscroll chat
    if (!chatRef.current) return;
    chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chat]);

  const canStart = useMemo(() => phase === "lobby" && playerCount >= minPlayers, [phase, playerCount, minPlayers]);

  const voteRows = useMemo(() => {
    if (!votes) return [];
    // map vote tally ke nama
    const nameById = new Map(players.map((p) => [p.playerId, p.name]));
    return Object.entries(votes)
      .map(([toId, count]) => ({ toId, name: nameById.get(toId) || toId, count }))
      .sort((a, b) => b.count - a.count);
  }, [votes, players]);

  function fmtTime(sec: number | null) {
    if (sec == null) return "--:--";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  return (
    <div className="nusantara-bg">
      <div className="batik" />
      <div className="frame">
        <div className="header">
          <div className="brand">
            <div className="logo" />
            <div>
              <div className="h1">Nusantara Spy Game — Host</div>
              <div className="sub">
                Room <b>{roomCode}</b> • Round #{roundId} • Phase: <b>{phase}</b> • Spy: <b>{spyCount}</b>
              </div>
            </div>
          </div>

          <div className="pill">
            <span>👥 {playerCount} pemain</span>
            <span style={{ opacity: 0.55 }}>•</span>
            <span>⏱ {timerKind ? `${timerKind}: ${fmtTime(remainingSec)}` : "timer: --:--"}</span>
            <span style={{ opacity: 0.55 }}>•</span>
            <span>📱 Join: /play</span>
          </div>
        </div>

        <div className="grid">
          {/* Controls */}
          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">🎛 Kontrol</div>
              <div className="sub">Room • Timer • Start</div>
            </div>
            <div className="cardBody">
              <div className="footerHint" style={{ marginBottom: 10 }}>
                Penonton wajib masuk pakai <b>Room Code</b>. Ubah code kalau perlu (otomatis reset).
              </div>

              <div className="row">
                <input
                  className="input"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="ROOM CODE (contoh: NUSA)"
                />
                <button
                  className="btn"
                  onClick={() => socket?.emit("setRoomCode", { roomCode })}
                  style={{ padding: "12px 12px", borderRadius: 16 }}
                >
                  Set Code
                </button>
              </div>

              <div style={{ height: 10 }} />

              <div className="row" style={{ alignItems: "center" }}>
                <button
                  className="btn"
                  onClick={() => socket?.emit("setMinPlayers", { minPlayers: 5 })}
                  style={{ padding: "10px 12px", borderRadius: 14, opacity: minPlayers === 5 ? 1 : 0.6 }}
                >
                  Min 5
                </button>
                <button
                  className="btn"
                  onClick={() => socket?.emit("setMinPlayers", { minPlayers: 10 })}
                  style={{ padding: "10px 12px", borderRadius: 14, opacity: minPlayers === 10 ? 1 : 0.6 }}
                >
                  Min 10
                </button>
              </div>

              <div style={{ height: 10 }} />

              <div className="row">
                <input
                  className="input"
                  value={discussionSeconds}
                  onChange={(e) => setDiscussionSeconds(Number(e.target.value || 120))}
                  type="number"
                  min={30}
                  max={600}
                />
                <button
                  className="btn"
                  onClick={() => socket?.emit("setDiscussionSeconds", { seconds: discussionSeconds })}
                  style={{ padding: "12px 12px", borderRadius: 16 }}
                >
                  Set Diskusi (detik)
                </button>
              </div>

              <div style={{ height: 10 }} />

              <div className="row">
                <input
                  className="input"
                  value={votingSeconds}
                  onChange={(e) => setVotingSeconds(Number(e.target.value || 45))}
                  type="number"
                  min={15}
                  max={180}
                />
                <button
                  className="btn"
                  onClick={() => socket?.emit("setVotingSeconds", { seconds: votingSeconds })}
                  style={{ padding: "12px 12px", borderRadius: 16 }}
                >
                  Set Voting (detik)
                </button>
              </div>

              <div style={{ height: 12 }} />

              <button
                className="btn"
                onClick={() => socket?.emit("startGame")}
                disabled={!canStart}
                style={{
                  width: "100%",
                  opacity: canStart ? 1 : 0.55,
                  cursor: canStart ? "pointer" : "not-allowed",
                }}
              >
                🚀 Start Game
              </button>

              <div style={{ height: 10 }} />

              <div className="row">
                <button
                  className="btn"
                  onClick={() => socket?.emit("forceToVoting")}
                  style={{ width: "100%", padding: "12px 12px", borderRadius: 16, opacity: 0.9 }}
                >
                  ⏭ Paksa ke Voting
                </button>
                <button
                  className="btn"
                  onClick={() => socket?.emit("showResults")}
                  style={{ width: "100%", padding: "12px 12px", borderRadius: 16, opacity: 0.9 }}
                >
                  📊 Tampilkan Hasil
                </button>
              </div>

              <div style={{ height: 10 }} />

              <div className="row">
                <button
                  className="btn"
                  onClick={() => socket?.emit("backToLobby")}
                  style={{ width: "100%", padding: "12px 12px", borderRadius: 16, opacity: 0.85 }}
                >
                  ⏹ Kembali Lobby (Ronde Baru)
                </button>
                <button
                  className="btn"
                  onClick={() => socket?.emit("resetAll")}
                  style={{ width: "100%", padding: "12px 12px", borderRadius: 16, opacity: 0.8 }}
                >
                  🧨 Reset Semua
                </button>
              </div>

              {err ? <div className="footerHint" style={{ marginTop: 10 }}>{err}</div> : null}

              <div className="footerHint" style={{ marginTop: 12 }}>
                Mulai hanya kalau pemain ≥ <b>{minPlayers}</b>. Sekarang: <b>{playerCount}</b>.
              </div>
            </div>
          </div>

          {/* Players + Votes */}
          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">👥 Pemain & Voting</div>
              <div className="sub">Reveal & vote status</div>
            </div>
            <div className="cardBody">
              {players.length === 0 ? (
                <div className="footerHint">Belum ada pemain. Share Room Code ke penonton.</div>
              ) : (
                players.map((p, i) => (
                  <div className="lbItem" key={p.playerId}>
                    <div className="rank">#{i + 1}</div>
                    <div className="name">
                      {p.name}{" "}
                      <span style={{ color: "rgba(234,246,255,.65)", fontSize: 12 }}>
                        {p.revealed ? "• role✅" : "• role⏳"} {p.voted ? "• vote✅" : ""}
                      </span>
                    </div>
                    <div className="score">{p.voted ? "🗳️" : "—"}</div>
                  </div>
                ))
              )}

              {phase === "results" ? (
                <>
                  <div className="footerHint" style={{ marginTop: 10, fontWeight: 800 }}>
                    Hasil Vote (Tally)
                  </div>
                  {voteRows.length === 0 ? (
                    <div className="footerHint">Belum ada vote.</div>
                  ) : (
                    voteRows.map((v) => (
                      <div className="lbItem" key={v.toId}>
                        <div className="rank">🎯</div>
                        <div className="name">{v.name}</div>
                        <div className="score">{v.count}</div>
                      </div>
                    ))
                  )}
                  <div className="footerHint">
                    *Spy count ronde ini: <b>{spyCount}</b> (otomatis 2 kalau pemain &gt; 12).
                  </div>
                </>
              ) : (
                <div className="footerHint" style={{ marginTop: 10 }}>
                  Hasil vote akan muncul saat phase <b>results</b>.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Chat Host View */}
        <div className="card" style={{ marginTop: 16 }}>
          <div className="cardHead">
            <div className="cardTitle">💬 Chat Room (monitor)</div>
            <div className="sub">Realtime (50 terakhir)</div>
          </div>
          <div className="cardBody">
            <div
              ref={chatRef}
              style={{
                maxHeight: 240,
                overflow: "auto",
                borderRadius: 16,
                border: "1px solid rgba(255,255,255,.12)",
                background: "rgba(0,0,0,.14)",
                padding: 12,
              }}
            >
              {chat.length === 0 ? (
                <div className="footerHint">Belum ada chat.</div>
              ) : (
                chat.map((m, idx) => (
                  <div key={idx} style={{ marginBottom: 10 }}>
                    <div style={{ fontWeight: 800, fontSize: 12 }}>
                      {m.name} <span style={{ opacity: 0.55, fontWeight: 600 }}>• {new Date(m.ts).toLocaleTimeString()}</span>
                    </div>
                    <div style={{ color: "rgba(234,246,255,.78)" }}>{m.text}</div>
                  </div>
                ))
              )}
            </div>
            <div className="footerHint" style={{ marginTop: 10 }}>
              Tips live: minta pemain diskusi di chat ini, lalu saat voting suruh pilih 1 orang paling mencurigakan.
            </div>
          </div>
        </div>
      </div>

      <NusantaraSilhouette />
    </div>
  );
}

function NusantaraSilhouette() {
  return (
    <svg className="silhouette" viewBox="0 0 1200 260" preserveAspectRatio="none">
      <defs>
        <linearGradient id="g" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="rgba(0,0,0,.35)" />
          <stop offset="1" stopColor="rgba(0,0,0,.65)" />
        </linearGradient>
      </defs>
      <path
        d="M0,210 C120,160 180,140 260,160 C320,175 360,200 430,185 C520,165 560,120 640,140 C720,160 770,200 850,180 C930,160 980,130 1040,150 C1100,170 1140,190 1200,180 L1200,260 L0,260 Z"
        fill="url(#g)"
      />
      <rect x="0" y="210" width="1200" height="50" fill="rgba(0,0,0,.75)" />
    </svg>
  );
}
