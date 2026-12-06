/* DSA Learning Lab — interleaved "Which technique?" drill (Design v0.1.0 §4.7).
   Stems are tagged with technique and week. The drill draws from every week up to the page's week. */
(function () {
  'use strict';

  var TECHNIQUES = [
    ['scan', 'Scan the list'],
    ['hash', 'Hash map or set'],
    ['two-pointer', 'Two pointers'],
    ['sliding-window', 'Sliding window'],
    ['prefix-sum', 'Prefix sums']
  ];

  var STEMS = [
    { id: 'w1-find-once', week: 1, technique: 'scan',
      stem: 'You have one unsorted list of 12 student IDs and need to know whether a single given ID is in it. You will ask this once.',
      why: 'One lookup on unsorted data. A scan costs O(n) and needs no setup. Building a hash map also costs O(n), so it only pays off when you ask many times.' },
    { id: 'w1-many-lookups', week: 1, technique: 'hash',
      stem: 'A support tool answers 50,000 “which name belongs to this ID?” questions against the same 10,000 records, which rarely change.',
      why: 'Many repeated exact-key lookups. Pay O(n) once to build a map, then each lookup is expected O(1).' },
    { id: 'w2-duplicates', week: 2, technique: 'hash',
      stem: 'Return True if any value appears more than once in an unsorted list of integers.',
      why: 'Keep a set of values already seen. Each element is checked in expected O(1), so the whole pass is O(n) instead of comparing every pair.' },
    { id: 'w2-two-sum', week: 2, technique: 'hash',
      stem: 'Given an UNSORTED list of integers and a target, return the positions of two numbers that add up to the target.',
      why: 'For each number, look up its complement (target minus the number) in a map of values seen so far. Sorting would lose the original positions.' },
    { id: 'w2-word-count', week: 2, technique: 'hash',
      stem: 'Count how many times each word appears in a log file.',
      why: 'Map each word to a count and add one per occurrence. Expected O(1) per update.' },
    { id: 'w2-anagram', week: 2, technique: 'hash',
      stem: 'Decide whether two strings are anagrams of each other (same letters, same counts).',
      why: 'Count the letters of one string in a map and subtract the counts of the other. All counts must end at zero.' },
    { id: 'w3-sorted-pair', week: 3, technique: 'two-pointer',
      stem: 'Given a SORTED list of integers and a target, find two numbers that add up to the target using O(1) extra space.',
      why: 'Because the list is sorted, put one pointer at each end. A sum that is too big can only shrink by moving the right pointer left; too small, move the left pointer right. O(n) time, O(1) space.' },
    { id: 'w3-palindrome', week: 3, technique: 'two-pointer',
      stem: 'Check whether a string reads the same forwards and backwards.',
      why: 'Compare the first and last characters, then move both pointers inward. One pass, no extra storage.' },
    { id: 'w3-longest-unique', week: 3, technique: 'sliding-window',
      stem: 'Find the length of the longest stretch of a string that has no repeated character.',
      why: 'Grow a window on the right and shrink it from the left whenever a repeat appears. Each character enters and leaves once, so it is O(n).' },
    { id: 'w3-best-three-days', week: 3, technique: 'sliding-window',
      stem: 'Given daily sales for a year, find the best total over any 3 consecutive days in a single pass, using only O(1) extra memory.',
      why: 'Slide a fixed-size window: add the new day, subtract the day that left. One pass, O(n) time and O(1) memory. Prefix sums could also give each total, but they need O(n) extra memory.' },
    { id: 'w3-range-queries', week: 3, technique: 'prefix-sum',
      stem: 'A sensor array never changes. Answer 100,000 questions of the form “what is the total between positions l and r?”',
      why: 'Build running totals once in O(n); each query is then one subtraction, prefix[r+1] minus prefix[l], in O(1).' },
    { id: 'w3-first-negative', week: 3, technique: 'scan',
      stem: 'Return the first negative number in a list you receive once, as a stream, and will not see again.',
      why: 'Nothing is reused, so a single pass that stops at the first match is enough: O(n) time, O(1) space.' }
  ];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function label(t) { for (var i = 0; i < TECHNIQUES.length; i++) if (TECHNIQUES[i][0] === t) return TECHNIQUES[i][1]; return t; }

  /* draw 6 stems: at most 2 per week, never two consecutive with the same technique */
  function draw(maxWeek) {
    var pool = STEMS.filter(function (s) { return s.week <= maxWeek; });
    var want = Math.min(6, pool.length);
    function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    for (var attempt = 0; attempt < 400; attempt++) {
      var perWeek = {}, picked = [];
      shuffle(pool).forEach(function (s) {
        if (picked.length < want && (perWeek[s.week] || 0) < 2) { perWeek[s.week] = (perWeek[s.week] || 0) + 1; picked.push(s); }
      });
      if (picked.length < want) continue;
      for (var k = 0; k < 40; k++) {
        picked = shuffle(picked);
        var ok = true;
        for (var i = 1; i < picked.length; i++) if (picked[i].technique === picked[i - 1].technique) { ok = false; break; }
        if (ok) return picked;
      }
    }
    return shuffle(pool).slice(0, want);
  }

  function build(root) {
    var maxWeek = Number(root.getAttribute('data-week')) || 3;
    var LabRef = window.Lab;
    var href = root.getAttribute('data-href') || 'arrays-strings/index.html#mixed';
    var techs = TECHNIQUES.filter(function (t) { return STEMS.some(function (s) { return s.week <= maxWeek && s.technique === t[0]; }); });
    var round = [], idx = 0, right = 0;

    function start() {
      round = draw(maxWeek); idx = 0; right = 0; show();
    }

    function show() {
      root.textContent = '';
      root.appendChild(el('p', 'lc-banner', 'Mixed practice feels harder than doing one topic at a time. That difficulty is part of how it works.'));
      if (idx >= round.length) return summary();
      var s = round[idx];
      var card = el('section', 'lc-check lc-drillq');
      var hid = 'drq-' + idx;
      card.setAttribute('aria-labelledby', hid);
      card.appendChild(el('span', 'lc-tag', 'Question ' + (idx + 1) + ' of ' + round.length));
      var h = el('h3', null, s.stem); h.id = hid; card.appendChild(h);
      var fs = el('fieldset'); fs.appendChild(el('legend', null, 'Which technique fits?'));
      var chips = el('div', 'lc-chips'); fs.appendChild(chips);
      var picked = null;
      var gname = 'drill-' + idx + '-' + Math.random().toString(36).slice(2, 6);
      techs.forEach(function (t) {
        var l = el('label', 'lc-chip'); var r = el('input');
        r.type = 'radio'; r.name = gname; r.value = t[0];
        r.addEventListener('change', function () { picked = t[0]; sync(); });
        l.appendChild(r); l.appendChild(document.createTextNode(t[1])); chips.appendChild(l);
      });
      card.appendChild(fs);
      var tid = 'drj-' + idx;
      var lab = el('label', null, 'One-line justification: why that technique?'); lab.setAttribute('for', tid);
      var ta = el('textarea'); ta.id = tid; ta.rows = 2;
      card.appendChild(lab); card.appendChild(ta);
      var acts = el('div', 'lc-actions');
      var go = el('button', null, 'Check my choice'); go.type = 'button'; go.disabled = true;
      acts.appendChild(go); card.appendChild(acts);
      var out = el('div'); out.setAttribute('aria-live', 'polite'); card.appendChild(out);
      function sync() { go.disabled = !(picked && ta.value.trim()); }
      ta.addEventListener('input', sync);
      go.addEventListener('click', function () {
        var correct = picked === s.technique;
        if (correct) right += 1;
        var answer = 'Technique: ' + label(s.technique) + '. ' + s.why;
        if (LabRef) LabRef.record('drill-' + s.id, { week: s.week, kind: 'check', step: 'apply', href: href, prompt: s.stem, answer: answer },
          { ok: correct ? 1 : 0, conf: 2, text: label(picked) + ' — ' + ta.value.trim() });
        go.disabled = true; ta.disabled = true;
        Array.prototype.forEach.call(chips.querySelectorAll('input'), function (i) { i.disabled = true; });
        out.textContent = '';
        var res = el('p', correct ? 'lc-pred-ok' : 'lc-pred-diff', correct ? '✓ Right technique: ' + label(s.technique) + '.' : 'Different from your choice. The better fit is ' + label(s.technique) + '.');
        res.style.padding = '8px 12px';
        out.appendChild(res);
        var ans = el('div', 'lc-answer');
        ans.appendChild(el('p', null, s.why));
        ans.appendChild(el('p', 'lc-hint', 'From week ' + s.week + '. Compare with your justification above.'));
        out.appendChild(ans);
        var nx = el('button', null, idx + 1 < round.length ? 'Next question' : 'See results'); nx.type = 'button';
        nx.addEventListener('click', function () { idx += 1; show(); var f = root.querySelector('h3,h4'); if (f) { f.tabIndex = -1; f.focus(); } });
        var w = el('div', 'lc-actions'); w.appendChild(nx); out.appendChild(w);
        nx.focus();
      });
      root.appendChild(card);
    }

    function summary() {
      var box = el('section', 'lc-check');
      var h = el('h3', null, 'Round complete: ' + right + ' of ' + round.length + ' techniques matched');
      h.tabIndex = -1; box.appendChild(h);
      box.appendChild(el('p', null, 'Questions you missed are scheduled for review on the home page. Mixed practice that felt uncomfortable is doing its job.'));
      var again = el('button', null, 'Start another round'); again.type = 'button';
      again.addEventListener('click', start);
      var a = el('div', 'lc-actions'); a.appendChild(again); box.appendChild(a);
      root.appendChild(box);
      h.focus();
    }

    var intro = el('div');
    intro.appendChild(el('p', 'lc-banner', 'Mixed practice feels harder than doing one topic at a time. That difficulty is part of how it works.'));
    intro.appendChild(el('p', null, 'Six short problems drawn from weeks 1 to ' + maxWeek + ', no more than two per week. Choose the technique and say why before you see the answer.'));
    var begin = el('button', null, 'Start a mixed round'); begin.type = 'button';
    begin.addEventListener('click', start);
    var w = el('div', 'lc-actions'); w.appendChild(begin); intro.appendChild(w);
    root.textContent = ''; root.appendChild(intro);
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('#lc-drill'), build);
  }
  window.LabDrill = { stems: STEMS, techniques: TECHNIQUES, draw: draw };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
