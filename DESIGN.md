# Victory AI — Design System

> Read this file before writing any frontend code. Every UI decision must follow these rules.
> When in doubt: dark, sharp, lime-accented. Never white backgrounds, never generic blue buttons, never emoji as icons.

---

## 1. Color Palette

All colors are defined as Tailwind custom tokens. Always use the token name — never hardcode hex values.

**Light and dark come from one file.** `src/theme/theme.js` holds both palettes. At start-up it is
installed as CSS variables, and `useColorScheme()` (`src/hooks/useColorScheme.js`) follows the
phone's light/dark setting live, so every screen switches at once:
- Screens never write their own light/dark code; they just use `victory-*` classes.
- Code that needs raw colours (canvas, SVG, share images) uses `useTheme().colors` or `usePalette()`.
- Plain white/black is only for text and badges sitting over video or photos, which stay dark in
  both modes.

The hex values in the table below are the dark palette; the light palette lives in the same file.

| Token | Hex | Usage |
|---|---|---|
| `victory-bg` | `#0A0A0F` | Page background — always |
| `victory-card` | `#12121A` | Card surfaces, list items |
| `victory-card-highlight` | `#1A1A26` | Elevated cards, inputs, secondary surfaces |
| `victory-border` | `#2A2A3A` | All borders and dividers |
| `victory-lime` | `#E8FF47` | Primary accent — CTAs, active states, highlights |
| `victory-teal` | `#47E8C8` | Secondary accent — badges, streaks |
| `victory-orange` | `#FF6B35` | Energy, warnings, fight metrics |
| `victory-danger` | `#FF4757` | Destructive actions, errors, losses |
| `victory-text` | `#F0F0F5` | Primary body text |
| `victory-muted` | `#8888A0` | Secondary text, placeholders, inactive icons |

### Color rules

- **Backgrounds**: Always `bg-victory-bg`. Never white, never gray-900.
- **Lime** is the primary action color — one dominant lime element per screen, not scattered everywhere.
- **No tint washes**: don't put see-through accent colours behind things (`bg-victory-lime/10` and friends). Use the neutral `bg-victory-card-highlight` surface instead, and keep the accent colour for the thing itself (text, icon, a selected border). Overlays on photos and video (`from-black/80 to-transparent`) are fine: they make text readable.
- **Text hierarchy**: `text-victory-text` → `text-victory-muted` → nothing else.
- **Never**: generic Tailwind colors (`blue-500`, `gray-700`, `white`) on Victory AI surfaces.

---

## 2. Typography

```js
// tailwind.config.js
fontFamily: {
  heading: ["Switzer", "Inter", "system-ui", "sans-serif"],     // font-heading
  body:    ["Switzer", "Inter", "system-ui", "sans-serif"],     // font-body (default)
  mono:    ["IBM Plex Mono", "Switzer", "ui-monospace", "monospace"], // font-mono: numbers only
}
```

**Why these:** Switzer (Fontshare, free for commercial use, self-hosted in `public/fonts/switzer`)
gives a clean Swiss look that doesn't read as the default AI pairing (Space Grotesk + Inter).
IBM Plex Mono (OFL) makes scores, timers and counts look like a fight scoreboard. Inter stays only
as the fallback for Cyrillic, which Switzer doesn't cover; the browser fetches it only for Russian.

### Rules

| Use case | Class |
|---|---|
| Page titles, section headers | `font-heading font-extrabold` (natural letter spacing, no full stop at the end) |
| Buttons, tab labels, filter pills | `font-heading font-bold` or `font-heading font-semibold` |
| Body text, descriptions | `font-body` (default — no class needed) |
| Scores, stats, numeric data, timers | `font-mono font-bold` (IBM Plex Mono). Only on the number itself, never on words next to it |
| Small headings above sections | `.section-label` (muted, sm, semibold, sentence case: never ALL CAPS) |

- All `h1`–`h6` automatically get `font-heading font-extrabold` via base styles. Never squeeze letters (`tracking-tight`, negative letter-spacing) and never add `uppercase` or wide tracking.
- Never use `font-sans`: it bypasses the Switzer stack.
- The `.timer-display` class handles the session timer: `Switzer 800 clamp(6rem,20vw,12rem)`.

