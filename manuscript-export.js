/*
 * Poem to Book: in-browser manuscript export (DOCX + PDF).
 *
 * The app's Export screen calls window.exportManuscript(format, state) and
 * expects { ok, fileName } | { ok: false, error } | { canceled: true }.
 * Libraries and fonts load lazily from ./vendor/ the first time you export.
 */
(function () {
  "use strict";

  var VENDOR = "./vendor/";
  var UNCATEGORIZED = "Uncategorized";

  // ---------- shared helpers ----------

  var scriptCache = {};
  function loadScript(src) {
    if (!scriptCache[src]) {
      scriptCache[src] = new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = src;
        s.onload = resolve;
        s.onerror = function () {
          delete scriptCache[src];
          reject(new Error("Could not load " + src + " (are you offline?)"));
        };
        document.head.appendChild(s);
      });
    }
    return scriptCache[src];
  }

  function byOrder(a, b) {
    return (a.order == null ? 0 : a.order) - (b.order == null ? 0 : b.order);
  }

  /** Arrange poems exactly like the Book Builder: sections by order, then Uncategorized. */
  function buildBook(state) {
    var settings = state.manuscript || {};
    var poems = (state.poems || []).slice();
    var sections = (state.sections || []).slice().sort(byOrder);
    var known = {};
    sections.forEach(function (s) { known[s.id] = true; });

    var groups = [];
    sections.forEach(function (s) {
      var list = poems.filter(function (p) { return p.sectionId === s.id; }).sort(byOrder);
      if (list.length) groups.push({ name: s.name || "Untitled Section", poems: list });
    });
    var loose = poems.filter(function (p) { return !p.sectionId || !known[p.sectionId]; }).sort(byOrder);
    if (loose.length) groups.push({ name: UNCATEGORIZED, poems: loose });

    // A book whose only group is "Uncategorized" reads better with no section break page.
    var showSectionPages = !(groups.length === 1 && groups[0].name === UNCATEGORIZED);

    var start = parseInt(settings.startingPageNumber, 10);
    return {
      title: (settings.title || "").trim() || "Untitled Collection",
      subtitle: (settings.subtitle || "").trim(),
      author: (settings.author || "").trim(),
      dedication: (settings.dedication || "").trim(),
      startingPageNumber: isFinite(start) && start > 0 ? start : 1,
      includeToc: settings.includeToc !== false,
      groups: groups,
      showSectionPages: showSectionPages,
      poemCount: poems.length,
    };
  }

  function poemLines(poem) {
    return String(poem.text || "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  }

  function fileBase(book) {
    var slug = book.title.normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
    return slug || "manuscript";
  }

  function download(blob, fileName) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }

  // ---------- DOCX ----------

  var DOCX_FONT = "Georgia";

  function buildDocx(book, d, images) {
    images = images || new Map();
    var P = d.Paragraph, R = d.TextRun, A = d.AlignmentType;
    var front = [];
    var body = [];

    // Title page
    front.push(new P({ spacing: { before: 3600, after: 240 }, alignment: A.CENTER,
      children: [new R({ text: book.title, size: 52 })] }));
    if (book.subtitle) front.push(new P({ alignment: A.CENTER, spacing: { after: 240 },
      children: [new R({ text: book.subtitle, italics: true, size: 30 })] }));
    if (book.author) front.push(new P({ alignment: A.CENTER, spacing: { before: 960 },
      children: [new R({ text: book.author, size: 28 })] }));

    // Dedication
    if (book.dedication) {
      book.dedication.split(/\r?\n/).forEach(function (line, i) {
        front.push(new P({ alignment: A.CENTER, pageBreakBefore: i === 0,
          spacing: i === 0 ? { before: 2880 } : {},
          children: [new R({ text: line, italics: true })] }));
      });
    }

    // Table of contents (a Word field: Word fills in page numbers when the file opens)
    if (book.includeToc) {
      front.push(new P({ pageBreakBefore: true, alignment: A.CENTER, spacing: { after: 480 },
        children: [new R({ text: "Contents", size: 32 })] }));
      front.push(new d.TableOfContents("Contents", {
        hyperlink: true,
        headingStyleRange: book.showSectionPages ? "1-2" : "2-2",
      }));
    }

    // Body
    var first = true;
    book.groups.forEach(function (g) {
      if (book.showSectionPages) {
        body.push(new P({ heading: d.HeadingLevel.HEADING_1, alignment: A.CENTER,
          pageBreakBefore: !first, spacing: { before: 3600 }, children: [new R(g.name)] }));
        first = false;
      }
      g.poems.forEach(function (poem) {
        var im = images.get(poem);
        if (im && im.bytes && d.ImageRun) {
          var k = Math.min(1, 500 / im.w, 380 / im.h); // px at 96 dpi: fits inside 6.5in x 4in
          body.push(new P({ alignment: A.CENTER, pageBreakBefore: !first, spacing: { after: 360 }, keepNext: true,
            children: [new d.ImageRun({ type: "jpg", data: im.bytes,
              transformation: { width: Math.round(im.w * k), height: Math.round(im.h * k) } })] }));
          first = false;
        }
        body.push(new P({ heading: d.HeadingLevel.HEADING_2, pageBreakBefore: !first,
          children: [new R(poem.title || "Untitled")] }));
        first = false;
        poemLines(poem).forEach(function (line) {
          body.push(new P({ style: "PoemLine", children: line ? [new R(line)] : [] }));
        });
      });
    });

    var pageMargin = { top: 1440, bottom: 1440, left: 1440, right: 1440 };
    var size = { width: 12240, height: 15840 }; // US Letter, twips

    return new d.Document({
      creator: book.author || "Poem to Book",
      title: book.title,
      features: { updateFields: book.includeToc },
      styles: {
        default: { document: { run: { font: DOCX_FONT, size: 23 } } },
        paragraphStyles: [
          { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
            run: { font: DOCX_FONT, size: 34, color: "000000" },
            paragraph: { spacing: { after: 240 } } },
          { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "PoemLine", quickFormat: true,
            run: { font: DOCX_FONT, size: 28, bold: true, color: "000000" },
            paragraph: { spacing: { before: 0, after: 360 }, keepNext: true } },
          { id: "PoemLine", name: "Poem Line", basedOn: "Normal",
            paragraph: { spacing: { before: 0, after: 0, line: 300 },
              indent: { left: 360, hanging: 360 } } }, // wrapped lines get a hanging indent
        ],
      },
      sections: [
        { properties: { page: { size: size, margin: pageMargin } }, children: front },
        {
          properties: {
            type: d.SectionType.NEXT_PAGE,
            page: { size: size, margin: pageMargin, pageNumbers: { start: book.startingPageNumber } },
          },
          footers: {
            default: new d.Footer({ children: [new P({ alignment: A.CENTER,
              children: [new R({ children: [d.PageNumber.CURRENT], size: 20 })] })] }),
          },
          children: body.length ? body : [new P("")],
        },
      ],
    });
  }

  async function exportDocx(book) {
    await loadScript(VENDOR + "docx.min.js");
    var d = window.docx;
    var images = await loadPoemImages(book);
    var blob = await d.Packer.toBlob(buildDocx(book, d, images));
    return blob;
  }

  // ---------- PDF ("Engraved Codex" style, matching the app) ----------

  var FONT_FILES = [
    ["CrimsonText-Regular.ttf", "CrimsonText", "normal"],
    ["CrimsonText-Italic.ttf", "CrimsonText", "italic"],
    ["CrimsonText-SemiBold.ttf", "CrimsonText", "bold"],
    ["IMFellEnglish-Regular.ttf", "Fell", "normal"],
    ["IMFellEnglish-Italic.ttf", "Fell", "italic"],
    ["IMFellEnglishSC-Regular.ttf", "FellSC", "normal"],
    ["UnifrakturMaguntia-Regular.ttf", "Fraktur", "normal"],
  ];
  var fontData = null; // cached base64 strings

  function toBase64(buf) {
    var bytes = new Uint8Array(buf), out = "", chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(out);
  }

  async function loadFonts(fetchFont) {
    if (!fontData) {
      fontData = await Promise.all(FONT_FILES.map(function (f) { return fetchFont(f[0]); }));
    }
    return fontData;
  }

  // Engraved art: cells of the 5 x 5 sheet (see STYLE.md), cropped and returned as PNG data URLs.
  var ART_CELLS = { emblem: 0, wyvern: 1, gargoyle: 4, candle: 14, corner: 15, divider: 16, griffin: 18, fleuron: 19,
    cockatrice: 20, raven: 21, serpent: 22, knot: 23, phoenix: 24, rose: 2 };
  var SECTION_BEASTS = ["griffin", "serpent", "cockatrice", "phoenix", "raven", "gargoyle", "wyvern"];
  var artCache = null;

  function loadArt() {
    if (artCache) return artCache;
    artCache = new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var cell = img.naturalWidth / 5, out = {};
        Object.keys(ART_CELLS).forEach(function (name) {
          var i = ART_CELLS[name], cx = (i % 5) * cell, cy = Math.floor(i / 5) * cell;
          var cv = document.createElement("canvas"); cv.width = cv.height = Math.round(cell);
          var g = cv.getContext("2d");
          g.drawImage(img, cx, cy, cell, cell, 0, 0, cv.width, cv.height);
          // trim to the drawing's bounding box
          var d = g.getImageData(0, 0, cv.width, cv.height).data, x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
          for (var y = 0; y < cv.height; y++) for (var x = 0; x < cv.width; x++) {
            if (d[(y * cv.width + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          if (x1 <= x0 || y1 <= y0) return;
          var w = x1 - x0 + 1, h = y1 - y0 + 1;
          function variant(fx, fy) {
            var c2 = document.createElement("canvas"); c2.width = w; c2.height = h;
            var g2 = c2.getContext("2d");
            g2.translate(fx ? w : 0, fy ? h : 0); g2.scale(fx ? -1 : 1, fy ? -1 : 1);
            g2.drawImage(cv, x0, y0, w, h, 0, 0, w, h);
            return c2.toDataURL("image/png");
          }
          out[name] = { src: variant(false, false), w: w, h: h };
          if (name === "corner") {
            out.cornerTR = { src: variant(true, false), w: w, h: h };
            out.cornerBL = { src: variant(false, true), w: w, h: h };
            out.cornerBR = { src: variant(true, true), w: w, h: h };
          }
        });
        resolve(out);
      };
      img.onerror = function () { resolve({}); };
      img.src = "art/grid.webp";
    });
    return artCache;
  }

  /** Lays out the whole book with jsPDF. `fonts`: base64 TTFs or null; `art`: engraved cells; `images`: Map poem -> image. */
  function buildPdf(book, JsPDF, fonts, art, images) {
    art = art || {}; images = images || new Map();
    var doc = new JsPDF({ unit: "pt", format: "letter", compress: true });
    var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    var M = 72, TEXT_W = W - 2 * M, BOTTOM = H - 78;
    var INK = [20, 18, 15], SOFT = [61, 57, 51], FAINT = [122, 116, 107];
    var F = { body: "times", fell: "times", caps: "times", fraktur: "times" };
    if (fonts) {
      FONT_FILES.forEach(function (f, i) { doc.addFileToVFS(f[0], fonts[i]); doc.addFont(f[0], f[1], f[2]); });
      F = { body: "CrimsonText", fell: "Fell", caps: "FellSC", fraktur: "Fraktur" };
    }
    function font(fam, style, size, color) {
      var famName = F[fam];
      if (!fonts && fam === "fraktur") style = "bold";
      if (fonts && (fam === "caps" || fam === "fraktur")) style = "normal";
      doc.setFont(famName, style); doc.setFontSize(size);
      var c = color || INK; doc.setTextColor(c[0], c[1], c[2]);
    }
    function center(text, y) { doc.text(text, W / 2, y, { align: "center" }); }
    function ink(lw) { doc.setDrawColor(INK[0], INK[1], INK[2]); doc.setLineWidth(lw); }

    /** Place an engraved art cell, fitted into w x h (keeps aspect), centred on cx. Returns drawn height. */
    function artAt(name, cx, top, maxW, maxH) {
      var a = art[name];
      if (!a) return 0;
      var k = Math.min(maxW / a.w, maxH / a.h), w = a.w * k, h = a.h * k;
      doc.addImage(a.src, "PNG", cx - w / 2, top, w, h, "art-" + name, "FAST");
      return h;
    }
    function frame(withCorners) {
      ink(1.1); doc.rect(30, 30, W - 60, H - 60);
      ink(0.4); doc.rect(35, 35, W - 70, H - 70);
      if (withCorners && art.corner) {
        var s = 62, i = 38;
        doc.addImage(art.corner.src, "PNG", i, i, s, s, "art-cTL", "FAST");
        doc.addImage(art.cornerTR.src, "PNG", W - i - s, i, s, s, "art-cTR", "FAST");
        doc.addImage(art.cornerBL.src, "PNG", i, H - i - s, s, s, "art-cBL", "FAST");
        doc.addImage(art.cornerBR.src, "PNG", W - i - s, H - i - s, s, s, "art-cBR", "FAST");
      }
    }
    /** Ornamental divider: the dragon rule if available, otherwise two rules and a fleuron. */
    function divider(y, width) {
      width = width || 200;
      if (art.divider) return artAt("divider", W / 2, y, width, 60);
      ink(0.8); doc.line(W / 2 - width / 2, y + 6, W / 2 - 10, y + 6); doc.line(W / 2 + 10, y + 6, W / 2 + width / 2, y + 6);
      return 12;
    }
    function smallRule(y) {
      // short rule  ❦  short rule
      ink(0.6); doc.line(W / 2 - 46, y, W / 2 - 12, y); doc.line(W / 2 + 12, y, W / 2 + 46, y);
      if (art.fleuron) artAt("fleuron", W / 2, y - 6, 12, 12);
    }

    doc.setProperties({ title: book.title, author: book.author, creator: "Poem to Book" });

    // ----- Title page (page 1 already exists) -----
    frame(true);
    var y = 118;
    y += artAt("wyvern", W / 2, y, 210, 190) + 26;
    font("fraktur", "normal", 40);
    var tLines = doc.splitTextToSize(book.title, TEXT_W - 30);
    y += 30;
    tLines.forEach(function (l) { center(l, y); y += 44; });
    y += divider(y - 26, 230) - 8;
    if (book.subtitle) {
      font("fell", "italic", 17, SOFT); y += 18;
      doc.splitTextToSize(book.subtitle, TEXT_W - 40).forEach(function (l) { center(l, y); y += 22; });
    }
    if (book.author) {
      font("caps", "normal", 16);
      center(book.author, H - 150);
      smallRule(H - 128);
    }

    // ----- Dedication -----
    if (book.dedication) {
      doc.addPage(); frame(false);
      y = H * 0.32;
      artAt("fleuron", W / 2, y - 46, 22, 22);
      font("fell", "italic", 15, SOFT);
      book.dedication.split(/\r?\n/).forEach(function (line) {
        doc.splitTextToSize(line, TEXT_W - 90).forEach(function (l) { center(l, y); y += 22; });
      });
      smallRule(y + 14);
    }

    // ----- Contents (reserved now, filled at the end) -----
    var tocEntries = [];
    book.groups.forEach(function (g) {
      if (book.showSectionPages) tocEntries.push({ kind: "section", text: g.name, ref: g });
      g.poems.forEach(function (p) { tocEntries.push({ kind: "poem", text: p.title || "Untitled", ref: p }); });
    });
    var TOC_LEAD = 21, TOC_TOP = 214, TOC_NEXT_TOP = 96, TOC_BOTTOM = H - 90;
    var perFirst = Math.floor((TOC_BOTTOM - TOC_TOP) / TOC_LEAD), perNext = Math.floor((TOC_BOTTOM - TOC_NEXT_TOP) / TOC_LEAD);
    var tocPageCount = 0, tocStart = 0;
    if (book.includeToc && tocEntries.length) {
      tocPageCount = 1 + Math.max(0, Math.ceil((tocEntries.length - perFirst) / perNext));
      tocStart = doc.getNumberOfPages() + 1;
      for (var t = 0; t < tocPageCount; t++) { doc.addPage(); frame(false); }
    }

    // ----- Body -----
    var firstBodyPage = doc.getNumberOfPages() + 1;
    var pageNumberFor = new Map();
    var LEAD = 17.5, INDENT = 18, BODY_SIZE = 12.5;
    var sectionIndex = 0;

    book.groups.forEach(function (g) {
      if (book.showSectionPages) {
        doc.addPage(); frame(true);
        pageNumberFor.set(g, doc.getNumberOfPages());
        var beast = SECTION_BEASTS[sectionIndex++ % SECTION_BEASTS.length];
        var sy = 170;
        sy += artAt(beast, W / 2, sy, 250, 250) + 50;
        font("fraktur", "normal", 34);
        doc.splitTextToSize(g.name, TEXT_W - 40).forEach(function (l) { center(l, sy); sy += 40; });
        divider(sy - 22, 220);
      }
      g.poems.forEach(function (poem) {
        doc.addPage();
        pageNumberFor.set(poem, doc.getNumberOfPages());
        y = M - 6;

        // Illustration plate
        var im = images.get(poem);
        if (im && im.dataUrl) {
          var maxW = TEXT_W - 20, maxH = 290;
          var k = Math.min(maxW / im.w, maxH / im.h), iw = im.w * k, ih = im.h * k;
          var ix = (W - iw) / 2, iy = y + 10;
          doc.addImage(im.dataUrl, "JPEG", ix, iy, iw, ih, "poem-" + poem.id, "MEDIUM");
          ink(0.9); doc.rect(ix - 7, iy - 7, iw + 14, ih + 14);
          ink(0.35); doc.rect(ix - 11, iy - 11, iw + 22, ih + 22);
          y = iy + ih + 44;
        } else {
          y += 14;
        }

        // Title + ornament
        font("fell", "normal", 22);
        doc.splitTextToSize(poem.title || "Untitled", TEXT_W).forEach(function (l) { center(l, y); y += 26; });
        smallRule(y - 4);
        y += 26;

        // Poem text: lines stay left-aligned, but the block is centred on the page (as in printed poetry)
        font("body", "normal", BODY_SIZE);
        var laid = [], blockW = 0;
        poemLines(poem).forEach(function (line) {
          var lead = line.match(/^ */)[0].length;
          var indent = Math.min(lead * doc.getTextWidth(" "), TEXT_W / 2);
          var parts = line.trim() ? doc.splitTextToSize(line.trim(), TEXT_W - indent - INDENT) : [""];
          parts.forEach(function (part, i) {
            var dx = indent + (i ? INDENT : 0);
            laid.push([part, dx]);
            if (part) blockW = Math.max(blockW, dx + doc.getTextWidth(part));
          });
        });
        var x0 = Math.max(M, (W - blockW) / 2);
        laid.forEach(function (row) {
          if (y > BOTTOM) { doc.addPage(); y = M + 8; font("body", "normal", BODY_SIZE); }
          if (row[0]) doc.text(row[0], x0 + row[1], y);
          y += LEAD;
        });

        // Tailpiece
        if (y + 34 < BOTTOM) artAt("fleuron", W / 2, y + 8, 15, 15);
      });
    });

    var total = doc.getNumberOfPages();
    function label(physical) { return String(book.startingPageNumber + (physical - firstBodyPage)); }

    // Page numbers on body pages (skip section-title pages, as books usually do):  ❦ 12 ❦
    var sectionPages = new Set();
    book.groups.forEach(function (g) { if (pageNumberFor.has(g)) sectionPages.add(pageNumberFor.get(g)); });
    for (var p = firstBodyPage; p <= total; p++) {
      if (sectionPages.has(p)) continue;
      doc.setPage(p);
      var num = label(p);
      font("caps", "normal", 11, SOFT);
      var nw = doc.getTextWidth(num);
      center(num, H - 42);
      if (art.fleuron) {
        doc.addImage(art.fleuron.src, "PNG", W / 2 - nw / 2 - 16, H - 51, 9, 9, "art-fleuron", "FAST");
        doc.addImage(art.fleuron.src, "PNG", W / 2 + nw / 2 + 7, H - 51, 9, 9, "art-fleuron", "FAST");
      }
    }

    // Fill in Contents
    if (tocPageCount) {
      var page = tocStart, idx = 0;
      doc.setPage(page);
      font("fraktur", "normal", 34); center("Contents", 118);
      divider(132, 200);
      y = TOC_TOP;
      tocEntries.forEach(function (e) {
        var cap = page === tocStart ? perFirst : perNext;
        if (idx >= cap) { page++; idx = 0; doc.setPage(page); y = TOC_NEXT_TOP; }
        var isSec = e.kind === "section";
        if (isSec && idx > 0) y += 6;
        var x = M + (!isSec && book.showSectionPages ? 20 : 0);
        var n = label(pageNumberFor.get(e.ref));
        if (isSec) font("caps", "normal", 14); else font("fell", "normal", 13);
        var numW = doc.getTextWidth(n);
        var maxTextW = W - M - x - numW - 30;
        var text = e.text;
        while (doc.getTextWidth(text) > maxTextW && text.length > 1) text = text.slice(0, -2) + "…";
        if (isSec && art.fleuron) doc.addImage(art.fleuron.src, "PNG", x - 18, y - 10, 11, 11, "art-fleuron", "FAST");
        doc.text(text, x, y);
        doc.text(n, W - M, y, { align: "right" });
        // fine dotted leaders
        var from = x + doc.getTextWidth(text) + 8, to = W - M - numW - 8;
        doc.setFillColor(FAINT[0], FAINT[1], FAINT[2]);
        for (var dx = to; dx >= from; dx -= 5) doc.circle(dx, y - 3, 0.55, "F");
        y += TOC_LEAD; idx++;
      });
    }

    return doc;
  }

  async function loadPoemImages(book) {
    var map = new Map();
    if (!window.PoemImages || !window.PoemImages.forExport) return map;
    try { await window.PoemImages.refresh(); } catch (e) { /* offline: use what we have */ }
    var all = [];
    book.groups.forEach(function (g) { g.poems.forEach(function (p) { all.push(p); }); });
    await Promise.all(all.map(function (p) {
      return window.PoemImages.forExport(p.id).then(function (im) { if (im) map.set(p, im); }).catch(function () {});
    }));
    return map;
  }

  async function exportPdf(book) {
    await loadScript(VENDOR + "jspdf.umd.min.js");
    var fonts = null;
    try {
      fonts = await loadFonts(function (name) {
        return fetch(VENDOR + name).then(function (r) {
          if (!r.ok) throw new Error(name + " " + r.status);
          return r.arrayBuffer();
        }).then(toBase64);
      });
    } catch (e) {
      console.warn("[Poem to Book] Falling back to Times; font load failed:", e);
    }
    var results = await Promise.all([loadArt(), loadPoemImages(book)]);
    return buildPdf(book, window.jspdf.jsPDF, fonts, results[0], results[1]).output("blob");
  }

  // ---------- entry point ----------

  async function exportManuscript(format, state) {
    try {
      var book = buildBook(state || {});
      if (!book.poemCount) return { ok: false, error: "There are no poems to export yet." };
      var blob, ext;
      if (format === "docx") { blob = await exportDocx(book); ext = "docx"; }
      else if (format === "pdf") { blob = await exportPdf(book); ext = "pdf"; }
      else return { ok: false, error: "Unknown format: " + format };
      var fileName = fileBase(book) + "." + ext;
      download(blob, fileName);
      return { ok: true, fileName: fileName };
    } catch (err) {
      console.error("[Poem to Book] export failed", err);
      return { ok: false, error: (err && err.message) || String(err) };
    }
  }

  window.exportManuscript = exportManuscript;
  // Exposed for testing outside the browser.
  window.__poemToBookExport = { buildBook: buildBook, buildDocx: buildDocx, buildPdf: buildPdf, loadArt: loadArt };
})();
