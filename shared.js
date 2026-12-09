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
