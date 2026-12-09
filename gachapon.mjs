#!/usr/bin/env node
// gachapon.exe in a terminal: the word machine from the Thoughts section of
// https://flor-g.github.io. Each turn of the crank drops one capsule, which
// bursts into five words from the site's Thoughts (never words from a title);
// the words pile up in the tray. After n capsules (at most five until you
// empty the tray), pick at least 2n - 1 words and match: the machine names the
// piece that holds the most of them.
//
// Play (needs Node.js 18 or later):
//   curl -O https://flor-g.github.io/gachapon.mjs && node gachapon.mjs
//
// Keys: t turn the crank · arrows or hjkl move between words · space or enter
// pick a word · m match · e empty the tray · q quit. A click works too: on the
// machine to turn it, on a word to pick it, or on [turn] [match] [empty].
//
// Options:
//   --plain        one line per event and typed commands (turn, pick 3, match),
//                  for screen readers and braille displays. Also used when the
//                  output is not a terminal, or TERM=dumb.
//   --still        no animation
//   --site <where> read the pieces from another copy of the site: a URL, or a
//                  folder such as a local checkout (--site .)
//
// Everything between engine:start and engine:end is copied from shared.js and
// gachapon-engine.js by tools/build-text-index.mjs; edit it there.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

// engine:start
// Copied from shared.js and gachapon-engine.js by tools/build-text-index.mjs.
const SiteShared = (() => {
  const module = { exports: {} };
// Helpers shared by every part of the site: the pages (site.js, markdown.js
// and gachapon.js read them as window.SiteShared), the build script (which
// loads this file with require) and the terminal gachapon (gachapon.mjs gets a
// copy of this file from tools/build-text-index.mjs). The DOM helpers at the
// end are only called in the browser.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SiteShared = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Paths and documents -----------------------------------------------------

  // A file on this site with the given extension, e.g. "materials/thesis/draft2.md":
  // no absolute paths, no other sites, no "..".
  const isLocalPath = (path, ext) =>
    typeof path === 'string' && new RegExp(`^[\\w-]+(/[\\w.-]+)*\\.${ext}$`).test(path) && !path.includes('..');
  const isLocalMarkdownPath = (path) => isLocalPath(path, 'md');

  const hasValidDocId = (id) => (id || id === 0) && !String(id).startsWith('REPLACE_WITH');

  // `modified` is an ISO date ("2026-10-01"). Newest first; undated entries keep
  // their original order after the dated ones.
  const sortByModified = (documents) =>
    documents
      .map((doc, index) => ({ doc, index }))
      .sort((a, b) => {
        const da = a.doc.modified || '';
        const db = b.doc.modified || '';
        if (da !== db) {
          if (!da) return 1;
          if (!db) return -1;
          return da < db ? 1 : -1;
        }
        return a.index - b.index;
      })
      .map(({ doc }) => doc);

  // "2026-11-09" -> "11/09/2026"; undated documents show `blank`.
  const formatShortDate = (iso, blank = '--/--/----') => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return match ? `${match[2]}/${match[3]}/${match[1]}` : blank;
  };

  const GOOGLE_PATHS = { gdoc: 'document', gsheet: 'spreadsheets', gslide: 'presentation' };
  const GOOGLE_MIME_PATHS = {
    'application/vnd.google-apps.document': 'document',
    'application/vnd.google-apps.spreadsheet': 'spreadsheets',
    'application/vnd.google-apps.presentation': 'presentation',
  };
  // view: "preview" (embedded) or "view" (opened on its own).
  const googleFileUrl = (path, id, view) => `https://docs.google.com/${path}/d/${encodeURIComponent(id)}/${view}`;
  const driveFileUrl = (id, view) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/${view}`;
  const youtubeId = (embedUrl) => /\/embed\/([\w-]+)/.exec(embedUrl || '')?.[1] || null;
  const isGithubRepo = (url) => typeof url === 'string' && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(url);

  const typeOf = (doc) => (typeof doc?.type === 'string' ? doc.type.toLowerCase() : '');

  // The address the site's viewer frame shows for a document (papers-data.js
  // entry or part), or null.
  const embedSrc = (doc) => {
    if (!doc || !hasValidDocId(doc.id)) return null;
    if (doc.embedUrl) return doc.embedUrl;
    const type = typeOf(doc);
    if (type === 'markdown') {
      return isLocalMarkdownPath(doc.src) ? `reader.html?src=${encodeURIComponent(doc.src)}` : null;
    }
    // A PDF hosted on this site, shown in the browser's own PDF viewer.
    if (type === 'pdf') return isLocalPath(doc.src, 'pdf') ? `${doc.src}#navpanes=0` : null;
    const googlePath = GOOGLE_PATHS[type] || (doc.mimeType && GOOGLE_MIME_PATHS[doc.mimeType]);
    if (googlePath) return googleFileUrl(googlePath, doc.id, 'preview');
    const download = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(doc.id)}`;
    return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(download)}`;
  };

  // Where a document can be read without the site's viewer pages:
  // { kind: 'md' | 'pdf' | 'gdoc' | 'gsheet' | 'gslide' | 'web', path?, url? },
  // `path` for files on this site. Null when there is nowhere.
  const readableFile = (doc) => {
    const type = typeOf(doc);
    if (type === 'markdown' && isLocalMarkdownPath(doc.src)) return { kind: 'md', path: doc.src };
    if (type === 'pdf' && isLocalPath(doc.src, 'pdf')) return { kind: 'pdf', path: doc.src };
    if (GOOGLE_PATHS[type] && hasValidDocId(doc.id)) {
      return { kind: type, url: googleFileUrl(GOOGLE_PATHS[type], doc.id, 'view') };
    }
    if (typeof doc?.url === 'string' && /^https?:/i.test(doc.url)) return { kind: 'web', url: doc.url };
    return null;
  };

  // Text ----------------------------------------------------------------------

  // Characters a terminal or the monospace grid draws two cells wide (CJK).
  const WIDE_CHAR = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/u;
  const cellWidth = (text) => [...text].reduce((sum, c) => sum + (WIDE_CHAR.test(c) ? 2 : 1), 0);

  const hasHan = (text) => /\p{Script=Han}/u.test(text);
  const countHan = (text) => (String(text).match(/\p{Script=Han}/gu) || []).length;
  // A run of Chinese, with the spaces and CJK punctuation inside it.
  const HAN_RUN = /\p{Script=Han}(?:[\p{Script=Han}　-〿＀-￯\s]*\p{Script=Han})?/gu;

  const escapeHtml = (value) =>
    String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // Chinese in mostly-English text is marked lang="zh", so screen readers read
  // it with a Chinese voice instead of spelling it out. For escaped text only
  // (no tags).
  const wrapChineseHtml = (escaped) => escaped.replace(HAN_RUN, (run) => `<span lang="zh">${run}</span>`);

  // The home page's lists -----------------------------------------------------

  const GITHUB_MARK_PATH =
    'M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z';
  const NEW_TAB = ' target="_blank" rel="noopener noreferrer"';
  const NEW_TAB_NOTE = '<span class="sr-only">(opens in a new tab)</span>';

  // A GitHub icon linking to a document's code. It sits beside the menu entry
  // rather than inside it, since a link cannot contain another link or button.
  const repoLinkHtml = (repo, name) =>
    isGithubRepo(repo)
      ? `<a class="repo-link" href="${escapeHtml(repo)}"${NEW_TAB} title="Code on GitHub" aria-label="${escapeHtml(
          `Code on GitHub: ${name} (opens in a new tab)`
        )}"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="${GITHUB_MARK_PATH}"></path></svg></a>`
      : '';

  // One entry of the home page's Research / Thoughts / Projects lists. site.js
  // renders it with links to the viewer pages; the build script writes it into
  // index.html with links to the files themselves.
  const leafHtml = ({ href, label, title, docId, external, repo }) => {
    const attrs =
      (title ? ` title="${escapeHtml(title)}"` : '') +
      (docId !== undefined ? ` data-doc-id="${escapeHtml(docId)}"` : '') +
      (external ? NEW_TAB : '');
    const mark = external ? ` <span class="leaf-ext" aria-hidden="true">↗</span>${NEW_TAB_NOTE}` : '';
    const repoLink = repoLinkHtml(repo, label);
    return (
      `<li${repoLink ? ' class="has-repo"' : ''}><a class="leaf" href="${escapeHtml(href)}"${attrs}>` +
      `<span class="branch" aria-hidden="true"></span><span class="leaf-label">${wrapChineseHtml(escapeHtml(label))}${mark}</span>` +
      `</a>${repoLink}</li>`
    );
  };

  // DOM (browser only) ------------------------------------------------------------

  // el('button', { className: 'toc-link', type: 'button', decorative: false }, child, …).
  // `text` sets the text, `decorative: true` hides it from screen readers,
  // `attrs` sets attributes; any other key is set as a property (type, id,
  // title, hidden, lang, src …).
  const el = (tag, props = {}, ...children) => {
    const { className, text, decorative, attrs, ...properties } = props;
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    if (decorative) node.setAttribute('aria-hidden', 'true');
    Object.entries(attrs || {}).forEach(([name, value]) => node.setAttribute(name, value));
    Object.assign(node, properties);
    node.append(...children);
    return node;
  };

  // The dashed line drawn above and below every ASCII box.
  const asciiRule = () => el('div', { className: 'ascii-rule', decorative: true }, el('i'));

  // A button that shows and hides something: keeps aria-expanded and the
  // panel's `hidden` in step, and toggles on click. `apply(open)` replaces the
  // hiding, for panels shown another way (a class, a data attribute). Returns
  // setOpen(open), for opening or closing it from code.
  const disclosure = (button, panel, { open = false, apply } = {}) => {
    const setOpen = (value) => {
      button.setAttribute('aria-expanded', String(value));
      if (apply) apply(value);
      else if (panel) panel.hidden = !value;
    };
    button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
    setOpen(open);
    return setOpen;
  };

  // Wraps the Chinese runs in text under `root` in lang="zh" (see
  // wrapChineseHtml). Text already inside a lang="zh" element is left alone.
  const markChinese = (root) => {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (hasHan(node.data) && !node.parentElement?.closest('[lang^="zh"], script, style, title')) nodes.push(node);
    }
    nodes.forEach((node) => {
      const fragment = document.createDocumentFragment();
      let last = 0;
      for (const match of node.data.matchAll(HAN_RUN)) {
        fragment.append(node.data.slice(last, match.index), el('span', { lang: 'zh', text: match[0] }));
        last = match.index + match[0].length;
      }
      fragment.append(node.data.slice(last));
      node.replaceWith(fragment);
    });
  };

  return {
    isLocalPath,
    isLocalMarkdownPath,
    hasValidDocId,
    sortByModified,
    formatShortDate,
    driveFileUrl,
    youtubeId,
    isGithubRepo,
    embedSrc,
    readableFile,
    WIDE_CHAR,
    cellWidth,
    hasHan,
    countHan,
    escapeHtml,
    wrapChineseHtml,
    repoLinkHtml,
    leafHtml,
    el,
    asciiRule,
    disclosure,
    markChinese,
  };
});
  return module.exports;
})();
const GachaponEngine = (() => {
  const module = { exports: {} };
  const require = () => SiteShared;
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
  return module.exports;
})();
// engine:end

