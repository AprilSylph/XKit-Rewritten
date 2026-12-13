/**
 * TimelineFilter functions exported from this module can be run on a timeline DOM element to identify its type from its data attributes. These attributes are not part of the official Tumblr API, which provides no clean way to do this.
 */

const createSelector = (...components) => `:is(${components.filter(Boolean).join(', ')})`;

export const timelineSelector = ':is([data-timeline], [data-timeline-id])';

const startsWith = string => `^${string}`;
const endsWith = string => `${string}$`;
const exactly = string => `^${string}$`;
const anyBlogName = '[a-z0-9-]{1,32}';
const anyPostId = '[0-9]{1,20}';
const uuidV4 = '[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[a-f0-9]{4}-[a-f0-9]{12}';

const peeprPostsTimelineId = ({ blogName, postId, postRole, searchMode, searchTerm, postType, tag }) =>
  `peepr-posts-${blogName}-${postId}-${postRole}-${searchMode}-${searchTerm}-${postType}-${tag}`;

export const followingTimelineFilter = ({ dataset: { timeline, timelineId } }) =>
  timeline === '/v2/timeline/dashboard' ||
  timelineId === '/dashboard/following' ||
  timelineId?.startsWith('following-');

export const followingTimelineSelector = createSelector(
  `[data-timeline="${'/v2/timeline/dashboard'}"]`,
  `[data-timeline-id="${'/dashboard/following'}"]`,
  `[data-timeline-id^="${'following-'}"]`,
);

export const forYouTimelineFilter = ({ dataset: { timeline, timelineId } }) =>
  timeline?.startsWith('/v2/tabs/for_you') ||
  timelineId === '/dashboard/stuff_for_you' ||
  timelineId?.startsWith('for-you-');

export const yourTagsTimelineFilter = ({ dataset: { timeline, timelineId } }) =>
  timeline?.startsWith('/v2/timeline/hubs') ||
  timelineId === '/dashboard/hubs' ||
  timelineId?.startsWith('your-tags-') ||
  timelineId?.startsWith('hubs-');

// Matches the given blog's timelines, including subpages such as drafts or in-blog searches.
export const blogTimelineFilter = blogName =>
  ({ dataset: { timeline, timelineId } }) =>
    timeline?.match(startsWith(`/v2/blog/${blogName}/posts`)) ||
    timeline?.match(startsWith(`/v2/user/inbox/${blogName}`)) ||
    timelineId?.match(startsWith(`peepr-posts-${blogName}-`)) ||
    timelineId?.match(startsWith(`blog-view-${blogName}`)) ||
    timelineId?.match(startsWith(`drafts-${blogName}`)) ||
    timelineId?.match(startsWith(`blog-${uuidV4}-${blogName}`)) ||
    timelineId?.match(startsWith(`drafts-${uuidV4}-${blogName}`)) ||
    timelineId?.match(startsWith(`queue-${uuidV4}-${blogName}`));

// Matches any blog's timelines, including subpages such as drafts or in-blog searches.
export const anyBlogTimelineFilter = blogTimelineFilter(anyBlogName);

// Matches the given blog's posts timeline, not including subpages such as drafts or in-blog searches.
export const blogPostsTimelineFilter = blogName =>
  ({ dataset: { timeline, timelineId } }) =>
    timeline?.match(exactly(`/v2/blog/${blogName}/posts`)) ||
    timelineId?.match(exactly(peeprPostsTimelineId({ blogName }))) ||
    timelineId?.match(exactly(`blog-view-${blogName}`)) ||
    timelineId?.match(exactly(`blog-${uuidV4}-${blogName}`));

// Matches any blog's main posts timeline, not including subpages such as drafts or in-blog searches.
export const anyBlogPostsTimelineFilter = blogPostsTimelineFilter(anyBlogName);

export const postPermalinkTimelineFilter = postId =>
  ({ dataset: { timeline, timelineId } }) =>
    timeline?.match(endsWith(`posts/${postId}/permalink`)) ||
    timelineId?.match(exactly(peeprPostsTimelineId({ blogName: anyBlogName, postId })));

export const anyPostPermalinkTimelineFilter = postPermalinkTimelineFilter(anyPostId);

export const blogSubsTimelineFilter = ({ dataset: { timeline, which, timelineId } }) =>
  timeline === '/v2/timeline?which=blog_subscriptions' ||
  which === 'blog_subscriptions' ||
  timelineId === '/dashboard/blog_subs';

export const blogpackTimelineFilter = ({ dataset: { timeline, which } }) =>
  timeline?.includes('blogpack') ||
  which === 'blogpack';

export const anyDraftsTimelineFilter = ({ dataset: { timeline, timelineId } }) =>
  timeline?.match(exactly(`/v2/blog/${anyBlogName}/posts/draft`)) ||
  timelineId?.match(exactly(`drafts-${anyBlogName}`)) ||
  timelineId?.match(exactly(`drafts-${uuidV4}-${anyBlogName}`));

export const anyQueueTimelineFilter = ({ dataset: { timeline, timelineId } }) =>
  timeline?.match(exactly(`/v2/blog/${anyBlogName}/posts/queue`)) ||
  timelineId?.match(exactly(`queue-${uuidV4}-${anyBlogName}`));

export const tagTimelineFilter = tag =>
  ({ dataset: { timeline, timelineId } }) =>
    timeline === `/v2/hubs/${encodeURIComponent(tag)}/timeline` ||
    timelineId?.startsWith(`hubsTimeline-${tag}-recent-`) ||
    timelineId?.match(exactly(`tag-${uuidV4}-${tag}-recent`));

export const searchPostsTimelineFilter = ({ dataset: { timeline, timelineId } }) =>
  timelineId?.startsWith('searchTimeline-post-') ||
  timelineId?.match(startsWith(`search-${uuidV4}-`));

export const anyCommunityTimelineFilter = ({ dataset: { timeline, timelineId } }) =>
  timelineId?.match(exactly(`communities-${anyBlogName}-recent`)) ||
  timelineId?.match(exactly(`community-${uuidV4}-${anyBlogName}`));

export const communitiesTimelineFilter = ({ dataset: { timeline, timelineId } }) =>
  timelineId === 'communities-for_you';

// Dashboard tabs which collate posts from multiple blogs and/or tags, rather than showing a single blog's posts.
export const dashboardTimelineFilter = timelineElement =>
  followingTimelineFilter(timelineElement) ||
  forYouTimelineFilter(timelineElement) ||
  yourTagsTimelineFilter(timelineElement) ||
  blogSubsTimelineFilter(timelineElement);

export const dashboardTimelineSelector = createSelector(
  `[data-timeline="${'/v2/timeline/dashboard'}"]`,
  `[data-timeline-id="${'/dashboard/following'}"]`,
  `[data-timeline-id^="${'following-'}"]`,
  `[data-timeline^="${'/v2/tabs/for_you'}"]`,
  `[data-timeline-id="${'/dashboard/stuff_for_you'}"]`,
  `[data-timeline-id^="${'for-you-'}"]`,
  `[data-timeline^="${'/v2/timeline/hubs'}"]`,
  `[data-timeline-id="${'/dashboard/hubs'}"]`,
  `[data-timeline-id^="${'your-tags-'}"]`,
  `[data-timeline-id^="${'hubs-'}"]`,
  `[data-timeline="${'/v2/timeline?which=blog_subscriptions'}"]`,
  `[data-which="${'blog_subscriptions'}"]`,
  `[data-timeline-id="${'/dashboard/blog_subs'}"]`,
);
