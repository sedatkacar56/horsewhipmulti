const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { WebSocketServer, WebSocket } = require("ws");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 10000);
const rooms = new Map();
const horseNames = ["Blaze", "Comet", "Golden Arrow", "Wild Comet", "Fire Runner", "Frosthoof", "Storm Chaser", "Crimson Flash", "Windracer", "Electric Spirit", "Brave Fury", "Dusky Ray", "Silver Streak", "Ember Blitz", "Gale Stride", "Moonlight Dash", "Fierce Rocket", "Golden Mist", "Wildwood Lion", "Blazing Wind"];
const colors = ["#ffca58", "#64c7ec", "#f47b66", "#a5dc74", "#d69aff", "#ff8dc5", "#83a6ff", "#f4e87b"];
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".mp3": "audio/mpeg", ".json": "application/json", ".svg": "image/svg+xml" };

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname); } catch { res.writeHead(400).end("Bad request"); return; }
  if (pathname === "/") pathname = "/index.html";
  const file = path.resolve(ROOT, `.${pathname}`);
  if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT, "index.html")) { res.writeHead(403).end("Forbidden"); return; }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404).end("Not found"); return; }
    res.writeHead(200, { "Content-Type": mime[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  });
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
server.on("upgrade", (req, socket, head) => {
  if (req.url !== "/") { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

function send(ws, data) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); }
function fail(ws, message) { send(ws, { type: "error", message }); }
function cleanName(value) { return String(value || "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 18); }
function code() { const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let out; do { out = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join(""); } while (rooms.has(out)); return out; }
function stateFor(room, selfId) {
  return { type: "state", code: room.code, status: room.status, hostId: room.hostId, selfId, canStart: room.status === "lobby" && room.hostId === selfId && room.players.filter(p => p.connected).length >= 2,
    raceSeconds: room.status === "race" ? (Date.now() - room.startedAt) / 1000 : room.raceSeconds || 0,
    winner: room.winner || null,
    players: room.players.map(p => ({ id: p.id, name: p.name, horse: p.horse, color: p.color, connected: p.connected, progress: p.progress, whips: p.whips, spurs: p.spurs, blocks: p.blocks, isHost: p.id === room.hostId })) };
}
function broadcast(room) { for (const p of room.players) if (p.ws) send(p.ws, stateFor(room, p.id)); }
function addPlayer(ws, nameValue, horseValue, room) {
  const name = cleanName(nameValue), horse = horseNames.includes(horseValue) ? horseValue : "";
  if (!name) return fail(ws, "Enter a name before joining.");
  if (!horse) return fail(ws, "Choose a horse before joining.");
  if (room.status !== "lobby") return fail(ws, "This race has already started.");
  if (room.players.length >= Math.min(horseNames.length, 8)) return fail(ws, "This room is full (8 players maximum).");
  if (room.players.some(p => p.horse === horse)) return fail(ws, "That horse is taken. Pick a different one.");
  const player = { id: randomUUID(), ws, name, horse, color: colors[room.players.length % colors.length], connected: true, progress: 0, speed: 0, whips: 10, spurs: 3, blocks: 3, cooldowns: { whip: 0, spur: 0, block: 0 }, effects: { whip: 0, spur: 0 }, blockedUntil: 0 };
  room.players.push(player); ws.playerId = player.id; ws.roomCode = room.code;
  if (room.hostId === "pending") room.hostId = player.id;
  send(ws, { type: "joined", playerId: player.id, code: room.code }); broadcast(room);
}
function roomFor(ws) { return ws.roomCode ? rooms.get(ws.roomCode) : null; }
function getPlayer(room, id) { return room && room.players.find(p => p.id === id); }

wss.on("connection", (ws) => {
  ws.on("message", (raw) => {
    let msg; try { msg = JSON.parse(raw.toString()); } catch { fail(ws, "Invalid message."); return; }
    if (!msg || typeof msg.type !== "string") return fail(ws, "Invalid message.");
    if (msg.type === "create") {
      if (ws.roomCode) return fail(ws, "You are already in a room.");
      if (!cleanName(msg.name) || !horseNames.includes(msg.horse)) return fail(ws, "Enter your name and choose a horse first.");
      const room = { code: code(), players: [], hostId: null, status: "lobby", winner: null, startedAt: null, raceSeconds: 0, interval: null };
      rooms.set(room.code, room); room.hostId = "pending"; addPlayer(ws, msg.name, msg.horse, room);
      return;
    }
    if (msg.type === "join") {
      if (ws.roomCode) return fail(ws, "You are already in a room.");
      const room = rooms.get(String(msg.code || "").toUpperCase());
      if (!room) return fail(ws, "Room not found. Check the code and try again.");
      return addPlayer(ws, msg.name, msg.horse, room);
    }
    const room = roomFor(ws), player = room && getPlayer(room, ws.playerId);
    if (!room || !player) return fail(ws, "Join a room first.");
    if (msg.type === "start") {
      if (player.id !== room.hostId) return fail(ws, "Only the host can start the race.");
      if (room.status !== "lobby" || room.players.filter(p => p.connected).length < 2) return fail(ws, "At least two players must be ready.");
      room.status = "race"; room.startedAt = Date.now(); room.winner = null;
      room.players.forEach(p => { p.progress = 0; p.speed = 0.034 + Math.random() * 0.007; p.whips = 10; p.spurs = 3; p.blocks = 3; p.cooldowns = { whip: 0, spur: 0, block: 0 }; p.effects = { whip: 0, spur: 0 }; p.blockedUntil = 0; });
      broadcast(room); return;
    }
    if (msg.type === "action") { useAction(room, player, msg.action); return; }
    fail(ws, "Unknown action.");
  });
  ws.on("close", () => {
    const room = roomFor(ws); if (!room) return;
    const player = getPlayer(room, ws.playerId); if (!player) return;
    player.connected = false; player.ws = null;
    if (room.hostId === player.id) room.hostId = room.players.find(p => p.connected)?.id || null;
    if (!room.players.some(p => p.connected)) { clearInterval(room.interval); rooms.delete(room.code); return; }
    broadcast(room);
  });
});

function useAction(room, player, action) {
  if (room.status !== "race") return fail(player.ws, "The race is not running.");
  const now = Date.now();
  if (!["whip", "spur", "block"].includes(action)) return fail(player.ws, "Unknown race action.");
  if (player.cooldowns[action] > now) return fail(player.ws, `${action[0].toUpperCase()}${action.slice(1)} is cooling down.`);
  if (action === "whip") {
    if (!player.whips) return fail(player.ws, "No whips left.");
    player.whips--; player.cooldowns.whip = now + 950; player.effects.whip = now + 1200;
    broadcastAction(room, player, "whip", `${player.name} used a whip!`);
  } else if (action === "spur") {
    if (!player.spurs) return fail(player.ws, "No spurs left.");
    player.spurs--; player.cooldowns.spur = now + 4200; player.effects.spur = now + 800;
    broadcastAction(room, player, "spur", `${player.name} used a spur!`);
  } else {
    if (!player.blocks) return fail(player.ws, "No blocks left.");
    const target = room.players.filter(p => p.id !== player.id && p.connected && p.progress > player.progress && p.progress - player.progress < 0.20).sort((a, b) => a.progress - b.progress)[0];
    if (!target) return fail(player.ws, "No horse close ahead to block.");
    player.blocks--; player.cooldowns.block = now + 5000; target.blockedUntil = Math.max(target.blockedUntil, now + 1500);
    broadcastAction(room, player, `block:${target.id}`, `${player.name} blocked ${target.name}!`);
  }
  broadcast(room);
}
function broadcastAction(room, player, action, text) { for (const p of room.players) if (p.ws) send(p.ws, { type: "action", playerId: player.id, action, text }); }

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.status !== "race") continue;
    for (const p of room.players) {
      if (p.progress >= 1) continue;
      let multiplier = 1;
      if (now < p.effects.whip) multiplier += 0.45;
      if (now < p.effects.spur) multiplier += 0.9;
      if (now < p.blockedUntil) multiplier *= 0.48;
      const fatigue = p.progress > 0.72 ? 0.92 : 1;
      p.progress = Math.min(1, p.progress + p.speed * multiplier * fatigue * 0.1);
    }
    const winner = room.players.find(p => p.progress >= 1);
    if (winner) { room.status = "finished"; room.winner = { id: winner.id, name: winner.name, horse: winner.horse }; room.raceSeconds = (now - room.startedAt) / 1000; }
    broadcast(room);
  }
}, 100);

server.listen(PORT, "0.0.0.0", () => console.log(`Horse Race multiplayer listening on ${PORT}`));
