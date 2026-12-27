import { API_BASE_URL } from "./cloudflare-config.js";
import { applyMove, createGameState, findWinningLine, parseGameState } from "./game-state.js";

const SETTINGS_KEY = "disappearing-tictactoe-settings-v1";
const HISTORY_KEY = "disappearing-tictactoe-games-v1";
const ROOM_SESSION_KEY = "disappearing-tictactoe-room-session-v1";
const elements = {
  form: document.querySelector("#settings-form"), nameX: document.querySelector("#name-x"), nameO: document.querySelector("#name-o"),
  limit: document.querySelector("#mark-limit"), board: document.querySelector("#board"), status: document.querySelector("#game-status"),
  pill: document.querySelector("#turn-pill"), rules: document.querySelector("#rules-copy"), hint: document.querySelector("#hint-copy"),
  scoreX: document.querySelector("#score-x"), scoreO: document.querySelector("#score-o"), draws: document.querySelector("#score-draws"),
  recent: document.querySelector("#recent-games"), emptyHistory: document.querySelector("#empty-history"),
  exportGames: document.querySelector("#export-games"), clearGames: document.querySelector("#clear-games"),
  onlineBadge: document.querySelector("#online-badge"), onlineStatus: document.querySelector("#online-status"),
  createRoom: document.querySelector("#create-room"), joinForm: document.querySelector("#join-room-form"), roomCode: document.querySelector("#room-code"),
  joinPlayerName: document.querySelector("#join-player-name"),
  roomSession: document.querySelector("#room-session"), roomCodeDisplay: document.querySelector("#room-code-display"),
  roomNameForm: document.querySelector("#room-name-form"), roomOwnName: document.querySelector("#room-own-name"),
  copyRoomCode: document.querySelector("#copy-room-code"), leaveRoom: document.querySelector("#leave-room"),
};

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

const savedSettings = readJson(SETTINGS_KEY, {});
const players = {
  X: typeof savedSettings.players?.X === "string" ? savedSettings.players.X : "Player X",
  O: typeof savedSettings.players?.O === "string" ? savedSettings.players.O : "Player O",
};
let markLimit = Number.isInteger(savedSettings.markLimit) ? Math.min(9, Math.max(3, savedSettings.markLimit)) : 3;
let difficulty = savedSettings.difficulty === "hard" ? "hard" : "easy";
let records = Array.isArray(readJson(HISTORY_KEY, [])) ? readJson(HISTORY_KEY, []).slice(-10) : [];
let wins = { X: 0, O: 0, draws: 0 };
let gameState = createGameState({ players, markLimit, difficulty });
let roomSession = readRoomSession();
let roomSocket = null;
let roomPresence = { joined: false, connected: { X: false, O: false } };
let reconnectTimer = null;
let leavingRoom = false;

function readRoomSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(ROOM_SESSION_KEY));
    return session?.roomCode && session?.playerToken && ["X", "O"].includes(session.symbol) ? session : null;
  } catch { return null; }
}

function apiUrl(path) { return `${API_BASE_URL.replace(/\/$/, "")}${path}`; }

async function apiRequest(path, options = {}) {
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
  });
  let body;
  try { body = await response.json(); } catch { body = {}; }
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  return body;
}

function saveRoomSession() {
  try {
    if (roomSession) sessionStorage.setItem(ROOM_SESSION_KEY, JSON.stringify(roomSession));
    else sessionStorage.removeItem(ROOM_SESSION_KEY);
  } catch { /* Room can continue for this page session if storage is unavailable. */ }
}

function setOnlineMessage(message, connected = false) {
  elements.onlineStatus.textContent = message;
  elements.onlineBadge.textContent = connected ? "Connected" : roomSession ? "Waiting" : "Offline";
  elements.onlineBadge.classList.toggle("is-connected", connected);
  elements.roomSession.hidden = !roomSession;
  elements.createRoom.hidden = Boolean(roomSession);
  elements.joinForm.hidden = Boolean(roomSession);
  elements.roomCodeDisplay.textContent = roomSession?.roomCode ?? "";
  elements.nameX.disabled = Boolean(roomSession);
  elements.nameO.disabled = Boolean(roomSession);
}

