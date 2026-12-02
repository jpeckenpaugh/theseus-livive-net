use theseus_sm::{Cell, Maze, Theseus};

fn main() {
    let mazes = [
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

    let start = Cell::new(0, 0).unwrap();
    let goal = Cell::new(4, 4).unwrap();

    for (name, text) in mazes {
        let maze = Maze::from_ascii(text).unwrap();
        let mut machine = Theseus::new(maze, start, goal);
        let explore = machine.run_autopilot(100_000);
        let learned = *machine.memory();
        let mut goal_run = None;
        if explore.is_some() {
            machine.start_goal_run(start);
            goal_run = machine.run_autopilot(10_000);
        }
        println!("{name}: explore={explore:?} goal={goal_run:?}");
        println!("  memory: {learned:?}");
    }
}
