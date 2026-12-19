// Thoughts gachapon (home page): draws the machine in gachapon-engine.js in
// the page. Each turn of the crank (a click on the machine) drops one capsule,
// which bursts into five words taken from the Markdown entries of the Thoughts
// (never words from an entry's title); the words pile up in the tray. A
// session (until [clear]) holds at most five capsules. After n capsules,
// picking 2n - 1 words names the entry that contains the most of the picked
// words. The machine's label window says what to do next, rolling when the
// hint is too long to fit.
import { el, asciiRule, disclosure, markChinese, hasHan, isLocalMarkdownPath } from './shared.js';
import * as G from './gachapon-engine.js';
import { casualWritingDocuments } from '../data/papers-data.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// What the label window says.
const HINTS = {
  start: 'turn the crank',
  pick: (need, picked) =>
    `select ${need} word${need === 1 ? '' : 's'} to pick from my thoughts ... picked: ${picked}/${need}`,
  spent: 'sorry, no more eggs for you!',
  empty: 'the machine is empty',
  full: 'the tray is full: pick words or [clear]',
};

// A hint longer than the window rolls through it, one cell every ROLL_MS, with
// ROLL_GAP between the end and the next start. With reduced motion it shows a
// few words at a time instead, for PAGE_MS each.
const ROLL_MS = 220;
const ROLL_GAP = '   ';
const PAGE_MS = 2200;

// The hint is set at SCREEN_SCALE of the machine's type, between one blank
// cell at each edge of the window, so SCREEN_CHARS of its letters fit.
const SCREEN_SCALE = 0.75;
const SCREEN_TEXT_W = G.SCREEN_W - 2;
const SCREEN_CHARS = Math.floor(SCREEN_TEXT_W / SCREEN_SCALE);
const fitScreen = (text) => text.padEnd(SCREEN_CHARS).slice(0, SCREEN_CHARS);

const screenFrames = (text) => {
  if (text.length <= SCREEN_CHARS) return [fitScreen(text)];
  if (reduceMotion.matches) {
    const pages = [];
    let page = '';
    text.split(' ').forEach((word) => {
      if (page && page.length + 1 + word.length > SCREEN_CHARS) {
        pages.push(page);
        page = word;
      } else {
        page = page ? `${page} ${word}` : word;
      }
    });
    if (page) pages.push(page);
    return pages.map(fitScreen);
  }
  const loop = text + ROLL_GAP;
  return [...loop].map((_, i) => fitScreen((loop + loop).slice(i, i + SCREEN_CHARS)));
};

// The Thoughts entries, read once, when the machine first shows.
let entriesPromise = null;
const loadEntries = () => {
  if (!entriesPromise) {
    const docs = (Array.isArray(casualWritingDocuments) ? casualWritingDocuments : []).filter(
      (doc) => doc && doc.title && doc.type === 'markdown' && isLocalMarkdownPath(doc.src)
    );
    entriesPromise = G.buildEntries(docs, async (src) => {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    });
  }
  return entriesPromise;
};

// DOM ----------------------------------------------------------------

const buildDom = () => {
  const button = (label) => el('button', { className: 'gacha-btn', type: 'button', text: label });

  // The machine folds away under its own row, open at first.
  const head = el(
    'button',
    { className: 'gacha-head', type: 'button', attrs: { 'aria-controls': 'gacha-body' } },
    el('span', { className: 'branch', decorative: true }),
    el('span', { className: 'leaf-label', text: 'gachapon.exe' }),
    el('span', { className: 'caret', decorative: true })
  );

  // The machine is the crank's button: a click, Enter or Space turns it.
  const machine = el('pre', {
    className: 'gacha-machine',
    attrs: { role: 'button', tabindex: '0', 'aria-label': 'Turn the crank' },
  });
  const floor = el('span', { className: 'gacha-floor', decorative: true });
  const tray = el('div', { className: 'gacha-tray', attrs: { role: 'group', 'aria-label': 'Words from the machine' } });
  const capsule = el('span', { className: 'gacha-capsule', text: 'o', decorative: true, hidden: true });
  const probe = el('span', { className: 'gacha-probe', text: '0000000000', decorative: true });
  const stage = el('div', { className: 'gacha-stage' }, machine, floor, tray, capsule, probe);

  const clearButton = button('[clear]');
  const controls = el('div', { className: 'gacha-controls' }, clearButton);

  const result = el('div', { className: 'gacha-result', attrs: { 'aria-live': 'polite' } });
  // Read out by screen readers only: what each capsule held, and what to do next.
  // (The label window shows the same hints, but the machine reads as a button.)
  const status = el('p', { className: 'sr-only', attrs: { role: 'status' } });

  // Buttons and hints sit above the machine, at the right.
  const body = el('div', { className: 'ascii-box-body' }, controls, stage, result, status);
  const box = el('div', { className: 'ascii-box' }, asciiRule(), body, asciiRule());
  const leafBody = el('div', { className: 'leaf-body', id: 'gacha-body' }, box);
  const item = el('li', { className: 'gacha' }, head, leafBody);
  disclosure(head, leafBody, { open: true });

  return { item, stage, machine, floor, tray, capsule, probe, clearButton, result, status, screen: null };
};

