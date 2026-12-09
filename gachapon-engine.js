// The gachapon machine, without a screen: its art and limits, which words it
// hands out, how they pile up in the tray, the capsule's flight, and which
// piece a set of words matches. gachapon.js draws it in the home page (as
// window.GachaponEngine); gachapon.mjs draws it in a terminal (it gets a copy
// of this file from tools/build-text-index.mjs).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./shared.js'));
  else root.GachaponEngine = factory(root.SiteShared);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (shared) {
  const { cellWidth, hasHan } = shared;

  const randInt = (n) => Math.floor(Math.random() * n);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // The machine. "~" marks dome cells that hold capsules, "K" the crank's
  // spoke, "E" the cell a capsule leaves from. Every row has the same width.
  const ART = [
    '     .-\'\'\'\'\'\'\'\'\'-.     ',
    '   .\'~~~~~~~~~~~~~\'.   ',
    '  /~~~~~~~~~~~~~~~~~\\  ',
    ' |~~~~~~~~~~~~~~~~~~~| ',
    ' |~~~~~~~~~~~~~~~~~~~| ',
    '  \\~~~~~~~~~~~~~~~~~/  ',
    '   \'.~~~~~~~~~~~~~.\'   ',
    '   _|\'-----------\'|_   ',
    '  |  .-----------.  |  ',
    '  |  | thoughts  |  |  ',
    '  |  \'-----------\'  |  ',
    '  |       .---.     |  ',
    '  |      (  K  )    |  ',
    '  |       \'---\'  .--|  ',
    '  |              |  |_E',
    '  |______________|__|  ',
  ];
  const ART_W = ART[0].length;
  const ART_H = ART.length;
  const CAPSULES = 'oO@0';
  const SPOKES = ['|', '/', '-', '\\'];
  const SHARDS = "*.'`,";
  const WORDS_PER_EGG = 5;
  const MAX_EGGS = 5;
  // Words to pick before a match, after `eggs` capsules: 1, 3, 5, 7, 9.
  const minPicks = (eggs) => Math.max(1, 2 * eggs - 1);
  const STACK_TRAY_ROWS = 9;
  const MIN_SIDE_TRAY = 22;
  // Blank cells kept between two words on the same row of the tray, so each
  // word is easy to tell apart and to hit.
  const WORD_GAP = 2;

  // How long each animation frame stays up, in milliseconds.
  const FRAME_MS = { crank: 55, flight: 26, burst: 85, shard: 28 };

  const NOTES = {
    start: 'turn the crank',
    empty: 'the machine is empty',
    full: 'tray full · pick or [empty]',
  };

  // "2/5 eggs · picked 1/3": the count beside the buttons.
  const countLine = (eggs, picked) => {
    const need = minPicks(eggs);
    return `${eggs}/${MAX_EGGS} eggs · ${picked < need ? `picked ${picked}/${need}` : `picked ${picked}`}`;
  };

  // Words ---------------------------------------------------------------------

  const STOPWORDS = new Set(
    `a about above after again against all also although am an and another any anyone anything are aren't
    around as at be because been before being below between both but by can can't cannot could couldn't
    did didn't do does doesn't doing don't done down during each either else enough etc even ever every
    few for from further get gets given gives go goes going got had hadn't has hasn't have haven't having
    he her here hers herself him himself his how however i i'd i'll i'm i've if in into is isn't it it's
    its itself just least less let like made make makes many may me might more most much must my myself
    need needs no nor not now of off often on once one only onto or other others otherwise our ours
    ourselves out over own per perhaps quite rather really said same say says see seem seems shall she
    should shouldn't since so some something such than that that's the their theirs them themselves then
    there there's therefore these they they're thing things this those though through thus to too toward
    towards under until up upon us use used very via was wasn't way we we're were weren't what what's when
    where whether which while who whom whose why will with within without won't would wouldn't yet you
    your yours yourself also already always among anyway become becomes came come comes else first given
    instead indeed mean means once put said still take takes taken tell told two well went
    think thinks thought's find finds found kind sort lot lots`.split(/\s+/)
  );
  const AUTHOR_WORDS = new Set(['flora', 'gu']);

  // Chinese function words and pronouns, left out like the English stopwords.
  const STOPWORDS_ZH = new Set(
    `的 了 着 著 地 得 我 你 他 她 它 们 們 我们 我們 他们 他們 自己 是 在 和 与 與 也 都 就 不 没 沒 没有 沒有
    只 只是 把 被 一 一个 一個 个 個 这 這 那 这样 這樣 那样 那樣 会 會 要 又 呢 吗 嗎 啊 吧 有 上 下 里 裡
    来 來 去 到 说 說 道 但 但是 因为 因為 所以 如果 可是 还 還 还是 還是 却 卻 就是 不是 什么 什麼 怎么 怎麼
    之 其 而 以 於 于 为 為 矣 乎 哉 焉 此 亦 何 已 将 將 自 云 曰 者 也`.split(/\s+/)
  );

  // The prose of a Markdown piece: no title block, math, comments or link targets.
  const proseOf = (markdown) => {
    const rule = markdown.search(/^---\s*$/m);
    const body = rule >= 0 && rule < 600 ? markdown.slice(rule).replace(/^---\s*$/m, '') : markdown;
    return body
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g, ' ')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');
  };

  // Intl.Segmenter splits Chinese into dictionary words; with the 'zh' locale
  // it still splits English text by spaces, so it serves mixed text too.
  const segmenter =
    typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter('zh', { granularity: 'word' })
      : null;

  const tokenize = (text) => {
    const raw = [];
    if (segmenter) {
      for (const part of segmenter.segment(text)) {
        if (part.isWordLike) raw.push(part.segment);
      }
    } else {
      // Without a segmenter, every Chinese character counts as a word.
      raw.push(...(text.match(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}])+(?:['’][\p{L}]+)*/gu) || []));
    }
    return raw
      .map((w) => (hasHan(w) ? w : w.toLowerCase().replace(/’/g, "'").replace(/'s?$/, '')))
      .filter((w) => {
        // Letters only; never control or text-direction characters (the
        // terminal prints these words).
        if (!/\p{L}/u.test(w) || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(w)) return false;
        if (hasHan(w)) return !STOPWORDS_ZH.has(w);
        return w.length >= 3 && !STOPWORDS.has(w) && !AUTHOR_WORDS.has(w);
      });
  };

  // One record per readable piece: its word counts, total word count, and the
  // words the machine may hand out (none that appear in any piece's title).
  // `docs` are { title, src, … }; `readText(src)` returns the Markdown, and a
  // piece it cannot read has no words.
  const buildEntries = async (docs, readText) => {
    const titleWords = new Set(docs.flatMap((doc) => tokenize(doc.title)));
    const entries = await Promise.all(
      docs.map(async (doc) => {
        let text = '';
        try {
          text = proseOf(await readText(doc.src));
        } catch {
          // Unreadable (offline, or opened from file://).
        }
        const counts = new Map();
        tokenize(text).forEach((w) => counts.set(w, (counts.get(w) || 0) + 1));
        const total = [...counts.values()].reduce((a, b) => a + b, 0);
        const vocab = [...counts.keys()].filter((w) => !titleWords.has(w));
        return { doc, counts, total, vocab };
      })
    );
    return entries.filter((entry) => entry.vocab.length);
  };

  // Up to n words from the pieces that are not in `taken` (a Set, which gains
  // them) and pass `fits`.
  const sampleWords = (entries, n, taken, fits = () => true) => {
    const out = [];
    for (let tries = 0; out.length < n && tries < n * 40; tries += 1) {
      const entry = entries[randInt(entries.length)];
      const word = entry.vocab[randInt(entry.vocab.length)];
      if (word && !taken.has(word) && fits(word)) {
        taken.add(word);
        out.push(word);
      }
    }
    return out;
  };

  // The piece holding the most picked words; ties go to the piece where those
  // words make up more of the text. Returns { entry, hits }.
  const bestMatch = (entries, picked) =>
    entries
      .map((entry) => {
        const hits = picked.filter((w) => entry.counts.has(w));
        const density = hits.reduce((sum, w) => sum + entry.counts.get(w), 0) / (entry.total || 1);
        return { entry, hits, density };
      })
      .sort((a, b) => b.hits.length - a.hits.length || b.density - a.density)[0];

  // The machine -------------------------------------------------------------------

  const findMarker = (marker) => {
    for (let y = 0; y < ART_H; y += 1) {
      const x = ART[y].indexOf(marker);
      if (x >= 0) return { x, y };
    }
    return { x: 0, y: 0 };
  };
  const EXIT_AT = findMarker('E');
  // First column after the machine's base, where the tray's ground starts.
  const BASE_END = ART[ART_H - 1].lastIndexOf('|') + 1;
  const DOME_CELLS = [];
  ART.forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (c === '~') DOME_CELLS.push({ x, y });
    });
  });

  // A fresh scatter of capsules in the dome: "x,y" -> capsule character.
  const shuffleDome = () => {
    const dome = new Map();
    DOME_CELLS.forEach(({ x, y }) => {
      if ((x + y) % 2 === 0 && Math.random() < 0.72) dome.set(`${x},${y}`, CAPSULES[randInt(CAPSULES.length)]);
    });
    return dome;
  };

  // The machine as rows of cells, { char, kind }: kind is "cap" (with `cap`,
  // the capsule's index in CAPSULES), "spoke", or "" for the frame.
  const machineRows = (dome, spoke) =>
    ART.map((row, y) =>
      [...row].map((c, x) => {
        if (c === '~') {
          const cap = dome.get(`${x},${y}`);
          return cap ? { char: cap, kind: 'cap', cap: CAPSULES.indexOf(cap) } : { char: ' ', kind: '' };
        }
        if (c === 'K') return { char: SPOKES[spoke % SPOKES.length], kind: 'spoke' };
        return { char: c === 'E' ? '_' : c, kind: '' };
      })
    );

  // The tray ----------------------------------------------------------------------

  // Wide: the tray sits right of the machine, its ground line continuing the
  // machine's base. Narrow: the tray goes underneath. `floor` is the first row
  // below the tray; the ground's underscores run under its last row.
  const computeLayout = (cols) => {
    if (cols >= ART_W + 1 + MIN_SIDE_TRAY) {
      return { cols, rows: ART_H, machineX: 0, tray: { x0: ART_W + 1, x1: cols - 1, y0: 0, floor: ART_H }, floorX: BASE_END };
    }
    return {
      cols,
      rows: ART_H + STACK_TRAY_ROWS,
      machineX: Math.max(0, Math.floor((cols - ART_W) / 2)),
      tray: { x0: 0, x1: cols - 1, y0: ART_H, floor: ART_H + STACK_TRAY_ROWS },
      floorX: 0,
    };
  };

  // The stage for a width in columns, and which of its cells words fill.
  class Tray {
    constructor(cols) {
      this.layout = computeLayout(cols);
      this.clear();
    }

    clear() {
      this.grid = Array.from({ length: this.layout.rows }, () => new Array(this.layout.cols).fill(false));
    }

    fill(x, y, width) {
      for (let i = x; i < x + width; i += 1) this.grid[y][i] = true;
    }

    // Drop a word of `width` cells from the top of the tray at a fraction of
    // its width, and let it settle: it falls while there is room, slides off an
    // edge it overhangs, and sometimes rolls down a steep side of the pile.
    // Words on one row keep WORD_GAP blank cells between them. Returns {x, y}
    // or null; the cells stay free until fill().
    settle(width, frac) {
      const { grid } = this;
      const { x0, x1, y0, floor } = this.layout.tray;
      const maxX = x1 - width + 1;
      if (maxX < x0) return null;
      const occupied = (x, y) => x >= x0 && x <= x1 && grid[y][x];
      const fits = (x, y) => {
        if (x < x0 || x > maxX || y < y0 || y >= floor) return false;
        for (let i = x - WORD_GAP; i < x + width + WORD_GAP; i += 1) if (occupied(i, y)) return false;
        return true;
      };

      let x = clamp(Math.round(x0 + frac * (maxX - x0)), x0, maxX);
      let y = y0;
      if (!fits(x, y)) {
        // Find the nearest free spot along the top row.
        let found = false;
        for (let d = 1; d <= maxX - x0 && !found; d += 1) {
          for (const nx of [x - d, x + d]) {
            if (fits(nx, y)) {
              x = nx;
              found = true;
              break;
            }
          }
        }
        if (!found) return null;
      }

      for (let moves = 0; moves < 400; moves += 1) {
        if (y + 1 >= floor) break;
        if (fits(x, y + 1)) {
          y += 1;
          continue;
        }
        const support = [];
        for (let i = x; i < x + width; i += 1) if (grid[y + 1][i]) support.push(i);

        let dir = 0;
        if (!support.length) {
          // Held up only by the gap next to a neighbour: move away from it.
          const near = (from, to) => {
            for (let i = from; i <= to; i += 1) if (occupied(i, y + 1)) return true;
            return false;
          };
          const left = near(x - WORD_GAP, x - 1);
          const right = near(x + width, x + width + WORD_GAP - 1);
          dir = left && !right ? 1 : right && !left ? -1 : Math.random() < 0.5 ? -1 : 1;
        } else {
          const centre = x + (width - 1) / 2;
          const lo = support[0];
          const hi = support[support.length - 1];
          if (centre < lo - 0.5) dir = -1;
          else if (centre > hi + 0.5) dir = 1;
          else {
            const drop = (cx) => cx >= x0 && cx <= x1 && y + 2 < floor && !grid[y + 1][cx] && !grid[y + 2][cx];
            const leftDrop = drop(x - 1);
            const rightDrop = drop(x + width);
            if ((leftDrop || rightDrop) && Math.random() < 0.6) {
              dir = leftDrop && rightDrop ? (Math.random() < 0.5 ? -1 : 1) : leftDrop ? -1 : 1;
            }
          }
        }
        if (dir && fits(x + dir, y)) {
          x += dir;
          continue;
        }
        break;
      }
      return { x, y };
    }

    // Empties the grid and settles `words` ({ width, frac }) again in order,
    // giving each its new x and y. Returns the ones that still fit.
    refill(words) {
      this.clear();
      return words.filter((word) => {
        const spot = this.settle(word.width, word.frac);
        if (!spot) return false;
        Object.assign(word, spot);
        this.fill(spot.x, spot.y, word.width);
        return true;
      });
    }

    // One capsule's words, settled around one spot (most capsules land near the
    // middle), their cells already filled. Returns { words: [{ text, width,
    // frac, x, y }], landing }; `words` is empty when nothing fits. `taken` is
    // the Set of words already out.
    drop(entries, taken) {
      const { x0, x1 } = this.layout.tray;
      const trayWidth = x1 - x0 + 1;
      const landing = (Math.random() + Math.random()) / 2;
      const words = [];
      for (const text of sampleWords(entries, WORDS_PER_EGG, taken, (w) => cellWidth(w) <= trayWidth - 2)) {
        const width = cellWidth(text);
        const frac = clamp(landing + (Math.random() - 0.5) * 0.5, 0, 1);
        const spot = this.settle(width, frac);
        if (!spot) break;
        this.fill(spot.x, spot.y, width);
        words.push({ text, width, frac, ...spot });
      }
      return { words, landing };
    }
  }

  // Animation -------------------------------------------------------------------

  // Where a capsule bursts: just above the highest of its words, around where
  // it landed.
  const burstPoint = (layout, landing, words) => {
    const { x0, x1, y0 } = layout.tray;
    return {
      x: clamp(Math.round(x0 + landing * (x1 - x0)), x0 + 1, Math.max(x0 + 1, x1 - 2)),
      y: Math.max(y0, Math.min(...words.map((w) => w.y)) - 1),
    };
  };

  // The capsule's arc from the chute to (tx, ty): a quadratic curve through a
  // point above both ends, as a list of {x, y} cells.
  const flightPath = (layout, tx, ty) => {
    const sx = layout.machineX + EXIT_AT.x;
    const sy = EXIT_AT.y;
    const apex = Math.max(0, Math.min(sy, ty) - 2 - randInt(3));
    const steps = clamp(Math.round(Math.hypot(tx - sx, ty - sy) / 1.6), 8, 22);
    const cx = (sx + tx) / 2;
    const cy = apex - 1;
    const path = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * tx;
      const y = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ty;
      path.push({ x: Math.round(x), y: clamp(Math.round(y), 0, layout.rows - 1) });
    }
    return path;
  };

  // The capsule cracking open at (cx, cy): { glyph, x, y } per frame.
  const crackFrames = (layout, cx, cy) =>
    [['()', 0], ['( )', 1], ['\\*/', 1]].map(([glyph, back]) => ({ glyph, x: Math.max(layout.tray.x0, cx - back), y: cy }));

  // Then one shard flies to each word: frames, each a list of { glyph, x, y }.
  const shardFrames = (layout, cx, cy, words) => {
    const shards = words.map((word) => ({ word, glyph: SHARDS[randInt(SHARDS.length)], lift: 1 + randInt(3) }));
    const steps = 10;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      return shards.map(({ word, glyph, lift }) => {
        const tx = word.x + Math.floor((word.width - 1) / 2);
        const x = cx + (tx - cx) * t;
        const y = cy + (word.y - cy) * t - lift * 4 * t * (1 - t);
        return { glyph, x: Math.round(x), y: clamp(Math.round(y), 0, layout.rows - 1) };
      });
    });
  };

  const randomCapsule = () => CAPSULES[randInt(CAPSULES.length)];

  // Turns ---------------------------------------------------------------------------

  // Capsules come out one at a time; turns made meanwhile wait in
  // state.queued. `dropOne()` returns the words that landed, or null when none
  // fit, which ends the queue. Calls onEgg() as each capsule starts and
  // onLanded(words) once it is down. Returns NOTES.full, or '' when all landed.
  const drainQueue = async (state, dropOne, { onEgg, onLanded } = {}) => {
    while (state.queued > 0) {
      state.queued -= 1;
      state.eggs += 1;
      onEgg?.();
      const words = await dropOne();
      if (!words) {
        state.eggs -= 1;
        state.queued = 0;
        return NOTES.full;
      }
      onLanded?.(words);
    }
    return '';
  };

  return {
    randInt,
    clamp,
    sleep,
    ART,
    ART_W,
    ART_H,
    CAPSULES,
    SPOKES,
    WORDS_PER_EGG,
    MAX_EGGS,
    minPicks,
    FRAME_MS,
    NOTES,
    countLine,
    tokenize,
    buildEntries,
    sampleWords,
    bestMatch,
    shuffleDome,
    machineRows,
    Tray,
    burstPoint,
    flightPath,
    crackFrames,
    shardFrames,
    randomCapsule,
    drainQueue,
  };
});
