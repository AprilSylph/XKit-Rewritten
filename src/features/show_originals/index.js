import { removeAttribute, removeClassName, removeElementsByClassName } from '../../utils/cleanup.js';
import { keyToCss } from '../../utils/css_map.js';
import { a, div } from '../../utils/dom.js';
import { filterPostElements, getTimelineItemWrapper } from '../../utils/interface.js';
import { translate } from '../../utils/language_data.js';
import { onNewPosts } from '../../utils/mutations.js';
import { getPreferences } from '../../utils/preferences.js';
import { isMyPost, timelineObject } from '../../utils/react_props.js';
import {
  followingTimelineFilter,
  anyBlogPostsTimelineFilter,
  blogPostsTimelineFilter,
  blogSubsTimelineFilter,
  timelineSelector,
  anyCommunityTimelineFilter,
  communitiesTimelineFilter,
  blogpackTimelineFilter,
} from '../../utils/timeline_id.js';
import { userBlogs } from '../../utils/user.js';

const hiddenAttribute = 'data-show-originals-hidden';
const hiddenOnExemptBlogTimelineAttribute = 'data-show-originals-hidden-on-exempt-blog-timeline';
const lengthenedClass = 'xkit-show-originals-lengthened';
const controlsClass = 'xkit-show-originals-controls';

const channelSelector = `${keyToCss('bar')} ~ *`;

const storageKey = 'show_originals.savedModes';
const includeFiltered = true;

let showOwnReblogs;
let showReblogsWithContributedContent;
let showReblogsWithTags;
let showReblogsOfNotFollowing;
let whitelist;
let exemptBlogs;

const hardcodedModes = {
  exemptBlogTimeline: 'off',
};

const lengthenTimeline = async (timeline) => {
  if (!timeline.querySelector(keyToCss('manualPaginatorButtons'))) {
    timeline.classList.add(lengthenedClass);
  }
};

const createButton = (buttonText, onclick, mode) =>
  a({ 'data-mode': mode, click: onclick }, [buttonText]);

const addControls = async (timelineElement, location) => {
  const controls = div({ class: controlsClass });
  controls.dataset.location = location;

  timelineElement.prepend(controls);
  lengthenTimeline(timelineElement);

  const handleClick = async ({ currentTarget: { dataset: { mode } } }) => {
    controls.dataset.showOriginals = mode;

    if (!hardcodedModes[location]) {
      const { [storageKey]: savedModes = {} } = await browser.storage.local.get(storageKey);
      savedModes[location] = mode;
      browser.storage.local.set({ [storageKey]: savedModes });
    }
  };

  const onButton = createButton(translate('Original Posts'), handleClick, 'on');
  const offButton = createButton(translate('All posts'), handleClick, 'off');
  controls.append(onButton, offButton);

  const { [storageKey]: savedModes = {} } = await browser.storage.local.get(storageKey);
  const mode = hardcodedModes[location] ?? savedModes[location] ?? 'on';
  controls.dataset.showOriginals = mode;
};

const getLocation = timelineElement => {
  // This feature currently does not support "thumbnails" (grid) view in Tumblr Patio.
  if (timelineElement.querySelector(`:scope > ${keyToCss('gridded')}`)) return undefined;

  const isBlog =
    anyBlogPostsTimelineFilter(timelineElement) && !timelineElement.matches(channelSelector);

  const on = {
    dashboard: followingTimelineFilter(timelineElement),
    exemptBlogTimeline: isBlog && exemptBlogs.some(name => blogPostsTimelineFilter(name)(timelineElement)),
    peepr: isBlog,
    blogSubscriptions: blogSubsTimelineFilter(timelineElement),
    community: anyCommunityTimelineFilter(timelineElement) || communitiesTimelineFilter(timelineElement),
    blogpack: blogpackTimelineFilter(timelineElement),
  };
  return Object.keys(on).find(location => on[location]);
};

const processTimelines = timelineElements =>
  new Set(timelineElements).forEach(async timelineElement => {
    const location = getLocation(timelineElement);

    const currentControls = [...timelineElement.children]
      .find(element => element.matches(`.${controlsClass}`));

    if (currentControls?.dataset?.location !== location) {
      currentControls?.remove();
      if (location) addControls(timelineElement, location);
    }
  });

const processPosts = async function (postElements) {
  processTimelines(postElements.map(postElement => postElement.closest(timelineSelector)));

  filterPostElements(postElements, { includeFiltered })
    .forEach(async postElement => {
      const { rebloggedRootId, content, tags, blogName, community, postAuthor, rebloggedFromFollowing, trail } = await timelineObject(postElement);
      const myPost = await isMyPost(postElement);

      if (!rebloggedRootId) { return; }
      if (showReblogsWithContributedContent && content.length > 0) { return; }
      if (showReblogsWithTags && tags.length > 0) { return; }
      if (showReblogsOfNotFollowing && !(rebloggedFromFollowing || trail.at(-1)?.blog?.followed)) { return; }

      const visibleBlogName = community ? postAuthor : blogName;
      if (exemptBlogs.includes(visibleBlogName)) {
        // This blog's reblogs should be shown, unless we're on the blog's timeline.
        // If so, and if Show Originals is manually enabled by the user, hide this reblog.
        getTimelineItemWrapper(postElement).setAttribute(hiddenOnExemptBlogTimelineAttribute, '');
        return;
      }

      if ((showOwnReblogs && myPost)) { return; }

      getTimelineItemWrapper(postElement).toggleAttribute(hiddenAttribute, true);
    });
};

export const main = async function () {
  let whitelistedUsernames;
  ({
    showOwnReblogs,
    showReblogsWithContributedContent,
    showReblogsWithTags,
    showReblogsOfNotFollowing,
    whitelistedUsernames,
  } = await getPreferences('show_originals'));

  whitelist = whitelistedUsernames.split(',').map(username => username.trim());
  const nonGroupUserBlogs = userBlogs
    .filter(blog => !blog.isGroupChannel)
    .map(blog => blog.name);
  exemptBlogs = [...whitelist, ...showOwnReblogs ? nonGroupUserBlogs : []];

  onNewPosts.addListener(processPosts);
};

export const clean = async function () {
  onNewPosts.removeListener(processPosts);

  removeAttribute(hiddenAttribute);
  removeAttribute(hiddenOnExemptBlogTimelineAttribute);
  removeClassName(lengthenedClass);
  removeElementsByClassName(controlsClass);
};

export const stylesheet = true;
