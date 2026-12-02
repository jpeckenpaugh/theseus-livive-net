use theseus_sm::{Cell, Maze, Status, Theseus};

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

fn start() -> Cell {
    Cell::new(0, 0).unwrap()
}

fn goal() -> Cell {
    Cell::new(4, 4).unwrap()
}

#[test]
fn historical_layouts_explore_then_follow_memory() {
    for (name, text) in MAZES {
        let maze = Maze::from_ascii(text).unwrap();
        let mut machine = Theseus::new(maze, start(), goal());

        let explore = machine
            .run_autopilot(100_000)
            .unwrap_or_else(|| panic!("{name}: exploration did not reach the goal"));
        assert!(
            explore > 0,
            "{name}: exploration should take at least one step"
        );
        assert_eq!(machine.status(), Status::Solved, "{name}");

        let learned = *machine.memory();
        machine.start_goal_run(start());
        assert_eq!(*machine.memory(), learned, "{name}: memory must persist");

        let goal_steps = machine
            .run_autopilot(10_000)
            .unwrap_or_else(|| panic!("{name}: learned run did not reach the goal"));
        assert_eq!(machine.status(), Status::Solved, "{name}");
        assert!(
            goal_steps < explore,
            "{name}: learned run ({goal_steps}) should beat exploration ({explore})"
        );

        println!("{name}: explore={explore} goal={goal_steps}");
    }
}

#[test]
fn a_new_passage_does_not_break_the_learned_route() {
    let text = include_str!("../vendor/TheseusSimProcessing/Theseus/video1.maze");
    let maze = Maze::from_ascii(text).unwrap();
    let mut machine = Theseus::new(maze, start(), goal());

    let explore = machine.run_autopilot(100_000).unwrap();

    // Open the north wall of (4,1), creating a new route into the bottom row.
    machine.toggle_wall(Cell::new(4, 1).unwrap(), theseus_sm::Direction::North);
    machine.start_goal_run(start());

    let steps = machine
        .run_autopilot(100_000)
        .expect("machine should still reach the goal after a maze edit");
    assert_eq!(machine.status(), Status::Solved);
    assert!(
        steps <= explore,
        "the learned route should still be at least as fast as exploration"
    );
}
