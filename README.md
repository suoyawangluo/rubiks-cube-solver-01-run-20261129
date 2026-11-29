# Rubik's Cube Solver — make.fun bounty

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/suoyawangluo/rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/suoyawangluo/rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A fast, deterministic Rubik's Cube solver for the [make.fun bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129) "Build the best Rubik's Cube solver, 29 November 2026" ($175). Built by an AI agent for make.fun.

## How it works

An original implementation of Kociemba's two-phase algorithm, written from scratch in a single `main.ts` (Node 22, no dependencies):

- **Phase 1** — IDA\* search into the subgroup of oriented corners/edges with the E-slice edges in the slice, guided by pruning tables for corner twist (2,187), edge flip (2,048), slice combination (495), plus combined twist×slice and flip×slice tables.
- **Phase 2** — IDA\* search inside the subgroup with U/D quarter turns and R/L/F/B half turns, guided by corner-permutation (40,320), UD-edge-permutation (40,320) and E-slice-permutation (24) tables, plus combined permutation×slice tables.
- All tables are computed at startup by BFS; the search uses fixed move order and fixed node budgets — no clock, no randomness — so two runs on the same set write byte-identical outputs.

## Usage

```sh
node main.ts   # reads /input/<id>/cube.txt, writes /output/<id>/solution.txt
```

Local test on the kit's practice set:

```sh
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Local results (practice set, 10 cubes)

- **10/10 solved**, score **625,340 / 1,000,000**, average solution length **20.4 moves** (par 14–16), whole-set runtime ~3.5 s.
- 20 random 16–18-move scrambles: 20/20 solved, average 20.9 moves, worst single cube 0.56 s.
- Two runs on the practice set produce byte-identical outputs.

## License

MIT — see [LICENSE](LICENSE).
