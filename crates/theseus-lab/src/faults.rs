//! Deterministic fault primitives for the Lab's "Pest Control" mode.
//!
//! # Fairness contract
//!
//! Every board in an [`Arena`](crate::Arena) is built from a clone of the same
//! maze with the same start, goal, turn direction, memory initialization, step
//! budget, seed, and fault schedule. Only the policy differs.
//!
//! A fault schedule is a pure function of `(seed, mode, board index, tick)`, so
//! a run is replayable from those values alone. There is no clock, no threading,
//! and no hash-map iteration anywhere in the decision path; the engine uses a
//! local SplitMix64 finalizer instead.
//!
//! # Distributions
//!
//! * [`FaultMode::Clean`] produces no events.
//! * [`FaultMode::Shared`] gives every board the same event at the same tick.
//! * [`FaultMode::Independent`] derives a separate stream from `seed` and the
//!   board index. It is fair across many seeds, not within a single run.
//!
//! # Effect choices
//!
//! These are deliberate, documented choices rather than accidents:
//!
//! * **Faulty thruster** drops the commanded decision. The tick is consumed and
//!   the mouse does not move.
//! * **Magnet fault** is decided per event by a deterministic coin: heads is a
//!   grip loss (the commanded decision is dropped), tails is an uncommanded
//!   fire (one extra `Move` after the commanded action).
//! * **Gear fault** is a positioning slip modelled as one extra `Move` in the
//!   direction perpendicular (clockwise) to the commanded step. It is applied
//!   after the commanded action.
//! * **Memory corruption** writes one deterministic `(cell, direction)` pair via
//!   [`Theseus::set_memory`](theseus_sm::Theseus::set_memory) before the
//!   decision is made.
//! * **Wind shear** is a shared world nudge: every board that receives the
//!   event at a tick applies one extra `Move` in the same direction. The
//!   direction is derived from the seed and tick only, not the board index. In
//!   [`FaultMode::Independent`] the event itself is still per-board; only the
//!   nudge direction is common.
//! * **Instability** is decided per event: a missed step (tick consumed) or a
//!   spurious bump (the tick is consumed and a bump is recorded, without a real
//!   move).
//! * **Solar flare** is an envelope, not a per-tick event. It adds a fixed
//!   percentage for the whole run to the effective intensity of the relay and
//!   sensor faults (sensor glitch, bent whisker, memory corruption), capped at
//!   100%.
//!
//! # Historical perception approximation
//!
//! The Historical presets call [`Theseus::autopilot_step`](theseus_sm::Theseus::autopilot_step)
//! directly, so the Lab never builds a [`View`](crate::View) for them and must
//! not mirror the strategy to inject one. For those presets:
//!
//! * a **sensor glitch** is approximated as a lost beat (the tick is consumed
//!   with no movement);
//! * a **bent whisker** has no effect, because there is no `View` to lie to;
//! * gear, magnet, wind, and instability still act through `apply`, which is the
//!   authoritative movement surface.
//!
//! Brain-driven presets receive the real perception faults: a stale `View` for
//! one decision (sensor glitch) or one flipped `View.open` bit (bent whisker).

use theseus_sm::Direction;

/// A physical fault in the Pest Control taxonomy.
#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum FaultKind {
    SensorGlitch,
    FaultyThruster,
    MemoryCorruption,
    BentWhisker,
    WindShear,
    GearFault,
    MagnetFault,
    Instability,
    SolarFlare,
}

impl FaultKind {
    /// Every fault, in canonical display and application order.
    pub const ALL: [FaultKind; 9] = [
        FaultKind::SensorGlitch,
        FaultKind::FaultyThruster,
        FaultKind::MemoryCorruption,
        FaultKind::BentWhisker,
        FaultKind::WindShear,
        FaultKind::GearFault,
        FaultKind::MagnetFault,
        FaultKind::Instability,
        FaultKind::SolarFlare,
    ];

    /// Stable lowercase id used by the JS ABI, URL, and logs.
    pub const fn id(self) -> &'static str {
        match self {
            FaultKind::SensorGlitch => "sensor-glitch",
            FaultKind::FaultyThruster => "faulty-thruster",
            FaultKind::MemoryCorruption => "memory-corruption",
            FaultKind::BentWhisker => "bent-whisker",
            FaultKind::WindShear => "wind-shear",
            FaultKind::GearFault => "gear-fault",
            FaultKind::MagnetFault => "magnet-fault",
            FaultKind::Instability => "instability",
            FaultKind::SolarFlare => "solar-flare",
        }
    }

    /// Parse a stable id.
    pub fn from_id(id: &str) -> Option<FaultKind> {
        FaultKind::ALL.iter().copied().find(|kind| kind.id() == id)
    }

    /// Index in `0..9` for fixed-size flag arrays.
    pub const fn index(self) -> usize {
        self as usize
    }

    /// Whether a solar flare envelope amplifies this fault's intensity.
    pub const fn is_relay_or_sensor(self) -> bool {
        matches!(
            self,
            FaultKind::SensorGlitch | FaultKind::BentWhisker | FaultKind::MemoryCorruption
        )
    }
}

