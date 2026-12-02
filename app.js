// UI controller for the Warp Space Psionoj Builder (WSPB) - wires PsionoData
// (model.js) and the PSIONO_* tables (data.js) to the DOM. One document =
// one custom Psiono; the shell (toolbar/list/save-open/autosave) mirrors
// WSHB's hero-management pattern.
"use strict";

const APP_VERSION = LATEST_APP_VERSION;
// v2: bumped from .v1 - the Domain/Operations/Construction Statistics
// rewrite is a breaking schema change, so old-format autosaved Psionoj are
// deliberately left behind rather than loaded into fields they don't match.
const STORAGE_KEY = "wspb.psionoj.v2";

const state = {
  items: [],
  selectedId: null,
};

let persistTimer = null;

const supportsFileSystemAccess = typeof window.showSaveFilePicker === "function";
const fileHandles = new Map(); // psiono.id -> FileSystemFileHandle

// Remembered handle to the shared Psionoj repository folder (a sibling of
// Heroes/ and Vehicles/) - session-only, not persisted, since a directory
// handle can't be round-tripped through localStorage. Re-prompted once per
// session on the first "Add to Hero Repository" click.
let repositoryDirHandle = null;

function el(id) { return document.getElementById(id); }

function init() {
  el("appVersion").textContent = `v${APP_VERSION}`;
  el("helpVersion").textContent = `v${APP_VERSION}`;

  state.items = loadPersisted();

  populateSelects();
  bindToolbar();
  bindForm();
  bindTabs();

  renderList();
  if (state.items.length > 0) {
    selectPsiono(state.items[0].id);
  } else {
    showEmptyState();
  }
}

// ---------------------------------------------------------------------------
// Toolbar / file management
// ---------------------------------------------------------------------------
function bindToolbar() {
  el("btnNew").addEventListener("click", createNewPsiono);

  el("btnOpen").addEventListener("click", () => el("fileOpenInput").click());
  el("fileOpenInput").addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) await importFile(file);
    e.target.value = "";
    renderList();
    schedulePersist();
  });

  el("btnOpenFolder").addEventListener("click", () => el("folderOpenInput").click());
  el("folderOpenInput").addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []).filter((f) => /\.json$/i.test(f.name));
    e.target.value = "";
    if (files.length === 0) {
      alert("No .json Psiono files were found in that folder.");
      return;
    }

    const before = state.items.length;
    const failedNames = [];
    for (const file of files) {
      const result = await importFile(file, { select: false, quiet: true });
      if (!result) failedNames.push(file.webkitRelativePath || file.name);
    }
    const imported = state.items.length - before;

    renderList();
    if (state.items.length > 0) selectPsiono(state.items[state.items.length - 1].id);
    schedulePersist();

    let summary = `Imported ${imported} Psiono${imported === 1 ? "" : "j"} from ${files.length} file${files.length === 1 ? "" : "s"}.`;
    if (failedNames.length > 0) {
      summary += `\n\n${failedNames.length} file${failedNames.length === 1 ? "" : "s"} failed (see browser console for details):\n` +
        failedNames.slice(0, 10).join("\n") + (failedNames.length > 10 ? `\n...and ${failedNames.length - 10} more` : "");
    }
    alert(summary);
  });

  el("btnClone").addEventListener("click", () => {
    const item = getSelected();
    if (!item) { alert("No Psiono is currently selected to clone."); return; }
    const clone = item.clone();
    state.items.push(clone);
    renderList();
    selectPsiono(clone.id);
    schedulePersist();
  });

  el("btnSaveAs").addEventListener("click", async () => {
    const item = getSelected();
    if (!item) { alert("No Psiono is currently selected."); return; }
    const saved = await saveToFile(item);
    if (!saved) return;
    item.dirty = false;
    renderList();
  });

  el("btnSaveAll").addEventListener("click", () => {
    state.items.forEach((it, i) => {
      setTimeout(() => { downloadItem(it); it.dirty = false; renderList(); }, i * 300);
    });
  });

  el("btnClose").addEventListener("click", () => {
    const item = getSelected();
    if (!item) { alert("No Psiono is currently selected."); return; }
    if (item.dirty) {
      const proceed = confirm(`"${item.psionoTitle}" has unsaved changes.\n\nClose anyway? (It will remain in your browser's autosave until you close it - this just removes it from the open list.)`);
      if (!proceed) return;
    }
    const idx = state.items.findIndex((it) => it.id === item.id);
    state.items.splice(idx, 1);
    fileHandles.delete(item.id);
    renderList();
    if (state.items.length > 0) {
      selectPsiono(state.items[Math.max(0, idx - 1)].id);
    } else {
      state.selectedId = null;
      showEmptyState();
    }
    schedulePersist();
  });
}

