// INSTRUMENT 03: RESONANCE (Wave & Phase)
// Align crests and troughs until conflicting air currents cancel out.
// - 6x6 grid of wave tiles; every row and column needs 3 crests + 3 troughs.
// - Each row/column has a little oscilloscope that calms as you fill it and goes
//   perfectly flat once the line is balanced.
// - '=' and '×' connectors say whether two neighbouring tiles share a phase.

import { createRNG } from "./rng.js";
import { sound } from "./audio.js";
import { ico } from "./icons.js";
import { controls, hintControl, resetControl, statusLine, tip, undoControl } from "./ui.js";
import { hasPanel, patchPanel } from "./patch.js";
import { reducedMotion } from "./touch.js";

const GRID_SIZE = 6;
const HALF = 3; // 3 Blue (+) and 3 Orange (-) in every row and column

// Shared by every arc, so it is drawn once per panel
const WAVE_DEFS = `
  <svg class="rz-defs" width="0" height="0" aria-hidden="true"><defs>
    <linearGradient id="rz-crest-line" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8fbff"/><stop offset="1" stop-color="#6fb4e0"/></linearGradient>
    <linearGradient id="rz-crest-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fdcf6" stop-opacity="0.55"/><stop offset="1" stop-color="#9fdcf6" stop-opacity="0"/></linearGradient>
    <linearGradient id="rz-trough-line" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff0cf"/><stop offset="1" stop-color="#f2925a"/></linearGradient>
    <linearGradient id="rz-trough-fill" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffb870" stop-opacity="0.55"/><stop offset="1" stop-color="#ffb870" stop-opacity="0"/></linearGradient>
  </defs></svg>`;

const SWELL_MS = 380;

export class ResonanceGame {
  constructor(containerEl, onWinCallback) {
    this.container = containerEl;
    this.onWin = onWinCallback;
    this.seed = "";
    this.solution = [];
    this.locked = [];
    this.hClues = [];
    this.vClues = [];
    this.board = [];
    this.hintHighlights = []; // array of {r, c, isError}
    this.hintMessage = null;
    this.hintIsError = false;
    this.hintCooldownUntil = 0;
    this.hintCooldownTimer = null;
    this.moves = 0;
    this.hintsUsed = 0;
    this.solved = false;
    this.startTime = 0;
    this.lockedRows = new Set();
    this.history = []; // board snapshots for undo
    this.shown = null; // tile values in the last render, to know what to animate
    this.inputMode = "cycle"; // "cycle" | "crest" | "trough"
    this.cellHtml = []; // what each tile looked like in the last render
  }

  pushHistory() {
    this.history.push(this.board.map((row) => [...row]));
    if (this.history.length > 80) this.history.shift();
  }

  undo() {
    if (this.solved || this.history.length === 0) return;
    sound.playClick(380);
    this.board = this.history.pop();
    this.hintHighlights = [];
    this.hintMessage = null;
    this.hintIsError = false;
    this.checkWinCondition();
    this.render();
  }

  loadSeed(seedStr) {
    this.history = [];
    this.shown = null;
    this.inputMode = "cycle";
    this.seed = seedStr;
    this.moves = 0;
    this.hintsUsed = 0;
    this.solved = false;
    this.hintHighlights = [];
    this.hintMessage = null;
    this.hintIsError = false;
    this.hintCooldownUntil = 0;
    if (this.hintCooldownTimer) clearTimeout(this.hintCooldownTimer);
    this.hintCooldownTimer = null;
    this.lockedRows.clear();
    this.startTime = Date.now();

    const puz = this.generatePuzzle(seedStr);
    this.solution = puz.solution;
    this.locked = puz.locked;
    this.hClues = puz.hClues;
    this.vClues = puz.vClues;

    this.board = Array.from({ length: GRID_SIZE }, (_, r) =>
      Array.from({ length: GRID_SIZE }, (_, c) =>
        this.locked[r][c] ? this.solution[r][c] : 0,
      ),
    );

    this.render();
  }

  resetBoard() {
    if (this.solved) return;
    sound.playClick(340);
    this.lockedRows.clear();
    this.history = [];
    this.hintHighlights = [];
    this.hintMessage = null;
    this.hintIsError = false;
    this.board = Array.from({ length: GRID_SIZE }, (_, r) =>
      Array.from({ length: GRID_SIZE }, (_, c) =>
        this.locked[r][c] ? this.solution[r][c] : 0,
      ),
    );
    this.render();
  }

  getValidBalancedLines() {
    const valid = [];
    for (let mask = 0; mask < 1 << GRID_SIZE; mask++) {
      const line = [];
      let sum = 0;
      for (let i = 0; i < GRID_SIZE; i++) {
        const val = mask & (1 << i) ? 1 : -1;
        line.push(val);
        sum += val;
      }
      if (sum !== 0) continue;
      let hasThree = false;
      for (let i = 0; i < GRID_SIZE - 2; i++) {
        if (line[i] === line[i + 1] && line[i + 1] === line[i + 2]) {
          hasThree = true;
          break;
        }
      }
      if (!hasThree) valid.push(line);
    }
    return valid;
  }

