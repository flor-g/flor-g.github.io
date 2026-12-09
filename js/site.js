// Every page loads this module. It loads the module for the page (by the
// body's class) and runs it. Each page module imports only what it uses.
import { markChinese, menuOrder } from './shared.js';

// Discourage copying text from the site. This is not real protection: the
// files are public, and embedded Google Docs (other origins) are unaffected.
const disableCopying = () => {
  ['copy', 'cut', 'dragstart', 'selectstart'].forEach((type) => {
    document.addEventListener(type, (event) => event.preventDefault());
  });
};

const start = async () => {
  const { classList, dataset } = document.body;
  disableCopying();

  if (classList.contains('reader-page')) {
    const { initReaderPage } = await import('./reader.js');
    // Marks its own Chinese once the Markdown has arrived.
    initReaderPage();
    return;
  }

  if (classList.contains('home-page')) {
    const { initHomePage } = await import('./home.js');
    initHomePage();
  }

  if (classList.contains('document-page')) {
    const [{ initDocumentPage }, data] = await Promise.all([import('./document-page.js'), import('../data/papers-data.js')]);
    const key = dataset.documentsKey;
    const documents = key && Array.isArray(data[key]) ? data[key] : [];
    initDocumentPage({
      documents: menuOrder(documents, key, data.listedAsWritten),
      viewerId: dataset.viewerId || 'document-viewer',
      listId: dataset.listId || 'document-list',
    });

    // The Thoughts page also shows the drawings.
    if (classList.contains('writings-page')) {
      const { initGallery } = await import('./gallery.js');
      initGallery({
        galleryItems: data.galleryItems,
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
  }

  // Chinese in the menus and lists built above, and in the page itself.
  markChinese(document.body);
};

start();
