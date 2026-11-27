const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { WebSocketServer, WebSocket } = require("ws");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 10000);
const rooms = new Map();
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".mp3": "audio/mpeg", ".json": "application/json", ".svg": "image/svg+xml" };

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname); }
  catch { res.writeHead(400).end("Bad request"); return; }
  if (pathname === "/") pathname = "/index.html";
  const file = path.resolve(ROOT, `.${pathname}`);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end("Forbidden"); return; }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) { res.writeHead(404).end("Not found"); return; }
    res.writeHead(200, { "Content-Type": mime[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 65536 });
server.on("upgrade", (req, socket, head) => {
  if (req.url !== "/") { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});
function send(ws, data) { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); }
function error(ws, message) { send(ws, { type: "error", message }); }
function safeText(value, limit) { return String(value || "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, limit); }
function makeCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let value; do { value = Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join(""); } while (rooms.has(value));
  return value;
}
const DEFAULT_SETTINGS = { runnerCount: 12, furlongs: 13, whips: 10, spurs: 3, blocks: 5, aiActions: true };
function clampInt(value, fallback, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.round(number))) : fallback;
}
function sanitizeSettings(input = {}, base = DEFAULT_SETTINGS) {
  return {
    runnerCount: clampInt(input.runnerCount, base.runnerCount, 2, 12),
    furlongs: clampInt(input.furlongs, base.furlongs, 5, 24),
    whips: clampInt(input.whips, base.whips, 0, 30),
    spurs: clampInt(input.spurs, base.spurs, 0, 15),
    blocks: clampInt(input.blocks, base.blocks, 0, 20),
    aiActions: typeof input.aiActions === "boolean" ? input.aiActions : base.aiActions
  };
}
function roomState(room, selfId) {
  const connectedPlayers = room.players.filter((player) => player.connected).length;
  return { type: "state", code: room.code, status: room.status, hostId: room.hostId, selfId,
    isHost: selfId === room.hostId, settings: room.settings,
    canStart: room.status === "lobby" && selfId === room.hostId && connectedPlayers >= 2 && room.settings.runnerCount >= connectedPlayers,
    players: room.players.map(({ id, name, horse, slot, connected }) => ({ id, name, horse, slot, connected })) };
}
function broadcast(room) { for (const player of room.players) send(player.ws, roomState(room, player.id)); }
function getRoom(ws) { return ws.roomCode ? rooms.get(ws.roomCode) : null; }
function getPlayer(room, id) { return room?.players.find((player) => player.id === id) || null; }

function addPlayer(ws, room, nameInput, horseInput) {
  const name = safeText(nameInput, 18), horse = safeText(horseInput, 45);
  if (!name) return error(ws, "Enter your name.");
  if (!horse) return error(ws, "Choose one of the original horses.");
  if (room.status !== "lobby") return error(ws, "This race has already started.");
  if (room.players.length >= 3) return error(ws, "This game supports three human players, matching its three player controls.");
  if (room.players.some((player) => player.horse.toLowerCase() === horse.toLowerCase())) return error(ws, "That horse is already taken. Choose another original horse.");
  const occupied = new Set(room.players.map((player) => player.slot));
  const slot = ["p1", "p2", "p3"].find((value) => !occupied.has(value));
  const player = { id: randomUUID(), ws, name, horse, slot, connected: true };
  room.players.push(player); ws.roomCode = room.code; ws.playerId = player.id;
  if (!room.hostId) room.hostId = player.id;
  send(ws, { type: "joined", playerId: player.id, code: room.code, slot });
  broadcast(room);
}

wss.on("connection", (ws) => {
  ws.on("message", (raw) => {
    let msg; try { msg = JSON.parse(raw.toString()); } catch { error(ws, "Invalid message."); return; }
    if (!msg || typeof msg.type !== "string") return error(ws, "Invalid message.");
    if (msg.type === "create") {
      if (ws.roomCode) return error(ws, "You already joined a room.");
      const room = { code: makeCode(), players: [], hostId: null, status: "lobby", snapshot: null, settings: sanitizeSettings(msg.settings) };
      rooms.set(room.code, room);
      addPlayer(ws, room, msg.name, msg.horse);
      if (room.players.length === 0) rooms.delete(room.code);
      return;
    }
    if (msg.type === "join") {
      if (ws.roomCode) return error(ws, "You already joined a room.");
      const room = rooms.get(String(msg.code || "").toUpperCase());
      if (!room) return error(ws, "Room not found. Check the code.");
      return addPlayer(ws, room, msg.name, msg.horse);
    }
    const room = getRoom(ws), player = room && getPlayer(room, ws.playerId);
    if (!room || !player) return error(ws, "Join a room first.");
    if (msg.type === "settings") {
      if (player.id !== room.hostId || room.status !== "lobby") return error(ws, "Only the host can change race setup before the race.");
      room.settings = sanitizeSettings(msg.settings, room.settings);
      broadcast(room); return;
    }
    if (msg.type === "start") {
      if (player.id !== room.hostId) return error(ws, "Only the host can start the race.");
      const connectedPlayers = room.players.filter((entry) => entry.connected).length;
      if (room.status !== "lobby" || connectedPlayers < 2) return error(ws, "At least two players must be ready.");
      room.settings = sanitizeSettings(msg.settings, room.settings);
      if (room.settings.runnerCount < connectedPlayers) return error(ws, "Set the horse count to at least the number of players.");
      room.status = "race"; room.snapshot = null;
      for (const entry of room.players) send(entry.ws, { type: "started", settings: room.settings });
      broadcast(room); return;
    }
    if (msg.type === "rematch") {
      if (player.id !== room.hostId || room.status !== "finished") return error(ws, "Only the host can return the room to setup after the race.");
      room.status = "lobby"; room.snapshot = null;
      for (const entry of room.players) send(entry.ws, { type: "raceAgain", settings: room.settings });
      broadcast(room); return;
    }
    if (msg.type === "action") {
      if (room.status !== "race") return error(ws, "The race has not started.");
      if (!["whip", "spur", "block"].includes(msg.action)) return error(ws, "Unknown action.");
      const host = getPlayer(room, room.hostId);
      if (!host?.ws) return error(ws, "The host connection was lost.");
      send(host.ws, { type: "remoteAction", playerId: player.id, slot: player.slot, action: msg.action }); return;
    }
    if (msg.type === "snapshot") {
      if (player.id !== room.hostId || room.status !== "race") return;
      if (!msg.snapshot || !Array.isArray(msg.snapshot.horses)) return;
      room.snapshot = msg.snapshot;
      for (const other of room.players) if (other.id !== room.hostId) send(other.ws, { type: "raceSnapshot", snapshot: room.snapshot });
      if (msg.snapshot.raceFinished) { room.status = "finished"; broadcast(room); }
      return;
    }
    error(ws, "Unknown message type.");
  });
  ws.on("close", () => {
    const room = getRoom(ws); if (!room) return;
    const player = getPlayer(room, ws.playerId); if (!player) return;
    player.connected = false; player.ws = null;
    if (player.id === room.hostId) {
      for (const other of room.players) send(other.ws, { type: "roomClosed", message: "The host left. Create a new room to race." });
      for (const other of room.players) other.ws?.close();
      rooms.delete(room.code); return;
    }
    if (room.status === "lobby") room.players = room.players.filter((entry) => entry.id !== player.id);
    broadcast(room);
    if (!room.players.some((entry) => entry.connected)) rooms.delete(room.code);
  });
});

server.listen(PORT, "0.0.0.0", () => console.log(`Horse Race multiplayer server listening on ${PORT}`));
