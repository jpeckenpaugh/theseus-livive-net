//! Offline corpus generator and trainer for the Pest Control predictor.
//!
//! Run with:
//!
//! ```sh
//! cargo run --release -p theseus-lab --example train_predictor
//! ```
//!
//! The trainer builds a deterministic arena corpus, fits a 4×18 multinomial
//! logistic regression with L2-regularized cross-entropy, prints the corpus and
//! accuracy, and overwrites `crates/theseus-lab/src/predictor_weights.rs`.
//! Rebuild the crate (and WASM) afterwards.
//!
//! The predictor never sees the arena seed; the seed only varies the fault
//! *realization* while training, so the model learns the condition distribution.

use theseus_lab::{
    feature_vector, Arena, ArenaConfig, FaultKind, FaultMode, FaultSpec, PolicyKind,
    ARENA_STEP_BUDGET, FEATURE_COUNT,
};
use theseus_sm::{Cell, Maze};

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

/// Base seed for the deterministic corpus. Changing it changes the corpus.
const BASE_SEED: u64 = 0x5EED_2026_C0DE_0001;

/// Deterministic loadout samples per (maze, mode).
const LOADOUT_SAMPLES: usize = 150;

/// Arena seeds per loadout. Seeds vary the schedule realization only.
const SEEDS: usize = 8;

/// Fraction of sample indices held out for testing (last fifth).
const TEST_FROM: usize = LOADOUT_SAMPLES * 4 / 5;

/// Training hyperparameters.
const EPOCHS: usize = 2_500;
const LEARNING_RATE: f64 = 0.75;
const L2: f64 = 5e-4;

const VERSION: &str = "pest-1";

const START: Cell = match Cell::new(0, 0) {
    Some(cell) => cell,
    None => panic!("start cell must be valid"),
};
const GOAL: Cell = match Cell::new(4, 4) {
    Some(cell) => cell,
    None => panic!("goal cell must be valid"),
};

const FEATURE_NAMES: [&str; FEATURE_COUNT] = [
    "intercept",
    "maze:getty",
    "maze:trace",
    "maze:video1",
    "maze:video2",
    "maze:video2a",
    "mode:clean",
    "mode:shared",
    "mode:independent",
    "sensor-glitch",
    "faulty-thruster",
    "memory-corruption",
    "bent-whisker",
    "wind-shear",
    "gear-fault",
    "magnet-fault",
    "instability",
    "solar-flare",
];

#[derive(Clone, Copy)]
struct SplitMix64 {
    state: u64,
}

impl SplitMix64 {
    const fn new(seed: u64) -> SplitMix64 {
        SplitMix64 { state: seed }
    }

    fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }
}

fn mix64(value: u64) -> u64 {
    let mut z = value.wrapping_add(0x9E37_79B9_7F4A_7C15);
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^ (z >> 31)
}

fn sample_loadout(rng: &mut SplitMix64) -> Vec<FaultSpec> {
    let mut specs = Vec::with_capacity(9);
    let mut armed = false;
    for kind in FaultKind::ALL {
        // Skew toward off, and keep the solar-flare envelope in the same
        // 0/10/20 vocabulary the UI exposes.
        let choices: &[u8] = if kind == FaultKind::SolarFlare {
            &[0, 0, 0, 10, 20]
        } else {
            &[0, 0, 0, 5, 10, 20]
        };
        let intensity = choices[(rng.next_u64() % choices.len() as u64) as usize];
        if intensity > 0 {
            armed = true;
        }
        specs.push(FaultSpec::new(kind, intensity));
    }

    // A shared/independent run with every fault off is just a clean run; arm
    // one non-flare fault so the sample carries information.
    if !armed {
        let index = (rng.next_u64() % 8) as usize;
        let intensity = if rng.next_u64() & 1 == 0 { 5 } else { 10 };
        specs[index] = FaultSpec::new(FaultKind::ALL[index], intensity);
    }

    specs
}

#[derive(Clone)]
struct Example {
    features: [f64; FEATURE_COUNT],
    label: usize,
}