const { cellWidth, isLocalMarkdownPath } = SiteShared;
const G = GachaponEngine;

// Options -------------------------------------------------------------------------

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (flag('--help') || flag('-h')) {
  console.log('Usage: node gachapon.mjs [--plain] [--still] [--site <url or folder>]');
  console.log('Keys: t turn · arrows/hjkl move · space/enter pick · m match · e empty · q quit');
  console.log('--plain: line by line, for screen readers (commands: turn, pick, match, empty, tray, quit)');
  process.exit(0);
}

const DEFAULT_SITE = 'https://flor-g.github.io/';
const siteArg = option('--site') || DEFAULT_SITE;
const siteIsUrl = /^https?:\/\//i.test(siteArg);
const siteBase = siteIsUrl ? (siteArg.endsWith('/') ? siteArg : `${siteArg}/`) : resolve(siteArg);
const still = flag('--still');
const plain = flag('--plain') || process.env.TERM === 'dumb' || !process.stdout.isTTY || !process.stdin.isTTY;
if (siteIsUrl && typeof fetch !== 'function') {
  console.error(`gachapon.mjs needs Node.js 18 or later (this is ${process.version}).`);
  process.exit(1);
}

// Text coming from the site, made safe to print: no control characters.
const clean = (text) => String(text).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '');