/// One armed fault and its UI intensity, an integer percent in `0..=100`.
///
/// Construct with [`FaultSpec::new`] to clamp the intensity. A zero intensity
/// is "off" but may still be carried in a loadout.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct FaultSpec {
    pub kind: FaultKind,
    pub intensity: u8,
}

impl FaultSpec {
    /// Build a spec, clamping `intensity` to `0..=100`.
    pub const fn new(kind: FaultKind, intensity: u8) -> FaultSpec {
        FaultSpec {
            kind,
            intensity: if intensity > 100 { 100 } else { intensity },
        }
    }

    /// Effective intensity including a solar-flare envelope.
    pub const fn effective_intensity(self, flare: u8) -> u8 {
        if self.kind.is_relay_or_sensor() {
            let boosted = self.intensity as u16 + flare as u16;
            if boosted > 100 {
                100
            } else {
                boosted as u8
            }
        } else {
            self.intensity
        }
    }
}

/// Parse a `"sensor-glitch:10,faulty-thruster:10"` loadout.
///
/// Each entry is `id` or `id:intensity`. An omitted intensity means zero (off).
/// Unknown ids and malformed percentages are errors.
pub fn parse_faults_csv(text: &str) -> Result<Vec<FaultSpec>, String> {
    let mut specs = Vec::new();
    for entry in text.split(',') {
        let entry = entry.trim();
        if entry.is_empty() {
            continue;
        }
        let (id, intensity) = match entry.split_once(':') {
            Some((id, value)) => {
                let value = value.trim();
                let parsed: u16 = value
                    .parse()
                    .map_err(|_| format!("bad fault intensity '{value}' for '{id}'"))?;
                if parsed > 100 {
                    return Err(format!(
                        "fault intensity for '{id}' must be 0..=100, got {parsed}"
                    ));
                }
                (id.trim(), parsed as u8)
            }
            None => (entry, 0),
        };
        let kind = FaultKind::from_id(id).ok_or_else(|| format!("unknown fault '{id}'"))?;
        specs.push(FaultSpec::new(kind, intensity));
    }
    Ok(specs)
}

/// How a fault schedule is distributed across boards.
#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum FaultMode {
    /// No events. The clean-sky baseline.
    Clean,
    /// Same event ticks and kinds on every board.
    Shared,
    /// A separate stream per board, derived from `seed + board index`.
    Independent,
}

impl FaultMode {
    /// Every mode, in display order.
    pub const ALL: [FaultMode; 3] = [
        FaultMode::Clean,
        FaultMode::Shared,
        FaultMode::Independent,
    ];

    /// Stable lowercase id for the JS ABI.
    pub const fn id(self) -> &'static str {
        match self {
            FaultMode::Clean => "clean",
            FaultMode::Shared => "shared",
            FaultMode::Independent => "independent",
        }
    }

    /// Parse a stable id.
    pub fn from_id(id: &str) -> Option<FaultMode> {
        FaultMode::ALL.iter().copied().find(|mode| mode.id() == id)
    }
}

/// A deterministic fault schedule.
///
/// The schedule is stateless: [`FaultSchedule::events_for`] derives the events
/// for a board and tick directly from the seed. Shared schedules ignore the
/// board index entirely, which is what guarantees the identical timeline.
#[derive(Clone, Debug)]
pub struct FaultSchedule {
    mode: FaultMode,
    seed: u64,
    specs: Vec<FaultSpec>,
}

impl FaultSchedule {
    /// Build a schedule. Zero-intensity specs are dropped; clean mode keeps no
    /// specs at all.
    pub fn new(mode: FaultMode, seed: u64, specs: Vec<FaultSpec>) -> FaultSchedule {
        let specs = if mode == FaultMode::Clean {
            Vec::new()
        } else {
            specs
                .into_iter()
                .filter(|spec| spec.intensity > 0)
                .collect()
        };
        FaultSchedule { mode, seed, specs }
    }

