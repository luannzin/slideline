// The presenting tab's side of the remote: one room, any number of devices holding the link.

import type { Deck } from "./deck";
import { inviteUrl, newSecret } from "./link";
import { enter, type Session } from "./room";

export class Remote {
  /** Devices in the room right now. */
  phones = 0;
  private deck: Deck | null = null;
  private offs: (() => void)[] = [];

  private constructor(
    private session: Session,
    readonly link: string,
    self: string,
    onChange: () => void,
  ) {
    const { room, thumb } = session;
    const count = () => {
      this.phones = Object.keys(room.getUsers()).filter((id) => id !== self).length;
      onChange();
    };
    this.offs.push(
      room.onUserJoin(count),
      room.onUserLeave(count),
      thumb.onRequest(async (ask) => {
        const deck = this.deck;
        if (!deck || ask?.v !== deck.id || !this.has(ask.i)) throw new Error("No such slide");
        return (await deck.thumb(ask.i)).arrayBuffer();
      }),
    );
  }

  /** Opens a room with a fresh secret; the link carries this tab's id for it. */
  static async start(onChange: () => void) {
    const secret = newSecret();
    const session = await enter(secret);
    try {
      const { userId } = await session.room.getSelf();
      return new Remote(session, inviteUrl({ secret, hostId: userId }, location), userId, onChange);
    } catch (error) {
      void session.room.leave();
      throw error;
    }
  }

  private has(i: unknown): i is number {
    return Number.isInteger(i) && (i as number) >= 0 && (i as number) < (this.deck?.count ?? 0);
  }

  /** Tells every device which slide is on screen. */
  show(deck: Deck, index: number) {
    this.deck = deck;
    const next = { v: deck.id, name: deck.name, count: deck.count, index };
    this.session.show.set(next).catch(() => {});
  }

  /** Calls `go` with each slide a device asks for, once it's checked to exist. */
  onGo(go: (i: number) => void) {
    return this.session.go.onMessage((i) => this.has(i) && go(i));
  }

  stop() {
    for (const off of this.offs) off();
    void this.session.room.leave();
  }
}