function createNewPsiono() {
  const item = PsionoData.createNew();
  state.items.push(item);
  renderList();
  selectPsiono(item.id);
  schedulePersist();
}

async function saveToFile(item) {
  const content = JSON.stringify(item.toJSON(), null, 2);
  const mime = "application/json";
  const suggestedName = sanitizeFilename(item.psionoTitle) + ".json";

  if (supportsFileSystemAccess) {
    try {
      let handle = fileHandles.get(item.id);

      if (handle) {
        const havePermission =
          (await handle.queryPermission({ mode: "readwrite" })) === "granted" ||
          (await handle.requestPermission({ mode: "readwrite" })) === "granted";
        if (!havePermission) handle = null;
      }

      if (!handle) {
        handle = await window.showSaveFilePicker({
          suggestedName,
          types: [{ description: "WSPB Psiono file", accept: { [mime]: [".json"] } }],
        });
        fileHandles.set(item.id, handle);
      }

      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return true;
    } catch (err) {
      if (err.name === "AbortError") return false;
      console.error("File System Access save failed, falling back to plain download", err);
    }
  }

  downloadBlob(content, mime, suggestedName);
  return true;
}

function downloadBlob(content, mime, filename) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function downloadItem(item) {
  downloadBlob(JSON.stringify(item.toJSON(), null, 2), "application/json", sanitizeFilename(item.psionoTitle) + ".json");
}

function sanitizeFilename(name) {
  return name.replace(/[\\/:*?"<>|]/g, "_");
}

async function importFile(file, { select = true, quiet = false } = {}) {
  const name = file.name || "";
  if (!/\.json$/i.test(name)) return null;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    let last = null;
    for (const raw of items) {
      const item = PsionoData.fromJSON(raw);
      item.dirty = false;
      state.items.push(item);
      last = item;
    }
    if (last && select) selectPsiono(last.id);
    return last;
  } catch (err) {
    console.error(`Error opening ${name}:`, err);
    if (!quiet) alert(`Error opening ${name}:\n${err.message}`);
    return null;
  }
}

// ---------------------------------------------------------------------------
// List / selection
// ---------------------------------------------------------------------------
function getSelected() {
  return state.items.find((it) => it.id === state.selectedId) || null;
}

function renderList() {
  const list = el("psionoList");
  list.innerHTML = "";
  for (const item of state.items) {
    const li = document.createElement("li");
    li.textContent = item.psionoTitle;
    if (item.dirty) {
      const dot = document.createElement("span");
      dot.className = "dirty-dot";
      dot.textContent = "●";
      li.appendChild(dot);
    }
    if (item.id === state.selectedId) li.classList.add("selected");
    li.addEventListener("click", () => selectPsiono(item.id));
    list.appendChild(li);
  }
}

function selectPsiono(id) {
  state.selectedId = id;
  const item = getSelected();
  if (!item) { showEmptyState(); return; }
  showEditor();
  fillFormFromItem(item);
  updateComputedUI(item);
  renderList();
}

function showEmptyState() {
  el("emptyState").hidden = false;
  el("editorBody").hidden = true;
  el("summaryPanel").hidden = true;
}
function showEditor() {
  el("emptyState").hidden = true;
  el("editorBody").hidden = false;
  el("summaryPanel").hidden = false;
  el("editorSection").scrollTop = 0;
}

// ---------------------------------------------------------------------------
// Tabs (Builder / Help) - same pattern as WSHB's bindTabs()
// ---------------------------------------------------------------------------
function bindTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      el("builderView").hidden = btn.dataset.tab !== "builder";
      el("helpView").hidden = btn.dataset.tab !== "help";
    });
  });
}

