'use strict';
// ChordFables: every puzzle the generator can make passes every check, level by level; chord names
// are right; the bank is exactly what the builder makes and hides its answers; Unlimited is
// endless and repeatable.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const Fables = require('../fables-core/fables.js');
const M = require('../fables-core/music/model.js');
const G = require('../gen/chord.js');
const { build } = require('../tools/build-bank.js');

const ROOT = join(__dirname, '..');
const PER_LEVEL = Number(process.env.PUZZLES_PER_LEVEL ?? 1000);

// What each level may use, from the spec's table.
const ALLOWED = {
  1: { chords: [1, 1], fifths: 0, minor: false, staff: 'treble', changes: ['quality'] },
  2: { chords: [2, 2], fifths: 1, minor: false, staff: 'treble', changes: ['quality', 'root'] },
  3: { chords: [3, 4], fifths: 2, minor: false, staff: 'treble', changes: ['swap'] },
  4: { chords: [4, 4], fifths: 3, minor: false, staff: 'grand', changes: ['swap', 'inversion', 'quality'] },
  5: { chords: [4, 4], fifths: 3, minor: false, staff: 'grand', changes: ['swap', 'inversion', 'seventh'] },
  6: { chords: [4, 6], fifths: 4, minor: true, staff: 'grand', changes: ['swap', 'inversion', 'seventh', 'quality', 'cadence'] },
  7: { chords: [6, 8], fifths: 5, minor: true, staff: 'satb', changes: ['inversion', 'seventh', 'quality', 'swap', 'cadence'] },
};

for (let level = 1; level <= 7; level++) {
  test(`level ${level}: ${PER_LEVEL} generated puzzles all pass every check`, () => {
    const lv = G.LEVELS[level];
    const ok = ALLOWED[level];
    const checks = M.choiceChecks({ harmony: true });
    const seen = { answers: new Set(), changes: new Set(), minor: 0, cadences: new Set(), secondary: 0 };
    for (let k = 0; k < PER_LEVEL; k++) {
      const p = G.puzzle(`property:${level}:${k}`, level);
      const where = `level ${level} puzzle ${k}`;
      assert.equal(p.choices.length, lv.choices, where);
      for (const [name, check] of Object.entries(checks)) assert.equal(check(p), null, `${where}: ${name}`);
      assert.deepEqual(G.levelProblems(p.key, lv, p.chordsAnswer), [], where);
      const n = p.chordsAnswer.length;
      assert.ok(n >= ok.chords[0] && n <= ok.chords[1] + (lv.perBar === 2 ? 1 : 0), `${where}: ${n} chords`);
      assert.ok(Math.abs(p.key.fifths) <= ok.fifths, `${where}: ${M.keyName(p.key)}`);
      if (!ok.minor) assert.equal(p.key.mode, 'major', where);
      for (const c of p.changes) assert.ok(ok.changes.includes(c.what), `${where}: a ${c.what} change`);
      for (const piece of p.choices) {
        assert.equal(!!piece.bass, ok.staff !== 'treble', `${where}: staff`);
        if (ok.staff === 'satb') {
          for (const bar of [...piece.bars, ...piece.bass]) for (const e of bar) assert.equal(e.pitches.length, 2, `${where}: two voices a staff`);
        }
      }
      if (ok.staff === 'satb') for (const v of p.satb) assert.deepEqual(G.satbProblems(v), [], where);
      // Each wrong score changes one chord: the harmony differs at exactly one chord.
      const hAns = M.harmonicForm(p.choices[p.answer]);
      p.choices.forEach((c, i) => {
        if (i === p.answer) return;
        const h = M.harmonicForm(c);
        const differ = h.filter((x, j) => JSON.stringify(x) !== JSON.stringify(hAns[j])).length;
        assert.equal(differ, 1, `${where}: choice ${i} changes ${differ} chords`);
      });
      // The names: one per chord, for every choice.
      p.names.forEach((names) => assert.equal(names.length, n, where));
      const id = `t-${level}-${k}`;
      const s = G.stored(p, id);
      assert.deepEqual(G.load(s).choices.map(M.encode), p.choices.map(M.encode), where);
      assert.equal(G.answerOf(s, id), p.answer, where);
      assert.ok(!('answer' in s), where);
      seen.answers.add(p.answer);
      p.changes.forEach((c) => seen.changes.add(c.what));
      if (p.key.mode === 'minor') seen.minor++;
      if (p.cadence) seen.cadences.add(p.cadence);
      if (p.chordsAnswer.some((c) => c.sec)) seen.secondary++;
    }
    assert.equal(seen.answers.size, lv.choices, 'the answer lands in every position');
    assert.deepEqual([...seen.changes].sort(), [...ok.changes].sort(), 'every kind of change appears');
    if (ok.minor) assert.ok(seen.minor > PER_LEVEL / 5, 'minor keys appear');
    if (level === 7) {
      assert.ok(seen.secondary > PER_LEVEL / 4, 'secondary dominants appear');
      assert.deepEqual([...seen.cadences].sort(), ['authentic', 'deceptive', 'half']);
    }
  });
}