  generatePuzzle(seedStr) {
    const rng = createRNG(`RESONANCE_V2_${seedStr}`);
    const validLines = this.getValidBalancedLines();

    let fullGrid = null;

    const buildGrid = (rowIdx, currentRows) => {
      if (rowIdx === GRID_SIZE) {
        for (let c = 0; c < GRID_SIZE; c++) {
          let cSum = 0;
          for (let r = 0; r < GRID_SIZE; r++) cSum += currentRows[r][c];
          if (cSum !== 0) return false;
        }
        fullGrid = currentRows.map((r) => [...r]);
        return true;
      }

      const candidates = rng.shuffle(validLines);
      for (const line of candidates) {
        let ok = true;
        for (let c = 0; c < GRID_SIZE; c++) {
          if (
            rowIdx >= 2 &&
            currentRows[rowIdx - 2][c] === currentRows[rowIdx - 1][c] &&
            currentRows[rowIdx - 1][c] === line[c]
          ) {
            ok = false;
            break;
          }
          let plusCnt = line[c] === 1 ? 1 : 0;
          let minusCnt = line[c] === -1 ? 1 : 0;
          for (let rr = 0; rr < rowIdx; rr++) {
            if (currentRows[rr][c] === 1) plusCnt++;
            else minusCnt++;
          }
          if (plusCnt > HALF || minusCnt > HALF) {
            ok = false;
            break;
          }
        }
        if (ok) {
          currentRows.push(line);
          if (buildGrid(rowIdx + 1, currentRows)) return true;
          currentRows.pop();
        }
      }
      return false;
    };

    buildGrid(0, []);

    const locked = Array.from({ length: GRID_SIZE }, () =>
      Array(GRID_SIZE).fill(false),
    );
    const hClues = Array.from({ length: GRID_SIZE }, () =>
      Array(GRID_SIZE - 1).fill(null),
    );
    const vClues = Array.from({ length: GRID_SIZE - 1 }, () =>
      Array(GRID_SIZE).fill(null),
    );

    const allEdges = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE - 1; c++)
        allEdges.push({ type: "h", r, c });
    }
    for (let r = 0; r < GRID_SIZE - 1; r++) {
      for (let c = 0; c < GRID_SIZE; c++) allEdges.push({ type: "v", r, c });
    }

    const shuffledEdges = rng.shuffle(allEdges);
    for (let i = 0; i < 7; i++) {
      const e = shuffledEdges[i];
      if (e.type === "h") {
        hClues[e.r][e.c] =
          fullGrid[e.r][e.c] === fullGrid[e.r][e.c + 1] ? "=" : "x";
      } else {
        vClues[e.r][e.c] =
          fullGrid[e.r][e.c] === fullGrid[e.r + 1][e.c] ? "=" : "x";
      }
    }

    const allCells = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) allCells.push({ r, c });
    }
    const shuffledCells = rng.shuffle(allCells);
    for (let i = 0; i < 10; i++) {
      locked[shuffledCells[i].r][shuffledCells[i].c] = true;
    }

    let guard = 0;
    while (guard < 20) {
      guard++;
      const solutions = this.countSolutions(
        locked,
        fullGrid,
        hClues,
        vClues,
        2,
      );
      if (solutions.length <= 1) break;

      const alt =
        solutions.find((sol) => !this.gridsEqual(sol, fullGrid)) ||
        solutions[1];
      const diffs = [];
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (alt[r][c] !== fullGrid[r][c] && !locked[r][c]) {
            diffs.push({ r, c });
          }
        }
      }
      if (diffs.length === 0) break;
      const pick = rng.pick(diffs);
      locked[pick.r][pick.c] = true;
    }

    return {
      solution: fullGrid,
      locked,
      hClues,
      vClues,
    };
  }

  gridsEqual(g1, g2) {
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (g1[r][c] !== g2[r][c]) return false;
      }
    }
    return true;
  }

  countSolutions(locked, solutionGrid, hClues, vClues, limit = 2) {
    const validLines = this.getValidBalancedLines();
    const rowCandidates = Array.from({ length: GRID_SIZE }, (_, r) =>
      validLines.filter((line) => {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (locked[r][c] && line[c] !== solutionGrid[r][c]) return false;
        }
        for (let c = 0; c < GRID_SIZE - 1; c++) {
          if (hClues[r][c] === "=" && line[c] !== line[c + 1]) return false;
          if (hClues[r][c] === "x" && line[c] === line[c + 1]) return false;
        }
        return true;
      }),
    );

    const found = [];
    const current = [];

    const search = (r) => {
      if (found.length >= limit) return;
      if (r === GRID_SIZE) {
        for (let c = 0; c < GRID_SIZE; c++) {
          let s = 0;
          for (let rr = 0; rr < GRID_SIZE; rr++) s += current[rr][c];
          if (s !== 0) return;
        }
        found.push(current.map((row) => [...row]));
        return;
      }

      for (const line of rowCandidates[r]) {
        let ok = true;
        if (r >= 1) {
          for (let c = 0; c < GRID_SIZE; c++) {
            const vc = vClues[r - 1][c];
            if (vc === "=" && current[r - 1][c] !== line[c]) {
              ok = false;
              break;
            }
            if (vc === "x" && current[r - 1][c] === line[c]) {
              ok = false;
              break;
            }
          }
        }
        if (!ok) continue;

        if (r >= 2) {
          for (let c = 0; c < GRID_SIZE; c++) {
            if (
              current[r - 2][c] === current[r - 1][c] &&
              current[r - 1][c] === line[c]
            ) {
              ok = false;
              break;
            }
          }
        }
        if (!ok) continue;

        current.push(line);
        search(r + 1);
        current.pop();
        if (found.length >= limit) return;
      }
    };

    search(0);
    return found;
  }

  evaluateState() {
    const conflicts = new Set();
    let filledCount = 0;

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.board[r][c] !== 0) filledCount++;
      }
    }

    // Horizontal 3-in-a-row & clues
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE - 2; c++) {
        const v1 = this.board[r][c],
          v2 = this.board[r][c + 1],
          v3 = this.board[r][c + 2];
        if (v1 !== 0 && v1 === v2 && v2 === v3) {
          conflicts.add(`${r},${c}`);
          conflicts.add(`${r},${c + 1}`);
          conflicts.add(`${r},${c + 2}`);
        }
      }
      for (let c = 0; c < GRID_SIZE - 1; c++) {
        const clue = this.hClues[r][c];
        const v1 = this.board[r][c],
          v2 = this.board[r][c + 1];
        if (clue && v1 !== 0 && v2 !== 0) {
          if ((clue === "=" && v1 !== v2) || (clue === "x" && v1 === v2)) {
            conflicts.add(`${r},${c}`);
            conflicts.add(`${r},${c + 1}`);
          }
        }
      }
    }

    // Vertical 3-in-a-row & clues
    for (let c = 0; c < GRID_SIZE; c++) {
      for (let r = 0; r < GRID_SIZE - 2; r++) {
        const v1 = this.board[r][c],
          v2 = this.board[r + 1][c],
          v3 = this.board[r + 2][c];
        if (v1 !== 0 && v1 === v2 && v2 === v3) {
          conflicts.add(`${r},${c}`);
          conflicts.add(`${r + 1},${c}`);
          conflicts.add(`${r + 2},${c}`);
        }
      }
      for (let r = 0; r < GRID_SIZE - 1; r++) {
        const clue = this.vClues[r][c];
        const v1 = this.board[r][c],
          v2 = this.board[r + 1][c];
        if (clue && v1 !== 0 && v2 !== 0) {
          if ((clue === "=" && v1 !== v2) || (clue === "x" && v1 === v2)) {
            conflicts.add(`${r},${c}`);
            conflicts.add(`${r + 1},${c}`);
          }
        }
      }
    }

    const rowStats = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      let plus = 0,
        minus = 0,
        rowHasConflict = false;
      for (let c = 0; c < GRID_SIZE; c++) {
        const v = this.board[r][c];
        if (v === 1) plus++;
        else if (v === -1) minus++;
        if (conflicts.has(`${r},${c}`)) rowHasConflict = true;
      }
      const isOver = plus > HALF || minus > HALF;
      if (isOver) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (
            (plus > HALF && this.board[r][c] === 1) ||
            (minus > HALF && this.board[r][c] === -1)
          ) {
            conflicts.add(`${r},${c}`);
          }
        }
      }
      const isMatched = plus === HALF && minus === HALF && !rowHasConflict;
      rowStats.push({ plus, minus, isMatched, isOver });
    }

    const colStats = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      let plus = 0,
        minus = 0,
        colHasConflict = false;
      for (let r = 0; r < GRID_SIZE; r++) {
        const v = this.board[r][c];
        if (v === 1) plus++;
        else if (v === -1) minus++;
        if (conflicts.has(`${r},${c}`)) colHasConflict = true;
      }
      const isOver = plus > HALF || minus > HALF;
      if (isOver) {
        for (let r = 0; r < GRID_SIZE; r++) {
          if (
            (plus > HALF && this.board[r][c] === 1) ||
            (minus > HALF && this.board[r][c] === -1)
          ) {
            conflicts.add(`${r},${c}`);
          }
        }
      }
      const isMatched = plus === HALF && minus === HALF && !colHasConflict;
      colStats.push({ plus, minus, isMatched, isOver });
    }

    const isWin =
      conflicts.size === 0 &&
      rowStats.every((s) => s.isMatched) &&
      colStats.every((s) => s.isMatched);

    return { conflicts, rowStats, colStats, filledCount, isWin };
  }

  handleCellClick(r, c, isRightClick = false) {
    if (this.solved || this.locked[r][c]) return;

    this.pushHistory();
    const cur = this.board[r][c];
    if (isRightClick) {
      this.board[r][c] = cur === 0 ? -1 : cur === -1 ? 1 : 0;
    } else if (this.inputMode === "crest") {
      this.board[r][c] = cur === 1 ? 0 : 1;
    } else if (this.inputMode === "trough") {
      this.board[r][c] = cur === -1 ? 0 : -1;
    } else {
      this.board[r][c] = cur === 0 ? 1 : cur === 1 ? -1 : 0;
    }

    this.moves++;
    this.hintHighlights = [];
    this.hintMessage = null;
    this.hintIsError = false;
    sound.playPhaseTone(this.board[r][c]);

    this.checkWinCondition();
    this.render();
  }

  // Click a row or column barometer meter: if 3 of one phase are already placed,
  // gently fill the remaining empty cells in that line with the opposite phase.
  handleMeterClick(type, idx) {
    if (this.solved) return;
    let plus = 0;
    let minus = 0;
    const empties = [];

    if (type === "row") {
      for (let c = 0; c < GRID_SIZE; c++) {
        const v = this.board[idx][c];
        if (v === 1) plus++;
        else if (v === -1) minus++;
        else if (!this.locked[idx][c]) empties.push({ r: idx, c });
      }
    } else {
      for (let r = 0; r < GRID_SIZE; r++) {
        const v = this.board[r][idx];
        if (v === 1) plus++;
        else if (v === -1) minus++;
        else if (!this.locked[r][idx]) empties.push({ r, c: idx });
      }
    }

    if (empties.length === 0) return;
    if (plus !== HALF && minus !== HALF) {
      sound.playClick(300, 0.03);
      return;
    }

    const fillVal = plus === HALF ? -1 : 1;
    this.pushHistory();
    empties.forEach(({ r, c }) => {
      this.board[r][c] = fillVal;
    });
    this.moves++;
    this.hintHighlights = empties.map(({ r, c }) => ({ r, c, isError: false }));
    this.hintIsError = false;
    this.hintMessage = `${type === "row" ? "Row" : "Column"} ${idx + 1} balanced with ${fillVal === 1 ? "sky crests" : "amber troughs"}.`;
    sound.playHarmonicLock(idx);
    this.checkWinCondition();
    this.render();
  }

  checkWinCondition() {
    const state = this.evaluateState();

    state.rowStats.forEach((st, idx) => {
      if (st.isMatched && !this.lockedRows.has(idx)) {
        this.lockedRows.add(idx);
        sound.playHarmonicLock(idx);
      } else if (!st.isMatched) {
        this.lockedRows.delete(idx);
      }
    });

    if (state.isWin && !this.solved) {
      this.solved = true;
      sound.playVictory();
      this.render();
      if (this.onWin) {
        setTimeout(() => this.onWin(this.getShareSummary()), 1600);
      }
      return true;
    }
    return false;
  }

  checkAfterHint() {
    return this.checkWinCondition();
  }

  giveHint() {
    if (this.solved) return;
    if (this.hintCooldownUntil && Date.now() < this.hintCooldownUntil) return;

    this.hintsUsed++;
    this.hintCooldownUntil = Date.now() + 3000;
    this.pushHistory();

    const getPhaseName = (val) => {
      if (val === 1) return 'blue crest';
      return 'amber trough';
    };
    const getPhasePlural = (val) => {
      if (val === 1) return 'blue crests';
      return 'amber troughs';
    };

    // 1. Mistake correction: If player placed a wrong phase, fix it, highlight error, and explain
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (
          !this.locked[r][c] &&
          this.board[r][c] !== 0 &&
          this.board[r][c] !== this.solution[r][c]
        ) {
          const correctVal = this.solution[r][c];
          this.board[r][c] = correctVal;
          this.hintHighlights = [{ r, c, isError: true }];
          this.hintIsError = true;
          this.hintMessage = `Row ${r + 1}, Col ${c + 1}: this one belongs to ${getPhaseName(correctVal)}.`;
          sound.playErrorBuzz();
          this.checkWinCondition();
          this.render();
          return;
        }
      }
    }

    // 2. Line completeness: Look for row or column that already has 3 of one phase
    // 2a. Check rows
    for (let r = 0; r < GRID_SIZE; r++) {
      let plus = 0,
        minus = 0;
      const emptyCols = [];
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.board[r][c] === 1) plus++;
        else if (this.board[r][c] === -1) minus++;
        else emptyCols.push(c);
      }
      if ((plus === HALF || minus === HALF) && emptyCols.length > 0) {
        const fullVal = plus === HALF ? 1 : -1;
        const targetVal = -fullVal;
        emptyCols.forEach((c) => {
          this.board[r][c] = targetVal;
        });
        this.hintHighlights = emptyCols.map((c) => ({ r, c, isError: false }));
        this.hintIsError = false;
        this.hintMessage = `Row ${r + 1}: already has 3 ${getPhasePlural(fullVal)}, so the rest settle as ${getPhaseName(targetVal)}.`;
        sound.playHarmonicLock(r);
        this.checkWinCondition();
        this.render();
        return;
      }
    }

    // 2b. Check columns
    for (let c = 0; c < GRID_SIZE; c++) {
      let plus = 0,
        minus = 0;
      const emptyRows = [];
      for (let r = 0; r < GRID_SIZE; r++) {
        if (this.board[r][c] === 1) plus++;
        else if (this.board[r][c] === -1) minus++;
        else emptyRows.push(r);
      }
      if ((plus === HALF || minus === HALF) && emptyRows.length > 0) {
        const fullVal = plus === HALF ? 1 : -1;
        const targetVal = -fullVal;
        emptyRows.forEach((r) => {
          this.board[r][c] = targetVal;
        });
        this.hintHighlights = emptyRows.map((r) => ({ r, c, isError: false }));
        this.hintIsError = false;
        this.hintMessage = `Col ${c + 1}: already has 3 ${getPhasePlural(fullVal)}, so the rest settle as ${getPhaseName(targetVal)}.`;
        sound.playHarmonicLock(c);
        this.checkWinCondition();
        this.render();
        return;
      }
    }

    // 3. Double adjacent identical phases: No 3 identical allowed in a row or column
    // 3a. Horizontal pairs
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE - 1; c++) {
        const v = this.board[r][c];
        if (v !== 0 && v === this.board[r][c + 1]) {
          const opp = -v;
          if (c + 2 < GRID_SIZE && this.board[r][c + 2] === 0) {
            this.board[r][c + 2] = opp;
            this.hintHighlights = [{ r, c: c + 2, isError: false }];
            this.hintIsError = false;
            this.hintMessage = `Row ${r + 1}, Col ${c + 3}: three alike cannot sit side by side in a row: placed ${getPhaseName(opp)}.`;
            sound.playHarmonicLock(r);
            this.checkWinCondition();
            this.render();
            return;
          }
          if (c - 1 >= 0 && this.board[r][c - 1] === 0) {
            this.board[r][c - 1] = opp;
            this.hintHighlights = [{ r, c: c - 1, isError: false }];
            this.hintIsError = false;
            this.hintMessage = `Row ${r + 1}, Col ${c}: three alike cannot sit side by side in a row: placed ${getPhaseName(opp)}.`;
            sound.playHarmonicLock(r);
            this.checkWinCondition();
            this.render();
            return;
          }
        }
      }
    }

    // 3b. Vertical pairs
    for (let c = 0; c < GRID_SIZE; c++) {
      for (let r = 0; r < GRID_SIZE - 1; r++) {
        const v = this.board[r][c];
        if (v !== 0 && v === this.board[r + 1][c]) {
          const opp = -v;
          if (r + 2 < GRID_SIZE && this.board[r + 2][c] === 0) {
            this.board[r + 2][c] = opp;
            this.hintHighlights = [{ r: r + 2, c, isError: false }];
            this.hintIsError = false;
            this.hintMessage = `Row ${r + 3}, Col ${c + 1}: three alike cannot sit side by side in a column: placed ${getPhaseName(opp)}.`;
            sound.playHarmonicLock(r + 2);
            this.checkWinCondition();
            this.render();
            return;
          }
          if (r - 1 >= 0 && this.board[r - 1][c] === 0) {
            this.board[r - 1][c] = opp;
            this.hintHighlights = [{ r: r - 1, c, isError: false }];
            this.hintIsError = false;
            this.hintMessage = `Row ${r}, Col ${c + 1}: three alike cannot sit side by side in a column: placed ${getPhaseName(opp)}.`;
            sound.playHarmonicLock(r - 1);
            this.checkWinCondition();
            this.render();
            return;
          }
        }
      }
    }

    // 4. Sandwich constraint: A _ A pattern requires middle cell to be opposite
    // 4a. Horizontal sandwich
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE - 2; c++) {
        const v = this.board[r][c];
        if (
          v !== 0 &&
          v === this.board[r][c + 2] &&
          this.board[r][c + 1] === 0
        ) {
          const opp = -v;
          this.board[r][c + 1] = opp;
          this.hintHighlights = [{ r, c: c + 1, isError: false }];
          this.hintIsError = false;
          this.hintMessage = `Row ${r + 1}, Col ${c + 2}: between two alike, a different one belongs: placed ${getPhaseName(opp)}.`;
          sound.playHarmonicLock(r);
          this.checkWinCondition();
          this.render();
          return;
        }
      }
    }

    // 4b. Vertical sandwich
    for (let c = 0; c < GRID_SIZE; c++) {
      for (let r = 0; r < GRID_SIZE - 2; r++) {
        const v = this.board[r][c];
        if (
          v !== 0 &&
          v === this.board[r + 2][c] &&
          this.board[r + 1][c] === 0
        ) {
          const opp = -v;
          this.board[r + 1][c] = opp;
          this.hintHighlights = [{ r: r + 1, c, isError: false }];
          this.hintIsError = false;
          this.hintMessage = `Row ${r + 2}, Col ${c + 1}: between two alike, a different one belongs: placed ${getPhaseName(opp)}.`;
          sound.playHarmonicLock(r + 1);
          this.checkWinCondition();
          this.render();
          return;
        }
      }
    }

    // 5. Links: '=' (same phase) and '×' (opposite phase)
    // 5a. Horizontal clues
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE - 1; c++) {
        const clue = this.hClues[r][c];
        if (!clue) continue;
        const v1 = this.board[r][c];
        const v2 = this.board[r][c + 1];
        const clueDesc = clue === '=' ? "a same-phase link" : "an opposite-phase link";

        if (v1 !== 0 && v2 === 0) {
          const target = clue === '=' ? v1 : -v1;
          this.board[r][c + 1] = target;
          this.hintHighlights = [{ r, c: c + 1, isError: false }];
          this.hintIsError = false;
          this.hintMessage = `Row ${r + 1}, Col ${c + 2}: ${clueDesc} places a ${getPhaseName(target)}.`;
          sound.playHarmonicLock(r);
          this.checkWinCondition();
          this.render();
          return;
        } else if (v2 !== 0 && v1 === 0) {
          const target = clue === '=' ? v2 : -v2;
          this.board[r][c] = target;
          this.hintHighlights = [{ r, c, isError: false }];
          this.hintIsError = false;
          this.hintMessage = `Row ${r + 1}, Col ${c + 1}: ${clueDesc} places a ${getPhaseName(target)}.`;
          sound.playHarmonicLock(r);
          this.checkWinCondition();
          this.render();
          return;
        }
      }
    }

    // 5b. Vertical clues
    for (let r = 0; r < GRID_SIZE - 1; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const clue = this.vClues[r][c];
        if (!clue) continue;
        const v1 = this.board[r][c];
        const v2 = this.board[r + 1][c];
        const clueDesc = clue === '=' ? "a same-phase link" : "an opposite-phase link";

        if (v1 !== 0 && v2 === 0) {
          const target = clue === '=' ? v1 : -v1;
          this.board[r + 1][c] = target;
          this.hintHighlights = [{ r: r + 1, c, isError: false }];
          this.hintIsError = false;
          this.hintMessage = `Row ${r + 2}, Col ${c + 1}: ${clueDesc} places a ${getPhaseName(target)}.`;
          sound.playHarmonicLock(r + 1);
          this.checkWinCondition();
          this.render();
          return;
        } else if (v2 !== 0 && v1 === 0) {
          const target = clue === '=' ? v2 : -v2;
          this.board[r][c] = target;
          this.hintHighlights = [{ r, c, isError: false }];
          this.hintIsError = false;
          this.hintMessage = `Row ${r + 1}, Col ${c + 1}: ${clueDesc} places a ${getPhaseName(target)}.`;
          sound.playHarmonicLock(r);
          this.checkWinCondition();
          this.render();
          return;
        }
      }
    }

    // 6. Contextual Reachable Fallback:
    // If no direct rule fired, find an empty cell in the row or column closest to completion
    let bestCell = null;
    let highestPlacedInLine = -1;

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (!this.locked[r][c] && this.board[r][c] === 0) {
          let rowCount = 0;
          for (let cc = 0; cc < GRID_SIZE; cc++) {
            if (this.board[r][cc] !== 0) rowCount++;
          }
          let colCount = 0;
          for (let rr = 0; rr < GRID_SIZE; rr++) {
            if (this.board[rr][c] !== 0) colCount++;
          }

          const score = Math.max(rowCount, colCount);
          if (score > highestPlacedInLine) {
            highestPlacedInLine = score;
            bestCell = { r, c };
          }
        }
      }
    }

    if (bestCell) {
      const val = this.solution[bestCell.r][bestCell.c];
      this.board[bestCell.r][bestCell.c] = val;
      this.hintHighlights = [{ r: bestCell.r, c: bestCell.c, isError: false }];
      this.hintIsError = false;
      this.hintMessage = `Row ${bestCell.r + 1}, Col ${bestCell.c + 1}: a little light on this one: ${getPhaseName(val)}.`;
      sound.playHarmonicLock(bestCell.r);
      this.checkWinCondition();
      this.render();
      return;
    }

    this.checkWinCondition();
    this.render();
  }

  getShareSummary() {
    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - this.startTime) / 1000),
    );
    const visualCells = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        visualCells.push(this.board[r][c] === 1 ? "blue" : "amber");
      }
    }
    return {
      gameName: "RESONANCE",
      subtitle: "6×6 phase matrix balanced",
      seed: this.seed,
      moves: this.moves,
      hints: this.hintsUsed,
      timeSec: elapsedSec,
      stat1Label: "time",
      stat1Value: `${elapsedSec}s`,
      stat2Label: "moves",
      stat2Value: `${this.moves}`,
      stat3Label: "hints",
      stat3Value: `${this.hintsUsed}`,
      gridCols: 6,
      visualCells,
      metricText: `${this.moves} moves • ${elapsedSec}s`,
      shareArt: "🟦🟧🟦🟧🟦🟧",
    };
  }


  // ------------------------------------------------------------------ rendering

  // Top Atmospheric Interference Chamber:
  // Shows the Sky Crest current (cyan), the Hearth Trough current (amber), and their
  // resultant superposition wave (gold). As lines settle (0 -> 12), the two currents
  // slide into 180-degree phase opposition and the resultant wave flattens into stillness.
  interferenceChamberSvg(state, settled, totalLines) {
    const W = 360;
    const H = 44;
    const mid = 22;
    const ratio = settled / totalLines; // 0..1
    const hasConflict = state.conflicts.size > 0;

    // Phase offset between crest wave and trough wave:
    // starts out of tune (0.9 rad) and locks to exact pi (destructive cancellation) when solved
    const phaseShift = 0.9 + ratio * (Math.PI - 0.9);
    const calm = this.solved ? 0.3 : 1 - ratio * 0.45;
    const sumAmp = this.solved ? 0 : Math.max(0.8, 9 * (1 - ratio * 0.92));

    const strand = (amp, phase) => {
      const pts = [];
      for (let x = 0; x <= W; x += 4) {
        pts.push(`${x},${(mid - amp * calm * Math.sin((x / W) * Math.PI * 6 + phase)).toFixed(1)}`);
      }
      return pts.join(" ");
    };
    // Each current is one bright strand with two faint ones trailing inside it
    const current = (cls, amps, phase) =>
      amps
        .map((amp, i) => `<polyline points="${strand(amp, phase + i * 0.14)}" class="${cls} ${i ? `is-faint-${i}` : ""}" />`)
        .join("");

    const sumPts = [];
    for (let x = 0; x <= W; x += 3) {
      const t = (x / W) * Math.PI * 6;
      const y =
        hasConflict && !this.solved
          ? mid + Math.sin(t * 2.3) * 8 + ((x / 3) % 2 === 0 ? -3.5 : 3.5)
          : mid - sumAmp * Math.sin(t + phaseShift * 0.5);
      sumPts.push(`${x},${y.toFixed(1)}`);
    }

    return `
      <svg viewBox="0 0 ${W} ${H}" class="rz-chamber-svg ${this.solved ? "is-still" : hasConflict ? "is-clash" : ""}" preserveAspectRatio="none">
        ${current("rz-wave-sky", [16, 12, 8], 0)}
        ${current("rz-wave-hearth", [14, 10, 6], phaseShift)}
        <polyline points="${sumPts.join(" ")}" class="rz-wave-sum" />
      </svg>
    `;
  }

  // A tiny oscilloscope + phase pip meter for one row/column:
  //  - unsettled  -> a gentle wave whose height shrinks with every cell you fill
  //  - over quota -> a jagged coral wave (too many crests or too many troughs)
  //  - balanced   -> a perfectly flat, glowing line with end-nodes
  scopeSvg(stat) {
    const filled = stat.plus + stat.minus;
    const empty = GRID_SIZE - filled;
    let cls = "unsettled";
    let d = "";
    const W = 56;
    const mid = 8;

    if (stat.isMatched) {
      cls = "settled";
      d = `M 3 ${mid} L ${W - 3} ${mid}`;
    } else if (stat.isOver) {
      cls = "over";
      const pts = [];
      for (let x = 2; x <= W - 2; x += 4) pts.push(`${x} ${mid + ((x / 4) % 2 === 0 ? -5.5 : 5.5)}`);
      d = "M " + pts.join(" L ");
    } else {
      const amp = 1.3 + 5.2 * (empty / GRID_SIZE);
      const pts = [];
      for (let x = 2; x <= W - 2; x += 2) {
        pts.push(`${x} ${(mid + amp * Math.sin(((x - 2) / (W - 4)) * Math.PI * 4)).toFixed(2)}`);
      }
      d = "M " + pts.join(" L ");
    }

    const nodes = stat.isMatched
      ? `<circle cx="3" cy="${mid}" r="1.8" class="rz-scope-dot"/><circle cx="${W - 3}" cy="${mid}" r="1.8" class="rz-scope-dot"/>`
      : "";

    return `<svg viewBox="0 0 ${W} 16" class="rz-scope ${cls}" preserveAspectRatio="none"><path d="${d}" />${nodes}</svg>`;
  }

  restGlyph() {
    return `<svg viewBox="0 0 40 40" class="rz-empty-svg"><circle cx="20" cy="20" r="1.5" class="rz-dial-pivot" /></svg>`;
  }

  // Crest (+1) and trough (-1) arcs mirror each other around the middle of the tile
  waveGlyph(val, isLocked) {
    const kind = val === 1 ? "crest" : "trough";
    const line =
      val === 1
        ? "M4.5 28C11 28 11.5 11.5 20 11.5C28.5 11.5 29 28 35.5 28"
        : "M4.5 12C11 12 11.5 28.5 20 28.5C28.5 28.5 29 12 35.5 12";
    const echo =
      val === 1
        ? "M10 31C14 31 15 20 20 20C25 20 26 31 30 31"
        : "M10 9C14 9 15 20 20 20C25 20 26 9 30 9";
    // Their own drawing: the arc moves as a finished picture, which phones do for free, and the
    // marks stay put
    const corners = isLocked
      ? `<svg viewBox="0 0 40 40" class="rz-corners"><path d="M4 9V6.5Q4 4 6.5 4H9M31 4H33.5Q36 4 36 6.5V9M36 31V33.5Q36 36 33.5 36H31M9 36H6.5Q4 36 4 33.5V31" /></svg>`
      : "";

    return `
      ${corners}
      <svg viewBox="0 0 40 40" class="rz-wave" data-k="${kind}">
        <g class="rz-arc">
          <path d="${line}Z" fill="url(#rz-${kind}-fill)" />
          <path d="${echo}" class="rz-wave-echo" />
          <path d="${line}" class="rz-wave-main" stroke="url(#rz-${kind}-line)" />
          <circle cx="20" cy="${val === 1 ? 11 : 29}" r="2.6" class="rz-wave-node" />
        </g>
      </svg>
    `;
  }

  // Plays once after a render, and only for what that render changed
  playMotion() {
    const before = this.shown;
    this.shown = this.board.map((row) => [...row]);
    if (!before || reducedMotion()) return;

    const cells = this.panelEl.querySelectorAll(".rz-cell");
    const arcAt = (r, c) => cells[r * GRID_SIZE + c].querySelector(".rz-wave");

    // A new arc swells out of a flat line; switching wave flips it through the middle
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const was = before[r][c];
        const val = this.board[r][c];
        if (val === was || val === 0) continue;
        arcAt(r, c)?.animate(
          [{ transform: `scaleY(${was === 0 ? 0.04 : -1})` }, { transform: "scaleY(1)" }],
          { duration: SWELL_MS, easing: "cubic-bezier(0.3, 1.5, 0.5, 1)" },
        );
      }
    }
  }

  // Brass phase coupler between two adjacent cells ('=' same phase, '×' opposite phase)
  clueBadgeHtml(axis, clue, v1, v2) {
    const eq = clue === "=";
    let stateCls = "";
    if (v1 !== 0 && v2 !== 0) {
      const ok = (eq && v1 === v2) || (!eq && v1 !== v2);
      stateCls = ok ? "is-ok" : "is-bad";
    }
    // Ring and sign share one drawing, so pixel rounding can never push the sign off center
    const sign = eq ? "M6.5 8H13.5M6.5 12H13.5" : "M7 7L13 13M13 7L7 13";
    const title = eq ? "Same phase" : "Opposite phase";
    return `<div class="rz-clue ${axis} ${eq ? "eq" : "opp"} ${stateCls}" title="${title}"><svg viewBox="0 0 20 20" class="rz-clue-svg"><circle cx="10" cy="10" r="9.25" /><path d="${sign}" /></svg></div>`;
  }

  render() {
    const state = this.evaluateState();

    const isCooldown =
      this.hintCooldownUntil && Date.now() < this.hintCooldownUntil;
    const remSec = isCooldown
      ? Math.max(0.1, (this.hintCooldownUntil - Date.now()) / 1000)
      : 0;

    const settled =
      state.rowStats.filter((s) => s.isMatched).length +
      state.colStats.filter((s) => s.isMatched).length;
    const totalLines = GRID_SIZE * 2;
    const hasConflict = state.conflicts.size > 0;

    // Only tiles that differ from the last render are rebuilt, so a full board costs the same as
    // an empty one
    const drawn = hasPanel(this) ? this.cellHtml : [];
    this.cellHtml = [];
    let gridHtml = "";
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const html = this.renderCell(r, c, state);
        const same = drawn[this.cellHtml.length] === html;
        gridHtml += same ? `<div class="rz-cell" data-same></div>` : html;
        this.cellHtml.push(html);
      }
    }

    const fresh = patchPanel(this, `
      <div class="game-panel resonance-panel ${this.solved ? "is-solved" : ""}">
        ${statusLine(
          this.solved
            ? "The air hums in stillness"
            : hasConflict
              ? "Two currents clash"
              : "The restless air",
          `<b>${settled} of ${totalLines} lines calm</b>`,
        )}
        ${WAVE_DEFS}
        <div class="rz-chamber">${this.interferenceChamberSvg(state, settled, totalLines)}</div>

        <div class="rz-stage">
          <div class="rz-board ${this.solved ? "is-still" : ""}" oncontextmenu="return false;">
            ${gridHtml}
          </div>
        </div>

        <div class="mode-row">
            <div class="sonar-mode-pill rz-mode-pill" title="What a tap places">
              <button class="sonar-mode-btn ${this.inputMode === "cycle" ? "active" : ""}" data-mode="cycle" title="Cycle through empty, crest and trough">
                cycle
              </button>
              <button class="sonar-mode-btn ${this.inputMode === "crest" ? "active" : ""}" data-mode="crest" title="Place crests">
                <svg viewBox="0 0 14 10" class="mode-icon"><path d="M 1 8 C 4 1.5, 10 1.5, 13 8" fill="none" stroke="#9bd1e5" stroke-width="2" stroke-linecap="round"/></svg>
                crest
              </button>
              <button class="sonar-mode-btn ${this.inputMode === "trough" ? "active" : ""}" data-mode="trough" title="Place troughs">
                <svg viewBox="0 0 14 10" class="mode-icon"><path d="M 1 2 C 4 8.5, 10 8.5, 13 2" fill="none" stroke="#ffb870" stroke-width="2" stroke-linecap="round"/></svg>
                trough
              </button>
            </div>
        </div>

        ${
          this.hintMessage
            ? `
          <div class="res-hint-banner ${this.hintIsError ? "error" : "active"}" id="res-hint-banner" title="Click to dismiss">
            <span class="res-hint-badge">${this.hintIsError ? ico("ripple") : ico("lantern")}</span>
            <span class="res-hint-text">${this.hintMessage}</span>
          </div>
        `
            : ""
        }

        ${controls(
          undoControl("res-undo-btn", this),
          hintControl("res-hint-btn", this, isCooldown),
          resetControl("res-reset-btn", this),
        )}
        ${tip(`<strong>3 crests and 3 troughs</strong> in every row and column. Never <strong>3 alike</strong> in a row. ${ico("same")} same wave, ${ico("opposite")} opposite wave.`)}
      </div>
    `);

    if (fresh) this.bindPanel(fresh);
    this.playMotion();

    if (this.hintCooldownTimer) clearTimeout(this.hintCooldownTimer);
    if (isCooldown) {
      this.hintCooldownTimer = setTimeout(() => {
        const btn = this.container.querySelector("#res-hint-btn");
        if (btn) btn.classList.remove("cooldown-active");
      }, remSec * 1000);
    }
  }

  // Delegated once per panel: cells and buttons are updated in place between renders
  bindPanel(panel) {
    panel.addEventListener("click", (e) => {
      const cell = e.target.closest(".rz-cell");
      if (cell) return this.handleCellClick(Number(cell.dataset.r), Number(cell.dataset.c), false);

      const mode = e.target.closest(".rz-mode-pill .sonar-mode-btn");
      if (mode) {
        this.inputMode = mode.dataset.mode;
        sound.playClick(460, 0.03);
        return this.render();
      }

      if (e.target.closest("#res-hint-banner")) {
        this.hintMessage = null;
        return this.render();
      }

      const btn = e.target.closest("button");
      if (!btn || btn.disabled) return;
      if (btn.classList.contains("rz-meter")) {
        this.handleMeterClick(btn.dataset.meterType, Number(btn.dataset.meterIdx));
      } else if (btn.id === "res-hint-btn") this.giveHint();
      else if (btn.id === "res-undo-btn") this.undo();
      else if (btn.id === "res-reset-btn") this.resetBoard();
    });

    panel.addEventListener("contextmenu", (e) => {
      const cell = e.target.closest(".rz-cell");
      if (!cell) return;
      e.preventDefault();
      this.handleCellClick(Number(cell.dataset.r), Number(cell.dataset.c), true);
    });
  }

  renderCell(r, c, state) {
    const val = this.board[r][c];
    const isLocked = this.locked[r][c];
    const hasConflict = state.conflicts.has(`${r},${c}`);
    const lineSettled = state.rowStats[r].isMatched || state.colStats[c].isMatched;

    const inner =
      val === 0
        ? this.restGlyph()
        : this.waveGlyph(val, isLocked);

    let hClueHtml = "";
    if (c < GRID_SIZE - 1 && this.hClues[r][c]) {
      hClueHtml = this.clueBadgeHtml("h", this.hClues[r][c], val, this.board[r][c + 1]);
    }
    let vClueHtml = "";
    if (r < GRID_SIZE - 1 && this.vClues[r][c]) {
      vClueHtml = this.clueBadgeHtml("v", this.vClues[r][c], val, this.board[r + 1][c]);
    }

    const hintItem = this.hintHighlights && this.hintHighlights.find((h) => h.r === r && h.c === c);
    const hintClass = hintItem ? (hintItem.isError ? "cell-hint-error" : "cell-hint-glow") : "";

    return `
      <div class="rz-cell ${val === 1 ? "is-crest" : val === -1 ? "is-trough" : "is-empty"} ${isLocked ? "is-locked" : ""} ${hasConflict ? "is-clash" : ""} ${lineSettled ? "in-settled-line" : ""} ${hintClass}"
           style="--z: ${GRID_SIZE * GRID_SIZE - r * GRID_SIZE - c}"
           data-r="${r}" data-c="${c}" title="${isLocked ? "Fixed harmonic anchor" : "Tap to tune wave phase"}">
        ${inner}
        ${hClueHtml}
        ${vClueHtml}
      </div>
    `;
  }
}
