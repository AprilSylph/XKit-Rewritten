import { removeClassName, removeElementsByClassName } from '../../utils/cleanup.js';
import { cloneControlButton, createControlButtonTemplate, insertControlButton } from '../../utils/control_buttons.js';
import { dom } from '../../utils/dom.js';
import { appendWithoutOverflow, buildStyle, filterPostElements, postSelector } from '../../utils/interface.js';
import { megaEdit } from '../../utils/mega_editor.js';
import { modalCancelButton, modalCompleteButton, showErrorModal, showModal } from '../../utils/modals.js';
import { onNewPosts, pageModifications } from '../../utils/mutations.js';
import { notify } from '../../utils/notifications.js';
import { registerPostOption, unregisterPostOption } from '../../utils/post_actions.js';
import { popoverStackingContextFix } from '../../utils/post_popovers.js';
import { getPreferences } from '../../utils/preferences.js';
import { timelineObject, editPostFormTags, updatePostOnPage } from '../../utils/react_props.js';
import { apiFetch, createEditRequestBody, isNpfCompatible } from '../../utils/tumblr_helpers.js';

const buttonClass = 'xkit-quick-tags-button';
const excludeClass = 'xkit-quick-tags-done';

let originalPostTag;
let answerTag;
let autoTagAsker;

let controlButtonTemplate;
let currentPostTags = [];

export const styleElement = buildStyle(popoverStackingContextFix);

