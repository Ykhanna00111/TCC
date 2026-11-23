import assert from "node:assert/strict";
import test from "node:test";
import { hasSameOrigin } from "./csrf";
import { canViewResource, hasRole } from "./auth-middleware";
import { decideNewsPublication } from "./news-publishing";
import { generateOTP, hashOTP, normalizeEmail } from "./otp";
import { resolveSessionSecret } from "./session";

function request(
  method: string,
  headers: Record<string, string> = {},
  protocol = "https",
  host = "cyberconnect.example",
) {
  return {
    method,
    protocol,
    get(name: string) {
      if (name.toLowerCase() === "host") {
        return host;
      }
      return headers[name.toLowerCase()];
    },
  } as Parameters<typeof hasSameOrigin>[0];
}

test("same-origin validation rejects cross-origin and source-less mutations", () => {
  assert.equal(hasSameOrigin(request("POST", { origin: "https://cyberconnect.example" })), true);
  assert.equal(
    hasSameOrigin(request("POST", { referer: "https://cyberconnect.example/profile" })),
    true,
  );
  assert.equal(hasSameOrigin(request("POST", { origin: "https://attacker.example" })), false);
  assert.equal(hasSameOrigin(request("POST")), false);
  assert.equal(hasSameOrigin(request("POST", { origin: "null" })), false);
  assert.equal(hasSameOrigin(request("GET")), true);
});

test("OTP digests are stable for normalized addresses and scoped to the registration", () => {
  const testKey = "a".repeat(32);
  const digest = hashOTP(" Person@Example.com ", "123456", testKey);
  assert.equal(digest, hashOTP("person@example.com", "123456", testKey));
  assert.notEqual(digest, hashOTP("other@example.com", "123456", testKey));
  assert.notEqual(digest, hashOTP("person@example.com", "654321", testKey));
  assert.equal(normalizeEmail(" Person@Example.com "), "person@example.com");
});

test("OTP generator returns a six-digit code", () => {
  for (let index = 0; index < 100; index++) {
    assert.match(generateOTP(), /^\d{6}$/);
  }
});

test("production session secrets must be externally configured and sufficiently long", () => {
  assert.throws(() => resolveSessionSecret("production", undefined));
  assert.throws(() => resolveSessionSecret("production", "short"));
  const configured = "0123456789abcdef0123456789abcdef";
  assert.equal(resolveSessionSecret("production", configured), configured);
});

test("authorization roles are evaluated from the current user record", () => {
  assert.equal(hasRole({ role: "admin" }, ["admin"]), true);
  assert.equal(hasRole({ role: "user" }, ["admin"]), false);
  assert.equal(hasRole(undefined, ["admin"]), false);
});

test("resource visibility permits public, owning creator, and admin access only", () => {
  const creator = { id: "creator-1", role: "creator" };
  assert.equal(canViewResource(undefined, "creator-1", true), true);
  assert.equal(canViewResource(creator, "creator-1", false), true);
  assert.equal(canViewResource({ id: "other", role: "creator" }, "creator-1", false), false);
  assert.equal(canViewResource({ id: "admin", role: "admin" }, null, false), true);
});

test("news stays unpublished unless an administrator explicitly publishes it", () => {
  assert.deepEqual(decideNewsPublication("creator", undefined), {
    authorized: true,
    isPublished: false,
  });
  assert.deepEqual(decideNewsPublication("creator", true), {
    authorized: false,
    isPublished: false,
  });
  assert.deepEqual(decideNewsPublication("admin", undefined), {
    authorized: true,
    isPublished: false,
  });
  assert.deepEqual(decideNewsPublication("admin", true), {
    authorized: true,
    isPublished: true,
  });
});

test("unpublished news is hidden from public users but visible to admins", () => {
  assert.equal(canViewResource(undefined, undefined, false), false);
  assert.equal(canViewResource({ id: "admin", role: "admin" }, undefined, false), true);
  assert.equal(canViewResource(undefined, undefined, true), true);
});
