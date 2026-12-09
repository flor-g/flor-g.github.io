// Research, Thoughts and Projects pages: the folder menu of documents, the
// viewer frame (one box per part for a document in parts), the date line and
// the table of contents panel.
import { formatShortDate, embedSrc, repoLinkHtml, el, asciiRule, disclosure } from './shared.js';
import { createContents } from './contents.js';
import { sendScroll, onHeadings } from './reader-messages.js';

// A GitHub icon beside a menu entry, linking to the entry's code.
const appendRepoLink = (item, doc) => {
  const html = repoLinkHtml(doc?.repo, doc?.shortTitle || doc?.title);
  if (!html) {
    return;
  }
  item.classList.add('has-repo');
  item.insertAdjacentHTML('beforeend', html);
};

const buildFolderItem = (doc) => {
  const button = el(
    'button',
    { className: 'folder-item', type: 'button', attrs: { 'aria-current': 'false' } },
    el('span', { className: 'branch', decorative: true }),
    el('span', { className: 'folder-label', text: doc.shortTitle || doc.title })
  );
  if (doc.shortTitle) {
    button.title = doc.title;
  }
  if (doc.id !== undefined) {
    button.dataset.docId = doc.id;
  }
  const item = el('li', {}, button);
  appendRepoLink(item, doc);
  return { item, button };
};

export const initDocumentPage = ({ documents, viewerId, listId, urlParam = 'doc' }) => {
  // `documents` come in menu order.
  const filteredDocuments = Array.isArray(documents) ? documents.filter((doc) => doc && doc.title && doc.id) : [];

  const list = document.getElementById(listId);
  let viewer = document.getElementById(viewerId);
  const viewerTitle = viewer?.title || '';
  const modifiedLabel = document.getElementById('document-modified');
  const folder = list?.closest('.folder');
  const folderToggle = folder?.querySelector('.folder-toggle');

  if (!list || !viewer) {
    return;
  }

  const documentLookup = new Map(filteredDocuments.map((doc) => [doc.id, doc]));
  // A part's own id (e.g. from an old link) opens the entry it belongs to.
  filteredDocuments.forEach((doc) => {
    (Array.isArray(doc.parts) ? doc.parts : []).forEach((part) => {
      if (part?.id && !documentLookup.has(part.id)) {
        documentLookup.set(part.id, doc);
      }
    });
  });
  let buttons = [];
  let activeDoc = null;
  // Viewer boxes added for a document's later parts; removed on the next switch.
  let partNodes = [];
  const contents = createContents();

  // On narrow screens the folder list folds away under "../Name >".
  const setFolderOpen =
    folder && folderToggle
      ? disclosure(folderToggle, null, {
          apply: (open) => {
            folder.dataset.open = String(open);
          },
        })
      : () => {};

  const showModified = (doc) => {
    if (modifiedLabel) {
      modifiedLabel.textContent = `#Last updated: ${formatShortDate(doc?.modified)}`;
    }
  };

  // The reader scrolls its own frame to the heading; the page brings the
  // viewer into view. (One smooth scrollIntoView inside the frame would have
  // to move both, which Safari does not do.)
  const scrollViewerTo = (id) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    (viewer.closest('.viewer-box') || viewer).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
    sendScroll(viewer, id);
  };

  const buildViewerBox = (src, title) => {
    const frame = el('iframe', { className: 'document-viewer', title, allow: 'fullscreen', src });
    const body = el('div', { className: 'ascii-box-body' }, frame);
    return el('div', { className: 'ascii-box viewer-box' }, asciiRule(), body, asciiRule());
  };

  // reader.html reports its headings once a Markdown document has rendered.
  onHeadings(
    () => viewer,
    (src, headings) => {
      if (activeDoc && src === activeDoc.src) contents.showHeadings(headings, scrollViewerTo);
    }
  );

  const updateUrl = (docId, hasEmbed) => {
    if (!window.history || typeof window.history.replaceState !== 'function') {
      return;
    }

    const url = new URL(window.location.href);
    if (hasEmbed && docId) {
      url.searchParams.set(urlParam, docId);
    } else {
      url.searchParams.delete(urlParam);
    }

    window.history.replaceState(null, '', url);
  };

  const setActiveDocument = (docId, { allowUrlUpdate = true } = {}) => {
    contents.clear();

    partNodes.forEach((node) => node.remove());
    partNodes = [];

    const doc = documentLookup.get(docId);
    docId = doc ? doc.id : docId;
    // A document in `parts` (e.g. conference slides, then the paper) shows
    // each part in its own box, one under another, in the order listed.
    const parts = (Array.isArray(doc?.parts) ? doc.parts : doc ? [doc] : [])
      .map((part) => ({ part, label: part.label, src: embedSrc(part) }))
      .filter(({ src }) => src);
    const firstSrc = parts.length ? parts[0].src : null;

    buttons.forEach((btn) => {
      const isMatch = btn.dataset.docId === docId && !!firstSrc;
      btn.setAttribute('aria-current', isMatch ? 'true' : 'false');
    });

    activeDoc = firstSrc ? doc : null;
    showModified(activeDoc);
    // A fresh frame per document. Changing src on a frame showing a Google
    // Doc does not always navigate it (the old doc stays, blank), and each
    // src change would also add an entry to the browser's back history.
    const frame = viewer.cloneNode(false);
    frame.src = firstSrc || 'about:blank';
    frame.title = parts.length > 1 ? parts[0].label : viewerTitle;
    viewer.replaceWith(frame);
    viewer = frame;

    if (parts.length > 1) {
      parts[0].box = viewer.closest('.viewer-box') || viewer;
      let anchor = parts[0].box;
      parts.slice(1).forEach((entry) => {
        const bar = el('p', { className: 'doc-ink', text: '|', decorative: true });
        entry.box = buildViewerBox(entry.src, entry.label);
        anchor.after(bar, entry.box);
        anchor = entry.box;
        partNodes.push(bar, entry.box);
      });
      contents.showParts(parts);
    }

    if (allowUrlUpdate) {
      updateUrl(firstSrc ? docId : null, !!firstSrc);
    }
    return !!firstSrc;
  };

  const entries = filteredDocuments.map(buildFolderItem);
  list.replaceChildren(...entries.map((entry) => entry.item));
  buttons = entries.map((entry) => entry.button);

  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      setActiveDocument(button.dataset.docId);
      setFolderOpen(false);
    });
  });

  if (!buttons.length) {
    showModified(null);
    updateUrl(null, false);
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const requestedId = params.get(urlParam);
  let hasActiveDocument = false;

  if (requestedId && documentLookup.has(requestedId)) {
    hasActiveDocument = setActiveDocument(requestedId, { allowUrlUpdate: false });
  }

  if (!hasActiveDocument) {
    for (const button of buttons) {
      if (setActiveDocument(button.dataset.docId, { allowUrlUpdate: false })) {
        hasActiveDocument = true;
        break;
      }
    }
  }

  if (!hasActiveDocument) {
    updateUrl(null, false);
  }
};
