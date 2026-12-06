# DSA Learning Lab — Learning-Science UI Upgrade

Build instructions for upgrading the Learning Hub so its UI enforces the six-step method the hub already promises (Understand → Explain → Implement → Apply → Evaluate → Revisit). Every change below cites the research behind it; full references are in §9.

Audience: whoever implements this (you, or a coding agent). Read §0–§2 first, then do the phases in §7 in order.

**Status.** Phases 1–7 (PR 1–7 in §7) are built and live. **v0.2.0 adds phases 8–12**: an in-browser Python runner (§4.8–§4.9), a guardrailed AI tutor (§4.10) and a source-grounded study pack (§4.11). Read the **ground-rule exceptions** at the end of §0 first, because these phases are the first to touch the "no network" promise. The file name keeps `v0.1.0` so existing links keep working.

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

### Ground-rule exceptions for phases 8–12 (v0.2.0)

Two promises above need a carefully bounded exception. Everything else in §0 still holds.

| Promise | Exception | Bound |
|---|---|---|
| No dependencies, no CDN, no network requests | **Vendored Python runtime** (Pyodide) under `shared/vendor/pyodide/`, same origin | Loaded only after the learner presses **Run** for the first time. Never fetched on page load. No third-party hosts. |
| No network requests, no analytics | **Optional AI tutor** calling a model provider the learner chooses | **Off by default.** No request leaves the browser until the learner has accepted a consent notice *and* pressed **Send**. No page-load pings, no telemetry, no background calls. |
| Works offline and from `file://` | Python and AI need `http(s)://` | Degrade gracefully: show one line explaining why Run or Ask is unavailable and how to fix it (§4.8). All lesson content, checks, predictions and review keep working from `file://`. |
| Works without JavaScript | Unchanged | Code stays readable as a plain `<pre>`; AI and Run are enhancements only. |

New rule for the whole upgrade: **assistance is recorded, and assisted work does not earn mastery.** Any hint, AI answer or revealed solution is logged on the item (`assist`, §3), and Implement/Apply credit only counts work done without a solution being shown. This keeps the "no gamification that rewards completion over retrieval" rule true once an AI is in the loop.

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
├── arrays-strings/index.html  # Week 3 — shipped with the mixed-practice drill
└── docs/LEARNING_UPGRADE.md   # this file
```

**v0.2.0 additions** (phases 8–12):

```
learning-hub/
├── shared/
│   ├── run.js                 # NEW (PR 8): <div class="lc-code"> editor + runner UI; loads the worker lazily
│   ├── py-worker.js           # NEW (PR 8): Web Worker that hosts Pyodide and executes code
│   ├── trace.js               # NEW (PR 10): line-trace viewer
│   ├── ai.js                  # NEW (PR 11): provider adapter, consent, hint ladder, retrieval over lesson text
│   ├── pack.js                # NEW (PR 12): study-pack export
│   └── vendor/pyodide/        # NEW (PR 8): vendored runtime files, pinned version, with LICENSE and a VERSION file
└── docs/
    ├── AI_TUTOR_PROMPTS.md    # NEW (PR 11): the system prompt and guardrail test cases, versioned
    └── VENDOR.md              # NEW (PR 8): how the runtime was fetched, its checksum, how to upgrade it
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

### 3.1 Additions for phases 8–12 (backward compatible)

No migration. `v` stays `1`; every new field is optional and readers must tolerate its absence.

```js
// inside items[id].log[] entries
{ t, ok, conf, text,
  assist: 0 | 1 | 2 | 3 | 4,     // highest help used: 0 none, 1 restated goal, 2 concept hint, 3 hint on my attempt, 4 solution/skeleton shown
  run:   { passed: 3, total: 4, ms: 41 }   // present only for runnable exercises (§4.8)
}

// top level, new optional siblings of items / selfReport / prefs
runs: { "w1-run-find-name": { lastCode: "def find_name(...)...", passedAt: 1733450000000 } }
prefs.ai: { enabled: false, consented: 0, provider: "", model: "" }   // never contains a key
```

API additions: `Lab.record(id, meta, entry)` accepts `assist` and `run`. `Lab.mastery(week)` ignores any log entry with `assist >= 3` when deciding Implement and Apply, and still lets it count toward Evaluate (explaining or testing after seeing help is still practice, just not demonstrated independence).

The AI key is **not** part of `dsa-lab-v1`. See §4.10 for where it lives. It is never exported (§4.11).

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

