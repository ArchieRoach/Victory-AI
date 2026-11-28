# Lovable prompt: show everything the app does (November 2026)

Paste everything below the line into Lovable (Chat mode off, so it edits).

---

Please update the Victory AI waitlist home page so a visitor can tell **everything the app does** in
under a minute, including live streaming. Keep the current look (colours, fonts, cards, one lime
button per screen), the waitlist form logic, the legal pages and every backend call. The backend is
`https://victory-ai-backend-production.up.railway.app`.

## Rules
- Only say what's listed here. Everything below is built and live. Don't add features, numbers,
  reviews, follower counts or results.
- Prices only from `GET /api/pricing`, as today. Never type a price.
- Dates only from `GET /api/waitlist/stats` → `launch` (see section 1). Never type a date.
- Friend groups are a **squad**, never "crew".
- Plain words, short sentences, for 13–24 year-olds.
- No "invite your friends" prompt on or after the signup form.

## 1. Fix the launch dates (the page still says 30 November, which is wrong)
`GET /api/waitlist/stats` returns, inside `launch`: `early_access_label` (e.g. "4 January"),
`season_one_label` (e.g. "11 January"), `days_to_go`, and `founding_until_label` (e.g. "22 February").
- Hero line: "Waitlist gets in on {early_access_label}, a week before everyone else."
- Form perk: "Get in a week early ({early_access_label})".
- After signup: "You're in! We'll email your early-access link on {early_access_label}."
- Founding Fighter perk: "Join before {founding_until_label} and keep the Founding Fighter title forever."
- While loading or if the request fails, show the line without a date. Search the source for
  "30 November", "7 December" and "18 January" and remove every one.

## 2. Hero (replace the words, keep the layout)
- Headline: **"Your AI boxing coach. Your stage."**
- Line: **"An AI coach calls your combos, counts your punches and scores every round. Then go live
  from the gym, share your best rounds and climb the season with your squad."**
- Button: "Join the waitlist, it's free" (scrolls to the form).
- Small line: the early-access line from section 1.

## 3. New: "See it in action" demo card (right under the hero)
- A phone-shaped card: rounded corners, 1px `#2A2A3A` border, `#12121A` background, about 260px wide
  on phones, centred.
- Inside: a 9:16 video that plays **muted, looping, automatically and inline**
  (`autoplay muted loop playsinline preload="metadata"`), with a poster image.
- Download these and save them into `public/app/` (don't hotlink):
  - Video (WebM): `https://app.victoryai.co.uk/demo/app-demo.webm` → `public/app/app-demo.webm`
  - Video (MP4): `https://app.victoryai.co.uk/demo/app-demo.mp4` → `public/app/app-demo.mp4`
  - Poster: `https://app.victoryai.co.uk/demo/app-demo-poster.jpg` → `public/app/app-demo-poster.jpg`
  Use WebM first and MP4 second as `<source>` elements.
- Caption under the card, small grey text: **"Real app screens. Sample scores."**
- If someone has "reduce motion" on, show the poster instead of playing.
- Heading above the card: **"See it in action."**

## 4. Replace "What's inside" with "Everything in Victory AI" (7 cards)
Each card: a lucide line icon, a bold title, one sentence, then 2–3 short ticks. Cards stack on phones.

1. **Train with an AI coach** (icon: `megaphone`)
   One line: "Your coach calls combos like a real one on the pads."
   - Combos called by number, with the names on screen so you learn them.
   - Big colour-coded combos you can follow even when the gym music is loud.
   - Your camera counts every punch, on your phone. Nothing is uploaded.

2. **Get scored, round by round** (icon: `target`)
   One line: "Film a round and the AI scores your technique."
   - What you did well, and the one thing to fix next.
   - Every score shows the moment in your video the AI saw it.
   - Watch your round side by side with a pro.

3. **Go live from the gym** (icon: `radio`)
   One line: "Stream your training or sparring straight from your phone."
   - Your squad and fans watch, react and send gifts.
   - Streamers 18+ keep 80% of what fans spend, paid to their bank monthly once it reaches £20.
   - Under-18s get their share as tokens, and their accounts are private by default.

4. **Share your best rounds** (icon: `share-2`)
   One line: "One tap turns a round into a vertical clip for Reels and TikTok."
   - Your combos, punch count and score on screen.
   - The coach's calls, clean, with no gym noise.

5. **Your squad and your gym** (icon: `users`)
   One line: "Train with friends and keep a weekly streak together."
   - Squad missions and leaderboards.
   - Gym check-in posters and gym run clubs.
   - Invite a friend with your QR code: you both get 100 tokens after their first session.

6. **Progress you can see** (icon: `trophy`)
   One line: "Streaks, belts, trophies and ranks for every bit of work you put in."
   - Six-week seasons, with ranks and the Golden Gloves for 20 hours of AI-checked training.
   - Your own Season Wrapped at the end of each season.

7. **Pro fighters** (icon: `badge-check`)
   One line: "Verified pros get their own Fighter Card and merch shop."
   - Sellers keep 100% of the item price and delivery.
   - Train with a pro's partner voice, only with their permission.

## 5. "How it works" (keep, update the words)
1. **Set up in seconds.** Prop your phone up. The app shows when you're in frame.
2. **Box.** Your coach calls the combos and counts every punch.
3. **See your score.** Then share it, go live, or climb the season with your squad.

## 6. Live sparring video section
Keep the "Go live from the gym" video section and its rules: hide it until `public/app/sparring-live.mp4`
exists. I'll upload it. Don't show a stock or broken video.

## 7. Short FAQ (add at the bottom, above the footer)
- **Is it free?** Yes, you can train, stream and join a squad for free. Pro adds unlimited AI coaching.
  (Use the live price from `/api/pricing` if you mention a price.)
- **Do I need a gym?** No. Train anywhere with your phone. Gyms can print a check-in poster too.
- **Is my video uploaded?** The punch counter runs on your phone and uploads nothing. If you turn on
  AI scoring, your round is uploaded to be scored and stays private unless you share it.
- **Is it safe for teens?** Private by default for under-18s, no private messages, and nothing
  random for sale.

## Check before you finish
- "30 November", "7 December" and "18 January" appear nowhere; dates come from the API.
- The demo card plays muted and looping on an iPhone, inline (not full screen).
- The word "crew" appears nowhere.
- No typed prices, counts or reviews.
- Works at 390px wide with no sideways scrolling.
- The form still posts `{ name, email }` to `/api/waitlist/signup` exactly as today.
