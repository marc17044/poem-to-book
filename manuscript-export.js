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

  function buildDocx(book, d) {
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
    var blob = await d.Packer.toBlob(buildDocx(book, d));
    return blob;
  }

  // ---------- PDF ----------

  var PDF_FONT = "CrimsonText";
  var FONT_FILES = [
    ["CrimsonText-Regular.ttf", "normal"],
    ["CrimsonText-Italic.ttf", "italic"],
    ["CrimsonText-SemiBold.ttf", "bold"],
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

  /** Lays out the whole book with jsPDF. `fonts` is an array of base64 TTFs (or null for Times). */
  function buildPdf(book, JsPDF, fonts) {
    var doc = new JsPDF({ unit: "pt", format: "letter" });
    var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    var M = 72, TEXT_W = W - 2 * M, BOTTOM = H - M;
    var family = "times";
    if (fonts) {
      FONT_FILES.forEach(function (f, i) {
        doc.addFileToVFS(f[0], fonts[i]);
        doc.addFont(f[0], PDF_FONT, f[1]);
      });
      family = PDF_FONT;
    }
    function font(style, size) { doc.setFont(family, style); doc.setFontSize(size); }
    function center(text, y) { doc.text(text, W / 2, y, { align: "center" }); }

    doc.setProperties({ title: book.title, author: book.author, creator: "Poem to Book" });

    // Title page (page 1 already exists)
    font("normal", 28);
    var y = H * 0.33;
    doc.splitTextToSize(book.title, TEXT_W).forEach(function (l) { center(l, y); y += 34; });
    if (book.subtitle) {
      font("italic", 16); y += 6;
      doc.splitTextToSize(book.subtitle, TEXT_W).forEach(function (l) { center(l, y); y += 22; });
    }
    if (book.author) { font("normal", 15); center(book.author, H * 0.55); }

    // Dedication
    if (book.dedication) {
      doc.addPage(); font("italic", 13); y = H * 0.3;
      book.dedication.split(/\r?\n/).forEach(function (line) {
        doc.splitTextToSize(line, TEXT_W - 72).forEach(function (l) { center(l, y); y += 19; });
      });
    }

    // Reserve TOC pages; filled in once we know page numbers
    var tocEntries = [];
    book.groups.forEach(function (g) {
      if (book.showSectionPages) tocEntries.push({ kind: "section", text: g.name, ref: g });
      g.poems.forEach(function (p) { tocEntries.push({ kind: "poem", text: p.title || "Untitled", ref: p }); });
    });
    var TOC_LEAD = 18, TOC_TOP = M + 70;
    var perFirst = Math.floor((BOTTOM - TOC_TOP) / TOC_LEAD), perNext = Math.floor((BOTTOM - M) / TOC_LEAD);
    var tocPageCount = 0, tocStart = 0;
    if (book.includeToc && tocEntries.length) {
      tocPageCount = 1 + Math.max(0, Math.ceil((tocEntries.length - perFirst) / perNext));
      tocStart = doc.getNumberOfPages() + 1;
      for (var t = 0; t < tocPageCount; t++) doc.addPage();
    }

    // Body
    var firstBodyPage = doc.getNumberOfPages() + 1;
    var pageNumberFor = new Map();
    var LEAD = 16.5, INDENT = 18;

    book.groups.forEach(function (g) {
      if (book.showSectionPages) {
        doc.addPage();
        pageNumberFor.set(g, doc.getNumberOfPages());
        font("normal", 20);
        doc.splitTextToSize(g.name, TEXT_W).forEach(function (l, i) { center(l, H * 0.36 + i * 26); });
      }
      g.poems.forEach(function (poem) {
        doc.addPage();
        pageNumberFor.set(poem, doc.getNumberOfPages());
        y = M + 14;
        font("bold", 15);
        doc.splitTextToSize(poem.title || "Untitled", TEXT_W).forEach(function (l) { doc.text(l, M, y); y += 20; });
        y += 14;
        font("normal", 11.5);
        poemLines(poem).forEach(function (line) {
          var lead = line.match(/^ */)[0].length;
          var indent = Math.min(lead * doc.getTextWidth(" "), TEXT_W / 2);
          var parts = line.trim() ? doc.splitTextToSize(line.trim(), TEXT_W - indent - INDENT) : [""];
          parts.forEach(function (part, i) {
            if (y > BOTTOM) { doc.addPage(); y = M + 14; font("normal", 11.5); }
            if (part) doc.text(part, M + indent + (i ? INDENT : 0), y);
            y += LEAD;
          });
        });
      });
    });

    var total = doc.getNumberOfPages();
    function label(physical) { return String(book.startingPageNumber + (physical - firstBodyPage)); }

    // Page numbers on body pages (skip section-title pages, as books usually do)
    var sectionPages = new Set();
    book.groups.forEach(function (g) { if (pageNumberFor.has(g)) sectionPages.add(pageNumberFor.get(g)); });
    for (var p = firstBodyPage; p <= total; p++) {
      if (sectionPages.has(p)) continue;
      doc.setPage(p); font("normal", 10); center(label(p), H - 40);
    }

    // Fill in TOC
    if (tocPageCount) {
      var page = tocStart, idx = 0;
      doc.setPage(page); font("normal", 18); center("Contents", M + 20);
      y = TOC_TOP;
      tocEntries.forEach(function (e) {
        var cap = page === tocStart ? perFirst : perNext;
        if (idx >= cap) { page++; idx = 0; doc.setPage(page); y = M; }
        var x = M + (e.kind === "poem" && book.showSectionPages ? 18 : 0);
        var num = label(pageNumberFor.get(e.ref));
        font(e.kind === "section" ? "bold" : "normal", 11.5);
        var numW = doc.getTextWidth(num);
        var maxTextW = W - M - x - numW - 24;
        var text = e.text;
        while (doc.getTextWidth(text) > maxTextW && text.length > 1) text = text.slice(0, -2) + "…";
        doc.text(text, x, y);
        doc.text(num, W - M, y, { align: "right" });
        // dot leaders
        var from = x + doc.getTextWidth(text) + 8, to = W - M - numW - 6;
        font("normal", 11.5);
        for (var dx = to - 2; dx >= from; dx -= 5) doc.text(".", dx, y);
        y += TOC_LEAD; idx++;
      });
    }

    return doc;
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
    return buildPdf(book, window.jspdf.jsPDF, fonts).output("blob");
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
  window.__poemToBookExport = { buildBook: buildBook, buildDocx: buildDocx, buildPdf: buildPdf };
})();