const readSite = async (path) => {
  if (!siteIsUrl) return readFile(join(siteBase, path), 'utf8');
  const response = await fetch(new URL(path, siteBase));
  if (!response.ok) throw new Error(`${response.status} for ${path}`);
  return response.text();
};

// Where a piece can be read, for the match line.
const placeOf = (doc) => (siteIsUrl ? `curl -s ${new URL(doc.src, siteBase)}` : join(siteBase, doc.src));

// The pieces to draw words from: the Thoughts listed in the site's index.json.
const loadEntries = async () => {
  const index = JSON.parse(await readSite('index.json'));
  const docs = (Array.isArray(index.thoughts) ? index.thoughts : [])
    .map((entry) => {
      const file = (entry.files || []).find((f) => f.kind === 'md' && isLocalMarkdownPath(f.path));
      return file && entry.title ? { title: clean(entry.title), id: entry.id, src: file.path } : null;
    })
    .filter(Boolean);
  return G.buildEntries(docs, readSite);
};

// State ------------------------------------------------------------------------------

// The stage is at most this wide, so the tray stays near the machine.
const MAX_COLS = 80;
// Rows above the stage (controls, gap) and below it (gap, three result lines, help).
const TOP = 2;
const BOTTOM = 5;

const state = {
  tray: null, // a GachaponEngine.Tray for the window's width
  words: [], // { text, width, frac, x, y, landed, fresh }
  picked: new Set(),
  focus: null,
  eggs: 0,
  queued: 0,
  dispensing: false,
  spoke: 0,
  dome: G.shuffleDome(),
  match: null, // { title, hits, total, place }
  hitSet: null,
  note: 'reading the thoughts…',
  capsule: null, // { glyph, x, y }
  shards: [], // { glyph, x, y }
  entries: null,
  buttons: [], // click areas of [turn] [match] [empty]
};

