# Pull request history

Every change to kAppit has gone through a pull request with a written
description. This file collects all 23, as written at the time, with the
branch each came from and the date it merged, newest first.

The commits themselves are in this repository's history and on their
branches.

---

## PR #23: Kapit count and date, map ring, and the detail view's missing stylesheet

Branch: kapit-badge
Merged: 2026-12-28T05:27:29Z

Three commits. One migration, already applied to the remote database.

Kapits you can see. The card carries how many people someone is kapits
with, and "Kapits since" when you are one. kapits had no record of when
a request was accepted, only when it was sent, so there is an
accepted_at now, set by a trigger rather than by each function that
accepts. A pin you are already kapits with gets a gold ring on the map.

A bug this turned up: profile_cards is granted to anon and calls
are_kapits, which was granted only to authenticated. A view does not
launder function privileges the way it launders table privileges, so a
signed-out visitor tapping any pin got "permission denied for function
are_kapits" from the day the card shipped. It went unseen because the
error needs the unlocked column, so a partial read looks fine.

The photo strip scrolls up and down instead of across, in place and
full screen, and the kapit button moves onto the panel under where the
person is from. Below the bio it fell off a phone screen whenever the
bio ran long.

The detail view gets its stylesheet back. Nothing imports Board.tsx any
more, so Board.css fell out of the bundle carrying every rule for the
detail view with it. With no padding on .detailview the person card's
full-bleed negative margin had nothing to cancel and hung 18px off both
edges of the phone, which is what let the whole page be dragged
sideways on touch. The rules live in DetailView.css now, imported by
the component that uses them.

The way out of a person card is an X over the photo rather than "Back
to the map", and the strip opens on the first photo rather than
inheriting the last person's slide number.

Events keeps the categories and loses the scope chips. My events sits
left of Host and opens Events hosted, then Events attended.

Seven SQL assertion suites pass. Checked at 320, 360, 375, 390 and 414:
no overflow, no horizontal scroll.

---

## PR #22: Map-only map, You split from Settings, photos as a cover, floating nav

Branch: you-cover
Merged: 2026-12-28T04:20:52Z

Six commits. All client side, no migrations, nothing to db push.

The map is only the map. The list of who is near you came off it.
Home answers "who is near me" now, so the map answers "where" and
nothing else. Tapping a pin opens that person, event or business over
the map instead of in a panel beneath it.

Home scrolls again. Renaming Plaza to Home swapped the `plz` prefix
across the stylesheet, but the container class was `.plaza`, so
Home.css went on styling a class the component no longer rendered and
the height and overflow rules never landed.

Two pre-existing bugs in the overlay above the map. It is one ordered
flex row, and the location prompt had no order set, so it sorted ahead
of the avatar and pushed it onto its own line on top of the card
below. The prompt was also pinned at a hardcoded 118px, which assumed
nothing was ever above it, so it drew through the hidden note whenever
both had something to say.

The nav swaps Map and Chats. The map takes the raised circle, Chats
moves to an ordinary slot and keeps its unread count. Moving the badge
surfaced two more: the slot label rule clips with an ellipsis and was
cutting the count in half, and the paper plane pointed into the corner
the badge hangs off.

You splits from Settings. Who can see you, privacy, legal and account
move behind a gear in the header. What is left is ordered the way the
profile card reads, and gains a My posts section.

Posts get a device-local store. They had none, only a useState on
Home, so anything written there was lost on navigation. Deliberately
not a write path: who a post reaches and who may post are both still
open, and those answers decide a table and a read policy. Nothing
leaves the device and the screen says so.

Your photos become the cover of You. Full width across the top: one
large, two stacked, a count over the last for the rest, each tagged
public or kapits. Editing opens as a sheet. The editor no longer calls
useGallery itself, which would have given two copies of the list and
left the cover showing a stale order after a reorder. On a wide screen
the band takes the measure of the column under it rather than the
window.

The nav pill floats over the screens. The shell was cutting a strip
out of every screen to make room underneath, so the pill sat on a band
of bare page rather than over content. Screens run the full height now
and leave room for their own last row with --nav-clear, padding inside
the scroller rather than height taken out of the layout.

