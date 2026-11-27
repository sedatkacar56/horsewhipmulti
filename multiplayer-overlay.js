import { getRaceSurfaceBounds } from "./js/core/race-surface.js";

const mp$ = (id) => document.getElementById(id);
const mpKeyMap = {
  p1: { whip: "w", spur: "q", block: "a" },
  p2: { whip: "i", spur: "o", block: "l" },
  p3: { whip: "b", spur: "v", block: "c" }
};
let mpSocket = null, mpPlayerId = null, mpRoomCode = null, mpRoomState = null, mpLocalStarted = false, mpFinishedShown = false;
const mpHorseSizeKey = "horsewhip.raceView.horseSize";
const mpHorseGapKey = "horsewhip.raceView.horseGap";
function mpReadPreference(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : Number(value);
  } catch { return fallback; }
}
let mpHorseSizePct = Math.max(50, Math.min(180, mpReadPreference(mpHorseSizeKey, 100)));
let mpHorseGapPx = mpReadPreference(mpHorseGapKey, null);
const mpRaceHorseArt = Array.from({ length: 12 }, (_, index) => {
  const image = new Image();
  image.src = `assets/reference-race/horses/Horse${index + 1}.gif`;
  image.onload = mpInstallRaceHorseArt;
  return image;
});

function mpFitMobileTrack() {
  const horses = window.horses;
  const params = window.gameState?.params;
  if (!horses?.length || !params) return;
  const surface = getRaceSurfaceBounds(params.VIEW_H);
  const maxGap = Math.max(6, Math.floor((surface.bottom - surface.top) / horses.length));
  const minGap = Math.min(6, maxGap);
  const defaultGap = Math.max(minGap, Math.floor(maxGap * 0.88));
  if (!Number.isFinite(mpHorseGapPx)) mpHorseGapPx = defaultGap;
  mpHorseGapPx = Math.max(minGap, Math.min(maxGap, mpHorseGapPx));

  const sizeInput = mp$("mpHorseSize"), gapInput = mp$("mpHorseGap");
  if (sizeInput) sizeInput.value = String(mpHorseSizePct);
  if (gapInput) {
    gapInput.min = String(minGap);
    gapInput.max = String(maxGap);
    gapInput.value = String(mpHorseGapPx);
  }
  if (mp$("mpHorseSizeValue")) mp$("mpHorseSizeValue").textContent = `${mpHorseSizePct}%`;
  if (mp$("mpHorseGapValue")) mp$("mpHorseGapValue").textContent = `${mpHorseGapPx} px`;

  params.laneGap = mpHorseGapPx;
  params.laneOffset = surface.top + mpHorseGapPx / 2;
  horses.forEach((horse, index) => { horse.y = params.laneOffset + index * mpHorseGapPx; });
  mpInstallRaceHorseArt();
}