---

### Typography details
- English copy uses curly quotes and apostrophes (’ “ ”), never straight ' ".
- Labels that turn bold when selected use `.bold-reserve` + `data-text`, so nothing shifts.
- Card titles that can run long use `line-clamp-2`, not one-line `truncate`.
- Buttons and pills trim their text box (`text-box: trim-both cap alphabetic`) so labels sit
  optically centred.
- Body text hyphenates automatically (`<html lang>` follows the chosen language); headings don't.
- Page titles (`h1.text-2xl`, `h1.text-xl`) are fluid with `clamp()`.
- Links use `text-underline-offset: 0.2em`; `sup`/`sub` don't change line height.

## 3. Spacing & Layout

- **Max content width**: `max-w-lg mx-auto` — Victory AI is a mobile-first app.
- **Page padding**: `px-4` horizontal, `p-4` for headers.
- **Content below nav**: `pb-nav` (100px) or `pb-24` on page wrappers.
- **Bottom nav height**: 80px (`h-20`), fixed.
- **Section gaps**: `space-y-3` between cards, `space-y-4` between major sections.
- **Card padding**: `p-4` standard, `p-3` compact.

### Border radius

| Size | Class | Usage |
|---|---|---|
| Large | `rounded-2xl` | Icon boxes, avatar containers, large cards |
| Standard | `rounded-xl` | Buttons, inputs, modals |
| Base | `rounded-lg` | Cards (via `.victory-card`), list items |
| Full | `rounded-full` | Pills, badges, avatars, dots |

---

## 4. Component Library

### Buttons

Always use one of these three — never write a bare `<button className="bg-blue-500 ...">`.

```jsx
// Primary — main CTA, one per screen
<button className="victory-btn-primary">Start Session</button>
// min-h-[52px], full width, lime bg, dark text, font-heading font-bold

// Secondary — alternative action
<button className="victory-btn-secondary">View Details</button>
// transparent, lime border and text

// Ghost — tertiary / destructive / nav actions
<button className="victory-btn-ghost">Cancel</button>
// card-highlight bg, standard text
```

**Button rules:**
- Primary buttons are full-width (`w-full`) by default — use `w-auto` only for inline actions.
- All buttons have `active:scale-[0.98]` baked in — never add extra press effects.
- Minimum touch target for any interactive element: **44px** (`w-11 h-11` / `touch-target` class).
- Icon-only buttons: `w-11 h-11 rounded-full flex items-center justify-center` + `aria-label`.

### Cards

```jsx
// Standard card
<div className="victory-card p-4">…</div>
// bg-victory-card rounded-lg: set apart by fill, no outline

// Elevated / highlighted card
<div className="victory-card-highlight p-4">…</div>

// Clickable card — add press effect
<div className="victory-card p-4 cursor-pointer active:scale-[0.99] transition-transform">…</div>

// Lime-accented card (e.g. current user's rank)
<div className="victory-card p-4 border border-victory-lime">…</div>
```

### Inputs

```jsx
<label className="victory-label">Email</label>
<input className="victory-input" placeholder="you@example.com" />
// bg-victory-card, 48px min-height, lime focus ring
```

### Stat pills

```jsx
<div className="stat-pill">
  <span className="font-mono font-bold text-xl text-victory-lime">87</span>
  <span className="text-victory-muted text-xs mt-1">Avg Score</span>
</div>
// bg-victory-card-highlight rounded-lg px-4 py-3
```

### Section labels

```jsx
<p className="section-label mb-3">This week</p>
// text-victory-muted text-sm font-semibold
```

### Filter pills

```jsx
// Active
<button className="filter-pill filter-pill-active">Heavyweight</button>
// bg-victory-lime text-victory-bg

// Inactive
<button className="filter-pill filter-pill-inactive">Middleweight</button>
// bg-victory-card border text-victory-muted
```


## 5. Patterns

### Empty states

Every empty list, zero results, or first-run state must use this pattern:

