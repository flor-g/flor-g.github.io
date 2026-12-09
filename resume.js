// Résumé (home page): long entries fold to their first two bullets.
import { el, disclosure } from './shared.js';

// Résumé (home page): an entry with more than two bullets shows its first
// two. A click on the entry (not on a link) or on its [+n more] button shows
// the rest, and another click hides them again.
export const initResume = () => {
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
