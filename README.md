# Disappearing Tic-Tac-Toe

A two-player desktop Tic-Tac-Toe game built with Python and Tkinter. Each player can keep a configurable number of their newest marks. When a player places a mark beyond that limit, their oldest mark disappears.

## Features

- Configure player names for X and O.
- Keep between 3 and 9 marks per player.
- Easy mode shows a dot on each player's oldest mark, which will disappear on their next move. Hard mode hides this hint.
- Detects wins, full-board draws, and repeating positions.
- Tracks round scores and saves the last 10 completed games as JSON.
- Compact two-column layout that keeps the board a readable size when the window is maximized.

## Run from source

Python 3.10 or later with Tkinter is recommended. On Windows, run:

```powershell
python disappearing_tictactoe.py
```

Tkinter is included with most standard Windows Python installations.

## Build a Windows executable

Install PyInstaller, then build the standalone windowed executable:

```powershell
python -m pip install pyinstaller
python -m PyInstaller --onefile --windowed --name DisappearingTicTacToe disappearing_tictactoe.py
```

The executable is written to `dist/DisappearingTicTacToe.exe`.

## Saved games

Completed rounds are stored in:

```text
Documents/DisappearingTicTacToe/last_10_games.json
```

The JSON file contains up to the 10 most recently completed rounds, including player names, settings, result, completion time, and move details. Use **Clear** in the recent-rounds panel to remove saved history after confirming.
