"""Rules that Synapse applies to every chat, so that a changed app cannot get around them.

- Every chat is encrypted, and its encryption and history settings never change (ADR-16).
- One-to-one chats have history set to `invited`, and never have a third person (CR-28).
- All other chats have history set to `joined`: nobody can read messages from before they joined (CR-15).

An error in a rule refuses the request.
"""

from typing import Any

from synapse.api.errors import Codes
from synapse.module_api import NOT_SPAM, ModuleApi

ALGORITHM = "m.megolm.v1.aes-sha2"
# The longest use of one key that is accepted. These are Matrix's recommended values.
LONGEST = {"rotation_period_msgs": 100, "rotation_period_ms": 7 * 24 * 60 * 60 * 1000}
HISTORY, ENCRYPTION, MEMBER = "m.room.history_visibility", "m.room.encryption", "m.room.member"
# Fixed when a chat is made. The last two are ways to let someone in without an invitation, or to replace the chat.
FIXED = {HISTORY, ENCRYPTION, "m.room.third_party_invite", "m.room.tombstone"}


def refuse(reason: str) -> tuple[Codes, dict[str, Any]]:
    return Codes.FORBIDDEN, {"online.whisprr.reason": reason}


def encrypted(content: Any) -> bool:
    if not isinstance(content, dict) or content.get("algorithm") != ALGORITHM:
        return False
    return all(type(content.get(k, most)) is int and 0 < content.get(k, most) <= most for k, most in LONGEST.items())


class Policy:
    def __init__(self, config: dict[str, Any], api: ModuleApi):
        self.api = api
        api.register_spam_checker_callbacks(
            user_may_create_room=self.create,
            user_may_invite=self.invite,
            user_may_join_room=self.join,
            check_event_for_spam=self.event,
        )

    async def create(self, user: str, chat: dict[str, Any]) -> Any:
        # As in Synapse, a later setting replaces an earlier one of the same type.
        state = {(s["type"], s.get("state_key", "")): s["content"] for s in chat.get("initial_state", [])}
        if (chat.get("creation_content") or {}).get("predecessor"):
            return refuse("upgrade")
        if not encrypted(state.get((ENCRYPTION, ""))):
            return refuse("encryption")
        if chat.get("visibility", "private") != "private" or any(kind in ("m.room.third_party_invite", MEMBER) for kind, _ in state):
            return refuse("access")
        history = (state.get((HISTORY, "")) or {}).get("history_visibility")
        if history == "joined":
            return NOT_SPAM
        if history != "invited":
            return refuse("history")
        rule = state.get(("m.room.join_rules", ""), {"join_rule": "invite"})
        people = chat.get("invite", [])
        if chat.get("preset") == "public_chat" or rule != {"join_rule": "invite"} or chat.get("invite_3pid"):
            return refuse("access")
        if len(people) != 1 or people[0] == user:
            return refuse("one_to_one")
        return NOT_SPAM

    async def others(self, chat: str, person: str) -> int | None:
        """How many other people have ever been in or invited to this one-to-one chat. None for other chats."""
        state = await self.api.get_room_state(chat, [(HISTORY, None), (MEMBER, None)])
        if state[(HISTORY, "")].content.get("history_visibility") != "invited":
            return None
        return sum(kind == MEMBER and who != person for kind, who in state)

    async def invite(self, inviter: str, person: str, chat: str) -> Any:
        others = await self.others(chat, person)
        return NOT_SPAM if others is None or others <= 1 else refuse("one_to_one")

    async def join(self, person: str, chat: str, is_invited: bool) -> Any:
        others = await self.others(chat, person)
        return NOT_SPAM if others is None or (others <= 1 and is_invited) else refuse("one_to_one")

    async def event(self, event: Any) -> Any:
        if not event.is_state():
            return NOT_SPAM
        if event.type in FIXED:
            return refuse("fixed")
        if event.type == "m.room.join_rules" and await self.others(event.room_id, event.sender) is not None:
            return refuse("access")
        return NOT_SPAM
