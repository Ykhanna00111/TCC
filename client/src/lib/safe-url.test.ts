import assert from "node:assert/strict";
import test from "node:test";
import { getSafeExternalUrl } from "./safe-url";

test("safe external URL projection allows credential-free HTTPS only", () => {
  assert.equal(getSafeExternalUrl("https://example.org/path"), "https://example.org/path");
  assert.equal(getSafeExternalUrl("javascript:0"), undefined);
  assert.equal(getSafeExternalUrl("data:text/html,unsafe"), undefined);
  assert.equal(getSafeExternalUrl("http://example.org/path"), undefined);
  assert.equal(getSafeExternalUrl("https://user:password@example.org/path"), undefined);
  assert.equal(getSafeExternalUrl("/relative/path"), undefined);
  assert.equal(getSafeExternalUrl(null), undefined);
});
