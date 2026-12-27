import json
import tkinter as tk
from datetime import datetime
from pathlib import Path
from tkinter import font as tkfont


BG = "#101820"
PANEL = "#17232D"
BOARD = "#202E39"
LINE = "#3A4A56"
TEXT = "#F4F0E8"
MUTED = "#A6B2BA"
X_COLOR = "#F08A72"
O_COLOR = "#79C8D0"
GOLD = "#E8C878"
LINES = ((0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6),
         (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6))


class DisappearingTicTacToe:
    def __init__(self, root):
        self.root = root
        root.title("Disappearing Tic-Tac-Toe")
        root.configure(bg=BG)
        root.geometry("780x970")
        root.minsize(640, 780)

        self.title_font = tkfont.Font(family="Segoe UI", size=27, weight="bold")
        self.body_font = tkfont.Font(family="Segoe UI", size=11)
        self.small_font = tkfont.Font(family="Segoe UI", size=9)
        self.status_font = tkfont.Font(family="Segoe UI", size=14, weight="bold")

        self.player_names = {"X": "Player X", "O": "Player O"}
        self.mark_limit = 3
        self.difficulty = "Easy"
        self.x_wins = self.o_wins = self.draws = 0
        self.round_saved = False
        self.moves = []
        self.records_path = Path.home() / "Documents" / "DisappearingTicTacToe" / "last_10_games.json"
        self.recent_games = self.load_recent_games()

        self.viewport = tk.Canvas(root, bg=BG, highlightthickness=0)
        scrollbar = tk.Scrollbar(root, orient="vertical", command=self.viewport.yview)
        self.viewport.configure(yscrollcommand=scrollbar.set)
        self.viewport.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")
        outer = tk.Frame(self.viewport, bg=BG, padx=32, pady=18)
        self.content_window = self.viewport.create_window((0, 0), window=outer, anchor="nw")
        outer.bind("<Configure>", lambda _event: self.viewport.configure(scrollregion=self.viewport.bbox("all")))
        self.viewport.bind("<Configure>", lambda event: self.viewport.itemconfigure(self.content_window, width=event.width))
        self.viewport.bind_all("<MouseWheel>", self.on_mousewheel)

        header = tk.Frame(outer, bg=BG)
        header.pack(fill="x")
        tk.Label(header, text="DISAPPEARING", font=self.title_font, fg=TEXT, bg=BG).pack(anchor="w")
        tk.Label(header, text="TIC-TAC-TOE  ·  TWO PLAYERS", font=("Segoe UI", 9, "bold"),
                 fg=O_COLOR, bg=BG).pack(anchor="w", pady=(1, 0))

        settings = tk.Frame(outer, bg=PANEL, padx=14, pady=12)
        settings.pack(fill="x", pady=(14, 10))
        tk.Label(settings, text="PLAYERS", font=("Segoe UI", 9, "bold"), fg=GOLD, bg=PANEL).grid(
            row=0, column=0, columnspan=4, sticky="w", pady=(0, 7))
        tk.Label(settings, text="X", fg=X_COLOR, bg=PANEL, font=("Segoe UI", 10, "bold")).grid(
            row=1, column=0, sticky="w", padx=(0, 6))
        self.name_x = tk.Entry(settings, bg=BOARD, fg=TEXT, insertbackground=TEXT, relief="flat", width=16)
        self.name_x.insert(0, self.player_names["X"])
        self.name_x.grid(row=1, column=1, sticky="ew", ipady=5, padx=(0, 12))
        tk.Label(settings, text="O", fg=O_COLOR, bg=PANEL, font=("Segoe UI", 10, "bold")).grid(
            row=1, column=2, sticky="w", padx=(0, 6))
        self.name_o = tk.Entry(settings, bg=BOARD, fg=TEXT, insertbackground=TEXT, relief="flat", width=16)
        self.name_o.insert(0, self.player_names["O"])
        self.name_o.grid(row=1, column=3, sticky="ew", ipady=5)
        settings.grid_columnconfigure(1, weight=1)
        settings.grid_columnconfigure(3, weight=1)

        options = tk.Frame(outer, bg=BG)
        options.pack(fill="x", pady=(0, 10))
        limit_box = tk.Frame(options, bg=PANEL, padx=13, pady=9)
        limit_box.pack(side="left", fill="x", expand=True, padx=(0, 6))
        tk.Label(limit_box, text="MARKS TO KEEP", font=("Segoe UI", 9, "bold"), fg=GOLD, bg=PANEL).pack(side="left")
        self.limit_var = tk.StringVar(value="3")
        tk.Spinbox(limit_box, from_=3, to=9, width=3, textvariable=self.limit_var,
                   bg=BOARD, fg=TEXT, buttonbackground=LINE, relief="flat", justify="center",
                   font=self.body_font).pack(side="right", ipady=3)

        difficulty_box = tk.Frame(options, bg=PANEL, padx=13, pady=8)
        difficulty_box.pack(side="left", fill="x", expand=True, padx=(6, 0))
        tk.Label(difficulty_box, text="DIFFICULTY", font=("Segoe UI", 9, "bold"), fg=GOLD, bg=PANEL).pack(side="left")
        self.difficulty_var = tk.StringVar(value="Easy")
        for level in ("Easy", "Hard"):
            tk.Radiobutton(difficulty_box, text=level, variable=self.difficulty_var, value=level,
                           bg=PANEL, fg=TEXT, selectcolor=BOARD, activebackground=PANEL,
                           activeforeground=TEXT, font=self.small_font).pack(side="right", padx=(5, 0))

        self.apply_btn = tk.Button(outer, text="Apply settings · New round", command=self.apply_settings,
                                   bg=GOLD, fg=BG, activebackground="#F1D795", activeforeground=BG,
                                   relief="flat", bd=0, padx=16, pady=8,
                                   font=("Segoe UI", 10, "bold"), cursor="hand2")
        self.apply_btn.pack(anchor="w", pady=(0, 10))

        self.status_card = tk.Frame(outer, bg=PANEL, padx=16, pady=11)
        self.status_card.pack(fill="x", pady=(0, 10))
        self.status_label = tk.Label(self.status_card, text="", font=self.status_font, fg=TEXT, bg=PANEL)
        self.status_label.pack(side="left")
        self.turn_pill = tk.Label(self.status_card, text="", font=("Segoe UI", 9, "bold"),
                                  padx=9, pady=5, fg=BG, bg=X_COLOR)
        self.turn_pill.pack(side="right")

        self.canvas = tk.Canvas(outer, bg=BOARD, highlightthickness=0, cursor="hand2", height=460)
        self.canvas.pack(fill="x")
        self.canvas.bind("<Configure>", lambda _event: self.draw_board())
        self.canvas.bind("<Button-1>", self.on_click)

        score = tk.Frame(outer, bg=BG)
        score.pack(fill="x", pady=(8, 0))
        self.score_x = tk.Label(score, text="", font=self.small_font, fg=X_COLOR, bg=BG)
        self.score_x.pack(side="left")
        self.score_draw = tk.Label(score, text="", font=self.small_font, fg=MUTED, bg=BG)
        self.score_draw.pack(side="left", expand=True)
        self.score_o = tk.Label(score, text="", font=self.small_font, fg=O_COLOR, bg=BG)
        self.score_o.pack(side="right")

        self.rules_label = tk.Label(outer, text="", font=self.small_font, fg=MUTED, bg=BG,
                                    justify="left", anchor="w")
        self.rules_label.pack(fill="x", pady=(8, 4))

        history_panel = tk.Frame(outer, bg=PANEL, padx=12, pady=8)
        history_panel.pack(fill="x")
        tk.Label(history_panel, text="RECENT GAMES", font=("Segoe UI", 9, "bold"), fg=GOLD, bg=PANEL).pack(anchor="w")
        self.history_label = tk.Label(history_panel, text="", font=self.small_font, fg=MUTED,
                                      bg=PANEL, justify="left", anchor="w")
        self.history_label.pack(anchor="w", pady=(3, 0))

        self.new_game()
        self.update_ui()

    def load_recent_games(self):
        try:
            data = json.loads(self.records_path.read_text(encoding="utf-8"))
            return data[-10:] if isinstance(data, list) else []
        except (OSError, json.JSONDecodeError):
            return []

    def new_game(self):
        self.board = [None] * 9
        self.queues = {"X": [], "O": []}
        self.turn = "X"
        self.winner = None
        self.draw = False
        self.moves = []
        self.seen = {self.position_key()}
        self.round_saved = False

    def position_key(self):
        return (self.turn, tuple(self.queues["X"]), tuple(self.queues["O"]))

    def on_mousewheel(self, event):
        bounds = self.viewport.bbox("all")
        if bounds and self.viewport.winfo_height() < bounds[3]:
            self.viewport.yview_scroll(int(-event.delta / 120), "units")

    def apply_settings(self):
        try:
            limit = int(self.limit_var.get())
        except ValueError:
            limit = 3
        self.mark_limit = min(9, max(3, limit))
        self.limit_var.set(str(self.mark_limit))
        self.difficulty = self.difficulty_var.get()
        x_name = self.name_x.get().strip()
        o_name = self.name_o.get().strip()
        self.player_names = {"X": x_name or "Player X", "O": o_name or "Player O"}
        self.name_x.delete(0, tk.END)
        self.name_x.insert(0, self.player_names["X"])
        self.name_o.delete(0, tk.END)
        self.name_o.insert(0, self.player_names["O"])
        self.new_game()
        self.update_ui()

    def on_click(self, event):
        if self.winner or self.draw:
            return
        width, height = self.canvas.winfo_width(), self.canvas.winfo_height()
        size = min(width, height)
        x0, y0 = (width - size) / 2, (height - size) / 2
        col = int((event.x - x0) * 3 / size) if size else -1
        row = int((event.y - y0) * 3 / size) if size else -1
        if not (0 <= row < 3 and 0 <= col < 3):
            return
        index = row * 3 + col
        if self.board[index] is not None:
            return

        player = self.turn
        self.board[index] = player
        self.queues[player].append(index)
        removed = None
        if len(self.queues[player]) > self.mark_limit:
            removed = self.queues[player].pop(0)
            self.board[removed] = None
        self.moves.append({"player": self.player_names[player], "symbol": player,
                           "placed": index, "disappeared": removed})

        if self.has_won(player):
            self.winner = player
            if player == "X":
                self.x_wins += 1
            else:
                self.o_wins += 1
            self.save_completed_game()
        else:
            self.turn = "O" if player == "X" else "X"
            key = self.position_key()
            if key in self.seen or all(mark is not None for mark in self.board):
                self.draw = True
                self.draws += 1
                self.save_completed_game()
            else:
                self.seen.add(key)
        self.update_ui()

    def has_won(self, player):
        return any(all(self.board[i] == player for i in line) for line in LINES)

    def save_completed_game(self):
        if self.round_saved:
            return
        result = (f"{self.player_names[self.winner]} ({self.winner})" if self.winner else "Draw")
        record = {"completed_at": datetime.now().astimezone().isoformat(timespec="seconds"),
                  "result": result, "winner_symbol": self.winner,
                  "players": self.player_names.copy(), "marks_to_keep": self.mark_limit,
                  "difficulty": self.difficulty, "moves": self.moves.copy()}
        self.recent_games = (self.recent_games + [record])[-10:]
        self.round_saved = True
        try:
            self.records_path.parent.mkdir(parents=True, exist_ok=True)
            self.records_path.write_text(json.dumps(self.recent_games, indent=2), encoding="utf-8")
        except OSError as exc:
            self.save_error = str(exc)

    def update_ui(self):
        if self.winner:
            color = X_COLOR if self.winner == "X" else O_COLOR
            self.status_label.config(text=f"{self.player_names[self.winner]} wins!", fg=color)
            self.turn_pill.config(text="ROUND OVER", bg=color)
        elif self.draw:
            self.status_label.config(text="Repeating position — draw.", fg=TEXT)
            self.turn_pill.config(text="ROUND OVER", bg=GOLD)
        else:
            color = X_COLOR if self.turn == "X" else O_COLOR
            self.status_label.config(text=f"{self.player_names[self.turn]}'s turn", fg=TEXT)
            self.turn_pill.config(text=f"{self.turn}  ·  {self.player_names[self.turn]}", bg=color)
        self.score_x.config(text=f"{self.player_names['X']} (X): {self.x_wins}")
        self.score_o.config(text=f"{self.player_names['O']} (O): {self.o_wins}")
        self.score_draw.config(text=f"{self.draws} draws")
        self.rules_label.config(text=(f"Keep your newest {self.mark_limit} marks. Your next mark removes your oldest. "
                                      f"Three in a row wins. {self.difficulty} mode: " +
                                      ("a dot marks the next disappearing symbol." if self.difficulty == "Easy"
                                       else "no disappearing-mark hint.")))
        if self.recent_games:
            lines = [f"{item.get('result', 'Unknown')}  ·  {item.get('completed_at', '')[:16].replace('T', ' ')}"
                     for item in reversed(self.recent_games[-5:])]
            self.history_label.config(text="\n".join(lines))
        else:
            self.history_label.config(text="Completed rounds will appear here and be saved to Documents.")
        self.draw_board()

    def draw_board(self):
        c = self.canvas
        if not c.winfo_exists():
            return
        c.delete("all")
        width, height = c.winfo_width(), c.winfo_height()
        size = min(width, height) - 16
        if size < 10:
            return
        x0, y0 = (width - size) / 2, (height - size) / 2
        cell = size / 3
        for i in (1, 2):
            x, y = x0 + i * cell, y0 + i * cell
            c.create_line(x, y0 + 7, x, y0 + size - 7, fill=LINE, width=2)
            c.create_line(x0 + 7, y, x0 + size - 7, y, fill=LINE, width=2)
        for i, mark in enumerate(self.board):
            if mark is None:
                continue
            row, col = divmod(i, 3)
            cx, cy = x0 + (col + .5) * cell, y0 + (row + .5) * cell
            color = X_COLOR if mark == "X" else O_COLOR
            r = cell * .23
            if mark == "X":
                c.create_line(cx-r, cy-r, cx+r, cy+r, fill=color, width=8, capstyle="round")
                c.create_line(cx+r, cy-r, cx-r, cy+r, fill=color, width=8, capstyle="round")
            else:
                c.create_oval(cx-r, cy-r, cx+r, cy+r, outline=color, width=8)
        if self.difficulty == "Easy":
            for queue in self.queues.values():
                if queue:
                    row, col = divmod(queue[0], 3)
                    cx, cy = x0 + (col + .5) * cell, y0 + (row + .5) * cell
                    dot = cell * .045
                    c.create_oval(cx + cell*.21 - dot, cy - cell*.31 - dot,
                                  cx + cell*.21 + dot, cy - cell*.31 + dot,
                                  fill=GOLD, outline="")


if __name__ == "__main__":
    root = tk.Tk()
    DisappearingTicTacToe(root)
    root.mainloop()
