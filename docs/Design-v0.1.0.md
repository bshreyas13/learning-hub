# DSA Learning Lab — Learning-Science UI Upgrade

Build instructions for upgrading the Learning Hub so its UI enforces the six-step method the hub already promises (Understand → Explain → Implement → Apply → Evaluate → Revisit). Every change below cites the research behind it; full references are in §9.

Audience: whoever implements this (you, or a coding agent). Read §0–§2 first, then do the phases in §7 in order.

---

## 0. Ground rules (do not break these)

The site's existing promises stay true after the upgrade:

- **Static, no build step, no dependencies.** Plain HTML/CSS/JS. No frameworks, no CDN, no network requests, no analytics.
- **Works offline and from `file://`.** Keep relative paths. The README tells people to keep folder structure intact; the new `shared/` folder becomes part of that structure.
- **Works without JavaScript.** Every interactive component is *progressive enhancement* over readable HTML (e.g. a `<details>` that JS upgrades into a retrieval check).
- **Storage is optional.** All `localStorage` access is wrapped in `try/catch`. If storage throws or is empty, the page still works; it just doesn't remember.
- **Keep the existing practice data.** Do not rename or migrate `dsa-hash-practice-v1` (hash-maps practice app). Read it; don't rewrite it.
- **Accessibility stays at the current bar:** skip links, `:focus-visible` outlines, `aria-live` status regions, 44px touch targets, keyboard operation for everything (no drag-only interactions), `prefers-reduced-motion` respected.
- **No gamification that rewards completion over retrieval.** No streaks, XP, or confetti. Progress UI reflects demonstrated retrieval/explanation, not page visits.

---

## 1. File layout

```
learning-hub/
├── index.html                 # hub — gains Review panel + mastery dots
├── shared/
│   ├── learn.css              # NEW: palette tokens + component styles
│   └── learn.js               # NEW: storage, scheduler, components (no deps)
├── foundations/index.html     # Week 1 — checks, predict gates, explain boxes
├── hash-maps/index.html       # Week 2 — same, plus section rail / focus mode
└── docs/LEARNING_UPGRADE.md   # this file
```

Each page adds, in `<head>` after its inline `<style>`:

```html
<link rel="stylesheet" href="../shared/learn.css">   <!-- hub: shared/learn.css -->
```

and before `</body>`, after existing scripts:

```html
<script src="../shared/learn.js" defer></script>
```

Keep each page's inline `<style>` and simulation scripts; `learn.css` overrides tokens and adds components. Don't move simulation code into `learn.js` — it stays page-local. `learn.js` only provides shared components and storage.

> **`file://` note:** Browsers differ on whether `localStorage` is shared across `file://` pages (Chrome generally shares; Firefox may isolate by path). On GitHub Pages all three pages share one origin, so review/mastery works across pages. Under `file://` the hub may show an empty review queue — that's acceptable degraded behavior; show a one-line note when the store is empty *and* `location.protocol === 'file:'`.

---

## 2. Palette — orange & teal

Contrast was measured with the WCAG 2.x relative-luminance formula. Text pairs meet AA (≥4.5:1); "UI" tokens meet the 3:1 non-text minimum and are **never** used for body text.

### Tokens (put at top of `shared/learn.css`)

```css
:root{
  color-scheme: light;
  /* neutrals */
  --ink:#14303a;  --muted:#4a6068;  --paper:#f7f4ee;  --card:#ffffff;  --line:#cfd8d6;
  /* teal = structure, known, primary action */
  --teal-800:#004d46; --teal-700:#00675e; --teal-600:#0f8a7e; --teal-100:#dcf1ec;
  /* orange = attention: predict, current step, due, misconception */
  --orange-800:#8a3608; --orange-700:#a8430a; --orange-600:#d9650f; --orange-100:#fdebd8;

  /* semantic aliases — pages already use these names */
  --accent:var(--teal-700);  --soft:var(--teal-100);
  --warm:var(--orange-700);  --warmbg:var(--orange-100);
  --focus:var(--orange-700);
}
```

### Measured contrast

