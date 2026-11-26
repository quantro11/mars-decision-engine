// The Ignorance Atlas — pure, DOM-free core. Unit-tested in tests/ignorance.test.js.
//
// Conventional maps render what is known. This module renders knowledge gaps as a
// first-class layer. Each cell carries one of three Rumsfeld states:
//   KNOWN          (0) we measured it            -> green
//   KNOWN_UNKNOWN  (1) we know we lack data      -> amber  ("known gap")
//   UNKNOWN_UNKNOWN(2) we do not know we lack it -> black  ("blind spot")
//
// The system's output is not a point estimate but a coverage fraction with a
// Wilson 95% confidence band, plus a routing hint that sends sensors to the
// blackest cells. Nothing here is operational software: it is a research aid,
// and every decision remains with the human operator.
//
// Reuses the existing engine's deterministic RNG and Wilson interval so the
// statistics stay consistent with scoring.js / storm.js.
(function (global) {
  'use strict';

  const S = global.SCORING ||
    (typeof require === 'function' ? require('./scoring.js').SCORING : null);
  if (!S || typeof S.wilson95CI !== 'function' || typeof S.mulberry32 !== 'function') {
    throw new Error('ignorance.js requires scoring.js (wilson95CI, mulberry32)');
  }

  const STATE = Object.freeze({ KNOWN: 0, KNOWN_UNKNOWN: 1, UNKNOWN_UNKNOWN: 2 });
  const STATE_NAME = Object.freeze({ 0: 'KNOWN', 1: 'KNOWN_UNKNOWN', 2: 'UNKNOWN_UNKNOWN' });
  // Ignorance weight per state on [0,1]. Definition of the score scale, not a measurement.
  const WEIGHT = Object.freeze([0, 0.5, 1]);

  function clamp01(x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }

  /**
   * Build a deterministic ignorance atlas on a w*h grid.
   * Blind spots grow from a few seeds into connected patches (a "black stain"),
   * rather than uniform noise, so the layer reads as a gap on a map.
   * @param {number} w grid width (>0)
   * @param {number} h grid height (>0)
   * @param {{blackFrac?:number, seed?:number, seedCount?:number}} [opts]
   * @returns {{w:number,h:number,cells:Uint8Array,seed:number}}
   */
  function buildAtlas(w, h, opts = {}) {
    w = Math.max(1, Math.floor(Number(w) || 0));
    h = Math.max(1, Math.floor(Number(h) || 0));
    const blackFrac = clamp01(opts.blackFrac ?? 0.4);
    const seed = (opts.seed ?? 1337) >>> 0;
    const rng = S.mulberry32(seed);
    const cells = new Uint8Array(w * h); // default KNOWN (0)
    const target = Math.round(w * h * blackFrac);

    // Seeds distributed across the grid so patches are not all in one corner.
    const seedCount = Math.max(1, Math.min(opts.seedCount ?? 6, Math.max(1, target)));
    const frontier = [];
    for (let s = 0; s < seedCount; s++) {
      const i = Math.floor(rng() * cells.length) % cells.length;
      if (cells[i] !== STATE.UNKNOWN_UNKNOWN) {
        cells[i] = STATE.UNKNOWN_UNKNOWN;
        frontier.push(i);
      }
    }

    // Grow patches one cell at a time to a random 4-neighbour until target reached.
    let placed = frontier.length;
    while (placed < target && frontier.length) {
      const pick = Math.floor(rng() * frontier.length) % frontier.length;
      const i = frontier[pick];
      const x = i % w, y = (i / w) | 0;
      const neighbours = [];
      if (x > 0) neighbours.push(i - 1);
      if (x < w - 1) neighbours.push(i + 1);
      if (y > 0) neighbours.push(i - w);
      if (y < h - 1) neighbours.push(i + w);
      const j = neighbours[Math.floor(rng() * neighbours.length) % neighbours.length];
      if (j !== undefined && cells[j] === STATE.KNOWN) {
        cells[j] = STATE.UNKNOWN_UNKNOWN;
        frontier.push(j);
        placed++;
      } else {
        frontier.splice(pick, 1); // exhaust this branch, try another
      }
    }
    return { w, h, cells, seed };
  }

  /** Ignorance weight of a single cell on [0,1]. */
  function cellWeight(state) { return WEIGHT[state] ?? 0; }

  /**
   * Aggregate the atlas into counts, coverage fraction and a Wilson 95% band.
   * `observed` = cells we have a measurement for (KNOWN + KNOWN_UNKNOWN).
   * `confidence` = KNOWN / total, the demo's headline number.
   * `unknownBurden` = weighted mean ignorance over all cells.
   * @param {{w:number,h:number,cells:Uint8Array}} atlas
   */
  function coverage(atlas) {
    const cells = atlas.cells, total = cells.length;
    let known = 0, knownUnknown = 0, unknownUnknown = 0, wsum = 0;
    for (let i = 0; i < total; i++) {
      const s = cells[i];
      if (s === STATE.KNOWN) known++;
      else if (s === STATE.KNOWN_UNKNOWN) knownUnknown++;
      else if (s === STATE.UNKNOWN_UNKNOWN) unknownUnknown++;
      wsum += WEIGHT[s] || 0;
    }
    const observed = known + knownUnknown;
    const ci = S.wilson95CI(known, total);
    return {
      total, known, knownUnknown, unknownUnknown, observed,
      confidence: total ? +(known / total).toFixed(4) : 0,
      confidenceCI: ci,                       // Wilson band for the KNOWN fraction
      observedFrac: total ? +(observed / total).toFixed(4) : 0,
      unknownBurden: total ? +(wsum / total).toFixed(4) : 0,
      pct: (x) => +(x * 100).toFixed(1)       // helper for display layers
    };
  }

  /**
   * Apply observations to a set of cell indices. Two-step demotion of a blind
   * spot: UNKNOWN_UNKNOWN -> KNOWN_UNKNOWN ("we checked, no data") -> KNOWN
   * ("we have data"). A single call with a cell advances it by one step unless
   * `full` is set. Out-of-range / duplicate indices are handled safely.
   * @param {{w:number,h:number,cells:Uint8Array}} atlas
   * @param {Array<number>} indices linear cell indices
   * @param {{full?:boolean}} [opts]
   * @returns {number} count of cells actually advanced
   */
  function observe(atlas, indices, opts = {}) {
    if (!Array.isArray(indices)) return 0;
    const cells = atlas.cells, n = cells.length, full = !!opts.full;
    let changed = 0;
    for (let k = 0; k < indices.length; k++) {
      const i = indices[k] | 0;
      if (i < 0 || i >= n) continue;
      const s = cells[i];
      if (s >= STATE.KNOWN_UNKNOWN) {
        cells[i] = full ? STATE.KNOWN : (s - 1);
        changed++;
      }
    }
    return changed;
  }

  /**
   * Rank cells as the next sensing target: blind spots first, then known gaps,
   * then (only if nothing else remains) already-known cells. Ties break by the
   * lowest linear index so results are deterministic and replayable.
   * @param {{w:number,h:number,cells:Uint8Array}} atlas
   * @param {number} count max number of targets to return
   */
  function nextTargets(atlas, count = 1) {
    const cells = atlas.cells;
    const ranked = [];
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] !== STATE.KNOWN) ranked.push({ index: i, state: cells[i], weight: WEIGHT[cells[i]] });
    }
    ranked.sort((a, b) => (b.weight - a.weight) || (a.index - b.index));
    return ranked.slice(0, Math.max(0, count | 0)).map((r) => ({
      index: r.index,
      x: r.index % atlas.w,
      y: (r.index / atlas.w) | 0,
      state: r.state,
      stateName: STATE_NAME[r.state],
      weight: r.weight
    }));
  }

  /** Human-readable one-liner used as the demo's closing caption. */
  function narrative(atlas) {
    const c = coverage(atlas);
    const unknownPct = (100 * (1 - c.observedFrac)).toFixed(1);
    return `Güven %${(100 * c.confidence).toFixed(0)} [${(100 * c.confidenceCI[0]).toFixed(0)}–${(100 * c.confidenceCI[1]).toFixed(0)}]; haritanın %${unknownPct}'i hâlâ bilinmez.`;
  }

  const API = { STATE, STATE_NAME, WEIGHT, buildAtlas, cellWeight, coverage, observe, nextTargets, narrative };
  global.IGNORANCE = API;
  return API;
})(typeof window !== 'undefined' ? window : (typeof module !== 'undefined' ? module.exports : globalThis));
