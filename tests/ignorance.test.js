// Run:  node tests/ignorance.test.js
// The Ignorance Atlas — pure-core unit tests. No DOM, no network.
const assert = require('assert');
const I = require('../web/ignorance.js').IGNORANCE;

// --- state scale is defined on [0,1]
assert.strictEqual(I.STATE.KNOWN, 0);
assert.strictEqual(I.STATE.KNOWN_UNKNOWN, 1);
assert.strictEqual(I.STATE.UNKNOWN_UNKNOWN, 2);
assert.strictEqual(I.cellWeight(I.STATE.KNOWN), 0);
assert.strictEqual(I.cellWeight(I.STATE.KNOWN_UNKNOWN), 0.5);
assert.strictEqual(I.cellWeight(I.STATE.UNKNOWN_UNKNOWN), 1);

// --- deterministic atlas: same seed => identical cells
const A = I.buildAtlas(40, 25, { blackFrac: 0.4, seed: 7 });
const B = I.buildAtlas(40, 25, { blackFrac: 0.4, seed: 7 });
assert.deepStrictEqual(Array.from(A.cells), Array.from(B.cells), 'same seed must replay');
assert.strictEqual(A.cells.length, 40 * 25);

// --- different seed => different layout
const C = I.buildAtlas(40, 25, { blackFrac: 0.4, seed: 8 });
assert.notDeepStrictEqual(Array.from(A.cells), Array.from(C.cells));

// --- black fraction is roughly honoured (clustered growth can undershoot slightly)
const c0 = I.coverage(A);
assert.ok(c0.unknownUnknown > 0 && c0.unknownUnknown <= Math.round(40 * 25 * 0.4) + 1, 'blind-spot count in range');
assert.ok(c0.confidence >= 0 && c0.confidence <= 1);
assert.ok(c0.confidenceCI[0] <= c0.confidence && c0.confidence <= c0.confidenceCI[1], 'Wilson band brackets point estimate');
assert.strictEqual(c0.observed, c0.known + c0.knownUnknown);
assert.ok(Math.abs(c0.unknownBurden - (c0.knownUnknown * 0.5 + c0.unknownUnknown) / c0.total) < 0.01);

// --- clamping / degenerate inputs
const tiny = I.buildAtlas(0, -5, { blackFrac: 5, seed: 1 });
assert.strictEqual(tiny.w, 1); assert.strictEqual(tiny.h, 1);
assert.strictEqual(tiny.cells.length, 1);

// --- observe: one step demotes black -> amber -> green
const D = I.buildAtlas(20, 20, { blackFrac: 0.5, seed: 3 });
const idx = I.nextTargets(D, 1)[0].index;
assert.strictEqual(D.cells[idx], I.STATE.UNKNOWN_UNKNOWN, 'top target is a blind spot');
assert.strictEqual(I.observe(D, [idx]), 1);
assert.strictEqual(D.cells[idx], I.STATE.KNOWN_UNKNOWN, 'black -> amber');
assert.strictEqual(I.observe(D, [idx]), 1);
assert.strictEqual(D.cells[idx], I.STATE.KNOWN, 'amber -> green');
assert.strictEqual(I.observe(D, [idx]), 0, 'known cell cannot advance');

// --- observe: full flag jumps straight to green
const E = I.buildAtlas(10, 10, { blackFrac: 0.5, seed: 4 });
const j = I.nextTargets(E, 1)[0].index;
assert.strictEqual(I.observe(E, [j], { full: true }), 1);
assert.strictEqual(E.cells[j], I.STATE.KNOWN);

// --- observe: out-of-range and non-array are safe no-ops
assert.strictEqual(I.observe(E, [-1, 99999, 999999]), 0);
assert.strictEqual(I.observe(E, 'not an array'), 0);
assert.strictEqual(I.observe(E, [j, j, j], { full: true }), 0); // already green

// --- nextTargets: sorted by ignorance, deterministic tie-break, excludes KNOWN
const F = I.buildAtlas(12, 12, { blackFrac: 0.3, seed: 9 });
const targets = I.nextTargets(F, 5);
assert.strictEqual(targets.length, 5);
for (let k = 1; k < targets.length; k++) {
  assert.ok(targets[k - 1].weight >= targets[k].weight, 'sorted descending');
}
assert.ok(targets.every((t) => t.state !== I.STATE.KNOWN));
assert.ok(targets[0].x >= 0 && targets[0].x < F.w && targets[0].y >= 0 && targets[0].y < F.h);

// --- demo arc: confidence rises as blind spots are observed away
const G = I.buildAtlas(30, 30, { blackFrac: 0.4, seed: 11 });
const before = I.coverage(G).confidence;
const batch = I.nextTargets(G, Math.round(30 * 30 * 0.2)).map((t) => t.index);
I.observe(G, batch, { full: true });
const after = I.coverage(G).confidence;
assert.ok(after > before, `confidence must rise: ${before} -> ${after}`);
assert.ok(/Güven %/.test(I.narrative(G)), 'narrative caption formatted');

console.log('ignorance.test.js: ALL PASS');
console.log('  demo arc:', before, '->', after, '|', I.narrative(G));
