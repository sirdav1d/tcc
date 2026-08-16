# Landing Page Product Evidence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the public landing page around product evidence, anchored navigation, six progressive training visuals, a live conversation demo, and a securely persisted waitlist form while preserving the Living Brand System.

**Architecture:** Keep the landing composition, header, static product previews, SVGs, level panels, and footer as Server Components. Isolate browser behavior in three client leaves: the mobile Sheet menu, the conversation demo, and the waitlist form; persist waitlist email through a validated Server Action and a server-only Supabase store with an insert-only table grant.

**Tech Stack:** Next.js 16.2.12 App Router, React 19.2.8, TypeScript 6.0.3, Tailwind CSS 4.3.3, Radix via `radix-ui` 1.6.7, Zod 4.4.3, Supabase JS 2.111.0, Vitest 4.1.10, Playwright 1.62.1.

## Global Constraints

- Run `source /home/david/.nvm/nvm.sh && nvm use` before every Node/npm validation; expected runtime is Node `24.18.1` and npm `11.16.0`.
- Preserve exact dependency versions and `package-lock.json`; install no animation, testing, or UI dependency.
- Follow `AGENTS.md`: Server Components by default, client boundaries only around hooks/events/browser APIs, and production code never imports from `tests/`.
- Keep tests only in `tests/unit/` and `tests/e2e/`; do not assert literal marketing copy, Tailwind classes, palette values, viewport heights, or visual snapshots.
- Reuse the existing OKLCH palette, Geist, radii, shadow, focus, and `200/250/300ms` motion tokens from `src/app/globals.css`; add no dark theme, new color system, local hex palette, or colored gradient.
- Render no raster photo in the landing and remove every landing import/reference to the four `public/brand` images; do not remove `commercial-preparation.webp` because `/auth` still uses it.
- Render no promotional eyebrow and never restore the rejected four-item rail beneath the hero.
- Keep the header fixed and centered with functional anchors to `/#como-funciona`, `/#simulacao`, and `/#trilha`.
- Keep the second section on canonical navy with exactly four process cards and one large original SVG below them.
- Keep the live conversation on the default background, with chat, patience, and feedback only; CRM appears only in levels 4 and 5.
- Give every level a distinct product asset and declare `min-height: 80vh` with `80svh` as progressive enhancement.
- Keep `/auth` available from header and hero; the final waitlist is complementary and does not change authentication or free access.
- Do not run Fallow unless the user explicitly requests it. Do not run the authenticated E2E suite for this public-only change.
- The Supabase CLI is not installed globally. Discover the pinned ephemeral CLI with `npx --yes supabase@2.114.0 migration --help` and `npx --yes supabase@2.114.0 migration new --help`; never hand-author a migration timestamp.

---

## File Map

### Public composition and navigation

- Modify `src/app/(public)/layout.tsx`: reserve the fixed header height for every public route.
- Modify `src/components/layout/public-header.tsx`: server-render the fixed desktop navigation and client mobile-menu leaf.
- Create `src/components/layout/public-mobile-nav.tsx`: own mobile Sheet open/close behavior.
- Create `src/components/ui/sheet.tsx`: canonical Radix Dialog-based Sheet primitive.
- Modify `src/components/landing/landing-page.tsx`: become composition-only.
- Create `src/constants/landing.ts`: serializable landing copy, navigation, metrics, process, level presentation, and conversation data.
- Create `src/types/landing.ts`: shared landing contracts without runtime values.

### Landing sections

- Create `src/components/landing/hero-section.tsx`: hero copy, account CTA, process anchor, and leadership preview.
- Create `src/components/landing/leadership-preview.tsx`: static HTML/SVG dashboard preview.
- Create `src/components/landing/process-section.tsx`: four process cards on navy.
- Create `src/components/landing/training-flow-graphic.tsx`: large decorative abstract SVG.
- Create `src/components/landing/simulation-section.tsx`: server context around the live client demo.
- Create `src/components/landing/live-conversation-demo.tsx`: deterministic, observable, pausable animation.
- Create `src/components/landing/level-panel.tsx`: semantic 80vh/80svh content/visual pairing.
- Create `src/components/landing/level-journey.tsx`: compose the six level panels from domain data.
- Create six files under `src/components/landing/level-visuals/`: one no-prop Server Component per distinct level asset.
- Create `src/components/landing/waitlist-section.tsx`: final CTA surface.
- Create `src/components/landing/waitlist-form.tsx`: accessible `useActionState` client form.
- Create `src/components/landing/landing-footer.tsx`: brand, valid anchors, product links, and project identification.
- Modify `src/app/globals.css`: add only the shared level-height utility and its mobile viewport enhancement.

### Waitlist data path

- Create `src/types/waitlist.ts`: serializable action state.
- Create `src/lib/validation/waitlist.ts`: normalize and validate email plus honeypot input.
- Create `src/lib/supabase/waitlist-store.ts`: server-only insert and duplicate handling.
- Create `src/actions/waitlist.ts`: public Server Action orchestration with safe states.
- Create the single CLI-generated `supabase/migrations/*_create_waitlist_signups.sql`: table, constraints, RLS, revokes, and insert-only service grant.

### Tests and documentation

- Create `tests/unit/waitlist-validation.test.ts`.
- Create `tests/unit/waitlist-store.test.ts`.
- Create `tests/unit/waitlist-action.test.ts`.
- Create `tests/unit/waitlist-form.test.tsx`.
- Create `tests/unit/supabase-waitlist-migration.test.ts`.
- Create `tests/unit/landing-content.test.ts`.
- Create `tests/unit/live-conversation-demo.test.tsx`.
- Modify `tests/unit/supabase-policy-hardening.test.ts` and `tests/unit/supabase-atomic-functions.test.ts` so they locate the hardening migration by name.
- Modify `tests/unit/design-system-components.test.tsx` to include the functional Sheet primitive.
- Remove `tests/unit/brand-assets.test.ts` without replacing it with an image/style assertion.
- Rewrite `tests/e2e/landing.spec.ts` around behavior, accessibility, and routing.
- Modify `docs/design-system-sync.md` and `docs/briefing.md` to record the approved imagery exception, Sheet integration, and waitlist model.

---

### Task 1: Create the secure waitlist table and repair migration tests

**Files:**
- Create: CLI-generated `supabase/migrations/*_create_waitlist_signups.sql`
- Create: `tests/unit/supabase-waitlist-migration.test.ts`
- Modify: `tests/unit/supabase-policy-hardening.test.ts`
- Modify: `tests/unit/supabase-atomic-functions.test.ts`

**Interfaces:**
- Consumes: existing `pgcrypto`, `service_role`, and migration conventions.
- Produces: `public.waitlist_signups(id uuid, email text, created_at timestamptz)` reachable only for service-role inserts.

- [ ] **Step 1: Write the failing migration-security test**

Create `tests/unit/supabase-waitlist-migration.test.ts` with a suffix lookup so the CLI owns the timestamp:

```ts
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const directory = join(process.cwd(), "supabase/migrations");
const migrationFiles = readdirSync(directory).filter((file) =>
  file.endsWith("_create_waitlist_signups.sql"),
);
const [migrationFile] = migrationFiles;
const migration = migrationFile
  ? readFileSync(join(directory, migrationFile), "utf8")
  : "";

const normalizeSql = (statement: string) =>
  statement.replace(/\s+/g, " ").trim().toLowerCase();

describe("waitlist migration security", () => {
  it("creates a normalized unique email table with forced RLS", () => {
    expect(migrationFiles).toHaveLength(1);
    expect(migration).toMatch(/create table public\.waitlist_signups/i);
    expect(migration).toMatch(/email text not null/i);
    expect(migration).toMatch(/unique \(email\)/i);
    expect(migration).toMatch(/email = lower\(btrim\(email\)\)/i);
    expect(migration).toMatch(/char_length\(email\) between 3 and 254/i);
    expect(migration).toMatch(/enable row level security/i);
    expect(migration).toMatch(/force row level security/i);
  });

  it("exposes only insert to service_role and creates no public policy", () => {
    expect(migration).toMatch(
      /revoke all privileges on table public\.waitlist_signups[\s\S]*?from public, anon, authenticated, service_role/i,
    );
    const tableGrants = (migration.match(/grant\s+[^;]+;/gi) ?? [])
      .map(normalizeSql)
      .filter((statement) =>
        statement.includes("on table public.waitlist_signups"),
      );
    expect(tableGrants).toEqual([
      "grant insert on table public.waitlist_signups to service_role;",
    ]);
    expect(migration).not.toMatch(/create policy/i);
  });
});
```

- [ ] **Step 2: Make existing tests independent of migration order**

In both existing migration tests, replace `.at(-1)` with an explicit suffix lookup. In `supabase-policy-hardening.test.ts`, also remove the fixed count and append `waitlist_signups` to `applicationTables`:

```ts
const hardeningMigration =
  migrations.find(({ file }) => file.endsWith("_harden_domain_mutations.sql"))?.sql ?? "";

const applicationTables = [
  "ai_usage",
  "simulation_sessions",
  "tam_responses",
  "telemetry_xapi",
  "tenant_config",
  "tenant_config_audit",
  "tenants",
  "user_journey",
  "users",
  "waitlist_signups",
];

expect(migrationFiles).toEqual(
  expect.arrayContaining([
    expect.stringMatching(/_consolidated_baseline\.sql$/),
    expect.stringMatching(/_remove_legacy_billing_and_align_ai_usage\.sql$/),
    expect.stringMatching(/_harden_domain_mutations\.sql$/),
  ]),
);
```

Rename every `finalMigration` use in that file to `hardeningMigration`. In `supabase-atomic-functions.test.ts`, use:

```ts
const hardeningMigrationFile = readdirSync(migrationsDirectory)
  .find((file) => file.endsWith("_harden_domain_mutations.sql"));
const hardeningMigration = hardeningMigrationFile
  ? readFileSync(join(migrationsDirectory, hardeningMigrationFile), "utf8")
  : "";
```

Then make `functionBody()` search `hardeningMigration`.

- [ ] **Step 3: Run the focused tests and verify the new test fails**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/supabase-waitlist-migration.test.ts tests/unit/supabase-policy-hardening.test.ts tests/unit/supabase-atomic-functions.test.ts
```

Expected: `supabase-atomic-functions.test.ts` passes. The new migration test and
the RLS coverage case in `supabase-policy-hardening.test.ts` fail because
`waitlist_signups` has deliberately entered the application-table contract but
its migration does not exist yet.

- [ ] **Step 4: Discover the pinned CLI syntax and generate the migration path**

Run this resume-safe preflight. It reuses one existing generated file, creates
the file only when none exists, and stops for manual inspection when duplicates
exist:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npx --yes supabase@2.114.0 migration --help
npx --yes supabase@2.114.0 migration new --help
mapfile -t waitlist_migration_paths < <(
  find supabase/migrations -maxdepth 1 -type f -name '*_create_waitlist_signups.sql' -print | sort
)
if (( ${#waitlist_migration_paths[@]} == 0 )); then
  npx --yes supabase@2.114.0 migration new create_waitlist_signups
  mapfile -t waitlist_migration_paths < <(
    find supabase/migrations -maxdepth 1 -type f -name '*_create_waitlist_signups.sql' -print | sort
  )
fi
if (( ${#waitlist_migration_paths[@]} != 1 )); then
  printf 'Expected exactly one waitlist migration, found %s\n' "${#waitlist_migration_paths[@]}" >&2
  exit 1
fi
printf '%s\n' "${waitlist_migration_paths[0]}"
```

Expected: exactly one selected migration path, newly generated only on the
first run. Do not rename it.

- [ ] **Step 5: Fill the generated migration with the minimal grant model**

Use this complete SQL body:

```sql
begin;

set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table public.waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  created_at timestamptz not null default now(),
  constraint waitlist_signups_email_length_check
    check (char_length(email) between 3 and 254),
  constraint waitlist_signups_email_normalized_check
    check (email = lower(btrim(email))),
  constraint waitlist_signups_email_key unique (email)
);

alter table public.waitlist_signups enable row level security;
alter table public.waitlist_signups force row level security;

revoke all privileges on table public.waitlist_signups
  from public, anon, authenticated, service_role;
grant usage on schema public to service_role;
grant insert on table public.waitlist_signups to service_role;

commit;
```

- [ ] **Step 6: Run the migration tests and verify green**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/supabase-waitlist-migration.test.ts tests/unit/supabase-policy-hardening.test.ts tests/unit/supabase-atomic-functions.test.ts
npm run typecheck
npm run lint
```

Expected: PASS. No test assumes the new migration is the hardening migration.

- [ ] **Step 7: Commit the schema contract**

```bash
mapfile -t waitlist_migration_paths < <(
  find supabase/migrations -maxdepth 1 -type f -name '*_create_waitlist_signups.sql' -print | sort
)
if (( ${#waitlist_migration_paths[@]} != 1 )); then
  printf 'Expected exactly one waitlist migration, found %s\n' "${#waitlist_migration_paths[@]}" >&2
  exit 1
fi
git add "${waitlist_migration_paths[0]}" tests/unit/supabase-waitlist-migration.test.ts tests/unit/supabase-policy-hardening.test.ts tests/unit/supabase-atomic-functions.test.ts
git commit -m "feat: add secure waitlist storage"
```

### Task 2: Add waitlist validation and server-only persistence

**Files:**
- Create: `src/lib/validation/waitlist.ts`
- Create: `src/lib/supabase/waitlist-store.ts`
- Create: `tests/unit/waitlist-validation.test.ts`
- Create: `tests/unit/waitlist-store.test.ts`

**Interfaces:**
- Consumes: `createAdminSupabaseClient()` from `src/lib/supabase/admin-client.ts`.
- Produces: `waitlistPayloadSchema`, `WaitlistPayload`, `persistWaitlistSignup(email): Promise<{ mode: "persisted" | "duplicate" }>`.

- [ ] **Step 1: Write failing validation tests**

```ts
import { describe, expect, it } from "vitest";
import { waitlistPayloadSchema } from "@/lib/validation/waitlist";

describe("waitlist payload validation", () => {
  it("normalizes a valid email", () => {
    expect(
      waitlistPayloadSchema.parse({
        email: "  PERSON@EXAMPLE.COM  ",
        companyWebsite: "",
      }),
    ).toEqual({ email: "person@example.com", companyWebsite: "" });
  });

  it.each([
    { email: "not-an-email", companyWebsite: "" },
    { email: new File([], "email.txt"), companyWebsite: "" },
    { email: `${"a".repeat(243)}@example.com`, companyWebsite: "" },
  ])("rejects invalid input", (payload) => {
    expect(waitlistPayloadSchema.safeParse(payload).success).toBe(false);
  });
});
```

- [ ] **Step 2: Run the validation test and verify red**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/waitlist-validation.test.ts
```

Expected: FAIL because the validation module does not exist.

- [ ] **Step 3: Implement the exact validation contract**

```ts
import { z } from "zod";

export const waitlistPayloadSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254)
    .transform((value) => value.toLowerCase())
    .pipe(z.email().max(254)),
  companyWebsite: z.literal("").optional().default(""),
});

export type WaitlistPayload = z.infer<typeof waitlistPayloadSchema>;
```

- [ ] **Step 4: Write failing store tests**

Mock only the admin-client boundary and cover all result branches:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createAdminSupabaseClient: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@/lib/supabase/admin-client", () => ({
  createAdminSupabaseClient: mocks.createAdminSupabaseClient,
}));

describe("waitlist store", () => {
  afterEach(() => vi.clearAllMocks());

  it("inserts without selecting a row", async () => {
    mocks.insert.mockResolvedValue({ error: null });
    mocks.from.mockReturnValue({ insert: mocks.insert });
    mocks.createAdminSupabaseClient.mockReturnValue({ from: mocks.from });
    const { persistWaitlistSignup } = await import("@/lib/supabase/waitlist-store");

    await expect(persistWaitlistSignup("person@example.com")).resolves.toEqual({
      mode: "persisted",
    });
    expect(mocks.from).toHaveBeenCalledWith("waitlist_signups");
    expect(mocks.insert).toHaveBeenCalledWith({ email: "person@example.com" });
  });

  it("treats a unique conflict as an idempotent duplicate", async () => {
    mocks.insert.mockResolvedValue({ error: { code: "23505", message: "duplicate" } });
    mocks.from.mockReturnValue({ insert: mocks.insert });
    mocks.createAdminSupabaseClient.mockReturnValue({ from: mocks.from });
    const { persistWaitlistSignup } = await import("@/lib/supabase/waitlist-store");

    await expect(persistWaitlistSignup("person@example.com")).resolves.toEqual({
      mode: "duplicate",
    });
  });

  it("throws a sanitized server error for other failures", async () => {
    mocks.insert.mockResolvedValue({ error: { code: "42501", message: "provider detail" } });
    mocks.from.mockReturnValue({ insert: mocks.insert });
    mocks.createAdminSupabaseClient.mockReturnValue({ from: mocks.from });
    const { persistWaitlistSignup } = await import("@/lib/supabase/waitlist-store");

    await expect(persistWaitlistSignup("person@example.com")).rejects.toThrow(
      "Waitlist signup was not persisted.",
    );
  });
});
```

- [ ] **Step 5: Run the store test and verify red**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/waitlist-store.test.ts
```

Expected: FAIL because the store module does not exist.

- [ ] **Step 6: Implement the server-only store**

```ts
import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export type WaitlistPersistenceResult = {
  mode: "persisted" | "duplicate";
};

export async function persistWaitlistSignup(
  email: string,
): Promise<WaitlistPersistenceResult> {
  const { error } = await createAdminSupabaseClient()
    .from("waitlist_signups")
    .insert({ email });

  if (!error) return { mode: "persisted" };
  if (error.code === "23505") return { mode: "duplicate" };

  throw new Error("Waitlist signup was not persisted.", { cause: error });
}
```

