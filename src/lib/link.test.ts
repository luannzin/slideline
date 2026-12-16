import { expect, test } from "bun:test";
import { inviteUrl, newSecret, parseInvite, roomName } from "./link";

test("an invite survives the round trip through its link", () => {
  const invite = { secret: newSecret(), hostId: newSecret() };
  expect(invite.secret).toMatch(/^[0-9A-Za-z]{22}$/);
  const url = inviteUrl(invite, { origin: "https://example.com", pathname: "/" });
  expect(parseInvite(new URL(url).hash)).toEqual(invite);
});

test("a damaged link is refused", () => {
  const id = newSecret();
  for (const hash of ["", "#", `#${id}`, `#${id}~short`, `#${id}~${id}~${id}`, `#${id}~${id}!`]) {
    expect(parseInvite(hash)).toBeNull();
  }
});

test("the room name hides the secret", async () => {
  const secret = newSecret();
  const name = await roomName(secret);
  expect(name).toMatch(/^[0-9a-f]{32}$/);
  expect(name).not.toContain(secret);
});