    /// Distribution mode.
    pub const fn mode(&self) -> FaultMode {
        self.mode
    }

    /// Schedule seed. Put this in the URL and the replay log.
    pub const fn seed(&self) -> u64 {
        self.seed
    }

    /// Armed, non-zero specs.
    pub fn specs(&self) -> &[FaultSpec] {
        &self.specs
    }

    /// Whether the schedule can ever fire a per-tick event. A solar-flare-only
    /// loadout is empty in this sense: it amplifies other faults but is not one.
    pub fn is_empty(&self) -> bool {
        !self
            .specs
            .iter()
            .any(|spec| spec.kind != FaultKind::SolarFlare && spec.intensity > 0)
    }

    /// Solar-flare envelope strength: the sum of every flare spec, capped at
    /// 100.
    pub fn flare(&self) -> u8 {
        let mut total = 0u16;
        for spec in &self.specs {
            if spec.kind == FaultKind::SolarFlare {
                total += spec.intensity as u16;
            }
        }
        if total > 100 {
            100
        } else {
            total as u8
        }
    }

    /// Events for one board at one tick, in spec order.
    pub fn events_for(&self, board_index: usize, tick: u32) -> Vec<FaultKind> {
        if self.mode == FaultMode::Clean {
            return Vec::new();
        }

        let base = match self.mode {
            FaultMode::Clean => return Vec::new(),
            FaultMode::Shared => self.seed,
            FaultMode::Independent => {
                self.seed ^ mix64((board_index as u64).wrapping_add(1))
            }
        };

        let flare = self.flare();
        let tick_part = (tick as u64).wrapping_mul(0xD6E8_FEB8_6659_FD93);
        let mut occurrences = [0u64; 9];
        let mut events = Vec::new();
        for spec in &self.specs {
            if spec.kind == FaultKind::SolarFlare {
                continue;
            }
            let effective = spec.effective_intensity(flare);
            if effective == 0 {
                continue;
            }
            // Salt by kind and duplicate ordinal, not list position, so adding
            // an OFF spec or reordering the loadout cannot perturb a schedule.
            let kind_index = spec.kind.index();
            let occurrence = occurrences[kind_index];
            occurrences[kind_index] += 1;
            let spec_part = mix64(
                (kind_index as u64)
                    .wrapping_mul(0xA24B_AED4_963E_E407)
                    ^ occurrence.wrapping_mul(0x9E37_79B9_7F4A_7C15),
            );
            let roll = mix64(base ^ tick_part ^ spec_part) % 100;
            if roll < effective as u64 {
                events.push(spec.kind);
            }
        }
        events
    }
}

/// Local SplitMix64 finalizer. The core's generator is private, so the Lab
/// carries its own deterministic mixer.
pub(crate) const fn mix64(value: u64) -> u64 {
    let mut z = value.wrapping_add(0x9E37_79B9_7F4A_7C15);
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^ (z >> 31)
}

/// Derive a deterministic word for a fault effect.
///
/// `board = 0` is used by shared world effects such as wind shear.
pub(crate) fn effect_hash(run_seed: u64, board: u32, tick: u32, salt: u64) -> u64 {
    mix64(
        run_seed
            ^ (board as u64)
                .wrapping_add(1)
                .wrapping_mul(0x9E37_79B9_7F4A_7C15)
            ^ (tick as u64).wrapping_mul(0xD6E8_FEB8_6659_FD93)
            ^ salt,
    )
}

/// A direction from the low bits of a hash.
pub(crate) fn direction_from_hash(hash: u64) -> Direction {
    Direction::ALL[(hash % 4) as usize]
}