```jsx
<div className="flex flex-col items-center justify-center py-16 text-center px-6">
  <div className="w-16 h-16 rounded-2xl bg-victory-card-highlight flex items-center justify-center mb-4">
    <IconName className="w-8 h-8 text-victory-lime/60" />
  </div>
  <p className="text-victory-text font-bold text-lg mb-1">Nothing here yet</p>
  <p className="text-victory-muted text-sm">Helpful one-line explanation</p>
  {/* Optional CTA */}
  <button className="mt-4 victory-btn-primary w-auto px-6">Get started</button>
</div>
```

**Never**: bare emoji, bare muted text with no icon, generic gray placeholder.

### Loading skeletons

```jsx
// Shimmer skeleton line
<div className="skeleton-shimmer h-4 rounded w-2/3" />

// Shimmer card
<div className="skeleton-shimmer h-16 rounded-lg" />

// Animated pulse alternative (Tailwind)
<div className="bg-victory-card rounded-2xl p-4 animate-pulse">
  <div className="w-14 h-14 rounded-full bg-victory-border" />
</div>
```

### Page header

```jsx
<header className="p-4 border-b border-victory-border">
  <h1 className="text-xl font-heading font-extrabold text-victory-text">
    Page Title
  </h1>
  <p className="text-victory-muted text-sm">Subtitle or count</p>
</header>
```

### Sticky header

```jsx
<div className="sticky top-0 z-20 bg-victory-bg/95 backdrop-blur border-b border-victory-border">
  {/* header content */}
</div>
```

### Error / toast notifications

Always use Sonner — never inline error `<p>` or `alert()`.

```jsx
import { toast } from "sonner";

toast.error("Could not save — check your connection");
toast.success("Session saved!");
```

### Score / numeric display

```jsx
<p className="font-mono font-bold text-3xl text-victory-lime">87.4</p>
// Scores are always lime + mono
// Losses / negative values: text-red-400
// Neutral stats: text-victory-text or text-victory-muted
```

### Live badge

```jsx
<span className="flex items-center gap-0.5 bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full leading-none">
  <Radio className="w-2 h-2" /> LIVE
</span>
```

### Bottom nav active state

```jsx
// Active: text-victory-lime + bg-victory-lime/15 pill + lime dot at top
// Inactive: text-victory-muted hover:text-victory-text
// Icon: w-5 h-5, strokeWidth 2.5 active / 2 inactive
// Label: text-[10px] font-bold active / font-medium inactive
```

---

## 6. Accessibility & Touch

- **Minimum touch target**: 44px × 44px on all interactive elements. Use `w-11 h-11` or the `.touch-target` class.
- **Every icon-only button** must have `aria-label`.
- **Focus styles**: `outline: 2px solid #E8FF47; outline-offset: 2px` — applied globally via `button:focus-visible`.
- **Tap highlight**: Disabled globally (`-webkit-tap-highlight-color: transparent`).
- **Text selection**: Disabled on interactive elements via `.no-select`.

---

## 7. Animation

Use the project's defined keyframes — never write custom keyframe CSS for common patterns.

| Class | Effect | Duration |
|---|---|---|
| `animate-fade-in` | opacity 0→1 | 0.3s |
| `animate-slide-up` | translateY 10px→0 + fade | 0.3s |
| `animate-slide-down` | slide down with spring | 0.35s cubic-bezier |
| `animate-scale-in` | scale 0.95→1 + fade | 0.25s ease-out |
| `animate-pulse-glow` | lime glow pulse | 2s loop |
| `animate-bounce-slow` | gentle float | 1.4s loop |
| `active:scale-[0.98]` | press depression | instant |
| `transition-colors duration-200` | color transitions | 200ms |

- **Never** add `transition-all` — only transition specific properties.
- Spring animations use `cubic-bezier(0.34,1.56,0.64,1)` for feel.

### Practical rules
- Presses scale to 0.97 (big cards 0.98–0.99). Never `active:scale-90/95`.
- Never animate in from scale 0: start at 0.5–0.95 and fade. Things appear from somewhere.
- Keep UI motion fast: 150–300ms, ease-out to enter and leave, springs for anything moving.
- Don't animate what happens all the time (tab switches, every poll, key presses). Numbers that
  change often roll digit by digit with `RollingNumber`, never pop on each change.
