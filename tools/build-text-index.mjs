// Builds the plain-text side of the site from papers-data.js and index.html:
//   index.txt     every section, piece and link, plus the résumé, as plain text
//                 (curl https://flor-g.github.io/index.txt)
//   index.json    the same entries as JSON; gachapon.mjs reads its Thoughts here
//   index.html    the Research, Thoughts and Projects lists written into the
//                 page, so they show without JavaScript (lynx, w3m, curl)
//   gachapon.mjs  shared.js and gachapon-engine.js copied in, so the terminal
//                 game is one file
//
// Usage: node tools/build-text-index.mjs [--check]
//   --check  writes nothing, and exits 1 if any of those files is out of date.
// Run it after changing papers-data.js, the intro, résumé or footer in
// index.html, shared.js or gachapon-engine.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as data from '../papers-data.js';
import { sortByModified, readableFile, isGithubRepo, youtubeId, driveFileUrl, cellWidth, leafHtml } from '../shared.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://flor-g.github.io/';
const WIDTH = 78;
const check = process.argv.includes('--check');

const read = (name) => readFileSync(join(ROOT, name), 'utf8');

// Entries ---------------------------------------------------------------------

const entriesOf = (docs, page) =>
  sortByModified((Array.isArray(docs) ? docs : []).filter((doc) => doc && doc.title)).map((doc) => {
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

const research = entriesOf(data.papersDocuments, 'papers.html');
const thoughts = entriesOf(data.casualWritingDocuments, 'writings.html');
const projects = entriesOf(data.projectDocuments, 'projects.html');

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
const cvHtml = between(html, '<article class="cv"', '</article>');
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

const usDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[2]}/${m[3]}/${m[1]}` : '';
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
    const date = usDate(entry.modified);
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

// The résumé, from the HTML copy in index.html.
const writeResume = () => {
  const head = between(cvHtml, '<header class="cv-header">', '</header>');
  out.push(`${IN1}${textOf(between(head, '<p class="cv-name">', '</p>'))}`);
  out.push(...wrap(textOf(between(head, '<p class="cv-contact">', '</p>')), IN1));
  out.push(...wrap(textOf(between(head, '<p class="cv-summary">', '</p>')), IN1));
  const body = cvHtml.slice(cvHtml.indexOf('</header>'));
  const blocks =
    /<h3>([\s\S]*?)<\/h3>|<p class="(cv-row[^"]*)">([\s\S]*?)<\/p>|<li>([\s\S]*?)<\/li>|<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g;
  let afterHeading = false;
  for (const [, h3, rowClass, row, li, dt, dd] of body.matchAll(blocks)) {
    if (h3 !== undefined) {
      out.push('');
      out.push(`${IN1}${textOf(h3).toUpperCase()}`);
      afterHeading = true;
      continue;
    }
    // A blank line before each entry but the first under a heading.
    if (row !== undefined && !rowClass.includes('cv-role') && !afterHeading) out.push('');
    afterHeading = false;
    if (row !== undefined) {
      // "what" on the left, place or dates on the right when they fit.
      const m = /^\s*<span class="cv-what">([\s\S]*)<\/span>\s*<span class="cv-(?:where|when)">([\s\S]*?)<\/span>\s*$/.exec(row);
      const what = textOf(m ? m[1] : row);
      const side = m ? textOf(m[2]) : '';
      const gap = WIDTH - cellWidth(IN1 + what) - cellWidth(side);
      if (side && gap >= 2) out.push(`${IN1}${what}${pad(gap)}${side}`);
      else {
        out.push(...wrap(what, IN1));
        if (side) out.push(...wrap(side, IN1 + '  '));
      }
    } else if (li !== undefined) {
      out.push(...wrap(textOf(li), `${IN1}  - `));
    } else {
      out.push(...wrap(`${textOf(dt)} ${textOf(dd)}`, IN1, `${IN1}  `));
    }
  }
};

out.push(siteName);
out.push(SITE);
out.push('');
out.push('This is the whole site as plain text. What the links lead to:');
out.push(`  md     prints as text:   curl -s <url>    (formatted: curl -s <url> | glow -)`);
out.push(`  pdf    downloads:        curl -O <url>`);
out.push(`  gdoc   a Google Doc, opened in a browser`);
out.push(`  code   a repository on GitHub`);
out.push(`  play   runs in the terminal (needs Node.js 18 or later)`);
out.push(`Section headings start with \\---. The same entries, as JSON:`);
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
  return [`          <!-- Written by tools/build-text-index.mjs from papers-data.js -->`, ...items].join('\n');
};

const fillList = (source, id, entries) => {
  const re = new RegExp(`(<ul class="slots" id="${id}" hidden>)[\\s\\S]*?(</ul>)`);
  if (!re.test(source)) throw new Error(`index.html: cannot find <ul id="${id}">`);
  return source.replace(re, (_, open, close) => `${open}\n${staticList(entries)}\n        ${close}`);
};

let indexHtml = html;
indexHtml = fillList(indexHtml, 'papers-slots', research);
indexHtml = fillList(indexHtml, 'writings-slots', thoughts);
indexHtml = fillList(indexHtml, 'projects-slots', projects);

// shared.js and gachapon-engine.js, copied into gachapon.mjs ----------------------------------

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
  '// Copied from shared.js and gachapon-engine.js by tools/build-text-index.mjs.',
  inline('SiteShared', 'shared.js'),
  inline('GachaponEngine', 'gachapon-engine.js'),
  '// engine:end',
].join('\n');
const gachaponMjs = terminal.replace(ENGINE, () => engine);

// Write ---------------------------------------------------------------------------------------

const outputs = [
  ['index.txt', indexTxt],
  ['index.json', indexJson],
  ['index.html', indexHtml],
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
