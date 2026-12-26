import { vi } from "vitest";

type OpenAttempt = { id: string; related_session_id: string | null; expires_at: string };

// Answers the query for a call left open, honouring its deadline filter as the database does.
export function openAttemptQuery(row: OpenAttempt | null) {
  let cutoff = "";
  const query = {
    select: vi.fn(() => query), eq: vi.fn(() => query), in: vi.fn(() => query),
    lt: vi.fn((_column: string, value: string) => { cutoff = value; return query; }),
    maybeSingle: vi.fn(async () => ({ data: row && row.expires_at < cutoff ? row : null, error: null })),
  };
  return query;
}

export const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