const popupElement = dom('fieldset', { id: 'quick-tags' });
const popupInput = dom(
  'input',
  {
    placeholder: 'Tags (comma separated)',
    autocomplete: 'off',
  },
  { keydown: event => event.stopPropagation() },
);
const doSmartQuotes = ({ currentTarget }) => {
  const { value } = currentTarget;
  currentTarget.value = value
    .replace(/^"/, '\u201C')
    .replace(/ "/g, ' \u201C')
    .replace(/"/g, '\u201D');
};
popupInput.addEventListener('input', doSmartQuotes);
const checkLength = ({ currentTarget }) => {
  const { value } = currentTarget;
  const tags = value.split(',').map(tag => tag.trim());
  const uniqueTags = new Set(
    [...currentPostTags, ...tags]
      .map(tag => tag.trim().toLowerCase())
      .filter(Boolean),
  );
  if (tags.some(tag => tag.length > 140)) {
    popupInput.setCustomValidity('Tag is longer than 140 characters!');
    popupInput.reportValidity();
  } else if (uniqueTags.size > 30) {
    popupInput.setCustomValidity('Posts cannot have more than 30 tags!');
    popupInput.reportValidity();
  } else {
    popupInput.setCustomValidity('');
  }
};
popupInput.addEventListener('input', checkLength);
const popupForm = dom('form', null, { submit: event => event.preventDefault() }, [popupInput]);

const postOptionPopupElement = dom('fieldset', { id: 'quick-tags-post-option' });

const storageKey = 'quick_tags.preferences.tagBundles';

const createBundleButton = tagBundle => {
  const bundleButton = dom('button', null, null, [tagBundle.title]);
  bundleButton.dataset.tags = tagBundle.tags;
  return bundleButton;
};

const populatePopups = async function () {
  const { [storageKey]: tagBundles = [] } = await browser.storage.local.get(storageKey);

  popupElement.replaceChildren(popupForm, ...tagBundles.map(createBundleButton));
  postOptionPopupElement.replaceChildren(...tagBundles.map(createBundleButton));
};

const processPostForm = async function ([selectedTagsElement]) {
  if (selectedTagsElement.classList.contains(excludeClass)) {
    return;
  } else {
    selectedTagsElement.classList.add(excludeClass);
  }

  if (originalPostTag && location.pathname.startsWith('/new')) {
    editPostFormTags({
      add: originalPostTag.split(',').map(tag => tag.trim()),
    });
  } else if ((answerTag || autoTagAsker) && location.pathname.startsWith('/edit')) {
    const [blogName, postId] = location.pathname.split('/').slice(2);
    const postOnScreen = document.querySelector(`[tabindex="-1"][data-id="${postId}"]`);

    const {
      response = {},
      state = response.state,
      askingName = response.askingName,
    } = await (postOnScreen ? timelineObject(postOnScreen) : apiFetch(`/v2/blog/${blogName}/posts/${postId}`));

    if (state === 'submission') {
      const tagsToAdd = [];
      if (answerTag) tagsToAdd.push(...answerTag.split(','));
      if (autoTagAsker && askingName) tagsToAdd.push(askingName);
      editPostFormTags({ add: tagsToAdd });
    }
  }
};

export const onStorageChanged = async function (changes) {
  if (Object.keys(changes).some(key => key.startsWith('quick_tags'))) {
    if (Object.keys(changes).includes(storageKey)) populatePopups();

    ({ originalPostTag, answerTag, autoTagAsker } = await getPreferences('quick_tags'));
    if (originalPostTag || answerTag || autoTagAsker) {
      pageModifications.register('#selected-tags', processPostForm);
    } else {
      pageModifications.unregister(processPostForm);
    }
  }
};

const togglePopupDisplay = async function ({ target, currentTarget: controlButton }) {
  if (target === popupElement || popupElement.contains(target)) { return; }

  const buttonContainer = controlButton.parentElement;

  if (buttonContainer.contains(popupElement)) {
    buttonContainer.removeChild(popupElement);
  } else {
    const postElement = controlButton.closest(postSelector);
    const { tags = [] } = postElement ? await timelineObject(postElement) : {};
    currentPostTags = tags;
    appendWithoutOverflow(popupElement, buttonContainer);
    if (popupInput.value) checkLength({ currentTarget: popupInput });
  }
};

const togglePostOptionPopupDisplay = async function ({ target, currentTarget }) {
  if (target === postOptionPopupElement || postOptionPopupElement.contains(target)) { return; }

  if (currentTarget.contains(postOptionPopupElement)) {
    currentTarget.removeChild(postOptionPopupElement);
  } else {
    appendWithoutOverflow(postOptionPopupElement, currentTarget);
  }
};

const addTagsToPost = async function ({ postElement, inputTags = [] }) {
  const postId = postElement.dataset.id;
  const { blog: { uuid }, blogName } = await timelineObject(postElement);

  const { response: postData } = await apiFetch(`/v2/blog/${uuid}/posts/${postId}`);
  const { tags = [] } = postData;

  const tagsToAdd = inputTags.filter(inputTag => tags.includes(inputTag) === false);
  if (tagsToAdd.length === 0) { return; }

  tags.push(...tagsToAdd);

  let displayText = '';

  if (isNpfCompatible(postData)) {
    const { response } = await apiFetch(`/v2/blog/${uuid}/posts/${postId}`, {
      method: 'PUT',
      body: {
        ...createEditRequestBody(postData),
        tags: tags.join(','),
      },
    });
    ({ displayText } = response);
  } else {
    await megaEdit([postId], { mode: 'add', tags: tagsToAdd });
    displayText = `Edited legacy post on ${blogName}`;
  }

  await updatePostOnPage(postElement, ['tags', 'tagsV2']);
  notify(displayText);
};

const processFormSubmit = function ({ currentTarget }) {
  popupElement.disabled = true;

  const postElement = currentTarget.closest(postSelector);
  const inputTags = popupInput.value.split(',').map(inputTag => inputTag.trim());

  addTagsToPost({ postElement, inputTags })
    .then(() => currentTarget.reset())
    .catch(showErrorModal)
    .finally(() => { popupElement.disabled = false; });
};

const processBundleClick = function ({ target }) {
  if (target.tagName !== 'BUTTON') { return; }
  popupElement.disabled = true;

  const postElement = target.closest(postSelector);
  const inputTags = target.dataset.tags.split(',').map(inputTag => inputTag.trim());

  addTagsToPost({ postElement, inputTags })
    .catch(showErrorModal)
    .finally(() => {
      popupElement.disabled = false;
      popupElement.remove();
    });
};

const processPostOptionBundleClick = function ({ target }) {
  if (target.tagName !== 'BUTTON') { return; }
  const bundleTags = target.dataset.tags.split(',').map(bundleTag => bundleTag.trim());

  editPostFormTags({ add: bundleTags });
};

const processPosts = postElements => filterPostElements(postElements).forEach(async postElement => {
  const { state, canEdit } = await timelineObject(postElement);
  if (canEdit && ['ask', 'submission'].includes(state) === false) {
    const clonedControlButton = cloneControlButton(controlButtonTemplate, { click: togglePopupDisplay });
    insertControlButton(postElement, clonedControlButton, buttonClass);
  }
});

popupElement.addEventListener('click', processBundleClick);
popupForm.addEventListener('submit', processFormSubmit);
postOptionPopupElement.addEventListener('click', processPostOptionBundleClick);

const migrateTags = async ({ detail }) => {
  const newTagBundles = JSON.parse(detail);

  if (Array.isArray(newTagBundles)) {
    window.dispatchEvent(new CustomEvent('xkit-quick-tags-migration-success'));

    const { [storageKey]: tagBundles = [] } = await browser.storage.local.get(storageKey);

    const toAdd = newTagBundles
      .map(({ title, tags }) => ({ title: String(title), tags: String(tags) }))
      .filter(
        newTagBundle =>
          !tagBundles.some(
            tagBundle =>
              newTagBundle.title === tagBundle.title && newTagBundle.tags === tagBundle.tags,
          ),
      );

    if (toAdd.length) {
      await new Promise(resolve => {
        showModal({
          title: 'Add tag bundles?',
          message: [
            `Would you like to import the following ${
              toAdd.length > 1 ? `${toAdd.length} tag bundles` : 'tag bundle'
            } from New XKit to XKit Rewritten?`,
            dom('ul', null, null, toAdd.map(({ title }) => dom('li', null, null, [title]))),
          ],
          buttons: [
            modalCancelButton,
            dom('button', { class: 'blue' }, { click: resolve }, ['Confirm']),
          ],
        });
      });

      tagBundles.push(...toAdd);
      await browser.storage.local.set({ [storageKey]: tagBundles });

      showModal({
        title: 'Success',
        message: `Imported ${toAdd.length > 1 ? `${toAdd.length} tag bundles` : 'a tag bundle'}!`,
        buttons: [modalCompleteButton],
      });
    } else {
      showModal({
        title: 'No new bundles!',
        message: 'Your XKit Rewritten configuration has these tag bundles already.',
        buttons: [modalCompleteButton],
      });
    }
  }
};

export const main = async function () {
  controlButtonTemplate = createControlButtonTemplate('quick_tags', buttonClass, 'Quick Tags');

  onNewPosts.addListener(processPosts);
  registerPostOption({ featureName: 'quick_tags', onclick: togglePostOptionPopupDisplay });

  populatePopups();

  ({ originalPostTag, answerTag, autoTagAsker } = await getPreferences('quick_tags'));
  if (originalPostTag || answerTag || autoTagAsker) {
    pageModifications.register('#selected-tags', processPostForm);
  }

  window.addEventListener('xkit-quick-tags-migration', migrateTags);
};

export const clean = async function () {
  onNewPosts.removeListener(processPosts);
  pageModifications.unregister(processPostForm);
  popupElement.remove();

  unregisterPostOption('quick_tags');

  removeElementsByClassName(buttonClass);
  removeClassName(excludeClass);

  window.removeEventListener('xkit-quick-tags-migration', migrateTags);
};

export const stylesheet = true;