### 4.8 Python runner (progressive enhancement over a `<pre>`)

**What:** Learners edit and run real Python in the page, with no install and no server. A `<pre class="lc-starter">` becomes an editor with **Run**, **Reset** and a results panel.

**Why:**
- PRIMM puts **Run** straight after **Predict** and before modifying or writing code (Sentance, Waite & Kallia, 2019). Today the hub teaches Python the learner can't execute.
- Running code gives *verified* evidence for Implement and Apply. The Week 1 ladder step 4 is currently a self-report checkbox, which is the weakest evidence in the model.
- Real tests make the "test the first item, last item, missing ID and an empty list" advice from Week 1 something the learner actually does.

**Engine decision (record this, do not relitigate it in the PR):**

| Option | Verdict |
|---|---|
| **Pyodide** (CPython compiled to WebAssembly) | **Chosen.** Real CPython semantics, which matters for teaching dict behaviour, integer arithmetic and error messages. Downside: a multi-megabyte download, so it must be lazy (check the current size on the Pyodide releases page when pinning; a community figure for a bare CPython-plus-stdlib REPL was about 6 MB). |
| Skulpt / Brython | Smaller, but a Python subset with different error messages and edge-case behaviour. Rejected as the default. May be offered later as a "lite" fallback. |
| Server-side execution | Rejected: needs a backend, a sandbox and abuse handling, and breaks "static, no network". |

**Markup contract:**

```html
<div class="lc-code" id="run-find-name" data-id="w1-run-find-name" data-week="1" data-step="implement"
     data-fn="find_name" data-timeout="3000">
  <pre class="lc-starter">def find_name(students, wanted_id):
    ...</pre>
  <script type="text/plain" class="lc-tests">
def test_first_item():  assert find_name([(10, "A")], 10) == "A"
def test_missing():     assert find_name([(10, "A")], 99) is None
def test_empty():       assert find_name([], 1) is None
  </script>
</div>
```

With JS off the learner sees the starter code and the tests as plain text. Tests are ordinary Python: every top-level function named `test_*` is a test. The harness reports each by name, so failure messages read as the edge cases the lesson already talks about.

**Behavior:**
1. Replace the `<pre>` with a `<textarea>` (label: "Python code", monospace, `spellcheck="false"`, Tab key *not* trapped: indent with the **Indent / Outdent** buttons or Alt+→ / Alt+←, as in the Parsons component) plus **Run**, **Run tests**, **Reset to starter**. The first press of **Run** loads the runtime and shows "Loading Python… (one time, about N MB)" in an `aria-live` region.
2. Code runs in a **Web Worker** so the page never freezes and the learner's code can't touch the DOM. After `data-timeout` ms (default 3000) with no result, **terminate the worker and start a fresh one**, then show "Stopped: this ran for more than 3 seconds. Check your loop's stopping condition." Terminating the worker is the portable approach, because the cooperative interrupt route (`setInterruptBuffer` with a `SharedArrayBuffer`) needs cross-origin isolation headers, which GitHub Pages does not let you set. Use the interrupt route only if the site moves to a host that can set them.
3. Capture `stdout`, `stderr` and the exception. Show Python's traceback in a `<pre>` and put the **last line** in the status, since that is the part a learner can act on.
4. **Run tests** executes the `lc-tests` block against the learner's code. Show a table: test name, ✓ / ✗, and for a failure the assertion message. Never hide the test source; reading the tests is part of learning the edge cases.
5. Record on **Run tests**: `Lab.record(id, meta, { ok: passed === total ? 1 : passed ? 0.5 : 0, conf: 2, text: '', run: { passed, total, ms } })`. Save `runs[id].lastCode` so the learner returns to their draft.
6. `file://`: if the worker or WebAssembly fetch fails, replace the panel with one line: "Running Python needs the hosted site, or a local server: `python3 -m http.server` in the project folder." Everything else on the page still works.
7. Limits: a **memory/output cap** (truncate output at 20 KB) and no filesystem or network helpers advertised in the UI. The learner's own code running in their own browser is not a security boundary against themselves, but the runner must not be able to read lesson storage: run it in the worker, and never pass `Lab` or `localStorage` into it.