function mpInstallRaceHorseArt() {
  const horses = window.horses || [];
  const laneGap = window.gameState?.params?.laneGap || 16;
  const scale = laneGap * 0.82 / 250 * (mpHorseSizePct / 100);
  horses.forEach((horse, index) => {
    const image = mpRaceHorseArt[index % mpRaceHorseArt.length];
    if (!image.complete || !image.naturalWidth) return;
    horse.sprite = { img: image, frames: 1, runFrames: 1, scale, nativeGif: true, nativeGifDom: true };
  });
}
let mpHorseDomLayer = null;
const mpHorseDomElements = new Map();
function mpRenderRaceHorses() {
  const horses = window.horses || [];
  const params = window.gameState?.params;
  const canvas = mp$("gameCanvas");
  if (!horses.length || !params || !canvas) return;
  if (!mpHorseDomLayer) {
    mpHorseDomLayer = document.createElement("div");
    mpHorseDomLayer.className = "mp-horse-art-layer";
    mpHorseDomLayer.setAttribute("aria-hidden", "true");
    document.body.append(mpHorseDomLayer);
  }
  mpHorseDomLayer.style.display = document.body.classList.contains("mp-active") ? "block" : "none";
  if (mpHorseDomLayer.style.display === "none") return;

  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const scaleX = rect.width / params.VIEW_W;
  const scaleY = rect.height / params.VIEW_H;
  const cameraX = window.gameState.cameraX || 0;
  const labelFont = Math.max(8, Math.min(12, params.laneGap * scaleY * 0.62));

  horses.forEach((horse, index) => {
    const image = mpRaceHorseArt[index % mpRaceHorseArt.length];
    if (!image.complete || !image.naturalWidth) return;
    let elements = mpHorseDomElements.get(horse.name);
    if (!elements) {
      const sprite = document.createElement("img");
      const label = document.createElement("span");
      sprite.className = "mp-horse-art";
      sprite.alt = "";
      sprite.draggable = false;
      label.className = "mp-horse-label";
      const item = document.createElement("div");
      item.className = "mp-horse-item";
      item.append(sprite, label);
      mpHorseDomLayer.append(item);
      elements = { item, sprite, label };
      mpHorseDomElements.set(horse.name, elements);
    }

    const size = Number(horse.sprite?.scale) || (params.laneGap * 0.82 / 250);
    const height = image.naturalHeight * size * scaleY;
    const width = height * image.naturalWidth / image.naturalHeight;
    const centerX = rect.left + (horse.x - cameraX) * scaleX;
    const centerY = rect.top + horse.y * scaleY;
    const left = centerX - width / 2;
    const top = centerY - height / 2;
    elements.item.style.zIndex = String(10 + index);
    if (elements.sprite.getAttribute("src") !== image.src) elements.sprite.src = image.src;
    elements.sprite.style.left = `${left}px`;
    elements.sprite.style.top = `${top}px`;
    elements.sprite.style.width = `${width}px`;
    elements.sprite.style.height = `${height}px`;
    elements.sprite.style.transform = horse.facing === "left" ? "scaleX(-1)" : "none";
    elements.label.textContent = `${index + 1} · ${horse.name}`;
    elements.label.style.left = `${left + width + 3}px`;
    elements.label.style.top = `${centerY - labelFont / 2}px`;
    elements.label.style.fontSize = `${labelFont}px`;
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

mp$("mpViewSettings")?.addEventListener("click", () => {
  const panel = mp$("mpVisualSettings");
  const open = panel.classList.toggle("hidden") === false;
  mp$("mpViewSettings").setAttribute("aria-expanded", String(open));
  if (open) mpFitMobileTrack();
});
mp$("mpHorseSize")?.addEventListener("input", (event) => {
  mpHorseSizePct = Number(event.target.value);
  try { localStorage.setItem(mpHorseSizeKey, String(mpHorseSizePct)); } catch {}
  mpInstallRaceHorseArt();
  mpFitMobileTrack();
});
mp$("mpHorseGap")?.addEventListener("input", (event) => {
  mpHorseGapPx = Number(event.target.value);
  try { localStorage.setItem(mpHorseGapKey, String(mpHorseGapPx)); } catch {}
  mpFitMobileTrack();
});

function mpPopulateHorses() {
  const select = mp$("mpHorse");
  if (!select) return;
  // The game creates its roster as window.horses; HORSE_DATA is not exported.
  const horses = window.HORSE_DATA || window.horses || [];
  if (!horses.length) { setTimeout(mpPopulateHorses, 100); return; }
  const selectedName = select.value;
  select.replaceChildren();
  horses.forEach((horse, index) => {
    const name = horse?.name || horse?.horseName || `Horse ${index + 1}`;
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    select.append(option);
  });
  if (Array.from(select.options).some((option) => option.value === selectedName)) {
    select.value = selectedName;
  }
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
  if (Number.isFinite(snapshot.cameraX) && window.gameState) window.gameState.cameraX = snapshot.cameraX;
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
  mpRenderRaceHorses();
  if (mpRoomState?.status === "race" && !mpRoomState.isHost) {
    for (const horse of window.horses || []) {
      if (Number.isFinite(horse.mpTargetX)) horse.x += (horse.mpTargetX - horse.x) * 0.22;
    }
  }
  requestAnimationFrame(mpSmoothRemoteRace);
}
requestAnimationFrame(mpSmoothRemoteRace);
