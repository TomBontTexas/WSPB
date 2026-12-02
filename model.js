// Calculation core for the Warp Space Psionoj Builder (WSPB). One document =
// one custom Psiono. Mirrors the structure of WSHB/WSVB's model.js: a
// single data class with plain fields the UI binds to directly, plus
// getters for derived/computed values. Full breaking rewrite to match the
// Domain / Construction Statistics system in "Warp Space Psionikaj v2.docx"
// - see data.js for the tables/formulas.

function generateId() {
  return "p-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

class PsionoData {
  constructor() {
    this.dirty = false;
    this.id = generateId();
    this.fileName = "";

    this.name = "";
    this.description = "";

    // Classification - no PCP cost.
    this.domain = "aegistics";
    this.psionoTier = 1;  // 1-5, sets the PCP budget (Tier x 10)

    // Construction Statistics - each independently Level 0-10, each
    // triangulated separately (see computePsionoCreation). Ability is the
    // one exception: a Psiono can combine any number of Ability Types
    // (e.g. Combined Shield = DR + SR), each its own Level, each
    // triangulated on its own and summed - see ABILITY_TYPE_OPTIONS/
    // flatAbilityLevelFor() in data.js. Health Damage and Resolve Damage
    // are Ability Types too (not separate fields) - "healthdamage"/
    // "resolvedamage" entries.
    this.abilityEntries = []; // array of { type: "dr"|"sr"|"advantage"|"disadvantage"|"extraaction"|"suppress"|"teleport"|"influence1"|"influence2"|"influence3"|"influence4"|"influence5"|"mindalteration1"|"mindalteration2"|"mindalteration3"|"mindreading1"|"mindreading2"|"mindreading3"|"mindreading4"|"telepathy1"|"telepathy2"|"telepathy3"|"telepathy4"|"telepathy5"|"transform1"|"transform2"|"transform3"|"transform4"|"transform5"|"discorporation1"|"discorporation2"|"discorporation3"|"discorporation4"|"discorporation5"|"detect"|"create"|"open"|"dispel"|"restore"|"move"|"telekineticweight"|"healthdamage"|"resolvedamage"|"armorpiercingdr"|"armorpiercingsr"|"hold", level: number, detail?: string, restoreKind?: "health"|"resolve"|"affliction"|"sense"|"limb"|"life" }
    this.abilityNote = "";    // free-text: what each level provides for this build
    this.baseRangeLevel = 0;
    // Touch is a second Level 1 option (same 1 PCP cost as the numeric
    // Level 1) for direct-contact range instead of 1 yard.
    this.baseRangeTouch = false;
    this.durationLevel = 0;
    // Concentration is an alternative to purchasing a fixed Duration (0 PCP
    // either way) - mutually exclusive with durationLevel's purchased cost.
    this.durationConcentration = false;
    this.targetsLevel = 0;
    this.areaShape = "";             // "" | "sphere" | "hemisphere" | "cone" | "cylinder"
    this.areaLevel = 0;

    // Limitations. Maintenance was retired from the doc (replaced by
    // Concentration above); Non-Sentient was retired later at the user's
    // request. Each Limitation is independently toggled and its refund
    // stacks with any others chosen.
    this.lineOfSightOnly = false; // flat 1 PCP refund
    this.opposed = false; // flat 1 PCP refund - requires a Task Check vs. the target to take effect
    this.eyeLock = false; // flat 1 PCP refund - requires direct eye contact (even momentary) to cast; need not be maintained after
    this.backlash = false; // flat 1 PCP refund - on a failed casting Task Check, the Psionisto suffers Resolve Damage equal to the Psiono's Tier, ignoring SR
    // Casting Time - Level 0-8, refund scales with how long the Psionisto
    // must spend casting before the effect manifests (see
    // CASTING_TIME_OPTIONS in data.js). Default Level 0 = 1 Combat Action,
    // 0 refund. The Psionisto must stay engaged in casting for the whole
    // chosen time or the Psiono fails to manifest if interrupted.
    this.castingTimeLevel = 0;
  }

  get psionoTitle() { return this.name || "Unnamed Psiono"; }

  get domainDef() { return getDomainDef(this.domain); }

  get stats() { return computePsionoCreation(this); }

  get displayBaseRange() { return this.baseRangeTouch ? "Touch" : displayBaseRange(this.baseRangeLevel); }
  get displayDuration() { return this.durationConcentration ? "Concentration" : displayDuration(this.durationLevel); }
  get displayTargets() { return displayTargets(this.targetsLevel); }
  get displayArea() { return displayArea(this.areaShape, this.areaLevel); }

  get displayAbility() {
    const entries = Array.isArray(this.abilityEntries) ? this.abilityEntries : [];
    if (entries.length === 0) return "None";
    // Prefix each entry with its Ability Type label - unlike the old
    // single-field Potency, several entries can appear in one build
    // (e.g. Damage Health + DR) so the type name can't be left implicit.
    // abilityEntryDisplay() already starts with "Level N" (see data.js),
    // so no separate "Level" prefix is added here.
    const parts = entries.map((e) => `${abilityTypeLabel(e.type)}: ${abilityEntryDisplay(e)}`);
    const note = this.abilityNote.trim() ? ` - ${this.abilityNote.trim()}` : "";
    return parts.join(" + ") + note;
  }

  get displayCastingTime() {
    return castingTimeLabel(Math.max(this.castingTimeLevel, minCastingTimeLevel(this.areaShape, this.areaLevel)));
  }

  toJSON() {
    return { ...this };
  }

  static fromJSON(data) {
    const p = new PsionoData();
    Object.assign(p, data);
    if (!p.id) p.id = generateId();
    delete p.operations;
    // Migrate forward from every earlier schema rather than losing data:
    // - oldest files stored a single potencyLevel/potencyType pair
    // - the next schema stored a repeatable potencyEntries/potencyNote list
    // - Health Damage/Resolve Damage were separate standalone Levels before
    //   being folded into the renamed Ability list as their own entries
    if (!Array.isArray(p.abilityEntries)) {
      if (Array.isArray(data.potencyEntries)) {
        p.abilityEntries = data.potencyEntries;
      } else if (data.potencyType && Number(data.potencyLevel) > 0) {
        p.abilityEntries = [{ type: data.potencyType, level: Number(data.potencyLevel) }];
      } else {
        p.abilityEntries = [];
      }
    }
    if (!p.abilityNote && data.potencyNote) p.abilityNote = data.potencyNote;
    if (Number(data.healthDamageLevel) > 0) {
      p.abilityEntries.push({ type: "healthdamage", level: Number(data.healthDamageLevel) });
    }
    if (Number(data.resolveDamageLevel) > 0) {
      p.abilityEntries.push({ type: "resolvedamage", level: Number(data.resolveDamageLevel) });
    }
    // Per-entry: Advantage/Disadvantage used to call their free-text detail
    // field `skill` before Detect needed the same kind of field for a
    // category name instead - migrate each entry's `skill` to the now
    // type-generic `detail` rather than losing it.
    p.abilityEntries = p.abilityEntries.map((e) => {
      if (e && typeof e === "object" && "skill" in e && !("detail" in e)) {
        const { skill, ...rest } = e;
        return { ...rest, detail: skill };
      }
      return e;
    });
    // "Create Fire" generalized to "Create" (Level 1 -> Level 2, and it now
    // names a substance/phenomenon via entry.detail instead of always being
    // fire) - old entries migrate forward with no detail rather than being
    // lost; the build just needs the detail filled in by hand afterward.
    p.abilityEntries = p.abilityEntries.map((e) => {
      if (e && typeof e === "object" && e.type === "createfire") {
        return { ...e, type: "create", level: 2 };
      }
      return e;
    });
    // Sleep was retired and merged into Influence 3 (same Level 4, 10 PCP
    // cost, so no PCP changed) - migrate any stored "sleep" entry forward
    // rather than losing it.
    p.abilityEntries = p.abilityEntries.map((e) => {
      if (e && typeof e === "object" && e.type === "sleep") {
        return { ...e, type: "influence3", level: 4 };
      }
      return e;
    });
    // Heal Body/Heal Mind were retired and merged into one "restore" Type
    // with a Restore Magnitude sub-choice (entry.restoreKind) - Health and
    // Resolve scale exactly like the old Heal Body/Heal Mind did, so the
    // Level and its PCP cost carry straight over.
    p.abilityEntries = p.abilityEntries.map((e) => {
      if (e && typeof e === "object" && e.type === "healbody") {
        return { ...e, type: "restore", restoreKind: "health" };
      }
      if (e && typeof e === "object" && e.type === "healmind") {
        return { ...e, type: "restore", restoreKind: "resolve" };
      }
      return e;
    });
    // Daze and Stun were retired at the user's request - inflicting those
    // conditions is now handled elsewhere (Restore's Affliction magnitude
    // still cures them, see data.js) - migrate any stored "daze"/"stun"
    // entry forward to the user's specified replacement, "restore" with
    // restoreKind "affliction" at Level 2 (3 PCP), for both regardless of
    // which one it was or what Level it had stored; no detail is
    // pre-filled (needs to be typed in by hand), same treatment as the
    // old "createfire" -> "create" migration above.
    p.abilityEntries = p.abilityEntries.map((e) => {
      if (e && typeof e === "object" && (e.type === "daze" || e.type === "stun")) {
        const { type, level, ...rest } = e;
        return { ...rest, type: "restore", restoreKind: "affliction", level: 2 };
      }
      return e;
    });
    // Telepathy family renumbered - a new "complete sensory/emotional
    // experience" effect was inserted as Telepathy 3 (Level 4), pushing
    // the old Telepathy 3 (dreams, Level 5) to Telepathy 4 and the old
    // Telepathy 4 (deceased, Level 7) to Telepathy 5. Migrate old entries
    // to their new type key (same Level each, so no PCP change) in one
    // pass keyed off each entry's ORIGINAL type, so a telepathy3 ->
    // telepathy4 rename here can't be re-caught by the telepathy4 ->
    // telepathy5 rule in the same pass. Telepathy 2 also dropped from
    // Level 4 to Level 3 (10 PCP to 6 PCP) but kept its type key, so the
    // generic fixed-Level correction below handles that renumbering on
    // its own.
    p.abilityEntries = p.abilityEntries.map((e) => {
      if (e && typeof e === "object" && e.type === "telepathy4") {
        return { ...e, type: "telepathy5", level: 7 };
      }
      if (e && typeof e === "object" && e.type === "telepathy3") {
        return { ...e, type: "telepathy4", level: 5 };
      }
      return e;
    });
    // Fixed, Level-only Ability Types can have their one valid Level
    // renumbered later (e.g. Extra Action 4 -> 6, Teleport 2 -> 6) - correct any stored
    // entry to the type's current required Level rather than leaving a
    // stale value the UI would otherwise just display disabled. Uses
    // entryFixedLevel() (data.js) rather than FLAT_ABILITY_LEVELS directly
    // so Restore's per-restoreKind lock (Affliction/Sense/Limb/Life) gets
    // the same correction Health/Resolve's free 1-10 Level is left alone.
    p.abilityEntries = p.abilityEntries.map((e) => {
      const flat = e && typeof e === "object" ? entryFixedLevel(e) : null;
      if (flat && e.level !== flat) return { ...e, level: flat };
      return e;
    });
    delete p.potencyLevel;
    delete p.potencyType;
    delete p.potencyEntries;
    delete p.potencyNote;
    delete p.healthDamageLevel;
    delete p.resolveDamageLevel;
    delete p.nonSentient;
    // Casting Time replaced the old free-text castingTimeNote override with
    // a formal Level 0-8 Limitation (see CASTING_TIME_OPTIONS in data.js) -
    // any stale note is dropped here rather than guessed at automatically;
    // catalog files with meaningful note text were migrated by hand.
    delete p.castingTimeNote;
    p.castingTimeLevel = Math.max(0, Math.min(8, Number(p.castingTimeLevel) || 0));
    // Manifestation Time was retired at the user's request and merged into
    // Casting Time above - any stale stored value is dropped rather than
    // guessed at.
    delete p.manifestationTime;
    return p;
  }

  static createNew() {
    return new PsionoData();
  }

  clone() {
    const copy = PsionoData.fromJSON(JSON.parse(JSON.stringify(this.toJSON())));
    copy.id = generateId();
    copy.fileName = "";
    copy.dirty = true;
    copy.name = this.name ? `${this.name} (Copy)` : "";
    return copy;
  }
}
