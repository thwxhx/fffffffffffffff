/** Turn a Supabase/Postgres error into a message for the screen. */
export interface DbError {
  code?: string;
  message: string;
}

export function friendlyDbError(e: DbError | null | undefined): string | null {
  if (!e) return null;
  switch (e.code) {
    case "42501": // permission (our functions raise readable messages with this code)
    case "P0001": // business rule (readable message)
    case "P0002":
      return e.message;
    case "40001":
      return e.message || "Someone else just changed this. Refresh and try again.";
    case "23505":
      return "That already exists (duplicate).";
    case "23503":
      return "It's still in use, so it can't be removed.";
    case "23514":
      return "Some details aren't valid. Check the form and try again.";
    case "PGRST301":
    case "401":
      return "Your session expired. Log in again.";
    default:
      return "Something went wrong. Please try again.";
  }
}
