/* DSA Learning Lab — shared storage, scheduler and components (Design v0.1.0 §3–§5.4).
   No dependencies. Every storage call is wrapped; the page works without storage. */
(function () {
  'use strict';

  var KEY = 'dsa-lab-v1';
  var INTERVALS = [1, 3, 7, 16, 35];
  var DAY = 864e5;

  /* ---------- storage ---------- */
  var mem = null;
  function blank() { return { v: 1, items: {}, selfReport: {}, prefs: { focusMode: true, skipScaffolds: false, predictions: true } }; }
  function load() {
    if (mem) return mem;
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { d = null; }
    if (!d || typeof d !== 'object' || d.v !== 1) d = blank();
    d.items = d.items || {};
    d.selfReport = d.selfReport || {};
    d.prefs = d.prefs || blank().prefs;
    mem = d;
    return mem;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(load())); return true; } catch (e) { return false; }
  }
  function dayOf(t) { return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / DAY); }

  function notify() { try { document.dispatchEvent(new CustomEvent('lc:record')); } catch (e) { /* no DOM */ } }

  /* ---------- Lab API ---------- */
  var Lab = {
    get: function (id) { return load().items[id] || null; },

    /* register an item so mastery knows it exists; never touches the log */
    seen: function (id, meta) {
      var s = load();
      if (!s.items[id]) {
        s.items[id] = { week: meta.week, kind: meta.kind, step: meta.step, href: meta.href, prompt: meta.prompt, answer: meta.answer || '', log: [], sr: { stage: 0, due: 0, sessionsOk: 0 } };
      } else {
        var it = s.items[id];
        it.week = meta.week; it.kind = meta.kind; it.step = meta.step; it.href = meta.href; it.prompt = meta.prompt;
        if (meta.answer) it.answer = meta.answer;
      }
      return s.items[id];
    },

    /* entry: { ok: 1|0.5|0|null, conf: 3|2|1, text } */
    record: function (id, meta, entry) {
      var it = Lab.seen(id, meta);
      var now = Date.now();
      it.log.push({ t: now, ok: entry.ok, conf: entry.conf, text: entry.text || '' });
      if (it.log.length > 20) it.log.splice(0, it.log.length - 20);
      var sr = it.sr, today = dayOf(now);
      if (entry.ok === null || entry.ok === undefined) { save(); notify(); return it; }   // skips don't schedule
      var first = it.log.filter(function (e) { return e.ok !== null; }).length === 1;
      if (entry.ok === 1) {
        if (sr.lastOkDay !== today) { sr.sessionsOk += 1; sr.lastOkDay = today; }
        if (first) { sr.stage = 0; sr.due = today + 1; }          // new items enter at stage 0, due tomorrow
        else { sr.stage = Math.min(sr.stage + 1, INTERVALS.length - 1); sr.due = today + INTERVALS[sr.stage]; }
        sr.star = false;
      } else {
        sr.stage = Math.max(sr.stage - 1, 0);
        sr.due = today;                                            // relearn to criterion this session
        sr.star = entry.conf === 3;                                // confident miss
      }
      save();
      notify();
      return it;
    },

    due: function (now) {
      var today = dayOf(now || Date.now()), s = load(), out = [];
      Object.keys(s.items).forEach(function (id) {
        var it = s.items[id];
        if (it.log.length && it.sr.due <= today && (it.kind === 'check' || it.kind === 'explain')) out.push(Object.assign({ id: id }, it));
      });
      return out;
    },

    mastery: function (week) {
      var s = load(), items = [];
      Object.keys(s.items).forEach(function (id) { if (s.items[id].week === week) items.push(s.items[id]); });
      function all(list, test) { return list.length ? (list.every(test) ? 1 : (list.some(test) ? 0.5 : 0)) : 0; }
      function ofKind(k) { return items.filter(function (i) { return i.kind === k; }); }
      function answered(i) { return i.log.some(function (e) { return e.ok !== null && e.ok !== undefined; }); }
      var checks = ofKind('check').filter(function (i) { return i.step !== 'apply'; });
      var drill = ofKind('check').filter(function (i) { return i.step === 'apply'; }).filter(function (i) { return i.log.some(function (e) { return e.ok === 1; }); }).length;
      function srKeys(kind) { return Object.keys(s.selfReport).filter(function (k) { return k.indexOf('w' + week + '-' + kind + '-') === 0; }); }
      function srState(keys) { return keys.length ? all(keys, function (k) { return s.selfReport[k]; }) : 0; }
      var impl = srState(srKeys('implement')), appl = srState(srKeys('apply'));
      if (week === 2) {   // read-only: Week 2 practice app (dsa-hash-practice-v1)
        var pr = {};
        try { pr = JSON.parse(localStorage.getItem('dsa-hash-practice-v1')) || {}; } catch (e) { pr = {}; }
        var count = function (idx) {
          return Object.keys(pr).filter(function (k) { var n = pr[k] && pr[k].notes; return n && typeof n[idx] === 'string' && n[idx].trim().length >= 20; }).length;
        };
        var lvl = function (n) { return n >= 3 ? 1 : n >= 1 ? 0.5 : 0; };
        impl = Math.max(impl, lvl(count(0)));
        appl = Math.max(appl, lvl(count(2)));
      }
      appl = Math.max(appl, drill >= 3 ? 1 : drill >= 1 ? 0.5 : 0);
      return {
        understand: all(ofKind('predict'), answered),
        explain: all(ofKind('explain'), function (i) { return i.log.some(function (e) { return (e.text || '').length >= 20; }); }),
        implement: impl,
        apply: appl,
        evaluate: all(checks, answered),
        revisit: all(checks, function (i) { return i.sr.sessionsOk >= 2; })
      };
    },

    selfReport: function (name, val) {
      var s = load();
      if (val === undefined) return !!s.selfReport[name];
      s.selfReport[name] = !!val; save(); return !!val;
    },

    pref: function (name, val) {
      var s = load();
      if (val === undefined) return s.prefs[name];
      s.prefs[name] = val; save(); return val;
    },

    dayOf: dayOf
  };
  window.Lab = Lab;

  /* ---------- helpers ---------- */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var uid = 0;
  function nid(p) { uid += 1; return p + '-' + uid; }

  function siteBase() {
    var s = document.querySelector('script[src$="shared/learn.js"]');
    var u = s ? s.src : '';
    return u ? u.slice(0, u.length - 'shared/learn.js'.length) : '';
  }
  var BASE = siteBase();
  function hrefFor(node) {
    var here = location.href.split('#')[0];
    var rel = BASE && here.indexOf(BASE) === 0 ? here.slice(BASE.length) : here;
    return rel + (node.id ? '#' + node.id : '');
  }

  var GRADES = [['Got it', 1], ['Partly', 0.5], ['Missed', 0]];
  var CONF = [['Sure', 3, '●●●'], ['Unsure', 2, '●●○'], ['Guessing', 1, '●○○']];
  function gradeName(ok) { return ok === 1 ? 'Got it' : ok === 0.5 ? 'Partly' : ok === 0 ? 'Missed' : 'Skipped'; }
  function confName(c) { return c === 3 ? 'Sure' : c === 2 ? 'Unsure' : 'Guessing'; }
  function ago(t) {
    var d = dayOf(Date.now()) - dayOf(t);
    return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago';
  }

  function gradeRow(onGrade) {
    var row = el('div', 'lc-actions lc-grade');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Grade your answer');
    GRADES.forEach(function (g) {
      var b = el('button', 'grade-btn' + (g[1] === 1 ? '' : ' secondary'), g[0]);
      b.type = 'button';
      b.addEventListener('click', function () { onGrade(g[1]); });
      row.appendChild(b);
    });
    return row;
  }

  function lastLine(item) {
    if (!item || !item.log.length) return null;
    var e = item.log[item.log.length - 1];
    if (e.ok === null || e.ok === undefined) return null;
    return 'Last time: ' + gradeName(e.ok) + ' · ' + confName(e.conf) + ' · ' + ago(e.t);
  }

  function missCallout(conf, ok) {
    if (conf === 3 && ok < 1) {
      var c = el('p', 'lc-callout--miss', '⚠ Confident miss — these are worth a second look. It is in your review queue.');
      return c;
    }
    return null;
  }

  /* ---------- 4.1 retrieval check ---------- */
  /* Shared flow: ask -> reveal -> self-grade. Used on lesson pages and inline on the hub. */
  function runCheck(o) {
    var id = o.id, meta = o.meta, body = o.body, last = o.last;
    var conf = 0;
    function ask() {
      body.textContent = '';
      conf = 0;
      var ll = lastLine(Lab.get(id));
      last.textContent = ll || '';
      var tid = nid('lca');
      var lab = el('label', null, 'Your answer'); lab.setAttribute('for', tid);
      var ta = el('textarea'); ta.id = tid; ta.rows = 3;
      var fs = el('fieldset'); fs.appendChild(el('legend', null, 'How sure are you?'));
      var chips = el('div', 'lc-chips'); fs.appendChild(chips);
      var gname = nid('lcc');
      CONF.forEach(function (c) {
        var l = el('label', 'lc-chip');
        var r = el('input'); r.type = 'radio'; r.name = gname; r.value = String(c[1]);
        r.addEventListener('change', function () { conf = c[1]; sync(); });
        l.appendChild(r);
        var ic = el('span', null, c[2]); ic.setAttribute('aria-hidden', 'true');
        l.appendChild(ic); l.appendChild(document.createTextNode(c[0]));
        chips.appendChild(l);
      });
      var acts = el('div', 'lc-actions');
      var reveal = el('button', null, 'Reveal answer'); reveal.type = 'button'; reveal.disabled = true;
      var idk = el('button', 'secondary', 'I don’t know yet'); idk.type = 'button';
      acts.appendChild(reveal); acts.appendChild(idk);
      var hint = el('p', 'lc-hint', 'Commit to an answer first, then pick how sure you are. A wrong attempt still helps you learn the answer.');
      function sync() { reveal.disabled = !(ta.value.trim() && conf); }
      ta.addEventListener('input', sync);
      reveal.addEventListener('click', function () { showAnswer(ta.value.trim(), conf); });
      idk.addEventListener('click', function () { showAnswer('', 1); });
      body.appendChild(lab); body.appendChild(ta); body.appendChild(fs); body.appendChild(acts); body.appendChild(hint);
    }

    function showAnswer(text, c) {
      body.textContent = '';
      var ans = el('div', 'lc-answer');
      ans.tabIndex = -1;
      ans.setAttribute('aria-live', 'polite');
      var grid = el('div', 'lc-compare');
      var mine = el('div');
      mine.appendChild(el('span', 'lc-label', 'Your answer'));
      mine.appendChild(el('p', 'lc-mine', text || '(no answer — you said you don’t know yet)'));
      var model = el('div');
      model.appendChild(el('span', 'lc-label', 'Model answer'));
      o.answerNodes().forEach(function (n) { model.appendChild(n); });
      grid.appendChild(mine); grid.appendChild(model);
      ans.appendChild(grid);
      body.appendChild(ans);
      body.appendChild(el('p', 'lc-hint', 'Compare the two, then grade yourself honestly.'));
      body.appendChild(gradeRow(function (ok) { done(text, c, ok); }));
      ans.focus();
    }

    function done(text, c, ok) {
      Lab.record(id, meta, { ok: ok, conf: c, text: text });
      var grade = body.querySelector('.lc-grade');
      if (grade) grade.remove();
      var hint = body.querySelector('.lc-hint'); if (hint) hint.remove();
      var res = el('p', 'lc-result', 'Recorded: ' + gradeName(ok) + ' · ' + confName(c));
      res.setAttribute('role', 'status');
      body.appendChild(res);
      var co = missCallout(c, ok);
      if (co) body.appendChild(co);
      if (!o.noRetry) {
        var again = el('button', 'secondary', 'Try again'); again.type = 'button';
        again.addEventListener('click', ask);
        var wrap = el('div', 'lc-actions'); wrap.appendChild(again);
        body.appendChild(wrap);
      }
      if (o.onRecorded) o.onRecorded(ok, c);
    }
    return { ask: ask };
  }

  function buildCheck(det) {
    var id = det.getAttribute('data-id');
    var summary = det.querySelector('summary');
    var answerSrc = det.querySelector('.lc-answer');
    if (!id || !summary || !answerSrc) return;
    var meta = {
      week: Number(det.getAttribute('data-week')) || 0, kind: 'check',
      step: det.getAttribute('data-step') || 'evaluate', href: hrefFor(det), prompt: summary.textContent.trim(),
      answer: answerSrc.textContent.trim()
    };
    Lab.seen(id, meta);

    var sec = el('section', 'lc-check');
    sec.setAttribute('data-lc-id', id);
    sec.id = det.id || '';
    var qid = nid('lcq');
    sec.setAttribute('aria-labelledby', qid);
    sec.appendChild(el('span', 'lc-tag', 'Check'));
    var h = el('h3', null, meta.prompt); h.id = qid;
    sec.appendChild(h);
    var last = el('p', 'lc-last');
    sec.appendChild(last);
    var body = el('div');
    sec.appendChild(body);
    var print = el('div', 'lc-print lc-answer');
    print.appendChild(answerSrc.cloneNode(true));

    var flow = runCheck({
      id: id, meta: meta, body: body, last: last,
      answerNodes: function () { return Array.prototype.map.call(answerSrc.childNodes, function (n) { return n.cloneNode(true); }); }
    });
    // returning learner: show last result and a Try again button first
    var ll = lastLine(Lab.get(id));
    if (ll) {
      last.textContent = ll;
      var again = el('button', 'secondary', 'Try again'); again.type = 'button';
      again.addEventListener('click', flow.ask);
      var wrap = el('div', 'lc-actions'); wrap.appendChild(again);
      body.appendChild(wrap);
    } else {
      flow.ask();
    }
    sec.appendChild(print);
    det.parentNode.replaceChild(sec, det);
  }

  /* ---------- 4.3 explain box ---------- */
  var MIN_CHARS = 20;
  function buildExplain(box) {
    var id = box.getAttribute('data-id');
    var prompt = box.getAttribute('data-prompt');
    var modelSrc = box.querySelector('.lc-model');
    if (!id || !prompt || !modelSrc) return;
    var meta = {
      week: Number(box.getAttribute('data-week')) || 0, kind: 'explain',
      step: box.getAttribute('data-step') || 'explain', href: hrefFor(box), prompt: prompt,
      answer: modelSrc.textContent.trim()
    };
    var item = Lab.seen(id, meta);
    var prior = item.log.length ? item.log[item.log.length - 1].text : '';

    var sec = el('section', 'lc-explain');
    sec.setAttribute('data-lc-id', id);
    if (box.id) sec.id = box.id;
    var qid = nid('lcq');
    sec.setAttribute('aria-labelledby', qid);
    sec.appendChild(el('span', 'lc-tag', 'Explain it'));
    var h = el('h3', null, prompt); h.id = qid;
    sec.appendChild(h);
    var ll = lastLine(item);
    if (ll) sec.appendChild(el('p', 'lc-last', ll));
    var tid = nid('lce');
    var lab = el('label', null, 'Your explanation'); lab.setAttribute('for', tid);
    var ta = el('textarea'); ta.id = tid; ta.rows = 4; ta.value = prior;
    var acts = el('div', 'lc-actions');
    var cmp = el('button', null, 'Compare with a model explanation'); cmp.type = 'button';
    acts.appendChild(cmp);
    var hint = el('p', 'lc-hint');
    var out = el('div');
    function sync() {
      var n = ta.value.trim().length;
      cmp.disabled = n < MIN_CHARS;
      hint.textContent = n < MIN_CHARS ? 'Write at least ' + MIN_CHARS + ' characters in your own words (' + n + ' so far). Your draft is saved on this device.' : 'Ready to compare.';
    }
    ta.addEventListener('input', sync);
    cmp.addEventListener('click', function () {
      var text = ta.value.trim();
      out.textContent = '';
      var ans = el('div', 'lc-answer'); ans.tabIndex = -1; ans.setAttribute('aria-live', 'polite');
      var grid = el('div', 'lc-compare');
      var mine = el('div'); mine.appendChild(el('span', 'lc-label', 'Your explanation')); mine.appendChild(el('p', 'lc-mine', text));
      var model = el('div'); model.appendChild(el('span', 'lc-label lc-model-label', 'Model explanation'));
      Array.prototype.forEach.call(modelSrc.childNodes, function (n) { model.appendChild(n.cloneNode(true)); });
      grid.appendChild(mine); grid.appendChild(model); ans.appendChild(grid);
      out.appendChild(ans);
      out.appendChild(el('p', 'lc-hint', 'Does yours say the same thing, even in different words? Grade it.'));
      out.appendChild(gradeRow(function (ok) {
        Lab.record(id, meta, { ok: ok, conf: 2, text: text });
        out.querySelector('.lc-grade').remove();
        var hh = out.querySelector('.lc-hint'); if (hh) hh.remove();
        var res = el('p', 'lc-result', 'Recorded: ' + gradeName(ok)); res.setAttribute('role', 'status');
        out.appendChild(res);
      }));
      ans.focus();
    });
    sec.appendChild(lab); sec.appendChild(ta); sec.appendChild(acts); sec.appendChild(hint); sec.appendChild(out);
    var print = el('div', 'lc-print lc-answer');
    Array.prototype.forEach.call(modelSrc.childNodes, function (n) { print.appendChild(n.cloneNode(true)); });
    sec.appendChild(print);
    sync();
    box.parentNode.replaceChild(sec, box);
  }

  /* ---------- 4.2 predict gate ---------- */
  function buildPredict(g) {
    var id = g.getAttribute('data-id');
    var basePrompt = g.getAttribute('data-prompt') || '';
    var numeric = g.hasAttribute('data-numeric');
    var options = (g.getAttribute('data-options') || '').split('|').filter(Boolean);
    if (!id || (!numeric && !options.length)) return;
    var meta = { week: Number(g.getAttribute('data-week')) || 0, kind: 'predict', step: g.getAttribute('data-step') || 'understand', href: hrefFor(g), prompt: basePrompt };
    Lab.seen(id, meta);
    var lockedMsg = g.getAttribute('data-locked') || 'Now run it and see.';
    var ctls = (g.getAttribute('data-for') || '').split(',').map(function (n) { return document.getElementById(n.trim()); }).filter(Boolean);
    var st = 'idle', value = null, prompt = basePrompt;
    var form = el('div'), out = el('p', 'lc-pred-out');
    out.setAttribute('role', 'status'); out.setAttribute('aria-live', 'polite');
    g.textContent = '';
    g.appendChild(form); g.appendChild(out);
    function setCtl(dis) { ctls.forEach(function (c) { c.disabled = dis; }); }
    function focusCtl() { if (ctls[0] && ctls[0].focus) ctls[0].focus(); }
    function tag() { return el('span', 'lc-tag lc-tag--predict', 'Predict first'); }

    function close() { st = 'closed'; value = null; out.textContent = ''; out.className = 'lc-pred-out'; form.textContent = ''; g.hidden = true; }

    function open(e) {
      if (e && e.detail && e.detail.prompt) prompt = e.detail.prompt;
      st = 'open'; value = null; out.textContent = ''; out.className = 'lc-pred-out'; form.textContent = '';
      if (Lab.pref('predictions') === false) { st = 'off'; g.hidden = true; setCtl(false); return; }
      g.hidden = false; setCtl(true);
      form.appendChild(tag());
      var fs = el('fieldset'); fs.className = 'lc-pfs';
      fs.appendChild(el('legend', null, prompt));
      var lock = el('button', null, 'Lock in prediction'); lock.type = 'button'; lock.disabled = true;
      if (numeric) {
        var iid = nid('lcn');
        var lab = el('label', 'vh', 'Your prediction (a whole number)'); lab.setAttribute('for', iid);
        var inp = el('input'); inp.type = 'number'; inp.id = iid; inp.min = '1'; inp.step = '1'; inp.className = 'lc-num';
        inp.addEventListener('input', function () { var n = Number(inp.value); value = inp.value.trim() !== '' && isFinite(n) ? String(n) : null; lock.disabled = value === null; });
        fs.appendChild(lab); fs.appendChild(inp);
      } else {
        var chips = el('div', 'lc-chips'); fs.appendChild(chips);
        var gname = nid('lcp');
        options.forEach(function (o) {
          var l = el('label', 'lc-chip'), r = el('input');
          r.type = 'radio'; r.name = gname; r.value = o;
          r.addEventListener('change', function () { value = o; lock.disabled = false; });
          l.appendChild(r); l.appendChild(document.createTextNode(o)); chips.appendChild(l);
        });
      }
      var acts = el('div', 'lc-actions');
      var skip = el('button', 'secondary', 'Skip prediction'); skip.type = 'button';
      acts.appendChild(lock); acts.appendChild(skip);
      form.appendChild(fs); form.appendChild(acts);
      lock.addEventListener('click', function () {
        st = 'locked';
        form.textContent = '';
        form.appendChild(tag());
        form.appendChild(el('p', 'lc-result', 'Your prediction: ' + value + '. ' + lockedMsg));
        setCtl(false); focusCtl();
        g.dispatchEvent(new CustomEvent('lc:predicted', { bubbles: true, detail: { value: value } }));
      });
      skip.addEventListener('click', function () {
        st = 'skipped';
        Lab.record(id, meta, { ok: null, conf: 2, text: '' });
        form.textContent = '';
        form.appendChild(el('p', 'lc-hint', 'Prediction skipped. You can predict next time.'));
        setCtl(false); focusCtl();
      });
    }

    g.addEventListener('lc:open', open);
    g.addEventListener('lc:close', close);
    g.addEventListener('lc:resolve', function (e) {
      if (st !== 'locked') return;
      var actual = String(e.detail && e.detail.actual);
      var ok = value === actual;
      Lab.record(id, meta, { ok: ok ? 1 : 0, conf: 2, text: value + ' → ' + actual });
      st = 'resolved';
      out.className = 'lc-pred-out ' + (ok ? 'lc-pred-ok' : 'lc-pred-diff');
      out.textContent = 'You predicted ' + value + ' — actual ' + actual + '. ' + (ok ? '✓ Matches your prediction.' : 'Different from your prediction — worth a second look at why.');
    });
    document.addEventListener('lc:prefs', function () { if (st === 'open' || st === 'off') open(); });
    if (g.getAttribute('data-start') === 'closed') close(); else open();
  }

  function predictToggle() {
    var foot = document.querySelector('footer');
    if (!foot) return;
    var p = el('p', 'lc-prefs');
    var b = el('button', 'secondary'); b.type = 'button';
    function label() { var on = Lab.pref('predictions') !== false; b.textContent = 'Prediction prompts: ' + (on ? 'on' : 'off'); b.setAttribute('aria-pressed', String(on)); }
    b.addEventListener('click', function () {
      Lab.pref('predictions', Lab.pref('predictions') === false);
      label();
      document.dispatchEvent(new CustomEvent('lc:prefs'));
    });
    label(); p.appendChild(b); foot.appendChild(p);
  }

  /* ---------- 4.4 section rail + focus mode ---------- */
  function buildRail() {
    var nav = document.querySelector('nav.lc-rail');
    if (!nav) return;
    var focusable = nav.getAttribute('data-focus') === 'on';
    var links = Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]'));
    var secs = [];
    links.forEach(function (a) {
      var sec = document.getElementById(a.getAttribute('href').slice(1));
      if (sec) { sec.classList.add('lc-section'); secs.push({ a: a, sec: sec }); }
    });
    if (!secs.length) return;

    function itemsOf(sec) {
      var ids = [];
      Array.prototype.forEach.call(sec.querySelectorAll('[data-lc-id],.lc-predict[data-id]'), function (n) {
        var isGate = n.classList.contains('lc-predict');
        if (isGate && Lab.pref('predictions') === false) return;
        ids.push(isGate ? n.getAttribute('data-id') : n.getAttribute('data-lc-id'));
      });
      return ids;
    }
    function paintDone() {
      secs.forEach(function (x) {
        var ids = itemsOf(x.sec);
        var done = ids.length > 0 && ids.every(function (i) {
          var it = Lab.get(i);
          return it && it.log.some(function (e) { return e.ok !== null && e.ok !== undefined; });
        });
        Array.prototype.forEach.call(x.a.querySelectorAll('.lc-tick'), function (n) { n.remove(); });
        x.a.classList.toggle('lc-done', done);
        if (done) {
          var t = el('span', 'lc-tick', '✓'); t.setAttribute('aria-hidden', 'true');
          x.a.appendChild(document.createTextNode(' ')); x.a.appendChild(t);
          x.a.appendChild(el('span', 'vh', ' (done)'));
        }
      });
    }
    function setCurrent(sec) {
      secs.forEach(function (x) { if (x.sec === sec) x.a.setAttribute('aria-current', 'location'); else x.a.removeAttribute('aria-current'); });
    }

    var focus = focusable && Lab.pref('focusMode') !== false;
    var cur = secs[0].sec;
    function apply(scroll) {
      secs.forEach(function (x) { x.sec.hidden = focus && x.sec !== cur; });
      document.documentElement.classList.toggle('lc-focus', focus);
      if (focus) setCurrent(cur);
      if (scroll) { cur.scrollIntoView(); var h = cur.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    }
    function secOf(node) { var n = node; while (n && !(n.classList && n.classList.contains('lc-section'))) n = n.parentNode; return n; }
    function route(scroll) {
      var h = location.hash.slice(1);
      var t = h ? document.getElementById(h) : null;
      var sec = t ? secOf(t) : null;
      if (sec) cur = sec;
      apply(false);
      if (t && scroll && sec) t.scrollIntoView();
    }

    if (focusable) {
      secs.forEach(function (x, i) {
        var nxt = secs[i + 1];
        if (!nxt) return;
        var wrap = el('div', 'lc-continue');
        var b = el('button', null, 'Continue to ' + nxt.a.textContent.replace(/\s*✓.*$/, '').trim() + ' →');
        b.type = 'button';
        b.addEventListener('click', function () { cur = nxt.sec; apply(true); try { history.replaceState(null, '', '#' + nxt.sec.id); } catch (e) { /* ignore */ } });
        wrap.appendChild(b); x.sec.appendChild(wrap);
      });
      var tg = el('button', 'secondary lc-focus-toggle'); tg.type = 'button';
      var lab = function () { tg.textContent = 'Focus mode: ' + (focus ? 'on' : 'off'); tg.setAttribute('aria-pressed', String(focus)); };
      tg.addEventListener('click', function () { focus = !focus; Lab.pref('focusMode', focus); lab(); apply(false); });
      lab(); nav.appendChild(tg);
      window.addEventListener('hashchange', function () { route(true); });
    }
    secs.forEach(function (x) {
      x.a.addEventListener('click', function () { if (focus) { cur = x.sec; } });
    });

    if ('IntersectionObserver' in window) {
      var vis = {};
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { vis[en.target.id] = en.isIntersecting; });
        if (focus) return;
        for (var i = 0; i < secs.length; i++) { if (vis[secs[i].sec.id]) { setCurrent(secs[i].sec); return; } }
      }, { rootMargin: '-15% 0px -60% 0px' });
      secs.forEach(function (x) { io.observe(x.sec); });
    }

    document.addEventListener('lc:record', paintDone);
    document.addEventListener('lc:prefs', paintDone);
    paintDone();
    route(true);
    if (!focus && !location.hash) setCurrent(secs[0].sec);
  }

  /* ---------- 5.1 / 5.2 hub: due-for-review panel + mastery dots ---------- */
  var STEPS = [['understand', 'Understand'], ['explain', 'Explain'], ['implement', 'Implement'], ['apply', 'Apply'], ['evaluate', 'Evaluate'], ['revisit', 'Revisit']];
  var STATE_TEXT = { 0: 'not started', 0.5: 'in progress', 1: 'done' };

  function answeredItems() {
    var s = load();
    return Object.keys(s.items).filter(function (id) {
      return s.items[id].log.some(function (e) { return e.ok !== null && e.ok !== undefined; });
    });
  }
  function dayName(day) {
    var diff = day - dayOf(Date.now());
    if (diff <= 1) return 'tomorrow';
    var d = new Date(day * DAY + new Date().getTimezoneOffset() * 60000);
    try { return d.toLocaleDateString(undefined, { weekday: 'long' }); } catch (e) { return 'in ' + diff + ' days'; }
  }

  function buildMastery() {
    Array.prototype.forEach.call(document.querySelectorAll('.lc-mastery'), function (box) {
      var planned = box.hasAttribute('data-planned');
      var week = Number(box.getAttribute('data-week')) || 0;
      var m = planned ? null : Lab.mastery(week);
      var dueSteps = {};
      if (!planned) Lab.due().forEach(function (it) { if (it.week === week) dueSteps[it.step] = true; });
      box.textContent = '';
      var ul = el('ul', 'lc-dots');
      if (planned) ul.setAttribute('aria-hidden', 'true'); else ul.setAttribute('aria-label', 'Progress for Week ' + week);
      STEPS.forEach(function (st) {
        var v = planned ? 0 : m[st[0]];
        var li = el('li', 'lc-dotitem');
        var d = el('span', 'lc-dot lc-dot--' + (v === 1 ? 'full' : v === 0.5 ? 'half' : 'none') + (dueSteps[st[0]] ? ' lc-dot--due' : ''));
        d.setAttribute('aria-hidden', 'true');
        li.appendChild(d);
        li.appendChild(el('span', 'lc-dl', st[1]));
        if (!planned) {
          var t = ': ' + STATE_TEXT[v] + (dueSteps[st[0]] ? ', review due' : '');
          li.appendChild(el('span', 'vh', t));
          if (dueSteps[st[0]]) li.appendChild(el('span', 'lc-duetxt', ' · due'));
        }
        ul.appendChild(li);
      });
      box.appendChild(ul);
      if (planned) box.appendChild(el('span', 'lc-planned', 'Planned'));
    });
  }

  function buildReview() {
    var root = document.getElementById('lc-review');
    if (!root) return;
    var answered = answeredItems();
    var queue = Lab.due().sort(function (a, b) { return (b.sr.star ? 1 : 0) - (a.sr.star ? 1 : 0) || a.sr.due - b.sr.due; }).map(function (i) { return i.id; });
    root.textContent = '';
    root.className = 'panel lc-review';
    if (!answered.length) {
      if (location.protocol === 'file:') {
        root.hidden = false; root.className = 'panel lc-review lc-review--empty';
        root.appendChild(el('p', 'muted', 'Review cards appear here after you answer questions in a lesson. Some browsers do not share saved answers between pages opened from files; the hosted site does.'));
      } else root.hidden = true;
      return;
    }
    root.hidden = false;
    function mixedLink() { var a = el('a', 'button secondary', 'Mixed practice'); a.href = 'arrays-strings/index.html#mixed'; return a; }
    if (!queue.length) {
      root.className = 'panel lc-review lc-review--empty';
      var future = answered.map(function (i) { return load().items[i].sr.due; }).sort(function (a, b) { return a - b; })[0];
      var p = el('p', null, 'Nothing due. Next review: ' + dayName(future) + '.');
      p.setAttribute('role', 'status');
      root.appendChild(p);
      var mp = el('p'); mp.appendChild(mixedLink()); root.appendChild(mp);
      return;
    }
    var hid = nid('lcrh');
    root.setAttribute('aria-labelledby', hid);
    var h = el('h2'); h.id = hid;
    h.appendChild(document.createTextNode('Due for review '));
    var badge = el('span', 'lc-badge', String(queue.length));
    h.appendChild(badge);
    root.appendChild(h);
    var intro = el('p', null, 'Answer from memory first. Missed cards go to the end of today’s queue and come back until you get them right.');
    root.appendChild(intro);
    var mpw = el('p'); mpw.appendChild(mixedLink()); root.appendChild(mpw);
    var list = el('ul', 'lc-cards');
    root.appendChild(list);
    var remaining = queue.length;
    var status = el('p', 'vh'); status.setAttribute('role', 'status'); root.appendChild(status);

    function updateBadge() {
      badge.textContent = String(remaining);
      if (!remaining) {
        status.textContent = 'All caught up.';
        var done = el('p', 'lc-caught', 'All caught up for today. Next review: ' + dayName(load().items[queue[0]].sr.due) + '.');
        root.appendChild(done);
      }
    }

    queue.forEach(function (id) {
      var it = Lab.get(id);
      var li = el('li', 'lc-card');
      var top = el('div', 'lc-cardtop');
      top.appendChild(el('span', 'lc-tag', 'Week ' + it.week));
      if (it.sr.star) top.appendChild(el('span', 'lc-star', '★ confident miss'));
      li.appendChild(top);
      li.appendChild(el('p', 'lc-cardq', it.prompt));
      var ll = lastLine(it);
      if (ll) li.appendChild(el('p', 'lc-last', ll.replace('Last time:', 'Last:')));
      var acts = el('div', 'lc-actions');
      var rev = el('button', null, 'Review'); rev.type = 'button';
      var lnk = el('a', null, 'Open in lesson'); lnk.href = it.href;
      acts.appendChild(rev); acts.appendChild(lnk);
      li.appendChild(acts);
      var body = el('div', 'lc-cardbody'); li.appendChild(body);
      var last = el('p', 'lc-last'); last.hidden = true;
      var opened = false;
      rev.addEventListener('click', function () {
        if (opened) return;
        opened = true; rev.disabled = true;
        var flow = runCheck({
          id: id, meta: { week: it.week, kind: it.kind, step: it.step, href: it.href, prompt: it.prompt }, body: body, last: last, noRetry: true,
          answerNodes: function () {
            var txt = Lab.get(id).answer;
            if (!txt) return [el('p', null, 'Open the lesson to see the model answer.')];
            return txt.split(/\n{2,}/).map(function (t) { return el('p', null, t); });
          },
          onRecorded: function (ok) {
            if (ok === 1) {
              li.classList.add('lc-card--clear');
              remaining -= 1; updateBadge();
              body.appendChild(el('p', 'lc-hint', 'Cleared for now.'));
            } else {
              list.appendChild(li);    // missed: back to the end of today's queue
              var again = el('button', 'secondary', 'Try again'); again.type = 'button';
              again.addEventListener('click', function () { again.remove(); flow.ask(); });
              body.appendChild(el('p', 'lc-hint', 'Missed cards stay in today’s queue until you answer them correctly.'));
              body.appendChild(again);
            }
          }
        });
        flow.ask();
      });
      list.appendChild(li);
    });
  }

  /* ---------- 4.5 Parsons puzzle + implement ladder ---------- */
  function buildParsons(box) {
    var id = box.getAttribute('data-id');
    var src = Array.prototype.slice.call(box.querySelectorAll('pre.lc-line'));
    if (!id || !src.length) return;
    var meta = { week: Number(box.getAttribute('data-week')) || 0, kind: 'parsons', step: box.getAttribute('data-step') || 'understand', href: hrefFor(box), prompt: box.getAttribute('data-prompt') || 'Put the lines in order' };
    Lab.seen(id, meta);
    var MAXI = 4;
    var lines = src.map(function (p, i) {
      return { key: i, text: p.textContent.replace(/\s+$/, ''), indent: Number(p.getAttribute('data-indent')) || 0, distractor: p.classList.contains('lc-distractor'), cur: 0, unused: false, wrong: false };
    });
    var expected = lines.filter(function (l) { return !l.distractor; });
    var hasDistractors = expected.length !== lines.length;
    var order = lines.slice();
    function solvedNow() { return check(true).ok; }
    function shuffle() {
      var tries = 0;
      do {
        for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = order[i]; order[i] = order[j]; order[j] = t; }
        tries++;
      } while (tries < 20 && order.every(function (l, i) { return l === lines[i]; }));
      lines.forEach(function (l) { l.cur = 0; l.unused = false; l.wrong = false; });
    }
    shuffle();

    var wrap = el('div', 'lc-parsons-ui');
    var hint = el('p', 'lc-hint', 'Reorder the lines and set each line’s indent' + (hasDistractors ? '; mark lines you do not need as “Not needed”' : '') + '. Keyboard: focus a line, then Alt+↑ / Alt+↓ to move it and Alt+→ / Alt+← to indent.');
    var ol = el('ol', 'lc-plist');
    var acts = el('div', 'lc-actions');
    var chk = el('button', null, 'Check'); chk.type = 'button';
    var rst = el('button', 'secondary', 'Shuffle again'); rst.type = 'button';
    acts.appendChild(chk); acts.appendChild(rst);
    var status = el('p', 'lc-pstatus'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    wrap.appendChild(hint); wrap.appendChild(ol); wrap.appendChild(acts); wrap.appendChild(status);

    function move(l, d) {
      var i = order.indexOf(l), j = i + d;
      if (j < 0 || j >= order.length) return;
      order.splice(i, 1); order.splice(j, 0, l); render(l.key, null);
    }
    function ind(l, d) { l.cur = Math.max(0, Math.min(MAXI, l.cur + d)); render(l.key, null); }
    function mk(label, txt, fn, pressed) {
      var b = el('button', 'secondary lc-pbtn', label); b.type = 'button';
      b.setAttribute('aria-label', txt);
      if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
      b.addEventListener('click', fn);
      return b;
    }
    function render(focusKey, focusBtn) {
      ol.textContent = '';
      order.forEach(function (l) {
        var li = el('li', 'lc-pline' + (l.unused ? ' lc-unused' : '') + (l.wrong ? ' lc-wrong' : ''));
        li.tabIndex = 0; li.setAttribute('data-key', String(l.key));
        li.setAttribute('aria-label', (l.unused ? 'Not needed: ' : '') + l.text.trim() + ', indent ' + l.cur);
        var code = el('code', 'lc-pcode', l.text.trim()); code.style.paddingLeft = (l.cur * 1.6) + 'rem';
        li.appendChild(code);
        if (l.wrong) li.appendChild(el('span', 'lc-pbad', 'out of place'));
        var ctl = el('span', 'lc-pctl');
        var t = l.text.trim();
        ctl.appendChild(mk('↑', 'Move up: ' + t, function () { move(l, -1); }));
        ctl.appendChild(mk('↓', 'Move down: ' + t, function () { move(l, 1); }));
        ctl.appendChild(mk('⇤', 'Outdent: ' + t, function () { ind(l, -1); }));
        ctl.appendChild(mk('⇥', 'Indent: ' + t, function () { ind(l, 1); }));
        ctl.appendChild(mk(l.unused ? 'Use' : 'Not needed', (l.unused ? 'Use this line: ' : 'Mark as not needed: ') + t, function () { l.unused = !l.unused; render(l.key, null); }, l.unused));
        li.appendChild(ctl);
        li.addEventListener('keydown', function (e) {
          if (!e.altKey || e.target !== li) return;
          if (e.key === 'ArrowUp') { e.preventDefault(); move(l, -1); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); move(l, 1); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); ind(l, 1); }
          else if (e.key === 'ArrowLeft') { e.preventDefault(); ind(l, -1); }
        });
        ol.appendChild(li);
      });
      if (focusKey !== undefined && focusKey !== null) {
        var f = ol.querySelector('[data-key="' + focusKey + '"]');
        if (f) f.focus();
      }
    }
    function check(silent) {
      var used = order.filter(function (l) { return !l.unused; });
      var bad = 0;
      order.forEach(function (l) { l.wrong = false; });
      used.forEach(function (l, i) {
        var e = expected[i];
        if (!e || e !== l || l.cur !== e.indent) { l.wrong = true; bad++; }
      });
      var missing = Math.max(0, expected.length - used.length);
      // a needed line marked "Not needed" is also out of place
      order.forEach(function (l) { if (l.unused && !l.distractor) { l.wrong = true; bad++; } });
      var ok = bad === 0 && missing === 0 && used.length === expected.length;
      if (!silent) {
        status.className = 'lc-pstatus ' + (ok ? 'lc-pred-ok' : 'lc-pred-diff');
        status.textContent = ok ? 'All lines are in place. Nice.' : (bad ? bad + (bad === 1 ? ' line is' : ' lines are') + ' out of place (order or indent)' : 'Some needed lines are missing') + '. The answer is not shown; adjust and check again.';
        render(null, null);
        if (ok) { Lab.record(id, meta, { ok: 1, conf: 2, text: '' }); box.classList.add('lc-solved'); document.dispatchEvent(new CustomEvent('lc:ladder')); }
      }
      return { ok: ok };
    }
    chk.addEventListener('click', function () { check(false); });
    rst.addEventListener('click', function () { shuffle(); status.textContent = ''; status.className = 'lc-pstatus'; render(null, null); });
    render(null, null);
    box.textContent = '';
    box.appendChild(wrap);
  }

  function buildLadder(box) {
    var stages = Array.prototype.slice.call(box.querySelectorAll('details.lc-stage'));
    var touched = {};
    function done(name) {
      if (name === 'worked' || name === 'faded') return !!touched[name];
      if (name === 'parsons') { var it = Lab.get('w1-parsons-linear'); return !!(it && it.log.some(function (e) { return e.ok === 1; })); }
      if (name === 'blank') return Lab.selfReport('w1-implement-linear');
      return false;
    }
    function paint() {
      var next = null;
      stages.forEach(function (d) {
        var n = d.getAttribute('data-stage');
        var old = d.querySelector('.lc-next'); if (old) old.remove();
        d.classList.toggle('lc-stage--done', done(n));
        if (!next && !done(n)) next = d;
      });
      if (next) { var sum = next.querySelector('summary'); var b = el('span', 'lc-next', 'Next up'); sum.appendChild(b); }
    }
    function skipSync() {
      var skip = Lab.pref('skipScaffolds') === true;
      stages.forEach(function (d) { if (d.classList.contains('lc-stage--scaffold')) { d.open = !skip; } });
    }
    stages.forEach(function (d) {
      var n = d.getAttribute('data-stage');
      d.addEventListener('toggle', function () { if (d.open && n === 'worked') { touched.worked = true; paint(); } });
      var ta = d.querySelector('textarea.lc-fade');
      if (ta) ta.addEventListener('input', function () { touched.faded = ta.value.trim().length > 0; paint(); });
    });
    Array.prototype.forEach.call(box.querySelectorAll('input[type=checkbox][data-report]'), function (cb) {
      var key = cb.getAttribute('data-report');
      cb.checked = Lab.selfReport(key);
      cb.addEventListener('change', function () { Lab.selfReport(key, cb.checked); paint(); document.dispatchEvent(new CustomEvent('lc:record')); });
    });
    document.addEventListener('lc:ladder', paint);
    document.addEventListener('lc:prefs', skipSync);
    touched.worked = Lab.pref('skipScaffolds') !== true;   // visible by default counts as seen
    skipSync(); paint();
  }

  /* ---------- 4.6 "I know this" toggle ---------- */
  function applySkipClass() { document.documentElement.classList.toggle('lc-skip', Lab.pref('skipScaffolds') === true); }

  /* wrap each .lc-scaffold element (worked examples, guided hints) in a <details> that collapses in skip mode */
  function buildScaffolds() {
    Array.prototype.forEach.call(document.querySelectorAll('.lc-scaffold'), function (node) {
      var label = node.getAttribute('data-label') || 'Worked example';
      var d = el('details', 'lc-scaf');
      d.open = true;
      var sum = el('summary');
      sum.appendChild(el('span', 'lc-t-normal', label));
      sum.appendChild(el('span', 'lc-t-hidden', label + ' hidden — show'));
      d.appendChild(sum);
      node.parentNode.insertBefore(d, node);
      d.appendChild(node);
    });
  }
  function scaffoldCount() { return document.querySelectorAll('details.lc-scaf, details.lc-stage--scaffold').length; }
  function syncScaffolds() {
    var skip = Lab.pref('skipScaffolds') === true;
    Array.prototype.forEach.call(document.querySelectorAll('details.lc-scaf, details.lc-stage--scaffold'), function (d) { d.open = !skip; });
  }

  function expertToggle() {
    var header = document.querySelector('header');
    if (!header) return;
    var box = el('div', 'lc-expert');
    var lab = el('label', 'lc-expert-label');
    var cb = el('input'); cb.type = 'checkbox'; cb.checked = Lab.pref('skipScaffolds') === true;
    lab.appendChild(cb); lab.appendChild(document.createTextNode(' I know this — test me'));
    var desc = el('p', 'lc-hint', 'Already comfortable? Skip the scaffolding and go straight to the questions. You can turn it back on any time.');
    var status = el('p', 'lc-expert-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    function say() {
      var on = Lab.pref('skipScaffolds') === true;
      var n = scaffoldCount();
      status.textContent = on
        ? 'On: ' + (n ? n + (n === 1 ? ' worked example is' : ' worked examples are') + ' collapsed on this page, and ' : '') + 'prediction prompts show Skip first. Checks and explain boxes stay, because testing is the point.'
        : '';
      box.classList.toggle('lc-expert--on', on);
    }
    cb.addEventListener('change', function () {
      Lab.pref('skipScaffolds', cb.checked);
      applySkipClass(); syncScaffolds(); say();
      document.dispatchEvent(new CustomEvent('lc:prefs'));
    });
    box.appendChild(lab); box.appendChild(desc); box.appendChild(status);
    header.appendChild(box);
    say();
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('details.lc-check'), buildCheck);
    Array.prototype.forEach.call(document.querySelectorAll('.lc-explain[data-prompt]'), buildExplain);
    var gates = document.querySelectorAll('.lc-predict[data-id]');
    Array.prototype.forEach.call(gates, buildPredict);
    if (gates.length) predictToggle();
    Array.prototype.forEach.call(document.querySelectorAll('.lc-parsons[data-id]'), buildParsons);
    Array.prototype.forEach.call(document.querySelectorAll('.lc-ladder'), buildLadder);
    buildScaffolds();
    applySkipClass();
    syncScaffolds();
    if (gates.length || document.querySelector('.lc-ladder')) expertToggle();
    window.addEventListener('beforeprint', function () { Array.prototype.forEach.call(document.querySelectorAll('details.lc-scaf, details.lc-stage--scaffold'), function (d) { d.open = true; }); });
    buildRail();
    buildReview();
    buildMastery();
    save();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