- Icon swaps (play/pause, copy/tick, sound on/off) use `IconSwap`: cross-fade with a little blur.
- `hover:` only works where a real pointer can hover (`hoverOnlyWhenSupported`), so nothing sticks
  after a tap on a phone.
- Tap areas are at least 48px (`touch-target`), even when the icon is small.
- Animated transforms set `will-change: transform` while moving, so text doesn't shake.
- Progress fills use `.bar-fill` with `style={{ "--pct": n }}` inside an `overflow-hidden` track: they
  slide with `transform`, never by animating `width`/`left` (`.bar-fill-linear` for countdowns).
- A field that turns `aria-invalid` shakes once (CSS does it), so errors catch the eye.
- Step-by-step flows slide in from the direction you're going (`.step-in-forward` / `.step-in-back`).
- `<details>` opens and closes smoothly (`interpolate-size`); no JS height measuring.
- Light/dark switches are instant: transitions are off for one frame while the theme flips.
- Short lists settle row by row, 30ms apart (`.stagger-rows`): options, plan steps, fixes.
- Toggle knobs stretch about 12% towards where they're going while pressed (`.toggle-knob`).
- Reveals use a mask from the tap point (`.mask-reveal` + `--reveal-at`), so content enters from its trigger.
- Photo scrims use eased gradients (`.scrim-black-80`, `.scrim-black-90`, `.scrim-bg`), not straight
  `from-black to-transparent` lines.
- Full-screen pages use `min-h-screen`, which now means the visible screen (`100svh`) on phones.
- Keyboard focus always shows a lime ring (`:focus-visible`); selected text is lime.
- Button labels stay on one line. Invite codes use `.code-text` (slashed zeros).
- Pages never scroll sideways (`overflow-x: clip` on html/body). Quotes hang outside the text edge.
- Ticks draw themselves (`DrawCheck`). New likes pop with a ring (`LikeHeart`); like counts roll.
- Cards you can show off lean with the finger (`Tilt`). Changing labels fade in (`.text-swap`).
- `.text-shimmer` only on a line describing work that is really running (loading, scoring, saving).
- Success gets one soft pulse (`.pulse-once`), never a loop. No bounce on everyday UI: endless bounces
  are only for real celebrations.

### Forms and sharing
- Buttons that save, send or buy are `BusyButton`: they lock until the server answers (no double
  submits).
- A text box outside a `<form>` submits on Enter with `enterTo(action, blocked)` and an
  `enterKeyHint`.
- Validate on blur: no error while someone is still typing. After they leave the field, re-check
  as they fix it. Show the error on the field (`aria-invalid="true"`) with a `.field-error` line
  under it, not only a toast.
- The page background is painted in `index.html` before any CSS loads (no theme flash).
- Scrolling something into view stops clear of the sticky header and bottom nav
  (`scroll-padding` on `html`).
- Images keep their shape while loading (fixed size or `aspect-*`), so nothing jumps.
- Link previews use `public/og-image.jpg` (1200×630), a real frame from a real round.

### Words and states
- Sentence case for every button, title and label ("Share my scorecard"). Only product names keep
  capitals (Fighter Card, Fight Film, Golden Gloves).
- Buttons say what they do ("Back to the timer", "Close"), never a bare "Done" or "OK".
- An empty state always offers the next step as a button ("No rivals yet" → "Find fighters to follow").
- Inputs have a visible label. A placeholder is only an example, never the label.
- One hue per meaning: danger is `victory-danger`, warmth/streaks `victory-orange`. Never Tailwind's
  `red-*`, `orange-*`, `blue-*` or `yellow-*`. Medal tiers (gold/silver/bronze/diamond belts) are the
  only metal colours.

### Flash effects (post-action feedback)

```jsx
// After a successful action on a workout component:
element.classList.add("flash-lime"); // fades from lime/30 → transparent
// For teal variant: flash-teal
```

---

## 8. Page Structure Template

Every page follows this shell:

