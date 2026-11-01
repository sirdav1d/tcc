export const SELLERS_PATH = "/vendedores";
export const SELLERS_PAGE_SIZE = 6;
export const SELLERS_MEMBER_LIMIT = 5;
export const SELLER_NAME_MAX_LENGTH = 120;
export const SELLER_EMAIL_MAX_LENGTH = 254;
export const SELLER_QUERY_PAGE_SIZE = 500;

// Seller score: wins weigh most; messages and active time score 100 at the target and 0 at the limit.
export const SELLER_SCORE_MIN_ATTEMPTS = 5;
export const SELLER_SCORE_WEIGHTS = { wins: 0.6, messages: 0.2, time: 0.2 } as const;
export const SELLER_SCORE_MESSAGES = { target: 6, limit: 12 } as const;
export const SELLER_SCORE_TIME_MS = { target: 240_000, limit: 480_000 } as const;
export const SELLER_SCORE_BAND_MINIMUMS = { consistent: 70, developing: 40 } as const;
export const SELLER_SCORE_BAND_LABELS = { consistent: "Consistente", developing: "Em evolução", support: "Precisa de apoio" } as const;
export const SELLER_SCORE_SMALL_SAMPLE_LABEL = "Amostra pequena";
