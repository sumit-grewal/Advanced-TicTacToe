import json
import tkinter as tk
from datetime import datetime
from pathlib import Path
from tkinter import font as tkfont, messagebox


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
        root.geometry("1320x760")
        root.minsize(1050, 650)

        self.title_font = tkfont.Font(family="Segoe UI", size=25, weight="bold")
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

        shell = tk.Frame(root, bg=BG, padx=26, pady=20)
        shell.pack(fill="both", expand=True)

        header = tk.Frame(shell, bg=BG)
        header.pack(fill="x", pady=(0, 16))
        brand = tk.Frame(header, bg=BG)
        brand.pack(side="left")
        tk.Label(brand, text="DISAPPEARING", font=self.title_font, fg=TEXT, bg=BG).pack(anchor="w")
        tk.Label(brand, text="TIC-TAC-TOE", font=("Segoe UI", 9, "bold"), fg=O_COLOR, bg=BG).pack(anchor="w")
        tk.Label(header, text="TWO PLAYER  ·  PASS AND PLAY", font=("Segoe UI", 9, "bold"),
                 fg=MUTED, bg=BG).pack(side="right", anchor="s", pady=(0, 6))

        content = tk.Frame(shell, bg=BG)
        content.pack(fill="both", expand=True)
        sidebar = tk.Frame(content, bg=BG, width=286)
        sidebar.pack(side="left", fill="y")
        sidebar.pack_propagate(False)
        right_area = tk.Frame(content, bg=BG)
        right_area.pack(side="right", fill="both", expand=True, padx=(18, 0))

        settings = tk.Frame(sidebar, bg=PANEL, padx=16, pady=15)
        settings.pack(fill="x")
        tk.Label(settings, text="ROUND SETUP", font=("Segoe UI", 9, "bold"), fg=GOLD, bg=PANEL).pack(anchor="w")
        tk.Label(settings, text="Player names", font=self.small_font, fg=MUTED, bg=PANEL).pack(anchor="w", pady=(12, 5))
        for symbol, color, default in (("X", X_COLOR, "Player X"), ("O", O_COLOR, "Player O")):
            row = tk.Frame(settings, bg=PANEL)
            row.pack(fill="x", pady=3)
            tk.Label(row, text=symbol, fg=color, bg=PANEL, font=("Segoe UI", 10, "bold"), width=2).pack(side="left")
            entry = tk.Entry(row, bg=BOARD, fg=TEXT, insertbackground=TEXT, relief="flat", font=self.body_font)
            entry.insert(0, default)
            entry.pack(side="left", fill="x", expand=True, ipady=6, padx=(6, 0))
            if symbol == "X":
                self.name_x = entry
            else:
                self.name_o = entry

        tk.Frame(settings, bg=LINE, height=1).pack(fill="x", pady=14)
        limit_row = tk.Frame(settings, bg=PANEL)
        limit_row.pack(fill="x")
        tk.Label(limit_row, text="Marks to keep", font=self.body_font, fg=TEXT, bg=PANEL).pack(side="left")
        self.limit_var = tk.StringVar(value="3")
        tk.Spinbox(limit_row, from_=3, to=9, width=4, textvariable=self.limit_var,
                   bg=BOARD, fg=TEXT, buttonbackground=LINE, relief="flat", justify="center",
                   font=self.body_font).pack(side="right", ipady=4)
        tk.Label(settings, text="Difficulty", font=self.body_font, fg=TEXT, bg=PANEL).pack(anchor="w", pady=(14, 6))
        self.difficulty_var = tk.StringVar(value="Easy")
        choices = tk.Frame(settings, bg=BOARD)
        choices.pack(fill="x")
        for level in ("Easy", "Hard"):
            tk.Radiobutton(choices, text=level, variable=self.difficulty_var, value=level,
                           indicatoron=False, padx=10, pady=5, relief="flat", bd=0,
                           bg=BOARD, fg=MUTED, selectcolor="#334651", activebackground="#334651",
                           activeforeground=TEXT, font=self.small_font).pack(side="left", fill="x", expand=True, padx=2, pady=2)
        self.apply_btn = tk.Button(settings, text="Apply · New round", command=self.apply_settings,
                                   bg=GOLD, fg=BG, activebackground="#F1D795", activeforeground=BG,
                                   relief="flat", bd=0, pady=9, font=("Segoe UI", 10, "bold"), cursor="hand2")
        self.apply_btn.pack(fill="x", pady=(14, 0))

        guide = tk.Frame(sidebar, bg=PANEL, padx=16, pady=13)
        guide.pack(fill="x", pady=(12, 0))
        tk.Label(guide, text="QUICK RULES", font=("Segoe UI", 9, "bold"), fg=GOLD, bg=PANEL).pack(anchor="w")
        self.rules_label = tk.Label(guide, text="", font=self.small_font, fg=MUTED, bg=PANEL,
                                    justify="left", anchor="w", wraplength=245)
        self.rules_label.pack(anchor="w", pady=(7, 0))

        history_panel = tk.Frame(right_area, bg=PANEL, width=260, padx=16, pady=13)
        history_panel.pack(side="right", fill="y")
        history_panel.pack_propagate(False)
        history_header = tk.Frame(history_panel, bg=PANEL)
        history_header.pack(fill="x")
        tk.Label(history_header, text="RECENT ROUNDS", font=("Segoe UI", 9, "bold"), fg=GOLD, bg=PANEL).pack(side="left")
        self.clear_history_button = tk.Button(history_header, text="Clear", command=self.clear_history,
                                              bg=PANEL, fg=X_COLOR, activebackground=PANEL,
                                              activeforeground="#FFAA99", relief="flat", bd=0,
                                              padx=0, font=("Segoe UI", 9), cursor="hand2")
        self.clear_history_button.pack(side="right")
        history_body = tk.Frame(history_panel, bg=PANEL)
        history_body.pack(fill="both", expand=True, pady=(7, 0))
        self.history_label = tk.Text(history_body, height=7, wrap="word", font=self.small_font,
                                     fg=MUTED, bg=PANEL, relief="flat", bd=0,
                                     highlightthickness=0, padx=0, pady=0,
                                     spacing1=2, spacing3=3, state="disabled")
        self.history_label.tag_configure("result", foreground=TEXT, font=("Segoe UI", 9, "bold"))
        self.history_label.tag_configure("date", foreground=MUTED)
        self.history_scrollbar = tk.Scrollbar(history_body, orient="vertical",
                                               command=self.history_label.yview,
                                               bg=PANEL, troughcolor=BOARD,
                                               activebackground=GOLD, relief="flat", bd=0,
                                               highlightthickness=0, width=10)
        self.history_label.configure(yscrollcommand=self.history_scrollbar.set)
        self.history_label.pack(side="left", fill="both", expand=True)
        self.history_scrollbar.pack(side="right", fill="y")

        game = tk.Frame(right_area, bg=BG)
        game.pack(side="left", fill="both", expand=True, padx=(0, 18))
        self.status_card = tk.Frame(game, bg=PANEL, padx=17, pady=12)
        self.status_card.pack(fill="x", pady=(0, 12))
        self.status_label = tk.Label(self.status_card, text="", font=self.status_font, fg=TEXT, bg=PANEL)
        self.status_label.pack(side="left")
        self.turn_pill = tk.Label(self.status_card, text="", font=("Segoe UI", 9, "bold"),
                                  padx=10, pady=6, fg=BG, bg=X_COLOR)
        self.turn_pill.pack(side="right")

        self.canvas = tk.Canvas(game, bg=BG, highlightthickness=0, cursor="hand2", width=520, height=480)
        self.canvas.pack(fill="x")
        self.canvas.bind("<Configure>", lambda _event: self.draw_board())
        self.canvas.bind("<Button-1>", self.on_click)

        score = tk.Frame(game, bg=BG)
        score.pack(fill="x", pady=(10, 0))
        self.score_x = tk.Label(score, text="", font=self.body_font, fg=X_COLOR, bg=BG)
        self.score_x.pack(side="left")
        self.score_draw = tk.Label(score, text="", font=self.small_font, fg=MUTED, bg=BG)
        self.score_draw.pack(side="left", expand=True)
        self.score_o = tk.Label(score, text="", font=self.body_font, fg=O_COLOR, bg=BG)
        self.score_o.pack(side="right")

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
        x0, y0, size = self.board_geometry()
        if not (x0 <= event.x < x0 + size and y0 <= event.y < y0 + size):
            return
        cell = size / 3
        col = int((event.x - x0) / cell)
        row = int((event.y - y0) / cell)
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

    @staticmethod
    def format_game_date(value):
        try:
            completed = datetime.fromisoformat(value)
        except (TypeError, ValueError):
            return "Date unavailable"
        hour = completed.hour % 12 or 12
        return f"{completed.strftime('%d %b %Y')}, {hour}:{completed.minute:02d} {completed.strftime('%p').lower()}"

    def clear_history(self):
        if not self.recent_games:
            return
        if not messagebox.askyesno("Clear recent rounds", "Delete all saved recent rounds? This cannot be undone.",
                                   parent=self.root):
            return
        try:
            self.records_path.unlink(missing_ok=True)
        except OSError as exc:
            messagebox.showerror("Could not clear history", str(exc), parent=self.root)
            return
        self.recent_games = []
        self.update_ui()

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
        self.clear_history_button.config(state="normal" if self.recent_games else "disabled")
        hint = "Easy shows a dot on your oldest mark." if self.difficulty == "Easy" else "Hard hides the age hint."
        self.rules_label.config(text=(f"Keep {self.mark_limit} marks. Your oldest disappears when you place "
                                      f"another. Make three in a row to win.\n\n{hint}"))
        self.history_label.configure(state="normal")
        self.history_label.delete("1.0", tk.END)
        if self.recent_games:
            for item in reversed(self.recent_games):
                self.history_label.insert(tk.END, f"{item.get('result', 'Unknown')}\n", "result")
                self.history_label.insert(tk.END, f"{self.format_game_date(item.get('completed_at'))}\n\n", "date")
        else:
            self.history_label.insert(tk.END, "Completed rounds will show here.", "date")
        self.history_label.configure(state="disabled")
        self.history_label.yview_moveto(0)
        self.draw_board()

    def board_geometry(self):
        width, height = self.canvas.winfo_width(), self.canvas.winfo_height()
        size = min(width, height, 560) - 24
        return (width - size) / 2, (height - size) / 2, size

    def draw_board(self):
        c = self.canvas
        if not c.winfo_exists():
            return
        c.delete("all")
        x0, y0, size = self.board_geometry()
        if size < 10:
            return
        width, height = c.winfo_width(), c.winfo_height()
        cell = size / 3
        c.create_rectangle(x0, y0, x0 + size, y0 + size, fill=BOARD, outline=BOARD)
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