```jsx
export default function ExamplePage() {
  return (
    <div className="min-h-screen bg-victory-bg pb-nav">

      {/* Sticky header */}
      <div className="sticky top-0 z-20 bg-victory-bg/95 backdrop-blur border-b border-victory-border">
        <header className="p-4">
          <h1 className="text-xl font-heading font-extrabold text-victory-text">Title</h1>
          <p className="text-victory-muted text-sm">Subtitle</p>
        </header>
      </div>

      {/* Main content */}
      <main className="max-w-lg mx-auto px-4 py-4 space-y-3">
        {/* Loading state */}
        {loading && <div className="skeleton-shimmer h-16 rounded-lg" />}

        {/* Empty state */}
        {!loading && items.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-16 h-16 rounded-2xl bg-victory-card-highlight flex items-center justify-center mb-4">
              <Icon className="w-8 h-8 text-victory-lime/60" />
            </div>
            <p className="text-victory-text font-bold text-lg mb-1">Nothing here yet</p>
            <p className="text-victory-muted text-sm">Description</p>
          </div>
        )}

        {/* Content */}
        {!loading && items.map(item => (
          <div key={item.id} className="victory-card p-4">…</div>
        ))}
      </main>

      <BottomNav />
    </div>
  );
}
```

---

## 9. What NOT to Do

| ❌ Wrong | ✅ Right |
|---|---|
| `bg-white`, `bg-gray-900` | `bg-victory-bg` |
| `text-white` | `text-victory-text` |
| `border-gray-700` | `border-victory-border` |
| `bg-blue-500` button | `.victory-btn-primary` |
| `className="bg-green-400 text-black"` CTA | `.victory-btn-primary` |
| `font-sans` | `font-body` (or nothing — Inter is default) |
| Emoji as icon (`🥊`) in UI | Lucide icon in icon box |
| Bare `<p className="text-gray-400">No data</p>` empty state | Full icon + heading + muted text pattern |
| `console.error(err)` in catch | `toast.error("User-facing message")` |
| `w-8 h-8` interactive element | `w-11 h-11` (44px minimum) |
| Icon-only button with no label | `aria-label="Action name"` required |
| Hardcoded `#E8FF47` | `text-victory-lime` / `bg-victory-lime` |
| Generic Tailwind `text-sm text-gray-500` subtitle | `text-victory-muted text-sm` |

---

## 10. Icon Usage

- **Library**: Lucide React (`from "lucide-react"`)
- **Standard icon size**: `w-5 h-5` in nav/headers, `w-4 h-4` inline, `w-8 h-8` in empty state icon boxes
- **Icon color**: matches text context — `text-victory-lime`, `text-victory-muted`, `text-victory-text`
- **Never** use emoji as functional icons in UI components
- **Stroke width**: `strokeWidth={2}` default, `strokeWidth={2.5}` for active/prominent states

---

**Optical alignment.** A lopsided icon that's centred by its box still looks off-centre, because
the box centre isn't where its ink sits. A play triangle, for example, has its fat end on the left.
- `scripts/measure-icon-optics.js` draws every lucide icon the app imports and measures where its
  ink sits. It nudges each icon 3–6% of its width so the ink lands in the middle. Offsets under 3%
  are left alone, bigger ones are capped at 6%, and spinners are skipped.
- The nudges live in `src/theme/opticalIcons.json` and a generated block in `src/index.css`
  (CSS `translate`, which composes with any transform).
- Never nudge an icon by hand with margins.
- After adding a new icon, run `node scripts/measure-icon-optics.js`; `opticalIcons.test.js` fails
  until you do.

## 11. Scrolling

```jsx
// Hide scrollbar on scroll containers
<div className="overflow-x-auto no-scrollbar">…</div>

// Horizontal filter rows
<div className="flex gap-2 px-4 pb-3 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
  {pills}
</div>
```

---

## 12. Feel: motion, materials and feedback (Apple design)

From Apple's *Designing Fluid Interfaces* (WWDC 2018) and related talks, translated for the web.
The tools live in `src/lib/motion.js`, `src/lib/haptics.js` and `src/components/BottomSheet.jsx`.