function setOnlineError(error) {
  elements.onlineStatus.textContent = error.message || "Could not connect to the online room.";
  elements.onlineStatus.classList.add("is-error");
  window.setTimeout(() => elements.onlineStatus.classList.remove("is-error"), 5000);
}

function startRound() {
  gameState = createGameState({ players, markLimit, difficulty });
  render();
}

function onCellClick(index) {
  if (gameState.winner || gameState.draw || gameState.board[index] !== null) return;
  if (roomSession) {
    if (!roomSocket || roomSocket.readyState !== WebSocket.OPEN || !roomPresence.connected.X || !roomPresence.connected.O || gameState.turn !== roomSession.symbol) return;
    roomSocket.send(JSON.stringify({ type: "move", cellIndex: index, expectedRevision: gameState.revision }));
    return;
  }
  try { gameState = applyMove(gameState, index); } catch { return; }
  if (gameState.winner) { wins[gameState.winner] += 1; saveCompletedRound(); }
  else if (gameState.draw) { wins.draws += 1; saveCompletedRound(); }
  render();
}

function saveCompletedRound() {
  if (roomSession && records.some((record) => record.room_code === roomSession.roomCode && record.room_round === roomSession.round)) return;
  const result = gameState.winner ? `${gameState.players[gameState.winner]} (${gameState.winner})` : "Draw";
  records = [...records, {
    completed_at: new Date().toISOString(), result, winner_symbol: gameState.winner,
    players: { ...gameState.players }, marks_to_keep: gameState.markLimit, difficulty: gameState.difficulty,
    ...(roomSession ? { room_code: roomSession.roomCode, room_round: roomSession.round } : {}),
    moves: gameState.moves.map((move) => ({ ...move })),
  }].slice(-10);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(records)); } catch { /* Current session and export remain available. */ }
}

function onRoomState(nextState) {
  const wasComplete = gameState.winner || gameState.draw;
  gameState = parseGameState(nextState);
  Object.assign(players, gameState.players);
  elements.nameX.value = players.X;
  elements.nameO.value = players.O;
  if (roomSession) elements.roomOwnName.value = players[roomSession.symbol];
  elements.limit.value = String(gameState.markLimit);
  document.querySelector(`input[name="difficulty"][value="${gameState.difficulty}"]`).checked = true;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ players, markLimit: gameState.markLimit, difficulty: gameState.difficulty })); } catch { /* Room state still applies for this session. */ }
  if (!wasComplete && gameState.winner) { wins[gameState.winner] += 1; saveCompletedRound(); }
  else if (!wasComplete && gameState.draw) { wins.draws += 1; saveCompletedRound(); }
  render();
}

function connectRoom() {
  if (!roomSession || !API_BASE_URL) return;
  if (reconnectTimer) window.clearTimeout(reconnectTimer);
  const base = new URL(API_BASE_URL);
  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  base.pathname = `${base.pathname.replace(/\/$/, "")}/api/rooms/${roomSession.roomCode}/connect`;
  base.searchParams.set("token", roomSession.playerToken);
  roomSocket = new WebSocket(base);
  roomSocket.addEventListener("open", () => {
    setOnlineMessage(`Connected as ${roomSession.symbol} · waiting for both players`, false);
  });
  roomSocket.addEventListener("message", (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.type === "state") {
      try {
        if (Number.isInteger(message.round)) roomSession.round = message.round;
        onRoomState(message.state);
      } catch (error) { setOnlineError(error); }
    } else if (message.type === "presence") {
      roomPresence = message;
      const bothReady = message.joined && message.connected.X && message.connected.O;
      const text = bothReady
        ? `Room ${roomSession.roomCode} · you are ${roomSession.symbol} · ${gameState.players[roomSession.symbol]}`
        : message.joined ? "Waiting for both players to connect…" : "Room created · waiting for the other player to join…";
      setOnlineMessage(text, bothReady);
      renderBoard();
    } else if (message.type === "room-closed") {
      clearRoomSession("The host closed this room.");
    } else if (message.type === "error") {
      setOnlineError(new Error(message.message));
    }
  });
  roomSocket.addEventListener("close", () => {
    roomPresence.connected[roomSession?.symbol ?? "X"] = false;
    renderBoard();
    if (roomSession && !leavingRoom) {
      setOnlineMessage("Connection lost · reconnecting…", false);
      reconnectTimer = window.setTimeout(connectRoom, 1800);
    }
  });
  roomSocket.addEventListener("error", () => {
    setOnlineMessage("Could not reach the room service. Reconnecting…", false);
  });
}

