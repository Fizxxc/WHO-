/* eslint-disable */
const { createServer } = require("http");
const next = require("next");
const { Server } = require("socket.io");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();
const PORT = process.env.PORT || 3000;

// =====================
// Config
// =====================
const PRESTART_COUNTDOWN_SEC = 10;
const DISCUSSION_SECONDS_DEFAULT = 120;
const VOTING_SECONDS_DEFAULT = 45;

const LOCATIONS_NUSANTARA = [
  "Borobudur","Prambanan","Bromo","Danau Toba","Raja Ampat",
  "Ubud","Labuan Bajo","Komodo","Kawah Ijen","Malioboro",
  "Monas","Kota Tua Jakarta","Pantai Kuta","Pink Beach","Lembang",
  "Tana Toraja","Derawan","Bukittinggi","Samosir","Gili Trawangan",
  "Pantai Parangtritis","Braga Bandung","Pantai Losari","Pantai Pandawa",
  "Pulau Weh","Wae Rebo","Gunung Rinjani","Likupang","Morotai"
];

// Random prompts (diskusi)
const PROMPTS = [
  "Sebutkan makanan/minuman yang biasanya kamu cari di tempat ini.",
  "Kalau kamu di lokasi ini, aktivitas pertama yang kamu lakukan apa?",
  "Sebutkan 1 hal yang kamu lihat/temui di lokasi ini.",
  "Biar nggak ketahuan: jelasin suasana di lokasi ini pakai 3 kata.",
  "Kalau kamu ngajak teman ke sini, kamu rekomendasiin apa?",
  "Apa suara yang paling sering kamu dengar di lokasi ini?",
  "Kalau foto di sini, spot terbaik biasanya di mana?",
  "Cuaca di lokasi ini biasanya gimana?",
  "Sebutkan 1 barang yang wajib dibawa kalau ke lokasi ini.",
  "Kalau beli oleh-oleh di sini, biasanya apa?"
];

function now() { return Date.now(); }
function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

// =====================
// Single-room state
// =====================
let room = {
  roomCode: "NUSA",
  phase: "lobby", // lobby | countdown | discussion | voting | results
  roundId: 1,
  minPlayers: 5,
  discussionSeconds: DISCUSSION_SECONDS_DEFAULT,
  votingSeconds: VOTING_SECONDS_DEFAULT,

  players: {
    // playerId: { name, socketId, role, revealed, voteTo }
  },

  location: null,
  spies: [],
  prompt: null, // random prompt untuk ronde

  timer: {
    kind: null, // "prestart" | "discussion" | "voting" | null
    endsAt: null,
    interval: null,
  },

  chat: [],
  votes: {},
};

function countPlayers() { return Object.keys(room.players).length; }

function safePlayersList() {
  return Object.entries(room.players).map(([playerId, p]) => ({
    playerId,
    name: p.name,
    revealed: !!p.revealed,
    voted: !!p.voteTo,
  }));
}

function computeVotes() {
  const tally = {};
  for (const p of Object.values(room.players)) {
    if (p.voteTo && room.players[p.voteTo]) {
      tally[p.voteTo] = (tally[p.voteTo] || 0) + 1;
    }
  }
  room.votes = tally;
  return tally;
}

function timerRemainingSec() {
  if (!room.timer.endsAt) return null;
  return Math.max(0, Math.ceil((room.timer.endsAt - now()) / 1000));
}

function broadcastRoom(io) {
  io.to(room.roomCode).emit("roomState", {
    roomCode: room.roomCode,
    phase: room.phase,
    roundId: room.roundId,
    minPlayers: room.minPlayers,
    playerCount: countPlayers(),
    players: safePlayersList(),
    discussionSeconds: room.discussionSeconds,
    votingSeconds: room.votingSeconds,
    timer: {
      kind: room.timer.kind,
      remainingSec: timerRemainingSec(),
    },
    chat: room.chat.slice(-50),
    votes: room.phase === "results" ? computeVotes() : undefined,
    spyCount: room.spies.length,
    prompt: room.prompt, // ✅
  });
}

function stopTimer() {
  if (room.timer.interval) clearInterval(room.timer.interval);
  room.timer.interval = null;
  room.timer.endsAt = null;
  room.timer.kind = null;
}

