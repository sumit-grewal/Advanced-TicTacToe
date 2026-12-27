# Disappearing Tic-Tac-Toe

A two-player disappearing Tic-Tac-Toe game. This repository contains a browser version and the original Python desktop version.

## Web version

The static browser game is in `index.html`, `styles.css`, and `app.js`. It has no third-party dependencies or build step.

To run it locally, start Python's built-in web server from the repository folder:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000` in a browser.

### Host with GitHub Pages

The web files are at the root of the `web-version` branch. In the repository's **Settings → Pages**, choose **Deploy from a branch**, select `web-version` and `/(root)`, then save. GitHub Pages will publish the static site at:

`https://sumit-grewal.github.io/Advanced-TicTacToe/`

The browser version supports named X and O players, a mark limit from 3 to 9, Easy and Hard difficulty, wins and draws, and a recent-games list. The last 10 completed rounds and settings are saved in the current browser's local storage. Use **Export** to download the game history as `last_10_games.json`, or **Clear** to remove it after confirming.

The `multiplayer-foundation` branch extracts the game rules into a serializable state module and documents the provider-neutral realtime contract. It is preparation only; online rooms need a chosen realtime service. See [MULTIPLAYER.md](MULTIPLAYER.md).

## Desktop version

The Tkinter app is `disappearing_tictactoe.py`. Python 3.10 or later with Tkinter is recommended. Run it with:

```powershell
python disappearing_tictactoe.py
```

To build a standalone Windows executable:

```powershell
python -m pip install pyinstaller
python -m PyInstaller --onefile --windowed --name DisappearingTicTacToe disappearing_tictactoe.py
```

The executable is written to `dist/DisappearingTicTacToe.exe`. The desktop app saves its last 10 completed rounds in `Documents/DisappearingTicTacToe/last_10_games.json`.
