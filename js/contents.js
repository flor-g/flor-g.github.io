// The table of contents panel of a Research / Thoughts / Projects page (#document-contents):
// a document's headings, two levels deep, or the parts of a document in parts.
import { el, disclosure, markChinese } from './shared.js';

const entry = (text, onSelect) => {
  const link = el(
    'button',
    { className: 'toc-link', type: 'button' },
    el('span', { className: 'branch', decorative: true }),
    el('span', { className: 'toc-label', text })
  );
  link.addEventListener('click', onSelect);
  const row = el('div', { className: 'toc-row' }, link);
  return { item: el('li', {}, row), row };
};

const isHeading = (h) => h && typeof h.id === 'string' && typeof h.text === 'string' && h.text && Number.isInteger(h.level);

// Returns { clear, showHeadings, showParts }; on a page without the panel
// they do nothing.
export const createContents = () => {
  const panel = document.getElementById('document-contents');
  const list = document.getElementById('contents-list');
  if (!panel || !list) {
    return { clear() {}, showHeadings() {}, showParts() {} };
  }
  const toggle = panel.querySelector('.contents-toggle');
  const setOpen = toggle ? disclosure(toggle, list) : () => {};

  const clear = () => {
    panel.hidden = true;
    list.replaceChildren();
    setOpen(false);
  };

  // headings: [{ level, id, text }], from reader.html. Top sections are listed
  // open, each folding open to its subsections; choosing one calls onSelect(id).
  const showHeadings = (headings, onSelect) => {
    clear();
    const entries = Array.isArray(headings) ? headings.filter(isHeading) : [];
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

    const items = sections.map(({ heading, subsections }) => {
      const { item, row } = entry(heading.text, () => onSelect(heading.id));
      if (subsections.length) {
        const sub = el('ul', { className: 'toc-sub' }, ...subsections.map((h) => entry(h.text, () => onSelect(h.id)).item));
        const caret = el(
          'button',
          { className: 'toc-caret', type: 'button', attrs: { 'aria-label': `Subsections of ${heading.text}` } },
          el('span', { className: 'caret', decorative: true })
        );
        disclosure(caret, sub);
        row.appendChild(caret);
        item.appendChild(sub);
      }
      return item;
    });

    list.replaceChildren(...items);
    markChinese(list);
    panel.hidden = false;
    setOpen(true);
  };

  // parts: [{ label, box }]. Listed open; each entry scrolls the page to that
  // part's box.
  const showParts = (parts) => {
    clear();
    if (parts.length < 2) {
      return;
    }
    list.replaceChildren(
      ...parts.map(({ label, box }) => entry(label, () => box.scrollIntoView({ behavior: 'smooth', block: 'start' })).item)
    );
    panel.hidden = false;
    setOpen(true);
  };

  return { clear, showHeadings, showParts };
};
