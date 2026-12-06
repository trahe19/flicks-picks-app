export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

// Superset of USE_MOCK — also true when only supporting data (players, movies, draft) should be mocked.
export const USE_MOCK_SUPPORTING_DATA =
  USE_MOCK || process.env.NEXT_PUBLIC_USE_MOCK_SUPPORTING_DATA === "true";

// Default user identity for mock/dev mode — used across pages and API routes.
export const MOCK_USER_ID = "mock-user-1";
