import { error, o } from './console.js';
import { inject } from './inject.js';

let formKey;

const getFormKey = () => fetch('https://www.tumblr.com/neue_web/iframe/new/text').then(response => {
  if (response.ok) {
    return response.text();
  } else {
    throw Object.assign(new Error(response.status), { response });
  }
}).then(responseText => {
  const responseDocument = (new DOMParser()).parseFromString(responseText, 'text/html');
  return responseDocument.getElementById('tumblr_form_key').getAttribute('content');
}).catch((reason) => {
  error`getFormKey ${o(reason)}`;
});

const pathnames = {
  add: 'add_tags_to_posts',
  remove: 'remove_tags_from_posts',
  delete: 'delete_posts',
  private: 'privatize_posts',
};

/**
 * Edit many posts at once, efficiently but with a limited set of edit modes, using the API endpoints used by the Tumblr mass post editor.
 * @param {string[]} postIds Array of post IDs to edit (must not exceed 100 items)
 * @param {object} options Configuration object
 * @param {string} options.mode Post editing method; valid modes are:
 *                                 1. "add" (add tags to posts)
 *                                 2. "remove" (remove tags from posts)
 *                                 3. "delete" (delete posts)
 *                                 4. "private" (make posts private)
 * @param {string[]} [options.tags] Array of tags to add or remove. Required if options.mode is "add" or "remove"
 * @returns {Promise<Response>} Response from constructed request
 */
export const megaEdit = async function (postIds, options) {
  const pathname = pathnames[options.mode];

  formKey ??= await getFormKey();

  const requestBody = {
    post_ids: postIds.join(','),
    form_key: formKey,
    tags: options.tags ? options.tags.join(',') : '',
  };

  if (['delete', 'private'].includes(options.mode)) {
    delete requestBody.tags;
  }

  return inject(
    '/main_world/post_request.js',
    [`https://www.tumblr.com/${pathname}`, (new URLSearchParams(requestBody)).toString()],
  );
};

/**
 * Note: for historical reasons, content labels are referred to as "community labels"
 * in all API fields and API endpoint names.
 * @param {string} blogName The name of the blog to edit posts on
 * @param {string[]} postIds Array of post IDs to edit (must not exceed 100 items)
 * @param {object} options Configuration object
 * @param {boolean} options.hasCommunityLabel Whether the posts should have a content label
 * @param {('drug_use' | 'violence' | 'sexual_themes')[]} options.categories Specific label categories to set
 * @returns {Promise<Response>} Response from constructed request
 */
export const bulkCommunityLabel = async function (blogName, postIds, options) {
  formKey ??= await getFormKey();

  // Equivalent to php/qs/query-string/jquery.param-style bracket serialization of:
  // {
  //   form_key: formKey,
  //   has_community_label: options.hasCommunityLabel,
  //   categories: options.categories,
  //   post_keys: postIds.map(id => ({ id })),
  // };
  const requestBodyEntries = [
    ['form_key', formKey],
    ['has_community_label', options.hasCommunityLabel],
    ...options.categories.map(category => ['categories[]', category]),
    ...postIds.map((id, i) => [`post_keys[${i}][id]`, id]),
  ];

  return inject(
    '/main_world/post_request.js',
    [
      `https://www.tumblr.com/svc/blog/${blogName}/bulk_community_label_posts`,
      (new URLSearchParams(requestBodyEntries)).toString(),
    ],
  );
};
