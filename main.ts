// Rubik's Cube solver for make.fun bounty rubiks-cube-solver-01-run-20261129.
// Own implementation of Kociemba's two-phase algorithm, written from scratch.
// Input: /input/<id>/cube.txt (54-letter Kociemba facelet string, faces U R F D L B).
// Output: /output/<id>/solution.txt (moves separated by spaces, half-turn metric).
// Deterministic: fixed move order and fixed node budgets, no clock, no randomness.
// Node 22 runs this file directly (erasable TypeScript syntax only).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';
// Move number m = face * 3 + power (0 = quarter turn, 1 = half, 2 = counter-quarter).
const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
const moveFace = (m: number): number => (m / 3) | 0;
// Opposite faces: U<->D, R<->L, F<->B.
const OPP = [3, 4, 5, 0, 1, 2];

// ---- Cubie model (the competition's own cube definition) ----
// Corners URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB; edges UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR.
const BASIC_CP = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6],
];
const BASIC_CO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const BASIC_EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];
const BASIC_EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

type CubeState = { cp: number[]; co: number[]; ep: number[]; eo: number[] };
const solvedState = (): CubeState => ({
  cp: [0, 1, 2, 3, 4, 5, 6, 7],
  co: [0, 0, 0, 0, 0, 0, 0, 0],
  ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
});
const cloneState = (s: CubeState): CubeState => ({ cp: s.cp.slice(), co: s.co.slice(), ep: s.ep.slice(), eo: s.eo.slice() });

