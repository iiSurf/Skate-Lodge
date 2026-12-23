# Messages: the plan

**Status: a plan, 2026-12-22. Nothing here is built.** Club channels, announcements and messages between friends. The drawings are `design/friends-pond-chat.jpg` (screens 6 to 8, approved) and `design/messages.jpg` (waiting for the owner). `ROADMAP.md` stays the source of truth for what was decided.

## What a skater gets

- **Channels** in a club, made by its admins, and **Announcements**, where only admins write.
- **Messages between two friends** who both accepted. Never between an adult and someone under 18.
- **A time on every message, and the weekday and date above each day's first message** (the owner). Times come from the server's clock and show in the phone's own time zone. Midnight starts a new day.
- **Reply in a thread** (the owner). The message shows how many replies and when the last one came. Everyone in the chat can read its threads: a thread is never a private side room.
- **Forward** (the owner) to any chat you can already write in, with a line of your own if you like. It says "Forwarded".
- **React** (the owner) with one of six: 👍 ❤️ 😂 🎉 ⛸️ 🔥. Tap your own again to take it back.
- **Copy, delete your own, report, block** on every message. Club admins can delete any message in their channels.
- **An alert** says only "New message in Skate Lodge", never the words or the name.

## What a stranger could do with this

Nothing directly: every chat needs an accepted friend or a club membership, and the server checks each time. What someone inside could try:

| They try | What stops it |
|---|---|
| Reading a chat they aren't in | The server doesn't hand it over, and it is locked anyway |
| An adult writing to a young skater alone | The server refuses, from both accounts' ages. If a friend turns 18 before the other, the chat closes to new messages |
| Using a thread, a reaction or a forward to get around that | All three go through the same check as a message, and only into a chat the person can already write in |
| Forwarding private words to embarrass someone | See question 1. Nothing can stop a screenshot, and the app says so |
| Making up a forward ("look what they said") | The reader's phone checks the copy against the original's seal. If it doesn't match, no name is shown |
| Lying in a report | The same seal proves the words are the ones that were sent |
| Flooding a chat | A limit a minute and a day, kept by the server. Reactions and forwards count |
| Staying after being removed | The channel gets a new key, so later messages can't be opened with the old one |
| Taking a phone | Signing out and clearing removes the keys. The phone's own passcode is what protects an unlocked app |

## How the locking works

Built from a well-tested library's own parts. We don't invent a cipher.

1. **Each account has two key pairs**, made on the phone: one to be written to, one to sign with. The server holds only the public halves.
2. **Each chat has a key.** It is handed to each person sealed, so only they can open it, and signed by whoever made it. When someone leaves, is removed or is blocked, the next message starts a new key.
3. **Each message is locked** with the chat's key, tied to its chat, its sender and its place, so it can't be moved or passed off as another. Its length is rounded up, so a "yes" and a "no" look alike.
4. **Each message has a seal**: a fingerprint of the words mixed with a random number that travels inside the lock. The server keeps the seal but can't work back to the words. A report hands over the words and the number, and the server checks they fit. (Messenger does something similar, called message franking.)
5. **Reactions are locked too.** The server knows that something was added to a message, not which emoji.
6. **The recovery code** is 24 letters and numbers made on the phone. It locks a copy of the keys, and the server keeps only the locked copy. A new phone needs the code to read old messages. With neither phone nor code, the old messages are gone, and the account starts again with new keys.

**A phone can forget.** Safari may clear a site's storage when it hasn't been opened for a while; a home screen app is treated more kindly, but reports disagree. The code then opens everything again. This has to be tried on a real iPhone.

### What this does not hide

- **Skate Lodge can see** who is in which chat, when each message was sent, which one it replies to, and roughly how long it is. Not the words, the emoji, or what was forwarded.
- **The page itself has to be honest.** This is a website: the code that does the locking comes from our server each time it changes. Someone who took over the site could send a page that reads messages. An app from a store has a smaller version of the same problem. What helps: nothing is loaded from anywhere else, the security policy blocks outside code, and the code is public.
- **A server that lies about someone's key** could sit in the middle. Two friends can compare a short safety number in person, by the QR code the app already draws. The phone warns when a friend's key changes.
- **No "forward secrecy".** Someone who gets a phone's keys could read that chat's older messages, not only new ones. Signal is stronger here. The standard that adds it for groups (MLS) has a JavaScript version whose own makers say it has had no formal audit, so the simpler design on a better-tested library is the safer choice today.

### The library

**libsodium**, the JavaScript build by its own author (ISC licence), kept in `app/public/vendor/` and loaded only on the messages pages.

- Version **0.8.4** (2026-04-19). Not 0.9.0, which came out on 2026-12-22, the day this was written: a brand-new release is a poor one to trust with this.
- Two files: `libsodium.mjs` (311,811 bytes) and `libsodium-wrappers.mjs` (122,024 bytes), about 434 KB before compression, from the npm registry. Their fingerprints get written down here and checked by a test.
- No known advisories for either package in the OSV database on 2026-12-22. An outside review of the C library in 2017 found no major problem; no review of the JavaScript build was found.

## Questions for the owner

1. **Forwarding a friend's private words.** Suggested: from a channel, anyone's message can be forwarded; from a chat between two friends, only your own.
2. **Forwarding out of a club.** Suggested: the name and channel show only to people who are in that channel. To anyone else it says "Forwarded" and nothing more.
3. **Someone new in a channel.** Suggested: they read from the day they join. Showing them everything before is possible, but words written to twelve people would open to a thirteenth.

## Order of work

1. The database: chats, sealed keys, messages, limits, block, report, and a switch that turns it all off. Tests that try to break in.
2. Keys and the recovery code, with the library. Tests against the library's published answers.
3. Messages between friends, with dates, times and reactions. Then a separate review, before any channel.
4. Threads and forwarding.
5. Channels and announcements, new keys when people come and go.
6. Alerts, "Download everything", starting fresh, deleting an account.
7. A second separate review of the whole, then a try with two real accounts on two phones.
