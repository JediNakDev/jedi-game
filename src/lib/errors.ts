import { ConvexError } from "convex/values";

/** A message to show for a failed Convex call. */
export function errorText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : "Couldn't reach the server. Check your connection and try again.";
}
