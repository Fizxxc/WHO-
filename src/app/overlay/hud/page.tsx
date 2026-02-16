"use client";

import "../overlay.css";
import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";

function getRoomFromUrl(defaultCode: string) {
  if (typeof window === "undefined") return defaultCode;
  const params = new URLSearchParams(window.location.search);
  const r = params.get("room");
  return (r ? r : defaultCode).toUpperCase().slice(0, 8);
}

export default function OverlayHud() {
  const [roomCode, setRoomCode] = useState<string>("NUSA");
  const [phase, setPhase] = useState<string>("lobby");
  const [timerKind, setTimerKind] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [prompt, setPrompt] = useState<string | null>(null);

  // init room from URL
  useEffect(() => {
    setRoomCode(getRoomFromUrl("NUSA"));
  }, []);

  useEffect(() => {
    const s = io();

    // join with room from url/state
    const code = getRoomFromUrl(roomCode);
    s.emit("hostJoin", { roomCode: code });

    s.on("roomState", (st: any) => {
      setRoomCode(st.roomCode);
      setPhase(st.phase);
      setTimerKind(st.timer?.kind ?? null);
      setRemainingSec(st.timer?.remainingSec ?? null);
      setPrompt(st.prompt ?? null);
    });

    s.on("timerTick", (t: any) => {
      setTimerKind(t.kind);
      setRemainingSec(t.remainingSec);
    });

    // ✅ cleanup HARUS memanggil disconnect()
    return () => {
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const headline = useMemo(() => {
    if (phase === "countdown") return "GAME MULAI";
    if (phase === "discussion") return "DISKUSI";
    if (phase === "voting") return "VOTING";
    if (phase === "results") return "HASIL";
    return "LOBBY";
  }, [phase]);

  const danger = remainingSec != null && remainingSec <= 10 && remainingSec > 0;

  const showBigCountdown = phase === "countdown" && timerKind === "prestart" && (remainingSec ?? 0) > 0;

  return (
    <div className="overlayRoot">
      <div className="overlayBatik" />

      {/* Big countdown center (optional, keren buat live) */}
      {showBigCountdown ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            className={`overlayCard countdownPop ${danger ? "pulseDanger" : ""}`}
            style={{
              width: "min(520px, 86vw)",
              padding: 18,
              borderRadius: 24,
              textAlign: "center",
              background: "rgba(0,0,0,.30)",
            }}
          >
            <div className="overlayTitle" style={{ fontSize: 18 }}>
              Mulai dalam…
            </div>
            <div className="countdownBig">{remainingSec}</div>
            <div className="overlayTiny" style={{ marginTop: 6 }}>
              Siapkan role — jangan bocorin 😄
            </div>
            <div className="overlayFrame" />
          </div>
        </div>
      ) : null}

      {/* HUD top-right */}
      <div className="overlayCornerTR">
        <div className={`overlayCard ${danger ? "pulseDanger" : ""}`} style={{ width: 460, padding: 14 }}>
          <div className="overlayRow">
            <div className="overlayTitle" style={{ fontSize: 16 }}>
              {headline}
            </div>
            <div className="overlayBadge">
              <span style={{ color: "var(--o-gold)" }}>ROOM</span> {roomCode}
            </div>
          </div>

          <div style={{ marginTop: 8 }} className="overlayRow">
            <div className="overlayTimer">{timerKind ? (remainingSec ?? "--") : "--"}</div>
            <div style={{ textAlign: "right" }}>
              <div className="overlayTiny">{timerKind ? timerKind : "—"}</div>
              <div className="overlayTiny" style={{ marginTop: 4 }}>
                /play?room={roomCode}
              </div>
            </div>
          </div>

          {prompt && (phase === "countdown" || phase === "discussion") ? (
            <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.35, color: "rgba(234,246,255,.88)" }}>
              <span style={{ fontWeight: 950, color: "var(--o-pink)" }}>Prompt:</span> {prompt}
            </div>
          ) : null}

          <div className="overlayFrame" />
        </div>
      </div>
    </div>
  );
}
