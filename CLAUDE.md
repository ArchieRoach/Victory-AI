# Victory AI

Full-stack boxing-training + live-streaming app. See `HANDOFF.md` for current branch/status.

> **UI rule**: Read `DESIGN.md` before writing any frontend code. All colors, typography, components, and patterns are defined there. Never use generic Tailwind colors or write UI without following the Victory AI design system.
> **Colour rule**: light and dark palettes live only in `frontend/src/theme/theme.js`; `useColorScheme()` follows the phone setting live. Never add per-screen light/dark code or hex colours.
> **Design laws rule** (DESIGN.md §15): check each screen against the 20 laws. Above all: one lime primary per screen (Von Restorff), end on the peak, and chunk it.
> **Shape & glass rule** (DESIGN.md §13): corners are concentric (inner = outer − padding, automatic inside cards/glass); glass is `GlassView` from `"expo-glass-effect"` (web build of Expo's API); first-run help is a `CoachMark`, one at a time.
> **Language rule**: every screen word goes through `tx("ui.<screen>.<key>", "English")` (or `t()`), then `node frontend/scripts/i18n-sync.js` and translate the lines it lists into all 10 languages. Guarded by `frontend/src/i18n/locales.test.js`.
> **Words rule**: friend groups are always a **squad** ("your squad", "squad mission"), never "crew". Code names like `crew_feed` stay as they are.
> **Feel rule** (DESIGN.md §12): anything a finger touches answers instantly, moves on springs (`lib/motion.js`), can be grabbed mid-move, and leaves the way it came. Sheets use `BottomSheet`. Haptics only for real moments.

## How to explain things to Archie (the owner)
Explain everything as if talking to a 7-year-old: short sentences, everyday words, simple
comparisons (gyms, stickers, ladders, teams). No jargon unless it's explained in plain words straight
after. This applies to every answer, summary and plan, not just when asked.

## Design rule: Goal → Psychology → Design
Every product decision is written as three parts, and the reasoning is stated, not implied:
1. **Goal**: the outcome it serves (a metric, or one of the three drives for 13–24s: permission
   to show off, visible progress, identity expression).
2. **Psychology**: the principle or observation that supports it (e.g. self-perception, the
   labelling effect, peak-end, defaults/status-quo bias, variable reward, investment).
3. **Design**: how the UI or behaviour applies it.

Put the three lines in the PR description, and in a short code comment where the reasoning is
non-obvious (e.g. `IDENTITY_TRAITS` in `backend/server.py`). Psychology never overrides honesty:
praise and labels must be earned from real evidence, and high-privacy defaults for under-18s stay.

## Pricing rule: set Pro price from the close rate (standing task after launch)
Once the app is live, check the paywall close rate whenever pricing or the paywall comes up, and at
least monthly: trial starts (`checkout_started`) ÷ paywall views (`paywall_viewed`) in PostHog, needing
100+ views. Apply Hormozi's table (`ios/APP_STORE_SUBMISSION.md` §8): 80%+ → raise 3–4x · 60–80% → 2–3x ·
50–60% → +50–100% · 40–50% → +25–50% · 30–40% → keep · below 30% → improve the pitch, not the price.
Change price via `PRICE_*_GBP` + matching Stripe/App Store prices, one change at a time, two weeks apart,
and tell Archie the numbers before changing anything.

## Pro fighters rule (`backend/pro.py`)
Verified pros (18+, checked by a person) get a Fighter Card under their alias, a merch shop and an
optional alias training partner. Money is Vinted-style: sellers list free and keep 100% of item + delivery;
buyers pay a shown Buyer Protection fee (£0.70 + 5%) and money is held until they confirm (auto after 14
days); pros can buy Bumps/Spotlight (digital, so web-only in the iOS app). A fighter's alias or likeness
is only used with their recorded consent.

## Invite rule: sell the value before asking for friends
People only want to invite friends once they're sold on the experience themselves, and that
usually happens at the first major win state.
- Never ask users to invite friends (contacts, Facebook, "invite everyone") during onboarding or
  right after sign-up. They don't know yet if they'll like it, won't risk their social capital, and the
  prompt delays their first win.
- Invite and share prompts appear only straight after a real win (PB, callout beaten, rank-up, level-up,
  quest done), and the invite carries that win. Contact matching only runs when the user taps it.
- Guarded by `frontend/src/lib/inviteRule.test.js` (onboarding must not prompt invites, contacts or shares).

## Onboarding rule: make people feel smart, never swamped
New users decide in their first few sessions whether they're "good at this". Onboarding and the
first sessions must build that feeling, not test it.
- Ask only what we use (4 questions + 2 partner steps max). Reflect their own answers back as
  smart choices; promise no results we can't prove.
- Seeing is believing: just before the paywall, "Try a round" (`components/TryRound.jsx`) asks if they have
  private space and what kit they have (bag/gloves, or shadowbox), then "What do you feel like you're
  struggling with?" (three answers + "Something else", `lib/struggles.js`), and runs one 90-second round of
  combos built for that answer (90 or 60 seconds: A/B test `try_round_length`). "Not right now" always skips
  straight on; nothing is filmed or scored.
- The first session is one clear thing: one round with your partner. Features unlock one at a
  time after real sessions (`FEATURE_UNLOCKS` in `backend/gamification.py`, `lib/unlocks.js`),
  each with one plain line explaining it. Newcomers get a short results screen, with the rest
  folded under "See all your numbers".
- Sign-up is the sales conversation (CLOSER, `lib/onboardingPitch.js`): ask who they want to become, say it
  back as a question, take the blame off them, show *their* path there, then the paywall as the next step.
  Sell the destination, not the flight: the goal is who they're becoming (`DESTINATION`), the team is what
  gets them there, and the pitch never leans on "AI". The ad, onboarding and paywall make the SAME promise
  ("Become the fighter you want to be."). The coach speaks with verbal cues (`lib/verbalCues.js`).
- Charge on day one (`lib/paywallMode.js` `HARD_PAYWALL`): after onboarding the app opens once a plan's free
  trial has started. The paywall always shows the trial terms, Restore, and a way to their account (sign out,
  delete). Lead with annual, shown as its real cost per month. Switching it off brings back "Not now, start free".
- Social proof is only ever real, live numbers (`real_social_proof` in `backend/server.py`). Never invent
  counts, results or testimonials.
- Guarded by `frontend/src/lib/onboardingCalm.test.js`.

## Bootstrapping rule: come for the tool, stay for the network (honest flintstoning)
The single-player tool (coach, rounds, struggles) brings people in; the network (squads, reactions,
pros, shop) keeps them. Fill the empty network by hand, but never fake people.
- House content is made by the Victory team and labelled as such (how-to videos, `backend/tutorials.py`,
  "From the Victory team"). The founder posting as himself is fine; dummy accounts posing as users are not.
- Bots and coaches never like, stamp, comment on or follow a creator's content. Every reaction a streamer or
  pro sees is from a real person, so status and feedback stay worth something.
- Win-back pushes lead with real people's activity since they were last here (`backend/reactivation.py`),
  never invented activity. Social proof stays real numbers only (see the onboarding rule).
- Founder feedback is opt-in and adults only: a fighter asks for it on an early round (`ask-founder`), the founder
  stamps it as himself from `/admin/network`. Founding Fighters (max 25) are hand-picked, badge only.
- Every manual step should have a path to automation or to real users taking it over; drop it when they do.
- Measure before you guess: `/admin/network` compares first-week habits of people who stayed vs left
  (`backend/insights.py`); prove a lever with an A/B test (`EXPERIMENTS`), one change at a time, 100+ per version.

## Stack
- **Frontend:** React (CRA + CRACO), JavaScript `.jsx` (no TypeScript, no Next.js). Tailwind only.
  Deployed to **Vercel** at `app.victoryai.co.uk` (the old `victory-ai-alpha.vercel.app` redirects there).
- **Backend:** FastAPI + Motor (async MongoDB). Deployed to **Railway**. Entry: `backend/server.py`.
- **Auth:** Clerk JWT. All pages import `{ API, useAuth } from "@/App"`; a global axios interceptor
  injects the Bearer token (no `withCredentials`).
- **Other:** Pollinations.ai images, FrameWorks live streaming (`backend/frameworks.py`; Livepeer Studio was retired Nov 2026), Stripe payments, token economy on
  `token_balance`, web-push (VAPID).

## Deploy
- `git push origin main` auto-deploys **both** Vercel (frontend) and Railway (backend).
- On `main`, branch first; commit/push only when asked — pushing `main` = a production deploy.
- Run `/deploy-preflight` before pushing to catch build-breakers in one pass.
- Railway has **Wait for CI** on: it deploys `main` only after the `Backend tests` GitHub check
  (`.github/workflows/backend-tests.yml`, every `backend/test_*.py`) passes.

## Deploy gotchas (learned the hard way)
- **Railway env vars** (`DB_NAME`, `MONGO_URL`, `STRIPE_*`, `FRAMEWORKS_API_TOKEN`) must be set in Railway's
  Variables tab. A repeated `KeyError: 'DB_NAME'` = missing var, not a code bug.
- **Dockerfile `CMD`** must use `sh -c "uvicorn ... --port $PORT"` so `$PORT` expands (JSON-array
  form leaves it literal → "invalid integer").
- Use a base image with pip (`python:3.11-slim`); nixpacks bases may lack `pip`/`pip3`.
- **Railway skips a deploy if *any* check on that `main` commit fails or is cancelled**, not only
  `Backend tests`: a failed or cancelled iOS TestFlight run on the same commit counts. After a red
  iOS run, check Railway → Deployments for "Skipped - CI check suite failed" and redeploy the latest.
- **`STRIPE_WEBHOOK_SECRET` must be set** or the `/api/webhook/stripe` endpoint 500s (it now refuses
  unsigned events by design).
- Frontend: keep one package manager (commit `yarn.lock`, don't gitignore it); no private/
  unresolvable deps; ensure CRACO/ESLint plugins (react-hooks) are registered.

## Conventions
- Commit messages: short imperative. Branch before committing on `main`.
- No code comments unless they explain a non-obvious **why**; no docstrings.
- Backend: use the `safe_user()` helper when returning user data in public endpoints.
- Token debits must be atomic (guarded `$inc` with `{"token_balance": {"$gte": amount}}`).
- FrameWorks WHIP proxy needs `httpx.AsyncClient(follow_redirects=True)`: the edge may redirect to the nearest node.
- Pollinations image URLs: always `&nologo=true`; emotes use `&model=flux&transparent=true`.

## Environment
Windows / PowerShell — see the user-global `~/.claude/CLAUDE.md`. No local Python/Node toolchain is
reliably available, so changes here are typically verified by the deployed build, not a local run.

## 4-Agent Dev Pipeline

Run `/ship <feature request>` to launch the full pipeline:

| Agent | Model | Role | Output |
|---|---|---|---|
| `planner` | Opus | Spec from feature request | `.pipeline/spec.md` |
| `coder` | Sonnet | Implements the spec (TDD) | `.pipeline/changes.md` |
| `tester` | Sonnet | Writes + runs tests | `.pipeline/test-results.md` |
| `reviewer` | Opus | Final verdict (SHIP/NEEDS WORK/BLOCK) | `.pipeline/review.md` |

**Additional skill agents** (invokeable standalone or by the pipeline):
- `impeccable` — UI design audit and polish against Victory-AI's design language
- `task-observer` — watches pipeline failures and proposes skill improvements

**Skills baked into each agent:**
- Planner: Writing Plans + Verification Before Completion (Superpowers)
- Coder: TDD + Systematic Debugging + Anti-Pattern Czar + Verification (Superpowers + claude-mem)
- Tester: TDD (Tester perspective) + Verification (Superpowers)
- Reviewer: Code Review + Impeccable UI standards + Finishing Branch + Verification (Superpowers + Impeccable)

**Task Observer** activates automatically after any NEEDS WORK or BLOCK verdict and writes improvement proposals to `.pipeline/observations/`.

**Pipeline handoff files** (cleared at the start of each `/ship` run):
- `.pipeline/spec.md` — implementation plan from Planner
- `.pipeline/changes.md` — what was built, from Coder
- `.pipeline/test-results.md` — test output, from Tester
- `.pipeline/review.md` — verdict, from Reviewer
- `.pipeline/observations/` — improvement logs, from Task Observer