// ---------------------------------------------------------------------------
// Builder form
// ---------------------------------------------------------------------------
function levelOptions(n, labelFn) {
  let html = "";
  for (let i = 0; i <= n; i++) html += `<option value="${i}">${esc(labelFn(i))}</option>`;
  return html;
}

function abilityEntryRowHTML(entry, index) {
  const flatLevel = entryFixedLevel(entry);
  const typeOptions = ABILITY_TYPE_OPTIONS.map((o) =>
    `<option value="${o.value}">${esc(abilityTypeOptionText(o.value))}</option>`
  ).join("");
  const levelOptionsHtml = levelOptions(10, (n) => abilityShortLabel(n, entry.type, entry.restoreKind));
  // Restore is the one Ability Type with a second choice (Restore
  // Magnitude - entry.restoreKind) that itself determines the Level
  // lock/detail need, so it gets its own dropdown, shown only for it.
  const restoreKindField = entry.type === "restore"
    ? `<select class="abilityEntryRestoreKind">${RESTORE_KIND_OPTIONS.map((o) => `<option value="${o.value}">${esc(o.label)}</option>`).join("")}</select>`
    : "";
  const detailField = entryNeedsDetail(entry)
    ? `<input type="text" class="abilityEntryDetail" placeholder="${esc(entryDetailPlaceholder(entry))}">`
    : "";
  return (
    `<div class="ability-entry-row" data-index="${index}">` +
      `<div class="ability-entry-main">` +
        `<select class="abilityEntryType">${typeOptions}</select>` +
        restoreKindField +
        `<select class="abilityEntryLevel" ${flatLevel ? "disabled" : ""}>${levelOptionsHtml}</select>` +
        `<button type="button" class="btn-remove-entry" title="Remove this Ability">&times;</button>` +
      `</div>` +
      detailField +
    `</div>`
  );
}

function renderAbilityEntries(item) {
  const entries = Array.isArray(item.abilityEntries) ? item.abilityEntries : [];
  const container = el("abilityEntriesList");
  container.innerHTML = entries.map((entry, i) => abilityEntryRowHTML(entry, i)).join("");
  entries.forEach((entry, i) => {
    const row = container.children[i];
    row.querySelector(".abilityEntryType").value = entry.type;
    row.querySelector(".abilityEntryLevel").value = entry.level;
    const restoreKindSelect = row.querySelector(".abilityEntryRestoreKind");
    if (restoreKindSelect) restoreKindSelect.value = entry.restoreKind || "health";
    const detailInput = row.querySelector(".abilityEntryDetail");
    if (detailInput) detailInput.value = entry.detail || "";
  });
}

function populateBaseRangeOptionsHTML() {
  let html = "";
  for (let i = 0; i <= 10; i++) {
    html += `<option value="${i}">Level ${i}: ${esc(baseRangeShortLabel(i))}</option>`;
    if (i === 1) html += `<option value="touch">Level 1: Touch</option>`;
  }
  return html;
}

function populateAreaLevelOptions(shapeKey) {
  if (!shapeKey) {
    el("fAreaLevel").innerHTML = levelOptions(10, (n) => `Level ${n}`);
    return;
  }
  el("fAreaLevel").innerHTML = levelOptions(10, (n) => `Level ${n}: ${areaSizeFor(shapeKey, n)} yd ${getAreaShapeDef(shapeKey).unit}`);
}