| Foreground | Background | Ratio | Use |
|---|---|---|---|
| `--ink` | `--paper` / `--card` | 12.6 / 13.9 | body text |
| `--muted` | `--paper` / `--card` | 6.1 / 6.6 | secondary text |
| `--teal-700` | `--paper` / `--card` | 6.2 / 6.8 | links, primary buttons (white on teal 6.8) |
| `--teal-800` | `--teal-100` | 8.3 | text in teal notes/chips |
| `--orange-700` | `--paper` / `--card` | 5.5 / 6.1 | orange text, focus ring (white on orange 6.1) |
| `--orange-800` | `--orange-100` | 6.9 | text in orange notes/chips |
| `--ink` | `--orange-100` / `--teal-100` | 11.9 / 11.8 | body text inside tinted panels |
| `--teal-600` | `--card` / `--paper` | 4.2 / 3.9 | **UI only**: borders, chart strokes, dot rings |
| `--orange-600` | `--card` / `--paper` | 3.6 / 3.3 | **UI only**: current-cell outline, due badges, chart highlights |

### Semantic rules

Use color consistently so it signals meaning without extra explanation (Mayer's signaling principle; see Castro-Alonso et al., 2021):

- **Teal** = the structure and settled knowledge: primary buttons, visited/checked cells, filled mastery dots, "got it" states, section rail "done" checks.
- **Orange** = where attention should go *now*: prediction prompts, the current probe/compare cell (replaces `#95400b`), "due for review" badges, the confidence-mismatch callout, focus rings.
- Teal/orange sits on the blue–orange axis, which stays distinguishable under the common red–green color-vision deficiencies. Still **never rely on color alone**: pair with an icon, label, outline style, or dash pattern (the big-O chart already uses dashes; keep that).

### Required replacements in existing pages

- `foundations/index.html`: `.current{outline:3px solid #95400b}` → `var(--orange-600)`; `:focus-visible{outline:3px solid #95400b}` → `var(--focus)`.
- `foundations/index.html` big-O `CURVES` colors → `O(1) #4a6068`, `O(log n) #0f8a7e`, `O(n) #004d46`, `O(n log n) #a8430a`, `O(n²) #d9650f`, `O(n³) #8a3608`. Keep the existing `dash` values; they carry the distinction for non-color readers.
- `hash-maps/index.html`: its `:root` already defines `--warm`/`--warmbg`; the aliases above take over. Search the inline CSS for hard-coded hexes and swap them for tokens.
- Hub: hero `h1` stays `--ink`; the eyebrow uses `--teal-700`; the "Due for review" panel uses an `--orange-100` background with `--orange-800` heading.

---

## 3. Shared storage model (`learn.js`)

One key, versioned. Never throw.

```js
// localStorage key: 'dsa-lab-v1'
{
  v: 1,
  items: {                         // one entry per retrieval check / predict gate / explain box
    "w1-list-not-algorithm": {
      week: 1, kind: "check" | "predict" | "explain",
      step: "understand" | "explain" | "evaluate",   // which of the six steps it evidences
      href: "foundations/index.html#chk-list",       // where the review card links back to
      prompt: "Is a Python list an algorithm?",      // copied from DOM so the hub can show it
      log: [ { t: 1733450000000, ok: 1|0.5|0, conf: 3|2|1, text: "learner's answer" } ],
      sr:  { stage: 0, due: 0, sessionsOk: 0 }       // spaced-relearning state (§5.4)
    }
  },
  selfReport: { "w1-implement-linear": true },       // checkbox evidence for Implement/Apply
  prefs: { focusMode: true, skipScaffolds: false, predictions: true }
}
```

API surface (all functions return safe defaults when storage fails):

```js
Lab.get(id)                  // -> item or null
Lab.record(id, meta, entry)  // upsert item, push log entry, update sr, save
Lab.due(now = Date.now())    // -> items whose sr.due <= today (local day boundary)
Lab.mastery(week)            // -> { understand, explain, implement, apply, evaluate, revisit } each 0|0.5|1
Lab.pref(name[, value])
```

---

## 4. Components

Each component lists: **what**, **why (research)**, **markup contract**, **behavior**, **acceptance criteria**.

### 4.1 Retrieval check (replaces answer-revealing `<details>`)

**What:** The learner types an answer and rates confidence *before* the answer is shown, then self-grades.

**Why:**
- Practice testing is one of only two techniques Dunlosky et al. (2013) rated "high utility", above rereading and highlighting. Retrieval beats restudy for long-term retention (Roediger & Karpicke, 2006).
- A wrong attempt still helps: unsuccessful retrieval attempts improve learning of the answer shown afterwards (Kornell, Hays & Bjork, 2009; Richland, Kornell & Kao, 2009). So "I don't know" is allowed, but the learner has to commit to something first.
- Confidence ratings make use of the hypercorrection effect: errors made with high confidence are more likely to be corrected after feedback (Butterfield & Metcalfe, 2001). They can come back after a delay, though (Butler, Fazio & Marsh, 2011), so confident misses get scheduled for review sooner.

**Markup contract** (authored HTML; still a readable `<details>` with JS off):

```html
<details class="lc-check" id="chk-list"
         data-id="w1-list-not-algorithm" data-week="1" data-step="evaluate">
  <summary>Is a Python list an algorithm?</summary>
  <div class="lc-answer"><p>No. It is a data structure. Searching or sorting its contents uses an algorithm.</p></div>
</details>
```

**Behavior (JS upgrade):**
1. Replace the `<details>` with a `<section class="lc-check">` holding the question as an `<h3>`, a `<textarea>` (label: "Your answer"), and a confidence radio group: *Sure · Unsure · Guessing*. Each option carries both a text label and an icon.
2. The **Reveal** button stays disabled until the textarea has ≥1 non-space character *or* the learner clicks "I don't know yet". "I don't know yet" records `conf: 1` and an empty answer.
3. On reveal, show the answer in a `--teal-100` panel and the learner's own answer beside it, so they compare the two directly. Move focus to the answer region, which is `aria-live="polite"`.
4. Self-grade buttons: **Got it** (ok=1) · **Partly** (0.5) · **Missed** (0).
5. If `conf === 3 && ok < 1`, show an orange callout: "Confident miss — these are worth a second look. It's in your review queue for tomorrow." (The timing comes from §5.4.)
6. Call `Lab.record(...)`. On revisit, show "Last time: Partly · Unsure · 3 days ago" with a **Try again** button. Don't pre-fill the old answer.

**Acceptance:**
- [ ] With JS off, the page shows the original `<details>`.
- [ ] The answer can't be revealed without input or "I don't know yet".
- [ ] Works with keyboard only; the confidence group is a real `<fieldset>`/`<legend>`.
- [ ] Storage failure doesn't break the reveal.

**Apply to:**
- Week 1 "Check your understanding": all four `<details>`.
- Week 2: add 1–2 checks at the end of each numbered section (`#collision`, `#load`, `#resize`, `#cost`, `#python`, `#languages`). Leave `<details><summary>Inspect every insertion</summary>` alone; it's a data table, not a question.

### 4.2 Predict gate (makes the simulations interactive)

**What:** Before a simulation advances, the learner commits to a prediction. After it runs, the UI compares the prediction with what actually happened.

**Why:**
- The algorithm-visualization working group's engagement taxonomy ranks *responding* (predicting, answering) and *changing* above passive *viewing* (Naps et al., 2002). Higher engagement tended to help novices most, though the difference was not significant (Myller, Laakso & Korhonen, 2007).
- PRIMM in programming education begins with **Predict**, then Run (Sentance, Waite & Kallia, 2019).

**Generic contract:**

```html
<div class="lc-predict" data-id="w1-linear-predict" data-week="1" data-for="next">
  <!-- JS injects: prompt, options, "Lock in prediction" button, "Skip prediction" link -->
</div>
```

`data-for` names the button the gate controls. While the gate is open, `learn.js` disables that button. Locking in a prediction or clicking **Skip prediction** re-enables it. Skipping is allowed for experienced learners (§4.6). Skips are logged as `kind: predict, ok: null` and don't count toward mastery.

The gate fires a `CustomEvent('lc:predicted', {detail})` on the gate element. Each page's simulation script listens for it and compares when its run ends:

```js
gate.dispatchEvent(new CustomEvent('lc:resolve', { detail: { actual } }));
```

`learn.js` then shows **"You predicted X — actual Y"**, in teal if they match and orange if not, and records the result.

**Per-simulation specs:**

| Page / sim | Hook | Prediction asked | Resolve when |
|---|---|---|---|
| W1 linear search (`#next`, `#cells`, `#target`) | gate on `#next`; re-open on `#target` change and `#restart` | "At which index will the search stop?" Options: 0–4 and "Not found" | Status reaches found/not-found |
| W1 big-O (`#bigo`) | gate on first `input` of `#bigo-n` | "At n = 1000, roughly how many times more work is O(n²) than O(n log n)?" ~10× / ~100× / ~1000× | Learner sets n ≥ 1000 (true ≈100×) |
| W2 probing (`#insert`, `#lookup`, `#step`, `#probe-slots`) | gate on `#step` after Insert/Lookup starts | "Click the slot where this operation will end." Slots become keyboard-focusable buttons | `pending.position === pending.path.length` |
| W2 resize (`#resize-toggle`) | gate on the toggle | "In 16 slots, where does key 18 land?" Click a slot | Toggle shows the "after" state (true: 2) |
| W2 cost (`#add-cost`) | gate before the first click past the next resize | "Which insertion number triggers the next resize?" Numeric input | That insertion is rendered |

**Acceptance:**
- [ ] Every gated control still works after Skip.
- [ ] Predictions can be made with the keyboard. Slot-click predictions use `role="radio"` within a `radiogroup`.
- [ ] A wrong prediction uses an orange outline *and* the text "Different from your prediction". Color is never the only signal.
- [ ] Respects `prefs.predictions === false`, a global toggle in the footer: "Prediction prompts: on/off".

### 4.3 Explain box (self-explanation prompts)

**What:** A short free-text "why" prompt placed right after a key mechanism. After writing, the learner can compare with a model explanation.

**Why:** Self-explanation prompts have a medium overall effect (g ≈ 0.55; Bisra et al., 2018). Question-style and pre-directed prompts did well; multiple-choice prompts looked weaker. So these are **open text, phrased as questions**.

**Contract:**

```html
<div class="lc-explain" data-id="w1-invariant" data-week="1" data-step="explain"
     data-prompt="Why is it safe to return None after the loop finishes?">
  <div class="lc-model" hidden><p>Because the invariant says every earlier item was checked and none matched; after the last item, that covers the whole list.</p></div>
</div>
```

**Behavior:** textarea → **Compare with a model explanation** (enabled at ≥20 characters, matching the practice app's `MIN_CHARS`) → shows the model answer → self-grade as in 4.1. The text is saved and pre-filled on return, since explanations are drafts worth editing (unlike retrieval checks).

**Place at:**
- W1: after "Why is the search correct?" (invariant), after "Count how work grows", after "Change the structure, change the trade-off".
- W2: after `#collision` ("Why can't you stop at the first occupied slot?"), after `#load`, after `#cost` ("Why does doubling keep total work linear?"), and after "Expected ≠ amortized".

### 4.4 Section rail + focus mode (segmenting & signaling)

**What:** The Week 2 page (~58 KB) becomes learner-paced. A sticky rail shows the sections and checks them off. An optional **Focus mode** shows one section at a time, each ending in a **Continue** button.

**Why:** People learn better from complex material in learner-paced segments than in one continuous unit (Mayer's segmenting principle; meta-analysis by Rey et al., 2019). The effect is strongest when material is complex and the learner is new to it. Signaling progress and structure also reduces the effort spent finding your place (Castro-Alonso et al., 2021).

**Behavior:**
- Reuse the existing `<nav aria-label="Lesson sections">` on hash-maps. At ≥1000px wide make it `position: sticky` in a left column. Below that width, it stays at the top.
- An `IntersectionObserver` sets `aria-current="location"` on the visible section. It gets an orange left bar; finished sections get a teal ✓ plus visually hidden text "(done)".
- A section is "done" when all its `lc-check`, `lc-explain` and `lc-predict` items have at least one non-skip record.
- **Focus mode** (`prefs.focusMode`, default **on** for a first visit, toggle in the rail): hides other sections with `hidden` and shows a **Continue to 02 · Load factor** button at the end of each section. Never hide content for print: `@media print { [hidden].lc-section { display:block !important } }`.
- Week 1 is short. Give it the rail only, with no focus mode.

### 4.5 Implement ladder (Week 3 onward; retrofit W1 "Practice before moving on")

**What:** Each topic's coding work moves through four stages: **Worked example → Faded example → Parsons puzzle → Blank editor**.

**Why:**
- Gradually removing steps from worked examples improves the transition to independent problem solving (Atkinson, Renkl & Merrill, 2003).
- Guidance that helps novices can hurt learners who already know the material, which is the expertise reversal effect (Kalyuga, 2007). Hence the skip in §4.6.
- Parsons problems (reorder scrambled lines) given as optional help raised practice performance and efficiency, with posttest scores no worse than writing from scratch (Hou, Ericson & Wang, 2023). See also the review by Ericson et al. (2022).

**Parsons component contract:**

```html
<div class="lc-parsons" data-id="w3-two-pointers-parsons" data-week="3" data-step="understand">
  <pre class="lc-line" data-indent="0">def two_sum_sorted(a, target):</pre>
  <pre class="lc-line" data-indent="1">i, j = 0, len(a) - 1</pre>
  …                                   <!-- authored in correct order; JS shuffles -->
  <pre class="lc-line lc-distractor">j = len(a)</pre>   <!-- optional 1–2 distractors -->
</div>
```

- Reordering: **Move up / Move down / Indent / Outdent** buttons on each line, plus ↑/↓ with Alt and Tab/Shift-Tab on a focused line. Drag-and-drop may be added on top, never instead.
- **Check** compares order and indent. Wrong lines get an orange outline and "out of place". The answer itself is never revealed automatically.
- Stage order is enforced only through soft UI: the next stage is highlighted, but every stage stays openable.

**Retrofit Week 1:** turn "Practice before moving on" into a short ladder: the existing linear-search code (worked) → the same code with the loop body blanked (faded) → Parsons → "Write it without looking" with a self-report checkbox (`selfReport['w1-implement-linear']`).

### 4.6 "I know this — test me" (expertise reversal)

A per-page toggle in the header area that sets `prefs.skipScaffolds`. When on:
- Worked and faded stages collapse to a single line ("Worked example hidden — show").
- Predict gates default to showing **Skip** prominently. They still appear.
- Retrieval checks and explain boxes are **not** hidden. Testing is the point.

Copy: *"Already comfortable? Skip the scaffolding and go straight to the questions. You can turn it back on any time."*

### 4.7 Interleaved "Which technique?" drill (from Week 3 onward)

**What:** A mixed set of short problem stems drawn from *all completed weeks*. The learner picks the technique (scan, hash map, sort + two pointers, binary search, …) and gives a one-line justification, then sees the answer.

**Why:** Interleaved practice beats blocked practice on average (g ≈ 0.42; Brunmair & Richter, 2019), but the benefit depends on the categories being **similar enough to confuse**. So mix problems that look alike on the surface but need different techniques. In an undergraduate physics study, interleaving improved problem solving even though students rated it harder and believed they learned less (Samani & Pan, 2021). That's why the UI warns learners up front.

**Behavior:**
- Problem stems carry `data-technique="hash|sort|two-pointer|binary-search|scan|stack|heap|bfs|…"` and `data-week`.
- The drill draws 6 stems, at most 2 from any one week, never two consecutive from the same technique.
- Each answer is recorded as a check item (`step: "apply"`).
- Persistent banner copy: *"Mixed practice feels harder than doing one topic at a time. That difficulty is part of how it works."*
- Location: a section at the bottom of each week from Week 3 on, plus a **Mixed practice** button in the hub's review panel.

---

## 5. Hub upgrades (`index.html`)

### 5.1 "Due for review" panel

Place it directly under the header, above "Weeks 1–2 / Start here". Render it only if `Lab.due().length > 0` or there are any items at all.

- Heading: "Due for review · N" with an orange badge for the count.
- Cards show the stored `prompt`, the week tag, and a "Last: Partly · Sure · 4 days ago" line. **Review** opens the same check UI as 4.1 *inline* on the hub (reuse the component), with an "Open in lesson" link to `href`.
- Empty state (has items, none due): teal note, "Nothing due. Next review: Tue."
- First-visit state (no items): hide the panel.

### 5.2 Mastery dots on week cards

For each available week card, add a row of six labeled dots: **Understand · Explain · Implement · Apply · Evaluate · Revisit**.

| Dot state | Style | Text alternative |
|---|---|---|
| 0 | outline `--line` | "not started" |
| 0.5 | ring `--teal-600`, half fill | "in progress" |
| 1 | fill `--teal-700` | "done" |
| has due items | small `--orange-600` notch + "· due" | "review due" |

Mapping (`Lab.mastery(week)`):
- **Understand:** every `predict` item in the week has a non-skip record.
- **Explain:** every `explain` item has text ≥20 chars.
- **Implement:** `selfReport['wN-implement-*']` all true *or* (W2) ≥3 practice problems with notes in `dsa-hash-practice-v1`.
- **Apply:** W1 self-report; W2 ≥3 practice problems with the improvement stage filled; W3+ drill items with ok=1.
- **Evaluate:** every `check` item answered at least once.
- **Revisit:** every check item has `sr.sessionsOk ≥ 2` (correct in two separate sessions).

Planned weeks show six grey outline dots with `aria-hidden="true"` and "Planned" text.

Rename the hub's "How to use each deep dive" list items to match the dot labels exactly, so the two line up.

### 5.3 Copy changes

Add under the six-step list: *"The dots on each week fill in from what you actually answer, predict and explain, not from pages you've opened. Review cards come back on a schedule. Answering from memory feels harder than rereading, and that's what makes it stick."*

### 5.4 Review scheduling (successive relearning)

**Why:**
- Successive relearning means retrieving to a criterion (correct once) in **each** of several spaced sessions. It's one of the most potent combinations of retrieval and spacing (Rawson & Dunlosky, 2022).
- Spaced practice beats massed practice on average (g ≈ 0.74; Latimier, Peyre & Ramus, 2021).
- The best gap grows with how long you need to remember something (Cepeda et al., 2008). Expanding intervals suit an interview horizon of weeks to months.

**Algorithm** (sessions are local calendar days):

```
INTERVALS = [1, 3, 7, 16, 35]   // days
on record(item, ok, conf):
  if ok == 1:
     if item.sr.lastOkDay != today: item.sr.sessionsOk += 1; item.sr.lastOkDay = today
     item.sr.stage = min(stage + 1, INTERVALS.length - 1)
     item.sr.due   = today + INTERVALS[stage]
  else:
     item.sr.stage = max(stage - 1, 0)
     item.sr.due   = today              // relearn to criterion in this session
     if conf == 3:  item.sr.due = today // confident miss: also today, and flag ★ (Butler et al., 2011)
  // In the review panel, a missed card goes to the end of today's queue and stays until answered ok once.
```

New items enter at `stage 0, due = today + 1` after their first answer in a lesson.

---

## 6. CSS component checklist (`shared/learn.css`)

- `.lc-check`, `.lc-explain`: card on `--card`, 1px `--line` border, 12px radius. The "answer" region uses `--teal-100` with `--teal-800` text.
- `.lc-predict`: `--orange-100` background, `--orange-800` heading "Predict first", 3px left border `--orange-600`.
- Confidence chips: pill buttons, 44px min height. The selected chip gets `--teal-700` with white text.
- `.lc-callout--miss`: `--orange-100` / `--orange-800` with an icon.
- `.cell.current`, `.slot.current`: `outline: 3px solid var(--orange-600)`. `.visited`: dashed `--teal-600` border on `--teal-100`.
- Rail: `--muted` text; current item has a 3px `--orange-600` left bar; done items have a `--teal-700` ✓.
- `@media (prefers-reduced-motion: reduce)` disables transitions and scroll-smooth.
- `@media print`: show every section, hide predict gates and confidence chips, print the answer panels.

---

## 7. Build phases (one PR each)

Each phase ships on its own and leaves the site working.

**PR 1 — Tokens & shared scaffolding**
- Add `shared/learn.css` (tokens + base components) and `shared/learn.js` (storage + `Lab` API, no components yet).
- Link both from all three pages. Do the color replacements in §2.
- ✅ Visual check: pages look the same except the new palette. No console errors on `file://` or Pages.

**PR 2 — Retrieval checks + explain boxes (Week 1)**
- Implement 4.1 and 4.3. Convert W1's four `<details>` to `lc-check` and add the three explain boxes.
- ✅ JS-off fallback, keyboard pass, storage-disabled pass (DevTools → block storage).

**PR 3 — Predict gates (Week 1)**
- Implement 4.2. Wire the linear-search and big-O gates. Add the footer toggle.

**PR 4 — Week 2 pass**
- Add checks and explain boxes per section, plus predict gates for probing, resize and cost.
- Add the section rail and focus mode (4.4).

**PR 5 — Hub: review + mastery**
- §5.1–5.4. Read `dsa-hash-practice-v1` read-only for Implement/Apply.
- ✅ Seed test: with a fake store holding 3 due items, the hub shows them. Answering one correctly moves it out; a miss re-queues it in the same session.

**PR 6 — Expertise toggle + Week 1 implement ladder**
- 4.6, plus the 4.5 retrofit of "Practice before moving on" (Parsons component included).

**PR 7 (with Week 3 content) — Interleaved drill**
- 4.7. Tag W1/W2 content with `data-technique` so the drill has material from day one.

---

## 8. QA checklist (run per PR)

- [ ] Chrome + Firefox + Safari, desktop and a 375px viewport.
- [ ] Opened via `file://` *and* via GitHub Pages.
- [ ] JavaScript disabled: content readable, answers reachable via `<details>`.
- [ ] Storage blocked: everything works, nothing is remembered, no errors.
- [ ] Keyboard only: every gate, chip, Parsons line and rail link reachable. Focus is always visible (orange ring).
- [ ] Screen reader smoke test (VoiceOver/NVDA): reveal and prediction results are announced via `aria-live`.
- [ ] `prefers-reduced-motion` honored.
- [ ] Print preview of each lesson shows all sections and answers.
- [ ] Contrast spot-check of any new color pairing against §2 (text ≥4.5:1, UI ≥3:1).
- [ ] No network requests in DevTools Network panel.

---

## 9. References

Ordered by where they're used.

1. Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques. *Psychological Science in the Public Interest, 14*(1), 4–58. https://doi.org/10.1177/1529100612453266 — §4.1
2. Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. *Psychological Science, 17*(3), 249–255. https://doi.org/10.1111/j.1467-9280.2006.01693.x — §4.1
3. Kornell, N., Hays, M. J., & Bjork, R. A. (2009). Unsuccessful retrieval attempts enhance subsequent learning. *JEP: Learning, Memory, and Cognition, 35*(4), 989–998. https://doi.org/10.1037/a0015729 — §4.1
4. Richland, L. E., Kornell, N., & Kao, L. S. (2009). The pretesting effect: Do unsuccessful retrieval attempts enhance learning? *JEP: Applied, 15*(3), 243–257. https://doi.org/10.1037/a0016496 — §4.1
5. Butterfield, B., & Metcalfe, J. (2001). Errors committed with high confidence are hypercorrected. *JEP: Learning, Memory, and Cognition, 27*(6), 1491–1494. https://doi.org/10.1037/0278-7393.27.6.1491 — §4.1
6. Butler, A. C., Fazio, L. K., & Marsh, E. J. (2011). The hypercorrection effect persists over a week, but high-confidence errors return. *Psychonomic Bulletin & Review, 18*(6), 1238–1244. https://doi.org/10.3758/s13423-011-0173-y — §4.1, §5.4
7. Naps, T. L., Rößling, G., et al. (2002). Exploring the role of visualization and engagement in computer science education. *ITiCSE Working Group Reports / SIGCSE Bulletin, 35*(2), 131–152. https://doi.org/10.1145/960568.782998 — §4.2
8. Myller, N., Laakso, M., & Korhonen, A. (2007). Analyzing engagement taxonomy in collaborative algorithm visualization. *Proc. ITiCSE 2007*, 251–255. https://doi.org/10.1145/1268784.1268857 — §4.2
9. Sentance, S., Waite, J., & Kallia, M. (2019). Teaching computer programming with PRIMM: A sociocultural perspective. *Computer Science Education, 29*(2–3), 136–176. https://doi.org/10.1080/08993408.2019.1608781 — §4.2
10. Bisra, K., Liu, Q., Nesbit, J. C., Salimi, F., & Winne, P. H. (2018). Inducing self-explanation: A meta-analysis. *Educational Psychology Review, 30*, 703–725. https://doi.org/10.1007/s10648-018-9434-x — §4.3
11. Rey, G. D., Beege, M., Nebel, S., Wirzberger, M., Schmitt, T. H., & Schneider, S. (2019). A meta-analysis of the segmenting effect. *Educational Psychology Review, 31*, 389–419. https://doi.org/10.1007/s10648-018-9456-4 — §4.4
12. Mayer, R. E. (2021). *Multimedia Learning* (3rd ed.). Cambridge University Press. — §4.4 (segmenting, signaling)
13. Castro-Alonso, J. C., de Koning, B. B., Fiorella, L., & Paas, F. (2021). Five strategies for optimizing instructional materials: Instructor- and learner-managed cognitive load. *Educational Psychology Review, 33*, 1379–1407. https://pmc.ncbi.nlm.nih.gov/articles/PMC7940870 — §2, §4.4
14. Atkinson, R. K., Renkl, A., & Merrill, M. M. (2003). Transitioning from studying examples to solving problems: Effects of self-explanation prompts and fading worked-out steps. *Journal of Educational Psychology, 95*(4), 774–783. https://doi.org/10.1037/0022-0663.95.4.774 — §4.5
15. Kalyuga, S. (2007). Expertise reversal effect and its implications for learner-tailored instruction. *Educational Psychology Review, 19*, 509–539. https://doi.org/10.1007/s10648-007-9054-3 — §4.5, §4.6
16. Hou, X., Ericson, B. J., & Wang, X. (2023). Parsons problems to scaffold code writing: Impact on performance and problem-solving efficiency. *Proc. ITiCSE 2023*. https://par.nsf.gov/servlets/purl/10510493 — §4.5
17. Ericson, B. J., Denny, P., Prather, J., et al. (2022). Parsons problems and beyond: Systematic literature review and empirical study designs. *ITiCSE-WGR 2022*. https://doi.org/10.1145/3571785.3574127 — §4.5
18. Brunmair, M., & Richter, T. (2019). Similarity matters: A meta-analysis of interleaved learning and its moderators. *Psychological Bulletin, 145*(11), 1029–1052. https://doi.org/10.1037/bul0000209 — §4.7
19. Samani, J., & Pan, S. C. (2021). Interleaved practice enhances memory and problem-solving ability in undergraduate physics. *npj Science of Learning, 6*, 32. https://pmc.ncbi.nlm.nih.gov/articles/PMC8589969 — §4.7
20. Rawson, K. A., & Dunlosky, J. (2022). Successive relearning: An underexplored but potent technique for obtaining and maintaining knowledge. *Current Directions in Psychological Science, 31*(4), 362–368. https://doi.org/10.1177/09637214221100484 — §5.4
21. Latimier, A., Peyre, H., & Ramus, F. (2021). A meta-analytic review of the benefit of spacing out retrieval practice episodes on retention. *Educational Psychology Review, 33*, 959–987. https://doi.org/10.1007/s10648-020-09572-8 — §5.4
22. Cepeda, N. J., Vul, E., Rohrer, D., Wixted, J. T., & Pashler, H. (2008). Spacing effects in learning: A temporal ridgeline of optimal retention. *Psychological Science, 19*(11), 1095–1102. https://doi.org/10.1111/j.1467-9280.2008.02209.x — §5.4
23. Sinha, T., & Kapur, M. (2021). When problem solving followed by instruction works: Evidence for productive failure. *Review of Educational Research, 91*(5), 761–798. https://doi.org/10.3102/00346543211019105 — keep Week 2's attempt-first practice app as is; place it *after* concept sections, since productive failure needs some prior knowledge.