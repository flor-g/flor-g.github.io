// reader.html: renders one Markdown file of the site, with its math and
// table of contents. Inside a Research / Thoughts / Projects page it hands its
// headings to that page instead of showing its own table of contents.
import { isLocalMarkdownPath, escapeHtml, el, markChinese } from './shared.js';
import { renderMarkdown } from './markdown.js';
import { sendHeadings, onScroll } from './reader-messages.js';

const motion = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

// Undoes one pending scrollToHeading's corrections when the reader scrolls
// by hand or chooses another heading.
let stopCorrecting = () => {};

// Scrolls this frame (only this frame: the page beside it scrolls itself) so
// that `target` is at the top. Figures above the target load lazily and would
// push it down when they arrive, which Safari does not compensate for, so they
// are asked for now and the position is set again as each one loads.
const scrollToHeading = (content, target) => {
  stopCorrecting();
  if (!target) {
    return;
  }
  const topOf = () =>
    target.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
  window.scrollTo({ top: topOf(), behavior: motion() });

  const pending = [...content.querySelectorAll('img')].filter(
    (img) => !img.complete && img.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING
  );
  if (!pending.length) {
    return;
  }
  const correct = () => window.scrollTo({ top: topOf(), behavior: 'auto' });
  const byHand = ['wheel', 'touchstart', 'keydown', 'mousedown'];
  const timer = setTimeout(() => stopCorrecting(), 10000);
  stopCorrecting = () => {
    clearTimeout(timer);
    pending.forEach((img) => {
      img.removeEventListener('load', correct);
      img.removeEventListener('error', correct);
    });
    byHand.forEach((type) => window.removeEventListener(type, stopCorrecting));
    stopCorrecting = () => {};
  };
  pending.forEach((img) => {
    img.addEventListener('load', correct);
    img.addEventListener('error', correct);
    img.loading = 'eager';
  });
  byHand.forEach((type) => window.addEventListener(type, stopCorrecting, { passive: true }));
};

export const initReaderPage = async () => {
  const content = document.getElementById('reader-content');
  const tocNav = document.getElementById('reader-toc');
  const tocList = document.getElementById('reader-toc-list');

  if (!content) {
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
  const { html, headings } = renderMarkdown(markdown, { renderMath, baseUrl });
  content.innerHTML = html;
  markChinese(content);

  const title = content.querySelector('h1');
  if (title) {
    document.title = title.textContent;
  }

  // Inside a Papers/Thoughts page, the page draws the table of contents beside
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

    sendHeadings(
      src,
      headings.slice(1).map((heading) => ({ level: heading.level, id: heading.id, text: headingText(heading.id) }))
    );
    onScroll((id) => scrollToHeading(content, document.getElementById(id)));
  }

  // Table of contents: top-level and second-level headings, skipping the title itself.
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
