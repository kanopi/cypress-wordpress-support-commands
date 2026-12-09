// Run with: node --test pantheon/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { toRequestOptions, withBotBypassHeader, redactTokens } = require("./botBypassRequest");

const HEADER = "x-pantheon-bot-bypass";
const tokens = [
  { role: "current", token: "current-token", valid_from: "", expires_at: "", header_name: HEADER },
];
const site = {
  baseUrl: "https://pr-1-example.pantheonsite.io",
  hostname: "pr-1-example.pantheonsite.io",
  tokens,
};

test("normalizes every cy.request() call shape", () => {
  assert.deepEqual(toRequestOptions(["/a"]), { url: "/a" });
  assert.deepEqual(toRequestOptions(["/a", { x: 1 }]), { url: "/a", body: { x: 1 } });
  assert.deepEqual(toRequestOptions(["POST", "/a"]), { method: "POST", url: "/a" });
  assert.deepEqual(toRequestOptions(["post", "/a", "b"]), { method: "post", url: "/a", body: "b" });
  assert.deepEqual(toRequestOptions([{ url: "/a", method: "GET" }]), { url: "/a", method: "GET" });
});

test("treats a lone method-like string as a URL", () => {
  assert.deepEqual(toRequestOptions(["GET"]), { url: "GET" });
});

test("does not mutate a caller's options object", () => {
  const options = { url: "/a", headers: { accept: "text/xml" } };
  const [sent] = withBotBypassHeader([options], site);
  assert.deepEqual(options, { url: "/a", headers: { accept: "text/xml" } });
  assert.deepEqual(sent.headers, { accept: "text/xml", [HEADER]: "current-token" });
});

test("adds the header to relative and same-host absolute URLs", () => {
  assert.equal(withBotBypassHeader(["/sitemap_index.xml"], site)[0].headers[HEADER], "current-token");
  assert.equal(
    withBotBypassHeader(["GET", "https://pr-1-example.pantheonsite.io/x"], site)[0].headers[HEADER],
    "current-token",
  );
});

test("leaves requests to other hosts untouched", () => {
  const args = ["https://example.com/"];
  assert.equal(withBotBypassHeader(args, site), args);
});

test("leaves requests untouched when no token is usable", () => {
  const args = ["/a"];
  assert.equal(withBotBypassHeader(args, { ...site, tokens: undefined }), args);
  assert.equal(withBotBypassHeader(args, { ...site, tokens: [] }), args);
});

test("redacts every token value from error text", () => {
  const rows = [...tokens, { role: "next", token: "next-token", header_name: HEADER }];
  assert.equal(
    redactTokens(`Headers: {"${HEADER}": "current-token"} next-token`, rows),
    `Headers: {"${HEADER}": "REDACTED"} REDACTED`,
  );
  assert.equal(redactTokens("no secrets", rows), "no secrets");
  assert.equal(redactTokens(undefined, rows), undefined);
  assert.equal(redactTokens("text", undefined), "text");
});
