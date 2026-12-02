use theseus_lab::{LabSession, PolicyKind};
use theseus_sm::{Cell, Maze, Status, Theseus, TurnDirection};

const MAZES: [(&str, &str); 5] = [
    (
        "getty",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/getty.maze"),
    ),
    (
        "trace",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/trace.maze"),
    ),
    (
        "video1",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/video1.maze"),
    ),
    (
        "video2",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/video2.maze"),
    ),
    (
        "video2a",
        include_str!("../../../vendor/TheseusSimProcessing/Theseus/video2a.maze"),
    ),
];

fn start() -> Cell {
    Cell::new(0, 0).unwrap()
}

fn goal() -> Cell {
    Cell::new(4, 4).unwrap()
}

fn assert_matches_autopilot(policy: PolicyKind, turn: TurnDirection, name: &str, text: &str) {
    let maze = Maze::from_ascii(text).unwrap();
    let mut direct = Theseus::with_turn(maze, start(), goal(), turn);
    let mut lab = LabSession::from_ascii(policy, text, start(), goal()).unwrap();

    let mut steps = 0u32;
    loop {
        let direct_result = direct.autopilot_step();
        let lab_tick = lab.tick();

        match (direct_result, lab_tick) {
            (None, None) => break,
            (Some(expected), Some(tick)) => {
                assert_eq!(
                    tick.result, expected,
                    "{name}: StepResult diverged at step {steps}"
                );
                assert_eq!(
                    tick.action, expected.direction,
                    "{name}: action diverged at step {steps}"
                );
                assert_eq!(
                    lab.position(),
                    expected.to,
                    "{name}: lab position diverged at step {steps}"
                );
                steps += 1;
                assert!(steps < 100_000, "{name}: autopilot did not terminate");
            }
            (expected, actual) => panic!(
                "{name}: termination mismatch at step {steps}: direct={expected:?} lab={actual:?}"
            ),
        }
    }

    assert_eq!(
        steps as usize,
        lab.actions().len(),
        "{name}: action log length"
    );
    assert_eq!(lab.position(), direct.position(), "{name}: final position");
    assert_eq!(lab.status(), direct.status(), "{name}: final status");
    assert_eq!(
        lab.solved(),
        direct.status() == Status::Solved,
        "{name}: solved flag"
    );

    let summary = lab.summary();
    assert_eq!(summary.steps, steps, "{name}: summary steps");
    assert_eq!(summary.path_len, summary.moves, "{name}: path_len");
    assert_eq!(summary.actions, lab.actions(), "{name}: summary action log");
}

#[test]
fn historical_lab_wraps_autopilot_on_every_layout() {
    for (name, text) in MAZES {
        assert_matches_autopilot(PolicyKind::Historical, TurnDirection::Clockwise, name, text);
    }
}

#[test]
fn historical_counterclockwise_lab_wraps_autopilot_on_every_layout() {
    for (name, text) in MAZES {
        assert_matches_autopilot(
            PolicyKind::HistoricalCounterClockwise,
            TurnDirection::CounterClockwise,
            name,
            text,
        );
    }
}

#[test]
fn identical_sessions_are_deterministic() {
    let text = include_str!("../../../vendor/TheseusSimProcessing/Theseus/video1.maze");

    for (policy, seed) in [
        (PolicyKind::RandomOpen, 0xC0FF_EE00_1234_5678),
        (PolicyKind::WallFollowerLeft, 0),
        (PolicyKind::Historical, 0),
        (PolicyKind::HistoricalCounterClockwise, 0),
    ] {
        let mut first =
            LabSession::from_ascii_with_seed(policy, text, start(), goal(), seed).unwrap();
        let mut second =
            LabSession::from_ascii_with_seed(policy, text, start(), goal(), seed).unwrap();

        let first_summary = first.run(5_000);
        let second_summary = second.run(5_000);

        assert_eq!(
            first_summary,
            second_summary,
            "{}: summaries diverged",
            policy.name()
        );
        assert_eq!(
            first.actions(),
            second.actions(),
            "{}: action logs diverged",
            policy.name()
        );
        assert_eq!(
            first.seed(),
            second.seed(),
            "{}: replay seed diverged",
            policy.name()
        );
    }
}

#[test]
fn sensor_brains_solve_video1() {
    let text = include_str!("../../../vendor/TheseusSimProcessing/Theseus/video1.maze");

    let mut random =
        LabSession::from_ascii_with_seed(PolicyKind::RandomOpen, text, start(), goal(), 42)
            .unwrap();
    let random_summary = random.run(100_000);
    assert!(random_summary.solved, "random-open did not solve video1");
    assert!(
        random_summary.steps > 0,
        "random-open should take at least one step"
    );
    assert_eq!(random_summary.path_len, random_summary.moves);

    let mut follower =
        LabSession::from_ascii(PolicyKind::WallFollowerLeft, text, start(), goal()).unwrap();
    let follower_summary = follower.run(100_000);
    assert!(
        follower_summary.solved,
        "wall-follower-left did not solve video1"
    );
    assert_eq!(follower_summary.path_len, follower_summary.moves);
}

#[test]
fn action_log_task_ends_at_the_goal() {
    let text = include_str!("../../../vendor/TheseusSimProcessing/Theseus/video1.maze");
    let mut session =
        LabSession::from_ascii(PolicyKind::WallFollowerLeft, text, start(), goal()).unwrap();
    let summary = session.run(100_000);

    assert!(summary.solved);
    assert_eq!(session.position(), goal());
    assert_eq!(summary.actions.len() as u32, summary.steps);
    assert_eq!(
        summary.steps,
        summary.moves + summary.bumps + summary.timeouts
    );
}