fn score(weights: &[f64; FEATURE_COUNT], features: &[f64; FEATURE_COUNT]) -> f64 {
    weights
        .iter()
        .zip(features.iter())
        .map(|(weight, feature)| weight * feature)
        .sum()
}

fn softmax4(scores: &[f64; 4]) -> [f64; 4] {
    let max = scores.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let mut out = [0.0; 4];
    let mut total = 0.0;
    for (slot, score) in out.iter_mut().zip(scores.iter()) {
        *slot = (*score - max).exp();
        total += *slot;
    }
    for slot in &mut out {
        *slot /= total;
    }
    out
}

fn train(examples: &[Example]) -> ([[f64; FEATURE_COUNT]; 4], f64) {
    let mut weights = [[0.0; FEATURE_COUNT]; 4];
    let count = examples.len() as f64;

    for _ in 0..EPOCHS {
        let mut gradient = [[0.0; FEATURE_COUNT]; 4];
        for example in examples {
            let mut scores = [0.0; 4];
            for (class, row) in weights.iter().enumerate() {
                scores[class] = score(row, &example.features);
            }
            let probabilities = softmax4(&scores);
            for (class, row) in gradient.iter_mut().enumerate() {
                let expected = if class == example.label { 1.0 } else { 0.0 };
                let delta = probabilities[class] - expected;
                for (feature, slot) in row.iter_mut().enumerate() {
                    *slot += delta * example.features[feature];
                }
            }
        }

        for class in 0..4 {
            for feature in 0..FEATURE_COUNT {
                let value = gradient[class][feature] / count + L2 * weights[class][feature];
                weights[class][feature] -= LEARNING_RATE * value;
            }
        }
    }

    // Report the final mean cross-entropy on the training split.
    let mut loss = 0.0;
    for example in examples {
        let mut scores = [0.0; 4];
        for (class, row) in weights.iter().enumerate() {
            scores[class] = score(row, &example.features);
        }
        let probabilities = softmax4(&scores);
        loss -= probabilities[example.label].max(1e-12).ln();
    }

    (weights, loss / count)
}

fn accuracy(weights: &[[f64; FEATURE_COUNT]; 4], examples: &[Example]) -> f64 {
    if examples.is_empty() {
        return 0.0;
    }
    let mut correct = 0;
    for example in examples {
        let mut best = 0;
        let mut best_score = f64::NEG_INFINITY;
        for (class, row) in weights.iter().enumerate() {
            let value = score(row, &example.features);
            if value > best_score {
                best_score = value;
                best = class;
            }
        }
        if best == example.label {
            correct += 1;
        }
    }
    correct as f64 / examples.len() as f64
}

fn write_weights(weights: &[[f64; FEATURE_COUNT]; 4], samples: u32, test_accuracy: f32) -> String {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/src/predictor_weights.rs");
    let mut out = String::new();
    out.push_str(
        "//! Generated by `cargo run --release -p theseus-lab --example train_predictor`.\n",
    );
    out.push_str("//!\n");
    out.push_str("//! Do not edit by hand. Regenerate with the command above.\n\n");
    out.push_str(&format!(
        "/// Identifies the corpus and feature layout that produced these weights.\n\
         pub const PREDICTOR_VERSION: &str = \"{VERSION}\";\n\n"
    ));
    out.push_str(&format!(
        "/// Number of arena examples used to train the model.\n\
         pub const PREDICTOR_SAMPLES: u32 = {samples};\n\n"
    ));
    out.push_str(&format!(
        "/// Top-1 accuracy on the held-out split.\n\
         pub const PREDICTOR_TEST_ACCURACY: f32 = {test_accuracy:.6};\n\n"
    ));
    out.push_str(
        "/// One weight vector per policy, in [`PolicyKind::ALL`](crate::PolicyKind::ALL)\n\
         /// order. Feature order is documented in [`crate::predictor`].\n\
         pub const WEIGHTS: [[f64; 18]; 4] = [\n",
    );
    for row in weights {
        out.push_str("    [");
        for (index, value) in row.iter().enumerate() {
            if index > 0 {
                out.push_str(", ");
            }
            out.push_str(&format!("{value:.6}"));
        }
        out.push_str("],\n");
    }
    out.push_str("];\n");

    std::fs::write(path, out).expect("write predictor_weights.rs");
    path.to_string()
}

