import { getAuthUserId } from "@convex-dev/auth/server";
import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { v } from "convex/values";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, query, type QueryCtx } from "./_generated/server";

export const createUser = internalMutation({
  args: { method: v.object({ name: v.string(), profile: v.any() }) },
  returns: v.id("users"),
  handler: async (ctx) => await ctx.db.insert("users", {}),
});

export const createGoogleUser = internalMutation({
  args: { method: v.object({ name: v.literal("google"), profile: vGoogleProfile }) },
  returns: v.id("users"),
  handler: async (ctx, { method }) =>
    await ctx.db.insert("users", { name: method.profile.name?.split(" ")[0] || "Player" }),
});

/** The name shown for a user: their Google first name, or their username. */
export async function displayName(ctx: QueryCtx, userId: Id<"users">) {
  const user = await ctx.db.get(userId);
  if (user?.name) return user.name;
  return (await ctx.runQuery(components.authUsername.public.getUsername, { userId })) ?? "Player";
}

export const viewer = query({
  args: {},
  returns: v.union(v.object({ name: v.string(), isGuest: v.boolean() }), v.null()),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const name = await displayName(ctx, userId as Id<"users">);
    return { name, isGuest: name.startsWith("guest-") };
  },
});
