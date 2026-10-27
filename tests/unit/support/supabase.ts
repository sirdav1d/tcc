import { vi } from "vitest";

type QueryResult<T> = { data: T; error: { message: string } | null };

function createFluentSupabaseQuery<T>(result: QueryResult<T>) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi.fn().mockResolvedValue(result),
    single: vi.fn().mockResolvedValue(result),
  };

  return query;
}

export function createServerSupabaseClientMock<T>(input: {
  profile: QueryResult<T>;
  user: unknown;
  userError?: { message: string } | null;
}) {
  const profileQuery = createFluentSupabaseQuery(input.profile);

  return {
    auth: {
      getClaims: vi.fn().mockResolvedValue({
        data: input.user ? { claims: toClaims(input.user) } : null,
        error: input.userError ?? null,
      }),
    },
    from: vi.fn(() => profileQuery),
  };
}

// The JWT carries the auth user's id as `sub`, next to its email and metadata.
function toClaims(user: unknown) {
  const { id, ...rest } = user as { id: string };
  return { sub: id, ...rest };
}