async function createRoom() {
  if (!API_BASE_URL) { setOnlineError(new Error("Cloudflare room service is not configured yet. Set API_BASE_URL in cloudflare-config.js after deploying the Worker.")); return; }
  elements.createRoom.disabled = true;
  const hostName = elements.nameX.value.trim() || "Player X";
  const roomMarkLimit = Math.min(9, Math.max(3, Number.parseInt(elements.limit.value, 10) || 3));
  const roomDifficulty = document.querySelector('input[name="difficulty"]:checked')?.value ?? "easy";
  try {
    const result = await apiRequest("/api/rooms", { method: "POST", body: JSON.stringify({
      players: { X: hostName, O: "Player O" }, markLimit: roomMarkLimit, difficulty: roomDifficulty,
    }) });
    players.X = hostName;
    markLimit = roomMarkLimit;
    difficulty = roomDifficulty;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ players, markLimit, difficulty })); } catch { /* Room can still start if browser storage is unavailable. */ }
    roomSession = { roomCode: result.roomCode, symbol: result.symbol, playerToken: result.playerToken, round: result.round ?? 1 };
    saveRoomSession();
    roomPresence = { joined: false, connected: { X: false, O: false } };
    onRoomState(result.state);
    setOnlineMessage(`Room ${roomSession.roomCode} created · share the code with player O`, false);
    connectRoom();
  } catch (error) { setOnlineError(error); }
  finally { elements.createRoom.disabled = false; }
}

async function joinRoom(event) {
  event.preventDefault();
  if (!API_BASE_URL) { setOnlineError(new Error("Cloudflare room service is not configured yet. Set API_BASE_URL in cloudflare-config.js after deploying the Worker.")); return; }
  const code = elements.roomCode.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z0-9]{6}$/.test(code)) { setOnlineError(new Error("Enter the six-character room code.")); return; }
  const submit = elements.joinForm.querySelector("button[type=submit]");
  submit.disabled = true;
  try {
    const guestName = elements.joinPlayerName.value.trim();
    const result = await apiRequest(`/api/rooms/${code}/join`, { method: "POST", body: JSON.stringify({ playerName: guestName || "Player O" }) });
    roomSession = { roomCode: code, symbol: result.symbol, playerToken: result.playerToken, round: result.round ?? 1 };
    players.O = result.state.players.O;
    elements.nameO.value = players.O;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ players, markLimit, difficulty })); } catch { /* Room can still start if browser storage is unavailable. */ }
    saveRoomSession();
    roomPresence = { joined: true, connected: { X: false, O: false } };
    onRoomState(result.state);
    setOnlineMessage(`Joined room ${code} as player O · connecting…`, false);
    connectRoom();
  } catch (error) { setOnlineError(error); }
  finally { submit.disabled = false; }
}

function clearRoomSession(message) {
  leavingRoom = true;
  if (reconnectTimer) window.clearTimeout(reconnectTimer);
  if (roomSocket && roomSocket.readyState < WebSocket.CLOSING) roomSocket.close();
  roomSession = null;
  saveRoomSession();
  roomPresence = { joined: false, connected: { X: false, O: false } };
  setOnlineMessage(message, false);
  startRound();
  leavingRoom = false;
}

