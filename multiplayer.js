(() => {
  const $ = (id) => document.getElementById(id);
  const horseNames = ["Blaze", "Comet", "Golden Arrow", "Wild Comet", "Fire Runner", "Frosthoof", "Storm Chaser", "Crimson Flash", "Windracer", "Electric Spirit", "Brave Fury", "Dusky Ray", "Silver Streak", "Ember Blitz", "Gale Stride", "Moonlight Dash", "Fierce Rocket", "Golden Mist", "Wildwood Lion", "Blazing Wind"];
  const colors = ["#ffca58", "#64c7ec", "#f47b66", "#a5dc74", "#d69aff", "#ff8dc5", "#83a6ff", "#f4e87b"];
  horseNames.forEach((name) => { const option = document.createElement("option"); option.value = name; option.textContent = name; $("horseChoice").append(option); });

  const canvas = $("track"), ctx = canvas.getContext("2d");
  let socket = null, selfId = null, currentRoom = null, currentState = null, animation = 0, lastDraw = 0, joinPending = false;
  function connect() {
    if (socket && socket.readyState <= WebSocket.OPEN) return;
    socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`);
    socket.onmessage = (event) => { let msg; try { msg = JSON.parse(event.data); } catch { return; } handleMessage(msg); };
    socket.onclose = () => { if (joinPending) { joinPending = false; $("createRoom").disabled = false; $("joinRoom").disabled = false; $("lobbyError").textContent = "Could not connect to the game server. Please try again."; } if (currentRoom) { $("raceStatus").textContent = "Connection lost. Refresh to reconnect."; $("raceMessage").textContent = "Connection lost"; } };
    socket.onerror = () => { joinPending = false; $("createRoom").disabled = false; $("joinRoom").disabled = false; $("lobbyError").textContent = "Could not connect to the game server. Please try again."; };
  }
  function send(type, payload = {}) { if (!socket || socket.readyState !== WebSocket.OPEN) { $("lobbyError").textContent = "Connecting to the race server… try again in a moment."; return; } socket.send(JSON.stringify({ type, ...payload })); }
  function handleMessage(msg) {
    if (msg.type === "error") { joinPending = false; $("createRoom").disabled = false; $("joinRoom").disabled = false; $("lobbyError").textContent = msg.message; $("raceMessage").textContent = msg.message; return; }
    if (msg.type === "joined") { joinPending = false; $("createRoom").disabled = false; $("joinRoom").disabled = false; selfId = msg.playerId; currentRoom = msg.code; $("lobby").classList.add("hidden"); $("game").classList.remove("hidden"); $("roomLabel").textContent = currentRoom; resize(); return; }
    if (msg.type === "state") { currentState = msg; renderState(msg); }
    if (msg.type === "action") { $("actionHint").textContent = msg.text; setTimeout(() => { if ($("actionHint")) $("actionHint").textContent = "Tap an action"; }, 1600); }
  }
  function start(create) {
    $("lobbyError").textContent = "";
    const name = $("playerName").value.trim();
    if (!name) { $("lobbyError").textContent = "Enter your name first."; $("playerName").focus(); return; }
    if (joinPending) return;
    joinPending = true; $("createRoom").disabled = true; $("joinRoom").disabled = true;
    connect();
    const sendJoin = () => create ? send("create", { name, horse: $("horseChoice").value }) : send("join", { name, horse: $("horseChoice").value, code: $("roomCode").value.trim().toUpperCase() });
    if (socket.readyState === WebSocket.OPEN) sendJoin(); else socket.addEventListener("open", sendJoin, { once: true });
    setTimeout(() => { if (joinPending) { joinPending = false; $("createRoom").disabled = false; $("joinRoom").disabled = false; } }, 5000);
  }
  $("createRoom").addEventListener("click", () => start(true));
  $("joinRoom").addEventListener("click", () => start(false));
  $("roomCode").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
  $("startRace").addEventListener("click", () => send("start"));
  $("copyInvite").addEventListener("click", async () => { const url = `${location.origin}/?room=${currentRoom}`; try { await navigator.clipboard.writeText(url); $("copyInvite").textContent = "Copied!"; } catch { prompt("Copy this invite link", url); } setTimeout(() => { $("copyInvite").textContent = "Copy invite"; }, 1600); });
  $("playAgain").addEventListener("click", () => { if (socket) socket.close(); socket = null; currentRoom = null; selfId = null; currentState = null; $("game").classList.add("hidden"); $("lobby").classList.remove("hidden"); $("finishPanel").classList.add("hidden"); $("lobbyError").textContent = "Create a new room to race again."; });
  document.querySelectorAll(".action").forEach((button) => {
    const activate = (e) => { e.preventDefault(); if (!button.disabled) send("action", { action: button.dataset.action }); };
    button.addEventListener("pointerdown", activate); button.addEventListener("contextmenu", (e) => e.preventDefault());
  });
  document.addEventListener("keydown", (e) => { if (e.repeat || !currentState || currentState.status !== "race") return; const key = e.key.toLowerCase(); const action = key === "w" || key === " " ? "whip" : key === "q" ? "spur" : key === "e" ? "block" : null; if (action) { e.preventDefault(); send("action", { action }); } });
  const inviteCode = new URLSearchParams(location.search).get("room"); if (inviteCode) $("roomCode").value = inviteCode.toUpperCase();
  function renderState(state) {
    const players = state.players || [], me = players.find((p) => p.id === selfId);
    const labels = { lobby: "Lobby", race: "Race in progress", finished: "Race finished" };
    $("raceStatus").textContent = labels[state.status] || "Waiting";
    $("roster").innerHTML = players.map((p) => `<span class="roster-item"><i class="dot" style="background:${safeColor(p.color)}"></i>${escapeHtml(p.name)} · ${escapeHtml(p.horse)}${p.connected ? "" : " (left)"}${p.id === state.hostId ? " ★" : ""}</span>`).join("");
    $("startRace").disabled = !state.canStart;
    $("lobbyActions").classList.toggle("hidden", state.status !== "lobby");
    $("waitingText").textContent = players.length < 2 ? "Share the room code. At least 2 players are needed." : `${players.length} players ready${me && me.isHost ? " · You are host" : " · Waiting for host"}`;
    $("raceControls").classList.toggle("hidden", !me || state.status !== "race");
    if (me) { $("myHorse").textContent = `${me.horse} · ${me.name}`; $("whipCount").textContent = `${me.whips} left`; $("spurCount").textContent = `${me.spurs} left`; $("blockCount").textContent = `${me.blocks} left`; }
    if (state.status === "finished" && state.winner) { $("finishText").textContent = `🏆 ${state.winner.name} wins on ${state.winner.horse}!`; $("finishPanel").classList.remove("hidden"); }
    $("raceMessage").textContent = state.status === "race" ? "" : state.status === "finished" ? "" : "Choose a horse and invite your friends";
    draw(state);
  }
  function safeColor(color) { return /^#[0-9a-f]{6}$/i.test(color || "") ? color : "#f1c05b"; }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]); }
  function resize() { const dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.floor(innerWidth * dpr); canvas.height = Math.floor(innerHeight * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); if (currentState) draw(currentState); }
  addEventListener("resize", resize, { passive: true });
  function draw(state) {
    if (!state || !$('game') || $('game').classList.contains("hidden")) return;
    const width = innerWidth, height = innerHeight, players = state.players || [], controlHeight = state.status === "race" ? Math.min(126, height * .25) : 20;
    const top = Math.max(118, height * .20), bottom = height - controlHeight - 14, trackH = Math.max(130, bottom - top), laneH = trackH / Math.max(players.length, 1);
    ctx.clearRect(0, 0, width, height);
    const sky = ctx.createLinearGradient(0, 0, 0, height); sky.addColorStop(0, "#77a6c5"); sky.addColorStop(.34, "#b5d7cb"); sky.addColorStop(.35, "#4c853d"); sky.addColorStop(1, "#244b2b"); ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
    // Grandstand and field give the shared race a consistent frame on phones and desktops.
    ctx.fillStyle = "#344a43"; ctx.fillRect(0, top - 42, width, 38); ctx.fillStyle = "#d7c7a0"; for (let x = 10; x < width; x += 30) ctx.fillRect(x, top - 35, 12, 5);
    players.forEach((p, i) => {
      const y = top + i * laneH, h = laneH;
      ctx.fillStyle = i % 2 ? "#42723a" : "#4b7f41"; ctx.fillRect(0, y, width, h);
      ctx.strokeStyle = "#d8d5aa88"; ctx.setLineDash([14, 12]); ctx.beginPath(); ctx.moveTo(0, y + h); ctx.lineTo(width, y + h); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#ffffffa6"; ctx.font = "700 11px system-ui"; ctx.fillText(`${i + 1}`, 8, y + 15);
      const startX = 54, finishX = width - 38; ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(finishX, top); ctx.lineTo(finishX, bottom); ctx.stroke();
      const progress = Math.max(0, Math.min(1, p.progress || 0)), horseX = startX + (finishX - startX - 60) * progress;
      const horseY = y + Math.max(16, (h - 54) / 2);
      ctx.save(); ctx.globalAlpha = p.connected ? 1 : .55;
      ctx.fillStyle = safeColor(p.color); ctx.beginPath(); ctx.ellipse(horseX + 18, horseY + 29, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.font = "38px system-ui"; ctx.fillText("🐎", horseX, y + h / 2 + 14); ctx.restore();
      ctx.fillStyle = "#101914d9"; ctx.fillRect(66, y + 4, Math.min(width - 150, 155), 18); ctx.fillStyle = "#fff"; ctx.font = "700 11px system-ui"; ctx.fillText(`${p.name} · ${p.horse}`, 72, y + 17, Math.min(width - 165, 145));
      if (p.id === selfId) { ctx.strokeStyle = "#ffe28a"; ctx.lineWidth = 2; ctx.strokeRect(1, y + 1, width - 2, h - 2); }
    });
    if (!players.length) { ctx.fillStyle = "#fff"; ctx.font = "700 22px system-ui"; ctx.textAlign = "center"; ctx.fillText("Create a room to begin", width / 2, height / 2); ctx.textAlign = "left"; }
    if (state.status === "race") { ctx.fillStyle = "#fff"; ctx.font = "800 13px system-ui"; ctx.textAlign = "right"; ctx.fillText(`${Math.round((state.raceSeconds || 0) * 10) / 10}s`, width - 14, top - 10); ctx.textAlign = "left"; }
  }
  function animate(now) { if (now - lastDraw > 70) { animation = now; lastDraw = now; if (currentState && currentState.status === "race") draw(currentState); } requestAnimationFrame(animate); }
  requestAnimationFrame(animate);
  resize();
})();
