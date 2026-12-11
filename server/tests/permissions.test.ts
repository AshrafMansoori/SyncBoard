import assert from "node:assert/strict";
import test from "node:test";
import type { WorkspaceRole } from "../src/generated/prisma/enums.js";
import {
  canManageWorkspace,
  canWriteWorkspaceContent,
} from "../src/security/permissions.js";

const roles: WorkspaceRole[] = ["OWNER", "ADMIN", "MEMBER", "VIEWER"];

test("only viewers are read-only for workspace content", () => {
  for (const role of roles) {
    assert.equal(canWriteWorkspaceContent(role), role !== "VIEWER");
  }
});

test("only owners and admins can manage workspace membership", () => {
  for (const role of roles) {
    assert.equal(
      canManageWorkspace(role),
      role === "OWNER" || role === "ADMIN",
    );
  }
});