const spent = () => state.eggs + state.queued >= G.MAX_EGGS;
const canTurn = () => !spent() && state.entries && state.entries.length > 0;
const canMatch = () => !state.dispensing && state.entries && state.picked.size >= G.minPicks(state.eggs) && state.eggs > 0;
const canEmpty = () => !state.dispensing && (state.eggs > 0 || state.words.length > 0);

const stageCols = () => Math.min(MAX_COLS, (process.stdout.columns || 80) - 2);

// A new tray when the window's width changes: the pile settles again in the
// same order, and words that no longer fit leave.
const measure = () => {
  const cols = stageCols();
  if (state.tray && state.tray.layout.cols === cols) return;
  state.tray = new G.Tray(cols);
  const kept = state.tray.refill(state.words);
  state.words.forEach((word) => {
    if (!kept.includes(word)) state.picked.delete(word.text);
  });
  state.words = kept;
  if (state.focus && !kept.includes(state.focus)) state.focus = null;
};

// Drawing -------------------------------------------------------------------------------

const noColor = 'NO_COLOR' in process.env;
const trueColor = /truecolor|24bit/i.test(process.env.COLORTERM || '');
const fg = (hex, c256) => {
  if (noColor) return '';
  if (!trueColor) return `38;5;${c256}`;
  const n = parseInt(hex.slice(1), 16);
  return `38;2;${n >> 16};${(n >> 8) & 255};${n & 255}`;
};
const bg = (hex, c256) => (noColor ? '' : fg(hex, c256).replace(/^38/, '48'));
// The site's colours: emphasis #bf3a0a, accent #d6a594.
const EMPHASIS = fg('#bf3a0a', 166);
const ACCENT = fg('#d6a594', 180);
const STYLES = {
  plain: '',
  dim: '2',
  bold: '1',
  cap0: EMPHASIS || '1',
  cap1: ACCENT,
  cap2: '',
  cap3: '2',
  spoke: [EMPHASIS, '1'].filter(Boolean).join(';'),
  word: '',
  fresh: ACCENT || '1',
  picked: noColor ? '7' : [bg('#bf3a0a', 166), fg('#e6e4e3', 254)].join(';'),
  miss: '2',
  title: [EMPHASIS, '1'].filter(Boolean).join(';'),
};

const makeScreen = (w, h) => Array.from({ length: h }, () => Array.from({ length: w }, () => ({ c: ' ', s: 'plain' })));

// Writes text into the screen; a wide character takes two cells, the second
// left empty. A cell overwritten in half a wide character blanks the other half.
const put = (screen, x, y, text, s = 'plain', extra = '') => {
  const row = screen[y];
  if (!row) return;
  for (const c of text) {
    const w = cellWidth(c);
    if (x < 0 || x + w > row.length) {
      x += w;
      continue;
    }
    for (let i = x; i < x + w; i += 1) {
      if (row[i].c === '' && i > 0) row[i - 1] = { c: ' ', s: row[i - 1].s };
      if (row[i + 1] && row[i + 1].c === '' && !(i + 1 < x + w)) row[i + 1] = { c: ' ', s: row[i + 1].s };
    }
    row[x] = { c, s, extra };
    if (w === 2) row[x + 1] = { c: '', s, extra };
    x += w;
  }
};

