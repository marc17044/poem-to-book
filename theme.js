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

  /* ---------- 4c. poem editor: compact header + Save button with real confirmation ---------- */
  var panel = document.getElementById("editor-panel");
  var overlay = document.getElementById("editor-overlay");
  var saveInd = document.getElementById("save-indicator");
  var saveWaiting = false, sawSaving = false, saveTimeout = null, revertTimer = null;
  var TICK = '<svg class="tick" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.5 6.5 12.5 13.5 3.5"/></svg>';

  function enhanceEditor() {
    if (!panel || !panel.querySelector("#ed-text") || panel.querySelector(".editor-save-row")) return;
    panel.classList.add("compact");

    // Tags move up into the Status / Section / Date row (moving keeps the app's own listeners).
    var row = panel.querySelector(".editor-row");
    var tags = panel.querySelector("#ed-tags");
    if (row && tags && tags.parentElement && tags.parentElement !== row) {
      var block = tags.parentElement;
      block.classList.add("editor-field", "editor-tags-field");
      var heading = block.querySelector(".editor-section-title");
      if (heading) {
        var lab = document.createElement("label");
        lab.textContent = heading.textContent;
        lab.setAttribute("for", "ed-tag-input");
        heading.replaceWith(lab);
      }
      row.appendChild(block);
    }

    var text = panel.querySelector("#ed-text");
    var bar = document.createElement("div");
    bar.className = "editor-save-row";
    bar.innerHTML = '<span class="editor-save-status" aria-live="polite"></span>' +
      '<button type="button" class="btn-secondary editor-copy-btn" title="Copy the title and poem to the clipboard">' + CLIP + '<span class="lbl">Copy</span></button>' +
      '<button type="button" class="btn-primary editor-save-btn" title="Save now (Ctrl+S)"><span class="lbl">Save poem</span></button>';
    text.insertAdjacentElement("afterend", bar);
    bar.querySelector(".editor-save-btn").addEventListener("click", saveNow);
    bar.querySelector(".editor-copy-btn").addEventListener("click", copyPoem);
    saveWaiting = false;
    syncSaveStatus();
    addIllustrationUI();
  }

  var CLIP = '<svg class="clip" viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="3.5" width="12" height="14.5"/>' +
    '<path d="M7.5 3.5V2h5v1.5"/><rect x="7" y="1.5" width="6" height="3" fill="currentColor" stroke="none"/>' +
    '<path d="M7 8.5h6M7 11h6M7 13.5h4" stroke-width="1"/></svg>';
  var copyTimer = null;

  function poemAsText() {
    var t = (panel.querySelector("#ed-title") || {}).value || "";
    var body = (panel.querySelector("#ed-text") || {}).value || "";
    t = t.trim(); body = body.replace(/\s+$/, "");
    return t ? (body ? t + "\n\n" + body : t) : body;
  }

  function copyFallback(str) {
    var ta = document.createElement("textarea");
    ta.value = str; ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function copyPoem() {
    var btn = panel.querySelector(".editor-copy-btn");
    var str = poemAsText();
    function done(ok) {
      clearTimeout(copyTimer);
      btn.classList.remove("is-copied", "is-error");
      btn.classList.add(ok ? "is-copied" : "is-error");
      btn.innerHTML = ok ? TICK + '<span class="lbl">Copied</span>' : '<span class="lbl">Couldn’t copy</span>';
      copyTimer = setTimeout(function () {
        btn.classList.remove("is-copied", "is-error");
        btn.innerHTML = CLIP + '<span class="lbl">Copy</span>';
      }, 2200);
    }
    if (!str) { done(false); return; }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(str).then(function () { done(true); }, function () { done(copyFallback(str)); });
    } else {
      done(copyFallback(str));
    }
  }

  function setSaveBtn(state) {
    var btn = panel && panel.querySelector(".editor-save-btn");
    if (!btn) return;
    clearTimeout(revertTimer);
    btn.classList.remove("is-saving", "is-saved", "is-error");
    btn.disabled = false;
    if (state === "saving") {
      btn.classList.add("is-saving"); btn.disabled = true;
      btn.innerHTML = '<span class="lbl">Saving…</span>';
    } else if (state === "saved") {
      btn.classList.add("is-saved");
      btn.innerHTML = TICK + '<span class="lbl">Saved</span>';
      revertTimer = setTimeout(function () { setSaveBtn("idle"); }, 2600);
    } else if (state === "error") {
      btn.classList.add("is-error");
      btn.innerHTML = '<span class="lbl">Not saved — try again</span>';
      revertTimer = setTimeout(function () { setSaveBtn("idle"); }, 5000);
    } else {
      btn.innerHTML = '<span class="lbl">Save poem</span>';
    }
  }

  function syncSaveStatus() {
    var s = panel && panel.querySelector(".editor-save-status");
    if (!s || !saveInd) return;
    var t = saveInd.textContent.trim();
    s.textContent = saveInd.classList.contains("saving") ? "Saving…" :
      t === "Saved" ? "All changes saved" : t === "Unsaved changes" ? "Unsaved changes" : t;
    s.classList.toggle("is-unsaved", t === "Unsaved changes");
  }

  function saveNow() {
    if (!panel || !panel.querySelector("#ed-text")) return;
    saveWaiting = true; sawSaving = false;
    setSaveBtn("saving");
    // Push the current field values into the app, then ask it to save immediately.
    ["#ed-title", "#ed-text", "#ed-notes", "#ed-comments"].forEach(function (sel) {
      var el = panel.querySelector(sel);
      if (el) el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    var sec = panel.querySelector("#ed-section");
    if (sec) sec.dispatchEvent(new Event("change", { bubbles: true }));   // the app saves section changes immediately
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(function () {
      if (!saveWaiting) return;
      saveWaiting = false;
      var ok = !saveInd.classList.contains("saving") && saveInd.textContent.trim() === "Saved";
      setSaveBtn(ok ? "saved" : "error");
    }, 10000);
  }

  if (saveInd) new MutationObserver(function () {
    syncSaveStatus();
    if (!saveWaiting) return;
    if (saveInd.classList.contains("saving")) { sawSaving = true; return; }
    var t = saveInd.textContent.trim();
    if (!sawSaving) return;                 // ignore the "Unsaved changes" that comes before the save starts
    saveWaiting = false;
    clearTimeout(saveTimeout);
    setSaveBtn(t === "Saved" ? "saved" : "error");
  }).observe(saveInd, { childList: true, characterData: true, subtree: true, attributes: true });

  if (panel) new MutationObserver(enhanceEditor).observe(panel, { childList: true });

  // Ctrl/Cmd + S saves while the editor is open
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "s" || e.key === "S") && overlay && !overlay.classList.contains("hidden")) {
      e.preventDefault();
      saveNow();
    }
  });

  /* ---------- 4d. poem illustrations (private Supabase Storage bucket) ---------- */
  var SB_URL = "https://qevfidmwkztxeowgipfr.supabase.co";
  var SB_KEY = "sb_publishable_8zXfrHFSjC4cw_xUeDizWQ_M-PhJHCb";       // public by design; access is owner-only via storage policies
  var SB_TOKEN_KEY = "sb-qevfidmwkztxeowgipfr-auth-token";
  var BUCKET = "poem-images";
  var MAX_SIDE = 2000;                                                 // longest side after compression
  var imgIndex = null;                                                 // { poemId: updated_at }
  var imgIndexPromise = null;
  var imgCache = {};                                                   // poemId -> { stamp, blob, url, w, h }

  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(SB_TOKEN_KEY) || "null");
      if (s && s.currentSession) s = s.currentSession;
      return s && s.access_token && s.user ? s : null;
    } catch (e) { return null; }
  }
  function sbFetch(path, opts) {
    opts = opts || {};
    function go() {
      var s = session();
      if (!s) return Promise.reject(new Error("Not signed in"));
      var headers = Object.assign({ apikey: SB_KEY, Authorization: "Bearer " + s.access_token }, opts.headers || {});
      return fetch(SB_URL + path, Object.assign({}, opts, { headers: headers }));
    }
    return go().then(function (r) {
      if (r.status !== 401) return r;
      // the app refreshes its session token in the background: wait a moment and retry once
      return new Promise(function (res) { setTimeout(res, 1200); }).then(go);
    });
  }
  function objPath(poemId) { var s = session(); return s.user.id + "/" + poemId + ".jpg"; }

  function loadImageIndex(force) {
    if (imgIndexPromise && !force) return imgIndexPromise;
    var s = session();
    if (!s) return Promise.resolve({});
    imgIndexPromise = sbFetch("/storage/v1/object/list/" + BUCKET, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefix: s.user.id + "/", limit: 1000, offset: 0, sortBy: { column: "name", order: "asc" } })
    }).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      imgIndex = {};
      (list || []).forEach(function (o) {
        if (o && o.name && /\.jpg$/.test(o.name)) imgIndex[o.name.replace(/\.jpg$/, "")] = o.updated_at || o.created_at || "1";
      });
      return imgIndex;
    }).catch(function () { imgIndex = imgIndex || {}; return imgIndex; });
    return imgIndexPromise;
  }

  function measure(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { res({ url: url, w: im.naturalWidth, h: im.naturalHeight, img: im }); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error("That file isn't an image this browser can read.")); };
      im.src = url;
    });
  }

  /** Fetch a poem's illustration. Resolves { url, blob, w, h } or null. */
  function getPoemImage(poemId) {
    return loadImageIndex().then(function (idx) {
      var stamp = idx[poemId];
      if (!stamp) return null;
      var c = imgCache[poemId];
      if (c && c.stamp === stamp) return c;
      return sbFetch("/storage/v1/object/authenticated/" + BUCKET + "/" + objPath(poemId) + "?v=" + encodeURIComponent(stamp))
        .then(function (r) { if (!r.ok) throw new Error("download " + r.status); return r.blob(); })
        .then(function (blob) {
          return measure(blob).then(function (m) {
            if (c && c.url) URL.revokeObjectURL(c.url);
            imgCache[poemId] = { stamp: stamp, blob: blob, url: m.url, w: m.w, h: m.h };
            return imgCache[poemId];
          });
        }).catch(function () { return null; });
    });
  }

  /** Shrink to MAX_SIDE, flatten onto white, encode JPEG. */
  function compress(file) {
    return measure(file).then(function (m) {
      var k = Math.min(1, MAX_SIDE / Math.max(m.w, m.h));
      var w = Math.max(1, Math.round(m.w * k)), h = Math.max(1, Math.round(m.h * k));
      var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      var g = cv.getContext("2d");
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
      g.imageSmoothingQuality = "high";
      g.drawImage(m.img, 0, 0, w, h);
      URL.revokeObjectURL(m.url);
      return new Promise(function (res, rej) {
        cv.toBlob(function (b) { b ? res(b) : rej(new Error("Could not process that image.")); }, "image/jpeg", 0.88);
      });
    });
  }

  function uploadPoemImage(poemId, file) {
    return compress(file).then(function (blob) {
      return sbFetch("/storage/v1/object/" + BUCKET + "/" + objPath(poemId), {
        method: "POST", headers: { "Content-Type": "image/jpeg", "x-upsert": "true", "cache-control": "3600" }, body: blob
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error("Upload failed (" + r.status + "). " + (t || "")); });
        return loadImageIndex(true);
      }).then(function () { return getPoemImage(poemId); });
    });
  }

  function removePoemImage(poemId) {
    return sbFetch("/storage/v1/object/" + BUCKET + "/" + objPath(poemId), { method: "DELETE" }).then(function (r) {
      if (!r.ok && r.status !== 404) throw new Error("Remove failed (" + r.status + ")");
      var c = imgCache[poemId];
      if (c && c.url) URL.revokeObjectURL(c.url);
      delete imgCache[poemId];
      if (imgIndex) delete imgIndex[poemId];
    });
  }

  /** For the PDF/DOCX export: { dataUrl, bytes, w, h } or null. */
  function getPoemImageForExport(poemId) {
    return getPoemImage(poemId).then(function (c) {
      if (!c) return null;
      return c.blob.arrayBuffer().then(function (buf) {
        return new Promise(function (res) {
          var fr = new FileReader();
          fr.onload = function () { res({ dataUrl: fr.result, bytes: new Uint8Array(buf), w: c.w, h: c.h }); };
          fr.onerror = function () { res(null); };
          fr.readAsDataURL(c.blob);
        });
      });
    }).catch(function () { return null; });
  }

  window.PoemImages = {
    get: getPoemImage, upload: uploadPoemImage, remove: removePoemImage,
    forExport: getPoemImageForExport, refresh: function () { return loadImageIndex(true); }
  };

  // Tidy-up: once per visit, delete illustrations whose poem no longer exists (older than a day, to be safe).
  var swept = false;
  function sweepOrphans() {
    if (swept || !session()) return;
    swept = true;
    Promise.all([
      loadImageIndex(true),
      sbFetch("/rest/v1/poems?select=id").then(function (r) { if (!r.ok) throw 0; return r.json(); })
    ]).then(function (res) {
      var idx = res[0], ids = {};
      if (!Array.isArray(res[1]) || !res[1].length) return;
      res[1].forEach(function (p) { ids[p.id] = 1; });
      Object.keys(idx).forEach(function (pid) {
        var age = Date.now() - new Date(idx[pid]).getTime();
        if (!ids[pid] && age > 86400000) removePoemImage(pid).catch(function () {});
      });
    }).catch(function () {});
  }
  var mainApp = document.getElementById("main-app");
  if (mainApp) new MutationObserver(function () {
    if (!mainApp.classList.contains("hidden")) { loadImageIndex(true); setTimeout(sweepOrphans, 4000); }
  }).observe(mainApp, { attributes: true, attributeFilter: ["class"] });

  /* --- editor UI --- */
  var ILLO_ICON = '<svg viewBox="0 0 40 32" aria-hidden="true"><rect x="1.5" y="1.5" width="37" height="29"/><rect x="5" y="5" width="30" height="22" stroke-width=".7"/>' +
    '<path d="M7 25 15 14l5 6 4-4 9 9"/><circle cx="27.5" cy="10.5" r="2.6"/></svg>';

  function currentPoemId() {
    var h = panel && panel.querySelector(".editor-header[data-poem-id]");
    return h ? h.getAttribute("data-poem-id") : null;
  }

  function addIllustrationUI() {
    var poemId = currentPoemId();
    var anchor = panel.querySelector(".editor-save-row");
    if (!poemId || !anchor || panel.querySelector(".editor-illustration")) return;
    var box = document.createElement("div");
    box.className = "editor-illustration";
    box.innerHTML =
      '<div class="editor-section-title">Illustration <span class="illo-note">— printed with this poem in the PDF</span></div>' +
      '<div class="illo-body"></div>' +
      '<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden illo-file" />';
    anchor.parentElement.insertAdjacentElement("afterend", box);
    var body = box.querySelector(".illo-body"), input = box.querySelector(".illo-file");

    function renderEmpty(msg, isErr) {
      body.innerHTML = '<button type="button" class="illo-drop">' + ILLO_ICON +
        '<span class="illo-drop-main">Add an illustration</span>' +
        '<span class="illo-drop-sub">Click to choose, drop an image here, or paste one</span></button>' +
        (msg ? '<div class="illo-status' + (isErr ? ' is-error' : '') + '">' + msg + '</div>' : "");
      body.querySelector(".illo-drop").addEventListener("click", function () { input.click(); });
    }
    function renderImage(c, msg) {
      body.innerHTML = '<figure class="illo-plate"><img alt="Illustration for this poem" /></figure>' +
        '<div class="illo-actions"><button type="button" class="btn-secondary illo-replace">Replace</button>' +
        '<button type="button" class="btn-danger illo-remove">Remove</button>' +
        '<span class="illo-status">' + (msg || "") + '</span></div>';
      body.querySelector("img").src = c.url;
      body.querySelector(".illo-replace").addEventListener("click", function () { input.click(); });
      body.querySelector(".illo-remove").addEventListener("click", function () {
        if (!window.confirm("Remove this poem's illustration?")) return;
        setBusy("Removing…");
        removePoemImage(poemId).then(function () { if (alive()) renderEmpty("Illustration removed."); })
          .catch(function (e) { if (alive()) renderImage(c, '<span class="is-error">' + e.message + "</span>"); });
      });
    }
    function setBusy(text) {
      box.classList.add("is-busy");
      var st = body.querySelector(".illo-status");
      if (!st) { st = document.createElement("div"); st.className = "illo-status"; body.appendChild(st); }
      st.innerHTML = '<span class="illo-spin"></span>' + text;
    }
    function alive() { return box.isConnected && currentPoemId() === poemId; }

    function handleFile(file) {
      if (!file) return;
      if (!/^image\//.test(file.type)) { renderEmpty("That file isn't an image.", true); return; }
      if (file.size > 25 * 1024 * 1024) { renderEmpty("That image is over 25 MB. Please choose a smaller one.", true); return; }
      setBusy("Uploading…");
      uploadPoemImage(poemId, file).then(function (c) {
        box.classList.remove("is-busy");
        if (!alive()) return;
        if (c) renderImage(c, "Saved to the codex"); else renderEmpty("Upload finished but the image couldn't be read back.", true);
      }).catch(function (e) {
        box.classList.remove("is-busy");
        if (alive()) renderEmpty(e.message || "Upload failed.", true);
      });
    }
    input.addEventListener("change", function () { handleFile(input.files[0]); input.value = ""; });

    box.addEventListener("dragover", function (e) { e.preventDefault(); box.classList.add("is-drag"); });
    box.addEventListener("dragleave", function (e) { if (!box.contains(e.relatedTarget)) box.classList.remove("is-drag"); });
    box.addEventListener("drop", function (e) {
      e.preventDefault(); box.classList.remove("is-drag");
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      handleFile(f);
    });
    box._handleFile = handleFile;

    body.innerHTML = '<div class="illo-status"><span class="illo-spin"></span>Looking for an illustration…</div>';
    getPoemImage(poemId).then(function (c) { if (!alive()) return; c ? renderImage(c) : renderEmpty(); });
  }

  // Paste an image anywhere in the open editor (text pastes are left alone).
  document.addEventListener("paste", function (e) {
    if (!overlay || overlay.classList.contains("hidden")) return;
    var items = (e.clipboardData && e.clipboardData.items) || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].kind === "file" && /^image\//.test(items[i].type)) {
        var box = panel.querySelector(".editor-illustration");
        if (box && box._handleFile) { e.preventDefault(); box._handleFile(items[i].getAsFile()); }
        return;
      }
    }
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
