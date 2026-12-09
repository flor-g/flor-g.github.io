// The messages between a Research / Thoughts / Projects page and the
// reader.html frame inside it. Both ends accept a message only from the other
// window, on this site.
//
//   reader -> page   headings: { src, headings: [{ level, id, text }] }, once
//                    the Markdown has rendered (the page lists them in its table of contents)
//   page -> reader   scroll: { id }, when a table of contents entry is chosen

const HEADINGS = 'reader-headings';
const SCROLL = 'reader-scroll';
const ORIGIN = window.location.origin;

const listen = (type, from, handler) => {
  window.addEventListener('message', (event) => {
    if (event.source === from() && event.origin === ORIGIN && event.data?.type === type) handler(event.data);
  });
};

// In the reader.
export const sendHeadings = (src, headings) => window.parent.postMessage({ type: HEADINGS, src, headings }, ORIGIN);
export const onScroll = (handler) =>
  listen(SCROLL, () => window.parent, (data) => {
    if (typeof data.id === 'string') handler(data.id);
  });

// In the page. `frame()` returns the reader's iframe, which the page replaces
// for each document.
export const sendScroll = (frame, id) => frame.contentWindow?.postMessage({ type: SCROLL, id }, ORIGIN);
export const onHeadings = (frame, handler) =>
  listen(HEADINGS, () => frame()?.contentWindow, (data) => handler(data.src, data.headings));
