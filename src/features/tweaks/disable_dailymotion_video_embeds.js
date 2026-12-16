import { removeElementsByClassName } from '../../utils/cleanup.js';
import { keyToCss } from '../../utils/css_map.js';
import { a, img, svg, use } from '../../utils/dom.js';
import { inject } from '../../utils/inject.js';
import { buildStyle } from '../../utils/interface.js';
import { pageModifications } from '../../utils/mutations.js';

const placeholderClass = 'tweaks-disable-dailymotion-placeholder';
const originalSrcAttribute = 'data-tweaks-disable-dailymotion-original-src';

export const styleElement = buildStyle(`
.${placeholderClass} {
  position: absolute;
  inset: 0;
  background-color: var(--content-tint-heavy);
}
.${placeholderClass} > img {
  width: 100%;
  height: 100%;
}
.${placeholderClass} > svg {
  width: 24px;
  height: 24px;
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}
`);

/** @type {(videoIframes: HTMLIFrameElement[]) => void} */
const processVideoIframes = videoIframes =>
  videoIframes.forEach(async videoIframe => {
    const block = await inject('/main_world/unbury_content_block.js', [], videoIframe);
    if (
      videoIframe.hasAttribute(originalSrcAttribute) === false &&
      block?.type === 'video' &&
      block?.provider === 'dailymotion'
    ) {
      videoIframe.setAttribute(originalSrcAttribute, videoIframe.src);
      videoIframe.src = 'about:blank';
      videoIframe.after(
        a({ class: placeholderClass, href: block.url, target: '_blank' }, [
          block?.poster?.[0]?.url ? img({ src: block.poster[0].url }) : '',
          svg({}, [use({ href: '#managed-icon__play-cropped' })]),
        ]),
      );
    }
  });

export const main = async function () {
  pageModifications.register(`iframe${keyToCss('notYoutubeEmbed')}`, processVideoIframes);
};

export const clean = async function () {
  pageModifications.unregister(processVideoIframes);

  removeElementsByClassName(placeholderClass);

  [...document.querySelectorAll(`[${originalSrcAttribute}]`)]
    .forEach(videoIframe => {
      videoIframe.src = videoIframe.getAttribute(originalSrcAttribute);
      videoIframe.removeAttribute(originalSrcAttribute);
    });
};
