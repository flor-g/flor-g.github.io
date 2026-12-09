// reader.html: renders one Markdown file of the site, with its math and
// Contents. Inside a Research / Thoughts / Projects page it hands its headings
// to that page instead of showing its own Contents.
import { isLocalMarkdownPath, escapeHtml, el, markChinese } from './shared.js';
import { renderMarkdown } from './markdown.js';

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