**Response**
- Every press answers the instant a finger lands: a global `scale: 0.97` on `:active`, about 100ms.
- No 300ms tap delay (`touch-action: manipulation`). Never put a timer or debounce on the input path.

**Springs, not timed animations, for anything you can touch**
- Use `createSpring` with Apple's two numbers:

  | Spring | Damping | Response | Use it for |
  |---|---|---|---|
  | `SPRING.default` | 1.0 | 0.35s | almost everything: settles without bouncing |
  | `SPRING.sheet` | 0.8 | 0.3s | only after a flick: a small bounce is earned by momentum |

- Springs start from the value on screen and keep their speed, so anything can be grabbed mid-move
  and reversed. Never block input during a transition.

**Gestures**
- Drags track the finger 1:1 from where it grabbed. Wait about 10px before committing to a direction.
- On release:
  1. Hand the finger's velocity to the spring.
  2. Use `project()` to pick the target from where the flick was heading.
- Past an edge, use `rubberband()`. Never stop hard.
- Things leave the way they came. A sheet rises from the bottom and drops back down.
- Use `BottomSheet` for any sheet. Close it with its `close()` so it animates out.

**Materials**
- Chrome is a translucent layer the content scrolls under:
  - `.material-bar` for the bottom nav;
  - `.material-header` for sticky headers (with a soft scroll-edge fade, not a hard border);
  - `.material-sheet` for sheets (thicker blur, deeper shadow).
- Never stack a translucent surface on another one.
- These turn solid automatically for `prefers-reduced-transparency` and `prefers-contrast: more`.

**Feedback (haptics)**
- `haptic("success" | "snap" | "warning" | "selection")` is for meaningful moments only: a real
  win, a sheet snapping shut, a problem.
- Fire it on the same frame as the visual change. It uses the iPhone Taptic Engine in the App Store
  app and vibration on Android.

**Typography**
- Line height tightens on big text; letter spacing is never changed.
- An explicit `leading-*` class still wins.
- Headings use `text-wrap: balance`.

**Reduced motion**
- Springs and slides become plain cross-fades or instant changes.
- Spinners keep turning, because they tell people something is happening.

---

## 13. First-run tips, glass and concentric corners

**First-run tips (coach marks).**
- Wrap a feature in `<CoachMark id="…">` (or the older `FirstUseTip`) and add its words to `TIPS` in
  `src/lib/coachMarks.js`.
- Tips use the fighter's own name, partner and focus.
- The rules are enforced for you:
  - one tip on screen at a time;
  - at most 3 a day;
  - each shown once;
  - they fade after about 9 seconds.
- Pass `hold` while a round is running, so the tip waits for a pause.
- Onboarding questions carry one "why we ask" line (`src/lib/onboardingWhy.js`) built from earlier
  answers. No extra screens.

**Glass.**
- `import { GlassView } from "expo-glass-effect"` takes Expo's props: `glassEffectStyle` ("regular"
  | "clear" | "none"), `tintColor` and `isInteractive`.
- On the web it resolves to `src/lib/glass/expo-glass-effect.js`, a CSS glass with the same API. The
  real Expo package is a native React Native module and can't run in this web app.
- Native SwiftUI screens use Apple's real Liquid Glass through `GlassView` / `.glassSurface()` in
  `ios/VictoryAI/Shared/GlassView.swift`. It falls back to frosted material before iOS 26.
- Use regular glass for chrome and sheets, and clear glass over photos and video. Never stack glass
  on glass.

**Concentric corners (Apple HIG).**
- Nested corners share one centre: inner radius = outer radius − the padding between them, never
  below `--r-min` (6px).
- Containers (`victory-card`, `victory-card-highlight`, `glass`, or any `.concentric`) work out the
  radius for their contents. Buttons, inputs and rounded blocks inside pick it up automatically.
- Tokens: card 24px, tile 16px, sheet 28px (top corners only). Capsules (`rounded-full`) are left
  alone.
- Don't fight it with a bigger radius on an inner element.

