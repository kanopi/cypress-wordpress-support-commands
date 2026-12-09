/**
 * Gets Cypress past Pantheon's bot protection. Import from support/e2e.js:
 *
 *   import './cypress-wordpress-support-commands/pantheon/support'
 */
const { selectToken } = require('./botBypassToken');
const { withBotBypassHeader, redactTokens } = require('./botBypassRequest');

const baseUrl = Cypress.config('baseUrl');

// Cypress 16 removed Cypress.env(); cy.env() replaces it from Cypress 15.10.
// Not logged, because the tokens are secrets.
const readTokens = () => {
  if (typeof cy.env === 'function') {
    return cy.env(['botBypassTokens'], { log: false }).then((env) => env.botBypassTokens);
  }
  return cy.wrap(Cypress.env('botBypassTokens'), { log: false });
};

if (baseUrl) {
  const hostname = new URL(baseUrl).hostname;

  /**
   * cy.request() is sent from Node, so cy.intercept() below never sees it.
   * Add the token to its arguments instead. The tokens are read in a root
   * before() hook, which runs ahead of every spec's own before() hooks, so
   * requests made there carry the token too.
   */
  let requestTokens;
  before(() => {
    readTokens().then((tokens) => {
      requestTokens = tokens;
    });
  });
  Cypress.Commands.overwrite('request', (originalFn, ...args) => {
    const tokens = requestTokens;
    // A failed request's error lists the headers it sent; keep the token
    // out of CI logs and reports.
    return originalFn(...withBotBypassHeader(args, { baseUrl, hostname, tokens })).catch((err) => {
      err.message = redactTokens(err.message, tokens);
      err.stack = redactTokens(err.stack, tokens);
      throw err;
    });
  });

  beforeEach(() => {
    /**
     * Skip the sandbox interstitial ("This website is hosted in a sandbox
     * environment"), which Pantheon serves to browsers but not to curl. Its
     * Continue button sets this same cookie.
     */
    cy.setCookie('Deterrence-Bypass', '1', { domain: hostname });

    /**
     * Send the GCDN bot-bypass token on every request to the site under test:
     * pages, assets and XHRs. The token is chosen per request, so a run that
     * outlasts the current token switches to the next one. Tokens come from
     * botBypassPlugin.js.
     */
    readTokens().then((tokens) => {
      if (!tokens) {
        return;
      }
      // Match the site's host only: the token must not reach third parties.
      cy.intercept({ hostname }, (req) => {
        const token = selectToken(tokens);
        if (token) {
          req.headers[token.header_name] = token.token;
        }
      });
    });
  });
}