const sgr = (cell) => {
  const codes = [STYLES[cell.s], cell.extra].filter(Boolean).join(';');
  return `\x1b[0${codes ? `;${codes}` : ''}m`;
};

const paint = (screen) => {
  let outText = '\x1b[H';
  screen.forEach((row, y) => {
    let last = null;
    row.forEach((cell) => {
      if (cell.c === '') return;
      const code = sgr(cell);
      if (code !== last) {
        outText += code;
        last = code;
      }
      outText += cell.c;
    });
    outText += '\x1b[0m\x1b[K';
    if (y < screen.length - 1) outText += '\r\n';
  });
  outText += '\x1b[J';
  process.stdout.write(outText);
};

const termSize = () => ({ w: process.stdout.columns || 80, h: process.stdout.rows || 24 });

const origin = () => ({ x: 1, y: TOP });

const draw = () => {
  measure();
  const { w, h } = termSize();
  const { layout } = state.tray;
  const need = { w: G.ART_W + 2, h: TOP + layout.rows + BOTTOM };
  const screen = makeScreen(w, h);
  if (w < need.w || h < need.h) {
    put(screen, 0, 0, 'Make the window bigger:', 'bold');
    put(screen, 0, 1, `at least ${need.w} x ${need.h}, now ${w} x ${h}`);
    put(screen, 0, 2, 'q quits', 'dim');
    paint(screen);
    return;
  }
  const o = origin();

  // Controls, at the right above the machine.
  state.buttons = [];
  const parts = [
    ['[turn]', 'turn', canTurn()],
    ['[match]', 'match', canMatch()],
    ['[empty]', 'empty', canEmpty()],
  ];
  const count = state.note || (state.eggs ? G.countLine(state.eggs, state.picked.size) : G.NOTES.start);
  // In a narrow window the title gives way, then the count drops a row.
  const buttonsWidth = parts.reduce((sum, [label]) => sum + label.length + 1, 0);
  const TITLE = 'gachapon.exe';
  const countBelow = buttonsWidth + cellWidth(count) > layout.cols;
  const rowWidth = buttonsWidth + (countBelow ? 0 : cellWidth(count));
  const withTitle = rowWidth + TITLE.length + 2 <= layout.cols;
  if (withTitle) put(screen, o.x, 0, TITLE, 'title');
  let cx = o.x + Math.max(withTitle ? TITLE.length + 2 : 0, layout.cols - rowWidth);
  const countX = cx;
  parts.forEach(([label, action, enabled]) => {
    put(screen, cx, 0, label, enabled ? 'bold' : 'dim');
    state.buttons.push({ action, x0: cx, x1: cx + label.length - 1, y: 0 });
    cx += label.length + 1;
  });
  if (countBelow) put(screen, countX, 1, count, 'dim');
  else put(screen, cx, 0, count, 'dim');

  // The machine.
  const isSpent = spent();
  G.machineRows(state.dome, state.spoke).forEach((row, y) => {
    row.forEach((cell, x) => {
      const style =
        cell.kind === 'cap' ? `cap${cell.cap}` : cell.kind === 'spoke' ? (isSpent ? 'plain' : 'spoke') : isSpent ? 'dim' : 'plain';
      put(screen, o.x + layout.machineX + x, o.y + y, cell.char, style);
    });
  });

  // The tray's ground, then the words on it.
  put(screen, o.x + layout.floorX, o.y + layout.tray.floor - 1, '_'.repeat(Math.max(0, layout.cols - layout.floorX)));
  state.words.forEach((word) => {
    if (!word.landed) return;
    const on = state.picked.has(word.text);
    let s = word.fresh ? 'fresh' : 'word';
    if (on) s = 'picked';
    if (state.hitSet && on && !state.hitSet.has(word.text)) s = 'miss';
    put(screen, o.x + word.x, o.y + word.y, word.text, s, word === state.focus ? '4' : '');
  });
  if (state.capsule) put(screen, o.x + state.capsule.x, o.y + state.capsule.y, state.capsule.glyph, 'cap0');
  state.shards.forEach((shard) => put(screen, o.x + shard.x, o.y + shard.y, shard.glyph, 'cap1'));

  // The match, under the stage.
  const ry = o.y + layout.rows + 1;
  if (state.match) {
    const m = state.match;
    put(screen, o.x, ry, '>> ', 'plain');
    put(screen, o.x + 3, ry, m.title, 'title');
    put(screen, o.x + 3 + cellWidth(m.title), ry, ` (${m.hits.length}/${m.total} words)`);
    put(screen, o.x, ry + 1, `   ${m.hits.join(' · ')}`, 'dim');
    put(screen, o.x, ry + 2, `   ${m.place}`, 'dim');
  }
  const HELP = ['t turn · ←↑↓→ move · space pick · m match · e empty · q quit', 't turn · space pick · m match · q quit'];
  put(screen, o.x, h - 1, HELP.find((line) => cellWidth(line) <= layout.cols) || HELP[1], 'dim');
  paint(screen);
};