function populateSelects() {
  el("fDomain").innerHTML = PSIONO_DOMAINS.map((d) => `<option value="${d.key}">${d.name} — ${esc(d.desc)}</option>`).join("");
  el("fPsionoTier").innerHTML = [1, 2, 3, 4, 5].map((t) => `<option value="${t}">${t} (${pcpBudgetForTier(t)} PCP)</option>`).join("");
  el("fAreaShape").innerHTML = `<option value="">None</option>` + PSIONO_AREA_SHAPES.map((s) => `<option value="${s.key}">${s.label}</option>`).join("");

  el("fBaseRangeLevel").innerHTML = populateBaseRangeOptionsHTML();
  el("fDurationLevel").innerHTML =
    `<option value="concentration">Concentration - 0 PCP, maintained by the Psionisto (see Help)</option>` +
    levelOptions(10, (n) => `Level ${n}: ${PSIONO_DURATION_LABELS[n]}`);
  el("fTargetsLevel").innerHTML = levelOptions(10, (n) => `Level ${n}: ${targetsShortLabel(n)}`);
  el("fCastingTimeLevel").innerHTML = CASTING_TIME_OPTIONS.map((o) =>
    `<option value="${o.value}">${esc(o.label)}${o.refund > 0 ? ` (refunds ${o.refund} PCP)` : ""}</option>`
  ).join("");
  populateAreaLevelOptions("");
}

function withItem(fn) {
  const item = getSelected();
  if (!item) return;
  fn(item);
  onItemChanged(item);
}

function onItemChanged(item) {
  item.dirty = true;
  updateComputedUI(item);
  renderList();
  schedulePersist();
}

