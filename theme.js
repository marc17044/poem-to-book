/*
 * Poem to Book: "Engraved Codex" theme behaviour.
 * Purely decorative: it never touches app data or auth logic.
 *  - view-change entrance animations
 *  - parallax scrolling scenery + heading drift, mouse parallax on sign-in
 *  - ink-blot click feedback, sign-in busy spinner, error shake
 */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 3. auth title letter animation ---------- */
  var title = document.querySelector(".auth-title");
  if (title && !reduceMotion) {
    var text = title.textContent;
    title.setAttribute("aria-label", text);
    title.innerHTML = text.split("").map(function (c, i) {
      return '<span class="ch" aria-hidden="true" style="--i:' + i + '">' + (c === " " ? "&nbsp;" : c) + "</span>";
    }).join("");
  }

  /* ---------- 4. view-change entrance + per-view watermark ---------- */
  var root = document.getElementById("view-root");
  var content = document.querySelector(".content");
  var watermark = document.querySelector(".watermark");
  var lastView = null, enterTimer = null;

  function activeView() {
    var a = document.querySelector(".nav-item.active");
    return a ? a.getAttribute("data-view") : "library";
  }
  function onRender() {
    var v = activeView();
    document.body.setAttribute("data-view", v);
    ensureSearch();
    if (v === lastView) return;          // ordinary re-render (e.g. after a save): don't replay
    lastView = v;
    if (content) content.scrollTop = 0;
    var act = document.querySelector(".nav-item.active");
    var nav = document.querySelector(".nav");
    if (act && nav && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: act.offsetLeft - 16, behavior: reduceMotion ? "auto" : "smooth" });
    if (reduceMotion) return;
    var items = root.querySelectorAll(".poem-card, .kanban-column, .builder-section, .export-form > *, .empty-state, .section-block-header");
    for (var i = 0; i < items.length; i++) items[i].style.setProperty("--i", Math.min(i, 18));
    root.classList.remove("ink-enter");
    void root.offsetWidth;
    root.classList.add("ink-enter");
    clearTimeout(enterTimer);
    enterTimer = setTimeout(function () { root.classList.remove("ink-enter"); }, 2000);
    if (watermark) {
      watermark.classList.remove("swap");
      void watermark.offsetWidth;
      watermark.classList.add("swap");
    }
    schedule();
  }
  if (root) new MutationObserver(onRender).observe(root, { childList: true });
  document.querySelectorAll(".nav-item").forEach(function (b) {
    new MutationObserver(onRender).observe(b, { attributes: true, attributeFilter: ["class"] });
  });

  /* ---------- 4b. search poems by title (Library + Progress Board) ---------- */
  var query = "";
  var SEARCH_VIEWS = { library: ".poem-card-title", kanban: ".kanban-card-title" };
  var CARD = { library: ".poem-card", kanban: ".kanban-card" };

  function norm(s) {
    s = String(s || "").toLowerCase();
    if (s.normalize) s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
    return s.replace(/\s+/g, " ").trim();
  }

  function ensureSearch() {
    var v = activeView();
    if (!root || !SEARCH_VIEWS[v]) return;
    var bar = root.querySelector(".title-search");
    if (!bar) {
      var hdr = root.querySelector(".view-header");
      if (!hdr) return;
      bar = document.createElement("div");
      bar.className = "title-search";
      bar.setAttribute("role", "search");
      bar.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="4.3" stroke-width=".6"/>' +
        '<path d="M14.9 14.9 21 21" stroke-width="2.4" stroke-linecap="square"/></svg>' +
        '<span class="search-field"><input type="search" placeholder="Search poems by title…" aria-label="Search poems by title" autocomplete="off" spellcheck="false" />' +
        '<button class="clear-search" type="button" aria-label="Clear search">×</button></span>' +
        '<span class="search-count" aria-live="polite"></span>';
      hdr.insertAdjacentElement("afterend", bar);
      var inp = bar.querySelector("input");
      inp.value = query;
      inp.addEventListener("input", function () { query = inp.value; applySearch(); });
      inp.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && inp.value) { e.stopPropagation(); inp.value = ""; query = ""; applySearch(); }
      });
      bar.querySelector(".clear-search").addEventListener("click", function () {
        inp.value = ""; query = ""; applySearch(); inp.focus();
      });
    }
    applySearch();
  }

  function applySearch() {
    var v = activeView();
    var bar = root && root.querySelector(".title-search");
    if (!bar || !SEARCH_VIEWS[v]) return;
    var q = norm(query), shown = 0, total = 0;
    bar.classList.toggle("has-query", !!q);
    root.classList.toggle("is-searching", !!q);

    root.querySelectorAll(CARD[v]).forEach(function (card) {
      var t = card.querySelector(SEARCH_VIEWS[v]);
      var hit = !q || norm(t ? t.textContent : "").indexOf(q) !== -1;
      card.classList.toggle("search-hidden", !hit);
      total++;
      if (hit) shown++;
    });

    if (v === "library") {
      // while searching, hide whole sections that have no matching poem
      root.querySelectorAll(".section-block").forEach(function (sec) {
        var anyVisible = sec.querySelector(".poem-card:not(.search-hidden)");
        sec.classList.toggle("search-hidden", !!q && !anyVisible);
      });
    }

    bar.querySelector(".search-count").textContent = q ? shown + " of " + total : "";

    var empty = root.querySelector(".search-empty");
    if (q && shown === 0) {
      if (!empty) {
        empty = document.createElement("div");
        empty.className = "empty-state search-empty";
        bar.insertAdjacentElement("afterend", empty);
      }
      empty.textContent = "No poem titles match “" + query.trim() + "”.";
    } else if (empty) {
      empty.remove();
    }
  }

  // Pause drag-to-reorder while a search is active (a filtered list must not be re-ordered).
  ["pointerdown", "mousedown", "touchstart"].forEach(function (type) {
    if (root) root.addEventListener(type, function (e) {
      if (!root.classList.contains("is-searching")) return;
      if (e.target.closest && e.target.closest(".poem-card, .kanban-card")) e.stopPropagation();
    }, { capture: true, passive: true });
  });

  // "/" jumps to the search box
  document.addEventListener("keydown", function (e) {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || (document.activeElement && document.activeElement.isContentEditable)) return;
    var inp = root && root.querySelector(".title-search input");
    if (inp && !document.getElementById("main-app").classList.contains("hidden")) { e.preventDefault(); inp.focus(); }
  });

  /* ---------- 5. parallax scrolling ---------- */
  var layers = Array.prototype.slice.call(document.querySelectorAll(".px-layer"));
  var ticking = false;
  function schedule() {
    if (ticking || reduceMotion) return;
    ticking = true;
    requestAnimationFrame(paint);
  }
  function paint() {
    ticking = false;
    var y = content ? content.scrollTop : 0;
    for (var i = 0; i < layers.length; i++) {
      var d = parseFloat(layers[i].getAttribute("data-depth")) || 0;
      // far layers move slowly, near layers faster; slight sideways sway adds depth
      layers[i].style.transform = "translate3d(" + (Math.sin(y / 900) * d * 18).toFixed(2) + "px," + (-y * d).toFixed(2) + "px,0)";
    }
    var hdr = root && root.querySelector(".view-header");
    if (hdr) {
      var drift = Math.min(y, 400);
      hdr.style.setProperty("--hdr-y", (drift * 0.35).toFixed(1) + "px");
      hdr.style.setProperty("--hdr-o", Math.max(0.15, 1 - drift / 320).toFixed(3));
    }
  }
  if (content) content.addEventListener("scroll", schedule, { passive: true });

  /* mouse parallax on the sign-in screen */
  var auth = document.getElementById("auth-screen");
  if (auth && !reduceMotion && window.matchMedia("(pointer: fine)").matches) {
    var targets = [
      [".auth-rose", -10],
      [".auth-wm-left", 18],
      [".auth-wm-right", 18],
      [".hero-beast", 7]
    ];
    var mx = 0, my = 0, rafM = false;
    auth.addEventListener("pointermove", function (e) {
      mx = e.clientX / window.innerWidth - 0.5;
      my = e.clientY / window.innerHeight - 0.5;
      if (!rafM) { rafM = true; requestAnimationFrame(applyMouse); }
    });
    function applyMouse() {
      rafM = false;
      targets.forEach(function (t) {
        document.querySelectorAll(t[0]).forEach(function (el) {
          el.style.translate = (mx * t[1]).toFixed(1) + "px " + (my * t[1]).toFixed(1) + "px";
        });
      });
    }
  }

  /* ---------- 6. ink blot on click ---------- */
  document.addEventListener("pointerdown", function (e) {
    if (reduceMotion) return;
    var btn = e.target.closest && e.target.closest(".btn-primary, .btn-secondary, .btn-ghost, .nav-item");
    if (!btn) return;
    var r = btn.getBoundingClientRect();
    var size = Math.max(r.width, r.height) * 2.2;
    var blot = document.createElement("span");
    blot.className = "ink-blot";
    blot.style.width = blot.style.height = size + "px";
    blot.style.left = e.clientX - r.left + "px";
    blot.style.top = e.clientY - r.top + "px";
    btn.appendChild(blot);
    setTimeout(function () { blot.remove(); }, 700);
  });

  /* ---------- 7. sign-in busy spinner + error shake ---------- */
  var card = document.querySelector(".auth-card");
  var msg = document.getElementById("auth-msg");
  var busyTimer = null;
  function stopBusy() { if (card) card.classList.remove("busy"); clearTimeout(busyTimer); }
  ["auth-signin-btn", "auth-signup-btn"].forEach(function (id) {
    var b = document.getElementById(id);
    if (b && card) b.addEventListener("click", function () {
      card.classList.add("busy");
      clearTimeout(busyTimer);
      busyTimer = setTimeout(stopBusy, 10000);
    });
  });
  if (msg && card) {
    new MutationObserver(function () {
      if (!msg.textContent.trim()) return;
      stopBusy();
      if (msg.classList.contains("error") && !reduceMotion) {
        card.classList.remove("shake");
        void card.offsetWidth;
        card.classList.add("shake");
      }
    }).observe(msg, { childList: true, characterData: true, subtree: true, attributes: true });
    card.addEventListener("animationend", function (e) {
      if (e.animationName === "shake") card.classList.remove("shake");
    });
  }
  if (auth) new MutationObserver(function () {
    if (auth.classList.contains("hidden")) stopBusy();
  }).observe(auth, { attributes: true, attributeFilter: ["class"] });
})();
