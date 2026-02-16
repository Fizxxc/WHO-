"use client";

import "../overlay.css";
import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import QRCode from "qrcode";

function getRoomFromUrl(defaultCode: string) {
  if (typeof window === "undefined") return defaultCode;
  const params = new URLSearchParams(window.location.search);
  const r = params.get("room");
  return (r ? r : defaultCode).toUpperCase().slice(0, 8);
}

export default function OverlayQr() {
  const [roomCode, setRoomCode] = useState("NUSA");
  const [qr, setQr] = useState("");

  useEffect(() => {
    setRoomCode(getRoomFromUrl("NUSA"));
  }, []);

  const playUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/play?room=${encodeURIComponent(roomCode)}`;
  }, [roomCode]);

  useEffect(() => {
    const s = io();
    const code = getRoomFromUrl(roomCode);
    s.emit("hostJoin", { roomCode: code });

    s.on("roomState", (st: any) => {
      setRoomCode(st.roomCode);
    });

    return () => {
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playUrl) return;
    QRCode.toDataURL(playUrl, { margin: 1, width: 280 })
      .then(setQr)
      .catch(() => setQr(""));
  }, [playUrl]);

  return (
    <div className="overlayRoot">
      <div className="overlayBatik" />

      <div className="overlayCornerBL">
        <div className="overlayCard" style={{ padding: 12, display: "flex", gap: 12, alignItems: "center" }}>
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qr}
              alt="QR"
              style={{
                width: 150,
                height: 150,
                borderRadius: 16,
                background: "white",
                padding: 10,
                boxShadow: "0 18px 60px rgba(0,0,0,.35)",
              }}
            />
          ) : (
            <div style={{ width: 150, height: 150, borderRadius: 16, background: "rgba(255,255,255,.08)" }} />
          )}

          <div style={{ width: 240 }}>
            <div className="overlayTitle" style={{ fontSize: 18 }}>
              Scan untuk Join
            </div>
            <div className="overlayTiny" style={{ marginTop: 4 }}>
              Buka: /play
            </div>
            <div style={{ marginTop: 10, fontSize: 24, fontWeight: 1000 }}>
              ROOM: <span style={{ color: "var(--o-gold)" }}>{roomCode}</span>
            </div>
            <div className="overlayTiny" style={{ marginTop: 6 }}>
              /play?room={roomCode}
            </div>
          </div>

          <div className="overlayFrame" />
        </div>
      </div>
    </div>
  );
}
