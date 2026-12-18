import { keyToCss } from '../../utils/css_map.js';

const columnOptionsSelector = keyToCss('columnOptions');

const newTabLinkSelector = ':any-link[role="link"][target="_blank"]';
const menuItemLinkSelector = ':any-link[role="menuitem"]';
const blogViewLinkSelector = ':any-link[href^="/blog/view/"]';

/** @type {(event: PointerEvent) => void} */
const onDocumentClick = event => {
  if (!(event.target instanceof Element)) return;

  const linkElement = event.target.closest(':any-link');
  if (!linkElement) return;

  // Do not intercept clicks when adding a blog column to Patio.
  if (linkElement.closest(columnOptionsSelector) !== null) return;

  // Force browser-default behaviour for links which
  // open in new tabs and do not need special handling.
  if (
    linkElement.matches(newTabLinkSelector) &&
    !linkElement.matches(menuItemLinkSelector) &&
    !linkElement.matches(blogViewLinkSelector)
  ) {
    event.stopPropagation();
    return;
  }

  // Force all menu item links to open in a new tab...
  if (linkElement.matches(menuItemLinkSelector)) {
    const { pathname } = new URL(linkElement.href);

    // ...except those which are definitely not links to blogs/posts.
    if (
      !pathname.startsWith('/abuse/') &&
      !pathname.startsWith('/edit/') &&
      !pathname.startsWith('/new/') &&
      !pathname.startsWith('/reblog/') &&
      !pathname.startsWith('/settings/')
    ) {
      event.stopPropagation();
      event.preventDefault();

      window.open(linkElement.href);
      return;
    }
  }

  // Force blog view links to open the equivalent blog network address.
  // TODO: Update this for the new blog view URL format
  // https://github.com/AprilSylph/XKit-Rewritten/issues/751
  if (linkElement.matches(blogViewLinkSelector)) {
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