The root was measured with a 100svh floor, the small viewport, so when
mobile toolbars retracted the app kept the shorter height and the
bottom went with it. It is 100dvh.

The pill sits on the bottom edge. The gap was 14px plus the safe-area
inset, which is zero in a browser tab and about 34px installed. It is
max(8px, inset - 18px): the home indicator is a thin bar near the
bottom of that band, not a wall to stand behind.

The map pin still opens the carousel card. That is a different job.

---

## PR #21: Map-only map, You split from Settings, and photos as a cover

Branch: you-cover
Merged: 2026-12-27T16:21:24Z

Four changes to the shell and the You screen.

The map is only the map. The list of who is near you came off it:
Home answers "who is near me" now, so the map answers "where" and
nothing else. Tapping a pin opens that person, event or business over
the map instead of in a panel beneath it.

Home scrolls again. Renaming Plaza to Home swapped the `plz` prefix
across the stylesheet, but the container class was `.plaza`, so
Home.css went on styling a class the component no longer rendered and
the height and overflow rules never landed.

Two pre-existing bugs in the overlay above the map. It is one ordered
flex row, and the location prompt had no order set, so it sorted ahead
of the avatar and pushed it onto its own line on top of the card below.
The prompt was also pinned at a hardcoded 118px, which assumed nothing
was ever above it, so it drew through the hidden note whenever both had
something to say.

The nav swaps Map and Chats. The map takes the raised circle, Chats
moves to an ordinary slot and keeps its unread count. Moving the badge
surfaced two more: the slot label rule clips with an ellipsis and was
cutting the count in half, and the paper plane pointed into the corner
the badge hangs off, so it flies the other way now.

You splits from Settings. Who can see you, privacy, legal and account
move behind a gear in the header. What is left is ordered the way the
profile card reads, and gains a My posts section.

Posts get a device-local store. They had none, only a useState on Home,
so anything written there was lost on navigation. This is deliberately
not a write path: who a post reaches and who may post are both still
open, and those answers decide a table and a read policy. Nothing
leaves the device and the screen says so.

Your photos become the cover of You. They run the full width across the
top: one large, two stacked, a count over the last for the rest, each
tagged public or kapits. Editing opens as a sheet. On a wide screen the
band takes the measure of the column under it rather than the window.

The map pin still opens the carousel card. That is a different job.

---

## PR #20: Home, the nav, the profile card and notes

Branch: profile-home-nav
Merged: 2026-12-27T05:27:08Z

Nine commits covering the profile, the app shell and the landing screen. Four migrations, all already applied to production.

## What changed

**Where you're from** is now a province chosen from a list of 82 plus Metro Manila, with city or town as a separate field. One free text box was collecting provinces, regions and cities interchangeably, which split people from the same province into separate piles in the filter. Both fields are public.

**A photo gallery**, up to five. The first two are public and the last three open once you are kapits, and you pick which two by dragging them into place. The split is enforced in the database: `profile_photos` hides rows past the second from anyone who is not a kapit, the gallery bucket is private so a leaked path is not a readable URL, and reordering goes through one function rather than five updates.

**Tapping a person opens a real profile.** Full bleed photo carousel with the count down the right edge, avatar straddling the seam, name and bio on a panel of brand colour. Photos you have not earned are dark slides with a lock rather than blurred copies, because the server never sends those rows. Photos and the avatar both open full screen, which also swipes.

**Notes.** One line about right now, shown over your avatar, gone after twelve hours. Add, edit and delete on the You screen. The expiry is stored as a deadline rather than a countdown, so nothing has to run on a schedule and a restart cannot drift.

**The bio** goes from 160 to 300 characters, clamped to four lines with a Read more so it cannot push the Kapit button off a phone screen.

**The dragged sheet is gone.** It was three navigations stacked into one surface: drag up for depth, drag sideways for section, tap to cycle. The nav bar is back as a floating pill with five slots and Chats raised in the middle.

**Home is the landing screen.** What is on soon, who is around now, and the feed, in that order. The map is a tab of its own rather than the toll gate in front of everything. The feed is the bottom of home, not a destination, and writing a post opens a sheet over it.

**Search** on Home, Events and Chats, each searching its own thing. The map already had its own.

## Migrations

