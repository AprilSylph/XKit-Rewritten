import { removeAttribute, removeClassName, removeElementsByClassName } from '../../utils/cleanup.js';
import { keyToCss } from '../../utils/css_map.js';
import { div, path, svg, title, use } from '../../utils/dom.js';
import { buildStyle, getTimelineItemWrapper, filterPostElements, getPopoverWrapper, notificationSelector } from '../../utils/interface.js';
import { translate } from '../../utils/language_data.js';
import { onNewPosts, onNewNotifications, pageModifications } from '../../utils/mutations.js';
import { getPreferences } from '../../utils/preferences.js';
import { blogData, notificationObject, timelineObject } from '../../utils/react_props.js';
import { followingTimelineSelector, timelineSelector } from '../../utils/timeline_id.js';
import { apiFetch } from '../../utils/tumblr_helpers.js';
import { primaryBlogName, userBlogNames } from '../../utils/user.js';

const mutualIconClass = 'xkit-mutual-icon';
const mutualsClass = 'from-mutual';
const postAttributionSelector = 'header a[rel="author"]';

const hiddenAttribute = 'data-mutual-checker-only-mutuals-hidden';
const onlyMutualsIndicatorClass = 'xkit-mutual-checker-only-mutuals-indicator';
const lengthenedAttribute = 'data-mutual-checker-only-mutuals-lengthened';

const onlyMutualsStyleElement = buildStyle(`${notificationSelector}:not([data-mutuals]) { display: none !important; }`);

const drawPathMutuals = 'M593 500q0-45-22.5-64.5T500 416t-66.5 19-18.5 65 18.5 64.5T500 583t70.5-19 22.5-64zm-90 167q-44 0-83.5 18.5t-63 51T333 808v25h334v-25q0-39-22-71.5t-59.5-51T503 667zM166 168l14-90h558l12-78H180q-8 0-51 63l-42 63v209q-19 3-52 3t-33-3q-1 1 0 27 3 53 0 53l32-2q35-1 53 2v258H2l-3 40q-2 41 3 41 42 0 64-1 7-1 21 1v246h756q25 0 42-13 14-10 22-27 5-13 8-28l1-13V275q0-47-3-63-5-24-22.5-34T832 168H166zm667 752H167V754q17 0 38.5-6.5T241 730q16-12 16-26 0-21-33-28-19-4-57-4-3 0-1-51 2-37 1-36V421q88 0 90-48 1-20-33-30-24-6-57-6-4 0-2-44l2-43h635q14 0 22.5 11t8.5 26v543q0 5 4 26 5 30 5 42 1 22-9 22z';

const following = {};
const followingYou = {};

let showOnlyMutuals;
let showOnlyMutualNotifications;

const channel = new BroadcastChannel(`xkit-mutual-checker-${primaryBlogName}`);
channel.addEventListener('message', ({ data: { blogName, isFollowingYou } }) => {
  followingYou[blogName] = Promise.resolve(isFollowingYou);
});

const styleElement = buildStyle(`
  svg.xkit-mutual-icon {
    vertical-align: text-bottom;

    height: 1.125rem;
    margin-top: 0;
    margin-left: 0;
    margin-right: 0.5ch;

    /* fixes hover when covered by the "permalink" <a> element */
    isolation: isolate;
  }

  ${followingTimelineSelector} [${hiddenAttribute}] {
    content: linear-gradient(transparent, transparent);
    height: 0;
  }

  .${onlyMutualsIndicatorClass} {
    padding: 16px;
    margin-bottom: 20px;
    display: flex;
    gap: 4px;
    align-items: center;
    border-radius: 6px;

    background: var(--chrome-panel);
    color: var(--chrome-fg-secondary);
  }

  ${keyToCss('blogCardBlogLink')} {
    display: flex;
  }

  ${keyToCss('blogCardBlogLink')} svg.xkit-mutual-icon {
    position: relative;
    top: 3px;

    box-sizing: border-box;
    flex: none;
    height: 1.5rem;
    padding: 0.1875rem 0;
  }
`);

const processNotifications = (notificationElements) => {
  notificationElements.forEach(async notificationElement => {
    const notification = await notificationObject(notificationElement);

    if (notification?.mutuals || notification?.title?.relationshipLabel === 'mutuals') {
      notificationElement.setAttribute('data-mutuals', '');
    }
  });
};

const processTimelines = timelineElements =>
  new Set(timelineElements).forEach(timelineElement => {
    if (
      showOnlyMutuals &&
      timelineElement?.matches(followingTimelineSelector) &&
      timelineElement.querySelector(`.${onlyMutualsIndicatorClass}`) === null
    ) {
      timelineElement.querySelector(keyToCss('scrollContainer', 'gridded')).before(
        div({ class: onlyMutualsIndicatorClass }, [
          svg({ class: mutualIconClass, fill: 'currentColor', viewBox: '0 0 1000 1000' }, [
            path({ d: drawPathMutuals }),
          ]),
          'Only showing posts from mutuals.',
        ]),
      );
      timelineElement.toggleAttribute(
        lengthenedAttribute,
        timelineElement.querySelector(keyToCss('manualPaginatorButtons')) === null,
      );
    }
  });

const alreadyProcessed = postElement =>
  postElement.classList.contains(mutualsClass) &&
  postElement.querySelector(`.${mutualIconClass}`);

