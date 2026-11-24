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
function populateSelects() {
  el("fDomain").innerHTML = PSIONO_DOMAINS.map((d) => `<option value="${d.key}">${d.name}</option>`).join("");
  el("fPsionoTier").innerHTML = [1, 2, 3, 4, 5].map((t) => `<option value="${t}">${t} (${pcpBudgetForTier(t)} PCP)</option>`).join("");
  el("fAreaShape").innerHTML = `<option value="">None</option>` + PSIONO_AREA_SHAPES.map((s) => `<option value="${s.key}">${s.label}</option>`).join("");
  el("fOperations").innerHTML = PSIONO_OPERATIONS.map((o) =>
    `<label class="checkbox-label"><input type="checkbox" class="fOperation" value="${o.key}" title="${esc(o.desc)}"> ${o.name}</label>`
  ).join("");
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
  el("fOperations").addEventListener("change", (e) => withItem((it) => {
    it.operations = Array.from(el("fOperations").querySelectorAll(".fOperation:checked")).map((cb) => cb.value);
  }));

  el("fPotencyLevel").addEventListener("input", (e) => withItem((it) => { it.potencyLevel = Number(e.target.value) || 0; }));
  el("fPotencyProtectionType").addEventListener("change", (e) => withItem((it) => { it.potencyProtectionType = e.target.value; }));
  el("fPotencyNote").addEventListener("input", (e) => withItem((it) => { it.potencyNote = e.target.value; }));
  el("fBaseRangeLevel").addEventListener("input", (e) => withItem((it) => { it.baseRangeLevel = Number(e.target.value) || 0; }));
  el("fDurationLevel").addEventListener("input", (e) => withItem((it) => { it.durationLevel = Number(e.target.value) || 0; }));
  el("fTargetsLevel").addEventListener("input", (e) => withItem((it) => { it.targetsLevel = Number(e.target.value) || 0; }));
  el("fAreaShape").addEventListener("change", (e) => withItem((it) => {
    it.areaShape = e.target.value;
    if (!it.areaShape) { it.areaLevel = 0; el("fAreaLevel").value = "0"; }
  }));
  el("fAreaLevel").addEventListener("input", (e) => withItem((it) => { it.areaLevel = Number(e.target.value) || 0; }));
  el("fHealthDamageLevel").addEventListener("input", (e) => withItem((it) => { it.healthDamageLevel = Number(e.target.value) || 0; }));
  el("fResolveDamageLevel").addEventListener("input", (e) => withItem((it) => { it.resolveDamageLevel = Number(e.target.value) || 0; }));

  el("fMaintenanceLevel").addEventListener("input", (e) => withItem((it) => { it.maintenanceLevel = Number(e.target.value) || 0; }));
  el("fCastingTimeNote").addEventListener("input", (e) => withItem((it) => { it.castingTimeNote = e.target.value; }));

  el("fDescription").addEventListener("input", (e) => withItem((it) => { it.description = e.target.value; }));

  el("btnAddToRepository").addEventListener("click", addToRepository);
}

function fillFormFromItem(item) {
  el("fName").value = item.name;
  el("fDomain").value = item.domain;
  el("fPsionoTier").value = item.psionoTier;
  el("fOperations").querySelectorAll(".fOperation").forEach((cb) => { cb.checked = item.operations.includes(cb.value); });

  el("fPotencyLevel").value = item.potencyLevel;
  el("fPotencyProtectionType").value = item.potencyProtectionType;
  el("fPotencyNote").value = item.potencyNote;
  el("fBaseRangeLevel").value = item.baseRangeLevel;
  el("fDurationLevel").value = item.durationLevel;
  el("fTargetsLevel").value = item.targetsLevel;
  el("fAreaShape").value = item.areaShape;
  el("fAreaLevel").value = item.areaLevel;
  el("fAreaLevel").disabled = !item.areaShape;
  el("fHealthDamageLevel").value = item.healthDamageLevel;
  el("fResolveDamageLevel").value = item.resolveDamageLevel;

  el("fMaintenanceLevel").value = item.maintenanceLevel;
  el("fCastingTimeNote").value = item.castingTimeNote;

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
  if (item.operations.length > 0) lines.push(`Operations: ${item.displayOperations}`);
  if (item.potencyLevel > 0) lines.push(`Potency: ${item.displayPotency}`);
  if (item.baseRangeLevel > 0) lines.push(`Base Range: Level ${item.baseRangeLevel} (${item.displayBaseRange})`);
  if (item.durationLevel > 0) lines.push(`Duration: Level ${item.durationLevel} (${item.displayDuration})`);
  if (item.targetsLevel > 0) lines.push(`Targets: Level ${item.targetsLevel} (${item.displayTargets})`);
  if (item.areaShape && item.areaLevel > 0) lines.push(`Area: Level ${item.areaLevel} (${item.displayArea})`);
  if (item.healthDamageLevel > 0) lines.push(`Health Damage: Level ${item.healthDamageLevel}`);
  if (item.resolveDamageLevel > 0) lines.push(`Resolve Damage: Level ${item.resolveDamageLevel}`);
  if (item.maintenanceLevel > 0) lines.push(`Maintenance: ${item.maintenanceLevel} Action(s)/turn (refunds ${stats.refund} PCP)`);
  lines.push(`Casting Time: ${item.displayCastingTime}`);
  if (stats.overBudget) lines.push(`OVER BUDGET by ${stats.netCost - stats.pcpBudget} PCP`);

  let html = lines.map((l) => `<div class="stats-line">${esc(l)}</div>`).join("");
  if (item.description.trim()) {
    html += `<div class="stats-description">${esc(item.description)}</div>`;
  }
  return html;
}

function updateComputedUI(item) {
  el("fAreaLevel").disabled = !item.areaShape;

  el("domainDesc").textContent = item.domainDef ? item.domainDef.desc : "";

  const stats = item.stats;
  el("sPcpBudget").textContent = stats.pcpBudget;
  el("sPcpSpent").textContent = stats.netCost;
  el("sResolveCost").textContent = stats.resolveCost;

  el("statisticsComputed").textContent =
    `Potency ${stats.potencyCost} + Base Range ${stats.baseRangeCost} + Duration ${stats.durationCost} + ` +
    `Targets ${stats.targetsCost} + Area ${stats.areaCost} + Health Damage ${stats.healthDamageCost} + ` +
    `Resolve Damage ${stats.resolveDamageCost} = ${stats.totalCost} PCP total` +
    (stats.refund > 0 ? ` - ${stats.refund} PCP Maintenance refund = ${stats.netCost} PCP net` : "");

  el("maintenanceComputed").textContent = item.maintenanceLevel > 0
    ? (stats.refund > 0
      ? `${item.maintenanceLevel} Combat Action(s)/turn to sustain - refunds ${stats.refund} PCP.`
      : `${item.maintenanceLevel} Combat Action(s)/turn chosen, but no refund yet - Duration must extend beyond the first turn (Level 2+).`)
    : "No Maintenance purchased - the effect lasts its full Duration without further effort.";

  el("castingTimeComputed").textContent = `Computed: ${defaultCastingTime(item.areaShape, item.areaLevel)}`;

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