// Words and focus --------------------------------------------------------------------------

const landed = () => state.words.filter((w) => w.landed);

// Arrow keys: left and right step through the words in reading order; up and
// down go to the nearest word on a row above or below.
const moveFocus = (dir) => {
  const words = landed().sort((a, b) => a.y - b.y || a.x - b.x);
  if (!words.length) return;
  const cur = state.focus && words.includes(state.focus) ? state.focus : null;
  if (!cur) {
    state.focus = words[0];
    return;
  }
  if (dir === 'left' || dir === 'right') {
    const i = words.indexOf(cur);
    state.focus = words[(i + (dir === 'right' ? 1 : words.length - 1)) % words.length];
    return;
  }
  const centre = (w) => w.x + w.width / 2;
  const rows = words.filter((w) => (dir === 'up' ? w.y < cur.y : w.y > cur.y));
  if (!rows.length) return;
  const nearestY = dir === 'up' ? Math.max(...rows.map((w) => w.y)) : Math.min(...rows.map((w) => w.y));
  const row = rows.filter((w) => w.y === nearestY);
  row.sort((a, b) => Math.abs(centre(a) - centre(cur)) - Math.abs(centre(b) - centre(cur)));
  state.focus = row[0];
};

const clearMatch = () => {
  state.match = null;
  state.hitSet = null;
};

const toggleWord = (word) => {
  if (!word) return;
  clearMatch();
  if (state.picked.has(word.text)) state.picked.delete(word.text);
  else state.picked.add(word.text);
  state.focus = word;
};

const match = () => {
  if (!canMatch()) return;
  const picked = [...state.picked];
  const best = G.bestMatch(state.entries, picked);
  state.hitSet = new Set(best.hits);
  state.match = { title: best.entry.doc.title, hits: best.hits, total: picked.length, place: placeOf(best.entry.doc) };
};

const empty = () => {
  if (!canEmpty()) return;
  state.words = [];
  state.picked.clear();
  state.focus = null;
  state.eggs = 0;
  state.note = '';
  clearMatch();
  state.tray?.clear();
};

// Dispensing ----------------------------------------------------------------------------------

const frame = async (ms) => {
  draw();
  await G.sleep(ms);
};

const crank = async () => {
  const turns = still ? 1 : G.SPOKES.length;
  for (let i = 0; i < turns; i += 1) {
    state.spoke += 1;
    state.dome = G.shuffleDome();
    if (!still) await frame(G.FRAME_MS.crank);
  }
};

// The capsule arcs over from the chute, cracks open, and one shard flies to
// each of its words.
const fly = async (landing, words) => {
  const { layout } = state.tray;
  const target = G.burstPoint(layout, landing, words);
  const glyph = G.randomCapsule();
  for (const { x, y } of G.flightPath(layout, target.x, target.y)) {
    state.capsule = { glyph, x, y };
    await frame(G.FRAME_MS.flight);
  }
  for (const crack of G.crackFrames(layout, target.x, target.y)) {
    state.capsule = crack;
    await frame(G.FRAME_MS.burst);
  }
  state.capsule = null;
  for (const shards of G.shardFrames(layout, target.x, target.y, words)) {
    state.shards = shards;
    await frame(G.FRAME_MS.shard);
  }
  state.shards = [];
};

// One capsule: its words land around one spot in the tray. Returns null,
// without turning the crank, when none of them fit.
const dispenseEgg = async () => {
  const { words, landing } = state.tray.drop(state.entries, new Set(state.words.map((w) => w.text)));
  if (!words.length) return null;
  words.forEach((word) => {
    word.landed = false;
    word.fresh = false;
  });
  state.words.push(...words);

  await crank();
  if (!still) await fly(landing, words);
  words.forEach((word) => {
    word.landed = true;
    word.fresh = true;
  });
  if (!state.focus) state.focus = words[0];
  setTimeout(() => {
    words.forEach((word) => {
      word.fresh = false;
    });
    draw();
  }, 900);
  return words;
};