`20261224235000_city`, `20261224240000_profile_card`, `20261224250000_gallery_split`, `20261227030000_note`. All four are already on production.

## Worth checking after merge

1. Pick a province and type a town on You, reload, both stick
2. Add five photos, drag the last to the front, confirm the PUBLIC and KAPITS labels follow
3. Open someone you are not kapits with: two photos then a locked slide
4. Write a note, confirm the countdown, edit it and confirm the clock restarts
5. Every nav tab, and a typo'd URL, which now lands on Home instead of a white screen

## Not done

Posting has no write path. The composer keeps a post in memory until reload and says so on the sheet. A posts table, its rate limit and its reporting are a separate piece of work, and two questions need answering first: who can see a post, and whether anyone can post or only people with at least one kapit.

Chats search covers the thread list, which only carries the latest

---

## PR #19: The way out of a legal page is the You sheet

Branch: legal-back
Merged: 2026-12-24T22:01:31Z

Read the privacy policy, tap through to the terms, press back, and you
landed on the privacy policy. Two causes: the back button was nav(-1),
which walks browser history rather than leaving, and the link between the
two documents was a plain anchor, so every swap reloaded the whole app and
pushed another history entry. Four swaps meant four presses to get out.

Back now goes to /you from either document, however you got there, and the
swap is a replacing Link: no reload, no history.

One exception. The sign-up form links to both documents above the Create
account button, and sending a half-filled form to the You sheet would lose
it, so that link carries where it came from. The suspension screen does the
same, since a suspended person has no You sheet to go back to.

Second commit: Blocked people had two back controls stacked in the corner,
a Back to map and a Back to You. Counting them turned up the opposite
problem next door, where the moderation queue had no way out at all for a
moderator. The only Back was inside the branch shown to someone who is not
one, and the Shell has no nav behind it. Every full screen now has exactly
one.

---

## PR #18: Profile and Settings become one screen

Branch: you-sheet
Merged: 2026-12-24T21:39:46Z

Two screens with a hop between them, and the hop went both ways: Settings
had a row to the profile, the profile had a row back to Settings for
"privacy, blocking and premium". Nobody had the whole picture anywhere.

Worse, "Show me on the map" lived on both and they read from different
places: the profile wrote to the profiles row, Settings wrote to the device
store. So you could turn yourself on in one and still read "you're hidden"
in the other. Open to friends and open to dating had the same split. One
control each now, all writing to the profile.

One order: who you are, what you are here for, who can see you, then the
things you touch once. /profile and /settings both redirect, since people
bookmark and the app linked to them from several places.

The gear on the map is your own face. The You sheet is everything about you
now, and a gear is what you open when something is wrong. The visibility dot
stays on it.

The premium card is gone. It advertised seeing who viewed you, unlimited
kapits, boosted events and a "just landed" badge, none of which exist,
behind a button toggling a boolean that gated nothing. Unlimited kapits is
listed as deliberately rejected in the monetisation notes, so the app was
selling something already decided against.

Second commit fixes the desktop grid: everything that is not a section spans
the full width, and the photo note was not on that list, so it took a cell
of its own and pushed every section along by one.

---

## PR #17: Photo upload

Branch: photos
Merged: 2026-12-24T21:26:30Z

photo_url was read in six places and written in none, so every pin on the
map was a pair of initials and person-pins-as-faces had never existed.

A public avatars bucket, resized in the browser to a 1024px square JPEG at
0.85 and capped at two megabytes, so anything arriving at the cap did not
come through our code. EXIF rotation applied, so a sideways photo does not
arrive sideways.

photo_url has to point at our own storage in the person's own folder, by a
check constraint against the row's own id. The own-profile policy grants
update on the whole row, so without it anyone could point their photo at a
tracking pixel collecting the IP of everyone who opens the map. That ruled
out something the app already did: handle_new_user copied the OAuth
provider's avatar, which did exactly that to Google. Provider avatars are
no longer copied.

Upload, then move the column, then delete the old file, so a failure
anywhere leaves a profile pointing at a photo that is really there.

One Avatar component replaced six implementations of initials that
disagreed with each other, and falls back to initials when a photo 404s.

A moderator can remove a photo without suspending the account.