async function leaveRoom() {
  if (!roomSession) return;
  const current = roomSession;
  elements.leaveRoom.disabled = true;
  try {
    await apiRequest(`/api/rooms/${current.roomCode}/leave`, { method: "POST", body: JSON.stringify({ symbol: current.symbol, playerToken: current.playerToken }) });
  } catch (error) { setOnlineError(error); }
  clearRoomSession("You left the online room.");
  elements.leaveRoom.disabled = false;
}

function renameOwnPlayer(event) {
  event.preventDefault();
  const name = elements.roomOwnName.value.trim();
  if (!roomSession || !name) return;
  if (!roomSocket || roomSocket.readyState !== WebSocket.OPEN) {
    setOnlineError(new Error("Wait for the room connection before changing your name."));
    return;
  }
  roomSocket.send(JSON.stringify({ type: "rename", name }));
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function renderHistory() {
  elements.recent.replaceChildren();
  elements.emptyHistory.hidden = records.length > 0;
  elements.clearGames.disabled = records.length === 0;
  for (const record of [...records].reverse().slice(0, 10)) {
    const row = document.createElement("li");
    const result = document.createElement("span");
    result.textContent = record.result ?? "Completed round";
    const date = document.createElement("time");
    date.textContent = formatDate(record.completed_at);
    if (record.completed_at) date.dateTime = record.completed_at;
    row.append(result, date);
    elements.recent.append(row);
  }
}

function renderBoard() {
  elements.board.replaceChildren();
  const winningLine = gameState.winner ? findWinningLine(gameState.board, gameState.winner) : null;
  const onlineCanPlay = !roomSession || (roomSocket?.readyState === WebSocket.OPEN && roomPresence.connected.X && roomPresence.connected.O && gameState.turn === roomSession.symbol);
  for (let index = 0; index < gameState.board.length; index += 1) {
    const symbol = gameState.board[index];
    const cell = document.createElement("button");
    const row = Math.floor(index / 3) + 1;
    const column = (index % 3) + 1;
    cell.type = "button";
    cell.className = `cell${symbol ? ` cell-${symbol.toLowerCase()}` : ""}`;
    if (winningLine?.includes(index)) cell.classList.add("winning-cell");
    cell.disabled = Boolean(symbol || gameState.winner || gameState.draw || !onlineCanPlay);
    cell.setAttribute("aria-label", symbol ? `Row ${row}, column ${column}: ${symbol}, ${gameState.players[symbol]}` : `Row ${row}, column ${column}, empty`);
    if (symbol) {
      const mark = document.createElement("span");
      mark.className = "cell-mark";
      mark.textContent = symbol;
      cell.append(mark);
      if (gameState.difficulty === "easy" && gameState.queues[symbol][0] === index) {
        const dot = document.createElement("span");
        dot.className = "age-dot";
        dot.setAttribute("aria-hidden", "true");
        cell.append(dot);
        cell.setAttribute("aria-label", `Row ${row}, column ${column}: ${symbol}, ${gameState.players[symbol]}, oldest mark`);
      }
    } else cell.addEventListener("click", () => onCellClick(index));
    elements.board.append(cell);
  }
}

function render() {
  const currentPlayers = gameState.players;
  if (gameState.winner) {
    elements.status.textContent = `${currentPlayers[gameState.winner]} wins!`;
    elements.pill.textContent = "ROUND OVER";
    elements.pill.className = `turn-pill ${gameState.winner.toLowerCase()}-pill`;
  } else if (gameState.draw) {
    elements.status.textContent = "Repeating position · Draw";
    elements.pill.textContent = "ROUND OVER";
    elements.pill.className = "turn-pill draw-pill";
  } else {
    elements.status.textContent = roomSession && (!roomPresence.connected.X || !roomPresence.connected.O)
      ? "Waiting for both players…" : `${currentPlayers[gameState.turn]}'s turn`;
    elements.pill.textContent = `${gameState.turn} · ${currentPlayers[gameState.turn]}`;
    elements.pill.className = `turn-pill ${gameState.turn.toLowerCase()}-pill`;
  }
  elements.rules.textContent = `Keep ${gameState.markLimit} marks. Your oldest disappears when you place another. Make three in a row to win.`;
  elements.hint.textContent = gameState.difficulty === "easy" ? "Easy shows a dot on your oldest mark." : "Hard hides the age hint.";
  elements.scoreX.textContent = `${currentPlayers.X} (X): ${wins.X}`;
  elements.scoreO.textContent = `${currentPlayers.O} (O): ${wins.O}`;
  elements.draws.textContent = `${wins.draws} ${wins.draws === 1 ? "draw" : "draws"}`;
  renderBoard();
  renderHistory();
}

function applySettings(event) {
  event.preventDefault();
  if (roomSession) {
    if (!roomSocket || roomSocket.readyState !== WebSocket.OPEN) { setOnlineError(new Error("Wait for the room connection before starting a new round.")); return; }
    markLimit = Math.min(9, Math.max(3, Number.parseInt(elements.limit.value, 10) || gameState.markLimit));
    difficulty = document.querySelector('input[name="difficulty"]:checked')?.value === "hard" ? "hard" : "easy";
    roomSocket.send(JSON.stringify({ type: "new-round", markLimit, difficulty }));
    return;
  }
  players.X = elements.nameX.value.trim() || "Player X";
  players.O = elements.nameO.value.trim() || "Player O";
  markLimit = Math.min(9, Math.max(3, Number.parseInt(elements.limit.value, 10) || 3));
  difficulty = document.querySelector('input[name="difficulty"]:checked')?.value === "hard" ? "hard" : "easy";
  elements.nameX.value = players.X;
  elements.nameO.value = players.O;
  elements.limit.value = String(markLimit);
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ players, markLimit, difficulty })); } catch { /* Settings apply for this session. */ }
  startRound();
}

