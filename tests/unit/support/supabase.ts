import { vi } from "vitest";

type QueryResult<T> = { data: T; error: { message: string } | null };

export function createFluentSupabaseQuery<T>(result: QueryResult<T>) {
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
      getUser: vi.fn().mockResolvedValue({
        data: { user: input.user },
        error: input.userError ?? null,
      }),
    },
    from: vi.fn(() => profileQuery),
  };
}