function bindForm() {
  el("fName").addEventListener("input", (e) => withItem((it) => { it.name = e.target.value; }));

  el("fDomain").addEventListener("change", (e) => withItem((it) => { it.domain = e.target.value; }));
  el("fPsionoTier").addEventListener("change", (e) => withItem((it) => { it.psionoTier = Number(e.target.value); }));

  el("btnAddAbility").addEventListener("click", () => withItem((it) => {
    it.abilityEntries.push({ type: "dr", level: 1 });
    renderAbilityEntries(it);
  }));
  el("abilityEntriesList").addEventListener("change", (e) => {
    const row = e.target.closest(".ability-entry-row");
    if (!row) return;
    const index = Number(row.dataset.index);
    withItem((it) => {
      const entry = it.abilityEntries[index];
      if (!entry) return;
      if (e.target.classList.contains("abilityEntryType")) {
        entry.type = e.target.value;
        if (entry.type === "restore") {
          // Default to Health on first switching to Restore - the UI
          // then shows the Restore Magnitude dropdown for the user to
          // change if they meant Resolve/Affliction/Sense/Limb/Life.
          if (!entry.restoreKind) entry.restoreKind = "health";
        } else {
          delete entry.restoreKind;
        }
        // Advantage/Disadvantage/One Shot Advantage/One Shot
        // Disadvantage are flat benefits the doc only defines at one
        // specific Level each - no per-level scaling like DR/SR - so lock
        // this entry's Level to that one value. Restore's lock (if any)
        // depends on its restoreKind instead - entryFixedLevel() handles
        // both.
        const flatLevel = entryFixedLevel(entry);
        if (flatLevel) entry.level = flatLevel;
        if (!entryNeedsDetail(entry)) delete entry.detail;
        renderAbilityEntries(it);
      } else if (e.target.classList.contains("abilityEntryRestoreKind")) {
        entry.restoreKind = e.target.value;
        const flatLevel = entryFixedLevel(entry);
        if (flatLevel) entry.level = flatLevel;
        if (!entryNeedsDetail(entry)) delete entry.detail;
        renderAbilityEntries(it);
      } else if (e.target.classList.contains("abilityEntryLevel")) {
        entry.level = Number(e.target.value) || 0;
      }
    });
  });
  el("abilityEntriesList").addEventListener("input", (e) => {
    if (!e.target.classList.contains("abilityEntryDetail")) return;
    const row = e.target.closest(".ability-entry-row");
    if (!row) return;
    const index = Number(row.dataset.index);
    withItem((it) => {
      const entry = it.abilityEntries[index];
      if (entry) entry.detail = e.target.value;
    });
  });
  el("abilityEntriesList").addEventListener("click", (e) => {
    if (!e.target.classList.contains("btn-remove-entry")) return;
    const row = e.target.closest(".ability-entry-row");
    if (!row) return;
    const index = Number(row.dataset.index);
    withItem((it) => {
      it.abilityEntries.splice(index, 1);
      renderAbilityEntries(it);
    });
  });
  el("fAbilityNote").addEventListener("input", (e) => withItem((it) => { it.abilityNote = e.target.value; }));
  el("fBaseRangeLevel").addEventListener("change", (e) => withItem((it) => {
    const v = e.target.value;
    it.baseRangeTouch = v === "touch";
    it.baseRangeLevel = it.baseRangeTouch ? 1 : (Number(v) || 0);
  }));
  el("fDurationLevel").addEventListener("change", (e) => withItem((it) => {
    const v = e.target.value;
    it.durationConcentration = v === "concentration";
    if (!it.durationConcentration) it.durationLevel = Number(v) || 0;
  }));
  el("fTargetsLevel").addEventListener("change", (e) => withItem((it) => { it.targetsLevel = Number(e.target.value) || 0; }));
  el("fAreaShape").addEventListener("change", (e) => withItem((it) => {
    it.areaShape = e.target.value;
    if (!it.areaShape) it.areaLevel = 0;
    populateAreaLevelOptions(it.areaShape);
    el("fAreaLevel").value = it.areaLevel;
    it.castingTimeLevel = Math.max(it.castingTimeLevel, minCastingTimeLevel(it.areaShape, it.areaLevel));
  }));
  el("fAreaLevel").addEventListener("change", (e) => withItem((it) => {
    it.areaLevel = Number(e.target.value) || 0;
    it.castingTimeLevel = Math.max(it.castingTimeLevel, minCastingTimeLevel(it.areaShape, it.areaLevel));
  }));

  el("fLineOfSightOnly").addEventListener("change", (e) => withItem((it) => { it.lineOfSightOnly = e.target.checked; }));
  el("fOpposed").addEventListener("change", (e) => withItem((it) => { it.opposed = e.target.checked; }));
  el("fEyeLock").addEventListener("change", (e) => withItem((it) => { it.eyeLock = e.target.checked; }));
  el("fBacklash").addEventListener("change", (e) => withItem((it) => { it.backlash = e.target.checked; }));
  el("fCastingTimeLevel").addEventListener("change", (e) => withItem((it) => {
    it.castingTimeLevel = Math.max(Number(e.target.value) || 0, minCastingTimeLevel(it.areaShape, it.areaLevel));
  }));

  el("fDescription").addEventListener("input", (e) => withItem((it) => { it.description = e.target.value; }));

  el("btnAddToRepository").addEventListener("click", addToRepository);
}