function startTimer(io, kind, seconds, onEnd) {
  stopTimer();
  room.timer.kind = kind;
  room.timer.endsAt = now() + seconds * 1000;

  room.timer.interval = setInterval(() => {
    const rem = timerRemainingSec();
    io.to(room.roomCode).emit("timerTick", { kind, remainingSec: rem });
    if (rem <= 0) {
      stopTimer();
      onEnd?.();
      broadcastRoom(io);
    }
  }, 1000);

  io.to(room.roomCode).emit("timerTick", { kind, remainingSec: seconds });
}

function pushChat(io, name, text) {
  const msg = {
    ts: now(),
    name: String(name || "Anon").slice(0, 18),
    text: String(text || "").slice(0, 200),
  };
  if (!msg.text.trim()) return;
  room.chat.push(msg);
  if (room.chat.length > 200) room.chat.shift();
  io.to(room.roomCode).emit("chat", msg);
}

function resetRoundKeepRoom(io) {
  stopTimer();
  room.phase = "lobby";
  room.roundId += 1;
  room.location = null;
  room.spies = [];
  room.prompt = null;
  room.chat = [];
  room.votes = {};
  for (const id of Object.keys(room.players)) {
    room.players[id].role = null;
    room.players[id].revealed = false;
    room.players[id].voteTo = null;
  }
  broadcastRoom(io);
}

function hardReset(io) {
  stopTimer();
  const keepCode = room.roomCode;
  const keepMin = room.minPlayers;
  room = {
    roomCode: keepCode,
    phase: "lobby",
    roundId: room.roundId + 1,
    minPlayers: keepMin,
    discussionSeconds: DISCUSSION_SECONDS_DEFAULT,
    votingSeconds: VOTING_SECONDS_DEFAULT,
    players: {},
    location: null,
    spies: [],
    prompt: null,
    timer: { kind: null, endsAt: null, interval: null },
    chat: [],
    votes: {},
  };
  broadcastRoom(io);
}

function assignRoles(io) {
  const ids = Object.keys(room.players);
  if (ids.length < room.minPlayers) return { ok: false, reason: `Butuh minimal ${room.minPlayers} pemain.` };

  room.location = pickRandom(LOCATIONS_NUSANTARA);
  room.prompt = pickRandom(PROMPTS); // ✅ random prompt untuk ronde

  const spyCount = ids.length > 12 ? 2 : 1;
  room.spies = [];
  const shuffled = [...ids].sort(() => Math.random() - 0.5);
  room.spies = shuffled.slice(0, spyCount);

  for (const id of ids) {
    const p = room.players[id];
    p.revealed = false;
    p.voteTo = null;

    if (room.spies.includes(id)) p.role = { type: "spy", location: null };
    else p.role = { type: "crew", location: room.location };
  }

  return { ok: true };
}

function startGameFlow(io) {
  const r = assignRoles(io);
  if (!r.ok) return r;

  // ✅ COUNTDOWN phase dulu 10..1
  room.phase = "countdown";
  broadcastRoom(io);

  startTimer(io, "prestart", PRESTART_COUNTDOWN_SEC, () => {
    // masuk diskusi
    room.phase = "discussion";
    broadcastRoom(io);

    startTimer(io, "discussion", room.discussionSeconds, () => {
      // auto ke voting
      room.phase = "voting";
      broadcastRoom(io);

      startTimer(io, "voting", room.votingSeconds, () => {
        room.phase = "results";
        computeVotes();
        broadcastRoom(io);
      });
    });
  });

  return { ok: true };
}

