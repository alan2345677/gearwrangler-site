# The Handbook (log into your expedition): setting up the real version

The logged-in side of the Handbook ("Log into your expedition") runs on **Supabase**, a free hosted database with sign-in built in. Until `trip.js` has your Supabase details, the site keeps showing the demo.

About 15 minutes, once.

## 1. Create the project

1. Go to https://supabase.com and sign up (free plan).
2. Click **New project**.
   - **Name:** `gear-wrangler`
   - **Database password:** click Generate and save it in your password manager. You won't need it day to day.
   - **Region:** East US.
3. Wait a minute or two while it's built.

## 2. Set up the database

1. In the left sidebar, open **SQL Editor**.
2. Click **New query**. Paste in all of [`supabase/setup.sql`](supabase/setup.sql), then click **Run**.
   - You should see **Setup done**.
3. Click **New query** again. Paste in all of [`supabase/check.sql`](supabase/check.sql), then click **Run**.
   - You should see **All checks passed**. It tries 194 things people should and shouldn't be able to do, using made-up people, then deletes them.
   - If you see an error instead, copy it and send it to Claude.

## 3. Sign-in settings

Open **Authentication** in the sidebar.

1. **Sign In / Providers → Email:**
   - Turn **off** "Confirm email". Invites go out from your school email, so people can make an account and start right away.
   - Set the minimum password length to **8**.
   - Click Save.
2. **URL Configuration:**
   - **Site URL:** `https://wlvhandbook.com`
   - **Redirect URLs:** add `https://wlvhandbook.com/**` and `https://www.wlvhandbook.com/**`. Keep `https://gearwrangler-site.vercel.app/**`, since that address still works, plus any preview link Claude gives you (it ends in `.vercel.app`), followed by `/**`.
   - These are the pages a password-reset email is allowed to send people back to.

The only email the site sends is "Forgot password?". Supabase's free sender handles a few per hour, which is plenty for that.

## 4. Make yourself a super admin

