import { expect, it } from "vitest";
import { canAdoptWorkspaceAuthority } from "@/helpers/simulation/workspace-authority";
import { buildAttempt } from "./support/attempt";
import { buildJourney } from "./support/simulation";
const journey = buildJourney({ version: 7 });
const attempt = buildAttempt({ stateVersion: 3, crmVersion: 2 });
it.each([
  { journey: { ...journey, version: 6 }, attempt, allowed: false },
  { journey, attempt: buildAttempt({ stateVersion: 2, crmVersion: 2 }), allowed: false },
  { journey, attempt: buildAttempt({ stateVersion: 3, crmVersion: 1 }), allowed: false },
  { journey, attempt: null, allowed: false },
  { journey: { ...journey, version: 8 }, attempt: null, allowed: true },
  { journey, attempt: buildAttempt({ id: "33333333-3333-4333-8333-333333333333", serverNow: "2026-09-07T19:00:00Z" }), allowed: false },
  { journey, attempt: buildAttempt({ id: "33333333-3333-4333-8333-333333333333", serverNow: "2026-09-07T21:00:00Z" }), allowed: true },
])("adopts authority only when it does not regress confirmed state: $allowed", ({ allowed, ...incoming }) => {
  expect(canAdoptWorkspaceAuthority({ journey, attempt }, incoming)).toBe(allowed);
});
