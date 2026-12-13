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
