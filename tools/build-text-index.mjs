// Builds the generated parts of the site from data/papers-data.js,
// data/resume-data.js and index.html:
//   index.txt     every section, piece and link, plus the résumé, as plain text
//                 (curl https://flor-g.github.io/index.txt)
//   index.json    the same entries as JSON; gachapon.mjs reads its Thoughts here
//   index.html    the résumé, and the Research, Thoughts and Projects lists
//                 written into the page, so they show without JavaScript
//                 (lynx, w3m, curl)
//   papers.html, projects.html, writings.html
//                 from tools/templates/document-page.html
//   every page    ?v= versions and an import map, from the files' contents
//   gachapon.mjs  js/shared.js and js/gachapon-engine.js copied in, so the terminal
//                 game is one file
//
// Usage: node tools/build-text-index.mjs [--check]
//   --check  writes nothing, and exits 1 if any of those files is out of date.
// Run it after changing anything in data/, the intro or footer
// in index.html, a template, or any .js or .css file the pages load.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as data from '../data/papers-data.js';
import { resume } from '../data/resume-data.js';
import {
  menuOrder,
  formatShortDate,
  readableFile,
  isGithubRepo,
  youtubeId,
  driveFileUrl,
  cellWidth,
  escapeHtml,
  leafHtml,
} from '../js/shared.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://flor-g.github.io/';
const WIDTH = 78;
const check = process.argv.includes('--check');

const read = (name) => readFileSync(join(ROOT, name), 'utf8');

// Entries ---------------------------------------------------------------------

const entriesOf = (key, page) =>
  menuOrder((Array.isArray(data[key]) ? data[key] : []).filter((doc) => doc && doc.title), key, data.listedAsWritten).map((doc) => {
    const parts = Array.isArray(doc.parts) && doc.parts.length ? doc.parts : [doc];
    const files = parts
      .map((part) => {
        const file = readableFile(part);
        if (!file) return null;
        if (file.path) file.url = SITE + file.path;
        if (part !== doc && part.label) file.label = part.label;
        return file;
      })
      .filter(Boolean);
    const entry = { title: doc.title, id: doc.id, page: `${SITE}${page}?doc=${encodeURIComponent(doc.id)}` };
    if (doc.shortTitle) entry.shortTitle = doc.shortTitle;
    if (doc.modified) entry.modified = doc.modified;
    entry.files = files;
    if (isGithubRepo(doc.repo)) entry.repo = doc.repo;
    return entry;
  });

const research = entriesOf('papersDocuments', 'papers.html');
const thoughts = entriesOf('casualWritingDocuments', 'writings.html');
const projects = entriesOf('projectDocuments', 'projects.html');

const sounds = (data.soundGalleryItems || [])
  .map((item) => {
    const id = youtubeId(item.embedUrl);
    return id ? { title: item.title, url: `https://www.youtube.com/watch?v=${id}` } : null;
  })
  .filter(Boolean);

const gallery = (data.galleryItems || [])
  .filter((item) => item && item.id)
  .map((item) => {
    const out = { title: item.title, url: driveFileUrl(item.id, 'view') };
    const transcription = (item.transcription || '').trim();
    const description = (item.description || '').trim();
    if (transcription && transcription !== '/') out.transcription = transcription;
    if (description) out.description = description;
    return out;
  });

// Text from index.html -------------------------------------------------------------

