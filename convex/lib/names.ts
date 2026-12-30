/** The longest display name, shared by the server and the name fields. */
export const MAX_NAME_LENGTH = 18;

/** Usernames the guest button generates. */
export const isGuestUsername = (username: string | null) => username?.startsWith("guest-") ?? false;

/** A display name trimmed and with inner runs of whitespace collapsed, or an error message. */
export function cleanName(raw: string): { name: string } | { error: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { error: "Enter a name." };
  if (name.length > MAX_NAME_LENGTH) return { error: `Keep it to ${MAX_NAME_LENGTH} characters.` };
  return { name };
}
