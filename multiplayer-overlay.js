import { SPRITE_DEFAULTS } from "./js/config/sprite_config.js";

const mp$ = (id) => document.getElementById(id);
const mpKeyMap = {
  p1: { whip: "w", spur: "q", block: "a" },
  p2: { whip: "i", spur: "o", block: "l" },
  p3: { whip: "b", spur: "v", block: "c" }
};
let mpSocket = null, mpPlayerId = null, mpRoomCode = null, mpRoomState = null, mpLocalStarted = false, mpFinishedShown = false;

// The original game uses tightly packed desktop lanes. On phones, spread every
// runner through the available track and shrink the sprite to match the lane.
function mpFitMobileTrack() {
  const horses = window.horses;
  const params = window.gameState?.params;
  if (horses?.length && params && matchMedia("(max-width: 900px)").matches) {
    const top = 30, bottom = 420;
    const gap = horses.length > 1 ? (bottom - top) / (horses.length - 1) : 28;
    params.laneOffset = top;
    params.laneGap = gap;
    horses.forEach((horse, index) => { horse.y = top + index * gap; });
    SPRITE_DEFAULTS.scale = Math.min(0.55, Math.max(0.08, gap / 133 * 0.82));
  }
  mpInstallRaceHorseArt();
}

const mpRaceHorseArt = Array.from({ length: 12 }, (_, index) => {
  const image = new Image();
  image.src = `assets/reference-race/horses/Horse${index + 1}.gif`;
  image.onload = mpInstallRaceHorseArt;
  return image;
});
function mpInstallRaceHorseArt() {
  const horses = window.horses || [];
  const laneGap = window.gameState?.params?.laneGap || 10;
  const mobile = matchMedia("(max-width: 900px)").matches;
  const scale = mobile ? Math.min(0.28, Math.max(0.08, laneGap * 1.25 / 250)) : 0.28;
  horses.forEach((horse, index) => {
    const image = mpRaceHorseArt[index % mpRaceHorseArt.length];
    if (!image.complete || !image.naturalWidth) return;
    horse.sprite = { img: image, frames: 1, runFrames: 1, scale, nativeGif: true };
  });
}
window.addEventListener("resize", mpFitMobileTrack, { passive: true });
window.addEventListener("orientationchange", () => setTimeout(mpFitMobileTrack, 150), { passive: true });
const mpMobileLayoutTimer = setInterval(() => {
  if (!window.horses?.length || !window.gameState?.params) return;
  mpFitMobileTrack();
  mpInstallRaceHorseArt();
  clearInterval(mpMobileLayoutTimer);
}, 100);

function mpPopulateHorses() {
  const select = mp$("mpHorse");
  if (!select) return;
  const horses = window.HORSE_DATA || [];
  if (!horses.length) { setTimeout(mpPopulateHorses, 100); return; }
  select.replaceChildren();
  horses.forEach((horse) => {
    const option = document.createElement("option");
    option.value = horse.name;
    option.textContent = horse.name;
    select.append(option);
  });
}
mpPopulateHorses();

