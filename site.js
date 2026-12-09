(function () {
  const {
    hasValidDocId,
    isLocalMarkdownPath,
    sortByModified,
    formatShortDate,
    embedSrc: getDocumentEmbedSrc,
    driveFileUrl,
    escapeHtml,
    repoLinkHtml,
    leafHtml,
    el,
    asciiRule,
    disclosure,
    markChinese,
  } = window.SiteShared;

  // Discourage copying text from the site. This is not real protection: the
  // files are public, and embedded Google Docs (other origins) are unaffected.
  const disableCopying = () => {
    ['copy', 'cut', 'dragstart', 'selectstart'].forEach((type) => {
      document.addEventListener(type, (event) => event.preventDefault());
    });
  };

  disableCopying();

  // A GitHub icon beside a menu entry, linking to the entry's code.
  const appendRepoLink = (item, doc) => {
    const html = repoLinkHtml(doc?.repo, doc?.shortTitle || doc?.title);
    if (!html) {
      return;
    }
    item.classList.add('has-repo');
    item.insertAdjacentHTML('beforeend', html);
  };

  // Résumé (home page): an entry with more than two bullets shows its first
  // two. A click on the entry (not on a link) or on its [+n more] button shows
  // the rest, and another click hides them again.
  const initResume = () => {
    document.querySelectorAll('.cv-entry').forEach((entry) => {
      const list = entry.querySelector(':scope > ul');
      const items = list ? [...list.children] : [];
      if (items.length <= 2) {
        return;
      }
      const hidden = items.slice(2);
      hidden.forEach((item) => item.classList.add('cv-more'));
      entry.classList.add('is-collapsible');

      const toggle = el('button', { className: 'cv-toggle', type: 'button' });
      list.after(toggle);

      const setOpen = disclosure(toggle, null, {
        apply: (open) => {
          entry.classList.toggle('is-open', open);
          toggle.textContent = open ? '[less]' : `[+${hidden.length} more]`;
        },
      });

      // The rest of the entry works as the button too, except its links.
      entry.addEventListener('click', (event) => {
        if (event.target.closest('a, .cv-toggle')) {
          return;
        }
        setOpen(!entry.classList.contains('is-open'));
      });
    });
  };

  const initHomePage = () => {
    initResume();
    const normalizeDocuments = (value) =>
      Array.isArray(value) ? sortByModified(value.filter((doc) => doc && doc.title)) : [];

    const populateSlots = (slotsElement, documents, options = {}) => {
      const { targetPage = null } = options;

      if (!slotsElement || !documents.length) {
        return;
      }

      const items = documents.map((doc) => {
        let href = null;

        if (doc && typeof doc.url === 'string' && doc.url.trim()) {
          href = doc.url.trim();
        } else if (targetPage) {
          href = targetPage;
          if (hasValidDocId(doc.id)) {
            href = `${targetPage}?doc=${encodeURIComponent(doc.id)}`;
          }
        }

        if (!href) {
          return '';
        }

        return leafHtml({
          href,
          label: doc.shortTitle || doc.title,
          title: doc.shortTitle ? doc.title : doc.description,
          docId: targetPage && href.startsWith(`${targetPage}?`) ? doc.id : undefined,
          external: Boolean(doc.url && /^https?:/i.test(doc.url)),
          repo: doc.repo,
        });
      });

      slotsElement.innerHTML = items.join('');
    };

    populateSlots(
      document.getElementById('papers-slots'),
      normalizeDocuments(window.papersDocuments),
      { targetPage: 'papers.html' }
    );

    populateSlots(
      document.getElementById('writings-slots'),
      normalizeDocuments(window.casualWritingDocuments),
      { targetPage: 'writings.html' }
    );

    populateSlots(
      document.getElementById('projects-slots'),
      normalizeDocuments(window.projectDocuments),
      { targetPage: 'projects.html' }
    );

    document.querySelectorAll('.toggle-slots').forEach((button) => {
      const controlsId = button.getAttribute('aria-controls');
      const slots = controlsId
        ? document.getElementById(controlsId)
        : button.closest('section')?.querySelector('.slots');

      if (!slots) {
        return;
      }

      // The button's own text names the section; aria-expanded carries the state.
      disclosure(button, slots, { open: button.getAttribute('aria-expanded') !== 'false' });
    });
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

  const initDocumentPage = ({ documents, viewerId, listId, urlParam = 'doc' }) => {
    const filteredDocuments = Array.isArray(documents)
      ? sortByModified(documents.filter((doc) => doc && doc.title && doc.id))
      : [];

    const list = document.getElementById(listId);
    let viewer = document.getElementById(viewerId);
    const viewerTitle = viewer?.title || '';
    const modifiedLabel = document.getElementById('document-modified');
    const folder = list?.closest('.folder');
    const folderToggle = folder?.querySelector('.folder-toggle');
    const contents = document.getElementById('document-contents');
    const contentsList = document.getElementById('contents-list');
    const contentsToggle = contents?.querySelector('.contents-toggle');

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

    // On narrow screens the folder list folds away under "../Name >".
    const setFolderOpen =
      folder && folderToggle
        ? disclosure(folderToggle, null, {
            apply: (open) => {
              folder.dataset.open = String(open);
            },
          })
        : () => {};

    const setContentsOpen = contentsToggle && contentsList ? disclosure(contentsToggle, contentsList) : () => {};

    const showModified = (doc) => {
      if (modifiedLabel) {
        modifiedLabel.textContent = `#Last updated: ${formatShortDate(doc?.modified)}`;
      }
    };

    const clearContents = () => {
      if (!contents || !contentsList) {
        return;
      }
      contents.hidden = true;
      contentsList.replaceChildren();
      setContentsOpen(false);
    };

    const scrollViewerTo = (id) => {
      viewer.contentWindow?.postMessage({ type: 'reader-scroll', id }, window.location.origin);
    };

    const buildContentsEntry = (heading, onSelect = () => scrollViewerTo(heading.id)) => {
      const link = el(
        'button',
        { className: 'toc-link', type: 'button' },
        el('span', { className: 'branch', decorative: true }),
        el('span', { className: 'toc-label', text: heading.text })
      );
      link.addEventListener('click', onSelect);
      const row = el('div', { className: 'toc-row' }, link);
      const item = el('li', {}, row);
      return { item, row };
    };

    // Two levels: the document's top sections, each folding open to its subsections.
    const renderContents = (headings) => {
      clearContents();
      if (!contents || !contentsList) {
        return;
      }

      const entries = Array.isArray(headings)
        ? headings.filter(
            (h) => h && typeof h.id === 'string' && typeof h.text === 'string' && h.text && Number.isInteger(h.level)
          )
        : [];
      if (!entries.length) {
        return;
      }

      const base = Math.min(...entries.map((h) => h.level));
      const sections = [];
      entries.forEach((heading) => {
        if (heading.level === base) {
          sections.push({ heading, subsections: [] });
        } else if (heading.level === base + 1 && sections.length) {
          sections[sections.length - 1].subsections.push(heading);
        }
      });

      const fragment = document.createDocumentFragment();
      sections.forEach(({ heading, subsections }) => {
        const { item, row } = buildContentsEntry(heading);

        if (subsections.length) {
          const sub = el('ul', { className: 'toc-sub' }, ...subsections.map((subheading) => buildContentsEntry(subheading).item));
          const caret = el(
            'button',
            { className: 'toc-caret', type: 'button', attrs: { 'aria-label': `Subsections of ${heading.text}` } },
            el('span', { className: 'caret', decorative: true })
          );
          disclosure(caret, sub);

          row.appendChild(caret);
          item.appendChild(sub);
        }

        fragment.appendChild(item);
      });

      contentsList.replaceChildren(fragment);
      markChinese(contentsList);
      contents.hidden = false;
    };

    // For a document in parts, Contents lists the parts, open, and each entry
    // scrolls the page to that part's box.
    const renderParts = (parts) => {
      clearContents();
      if (!contents || !contentsList || parts.length < 2) {
        return;
      }
      const items = parts.map(({ label, box }) =>
        buildContentsEntry({ text: label }, () => box.scrollIntoView({ behavior: 'smooth', block: 'start' })).item
      );
      contentsList.replaceChildren(...items);
      contents.hidden = false;
      setContentsOpen(true);
    };

    const buildViewerBox = (src, title) => {
      const frame = el('iframe', { className: 'document-viewer', title, allow: 'fullscreen', src });
      const body = el('div', { className: 'ascii-box-body' }, frame);
      return el('div', { className: 'ascii-box viewer-box' }, asciiRule(), body, asciiRule());
    };

    // reader.html reports its headings once a Markdown document has rendered.
    window.addEventListener('message', (event) => {
      if (
        event.source !== viewer.contentWindow ||
        event.origin !== window.location.origin ||
        event.data?.type !== 'reader-headings' ||
        !activeDoc ||
        event.data.src !== activeDoc.src
      ) {
        return;
      }
      renderContents(event.data.headings);
    });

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
      clearContents();

      partNodes.forEach((node) => node.remove());
      partNodes = [];

      const doc = documentLookup.get(docId);
      docId = doc ? doc.id : docId;
      // A document in `parts` (e.g. conference slides, then the paper) shows
      // each part in its own box, one under another, in the order listed.
      const parts = (Array.isArray(doc?.parts) ? doc.parts : doc ? [doc] : [])
        .map((part) => ({ part, label: part.label, src: getDocumentEmbedSrc(part) }))
        .filter(({ src }) => src);
      const embedSrc = parts.length ? parts[0].src : null;

      buttons.forEach((btn) => {
        const isMatch = btn.dataset.docId === docId && !!embedSrc;
        btn.setAttribute('aria-current', isMatch ? 'true' : 'false');
      });

      activeDoc = embedSrc ? doc : null;
      showModified(activeDoc);
      // A fresh frame per document. Changing src on a frame showing a Google
      // Doc does not always navigate it (the old doc stays, blank), and each
      // src change would also add an entry to the browser's back history.
      const frame = viewer.cloneNode(false);
      frame.src = embedSrc || 'about:blank';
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
        renderParts(parts);
      }

      if (allowUrlUpdate) {
        updateUrl(embedSrc ? docId : null, !!embedSrc);
      }
      return !!embedSrc;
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

  const initGallery = ({
    galleryItems,
    viewerId,
    iframeId,
    captionId,
    emptyMessageId,
    prevButtonId,
    nextButtonId,
    descriptionId,
    descriptionPanelId,
    transcriptionId,
  }) => {
    const items = Array.isArray(galleryItems)
      ? galleryItems.filter((item) => item && item.title)
      : [];

    const galleryViewer = document.getElementById(viewerId);
    const galleryIframe = document.getElementById(iframeId);
    const galleryCaptionEl = document.getElementById(captionId);
    const galleryEmptyMessage = document.getElementById(emptyMessageId);
    const galleryPrevButton = document.getElementById(prevButtonId);
    const galleryNextButton = document.getElementById(nextButtonId);
    const galleryDescriptionEl = descriptionId
      ? document.getElementById(descriptionId)
      : null;
    const galleryDescriptionPanel = descriptionPanelId
      ? document.getElementById(descriptionPanelId)
      : galleryDescriptionEl?.closest('.gallery-description-panel') ?? null;
    const galleryTranscriptionEl = transcriptionId
      ? document.getElementById(transcriptionId)
      : null;

    if (!galleryViewer || !galleryEmptyMessage) {
      return;
    }

    const defaultDescriptionMessage =
      galleryDescriptionEl?.textContent?.trim() ||
      'Select a gallery item to read its description.';
    const defaultTranscriptionMessage =
      galleryTranscriptionEl?.textContent?.trim() ||
      'Select a gallery item to read its transcription.';

    const setDescriptionMessage = (message) => {
      if (galleryDescriptionEl) {
        galleryDescriptionEl.textContent = message;
      }
    };

    const setTranscriptionMessage = (message) => {
      if (galleryTranscriptionEl) {
        galleryTranscriptionEl.textContent = message;
      }
    };

    const getGalleryEmbedSrc = (item) => {
      if (!item) {
        return null;
      }

      if (item.embedUrl) {
        return item.embedUrl;
      }

      if (hasValidDocId(item.id)) {
        return driveFileUrl(item.id, 'preview');
      }

      return null;
    };

    let activeGalleryIndex = 0;

    const syncGalleryControls = () => {
      if (!galleryPrevButton || !galleryNextButton) {
        return;
      }

      const multiple = items.length > 1;
      galleryPrevButton.disabled = !multiple;
      galleryNextButton.disabled = !multiple;
    };

    const setActiveGalleryItem = (index = 0) => {
      if (!items.length) {
        return;
      }

      activeGalleryIndex = (index + items.length) % items.length;
      const item = items[activeGalleryIndex];
      const embedSrc = getGalleryEmbedSrc(item);

      if (galleryDescriptionPanel) {
        galleryDescriptionPanel.hidden = false;
      }
      if (galleryTranscriptionEl) {
        const transcriptionText = item?.transcription?.trim();
        const transcriptionMessage = transcriptionText
          ? item.transcription
          : 'No transcription available for this piece yet.';
        setTranscriptionMessage(transcriptionMessage);
      }

      if (galleryDescriptionEl) {
        const descriptionText = item?.description
          ? item.description
          : 'No description available for this piece yet.';
        setDescriptionMessage(descriptionText);
      }

      if (galleryCaptionEl) {
        const captionText = item && item.title ? item.title : '';
        galleryCaptionEl.textContent = captionText;
        galleryCaptionEl.hidden = !captionText;
      }
      markChinese(galleryDescriptionPanel);
      markChinese(galleryCaptionEl);

      if (galleryIframe) {
        if (embedSrc) {
          galleryIframe.src = embedSrc;
          galleryIframe.hidden = false;
        } else {
          galleryIframe.src = 'about:blank';
          galleryIframe.hidden = true;
        }
      }
    };

    const renderGallery = () => {
      if (!items.length) {
        galleryViewer.hidden = true;
        galleryEmptyMessage.hidden = false;
        if (galleryCaptionEl) {
          galleryCaptionEl.hidden = true;
          galleryCaptionEl.textContent = '';
        }
        if (galleryDescriptionPanel) {
          galleryDescriptionPanel.hidden = true;
        }
        setDescriptionMessage(defaultDescriptionMessage);
        setTranscriptionMessage(defaultTranscriptionMessage);
        return;
      }

      galleryViewer.hidden = false;
      galleryEmptyMessage.hidden = true;
      if (galleryDescriptionPanel) {
        galleryDescriptionPanel.hidden = false;
      }
      syncGalleryControls();
      setActiveGalleryItem(activeGalleryIndex);
    };

    if (galleryPrevButton) {
      galleryPrevButton.addEventListener('click', () => {
        setActiveGalleryItem(activeGalleryIndex - 1);
      });
    }

    if (galleryNextButton) {
      galleryNextButton.addEventListener('click', () => {
        setActiveGalleryItem(activeGalleryIndex + 1);
      });
    }

    renderGallery();
  };

  const initReaderPage = async () => {
    const content = document.getElementById('reader-content');
    const tocNav = document.getElementById('reader-toc');
    const tocList = document.getElementById('reader-toc-list');

    if (!content || typeof window.renderMarkdown !== 'function') {
      return;
    }

    const showStatus = (message) => {
      content.replaceChildren(el('p', { className: 'reader-status', text: message }));
    };

    const src = new URLSearchParams(window.location.search).get('src');
    if (!isLocalMarkdownPath(src)) {
      showStatus('No document selected.');
      return;
    }

    let markdown;
    try {
      const response = await fetch(src);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      markdown = await response.text();
    } catch (error) {
      showStatus('This document could not be loaded.');
      return;
    }

    const renderMath = (tex, displayMode) => {
      if (!window.katex) {
        return `<code>${escapeHtml(tex)}</code>`;
      }
      return window.katex.renderToString(tex, { displayMode, throwOnError: false });
    };

    // Relative image paths in the document are relative to the document itself.
    const baseUrl = src.includes('/') ? src.slice(0, src.lastIndexOf('/') + 1) : '';
    const { html, headings } = window.renderMarkdown(markdown, { renderMath, baseUrl });
    content.innerHTML = html;
    markChinese(content);

    const title = content.querySelector('h1');
    if (title) {
      document.title = title.textContent;
    }

    // Inside a Papers/Thoughts page, the page draws the Contents tree beside
    // this frame, so hand it the headings (title excluded) instead.
    const embedded = window.parent !== window;
    if (embedded) {
      const headingText = (id) => {
        const element = document.getElementById(id);
        if (!element) {
          return '';
        }
        const copy = element.cloneNode(true);
        copy.querySelectorAll('.katex-mathml, .md-fn-ref').forEach((node) => node.remove());
        return copy.textContent.replace(/\s+/g, ' ').trim();
      };

      window.parent.postMessage(
        {
          type: 'reader-headings',
          src,
          headings: headings.slice(1).map((heading) => ({
            level: heading.level,
            id: heading.id,
            text: headingText(heading.id),
          })),
        },
        window.location.origin
      );

      window.addEventListener('message', (event) => {
        if (
          event.source !== window.parent ||
          event.origin !== window.location.origin ||
          event.data?.type !== 'reader-scroll' ||
          typeof event.data.id !== 'string'
        ) {
          return;
        }
        document.getElementById(event.data.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    // Contents: top-level and second-level headings, skipping the title itself.
    const tocEntries = headings.filter((heading, index) => index > 0 && heading.level <= 2);
    if (!embedded && tocNav && tocList && tocEntries.length) {
      tocList.innerHTML = tocEntries
        .map(
          (heading) =>
            `<li class="reader-toc-level-${heading.level}"><a href="#${heading.id}">${heading.html}</a></li>`
        )
        .join('');
      markChinese(tocList);
      tocNav.hidden = false;
    }

    if (window.location.hash) {
      document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView();
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    const body = document.body;

    if (!body) {
      return;
    }

    if (body.classList.contains('reader-page')) {
      initReaderPage();
      return;
    }

    if (body.classList.contains('home-page')) {
      initHomePage();

      initGallery({
        galleryItems: window.soundGalleryItems,
        viewerId: 'sound-gallery-viewer',
        iframeId: 'sound-gallery-iframe',
        captionId: 'sound-gallery-caption',
        emptyMessageId: 'sound-gallery-empty',
        prevButtonId: 'sound-gallery-prev',
        nextButtonId: 'sound-gallery-next',
      });

      return;
    }

    if (body.classList.contains('document-page')) {
      const { documentsKey, viewerId, listId } = body.dataset || {};
      const documentsSource = documentsKey ? window[documentsKey] : undefined;

      initDocumentPage({
        documents: Array.isArray(documentsSource) ? documentsSource : [],
        viewerId: viewerId || 'document-viewer',
        listId: listId || 'document-list',
      });
    }

    if (body.classList.contains('writings-page')) {
      initGallery({
        galleryItems: window.galleryItems,
        viewerId: 'gallery-viewer',
        iframeId: 'gallery-iframe',
        captionId: 'gallery-caption',
        emptyMessageId: 'gallery-empty-message',
        prevButtonId: 'gallery-prev',
        nextButtonId: 'gallery-next',
        descriptionId: 'gallery-description',
        descriptionPanelId: 'gallery-description-panel',
        transcriptionId: 'gallery-transcription',
      });
    }
  });

  // Runs after the handler above has built the lists and menus.
  document.addEventListener('DOMContentLoaded', () => markChinese(document.body));
})();