const html = read('index.html');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©' };
const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, name) => ENTITIES[name] ?? m);
const textOf = (s) => decode(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

const between = (source, start, end) => {
  const i = source.indexOf(start);
  if (i < 0) throw new Error(`index.html: cannot find ${start}`);
  const j = source.indexOf(end, i + start.length);
  if (j < 0) throw new Error(`index.html: cannot find ${end} after ${start}`);
  return source.slice(i + start.length, j);
};

const siteName = textOf(between(html, '<h1>', '</h1>'));
const intro = textOf(between(between(html, 'id="intro"', '</section>'), '<p class="colon-block">', '</p>'));
const footerHtml = between(html, '<footer>', '</footer>');
// Footer links keep their address: "GitHub https://github.com/flor-g".
const footerLine = textOf(
  between(footerHtml, '<p>', '</p>').replace(
    /<a [^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/g,
    (_, href, label) => `${label} ${href}`
  )
).replace(/\s*·\s*/g, ' · ');
const signature = decode(between(footerHtml, '>', '</pre>').replace(/^[\s\S]*<pre[^>]*>/, ''));

// Plain-text layout ---------------------------------------------------------------

const pad = (n) => ' '.repeat(Math.max(0, n));

// Wraps text to WIDTH. `first` prefixes the first line, `rest` the others;
// a word too long for a line (a URL, unspaced Chinese) is split by cells.
const wrap = (text, first, rest = pad(cellWidth(first))) => {
  const lines = [];
  let line = first;
  let empty = true;
  const room = () => WIDTH - cellWidth(line) - (empty ? 0 : 1);
  const push = () => {
    lines.push(line);
    line = rest;
    empty = true;
  };
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (cellWidth(word) > room() && !empty) push();
    while (cellWidth(word) > room()) {
      let head = '';
      for (const c of word) {
        if (cellWidth(head + c) > room()) break;
        head += c;
      }
      if (!head) break;
      line += (empty ? '' : ' ') + head;
      word = word.slice(head.length);
      push();
    }
    if (word) {
      line += (empty ? '' : ' ') + word;
      empty = false;
    }
  }
  if (!empty || !lines.length) lines.push(line);
  return lines;
};

const BRANCH = '\\--- ';
const IN1 = '     ';
const IN2 = '       ';

const out = [];
const blank = () => {
  if (out.length && out[out.length - 1] !== '') out.push('');
};
const heading = (label) => {
  blank();
  out.push(BRANCH + label);
  out.push('');
};
const link = (kind, url, indent = IN2) => out.push(`${indent}${kind.padEnd(5)} ${url}`);

const writeEntries = (entries) => {
  entries.forEach((entry) => {
    const date = formatShortDate(entry.modified, '');
    out.push(...wrap(entry.title, IN1));
    if (date) out.push(`${IN1}${date}`);
    entry.files.forEach((file) => {
      if (file.label) {
        out.push(...wrap(file.label, `${IN2}- `));
        link(file.kind, file.url, `${IN2}  `);
      } else {
        link(file.kind, file.url);
      }
    });
    if (entry.repo) link('code', entry.repo);
    out.push('');
  });
};

// The résumé ------------------------------------------------------------------------

// Résumé text holds links as [label](address).
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;
const plainOf = (text) => text.replace(LINK, '$1');
const htmlOf = (text) =>
  escapeHtml(text).replace(LINK, (_, label, href) =>
    `<a href="${href}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`
  );
const entryName = (entry) => (entry.unit ? `${entry.name}, ${entry.unit}` : entry.name);

const writeResume = () => {
  out.push(`${IN1}${resume.name}`);
  out.push(...wrap(plainOf(resume.contact), IN1));
  out.push(...wrap(plainOf(resume.summary), IN1));
  // "what" on the left, place or dates on the right when they fit.
  const row = (what, side) => {
    const gap = WIDTH - cellWidth(IN1 + what) - cellWidth(side);
    if (gap >= 2) out.push(`${IN1}${what}${pad(gap)}${side}`);
    else {
      out.push(...wrap(what, IN1));
      out.push(...wrap(side, IN1 + '  '));
    }
  };
  const bullets = (list) => list.forEach((text) => out.push(...wrap(plainOf(text), `${IN1}  - `)));
  resume.sections.forEach((section) => {
    out.push('');
    out.push(`${IN1}${section.title.toUpperCase()}`);
    (section.entries || []).forEach((entry, i) => {
      if (i) out.push('');
      row(entryName(entry), entry.where);
      row(plainOf(entry.role), entry.when);
      bullets(entry.bullets || []);
    });
    bullets(section.items || []);
    (section.skills || []).forEach(([label, text]) => out.push(...wrap(`${label} ${plainOf(text)}`, IN1, `${IN1}  `)));
  });
};

// The résumé as HTML, for the Résumé section of index.html. `indent` is the
// article's own indentation.
const resumeHtml = (indent) => {
  const lines = [];
  const add = (depth, line) => lines.push(line === '' ? '' : `${indent}${'  '.repeat(depth)}${line}`);
  const list = (depth, items) => {
    add(depth, '<ul>');
    items.forEach((text) => add(depth + 1, `<li>${htmlOf(text)}</li>`));
    add(depth, '</ul>');
  };
  add(0, '<article class="cv" aria-label="Résumé">');
  add(1, '<!-- Written by tools/build-text-index.mjs from data/resume-data.js -->');
  add(1, '<header class="cv-header">');
  add(2, `<p class="cv-name">${escapeHtml(resume.name)}</p>`);
  add(2, `<p class="cv-contact">${htmlOf(resume.contact)}</p>`);
  add(2, `<p class="cv-summary">${htmlOf(resume.summary)}</p>`);
  add(1, '</header>');
  resume.sections.forEach((section) => {
    add(1, '');
    add(1, '<section class="cv-section">');
    add(2, `<h3>${escapeHtml(section.title)}</h3>`);
    (section.entries || []).forEach((entry) => {
      const name = entry.link
        ? `<a class="cv-title" href="${escapeHtml(entry.link)}">${escapeHtml(entry.name)}</a>`
        : `<span class="cv-title">${escapeHtml(entry.name)}</span>`;
      const unit = entry.unit ? `, ${escapeHtml(entry.unit)}` : '';
      add(2, '<div class="cv-entry">');
      add(3, `<p class="cv-row"><span class="cv-what">${name}${unit}</span> <span class="cv-where">${escapeHtml(entry.where)}</span></p>`);
      add(3, `<p class="cv-row cv-role"><span class="cv-what">${htmlOf(entry.role)}</span> <span class="cv-when">${escapeHtml(entry.when)}</span></p>`);
      if (entry.bullets?.length) list(3, entry.bullets);
      add(2, '</div>');
    });
    if (section.items?.length) list(2, section.items);
    if (section.skills?.length) {
      add(2, '<dl class="cv-skills">');
      section.skills.forEach(([label, text]) => add(3, `<div><dt>${escapeHtml(label)}</dt> <dd>${htmlOf(text)}</dd></div>`));
      add(2, '</dl>');
    }
    add(1, '</section>');
  });
  add(0, '</article>');
  return lines.join('\n');
};

out.push(siteName);
out.push(SITE);
out.push('');
out.push('Hello visitor!');
out.push('This is the whole site as plain text. What the links lead to:');
out.push(`  md     prints as text:   curl -s <url>    (formatted: curl -s <url> | glow -)`);
out.push(`  pdf    downloads:        curl -O <url>`);
out.push(`  gdoc   a Google Doc, opened in a browser`);
out.push(`  code   a repository on GitHub`);
out.push(`  play   runs in the terminal (needs Node.js 18 or later)`);
out.push(`Section headings start with \\---. You can also access the same entries as JSON:`);
out.push(`${SITE}index.json`);

heading("Visitor's guide");
out.push(...wrap(intro, IN1));

heading('Research');
writeEntries(research);

heading('Thoughts');
out.push(`${IN1}gachapon.exe: turn the crank for words from these pieces, then`);
out.push(`${IN1}guess which piece they came from`);
link('play', `curl -O ${SITE}gachapon.mjs && node gachapon.mjs`);
out.push(`${IN2}      (with a screen reader: node gachapon.mjs --plain)`);
out.push('');
writeEntries(thoughts);

heading('Projects');
writeEntries(projects);

heading('Résumé');
link('pdf', `${SITE}resume.pdf`, IN1);
out.push('');
writeResume();

heading('Sounds I Made');
sounds.forEach((s) => out.push(`${IN1}${s.title.padEnd(16)} ${s.url}`));

heading('Gallery (photographs, shown on the Thoughts page)');
gallery.forEach((item) => {
  out.push(`${IN1}${item.title}`);
  if (item.transcription) out.push(...wrap(item.transcription, `${IN2}text: `, `${IN2}      `));
  if (item.description) out.push(...wrap(item.description, IN2));
  out.push(`${IN2}${item.url}`);
  out.push('');
});

blank();
out.push(...wrap(footerLine, ''));
out.push('');
out.push('Signature, in ASCII art:');
out.push('');
out.push(...signature.replace(/\s+$/, '').split('\n'));
out.push('');

const indexTxt = out.map((line) => line.replace(/\s+$/, '')).join('\n');

const indexJson = `${JSON.stringify(
  {
    site: SITE,
    name: siteName,
    text: `${SITE}index.txt`,
    research,
    thoughts,
    projects,
    resume: `${SITE}resume.pdf`,
    sounds,
    gallery,
    gachapon: `${SITE}gachapon.mjs`,
  },
  null,
  2
)}\n`;

// The home page's lists, written into index.html ----------------------------------------

// Links go to files that read without JavaScript; site.js replaces these
// lists with links to the viewer pages when the page loads.
const staticList = (entries) => {
  const items = entries
    .filter((entry) => entry.files.length)
    .map((entry) => {
      const file = entry.files[0];
      const html = leafHtml({
        href: file.path || file.url,
        label: entry.shortTitle || entry.title,
        title: entry.shortTitle ? entry.title : '',
        external: !file.path,
        repo: entry.repo,
      });
      return `          ${html}`;
    });
  return [`          <!-- Written by tools/build-text-index.mjs from data/papers-data.js -->`, ...items].join('\n');
};

const fillList = (source, id, entries) => {
  const re = new RegExp(`(<ul class="slots" id="${id}"(?: hidden)?>)[\\s\\S]*?(</ul>)`);
  if (!re.test(source)) throw new Error(`index.html: cannot find <ul id="${id}">`);
  return source.replace(re, (_, open, close) => `${open}\n${staticList(entries)}\n        ${close}`);
};

let indexHtml = html;
{
  const article = /( *)<article class="cv"[^>]*>[\s\S]*?<\/article>/;
  const found = article.exec(indexHtml);
  if (!found) throw new Error('index.html: cannot find <article class="cv">');
  indexHtml = indexHtml.replace(article, () => resumeHtml(found[1]));
}
indexHtml = fillList(indexHtml, 'papers-slots', research);
indexHtml = fillList(indexHtml, 'writings-slots', thoughts);
indexHtml = fillList(indexHtml, 'projects-slots', projects);

// The Research, Projects and Thoughts pages, from one template ----------------------------

const DOCUMENT_PAGES = [
  { file: 'papers.html', title: 'Research', page: 'papers-page', documents: 'papersDocuments', items: 'papers', viewer: 'Paper viewer' },
  { file: 'projects.html', title: 'Projects', page: 'projects-page', documents: 'projectDocuments', items: 'projects', viewer: 'Project viewer' },
  // The Thoughts page also shows the drawings.
  { file: 'writings.html', title: 'Thoughts', page: 'writings-page', documents: 'casualWritingDocuments', items: 'thoughts', viewer: 'Thoughts viewer', gallery: true },
];
const documentPage = (page) =>
  read('tools/templates/document-page.html').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (key === 'generated') return 'Written by tools/build-text-index.mjs from tools/templates/document-page.html; edit that file.';
    if (key === 'gallery') return page.gallery ? `${read('tools/templates/gallery.html')}\n` : '';
    if (!(key in page)) throw new Error(`document-page.html: no value for {{${key}}}`);
    return page[key];
  });

