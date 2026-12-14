import { keyToCss } from '../../utils/css_map.js';

const newTabLinkSelector = ':any-link[role="link"][target="_blank"]';
const columnOptionsSelector = keyToCss('columnOptions');
const menuItemLinkSelector = ':any-link[role="menuitem"]:not([href^="/reblog/"])';
const blogViewLinkSelector = ':any-link[href^="/blog/view/"]';

/** @type {(event: PointerEvent) => void} */
const onDocumentClick = event => {
  const linkElement = event.target.closest(':any-link');
  if (!linkElement) return;

  if (
    event.target.closest(newTabLinkSelector) !== null &&
    event.target.closest(columnOptionsSelector) === null &&
    event.target.closest(menuItemLinkSelector) === null &&
    event.target.closest(blogViewLinkSelector) === null
  ) {
    event.stopPropagation();
    return; // Allow default behaviour
  }

  if (event.target.closest(menuItemLinkSelector) !== null) {
    event.stopPropagation();
    event.preventDefault();

    window.open(linkElement.href);
    return;
  }

  if (event.target.closest(blogViewLinkSelector) !== null) {
    event.stopPropagation();
    event.preventDefault();

    const { pathname } = new URL(linkElement.href);
    const [blogName, postId] = pathname.split('/').slice(3);

    window.open(`https://${blogName}.tumblr.com/${postId ? `post/${postId}` : ''}`);
  }
};

export const main = async function () {
  document.documentElement.addEventListener('click', onDocumentClick, { capture: true });
};

export const clean = async function () {
  document.documentElement.removeEventListener('click', onDocumentClick, { capture: true });
};
