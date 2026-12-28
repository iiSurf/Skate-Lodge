# A bad day: what to do

One page, for the day something goes wrong: a leaked key, someone misusing the rink map, data reached that shouldn't be, or the site broken. **The owner decides each step.** A draft written 2026-12-12 for `SECURITY.md` section 13; the owner reads it and changes it before it counts.

Work in this order. Don't wait to know everything before step 1.

## 1. Switch the part off (minutes)

Each part has its own off switch, in the database. In the Supabase SQL editor of the **real** project:

```sql
update public.kill_switches set enabled = false where name = '<name>';
```

| Name | What stops |
|---|---|
| `signups` | Accounts with no check at all (off in the real project; leave it off) |
| `open_accounts` | New accounts made without a club's code, after the robot check |
| `recovery_codes` | Making recovery codes and using them. A president's code for one member goes on |
| `club_starts` | Starting a new club, and the accounts made that way. Clubs already started keep working; pause one on the Reports page |
| `club_code_signups` | New accounts with a club's code |
| `rink_map` | The rink map; everyone's "I am here" is deleted at once |
| `rink_map_everyone` | "Share with everyone" (already off) |
| `club_life` | Club calendars, fundraisers, volunteer hours, team orders and their pictures and reminders |
| `shared_updates` | Shared schedule updates |
| `shop_suggestions` | Shop suggestions |
| `push` | Lock-screen alerts |
| `schedule_job` | Reading rink calendars |
| `spike_alerts` | The owner's alerts when sign-ups, reports, blocks and the like jump (on) |

- **Files kept on phones:** set `KEEP_FILES` to `false` in `app/public/sw.js`, run `npm run sw` in `app/`, and deploy. Each phone deletes its kept files on its next page. Deleting `sw.js` does not work.
- **One team order's picture or words** (a report names the order's number): `delete from public.order_pictures where item_id in (select id from public.order_items where order_id = <number>);`, then `update public.club_orders set pay = null where id = <number>;` if its words are the trouble.
- **The whole site:** in Vercel, roll back to the last good deployment, or pause the project.
- **One account:** `close_account('<username>')` pauses it (the account's own data stays until it is deleted).

## 2. Replace the keys (the same hour)

Every secret lives in Doppler (project `skate-lodge`, configs `dev` and `prd`) and reaches Vercel and GitHub by Doppler's sync. Make a new key where it comes from, put it in Doppler, and the sync carries it. Then revoke the old one.

| Setting | Made in |
|---|---|
| `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY` | Supabase, Project settings, API keys |
| `JOB_SECRET` | Any long random string |
| `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY` | A new pair (phones must allow alerts again) |
| `GOOGLE_API_KEY` | Google Cloud console, restricted to the Calendar API |

Never paste a key into chat, an issue, a commit or a log.

## 3. Restore, if data was changed or lost

Supabase keeps backups of the real project. Restore to a time before the trouble, into a new project if possible, and compare before switching over. *(Which backups the plan includes and how far back they go: from memory, not checked. A real restore has not been tried yet. It is one of the gate items.)*

## 4. Find out what was reached

- Supabase logs (API and database) for the hours in question: which functions were called, by which accounts, how often.
- Vercel's function logs for `/api`.
- GitHub's security tab and Doppler's activity log, for a leaked key.
- Write down what is known and what isn't, with times, in `LOG.md`.

## 5. Tell the people affected, plainly and soon

- Who: everyone whose data or whereabouts may have been seen, and anyone they'd need to warn.
- Say what happened, what it reached, what we did, what they can do, and who to ask. No blame and no jargon.
- If a skater of 13 to 17 is affected, tell them in words they can bring to a parent.
- If someone may be in danger (a person following someone to a rink), the map stays off, the account is paused, and the skater is told first. For anyone in danger, the police come before anything in this plan.
- Laws on telling people (Washington's data-breach law, and others): *from memory, not checked*. Look them up on the day if personal data was reached.

## After

What went wrong goes in `LOG.md` as a dated entry, the fix gets a test, and the switch stays off until the owner says so.