- [ ] **Step 7: Run both tests and verify green**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/waitlist-validation.test.ts tests/unit/waitlist-store.test.ts
npm run typecheck
npm run lint
```

Expected: PASS.

- [ ] **Step 8: Commit validation and persistence**

```bash
git add src/lib/validation/waitlist.ts src/lib/supabase/waitlist-store.ts tests/unit/waitlist-validation.test.ts tests/unit/waitlist-store.test.ts
git commit -m "feat: persist normalized waitlist emails"
```

### Task 3: Add the safe Server Action and accessible waitlist form

**Files:**
- Create: `src/types/waitlist.ts`
- Create: `src/actions/waitlist.ts`
- Create: `src/components/landing/waitlist-form.tsx`
- Create: `tests/unit/waitlist-action.test.ts`
- Create: `tests/unit/waitlist-form.test.tsx`

**Interfaces:**
- Consumes: `waitlistPayloadSchema` and `persistWaitlistSignup(email)`.
- Produces: `WaitlistActionState` and `joinWaitlistAction(previousState, formData)` for `useActionState`.

- [ ] **Step 1: Define the serializable state contract in the test**

Write action tests that compare statuses rather than UI copy:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ persist: vi.fn() }));
vi.mock("@/lib/supabase/waitlist-store", () => ({
  persistWaitlistSignup: mocks.persist,
}));

function formData(email: string, companyWebsite = "") {
  const data = new FormData();
  data.set("email", email);
  data.set("companyWebsite", companyWebsite);
  return data;
}

describe("waitlist action", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("rejects invalid email before persistence", async () => {
    const { joinWaitlistAction } = await import("@/actions/waitlist");
    await expect(joinWaitlistAction({ status: "idle" }, formData("invalid")))
      .resolves.toEqual({ status: "invalid" });
    expect(mocks.persist).not.toHaveBeenCalled();
  });

  it("silently accepts the honeypot without persistence", async () => {
    const { joinWaitlistAction } = await import("@/actions/waitlist");
    await expect(
      joinWaitlistAction(
        { status: "idle" },
        formData("person@example.com", "bot.example"),
      ),
    ).resolves.toEqual({ status: "success" });
    expect(mocks.persist).not.toHaveBeenCalled();
  });

  it.each(["persisted", "duplicate"] as const)(
    "returns the same success for %s",
    async (mode) => {
      mocks.persist.mockResolvedValue({ mode });
      const { joinWaitlistAction } = await import("@/actions/waitlist");
      await expect(
        joinWaitlistAction({ status: "idle" }, formData(" PERSON@EXAMPLE.COM ")),
      ).resolves.toEqual({ status: "success" });
      expect(mocks.persist).toHaveBeenCalledWith("person@example.com");
    },
  );

  it("returns a generic error state when persistence fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.persist.mockRejectedValue(new Error("provider detail"));
    const { joinWaitlistAction } = await import("@/actions/waitlist");
    await expect(
      joinWaitlistAction({ status: "idle" }, formData("person@example.com")),
    ).resolves.toEqual({ status: "error" });
  });
});
```

Create `tests/unit/waitlist-form.test.tsx` to exercise the client transition
without asserting marketing copy:

```tsx
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WaitlistForm } from "@/components/landing/waitlist-form";
import type { WaitlistActionState } from "@/types/waitlist";

const mocks = vi.hoisted(() => ({ joinWaitlistAction: vi.fn() }));

vi.mock("@/actions/waitlist", () => ({
  joinWaitlistAction: mocks.joinWaitlistAction,
}));

afterEach(() => {
  vi.clearAllMocks();
});

describe("waitlist form", () => {
  it("disables submission while pending and resets after success", async () => {
    let resolveAction!: (state: WaitlistActionState) => void;
    mocks.joinWaitlistAction.mockImplementation(
      () =>
        new Promise<WaitlistActionState>((resolve) => {
          resolveAction = resolve;
        }),
    );
    render(<WaitlistForm />);

    const input = screen.getByRole("textbox");
    const button = screen.getByRole("button");
    fireEvent.change(input, { target: { value: "person@example.com" } });
    fireEvent.click(button);

    await waitFor(() => expect(button).toHaveProperty("disabled", true));
    expect(button.getAttribute("aria-busy")).toBe("true");

    await act(async () => resolveAction({ status: "success" }));
    await screen.findByRole("status");
    await waitFor(() => expect(input).toHaveProperty("value", ""));
  });
});
```

- [ ] **Step 2: Run the action test and verify red**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/waitlist-action.test.ts tests/unit/waitlist-form.test.tsx
```

Expected: both files fail because the action and form do not exist.

- [ ] **Step 3: Implement the shared type and Server Action**

`src/types/waitlist.ts`:

```ts
export type WaitlistActionState = {
  status: "idle" | "invalid" | "success" | "error";
};
```

`src/actions/waitlist.ts`:

```ts
"use server";

import { persistWaitlistSignup } from "@/lib/supabase/waitlist-store";
import { waitlistPayloadSchema } from "@/lib/validation/waitlist";
import type { WaitlistActionState } from "@/types/waitlist";

export async function joinWaitlistAction(
  _previousState: WaitlistActionState,
  formData: FormData,
): Promise<WaitlistActionState> {
  const companyWebsite = formData.get("companyWebsite");
  if (typeof companyWebsite === "string" && companyWebsite.trim()) {
    return { status: "success" };
  }

  const parsed = waitlistPayloadSchema.safeParse({
    email: formData.get("email"),
    companyWebsite: companyWebsite ?? "",
  });
  if (!parsed.success) return { status: "invalid" };

  try {
    await persistWaitlistSignup(parsed.data.email);
    return { status: "success" };
  } catch {
    console.error("Waitlist persistence failed.");
    return { status: "error" };
  }
}
```

- [ ] **Step 4: Implement the accessible client form**

Use native label semantics, no browser-only validation shortcut, and no initial value exported from the server-action file:

```tsx
"use client";

import { useActionState, useEffect, useRef } from "react";
import { joinWaitlistAction } from "@/actions/waitlist";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { WaitlistActionState } from "@/types/waitlist";

const initialState: WaitlistActionState = { status: "idle" };

export function WaitlistForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [state, action, pending] = useActionState(joinWaitlistAction, initialState);

  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
    if (state.status === "invalid") emailRef.current?.focus();
  }, [state.status]);

  const invalid = state.status === "invalid";
  const feedbackId = state.status === "idle" ? undefined : "waitlist-feedback";

  return (
    <form
      action={action}
      aria-busy={pending}
      className="grid gap-3"
      noValidate
      ref={formRef}
    >
      <input
        autoComplete="off"
        hidden
        name="companyWebsite"
        tabIndex={-1}
        type="text"
      />
      <label className="grid gap-2 text-sm font-medium" htmlFor="waitlist-email">
        E-mail profissional
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          aria-describedby={feedbackId}
          aria-invalid={invalid}
          className="h-10"
          id="waitlist-email"
          name="email"
          placeholder="nome@empresa.com"
          ref={emailRef}
          required
          type="email"
        />
        <Button
          aria-busy={pending}
          className="h-10"
          disabled={pending}
          type="submit"
        >
          {pending ? <Spinner aria-hidden="true" className="size-4" /> : null}
          {pending ? "Enviando…" : "Entrar na lista de espera"}
        </Button>
      </div>
      <WaitlistFeedback state={state} />
    </form>
  );
}

