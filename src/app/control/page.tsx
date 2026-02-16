"use client";

import { useEffect, useMemo, useState } from "react";
import { io, type Socket } from "socket.io-client";
import QRCode from "qrcode";

export default function ControlPage() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [roomCode, setRoomCode] = useState("NUSA");
  const [phase, setPhase] = useState("lobby");
  const [playerCount, setPlayerCount] = useState(0);
  const [minPlayers, setMinPlayers] = useState<5 | 10>(5);
  const [timer, setTimer] = useState<{ kind: string | null; remainingSec: number | null }>({
    kind: null,
    remainingSec: null,
  });

  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  const playUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    const origin = window.location.origin;
    return `${origin}/play?room=${encodeURIComponent(roomCode)}`;
  }, [roomCode]);

  useEffect(() => {
    const s = io();
    setSocket(s);

    // join as host (subscribe to room state)
    s.emit("hostJoin", { roomCode });

    s.on("roomState", (st: any) => {
      setRoomCode(st.roomCode);
      setPhase(st.phase);
      setPlayerCount(st.playerCount);
      setMinPlayers(st.minPlayers);
      setTimer(st.timer || { kind: null, remainingSec: null });
    });

    s.on("timerTick", (t: any) => {
      setTimer({ kind: t.kind, remainingSec: t.remainingSec });
    });

    // ✅ cleanup yang benar (WAJIB panggil)
    return () => {
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playUrl) return;

    QRCode.toDataURL(playUrl, { margin: 1, width: 360 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [playUrl]);

  function setCode() {
    const code = roomCode.trim().toUpperCase().slice(0, 8);
    if (!code) return;
    setRoomCode(code);
    socket?.emit("setRoomCode", { roomCode: code });
    // hostJoin lagi biar langsung subscribe ke room baru
    socket?.emit("hostJoin", { roomCode: code });
  }

  function start() {
    socket?.emit("startGame");
  }

  return (
    <div className="nusantara-bg">
      <div className="batik" />
      <div className="frame">
        <div className="header">
          <div className="brand">
            <div className="logo" />
            <div>
              <div className="h1">Control + QR</div>
              <div className="sub">
                Room <b>{roomCode}</b> • Phase: <b>{phase}</b> • 👥 {playerCount} • Min {minPlayers}
              </div>
            </div>
          </div>

          <div className="pill">
            <span>⏱ {timer?.kind ? `${timer.kind}: ${timer.remainingSec}s` : "timer: --"}</span>
            <span style={{ opacity: 0.55 }}>•</span>
            <span>OBS QR: /overlay/qr</span>
            <span style={{ opacity: 0.55 }}>•</span>
            <span>OBS HUD: /overlay/hud</span>
            <span style={{ opacity: 0.55 }}>•</span>
            <span>OBS Votes: /overlay/votes</span>
          </div>
        </div>

        <div className="grid">
          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">Room & Start</div>
              <div className="sub">Mulai game → countdown 10..1</div>
            </div>
            <div className="cardBody">
              <div className="row" style={{ marginBottom: 10 }}>
                <input
                  className="input"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase().slice(0, 8))}
                  placeholder="ROOM CODE"
                />
                <button className="btn" onClick={setCode} style={{ padding: "12px 12px", borderRadius: 16 }}>
                  Set Code
                </button>
              </div>

              <div className="row" style={{ marginBottom: 10 }}>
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

              <button className="btn" onClick={start} style={{ width: "100%", borderRadius: 20, padding: "16px 16px" }}>
                🚀 START (Countdown 10..1)
              </button>

              <div className="footerHint" style={{ marginTop: 12 }}>
                Link join: <b>{playUrl}</b>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="cardHead">
              <div className="cardTitle">QR Join</div>
              <div className="sub">Scan untuk masuk /play</div>
            </div>
            <div className="cardBody" style={{ textAlign: "center" }}>
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt="QR"
                  style={{
                    width: "min(360px, 80vw)",
                    borderRadius: 18,
                    border: "1px solid rgba(255,255,255,.16)",
                    background: "white",
                    padding: 10,
                  }}
                />
              ) : (
                <div className="footerHint">QR sedang dibuat…</div>
              )}
              <div className="footerHint" style={{ marginTop: 10 }}>
                Minta penonton scan QR ini (atau ketik room code).
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
