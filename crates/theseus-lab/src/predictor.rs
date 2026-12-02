//! A small, honest outcome predictor for Pest Control.
//!
//! # What this is
//!
//! A multinomial logistic regression maps a *condition* — maze, fault
//! distribution mode, and fault loadout — to per-policy win probabilities. One
//! weight vector per policy is trained offline against arena results and
//! committed in the crate's generated `predictor_weights` module. Inference is
//! a dot product and a softmax, so it stays cheap, deterministic, and inside the
//! Rust rules layer.
//!
//! # The honesty rule
//!
//! The predictor never receives the run seed. It predicts from
//! `(maze, mode, fault intensities, requested policies)` only. Two runs of the
//! same condition with different seeds are therefore indistinguishable to the
//! model; the seed stays hidden until START, exactly as the betting layer
//! requires. A model that saw the seed could reproduce the deterministic
//! simulator and would be a simulator, not a predictor.
//!
//! # Features (18, fixed order)
//!
//! | Index | Feature |
//! |---|---|
//! | 0 | intercept (`1.0`) |
//! | 1..=5 | maze one-hot: `getty`, `trace`, `video1`, `video2`, `video2a` |
//! | 6..=8 | mode one-hot: `clean`, `shared`, `independent` |
//! | 9..=17 | fault intensities, in [`crate::FaultKind::ALL`] order, `min(intensity / 20, 1)` |
//!
//! In `clean` mode the fault features are forced to zero, because a clean
//! schedule ignores the loadout. Duplicate specs for one fault kind take the
//! maximum intensity.
//!
//! # Scoring
//!
//! For each requested policy `p`, `score_p = w_p · x`. The returned
//! probabilities are `softmax(scores)` over exactly the requested policies.
//! Restricting the request therefore renormalizes the same scores; it is not a
//! separate model.
//!
//! # Limits
//!
//! The model is deliberately tiny. It captures per-maze, per-mode, and
//! per-intensity trends, not interactions between faults. It is a spectator
//! tool: the simulator remains ground truth, and the predictor is judged on how
//! well it anticipates the simulator.

use crate::predictor_weights::{
    PREDICTOR_SAMPLES, PREDICTOR_TEST_ACCURACY, PREDICTOR_VERSION, WEIGHTS,
};
use crate::{FaultSpec, PolicyKind};

/// Number of features in the fixed vector.
pub const FEATURE_COUNT: usize = 18;

/// Maze ids, in one-hot order. These match the WASM preset names.
pub const MAZE_IDS: [&str; 5] = ["getty", "trace", "video1", "video2", "video2a"];

/// Fault distribution modes, in one-hot order.
pub const MODE_IDS: [&str; 3] = ["clean", "shared", "independent"];

/// Build the fixed 18-feature vector for a condition.
///
/// Returns `None` for an unknown maze id or mode. Fault intensities are clamped
/// to `0..=1` after dividing by 20. In `clean` mode the fault block is zeroed.
pub fn feature_vector(
    maze_id: &str,
    mode: &str,
    faults: &[FaultSpec],
) -> Option<[f64; FEATURE_COUNT]> {
    let maze_index = MAZE_IDS.iter().position(|id| *id == maze_id)?;
    let mode_index = MODE_IDS.iter().position(|id| *id == mode)?;

    let mut x = [0.0; FEATURE_COUNT];
    x[0] = 1.0;
    x[1 + maze_index] = 1.0;
    x[6 + mode_index] = 1.0;

    // A clean schedule ignores the loadout, so its fault features are zero.
    if mode_index != 0 {
        let mut intensities = [0u8; 9];
        for spec in faults {
            let index = spec.kind.index();
            intensities[index] = intensities[index].max(spec.intensity);
        }
        for (offset, intensity) in intensities.iter().enumerate() {
            x[9 + offset] = (*intensity as f64 / 20.0).min(1.0);
        }
    }

    Some(x)
}

/// Position of a policy in the fixed weight table.
const fn policy_index(policy: PolicyKind) -> usize {
    match policy {
        PolicyKind::Historical => 0,
        PolicyKind::HistoricalCounterClockwise => 1,
        PolicyKind::RandomOpen => 2,
        PolicyKind::WallFollowerLeft => 3,
    }
}

fn score(weights: &[f64; FEATURE_COUNT], x: &[f64; FEATURE_COUNT]) -> f64 {
    let mut total = 0.0;
    for (weight, feature) in weights.iter().zip(x.iter()) {
        total += weight * feature;
    }
    total
}

/// Predict win probabilities for `policies`, in request order.
///
/// Returns `None` for an unknown maze id or mode. An empty policy list returns
/// an empty vector. The probabilities are a softmax over only the requested
/// policies, so they sum to one for any non-empty request.
pub fn predict_win_probabilities(
    maze_id: &str,
    mode: &str,
    faults: &[FaultSpec],
    policies: &[PolicyKind],
) -> Option<Vec<f32>> {
    let x = feature_vector(maze_id, mode, faults)?;
    if policies.is_empty() {
        return Some(Vec::new());
    }

    let mut scores = Vec::with_capacity(policies.len());
    for policy in policies {
        scores.push(score(&WEIGHTS[policy_index(*policy)], &x));
    }

    let max = scores.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let mut total = 0.0;
    for value in &mut scores {
        *value = (*value - max).exp();
        total += *value;
    }

    Some(
        scores
            .into_iter()
            .map(|value| (value / total) as f32)
            .collect(),
    )
}

