import { joinRoom, roles } from "trystero";
import { roomName } from "./link";

// Trystero's default public relays share one namespace, so the app id keeps rooms apart.
const APP_ID = "luannzin/slideline";

/** What the presenting tab publishes. `v` is the deck's id, so a new deck never mixes previews. */
export type Show = { v: string; name: string; count: number; index: number };
const NO_SHOW: Show = { v: "", name: "", count: 0, index: 0 };

/** A remote asks for slide `i` of deck `v` as a JPEG. */
export type ThumbAsk = { v: string; i: number };

const isShow = (s: Show) =>
  typeof s?.v === "string" &&
  typeof s.name === "string" &&
  Number.isInteger(s.count) &&
  Number.isInteger(s.index) &&
  s.index >= 0 &&
  s.index < Math.max(1, s.count);

/**
 * Joins the room for `secret`. The presenting tab owns it (its userId becomes the room's admin
 * and is appended to the room name); a remote passes that `hostId`, so only that user can
 * change what the remote shows.
 */
export async function enter(secret: string, hostId?: string) {
  const base = await roomName(secret);
  const room = joinRoom(
    {
      appId: APP_ID,
      password: secret,
      // a fresh identity per presentation; a remote keeps one per browser
      identity: hostId ? "local" : "none",
      use: [roles(hostId ? {} : { selfAsAdmin: true })],
    },
    hostId ? `${base}~${hostId}` : base,
  );
  const show = room.makeState<Show>("show", NO_SHOW, { roles: "admin", validate: isShow });
  // remote to presentation: the slide to show
  const go = room.makeAction<number>("go");
  const thumb = room.makeAction<ThumbAsk, ArrayBuffer>("thumb", { kind: "request" });
  return { room, show, go, thumb };
}

export type Session = Awaited<ReturnType<typeof enter>>;