// Versions ----------------------------------------------------------------------------------

// Each page asks for css/styles.css and js/site.js with ?v= and a hash of the file,
// and an import map gives every module that site.js can reach its own hash, so
// a browser fetches a file again exactly when it has changed.
const hashOf = (name) => createHash('sha256').update(read(name)).digest('hex').slice(0, 10);
// Paths are from the site's root, e.g. js/shared.js or data/papers-data.js.
const modulesFrom = (entry) => {
  const seen = new Set();
  const visit = (name) => {
    if (seen.has(name)) return;
    seen.add(name);
    for (const m of read(name).matchAll(/(?:\bfrom|\bimport\()\s*'(\.\.?\/[\w./-]+\.js)'/g)) {
      visit(posix.join(posix.dirname(name), m[1]));
    }
  };
  visit(entry);
  seen.delete(entry);
  return [...seen].sort();
};
const MODULES = modulesFrom('js/site.js');
const importMap = (indent) =>
  [
    `${indent}<script type="importmap">`,
    `${indent}  {`,
    `${indent}    "imports": {`,
    ...MODULES.map((name, i) => `${indent}      "./${name}": "./${name}?v=${hashOf(name)}"${i < MODULES.length - 1 ? ',' : ''}`),
    `${indent}    }`,
    `${indent}  }`,
    `${indent}</script>`,
  ].join('\n');
const stamp = (name, source) => {
  let out = source.replace(/(src|href)="(css\/styles\.css|js\/site\.js)(?:\?v=\w+)?"/g, (_, attr, file) => `${attr}="${file}?v=${hashOf(file)}"`);
  out = out.replace(/\n *<script type="importmap">[\s\S]*?<\/script>/, '');
  const entry = /\n( *)<script type="module" src="js\/site\.js/.exec(out);
  if (!entry) throw new Error(`${name}: cannot find <script type="module" src="js/site.js">`);
  return `${out.slice(0, entry.index)}\n${importMap(entry[1])}${out.slice(entry.index)}`;
};

// js/shared.js and js/gachapon-engine.js, copied into gachapon.mjs ----------------------------------

// Each module becomes a function returning what it exports; an import from
// another copied module reads that module's copy.
const inline = (name, file) => {
  let source = read(file).trimEnd();
  const exported = /\nexport \{([\s\S]*?)\};$/.exec(source);
  if (!exported) throw new Error(`${file}: must end with one export { … } list`);
  source = source.slice(0, exported.index);
  source = source.replace(/^import \{([^}]*)\} from '\.\/shared\.js(?:\?v=\w+)?';$/m, (_, names) => `const {${names}} = SiteShared;`);
  if (/^(import|export) /m.test(source)) throw new Error(`${file}: only imports from shared.js can be copied`);
  return `const ${name} = (() => {\n${source}\n\n  return {${exported[1]}};\n})();`;
};
const ENGINE = /\/\/ engine:start\n[\s\S]*?\/\/ engine:end/;
const terminal = read('gachapon.mjs');
if (!ENGINE.test(terminal)) throw new Error('gachapon.mjs: cannot find engine:start ... engine:end');
const engine = [
  '// engine:start',
  '// Copied from js/shared.js and js/gachapon-engine.js by tools/build-text-index.mjs.',
  inline('SiteShared', 'js/shared.js'),
  inline('GachaponEngine', 'js/gachapon-engine.js'),
  '// engine:end',
].join('\n');
const gachaponMjs = terminal.replace(ENGINE, () => engine);

// Write ---------------------------------------------------------------------------------------

const outputs = [
  ['index.txt', indexTxt],
  ['index.json', indexJson],
  ['index.html', stamp('index.html', indexHtml)],
  ...DOCUMENT_PAGES.map((page) => [page.file, stamp(page.file, documentPage(page))]),
  ['reader.html', stamp('reader.html', read('reader.html'))],
  ['gachapon.mjs', gachaponMjs],
];

const stale = outputs.filter(([name, content]) => {
  try {
    return read(name) !== content;
  } catch {
    return true;
  }
});

if (check) {
  if (stale.length) {
    console.error(`Out of date: ${stale.map(([name]) => name).join(', ')}. Run: node tools/build-text-index.mjs`);
    process.exit(1);
  }
  console.log('All up to date.');
} else {
  stale.forEach(([name, content]) => writeFileSync(join(ROOT, name), content));
  console.log(stale.length ? `Wrote ${stale.map(([name]) => name).join(', ')}.` : 'Nothing to change.');
}
