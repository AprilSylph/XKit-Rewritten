/** @type {(object: object) => ['%o', object]}  */ export const o = (object) => ['%o', object];
/** @type {(object: object) => ['%O', object]}  */ export const O = (object) => ['%O', object];
/** @type {(integer: number) => ['%i', number]} */ export const i = (integer) => ['%i', Math.floor(integer)];
/** @type {(string: string) => ['%s', string]}  */ export const s = (string) => ['%s', String(string)];
/** @type {(float: number) => ['%f', number]}   */ export const f = (float) => ['%f', float];

/** @type {(string: string, css: string) => [string, string]} */
export const c = (string, css) => [`%c${string}`, css];

/** @typedef {ReturnType<o> | ReturnType<O> | ReturnType<i> | ReturnType<s> | ReturnType<f> | ReturnType<c>} FormattedString */

const badge = c('XKit', 'padding: 1px 2px; border-radius: 2px; background-color: #7c5cff; color: #ffffff; font-size: 10px;');
const space = c(' ', '');

/**
 * Create a tagged template function that uses `${[string, substitution]}` syntax for console logging.
 * Only one substitution per expression is allowed; use the helper functions above to format messages.
 * Console output from the returned function is always prepended by an "XKit" badge.
 * @see https://developer.mozilla.org/en-US/docs/Web/API/console#using_string_substitutions
 * @param {"debug" | "error" | "info" | "log" | "warn"} logLevel The console log level to output to.
 * @returns {(strings: Readonly<string[]>, ...expressions: (string | FormattedString)[]) => void} The tagged template function.
 * @example
 * warn`apiFetch ${o([resource, init])} is still pending after ${i(stillPendingWarningMs / 1000)} seconds!`
 * // Warnings => XKit apiFetch Array [ "/v2/user/limits", {} ] is still pending after 5 seconds!
 */
const createFormattedConsoleFn = logLevel => (strings, ...expressions) => {
  /** @type {FormattedString[]} */
  const parts = strings
    .flatMap((string, i) => [string, expressions[i]])
    .filter(value => value !== undefined)
    .map(value => Array.isArray(value) ? value : c(value, ''));

  parts.unshift(badge, space);

  console[logLevel](
    parts.map(([string, format]) => String(string)).join(''),
    ...parts.map(([string, format]) => format),
  );
};

/** @see {@link createFormattedConsoleFn} */ export const debug = createFormattedConsoleFn('debug');
/** @see {@link createFormattedConsoleFn} */ export const error = createFormattedConsoleFn('error');
/** @see {@link createFormattedConsoleFn} */ export const info = createFormattedConsoleFn('info');
/** @see {@link createFormattedConsoleFn} */ export const log = createFormattedConsoleFn('log');
/** @see {@link createFormattedConsoleFn} */ export const warn = createFormattedConsoleFn('warn');