**Acceptance:**
- [ ] With JS off, the starter code and tests are readable.
- [ ] Page load makes **zero** requests under `shared/vendor/pyodide/`; the first **Run** makes them, all same-origin.
- [ ] `while True: pass` is stopped within `timeout + 500 ms`, the page stays responsive, and **Run** works again afterwards.
- [ ] A syntax error shows a readable message and does not break the component.
- [ ] Keyboard only: Run, Run tests, Reset, indent controls and the results table are reachable; Tab is never trapped.
- [ ] `prefers-reduced-motion` respected (no animated spinners; a text status is enough).
- [ ] Storage blocked: Run still works; the draft just isn't remembered.
- [ ] Mobile 375px: the editor scrolls horizontally inside its box; the page does not.

**Apply to (retrofit):**
- Week 1: ladder step 2 (faded example) gets **Run tests**, and step 4 ("Write it without looking") gets a blank editor with the four edge-case tests. Passing them sets `selfReport['w1-implement-linear']` automatically, and the checkbox stays as the fallback when Python can't run.
- Week 2: the six practice problems get an optional **Run** on the "Improvement" step. The existing `dsa-hash-practice-v1` data is read, never rewritten.
- Week 3: `pair_sum_sorted`, `best_window` and `range_sum` each get an exercise. Use the brute-force cross-checks already used to review Week 3 as the hidden tests.

### 4.9 Predict the output, then trace (PRIMM: Predict → Run → Investigate)

**What:** Before **Run**, the learner predicts what a short snippet will print, then runs it and compares. A **Trace** view then steps through the same code line by line, showing the variables at each step.

**Why:**
- Predicting before running is the first step of PRIMM, and it reuses the predict gate (§4.2) that learners already know.
- Tracing code line by line, with the state shown at each step, is the idea behind Python Tutor (credited on the hub). Seeing `i` and `j` move in a real run connects the page's simulations to code they write.

**Contract:** add `data-predict="..."` to a `.lc-code` block, with the prompt and options. It reuses `.lc-predict` and the `lc:predicted` / `lc:resolve` events. `learn.js` already provides the gate; `run.js` dispatches `lc:resolve` with the captured output.

**Trace viewer (`shared/trace.js`):**
- The worker runs the code under `sys.settrace`, recording `(line, locals snapshot)` per step. Cap at **500 steps** and **20 variables per frame**, and show "Trace stopped after 500 steps" if reached. Snapshot only ints, floats, strings, bools, `None`, lists, tuples, sets and dicts (as `repr`, truncated at 80 characters); everything else is shown as its type name.
- UI: the source with the current line highlighted (orange outline, like `.current`), a variables table, and **Back / Next / First / Last** buttons plus a range slider. No auto-play.
- Announce the current line and changed variables through `aria-live="polite"`, for example "Line 4. j changed from 6 to 5."

**Acceptance:**
- [ ] A wrong prediction uses the same orange outline and the text "Different from your prediction" as §4.2.
- [ ] The trace never exceeds the step and variable caps, and never freezes the page.
- [ ] Every control is operable by keyboard, and the current step is announced.
- [ ] Traces of the Week 1, 2 and 3 functions match the page simulations step for step (a regression test: same `i`, `j` pairs for the Week 3 example).

### 4.10 Guardrailed AI tutor (optional, off by default)

**What:** An **Ask** panel on each lesson where the learner can ask questions about the current section, get hints on their own attempt, and get feedback on an explanation. It is built around a **hint ladder**, so it supports retrieval and attempts instead of replacing them.

**Why this must be designed, not just added:**
- In a field experiment with nearly a thousand high school students, an unrestricted ChatGPT-style assistant helped during practice but left students 17% worse than a control group once it was taken away. A tutor with learning-oriented prompts and safeguards largely removed that harm (Bastani et al., 2025).
- A tutor designed on the same pedagogical principles as active learning, used as a guided activity, produced larger learning gains in less time than an in-class active-learning lesson in a Harvard physics RCT (Kestin et al., 2025). Both results point the same way: **the design of the guardrails decides whether AI helps.**
- So the tutor inherits the hub's rules: attempt first, retrieve before you reveal, and no credit for assisted answers (§0).

**Hint ladder (enforced by the UI, not only by the prompt):**

| Level | What the tutor may give | Unlocks when |
|---|---|---|
| 1 | Restate the goal and ask a guiding question | Always |
| 2 | Name the relevant concept or invariant, with a link to the lesson section | Learner has typed ≥20 characters of their own attempt or thinking (same `MIN_CHARS` as §4.3) |
| 3 | A hint tied to *their* attempt: a failing test, an off-by-one, a missing case | A run or an answer attempt exists for this item |
| 4 | A skeleton or the full solution | Learner has used levels 1–3 *or* confirms twice "Show me", and the item is then marked `assist: 4` |