function fillFormFromItem(item) {
  el("fName").value = item.name;
  el("fDomain").value = item.domain;
  el("fPsionoTier").value = item.psionoTier;

  renderAbilityEntries(item);
  el("fAbilityNote").value = item.abilityNote;
  el("fBaseRangeLevel").value = item.baseRangeTouch ? "touch" : String(item.baseRangeLevel);
  el("fDurationLevel").value = item.durationConcentration ? "concentration" : String(item.durationLevel);
  el("fTargetsLevel").value = item.targetsLevel;
  el("fAreaShape").value = item.areaShape;
  populateAreaLevelOptions(item.areaShape);
  el("fAreaLevel").value = item.areaLevel;
  el("fAreaLevel").disabled = !item.areaShape;

  el("fLineOfSightOnly").checked = item.lineOfSightOnly;
  el("fOpposed").checked = item.opposed;
  el("fEyeLock").checked = item.eyeLock;
  el("fBacklash").checked = item.backlash;
  el("fCastingTimeLevel").value = item.castingTimeLevel;

  el("fDescription").value = item.description;
  el("repositoryStatus").textContent = "";
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function buildStatisticsHTML(item, stats) {
  // Only list Construction Statistics actually spent on (Level > 0) -
  // Domain/Tier always show since every Psiono has them.
  const lines = [
    `Resolve: ${stats.resolveCost}`,
    `Domain: ${item.domainDef ? item.domainDef.name : "(none)"}`,
    `Tier: ${item.psionoTier}`,
  ];
  if (item.abilityEntries.length > 0) lines.push(`Ability: ${item.displayAbility}`);
  if (item.baseRangeLevel > 0) lines.push(`Base Range: Level ${item.baseRangeLevel} (${item.displayBaseRange})`);
  if (item.durationConcentration) lines.push(`Duration: Concentration (0 PCP - see Help for the upkeep/Discipline check mechanic)`);
  else if (item.durationLevel > 0) lines.push(`Duration: Level ${item.durationLevel} (${item.displayDuration})`);
  if (item.targetsLevel > 0) lines.push(`Targets: Level ${item.targetsLevel} (${item.displayTargets})`);
  if (item.areaShape && item.areaLevel > 0) lines.push(`Area: Level ${item.areaLevel} (${item.displayArea})`);
  if (item.lineOfSightOnly) lines.push(`Limitation: Line of Sight Only (refunds ${LINE_OF_SIGHT_ONLY_REFUND} PCP)`);
  if (item.opposed) lines.push(`Limitation: Opposed (refunds ${OPPOSED_REFUND} PCP)`);
  if (item.eyeLock) lines.push(`Limitation: Eye Lock (refunds ${EYE_LOCK_REFUND} PCP)`);
  if (item.backlash) lines.push(`Limitation: Backlash (refunds ${BACKLASH_REFUND} PCP)`);
  lines.push(`Casting Time: ${item.displayCastingTime}` + (stats.castingTimeRefund > 0 ? ` (Limitation - refunds ${stats.castingTimeRefund} PCP)` : ""));
  if (stats.overBudget) lines.push(`OVER BUDGET by ${stats.netCost - stats.pcpBudget} PCP`);

  let html = lines.map((l) => `<div class="stats-line">${esc(l)}</div>`).join("");

  if (item.description.trim()) {
    html += `<div class="stats-description">${esc(item.description)}</div>`;
  }
  return html;
}

function updateComputedUI(item) {
  el("fAreaLevel").disabled = !item.areaShape;

  const ctMin = minCastingTimeLevel(item.areaShape, item.areaLevel);
  el("fCastingTimeLevel").value = Math.max(item.castingTimeLevel, ctMin);
  const ctOption0 = el("fCastingTimeLevel").querySelector('option[value="0"]');
  if (ctOption0) ctOption0.disabled = ctMin > 0;
  // Level 1 (2 Combat Actions) only refunds PCP when it's NOT this
  // Psiono's own required minimum - its option text updates live as Area
  // is purchased/removed (see castingTimeRefundFor in data.js).
  const ctOption1 = el("fCastingTimeLevel").querySelector('option[value="1"]');
  if (ctOption1) {
    const lvl1Refund = castingTimeRefundFor(1, ctMin);
    ctOption1.textContent = CASTING_TIME_OPTIONS[1].label + (lvl1Refund > 0 ? ` (refunds ${lvl1Refund} PCP)` : "");
  }

  el("domainDesc").textContent = item.domainDef ? item.domainDef.desc : "";

  const stats = item.stats;
  el("sPcpBudget").textContent = stats.pcpBudget;
  el("sPcpSpent").textContent = stats.netCost;
  el("sResolveCost").textContent = stats.resolveCost;

  el("statisticsComputed").textContent =
    `Ability ${stats.abilityCost} + Base Range ${stats.baseRangeCost} + Duration ${stats.durationCost} + ` +
    `Targets ${stats.targetsCost} + Area ${stats.areaCost} = ${stats.totalCost} PCP total` +
    (stats.refund > 0 ? ` - ${stats.refund} PCP Limitation refund = ${stats.netCost} PCP net` : "");

  const limitationNotes = [];
  if (item.lineOfSightOnly) limitationNotes.push(`Line of Sight Only: refunds ${LINE_OF_SIGHT_ONLY_REFUND} PCP.`);
  if (item.opposed) limitationNotes.push(`Opposed: refunds ${OPPOSED_REFUND} PCP.`);
  if (item.eyeLock) limitationNotes.push(`Eye Lock: refunds ${EYE_LOCK_REFUND} PCP.`);
  if (item.backlash) limitationNotes.push(`Backlash: refunds ${BACKLASH_REFUND} PCP.`);
  if (stats.castingTimeRefund > 0) {
    limitationNotes.push(`Casting Time (${castingTimeLabel(stats.castingTimeLevelEffective)}): refunds ${stats.castingTimeRefund} PCP.`);
  }
  el("limitationsComputed").textContent = limitationNotes.length > 0
    ? limitationNotes.join(" ")
    : "No Limitation purchased.";

  el("concentrationComputed").hidden = !item.durationConcentration;
  if (item.durationConcentration) el("concentrationComputed").textContent = CONCENTRATION_NOTE;

  el("statsHeading").textContent = item.psionoTitle;
  el("statisticsBlock").innerHTML = buildStatisticsHTML(item, stats);
}

// ---------------------------------------------------------------------------
// Add to Hero Repository - writes the current Psiono's JSON straight into
// the shared Psionoj repository folder (a sibling of Heroes/ and Vehicles/),
// the same way hero files live under Heroes/.
// ---------------------------------------------------------------------------
async function addToRepository() {
  const item = getSelected();
  if (!item) { alert("No Psiono is currently selected."); return; }
  if (!item.name.trim()) { alert("Name this Psiono before adding it to the repository."); return; }

  const statusEl = el("repositoryStatus");

  if (!supportsFileSystemAccess || typeof window.showDirectoryPicker !== "function") {
    downloadItem(item);
    statusEl.textContent = "This browser can't write to a folder directly - downloaded instead. Move the file into the Psionoj repository folder.";
    return;
  }

  try {
    if (!repositoryDirHandle) {
      statusEl.textContent = "Choose the Psionoj repository folder...";
      repositoryDirHandle = await window.showDirectoryPicker({ id: "wspb-repository", mode: "readwrite" });
    }
    const filename = sanitizeFilename(item.psionoTitle) + ".json";
    const fileHandle = await repositoryDirHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(item.toJSON(), null, 2));
    await writable.close();
    statusEl.textContent = `Saved "${filename}" to the repository folder at ${new Date().toLocaleTimeString()}.`;
  } catch (err) {
    if (err.name === "AbortError") { statusEl.textContent = ""; return; }
    console.error("Add to repository failed", err);
    statusEl.textContent = "Failed to save to the repository folder - see console for details.";
  }
}

// ---------------------------------------------------------------------------
// Persistence (localStorage autosave)
// ---------------------------------------------------------------------------
function loadPersisted() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    return data.map((d) => PsionoData.fromJSON(d));
  } catch (err) {
    console.error("Failed to load autosaved Psionoj", err);
    return [];
  }
}

function schedulePersist() {
  el("autosaveStatus").textContent = "Saving...";
  clearTimeout(persistTimer);
  persistTimer = setTimeout(persist, 400);
}

function persist() {
  const data = state.items.map((it) => it.toJSON());
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  const now = new Date();
  el("autosaveStatus").textContent = "Saved locally at " + now.toLocaleTimeString();
}

window.addEventListener("beforeunload", () => {
  if (state.items.some((it) => it.dirty)) persist();
});

document.addEventListener("DOMContentLoaded", init);
