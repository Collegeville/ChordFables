// ChordFables: hear the harmony, pick the score that matches. Built on FablesCore: this file
// supplies the settings, the drawing of each puzzle (with the core's music pick-the-score cards,
// chords and the grand staff) and the checker. The progressions come from gen/chord.js, which
// also makes Unlimited puzzles on demand.

(function () {
  const G = window.ChordFablesGen;
  const M = window.FablesMusic;
  const loaded = new Map();
  const load = (puzzle) => {
    if (!loaded.has(puzzle.id)) loaded.set(puzzle.id, G.load(puzzle));
    return loaded.get(puzzle.id);
  };
  const answerOf = (puzzle) => G.answerOf(puzzle, puzzle.of ?? puzzle.id);
  const listens = (puzzle) => M.listensFor(puzzle.id);
  const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const NOTICE = 'The puzzles and their answers are open content, and you are welcome to browse them; reading ahead will spoil your own fun. Because the answers are public, use puzzle results for grading with caution.';

  Fables.start({
    game: {
      id: 'chordfables',
      name: 'ChordFables',
      tagline: 'Hear the harmony, find the score',
      icon: 'icons/icon.svg',
      color: '#4338ca',
      colorDark: '#a5b4fc',
      year: 2026,
      maxAttempts: 4,
      url: 'https://collegeville.github.io/ChordFables/',
      feedbackUrl: 'https://github.com/Collegeville/ChordFables/issues/new?title=Puzzle%20{id}%20({serial})', // problem reports, from every puzzle
      version: window.CHORDFABLES_BANK.version, // stamped by the publish; none when opened from disk
      levelLabels: G.LEVEL_NAMES,
      // Skills in Stats, and Unlimited's heading (every Unlimited puzzle's concept is 'harmony').
      conceptLabels: { ...G.CONCEPT_LABELS, harmony: 'Harmony' },
      help: `
        <h2>How to play</h2>
        <p>Press <strong>Play</strong> to hear a short chord progression. Below it are a few scores. One of them is what you heard; each of the others changes one chord. Choose the score that matches and press <strong>Check</strong>.</p>
        <ul>
          <li>Listen as often as you like. Fewer listens is better, and your count shows in your result.</li>
          <li>A wrong guess rules that score out, and you can try again. You have one try fewer than there are scores, so the last one is never a free win.</li>
          <li>Before the chords, a short sound tells you the key: the home chord early in the week, just the home note on Saturday. On Sunday you hear only the count-in.</li>
          <li>After you finish, every chord is labeled with its chord symbol and Roman numeral (C, Am, G7; I, vi, V7), you can hear every choice, and <strong>Show each chord as it plays</strong> lights each one up. The labels appear only then, since they would give the answer away.</li>
        </ul>
        <p>Keyboard: <kbd>Space</kbd> plays or replays, <kbd>1</kbd> to <kbd>5</kbd> or the arrow keys choose a score, <kbd>Enter</kbd> checks.</p>
        <p>The week climbs: Monday is a single chord in C (major, minor, diminished or augmented?), with three scores. Tuesday brings two chords, Wednesday three or four, and Thursday moves to the grand staff with inversions and ii. Friday adds seventh chords, Saturday minor keys, longer progressions and five scores. Sunday is the capstone: four voices, secondary dominants and deceptive cadences.</p>
        <p>Every progression is generated, never taken from a known piece, and every puzzle is checked by machine: exactly one score matches, every wrong score sounds different from the answer and from the others (judged by the bass and the notes sounding, so a chord revoiced an octave higher counts as the same), each changes exactly one thing about one chord, and the notation is standard.</p>
        <p>${NOTICE}</p>`,
      about: `
        <h2>Why these puzzles</h2>
        <p>ChordFables is a daily puzzle about harmony: hearing chords and reading them. A short progression plays, and you pick its score from a few that differ in one chord: its quality, its root, its bass note, a seventh, or the cadence. With EarFables (melody) and ClapFables (rhythm), it completes the set.</p>
        <h2>Why now</h2>
        <p>AI can now write, arrange and transcribe music in seconds. Whether the chords on the page are the chords in the music is still a judgment someone has to make, by ear and by eye. Musicians who hear harmony, and can name it, can check that work and correct it.</p>
        <p>Follow the bass: it usually names the chord.</p>
        <h2>What you'll learn</h2>
        <ol>
          <li><strong>Chord qualities:</strong> major, minor, diminished and augmented, by sound and by sight.</li>
          <li><strong>Function:</strong> tonic, predominant and dominant, and how progressions move between them.</li>
          <li><strong>Inversions and the bass:</strong> how the lowest note changes the way a chord leans.</li>
          <li><strong>Sevenths and cadences:</strong> V7's pull, and endings that are authentic, half or deceptive.</li>
          <li><strong>Voice leading:</strong> four voices moving smoothly, common tones held.</li>
        </ol>
        <h2>You need to hear it</h2>
        <p>ChordFables is a listening game. A player who can't hear the audio can't play it, and there is no way around that which would not give the answer away. The scores, with their chord names, are described in words for screen readers once a puzzle is finished.</p>
        <h2>Open answers</h2>
        <p>${NOTICE}</p>`,
    },

    bank: window.CHORDFABLES_BANK,

    // Skills in Stats: each puzzle's most telling feature (gen).
    conceptOf: G.conceptOf,

    unlimitedGenerator: {
      levels: [1, 2, 3, 4, 5, 6, 7],
      levelOf: G.levelOf,
      idOf: G.idOf,
      serialOf: G.serialOf,
      make: G.unlimited,
    },

    render(puzzle, area, play) {
      const p = load(puzzle);
      const answer = answerOf(puzzle);
      M.pickTheScore(area, {
        id: puzzle.id,
        choices: p.choices,
        piece: p.choices[answer],
        answer,
        play,
        labels: puzzle.names, // chord symbol and Roman numeral under each chord, once the puzzle is done
        unit: 'chord',
        sound: { voice: 'piano', countIn: true, intro: puzzle.intro },
        prompt: 'Listen, then choose the score that matches the chords.',
      });
    },

    check(puzzle, answer) {
      return answer === answerOf(puzzle) ? { correct: true, mark: 'hit' } : { correct: false, mark: 'miss' };
    },

    resultNote(puzzle, { screen }) {
      const n = listens(puzzle);
      return [
        Fables.el('p', { class: 'ch-listens' }, n ? `You listened ${times(n)}.` : 'You answered without listening.'),
        screen === 'results' && Fables.el('p', { class: 'ch-hear' }, 'Open the puzzle to see every chord named and hear how each choice differs.'),
      ].filter(Boolean);
    },

    shareNote(puzzle) {
      return `🎧 ${listens(puzzle)}`;
    },
  });
})();
