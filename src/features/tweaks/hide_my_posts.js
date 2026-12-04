import { removeClassName } from '../../utils/cleanup.js';
import { createPostHideFunctions } from '../../utils/hide_posts.js';
import { filterPostElements } from '../../utils/interface.js';
import { onNewPosts } from '../../utils/mutations.js';
import { isMyPost } from '../../utils/react_props.js';
import { followingTimelineFilter } from '../../utils/timeline_id.js';

const excludeClass = 'xkit-tweaks-hide-my-posts-done';
const timeline = followingTimelineFilter;
const includeGridThumbnails = true;

const { hidePost, showPosts } = createPostHideFunctions({ id: 'tweaks-hide-my-posts' });

const processPosts = async function (postElements) {
  filterPostElements(postElements, { excludeClass, timeline, includeGridThumbnails }).forEach(async postElement => {
    if (await isMyPost(postElement)) {
      hidePost(postElement);
    }
  });
};

export const main = async function () {
  onNewPosts.addListener(processPosts);
};

export const clean = async function () {
  onNewPosts.removeListener(processPosts);

  removeClassName(excludeClass);
  showPosts();
};
