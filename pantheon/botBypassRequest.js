/**
 * Adds the Pantheon GCDN bot-bypass header to cy.request() arguments.
 *
 * cy.intercept() never sees cy.request(): Cypress sends those requests from
 * Node, not the browser. support.js overwrites cy.request() and passes its
 * arguments through here, so they carry the token too.
 */

const { selectToken } = require("./botBypassToken");

// Methods cy.request() accepts as a leading argument, as Cypress checks them.
const METHODS = [
  "ACL", "BIND", "CHECKOUT", "CONNECT", "COPY", "DELETE", "GET", "HEAD",
  "LINK", "LOCK", "M-SEARCH", "MERGE", "MKACTIVITY", "MKCALENDAR", "MKCOL",
  "MOVE", "NOTIFY", "OPTIONS", "PATCH", "POST", "PROPFIND", "PROPPATCH",
  "PURGE", "PUT", "REBIND", "REPORT", "SEARCH", "SOURCE", "SUBSCRIBE",
  "TRACE", "UNBIND", "UNLINK", "UNLOCK", "UNSUBSCRIBE",
];

/**
 * Turns any cy.request() call shape into one options object:
 * (options), (url), (url, body), (method, url), (method, url, body).
 */
function toRequestOptions(args) {
  const [first, second, third] = args;
  if (first !== null && typeof first === "object") {
    return { ...first };
  }
  if (
    args.length >= 2 &&
    typeof first === "string" &&
    METHODS.includes(first.toUpperCase())
  ) {
    const options = { method: first, url: second };
    if (args.length > 2) {
      options.body = third;
    }
    return options;
  }
  const options = { url: first };
  if (args.length > 1) {
    options.body = second;
  }
  return options;
}

function resolveHostname(url, baseUrl) {
  try {
    return new URL(url, baseUrl).hostname;
  } catch (e) {
    return null;
  }
}

/**
 * Returns the cy.request() arguments to send: a single options object with
 * the bot-bypass header added when the request goes to `hostname`, or the
 * original arguments untouched when it doesn't or no token is usable.
 */
function withBotBypassHeader(args, { baseUrl, hostname, tokens, now = Date.now() }) {
  const token = selectToken(tokens, now);
  if (!token) {
    return args;
  }
  const options = toRequestOptions(args);
  // Only the site under test: the token must not reach third parties.
  if (!options.url || resolveHostname(options.url, baseUrl) !== hostname) {
    return args;
  }
  options.headers = { ...options.headers, [token.header_name]: token.token };
  return [options];
}

/**
 * Replaces every token value in `text` with REDACTED. A failed cy.request()
 * prints the headers it sent, and that error ends up in CI logs and reports.
 */
function redactTokens(text, tokens) {
  if (typeof text !== "string" || !Array.isArray(tokens)) {
    return text;
  }
  return tokens.reduce(
    (out, row) => (row && row.token ? out.split(row.token).join("REDACTED") : out),
    text,
  );
}

// Keep this module free of Node built-ins: support.js bundles it for
// the browser.
module.exports = { toRequestOptions, withBotBypassHeader, redactTokens };
