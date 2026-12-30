import { getAuthUserId } from "@convex-dev/auth/server";
import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { cleanName, isGuestUsername } from "./lib/names";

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

const username = (ctx: QueryCtx, userId: Id<"users">) =>
  ctx.runQuery(components.authUsername.public.getUsername, { userId });

/** The name shown for a user: the one they picked or their Google first name, else their username. */
export async function displayName(ctx: QueryCtx, userId: Id<"users">) {
  const user = await ctx.db.get(userId);
  if (user?.name) return user.name;
  return (await username(ctx, userId)) ?? "Player";
}

/** Sets the signed-in player's display name. Their sign-in username stays the same. */
export const setName = mutation({
  args: { name: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new ConvexError("Sign in to pick a name.");
    const result = cleanName(args.name);
    if ("error" in result) throw new ConvexError(result.error);
    await ctx.db.patch(userId as Id<"users">, { name: result.name });
    return result.name;
  },
});

export const viewer = query({
  args: {},
  returns: v.union(v.object({ name: v.string(), isGuest: v.boolean() }), v.null()),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const id = userId as Id<"users">;
    return { name: await displayName(ctx, id), isGuest: isGuestUsername(await username(ctx, id)) };
  },
});
