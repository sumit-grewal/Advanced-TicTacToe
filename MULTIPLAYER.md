# Multiplayer foundation

This branch prepares the browser game for an online room service. It does not yet connect two devices; the provider is intentionally left undecided.

## Shared game state

`game-state.js` contains the provider-neutral game rules and JSON-safe state. A state snapshot includes:

- schema version and monotonically increasing revision
- assigned player names, mark limit, and difficulty
- board, turn, per-player mark order, winner, and draw state
- move history and previously seen positions for repeat-position draws

The module exports `createGameState`, `applyMove`, `findWinningLine`, `serializeGameState`, `parseGameState`, and `isValidGameState`. A realtime service can store and broadcast snapshots without duplicating the game rules.

## Realtime service contract

The future provider adapter should support these operations:

```text
createRoom(initialState) -> roomCode, playerId, symbol, snapshot
joinRoom(roomCode) -> playerId, symbol, snapshot
subscribe(roomCode, onSnapshot, onPresence) -> unsubscribe
submitMove(roomCode, playerId, cellIndex, expectedRevision) -> accepted snapshot or conflict
leaveRoom(roomCode, playerId)
```

The service must assign X/O, verify that a move belongs to the connected player's turn, validate the target cell, and apply moves atomically against the expected revision. Clients should render received snapshots rather than trusting a locally edited board. Room codes should be hard to guess, and abandoned rooms should expire.

No provider credentials or API keys belong in the static site. The browser may contain a provider's public client configuration; privileged service keys must stay server-side.

## Next integration step

After choosing a realtime platform, implement the adapter for this contract, add create/join room controls, and connect incoming snapshots and submitted moves to the game UI.
