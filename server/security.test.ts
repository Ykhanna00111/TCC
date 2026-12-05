import assert from "node:assert/strict";
import test from "node:test";
import { hasSameOrigin } from "./csrf";
import { canViewResource, hasRole, requireRole } from "./auth-middleware";
import { decideNewsPublication } from "./news-publishing";
import { generateOTP, hashOTP, normalizeEmail } from "./otp";
import { resolveSessionSecret } from "./session";
import { canAccessRoute, getRouteAccess } from "../client/src/lib/route-access";
import { getRoleHomePath } from "../shared/auth-routing";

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

test("route access keeps public destinations open and restricts workspaces by role", () => {
  assert.equal(getRouteAccess("/"), "public");
  assert.equal(getRouteAccess("/jobs/24"), "public");
  assert.equal(getRouteAccess("/professionals"), "public");
  assert.equal(getRouteAccess("/professionals/owner-1"), "public");
  assert.equal(getRouteAccess("/jobs/24/apply"), "authenticated");
  assert.equal(getRouteAccess("/my-applications"), "authenticated");
  assert.equal(getRouteAccess("/employer/dashboard"), "authenticated");
  assert.equal(getRouteAccess("/employer/opportunities/24/applications"), "authenticated");
  assert.equal(getRouteAccess("/create-event"), "authenticated");
  assert.equal(getRouteAccess("/create-content"), "authenticated");
  assert.equal(canAccessRoute(getRouteAccess("/jobs"), undefined), true);
  assert.equal(canAccessRoute(getRouteAccess("/jobs/24/apply"), undefined), false);
  assert.equal(canAccessRoute(getRouteAccess("/jobs/24/apply"), "user"), true);
  assert.equal(canAccessRoute(getRouteAccess("/profile"), undefined), false);
  assert.equal(canAccessRoute(getRouteAccess("/professional-profile"), undefined), false);
  assert.equal(canAccessRoute(getRouteAccess("/professional-profile"), "creator"), true);
  assert.equal(canAccessRoute(getRouteAccess("/user-dashboard"), "creator"), false);
  assert.equal(canAccessRoute(getRouteAccess("/user-dashboard"), "user"), true);
  assert.equal(canAccessRoute(getRouteAccess("/creator-dashboard"), "user"), false);
  assert.equal(canAccessRoute(getRouteAccess("/creator-dashboard"), "creator"), true);
  assert.equal(canAccessRoute(getRouteAccess("/content-status"), "admin"), false);
  assert.equal(canAccessRoute(getRouteAccess("/admin"), "creator"), false);
  assert.equal(canAccessRoute(getRouteAccess("/admin"), "admin"), true);
  assert.equal(getRouteAccess("/not-a-route"), "not-found");
});

test("role home paths always resolve to existing role workspaces", () => {
  assert.equal(getRoleHomePath("admin"), "/admin");
  assert.equal(getRoleHomePath("creator"), "/creator-dashboard");
  assert.equal(getRoleHomePath("user"), "/user-dashboard");
  assert.equal(getRoleHomePath(undefined), "/user-dashboard");
});

test("server role middleware rejects unauthenticated and unauthorized requests", () => {
  const createResponse = () => {
    let statusCode = 200;
    let body: unknown;
    const response = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(value: unknown) {
        body = value;
        return this;
      },
      getStatus: () => statusCode,
      getBody: () => body,
    };
    return response;
  };

  for (const [authUser, expectedStatus] of [
    [undefined, 401],
    [{ role: "user" }, 403],
  ] as const) {
    const response = createResponse();
    let nextCalled = false;
    requireRole(["admin"], "Admin access required")(
      { authUser } as Parameters<ReturnType<typeof requireRole>>[0],
      response as unknown as Parameters<ReturnType<typeof requireRole>>[1],
      () => { nextCalled = true; },
    );
    assert.equal(response.getStatus(), expectedStatus);
    assert.equal(nextCalled, false);
  }

  let adminNextCalled = false;
  requireRole(["admin"], "Admin access required")(
    { authUser: { role: "admin" } } as Parameters<ReturnType<typeof requireRole>>[0],
    createResponse() as unknown as Parameters<ReturnType<typeof requireRole>>[1],
    () => { adminNextCalled = true; },
  );
  assert.equal(adminNextCalled, true);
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
