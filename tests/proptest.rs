use proptest::prelude::*;
use theseus_sm::{Action, Cell, Direction, Maze, Theseus};

fn any_cell() -> impl Strategy<Value = Cell> {
    (0u8..25).prop_map(|index| Cell::from_index(index).unwrap())
}

proptest! {
    #[test]
    fn any_wall_mask_keeps_the_boundary_closed(h in any::<u32>(), v in any::<u32>()) {
        let maze = Maze::from_masks(h, v);
        for index in 0..25u8 {
            let cell = Cell::from_index(index).unwrap();
            if cell.row() == 0 {
                prop_assert!(maze.has_wall(cell, Direction::North));
            }
            if cell.row() == 4 {
                prop_assert!(maze.has_wall(cell, Direction::South));
            }
            if cell.col() == 0 {
                prop_assert!(maze.has_wall(cell, Direction::West));
            }
            if cell.col() == 4 {
                prop_assert!(maze.has_wall(cell, Direction::East));
            }
        }
    }

    #[test]
    fn random_actions_never_leave_the_board(
        h in any::<u32>(),
        v in any::<u32>(),
        start in any_cell(),
        goal in any_cell(),
        actions in prop::collection::vec(0u8..4, 0..256),
    ) {
        let maze = Maze::from_masks(h, v);
        let mut machine = Theseus::new(maze, start, goal);

        for action in actions {
            let direction = Direction::ALL[action as usize];
            let before = machine.position();
            let result = machine.apply(Action::Move(direction));

            if result.valid {
                if result.moved {
                    prop_assert_eq!(before.neighbor(direction), Some(result.to));
                } else {
                    prop_assert!(result.bumped);
                    prop_assert_eq!(before, result.to);
                }
            }
            prop_assert_eq!(machine.position(), result.to);
        }
    }

    #[test]
    fn state_key_is_clone_stable(h in any::<u32>(), v in any::<u32>(), start in any_cell(), goal in any_cell()) {
        let machine = Theseus::new(Maze::from_masks(h, v), start, goal);
        prop_assert_eq!(machine.state_key(), machine.clone().state_key());
    }
}
