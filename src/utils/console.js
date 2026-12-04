/** @type {(object) => ['%o', object]}            */ export const o = (object) => ['%o', object];
/** @type {(object) => ['%O', object]}            */ export const O = (object) => ['%O', object];
/** @type {(number) => ['%i', number]}            */ export const i = (integer) => ['%i', Math.floor(integer)];
/** @type {(string) => ['%s', string]}            */ export const s = (string) => ['%s', string];
/** @type {(number) => ['%f', number]}            */ export const f = (float) => ['%f', float];
/** @type {(string, string) => [string, string]}  */ export const c = (string, css) => [`%c${string}`, css];

const badge = c('XKit', 'padding: 1px 2px; border-radius: 2px; background-color: #7c5cff; color: #ffffff; font-size: 10px;');
const space = c(' ', '');

/**
 * @typedef {ReturnType<o> | ReturnType<O> | ReturnType<i> | ReturnType<s> | ReturnType<f> | ReturnType<c>} FormattedString
 * @param {"debug" | "error" | "info" | "log" | "warn"} logLevel The console log level to output to.
 * @returns {(strings: Readonly<string[]>, ...expressions: (string | FormattedString)[]) => void} Tagged template function supporting `[string, formatting]` values.
 */
const createFormattedConsoleFn = logLevel => (strings, ...expressions) => {
  /** @type {FormattedString[]} */
  const parts = strings
    .flatMap((string, i) => [string, expressions[i]])
    .filter(Boolean)
    .map(value => Array.isArray(value) ? value : c(value, ''));

  parts.unshift(badge, space);

  console[logLevel](
    parts.map(([string, format]) => String(string)).join(''),
    ...parts.map(([string, format]) => format),
  );
};

export const debug = createFormattedConsoleFn('debug');
export const error = createFormattedConsoleFn('error');
export const info = createFormattedConsoleFn('info');
export const log = createFormattedConsoleFn('log');
export const warn = createFormattedConsoleFn('warn');