// Puts the machine at the top of the home page's Thoughts list.
export const initGachapon = () => {
  const slots = document.getElementById('writings-slots');
  if (!slots) return;

  const ui = buildDom();
  slots.prepend(ui.item);

  const state = {
    ch: 9,
    line: 24,
    tray: null, // a GachaponEngine.Tray, once the stage has a width
    words: [], // { text, width, frac, x, y, node }
    picked: new Set(),
    eggs: 0, // capsules dropped this session (since the last [clear])
    queued: 0, // turns waiting for the capsule before them to land
    dispensing: false,
    spoke: 0,
    dome: G.shuffleDome(),
    matched: false,
    note: '', // a hint that stands until the next action: tray full, machine empty
    flash: '', // a hint shown for a moment: no more eggs
    flashTimer: 0,
  };

  // The label window --------------------------------------------------------

  const screen = { text: '', frames: screenFrames(''), frame: 0, timer: 0, visible: false };

  const showFrame = () => {
    if (ui.screen) ui.screen.textContent = screen.frames[screen.frame];
  };

  // Rolls only while the machine is on screen, in a visible tab.
  const runScreen = () => {
    clearInterval(screen.timer);
    screen.timer = 0;
    if (screen.frames.length < 2 || !screen.visible || document.hidden) return;
    screen.timer = setInterval(
      () => {
        screen.frame = (screen.frame + 1) % screen.frames.length;
        showFrame();
      },
      reduceMotion.matches ? PAGE_MS : ROLL_MS
    );
  };

  const setHint = (text) => {
    ui.machine.title = text;
    if (text === screen.text) return;
    screen.text = text;
    screen.frames = screenFrames(text);
    screen.frame = 0;
    showFrame();
    runScreen();
  };

  // One pass of a hint, then back to the usual one.
  const flashHint = (text) => {
    clearTimeout(state.flashTimer);
    state.flash = text;
    updateControls();
    const frames = screenFrames(text).length;
    state.flashTimer = setTimeout(() => {
      state.flash = '';
      updateControls();
    }, Math.max(2500, frames * (reduceMotion.matches ? PAGE_MS : ROLL_MS)));
  };

  const announce = (text) => {
    ui.status.textContent = text;
    markChinese(ui.status);
  };

  // Machine drawing: capsules in the dome, the crank's spoke.
  const drawMachine = () => {
    const fragment = document.createDocumentFragment();
    let screenNode = null;
    G.machineRows(state.dome, state.spoke).forEach((row, y) => {
      let plain = '';
      const flush = () => {
        if (plain) fragment.append(plain);
        plain = '';
      };
      row.forEach((cell) => {
        if (cell.kind === 'cap') {
          flush();
          fragment.append(el('span', { className: `gacha-cap gacha-cap-${cell.cap}`, text: cell.char }));
        } else if (cell.kind === 'screen') {
          // One box over the whole window, as wide as its cells, holding the
          // hint in smaller type.
          if (!screenNode) {
            flush();
            screenNode = el('span', { className: 'gacha-screen-text', text: screen.frames[screen.frame] });
            screenNode.style.fontSize = `${SCREEN_SCALE}em`;
            const box = fragment.appendChild(el('span', { className: 'gacha-screen' }, screenNode));
            box.style.width = `${SCREEN_TEXT_W}ch`;
          }
        } else if (cell.kind === 'spoke') {
          flush();
          fragment.append(el('span', { className: 'gacha-spoke', text: cell.char }));
        } else {
          plain += cell.char;
        }
      });
      plain += y < G.ART_H - 1 ? '\n' : '';
      flush();
    });
    ui.machine.replaceChildren(fragment);
    ui.screen = screenNode;
  };

  // Grid and layout ------------------------------------------------------

  const place = (node, x, y) => {
    node.style.left = `${x * state.ch}px`;
    node.style.top = `${y * state.line}px`;
  };

  const renderFrame = () => {
    const { layout } = state.tray;
    ui.stage.style.height = `${layout.rows * state.line}px`;
    place(ui.machine, layout.machineX, 0);
    ui.floor.textContent = '_'.repeat(Math.max(0, layout.cols - layout.floorX));
    place(ui.floor, layout.floorX, layout.tray.floor - 1);
  };

  // A new tray for a new width: the pile settles again in the same order,
  // and words that no longer fit leave.
  const relayout = (cols) => {
    state.tray = new G.Tray(cols);
    renderFrame();
    const kept = state.tray.refill(state.words);
    state.words.forEach((word) => {
      if (kept.includes(word)) {
        place(word.node, word.x, word.y);
      } else {
        word.node.remove();
        state.picked.delete(word.text);
      }
    });
    state.words = kept;
    updateControls();
    if (state.matched) syncMatch();
  };

  const measure = () => {
    const ch = ui.probe.getBoundingClientRect().width / 10;
    const width = ui.stage.clientWidth;
    if (!ch || !width) return false;
    state.ch = ch;
    state.line = parseFloat(getComputedStyle(ui.stage).lineHeight) || 24;
    const cols = Math.floor(width / ch);
    if (state.tray && state.tray.layout.cols === cols) renderFrame();
    else relayout(cols);
    return true;
  };

  // Controls and matching ---------------------------------------------------

  const isSpent = () => state.eggs + state.queued >= G.MAX_EGGS;

  const hint = () => {
    if (state.flash) return state.flash;
    if (state.note) return state.note;
    const need = G.minPicks(state.eggs);
    if (state.eggs && state.picked.size < need) return HINTS.pick(need, state.picked.size);
    return isSpent() ? HINTS.spent : HINTS.start;
  };

  const updateControls = () => {
    const spent = isSpent();
    ui.machine.classList.toggle('is-spent', spent);
    ui.machine.setAttribute('aria-disabled', String(spent));
    ui.clearButton.disabled = state.dispensing || (!state.eggs && !state.words.length);
    setHint(hint());
  };

  const clearMatch = () => {
    if (!state.matched) return;
    state.matched = false;
    state.words.forEach((word) => word.node.classList.remove('is-hit', 'is-miss'));
    ui.result.replaceChildren();
  };

  const toggleWord = (word) => {
    const on = !state.picked.has(word.text);
    if (on) state.picked.add(word.text);
    else state.picked.delete(word.text);
    word.node.setAttribute('aria-pressed', String(on));
    state.note = '';
    updateControls();
    syncMatch();
  };

  const makeWordNode = (word) => {
    const node = el('button', { className: 'gacha-word', type: 'button', text: word.text, attrs: { 'aria-pressed': 'false' } });
    if (hasHan(word.text)) node.lang = 'zh';
    node.addEventListener('click', () => toggleWord(word));
    return node;
  };

  const match = async () => {
    const entries = await loadEntries();
    const picked = [...state.picked];
    if (!entries.length || state.dispensing || picked.length < G.minPicks(state.eggs)) return;

    const best = G.bestMatch(entries, picked);
    const hitSet = new Set(best.hits);
    state.matched = true;
    state.words.forEach((word) => {
      word.node.classList.remove('is-hit', 'is-miss');
      if (state.picked.has(word.text)) word.node.classList.add(hitSet.has(word.text) ? 'is-hit' : 'is-miss');
    });

    const link = el('a', { className: 'gacha-match', text: best.entry.doc.title });
    link.href = `writings.html?doc=${encodeURIComponent(best.entry.doc.id)}`;
    ui.result.replaceChildren(
      el('p', {}, '>> ', link, ` (${best.hits.length}/${picked.length} words)`),
      el('p', { className: 'gacha-shared', text: `   ${best.hits.join(' · ')}` })
    );
    markChinese(ui.result);
  };

  // Matches as soon as enough words are picked, and again after each change.
  const syncMatch = () => {
    clearMatch();
    if (state.eggs && !state.dispensing && state.picked.size >= G.minPicks(state.eggs)) match();
  };

  // Dispensing ---------------------------------------------------------------

  const crank = async (animate) => {
    for (let i = 0; i < (animate ? G.SPOKES.length : 1); i += 1) {
      state.spoke += 1;
      state.dome = G.shuffleDome();
      drawMachine();
      if (animate) await G.sleep(G.FRAME_MS.crank);
    }
  };

  // The capsule arcs over from the chute, cracks open, and one shard flies
  // to each of its words.
  const fly = async (landing, words) => {
    const { layout } = state.tray;
    const target = G.burstPoint(layout, landing, words);
    ui.capsule.hidden = false;
    ui.capsule.textContent = G.randomCapsule();
    for (const { x, y } of G.flightPath(layout, target.x, target.y)) {
      place(ui.capsule, x, y);
      await G.sleep(G.FRAME_MS.flight);
    }
    for (const { glyph, x, y } of G.crackFrames(layout, target.x, target.y)) {
      ui.capsule.textContent = glyph;
      place(ui.capsule, x, y);
      await G.sleep(G.FRAME_MS.burst);
    }
    ui.capsule.hidden = true;
    const frames = G.shardFrames(layout, target.x, target.y, words);
    const shards = frames[0].map(({ glyph }) =>
      ui.stage.appendChild(el('span', { className: 'gacha-capsule', text: glyph, decorative: true }))
    );
    for (const frame of frames) {
      frame.forEach(({ x, y }, i) => place(shards[i], x, y));
      await G.sleep(G.FRAME_MS.shard);
    }
    shards.forEach((shard) => shard.remove());
  };

  // One capsule: its words land around one spot in the tray. Returns the
  // words that landed, or null without turning the crank when none fit.
  const dispenseEgg = async (entries, animate) => {
    const { words, landing } = state.tray.drop(entries, new Set(state.words.map((w) => w.text)));
    if (!words.length) return null;
    words.forEach((word) => {
      word.node = makeWordNode(word);
    });
    // Listed now so a resize mid-flight moves these words with the rest.
    state.words.push(...words);

    await crank(animate);
    if (animate) await fly(landing, words);
    const landed = words.filter((word) => state.words.includes(word)); // a resize may have dropped some
    landed.forEach((word) => {
      place(word.node, word.x, word.y);
      word.node.classList.add('is-new');
      ui.tray.appendChild(word.node);
      setTimeout(() => word.node.classList.remove('is-new'), 900);
    });
    return landed.map((word) => word.text);
  };

  const dispense = async () => {
    state.dispensing = true;
    updateControls();
    let note = '';
    try {
      const entries = await loadEntries();
      if (!entries.length) {
        state.queued = 0;
        note = HINTS.empty;
        return;
      }
      const animate = !reduceMotion.matches;
      const ended = await G.drainQueue(state, () => dispenseEgg(entries, animate), {
        onEgg: updateControls,
        onLanded: (texts) => {
          const need = G.minPicks(state.eggs);
          announce(
            `Capsule ${state.eggs} of ${G.MAX_EGGS}: ${texts.join(', ')}. ` +
              `Pick ${need} word${need === 1 ? '' : 's'} in the tray.`
          );
        },
      });
      if (ended === G.NOTES.full) note = HINTS.full;
    } finally {
      state.dispensing = false;
      state.note = note;
      updateControls();
      if (note) announce(note === HINTS.empty ? 'The machine is empty.' : 'The tray is full: pick words or clear it.');
      syncMatch();
    }
  };

  const turn = () => {
    if (isSpent()) {
      if (hint() !== HINTS.spent) flashHint(HINTS.spent);
      announce('No more eggs: clear the tray to start over.');
      return;
    }
    if (!state.tray && !measure()) return;
    clearMatch();
    state.note = '';
    state.queued += 1;
    updateControls();
    if (!state.dispensing) dispense();
  };

  const clearTray = () => {
    if (state.dispensing) return;
    state.words.forEach((word) => word.node.remove());
    state.words = [];
    state.picked.clear();
    state.eggs = 0;
    state.matched = false;
    state.note = '';
    clearTimeout(state.flashTimer);
    state.flash = '';
    ui.result.replaceChildren();
    state.tray?.clear();
    updateControls();
    announce('Tray cleared.');
  };

  ui.machine.addEventListener('click', turn);
  ui.machine.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) turn();
  });
  ui.clearButton.addEventListener('click', clearTray);

  new IntersectionObserver(([entry]) => {
    screen.visible = entry.isIntersecting;
    runScreen();
  }).observe(ui.machine);
  document.addEventListener('visibilitychange', runScreen);
  reduceMotion.addEventListener('change', () => {
    screen.text = '';
    updateControls();
  });

  drawMachine();
  updateControls();

  // The list starts folded away, so size the stage once it is visible, and
  // again whenever its width changes. Start reading the texts at that point.
  const observer = new ResizeObserver(() => {
    if (measure()) loadEntries();
  });
  observer.observe(ui.stage);
};