/// One entry in a board's readable fault log.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct FaultEvent {
    /// Zero-based arena tick on which the fault fired.
    pub tick: u32,
    /// Which fault fired.
    pub kind: FaultKind,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_round_trip() {
        for kind in FaultKind::ALL {
            assert_eq!(FaultKind::from_id(kind.id()), Some(kind));
        }
        for mode in FaultMode::ALL {
            assert_eq!(FaultMode::from_id(mode.id()), Some(mode));
        }
    }

    #[test]
    fn parses_csv_with_defaults_and_errors() {
        let specs = parse_faults_csv("sensor-glitch:10, faulty-thruster:10,,bent-whisker").unwrap();
        assert_eq!(
            specs,
            vec![
                FaultSpec::new(FaultKind::SensorGlitch, 10),
                FaultSpec::new(FaultKind::FaultyThruster, 10),
                FaultSpec::new(FaultKind::BentWhisker, 0),
            ]
        );
        assert!(parse_faults_csv("nope:10").is_err());
        assert!(parse_faults_csv("sensor-glitch:101").is_err());
        assert!(parse_faults_csv("sensor-glitch:abc").is_err());
        assert!(parse_faults_csv("").unwrap().is_empty());
    }

    #[test]
    fn intensity_is_clamped() {
        assert_eq!(FaultSpec::new(FaultKind::WindShear, 200).intensity, 100);
        assert_eq!(FaultSpec::new(FaultKind::WindShear, 0).intensity, 0);
    }

    #[test]
    fn clean_schedule_never_fires() {
        let schedule = FaultSchedule::new(
            FaultMode::Clean,
            7,
            vec![FaultSpec::new(FaultKind::SensorGlitch, 100)],
        );
        assert!(schedule.is_empty());
        for tick in 0..200 {
            assert!(schedule.events_for(0, tick).is_empty());
        }
    }

    #[test]
    fn shared_schedule_is_identical_across_boards() {
        let schedule = FaultSchedule::new(
            FaultMode::Shared,
            0xC0FFEE,
            vec![
                FaultSpec::new(FaultKind::SensorGlitch, 20),
                FaultSpec::new(FaultKind::FaultyThruster, 20),
                FaultSpec::new(FaultKind::WindShear, 10),
            ],
        );
        let mut fired = 0;
        for tick in 0..500 {
            let a = schedule.events_for(0, tick);
            let b = schedule.events_for(3, tick);
            assert_eq!(a, b);
            if !a.is_empty() {
                fired += 1;
            }
        }
        assert!(fired > 0, "shared schedule should fire sometimes");
    }

    #[test]
    fn independent_schedules_differ_by_board() {
        let schedule = FaultSchedule::new(
            FaultMode::Independent,
            12345,
            vec![
                FaultSpec::new(FaultKind::SensorGlitch, 20),
                FaultSpec::new(FaultKind::FaultyThruster, 20),
            ],
        );
        let mut differences = 0;
        for tick in 0..500 {
            if schedule.events_for(0, tick) != schedule.events_for(1, tick) {
                differences += 1;
            }
        }
        assert!(differences > 0, "independent streams should diverge");
    }

    #[test]
    fn schedules_are_reproducible() {
        let specs = vec![
            FaultSpec::new(FaultKind::GearFault, 30),
            FaultSpec::new(FaultKind::MemoryCorruption, 15),
        ];
        let a = FaultSchedule::new(FaultMode::Independent, 99, specs.clone());
        let b = FaultSchedule::new(FaultMode::Independent, 99, specs);
        for tick in 0..300 {
            assert_eq!(a.events_for(2, tick), b.events_for(2, tick));
        }
    }

    #[test]
    fn solar_flare_alone_is_an_empty_tick_schedule() {
        let schedule = FaultSchedule::new(
            FaultMode::Shared,
            5,
            vec![FaultSpec::new(FaultKind::SolarFlare, 50)],
        );
        assert!(schedule.is_empty());
        assert_eq!(schedule.flare(), 50);
        for tick in 0..100 {
            assert!(schedule.events_for(0, tick).is_empty());
        }
    }

    #[test]
    fn adding_an_off_spec_does_not_change_the_schedule() {
        let base = vec![
            FaultSpec::new(FaultKind::SensorGlitch, 20),
            FaultSpec::new(FaultKind::GearFault, 20),
        ];
        let mut with_off = base.clone();
        with_off.insert(0, FaultSpec::new(FaultKind::BentWhisker, 0));
        let a = FaultSchedule::new(FaultMode::Shared, 77, base);
        let b = FaultSchedule::new(FaultMode::Shared, 77, with_off);
        for tick in 0..300 {
            assert_eq!(a.events_for(0, tick), b.events_for(0, tick));
        }
    }

    #[test]
    fn solar_flare_raises_relay_and_sensor_intensity_only() {
        let schedule = FaultSchedule::new(
            FaultMode::Shared,
            1,
            vec![
                FaultSpec::new(FaultKind::SolarFlare, 25),
                FaultSpec::new(FaultKind::SensorGlitch, 10),
                FaultSpec::new(FaultKind::GearFault, 10),
            ],
        );
        assert_eq!(schedule.flare(), 25);
        let specs = schedule.specs();
        assert_eq!(specs[0].effective_intensity(25), 25);
        assert_eq!(specs[1].effective_intensity(25), 35);
        assert_eq!(specs[2].effective_intensity(25), 10);
    }
}
