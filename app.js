import { applyMove, createGameState, findWinningLine } from "./game-state.js";

const SETTINGS_KEY = "disappearing-tictactoe-settings-v1";
const HISTORY_KEY = "disappearing-tictactoe-games-v1";

const elements = {
  form: document.querySelector("#settings-form"),
  nameX: document.querySelector("#name-x"),
  nameO: document.querySelector("#name-o"),
  limit: document.querySelector("#mark-limit"),
  board: document.querySelector("#board"),
  status: document.querySelector("#game-status"),
  pill: document.querySelector("#turn-pill"),
  rules: document.querySelector("#rules-copy"),
  hint: document.querySelector("#hint-copy"),
  scoreX: document.querySelector("#score-x"),
  scoreO: document.querySelector("#score-o"),
  draws: document.querySelector("#score-draws"),
  recent: document.querySelector("#recent-games"),
  emptyHistory: document.querySelector("#empty-history"),
  exportGames: document.querySelector("#export-games"),
  clearGames: document.querySelector("#clear-games"),
};

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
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

function startRound() {
  gameState = createGameState({ players, markLimit, difficulty });
  render();
}

function onCellClick(index) {
  if (gameState.winner || gameState.draw || gameState.board[index] !== null) return;
  try {
    gameState = applyMove(gameState, index);
  } catch {
    return;
  }

  if (gameState.winner) {
    wins[gameState.winner] += 1;
    saveCompletedRound();
  } else if (gameState.draw) {
    wins.draws += 1;
    saveCompletedRound();
  }
  render();
}

function saveCompletedRound() {
  const result = gameState.winner ? `${players[gameState.winner]} (${gameState.winner})` : "Draw";
  records = [...records, {
    completed_at: new Date().toISOString(),
    result,
    winner_symbol: gameState.winner,
    players: { ...players },
    marks_to_keep: gameState.markLimit,
    difficulty: gameState.difficulty,
    moves: gameState.moves.map((move) => ({ ...move })),
  }].slice(-10);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(records));
  } catch {
    // The current session and export remain usable if browser storage is unavailable.
  }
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
  for (let index = 0; index < gameState.board.length; index += 1) {
    const symbol = gameState.board[index];
    const cell = document.createElement("button");
    const row = Math.floor(index / 3) + 1;
    const column = (index % 3) + 1;
    cell.type = "button";
    cell.className = `cell${symbol ? ` cell-${symbol.toLowerCase()}` : ""}`;
    if (winningLine?.includes(index)) cell.classList.add("winning-cell");
    cell.disabled = Boolean(symbol || gameState.winner || gameState.draw);
    cell.setAttribute("aria-label", symbol ? `Row ${row}, column ${column}: ${symbol}, ${players[symbol]}` : `Row ${row}, column ${column}, empty`);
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
        cell.setAttribute("aria-label", `Row ${row}, column ${column}: ${symbol}, ${players[symbol]}, oldest mark`);
      }
    } else {
      cell.addEventListener("click", () => onCellClick(index));
    }
    elements.board.append(cell);
  }
}

function render() {
  if (gameState.winner) {
    elements.status.textContent = `${players[gameState.winner]} wins!`;
    elements.pill.textContent = "ROUND OVER";
    elements.pill.className = `turn-pill ${gameState.winner.toLowerCase()}-pill`;
  } else if (gameState.draw) {
    elements.status.textContent = "Repeating position · Draw";
    elements.pill.textContent = "ROUND OVER";
    elements.pill.className = "turn-pill draw-pill";
  } else {
    elements.status.textContent = `${players[gameState.turn]}'s turn`;
    elements.pill.textContent = `${gameState.turn} · ${players[gameState.turn]}`;
    elements.pill.className = `turn-pill ${gameState.turn.toLowerCase()}-pill`;
  }

  elements.rules.textContent = `Keep ${gameState.markLimit} marks. Your oldest disappears when you place another. Make three in a row to win.`;
  elements.hint.textContent = gameState.difficulty === "easy" ? "Easy shows a dot on your oldest mark." : "Hard hides the age hint.";
  elements.scoreX.textContent = `${players.X} (X): ${wins.X}`;
  elements.scoreO.textContent = `${players.O} (O): ${wins.O}`;
  elements.draws.textContent = `${wins.draws} ${wins.draws === 1 ? "draw" : "draws"}`;
  renderBoard();
  renderHistory();
}

function applySettings(event) {
  event.preventDefault();
  players.X = elements.nameX.value.trim() || "Player X";
  players.O = elements.nameO.value.trim() || "Player O";
  markLimit = Math.min(9, Math.max(3, Number.parseInt(elements.limit.value, 10) || 3));
  difficulty = document.querySelector('input[name="difficulty"]:checked')?.value === "hard" ? "hard" : "easy";
  elements.nameX.value = players.X;
  elements.nameO.value = players.O;
  elements.limit.value = String(markLimit);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ players, markLimit, difficulty }));
  } catch {
    // Settings still apply for this session when storage is unavailable.
  }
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
  if (!records.length) return;
  if (!window.confirm("Clear all saved recent rounds from this browser? This cannot be undone.")) return;
  records = [];
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // The visible history is still cleared for this session.
  }
  renderHistory();
}

elements.form.addEventListener("submit", applySettings);
elements.exportGames.addEventListener("click", exportGames);
elements.clearGames.addEventListener("click", clearGames);
elements.nameX.value = players.X;
elements.nameO.value = players.O;
elements.limit.value = String(markLimit);
document.querySelector(`input[name="difficulty"][value="${difficulty}"]`).checked = true;
startRound();