const dispense = async () => {
  state.dispensing = true;
  let note = '';
  try {
    note = await G.drainQueue(state, dispenseEgg);
  } finally {
    state.dispensing = false;
    state.note = note;
    draw();
  }
};

const turn = () => {
  if (!canTurn()) return;
  clearMatch();
  state.note = '';
  state.queued += 1;
  if (!state.dispensing) dispense();
};

// Input ---------------------------------------------------------------------------------------

const quit = (code = 0, message = '') => {
  process.stdout.write('\x1b[?1000l\x1b[?1006l\x1b[0m\x1b[?25h\x1b[?1049l');
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  if (message) console.error(message);
  process.exit(code);
};

const click = (mx, my) => {
  const button = state.buttons.find((b) => b.y === my && mx >= b.x0 && mx <= b.x1);
  if (button) {
    ({ turn, match, empty })[button.action]();
    return;
  }
  const o = origin();
  const x = mx - o.x;
  const y = my - o.y;
  const word = landed().find((w) => w.y === y && x >= w.x && x < w.x + w.width);
  if (word) {
    toggleWord(word);
    return;
  }
  const mxl = x - state.tray.layout.machineX;
  if (y >= 0 && y < G.ART_H && mxl >= 0 && mxl < G.ART_W && G.ART[y][mxl] !== ' ') turn();
};

const KEYS = {
  t: turn,
  m: match,
  e: empty,
  ' ': () => toggleWord(state.focus),
  '\r': () => toggleWord(state.focus),
  h: () => moveFocus('left'),
  l: () => moveFocus('right'),
  k: () => moveFocus('up'),
  j: () => moveFocus('down'),
};
const ARROWS = { A: 'up', B: 'down', C: 'right', D: 'left' };

const onInput = (data) => {
  let s = data.toString('utf8');
  while (s.length) {
    let m;
    if ((m = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])/.exec(s))) {
      const button = Number(m[1]);
      if (m[4] === 'M' && button === 0) click(Number(m[2]) - 1, Number(m[3]) - 1);
    } else if ((m = /^\x1b[[O]([ABCD])/.exec(s))) {
      moveFocus(ARROWS[m[1]]);
    } else if ((m = /^\x1b\[[\d;]*[~A-Za-z]/.exec(s))) {
      // Another key's escape sequence: ignored.
    } else {
      m = [s[0]];
      const key = s[0];
      if (key === 'q' || key === 'Q' || key === '\x03' || (key === '\x1b' && s.length === 1)) quit();
      KEYS[key.toLowerCase()]?.();
    }
    s = s.slice(m[0].length);
  }
  draw();
};

// Plain mode ------------------------------------------------------------------------------------
// The same game, one line per event, for screen readers and braille displays:
// nothing is redrawn, and words are picked by number or by typing them.