function WaitlistFeedback({ state }: { state: WaitlistActionState }) {
  if (state.status === "idle") return null;
  const message = {
    invalid: "Informe um e-mail válido.",
    success: "Cadastro recebido. Avisaremos sobre os próximos acessos.",
    error: "Não foi possível registrar agora. Tente novamente.",
  }[state.status];

  return (
    <Alert
      id="waitlist-feedback"
      role={state.status === "success" ? "status" : "alert"}
      variant={state.status === "error" || state.status === "invalid" ? "destructive" : "default"}
    >
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
```

- [ ] **Step 5: Run focused unit tests**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/waitlist-validation.test.ts tests/unit/waitlist-store.test.ts tests/unit/waitlist-action.test.ts tests/unit/waitlist-form.test.tsx
npm run typecheck
npm run lint
```

Expected: PASS.

- [ ] **Step 6: Commit the action and form leaf**

```bash
git add src/types/waitlist.ts src/actions/waitlist.ts src/components/landing/waitlist-form.tsx tests/unit/waitlist-action.test.ts tests/unit/waitlist-form.test.tsx
git commit -m "feat: add accessible waitlist capture"
```

### Task 4: Replace the old landing with the approved hero and process section

**Files:**
- Create: `src/types/landing.ts`
- Create: `src/constants/landing.ts`
- Create: `src/components/landing/hero-section.tsx`
- Create: `src/components/landing/leadership-preview.tsx`
- Create: `src/components/landing/process-section.tsx`
- Create: `src/components/landing/training-flow-graphic.tsx`
- Modify: `src/components/landing/landing-page.tsx`
- Create: `tests/unit/landing-content.test.ts`
- Rewrite: `tests/e2e/landing.spec.ts`
- Remove: `tests/unit/brand-assets.test.ts`

**Interfaces:**
- Consumes: `BRAND_CONTENT`, existing Button/Card/Progress primitives.
- Produces: `LANDING_SUPPORTING_COPY`, `LANDING_NAV_ITEMS`,
  `LANDING_PROCESS_STEPS`, `LANDING_LEVELS`, `CONVERSATION_STAGES`,
  `CONVERSATION_MESSAGES`, `CONVERSATION_FEEDBACK`, and the first two final
  landing sections.

- [ ] **Step 1: Write a non-copy structural data test**

```ts
import { describe, expect, it } from "vitest";
import {
  CONVERSATION_STAGES,
  CONVERSATION_MESSAGES,
  LANDING_LEVELS,
  LANDING_NAV_ITEMS,
  LANDING_PROCESS_STEPS,
} from "@/constants/landing";

describe("landing content contracts", () => {
  it("maps every anchor and approved progression once", () => {
    expect(LANDING_NAV_ITEMS.map(({ href }) => href)).toEqual([
      "/#como-funciona",
      "/#simulacao",
      "/#trilha",
    ]);
    expect(LANDING_PROCESS_STEPS).toHaveLength(4);
    expect(LANDING_LEVELS.map(({ levelId }) => levelId)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(LANDING_LEVELS.map(({ visual }) => visual))).toHaveProperty("size", 6);
    expect(CONVERSATION_MESSAGES).toHaveLength(3);
    expect(CONVERSATION_STAGES.at(-1)?.visibleMessageCount).toBe(3);
  });
});
```

- [ ] **Step 2: Write the new baseline E2E before changing the page**

Replace the literal-copy test with behavior and metadata consistency:

```ts
import { expect, test } from "@playwright/test";

test.describe("public landing", () => {
  test("exposes the product story without raster landing imagery", async ({ page }) => {
    await page.goto("/");
    const title = await page.title();
    expect(title.trim()).not.toBe("");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", title);
    await expect(page.locator('meta[name="description"]')).not.toHaveAttribute("content", "");
    await expect(page.locator("main img")).toHaveCount(0);
    await expect(page.locator("#como-funciona")).toHaveCount(1);
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test("keeps free account creation available", async ({ page }) => {
    await page.goto("/");
    const accountLink = page.locator('main a[href="/auth"]').first();
    await expect(accountLink).toBeVisible();
    await accountLink.click();
    await expect(page).toHaveURL(/\/auth$/);
  });
});

async function hasHorizontalOverflow(page: import("@playwright/test").Page) {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
}
```

- [ ] **Step 3: Run the focused tests and verify red**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/landing-content.test.ts
npm run test:e2e -- tests/e2e/landing.spec.ts --project=chromium-desktop
```

Expected: unit test fails because constants do not exist; E2E fails because the old landing still renders raster images.

- [ ] **Step 4: Implement typed serializable landing data**

Define the types without components or icons:

```ts
import type { GameLevelId } from "@/types/domain";

export type LandingVisualKey =
  | "fundamentals"
  | "qualification"
  | "pain-map"
  | "objection-shield"
  | "labyrinth"
  | "closing";

export type LandingLevelPresentation = {
  levelId: GameLevelId;
  decision: string;
  context: string;
  visual: LandingVisualKey;
  reverse: boolean;
};

export type ConversationStage = {
  delayMs: number;
  feedbackVisible: boolean;
  patience: number;
  typing: boolean;
  visibleMessageCount: number;
};
```

Populate `src/constants/landing.ts` with plain objects:

```ts
import type {
  ConversationStage,
  LandingLevelPresentation,
} from "@/types/landing";

export const LANDING_SUPPORTING_COPY =
  "Transforme o método comercial da empresa em simulações avaliadas, acompanhe a evolução por competência e saiba quem está pronto para conversar com clientes reais.";

export const LANDING_NAV_ITEMS = [
  { href: "/#como-funciona", label: "Como funciona" },
  { href: "/#simulacao", label: "Simulação" },
  { href: "/#trilha", label: "Trilha" },
] as const;

export const LEADERSHIP_METRICS = [
  { label: "Vendedores ativos", value: "12", detail: "3 iniciaram este mês" },
  { label: "Prontos para começar", value: "7", detail: "58% da equipe" },
  { label: "Tempo médio", value: "12 dias", detail: "18% mais rápido" },
] as const;

export const LANDING_PROCESS_STEPS = [
  { order: "01", title: "Treinar", description: "Praticar cenários alinhados à empresa." },
  { order: "02", title: "Acompanhar", description: "Observar progresso e consistência." },
  { order: "03", title: "Avaliar", description: "Comparar com critérios claros." },
  { order: "04", title: "Decidir", description: "Saber quem pode avançar." },
] as const;

export const LANDING_LEVELS = [
  { levelId: 0, visual: "fundamentals", reverse: false, decision: "Domine a base antes da pressão.", context: "Revise método, CRM e perfis comerciais em um sandbox guiado." },
  { levelId: 1, visual: "qualification", reverse: true, decision: "Separe oportunidade de distração.", context: "Confirme ICP e identifique red flags antes de avançar." },
  { levelId: 2, visual: "pain-map", reverse: false, decision: "Transforme sintoma em impacto.", context: "Conecte causa, consequência e prioridade comercial." },
  { levelId: 3, visual: "objection-shield", reverse: true, decision: "Entenda a objeção antes de responder.", context: "Acolha, isole a causa e trate o critério confirmado." },
  { levelId: 4, visual: "labyrinth", reverse: false, decision: "Converse e registre sem perder o contexto.", context: "Qualifique autoridade, timing e próximo passo com o CRM em paralelo." },
  { levelId: 5, visual: "closing", reverse: true, decision: "Entregue uma passagem de bastão completa.", context: "Confirme valor, agenda e o contexto que o closer precisa receber." },
] as const satisfies readonly LandingLevelPresentation[];

export const CONVERSATION_STAGES: readonly ConversationStage[] = [
  { delayMs: 900, visibleMessageCount: 1, typing: false, patience: 72, feedbackVisible: false },
  { delayMs: 700, visibleMessageCount: 1, typing: true, patience: 72, feedbackVisible: false },
  { delayMs: 1100, visibleMessageCount: 2, typing: false, patience: 72, feedbackVisible: false },
  { delayMs: 700, visibleMessageCount: 2, typing: false, patience: 78, feedbackVisible: false },
  { delayMs: 1000, visibleMessageCount: 2, typing: false, patience: 78, feedbackVisible: true },
  { delayMs: 1800, visibleMessageCount: 3, typing: false, patience: 78, feedbackVisible: true },
] as const;

export const CONVERSATION_MESSAGES = [
  {
    speaker: "Cliente",
    side: "lead",
    text: "Já tentamos algo parecido e não funcionou.",
  },
  {
    speaker: "Vendedor",
    side: "seller",
    text: "O que impediu o resultado na tentativa anterior?",
  },
  {
    speaker: "Cliente",
    side: "lead",
    text: "A equipe não incorporou o processo no dia a dia.",
  },
] as const;

export const CONVERSATION_FEEDBACK = {
  title: "Boa investigação",
  detail: "Você acolheu a objeção antes de responder.",
} as const;
```

- [ ] **Step 5: Implement the leadership preview and hero**

`LeadershipPreview` must render three metric cards, a six-point inline SVG chart, and a compact seller-progress row. Keep every surface light. `HeroSection` must contain only the approved title, supporting copy, two CTAs, and this preview:

```tsx
export function HeroSection() {
  return (
    <section className="structural-grid border-b px-6 py-16 md:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.84fr_1.16fr]">
        <div className="motion-enter max-w-xl space-y-6">
          <h1 className="text-balance font-heading text-4xl font-semibold tracking-tight md:text-6xl">
            {BRAND_CONTENT.headline}
          </h1>
          <p className="text-pretty text-lg leading-8 text-muted-foreground">
            {LANDING_SUPPORTING_COPY}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg"><Link href="/auth">Criar conta grátis</Link></Button>
            <Button asChild size="lg" variant="outline"><Link href="/#como-funciona">Ver como funciona</Link></Button>
          </div>
        </div>
        <LeadershipPreview />
      </div>
    </section>
  );
}
```

Keep `BRAND_CONTENT` unchanged because `docs/design-system-sync.md` records it
as a literal Living Brand System copy. Import the landing-specific sentence
from `LANDING_SUPPORTING_COPY`. Do not add a Badge, eyebrow, image, or fact
rail.

`LeadershipPreview` uses this concrete structure, with the line-chart path kept
inside the local `viewBox` and no chart library:

```tsx
export function LeadershipPreview() {
  return (
    <Card className="motion-panel bg-card/95 shadow-surface">
      <CardHeader className="border-b">
        <CardTitle>Visão da liderança</CardTitle>
        <CardDescription>Acompanhe o treinamento e decida com os resultados.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {LEADERSHIP_METRICS.map((metric) => (
            <div className="rounded-md border bg-background p-3" key={metric.label}>
              <p className="text-xs text-muted-foreground">{metric.label}</p>
              <p className="mt-2 font-heading text-2xl font-semibold">{metric.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p>
            </div>
          ))}
        </div>
        <div className="rounded-md border bg-background p-4">
          <div className="flex items-end justify-between gap-4">
            <div><p className="text-sm font-medium">Evolução da equipe</p><p className="text-xs text-muted-foreground">Score médio em seis semanas</p></div>
            <span className="text-sm font-semibold text-success">+30 pontos</span>
          </div>
          <svg aria-label="Evolução de 54 para 84 pontos" className="mt-4 h-28 w-full" role="img" viewBox="0 0 560 120">
            <path d="M12 100 C90 92 118 82 176 86 S270 62 330 66 S432 32 548 18" fill="none" stroke="currentColor" strokeWidth="3" />
          </svg>
        </div>
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 rounded-md border bg-background p-3 text-sm">
          <div><p className="font-medium">Amanda Costa</p><p className="text-xs text-muted-foreground">Progresso recente</p></div>
          <span>92%</span><Badge variant="secondary">Pronto</Badge>
        </div>
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 6: Implement the four-card navy process section and SVG**

The section structure is fixed:

```tsx
export function ProcessSection() {
  return (
    <section className="scroll-mt-16 bg-primary px-6 py-20 text-primary-foreground" id="como-funciona">
      <div className="mx-auto max-w-7xl">
        <h2 className="max-w-3xl text-balance font-heading text-3xl font-semibold tracking-tight md:text-5xl">
          Do treinamento à primeira conversa real.
        </h2>
        <ol className="mt-10 grid border-y border-primary-foreground/20 md:grid-cols-4">
          {LANDING_PROCESS_STEPS.map((step) => (
            <li className="min-h-40 border-primary-foreground/20 p-5 md:border-r md:last:border-r-0" key={step.order}>
              <span className="text-xs font-semibold text-primary-foreground/70">{step.order}</span>
              <h3 className="mt-10 font-heading text-lg font-medium">{step.title}</h3>
              <p className="mt-2 text-sm text-primary-foreground/75">{step.description}</p>
            </li>
          ))}
        </ol>
        <TrainingFlowGraphic />
      </div>
    </section>
  );
}
```

`TrainingFlowGraphic` uses this exact geometry and no runtime animation library:

```tsx
export function TrainingFlowGraphic() {
  return (
    <svg
      aria-hidden="true"
      className="mt-12 h-auto w-full text-primary-foreground"
      focusable="false"
      viewBox="0 0 1200 360"
    >
      <g fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="2">
        <path d="M20 70 H330 L430 180 H690" />
        <path d="M20 140 H360 L430 180 H690" />
        <path d="M20 220 H360 L430 180 H690" />
        <path d="M20 290 H330 L430 180 H690" />
        <path d="M690 180 H790 L850 120 H1030" />
        <path d="M690 180 H790 L850 240 H1030" />
      </g>
      <g fill="currentColor">
        {[70, 140, 220, 290].map((y) => <circle cx="20" cy={y} key={y} r="6" />)}
        <circle cx="430" cy="180" r="10" />
        <circle cx="690" cy="180" r="10" />
        <rect height="88" opacity="0.12" rx="8" width="132" x="1030" y="76" />
        <rect height="88" opacity="0.12" rx="8" width="132" x="1030" y="196" />
      </g>
      <path d="M1048 120 H1140 M1048 240 H1140" stroke="currentColor" strokeOpacity="0.72" strokeWidth="4" />
    </svg>
  );
}
```

- [ ] **Step 7: Reduce `LandingPage` to the available composition and remove the obsolete asset test**

At this checkpoint the page intentionally contains the first two final sections; later tasks append the rest:

```tsx
import { HeroSection } from "@/components/landing/hero-section";
import { ProcessSection } from "@/components/landing/process-section";

export function LandingPage() {
  return (
    <main className="bg-background text-foreground">
      <HeroSection />
      <ProcessSection />
    </main>
  );
}
```

Delete `tests/unit/brand-assets.test.ts`. Do not delete files from `public/brand`.

- [ ] **Step 8: Run focused unit and desktop E2E tests**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/landing-content.test.ts
npm run test:e2e -- tests/e2e/landing.spec.ts --project=chromium-desktop
npm run typecheck
npm run lint
```

Expected: PASS; landing has no raster image and no horizontal overflow.

- [ ] **Step 9: Commit the hero and process rebuild**

```bash
git add src/constants/landing.ts src/types/landing.ts src/components/landing/hero-section.tsx src/components/landing/leadership-preview.tsx src/components/landing/process-section.tsx src/components/landing/training-flow-graphic.tsx src/components/landing/landing-page.tsx tests/unit/landing-content.test.ts tests/e2e/landing.spec.ts tests/unit/brand-assets.test.ts
git commit -m "feat: rebuild landing hero and process"
```

### Task 5: Add fixed anchored navigation and the mobile Sheet

**Files:**
- Create: `src/components/ui/sheet.tsx`
- Create: `src/components/layout/public-mobile-nav.tsx`
- Modify: `src/components/layout/public-header.tsx`
- Modify: `src/app/(public)/layout.tsx`
- Modify: `tests/unit/design-system-components.test.tsx`
- Modify: `tests/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: `LANDING_NAV_ITEMS`, `BrandMark`, `Button`, Radix Dialog.
- Produces: fixed header, desktop anchor nav, accessible mobile Sheet, and a 4rem public-layout offset.

- [ ] **Step 1: Add failing menu/navigation behavior tests**

Change the Testing Library import in `tests/unit/design-system-components.test.tsx`
to include `fireEvent` and `waitFor`, import the Sheet exports, add
`"src/components/ui/sheet.tsx"` to the primitive existence list, and add this
behavior test:

```tsx
it("opens and closes the public Sheet primitive", async () => {
  render(
    <Sheet>
      <SheetTrigger asChild>
        <Button>Abrir menu</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Navegação</SheetTitle>
          <SheetDescription>Acesse as seções da página.</SheetDescription>
        </SheetHeader>
        <SheetClose asChild>
          <Button>Fechar menu</Button>
        </SheetClose>
      </SheetContent>
    </Sheet>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
  expect(await screen.findByRole("dialog")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Fechar menu" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
```

The Sheet import is exact:

```tsx
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
```

Extend E2E to exercise the correct navigation container at each viewport. At
this checkpoint only `#como-funciona` exists, so click that anchor now; Task 7
adds the all-destinations contract after the remaining sections exist:

```ts
test("keeps every public anchor usable after scrolling", async ({ page }, testInfo) => {
  await page.goto("/");
  const mobile = testInfo.project.name.includes("mobile");
  if (mobile) {
    await page.getByRole("button", { name: "Abrir navegação" }).click();
  }

  const navigation = mobile
    ? page.getByRole("dialog").getByRole("navigation", { name: "Navegação móvel" })
    : page.getByRole("navigation", { name: "Navegação principal" });
  const links = navigation.locator('a[href^="/#"]');
  await expect(links).toHaveCount(3);
  expect(await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")))).toEqual([
    "/#como-funciona",
    "/#simulacao",
    "/#trilha",
  ]);

  await links.first().click();
  await expect(page).toHaveURL(/#como-funciona$/);
  await expect(page.locator("#como-funciona")).toBeInViewport();
  if (mobile) await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.locator("#como-funciona").scrollIntoViewIfNeeded();
  await expect(page.locator("header")).toBeInViewport();
});
```

Expected before implementation: the mobile trigger and both named navigation
regions are missing.

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/design-system-components.test.tsx
npm run test:e2e -- tests/e2e/landing.spec.ts
```

Expected: the new Sheet unit test and navigation E2E fail.

- [ ] **Step 2: Implement the canonical Sheet primitive**

Build it from `DialogPrimitive` exactly as the existing Dialog does. Required exports:

```ts
export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
};
```

`SheetContent` must portal an existing `brand-backdrop-motion` overlay and render a right panel with:

```tsx
className={cn(
  "brand-panel-motion fixed inset-y-0 right-0 z-50 flex h-full w-[min(22rem,calc(100vw-2rem))] flex-col border-l border-border/80 bg-popover p-4 text-popover-foreground shadow-surface outline-none",
  className,
)}
```

Use `data-side="right"`, a canonical ghost icon close button, `SheetTitle`, and `SheetDescription` for Radix accessibility.

- [ ] **Step 3: Implement the client mobile menu**

```tsx
"use client";

export function PublicMobileNav() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button aria-label="Abrir navegação" className="lg:hidden" size="icon-sm" variant="outline">
          <Menu className="size-4" />
        </Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Navegação</SheetTitle>
          <SheetDescription>Acesse as seções da página.</SheetDescription>
        </SheetHeader>
        <nav aria-label="Navegação móvel" className="mt-6 grid gap-2">
          {LANDING_NAV_ITEMS.map((item) => (
            <SheetClose asChild key={item.href}>
              <Link className="rounded-sm px-3 py-2 text-sm font-medium hover:bg-muted" href={item.href}>
                {item.label}
              </Link>
            </SheetClose>
          ))}
          <SheetClose asChild><Link className="rounded-sm px-3 py-2 text-sm font-medium hover:bg-muted" href="/dashboard">Dashboard</Link></SheetClose>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
```

- [ ] **Step 4: Keep `PublicHeader` server-rendered and fixed**

Render logo left, anchors center, access/CTA/menu right. Use absolute anchor paths and keep the mobile client leaf isolated:

```tsx
<header className="fixed inset-x-0 top-0 z-50 border-b border-border/80 bg-background/95 backdrop-blur-[8px]">
  <div className="mx-auto grid h-16 max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-3 px-4 sm:px-6 lg:grid-cols-[1fr_auto_1fr]">
    <Link aria-label="Serious Game SDR" className="justify-self-start" href="/">
      <span className="hidden sm:inline-flex"><BrandMark /></span>
      <span className="inline-flex sm:hidden"><BrandMark compact /></span>
    </Link>
    <nav aria-label="Navegação principal" className="hidden items-center gap-1 lg:flex">
      {LANDING_NAV_ITEMS.map((item) => (
        <Button asChild key={item.href} size="sm" variant="ghost"><Link href={item.href}>{item.label}</Link></Button>
      ))}
    </nav>
    <div className="flex items-center gap-2 justify-self-end">
      <Button asChild className="hidden md:inline-flex" size="sm" variant="ghost"><Link href="/dashboard">Dashboard</Link></Button>
      <Button asChild size="sm"><Link href="/auth">Criar conta grátis</Link></Button>
      <PublicMobileNav />
    </div>
  </div>
</header>
```

Wrap public children with `<div className="flex-1 pt-16">` in `src/app/(public)/layout.tsx`.

- [ ] **Step 5: Run primitive and both E2E projects**

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/design-system-components.test.tsx
npm run test:e2e -- tests/e2e/landing.spec.ts
npm run typecheck
npm run lint
```

Expected: PASS on desktop and mobile; the fixed header remains usable after scroll.

- [ ] **Step 6: Commit public navigation**

```bash
git add src/components/ui/sheet.tsx src/components/layout/public-mobile-nav.tsx src/components/layout/public-header.tsx 'src/app/(public)/layout.tsx' tests/unit/design-system-components.test.tsx tests/e2e/landing.spec.ts
git commit -m "feat: add anchored public navigation"
```

### Task 6: Add the pausable live conversation demo

**Files:**
- Create: `src/components/landing/simulation-section.tsx`
- Create: `src/components/landing/live-conversation-demo.tsx`
- Create: `tests/unit/live-conversation-demo.test.tsx`
- Modify: `src/components/landing/landing-page.tsx`
- Modify: `tests/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: `CONVERSATION_STAGES`, `CONVERSATION_MESSAGES`,
  `CONVERSATION_FEEDBACK`, and existing `PatienceBar`.
- Produces: `LiveConversationDemo` with stable SSR step `0`, final reduced-motion step `5`, pause/play control, observer/listener cleanup, and no CRM.

- [ ] **Step 1: Write behavior tests with controlled browser APIs**

The test must stub `matchMedia` and `IntersectionObserver`, use fake timers, and assert state attributes instead of copy/classes:

```tsx
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveConversationDemo } from "@/components/landing/live-conversation-demo";

let observerCallback: IntersectionObserverCallback;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
  vi.stubGlobal("IntersectionObserver", vi.fn((callback) => {
    observerCallback = callback;
    return { observe: vi.fn(), disconnect: vi.fn(), unobserve: vi.fn() };
  }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("live conversation demo", () => {
  it("advances only while visible and pauses by user control", () => {
    render(<LiveConversationDemo />);
    const demo = screen.getByTestId("live-conversation-demo");
    expect(demo.dataset.stage).toBe("0");
    act(() => observerCallback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    act(() => vi.advanceTimersByTime(901));
    expect(demo.dataset.stage).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Pausar demonstração" }));
    act(() => vi.advanceTimersByTime(2000));
    expect(demo.dataset.stage).toBe("1");
  });

  it("stays paused while outside the viewport", () => {
    render(<LiveConversationDemo />);
    const demo = screen.getByTestId("live-conversation-demo");
    act(() => observerCallback([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver));
    act(() => vi.advanceTimersByTime(5000));
    expect(demo.dataset.stage).toBe("0");
  });

  it("stays paused while the document is hidden", () => {
    let visibility: DocumentVisibilityState = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(
      () => visibility,
    );
    render(<LiveConversationDemo />);
    const demo = screen.getByTestId("live-conversation-demo");
    act(() => observerCallback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    visibility = "hidden";
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => vi.advanceTimersByTime(5000));
    expect(demo.dataset.stage).toBe("0");
    visibility = "visible";
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => vi.advanceTimersByTime(901));
    expect(demo.dataset.stage).toBe("1");
  });

  it("shows a stable final state with reduced motion", async () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    render(<LiveConversationDemo />);
    await act(async () => undefined);
    const demo = screen.getByTestId("live-conversation-demo");
    expect(demo.dataset.stage).toBe("5");
    act(() => vi.advanceTimersByTime(5000));
    expect(demo.dataset.stage).toBe("5");
    expect(screen.getByRole("list", { name: "Transcrição da simulação" })).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run the test and verify red**

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/live-conversation-demo.test.tsx
```

Expected: FAIL because the component does not exist.

- [ ] **Step 3: Implement deterministic visibility and motion state**

Inside the client component, keep only animation progress and intersection as
state. Read browser-owned preferences with `useSyncExternalStore` so the
project's active `react-hooks/set-state-in-effect` gate remains green:

```tsx
const FINAL_STAGE = CONVERSATION_STAGES.length - 1;
const [stage, setStage] = useState(0);
const [inViewport, setInViewport] = useState(false);
const [playing, setPlaying] = useState(true);
const rootRef = useRef<HTMLDivElement>(null);
const reducedMotion = useSyncExternalStore(
  subscribeReducedMotion,
  getReducedMotionSnapshot,
  getReducedMotionServerSnapshot,
);
const documentVisible = useSyncExternalStore(
  subscribeDocumentVisibility,
  getDocumentVisibilitySnapshot,
  getDocumentVisibilityServerSnapshot,
);
const visibleStage = reducedMotion ? FINAL_STAGE : stage;
```

Effect responsibilities are exact:

1. `useSyncExternalStore` subscribes/unsubscribes to the media-query `change`
   event and uses `false` as the stable server snapshot.
2. A second external store subscribes/unsubscribes to `visibilitychange` and
   uses `true` as the stable server snapshot.
3. `IntersectionObserver` observes `rootRef` and disconnects on cleanup; its
   no-API fallback updates visibility in `requestAnimationFrame`, never
   synchronously inside the effect.
4. Reduced motion derives `visibleStage` as `FINAL_STAGE` and schedules no
   timer; it does not synchronize one state variable from another.
5. Otherwise, only `playing && inViewport && documentVisible` schedules one
   timeout using the current stage `delayMs`; cleanup clears it; after final,
   the next stage is `0`.

Implement the external-store adapters outside the component and the effects
inside it as follows:

```tsx
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onStoreChange: () => void) {
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function subscribeDocumentVisibility(onStoreChange: () => void) {
  document.addEventListener("visibilitychange", onStoreChange);
  return () => document.removeEventListener("visibilitychange", onStoreChange);
}

function getDocumentVisibilitySnapshot() {
  return document.visibilityState !== "hidden";
}

function getDocumentVisibilityServerSnapshot() {
  return true;
}

useEffect(() => {
  const node = rootRef.current;
  if (!node) return;
  if (!("IntersectionObserver" in window)) {
    const frame = window.requestAnimationFrame(() => setInViewport(true));
    return () => window.cancelAnimationFrame(frame);
  }
  const observer = new IntersectionObserver(([entry]) => {
    setInViewport(entry?.isIntersecting ?? false);
  }, { threshold: 0.35 });
  observer.observe(node);
  return () => observer.disconnect();
}, []);

useEffect(() => {
  if (reducedMotion) return;
  if (!playing || !inViewport || !documentVisible) return;
  const timeout = window.setTimeout(() => {
    setStage((current) => (current >= FINAL_STAGE ? 0 : current + 1));
  }, CONVERSATION_STAGES[stage]?.delayMs ?? 900);
  return () => window.clearTimeout(timeout);
}, [documentVisible, inViewport, playing, reducedMotion, stage]);
```

Render a complete semantic transcript in an `sr-only` ordered list. Render the
animated visual tree under `aria-hidden="true"`, with three message bubbles,
typing dots, `PatienceBar`, and one feedback card. Drive all visible values from
`CONVERSATION_STAGES[visibleStage]`, put `data-stage={visibleStage}` and
`data-playing={playing}` on the root, and never read `stage` directly while
rendering. Add a visible icon Button whose accessible name toggles between
`Pausar demonstração` and `Reproduzir demonstração`. Do not render a CRM pane,
CRM field, or CRM label in this section; CRM belongs only to the later level
assets.

- [ ] **Step 4: Add the server wrapper and compose it after the process section**

```tsx
export function SimulationSection() {
  return (
    <section className="scroll-mt-16 border-b bg-background px-6 py-20 md:py-24" id="simulacao">
      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[0.72fr_1.28fr]">
        <div className="max-w-lg space-y-4">
          <h2 className="text-balance font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            Veja a conversa evoluir antes do cliente real.
          </h2>
          <p className="text-pretty leading-7 text-muted-foreground">
            Mensagens, paciência e feedback mudam juntos enquanto o vendedor pratica.
          </p>
        </div>
        <LiveConversationDemo />
      </div>
    </section>
  );
}
```

- [ ] **Step 5: Extend E2E for reduced motion without testing animation CSS**

Use this behavior test:

```ts
test("stabilizes the conversation when reduced motion is requested", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#simulacao");
  const demo = page.locator('[data-testid="live-conversation-demo"]');
  await expect(demo).toHaveAttribute("data-stage", "5");
  const stage = await demo.getAttribute("data-stage");
  await page.waitForTimeout(1800);
  expect(await demo.getAttribute("data-stage")).toBe(stage);
});
```

- [ ] **Step 6: Run focused unit and E2E tests**

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/live-conversation-demo.test.tsx
npm run test:e2e -- tests/e2e/landing.spec.ts
npm run typecheck
npm run lint
```

Expected: PASS in both viewports and reduced-motion mode.

- [ ] **Step 7: Commit the conversation demo**

```bash
git add src/components/landing/simulation-section.tsx src/components/landing/live-conversation-demo.tsx src/components/landing/landing-page.tsx tests/unit/live-conversation-demo.test.tsx tests/e2e/landing.spec.ts
git commit -m "feat: add live landing conversation"
```

### Task 7: Add six distinct 80vh training level assets

**Files:**
- Create: `src/components/landing/level-panel.tsx`
- Create: `src/components/landing/level-journey.tsx`
- Create: `src/components/landing/level-visuals/fundamentals-visual.tsx`
- Create: `src/components/landing/level-visuals/qualification-visual.tsx`
- Create: `src/components/landing/level-visuals/pain-map-visual.tsx`
- Create: `src/components/landing/level-visuals/objection-shield-visual.tsx`
- Create: `src/components/landing/level-visuals/labyrinth-visual.tsx`
- Create: `src/components/landing/level-visuals/closing-visual.tsx`
- Modify: `src/components/landing/landing-page.tsx`
- Modify: `src/app/globals.css`
- Modify: `tests/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: `LANDING_LEVELS` and `LEVELS` as the domain source of names/focus.
- Produces: six semantic panels with `data-level-panel`, six unique `data-level-visual` values, and six visually distinct no-prop assets.

- [ ] **Step 1: Add a failing structural E2E contract**

```ts
test("renders one distinct product asset for every level", async ({ page }) => {
  await page.goto("/#trilha");
  const panels = page.locator("#trilha [data-level-panel]");
  await expect(panels).toHaveCount(6);
  const visualKeys = await panels.evaluateAll((nodes) =>
    nodes.map((node) => node.querySelector("[data-level-visual]")?.getAttribute("data-level-visual")),
  );
  expect(new Set(visualKeys)).toHaveProperty("size", 6);
});

test("connects every public anchor to an existing section", async ({ page }) => {
  await page.goto("/");
  const hrefs = await page
    .locator('header nav[aria-label="Navegação principal"] a[href^="/#"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(hrefs).toHaveLength(3);
  for (const href of hrefs) {
    expect(href).toBeTruthy();
    await expect(page.locator(href!.replace("/", ""))).toHaveCount(1);
  }
});
```

Run:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm run test:e2e -- tests/e2e/landing.spec.ts
```

Expected: FAIL because `#trilha` does not exist, so neither the six-panel nor
the all-anchor contract can pass.

- [ ] **Step 2: Add the shared height utility without testing its class**

```css
.landing-level-panel {
  min-height: 80vh;
}

@supports (height: 100svh) {
  .landing-level-panel {
    min-height: 80svh;
  }
}
```

Keep the existing global reduced-motion rules unchanged.

- [ ] **Step 3: Implement `LevelPanel` as the only shared frame**

```tsx
import type { ReactNode } from "react";
import type { LandingLevelPresentation } from "@/types/landing";

type LevelPanelProps = {
  level: LandingLevelPresentation;
  name: string;
  focus: string;
  visual: ReactNode;
};

export function LevelPanel({ level, name, focus, visual }: LevelPanelProps) {
  return (
    <article className="landing-level-panel grid items-center border-b px-6 py-16" data-level-panel>
      <div className={`mx-auto grid w-full max-w-7xl items-center gap-10 lg:grid-cols-2 ${level.reverse ? "lg:[&>*:first-child]:order-2" : ""}`}>
        <div className="max-w-lg">
          <p className="text-sm font-medium text-muted-foreground">{String(level.levelId).padStart(2, "0")} · {name}</p>
          <h3 className="mt-4 text-balance font-heading text-3xl font-semibold tracking-tight md:text-5xl">{level.decision}</h3>
          <p className="mt-4 text-pretty leading-7 text-muted-foreground">{level.context}</p>
          <p className="mt-6 border-l border-brass pl-4 text-sm font-medium">{focus}</p>
        </div>
        {visual}
      </div>
    </article>
  );
}
```

The `00 · Name` line is a functional level index, not a promotional eyebrow.

- [ ] **Step 4: Build each visual as a different composition**

Each no-prop component must expose its composition as one accessible image-like
region. Use `role="img"`, a concrete Portuguese `aria-label` that describes the
visible product state, and the matching root key: `fundamentals`,
`qualification`, `pain-map`, `objection-shield`, `labyrinth`, or `closing` in
`data-level-visual`.

Use these exact UI anatomies:

- `FundamentalsVisual`: a two-column learning canvas; left has four DiSC flashcards with selected state, right has a method checklist and `3/4 revisados` progress. No chat.
- `QualificationVisual`: a horizontal decision tree with `ICP confirmado` and `Red flag` branches, one lead-summary card, and an explicit `Desqualificar com contexto` outcome. No bubbles or CRM.
- `PainMapVisual`: three connected columns labelled Sintoma, Impacto, Prioridade; a single curved SVG connector and one highlighted quantified-impact card. No decision tree.
- `ObjectionShieldVisual`: a central objection card surrounded by three numbered response nodes — Acolher, Isolar, Responder — connected in a shield-shaped SVG path. No chat or metrics grid.
- `LabyrinthVisual`: a 2:1 chat/CRM split, patience status, three messages, and four CRM rows. This is the only full multitasking preview.
- `ClosingVisual`: a handoff summary on the left and a calendar/confirmed meeting card on the right, with decision maker, outcome, date, and next owner. It may show a compact recorded-next-step row, not the full CRM.

Use Card, Badge only for functional state, native HTML/SVG, and existing
tokens. Any progress or patience indicator inside these six server assets must
be static HTML with the canonical tokens; do not import the client
`PatienceBar` or another client component. Reuse `PatienceBar` only inside the
already-client live demo. Do not introduce a common generic screenshot shell
around all six assets.

- [ ] **Step 5: Compose levels from domain names and the six explicit visuals**

```tsx
const VISUALS = {
  fundamentals: <FundamentalsVisual />,
  qualification: <QualificationVisual />,
  "pain-map": <PainMapVisual />,
  "objection-shield": <ObjectionShieldVisual />,
  labyrinth: <LabyrinthVisual />,
  closing: <ClosingVisual />,
} satisfies Record<LandingVisualKey, ReactNode>;

export function LevelJourney() {
  return (
    <section className="scroll-mt-16 bg-background" id="trilha">
      <div className="border-b px-6 py-20">
        <div className="mx-auto max-w-7xl">
          <h2 className="max-w-3xl text-balance font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            A dificuldade cresce junto com a habilidade.
          </h2>
        </div>
      </div>
      {LANDING_LEVELS.map((presentation) => {
        const domain = LEVELS[presentation.levelId];
        return (
          <LevelPanel
            focus={domain.focus}
            key={presentation.levelId}
            level={presentation}
            name={domain.title.replace(/^Nível \d: /, "")}
            visual={VISUALS[presentation.visual]}
          />
        );
      })}
    </section>
  );
}
```

- [ ] **Step 6: Compose `LevelJourney` after the simulation and run both E2E projects**

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm run test:e2e -- tests/e2e/landing.spec.ts
npm run typecheck
npm run lint
```

Expected: six panels and six unique assets in both viewports, without horizontal overflow. Do not assert computed height or color.

- [ ] **Step 7: Commit the complete level story**

```bash
git add src/components/landing/level-panel.tsx src/components/landing/level-journey.tsx src/components/landing/level-visuals/fundamentals-visual.tsx src/components/landing/level-visuals/qualification-visual.tsx src/components/landing/level-visuals/pain-map-visual.tsx src/components/landing/level-visuals/objection-shield-visual.tsx src/components/landing/level-visuals/labyrinth-visual.tsx src/components/landing/level-visuals/closing-visual.tsx src/components/landing/landing-page.tsx src/app/globals.css tests/e2e/landing.spec.ts
git commit -m "feat: add progressive landing level story"
```

### Task 8: Add the final waitlist section, footer, and complete public E2E behavior

**Files:**
- Create: `src/components/landing/waitlist-section.tsx`
- Create: `src/components/landing/landing-footer.tsx`
- Modify: `src/components/landing/landing-page.tsx`
- Modify: `tests/e2e/landing.spec.ts`

**Interfaces:**
- Consumes: `WaitlistForm`, `LANDING_NAV_ITEMS`, `BrandMark`.
- Produces: persisted final CTA, complete footer with real destinations, and the final page composition.

- [ ] **Step 1: Extend E2E for form semantics, safe failure, footer links, and overflow**

Add behavior tests that work with the intentionally blank E2E Supabase environment:

```ts
test("keeps waitlist validation and provider failure accessible", async ({ page }) => {
  await page.goto("/#lista-de-espera");
  const input = page.locator('input[name="email"][type="email"]');
  await expect(page.locator('input[name="companyWebsite"]')).toBeHidden();
  const id = await input.getAttribute("id");
  expect(id).toBeTruthy();
  await expect(page.locator(`label[for="${id}"]`)).toHaveCount(1);

  await input.fill("invalid");
  await page.locator('form button[type="submit"]').click();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(input).toBeFocused();
  await expect(page.getByRole("alert")).toBeVisible();

  await input.fill("person@example.com");
  await page.locator('form button[type="submit"]').click();
  await expect(input).not.toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator('form button[type="submit"]')).toBeEnabled();
});

test("uses only real footer destinations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo")).toHaveCount(1);
  const hrefs = await page.locator("footer a").evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")),
  );
  expect(hrefs.every((href) => href && href !== "#")).toBe(true);
  for (const href of hrefs.filter((value): value is string => Boolean(value?.startsWith("/#")))) {
    await expect(page.locator(href.replace("/", ""))).toHaveCount(1);
  }
});
```

Keep the shared no-overflow assertion active in both Playwright projects.

Run before implementation:

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm run test:e2e -- tests/e2e/landing.spec.ts
```

Expected: FAIL because the waitlist section and global `contentinfo` footer do
not exist.

- [ ] **Step 2: Implement the waitlist section**

```tsx
export function WaitlistSection() {
  return (
    <section className="scroll-mt-16 px-6 py-20 md:py-24" id="lista-de-espera">
      <div className="mx-auto grid max-w-7xl gap-8 rounded-lg border border-border/80 bg-card p-7 md:grid-cols-[0.8fr_1.2fr] md:p-10">
        <div>
          <h2 className="text-balance font-heading text-3xl font-semibold tracking-tight md:text-4xl">Entre na lista de espera.</h2>
          <p className="mt-3 max-w-md text-pretty leading-7 text-muted-foreground">Receba um aviso sobre novos acessos e novidades da plataforma.</p>
        </div>
        <div className="self-center"><WaitlistForm /></div>
      </div>
    </section>
  );
}
```

- [ ] **Step 3: Implement a footer with no invented links**

```tsx
export function LandingFooter() {
  return (
    <footer className="border-t px-6 py-10">
      <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[1fr_auto_auto]">
        <div className="max-w-sm space-y-3"><BrandMark /><p className="text-sm text-muted-foreground">Simulação e treinamento comercial para preparar, acompanhar, avaliar e decidir.</p></div>
        <nav aria-label="Seções da landing" className="grid content-start gap-2 text-sm">
          {LANDING_NAV_ITEMS.map((item) => <Link href={item.href} key={item.href}>{item.label}</Link>)}
        </nav>
        <nav aria-label="Acesso à plataforma" className="grid content-start gap-2 text-sm">
          <Link href="/auth">Criar conta</Link>
          <Link href="/dashboard">Dashboard</Link>
        </nav>
      </div>
      <div className="mx-auto mt-8 max-w-7xl border-t pt-5 text-xs text-muted-foreground">© 2026 Serious Game SDR · Projeto acadêmico de Engenharia de Software</div>
    </footer>
  );
}
```

- [ ] **Step 4: Finish the composition in the approved order**

```tsx
export function LandingPage() {
  return (
    <>
      <main className="bg-background text-foreground">
        <HeroSection />
        <ProcessSection />
        <SimulationSection />
        <LevelJourney />
        <WaitlistSection />
      </main>
      <LandingFooter />
    </>
  );
}
```

- [ ] **Step 5: Run focused unit tests and full public E2E**

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test -- tests/unit/waitlist-validation.test.ts tests/unit/waitlist-store.test.ts tests/unit/waitlist-action.test.ts tests/unit/waitlist-form.test.tsx tests/unit/live-conversation-demo.test.tsx tests/unit/landing-content.test.ts
npm run test:e2e -- tests/e2e/landing.spec.ts
npm run typecheck
npm run lint
```

Expected: PASS on desktop and mobile. Valid email produces a safe retryable error in E2E because service-role configuration is deliberately empty; unit tests prove success and idempotence.

- [ ] **Step 6: Commit the complete public page**

```bash
git add src/components/landing/waitlist-section.tsx src/components/landing/landing-footer.tsx src/components/landing/landing-page.tsx tests/e2e/landing.spec.ts
git commit -m "feat: complete landing waitlist and footer"
```

### Task 9: Synchronize documentation and perform full verification

**Files:**
- Modify: `docs/design-system-sync.md`
- Modify: `docs/briefing.md`
- Verify: all files changed by Tasks 1–8

**Interfaces:**
- Consumes: completed implementation and approved design specification.
- Produces: auditable design-system exception, documented waitlist model, green quality gates, and visual verification evidence.

- [ ] **Step 1: Update design-system synchronization**

Add a Sheet row and clarify the landing-only imagery exception:

```markdown
| `src/components/ui/sheet.tsx` | `src/components/ui/sheet.tsx` | adaptação de runtime | Usa Radix Dialog e os tokens de painel já presentes no Next | 2026-08-16 |
```

After the image rows, add:

```markdown
As fotografias canônicas permanecem disponíveis para rotas que ainda as usam. A landing page, por decisão de produto aprovada em 2026-08-16, não aplica o sistema de fotografia e demonstra a plataforma com composições de interface e SVGs originais.
```

- [ ] **Step 2: Update the product briefing**

In the landing section, document that the final form complements free signup. In the model section, add:

```markdown
### `waitlist_signups`

Registra somente e-mail normalizado e data de criação para interessados em
novos acessos. Não há acesso direto pela Data API para `anon` ou
`authenticated`; a única entrada pública é a Server Action validada, protegida
por honeypot e unicidade, que escreve com credencial administrativa server-only.
```

- [ ] **Step 3: Run formatting and static gates**

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm run typecheck
npm run lint
```

Expected: both exit 0.

- [ ] **Step 4: Run all unit tests and the 90% coverage gate**

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm test
npm run test:coverage
```

Expected: all unit tests pass and statements, branches, functions, and lines remain at or above 90%.

- [ ] **Step 5: Build the production application**

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm run build
```

Expected: Next.js production build exits 0 with no invalid client/server export, hydration, or type error.

- [ ] **Step 6: Run the complete public E2E suite**

```bash
source /home/david/.nvm/nvm.sh
nvm use
npm run test:e2e
```

Expected: all public tests pass in desktop `1440×1000` and mobile `390×844`.

- [ ] **Step 7: Perform visual browser verification**

Before browser verification, invoke `vercel:agent-browser-verify`. Start the
app in a managed PTY with every external-provider variable explicitly empty so
Next.js cannot inherit a real Supabase project from `.env` or `.env.local`:

```bash
source /home/david/.nvm/nvm.sh
nvm use
env \
  NEXT_PUBLIC_SUPABASE_URL='' \
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='' \
  NEXT_PUBLIC_SUPABASE_ANON_KEY='' \
  SUPABASE_SERVICE_ROLE_KEY='' \
  AI_LIVE_MODE='false' \
  GROQ_API_KEY='' \
  OPENROUTER_API_KEY='' \
  npm run dev -- --hostname 127.0.0.1 --port 3000
```

Keep the returned PTY session identifier, perform the checks, then send
`Ctrl-C` to that exact session. Do not submit a valid waitlist email while the
process has inherited an unknown environment.

Inspect at `1440×1000`, `1024×768`, `768×1024`, and `390×844`:

- fixed centered header and unobscured anchors;
- rich hero without the rejected rail or raster photo;
- canonical navy second section with four cards and one large SVG;
- chat sequence, pause control, patience update, and no CRM;
- six visually distinct assets, each occupying at least 80% of the viewport without clipping;
- successful responsive stacking, no horizontal overflow, and complete footer;
- waitlist idle, invalid, pending, and unavailable-provider states;
- reduced-motion final state.

Do not encode these visual checks as class, color, or screenshot assertions.

- [ ] **Step 8: Record the Supabase verification boundary**

The local workspace has no running Supabase database and no globally installed
CLI. Confirm the migration through the migration/security tests above. Do not
apply it to a remote project without an explicit target and authorization. When
a target is later authorized, apply the committed migration, run Supabase
security and performance advisors, insert the same normalized email twice, and
verify both application submissions resolve safely. Confirm direct `anon`
access receives permission error `42501`; then authenticate a real test user,
use that user's JWT, and separately confirm the `authenticated` role receives
the same error.

- [ ] **Step 9: Commit documentation and any verification-only corrections**

```bash
git add docs/design-system-sync.md docs/briefing.md
git diff --cached --check
git diff --cached --name-only
git commit -m "docs: sync landing implementation"
git status --short
```

Expected: the staged-name review contains only those two documentation files.
If a verification correction touches code, return to its owning task and use
that task's explicit path-scoped `git add` command before resuming this step;
never use `git add -u` or a repository-wide add. After the commit, require no
uncommitted changes in files owned by this plan, but preserve and report any
pre-existing unrelated worktree changes. Do not create an empty commit if the
documentation was already committed separately.