// =====================
// Server
// =====================
app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));
  const io = new Server(httpServer, { cors: { origin: "*" } });

  io.on("connection", (socket) => {
    function joinSocketRoom(code) {
      socket.join(code);
    }

    socket.emit("hello", { ok: true });

    socket.on("hostJoin", ({ roomCode }) => {
      const code = String(roomCode || room.roomCode).trim().toUpperCase().slice(0, 8) || room.roomCode;
      room.roomCode = code;
      joinSocketRoom(room.roomCode);
      broadcastRoom(io);
    });

    socket.on("setRoomCode", ({ roomCode }) => {
      const code = String(roomCode || "").trim().toUpperCase().slice(0, 8);
      if (!code) return;
      room.roomCode = code;
      hardReset(io);
    });

    socket.on("playerJoin", ({ roomCode, playerId, name }) => {
      const code = String(roomCode || "").trim().toUpperCase().slice(0, 8);
      if (!code || code !== room.roomCode) {
        socket.emit("joinDenied", { reason: "Kode room salah." });
        return;
      }
      if (!playerId || !name) {
        socket.emit("joinDenied", { reason: "Data join tidak lengkap." });
        return;
      }

      const cleanName = String(name).trim().slice(0, 18);
      if (!cleanName) {
        socket.emit("joinDenied", { reason: "Nama kosong." });
        return;
      }

      if (room.phase !== "lobby") {
        socket.emit("joinDenied", { reason: "Game sedang berjalan. Tunggu ronde berikutnya." });
        return;
      }

      joinSocketRoom(room.roomCode);

      if (!room.players[playerId]) {
        room.players[playerId] = { name: cleanName, socketId: socket.id, role: null, revealed: false, voteTo: null };
      } else {
        room.players[playerId].name = cleanName;
        room.players[playerId].socketId = socket.id;
      }

      socket.emit("joined", { ok: true, roomCode: room.roomCode });
      broadcastRoom(io);
    });

    // host controls
    socket.on("setMinPlayers", ({ minPlayers }) => {
      const mp = Number(minPlayers);
      if (mp === 5 || mp === 10) {
        room.minPlayers = mp;
        broadcastRoom(io);
      }
    });

    socket.on("setDiscussionSeconds", ({ seconds }) => {
      const s = Number(seconds);
      if (Number.isFinite(s) && s >= 30 && s <= 600) {
        room.discussionSeconds = Math.floor(s);
        broadcastRoom(io);
      }
    });

    socket.on("setVotingSeconds", ({ seconds }) => {
      const s = Number(seconds);
      if (Number.isFinite(s) && s >= 15 && s <= 180) {
        room.votingSeconds = Math.floor(s);
        broadcastRoom(io);
      }
    });

    socket.on("startGame", () => {
      const r = startGameFlow(io);
      if (!r.ok) socket.emit("startDenied", { reason: r.reason });
    });

    socket.on("forceToVoting", () => {
      if (room.phase === "discussion") {
        stopTimer();
        room.phase = "voting";
        broadcastRoom(io);
        startTimer(io, "voting", room.votingSeconds, () => {
          room.phase = "results";
          computeVotes();
          broadcastRoom(io);
        });
      }
    });

    socket.on("showResults", () => {
      stopTimer();
      room.phase = "results";
      computeVotes();
      broadcastRoom(io);
    });

    socket.on("backToLobby", () => resetRoundKeepRoom(io));
    socket.on("resetAll", () => hardReset(io));

    // player actions
    socket.on("revealRole", ({ playerId }) => {
      const p = room.players[playerId];
      if (!p) return socket.emit("roleDenied", { reason: "Player tidak terdaftar." });
      if (p.socketId !== socket.id) return socket.emit("roleDenied", { reason: "Tidak valid (socket mismatch)." });
      if (room.phase === "lobby") return socket.emit("roleDenied", { reason: "Game belum dimulai." });

      p.revealed = true;
      socket.emit("role", { roundId: room.roundId, role: p.role });
      broadcastRoom(io);
    });

    socket.on("vote", ({ playerId, toPlayerId }) => {
      const p = room.players[playerId];
      if (!p) return socket.emit("voteDenied", { reason: "Player tidak terdaftar." });
      if (p.socketId !== socket.id) return socket.emit("voteDenied", { reason: "Tidak valid (socket mismatch)." });
      if (room.phase !== "voting") return socket.emit("voteDenied", { reason: "Belum masuk fase voting." });
      if (!room.players[toPlayerId]) return socket.emit("voteDenied", { reason: "Target vote tidak ada." });

      p.voteTo = toPlayerId;
      computeVotes();
      broadcastRoom(io);
    });

    socket.on("chat", ({ playerId, name, text }) => {
      const p = room.players[playerId];
      const displayName = p?.name || name || "Anon";
      pushChat(io, displayName, text);
    });
  });

  httpServer.listen(PORT, () => {
    console.log(`> Server ready on http://localhost:${PORT}`);
    console.log(`> Room Code default: ${room.roomCode}`);
  });
});