Verified against Postgres 16 with RLS on: the constraint against a foreign
host, a Google avatar URL and another person's folder; the bucket's flags
and types with SVG deliberately absent; the storage policies; and the
moderator path with its log.

---

## PR #16: Rate limits, and a captcha in front of them

Branch: rate-limits
Merged: 2026-12-24T19:27:28Z

The calendar said "rate limiting on signup: nothing stops scripted account creation", and signup is only half of it. Stopping accounts being made is a captcha's job, before Postgres ever hears about it. Making an account that did get made worth very little is the database's job, and it is the half that still works when the captcha is beaten.

Both halves are here.

Postgres. Limits on the things a script wants at volume: kapits and messages per hour, events and reports per day. The first hour of an account's life is tighter, because a real person who just joined sends a handful of messages and a script sends a thousand. profiles gained a created_at to make that askable, backfilled from auth.users, which has known it all along.

The counts come from the tables themselves rather than a counter table. kapits, messages, events and reports all carry a timestamp already, a counter would be a second source of truth, and at these volumes the index scan is nothing.

require_standing gains the count, keyed off which table fired it, so there is still one function deciding whether a write may happen. Reports get their own trigger: they are not gated by standing, because a suspended person must still be able to protect themselves, but mass-reporting one person is itself a way to attack them, so they are counted. Blocks are never limited. Someone being swarmed by several accounts is exactly the person who needs to block quickly.

The numbers are judgement, not measurement. Revisit them once the beta has produced real ones, and expect the first-hour message limit to be the one that annoys a real person first.

Cloudflare Turnstile on sign-up, sign-in and password reset. Inert without VITE_TURNSTILE_SITE_KEY, the same way the OAuth buttons are inert without VITE_AUTH_PROVIDERS: a half-configured captcha that blocks sign-in is worse than none, and local development should not need one. If the widget fails to load the token stays null and Supabase refuses the request, which is the right way round; failing open would make it decorative. Tokens are single use, so a failed attempt resets the widget, or the second try fails for a reason that has nothing to do with the password.

Supabase checks the token server-side only once Bot and Abuse Protection is turned on for the project. Until then the widget collects a token nobody reads, which is why the README says to set the two together.

Verified against a real Postgres 16 with RLS on, as role authenticated: the first-hour ceiling and the settled one, the window rolling over, messages, events, reports, blocking staying unlimited, and a suspended account still refused well under every limit. The age gate and moderation suites were re-run after require_standing changed and both still pass.

---

## PR #15: Moderation: a queue, suspension, and one gate for both

Branch: moderation
Merged: 2026-12-24T19:20:14Z

reports had an insert policy and no select policy, so the table was write-only. Nobody could read a report, including the person who has to act on one. The terms of service now promise reports are read and acted on, so this is the half that makes that true.

A moderator is a boolean on a profile, set by hand in the SQL editor. One person runs kAppit; a roles table would be ceremony around a flag. There is no UI to grant it on purpose.

Suspension is a timestamp on the profile, enforced by the same before-insert trigger that enforces the age gate. require_adult becomes require_standing and answers the whole question rather than half of it, so there is one place where "may this person reach another person" is decided and nothing to forget when the next write path lands. Blocks and reports stay ungated: someone suspended for harassing a person can still be reported by them, and someone suspended wrongly can still protect themselves.

Suspending someone deletes their future tables, which releases the seats with them, and their kapits and seats. Messages already sent stay, because the person who received them may need them for a report.

The queue is grouped by person first. Three reports about one person is a different thing from three reports about three people, and a flat list of rows hides exactly that.

A moderator can read the messages of a reported conversation and of no other. The privacy policy says we read specific messages when a report makes it necessary, so reported_thread() enforces that in SQL rather than trusting the screen to be careful. A moderator reading the messages table directly still gets nothing.

Every action is written to moderation_actions, which has a read policy and no insert policy: the rows come from the functions, so history cannot be hand-written. The terms promise an appeal, and an appeal needs something to appeal against.

Two locks, both because the own-profile policy grants update on the whole row: a suspended person cannot clear their own suspension, and nobody can make themselves a moderator.

A suspended person is told why, and told how to appeal.

