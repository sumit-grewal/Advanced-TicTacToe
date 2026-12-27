const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function positionKey(state) {
  return JSON.stringify([state.turn, state.queues.X, state.queues.O]);
}

export function createGameState({ players, markLimit, difficulty }) {
  const state = {
    schemaVersion: 1,
    revision: 0,
    players: { X: players.X, O: players.O },
    markLimit,
    difficulty,
    board: Array(9).fill(null),
    queues: { X: [], O: [] },
    turn: "X",
    winner: null,
    draw: false,
    moves: [],
    seenPositions: [],
  };
  state.seenPositions.push(positionKey(state));
  return state;
}

export function findWinningLine(board, symbol) {
  return WIN_LINES.find((line) => line.every((index) => board[index] === symbol)) ?? null;
}

export function isValidGameState(state) {
  if (!state || typeof state !== "object" || state.schemaVersion !== 1) return false;
  if (!Number.isSafeInteger(state.revision) || state.revision < 0) return false;
  if (!Array.isArray(state.moves) || state.revision !== state.moves.length) return false;
  if (!state.players || typeof state.players.X !== "string" || typeof state.players.O !== "string") return false;
  if (!Number.isInteger(state.markLimit) || state.markLimit < 3 || state.markLimit > 9) return false;
  if (state.difficulty !== "easy" && state.difficulty !== "hard") return false;
  if (!Array.isArray(state.board) || state.board.length !== 9 ||
      !state.board.every((mark) => mark === null || mark === "X" || mark === "O")) return false;
  if (!state.queues || !Array.isArray(state.queues.X) || !Array.isArray(state.queues.O)) return false;
  for (const symbol of ["X", "O"]) {
    const queue = state.queues[symbol];
    if (queue.length > state.markLimit || new Set(queue).size !== queue.length) return false;
    if (!queue.every((index) => Number.isInteger(index) && index >= 0 && index < 9 && state.board[index] === symbol)) return false;
  }
  if (state.board.some((mark, index) => mark && !state.queues[mark].includes(index))) return false;
  if (state.turn !== "X" && state.turn !== "O") return false;
  if (state.winner !== null && state.winner !== "X" && state.winner !== "O") return false;
  if (typeof state.draw !== "boolean" || (state.winner && state.draw)) return false;
  if (!state.moves.every((move) => move && typeof move === "object" &&
      typeof move.player === "string" && (move.symbol === "X" || move.symbol === "O") &&
      Number.isInteger(move.placed) && move.placed >= 0 && move.placed < 9 &&
      (move.disappeared === null || (Number.isInteger(move.disappeared) && move.disappeared >= 0 && move.disappeared < 9)))) return false;
  if (!Array.isArray(state.seenPositions) ||
      !state.seenPositions.every((key) => typeof key === "string")) return false;
  if (state.winner && !findWinningLine(state.board, state.winner)) return false;
  return state.seenPositions.includes(positionKey(state));
}

export function parseGameState(serialized) {
  let state;
  try {
    state = typeof serialized === "string" ? JSON.parse(serialized) : serialized;
  } catch {
    throw new Error("The room sent invalid game data.");
  }
  if (!isValidGameState(state)) throw new Error("The room sent an invalid game state.");
  return {
    ...state,
    players: { ...state.players },
    board: [...state.board],
    queues: { X: [...state.queues.X], O: [...state.queues.O] },
    moves: state.moves.map((move) => ({ ...move })),
    seenPositions: [...state.seenPositions],
  };
}

export function serializeGameState(state) {
  if (!isValidGameState(state)) throw new Error("Cannot serialize an invalid game state.");
  return JSON.stringify(state);
}

export function applyMove(state, index, playerSymbol = state.turn) {
  if (!isValidGameState(state)) throw new Error("Cannot move from an invalid game state.");
  if (state.winner || state.draw) throw new Error("This round is already over.");
  if (playerSymbol !== state.turn) throw new Error("It is not that player's turn.");
  if (!Number.isInteger(index) || index < 0 || index > 8 || state.board[index] !== null) {
    throw new Error("That square is not available.");
  }

  const next = parseGameState(state);
  next.board[index] = playerSymbol;
  next.queues[playerSymbol].push(index);
  let disappeared = null;
  if (next.queues[playerSymbol].length > next.markLimit) {
    disappeared = next.queues[playerSymbol].shift();
    next.board[disappeared] = null;
  }
  next.moves.push({ player: next.players[playerSymbol], symbol: playerSymbol, placed: index, disappeared });

  if (findWinningLine(next.board, playerSymbol)) {
    next.winner = playerSymbol;
    next.seenPositions.push(positionKey(next));
  } else {
    next.turn = playerSymbol === "X" ? "O" : "X";
    const key = positionKey(next);
    if (next.seenPositions.includes(key) || next.board.every((mark) => mark !== null)) {
      next.draw = true;
      if (!next.seenPositions.includes(key)) next.seenPositions.push(key);
    } else {
      next.seenPositions.push(key);
    }
  }
  next.revision += 1;
  return next;
}