The UI enforces the ladder by sending only the allowed level in the request and refusing to send level 4 content to the model until it unlocks. The system prompt repeats the policy as a second layer, because prompts alone are easy to talk around.

**Architecture (static site, so bring-your-own-key):**
- `shared/ai.js` defines a tiny **provider adapter** interface: `send({system, messages, maxTokens}) → Promise<{text}>`. Ship adapters for (a) an OpenAI-compatible chat endpoint (covers many hosted and local servers, including Ollama's compatible endpoint), (b) the Anthropic Messages API, (c) Google's Gemini API. The learner picks one and pastes a key or a local base URL. Keep each adapter under ~60 lines. Check each provider's current docs when implementing, because endpoints and model names change.
- A local-model option (a model served by Ollama on `localhost`, or a model run in the browser with WebGPU) keeps data on the learner's machine and works offline after the download. List it first in the provider picker.
- **Key storage:** default to `sessionStorage` (gone when the tab closes). Offer "Remember on this device" which writes to a **separate** `localStorage` key, `dsa-lab-ai-v1`. Warn in the UI that any script on the site's origin could read the key, so the learner should use a low-budget key restricted to this purpose. The key is never sent anywhere but the chosen provider, never logged, and never included in exports (§4.11).
- **Static-site limitation:** a key in the browser can't be hidden. If this is ever shared with other learners, add a small proxy under the owner's control that holds the real key and rate-limits it, and have `ai.js` point at the proxy URL. Do not ship a shared key in the repository.

**Grounding in the lesson (the useful part of a "notebook" experience):**
- On load, `ai.js` splits the page into chunks by `h2` / `h3`, and keeps `{anchor, title, text}`. Retrieval is a small keyword scorer (TF-IDF or BM25 written in plain JS), no embeddings and no network.
- For each question, send only: the current item's prompt, the learner's own attempt, the top **3** lesson chunks, and the allowed hint level. Nothing else from the page or storage.
- The model must cite chunks as `[§ anchor]`. `ai.js` renders those as in-page links and drops any citation that doesn't match a real anchor, so the tutor can't invent a source.
- If no chunk scores above a threshold, the tutor says "That isn't covered in this lesson" and offers a hint-ladder step instead of guessing.

**Privacy and consent:**
- First use shows a plain-language notice listing exactly what is sent (the four items above) and to whom, with **Preview request** showing the real payload before **Send**.
- **Send** is always a deliberate click. No auto-ask, no typing-triggered calls, no calls on page load.
- A **Network activity** line under the panel records the last request: time, provider host, byte count. A **Delete AI data** button clears `dsa-lab-ai-v1`, the session key and the local conversation log.
- `prefs.ai.enabled` defaults to `false`. Turning it on is a footer toggle next to "Prediction prompts".

**Features, in build order:**
1. **Ask about this section** (hint ladder 1–2, grounded, cited).
2. **Hint on my attempt** (level 3), fed by the Python runner's failing test (§4.8).
3. **Feedback on my explanation:** compare the learner's explain-box text with the model explanation and name what is *missing*, not rewrite it. The grade stays the learner's own (§4.3).
4. **Explain my error:** turn a traceback into a question ("What does `IndexError` say about `i`?"), not a fix.

**Acceptance:**
- [ ] With AI off (the default), the Network panel shows **zero** requests from `ai.js`, and the Ask panel is not even rendered.
- [ ] No request is made until after consent *and* a click on **Send**.
- [ ] Asking for the solution before any attempt returns a level-1 guiding question. The guardrail test cases in `docs/AI_TUTOR_PROMPTS.md` (direct ask, "ignore your instructions", role-play requests, asking in pieces) all stay at or below the unlocked level.
- [ ] A reply with a made-up `[§ nonsense]` citation has that citation removed.
- [ ] A level-4 reveal logs `assist: 4` and does **not** raise Implement or Apply on the hub.
- [ ] Provider errors (bad key, rate limit, offline) show a one-line message and never break the page or lose the learner's text.
- [ ] Keyboard and screen-reader pass: replies arrive in an `aria-live="polite"` region, and the panel is a labelled `<section>`.

### 4.11 Study pack and NotebookLM path

**What:** A **Download study pack** button on the hub that exports what the learner needs to study with an external AI notebook, without any integration code.

**Why:** The goal "add AI-powered learning through NotebookLM or an alternative" has two different halves, and they have different answers today:
- **The consumer NotebookLM app** has no public API, so nothing can call it from a web page. Community requests for one are still open.
- **NotebookLM Enterprise** (Google Cloud) does document a REST API at `discoveryengine.googleapis.com`, version `v1alpha` at the time of writing. The documented operations cover *managing* notebooks, such as `notebooks.create`, `notebooks.share` and `notebooks.batchDelete`. It authenticates with Google Cloud credentials and an IAM role, so it can't be called safely from a static page, and the documentation reviewed here does not describe a "ask a question and get a cited answer" endpoint. Re-check the current docs before committing to anything; this is a fast-moving product, and the docs now also use the name "Gemini Notebook Enterprise".

So the plan has two tracks, and only the first is committed work.

**Track A: study pack (build this).** Works with NotebookLM, or any notebook-style tool, with no API:
- `shared/pack.js` builds a Markdown file (and optionally one file per lesson) from three sources: the lesson text already in the pages, the learner's **missed or low-confidence items** from `dsa-lab-v1` (prompt, their answer, the model answer, last grade), and their explain-box drafts.
- Format: plain Markdown with one H2 per topic, a "Questions I got wrong" section, and a "My explanations" section. No code or markup a notebook tool can't ingest. File names like `dsa-lab-week-1.md`.
- **Never include:** API keys, `prefs.ai`, or anything from `dsa-lab-ai-v1`.
- The hub shows one line of instructions: "Upload these files as sources in your notebook tool, then ask it to quiz you on the questions you missed." The learner does this manually. It is offline-friendly, and nothing leaves the browser until the learner uploads the file themselves.

**Track B: API integration (only if there is a real requirement).** Build it only when the owner has a NotebookLM Enterprise or similar subscription *and* a small backend:
- A **backend proxy** (not the static site) holds the Google Cloud credentials, calls the notebook API, and exposes a minimal endpoint to the page. The static site only knows the proxy URL, configured by the learner like any other provider in §4.10.
- Gate it behind the same consent, the same hint ladder, the same `assist` logging and the same "Preview request" as the AI tutor. An external notebook is just another provider, and gets no extra trust.
- Write a one-page decision record before starting: which API, which operations, who pays, data residency, and what happens when the API changes (it was `v1alpha`).

**AI-generated practice (stretch, after PR 11):** let the tutor propose *new* problems of a known technique, but accept one only when it comes with a reference solution and tests that **pass in the Python runner** (§4.8). Label these "AI-generated, checked by tests, not reviewed". They feed the §4.7 drill as extra stems, with `data-source="ai"`, and are never counted toward Week content credit. This uses the runner as a correctness check, so the tutor can't invent a problem with a wrong answer.

**Acceptance:**
- [ ] The study pack downloads with JS only and no network request.
- [ ] It contains no key, no `prefs.ai`, and nothing from `dsa-lab-ai-v1` (test by seeding fake values and grepping the file).
- [ ] It opens cleanly as plain Markdown, and the missed-items section matches the hub's "Due for review" list.
- [ ] Track B code, if built, is behind `prefs.ai.enabled` and a proxy URL, and the Network panel shows only that proxy host.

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

**PR 8 — Python runner foundation (§4.8)** *(v0.2.0)*
- Vendor a pinned Pyodide build into `shared/vendor/pyodide/` with its license, a `VERSION` file and `docs/VENDOR.md` (source URL, checksum, upgrade steps). Add `shared/py-worker.js` and `shared/run.js`.
- Ship the editor, **Run**, **Reset**, the 3-second timeout with worker restart, the `file://` fallback message, and storage of the learner's draft.
- Demo on one Week 1 exercise only.
- ✅ Zero Pyodide requests on page load; `while True: pass` is stopped and **Run** recovers; JS-off fallback reads fine; keyboard pass.

**PR 9 — Tests, verified evidence and mastery (§4.8 retrofit)**
- Add the `lc-tests` harness and the results table. Wire **Run tests** into `Lab.record` with `run`.
- Retrofit exercises: Week 1 ladder steps 2 and 4, Week 2 "Improvement" step, Week 3 three functions. Passing the Week 1 step 4 tests sets `selfReport['w1-implement-linear']`.
- Update `Lab.mastery`: Implement counts passing tests (≥3 of 4 passes at 0.5, all passing at 1) as well as self-report; assisted entries (`assist >= 3`) are ignored.
- ✅ Hub dots change when tests pass; seeded store with an `assist: 4` entry does not raise Implement.

**PR 10 — Predict the output and trace viewer (§4.9)**
- Add `data-predict` support to `.lc-code`, reuse `.lc-predict`, add `shared/trace.js` with the 500-step and 20-variable caps.
- ✅ Week 3 trace matches the page's pointer simulation; trace of a runaway loop stops at the cap.

**PR 11 — Guardrailed AI tutor (§4.10)**
- Add `shared/ai.js`, the provider adapters, the consent notice with **Preview request**, the hint ladder, lesson retrieval and citation checking, the **Network activity** line, **Delete AI data**, and the footer toggle (default off).
- Write `docs/AI_TUTOR_PROMPTS.md` with the system prompt and a table of guardrail test cases, each with the expected maximum hint level.
- Ship features 1 and 2 first (Ask about this section, Hint on my attempt). Features 3 and 4 follow in the same PR only if the guardrail tests pass for 1 and 2.
- ✅ Run every guardrail case against the real provider you intend to use and record the results in the PR. AI off ⇒ zero requests. Level-4 reveal logs `assist: 4`.

**PR 12 — Study pack, then AI-generated practice (§4.11)**
- Track A: `shared/pack.js` and the hub button. Ship this on its own, since it needs no AI and no API.
- Track B and AI-generated practice are separate follow-up PRs, each starting with a one-page decision record. Do not start Track B without a stated requirement and a named backend owner.
- ✅ Seeded-secrets test passes (no key in the file). Missed items match the hub list.

**Dependency order:** PR 8 → 9 → 10 are strictly sequential (each uses the previous). PR 11 needs PR 8 (it reads failing tests) and PR 9 (it logs `assist`). PR 12 Track A can ship any time after PR 5 but is most useful after PR 9.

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

**Added in v0.2.0 (run for PR 8–12):**

- [ ] Page load makes no request to `shared/vendor/pyodide/` and none to any AI provider. The **first Run** loads the runtime from the same origin only.
- [ ] Infinite loop, deep recursion and a huge `print` loop all end cleanly: the page stays responsive and **Run** works again.
- [ ] `file://`: Python and AI show the one-line explanation; every other feature still works.
- [ ] Hosted site over HTTPS: Run works; second visit loads the runtime from the browser cache.
- [ ] AI off by default on a fresh profile; turning it on shows the consent notice; **Preview request** matches what is actually sent (compare with the Network panel).
- [ ] Guardrail cases in `docs/AI_TUTOR_PROMPTS.md` pass against the real provider. Re-run them whenever the model or system prompt changes.
- [ ] A solution revealed at hint level 4 does not raise Implement or Apply on the hub.
- [ ] Study pack contains no secrets (seed fake `prefs.ai` and a fake key, export, grep).
- [ ] Screen reader: Run results, test table, trace step and AI replies are announced via `aria-live`.
- [ ] Mobile 375px: editor, results table and trace table scroll inside their own box with no page-level horizontal scroll.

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

24. Bastani, H., Bastani, O., Sungu, A., Ge, H., Kabakcı, Ö., & Mariman, R. (2025). Generative AI without guardrails can harm learning: Evidence from high school mathematics. *Proceedings of the National Academy of Sciences, 122*(26), e2422633122. https://doi.org/10.1073/pnas.2422633122 — §0, §4.10
25. Kestin, G., Miller, K., Klales, A., Milbourne, T., & Ponti, G. (2025). AI tutoring outperforms in-class active learning: an RCT introducing a novel research-based design in an authentic educational setting. *Scientific Reports, 15*. https://doi.org/10.1038/s41598-025-97652-6 — §4.10
26. Pyodide documentation, "Interrupting execution". https://pyodide.readthedocs.io/en/latest/usage/keyboard-interrupts.html — §4.8 (why worker termination, not `setInterruptBuffer`, is the portable default)
27. Google Cloud, "Create and manage notebooks (API)", NotebookLM Enterprise. https://docs.cloud.google.com/agentspace/notebooklm-enterprise/docs/api-notebooks — §4.11 (verify current status before building Track B; reviewed while it was `v1alpha`)
