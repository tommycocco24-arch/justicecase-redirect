/* Name That Case: read a case's key facts (names hidden), pick the case from four in the same course.
   Data: assets/name-that-case.json, built nightly from the published, fact-checked briefs.
   Everything is rendered with textContent; best scores are kept in this browser only. */
(() => {
  "use strict";
  const ROUND = 10;
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* scores are a convenience */ } },
  };
  const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

  let cases = [], course = "All courses", game = null;
  const card = $("game-card");

  function pool() { return course === "All courses" ? cases : cases.filter((c) => c.course === course); }
  function bestKey() { return "jc-ntc-best:" + course; }

  function renderCourses() {
    const counts = {};
    for (const c of cases) counts[c.course] = (counts[c.course] || 0) + 1;
    const names = ["All courses", ...Object.keys(counts).sort()];
    $("game-courses").replaceChildren(...names.map((name) => {
      const b = el("button", { type: "button", className: "game-chip", textContent: name === "All courses" ? `All courses (${cases.length})` : `${name} (${counts[name]})` });
      b.setAttribute("aria-pressed", String(name === course));
      b.addEventListener("click", () => { course = name; renderCourses(); renderStart(); });
      return b;
    }));
  }

  function renderStart() {
    game = null;
    const best = store.get(bestKey());
    const start = el("button", { type: "button", className: "btn primary-btn", textContent: "Start a round" });
    start.addEventListener("click", startRound);
    card.replaceChildren(
      el("p", { className: "game-kicker", textContent: course }),
      el("p", { textContent: `${Math.min(ROUND, pool().length)} cases. Read the facts, pick the case. Press 1–4 to answer, Enter for the next one.` }),
      best ? el("p", { className: "hint", textContent: `Your best round here: ${best}` }) : "",
      start,
    );
    start.focus({ preventScroll: true });
  }

  function choicesFor(answer) {
    const same = cases.filter((c) => c.course === answer.course && c.id !== answer.id);
    const others = cases.filter((c) => c.course !== answer.course);
    const wrong = [...shuffle(same), ...shuffle(others)].slice(0, 3);
    return shuffle([answer, ...wrong]);
  }

  function startRound() {
    const qs = shuffle(pool()).slice(0, ROUND);
    game = { qs, i: 0, right: 0, streak: 0, picked: null, choices: choicesFor(qs[0]) };
    renderQuestion();
  }

  function renderQuestion() {
    const q = game.qs[game.i];
    const answered = game.picked !== null;
    const buttons = game.choices.map((c, k) => {
      const b = el("button", { type: "button", className: "game-choice", disabled: answered },
        el("span", { className: "game-key", textContent: String(k + 1) }), el("span", { textContent: c.case_name }));
      if (answered) {
        if (c.id === q.id) b.classList.add("right");
        else if (c.id === game.picked) b.classList.add("wrong");
      }
      b.addEventListener("click", () => answer(c.id));
      return b;
    });
    const parts = [
      el("div", { className: "game-top" },
        el("span", { textContent: `Case ${game.i + 1} of ${game.qs.length}` }),
        el("span", { textContent: `${game.right} right${game.streak > 1 ? ` · streak ${game.streak}` : ""}` })),
      el("p", { className: "game-kicker", textContent: q.course }),
      el("ul", { className: "game-facts" }, ...q.facts.map((f) => el("li", { textContent: f }))),
      el("div", { className: "game-choices" }, ...buttons),
    ];
    if (answered) {
      const ok = game.picked === q.id;
      const next = el("button", { type: "button", className: "btn primary-btn", textContent: game.i + 1 < game.qs.length ? "Next case →" : "See your score" });
      next.addEventListener("click", advance);
      parts.push(el("div", { className: "game-feedback " + (ok ? "ok" : "bad") },
        el("strong", { textContent: ok ? "Right." : "Not quite." }),
        el("span", { textContent: ` It's ${q.case_name}${q.year ? ` (${q.year})` : ""}. ` }),
        el("a", { href: `../cases/${encodeURIComponent(q.id)}/`, textContent: "Read the brief" })), next);
      card.replaceChildren(...parts);
      next.focus({ preventScroll: true });
    } else {
      card.replaceChildren(...parts);
    }
  }

  function answer(id) {
    if (!game || game.picked !== null) return;
    game.picked = id;
    if (id === game.qs[game.i].id) { game.right++; game.streak++; } else game.streak = 0;
    renderQuestion();
  }

  function advance() {
    game.i++;
    if (game.i >= game.qs.length) return renderEnd();
    game.picked = null;
    game.choices = choicesFor(game.qs[game.i]);
    renderQuestion();
  }

  function renderEnd() {
    const score = `${game.right} of ${game.qs.length}`;
    const prev = store.get(bestKey());
    const better = !prev || game.right / game.qs.length > Number(prev.split(" of ")[0]) / Number(prev.split(" of ")[1]);
    if (better) store.set(bestKey(), score);
    const again = el("button", { type: "button", className: "btn primary-btn", textContent: "Play again" });
    again.addEventListener("click", startRound);
    card.replaceChildren(
      el("p", { className: "game-kicker", textContent: course }),
      el("div", { className: "game-score", textContent: score }),
      el("p", { textContent: better ? "Your best round here so far." : `Your best here: ${prev}.` }),
      again,
    );
    game = null;
    again.focus({ preventScroll: true });
  }

  document.addEventListener("keydown", (e) => {
    if (!game || e.metaKey || e.ctrlKey || e.altKey) return;
    if (game.picked === null && /^[1-4]$/.test(e.key)) { const c = game.choices[Number(e.key) - 1]; if (c) answer(c.id); }
  });

  fetch("../assets/name-that-case.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
    .then((data) => {
      cases = (Array.isArray(data) ? data : []).filter((c) => c && c.id && c.case_name && Array.isArray(c.facts) && c.facts.length);
      if (cases.length < 4) throw new Error();
      renderCourses(); renderStart();
    })
    .catch(() => { card.replaceChildren(el("p", { textContent: "The game couldn't load. Reload the page to try again." })); });
})();