## 14. Not the generated look
Things that make a screen look machine-made. Don't use them:
- ALL CAPS labels, wide letter spacing, lime "eyebrow" labels above headings, and squeezed (negative) letter spacing.
- A typewriter/code font for ordinary text. Digits use `font-mono` (IBM Plex Mono), on the number only.
- A border round every box, boxes inside boxes, and divider lines between every row. Cards are set apart by fill and space.
- See-through colour tints and decorative gradients (overlays on photos or video are fine).
- Little pill-shaped tags for decoration. Use `rounded-md` for small tags, and pills only for things you tap.
- Italics for emphasis, and full stops at the end of titles.
- Pretend progress ("Analysing your goals…") when nothing is running. Only show steps that are really happening.
- Arrows on buttons that just go forward. The words say where it goes; chevrons only on rows that open
  another screen.
- Sparkle icons, coloured left-border accents, coloured eyebrows, an eyebrow over every heading.
- Pulsing dots. A live or recording dot stays still; only loaders and a last-seconds warning may pulse.
- Sections that fade in as you scroll. Only a real big win moves (the results stamp).
- Hype words: "real", "quiet", two-word punchlines. Say the plain fact instead. "Real" only when it
  means not fake (real money, a real photo of the item).
- Dots as decoration between words in titles. A `·` may separate facts in a small meta line.
- Made-up stats, cream backgrounds, display serifs, blurry glows, dithering: never.


## 15. Design laws (check every screen against these)

How each law shows up in Victory AI, so new screens keep it. Honesty and the under-18 privacy defaults always win.

| Law | In this app |
|---|---|
| Aesthetic-usability | Good-looking feels easier: one design system, no slop (§14) |
| Proximity | Things that belong together sit together; space separates groups, not lines |
| Von Restorff | **One** lime primary button per screen. Everything else is secondary or ghost. After a big win it's Share; otherwise the next session |
| Zeigarnik | Open loops stay visible: "0 of 3 done" dots, the week card |
| Tesler's law | The app holds the complexity: drafts survive a lock screen, last round setup is remembered |
| Prägnanz | Simple shapes: rings, bars and dots, never busy charts |
| Serial position | What matters most goes first or last: Team first and Profile last in the nav; the win first and the peak last on results |
| Progressive disclosure | Features unlock one at a time after real sessions (`FEATURE_UNLOCKS`) |
| Common region | A card groups one idea; no boxes inside boxes |
| Goal gradient | Bars start with real credit (sign-up) and fill from where you were |
| Similarity | Same job, same look: every primary, secondary and ghost button comes from the shared classes |
| Recognition over recall | Show choices, don't ask people to remember: chips for days, faces to pick, combos called out live |
| Pareto | Training is the 20% that matters: it stays one tap away (Fight tab, Train again) |
| Occam's razor | Remove before adding: no step, word or icon without a job |
| Parkinson's law | Short time boxes: 4 onboarding questions, 3-minute rounds, a 0.9s hold to commit |
| Uniform connectedness | Linked things look linked: a label and its field, the dots and the week they count |
| Paradox of the active user | People skip instructions, so help is inline: one CoachMark at a time, a why-line under each question |
| Cognitive load | Chunk it: 3 rings instead of 16 rows, up to 3 fixes, "See who's live" instead of a list of options |
| Default effect | Good defaults: 3 days, matched coach, annual when behaviour says so |
| Peak-end rule | End on the best real moment: the results peak, then one next step |

**Animation and UX principles (the 20 from Disney + UX laws), as they apply here:**
- Anticipation: a 3-2-1 count-in before every round; hold-to-commit fills before it fires.
- Squash & stretch, follow-through, exaggerated feedback: count-in digits squash as they land, the
  win stamp overshoots and shakes, wrong fields shake. Real moments only.
- Staging: one lime button per screen. Snappy timing: 150–300ms. Slow in/out: ease-out and springs.
- Fitts's law and bigger hit areas: 48px targets, main buttons full width near the thumb.
- Doherty threshold (under 400ms): every tap answers at once (press scale, busy buttons); slow work
  shows real progress.
- Postel's law: accept input however it comes (invite codes with spaces, dashes or the full link).
- Jakob's law: familiar patterns (bottom tabs, sheets, swipe back). Frequency of use: the most-used
  action is closest (Train again, remembered round setup).
