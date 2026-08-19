/* Erzeugt aus einem Protokoll-Objekt eine PDF-Datei (clientseitig, via jsPDF). */
window.ProtokollPDF = (() => {
  const MARGIN = 15;
  const PAGE_W = 210;
  const PAGE_H = 297;
  const CONTENT_W = PAGE_W - MARGIN * 2;

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function imageSize(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve({ w: 4, h: 3 });
      img.src = dataUrl;
    });
  }

  function titleFor(typ) {
    return typ === "Auszug" ? "Rücknahmeprotokoll" : "Übergabeprotokoll";
  }

  async function exportPDF(p, objekt, settings) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    let y = MARGIN;

    function ensureSpace(h) {
      if (y + h > PAGE_H - MARGIN) {
        doc.addPage();
        y = MARGIN;
      }
    }
    function line(h = 6) { y += h; }
    function heading(text) {
      ensureSpace(10);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text(text, MARGIN, y);
      line(6);
      doc.setDrawColor(180);
      doc.line(MARGIN, y - 4, PAGE_W - MARGIN, y - 4);
    }
    function label(text) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(110);
      ensureSpace(5);
      doc.text(text, MARGIN, y);
      line(4.5);
      doc.setTextColor(20);
    }
    function value(text, opts = {}) {
      doc.setFont("helvetica", opts.bold ? "bold" : "normal");
      doc.setFontSize(opts.size || 11);
      const lines = doc.splitTextToSize(text || "-", CONTENT_W);
      ensureSpace(lines.length * 5.5 + 2);
      doc.text(lines, MARGIN, y);
      line(lines.length * 5.5 + 3);
    }
    function fieldRow(pairs) {
      // pairs: [[label, value], [label, value]] nebeneinander
      const colW = CONTENT_W / pairs.length;
      const startY = y;
      let maxLines = 1;
      const rendered = pairs.map(([lbl, val], i) => {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(110);
        doc.text(lbl, MARGIN + i * colW, startY);
        doc.setTextColor(20);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(11);
        const lines = doc.splitTextToSize(val || "-", colW - 4);
        maxLines = Math.max(maxLines, lines.length);
        return { lines, x: MARGIN + i * colW };
      });
      ensureSpace(4.5 + maxLines * 5.5 + 3);
      rendered.forEach((r) => doc.text(r.lines, r.x, y + 9));
      y = startY + 9 + maxLines * 5.5;
      line(2);
    }

    // ---- Kopf ----
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(titleFor(p.typ), MARGIN, y);
    line(9);

    const adresse = objekt ? `${objekt.strasse || ""}${objekt.zusatz ? " – " + objekt.zusatz : ""}, ${objekt.plzOrt || ""}` : "";
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(`für die Mietfläche: ${adresse}`, MARGIN, y);
    line(10);

    fieldRow([
      ["Vermieter", `${objekt?.eigentuemerName || ""}${objekt?.eigentuemerVertreten ? "\nvertr. " + objekt.eigentuemerVertreten : ""}`],
      ["Mieter", p.mieterName || ""],
    ]);
    fieldRow([
      ["Datum", p.datum ? new Date(p.datum).toLocaleDateString("de-DE") : ""],
      ["Ort", p.ort || ""],
    ]);
    if (p.weitereAnschrift) {
      value((p.typ === "Auszug" ? "Neue Anschrift: " : "Bisherige Anschrift: ") + p.weitereAnschrift);
    }
    line(2);

    // ---- Zustand ----
    heading("Zustand bei Übergabe");
    value(`Die Räume werden in ${p.zustand || "-"} übergeben.`);

    // ---- Schlüssel ----
    if ((p.schluessel || []).length) {
      heading("Schlüssel");
      p.schluessel.forEach((s) => {
        if (!s.bezeichnung && !s.anzahl) return;
        value(`${s.anzahl || "-"} × ${s.bezeichnung || "-"}`, { size: 10.5 });
      });
    }

    // ---- Zählerstände ----
    if ((p.zaehler || []).length) {
      heading("Zählerstände");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(110);
      ensureSpace(6);
      doc.text("Typ", MARGIN, y);
      doc.text("Nr.", MARGIN + 45, y);
      doc.text("Raum", MARGIN + 90, y);
      doc.text("Stand", MARGIN + 135, y);
      doc.setTextColor(20);
      line(5.5);
      doc.setDrawColor(220);
      doc.line(MARGIN, y - 3.5, PAGE_W - MARGIN, y - 3.5);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10.5);
      p.zaehler.forEach((z) => {
        ensureSpace(6);
        doc.text(z.typ || "-", MARGIN, y);
        doc.text(z.nr || "-", MARGIN + 45, y);
        doc.text(z.raum || "-", MARGIN + 90, y);
        doc.text(z.stand || "-", MARGIN + 135, y);
        line(6);
      });
      line(2);
    }

    // ---- Freitexte ----
    if (p.ausstattung) { heading("Ausstattung"); value(p.ausstattung); }
    if (p.wandDeckenBoden) { heading("Wände / Decken / Boden"); value(p.wandDeckenBoden); }
    if (p.sonstiges) { heading("Sonstiges"); value(p.sonstiges); }

    // ---- Unterschriften ----
    heading("Unterschriften");
    const sigW = (CONTENT_W - 10) / 2;
    const sigH = 22;
    ensureSpace(sigH + 12);
    const sigY = y;
    if (p.unterschriftVermieter) {
      try { doc.addImage(p.unterschriftVermieter, "PNG", MARGIN, sigY, sigW, sigH); } catch (e) {}
    }
    if (p.unterschriftMieter) {
      try { doc.addImage(p.unterschriftMieter, "PNG", MARGIN + sigW + 10, sigY, sigW, sigH); } catch (e) {}
    }
    doc.setDrawColor(120);
    doc.line(MARGIN, sigY + sigH + 2, MARGIN + sigW, sigY + sigH + 2);
    doc.line(MARGIN + sigW + 10, sigY + sigH + 2, PAGE_W - MARGIN, sigY + sigH + 2);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(110);
    doc.text("Vermieter/Hausverwaltung", MARGIN, sigY + sigH + 7);
    doc.text("Mieter", MARGIN + sigW + 10, sigY + sigH + 7);
    doc.setTextColor(20);
    y = sigY + sigH + 14;

    // ---- Fotos ----
    if ((p.fotos || []).length) {
      doc.addPage();
      y = MARGIN;
      heading(`Fotos (${p.fotos.length})`);
      const cols = 2;
      const gap = 6;
      const cellW = (CONTENT_W - gap) / cols;
      const cellH = 60;
      let col = 0;
      let rowStartY = y;

      for (const foto of p.fotos) {
        if (col === 0) {
          if (rowStartY + cellH + 10 > PAGE_H - MARGIN) {
            doc.addPage();
            rowStartY = MARGIN;
          }
        }
        const x = MARGIN + col * (cellW + gap);
        try {
          const dataUrl = await blobToDataURL(foto.blob);
          const { w, h } = await imageSize(dataUrl);
          const ratio = Math.min(cellW / w, cellH / h);
          const drawW = w * ratio;
          const drawH = h * ratio;
          const format = /png/i.test(foto.blob.type) ? "PNG" : "JPEG";
          doc.addImage(dataUrl, format, x + (cellW - drawW) / 2, rowStartY, drawW, drawH);
        } catch (e) { /* Foto konnte nicht geladen werden, überspringen */ }
        if (foto.kommentar) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8.5);
          doc.setTextColor(90);
          const lines = doc.splitTextToSize(foto.kommentar, cellW);
          doc.text(lines, x, rowStartY + cellH + 4);
          doc.setTextColor(20);
        }
        col++;
        if (col >= cols) {
          col = 0;
          rowStartY += cellH + 12;
          y = rowStartY;
        }
      }
    }

    const objektLabel = objekt ? objekt.strasse.replace(/[^\w\- ]/g, "").trim() : "Protokoll";
    const datumLabel = (p.datum || todaySlug()).replace(/-/g, "");
    doc.save(`${titleFor(p.typ)}_${objektLabel}_${datumLabel}.pdf`);
  }

  function todaySlug() {
    return new Date().toISOString().slice(0, 10);
  }

  return { export: exportPDF };
})();