fn main() {
    let mut train_examples = Vec::new();
    let mut test_examples = Vec::new();
    let mut arenas = 0u32;
    let mut skipped = 0u32;

    for (maze_index, (maze_id, maze_text)) in MAZES.iter().enumerate() {
        let maze = Maze::from_ascii(maze_text).expect("vendored maze parses");
        for mode in [FaultMode::Clean, FaultMode::Shared, FaultMode::Independent] {
            for sample in 0..LOADOUT_SAMPLES {
                let loadout_seed = mix64(
                    BASE_SEED
                        ^ (maze_index as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15)
                        ^ (mode as u64).wrapping_mul(0xD6E8_FEB8_6659_FD93)
                        ^ (sample as u64).wrapping_mul(0xA24B_AED4_963E_E407),
                );
                let faults = if mode == FaultMode::Clean {
                    Vec::new()
                } else {
                    let mut rng = SplitMix64::new(loadout_seed);
                    sample_loadout(&mut rng)
                };

                for seed_index in 0..SEEDS {
                    let seed = mix64(
                        loadout_seed
                            ^ (seed_index as u64).wrapping_mul(0x94D0_49BB_1331_11EB)
                            ^ 0xA54F_F53A_5F1D_36F1,
                    );

                    let mut arena = Arena::new(ArenaConfig {
                        maze,
                        start: START,
                        goal: GOAL,
                        seed,
                        mode,
                        faults: faults.clone(),
                        policies: PolicyKind::ALL.to_vec(),
                        step_budget: ARENA_STEP_BUDGET,
                    });
                    arena.run(ARENA_STEP_BUDGET);
                    arenas += 1;

                    let points: Vec<i32> =
                        arena.boards().iter().map(|board| board.points()).collect();
                    let best = points.iter().copied().max().unwrap_or(0);
                    if best == 0 || points.iter().filter(|value| **value == best).count() != 1 {
                        skipped += 1;
                        continue;
                    }
                    let label = points.iter().position(|value| *value == best).unwrap();

                    let features =
                        feature_vector(maze_id, mode.id(), &faults).expect("known condition");
                    let example = Example { features, label };
                    if sample >= TEST_FROM {
                        test_examples.push(example);
                    } else {
                        train_examples.push(example);
                    }
                }
            }
        }
    }

    println!("Pest Control predictor corpus");
    println!("  arenas generated : {arenas}");
    println!(
        "  examples kept    : {}",
        train_examples.len() + test_examples.len()
    );
    println!("  skipped ambiguous: {skipped}");
    println!(
        "  train / test     : {} / {}",
        train_examples.len(),
        test_examples.len()
    );

    let (weights, train_loss) = train(&train_examples);
    let train_accuracy = accuracy(&weights, &train_examples);
    let test_accuracy = accuracy(&weights, &test_examples);

    println!();
    println!(
        "  epochs {EPOCHS} · learning rate {LEARNING_RATE} · L2 {L2} · final train loss {train_loss:.4}"
    );
    println!("  train accuracy   : {:.4}", train_accuracy);
    println!("  test accuracy    : {:.4}", test_accuracy);

    println!();
    println!("  weights by policy (top |weight| features):");
    for (class, policy) in PolicyKind::ALL.iter().enumerate() {
        let mut order: Vec<usize> = (0..FEATURE_COUNT).collect();
        order.sort_by(|a, b| {
            weights[class][*b]
                .abs()
                .partial_cmp(&weights[class][*a].abs())
                .unwrap()
        });
        let top = order
            .iter()
            .take(4)
            .map(|index| format!("{} {:+.3}", FEATURE_NAMES[*index], weights[class][*index]))
            .collect::<Vec<_>>()
            .join(", ");
        println!(
            "    {:<20} intercept {:+.3} · {top}",
            policy.name(),
            weights[class][0]
        );
    }

    let samples = (train_examples.len() + test_examples.len()) as u32;
    let path = write_weights(&weights, samples, test_accuracy as f32);
    println!();
    println!("  wrote {path}");
}
