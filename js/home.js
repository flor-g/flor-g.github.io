// Home page: the Research, Thoughts and Projects lists, the fold-out
// sections, the résumé, the gachapon and Sounds I Made.
import { hasValidDocId, sortByModified, leafHtml, disclosure } from './shared.js';
import { papersDocuments, casualWritingDocuments, projectDocuments, soundGalleryItems } from '../data/papers-data.js';
import { initResume } from './resume.js';
import { initGallery } from './gallery.js';
import { initGachapon } from './gachapon.js';

export const initHomePage = () => {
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
    normalizeDocuments(papersDocuments),
    { targetPage: 'papers.html' }
  );

  populateSlots(
    document.getElementById('writings-slots'),
    normalizeDocuments(casualWritingDocuments),
    { targetPage: 'writings.html' }
  );

  populateSlots(
    document.getElementById('projects-slots'),
    normalizeDocuments(projectDocuments),
    { targetPage: 'projects.html' }
  );

  // The gachapon goes at the top of the Thoughts list, so after it is filled.
  initGachapon();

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
    galleryItems: soundGalleryItems,
    viewerId: 'sound-gallery-viewer',
    iframeId: 'sound-gallery-iframe',
    captionId: 'sound-gallery-caption',
    emptyMessageId: 'sound-gallery-empty',
    prevButtonId: 'sound-gallery-prev',
    nextButtonId: 'sound-gallery-next',
  });
};
