/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as bowling from "../bowling.js";
import type * as chess from "../chess.js";
import type * as eqGuess from "../eqGuess.js";
import type * as gemGuild from "../gemGuild.js";
import type * as history from "../history.js";
import type * as hotelMurder from "../hotelMurder.js";
import type * as lib_bowling from "../lib/bowling.js";
import type * as lib_chess from "../lib/chess.js";
import type * as lib_dinoRun from "../lib/dinoRun.js";
import type * as lib_eqGuess from "../lib/eqGuess.js";
import type * as lib_gemGuild from "../lib/gemGuild.js";
import type * as lib_hotelMurder from "../lib/hotelMurder.js";
import type * as lib_names from "../lib/names.js";
import type * as lib_party from "../lib/party.js";
import type * as lib_reality from "../lib/reality.js";
import type * as lib_rooms from "../lib/rooms.js";
import type * as lib_werewolf from "../lib/werewolf.js";
import type * as lib_wordGuess from "../lib/wordGuess.js";
import type * as lib_words_allowed from "../lib/words/allowed.js";
import type * as lib_words_answers from "../lib/words/answers.js";
import type * as reality from "../reality.js";
import type * as users from "../users.js";
import type * as wordGuess from "../wordGuess.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  bowling: typeof bowling;
  chess: typeof chess;
  eqGuess: typeof eqGuess;
  gemGuild: typeof gemGuild;
  history: typeof history;
  hotelMurder: typeof hotelMurder;
  "lib/bowling": typeof lib_bowling;
  "lib/chess": typeof lib_chess;
  "lib/dinoRun": typeof lib_dinoRun;
  "lib/eqGuess": typeof lib_eqGuess;
  "lib/gemGuild": typeof lib_gemGuild;
  "lib/hotelMurder": typeof lib_hotelMurder;
  "lib/names": typeof lib_names;
  "lib/party": typeof lib_party;
  "lib/reality": typeof lib_reality;
  "lib/rooms": typeof lib_rooms;
  "lib/werewolf": typeof lib_werewolf;
  "lib/wordGuess": typeof lib_wordGuess;
  "lib/words/allowed": typeof lib_words_allowed;
  "lib/words/answers": typeof lib_words_answers;
  reality: typeof reality;
  users: typeof users;
  wordGuess: typeof wordGuess;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
  authGoogle: import("@convex-dev/auth/components/google/_generated/component.js").ComponentApi<"authGoogle">;
};
