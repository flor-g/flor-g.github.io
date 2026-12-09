// A gallery: one embedded piece at a time with its caption, description and
// transcription, and previous / next buttons (Sounds I Made on the home page,
// the drawings on the Thoughts page).
import { hasValidDocId, driveFileUrl, markChinese } from './shared.js';

export const initGallery = ({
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
