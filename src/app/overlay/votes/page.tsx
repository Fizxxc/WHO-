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

export default function OverlayVotes() {
  const [phase, setPhase] = useState("lobby");
  const [roomCode, setRoomCode] = useState("NUSA");
  const [votes, setVotes] = useState<Record<string, number> | null>(null);
  const [players, setPlayers] = useState<{ playerId: string; name: string }[]>([]);

  useEffect(() => {
    setRoomCode(getRoomFromUrl("NUSA"));
  }, []);

  useEffect(() => {
    const s = io();
    const code = getRoomFromUrl(roomCode);
    s.emit("hostJoin", { roomCode: code });

    s.on("roomState", (st: any) => {
      setRoomCode(st.roomCode);
      setPhase(st.phase);
      setVotes(st.votes ?? null);
      setPlayers((st.players || []).map((p: any) => ({ playerId: p.playerId, name: p.name })));
    });

    return () => {
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const top = useMemo(() => {
    if (!votes) return [];
    const map = new Map(players.map((p) => [p.playerId, p.name]));
    return Object.entries(votes)
      .map(([id, c]) => ({ name: map.get(id) || id, count: c }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [votes, players]);

  // Transparent empty when not results
  if (phase !== "results") return <div className="overlayRoot" />;

  return (
    <div className="overlayRoot">
      <div className="overlayBatik" />

      <div className="overlayCornerTL">
        <div className="overlayCard" style={{ width: 380, padding: 14 }}>
          <div className="overlayRow">
            <div className="overlayTitle" style={{ fontSize: 16 }}>🗳️ Top Votes</div>
            <div className="overlayBadge"><span style={{ color: "var(--o-gold)" }}>ROOM</span> {roomCode}</div>
          </div>

          {top.length === 0 ? (
            <div className="overlayTiny" style={{ marginTop: 10 }}>Belum ada vote.</div>
          ) : (
            <div style={{ marginTop: 10 }}>
              {top.map((x, i) => (
                <div className="overlayListItem" key={i}>
                  <div className="overlayName">{i + 1}. {x.name}</div>
                  <div className="overlayCount">{x.count}</div>
                </div>
              ))}
            </div>
          )}

          <div className="overlayFrame" />
        </div>
      </div>
    </div>
  );
}
