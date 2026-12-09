// Home page: the Research, Thoughts and Projects lists, the fold-out
// sections, the résumé, the gachapon and Sounds I Made.
import { hasValidDocId, menuOrder, leafHtml, disclosure, el } from './shared.js';
import * as data from '../data/papers-data.js';
import { initResume } from './resume.js';
import { initGallery } from './gallery.js';
import { initGachapon } from './gachapon.js';

// Thoughts opens on the gachapon; the pieces after it wait behind a "..." row,
// which shows them when chosen.
const foldAfterGachapon = (slots) => {
  const pieces = slots ? [...slots.children].filter((item) => !item.classList.contains('gacha')) : [];
  if (!pieces.length) {
    return;
  }
  const more = el(
    'button',
    { className: 'more-slots', type: 'button', attrs: { 'aria-label': `Show ${pieces.length} more thoughts` } },
    el('span', { className: 'branch', decorative: true }),
    el('span', { className: 'leaf-label', text: '...' })
  );
  const row = el('li', {}, more);
  pieces.forEach((item) => {
    item.hidden = true;
  });
  // Last, so the tree's line stops at it.
  slots.append(row);
  more.addEventListener('click', () => {
    pieces.forEach((item) => {
      item.hidden = false;
    });
    row.remove();
    pieces[0].querySelector('a, button')?.focus();
  });
};

export const initHomePage = () => {
  initResume();
  const normalizeDocuments = (key) =>
    Array.isArray(data[key]) ? menuOrder(data[key].filter((doc) => doc && doc.title), key, data.listedAsWritten) : [];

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
    normalizeDocuments('papersDocuments'),
    { targetPage: 'papers.html' }
  );

  populateSlots(
    document.getElementById('writings-slots'),
    normalizeDocuments('casualWritingDocuments'),
    { targetPage: 'writings.html' }
  );

  populateSlots(
    document.getElementById('projects-slots'),
    normalizeDocuments('projectDocuments'),
    { targetPage: 'projects.html' }
  );

  // The gachapon goes at the top of the Thoughts list, so after it is filled.
  initGachapon();
  foldAfterGachapon(document.getElementById('writings-slots'));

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

  initGallery({
    galleryItems: data.soundGalleryItems,
    viewerId: 'sound-gallery-viewer',
    iframeId: 'sound-gallery-iframe',
    captionId: 'sound-gallery-caption',
    emptyMessageId: 'sound-gallery-empty',
    prevButtonId: 'sound-gallery-prev',
    nextButtonId: 'sound-gallery-next',
  });
};
