use theseus_sm::{Cell, Direction, Maze, Theseus};

fn reachable(maze: &Maze, start: Cell, goal: Cell) -> bool {
    let mut seen = [false; 25];
    let mut stack = [start; 25];
    let mut len = 1;
    seen[start.index()] = true;
    while len > 0 {
        len -= 1;
        let cell = stack[len];
        if cell == goal {
            return true;
        }
        for dir in Direction::ALL {
            if !maze.has_wall(cell, dir) {
                if let Some(next) = cell.neighbor(dir) {
                    if !seen[next.index()] {
                        seen[next.index()] = true;
                        stack[len] = next;
                        len += 1;
                    }
                }
            }
        }
    }
    false
}

fn main() {
    let mut failures = 0;
    let mut solvable = 0;
    for seed in 0..20_000u32 {
        let mut x = seed.wrapping_mul(0x9E37_79B9);
        let mut next = || {
            x ^= x << 13;
            x ^= x >> 17;
            x ^= x << 5;
            x
        };
        let maze = Maze::from_masks(next(), next());
        let start = Cell::new(0, 0).unwrap();
        let goal = Cell::new(4, 4).unwrap();
        if !reachable(&maze, start, goal) {
            continue;
        }
        solvable += 1;
        let mut machine = Theseus::new(maze, start, goal);
        if machine.run_autopilot(100_000).is_none() {
            failures += 1;
            if failures <= 5 {
                println!(
                    "FAIL seed={seed} h={:#x} v={:#x}",
                    maze.horizontal_mask(),
                    maze.vertical_mask()
                );
            }
        }
    }
    println!("solvable={solvable} failures={failures}");
}