/// Small, display-friendly description of the committed model.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PredictorInfo {
    /// Corpus/model version string.
    pub version: &'static str,
    /// Number of arena examples used to train the model.
    pub samples: u32,
    /// Top-1 accuracy on the held-out split.
    pub accuracy: f32,
    /// Policy names, in weight-table order.
    pub policies: [&'static str; 4],
}

impl PredictorInfo {
    /// Serialize to the compact JSON used by the WASM ABI.
    pub fn to_json(&self) -> String {
        let policies = self
            .policies
            .iter()
            .map(|name| format!("\"{name}\""))
            .collect::<Vec<_>>()
            .join(",");
        format!(
            "{{\"version\":\"{}\",\"samples\":{},\"accuracy\":{:.6},\"policies\":[{}]}}",
            self.version, self.samples, self.accuracy, policies
        )
    }
}

/// Metadata for the committed predictor artifact.
pub fn predictor_info() -> PredictorInfo {
    PredictorInfo {
        version: PREDICTOR_VERSION,
        samples: PREDICTOR_SAMPLES,
        accuracy: PREDICTOR_TEST_ACCURACY,
        policies: [
            PolicyKind::Historical.name(),
            PolicyKind::HistoricalCounterClockwise.name(),
            PolicyKind::RandomOpen.name(),
            PolicyKind::WallFollowerLeft.name(),
        ],
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::FaultKind;

    fn all_policies() -> Vec<PolicyKind> {
        PolicyKind::ALL.to_vec()
    }

    fn glitchy() -> Vec<FaultSpec> {
        vec![
            FaultSpec::new(FaultKind::SensorGlitch, 10),
            FaultSpec::new(FaultKind::FaultyThruster, 10),
        ]
    }

    #[test]
    fn feature_vector_has_fixed_layout() {
        let x = feature_vector("video1", "shared", &glitchy()).unwrap();
        assert_eq!(x.len(), FEATURE_COUNT);
        assert_eq!(x[0], 1.0);
        assert_eq!(x[1..6], [0.0, 0.0, 1.0, 0.0, 0.0]);
        assert_eq!(x[6..9], [0.0, 1.0, 0.0]);
        assert_eq!(x[9 + FaultKind::SensorGlitch.index()], 0.5);
        assert_eq!(x[9 + FaultKind::FaultyThruster.index()], 0.5);
    }

    #[test]
    fn clean_mode_ignores_faults() {
        let with_faults = feature_vector("getty", "clean", &glitchy()).unwrap();
        let without = feature_vector("getty", "clean", &[]).unwrap();
        assert_eq!(with_faults, without);
        assert!(with_faults[9..].iter().all(|value| *value == 0.0));
    }

    #[test]
    fn intensities_clamp_at_one() {
        let x = feature_vector(
            "trace",
            "independent",
            &[FaultSpec::new(FaultKind::WindShear, 100)],
        )
        .unwrap();
        assert_eq!(x[9 + FaultKind::WindShear.index()], 1.0);
    }

    #[test]
    fn probabilities_are_normalized() {
        let probabilities =
            predict_win_probabilities("video1", "shared", &glitchy(), &all_policies()).unwrap();
        assert_eq!(probabilities.len(), 4);
        let sum: f32 = probabilities.iter().sum();
        assert!((sum - 1.0).abs() < 1e-5, "sum was {sum}");
        assert!(probabilities
            .iter()
            .all(|value| (0.0..=1.0).contains(value)));
    }

    #[test]
    fn subset_policies_renormalize() {
        let full =
            predict_win_probabilities("video2", "shared", &glitchy(), &all_policies()).unwrap();
        let subset = [PolicyKind::Historical, PolicyKind::RandomOpen];
        let restricted =
            predict_win_probabilities("video2", "shared", &glitchy(), &subset).unwrap();

        let expected_total = full[0] + full[2];
        assert!((restricted[0] - full[0] / expected_total).abs() < 1e-5);
        assert!((restricted[1] - full[2] / expected_total).abs() < 1e-5);
        let sum: f32 = restricted.iter().sum();
        assert!((sum - 1.0).abs() < 1e-5);
    }

    #[test]
    fn unknown_maze_or_mode_returns_none() {
        assert!(predict_win_probabilities("nope", "clean", &[], &all_policies()).is_none());
        assert!(predict_win_probabilities("video1", "adversarial", &[], &all_policies()).is_none());
    }

    #[test]
    fn all_zero_faults_work() {
        let zeros = FaultKind::ALL.map(|kind| FaultSpec::new(kind, 0));
        let probabilities =
            predict_win_probabilities("video2a", "shared", &zeros, &all_policies()).unwrap();
        let sum: f32 = probabilities.iter().sum();
        assert!((sum - 1.0).abs() < 1e-5);
        assert!(probabilities.iter().all(|value| value.is_finite()));
    }

    #[test]
    fn info_serializes_to_json() {
        let json = predictor_info().to_json();
        assert!(json.starts_with('{'));
        assert!(json.contains("\"version\""));
        assert!(json.contains("\"policies\""));
        assert!(json.contains("\"historical-ccw\""));
    }
}
