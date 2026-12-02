# Under the table: the Theseus apparatus

Theseus looks like a mouse moving through a maze. In the magnetic version the
mouse is passive: it is a wooden shell containing a bar magnet, riding on three
small brass wheels. The intelligence and the motive power are underneath the
maze floor.

## Cross-section

```text
        visible top
   ┌─────────────────────────────┐
   │  5×5 aluminum maze          │  movable partitions; goal jack
   │  mouse = bar magnet + wheels│  copper whiskers
   ├─────────────────────────────┤  thin metal floor
   │  reed switches under cells  │  one per square; sense mouse position
   │                             │
   │  X–Y carriage               │  rides on a track / gantry
   │    └─ electromagnet         │  grips mouse through the floor
   │       (turns 90°)           │  steers the mouse
   │                             │
   │  two drive motors           │  one north–south, one east–west
   │  lead screws / belt drives  │
   │  centering & limit switches │
   ├─────────────────────────────┤
   │  40 programming relays      │  sequence the search
   │  50 memory relays           │  two per cell: last exit direction
   │  uniselector                │  telephone stepping switch / sequencer
   │  power supply, capacitors   │
   │  bell / lamp circuits       │
   └─────────────────────────────┘
```

## Components

| Component | Location | Function |
|---|---|---|
| Bar magnet | inside the mouse, on top | couples to the electromagnet below |
| Copper whiskers | mouse nose | close a circuit on a partition or the goal |
| Electromagnet | under the floor, on the carriage | holds and steers the mouse through the floor |
| X–Y carriage | under the floor | moves the magnet to any of the 25 squares |
| Two motors | under the floor | one for each axis; drive lead screws or belts |
| Track / lead screws | under the floor | guide the carriage; Figure 8 in the 1951 paper |
| Reed switches | under the 25 squares | signal which square the mouse occupies |
| Centering switches | under the floor | stop the carriage at cell centers |
| Steering/limit switches | under the floor | end-of-travel and direction references |
| 40 programming relays | in the box | sequence turns, advances, bumps, and the timeout |
| 50 memory relays | underside of the maze top / relay bank | two per cell = last exit direction |
| Uniselector | in the box | rotary stepping switch that sequences operations |
| Power supply | in the box | transformers, rectifier, smoothing capacitors |
| Goal bell / lamp | at the goal | ring/latch when the whiskers reach the target |
| Operator panel | outside the box | automatic/manual, step button, N/E/S/W jog, move counter |

## A move, step by step

1. The mouse is placed on a square. Its magnet closes that square's reed switch.
2. The carriage drives the electromagnet to the square underneath.
3. The magnet energizes and grips the mouse's bar magnet through the floor.
4. The magnet rotates 90° to face the chosen direction; the carriage advances.
5. If the whiskers hit a partition, the relay logic records the blocked
   direction, backs the carriage up, rotates to the next direction, and tries
   again.
6. At the goal, the whiskers close the bell circuit; the motors stop and the
   relay memory retains the learned vector field.

## Two machines, easy to conflate

- **1951 sensing-finger machine.** Shannon's paper and Figure 8 show a sensing
  finger moved over the maze by two motors and lead screws. The finger is the
  probe; there is no magnetic mouse.
- **1952 magnetic mouse.** The passive mouse carries a bar magnet; the
  electromagnet and carriage move underneath the floor. The 1952 *Electrical
  Engineering* description gives 40 programming relays, 50 memory relays, two
  small motors, and a 2-inch Alnico bar magnet in the mouse.

The HNF museum replica follows the magnetic arrangement with modern parts: two
stepper motors with spindles (Motor 1 north–south, Motor 2 west–east), per-axis
end contacts and five cell-center contacts, and two orthogonal magnet coils
driven by PWM. The replica team notes that a more faithful mechanical build
would use belt drives and collector motors.

## Where this is implemented in the demo

The browser **X-ray** view fades the maze floor and draws:

- the X–Y gantry and lead-screw hatching,
- the carriage and its two orthogonal coils, rotating with the mouse,
- the reed-switch matrix, with the occupied square lit,
- the 25 memory-relay pairs, with the current cell highlighted,
- a side cutaway of mouse → floor → carriage → relay bank / uniselector / power.

## Sources

- `docs/sources/Shannon-1951-Presentation-of-a-Maze-Solving-Machine.pdf` — Figure 8 and the strategy description.
- `docs/sources/cyberneticzoo-1952-theseus.html` — 1952 *Electrical Engineering* description and Life internals caption.
- `docs/sources/images/Shannon_Maze_1952-x640.jpg` — Shannon with the open case.
- `docs/sources/images/Shannon-Life-p47-x640.jpg`, `-p68`, `-p38` — closed unit, top view, mouse close-up.
- `vendor/TheseusSoftware/ReadMe.md`, `MotorControl/`, `MagnetControl/` — HNF replica mechanics and magnet drive.
- MIT Museum object 2007.030.001 — “plotter-like electromagnet” and relay brain.
