'use strict';

/**
 * @typedef FeatureModule
 * @property {() => Promise<void>}  main The function for running the feature when it is enabled.
 * @property {() => Promise<void>}  clean The function for cleaning up the feature when it is disabled.
 * @property {() => Promise<void>}  [onStorageChanged] Preference handling for the feature. If not provided, the feature is restarted when its preferences change.
 * @property {boolean}              [stylesheet] Whether or not the feature has a static stylesheet at `index.css`. Optional.
 * @property {HTMLStyleElement}     [styleElement] A style element constructed by the `buildStyle()` utility. Optional.
 */

{
  if (globalThis.xkitMainExecuted) throw new Error('XKit Rewritten main script was executed more than once.');
  globalThis.xkitMainExecuted = true;

  const MAX_BOOT_ATTEMPTS = 3600; // 60 seconds on 60Hz displays; 10 seconds on 360Hz displays

  const enabledFeaturesKey = 'enabledScripts';

  const redpop = [...document.scripts].some(({ src }) => src.includes('/pop/'));
  const isReactLoaded = () => document.querySelector('[data-rh]') === null;

  const restartListeners = {};

  const timestamp = Date.now(); // Prevent referencing outdated resources after Firefox extension update/restart

  /**
   * @param {string[]} names Internal feature names to resolve modules for.
   * @returns {Promise<[string, FeatureModule][]>} Entries of feature modules, keyed by name.
   */
  const getFeatures = names => Promise.all(
    names.map(async (name) => [name, await import(browser.runtime.getURL(`/features/${name}/index.js`))]),
  );

  const runFeatures = async function (names) {
    (await getFeatures(names)).forEach(([name, module]) => {
      const {
        main,
        clean,
        stylesheet,
        styleElement,
        onStorageChanged,
      } = module;

      if (main) {
        main().catch(console.error);
      }

      if (stylesheet) {
        const link = Object.assign(document.createElement('link'), {
          rel: 'stylesheet',
          href: browser.runtime.getURL(`/features/${name}/index.css?t=${timestamp}`),
          className: 'xkit',
        });
        document.documentElement.appendChild(link);
      }

      if (styleElement) {
        styleElement.dataset.xkitFeature = name;
        document.documentElement.append(styleElement);
      }

      restartListeners[name] = async (changes) => {
        const { [enabledFeaturesKey]: enabledFeatures } = changes;
        if (enabledFeatures && !enabledFeatures.newValue.includes(name)) return;

        if (onStorageChanged instanceof Function) {
          onStorageChanged(changes);
        } else if (Object.keys(changes).some(key => key.startsWith(`${name}.preferences`) && changes[key].oldValue !== undefined)) {
          await clean?.();
          await main?.();
        }
      };

      browser.storage.local.onChanged.addListener(restartListeners[name]);
    });
  };

  const destroyFeatures = async function (names) {
    (await getFeatures(names)).forEach(([name, module]) => {
      const {
        clean,
        stylesheet,
        styleElement,
      } = module;

      if (clean) {
        clean().catch(console.error);
      }

      if (stylesheet) {
        document.querySelector(`link[href^="${browser.runtime.getURL(`/features/${name}/index.css`)}"]`)?.remove();
      }

      if (styleElement) {
        styleElement.remove();
      }

      browser.storage.local.onChanged.removeListener(restartListeners[name]);
      delete restartListeners[name];
    });
  };

  const onStorageChanged = async function (changes) {
    const { [enabledFeaturesKey]: enabledFeatures } = changes;

    if (enabledFeatures) {
      const { oldValue = [], newValue = [] } = enabledFeatures;

      const newlyDisabled = oldValue.filter(x => newValue.includes(x) === false);
      const newlyEnabled = newValue.filter(x => oldValue.includes(x) === false);

      destroyFeatures(newlyDisabled);
      runFeatures(newlyEnabled);
    }
  };

  const getInstalledFeatures = async function () {
    const url = browser.runtime.getURL('/features/index.json');
    const file = await fetch(url);
    const installedFeatures = await file.json();

    return installedFeatures;
  };

  const initMainWorld = () => new Promise(resolve => {
    document.documentElement.addEventListener('xkit-injection-ready', resolve, { once: true });

    const { nonce } = [...document.scripts].find(script => script.getAttributeNames().includes('nonce'));
    const script = Object.assign(document.createElement('script'), {
      type: 'module',
      nonce,
      src: browser.runtime.getURL(`/main_world/index.js?t=${timestamp}`),
    });
    document.documentElement.append(script);
  });

  /**
   * Shows an informative modal if the extension context is invalidated (e.g. after extension is autoupdated or manually disabled in Chromium). Should do nothing in Firefox, which stops running all extension context javascript immediately.
   */
  const warnOnExtensionContextInvalidated = async () => {
    const { showContextInvalidatedModal } = await import(browser.runtime.getURL('/utils/modals.js'));

    const isExtensionContextValid = () => { try { browser.runtime.getURL(''); return true; } catch { return false; } };

    let failures = 0;
    const intervalID = setInterval(() => {
      failures = isExtensionContextValid() ? 0 : failures + 1;
      if (failures >= 5 && !document.getElementById('xkit-modal')) {
        showContextInvalidatedModal();
        clearInterval(intervalID);
      }
    }, 1000);
  };

  const init = async function () {
    [...document.querySelectorAll('style.xkit, link.xkit')].forEach(element => element.remove());

    browser.storage.local.onChanged.addListener(onStorageChanged);

    const [
      installedFeatures,
      { [enabledFeaturesKey]: enabledFeatures = [] },
    ] = await Promise.all([
      getInstalledFeatures(),
      browser.storage.local.get(enabledFeaturesKey),
      initMainWorld(),
    ]);

    /**
     * Fixes WebKit (Chromium, Safari) simultaneous import failure of files with unresolved top level await.
     * @see https://bugs.webkit.org/show_bug.cgi?id=242740
     */
    await Promise.all(['css_map', 'language_data', 'user'].map(name => import(browser.runtime.getURL(`/utils/${name}.js`))));

    runFeatures(installedFeatures.filter(name => enabledFeatures.includes(name)));

    warnOnExtensionContextInvalidated();
  };

  const waitForReactLoaded = async function () {
    for (let attempts = 0; attempts < MAX_BOOT_ATTEMPTS; attempts++) {
      if (isReactLoaded()) return;

      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    }

    throw new Error('XKit Rewritten boot failed; React did not load after 10+ seconds.');
  };

  /**
   * Shows a warning if the user is logged in, but XKit initialization throws, is slow, or never resolves.
   * @param {Promise<void>} initPromise Returned promise from the XKit init function.
   */
  const warnOnInitFailure = function (initPromise) {
    const failureMessage = 'XKit Rewritten failed to load. Try refreshing this browser tab.';
    const slowInitWarningMs = 10000;

    const initialState = document.getElementById('___INITIAL_STATE___')?.textContent;
    const maybeLoggedOut = !initialState || !JSON.parse(initialState).isLoggedIn?.isLoggedIn;
    if (maybeLoggedOut) return;

    const throwIfInitRejectedOrSlow = Promise.race([
      initPromise,
      new Promise((resolve, reject) => setTimeout(reject, slowInitWarningMs)),
    ]);

    throwIfInitRejectedOrSlow.catch((exception) => {
      console.error(exception);

      const styleElement = Object.assign(document.createElement('style'), {
        className: 'xkit',
        textContent: `
          #root::after {
            content: "${failureMessage}";

            position: fixed;
            bottom: 0;
            width: 100vw;
            padding: 1ch;

            z-index: 100;

            pointer-events: none;

            text-align: center;
            background-color: rgb(var(--navy), 0.9);
            text-shadow:
              0 0 1px rgb(var(--navy)),
              0 0 2px rgb(var(--navy)),
              0 0 4px rgb(var(--navy));
            color: rgb(var(--white-on-dark));
            border-top: 1px solid rgb(var(--white-on-dark), 0.15);
          }
        `,
      });
      document.documentElement.append(styleElement);

      // In case initialization was just very slow, hide the warning on eventual success.
      initPromise.then(() => styleElement.remove());
    });
  };

  if (redpop) {
    warnOnInitFailure(waitForReactLoaded().then(init));
  }
}
