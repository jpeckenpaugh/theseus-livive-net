# Theseus (Shannon's Maze-Solving Mouse) — Reference Collection

Collected 2026-12-02. Target: build a simple simulation of Claude Shannon's
1950 relay-based maze-solving mouse ("Theseus", later nicknamed "Mighty Mouse").

> Scope note: Shannon's original was relay hardware, so there is no canonical
> software repo. The projects below range from near-faithful reimplementations
> by the builder of the HNF museum replica to polished but historically loose
> demos.

## 1. Code repositories

### Closest to the real machine

| Repo | Lang / License | Notes |
|---|---|---|
| [raigl/TheseusSimProcessing](https://github.com/raigl/TheseusSimProcessing) | Processing (Java), Unlicense | 2D simulator of the 5x5 maze, editable fences, movable goal, per-cell last-exit arrows, explore/goal modes, save/load. Includes maze layouts transcribed from the Bell Labs film. **Best algorithmic base.** |
| [raigl/TheseusSoftware](https://github.com/raigl/TheseusSoftware) | C++/Arduino, no license | Firmware for the HNF museum replica. `MasterControl.ino` holds the exact state machine: entrance lock, 24-field goal-mode abort, multi-cell goal moves. **Best behavioral reference.** |
| [rupello/theseus](https://github.com/rupello/theseus) ([demo](https://rupello.github.io/theseus/)) | JavaScript/Three.js, no license | Polished 3D browser reconstruction: editable 5x5 walls, relay memory, relay rack and ladder. AI-generated, simplified rules; use for UI/visual inspiration only. |

### Playable / educational (less faithful)

| Repo | Lang / License | Notes |
|---|---|---|
| [NullLabTests/theseus-maze](https://github.com/NullLabTests/theseus-maze) | HTML/JS, no license | Single-file canvas sim, explore + 2nd-run modes, arbitrary maze sizes. DFS stack, not relay memory. |
| [gbacon/theseus-rs](https://github.com/gbacon/theseus-rs) ([demo](https://gbacon.github.io/theseus-rs/)) | Rust/WASM, MIT | Q-learning demo, not Shannon's algorithm. Good as a "then vs now" contrast. |
| [aemkei/theseus](https://github.com/aemkei/theseus) ([demo](https://aem1k.com/theseus/)) | JS, no license | 256-byte maze generator/solver homage. Not a learning simulation. |

### Tangential / incomplete

- [jblevoy/MazeBot](https://github.com/jblevoy/MazeBot) — Python, MIT; CoreXY CNC probe over 11x11 maze, electrical wall sensing.
- [ger-unicamp/MazeSolver-Shannon](https://github.com/ger-unicamp/MazeSolver-Shannon) — C; Pololu 3pi robot with wall memory.
- [mrsofia/shannons-mouse](https://github.com/mrsofia/shannons-mouse) — JS; incomplete.
- [FranciscoCalatrava/Theseus_Mouse](https://github.com/FranciscoCalatrava/Theseus_Mouse) — Python DFS animation; name only.
- [opedrorendeiro/shannons-mouse](https://github.com/opedrorendeiro/shannons-mouse) — C++; incomplete.
- `FrankQixiangGao/Shannon_mouse` — empty repo.

No GitLab/Codeberg implementations found; ecosystem appears GitHub-only.

## 2. Primary sources

- **Shannon, "Presentation of a Maze-Solving Machine"** (1951 Macy Conference, pub. 1952).
  PDF: https://cyberneticzoo.com/wp-content/uploads/2009/12/ShannonsMaze51.pdf
  Local scan: `docs/sources/Shannon-1951-Presentation-of-a-Maze-Solving-Machine.pdf`;
  searchable transcription:
  `docs/sources/transcripts/shannon-1951-presentation-of-a-maze-solving-machine.md`.
  Key detail: ~75 relays; two relays per square storing last exit direction;
  exploration starts by rotating from the stored direction and skipping the
  entrance direction; goal mode follows memory directly; fallback to exploration
  after 24 moves without reaching the goal; no randomness.
- **Popular Science, March 1952** — John Pfeiffer, "This Mouse Is Smarter Than
  You Are." Local scan:
  `docs/sources/Shannon-Maze-Popular-Science-Mar-1952.pdf`; searchable
  transcription:
  `docs/sources/transcripts/popular-science-1952-this-mouse-is-smarter-than-you-are.md`.
- **Bell Labs film (1952)** — https://archive.org/details/1952-claude-shannon-theseus-bell-labs
  and https://www.youtube.com/watch?v=_9_AEVQ_p74
- **MIT Technology Review, "Mighty mouse"** (2018) — https://www.technologyreview.com/2018/12/19/138508/mighty-mouse/
- **Electrical Engineering, July 1952** (reproduced on Cyberneticzoo): 2-inch bar
  magnet mouse, 40 wall slots, 40 programming + 50 memory relays, first learn
  ~1-2 min, solved run 12-15 s, "more than a million million" mazes.
  Archived: http://web.archive.org/web/20260602075607/https://cyberneticzoo.com/mazesolvers/1952-%e2%80%93-theseus-maze-solving-mouse-%e2%80%93-claude-shannon-american/
- **MIT Museum object 2007.030.001** (the original, date made 1952) —
  archived: http://web.archive.org/web/20241226161132/https://mitmuseum.mit.edu/collections/object/2007.030.001
- **Shannon Collected Papers** — https://archive.org/details/claude-shannon-collected-papers

## 3. Hardware replicas

- **HNF Paderborn replica** — https://www.hnf.de/en/permanent-exhibition/exhibition-areas/everything-goes-digital/man-robots-living-with-artificial-intelligence-and-robotics/replica-of-theseus.html
  Built by Rainer Glaschick (concept/software), Gregor Golombek (electronics),
  Volker Morawe (mechanics); three Arduinos instead of relays.
- **historyof.ai wall piece** (2019) — https://historyof.ai/shannon/
  Art/display replica with 3D-printed mouse and vintage telephone relays.

## 4. Simulation spec (from primary sources)

### Maze
- 5x5 cells; reconfigurable walls; goal in any cell; loops allowed.
- Original had ~40 wall slots.

### Memory
- One 2-bit direction (N/E/S/W) per cell = direction the mouse last exited.
- No separate wall bitmask; wall contacts are encoded by changing the exit direction.
- Initial values are arbitrary; HNF firmware starts East, other sims start North.

### Exploration rule
1. Read stored direction `D`.
2. First candidate = rotate 90 degrees from `D`.
3. If candidate equals the direction just entered from, rotate once more (skip immediate backtrack).
4. If blocked, rotate 90 degrees and retry; write each failed direction back.
5. Write chosen exit to memory and move.

Shannon describes counterclockwise; the 1952 article and HNF firmware use
clockwise. Keep turn direction configurable.

### Goal rule
- Follow stored direction; on a wall, rotate 90 degrees and retry, staying in goal mode.
- HNF optimizes with multi-cell moves when consecutive cells share a direction;
  a simple sim can move one cell at a time.

### Forgetting / relearning
- In goal mode, if >24 cell entries occur without reaching the goal, switch to exploration.
- Do not bulk-erase memory; stale vectors bias exploration until overwritten
  (source of the classic A-B-C-D-A loop after moving a wall).
- Power-off or manual reset clears memory.

### Timing
- First solve ~1-2 minutes; learned run 12-15 s (or 18 s per film).
- ~90 relays (40 logic + 50 memory); Shannon's spoken answer said ~75.

### Minimal pseudocode
```text
mem[5][5] = initial direction (e.g. E)
mode = EXPLORE
entry_dir = None
goal_moves = 0

on_enter(cell, from_dir):
    entry_dir = opposite(from_dir)

decide(cell):
    if mode == EXPLORE:
        d = rotate_cw(mem[cell])
        if d == entry_dir:
            d = rotate_cw(d)
        while wall(cell, d):
            mem[cell] = d
            d = rotate_cw(d)
        mem[cell] = d
        move(d)
    else:  # GOAL
        d = mem[cell]
        while wall(cell, d):
            d = rotate_cw(d)
            mem[cell] = d
        move(d)
        goal_moves += 1
        if goal_moves > 24:
            mode = EXPLORE
            goal_moves = 0
```

## 5. Recommended build path

1. Port `raigl/TheseusSimProcessing`'s strategy to a small JS or Python engine.
2. Use the five `.maze` layout files from that repo for historically grounded mazes.
3. Validate the state machine against `raigl/TheseusSoftware` (`findGoal()`).
4. Borrow presentation ideas from `rupello/theseus` (relay rack, ladder, bump animation).

## 6. Dead / unreliable links

- `bell-labs.com/.../Theseus.m4v` — 410 Gone (use Archive.org).
- `hjalli.com/shannon/` — 404; widely cited simulation is no longer available.
- `cyberneticzoo.com` direct pages — 406 to bots; use Wayback copies.
- `mitmuseum.mit.edu/collections/object/2007.030.001` — bot checkpoint; use archived copy.
- `nullabtests.github.io/theseus-maze/` — 404; run `index.html` locally.
- `mrsofia.github.io/shannons-mouse/` — 404.
- `theseus.today` — editorial site, not technical.
