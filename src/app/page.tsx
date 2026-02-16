export default function Home() {
  return (
    <div className="nusantara-bg">
      <div className="batik" />
      <div className="frame">
        <div className="header">
          <div className="brand">
            <div className="logo" />
            <div>
              <div className="h1">Nusantara Live Game</div>
              <div className="sub">Template game interaktif untuk live stream</div>
            </div>
          </div>
          <div className="pill">
            <span>🎥 Host: /host</span>
            <span style={{ opacity: 0.55 }}>•</span>
            <span>📱 Player: /play</span>
          </div>
        </div>

        <div className="card">
          <div className="cardHead">
            <div className="cardTitle">Mulai cepat</div>
            <div className="sub">Buka dua tab: host & play</div>
          </div>
          <div className="cardBody">
            <ol style={{ margin: 0, paddingLeft: 18, color: "var(--muted)" }}>
              <li>Buka <b>/host</b> di laptop (untuk OBS).</li>
              <li>Buka <b>/play</b> di HP (sebagai pemain).</li>
              <li>Share <b>/play</b> ke penonton.</li>
            </ol>
            <div className="footerHint">
              Mau skor dari like/gift/comment TikTok? Nanti tinggal bridge event ke socket <b>tiktokEvent</b>.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
