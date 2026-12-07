// Thoughts gachapon (home page). Each turn of the crank drops one capsule,
// which bursts into WORDS_PER_EGG words taken from the Markdown entries of
// window.casualWritingDocuments (never words from an entry's title); the words
// pile up in the tray. A session (until [empty]) holds at most MAX_EGGS
// capsules. After n capsules, picking at least 2n - 1 words and pressing
// "match" names the entry that contains the most of the picked words.
(function () {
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
  const minPicks = (eggs) => Math.max(1, 2 * eggs - 1);
  const STACK_TRAY_ROWS = 9;
  const MIN_SIDE_TRAY = 22;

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
  const WIDE_CHAR = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6]/u;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const randInt = (n) => Math.floor(Math.random() * n);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // Cells a string takes on the grid: CJK characters take two.
  const cellWidth = (text) => [...text].reduce((sum, c) => sum + (WIDE_CHAR.test(c) ? 2 : 1), 0);

  // Text ---------------------------------------------------------------

  const isLocalMarkdownPath = (path) =>
    typeof path === 'string' && /^[\w-]+(\/[\w.-]+)*\.md$/.test(path) && !path.includes('..');

  // The prose of a Markdown entry: no title block, math, comments or link targets.
  const proseOf = (markdown) => {
    const rule = markdown.search(/^---\s*$/m);
    const body = rule >= 0 && rule < 600 ? markdown.slice(rule).replace(/^---\s*$/m, '') : markdown;
    return body
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g, ' ')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');
  };

  // Chinese function words and pronouns, left out like the English stopwords.
  const STOPWORDS_ZH = new Set(
    `的 了 着 著 地 得 我 你 他 她 它 们 們 我们 我們 他们 他們 自己 是 在 和 与 與 也 都 就 不 没 沒 没有 沒有
    只 只是 把 被 一 一个 一個 个 個 这 這 那 这样 這樣 那样 那樣 会 會 要 又 呢 吗 嗎 啊 吧 有 上 下 里 裡
    来 來 去 到 说 說 道 但 但是 因为 因為 所以 如果 可是 还 還 还是 還是 却 卻 就是 不是 什么 什麼 怎么 怎麼
    之 其 而 以 於 于 为 為 矣 乎 哉 焉 此 亦 何 已 将 將 自 云 曰 者 也`.split(/\s+/)
  );
  const HAN = /\p{Script=Han}/u;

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
      .map((w) => (HAN.test(w) ? w : w.toLowerCase().replace(/’/g, "'").replace(/'s?$/, '')))
      .filter((w) => {
        if (!/\p{L}/u.test(w)) return false;
        if (HAN.test(w)) return !STOPWORDS_ZH.has(w);
        return w.length >= 3 && !STOPWORDS.has(w) && !AUTHOR_WORDS.has(w);
      });
  };

  // One record per readable entry: its word counts, total word count, and the
  // words the machine may hand out (none that appear in any entry's title).
  let entriesPromise = null;
  const loadEntries = () => {
    if (entriesPromise) return entriesPromise;
    const docs = (Array.isArray(window.casualWritingDocuments) ? window.casualWritingDocuments : []).filter(
      (doc) => doc && doc.title && doc.type === 'markdown' && isLocalMarkdownPath(doc.src)
    );
    const titleWords = new Set(docs.flatMap((doc) => tokenize(doc.title)));
    entriesPromise = Promise.all(
      docs.map(async (doc) => {
        let text = '';
        try {
          const response = await fetch(doc.src);
          if (response.ok) text = proseOf(await response.text());
        } catch (error) {
          // Unreadable (e.g. opened from file://): the entry has no words.
        }
        const counts = new Map();
        tokenize(text).forEach((w) => counts.set(w, (counts.get(w) || 0) + 1));
        const total = [...counts.values()].reduce((a, b) => a + b, 0);
        const vocab = [...counts.keys()].filter((w) => !titleWords.has(w));
        return { doc, counts, total, vocab };
      })
    ).then((entries) => entries.filter((entry) => entry.vocab.length));
    return entriesPromise;
  };

  // DOM ----------------------------------------------------------------

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const buildDom = () => {
    const item = el('li', 'gacha');

    // The machine folds away under its own row, open at first.
    const head = el('button', 'gacha-head');
    head.type = 'button';
    head.setAttribute('aria-expanded', 'true');
    head.setAttribute('aria-controls', 'gacha-body');
    const branch = el('span', 'branch');
    branch.setAttribute('aria-hidden', 'true');
    const caret = el('span', 'caret');
    caret.setAttribute('aria-hidden', 'true');
    head.append(branch, el('span', 'leaf-label', 'gachapon.exe'), caret);

    const box = el('div', 'ascii-box');
    const rule = () => {
      const r = el('div', 'ascii-rule');
      r.setAttribute('aria-hidden', 'true');
      r.appendChild(el('i'));
      return r;
    };
    const body = el('div', 'ascii-box-body');

    const stage = el('div', 'gacha-stage');
    const machine = el('pre', 'gacha-machine');
    machine.setAttribute('aria-hidden', 'true');
    machine.title = 'Turn the crank';
    const floor = el('span', 'gacha-floor');
    floor.setAttribute('aria-hidden', 'true');
    const tray = el('div', 'gacha-tray');
    tray.setAttribute('role', 'group');
    tray.setAttribute('aria-label', 'Words from the machine');
    const capsule = el('span', 'gacha-capsule', 'o');
    capsule.setAttribute('aria-hidden', 'true');
    capsule.hidden = true;
    const probe = el('span', 'gacha-probe', '0000000000');
    probe.setAttribute('aria-hidden', 'true');
    stage.append(machine, floor, tray, capsule, probe);

    const controls = el('div', 'gacha-controls');
    const turnButton = el('button', 'gacha-btn', '[turn]');
    turnButton.type = 'button';
    const count = el('span', 'gacha-count');
    const matchButton = el('button', 'gacha-btn', '[match]');
    matchButton.type = 'button';
    const clearButton = el('button', 'gacha-btn', '[empty]');
    clearButton.type = 'button';
    controls.append(turnButton, matchButton, clearButton, count);

    const result = el('div', 'gacha-result');
    result.setAttribute('aria-live', 'polite');

    // Buttons and hints sit above the machine, at the right.
    body.append(controls, stage, result);
    box.append(rule(), body, rule());
    const leafBody = el('div', 'leaf-body');
    leafBody.id = 'gacha-body';
    leafBody.appendChild(box);
    item.append(head, leafBody);

    head.addEventListener('click', () => {
      const open = head.getAttribute('aria-expanded') !== 'true';
      head.setAttribute('aria-expanded', String(open));
      leafBody.hidden = !open;
    });

    return { item, stage, machine, floor, tray, capsule, probe, turnButton, matchButton, clearButton, count, result };
  };

  // The machine ----------------------------------------------------------

  const findMarker = (marker) => {
    for (let y = 0; y < ART_H; y += 1) {
      const x = ART[y].indexOf(marker);
      if (x >= 0) return { x, y };
    }
    return { x: 0, y: 0 };
  };
  const SPOKE_AT = findMarker('K');
  const EXIT_AT = findMarker('E');
  // First column after the machine's base, where the tray's ground starts.
  const BASE_END = ART[ART_H - 1].lastIndexOf('|') + 1;

  const domeCells = [];
  ART.forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (c === '~') domeCells.push({ x, y });
    });
  });

  const init = () => {
    const slots = document.getElementById('writings-slots');
    if (!slots) return;

    const ui = buildDom();
    slots.prepend(ui.item);

    const state = {
      ch: 9,
      line: 24,
      layout: null,
      grid: [],
      words: [], // { text, width, frac, x, y, node }
      picked: new Set(),
      eggs: 0, // capsules dropped this session (since the last [empty])
      queued: 0, // turns waiting for the capsule before them to land
      dispensing: false,
      spoke: 0,
      dome: new Map(),
      matched: false,
    };

    // Machine drawing: capsules in the dome, the crank's spoke.
    const shuffleDome = () => {
      state.dome.clear();
      domeCells.forEach(({ x, y }) => {
        if ((x + y) % 2 === 0 && Math.random() < 0.72) {
          state.dome.set(`${x},${y}`, CAPSULES[randInt(CAPSULES.length)]);
        }
      });
    };

    const drawMachine = () => {
      const fragment = document.createDocumentFragment();
      ART.forEach((row, y) => {
        let plain = '';
        const flush = () => {
          if (plain) fragment.append(plain);
          plain = '';
        };
        [...row].forEach((c, x) => {
          if (c === '~') {
            const cap = state.dome.get(`${x},${y}`);
            if (cap) {
              flush();
              fragment.append(el('span', `gacha-cap gacha-cap-${CAPSULES.indexOf(cap)}`, cap));
            } else {
              plain += ' ';
            }
          } else if (c === 'K') {
            flush();
            fragment.append(el('span', 'gacha-spoke', SPOKES[state.spoke % SPOKES.length]));
          } else if (c === 'E') {
            plain += '_';
          } else {
            plain += c;
          }
        });
        plain += y < ART_H - 1 ? '\n' : '';
        flush();
      });
      ui.machine.replaceChildren(fragment);
    };

    // Grid and layout ------------------------------------------------------

    const place = (node, x, y) => {
      node.style.left = `${x * state.ch}px`;
      node.style.top = `${y * state.line}px`;
    };

    // Wide: the tray sits right of the machine, its ground line continuing the
    // machine's base. Narrow: the tray goes underneath. `floor` is the first
    // row below the tray; the ground's underscores run under its last row.
    const computeLayout = (cols) => {
      if (cols >= ART_W + 1 + MIN_SIDE_TRAY) {
        return {
          cols,
          rows: ART_H,
          machineX: 0,
          tray: { x0: ART_W + 1, x1: cols - 1, y0: 0, floor: ART_H },
          floorX: BASE_END,
        };
      }
      return {
        cols,
        rows: ART_H + STACK_TRAY_ROWS,
        machineX: Math.max(0, Math.floor((cols - ART_W) / 2)),
        tray: { x0: 0, x1: cols - 1, y0: ART_H, floor: ART_H + STACK_TRAY_ROWS },
        floorX: 0,
      };
    };

    const resetGrid = () => {
      const { layout } = state;
      state.grid = Array.from({ length: layout.rows }, () => new Array(layout.cols).fill(false));
    };

    const mark = (x, y, width, value) => {
      for (let i = x; i < x + width; i += 1) state.grid[y][i] = value;
    };

    // Drop a word of `width` cells from the top of the tray at a fraction of
    // its width, and let it settle: it falls while there is room, slides off
    // an edge it overhangs, and sometimes rolls down a steep side of the pile.
    // Words on one row keep a blank cell between them. Returns {x, y} or null.
    const settle = (width, frac) => {
      const { x0, x1, y0, floor } = state.layout.tray;
      const maxX = x1 - width + 1;
      if (maxX < x0) return null;
      const occupied = (x, y) => x >= x0 && x <= x1 && state.grid[y][x];
      const fits = (x, y) => {
        if (x < x0 || x > maxX || y < y0 || y >= floor) return false;
        for (let i = x - 1; i <= x + width; i += 1) if (occupied(i, y)) return false;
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
        for (let i = x; i < x + width; i += 1) if (state.grid[y + 1][i]) support.push(i);

        let dir = 0;
        if (!support.length) {
          // Held up only by the gap next to a neighbour: move away from it.
          const left = occupied(x - 1, y + 1);
          const right = occupied(x + width, y + 1);
          dir = left && !right ? 1 : right && !left ? -1 : Math.random() < 0.5 ? -1 : 1;
        } else {
          const centre = x + (width - 1) / 2;
          const lo = support[0];
          const hi = support[support.length - 1];
          if (centre < lo - 0.5) dir = -1;
          else if (centre > hi + 0.5) dir = 1;
          else {
            const drop = (cx) =>
              cx >= x0 && cx <= x1 && y + 2 < floor && !state.grid[y + 1][cx] && !state.grid[y + 2][cx];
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
    };

    const renderFrame = () => {
      const { layout } = state;
      ui.stage.style.height = `${layout.rows * state.line}px`;
      place(ui.machine, layout.machineX, 0);
      const floorWidth = layout.cols - layout.floorX;
      ui.floor.textContent = '_'.repeat(Math.max(0, floorWidth));
      place(ui.floor, layout.floorX, layout.tray.floor - 1);
    };

    // Rebuild the pile for a new width, keeping the words' order.
    const relayout = () => {
      resetGrid();
      renderFrame();
      const kept = [];
      state.words.forEach((word) => {
        const spot = settle(word.width, word.frac);
        if (!spot) {
          word.node.remove();
          state.picked.delete(word.text);
          return;
        }
        Object.assign(word, spot);
        mark(spot.x, spot.y, word.width, true);
        place(word.node, spot.x, spot.y);
        kept.push(word);
      });
      state.words = kept;
      updateControls();
    };

    const measure = () => {
      const ch = ui.probe.getBoundingClientRect().width / 10;
      const width = ui.stage.clientWidth;
      if (!ch || !width) return false;
      state.ch = ch;
      state.line = parseFloat(getComputedStyle(ui.stage).lineHeight) || 24;
      const cols = Math.floor(width / ch);
      if (state.layout && state.layout.cols === cols) {
        renderFrame();
        return true;
      }
      state.layout = computeLayout(cols);
      relayout();
      return true;
    };

    // Controls and matching ---------------------------------------------------

    const updateControls = () => {
      const n = state.picked.size;
      const need = minPicks(state.eggs);
      const spent = state.eggs + state.queued >= MAX_EGGS;
      ui.turnButton.disabled = spent;
      ui.machine.classList.toggle('is-spent', spent);
      ui.machine.title = spent ? 'Out of capsules: [empty] to start over' : 'Turn the crank';
      ui.clearButton.disabled = state.dispensing || (!state.eggs && !state.words.length);
      ui.matchButton.disabled = state.dispensing || n < need;
      if (!state.eggs) {
        ui.count.textContent = 'turn the crank';
      } else {
        const picks = n < need ? `picked ${n}/${need}` : `picked ${n}`;
        ui.count.textContent = `${state.eggs}/${MAX_EGGS} eggs · ${picks}`;
      }
    };

    const clearMatch = () => {
      if (!state.matched) return;
      state.matched = false;
      state.words.forEach((word) => word.node.classList.remove('is-hit', 'is-miss'));
      ui.result.replaceChildren();
    };

    const toggleWord = (word) => {
      clearMatch();
      const on = !state.picked.has(word.text);
      if (on) state.picked.add(word.text);
      else state.picked.delete(word.text);
      word.node.setAttribute('aria-pressed', String(on));
      updateControls();
    };

    const makeWordNode = (word) => {
      const node = el('button', 'gacha-word', word.text);
      node.type = 'button';
      node.setAttribute('aria-pressed', 'false');
      node.addEventListener('click', () => toggleWord(word));
      return node;
    };

    const match = async () => {
      const entries = await loadEntries();
      const picked = [...state.picked];
      if (!entries.length || state.dispensing || picked.length < minPicks(state.eggs)) return;

      // Most picked words in common wins; ties go to the entry where those
      // words make up more of the text.
      const scored = entries
        .map((entry) => {
          const hits = picked.filter((w) => entry.counts.has(w));
          const density = hits.reduce((sum, w) => sum + entry.counts.get(w), 0) / (entry.total || 1);
          return { entry, hits, density };
        })
        .sort((a, b) => b.hits.length - a.hits.length || b.density - a.density);
      const best = scored[0];
      const hitSet = new Set(best.hits);

      state.matched = true;
      state.words.forEach((word) => {
        word.node.classList.remove('is-hit', 'is-miss');
        if (state.picked.has(word.text)) word.node.classList.add(hitSet.has(word.text) ? 'is-hit' : 'is-miss');
      });

      const line1 = el('p');
      line1.append('>> ');
      const link = el('a', 'gacha-match', best.entry.doc.title);
      link.href = `writings.html?doc=${encodeURIComponent(best.entry.doc.id)}`;
      line1.append(link, ` (${best.hits.length}/${picked.length} words)`);
      const line2 = el('p', 'gacha-shared', `   ${best.hits.join(' · ')}`);
      ui.result.replaceChildren(line1, line2);
    };

    // Dispensing ---------------------------------------------------------------

    const crank = async (animate) => {
      if (!animate) {
        state.spoke += 1;
        shuffleDome();
        drawMachine();
        return;
      }
      for (let i = 0; i < SPOKES.length; i += 1) {
        state.spoke += 1;
        shuffleDome();
        drawMachine();
        await sleep(55);
      }
    };

    // A capsule rolls off the chute and arcs over to (tx, ty).
    const fly = async (tx, ty) => {
      const sx = state.layout.machineX + EXIT_AT.x;
      const sy = EXIT_AT.y;
      const apex = Math.max(0, Math.min(sy, ty) - 2 - randInt(3));
      const steps = clamp(Math.round(Math.hypot(tx - sx, ty - sy) / 1.6), 8, 22);
      ui.capsule.hidden = false;
      ui.capsule.textContent = CAPSULES[randInt(CAPSULES.length)];
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        // Quadratic curve through a control point above both ends.
        const cx = (sx + tx) / 2;
        const cy = apex - 1;
        const x = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * tx;
        const y = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ty;
        place(ui.capsule, Math.round(x), clamp(Math.round(y), 0, state.layout.rows - 1));
        await sleep(26);
      }
    };

    // The capsule cracks open at (cx, cy) and bursts: one shard flies to the
    // spot of each of its words.
    const burst = async (cx, cy, words) => {
      const left = state.layout.tray.x0;
      const frames = [['()', 0], ['( )', 1], ['\\*/', 1]];
      for (const [glyph, back] of frames) {
        ui.capsule.textContent = glyph;
        place(ui.capsule, Math.max(left, cx - back), cy);
        await sleep(85);
      }
      ui.capsule.hidden = true;
      const shards = words.map((word) => {
        const node = el('span', 'gacha-capsule', SHARDS[randInt(SHARDS.length)]);
        node.setAttribute('aria-hidden', 'true');
        ui.stage.appendChild(node);
        return { node, word, lift: 1 + randInt(3) };
      });
      const steps = 10;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        shards.forEach(({ node, word, lift }) => {
          const tx = word.x + Math.floor((word.width - 1) / 2);
          const x = cx + (tx - cx) * t;
          const y = cy + (word.y - cy) * t - lift * 4 * t * (1 - t);
          place(node, Math.round(x), clamp(Math.round(y), 0, state.layout.rows - 1));
        });
        await sleep(28);
      }
      shards.forEach(({ node }) => node.remove());
    };

    // Up to n words not already in the tray, each passing `fits`.
    const sample = (entries, n, fits) => {
      const taken = new Set(state.words.map((w) => w.text));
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

    // One capsule: its words land around one spot in the tray. Returns false,
    // without turning the crank, when none of them fit.
    const dispenseEgg = async (entries, animate) => {
      const trayWidth = state.layout.tray.x1 - state.layout.tray.x0 + 1;
      // Most capsules land around the middle of the tray.
      const landing = (Math.random() + Math.random()) / 2;
      const words = [];
      for (const text of sample(entries, WORDS_PER_EGG, (w) => cellWidth(w) <= trayWidth - 2)) {
        const width = cellWidth(text);
        const frac = clamp(landing + (Math.random() - 0.5) * 0.5, 0, 1);
        const spot = settle(width, frac);
        if (!spot) break;
        const word = { text, width, frac, ...spot };
        word.node = makeWordNode(word);
        mark(spot.x, spot.y, width, true);
        // Listed now so a resize mid-flight moves these words with the rest.
        state.words.push(word);
        words.push(word);
      }
      if (!words.length) return false;

      await crank(animate);
      if (animate) {
        const { x0, x1, y0 } = state.layout.tray;
        const cx = clamp(Math.round(x0 + landing * (x1 - x0)), x0 + 1, Math.max(x0 + 1, x1 - 2));
        const cy = Math.max(y0, Math.min(...words.map((w) => w.y)) - 1);
        await fly(cx, cy);
        await burst(cx, cy, words);
      }
      words.forEach((word) => {
        if (!state.words.includes(word)) return; // dropped by a resize
        place(word.node, word.x, word.y);
        word.node.classList.add('is-new');
        ui.tray.appendChild(word.node);
        setTimeout(() => word.node.classList.remove('is-new'), 900);
      });
      return true;
    };

    // Capsules come out one at a time; turns made meanwhile wait their turn.
    const dispense = async () => {
      state.dispensing = true;
      updateControls();
      let note = '';
      try {
        const entries = await loadEntries();
        if (!entries.length) {
          state.queued = 0;
          note = 'the machine is empty';
          return;
        }
        const animate = !reduceMotion.matches;
        while (state.queued > 0) {
          state.queued -= 1;
          state.eggs += 1;
          updateControls();
          if (!(await dispenseEgg(entries, animate))) {
            state.eggs -= 1;
            state.queued = 0;
            note = 'tray full · pick or [empty]';
          }
        }
      } finally {
        state.dispensing = false;
        updateControls();
        if (note) ui.count.textContent = note;
      }
    };

    const turn = () => {
      if (state.eggs + state.queued >= MAX_EGGS || (!state.layout && !measure())) return;
      clearMatch();
      state.queued += 1;
      updateControls();
      if (!state.dispensing) dispense();
    };

    const empty = () => {
      if (state.dispensing) return;
      state.words.forEach((word) => word.node.remove());
      state.words = [];
      state.picked.clear();
      state.eggs = 0;
      state.matched = false;
      ui.result.replaceChildren();
      if (state.layout) resetGrid();
      updateControls();
    };

    ui.turnButton.addEventListener('click', turn);
    ui.machine.addEventListener('click', turn);
    ui.matchButton.addEventListener('click', match);
    ui.clearButton.addEventListener('click', empty);

    shuffleDome();
    drawMachine();
    updateControls();

    // The list starts folded away, so size the stage once it is visible, and
    // again whenever its width changes. Start reading the texts at that point.
    const observer = new ResizeObserver(() => {
      if (measure()) loadEntries();
    });
    observer.observe(ui.stage);
  };

  document.addEventListener('DOMContentLoaded', init);
})();
