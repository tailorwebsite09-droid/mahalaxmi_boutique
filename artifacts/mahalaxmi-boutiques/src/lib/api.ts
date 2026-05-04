/**
 * Resolves the boutique API base URL. The backend is mounted at `/api`
 * behind the same proxy as the web app, so we just join it onto the
 * artifact's BASE_URL prefix.
 */
export const apiBase: string = `${import.meta.env.BASE_URL}api`
  .replace(/\/+/g, "/")
  .replace(/\/$/, "");
