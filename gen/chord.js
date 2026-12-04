/*!
 * ChordFables: the progression, voicing and distractor generator. The same code builds the daily
 * bank (Node) and makes Unlimited puzzles on demand in the browser, so a seed always gives the same
 * puzzle. © 2026 Michael A. Heroux. MIT License (code).
 *
 * Every progression is generated from common-practice patterns (tonic, predominant, dominant,
 * tonic, then a cadence); no progression from a known piece is used. Chords are built in scale
 * degrees and spelled in the key, so every third is a third on the page.
 */
(function (root, factory) {
  const M = typeof module === 'object' && module.exports ? require('../fables-core/music/model.js') : root.FablesMusic;
  const api = factory(M);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChordFablesGen = api;
})(typeof window !== 'undefined' ? window : globalThis, function (M) {
  'use strict';

  const GEN_VERSION = 1; // bump when a change to this file changes puzzles; Unlimited puzzles restart
  const SALT = 'chordfables-key-1';

  // ---------------------------------------------------------------- chords
  // A chord: { deg (root scale degree, 0 = tonic), quality, inv (0 root position, 1 first, ...),
  //            rootChroma (a raised or lowered root), sec ('V/V' for the secondary dominant) }
  const QUALITY = {
    maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8],
    7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 'ø7': [0, 3, 6, 10], '°7': [0, 3, 6, 9],
  };
  const SEVENTH_OF = { maj: '7', min: 'm7', dim: 'ø7' };
  const TRIAD_OF = { 7: 'maj', maj7: 'maj', m7: 'min', 'ø7': 'dim', '°7': 'dim' };
  const isSeventh = (q) => QUALITY[q].length === 4;

  // The diatonic chord on each degree: triads, and the sevenths a level may use.
  function diatonic(key, deg, seventh = false) {
    const scale = M.SCALES[key.mode];
    const iv = (k) => (((scale[(deg + k) % 7] + 12 * Math.floor((deg + k) / 7)) - scale[deg]) % 12 + 12) % 12;
    let third = iv(2);
    const fifth = iv(4);
    let quality = third === 4 && fifth === 7 ? 'maj' : third === 3 && fifth === 7 ? 'min' : third === 3 && fifth === 6 ? 'dim' : 'aug';
    // Harmonic minor: V is major (the raised leading tone), and vii is diminished.
    if (key.mode === 'minor' && deg === 4) { quality = 'maj'; third = 4; }
    if (key.mode === 'minor' && deg === 6) return { deg, quality: seventh ? '°7' : 'dim', inv: 0, rootChroma: 1 };
    if (!seventh) return { deg, quality, inv: 0 };
    const sev = iv(6);
    if (key.mode === 'minor' && deg === 4) return { deg, quality: '7', inv: 0 };
    const q = quality === 'maj' ? (sev === 11 ? 'maj7' : '7') : quality === 'min' ? 'm7' : 'ø7';
    return { deg, quality: q, inv: 0 };
  }

  // The tones of a chord: for each (root, third, fifth, seventh), its degree and the chroma that
  // gives the quality's interval above the root. Spelled by degree, so thirds stay thirds.
  function tones(key, ch) {
    const root = M.degreePitch(key, ch.deg, ch.rootChroma ?? 0);
    return QUALITY[ch.quality].map((iv, k) => {
      const d = ch.deg + 2 * k;
      const plain = M.degreePitch(key, d).midi;
      const chroma = root.midi + iv - plain;
      if (Math.abs(chroma) > 2) throw new Error(`cannot spell ${ch.quality} on degree ${ch.deg}`);
      return { k, deg: d, chroma, pc: (((root.midi + iv) % 12) + 12) % 12 };
    });
  }
  // A chord tone in a given octave (o = 0 is the tonic's home octave, 1 above, -1 below).
  const tonePitch = (key, t, o) => M.degreePitch(key, t.deg + 7 * o, t.chroma);
  // Every pitch of a tone between two MIDI numbers.
  function tonePitches(key, t, lo, hi) {
    const out = [];
    for (let o = -4; o <= 4; o++) {
      const p = tonePitch(key, t, o);
      if (p.midi >= lo && p.midi <= hi) out.push({ ...p, k: t.k });
    }
    return out;
  }

  // ---------------------------------------------------------------- names: symbols and numerals
  const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const SYMBOL_SUFFIX = { maj: '', min: 'm', dim: '°', aug: '+', 7: '7', maj7: 'maj7', m7: 'm7', 'ø7': 'm7♭5', '°7': '°7' };
  const prettyName = (name) => name.slice(0, -1).replace('##', '𝄪').replace('#', '♯').replace(/bb$/, '𝄫').replace(/b$/, '♭');
  const FIGURES = { 3: ['', '⁶', '⁶₄'], 4: ['⁷', '⁶₅', '⁴₃', '⁴₂'] };
  function symbol(key, ch) {
    const ts = tones(key, ch);
    const rootName = prettyName(tonePitch(key, ts[0], 0).name);
    const bass = ch.inv ? `/${prettyName(tonePitch(key, ts[ch.inv], 0).name)}` : '';
    return `${rootName}${SYMBOL_SUFFIX[ch.quality]}${bass}`;
  }
  function numeral(key, ch) {
    const upper = ['maj', 'aug', '7', 'maj7'].includes(ch.quality);
    const fig = FIGURES[QUALITY[ch.quality].length][ch.inv];
    const mark = { dim: '°', aug: '+', 'ø7': 'ø', '°7': '°' }[ch.quality] ?? '';
    const maj7 = ch.quality === 'maj7' ? 'M' : '';
    if (ch.sec === 'V/V') return `V${fig}/V`;
    // A chromatic root (other than harmonic minor's raised seventh) gets its flat or sharp.
    const diat = diatonic(key, ch.deg);
    const acc = (ch.rootChroma ?? 0) !== (diat.rootChroma ?? 0) ? ((ch.rootChroma ?? 0) > 0 ? '♯' : '♭') : '';
    const n = NUMERALS[ch.deg];
    return `${acc}${upper ? n : n.toLowerCase()}${mark}${maj7}${fig}`;
  }

  // ---------------------------------------------------------------- the weekly climb
  // Level 1 is Monday, 6 is Saturday, 7 the Sunday capstone. A starting point, to tune with data.
  const LEVELS = {
    1: { chords: [1, 1], keys: [['C', 'major']], meters: [[4, 4]], perBar: 1, staff: 'treble', choices: 3, tempo: 60, intro: 'chord', changes: { quality: 1 } },
    2: { chords: [2, 2], keys: [['C', 'major'], ['G', 'major'], ['F', 'major']], meters: [[4, 4]], perBar: 1, staff: 'treble', choices: 3, tempo: 66, intro: 'chord', changes: { quality: 1, root: 1 }, patterns: [[0, 4], [0, 3], [4, 0]] },
    3: { chords: [3, 4], fifths: 2, meters: [[4, 4], [3, 4]], perBar: 1, staff: 'treble', choices: 4, tempo: 66, intro: 'chord', pool: [0, 3, 4, 5], changes: { swap: 1 } },
    4: { chords: [4, 4], fifths: 3, meters: [[4, 4], [3, 4]], perBar: 1, staff: 'grand', choices: 4, tempo: 69, intro: 'chord', pool: [0, 1, 3, 4, 5], inversions: true, changes: { swap: 2, inversion: 2, quality: 1 } },
    5: { chords: [4, 4], fifths: 3, meters: [[4, 4], [3, 4]], perBar: 1, staff: 'grand', choices: 4, tempo: 69, intro: 'chord', pool: [0, 1, 3, 4, 5], inversions: true, sevenths: true, changes: { swap: 1, inversion: 1, seventh: 3 } },
    6: { chords: [4, 6], fifths: 4, minor: true, meters: [[4, 4]], perBar: 2, staff: 'grand', choices: 5, tempo: 72, intro: 'tonic', pool: [0, 1, 3, 4, 5], inversions: true, sevenths: true, cadences: { authentic: 3, half: 1 }, changes: { swap: 2, inversion: 2, seventh: 2, quality: 1, cadence: 2 } },
    7: { chords: [6, 8], fifths: 5, minor: true, meters: [[4, 4]], perBar: 2, staff: 'satb', choices: 5, tempo: 72, intro: 'count', pool: [0, 1, 3, 4, 5], inversions: true, sevenths: true, secondary: true, cadences: { authentic: 3, half: 1, deceptive: 2 }, changes: { inversion: 3, seventh: 2, quality: 2, swap: 1, cadence: 2 } },
  };
  const LEVEL_NAMES = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday', 7: 'Sunday capstone' };

  // ---------------------------------------------------------------- progressions
  // Functions: tonic (I, vi), predominant (IV, ii), dominant (V). Moves follow common practice.
  const NEXT = { 0: [5, 3, 1, 4], 5: [3, 1, 4], 3: [4, 1, 0], 1: [4], 4: [0, 5] };
  function progression(r, lv, key, n) {
    if (lv.patterns) return r.pick(lv.patterns).map((d) => diatonic(key, d));
    const pool = new Set(lv.pool);
    const cadence = r.weighted(Object.entries(lv.cadences ?? { authentic: 1 }));
    for (let tries = 0; tries < 50; tries++) {
      const degs = [0];
      const bodyLen = n - (cadence === 'half' ? 1 : 2);
      while (degs.length < bodyLen) {
        const opts = (NEXT[degs.at(-1)] ?? [0]).filter((d) => pool.has(d) && d !== degs.at(-1));
        if (!opts.length) break;
        degs.push(r.pick(opts));
      }
      if (degs.length !== bodyLen) continue;
      const before = degs.at(-1);
      if (cadence === 'half') { if (before === 4) continue; degs.push(4); }
      else {
        if (before === 4) continue; // the cadence brings its own dominant
        degs.push(4, cadence === 'deceptive' ? 5 : 0);
      }
      const chords = degs.map((d) => diatonic(key, d));
      // Sevenths: V7 at the cadence often, and now and then ii7.
      if (lv.sevenths) chords.forEach((c, i) => {
        if (c.deg === 4 && (i === chords.length - 2 || cadence === 'half' ? false : r.chance(0.6))) Object.assign(c, diatonic(key, 4, true));
        else if (c.deg === 1 && r.chance(0.4)) Object.assign(c, diatonic(key, 1, true));
      });
      if (lv.sevenths) { const v = chords.findIndex((c, i) => c.deg === 4 && i >= chords.length - 2); if (v >= 0 && cadence !== 'half' && r.chance(0.7)) Object.assign(chords[v], diatonic(key, 4, true)); }
      // First inversions here and there, never on the first or last chord.
      if (lv.inversions) chords.forEach((c, i) => { if (i > 0 && i < chords.length - 1 && r.chance(0.35)) c.inv = 1; });
      // Sunday: a secondary dominant, V (or V7) of V, just before a dominant.
      if (lv.secondary) {
        const at = chords.findIndex((c, i) => i > 0 && c.deg === 4 && [1, 3].includes(chords[i - 1].deg));
        if (at > 0 && r.chance(0.75)) chords[at - 1] = { deg: 1, quality: r.chance(0.5) ? '7' : 'maj', inv: 0, sec: 'V/V' };
      }
      chords.cadence = cadence;
      return chords;
    }
    return null;
  }
  const cadenceOf = (chords) => {
    const [a, b] = chords.slice(-2).map((c) => c.deg);
    if (chords.length >= 2 && a === 4 && b === 0) return 'authentic';
    if (b === 4) return 'half';
    if (a === 4 && b === 5) return 'deceptive';
    return null;
  };

  // ---------------------------------------------------------------- voicing
  // Close position on the treble staff (Monday to Wednesday): root position, root near middle C.
  function voiceTreble(key, ch, prev) {
    const ts = tones(key, ch);
    const opts = [];
    for (let o = -1; o <= 1; o++) {
      const rootP = tonePitch(key, ts[0], o);
      if (rootP.midi < 57 || rootP.midi > 69) continue;
      const ps = ts.map((t) => {
        let p = tonePitch(key, t, o);
        while (p.midi < rootP.midi) p = tonePitch(key, t, o + 1);
        return p;
      });
      opts.push(ps);
    }
    const cost = (ps) => (prev ? Math.abs(ps[0].midi - prev[0].midi) : Math.abs(ps[0].midi - 62));
    return opts.sort((a, b) => cost(a) - cost(b))[0] ?? null;
  }

  // Keyboard style (Thursday to Saturday): the bass in the bass clef, three upper voices in close
  // position, moving as little as possible from the chord before. A leading tone in the bass is not
  // doubled above.
  function voiceKeyboard(key, ch, prevUpper) {
    const ts = tones(key, ch);
    const bassT = ts[ch.inv];
    const bass = tonePitches(key, bassT, 40, 52)[0] ?? tonePitches(key, bassT, 38, 55)[0];
    if (!bass) return null;
    const lt = ((M.degreePitch(key, 0).midi - 1) % 12 + 12) % 12;
    let upperTones = ts.length === 4 ? ts.filter((t) => t.k !== ch.inv) : ts;
    if (ts.length === 3 && bassT.pc === lt) upperTones = [ts[0], ts[2], ts[0]];
    const cands = [];
    for (let o = -1; o <= 2; o++) {
      for (let rot = 0; rot < upperTones.length; rot++) {
        const order = [...upperTones.slice(rot), ...upperTones.slice(0, rot)];
        // Close position: each voice the nearest of its tone above the one below.
        const ps = [tonePitch(key, order[0], o)];
        for (const t of order.slice(1)) {
          const above = [-1, 0, 1, 2, 3].map((oo) => tonePitch(key, t, o + oo)).filter((p) => p.midi > ps.at(-1).midi).sort((a, b) => a.midi - b.midi)[0];
          if (!above || above.midi - ps.at(-1).midi > 12) break;
          ps.push(above);
        }
        if (ps.length !== order.length) continue;
        if (ps[0].midi < 59 || ps.at(-1).midi > 79 || ps.at(-1).midi - ps[0].midi > 12) continue;
        if (new Set(ps.map((p) => p.midi)).size !== ps.length) continue;
        cands.push(ps);
      }
    }
    if (!cands.length) return null;
    const move = (ps) => (prevUpper ? ps.reduce((s, p, i) => s + Math.abs(p.midi - (prevUpper[i]?.midi ?? p.midi)), 0) : Math.abs(ps.at(-1).midi - 72));
    cands.sort((a, b) => move(a) - move(b) || a[0].midi - b[0].midi);
    return { bass, upper: cands[0] };
  }

  // Four voices (Sunday): soprano and alto on the treble staff, tenor and bass on the bass staff.
  // Every chord tone present (a seventh chord may leave out its fifth), the root doubled by
  // preference, never the leading tone; voices in range, no crossing, upper voices within an
  // octave of each other; and between chords no parallel fifths or octaves, with the least motion.
  const RANGES = { S: [60, 79], A: [55, 74], T: [48, 67], B: [40, 60] };
  function satbCandidates(key, ch) {
    const ts = tones(key, ch);
    const lt = ((M.degreePitch(key, 0).midi - 1) % 12 + 12) % 12;
    const out = [];
    for (const B of tonePitches(key, ts[ch.inv], ...RANGES.B)) {
      const Ts = ts.flatMap((t) => tonePitches(key, t, ...RANGES.T));
      const As = ts.flatMap((t) => tonePitches(key, t, ...RANGES.A));
      const Ss = ts.flatMap((t) => tonePitches(key, t, ...RANGES.S));
      for (const T of Ts) for (const A of As) for (const S of Ss) {
        if (!(B.midi < T.midi && T.midi < A.midi && A.midi < S.midi)) continue;
        if (S.midi - A.midi > 12 || A.midi - T.midi > 12) continue;
        const ks = [B.k, T.k, A.k, S.k];
        const present = new Set(ks);
        if (ts.length === 3 && present.size < 3) continue;
        if (ts.length === 4 && !(present.size === 4 || (present.size === 3 && !present.has(2) && ks.filter((k) => k === 0).length === 2))) continue;
        const pcs = [B, T, A, S].map((p) => ((p.midi % 12) + 12) % 12);
        if (pcs.filter((pc) => pc === lt).length > 1) continue; // never double the leading tone
        if (ts.length === 3) {
          const doubled = ks.find((k, i) => ks.indexOf(k) !== i);
          if (doubled === 1 && ch.inv !== 1) continue; // double the third only in first inversion
        }
        out.push([B, T, A, S]);
      }
    }
    return out;
  }
  function parallels(a, b) {
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const i1 = (a[j].midi - a[i].midi) % 12;
      const i2 = (b[j].midi - b[i].midi) % 12;
      const moved = a[i].midi !== b[i].midi || a[j].midi !== b[j].midi;
      if (moved && ((i1 === 7 && i2 === 7) || (i1 === 0 && i2 === 0))) return true;
    }
    return false;
  }
  const motion = (a, b) => a.reduce((s, p, i) => s + Math.abs(p.midi - b[i].midi), 0) + (a[3].midi !== b[3].midi ? 0 : -1);
  function voiceSATB(key, chords, fixed = {}) {
    const cands = chords.map((ch, i) => (fixed[i] ? [fixed[i]] : satbCandidates(key, ch).sort((x, y) => Math.abs(x[3].midi - 70) - Math.abs(y[3].midi - 70)).slice(0, 60)));
    if (cands.some((c) => !c.length)) return null;
    let best = cands[0].map((v) => ({ cost: Math.abs(v[3].midi - 70) * 0.2, path: [v] }));
    for (let i = 1; i < chords.length; i++) {
      best = cands[i].map((v) => {
        let pick = null;
        for (const b of best) {
          const prev = b.path.at(-1);
          if (parallels(prev, v)) continue;
          const c = b.cost + motion(prev, v);
          if (!pick || c < pick.cost) pick = { cost: c, path: [...b.path, v] };
        }
        return pick;
      }).filter(Boolean);
      if (!best.length) return null;
    }
    return best.sort((a, b) => a.cost - b.cost)[0].path;
  }
  function satbProblems(voices) {
    const p = [];
    voices.forEach((v, i) => {
      ['B', 'T', 'A', 'S'].forEach((n, k) => { if (v[k].midi < RANGES[n][0] || v[k].midi > RANGES[n][1]) p.push(`chord ${i + 1}: ${n} out of range`); });
      if (!(v[0].midi < v[1].midi && v[1].midi < v[2].midi && v[2].midi < v[3].midi)) p.push(`chord ${i + 1}: voices cross`);
      if (v[3].midi - v[2].midi > 12 || v[2].midi - v[1].midi > 12) p.push(`chord ${i + 1}: spacing`);
      if (i && parallels(voices[i - 1], v)) p.push(`chords ${i}-${i + 1}: parallel fifths or octaves`);
    });
    return p;
  }

  // ---------------------------------------------------------------- writing it down
  function voiced(key, lv, chords) {
    if (lv.staff === 'treble') {
      const out = [];
      for (const ch of chords) { const v = voiceTreble(key, ch, out.at(-1)); if (!v) return null; out.push(v); }
      return { top: out.map((v) => v.map((p) => p.name)), bass: null };
    }
    if (lv.staff === 'grand') {
      const top = [];
      const bass = [];
      let prev = null;
      for (const ch of chords) {
        const v = voiceKeyboard(key, ch, prev);
        if (!v) return null;
        top.push(v.upper.map((p) => p.name));
        bass.push([v.bass.name]);
        prev = v.upper;
      }
      return { top, bass };
    }
    const vs = voiceSATB(key, chords);
    if (!vs) return null;
    return { top: vs.map((v) => [v[2].name, v[3].name]), bass: vs.map((v) => [v[0].name, v[1].name]), satb: vs };
  }

  function toPiece(key, time, tempo, perBar, v) {
    const len = M.barLength(time);
    const dur = len / perBar;
    const bars = (list) => {
      const out = [];
      list.forEach((names, i) => {
        const b = Math.floor(i / perBar);
        (out[b] = out[b] ?? []).push(names.length === 1 ? { name: names[0], midi: M.parsePitch(names[0]).midi, start: (i % perBar) * dur, dur, tie: false } : M.makeChord(names, (i % perBar) * dur, dur));
      });
      return out;
    };
    return v.bass ? { key, time, tempo, bars: bars(v.top), bass: bars(v.bass) } : { key, time, tempo, bars: bars(v.top) };
  }

  // ---------------------------------------------------------------- wrong scores
  // Each changes exactly one thing about one chord.
  const copy = (chords) => Object.assign(chords.map((c) => ({ ...c })), { cadence: chords.cadence });
  const CHANGE = {
    quality(r, key, lv, chords) {
      const i = r.int(0, chords.length - 1);
      const c = chords[i];
      if (c.sec) return null;
      const options = isSeventh(c.quality) ? ['7', 'm7', 'ø7', 'maj7'] : ['maj', 'min', 'dim', 'aug'];
      const q = r.pick(options.filter((x) => x !== c.quality));
      const out = copy(chords);
      out[i] = { ...c, quality: q, rootChroma: c.rootChroma };
      return { chords: out, at: i, what: 'quality' };
    },
    root(r, key, lv, chords) {
      const i = r.int(0, chords.length - 1);
      const c = chords[i];
      const d = r.pick([0, 1, 2, 3, 4, 5].filter((x) => x !== c.deg));
      const out = copy(chords);
      out[i] = { ...diatonic(key, d), inv: c.inv };
      return { chords: out, at: i, what: 'root' };
    },
    swap(r, key, lv, chords) {
      const i = r.int(0, chords.length - 1);
      const c = chords[i];
      const pool = (lv.pool ?? [0, 1, 2, 3, 4, 5]).filter((d) => d !== c.deg);
      const d = r.pick(pool);
      const out = copy(chords);
      out[i] = { ...diatonic(key, d, isSeventh(c.quality) && d === 4), inv: c.inv };
      return { chords: out, at: i, what: 'swap' };
    },
    inversion(r, key, lv, chords) {
      const i = r.int(0, chords.length - 1);
      const c = chords[i];
      const n = QUALITY[c.quality].length;
      const inv = r.pick([0, 1, ...(n === 4 ? [2, 3] : [])].filter((x) => x !== c.inv));
      const out = copy(chords);
      out[i] = { ...c, inv };
      return { chords: out, at: i, what: 'inversion' };
    },
    seventh(r, key, lv, chords) {
      const i = r.int(0, chords.length - 1);
      const c = chords[i];
      const out = copy(chords);
      if (isSeventh(c.quality)) out[i] = { ...c, quality: TRIAD_OF[c.quality], inv: Math.min(c.inv, 2) };
      else if (SEVENTH_OF[c.quality]) out[i] = { ...c, quality: c.sec ? '7' : (diatonic(key, c.deg, true).quality) };
      else return null;
      return { chords: out, at: i, what: 'seventh' };
    },
    cadence(r, key, lv, chords) {
      const i = chords.length - 1;
      const c = chords[i];
      const out = copy(chords);
      if (c.deg === 0) out[i] = { ...diatonic(key, 5) }; // authentic becomes deceptive
      else if (c.deg === 5) out[i] = { ...diatonic(key, 0) };
      else if (c.deg === 4) out[i] = { ...diatonic(key, 0) }; // half becomes authentic
      else return null;
      return { chords: out, at: i, what: 'cadence' };
    },
  };
  const WHAT = {
    quality: (i) => `chord ${i + 1} changed quality (major, minor, diminished or augmented)`,
    root: (i) => `chord ${i + 1} moved to a different root`,
    swap: (i) => `chord ${i + 1} was swapped for another chord of the key`,
    inversion: (i) => `chord ${i + 1} changed its bass note (a different inversion)`,
    seventh: (i) => `chord ${i + 1} gained or lost its seventh`,
    cadence: () => 'the cadence ended on a different chord',
  };

  // ---------------------------------------------------------------- the morals
  const MORALS = {
    quality: ['Major sounds settled, minor shaded, diminished tense, augmented unresolved.', 'Listen to the third: it decides major or minor.', 'The fifth decides diminished or augmented. Hear its color.', 'One note can change a chord\'s whole mood.'],
    root: ['Hear where the chord stands: its root is its home.', 'Two chords can share notes and still have different roots.', 'Follow the bass: it usually names the chord.'],
    swap: ['Every chord has a job: home, away, or pulling back home.', 'Tonic rests, predominant leaves, dominant pulls back.', 'IV and ii lead away; V leads home.'],
    inversion: ['The bass note changes how a chord leans.', 'Listen to the lowest voice: it moves differently from the chord.', 'An inversion keeps the chord and moves the floor.'],
    seventh: ['A seventh adds pull: it wants to resolve down.', 'Hear the extra tension: that is the seventh.', 'V7 leans harder toward home than V.'],
    cadence: ['Listen for where it lands: home, halfway, or somewhere surprising.', 'A deceptive cadence goes to vi instead of home.', 'The last two chords tell you how the phrase ends.'],
    general: ['Hear it once for the bass, once for the color.', 'Read the bass line while you listen. It carries the harmony.', 'Fewer listens means the progression stayed with you. That is the skill.'],
  };
  const HARDNESS = ['inversion', 'seventh', 'quality', 'cadence', 'swap', 'root'];

  // ---------------------------------------------------------------- a puzzle
  function levelProblems(key, lv, chords) {
    const p = [];
    for (const c of chords) {
      if (lv.pool && !c.sec && !lv.pool.includes(c.deg) && !(lv.patterns)) p.push(`degree ${c.deg} not used at this level`);
      if (!lv.inversions && c.inv) p.push('an inversion before Thursday');
      if (!lv.sevenths && isSeventh(c.quality)) p.push('a seventh before Friday');
      if (c.sec && !lv.secondary) p.push('a secondary dominant before Sunday');
    }
    if (chords.length >= 2 && !lv.patterns && !cadenceOf(chords)) p.push('no proper cadence');
    if (chords.length >= 2 && !lv.patterns && !(lv.cadences ?? { authentic: 1 })[cadenceOf(chords)]) p.push(`a ${cadenceOf(chords)} cadence at this level`);
    return p;
  }

  function puzzle(seed, level) {
    const lv = LEVELS[level];
    const checks = {
      ...M.choiceChecks({ harmony: true }),
      level: (c) => { const p = levelProblems(c.key, lv, c.chordsAnswer); return p.length ? p[0] : null; },
      voices: (c) => {
        if (lv.staff !== 'satb') return null;
        for (const v of c.satb) { const p = satbProblems(v); if (p.length) return p[0]; }
        return null;
      },
      range: (c) => (c.choices.every((p) => [...p.bars.flat(), ...(p.bass ?? []).flat()].every((e) => M.pitchesOf(e).every((x) => x.midi >= 38 && x.midi <= 84))) ? null : 'a note too far off the staff'),
    };
    return M.generate(`${seed}`, (r) => {
      const [tonic, mode] = lv.keys ? r.pick(lv.keys) : [null, lv.minor && r.chance(0.4) ? 'minor' : 'major'];
      const key = tonic ? M.makeKey(tonic, mode) : M.keyByFifths(r.int(-lv.fifths, lv.fifths), mode);
      const time = r.pick(lv.meters);
      const n = r.int(...lv.chords);
      let chords;
      if (level === 1) {
        const deg = r.int(0, 5);
        chords = [{ deg, quality: r.pick(['maj', 'min', 'dim', 'aug']), inv: 0 }];
      } else chords = progression(r, lv, key, lv.perBar === 2 && n % 2 ? n + 1 : n);
      if (!chords) return null;
      const v = voiced(key, lv, chords);
      if (!v) return null;
      const answerPiece = toPiece(key, time, lv.tempo, lv.perBar, v);
      const versions = [];
      const changes = [];
      const satb = [v.satb];
      const seen = new Set([JSON.stringify(M.harmonicForm(answerPiece))]);
      for (let t = 0; t < 60 && versions.length < lv.choices - 1; t++) {
        const kind = r.weighted(Object.entries(lv.changes));
        const ch = CHANGE[kind](r, key, lv, chords);
        if (!ch) continue;
        let vv;
        try {
          if (lv.staff === 'satb') {
            // Keep every other chord's voices; voice only the changed one, against its neighbors.
            const fixed = Object.fromEntries(v.satb.map((x, i) => [i, x]).filter(([i]) => i !== ch.at));
            const vs = voiceSATB(key, ch.chords, fixed);
            if (!vs) continue;
            vv = { top: vs.map((x) => [x[2].name, x[3].name]), bass: vs.map((x) => [x[0].name, x[1].name]), satb: vs };
          } else if (lv.staff === 'grand') {
            const k = voiceKeyboard(key, ch.chords[ch.at], ch.at ? toPitchList(v.top[ch.at - 1]) : null);
            if (!k) continue;
            vv = { top: v.top.map((x, i) => (i === ch.at ? k.upper.map((p) => p.name) : x)), bass: v.bass.map((x, i) => (i === ch.at ? [k.bass.name] : x)) };
          } else {
            const k = voiceTreble(key, ch.chords[ch.at], ch.at ? toPitchList(v.top[ch.at - 1]) : null);
            if (!k) continue;
            vv = { top: v.top.map((x, i) => (i === ch.at ? k.map((p) => p.name) : x)), bass: null };
          }
        } catch { continue; }
        const piece = toPiece(key, time, lv.tempo, lv.perBar, vv);
        const h = JSON.stringify(M.harmonicForm(piece));
        if (seen.has(h)) continue;
        // Spread the changes: with room to, no two of the same kind on the same chord.
        if (chords.length > 2 && changes.some((c) => c.what === ch.what && c.at === ch.at)) continue;
        seen.add(h);
        versions.push({ piece, chords: ch.chords });
        changes.push({ what: ch.what, at: ch.at });
        satb.push(vv.satb);
      }
      if (versions.length < lv.choices - 1) return null;
      const all = [{ piece: answerPiece, chords }, ...versions];
      const order = r.shuffle([...Array(lv.choices).keys()]);
      return {
        level, key, time, tempo: lv.tempo,
        choices: order.map((i) => all[i].piece),
        names: order.map((i) => all[i].chords.map((c) => [symbol(key, c), numeral(key, c)])),
        answer: order.indexOf(0),
        changes: order.filter((i) => i > 0).map((i) => changes[i - 1]),
        chordsAnswer: chords, satb: order.map((i) => satb[i]).filter(Boolean), cadence: cadenceOf(chords),
      };
    }, checks);
  }
  const toPitchList = (names) => names.map((n) => ({ name: n, midi: M.parsePitch(n).midi }));

  const pickLine = (list, id) => list[M.hashText(`${id}:moral`) % list.length];
  function moralFor(changes, id) {
    const kinds = changes.map((c) => c.what).sort((a, b) => HARDNESS.indexOf(a) - HARDNESS.indexOf(b));
    return pickLine(M.hashText(`${id}:general`) % 5 === 0 ? MORALS.general : MORALS[kinds[0]], id);
  }
  function explanationFor(changes) {
    const parts = changes.map((c) => WHAT[c.what](c.at));
    return `Each wrong choice changed one thing: ${parts.length > 1 ? `${parts.slice(0, -1).join('; ')}; and ${parts.at(-1)}` : parts[0]}.`;
  }
  function features(p) {
    const f = new Set([`${p.chordsAnswer.length} chord${p.chordsAnswer.length === 1 ? '' : 's'}`, M.timeName(p.time), M.keyName(p.key)]);
    if (p.chordsAnswer.some((c) => c.inv)) f.add('inversions');
    if (p.chordsAnswer.some((c) => isSeventh(c.quality))) f.add('sevenths');
    if (p.chordsAnswer.some((c) => c.sec)) f.add('secondary dominant');
    if (p.cadence) f.add(`${p.cadence} cadence`);
    if (LEVELS[p.level].staff !== 'treble') f.add(LEVELS[p.level].staff === 'satb' ? 'four voices' : 'grand staff');
    return [...f];
  }

  // The stored form, as in the bank and as Unlimited makes it: scores as text, the answer hidden
  // under the salt, chord names for after the puzzle, and what the game needs to play and explain.
  function stored(p, id) {
    const triad = (() => {
      const ts = tones(p.key, diatonic(p.key, 0));
      const lo = tonePitch(p.key, ts[0], 0).midi < 57 ? 1 : 0;
      return ts.map((t) => tonePitch(p.key, t, lo).midi);
    })();
    const lv = LEVELS[p.level];
    const intro = lv.intro === 'chord' ? [{ at: 0, dur: 2, midi: triad }] : lv.intro === 'tonic' ? [{ at: 0, dur: 2, midi: triad[0] }] : [];
    return {
      level: p.level,
      key: [p.key.tonic, p.key.mode],
      time: p.time,
      tempo: p.tempo,
      intro,
      maxAttempts: p.choices.length - 1,
      choices: p.choices.map(M.encode),
      names: p.names,
      k: M.hideAnswer(p.answer, p.choices.length, id, SALT),
      meta: { changes: p.changes.map((c) => `${c.what}:${c.at + 1}`), features: features(p) },
      explanation: explanationFor(p.changes),
      moral: moralFor(p.changes, id),
    };
  }
  function load(s) {
    const key = M.makeKey(s.key[0], s.key[1]);
    return { key, time: s.time, tempo: s.tempo, choices: s.choices.map((t) => M.decode(t, { key, time: s.time, tempo: s.tempo })) };
  }
  const answerOf = (s, id) => M.revealAnswer(s.k, s.choices.length, id, SALT);

  // Skills (FablesCore's Stats): the most telling thing in each puzzle.
  const CONCEPTS = [
    ['secondary', 'Secondary dominants', (f) => f.includes('secondary dominant')],
    ['voices', 'Four-voice writing', (f) => f.includes('four voices')],
    ['minor', 'Minor keys', (f) => f.some((x) => / minor$/.test(x))],
    ['sevenths', 'Seventh chords', (f) => f.includes('sevenths')],
    ['inversions', 'Inversions', (f) => f.includes('inversions')],
    ['progressions', 'Progressions', (f) => !f.includes('1 chord')],
    ['qualities', 'Chord qualities', () => true],
  ];
  const CONCEPT_LABELS = Object.fromEntries(CONCEPTS.map(([id, label]) => [id, label]));
  const conceptOf = (p) => (p?.meta?.features ? CONCEPTS.find(([, , has]) => has(p.meta.features))[0] : null);

  // ---------------------------------------------------------------- Unlimited, on demand
  const UNLIMITED_SEED = 'chordfables-unlimited-1';
  const levelOf = (n) => ((n - 1) % 7) + 1;
  const idOf = (n) => `ch-u-${n}`;
  const serialOf = (id) => { const m = /^ch-u-(\d+)$/.exec(id); return m ? Number(m[1]) : null; };
  function unlimited(n) {
    const id = idOf(n);
    const level = levelOf(n);
    return { id, serial: n, concept: 'harmony', level, difficulty: level, puzzleVersion: GEN_VERSION, ...stored(puzzle(`${UNLIMITED_SEED}:${n}`, level), id) };
  }

  return {
    GEN_VERSION, LEVELS, LEVEL_NAMES, MORALS, CONCEPT_LABELS, conceptOf,
    diatonic, tones, symbol, numeral, progression, cadenceOf, satbProblems, levelProblems, voiced, toPiece,
    puzzle, stored, load, answerOf, unlimited, levelOf, idOf, serialOf,
  };
});
