import { keyToCss } from './css_map.js';
import { dom } from './dom.js';
import { inject } from './inject.js';
import { timelineSelector } from './timeline_id.js';

export const postSelector = '[tabindex="-1"][data-id]';
export const trailItemSelector = `${postSelector} ${keyToCss('reblog')}`;
export const blogViewSelector = '[style*="--blog-title-color"] *';
export const notificationSelector = `:is(${keyToCss('notification')}[role="listitem"], ${keyToCss('activityItem')})`;

export const listTimelineObjectSelector = keyToCss('listTimelineObject');
export const gridTimelineObjectSelector = keyToCss('gridTimelineObject');

/**
 * Get the outermost element containing an item in a timeline.
 * This is often the best element to apply modifying attributes/classes to because it persists when the user scrolls away.
 * @param {Element} element An element that is contained within a timeline item.
 * @returns {Element | null} The element that wraps the entire timeline item.
 */
export const getTimelineItemWrapper = element =>
  element.closest(`.sortableContainer ${listTimelineObjectSelector}`) ??
  element.closest(`:has(> ${listTimelineObjectSelector})`) ??
  element.closest(gridTimelineObjectSelector);

const targetWrapperSelector = keyToCss(
  'targetWrapper',
  'targetWrapperBlock',
  'targetWrapperFlex',
  'targetWrapperInline',
);

/**
 * @param {Element} element Element within a popover wrapper
 * @returns {Element | null} The outermost popover wrapper
 */
export const getPopoverWrapper = element => {
  const closestWrapper = element.closest(targetWrapperSelector);
  return closestWrapper?.parentElement?.matches(targetWrapperSelector)
    ? closestWrapper.parentElement
    : closestWrapper;
};

/** @typedef {(timeline: HTMLElement) => boolean} TimelineFilter */

/**
 * @typedef PostFilterOptions
 * @property {string} [excludeClass] Classname to exclude and add
 * @property {TimelineFilter | TimelineFilter[]} [timeline] Filter results to matching timeline element children
 * @property {boolean} [noBlogView] Whether to exclude posts in the blog view modal
 * @property {boolean} [includeFiltered] Whether to include filtered posts
 * @property {boolean} [includeGridExpandedPosts] Whether to include posts expanded by clicking thumbnails in grid ("thumbnails") views
 * @property {boolean} [includeGridThumbnails] Whether to include post thumbnail elements themselves, in grid ("thumbnails") views
 */

/**
 * Filter an array of post elements (or descendants) to determine which to process.
 * Usually used inside an onNewPosts listener callback function.
 * @param {Element[]} postElements Post elements (or descendants) to filter
 * @param {PostFilterOptions} [postFilterOptions] Post filter options
 * @returns {HTMLDivElement[]} Matching post elements
 */
export const filterPostElements = function (
  postElements,
  {
    excludeClass,
    timeline,
    noBlogView = false,
    includeFiltered = false,
    includeGridExpandedPosts = true,
    includeGridThumbnails = false,
  } = {},
) {
  const timelineFilters = [timeline].flat().filter(Boolean);

  return postElements
    .filter(element => element.isConnected)
    .map(element => element.closest(`${postSelector}, ${gridTimelineObjectSelector}`))
    .filter(postElement => {
      if (!postElement) return false;

      const timelineElement = postElement.closest(timelineSelector);

      if (timeline) {
        if (!timelineElement) return false;
        if (!timelineFilters.some(timelineFilter => timelineFilter(timelineElement))) return false;
      }

      if (!includeGridExpandedPosts) {
        if (!timelineElement) return false;
        if (timelineElement.querySelector(`:scope > ${keyToCss('gridded')}`)) return false;
      }

      if (noBlogView && postElement.matches(blogViewSelector)) return false;

      const isGridThumbnail = postElement.matches(gridTimelineObjectSelector);
      if (!includeGridThumbnails && isGridThumbnail) return false;

      const isFiltered = !isGridThumbnail && postElement.querySelector('article footer') === null;
      if (!includeFiltered && isFiltered) return false;

      if (excludeClass) {
        if (postElement.classList.contains(excludeClass)) return false;
        postElement.classList.add(excludeClass);
      }

      return true;
    });
};

/**
 * @param {PostFilterOptions} postFilterOptions Post filter options
 * @returns {HTMLDivElement[]} Matching post elements on the page
 */
export const getPostElements = postFilterOptions => filterPostElements([...document.querySelectorAll(postSelector)], postFilterOptions);

/**
 * @param {string} [css] CSS rules to be included
 * @returns {HTMLStyleElement} Style element containing the provided CSS
 */
export const buildStyle = (css = '') => dom('style', { class: 'xkit' }, null, [css]);

/**
 * Elements with these attributes will be immediately hidden when XKit Rewritten is disabled in Firefox.
 * Be sure that CSS that sets display: none on them for other reasons has higher than 0-1-0 specificity.
 */
export const displayBlockUnlessDisabledAttr = 'data-xkit-display-block';
export const displayInlineBlockUnlessDisabledAttr = 'data-xkit-display-inline-block';
export const displayFlexUnlessDisabledAttr = 'data-xkit-display-flex';
export const displayInlineFlexUnlessDisabledAttr = 'data-xkit-display-inline-flex';
export const displayContentsUnlessDisabledAttr = 'data-xkit-display-contents';

/**
 * This variable is set to "unset" in the src/content_scripts/interface.css static stylesheet.
 * A CSS variable set to any global keyword is treated in var() expressions as if it were undefined.
 * @see https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/var
 *
 * Don't reference this to try to create on-disable behavior in rules in other src/content_scripts/*.css files: the rules themselves will be invalidated!
 */