Verified against a real Postgres 16 with RLS on, as role authenticated: 40 assertions covering who can read the queue, who can act, self and moderator suspension refused, the four write paths, blocks and reports staying open, map and event visibility, both locks, the action log, the thread read and its limits, and resolving. The 29 age gate assertions were re-run after the trigger was replaced and still pass.

---

## PR #14: A privacy policy, terms of service, and three things they caught

Branch: legal
Merged: 2026-12-24T19:15:40Z

Both documents live at /privacy and /terms, outside the Shell, so they are readable signed out and before the age gate. You cannot agree to terms you are not allowed to open, and someone who fails the age check still has a right to read the privacy policy.

Written from the schema rather than from a template, so they describe what kAppit actually does: exact positions stored and overwritten with no trail, a 200 to 400 metre offset that protects you from other users and not from the operator, event addresses released only to confirmed guests, messages that are not end-to-end encrypted, no analytics and no trackers anywhere in the app. Scoped for CCPA and GDPR both, because the day someone in Milan signs up the second one applies and retrofitting is worse than writing it now.

Writing them turned up three places where the app claimed something untrue, and the fix for each is here:

  "Verified" claimed ID had been checked. The filter switch was
  subtitled "Hosts and members with ID on file" and the event safety
  line read "Verified hosts have ID on file". No ID is collected
  anywhere and nothing sets is_verified, so the badge meant nothing and
  the filter hid everyone. That claim sat on the screen where someone
  decides whether to go to a stranger's house. The switch is gone and
  the safety line now says kAppit does not check anyone's identity.

  The Legal section in Settings had four rows that did nothing. Two of
  them now open the documents; community guidelines and safety tips are
  gone until they exist.

  "Delete account" was a dead row, and a privacy policy was about to
  promise a button that is not there. The row and both documents now say
  deletion is by email within 30 days, which is the truth and still
  satisfies the right. A real button is worth scheduling.

Prose.tsx renders the markdown: headings, paragraphs, bullets, bold and links, about eighty lines. A markdown library is 40 kB into a bundle that is already too big, for a vocabulary of six things.

These are a careful draft by someone who is not a lawyer. The bracketed placeholders are yours to fill, and a lawyer should read both before beta opens.

---

## PR #13: An age gate at the door

Branch: age-gate
Merged: 2026-12-24T17:58:18Z

kAppit shows roughly where people are, lets a stranger send a message, and invites people into each other's homes. It also has a dating layer. There was no age check anywhere.

The only age field was birth_year, asked of people who opted into dating, and its constraint compared years: born in December, you got in eleven months early. Anyone who did not tick dating was never asked at all.

The gate goes at the door rather than on the dating layer, because the risk is a fifteen year old on a map of adult strangers whether or not they ticked a box.

Four layers, because a form is not a gate:

  handle_new_user refuses an under-18 signup, and raises, so the insert
  into auth.users rolls back with it and no half-made account is left.

  birth_date null means nobody has answered: OAuth, which never passes
  through our form, and every account older than this commit. They
  answer through set_birth_date() before they reach anyone.

  A before-insert trigger on kapits, rsvps, events and messages.
  Triggers fire inside security definer functions, which RLS does not,
  so there is no path around it and none to forget when the next write
  path lands. Blocks and reports are deliberately left ungated: a safety
  action should never wait on paperwork.

  birth_date is locked once answered. The own-profile policy grants
  update on the whole row, so without the lock a refused signup could
  write itself a different date.

birth_year becomes a generated column, so the dating layer keeps reading the column it already reads and the two can no longer disagree. The age it serves is now counted from the full date instead of by subtracting years, which was reading a year high for most of the year.

The form says nothing about eighteen before the question is answered. Naming the threshold first tells a fifteen year old which year to type.

Verified against a real Postgres 16 with RLS on, as role authenticated: 29 assertions covering the signup boundary to the day, the one-day-short case the old check let through, the OAuth path, the lock, all four triggers, blocks staying ungated, map visibility, and the derived fields.

---

## PR #12: Brand

Branch: brand
Merged: 2026-12-24T06:47:22Z

Two commits: the symbol, then the wordmark.

## One mark

The repo carried four symbols. The browser tab showed the hug mark, a home
screen showed Kap driving a jeepney, `public/brand` held a jeepney icon nothing
referenced, and `public/favicon.svg` was a lightning bolt in `#863bff`, a purple
that is not in the palette, left over from a starter template.

