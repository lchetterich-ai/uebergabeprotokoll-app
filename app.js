/* Übergabeprotokoll App — Vanilla JS, keine Frameworks, alle Daten lokal (IndexedDB). */
(() => {
  const appEl = document.getElementById("app");
  const toastEl = document.getElementById("toast");

  const ZUSTAND_OPTIONEN = [
    "nicht vertragsgemäßem und fachgerecht renoviertem Zustand",
    "teilweise vertragsgemäßem und fachgerecht renoviertem Zustand",
    "vertragsgemäßem und fachgerecht renoviertem Zustand",
    "vertragsgemäßem und unrenoviertem Zustand",
  ];

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  function esc(s) {
    return (s ?? "").toString().replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleDateString("de-DE");
  }

  function todayISO() {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  }

  // ---------------- Router ----------------
  const routes = {};
  function route(path, fn) { routes[path] = fn; }

  async function render() {
    const hash = location.hash.slice(1) || "home";
    const [name, param] = hash.split("/");
    const fn = routes[name] || routes["home"];
    appEl.innerHTML = '<p class="hint">Lädt…</p>';
    try {
      await fn(param);
    } catch (err) {
      console.error(err);
      appEl.innerHTML = `<div class="card"><p>Fehler: ${esc(err.message || err)}</p></div>`;
    }
    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", render);

  document.querySelectorAll(".topnav [data-nav], .brand[data-nav]").forEach((el) => {
    el.addEventListener("click", () => {
      const target = el.getAttribute("data-nav");
      location.hash = "#" + target;
    });
  });

  // ---------------- Home ----------------
  route("home", async () => {
    const [objekte, protokolle] = await Promise.all([DB.listObjekte(), DB.listProtokolle()]);
    const letzte = protokolle.slice(0, 5);
    appEl.innerHTML = `
      <h1>Übersicht</h1>
      <div class="row">
        <div class="card" style="flex:1 1 160px; text-align:center;">
          <div style="font-size:2rem; font-weight:700;">${objekte.length}</div>
          <div class="hint">Mietobjekte</div>
        </div>
        <div class="card" style="flex:1 1 160px; text-align:center;">
          <div style="font-size:2rem; font-weight:700;">${protokolle.length}</div>
          <div class="hint">Protokolle</div>
        </div>
      </div>
      <div class="btn-row">
        <button class="btn primary" data-go="#neu">+ Neue Übergabe erfassen</button>
        <button class="btn" data-go="#objekte">Mietobjekte verwalten</button>
        <button class="btn" data-go="#settings">Verwaltung-Stammdaten</button>
      </div>
      <h3>Zuletzt erfasst</h3>
      ${letzte.length === 0 ? '<p class="hint">Noch keine Protokolle vorhanden.</p>' : ""}
      ${letzte.map((p) => protokollListItem(p, objekte)).join("")}
    `;
    bindGoButtons();
    bindProtokollItems();
  });

  function bindGoButtons() {
    appEl.querySelectorAll("[data-go]").forEach((el) => {
      el.addEventListener("click", () => (location.hash = el.getAttribute("data-go")));
    });
  }

  function protokollListItem(p, objekte) {
    const objekt = objekte.find((o) => o.id === p.objektId);
    const adresse = objekt ? `${objekt.strasse}${objekt.zusatz ? " – " + objekt.zusatz : ""}` : "(Objekt gelöscht)";
    return `
      <div class="list-item" data-open-protokoll="${p.id}">
        <div>
          <div><span class="badge ${p.typ === "Auszug" ? "auszug" : ""}">${esc(p.typ)}</span> &nbsp;<strong>${esc(adresse)}</strong></div>
          <div class="meta">${esc(p.mieterName || "(kein Mieter angegeben)")} · ${fmtDate(p.datum)}</div>
        </div>
        <div class="meta">${(p.fotos || []).length} Fotos ›</div>
      </div>`;
  }

  function bindProtokollItems() {
    appEl.querySelectorAll("[data-open-protokoll]").forEach((el) => {
      el.addEventListener("click", () => {
        location.hash = "#protokoll/" + el.getAttribute("data-open-protokoll");
      });
    });
  }

  // ---------------- Objekte-Liste ----------------
  route("objekte", async () => {
    const objekte = await DB.listObjekte();
    appEl.innerHTML = `
      <h1>Mietobjekte</h1>
      <p class="hint">Adresse, Eigentümer und Zähler-Nummern werden einmal hinterlegt und bei jeder neuen Übergabe wiederverwendet.</p>
      <div class="btn-row" style="margin-top:0;">
        <button class="btn primary" data-go="#objekt-form/neu">+ Neues Mietobjekt</button>
      </div>
      ${objekte.length === 0 ? '<div class="empty-state">Noch keine Mietobjekte angelegt.</div>' : ""}
      ${objekte.map((o) => `
        <div class="list-item" data-open-objekt="${o.id}">
          <div>
            <strong>${esc(o.strasse)}</strong>${o.zusatz ? " – " + esc(o.zusatz) : ""}
            <div class="meta">${esc(o.plzOrt || "")}${o.eigentuemerName ? " · Eigentümer: " + esc(o.eigentuemerName) : ""}</div>
          </div>
          <div class="meta">${(o.zaehlerVorlage || []).length} Zähler ›</div>
        </div>
      `).join("")}
    `;
    bindGoButtons();
    appEl.querySelectorAll("[data-open-objekt]").forEach((el) => {
      el.addEventListener("click", () => {
        location.hash = "#objekt-form/" + el.getAttribute("data-open-objekt");
      });
    });
  });

  // ---------------- Objekt-Formular ----------------
  route("objekt-form", async (id) => {
    const isNew = !id || id === "neu";
    const objekt = isNew
      ? { id: null, strasse: "", plzOrt: "", zusatz: "", eigentuemerName: "", eigentuemerVertreten: "", zaehlerVorlage: [] }
      : await DB.getObjekt(id);
    if (!objekt) { location.hash = "#objekte"; return; }
    if (!objekt.zaehlerVorlage) objekt.zaehlerVorlage = [];

    appEl.innerHTML = `
      <h1>${isNew ? "Neues Mietobjekt" : "Mietobjekt bearbeiten"}</h1>
      <div class="card">
        <div class="field"><label>Straße + Hausnummer</label>
          <input type="text" id="f-strasse" value="${esc(objekt.strasse)}" placeholder="Moritzstraße 70"></div>
        <div class="row">
          <div class="field"><label>PLZ + Ort</label>
            <input type="text" id="f-plzOrt" value="${esc(objekt.plzOrt)}" placeholder="65185 Wiesbaden"></div>
          <div class="field"><label>Zusatz (Lage, z.B. Hinterhaus, DG rechts)</label>
            <input type="text" id="f-zusatz" value="${esc(objekt.zusatz)}"></div>
        </div>
        <div class="row">
          <div class="field"><label>Eigentümer / Vermieter</label>
            <input type="text" id="f-eigName" value="${esc(objekt.eigentuemerName)}" placeholder="Christa Mühlbeyer"></div>
          <div class="field"><label>vertreten durch (Hausverwaltung)</label>
            <input type="text" id="f-eigVertreten" value="${esc(objekt.eigentuemerVertreten)}" placeholder="dr. Elnain & Treptow Immobilien OHG"></div>
        </div>

        <h3>Zähler dieses Objekts</h3>
        <p class="hint">Zähler-Nummern bleiben über mehrere Übergaben gleich — nur der Stand wird bei jeder Übergabe neu erfasst.</p>
        <div id="zaehler-vorlage-rows"></div>
        <button class="btn ghost" id="add-zaehler-vorlage" type="button">+ Zähler hinzufügen</button>

        <div class="btn-row">
          <button class="btn primary" id="save-objekt">Speichern</button>
          ${!isNew ? '<button class="btn danger" id="delete-objekt">Objekt löschen</button>' : ""}
          <button class="btn ghost" data-go="#objekte">Abbrechen</button>
        </div>
      </div>
    `;
    bindGoButtons();

    const rowsEl = document.getElementById("zaehler-vorlage-rows");
    function renderZaehlerRows() {
      rowsEl.innerHTML = objekt.zaehlerVorlage.map((z, i) => `
        <div class="zaehler-row">
          <input type="text" data-z="typ" data-i="${i}" placeholder="Typ (Strom/Wasser/Heizung)" value="${esc(z.typ)}">
          <input type="text" data-z="nr" data-i="${i}" placeholder="Zähler-Nr." value="${esc(z.nr)}">
          <input type="text" data-z="raum" data-i="${i}" placeholder="Raum/Bezeichnung" value="${esc(z.raum)}">
          <button class="remove-row" data-remove-z="${i}" type="button" title="Entfernen">✕</button>
        </div>
      `).join("");
      rowsEl.querySelectorAll("[data-z]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const i = +inp.getAttribute("data-i");
          objekt.zaehlerVorlage[i][inp.getAttribute("data-z")] = inp.value;
        });
      });
      rowsEl.querySelectorAll("[data-remove-z]").forEach((btn) => {
        btn.addEventListener("click", () => {
          objekt.zaehlerVorlage.splice(+btn.getAttribute("data-remove-z"), 1);
          renderZaehlerRows();
        });
      });
    }
    renderZaehlerRows();

    document.getElementById("add-zaehler-vorlage").addEventListener("click", () => {
      objekt.zaehlerVorlage.push({ typ: "", nr: "", raum: "" });
      renderZaehlerRows();
    });

    document.getElementById("save-objekt").addEventListener("click", async () => {
      objekt.strasse = document.getElementById("f-strasse").value.trim();
      objekt.plzOrt = document.getElementById("f-plzOrt").value.trim();
      objekt.zusatz = document.getElementById("f-zusatz").value.trim();
      objekt.eigentuemerName = document.getElementById("f-eigName").value.trim();
      objekt.eigentuemerVertreten = document.getElementById("f-eigVertreten").value.trim();
      if (!objekt.strasse) { toast("Bitte Straße angeben."); return; }
      await DB.saveObjekt(objekt);
      toast("Mietobjekt gespeichert.");
      location.hash = "#objekte";
    });

    if (!isNew) {
      document.getElementById("delete-objekt").addEventListener("click", async () => {
        if (!confirm("Dieses Mietobjekt wirklich löschen? Vorhandene Protokolle bleiben erhalten, verlieren aber den Objekt-Bezug.")) return;
        await DB.deleteObjekt(objekt.id);
        toast("Mietobjekt gelöscht.");
        location.hash = "#objekte";
      });
    }
  });

  // ---------------- Protokolle-Liste ----------------
  route("protokolle", async () => {
    const [protokolle, objekte] = await Promise.all([DB.listProtokolle(), DB.listObjekte()]);
    appEl.innerHTML = `
      <h1>Protokolle</h1>
      <div class="btn-row" style="margin-top:0;">
        <button class="btn primary" data-go="#neu">+ Neue Übergabe erfassen</button>
      </div>
      ${protokolle.length === 0 ? '<div class="empty-state">Noch keine Protokolle vorhanden.</div>' : ""}
      ${protokolle.map((p) => protokollListItem(p, objekte)).join("")}
    `;
    bindGoButtons();
    bindProtokollItems();
  });

  // ---------------- Settings ----------------
  route("settings", async () => {
    const s = await DB.getSettings();
    appEl.innerHTML = `
      <h1>Verwaltung-Stammdaten</h1>
      <p class="hint">Diese Angaben werden als Vorschlag für "vertreten durch" bei neuen Mietobjekten verwendet.</p>
      <div class="card">
        <div class="field"><label>Name der Hausverwaltung</label>
          <input type="text" id="f-name" value="${esc(s.name)}"></div>
        <div class="field"><label>Adresse</label>
          <input type="text" id="f-adresse" value="${esc(s.adresse)}"></div>
        <div class="btn-row">
          <button class="btn primary" id="save-settings">Speichern</button>
        </div>
      </div>
    `;
    document.getElementById("save-settings").addEventListener("click", async () => {
      await DB.saveSettings({
        name: document.getElementById("f-name").value.trim(),
        adresse: document.getElementById("f-adresse").value.trim(),
      });
      toast("Gespeichert.");
    });
  });

  // ---------------- Signatur-Pad ----------------
  function setupSignaturePad(canvas) {
    const ctx = canvas.getContext("2d");
    let drawing = false;
    let hasInk = false;

    function resize() {
      const ratio = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const prev = canvas.toDataURL();
      canvas.width = rect.width * ratio;
      canvas.height = rect.height * ratio;
      ctx.scale(ratio, ratio);
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.strokeStyle = "#1f2924";
      if (hasInk) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
        img.src = prev;
      }
    }
    resize();
    window.addEventListener("resize", resize);

    function pos(e) {
      const rect = canvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return { x: t.clientX - rect.left, y: t.clientY - rect.top };
    }
    function start(e) { drawing = true; hasInk = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); e.preventDefault(); }
    function move(e) { if (!drawing) return; const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); e.preventDefault(); }
    function end() { drawing = false; }

    canvas.addEventListener("mousedown", start);
    canvas.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    canvas.addEventListener("touchstart", start, { passive: false });
    canvas.addEventListener("touchmove", move, { passive: false });
    canvas.addEventListener("touchend", end);

    return {
      clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); hasInk = false; },
      isEmpty() { return !hasInk; },
      toDataURL() { return canvas.toDataURL("image/png"); },
    };
  }

  // ---------------- Protokoll-Formular (neu / bearbeiten) ----------------
  route("neu", async () => renderProtokollForm(null));
  route("protokoll", async (id) => renderProtokollForm(id));

  async function renderProtokollForm(existingId) {
    const objekte = await DB.listObjekte();
    let p = existingId ? await DB.getProtokoll(existingId) : null;
    const isNew = !p;
    if (isNew) {
      p = {
        id: null,
        objektId: objekte[0]?.id || "",
        typ: "Auszug",
        datum: todayISO(),
        ort: "",
        mieterName: "",
        weitereAnschrift: "",
        zustand: ZUSTAND_OPTIONEN[2],
        schluessel: [{ bezeichnung: "Haustür-/Wohnungsschlüssel", anzahl: "" }, { bezeichnung: "Briefkastenschlüssel", anzahl: "" }],
        zaehler: [],
        ausstattung: "",
        wandDeckenBoden: "",
        sonstiges: "",
        fotos: [],
        unterschriftVermieter: null,
        unterschriftMieter: null,
      };
      const firstObjekt = objekte.find((o) => o.id === p.objektId);
      if (firstObjekt) p.zaehler = (firstObjekt.zaehlerVorlage || []).map((z) => ({ ...z, stand: "" }));
    }
    // fotos: Blobs -> ObjectURLs für Vorschau
    const photoUrls = new Map();
    (p.fotos || []).forEach((f) => photoUrls.set(f.id, URL.createObjectURL(f.blob)));

    if (objekte.length === 0) {
      appEl.innerHTML = `
        <h1>Neue Übergabe</h1>
        <div class="empty-state">Bitte zuerst ein Mietobjekt anlegen.</div>
        <div class="btn-row"><button class="btn primary" data-go="#objekt-form/neu">+ Mietobjekt anlegen</button></div>
      `;
      bindGoButtons();
      return;
    }

    appEl.innerHTML = `
      <h1>${isNew ? "Neue Übergabe erfassen" : "Protokoll bearbeiten"}</h1>

      <div class="card">
        <div class="row">
          <div class="field"><label>Art des Protokolls</label>
            <select id="f-typ">
              <option value="Einzug" ${p.typ === "Einzug" ? "selected" : ""}>Einzug (Übergabe an Mieter)</option>
              <option value="Auszug" ${p.typ === "Auszug" ? "selected" : ""}>Auszug (Rücknahme vom Mieter)</option>
            </select></div>
          <div class="field"><label>Mietobjekt</label>
            <select id="f-objekt">
              ${objekte.map((o) => `<option value="${o.id}" ${o.id === p.objektId ? "selected" : ""}>${esc(o.strasse)}${o.zusatz ? " – " + esc(o.zusatz) : ""}</option>`).join("")}
            </select></div>
        </div>
        <div class="row">
          <div class="field"><label>Datum</label><input type="date" id="f-datum" value="${esc(p.datum)}"></div>
          <div class="field"><label>Ort</label><input type="text" id="f-ort" value="${esc(p.ort)}" placeholder="Wiesbaden"></div>
        </div>
        <div class="row">
          <div class="field"><label>Mieter</label><input type="text" id="f-mieter" value="${esc(p.mieterName)}"></div>
          <div class="field"><label id="f-anschrift-label">Neue Anschrift</label><input type="text" id="f-anschrift" value="${esc(p.weitereAnschrift)}"></div>
        </div>
      </div>

      <div class="card">
        <h2>Zustand bei Übergabe</h2>
        <div class="radio-group" id="f-zustand">
          ${ZUSTAND_OPTIONEN.map((opt) => `
            <label><input type="radio" name="zustand" value="${esc(opt)}" ${p.zustand === opt ? "checked" : ""}> Die Räume werden in ${esc(opt)} übergeben.</label>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <h2>Schlüssel</h2>
        <div id="schluessel-rows"></div>
        <button class="btn ghost" id="add-schluessel" type="button">+ Schlüssel-Position hinzufügen</button>
      </div>

      <div class="card">
        <h2>Zählerstände</h2>
        <p class="hint">Zähler-Nummern stammen aus dem Mietobjekt. Bitte aktuellen Stand eintragen.</p>
        <div id="zaehler-rows"></div>
        <button class="btn ghost" id="add-zaehler" type="button">+ Zähler hinzufügen</button>
      </div>

      <div class="card">
        <h2>Ausstattung</h2>
        <div class="field"><label>z.B. Einbauküche, Geräte</label>
          <textarea id="f-ausstattung">${esc(p.ausstattung)}</textarea></div>
        <h2>Wände / Decken / Boden</h2>
        <div class="field"><textarea id="f-wdb">${esc(p.wandDeckenBoden)}</textarea></div>
        <h2>Sonstiges / Mängel</h2>
        <div class="field"><textarea id="f-sonstiges">${esc(p.sonstiges)}</textarea></div>
      </div>

      <div class="card">
        <h2>Fotos</h2>
        <div class="photo-grid" id="photo-grid"></div>
        <input type="file" id="photo-input" accept="image/*" capture="environment" multiple style="display:none;">
      </div>

      <div class="card">
        <h2>Unterschriften</h2>
        <div class="row">
          <div class="field" style="flex:1 1 260px;">
            <label>Vermieter/Hausverwaltung</label>
            <div class="sig-wrap"><canvas id="sig-vermieter"></canvas></div>
            <div class="sig-actions"><span>Mit Finger/Maus unterschreiben</span><button type="button" id="clear-sig-vermieter">Löschen</button></div>
          </div>
          <div class="field" style="flex:1 1 260px;">
            <label>Mieter</label>
            <div class="sig-wrap"><canvas id="sig-mieter"></canvas></div>
            <div class="sig-actions"><span>Mit Finger/Maus unterschreiben</span><button type="button" id="clear-sig-mieter">Löschen</button></div>
          </div>
        </div>
      </div>

      <div class="btn-row">
        <button class="btn primary" id="save-protokoll">Speichern</button>
        <button class="btn" id="save-and-pdf">Speichern &amp; als PDF exportieren</button>
        ${!isNew ? '<button class="btn danger" id="delete-protokoll">Löschen</button>' : ""}
        <button class="btn ghost" data-go="#protokolle">Abbrechen</button>
      </div>
    `;
    bindGoButtons();

    // Anschrift-Label je nach Typ
    function updateAnschriftLabel() {
      const typ = document.getElementById("f-typ").value;
      document.getElementById("f-anschrift-label").textContent = typ === "Auszug" ? "Neue Anschrift" : "Bisherige Anschrift";
    }
    document.getElementById("f-typ").addEventListener("change", updateAnschriftLabel);
    updateAnschriftLabel();

    // Bei Objektwechsel: Zähler-Vorlage neu vorschlagen (nur wenn noch keine Stände erfasst wurden)
    document.getElementById("f-objekt").addEventListener("change", async (e) => {
      const objekt = objekte.find((o) => o.id === e.target.value);
      const leer = p.zaehler.every((z) => !z.stand);
      if (objekt && leer) {
        p.zaehler = (objekt.zaehlerVorlage || []).map((z) => ({ ...z, stand: "" }));
        renderZaehlerRows();
      }
    });

    // ---- Schlüssel-Zeilen ----
    const schluesselRowsEl = document.getElementById("schluessel-rows");
    function renderSchluesselRows() {
      schluesselRowsEl.innerHTML = p.schluessel.map((s, i) => `
        <div class="schluessel-row">
          <input type="text" data-s="bezeichnung" data-i="${i}" placeholder="Bezeichnung (z.B. Kellerschlüssel)" value="${esc(s.bezeichnung)}">
          <input type="text" data-s="anzahl" data-i="${i}" placeholder="Anzahl" value="${esc(s.anzahl)}">
          <span></span>
          <button class="remove-row" data-remove-s="${i}" type="button">✕</button>
        </div>
      `).join("");
      schluesselRowsEl.querySelectorAll("[data-s]").forEach((inp) => {
        inp.addEventListener("input", () => {
          p.schluessel[+inp.getAttribute("data-i")][inp.getAttribute("data-s")] = inp.value;
        });
      });
      schluesselRowsEl.querySelectorAll("[data-remove-s]").forEach((btn) => {
        btn.addEventListener("click", () => {
          p.schluessel.splice(+btn.getAttribute("data-remove-s"), 1);
          renderSchluesselRows();
        });
      });
    }
    renderSchluesselRows();
    document.getElementById("add-schluessel").addEventListener("click", () => {
      p.schluessel.push({ bezeichnung: "", anzahl: "" });
      renderSchluesselRows();
    });

    // ---- Zähler-Zeilen ----
    const zaehlerRowsEl = document.getElementById("zaehler-rows");
    function renderZaehlerRows() {
      zaehlerRowsEl.innerHTML = p.zaehler.map((z, i) => `
        <div class="zaehler-row">
          <input type="text" data-z="typ" data-i="${i}" placeholder="Typ" value="${esc(z.typ)}">
          <input type="text" data-z="nr" data-i="${i}" placeholder="Zähler-Nr." value="${esc(z.nr)}">
          <input type="text" data-z="raum" data-i="${i}" placeholder="Raum" value="${esc(z.raum)}">
          <button class="remove-row" data-remove-z="${i}" type="button">✕</button>
        </div>
        <div class="field" style="margin-top:-4px;">
          <input type="text" data-z="stand" data-i="${i}" placeholder="Zählerstand" value="${esc(z.stand)}">
        </div>
      `).join("");
      zaehlerRowsEl.querySelectorAll("[data-z]").forEach((inp) => {
        inp.addEventListener("input", () => {
          p.zaehler[+inp.getAttribute("data-i")][inp.getAttribute("data-z")] = inp.value;
        });
      });
      zaehlerRowsEl.querySelectorAll("[data-remove-z]").forEach((btn) => {
        btn.addEventListener("click", () => {
          p.zaehler.splice(+btn.getAttribute("data-remove-z"), 1);
          renderZaehlerRows();
        });
      });
    }
    renderZaehlerRows();
    document.getElementById("add-zaehler").addEventListener("click", () => {
      p.zaehler.push({ typ: "", nr: "", raum: "", stand: "" });
      renderZaehlerRows();
    });

    // ---- Fotos ----
    const photoGrid = document.getElementById("photo-grid");
    function renderPhotoGrid() {
      photoGrid.innerHTML = p.fotos.map((f) => `
        <div class="photo-item">
          <img src="${photoUrls.get(f.id)}" alt="Foto">
          <input type="text" data-photo-kommentar="${f.id}" placeholder="Kommentar" value="${esc(f.kommentar || "")}">
          <button class="remove-photo" data-remove-photo="${f.id}" type="button">✕</button>
        </div>
      `).join("") + `<div class="add-photo-btn" id="add-photo-btn">+ Foto</div>`;
      photoGrid.querySelectorAll("[data-photo-kommentar]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const foto = p.fotos.find((f) => f.id === inp.getAttribute("data-photo-kommentar"));
          if (foto) foto.kommentar = inp.value;
        });
      });
      photoGrid.querySelectorAll("[data-remove-photo]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-remove-photo");
          p.fotos = p.fotos.filter((f) => f.id !== id);
          renderPhotoGrid();
        });
      });
      document.getElementById("add-photo-btn").addEventListener("click", () => {
        document.getElementById("photo-input").click();
      });
    }
    renderPhotoGrid();

    document.getElementById("photo-input").addEventListener("change", (e) => {
      Array.from(e.target.files || []).forEach((file) => {
        const id = DB.uid();
        p.fotos.push({ id, blob: file, kommentar: "" });
        photoUrls.set(id, URL.createObjectURL(file));
      });
      e.target.value = "";
      renderPhotoGrid();
    });

    // ---- Unterschriften ----
    const sigVermieter = setupSignaturePad(document.getElementById("sig-vermieter"));
    const sigMieter = setupSignaturePad(document.getElementById("sig-mieter"));
    if (p.unterschriftVermieter) {
      const img = new Image();
      img.onload = () => document.getElementById("sig-vermieter").getContext("2d").drawImage(img, 0, 0);
      img.src = p.unterschriftVermieter;
    }
    if (p.unterschriftMieter) {
      const img = new Image();
      img.onload = () => document.getElementById("sig-mieter").getContext("2d").drawImage(img, 0, 0);
      img.src = p.unterschriftMieter;
    }
    document.getElementById("clear-sig-vermieter").addEventListener("click", () => sigVermieter.clear());
    document.getElementById("clear-sig-mieter").addEventListener("click", () => sigMieter.clear());

    // ---- Sammeln & Speichern ----
    function collect() {
      p.typ = document.getElementById("f-typ").value;
      p.objektId = document.getElementById("f-objekt").value;
      p.datum = document.getElementById("f-datum").value;
      p.ort = document.getElementById("f-ort").value.trim();
      p.mieterName = document.getElementById("f-mieter").value.trim();
      p.weitereAnschrift = document.getElementById("f-anschrift").value.trim();
      const zustandEl = document.querySelector('input[name="zustand"]:checked');
      p.zustand = zustandEl ? zustandEl.value : "";
      p.ausstattung = document.getElementById("f-ausstattung").value;
      p.wandDeckenBoden = document.getElementById("f-wdb").value;
      p.sonstiges = document.getElementById("f-sonstiges").value;
      if (!sigVermieter.isEmpty()) p.unterschriftVermieter = sigVermieter.toDataURL();
      if (!sigMieter.isEmpty()) p.unterschriftMieter = sigMieter.toDataURL();
      return p;
    }

    async function doSave() {
      collect();
      if (!p.objektId) { toast("Bitte ein Mietobjekt wählen."); return null; }
      const saved = await DB.saveProtokoll(p);
      p.id = saved.id;
      toast("Protokoll gespeichert.");
      return saved;
    }

    document.getElementById("save-protokoll").addEventListener("click", async () => {
      const saved = await doSave();
      if (saved) location.hash = "#protokoll/" + saved.id;
    });

    document.getElementById("save-and-pdf").addEventListener("click", async () => {
      const saved = await doSave();
      if (!saved) return;
      const objekt = objekte.find((o) => o.id === saved.objektId);
      const settings = await DB.getSettings();
      await window.ProtokollPDF.export(saved, objekt, settings);
    });

    if (!isNew) {
      document.getElementById("delete-protokoll").addEventListener("click", async () => {
        if (!confirm("Dieses Protokoll wirklich löschen?")) return;
        await DB.deleteProtokoll(p.id);
        toast("Protokoll gelöscht.");
        location.hash = "#protokolle";
      });
    }
  }

  // ---------------- Init ----------------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  render();
})();
