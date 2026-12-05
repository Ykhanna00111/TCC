import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import OrganizationProfileSelector, {
  type OrganizationProfileWorkspace,
} from "../components/organization-profile-selector";
import {
  organizationContributionAccess,
  organizationContributionDestinations,
  hasOrganizationWorkspacePermission,
  organizationWorkspaceActions,
  type OrganizationWorkspacePermissions,
} from "./organization-workspace-navigation";

const noPermissions: OrganizationWorkspacePermissions = {
  canManageProfile: false,
  canManageMembers: false,
  canManageOpportunities: false,
  canManageEvents: false,
  canManageContent: false,
};

function organization(
  permissions: Partial<OrganizationWorkspacePermissions>,
) {
  return {
    id: "org-1",
    permissions: { ...noPermissions, ...permissions },
  };
}

test("event manager sees event navigation only", () => {
  const eventManager = organization({ canManageEvents: true });

  assert.deepEqual(organizationWorkspaceActions(eventManager), [{
    key: "events",
    label: "Manage events",
    href: "/employer/organizations/org-1/profile",
  }]);
  assert.equal(hasOrganizationWorkspacePermission([eventManager], "org-1", "canManageEvents"), true);
  assert.equal(hasOrganizationWorkspacePermission([eventManager], "org-1", "canManageContent"), false);
});

test("content manager sees content navigation only", () => {
  const contentManager = organization({ canManageContent: true });

  assert.deepEqual(organizationWorkspaceActions(contentManager), [{
    key: "content",
    label: "Manage content",
    href: "/employer/organizations/org-1/profile",
  }]);
  assert.equal(hasOrganizationWorkspacePermission([contentManager], "org-1", "canManageContent"), true);
  assert.equal(hasOrganizationWorkspacePermission([contentManager], "org-1", "canManageEvents"), false);
});

test("members with both permissions see both management links", () => {
  const manager = organization({ canManageEvents: true, canManageContent: true });

  assert.deepEqual(organizationWorkspaceActions(manager).map(({ key }) => key), ["events", "content"]);
});

test("recruitment-only employer retains opportunity flow without event/content access", () => {
  const recruiter = organization({ canManageOpportunities: true });

  assert.deepEqual(organizationWorkspaceActions(recruiter), [{
    key: "opportunities",
    label: "Create opportunity",
    href: "/employer/opportunities/new?organizationId=org-1",
  }]);
  assert.equal(hasOrganizationWorkspacePermission([recruiter], "org-1", "canManageEvents"), false);
  assert.equal(hasOrganizationWorkspacePermission([recruiter], "org-1", "canManageContent"), false);
});

test("ordinary member sees no organization management navigation", () => {
  const member = organization({});
  assert.deepEqual(organizationWorkspaceActions(member), []);
  assert.equal(hasOrganizationWorkspacePermission([member], "org-1", "canManageEvents"), false);
  assert.equal(hasOrganizationWorkspacePermission([member], "org-1", "canManageContent"), false);
});

test("owner and administrator permission projections retain their existing workspace links", () => {
  for (const privileged of [
    organization({
      canManageProfile: true,
      canManageMembers: true,
      canManageOpportunities: true,
      canManageEvents: true,
      canManageContent: true,
    }),
  ]) {
    assert.deepEqual(organizationWorkspaceActions(privileged).map(({ key }) => key), [
      "profile", "members", "opportunities", "events", "content",
    ]);
  }
});

test("organization workspace navigation encodes organization IDs in links", () => {
  const actions = organizationWorkspaceActions({
    id: "org / one",
    permissions: { ...noPermissions, canManageEvents: true },
  });

  assert.equal(actions[0].href, "/employer/organizations/org%20%2F%20one/profile");
  assert.equal(hasOrganizationWorkspacePermission([{
    id: "org-1",
    permissions: { ...noPermissions, canManageEvents: true },
  }], "org / one", "canManageEvents"), false);
});

test("shared contribution workspace exposes only sections authorized by each permission", () => {
  assert.deepEqual(organizationContributionAccess(true, false), { events: true, content: false });
  assert.deepEqual(organizationContributionAccess(false, true), { events: false, content: true });
  assert.deepEqual(organizationContributionAccess(true, true), { events: true, content: true });
  assert.deepEqual(organizationContributionAccess(false, false), { events: false, content: false });
});

test("shared contribution sections link to the existing organization-scoped event and content forms", () => {
  const destinations = organizationContributionDestinations("org / one");
  assert.equal(destinations.createEvent, "/create-event?organizationId=org%20%2F%20one");
  assert.equal(destinations.editEvent(12), "/create-event?organizationId=org%20%2F%20one&eventId=12");
  assert.equal(destinations.createContent, "/create-content?organizationId=org%20%2F%20one");
  assert.equal(destinations.editContent(34), "/create-content?organizationId=org%20%2F%20one&contentId=34");
});

test("profile selector renders multiple workspaces from the supported projection without membership roles", () => {
  const organizations: OrganizationProfileWorkspace[] = [
    {
      id: "org-one",
      name: "Alpha Security",
      website: "https://alpha.example.test",
      evidenceStatus: "unverified",
      permissions: {
        canManageProfile: true,
        canManageMembers: true,
        canManageOpportunities: true,
        canManageEvents: true,
        canManageContent: true,
      },
    },
    {
      id: "org-two",
      name: "Beta Security",
      website: null,
      evidenceStatus: "unverified",
      permissions: {
        canManageProfile: false,
        canManageMembers: false,
        canManageOpportunities: false,
        canManageEvents: true,
        canManageContent: false,
      },
    },
  ];
  assert.deepEqual(Object.keys(organizations[0]).sort(), [
    "evidenceStatus", "id", "name", "permissions", "website",
  ]);
  assert.deepEqual(Object.keys(organizations[0].permissions).sort(), [
    "canManageContent",
    "canManageEvents",
    "canManageMembers",
    "canManageOpportunities",
    "canManageProfile",
  ]);

  const markup = renderToStaticMarkup(createElement(OrganizationProfileSelector, {
    organizations,
    organizationId: "org-two",
    onOrganizationChange: () => undefined,
  }));
  assert.match(markup, /<option value="org-one">Alpha Security<\/option>/);
  assert.match(markup, /<option value="org-two" selected="">Beta Security<\/option>/);
  assert.doesNotMatch(markup, /undefined|null|owner|administrator|recruiter|event_manager|content_manager/);
});