Super admins manage trips on the site itself: **Log into your expedition → Manage trips** (or the **Admin** button once you're on a trip). They can add trips, including ones that aren't on the public expedition list, change any trip's codes and dates, and add or remove other admins. They see each trip's codes and head counts. To see a trip's people, gear, flights, and messages, they click **Join** on that trip (or **Join all current trips**). They then show up in that trip's crew as **WLV admin**, with the same access as its staff, and can **Leave** it again from Manage trips. Anyone on more than one trip gets a **Switch trip** button.

The first admin has to be added here, by hand:

1. Create your account on the site (Log into your expedition → Create an account).
2. In **SQL Editor → New query**, paste this with your email, then click **Run**:

   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
   ```

   It should say **INSERT 0 1**. If it says **INSERT 0 0**, the email doesn't match an account.
3. Sign out and back in on the site. You'll see **Manage trips**.

After that, add WLV staff from **Manage trips → Add an admin**. They need to create an account first.

## 5. Add your first trip

In **Manage trips**, click **Add a trip**. Pick the expedition (or "Not on the list" to type one in), set the dates, and keep the codes it suggests or type your own.

You can still do it here instead: run [`supabase/add-trip.sql`](supabase/add-trip.sql), or use **Table Editor → trips → Insert row**.

## 6. Send Claude two things

Open **Project Settings → API Keys** (or **Data API**) and copy:

- the **Project URL**, like `https://abcdefgh.supabase.co`
- the **public key**, labeled `anon` or `publishable`

That key is meant to be public, since the database rules decide who sees what. **Never share** the `service_role` or `secret` key.

## Updating the database

Whenever the site gains a feature that needs the database, run the two files again. Last needed in December 2026, for photos, gear lists, View as participant, turning sections off, and base layers and rain pants in gear lists.

Until you do this, the newest buttons show "The database needs updating".

1. **SQL Editor → New query:** paste all of [`supabase/setup.sql`](supabase/setup.sql) and click **Run**. You should see **Setup done**. It's safe to re-run, and your trips, people, and messages stay as they are.
2. **New query:** paste all of [`supabase/check.sql`](supabase/check.sql) and click **Run**. You should see **All checks passed**.
3. Optional: open **Storage** in the sidebar. There's now a bucket called `trip-photos`.

## Photos, gear lists, and seeing what participants see

All three are for super admins, from **Manage trips**:

- **Photo:** upload a photo for a trip. It becomes the background of the trip's page and its join screen, in place of the site's photo for that expedition. Big photos are shrunk before upload. Photos are stored in the public `trip-photos` bucket: anyone with a photo's link can open it, but only super admins can upload, replace, or delete one. Add a credit if the photo isn't yours. **Use the site's photo** (or **Remove photo**) deletes the upload.
- **Gear list:** choose which gear the site checks for this trip (sleeping bag, pad, backpack, rain jacket, footwear, headlamp), the conditions it checks against (coldest night, nights, terrain, rain, headlamp use), a note, and a **Packing list** of everything else, one item per line, written as `Item (amount): notes`. The site doesn't check packing list items: each participant says what they're bringing and can add a photo, and staff see it in Gear check. **LGST-2600 Harpers Ferry (Spring 2027)** fills in that course's list (rain jacket, rain pants, base layers, and headlamp checked; 25 packing list items). It starts from the site's estimate. It applies to that trip only: its participants see it in My gear and Trip info, and its staff check gear against it. The public expedition finder still shows the estimate. **Go back to the estimate** deletes the trip's own list.
- **View as participant:** on a trip you've joined, click **View as participant** (in Manage trips or at the top of the trip). Pick a participant, or "Someone who just joined", and you'll see the trip exactly as they do: their gear, staff check, 1-1, private messages, and only the flights shared with them. It's read-only: nothing you click changes anything, and they aren't told. Click **Exit preview** to go back.

## Turning off 1-1s or Travel for a trip

Some trips don't need every section. A trip's **Venture Fellows** can turn off **1-1s** (booking a call before the trip) and **Travel** (flights, and sharing them with the crew) in **Trip info → Sections for this trip**. Super admins can do it there or from **Manage trips → Sections**, without joining the trip. Guides and participants can't.

A section that's off disappears for everyone on the trip: its tab, and its reminders on Home. Nothing is deleted: turn it back on and people's flights and 1-1 times are still there.

## Participants' gear

Each participant adds their gear inside their expedition, in **My expedition → My gear**. It's saved with that trip only, separate from GearWrangler's own **My gear** (which stays in their browser for planning). For each item on the trip's list they can:

- **Type its name.** Matches from GearWrangler's list appear as they type, each saying whether it's good for this trip. If it isn't in the list, they save it as typed, with the number from the tag if they know it (like a sleeping bag's comfort rating), so the site can check it. Without a number, it's marked **?** for staff to check from the photos.
- **Add photos** of the gear and its tag (below).
- **Packing list items** (anything else on the trip's gear list): a checklist. They tick each item off once they have it, and can also type what they're bringing or add a photo (either one ticks it off). Staff see what's ticked, typed, and photographed. The site doesn't rate these.
- **Shop.** This opens GearWrangler's Shop set to this trip's conditions. What they pick is saved to the trip, and they're taken back to it.
- **Rent it from WLV.** Sleeping bags, sleeping pads, backpacks, and headlamps (when the trip's list includes them) have an **I'm renting this from WLV** box. Ticked, the item counts as covered, with no photos or staff check. Unticked, they add their own and staff check it like anything else.

If someone already planned gear in GearWrangler's My gear, their trip offers a one-time **Copy them to this trip**. After that, the two don't affect each other.

## Staff gear checks, item by item

In **Gear check**, staff open a participant and check each item, both the gear the site rates and the packing list. They mark each one **OK**, or **Needs a fix** with a note the participant sees. **Mark everything OK** does the rest in one click, and there's room for one note about the whole list. Each item's check shows who made it.

The person's status follows from the items: **Verified** when every item is OK, **Changes requested** if any needs a fix, **Changed since checked** if they changed an item (or its photos) after it was checked, and otherwise **Checked 5 of 30**. Only the items they changed need another look. Shop stays on the gear GearWrangler rates; packing list items have none.

Rented items aren't checked. The top of **Gear check** has a **Renting from WLV** card with how many of each item to bring and who's renting, and each person's line shows how many they're renting.

## Photos of gear and tags

In **My gear**, participants can add two photos for each piece of gear the site checks (one of the gear and one of its tag) and one photo for each packing list item. The tag is the label with the model, size, or temperature rating. Their staff see the photos in **Gear check**, under that person, and can tap one to open it full size. The Gear check list also says how many photos each person has added.

The photos are private. They're kept in the **gear-photos** storage bucket, which isn't public: only the participant and their trip's staff (Venture Fellows, guides, and admins on the trip) can open them, through links that stop working after an hour. Only the participant can add, replace, or remove their own. Photos are shrunk to at most 2000 pixels before upload.

Removing someone from a trip doesn't delete their photos. To clear them, delete their folder in **Storage → gear-photos → (trip id)**. Deleting a trip: also delete its folder there.

## The trip board: anonymous posts and what's new

- **Anonymous posts.** Under the trip board's message box, participants can tick **Post anonymously**. Everyone on the trip, staff included, sees "Anonymous". Super admins on that trip also see a purple **Admins only: (name)** tag on the post, except while previewing as a participant. The author's name is kept in a separate table (`message_authors`) that nobody can read directly; only super admins get names from it. Staff can still delete an anonymous post, like any participant's. Staff can't post anonymously.
- **What's new.** The Messages tab shows a count of trip board posts you haven't seen yet, and the trip's Home page says "N new". This is remembered per browser.
- **Emails.** Once set up (next section), everyone on a trip gets an email when someone posts on its trip board, apart from the person who posted. Each person can untick **Email me when someone posts here** at the top of the trip board. Private messages are never emailed.

## Emails about new trip board posts

The site doesn't send email by itself, so this uses [Resend](https://resend.com), an email service. Its free plan sends up to 100 emails a day and 3,000 a month; one post on a 15-person trip is 14 emails. You set this up once, and it takes about 20 minutes. Until it's done, everything else works and no emails go out.

1. **Make a Resend account** at resend.com.
2. **Verify wlvhandbook.com.** In Resend, go to **Domains → Add domain** and enter `wlvhandbook.com`. Resend shows a few DNS records. Add them wherever the domain's DNS is managed (if the domain was bought through Vercel: Vercel → your account → **Domains → wlvhandbook.com → DNS Records**). Then click **Verify** in Resend. It can take a few minutes to an hour.
3. **Make an API key.** In Resend: **API Keys → Create API key**, with **Sending access**. Copy it (it starts with `re_`).
4. **Add the function.** In Supabase: **Edge Functions → Deploy a new function → Via Editor**. Name it `board-notify`. Replace the sample code with everything in `supabase/functions/board-notify/index.ts` from this repository, then click **Deploy**.
5. **Add its secrets.** In Supabase: **Edge Functions → Secrets**. Add:
   - `RESEND_API_KEY`: the key from step 3.
   - `NOTIFY_FROM`: `WLV Handbook <handbook@wlvhandbook.com>`. Any address at the domain you verified works; nobody needs to receive mail there.
6. **Call it when someone posts.** In Supabase: **Database → Webhooks → Create a new hook** (if asked, enable webhooks first).
   - Name: `board-notify`.
   - Table: `messages`. Events: **Insert** only.
   - Type: **Supabase Edge Functions**, then pick `board-notify`. Method **POST**.
   - Under HTTP Headers, click **Add auth header with service key**.
   - Click **Create webhook**.
7. **Try it.** Post on a trip board you're on, from another account on the same trip, and check your inbox (and spam folder). If nothing arrives, open **Edge Functions → board-notify → Logs** in Supabase, or **Emails** in Resend.

The function asks the database who to email, and the database answers only once per post and only for trip board posts under an hour old. So nothing is sent twice, and private messages are never sent. Emails go to each person separately, so nobody sees the others' addresses.

## Program dashboard

Venture Fellows, guides, and super admins have a **Program dashboard**. Open it from the card on a trip's Home page (staff only), the **Dashboard** button on **Switch trip**, or **Program dashboard** in **Manage trips**.

- **Staff** (Venture Fellows and guides) see only the trips they're staff on.
- **Super admins** see every trip, including ones they haven't joined. For those they get the numbers and names, but to open the trip they join it from Manage trips.

At the top are totals for upcoming trips: participants, gear verified, people with no gear yet, and how many of each item people are renting from WLV. Each trip then shows a bar of where its participants stand on gear (verified, changed since checked, to check, changes requested, no gear yet), the crew size, packing lists finished, flights added, 1-1s booked (if those sections are on), rentals, trip board posts, and who's behind on gear. Ended trips are listed last.

## Before launch

A checklist for going live with a new group (for example LGST-2600):

1. **Database up to date.** Run `supabase/setup.sql`, then `supabase/check.sql`. It should say **All checks passed**.
2. **Sign-in links point at the real site.** Supabase → **Authentication → URL Configuration**: Site URL `https://wlvhandbook.com`, and Redirect URLs include `https://wlvhandbook.com/**` and `https://www.wlvhandbook.com/**`.
3. **Remove test people.** For each trip: Manage trips → **People** → **Remove** anyone who was only testing (like "Test Case"). Then delete their accounts in **Authentication → Users** if they won't be back.
4. **Fresh codes.** If the trip's codes were shared during testing, click **Change codes or dates** → **New** for both, and Save. People already on the trip stay on it.
5. **Trip details.** Check the trip's title and dates (**Change codes or dates**), **Gear list** (with its note for the crew and packing list), **Photo**, and **Sections** (turn off 1-1s or Travel if this trip doesn't use them).
6. **Trip info.** Join the trip (or open it), go to **Trip info**, and fill in where and when to meet.
7. **Try it as a participant.** Manage trips → **View as participant**, and click through each tab.
8. **Board emails** (optional). Set up "Emails about new trip board posts" below, then post a test message and check that it arrives.
9. **Send the invite.** Manage trips → **Copy invite link**, and send it with the participant code. Send the staff code only to Venture Fellows and guides.

## Day to day

- **New trip:** Manage trips → Add a trip.
- **Code leaked:** Manage trips → Change codes or dates → New. People already on the trip stay on it; the old code stops working.
- **New admin:** Manage trips → Add an admin. **Remove one:** the Remove button next to them. Nobody can remove themselves, so there's always at least one admin.
- **Who's on a trip:** Manage trips → the trip's **People** button. It works whether or not you've joined the trip.
- **Remove someone from a trip:** Manage trips → **People** → **Remove** next to them. (On a trip you've joined, Crew → **Manage** → Remove also works.) Their gear, flights, 1-1, and private messages on that trip are deleted; their trip board posts stay. They can rejoin with the code, so change the codes too if they shouldn't.
- **Delete someone's account entirely** (for example a test account): first remove them from each trip as above, then in Supabase go to **Authentication → Users**, find their email, and choose **Delete user**.
- **Delete a trip:** Manage trips → the trip's **Change codes or dates** → **Delete trip** at the bottom, then type DELETE. Its people, gear lists, flights, 1-1s, and messages are deleted with it, and it can't be undone. Photos stay in Storage: if it had its own photo, delete its folder in **Storage → trip-photos**, and its folder in **Storage → gear-photos**.
- **Someone forgot their password:** they click "Forgot password?" on the sign-in screen.

## What the rules guarantee

These rules are enforced by the database, so nobody can get around them from their browser:

- You see a trip only after entering its code.
- Staff codes are checked on the server and never sent to participants.
- Participants see their crew's names, not each other's gear, staff checks, or 1-1s.
- Private messages are visible only to that participant and the trip's staff.
- You can edit or delete your own messages, and nobody else's. Edited messages say "edited".
- Anonymous trip board posts: only participants can make them, only the author and super admins on the trip can tell who wrote one, and only the author can edit it.
- Only the board-notify function (using the service role key) can get a trip's email addresses, and only for a new trip board post.
- The program dashboard shows staff only the trips they're staff on. Super admins see every trip.
- Only a trip's own staff can check gear, and each item's check is signed with the real name of whoever made it.
- Flights: you always see your own, and your trip's staff see everyone's. The rest of the crew sees yours only if you tick "Show my flights to my crew".
- Only a trip's own staff can change its Trip info (meeting point, airport, notes), and the edit is signed with their name.
- After 10 wrong codes in an hour, that account can't try more codes until the hour is up.
- Only super admins can add or delete trips, change codes, or add admins, and nobody can make themselves one. Admins don't see a trip's messages unless they join it, and when they do they're listed in its crew as WLV admin. They do see every trip's people and gear on the program dashboard.
- Removing someone as an admin also takes them off every trip they joined as WLV admin.
- Managing people (Crew tab → **Manage**): super admins on a trip can rename anyone, change their role, remove them, and delete any message. A trip's Venture Fellows can do the same, but only to participants and guides. Nobody can do this to themselves or make someone an admin. Removed people can rejoin with the code, starting fresh.
- New codes need at least 8 characters, including a number, and can't match any other trip's code.
- Only a trip's Venture Fellows and super admins can turn its 1-1s or Travel off and on.
- Gear photos: only the participant and their trip's staff can see them, and only the participant can add, replace, or delete them.
- Only super admins can change a trip's photo or gear list. Only people on a trip see its gear list. Photos are public to anyone with their link.