export const noneIfXkitDisabledVar = '--none-if-xkit-disabled';

document.documentElement.append(
  buildStyle(`
    /**
     * This "none" fallback value will apply if Firefox invalidates the static
     * stylesheet but leaves this style element in the DOM.
     */
    :where(:root) {
      --none-if-xkit-disabled: none;
    }
    [${displayBlockUnlessDisabledAttr}] {
      display: var(--none-if-xkit-disabled, block);
    }
    [${displayInlineBlockUnlessDisabledAttr}] {
      display: var(--none-if-xkit-disabled, inline-block);
    }
    [${displayFlexUnlessDisabledAttr}] {
      display: var(--none-if-xkit-disabled, flex);
    }
    [${displayInlineFlexUnlessDisabledAttr}] {
      display: var(--none-if-xkit-disabled, inline-flex);
    }
    [${displayContentsUnlessDisabledAttr}] {
      display: var(--none-if-xkit-disabled, contents);
    }
  `),
);

/**
 * Determine a post's legacy type
 * @param {object} post Destructured into content and layout
 * @param {Array} [post.trail] Full post trail
 * @param {Array} [post.content] Post content array
 * @param {Array} [post.layout] Post layout array
 * @returns {string} The determined legacy type of the post
 * @see https://github.com/tumblr/docs/blob/master/npf-spec.md#mapping-npf-post-content-to-legacy-post-types
 */
export const postType = ({ trail = [], content = [], layout = [] }) => {
  content = trail[0]?.content || content;
  layout = trail[0]?.layout || layout;

  if (layout.some(({ type }) => type === 'ask')) return 'ask';
  else if (content.some(({ type }) => type === 'video')) return 'video';
  else if (content.some(({ type }) => type === 'image')) return 'photo';
  else if (content.some(({ type }) => type === 'audio')) return 'audio';
  else if (content.some(({ type, subtype }) => type === 'text' && subtype === 'quote')) return 'quote';
  else if (content.some(({ type, subtype }) => type === 'text' && subtype === 'chat')) return 'chat';
  else if (content.some(({ type }) => type === 'link')) return 'link';
  else return 'text';
};

const getClosestWithOverflow = (element, direction) => {
  const parent = element.parentElement;
  if (!parent) {
    return element;
  } else if (getComputedStyle(parent)[direction] !== 'visible') {
    return parent;
  } else {
    return getClosestWithOverflow(parent, direction);
  }
};

const isVerticallyOverflowing = element => {
  const elementRect = element.getBoundingClientRect();
  return elementRect.bottom > document.documentElement.clientHeight || elementRect.top < 0;
};

/**
 * Append a DOM element to a target container, attempting to position it so it is fully visible rather than overflowing into a hidden area.
 * @param {Element} element Element to append
 * @param {Element} target Target container
 * @param {"below" | "above"} defaultPosition Above/below position to use if both are valid
 */
export const appendWithoutOverflow = (element, target, defaultPosition = 'below') => {
  element.dataset.position = defaultPosition;
  element.style.removeProperty('--horizontal-offset');

  if (target.lastChild !== element) {
    target.append(element);
  }

  // Attempt to vertically place the element within the viewport, falling back to the default position.
  if (isVerticallyOverflowing(element)) {
    element.dataset.position = defaultPosition === 'below' ? 'above' : 'below';
  }
  if (isVerticallyOverflowing(element)) {
    element.dataset.position = defaultPosition;
  }

  // Override the above so the element is fully accessible via scroll, if necessary, falling back to "below" (which will extend the scroll container).
  const verticalScrollContainer = getClosestWithOverflow(target, 'overflowY');
  const verticalScrollRect = verticalScrollContainer.getBoundingClientRect();
  const lowestAccessibleY = verticalScrollRect.bottom;
  if (element.getBoundingClientRect().bottom > lowestAccessibleY) {
    element.dataset.position = 'above';
  }
  const highestAccessibleY = Math.max(
    verticalScrollRect.top,
    // Exclude space covered unconditionally by the mobile header, if present.
    // Note: "mobileHeader" is the header's static-postion div container , not the header itself that will take up viewport area even if the user is scrolled down.
    verticalScrollContainer.querySelector(keyToCss('mobileHeader'))?.getBoundingClientRect()?.bottom ?? -Infinity,
  );
  if (element.getBoundingClientRect().top < highestAccessibleY) {
    element.dataset.position = 'below';
  }

  // Attempt to horizontally place the element within the viewport.
  const preventOverflowTarget = getClosestWithOverflow(target, 'overflowX');
  const preventOverflowTargetRect = preventOverflowTarget.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();

  if (elementRect.right > preventOverflowTargetRect.right - 15) {
    element.style.setProperty('--horizontal-offset', `${preventOverflowTargetRect.right - 15 - elementRect.right}px`);
  } else if (elementRect.left < preventOverflowTargetRect.left + 15) {
    element.style.setProperty('--horizontal-offset', `${preventOverflowTargetRect.left + 15 - elementRect.left}px`);
  }
};

/**
 * Navigate up the React component tree to find an element's closest rendered parent matching a given selector. Follows React "portals".
 * @param {Element} element A target element, such as a portalled menu
 * @param {string} selector CSS selector
 * @returns {Promise<Element | undefined>} An element matching the selector and "containing" the target element
 */
export const getClosestRenderedElement = (element, selector) =>
  inject('/main_world/closest_rendered_element.js', [selector], element);