const addIcons = function (postElements) {
  processTimelines(postElements.map(postElement => postElement.closest(timelineSelector)));

  filterPostElements(postElements, { includeFiltered: true }).forEach(async postElement => {
    const postAttribution = postElement.querySelector(postAttributionSelector);
    const blogName = postAttribution?.textContent.trim();
    if (userBlogNames.includes(blogName)) return;

    const followingBlog = blogName
      ? await getIsFollowing(blogName, postElement)
      : false;
    const isMutual = followingBlog
      ? await getIsFollowingYou(blogName, postElement)
      : false;

    if (alreadyProcessed(postElement)) return;

    if (isMutual) {
      postElement.classList.add(mutualsClass);
      const iconTarget = getPopoverWrapper(postAttribution) ?? postAttribution;
      iconTarget?.before(createIcon(isMutual, blogName));
    } else if (showOnlyMutuals) {
      getTimelineItemWrapper(postElement)?.toggleAttribute(hiddenAttribute, true);
    }
  });
};

const addBlogCardIcons = blogCardLinks =>
  blogCardLinks.forEach(async blogCardLink => {
    const blogName = blogCardLink.querySelector(keyToCss('blogLinkShort'))?.textContent || blogCardLink?.textContent;
    if (!blogName || userBlogNames.includes(blogName)) return;

    const followingBlog = await getIsFollowing(blogName, blogCardLink);
    const isFollowingYou = await getIsFollowingYou(blogName, blogCardLink);
    const isMutual = followingBlog && isFollowingYou;

    if (isFollowingYou) {
      blogCardLink.before(createIcon(isMutual, blogName, getComputedStyle(blogCardLink).color));
    }
  });

const getIsFollowing = async (blogName, element) => {
  if (following[blogName] === undefined) {
    const blog = [
      await blogData(element),
      (await timelineObject(element))?.blog,
      (await timelineObject(element))?.authorBlog,
    ].find((data) => blogName === data?.name && data.followed !== undefined);

    following[blogName] ??= blog
      ? Promise.resolve(blog.followed)
      : apiFetch(`/v2/blog/${blogName}/info`)
        .then(({ response: { blog: { followed } } }) => followed)
        .catch(() => Promise.resolve(false));
  }
  return following[blogName];
};

const observers = new Set();
const waitForViewportIntersection = (element, rootMargin) =>
  new Promise(resolve => {
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) {
          resolve();
          observer.disconnect();
          observers.delete(observer);
        }
      },
      { rootMargin },
    );
    observers.add(observer);
    observer.observe(element);
  });

const getIsFollowingYou = async (blogName, element) => {
  if (followingYou[blogName] === undefined) {
    // Naturally throttle API requests (to an extent) by waiting for scroll
    await waitForViewportIntersection(element, '100% 0px');

    const blog = [
      await blogData(element),
      (await timelineObject(element))?.blog,
      (await timelineObject(element))?.authorBlog,
    ].find((data) => blogName === data?.name && data.isFollowingYou !== undefined);

    followingYou[blogName] ??= blog
      ? Promise.resolve(blog.isFollowingYou)
      : apiFetch(`/v2/blog/${primaryBlogName}/followed_by`, { queryParams: { query: blogName } })
        .then(({ response: { followedBy } }) => followedBy)
        .catch(() => Promise.resolve(false));

    followingYou[blogName].then(isFollowingYou => channel.postMessage({ blogName, isFollowingYou }));
  }
  return followingYou[blogName];
};

export const main = async function () {
  if (primaryBlogName === undefined) return;
  document.documentElement.append(styleElement);

  ({ showOnlyMutuals, showOnlyMutualNotifications } = await getPreferences('mutual_checker'));

  onNewPosts.addListener(addIcons);
  pageModifications.register(`${keyToCss('blogCard')} ${keyToCss('blogCardBlogLink')} > a`, addBlogCardIcons);

  if (showOnlyMutualNotifications) {
    document.documentElement.append(onlyMutualsStyleElement);
    onNewNotifications.addListener(processNotifications);
  }
};

const createIcon = (isMutual, blogName, color = 'var(--content-fg)') =>
  isMutual
    ? (svg({ class: mutualIconClass, fill: color, viewBox: '0 0 1000 1000' }, [
        title({}, [translate('Mutuals')]),
        path({ d: drawPathMutuals }),
      ]))
    : (svg({ class: mutualIconClass, style: `color: ${color}`, viewBox: '0 0 24 24' }, [
        title({}, [translate('{{blogNameLink /}} follows you!').replace('{{blogNameLink /}}', blogName)]),
        use({ href: '#managed-icon__ds-user-following-outline' }),
      ]));

export const clean = async function () {
  observers.forEach(observer => observer.disconnect());
  observers.clear();

  onNewPosts.removeListener(addIcons);
  pageModifications.unregister(addBlogCardIcons);
  if (showOnlyMutualNotifications) {
    onlyMutualsStyleElement.remove();
    onNewNotifications.removeListener(processNotifications);
  }
  styleElement.remove();

  removeAttribute(hiddenAttribute);
  removeElementsByClassName(onlyMutualsIndicatorClass);
  removeAttribute(lengthenedAttribute);

  removeClassName(mutualsClass);
  removeElementsByClassName(mutualIconClass);
};
