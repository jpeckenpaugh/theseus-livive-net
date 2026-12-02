use theseus_sm::{Cell, Maze, Theseus};

const MAZES: [(&str, &str); 5] = [
    (
        "getty",
        include_str!("../vendor/TheseusSimProcessing/Theseus/getty.maze"),
    ),
    (
        "trace",
        include_str!("../vendor/TheseusSimProcessing/Theseus/trace.maze"),
    ),
    (
        "video1",
        include_str!("../vendor/TheseusSimProcessing/Theseus/video1.maze"),
    ),
    (
        "video2",
        include_str!("../vendor/TheseusSimProcessing/Theseus/video2.maze"),
    ),
    (
        "video2a",
        include_str!("../vendor/TheseusSimProcessing/Theseus/video2a.maze"),
    ),
];

fn main() {
    let start = Cell::new(0, 0).unwrap();
    let goal = Cell::new(4, 4).unwrap();

    println!(
        "{:<8} {:>10} {:>10} {:>10}",
        "maze", "explore", "learned", "random-avg"
    );
    for (name, text) in MAZES {
        let maze = Maze::from_ascii(text).unwrap();

        let mut historical = Theseus::new(maze, start, goal);
        let explore = historical.run_autopilot_summary(100_000).unwrap();

        historical.start_goal_run(start);
        let learned = historical.run_autopilot_summary(10_000).unwrap();

        // Average a deterministic random walker over 32 seeds.
        let mut total = 0u64;
        let mut solved = 0u32;
        for seed in 0..32 {
            let mut random = Theseus::new(maze, start, goal);
            if let Some(run) = random.run_random(seed, 100_000) {
                total += run.steps as u64;
                solved += 1;
            }
        }
        let average = if solved == 0 {
            0
        } else {
            total / solved as u64
        };

        println!(
            "{name:<8} {:>10} {:>10} {:>10}",
            explore.steps, learned.steps, average
        );
    }
}