function mpConnect() {
  if (mpSocket && mpSocket.readyState <= WebSocket.OPEN) return;
  mpSocket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`);
  mpSocket.onopen = () => { mp$("mpError").textContent = ""; };
  mpSocket.onmessage = (event) => {
    let message; try { message = JSON.parse(event.data); } catch { return; }
    mpHandle(message);
  };
  mpSocket.onerror = () => { if (!mpRoomCode) mp$("mpError").textContent = "Could not connect to the game server."; };
  mpSocket.onclose = () => {
    if (mpRoomCode) { mp$("mpStatus").textContent = "Connection lost"; mp$("mpActionHint").textContent = "Refresh to reconnect"; }
  };
}
function mpSend(type, extra = {}) {
  if (!mpSocket || mpSocket.readyState !== WebSocket.OPEN) { mp$("mpError").textContent = "Connecting… try again in a moment."; return; }
  mpSocket.send(JSON.stringify({ type, ...extra }));
}
function mpHandle(message) {
  if (message.type === "error") { mp$("mpError").textContent = message.message; mp$("mpActionHint").textContent = message.message; return; }
  if (message.type === "joined") {
    mpPlayerId = message.playerId; mpRoomCode = message.code;
    document.body.classList.add("mp-active");
    document.body.dataset.mpSlot = message.slot;
    mp$("mpRoomCode").textContent = mpRoomCode;
    mp$("mpLobby").classList.add("hidden"); mp$("mpRoomBar").classList.remove("hidden");
    const invite = new URL(location.href); invite.searchParams.set("room", mpRoomCode); history.replaceState({}, "", invite);
    return;
  }
  if (message.type === "state") { mpRoomState = message; mpRenderRoom(message); }
  if (message.type === "started") { mpRoomState = { ...mpRoomState, status: "race" }; mpRenderRoom(mpRoomState); mpStartOriginalRace(); }
  if (message.type === "remoteAction" && mpRoomState?.isHost) mpDispatchAction(message.slot, message.action);
  if (message.type === "raceSnapshot") mpApplySnapshot(message.snapshot);
  if (message.type === "roomClosed") { mp$("mpStatus").textContent = message.message || "Room closed"; mp$("mpActionHint").textContent = "Host disconnected"; }
}
function mpRenderRoom(state) {
  const players = state.players || [];
  mp$("mpStatus").textContent = state.status === "lobby" ? "Waiting in lobby" : state.status === "race" ? "Race in progress" : "Race finished";
  mp$("mpRoster").innerHTML = players.map((p) => `<span class="mp-player-pill">${mpEscape(p.name)} · ${mpEscape(p.horse)}${p.id === state.hostId ? " ★" : ""}</span>`).join("");
  mp$("mpStart").classList.toggle("hidden", !state.isHost || state.status !== "lobby");
  mp$("mpStart").disabled = !state.canStart;
  mp$("mpActions").classList.toggle("hidden", state.status !== "race");
  const me = players.find((p) => p.id === mpPlayerId);
  if (me) mp$("mpMyHorse").textContent = `${me.horse} · ${me.name}`;
  if (state.status === "lobby") mp$("mpStatus").textContent = state.isHost ? (state.canStart ? "Ready · you are host" : "Invite at least one more player") : "Waiting for host to start";
}
function mpEscape(value) { return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char]); }
function mpJoin(create) {
  mp$("mpError").textContent = "";
  const name = mp$("mpName").value.trim(), horse = mp$("mpHorse").value;
  if (!name) { mp$("mpError").textContent = "Enter your name."; mp$("mpName").focus(); return; }
  mpConnect();
  const join = () => create ? mpSend("create", { name, horse }) : mpSend("join", { name, horse, code: mp$("mpCode").value.trim().toUpperCase() });
  if (mpSocket.readyState === WebSocket.OPEN) join(); else mpSocket.addEventListener("open", join, { once: true });
}
mp$("mpCreate").addEventListener("click", () => mpJoin(true));
mp$("mpJoin").addEventListener("click", () => mpJoin(false));
mp$("mpCode").addEventListener("input", (event) => { event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
const queryRoom = new URLSearchParams(location.search).get("room"); if (queryRoom) mp$("mpCode").value = queryRoom.toUpperCase();
mp$("mpStart").addEventListener("click", () => mpSend("start"));
mp$("mpCopy").addEventListener("click", async () => {
  const url = `${location.origin}/?room=${mpRoomCode}`;
  try { await navigator.clipboard.writeText(url); mp$("mpCopy").textContent = "Copied"; }
  catch { prompt("Copy this invite link", url); }
  setTimeout(() => { mp$("mpCopy").textContent = "Copy invite"; }, 1500);
});
document.querySelectorAll("#mpActions [data-action]").forEach((button) => {
  button.addEventListener("pointerdown", (event) => { event.preventDefault(); mpSend("action", { action: button.dataset.action }); });
  button.addEventListener("contextmenu", (event) => event.preventDefault());
});
document.addEventListener("keydown", (event) => {
  if (!mpRoomCode || !event.isTrusted || mpRoomState?.status !== "race") return;
  const map = mpKeyMap[document.body.dataset.mpSlot]; if (!map) return;
  const key = event.key.toLowerCase(), action = Object.keys(map).find((candidate) => map[candidate] === key);
  if (!action) return;
  event.preventDefault(); event.stopPropagation();
  mpSend("action", { action });
});

async function mpStartOriginalRace() {
  if (mpLocalStarted) return;
  mpLocalStarted = true;
  const ready = await mpWaitFor(() => window.horses?.length && window.playerSystem && document.getElementById("startBtn") && document.getElementById("horseSelection") && document.getElementById("p1HorseSelect"), 20000);
  if (!ready) { mpLocalStarted = false; mp$("mpActionHint").textContent = "Game did not finish loading. Refresh and rejoin."; return; }

  // Preserve the original two-step start flow: open horse selection, then
  // choose the room's horses and press the selection panel's Start button.
  const originalStart = document.getElementById("startBtn");
  originalStart.disabled = false;
  originalStart.click();
  const selectionReady = await mpWaitFor(() => {
    const panel = document.getElementById("horseSelection");
    const select = document.getElementById("p1HorseSelect");
    return panel?.style.display === "block" && select?.options.length > window.horses.length;
  }, 10000);
  if (!selectionReady) { mpLocalStarted = false; mp$("mpActionHint").textContent = "Horse selection did not open. Refresh and rejoin."; return; }

  const players = mpRoomState?.players || [];
  ["p1", "p2", "p3"].forEach((slot) => {
    const player = players.find((entry) => entry.slot === slot);
    const select = document.getElementById(`${slot}HorseSelect`);
    if (!select) return;
    const horseIndex = player ? window.horses.findIndex((horse) => horse.name === player.horse) : -1;
    select.value = horseIndex >= 0 ? String(horseIndex) : "";
  });
  const selectionStart = document.getElementById("confirmSelection");
  if (!selectionStart) { mpLocalStarted = false; mp$("mpActionHint").textContent = "Horse selection Start button was not found."; return; }
  selectionStart.click();
  if (!mpRoomState?.isHost) setTimeout(() => document.getElementById("pauseBtn")?.click(), 350);
  mp$("mpActionHint").textContent = mpRoomState?.isHost ? "You are hosting the race" : "Live race · touch an action";
}
function mpWaitFor(predicate, timeout) {
  return new Promise((resolve) => {
    const started = Date.now();
    const poll = () => { if (predicate()) resolve(true); else if (Date.now() - started > timeout) resolve(false); else setTimeout(poll, 100); };
    poll();
  });
}
function mpDispatchAction(slot, action) {
  const key = mpKeyMap[slot]?.[action]; if (!key) return;
  window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  const labels = { whip: "Whip used", spur: "Spur used", block: "Block used" };
  mp$("mpActionHint").textContent = labels[action] || "Action used";
  setTimeout(mpUpdateActionCounts, 50);
}
function mpUpdateActionCounts() {
  const slot = document.body.dataset.mpSlot, player = window.playerSystem?.[slot];
  if (!player) return;
  mp$("mpWhips").textContent = `${player.whipsLeft ?? 10} whips`;
  mp$("mpSpurs").textContent = `${player.spursLeft ?? 3} spurs`;
  mp$("mpBlocks").textContent = `${player.pressuresLeft ?? 5} blocks`;
}
function mpApplySnapshot(snapshot) {
  if (!snapshot || mpRoomState?.isHost) return;
  const localHorses = window.horses || [], byName = new Map(localHorses.map((horse) => [horse.name, horse]));
  for (const update of snapshot.horses || []) {
    const horse = byName.get(update.name);
    if (horse) {
      const { x, ...state } = update;
      Object.assign(horse, state);
      if (Number.isFinite(x)) horse.mpTargetX = x;
    }
  }
  mpFitMobileTrack();
  if (window.finishOrder && Array.isArray(snapshot.finishOrder)) {
    window.finishOrder.splice(0, window.finishOrder.length, ...snapshot.finishOrder.map((name) => byName.get(name)).filter(Boolean));
  }
  window.raceActive = snapshot.raceActive;
  window.raceFinished = snapshot.raceFinished;
  for (const [slot, values] of Object.entries(snapshot.players || {})) Object.assign(window.playerSystem?.[slot] || {}, values);
  mpUpdateActionCounts();
  if (snapshot.raceFinished && !mpFinishedShown) { mpFinishedShown = true; window.showResults?.(); window.updateRaceResults?.(); }
}
function mpTakeSnapshot() {
  if (!mpRoomCode || !mpRoomState?.isHost || mpRoomState.status !== "race" || !Array.isArray(window.horses)) return;
  const horses = window.horses.map((horse) => {
    const fields = ["name", "x", "y", "speed", "step", "animTime", "finished", "finishTime", "whipBoost", "whipTime", "whipFlash", "spurBoost", "spurTime", "spurFlash", "pressureBoost", "pressureTime", "pressureFlash", "animState", "animTimer", "stopped", "animFreeze"];
    return Object.fromEntries(fields.filter((key) => horse[key] !== undefined).map((key) => [key, horse[key]]));
  });
  const players = {};
  for (const slot of ["p1", "p2", "p3"]) {
    const player = window.playerSystem?.[slot]; if (!player) continue;
    players[slot] = { whipsLeft: player.whipsLeft, spursLeft: player.spursLeft, pressuresLeft: player.pressuresLeft, cooldown: player.cooldown, spurCooldown: player.spurCooldown, pressureCooldown: player.pressureCooldown };
  }
  mpSend("snapshot", { snapshot: { horses, players, finishOrder: (window.finishOrder || []).map((horse) => horse.name), raceActive: !!window.raceActive, raceFinished: !!window.raceFinished, cameraX: window.gameState?.cameraX || 0 } });
}
setInterval(() => { if (mpRoomState?.isHost) mpTakeSnapshot(); mpUpdateActionCounts(); }, 100);
function mpSmoothRemoteRace() {
  if (mpRoomState?.status === "race" && !mpRoomState.isHost) {
    for (const horse of window.horses || []) {
      if (Number.isFinite(horse.mpTargetX)) horse.x += (horse.mpTargetX - horse.x) * 0.22;
    }
  }
  requestAnimationFrame(mpSmoothRemoteRace);
}
requestAnimationFrame(mpSmoothRemoteRace);
