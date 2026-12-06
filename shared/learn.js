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
        s.items[id] = { week: meta.week, kind: meta.kind, step: meta.step, href: meta.href, prompt: meta.prompt, log: [], sr: { stage: 0, due: 0, sessionsOk: 0 } };
      } else {
        var it = s.items[id];
        it.week = meta.week; it.kind = meta.kind; it.step = meta.step; it.href = meta.href; it.prompt = meta.prompt;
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
      var checks = ofKind('check');
      var sr = Object.keys(s.selfReport).filter(function (k) { return k.indexOf('w' + week + '-implement-') === 0; });
      return {
        understand: all(ofKind('predict'), answered),
        explain: all(ofKind('explain'), function (i) { return i.log.some(function (e) { return (e.text || '').length >= 20; }); }),
        implement: sr.length ? all(sr, function (k) { return s.selfReport[k]; }) : 0,
        apply: 0,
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
  function buildCheck(det) {
    var id = det.getAttribute('data-id');
    var summary = det.querySelector('summary');
    var answerSrc = det.querySelector('.lc-answer');
    if (!id || !summary || !answerSrc) return;
    var meta = {
      week: Number(det.getAttribute('data-week')) || 0, kind: 'check',
      step: det.getAttribute('data-step') || 'evaluate', href: hrefFor(det), prompt: summary.textContent.trim()
    };
    Lab.seen(id, meta);

    var sec = el('section', 'lc-check');
    sec.setAttribute('data-lc-id', id);
    sec.id = det.id || '';
    sec.setAttribute('aria-labelledby', nid('lcq'));
    var qid = sec.getAttribute('aria-labelledby');
    sec.appendChild(el('span', 'lc-tag', 'Check'));
    var h = el('h3', null, meta.prompt); h.id = qid;
    sec.appendChild(h);
    var last = el('p', 'lc-last');
    sec.appendChild(last);
    var body = el('div');
    sec.appendChild(body);
    var print = el('div', 'lc-print lc-answer');
    print.appendChild(answerSrc.cloneNode(true));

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
      Array.prototype.forEach.call(answerSrc.childNodes, function (n) { model.appendChild(n.cloneNode(true)); });
      grid.appendChild(mine); grid.appendChild(model);
      ans.appendChild(grid);
      body.appendChild(ans);
      body.appendChild(el('p', 'lc-hint', 'Compare the two, then grade yourself honestly.'));
      body.appendChild(gradeRow(function (ok) { done(text, c, ok, ans); }));
      ans.focus();
    }

    function done(text, c, ok, ans) {
      Lab.record(id, meta, { ok: ok, conf: c, text: text });
      var grade = body.querySelector('.lc-grade');
      if (grade) grade.remove();
      var hint = body.querySelector('.lc-hint'); if (hint) hint.remove();
      var res = el('p', 'lc-result', 'Recorded: ' + gradeName(ok) + ' · ' + confName(c));
      res.setAttribute('role', 'status');
      body.appendChild(res);
      var co = missCallout(c, ok);
      if (co) body.appendChild(co);
      var again = el('button', 'secondary', 'Try again'); again.type = 'button';
      again.addEventListener('click', ask);
      var wrap = el('div', 'lc-actions'); wrap.appendChild(again);
      body.appendChild(wrap);
    }

    // returning learner: show last result and a Try again button first
    var ll = lastLine(Lab.get(id));
    if (ll) {
      last.textContent = ll;
      var again = el('button', 'secondary', 'Try again'); again.type = 'button';
      again.addEventListener('click', ask);
      var wrap = el('div', 'lc-actions'); wrap.appendChild(again);
      body.appendChild(wrap);
    } else {
      ask();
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
      step: box.getAttribute('data-step') || 'explain', href: hrefFor(box), prompt: prompt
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

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('details.lc-check'), buildCheck);
    Array.prototype.forEach.call(document.querySelectorAll('.lc-explain[data-prompt]'), buildExplain);
    var gates = document.querySelectorAll('.lc-predict[data-id]');
    Array.prototype.forEach.call(gates, buildPredict);
    if (gates.length) predictToggle();
    buildRail();
    save();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