function exportGames() {
  const data = new Blob([JSON.stringify(records, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = "last_10_games.json";
  link.click();
  URL.revokeObjectURL(url);
}

function clearGames() {
  if (!records.length || !window.confirm("Clear all saved recent rounds from this browser? This cannot be undone.")) return;
  records = [];
  try { localStorage.removeItem(HISTORY_KEY); } catch { /* Visible history still clears for this session. */ }
  renderHistory();
}

elements.form.addEventListener("submit", applySettings);
elements.exportGames.addEventListener("click", exportGames);
elements.clearGames.addEventListener("click", clearGames);
elements.createRoom.addEventListener("click", createRoom);
elements.joinForm.addEventListener("submit", joinRoom);
elements.roomNameForm.addEventListener("submit", renameOwnPlayer);
elements.leaveRoom.addEventListener("click", leaveRoom);
elements.copyRoomCode.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(roomSession.roomCode); elements.copyRoomCode.textContent = "Copied"; }
  catch { elements.onlineStatus.textContent = `Share room code ${roomSession.roomCode} with player O.`; }
  window.setTimeout(() => { elements.copyRoomCode.textContent = "Copy code"; }, 1600);
});
elements.nameX.value = players.X;
elements.nameO.value = players.O;
elements.joinPlayerName.value = players.O;
elements.limit.value = String(markLimit);
document.querySelector(`input[name="difficulty"][value="${difficulty}"]`).checked = true;
if (API_BASE_URL) setOnlineMessage("Create a room or enter a code to play online.", false);
else {
  elements.createRoom.disabled = true;
  elements.joinForm.querySelector("button").disabled = true;
  setOnlineMessage("Online play will be available after the Cloudflare Worker is deployed and configured.", false);
}
if (roomSession) {
  setOnlineMessage("Reconnecting to your saved room…", false);
  connectRoom();
}
startRound();
