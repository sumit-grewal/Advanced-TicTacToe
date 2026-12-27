const SETTINGS_KEY = "disappearing-tictactoe-settings-v1";
const HISTORY_KEY = "disappearing-tictactoe-games-v1";
const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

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

let board = Array(9).fill(null);
let queues = { X: [], O: [] };
let turn = "X";
let winner = null;
let draw = false;
let moves = [];
let seenPositions = new Set();

function positionKey() {
  return JSON.stringify([turn, queues.X, queues.O]);
}

function startRound() {
  board = Array(9).fill(null);
  queues = { X: [], O: [] };
  turn = "X";
  winner = null;
  draw = false;
  moves = [];
  seenPositions = new Set([positionKey()]);
  render();
}

function hasWon(symbol) {
  return WIN_LINES.some((line) => line.every((index) => board[index] === symbol));
}

function onCellClick(index) {
  if (winner || draw || board[index] !== null) return;

  const player = turn;
  board[index] = player;
  queues[player].push(index);
  let disappeared = null;
  if (queues[player].length > markLimit) {
    disappeared = queues[player].shift();
    board[disappeared] = null;
  }
  moves.push({ player: players[player], symbol: player, placed: index, disappeared });

  if (hasWon(player)) {
    winner = player;
    wins[player] += 1;
    saveCompletedRound();
  } else {
    turn = player === "X" ? "O" : "X";
    const nextPosition = positionKey();
    if (seenPositions.has(nextPosition) || board.every((mark) => mark !== null)) {
      draw = true;
      wins.draws += 1;
      saveCompletedRound();
    } else {
      seenPositions.add(nextPosition);
    }
  }
  render();
}

function saveCompletedRound() {
  const result = winner ? `${players[winner]} (${winner})` : "Draw";
  records = [...records, {
    completed_at: new Date().toISOString(),
    result,
    winner_symbol: winner,
    players: { ...players },
    marks_to_keep: markLimit,
    difficulty,
    moves: moves.map((move) => ({ ...move })),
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
  const winningLine = winner ? WIN_LINES.find((line) => line.every((index) => board[index] === winner)) : null;
  for (let index = 0; index < board.length; index += 1) {
    const symbol = board[index];
    const cell = document.createElement("button");
    const row = Math.floor(index / 3) + 1;
    const column = (index % 3) + 1;
    cell.type = "button";
    cell.className = `cell${symbol ? ` cell-${symbol.toLowerCase()}` : ""}`;
    if (winningLine?.includes(index)) cell.classList.add("winning-cell");
    cell.disabled = Boolean(symbol || winner || draw);
    cell.setAttribute("aria-label", symbol ? `Row ${row}, column ${column}: ${symbol}, ${players[symbol]}` : `Row ${row}, column ${column}, empty`);
    if (symbol) {
      const mark = document.createElement("span");
      mark.className = "cell-mark";
      mark.textContent = symbol;
      cell.append(mark);
      if (difficulty === "easy" && queues[symbol][0] === index) {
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
  const activeSymbol = winner || (draw ? null : turn);
  if (winner) {
    elements.status.textContent = `${players[winner]} wins!`;
    elements.pill.textContent = "ROUND OVER";
    elements.pill.className = `turn-pill ${winner.toLowerCase()}-pill`;
  } else if (draw) {
    elements.status.textContent = "Repeating position · Draw";
    elements.pill.textContent = "ROUND OVER";
    elements.pill.className = "turn-pill draw-pill";
  } else {
    elements.status.textContent = `${players[turn]}'s turn`;
    elements.pill.textContent = `${turn} · ${players[turn]}`;
    elements.pill.className = `turn-pill ${turn.toLowerCase()}-pill`;
  }

  elements.rules.textContent = `Keep ${markLimit} marks. Your oldest disappears when you place another. Make three in a row to win.`;
  elements.hint.textContent = difficulty === "easy" ? "Easy shows a dot on your oldest mark." : "Hard hides the age hint.";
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