The hug mark is the symbol now, at every size. Kap goes back to onboarding,
empty states, success and marketing. An app icon is the most persistent surface
there is and Kap's whole value is that he is scarce.

`mark.svg` was 8,440 bytes, almost all C2PA metadata. It is 447 bytes now.
Icons regenerate from `icon-source.svg` with the mark inside the inner 80%, so
Android's maskable crop cannot clip it, and the manifest declares them maskable.

The design system artifact was the root cause: `assets/Logos/README.md` said the
ube tile was the app icon and `assets/Kap/README.md` said Kap driving was. Both
have been corrected.

## One wordmark

It was three lines of CSS, which meant the logo was one failed font request away
from rendering in Helvetica, and there was no file to hand anyone who needed it
outside the app.

Figtree 800 at `-.035em`, converted to outlines:

| file | use |
| --- | --- |
| `wordmark.svg` | ink + ube, on linen or white |
| `wordmark-light.svg` | linen + ube, on ink |
| `wordmark-on-ube.svg` | linen + flan |
| `wordmark-ink.svg` | one colour, for print |
| `lockup-h.svg` | mark and wordmark, the default |
| `lockup-stacked.svg` | for square spaces |

The ube case is worth writing down. Every spec for this brand said App is ube,
full stop, which on a ube field renders the word as `k it` with a gap in the
middle. It turns flan there.

The CSS form stays for inside the app, with a comment saying which file to reach
for and when.

---

## PR #11: Blocks, reports and the sabit list reach the database

Branch: safety-sabit
Merged: 2026-12-24T06:20:48Z

The last three localStorage stores on the write-path list. With this merged,
nothing in the app pretends to save something it doesn't.

Most of the server side already existed and the client never called it: blocks,
reports and their policies shipped in the baseline, and `take_seat` has put
people on the waitlist since the seats migration. Three things were missing.

**`blocked_people`.** `public_profiles` excludes anyone `blocked_with()` is
true for, which is the point of it, and it means a blocked person is invisible
in every view the client reads. The Blocked screen could list ids and nothing
else: no name, no region, nothing to recognise them by. A list of UUIDs is not
a list you can undo a mistake from.

**`my_seats.place`.** Someone on a waitlist was told they were on it and
nothing more, with no way to tell next from twelfth.

**`set_sabit_open`.** The host policy already allowed the update, but a
non-host's update matches no rows and succeeds silently, so the toggle moved on
screen and the list stayed shut with nothing said anywhere.

Reports are filed and never read back — the policy allows an insert and no
select at all, including of your own. The thank-you screen is deliberately not
conditional on the write: a report that fails to send is still a person who has
told us something, and making them say it twice is the wrong way round.

## Also fixes a phone-only bug found while testing

At phone width, a card open at peek put the sheet header, and with it the ···
safety menu, exactly where the map controls sit, and the controls won the hit
test. **Report and block were unreachable on a phone.** Desktop was unaffected.
The controls now stand down whenever a card is open.

## Verified

- 32 new assertions against Postgres 16 as role `authenticated` with RLS on,
  plus the kapits and messages suites re-run because this redefines `my_seats`.
  114 total, all green.
- Browser checks at 390px and 1300px: block, the Blocked screen, unblock, no
  console errors, no overflow.
- Patch verified against a clean worktree from `7fd481f`.

---

## PR #10: A short thread sits on the compose box, not under the header

Branch: chat-bottom
Merged: 2026-12-24T06:20:28Z

A thread with one or two messages hung from the top of the pane with empty
space beneath it, which reads as a page that failed to load rather than a
conversation. Every chat app stacks from the bottom.

Done with an auto top margin on the first bubble rather than
`justify-content: flex-end`. flex-end on a scrolling box clips the top of the
content once it overflows and the start of the thread becomes unreachable. An
auto margin resolves to zero when there is no free space, so a long thread
scrolls normally and a short one is pushed down.

Measured both: a one-message thread sits 20px off the compose box, and a
forty-message one still scrolls to scrollTop 0 with the first bubble whole.

---

## PR #9: Catch up: kapits and messages reach the database

Branch: catchup
Merged: 2026-12-24T05:49:08Z

