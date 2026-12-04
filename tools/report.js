#!/usr/bin/env node
// Prints sample puzzles for each level, with what they contain, so the climb can be checked by eye:
//   node tools/report.js [samples per level, default 3]
'use strict';
const M = require('../fables-core/music/model.js');
const G = require('../gen/chord.js');

const n = Number(process.argv[2] ?? 3);
for (let level = 1; level <= 7; level++) {
  const lv = G.LEVELS[level];
  console.log(`\n== Level ${level} (${G.LEVEL_NAMES[level]}): ${lv.chords.join('–')} chords, ${lv.staff} staff, ${lv.choices} choices, ${lv.tempo} bpm, intro: ${lv.intro}`);
  const tally = {};
  for (let k = 1; k <= 200; k++) {
    const p = G.puzzle(`report:${level}:${k}`, level);
    for (const c of p.changes) tally[c.what] = (tally[c.what] ?? 0) + 1;
    if (k > n) continue;
    const s = G.stored(p, `report-${k}`);
    const names = (i) => s.names[i].map(([sym, rn]) => `${sym} (${rn})`).join(' – ');
    console.log(`  #${k} ${M.keyName(p.key)}, ${M.timeName(p.time)}; features: ${s.meta.features.join(', ')}`);
    console.log(`     answer      ${names(p.answer)}`);
    p.choices.forEach((c, i) => { if (i !== p.answer) console.log(`     ${p.changes[i > p.answer ? i - 1 : i].what.padEnd(12)}${names(i)}`); });
    console.log(`     score       ${s.choices[p.answer]}`);
    console.log(`     moral: ${s.moral}`);
  }
  console.log(`  change types over 200 puzzles: ${JSON.stringify(tally)}`);
}