// Apply one clockwise quarter turn of face f (0..5) in place.
function quarterTurn(s: CubeState, f: number): void {
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  const p = BASIC_CP[f];
  const o = BASIC_CO[f];
  const q = BASIC_EP[f];
  const r = BASIC_EO[f];
  for (let i = 0; i < 8; i++) { cp[i] = s.cp[p[i]]; co[i] = (s.co[p[i]] + o[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = s.ep[q[i]]; eo[i] = (s.eo[q[i]] + r[i]) % 2; }
  s.cp = cp; s.co = co; s.ep = ep; s.eo = eo;
}
// Apply move m (0..17) in place.
function applyMove(s: CubeState, m: number): void {
  const times = (m % 3) + 1;
  const f = (m / 3) | 0;
  for (let k = 0; k < times; k++) quarterTurn(s, f);
}
function applyMoves(s: CubeState, moves: number[]): void {
  for (const m of moves) applyMove(s, m);
}
function isSolved(s: CubeState): boolean {
  for (let i = 0; i < 8; i++) if (s.cp[i] !== i || s.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (s.ep[i] !== i || s.eo[i] !== 0) return false;
  return true;
}

// ---- Facelet string -> cubie state (Kociemba order U R F D L B) ----
const f = (face: string, n: number): number => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

function fromFacelets(s: string): CubeState | null {
  if (!/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = solvedState();
  const seenC = new Set<number>();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  return c;
}

// ---- Coordinates ----
// twist: co[0..6] base 3 (3^7 = 2187); flip: eo[0..10] base 2 (2^11 = 2048).
function twistOf(co: number[]): number {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + co[i];
  return t;
}
function coFromTwist(t: number): number[] {
  const co = new Array<number>(8);
  let sum = 0;
  for (let i = 0; i < 7; i++) { co[i] = t % 3; sum += co[i]; t = (t / 3) | 0; }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}
function flipOf(eo: number[]): number {
  let t = 0;
  for (let i = 10; i >= 0; i--) t = t * 2 + eo[i];
  return t;
}
function eoFromFlip(t: number): number[] {
  const eo = new Array<number>(12);
  let sum = 0;
  for (let i = 0; i < 11; i++) { eo[i] = t % 2; sum += eo[i]; t = (t / 2) | 0; }
  eo[11] = sum % 2;
  return eo;
}
// Binomial C(n, k), 0 when n < k or k < 0.
function C(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}
// slice combo: positions of the 4 E-slice edges (8..11) among the 12 edge slots, combinadic
// index 0..494, flipped so the solved state is 0 (raw combinadic of solved = 494).
function sliceOf(ep: number[]): number {
  let idx = 0;
  let k = 0;
  for (let i = 0; i < 12; i++) {
    if (ep[i] >= 8) { idx += C(i, k + 1); k++; }
  }
  return 494 - idx;
}
function epFromSlice(idx: number): number[] {
  // Slice edges occupy the decoded positions; other edges fill the rest in order.
  const pos = new Array<number>(4);
  let rest = 494 - idx;
  for (let k = 3; k >= 0; k--) {
    let n = k;
    while (C(n + 1, k + 1) <= rest) n++;
    pos[k] = n;
    rest -= C(n, k + 1);
  }
  const ep = new Array<number>(12);
  const others = [0, 1, 2, 3, 4, 5, 6, 7];
  const slices = [8, 9, 10, 11];
  let oi = 0;
  let si = 0;
  for (let i = 0; i < 12; i++) {
    if (si < 4 && pos[si] === i) { ep[i] = slices[si]; si++; }
    else { ep[i] = others[oi]; oi++; }
  }
  return ep;
}
// Lehmer code of a permutation of 0..n-1.
function permIndex(p: number[]): number {
  let idx = 0;
  const n = p.length;
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) c++;
    idx = idx * (n - i) + c;
  }
  return idx;
}
function permFromIndex(idx: number, n: number): number[] {
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const p = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const f = factorial(n - 1 - i);
    const q = (idx / f) | 0;
    idx -= q * f;
    p[i] = avail.splice(q, 1)[0];
  }
  return p;
}
function factorial(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

// ---- Move tables (computed once at startup) ----
const ALL_MOVES: number[] = [];
for (let m = 0; m < 18; m++) ALL_MOVES.push(m);
// Phase 2 moves: U, U2, U', D, D2, D', R2, L2, F2, B2.
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

function buildMoveTable(size: number, moves: number[], decode: (i: number) => CubeState, encode: (s: CubeState) => number): Int32Array {
  const table = new Int32Array(size * moves.length);
  for (let i = 0; i < size; i++) {
    const base = decode(i);
    for (let j = 0; j < moves.length; j++) {
      const s = cloneState(base);
      applyMove(s, moves[j]);
      table[i * moves.length + j] = encode(s);
    }
  }
  return table;
}

const twistMove = buildMoveTable(2187, ALL_MOVES, (t) => { const s = solvedState(); s.co = coFromTwist(t); return s; }, (s) => twistOf(s.co));
const flipMove = buildMoveTable(2048, ALL_MOVES, (t) => { const s = solvedState(); s.eo = eoFromFlip(t); return s; }, (s) => flipOf(s.eo));
const sliceMove = buildMoveTable(495, ALL_MOVES, (t) => { const s = solvedState(); s.ep = epFromSlice(t); return s; }, (s) => sliceOf(s.ep));
const cpMove = buildMoveTable(40320, P2_MOVES, (t) => { const s = solvedState(); s.cp = permFromIndex(t, 8); return s; }, (s) => permIndex(s.cp));
const epMove = buildMoveTable(40320, P2_MOVES, (t) => { const s = solvedState(); s.ep = permFromIndex(t, 8).concat([8, 9, 10, 11]); return s; }, (s) => permIndex(s.ep.slice(0, 8)));
const slicePermMove = buildMoveTable(24, P2_MOVES, (t) => { const s = solvedState(); const p = permFromIndex(t, 4); s.ep = [0, 1, 2, 3, 4, 5, 6, 7, p[0] + 8, p[1] + 8, p[2] + 8, p[3] + 8]; return s; }, (s) => permIndex(s.ep.slice(8).map((e) => e - 8)));

// ---- Pruning tables (BFS from the solved coordinate) ----
function buildPrune(size: number, moves: number[], table: Int32Array): Int8Array {
  const dist = new Int8Array(size).fill(-1);
  dist[0] = 0;
  let depth = 0;
  let frontier = [0];
  while (frontier.length > 0) {
    depth++;
    const next: number[] = [];
    for (const x of frontier) {
      for (let j = 0; j < moves.length; j++) {
        const y = table[x * moves.length + j];
        if (dist[y] < 0) { dist[y] = depth; next.push(y); }
      }
    }
    frontier = next;
  }
  return dist;
}
const twistPrune = buildPrune(2187, ALL_MOVES, twistMove);
const flipPrune = buildPrune(2048, ALL_MOVES, flipMove);
const slicePrune = buildPrune(495, ALL_MOVES, sliceMove);
const cpPrune = buildPrune(40320, P2_MOVES, cpMove);
const epPrune = buildPrune(40320, P2_MOVES, epMove);
const slicePermPrune = buildPrune(24, P2_MOVES, slicePermMove);

// Combined pruning tables: the pair (a, b) is indexed a * sizeB + b; transitions are
// read on the fly from the single-coordinate move tables, so no big tables are stored.
function buildPrune2(sizeA: number, sizeB: number, moves: number, tableA: Int32Array, tableB: Int32Array): Int8Array {
  const size = sizeA * sizeB;
  const dist = new Int8Array(size).fill(-1);
  dist[0] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const x = queue[head++];
    const d = dist[x] + 1;
    const a = (x / sizeB) | 0;
    const b = x % sizeB;
    for (let j = 0; j < moves; j++) {
      const y = tableA[a * moves + j] * sizeB + tableB[b * moves + j];
      if (dist[y] < 0) { dist[y] = d; queue[tail++] = y; }
    }
  }
  return dist;
}
const twistSlicePrune = buildPrune2(2187, 495, 18, twistMove, sliceMove);
const flipSlicePrune = buildPrune2(2048, 495, 18, flipMove, sliceMove);
const cpSlicePrune = buildPrune2(40320, 24, 10, cpMove, slicePermMove);
const epSlicePrune = buildPrune2(40320, 24, 10, epMove, slicePermMove);

// ---- Phase 1: reach the subgroup (oriented corners/edges, E-slice edges in the slice) ----
type Budget = { nodes: number; cap: number; aborted: boolean };

// DFS for phase-1 solutions of exactly `depth` moves; collects up to `want` solutions.
function phase1Search(
  tw: number, fl: number, sl: number, depth: number, want: number, budget: Budget,
): number[][] {
  const found: number[][] = [];
  const path: number[] = [];
  const dfs = (t: number, f: number, s: number, left: number, prevFace: number): void => {
    if (found.length >= want || budget.aborted) return;
    if (++budget.nodes > budget.cap) { budget.aborted = true; return; }
    if (left === 0) {
      if (t === 0 && f === 0 && s === 0) found.push(path.slice());
      return;
    }
    const h = Math.max(twistSlicePrune[t * 495 + s], flipSlicePrune[f * 495 + s], twistPrune[t], flipPrune[f], slicePrune[s]);
    if (h > left) return;
    for (let j = 0; j < 18; j++) {
      const face = moveFace(j);
      if (face === prevFace) continue;
      // Commuting opposite faces: only allow them in increasing face order.
      if (prevFace >= 0 && face === OPP[prevFace] && face < prevFace) continue;
      path.push(j);
      dfs(
        twistMove[t * 18 + j], flipMove[f * 18 + j], sliceMove[s * 18 + j],
        left - 1, face,
      );
      path.pop();
      if (found.length >= want || budget.aborted) return;
    }
  };
  dfs(tw, fl, sl, depth, -1);
  return found;
}

// ---- Phase 2: solve inside the subgroup with U/D quarter turns and R/L/F/B half turns ----
function phase2Search(
  cp: number, ep: number, sp: number, depth: number, want: number, budget: Budget,
): number[][] {
  const found: number[][] = [];
  const path: number[] = [];
  const dfs = (c: number, e: number, p: number, left: number, prevFace: number): void => {
    if (found.length >= want || budget.aborted) return;
    if (++budget.nodes > budget.cap) { budget.aborted = true; return; }
    if (left === 0) {
      if (c === 0 && e === 0 && p === 0) found.push(path.slice());
      return;
    }
    const h = Math.max(cpSlicePrune[c * 24 + p], epSlicePrune[e * 24 + p], cpPrune[c], epPrune[e], slicePermPrune[p]);
    if (h > left) return;
    for (let j = 0; j < 10; j++) {
      const m = P2_MOVES[j];
      const face = moveFace(m);
      if (face === prevFace) continue;
      if (prevFace >= 0 && face === OPP[prevFace] && face < prevFace) continue;
      path.push(m);
      dfs(cpMove[c * 10 + j], epMove[e * 10 + j], slicePermMove[p * 10 + j], left - 1, face);
      path.pop();
      if (found.length >= want || budget.aborted) return;
    }
  };
  dfs(cp, ep, sp, depth, -1);
  return found;
}

// Node budgets are fixed counts (never the clock), so two runs write identical bytes.
const P1_NODES_PER_DEPTH = 8_000_000;
const P2_NODES_PER_TRY = 8_000_000;
const P1_CANDIDATES = 200;
const MAX_TOTAL = 26;

function solveCube(start: CubeState): number[] | null {
  const tw0 = twistOf(start.co);
  const fl0 = flipOf(start.eo);
  const sl0 = sliceOf(start.ep);
  if (tw0 === 0 && fl0 === 0 && sl0 === 0 && isSolved(start)) return [];
  let best: number[] | null = null;
  for (let d1 = 0; d1 <= 13; d1++) {
    if (best !== null && d1 >= best.length) break;
    const budget1: Budget = { nodes: 0, cap: P1_NODES_PER_DEPTH, aborted: false };
    const p1sols = phase1Search(tw0, fl0, sl0, d1, P1_CANDIDATES, budget1);
    if (p1sols.length === 0) continue;
    for (const p1 of p1sols) {
      if (best !== null && d1 >= best.length) break;
      const mid = cloneState(start);
      applyMoves(mid, p1);
      const cp0 = permIndex(mid.cp);
      const ep0 = permIndex(mid.ep.slice(0, 8));
      const sp0 = permIndex(mid.ep.slice(8).map((e) => e - 8));
      const p2cap = best !== null ? best.length - d1 - 1 : MAX_TOTAL - d1;
      for (let d2 = 0; d2 <= p2cap; d2++) {
        const budget2: Budget = { nodes: 0, cap: P2_NODES_PER_TRY, aborted: false };
        const p2sols = phase2Search(cp0, ep0, sp0, d2, 1, budget2);
        if (p2sols.length > 0) {
          const total = p1.concat(p2sols[0]);
          if (best === null || total.length < best.length) best = total;
          break;
        }
        if (budget2.aborted) break;
      }
    }
    // A solution at or under par + 2 is good enough; keep the remaining wall for other cubes.
    if (best !== null && best.length <= 18) break;
  }
  return best;
}

function main(): void {
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  for (const id of readdirSync(I).sort()) {
    let moves: number[] = [];
    try {
      const text = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
      const cube = fromFacelets(text);
      if (cube !== null) {
        const sol = solveCube(cube);
        if (sol !== null) {
          const check = cloneState(cube);
          applyMoves(check, sol);
          if (isSolved(check)) moves = sol;
        }
      }
    } catch {
      moves = [];
    }
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
  }
}

main();