Two sessions in one branch: the kapits write path and the messages write path.

## Security fix

`conversations` was the one table in the schema with row-level security never
enabled. The messages policy hid message bodies correctly, but the conversations
row itself was open: any signed-in user could read every thread row, and run
`delete from conversations` with no where clause to remove every thread in the
app, cascading away every message. Verified against a local Postgres before and
after. RLS is now on with a members-only read policy, and no insert, update or
delete policy at all — threads are created by `open_dm` and `event_thread`,
which is where the rules live.

## Kapits

A kapit is now a request the other person answers, not something you do to them.

- `send_kapit` asks, or accepts if they asked you first
- `decide_kapit` is their answer
- `my_kapits` and `kapit_requests` are what the client reads

A decline is never reported to the sender as a decline. `my_kapits` hands it back
as still pending while the decliner's queue clears, so saying no stays private
and tapping again cannot reset it.

Requests get a section above both chat lists, including the empty state, since
unlike a seat there is no event of yours to find them on.

## Messages

Threads live in Postgres, with three tiers enforced where the client cannot route
around them:

| who | what they get |
| --- | --- |
| confirmed seat at an event | the event thread, no limit |
| mutual kapit | unlimited, both ways |
| a stranger | exactly one message, then nothing until they answer |

The third is the point: kAppit cannot be used to type repeatedly at someone who
has not replied. Answering, or kapiting back, lifts it permanently.

`send_message` exists so a refusal arrives as a sentence rather than as
"new row violates row-level security policy for table messages".

Blocking deletes the DM and its messages. The event thread survives: it belongs
to the table, not to the pair.

## Refactor

`Chats.tsx` and `ChatsBoard.tsx` each sorted, filtered and titled the thread list
themselves. Both now render `ChatRow` from `useChatRows`, which is what let them
reach the database without the wiring being written twice. Closes the duplication
behind the `.crow` / `.hcrow` collision.

## Verified

- 82 assertions against Postgres 16 as role `authenticated` with RLS on: 36 for
  kapits, 46 for messages. Covers the one-message limit, the door opening on
  reply, unread counts, seats gating event threads, and blocking taking the DM
  while leaving the event thread.
- Browser checks at 390px and 1300px: no console errors, no horizontal overflow,
  seed mode unchanged.
- Patch verified against a clean worktree from `bd2bde3` before sending.

## Not yet done

Not tested with two real accounts against the live project. That is the next step.

Also fixes a `useState` after an early return in `Feed.tsx`.

---

## PR #8: Events, seats, and the host's say over both

Branch: backend
Merged: 2026-12-16T18:11:26Z

Hosting writes to the database through create_event: the browser sends plain
fields and never a coordinate, the event takes the host's position, and the
trigger jitters it, so a meal inherits the host's privacy band.

All seven categories can be hosted, not just food share. One form, with the
wording changing per type.

Seats settle the contradiction between the schema and the UI. rsvp_status
already defaulted to pending while the client seated people instantly. The host
now chooses per event via open_to_everyone: Anyone confirms on the spot, I'll
approve holds the request until they say yes. This matters because
event_address() releases the address only to confirmed guests.

Requests appear on the host's own event, with accept and decline. No
notifications and no pending screen.

Fixes: the event card printed the host's raw UUID; the Area hint claimed
200-400m regardless of the host's actual privacy band; the host saw a Sakay na
button on their own table; an empty Tonight board invited you to set a table
and gave you no way to do it.

Still on localStorage: the sabit list, kapits, messages.

---

## PR #7: Track the database with migrations

Branch: backend
Merged: 2026-12-16T17:44:35Z

Supabase CLI pinned as a dev dependency, project linked, and the live database
captured as a baseline migration marked already-applied.

Schema changes now go through a migration file and supabase db push, not the
dashboard SQL editor. No Docker required for push.

schema.sql is superseded and marked as such. supabase/migrations/ is the record
of what is actually deployed.

This is the fix for the drift that bit on 11 December: a patch failed to apply
while its commit message said it had, and the map read seed data for four days.

---

## PR #6: The map reads live data and your profile writes to it

Branch: backend
Merged: 2026-12-16T17:05:34Z