const runPlain = async () => {
  const say = (line = '') => process.stdout.write(`${line}\n`);
  const need = () => G.minPicks(state.eggs);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const listed = () => state.words.map((w, i) => `${i + 1} ${w.text}${state.picked.has(w.text) ? ' (picked)' : ''}`).join(', ');
  const HELP = [
    'Commands (the first letter works too):',
    '  turn           drop a capsule of five words',
    '  pick 2 5 lies  pick words by number or by the word itself',
    '  unpick 2       put a word back',
    '  look           list the words in the tray',
    '  match          name the piece that holds the most picked words',
    '  empty          clear the tray and start over',
    '  quit',
  ];

  say('gachapon.exe, plain mode: a word machine filled from the Thoughts on flor-g.github.io.');
  say(`Each turn drops a capsule of ${G.WORDS_PER_EGG} words, ${G.MAX_EGGS} capsules a round. After n capsules, pick at least 2n - 1 words, then match to find the piece that holds the most of them.`);
  say('Type help for the commands. Reading the thoughts...');
  try {
    state.entries = await loadEntries();
  } catch (error) {
    say(`Could not read ${siteIsUrl ? new URL(siteBase).host : siteBase}: ${clean(error.message)}`);
    process.exit(1);
  }
  if (!state.entries.length) {
    say('The machine is empty.');
    process.exit(1);
  }
  say(`Ready. Type turn.`);

  // Words named by number (their place in the tray) or by text.
  const resolveWords = (args) => {
    const found = [];
    const unknown = [];
    args.forEach((arg) => {
      const n = Number(arg);
      const word = Number.isInteger(n) ? state.words[n - 1] : state.words.find((w) => w.text === arg.toLowerCase() || w.text === arg);
      if (word) found.push(word);
      else unknown.push(arg);
    });
    if (unknown.length) say(`Not in the tray: ${unknown.join(', ')}. Type look to list the tray.`);
    return found;
  };

  const pickedLine = () => {
    const n = state.picked.size;
    const enough = n >= need();
    return `${plural(n, 'word')} picked${n ? `: ${[...state.picked].join(', ')}` : ''}.${
      state.eggs ? (enough ? ' Type match when ready.' : ` Pick at least ${need()}.`) : ''
    }`;
  };

  const commands = {
    turn() {
      if (state.eggs >= G.MAX_EGGS) {
        say(`That was the last capsule of this round. Match, or type empty to start over.`);
        return;
      }
      clearMatch();
      const words = G.sampleWords(state.entries, G.WORDS_PER_EGG, new Set(state.words.map((w) => w.text))).map((text) => ({ text }));
      if (!words.length) {
        say('No new words came out. Type empty to start over.');
        return;
      }
      state.eggs += 1;
      const first = state.words.length;
      state.words.push(...words);
      say(`Capsule ${state.eggs} of ${G.MAX_EGGS}: ${words.map((w, i) => `${first + i + 1} ${w.text}`).join(', ')}.`);
      say(`Pick at least ${plural(need(), 'word')} from the tray, then match.`);
    },
    pick(args) {
      if (!args.length) return say('Pick which? For example: pick 2 5');
      resolveWords(args).forEach((w) => state.picked.add(w.text));
      clearMatch();
      say(pickedLine());
    },
    unpick(args) {
      if (!args.length) return say('Unpick which? For example: unpick 2');
      resolveWords(args).forEach((w) => state.picked.delete(w.text));
      clearMatch();
      say(pickedLine());
    },
    look() {
      if (!state.words.length) return say('The tray is empty. Type turn.');
      say(`Tray: ${listed()}.`);
      say(pickedLine());
    },
    match() {
      if (!state.eggs) return say('Turn the crank first.');
      if (state.picked.size < need()) return say(`Pick at least ${plural(need(), 'word')} first; you have ${state.picked.size}.`);
      match();
      const m = state.match;
      const missed = [...state.picked].filter((w) => !state.hitSet.has(w));
      say(`Best match: ${m.title}. ${m.hits.length} of ${m.total} picked words are in it${m.hits.length ? `: ${m.hits.join(', ')}` : ''}.`);
      if (missed.length) say(`Not in it: ${missed.join(', ')}.`);
      say(`Read it: ${m.place}`);
    },
    empty() {
      state.words = [];
      state.picked.clear();
      state.eggs = 0;
      clearMatch();
      say('Tray emptied. Type turn.');
    },
    help() {
      HELP.forEach((line) => say(line));
    },
  };
  const ALIASES = { t: 'turn', p: 'pick', u: 'unpick', l: 'look', tray: 'look', list: 'look', m: 'match', e: 'empty', h: 'help', '?': 'help' };

  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY && process.stdout.isTTY) });
  rl.setPrompt('> ');
  rl.prompt();
  rl.on('line', (line) => {
    const [word, ...args] = line.trim().split(/\s+/).filter(Boolean);
    if (word) {
      const name = ALIASES[word.toLowerCase()] || word.toLowerCase();
      if (name === 'quit' || name === 'q' || name === 'exit') {
        rl.close();
        return;
      }
      if (commands[name]) commands[name](args);
      else say(`Unknown command: ${clean(word)}. Type help.`);
    }
    rl.prompt();
  });
  rl.on('close', () => {
    say('Bye.');
    process.exit(0);
  });
};

// Start -----------------------------------------------------------------------------------------

if (plain) {
  runPlain();
} else {
  process.on('uncaughtException', (error) => quit(1, `gachapon.mjs: ${error.message}`));
  process.on('SIGTERM', () => quit());
  process.stdout.write('\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1006h\x1b[2J');
  process.stdin.setRawMode(true);
  process.stdin.on('data', onInput);
  process.stdout.on('resize', () => {
    draw();
  });

  draw();
  loadEntries()
    .then((entries) => {
      state.entries = entries;
      state.note = entries.length ? '' : 'the machine is empty';
    })
    .catch((error) => {
      state.entries = [];
      state.note = `could not read ${siteIsUrl ? new URL(siteBase).host : siteBase}: ${clean(error.message)}`;
    })
    .finally(draw);
}