test('chord names: symbols and Roman numerals, in major and minor', () => {
  const C = M.makeKey('C');
  const a = M.makeKey('A', 'minor');
  const name = (key, ch) => [G.symbol(key, ch), G.numeral(key, ch)];
  assert.deepEqual(name(C, G.diatonic(C, 0)), ['C', 'I']);
  assert.deepEqual(name(C, G.diatonic(C, 1)), ['Dm', 'ii']);
  assert.deepEqual(name(C, G.diatonic(C, 6)), ['B°', 'vii°']);
  assert.deepEqual(name(C, G.diatonic(C, 4, true)), ['G7', 'V⁷']);
  assert.deepEqual(name(C, { ...G.diatonic(C, 4, true), inv: 1 }), ['G7/B', 'V⁶₅']);
  assert.deepEqual(name(C, { ...G.diatonic(C, 0), inv: 1 }), ['C/E', 'I⁶']);
  assert.deepEqual(name(C, { deg: 1, quality: 'maj', inv: 0, sec: 'V/V' }), ['D', 'V/V']);
  assert.deepEqual(name(C, { deg: 1, quality: '7', inv: 0, sec: 'V/V' }), ['D7', 'V⁷/V']);
  assert.deepEqual(name(a, G.diatonic(a, 0)), ['Am', 'i']);
  assert.deepEqual(name(a, G.diatonic(a, 4)), ['E', 'V'], 'harmonic minor: V is major');
  assert.deepEqual(name(a, G.diatonic(a, 6)), ['G♯°', 'vii°'], 'the raised leading tone');
  assert.deepEqual(name(a, G.diatonic(a, 5)), ['F', 'VI']);
  assert.deepEqual(G.tones(M.makeKey('E'), G.diatonic(M.makeKey('E'), 4, true)).map((t) => M.degreePitch(M.makeKey('E'), t.deg, t.chroma).name), ['B4', 'D#5', 'F#5', 'A5'], 'B7 in E major, above the tonic E4');
});

test('the same seed always makes the same puzzle', () => {
  for (let level = 1; level <= 7; level++) {
    const a = G.puzzle(`again:${level}`, level);
    const b = G.puzzle(`again:${level}`, level);
    assert.deepEqual(a.choices.map(M.encode), b.choices.map(M.encode));
    assert.equal(a.answer, b.answer);
  }
});

test('the committed bank is exactly what the builder makes, and passes the core checks', () => {
  const sandbox = {};
  new Function('window', readFileSync(join(ROOT, 'puzzles/bank.js'), 'utf8'))(sandbox);
  const bank = sandbox.CHORDFABLES_BANK;
  assert.deepEqual(bank, JSON.parse(JSON.stringify(build())));
  assert.ok(Fables.validateBank(bank).ok, Fables.validateBank(bank).errors.join('\n'));
  assert.equal(bank.daily.length, 367);
  assert.deepEqual([bank.daily[0].date, bank.daily[0].level, bank.daily.at(-1).date], ['2026-12-04', 5, '2027-12-05']);
  for (const p of bank.daily) {
    const level = Fables.weekday(p.date) === 0 ? 7 : Fables.weekday(p.date);
    assert.equal(p.level, level, p.id);
    assert.equal(p.capstone, level === 7, p.id);
    assert.equal(p.maxAttempts, p.choices.length - 1, p.id);
    assert.equal(p.names.length, p.choices.length, p.id);
    assert.ok(p.moral && p.explanation && !/choice \d/i.test(p.explanation), p.id);
  }
});

test('answers are not readable from the bank at a glance', () => {
  const bank = build();
  const same = bank.daily.filter((p) => p.k === G.answerOf(p, p.id)).length;
  assert.ok(same < bank.daily.length * 0.5, `the stored key equals the answer in ${same} of ${bank.daily.length}`);
  assert.ok(!JSON.stringify(bank).includes('"answer"'));
});

test('Unlimited: numbered without end, the same puzzle for the same number, levels in turn', () => {
  const a = G.unlimited(123);
  assert.deepEqual(a, G.unlimited(123));
  assert.equal(a.id, 'ch-u-123');
  assert.equal(G.serialOf(a.id), 123);
  assert.equal(a.level, G.levelOf(123));
  assert.ok(Fables.validateBank({ unlimited: [a] }).ok);
});

test('at least twenty morals, all different, and every puzzle has a kind for Skills', () => {
  const all = Object.values(G.MORALS).flat();
  assert.ok(all.length >= 20, `${all.length} morals`);
  assert.equal(new Set(all).size, all.length);
  const kinds = new Set();
  for (let n = 1; n <= 70; n++) {
    const kind = G.conceptOf(G.unlimited(n));
    assert.ok(G.CONCEPT_LABELS[kind], kind);
    kinds.add(kind);
  }
  assert.ok(kinds.size >= 5, [...kinds].join());
});