The map now reads public_profiles, public_events and public_businesses instead of
the bundled seed. Seed stays as the fallback when no Supabase keys are configured,
so the demo build still works offline. The board says what it's doing: loading,
the error if the fetch fails, or an honest empty state.

Profile writes to the profiles row instead of localStorage. Debounced so typing
doesn't fire a write per keystroke.

Your pin: the browser never writes exact_location. It calls set_my_location with
two numbers, which validates them and writes only to the caller's own row; the
trigger jitters it on the way in. So a true coordinate leaves the browser once,
to one row, and approx_location is never client-supplied. Writes are throttled
to 100 m or five minutes, and stop entirely when you hide yourself.

26 real South Bay businesses in supabase/seed_businesses.sql.

Two bugs fixed along the way:
- The eye on the map wrote to localStorage while Profile wrote to the database,
  so a signed-in user could hide themselves and stay visible to everyone else.
  Both now go through useMapPrefs.
- privacy_band wasn't on the profiles_approx trigger's column list, so widening
  your band changed the number without moving your pin.

Known limits: businesses are fetched unbounded. Events, seats, kapits, messages
and blocks still write to localStorage.

---

## PR #5: Sign in, profiles on signup, and the map reads from Supabase

Branch: backend
Merged: 2026-12-11T23:14:29Z

Email and password sign-in, with OAuth providers appearing as they're configured
via VITE_AUTH_PROVIDERS. Browsing stays open; kapit, seats and messages send you
to sign in first.

A trigger on auth.users creates the matching profiles row, taking the name from the
provider's metadata, then the email local part, then "Kababayan". Never overwrites.

The map reads public_profiles, public_events and public_businesses. The bundled seed
stays as the fallback when no keys are configured, so the demo build works offline.

26 real South Bay businesses in supabase/seed_businesses.sql.

Known limits: businesses are fetched unbounded, fine at 26 and wrong at scale.
Profile still writes only to localStorage, so nobody can put themselves on the map yet.

---

## PR #4: Blocking and reporting

Branch: safety
Merged: 2026-12-11T22:14:48Z

A ··· menu on every detail view and thread header.

Blocking is silent and tears the relationship down rather than hiding it: the
person's pin leaves the map, their events leave Tonight and the boards, the kapit
is dropped, any seat held at their table is released, and threads with them are
deleted. A kapit you can't see is still a kapit.

Businesses are reportable but not blockable; they have no owner in the model.
Blocking from an event lands on the host.

Reporting takes one of six reasons plus an optional note. "Also block" pre-ticks
for harassment, impersonation, scams and safety concerns, but stays a checkbox.
Reports are stored under kappit.reports in the shape the Supabase table will take.

Settings > Blocked people is a real screen now, with unblock.

Known limit: this is a local filter. It hides them from you, but cannot stop them
seeing you. Symmetry lands with the RLS policies.

---

## PR #3: The handrail becomes the navigation

Branch: handrail-nav
Merged: 2026-12-11T21:59:48Z

The tab bar is gone. The handrail is now the navigation.

The sheet has three detents (peek, half, full) and three stops: Near me, Tonight, Chats.
Tap the grip to cycle through the detents, or drag it: vertical for depth, horizontal to
change stop.

Near me is the old list, unchanged.

Tonight is new: events for the next seven days hung off a clock rail and broken by day,
with a seats line that reads "Full · sabit list open" when the host has opened one.

Chats is the thread list inline. Reading a thread is still the full screen.

Map changes:
- The map controls retract when the sheet covers the map, and come back when it drops.
- One pin for you, not two. MapLibre no longer draws your true location, because a real
  dot beside the offset pin gives away exactly what the offset hides.

Every full screen now has a way back to the map, since the tab bar used to be that exit.
Profile sits behind a Settings row until Profile and Settings merge into the You sheet.

Feed is temporarily unrouted. Its posts fold into the Near me board in a later pass.

---

## PR #2: Map privacy controls

Branch: map-privacy
Merged: 2026-12-11T21:34:32Z

Eye to hide yourself, pin-privacy scale, your own pin on the map.

---

## PR #1: Map filters, the dating layer, and the host-controlled sabit list

Branch: map-filters
Merged: 2026-11-29T18:33:02Z



---

