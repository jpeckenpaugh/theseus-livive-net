//! Small Lab scoreboard for one historical layout.
//!
//! Run with `cargo run --example lab` (or
//! `cargo run -p theseus-lab --example lab`).

use theseus_lab::{LabSession, PolicyKind};
use theseus_sm::Cell;

const VIDEO1: &str = include_str!("../../../vendor/TheseusSimProcessing/Theseus/video1.maze");

fn main() {
    let start = Cell::new(0, 0).unwrap();
    let goal = Cell::new(4, 4).unwrap();
    let seed = 42;

    println!("Theseus Lab — video1, start (0,0), goal (4,4)");
    println!("(modern extension — not the 1950 machine)");
    println!();
    println!(
        "{:<22} {:>7} {:>7} {:>6} {:>7} {:>7}",
        "preset", "steps", "moves", "bumps", "solved", "cells"
    );

    for policy in PolicyKind::ALL {
        let mut session =
            LabSession::from_ascii_with_seed(policy, VIDEO1, start, goal, seed).unwrap();
        let summary = session.run(100_000);

        println!(
            "{:<22} {:>7} {:>7} {:>6} {:>7} {:>7}",
            policy.name(),
            summary.steps,
            summary.moves,
            summary.bumps,
            if summary.solved { "yes" } else { "no" },
            summary.unique_cells_visited
        );
    }
}
