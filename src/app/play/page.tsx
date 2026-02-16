"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

function getOrCreatePlayerId() {
  if (typeof window === "undefined") return "server";
  const key = "nusantara_spy_player_id";
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
}

function getRoomFromUrl(defaultCode: string) {
  if (typeof window === "undefined") return defaultCode;
  const params = new URLSearchParams(window.location.search);
  const r = params.get("room");
  return (r ? r : defaultCode).toUpperCase().slice(0, 8);
}

type LobbyPlayer = { playerId: string; name: string; revealed: boolean; voted: boolean };
type ChatMsg = { ts: number; name: string; text: string };
type RolePayload = { roundId: number; role: { type: "spy" | "crew"; location: string | null } };

export default function PlayPage() {
  const [socket, setSocket] = useState<Socket | null>(null);

  const [playerId, setPlayerId] = useState("");
  const [roomCode, setRoomCode] = useState("NUSA");
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(false);

  const [phase, setPhase] = useState<"lobby" | "countdown" | "discussion" | "voting" | "results">("lobby");
  const [roundId, setRoundId] = useState(1);
  const [minPlayers, setMinPlayers] = useState<5 | 10>(5);
  const [playerCount, setPlayerCount] = useState(0);
  const [players, setPlayers] = useState<LobbyPlayer[]>([]);
  const [spyCount, setSpyCount] = useState(1);

  const [prompt, setPrompt] = useState<string | null>(null);

  const [timerKind, setTimerKind] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  const [notice, setNotice] = useState("");
  const [myRole, setMyRole] = useState<RolePayload | null>(null);

  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [chatText, setChatText] = useState("");
  const chatRef = useRef<HTMLDivElement | null>(null);

  // beep pakai WebAudio (tanpa file)
  const beep = (freq = 880, ms = 120) => {
    try {
      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.value = 0.08;
      o.start();
      setTimeout(() => {
        o.stop();
        ctx.close();
      }, ms);
    } catch {}
  };

  // prefill room dari URL ?room=XXXX
  useEffect(() => {
    setRoomCode(getRoomFromUrl("NUSA"));
  }, []);

  // init socket + listeners
  useEffect(() => {
    const id = getOrCreatePlayerId();
    setPlayerId(id);

    const s = io();
    setSocket(s);

    s.on("roomState", (st: any) => {
      setRoomCode(st.roomCode);
      setPhase(st.phase);
      setRoundId(st.roundId);
      setMinPlayers(st.minPlayers);
      setPlayerCount(st.playerCount);
      setPlayers(st.players || []);
      setSpyCount(st.spyCount ?? 1);
      setPrompt(st.prompt ?? null);

      setTimerKind(st.timer?.kind ?? null);
      setRemainingSec(st.timer?.remainingSec ?? null);

      setChat(st.chat || []);

      if (st.phase === "lobby") {
        setMyRole(null);
      }
      setNotice("");
    });

    s.on("timerTick", (t: any) => {
      setTimerKind(t.kind);
      setRemainingSec(t.remainingSec);

      // bunyi 10 detik terakhir & saat habis
      if (t.remainingSec === 10) beep(660, 160);
      if (t.remainingSec <= 3 && t.remainingSec > 0) beep(880, 120);
      if (t.remainingSec === 0) beep(220, 240);
    });

    s.on("joined", () => setNotice("✅ Join berhasil. Tunggu host start game."));
    s.on("joinDenied", (x: any) => setNotice(`❌ ${x?.reason || "Join ditolak."}`));
    s.on("roleDenied", (x: any) => setNotice(`❌ ${x?.reason || "Tidak bisa lihat role."}`));
    s.on("voteDenied", (x: any) => setNotice(`❌ ${x?.reason || "Vote gagal."}`));

    s.on("role", (payload: RolePayload) => {
      setMyRole(payload);
      setNotice("✅ Role kamu sudah dibuka. Jangan bocorin ya!");
    });

    s.on("chat", (m: ChatMsg) => setChat((prev) => [...prev, m].slice(-50)));

    // ✅ cleanup BENAR (harus panggil disconnect)
    return () => {
      s.disconnect();
    };
  }, []);

  // autoscroll chat
  useEffect(() => {
    if (!chatRef.current) return;
    chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chat]);

  const canRevealRole = joined && phase !== "lobby";
  const canVote = joined && phase === "voting";

  const showCountdownPopup =
    phase === "countdown" && timerKind === "prestart" && (remainingSec ?? 0) > 0;

  const roleCard = useMemo(() => {
    if (!myRole) return null;
    if (myRole.role.type === "spy") {
      return {
        title: "🕵️ KAMU SPY / IMPOSTOR!",
        desc: "Pura-pura tahu lokasi. Gali info dari jawaban orang.",
        extra: "Lokasi: ❓❓❓ (RAHASIA)",
      };
    }
    return {
      title: "🧭 KAMU CREW!",
      desc: "Diskusi normal. Cari siapa yang jawabannya ngaco.",
      extra: `Lokasi: ${myRole.role.location}`,
    };
  }, [myRole]);

  function join() {
    if (!socket) return;
    const cleanName = name.trim().slice(0, 18);
    const code = roomCode.trim().toUpperCase().slice(0, 8);
    if (!cleanName || !code) return;

    setName(cleanName);
    setRoomCode(code);

    socket.emit("playerJoin", { roomCode: code, playerId, name: cleanName });
    setJoined(true);
  }

  function revealRole() {
    if (!socket) return;
    socket.emit("revealRole", { playerId });
  }

  function sendChat() {
    if (!socket) return;
    const text = chatText.trim();
    if (!text) return;
    socket.emit("chat", { playerId, name, text });
    setChatText("");
  }

  function vote(toPlayerId: string) {
    if (!socket) return;
    socket.emit("vote", { playerId, toPlayerId });
  }

  function fmtTime(sec: number | null) {
    if (sec == null) return "--:--";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  const pulse = remainingSec != null && remainingSec <= 10 && remainingSec > 0;

  return (
    <div className="nusantara-bg">
      <div className="batik" />
      <div className="frame">
        {/* Countdown popup */}
        {showCountdownPopup ? (
          <div
            style={{
              position: "fixed",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(0,0,0,.55)",
              zIndex: 50,
            }}
          >
            <div
              style={{
                width: "min(520px, 88vw)",
                borderRadius: 24,
                padding: 20,
                border: "1px solid rgba(255,255,255,.16)",
                background: "rgba(0,0,0,.25)",
                backdropFilter: "blur(10px)",
                textAlign: "center",
              }}
            >
              <div style={{ fontWeight: 900, fontSize: 18 }}>Game mulai dalam…</div>
              <div style={{ fontWeight: 950, fontSize: 72, marginTop: 10 }}>{remainingSec}</div>
              <div style={{ color: "rgba(234,246,255,.75)" }}>Siapkan role kamu 😄</div>
            </div>
          </div>
        ) : null}

        <div className="header">
          <div className="brand">
            <div className="logo" />
            <div>
              <div className="h1">Nusantara Spy Game — Player</div>
              <div className="sub">
                Room <b>{roomCode}</b> • Round #{roundId} • Phase: <b>{phase}</b> • Spy: <b>{spyCount}</b> • 👥 {playerCount}
              </div>
            </div>
          </div>

          <div
            className="pill"
            style={{
              borderColor: pulse ? "rgba(255,77,109,.55)" : undefined,
              boxShadow: pulse ? "0 0 0 4px rgba(255,77,109,.08)" : undefined,
            }}
          >
            <span>⏱ {timerKind ? `${timerKind}: ${fmtTime(remainingSec)}` : "timer: --:--"}</span>
          </div>
        </div>

        <div className="grid">
          {/* Join / Role / Vote */}
          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">🎮 Join • Role • Vote</div>
              <div className="sub">Role private + vote saat voting</div>
            </div>
            <div className="cardBody">
              {!joined ? (
                <>
                  <div className="footerHint" style={{ marginBottom: 10 }}>
                    Masukkan <b>Room Code</b> dari host, lalu join.
                  </div>

                  <div className="row" style={{ marginBottom: 10 }}>
                    <input
                      className="input"
                      placeholder="ROOM CODE (contoh: NUSA)"
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    />
                  </div>

                  <div className="row">
                    <input
                      className="input"
                      placeholder="Nama kamu…"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      onKeyDown={(e) => (e.key === "Enter" ? join() : null)}
                    />
                    <button className="btn" onClick={join}>
                      Join
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {prompt && (phase === "countdown" || phase === "discussion") ? (
                    <div
                      className="lbItem"
                      style={{
                        padding: 14,
                        borderRadius: 18,
                        border: "1px solid rgba(255,255,255,.16)",
                        background: "rgba(0,0,0,.18)",
                        marginBottom: 12,
                      }}
                    >
                      <div style={{ width: "100%" }}>
                        <div style={{ fontWeight: 900 }}>🧩 Prompt Diskusi:</div>
                        <div style={{ color: "rgba(234,246,255,.8)", marginTop: 6 }}>{prompt}</div>
                      </div>
                    </div>
                  ) : null}

                  <button
                    className="btn"
                    onClick={revealRole}
                    disabled={!canRevealRole}
                    style={{
                      width: "100%",
                      padding: "16px 16px",
                      fontSize: 16,
                      borderRadius: 20,
                      opacity: canRevealRole ? 1 : 0.6,
                      cursor: canRevealRole ? "pointer" : "not-allowed",
                    }}
                  >
                    👁️ Lihat Role Saya
                  </button>

                  {notice ? <div className="footerHint" style={{ marginTop: 10 }}>{notice}</div> : null}

                  {roleCard ? (
                    <div style={{ marginTop: 14 }}>
                      <div
                        className="lbItem"
                        style={{
                          padding: 14,
                          borderRadius: 18,
                          border: "1px solid rgba(255,255,255,.16)",
                          background: "rgba(0,0,0,.18)",
                        }}
                      >
                        <div style={{ width: "100%" }}>
                          <div style={{ fontWeight: 900, fontSize: 16 }}>{roleCard.title}</div>
                          <div style={{ color: "rgba(234,246,255,.75)", marginTop: 6 }}>{roleCard.desc}</div>
                          <div style={{ marginTop: 10, fontWeight: 900 }}>{roleCard.extra}</div>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <div style={{ marginTop: 14 }}>
                    <div className="footerHint" style={{ fontWeight: 900, marginBottom: 8 }}>
                      🗳️ Voting (aktif saat phase voting)
                    </div>
                    {canVote ? (
                      players.map((p) => (
                        <button
                          key={p.playerId}
                          className="lbItem"
                          onClick={() => vote(p.playerId)}
                          style={{
                            width: "100%",
                            cursor: "pointer",
                            textAlign: "left",
                            opacity: p.playerId === playerId ? 0.6 : 1,
                          }}
                          disabled={p.playerId === playerId}
                        >
                          <div className="rank">🎯</div>
                          <div className="name">{p.name}</div>
                          <div className="score">{p.voted ? "🗳️" : ""}</div>
                        </button>
                      ))
                    ) : (
                      <div className="footerHint">Voting akan muncul saat phase <b>voting</b>.</div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Chat */}
          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">💬 Chat Room</div>
              <div className="sub">Diskusi realtime</div>
            </div>
            <div className="cardBody">
              <div
                ref={chatRef}
                style={{
                  maxHeight: 260,
                  overflow: "auto",
                  borderRadius: 16,
                  border: "1px solid rgba(255,255,255,.12)",
                  background: "rgba(0,0,0,.14)",
                  padding: 12,
                }}
              >
                {chat.length === 0 ? (
                  <div className="footerHint">Belum ada chat. Mulai diskusi di sini.</div>
                ) : (
                  chat.map((m, idx) => (
                    <div key={idx} style={{ marginBottom: 10 }}>
                      <div style={{ fontWeight: 800, fontSize: 12 }}>
                        {m.name}{" "}
                        <span style={{ opacity: 0.55, fontWeight: 600 }}>
                          • {new Date(m.ts).toLocaleTimeString()}
                        </span>
                      </div>
                      <div style={{ color: "rgba(234,246,255,.78)" }}>{m.text}</div>
                    </div>
                  ))
                )}
              </div>

              <div style={{ height: 10 }} />

              <div className="row">
                <input
                  className="input"
                  placeholder={joined ? "Ketik pesan…" : "Join dulu untuk chat…"}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  onKeyDown={(e) => (e.key === "Enter" ? sendChat() : null)}
                  disabled={!joined}
                />
                <button
                  className="btn"
                  onClick={sendChat}
                  style={{ padding: "12px 12px", borderRadius: 16 }}
                  disabled={!joined}
                >
                  Send
                </button>
              </div>

              <div className="footerHint" style={{ marginTop: 12 }}>
                Min start: {minPlayers} • Phase: <b>{phase}</b>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
