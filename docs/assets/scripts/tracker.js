(() => {
  const dataScript = document.getElementById("tracker-data");
  if (!dataScript) return;

  const daySelect = document.getElementById("tracker-day-select");
  const resetButton = document.getElementById("tracker-reset-day");
  const daySummary = document.getElementById("tracker-day-summary");
  const dayHistory = document.getElementById("tracker-day-history");
  const modeBanner = document.getElementById("tracker-mode-banner");
  const workoutsContent = document.getElementById("tracker-workouts-content");
  const submitPanel = document.getElementById("tracker-submit-panel");
  const comparisonContent = document.getElementById("tracker-comparison-content");
  const visualizationContent = document.getElementById("tracker-visualization-content");

  if (
    !daySelect ||
    !resetButton ||
    !daySummary ||
    !dayHistory ||
    !workoutsContent ||
    !submitPanel ||
    !comparisonContent ||
    !visualizationContent
  ) {
    return;
  }

  const storageKey = "kh-workout-tracker-v1";
  const summaryFlags = ["matched", "overdid", "underdid", "mixed", "completed", "missed"];

  function renderFatalState(message) {
    const markup = `
      <div class="tracker-empty tracker-error">
        <h3>Tracker unavailable</h3>
        <p>${message}</p>
      </div>
    `;

    daySummary.innerHTML = markup;
    dayHistory.innerHTML = markup;
    workoutsContent.innerHTML = markup;
    submitPanel.innerHTML = markup;
    comparisonContent.innerHTML = markup;
    visualizationContent.innerHTML = markup;
    daySelect.disabled = true;
    resetButton.disabled = true;
  }

  function safeJsonParse(rawValue, fallback) {
    try {
      return JSON.parse(rawValue);
    } catch (error) {
      return fallback;
    }
  }

  function cloneData(value) {
    return safeJsonParse(JSON.stringify(value), null);
  }

  function getStorage() {
    try {
      if (!window.localStorage) return null;
      const probeKey = "__kh_tracker_probe__";
      window.localStorage.setItem(probeKey, "1");
      window.localStorage.removeItem(probeKey);
      return window.localStorage;
    } catch (error) {
      return null;
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isFilled(value) {
    return value !== undefined && value !== null && String(value).trim() !== "";
  }

  function toNumberOrNull(value) {
    if (!isFilled(value)) return null;
    const numericValue = Number(value);
    return isNaN(numericValue) ? null : numericValue;
  }

  function formatDateTime(value) {
    const date = new Date(value);
    if (isNaN(date.getTime())) return String(value);

    try {
      return new Intl.DateTimeFormat(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(date);
    } catch (error) {
      return date.toLocaleString();
    }
  }

  function formatDateToken(value) {
    const date = new Date(value);
    if (isNaN(date.getTime())) return "report";

    const year = date.getFullYear();
    const monthValue = String(date.getMonth() + 1);
    const dayValue = String(date.getDate());
    const month = monthValue.length === 1 ? `0${monthValue}` : monthValue;
    const day = dayValue.length === 1 ? `0${dayValue}` : dayValue;
    return `${year}-${month}-${day}`;
  }

  function arrayContains(values, target) {
    return values.indexOf(target) !== -1;
  }

  function buildEmptyState(title, text) {
    return `
      <div class="tracker-empty">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(text)}</p>
      </div>
    `;
  }

  function buildInlineEmptyState(title, text) {
    return `
      <div class="tracker-empty tracker-inline-empty">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(text)}</p>
      </div>
    `;
  }

  const payload = safeJsonParse(dataScript.textContent, null);
  if (!payload || !Array.isArray(payload.days)) {
    renderFatalState("The tracker data could not be loaded. Please rebuild the page and reopen it.");
    return;
  }

  const auth = window.WorkoutAuth || null;
  const userSession = auth && typeof auth.getSession === "function" ? auth.getSession() : null;
  const isReadOnly = !!(userSession && userSession.role === "viewer");

  const storage = getStorage();
  const savedState = storage ? safeJsonParse(storage.getItem(storageKey) || "{}", {}) : {};
  const dayMap = new Map();

  for (let index = 0; index < payload.days.length; index += 1) {
    dayMap.set(payload.days[index].slug, payload.days[index]);
  }

  const state = {
    selectedDay: savedState.lastSelectedDay || "",
    drafts: savedState.drafts || savedState.logs || {},
    submissions: Array.isArray(savedState.submissions) ? savedState.submissions : [],
    activeSubmissionId: savedState.activeSubmissionId || "",
  };

  function saveState() {
    if (!storage) return;

    try {
      storage.setItem(
        storageKey,
        JSON.stringify({
          lastSelectedDay: state.selectedDay,
          drafts: state.drafts,
          submissions: state.submissions,
          activeSubmissionId: state.activeSubmissionId,
        }),
      );
    } catch (error) {
      // Ignore storage write failures so the tracker still works in memory.
    }
  }

  function currentDay() {
    return dayMap.get(state.selectedDay) || null;
  }

  function getDayDraft(daySlug) {
    if (!state.drafts[daySlug]) state.drafts[daySlug] = {};
    return state.drafts[daySlug];
  }

  function planSummary(item) {
    if (item.plan.mode === "activity") return item.prescription;

    const repLabel = item.plan.reps_defined
      ? `${item.plan.planned_reps_min}-${item.plan.planned_reps_max} reps`
      : "reps open";

    return `${item.plan.planned_sets} sets, ${repLabel}`;
  }

  function statusClass(flag) {
    const map = {
      overdid: "overdid",
      underdid: "underdid",
      matched: "matched",
      mixed: "mixed",
      incomplete: "incomplete",
      open: "open",
      completed: "matched",
      missed: "underdid",
      unlogged: "open",
    };

    return map[flag] || "open";
  }

  function statusLabel(flag) {
    const map = {
      overdid: "Overdid",
      underdid: "Underdid",
      matched: "Matched",
      mixed: "Mixed",
      incomplete: "Incomplete",
      open: "Open target",
      completed: "Completed",
      missed: "Missed",
      unlogged: "Not logged",
    };

    return map[flag] || "Open";
  }

  function renderBadge(flag) {
    return `<span class="tracker-status ${statusClass(flag)}">${statusLabel(flag)}</span>`;
  }

  function compareExact(actual, planned) {
    if (actual === null || actual === undefined || actual === "") {
      return { flag: "incomplete", label: "No log yet" };
    }

    if (actual < planned) return { flag: "underdid", label: `${actual} vs ${planned}` };
    if (actual > planned) return { flag: "overdid", label: `${actual} vs ${planned}` };
    return { flag: "matched", label: `${actual} vs ${planned}` };
  }

  function compareRange(actual, minimum, maximum) {
    if (actual === null || actual === undefined || actual === "") {
      return { flag: "incomplete", label: "No log yet" };
    }

    if (actual < minimum) return { flag: "underdid", label: `${actual} vs ${minimum}-${maximum}` };
    if (actual > maximum) return { flag: "overdid", label: `${actual} vs ${minimum}-${maximum}` };
    return { flag: "matched", label: `${actual} vs ${minimum}-${maximum}` };
  }

  function getExerciseSnapshot(item, rawLog) {
    const source = rawLog || {};

    if (item.plan.mode === "activity") {
      return {
        completion: source.completion || "",
        minutes: isFilled(source.minutes) ? String(source.minutes) : "",
      };
    }

    return {
      sets: isFilled(source.sets) ? String(source.sets) : "",
      reps: isFilled(source.reps) ? String(source.reps) : "",
    };
  }

  function sanitizeLogForDay(day, sourceLog) {
    const cleanLog = {};
    const source = sourceLog || {};

    for (let blockIndex = 0; blockIndex < day.blocks.length; blockIndex += 1) {
      const block = day.blocks[blockIndex];
      for (let itemIndex = 0; itemIndex < block.items.length; itemIndex += 1) {
        const item = block.items[itemIndex];
        cleanLog[item.slug] = getExerciseSnapshot(item, source[item.slug]);
      }
    }

    return cleanLog;
  }

  function getExerciseCompletion(item, rawLog) {
    const snapshot = getExerciseSnapshot(item, rawLog);
    const missingFields = [];

    if (item.plan.mode === "activity") {
      if (!isFilled(snapshot.completion)) missingFields.push("status");
      if (!isFilled(snapshot.minutes)) missingFields.push("minutes");
    } else {
      if (!isFilled(snapshot.sets)) missingFields.push("sets");
      if (!isFilled(snapshot.reps)) missingFields.push("reps");
    }

    return {
      complete: missingFields.length === 0,
      missingFields,
    };
  }

  function buildDayProgress(day, sourceLog) {
    const source = sourceLog || {};
    const missing = [];
    let totalExercises = 0;
    let completedExercises = 0;

    for (let blockIndex = 0; blockIndex < day.blocks.length; blockIndex += 1) {
      const block = day.blocks[blockIndex];
      for (let itemIndex = 0; itemIndex < block.items.length; itemIndex += 1) {
        const item = block.items[itemIndex];
        const completion = getExerciseCompletion(item, source[item.slug]);
        totalExercises += 1;

        if (completion.complete) {
          completedExercises += 1;
        } else {
          missing.push(`${item.name} (${completion.missingFields.join(", ")})`);
        }
      }
    }

    return {
      totalExercises,
      completedExercises,
      percent: totalExercises ? Math.round((completedExercises / totalExercises) * 100) : 0,
      allComplete: totalExercises > 0 && completedExercises === totalExercises,
      missing,
    };
  }

  function analyzeExercise(item, rawLog) {
    const log = getExerciseSnapshot(item, rawLog);

    if (item.plan.mode === "activity") {
      const completion = log.completion || "";
      const minutes = isFilled(log.minutes) ? log.minutes : "";
      const touched = completion !== "" || minutes !== "";

      if (!touched) {
        return {
          type: "activity",
          touched: false,
          overall: "unlogged",
          plannedText: item.prescription,
          actualText: "No activity logged",
          detailRows: [],
        };
      }

      const numericMinutes = toNumberOrNull(minutes);
      const overall = completion === "completed" || (numericMinutes !== null && numericMinutes > 0)
        ? "completed"
        : "missed";

      let actualText = "Skipped";
      if (completion === "completed") {
        actualText = minutes ? `Completed for ${minutes} min` : "Completed";
      } else if (minutes) {
        actualText = `Skipped after ${minutes} min`;
      }

      return {
        type: "activity",
        touched: true,
        overall,
        plannedText: item.prescription,
        actualText,
        detailRows: [
          {
            label: "Recovery status",
            status: overall,
            text: overall === "completed" ? "Recovery work logged" : "Recovery work missed",
          },
        ],
      };
    }

    const actualSets = toNumberOrNull(log.sets);
    const actualReps = toNumberOrNull(log.reps);
    const touched = actualSets !== null || actualReps !== null;

    if (!touched) {
      return {
        type: "sets_reps",
        touched: false,
        overall: "unlogged",
        plannedText: planSummary(item),
        actualText: "No workout logged",
        detailRows: [],
      };
    }

    const setsResult = compareExact(actualSets, item.plan.planned_sets);
    let repsResult = { flag: "open", label: "No rep target defined in plan" };

    if (item.plan.reps_defined) {
      repsResult = compareRange(actualReps, item.plan.planned_reps_min, item.plan.planned_reps_max);
    }

    const comparableFlags = [setsResult.flag];
    if (item.plan.reps_defined) comparableFlags.push(repsResult.flag);

    let overall = "matched";
    if (arrayContains(comparableFlags, "overdid") && arrayContains(comparableFlags, "underdid")) overall = "mixed";
    else if (arrayContains(comparableFlags, "overdid")) overall = "overdid";
    else if (arrayContains(comparableFlags, "underdid")) overall = "underdid";
    else if (arrayContains(comparableFlags, "incomplete")) overall = "incomplete";

    return {
      type: "sets_reps",
      touched: true,
      overall,
      plannedText: planSummary(item),
      actualText: `Logged ${actualSets !== null ? actualSets : "-"} sets, ${actualReps !== null ? actualReps : "-"} reps`,
      detailRows: [
        { label: "Sets", status: setsResult.flag, text: setsResult.label },
        { label: "Reps", status: repsResult.flag, text: repsResult.label },
      ],
      chart: {
        plannedSets: item.plan.planned_sets,
        actualSets,
        plannedRepsMin: item.plan.planned_reps_min,
        plannedRepsMax: item.plan.planned_reps_max,
        actualReps,
        repsDefined: item.plan.reps_defined,
      },
    };
  }

  function buildComparisons(day, sourceLog) {
    const comparisons = [];
    const cleanLog = sanitizeLogForDay(day, sourceLog);

    for (let blockIndex = 0; blockIndex < day.blocks.length; blockIndex += 1) {
      const block = day.blocks[blockIndex];
      for (let itemIndex = 0; itemIndex < block.items.length; itemIndex += 1) {
        const item = block.items[itemIndex];
        comparisons.push({
          item,
          result: analyzeExercise(item, cleanLog[item.slug]),
        });
      }
    }

    return comparisons;
  }

  function summarizeComparisons(comparisons) {
    const counts = {};

    for (let index = 0; index < comparisons.length; index += 1) {
      const flag = comparisons[index].result.overall;
      counts[flag] = (counts[flag] || 0) + 1;
    }

    return counts;
  }

  function findSubmission(submissionId) {
    for (let index = 0; index < state.submissions.length; index += 1) {
      if (state.submissions[index].id === submissionId) return state.submissions[index];
    }
    return null;
  }

  function getDaySubmissions(daySlug) {
    const daySubmissions = [];

    for (let index = 0; index < state.submissions.length; index += 1) {
      const submission = state.submissions[index];
      if (submission.daySlug === daySlug) daySubmissions.push(submission);
    }

    daySubmissions.sort((left, right) => {
      return new Date(right.submittedAt).getTime() - new Date(left.submittedAt).getTime();
    });

    return daySubmissions;
  }

  function currentSubmission(day) {
    if (!day || !state.activeSubmissionId) return null;
    const submission = findSubmission(state.activeSubmissionId);
    if (!submission || submission.daySlug !== day.slug) return null;
    return submission;
  }

  function submissionIsStale(day, submission) {
    if (!day || !submission) return false;
    const currentSnapshot = JSON.stringify(sanitizeLogForDay(day, getDayDraft(day.slug)));
    const submissionSnapshot = JSON.stringify(submission.log || {});
    return currentSnapshot !== submissionSnapshot;
  }

  function buildReportBanner(submission, stale) {
    return `
      <div class="tracker-report-banner">
        <div>
          <p class="eyebrow">Saved Report</p>
          <h3>${escapeHtml(submission.dayName)} - ${escapeHtml(submission.focus)}</h3>
          <p class="tracker-subtle">Submitted ${escapeHtml(formatDateTime(submission.submittedAt))}</p>
          ${stale ? '<p class="tracker-warning">Current inputs have changed since this report was submitted. Submit again to refresh the report.</p>' : ""}
        </div>
        ${isReadOnly ? "" : `<div class="tracker-action-row compact"><button type="button" class="tracker-secondary-button tracker-export-submission" data-submission-id="${escapeHtml(submission.id)}">Export PDF</button></div>`}
      </div>
    `;
  }

  function renderModeBanner() {
    if (!modeBanner) return;

    if (!isReadOnly) {
      modeBanner.hidden = true;
      modeBanner.innerHTML = "";
      return;
    }

    modeBanner.hidden = false;
    modeBanner.innerHTML = `
      <div class="tracker-mode-card">
        <p class="eyebrow">View-only Mode</p>
        <h2>Tester access is limited to viewing</h2>
        <p class="tracker-subtle">This account can browse the routine, choose days, and view saved reports, but it cannot add, edit, submit, export, or clear any data.</p>
      </div>
    `;
  }

  function renderDaySummary(day) {
    if (!day) {
      daySummary.innerHTML = buildEmptyState(
        "No day selected yet",
        "Pick a day from the dropdown to load its planned exercises and input fields.",
      );
      return;
    }

    let blockLabels = "";
    for (let index = 0; index < day.blocks.length; index += 1) {
      const block = day.blocks[index];
      blockLabels += `<li>${escapeHtml(block.name)}: ${block.items.length} exercise${block.items.length > 1 ? "s" : ""}</li>`;
    }

    let noteLabels = "";
    for (let index = 0; index < day.notes.length; index += 1) {
      noteLabels += `<li>${escapeHtml(day.notes[index])}</li>`;
    }

    daySummary.innerHTML = `
      <div class="tracker-day-card" style="--tracker-accent:${day.accent};">
        <div>
          <p class="eyebrow">${escapeHtml(day.day)}</p>
          <h3>${escapeHtml(day.focus)}</h3>
          <p class="tracker-day-headline">${escapeHtml(day.headline)}</p>
        </div>
        <div class="tracker-day-columns">
          <div>
            <h4>Blocks</h4>
            <ul class="bullet-list">${blockLabels}</ul>
          </div>
          <div>
            <h4>Side Notes</h4>
            <ul class="bullet-list">${noteLabels}</ul>
          </div>
        </div>
      </div>
    `;
  }

  function renderDayHistory(day) {
    if (!day) {
      dayHistory.innerHTML = buildEmptyState(
        "No saved entries yet",
        "Submitted workout reports will be listed here with their dates.",
      );
      return;
    }

    const submissions = getDaySubmissions(day.slug);
    const activeSubmission = currentSubmission(day);

    if (!submissions.length) {
      dayHistory.innerHTML = `
        <div class="tracker-history-panel">
          <div class="tracker-history-head">
            <p class="eyebrow">Saved Entries</p>
            <h3>History</h3>
          </div>
          ${buildInlineEmptyState("No entries saved for this day", isReadOnly ? "There are no saved reports available to view for this day yet." : "When you submit this workout, it will be stored here with the day and date.")}
        </div>
      `;
      return;
    }

    let cards = "";
    for (let index = 0; index < submissions.length; index += 1) {
      const submission = submissions[index];
      const isActive = activeSubmission && activeSubmission.id === submission.id;
      cards += `
        <article class="tracker-history-card${isActive ? " active" : ""}">
          <div class="tracker-history-copy">
            <h4>${escapeHtml(formatDateTime(submission.submittedAt))}</h4>
            <p class="tracker-subtle">${escapeHtml(submission.dayName)} | ${escapeHtml(submission.focus)}</p>
          </div>
          <div class="tracker-action-row compact">
            <button type="button" class="tracker-secondary-button tracker-view-report" data-submission-id="${escapeHtml(submission.id)}">${isActive ? "Viewing" : "View report"}</button>
            ${isReadOnly ? "" : `<button type="button" class="tracker-secondary-button tracker-export-submission" data-submission-id="${escapeHtml(submission.id)}">Export PDF</button>`}
          </div>
        </article>
      `;
    }

    dayHistory.innerHTML = `
      <div class="tracker-history-panel">
        <div class="tracker-history-head">
          <p class="eyebrow">Saved Entries</p>
          <h3>History</h3>
          <p class="tracker-subtle">Each submit creates a separate dated entry for ${escapeHtml(day.day)}.</p>
        </div>
        <div class="tracker-history-list">${cards}</div>
      </div>
    `;
  }

  function renderWorkoutInputs(day) {
    if (!day) {
      workoutsContent.innerHTML = buildEmptyState(
        "Workout inputs are empty",
        "The exercise form will appear here after you choose a day.",
      );
      return;
    }

    const dayDraft = getDayDraft(day.slug);
    let blocksMarkup = "";

    for (let blockIndex = 0; blockIndex < day.blocks.length; blockIndex += 1) {
      const block = day.blocks[blockIndex];
      let itemsMarkup = "";

      for (let itemIndex = 0; itemIndex < block.items.length; itemIndex += 1) {
        const item = block.items[itemIndex];
        const log = getExerciseSnapshot(item, dayDraft[item.slug]);

        if (item.plan.mode === "activity") {
          itemsMarkup += `
            <article class="tracker-input-card">
              <div class="tracker-card-header">
                <div>
                  <h4>${escapeHtml(item.name)}</h4>
                  <p class="tracker-planned">Planned: ${escapeHtml(item.prescription)}</p>
                </div>
                <span class="tracker-group-pill">${escapeHtml(item.group)}</span>
              </div>
              <p class="tracker-helper">${escapeHtml(item.description)}</p>
              <div class="tracker-input-grid">
                <label class="tracker-field">
                  <span>Status</span>
                  <select class="tracker-select tracker-log-input" data-day="${escapeHtml(day.slug)}" data-exercise="${escapeHtml(item.slug)}" data-field="completion" ${isReadOnly ? "disabled" : ""}>
                    <option value="" ${!log.completion ? "selected" : ""}>Not logged</option>
                    <option value="completed" ${log.completion === "completed" ? "selected" : ""}>Completed</option>
                    <option value="skipped" ${log.completion === "skipped" ? "selected" : ""}>Skipped</option>
                  </select>
                </label>
                <label class="tracker-field">
                  <span>Minutes</span>
                  <input type="number" min="0" class="tracker-input tracker-log-input" data-day="${escapeHtml(day.slug)}" data-exercise="${escapeHtml(item.slug)}" data-field="minutes" value="${escapeHtml(log.minutes)}" ${isReadOnly ? "disabled" : ""} />
                </label>
              </div>
            </article>
          `;
          continue;
        }

        const repLabel = item.plan.reps_defined
          ? `${item.plan.planned_reps_min}-${item.plan.planned_reps_max} reps`
          : "reps not specified in routine";

        itemsMarkup += `
          <article class="tracker-input-card">
            <div class="tracker-card-header">
              <div>
                <h4>${escapeHtml(item.name)}</h4>
                <p class="tracker-planned">Planned: ${escapeHtml(item.plan.planned_sets)} sets, ${escapeHtml(repLabel)}</p>
              </div>
              <span class="tracker-group-pill">${escapeHtml(item.group)}</span>
            </div>
            <p class="tracker-helper">${escapeHtml(item.description)}</p>
            <div class="tracker-input-grid">
              <label class="tracker-field">
                <span>Sets</span>
                <input type="number" min="0" class="tracker-input tracker-log-input" data-day="${escapeHtml(day.slug)}" data-exercise="${escapeHtml(item.slug)}" data-field="sets" value="${escapeHtml(log.sets)}" ${isReadOnly ? "disabled" : ""} />
              </label>
              <label class="tracker-field">
                <span>Reps</span>
                <input type="number" min="0" class="tracker-input tracker-log-input" data-day="${escapeHtml(day.slug)}" data-exercise="${escapeHtml(item.slug)}" data-field="reps" value="${escapeHtml(log.reps)}" ${isReadOnly ? "disabled" : ""} />
              </label>
            </div>
            <p class="tracker-subtle">${item.load ? `Suggested load: ${escapeHtml(item.load)}` : "Load guide not specified in the routine."}</p>
          </article>
        `;
      }

      blocksMarkup += `
        <section class="tracker-workout-block">
          <div class="section-heading">
            <p class="eyebrow">${escapeHtml(day.day)}</p>
            <h3>${escapeHtml(block.name)}</h3>
          </div>
          <div class="tracker-card-grid">${itemsMarkup}</div>
        </section>
      `;
    }

    workoutsContent.innerHTML = blocksMarkup;
  }

  function renderSubmitPanel(day) {
    if (!day) {
      submitPanel.innerHTML = buildEmptyState(
        "Submit is locked",
        "Choose a day first, then complete every workout field to unlock submit and PDF export.",
      );
      return;
    }

    if (isReadOnly) {
      submitPanel.innerHTML = buildEmptyState(
        "View-only account",
        "Tester access can review the selected day and any saved reports, but cannot add, edit, submit, export, or clear data.",
      );
      return;
    }

    const progress = buildDayProgress(day, getDayDraft(day.slug));
    const activeSubmission = currentSubmission(day);
    const stale = submissionIsStale(day, activeSubmission);
    const remainingItems = progress.missing.slice(0, 3).join(", ");

    let message = "";
    if (!progress.allComplete) {
      message = remainingItems
        ? `Finish the remaining exercises: ${remainingItems}${progress.missing.length > 3 ? ", and more." : "."}`
        : "Complete every exercise for this day to unlock submit.";
    } else if (activeSubmission) {
      message = stale
        ? `All fields are filled. Submit now to save a fresh ${day.day} entry with today's date.`
        : `Latest report saved ${formatDateTime(activeSubmission.submittedAt)}. You can submit again anytime to add another dated entry.`;
    } else {
      message = `All fields are filled. Submit to save this ${day.day} workout with the current date and create the report.`;
    }

    submitPanel.innerHTML = `
      <div class="tracker-submit-panel">
        <div class="tracker-progress-card">
          <div class="tracker-progress-top">
            <strong>${progress.completedExercises}/${progress.totalExercises} exercises complete</strong>
            <span>${progress.percent}%</span>
          </div>
          <div class="tracker-progress-bar">
            <div class="tracker-progress-fill" style="width:${progress.percent}%"></div>
          </div>
        </div>
        <p class="tracker-helper">Draft values are saved locally while you type. Submitting creates a dated workout entry and freezes the report snapshot.</p>
        ${activeSubmission && stale ? '<p class="tracker-warning">The visible report is the last submitted entry. Submit again to refresh it with the current inputs.</p>' : ""}
        <p class="tracker-submit-copy">${escapeHtml(message)}</p>
        <div class="tracker-action-row">
          <button type="button" class="tracker-primary-button" data-submit-report ${progress.allComplete ? "" : "disabled"}>Submit</button>
          ${activeSubmission ? `<button type="button" class="tracker-secondary-button tracker-export-submission" data-submission-id="${escapeHtml(activeSubmission.id)}">${stale ? "Export Last PDF" : "Export PDF"}</button>` : ""}
        </div>
      </div>
    `;
  }

  function renderComparison(day) {
    if (!day) {
      comparisonContent.innerHTML = buildEmptyState(
        "No comparison yet",
        "Choose a day, fill the workout form, and click Submit to generate the comparison report.",
      );
      return;
    }

    const submission = currentSubmission(day);
    if (!submission) {
      comparisonContent.innerHTML = buildEmptyState(
        "No comparison yet",
        isReadOnly
          ? "No saved report is available to view for this day yet."
          : "Complete every exercise and click Submit. The submitted entry will fill this comparison section.",
      );
      return;
    }

    const stale = submissionIsStale(day, submission);
    const comparisons = buildComparisons(submission.day, submission.log);
    const counts = summarizeComparisons(comparisons);
    let summaryCards = "";
    let rows = "";

    for (let index = 0; index < summaryFlags.length; index += 1) {
      const flag = summaryFlags[index];
      summaryCards += `
        <article class="tracker-summary-card">
          ${renderBadge(flag)}
          <strong>${counts[flag] || 0}</strong>
        </article>
      `;
    }

    for (let index = 0; index < comparisons.length; index += 1) {
      const comparison = comparisons[index];
      const item = comparison.item;
      const result = comparison.result;
      let details = "";

      for (let detailIndex = 0; detailIndex < result.detailRows.length; detailIndex += 1) {
        const detail = result.detailRows[detailIndex];
        details += `
          <li>
            <span>${escapeHtml(detail.label)}</span>
            ${renderBadge(detail.status)}
            <em>${escapeHtml(detail.text)}</em>
          </li>
        `;
      }

      rows += `
        <article class="tracker-comparison-card">
          <div class="tracker-comparison-top">
            <div>
              <h4>${escapeHtml(item.name)}</h4>
              <p class="tracker-subtle">Planned: ${escapeHtml(result.plannedText)}</p>
              <p class="tracker-subtle">Actual: ${escapeHtml(result.actualText)}</p>
            </div>
            ${renderBadge(result.overall)}
          </div>
          <ul class="tracker-detail-list">${details}</ul>
        </article>
      `;
    }

    comparisonContent.innerHTML = `
      ${buildReportBanner(submission, stale)}
      <div class="tracker-summary-grid">${summaryCards}</div>
      <div class="tracker-comparison-list">${rows}</div>
    `;
  }

  function renderVisualization(day) {
    if (!day) {
      visualizationContent.innerHTML = buildEmptyState(
        "No graphs yet",
        "Choose a day, submit the completed workout form, and the graphs will appear here.",
      );
      return;
    }

    const submission = currentSubmission(day);
    if (!submission) {
      visualizationContent.innerHTML = buildEmptyState(
        "No graphs yet",
        isReadOnly
          ? "No saved report is available to visualize for this day yet."
          : "Complete every exercise and click Submit. The submitted entry will fill this visualization section.",
      );
      return;
    }

    const stale = submissionIsStale(day, submission);
    const comparisons = buildComparisons(submission.day, submission.log);
    const counts = summarizeComparisons(comparisons);
    const total = comparisons.length || 1;
    let distribution = "";
    let workloadRows = "";

    for (let index = 0; index < summaryFlags.length; index += 1) {
      const flag = summaryFlags[index];
      const count = counts[flag] || 0;
      distribution += `
        <div class="tracker-bar-card">
          <div class="tracker-bar-label-row">
            <span>${statusLabel(flag)}</span>
            <strong>${count}</strong>
          </div>
          <div class="tracker-bar-track">
            <div class="tracker-bar ${statusClass(flag)}" style="width:${(count / total) * 100}%"></div>
          </div>
        </div>
      `;
    }

    for (let index = 0; index < comparisons.length; index += 1) {
      const comparison = comparisons[index];
      const item = comparison.item;
      const result = comparison.result;

      if (result.type !== "sets_reps") {
        workloadRows += `
          <article class="tracker-chart-row">
            <div class="tracker-chart-copy">
              <h4>${escapeHtml(item.name)}</h4>
              <p class="tracker-subtle">${escapeHtml(result.actualText)}</p>
            </div>
            ${renderBadge(result.overall)}
          </article>
        `;
        continue;
      }

      const setMax = Math.max(result.chart.plannedSets || 0, result.chart.actualSets || 0, 1);
      const repMax = Math.max(result.chart.plannedRepsMax || 0, result.chart.actualReps || 0, 1);
      const repGraph = result.chart.repsDefined
        ? `
          <div class="tracker-bar-comparison">
            <div class="tracker-bar-label-row">
              <span>Reps target ${result.chart.plannedRepsMin}-${result.chart.plannedRepsMax}</span>
              <strong>${result.chart.actualReps !== null ? result.chart.actualReps : "-"}</strong>
            </div>
            <div class="tracker-bar-track ghost">
              <div class="tracker-bar planned" style="width:${(result.chart.plannedRepsMax / repMax) * 100}%"></div>
              <div class="tracker-bar actual" style="width:${((result.chart.actualReps || 0) / repMax) * 100}%"></div>
            </div>
          </div>
        `
        : `<p class="tracker-subtle">Reps graph is shown as actual only because the routine does not define a rep target for this exercise.</p>`;

      workloadRows += `
        <article class="tracker-chart-row">
          <div class="tracker-chart-copy">
            <h4>${escapeHtml(item.name)}</h4>
            <div class="tracker-bar-comparison">
              <div class="tracker-bar-label-row">
                <span>Sets target ${result.chart.plannedSets}</span>
                <strong>${result.chart.actualSets !== null ? result.chart.actualSets : "-"}</strong>
              </div>
              <div class="tracker-bar-track ghost">
                <div class="tracker-bar planned" style="width:${(result.chart.plannedSets / setMax) * 100}%"></div>
                <div class="tracker-bar actual" style="width:${((result.chart.actualSets || 0) / setMax) * 100}%"></div>
              </div>
            </div>
            ${repGraph}
          </div>
          ${renderBadge(result.overall)}
        </article>
      `;
    }

    visualizationContent.innerHTML = `
      ${stale ? '<p class="tracker-warning">These charts reflect the last submitted entry. Submit again to refresh them with the current inputs.</p>' : `<p class="tracker-subtle">Charts for the report submitted ${escapeHtml(formatDateTime(submission.submittedAt))}.</p>`}
      <div class="tracker-visual-grid">
        <section class="tracker-visual-panel">
          <div class="section-heading">
            <p class="eyebrow">Status mix</p>
            <h3>Distribution</h3>
          </div>
          ${distribution}
        </section>
        <section class="tracker-visual-panel">
          <div class="section-heading">
            <p class="eyebrow">Planned vs actual</p>
            <h3>Workload Bars</h3>
          </div>
          <div class="tracker-chart-list">${workloadRows}</div>
          <div class="tracker-legend">
            <span><i class="tracker-legend-swatch planned"></i>Planned</span>
            <span><i class="tracker-legend-swatch actual"></i>Actual</span>
          </div>
        </section>
      </div>
    `;
  }

  function createSubmission(day) {
    const submittedAt = new Date().toISOString();
    const daySnapshot = cloneData(day) || day;
    const logSnapshot = sanitizeLogForDay(day, getDayDraft(day.slug));

    return {
      id: `${day.slug}-${Date.now()}`,
      daySlug: day.slug,
      dayName: day.day,
      focus: day.focus,
      submittedAt,
      day: daySnapshot,
      log: logSnapshot,
    };
  }

  function buildPrintableHtml(submission) {
    const reportDay = submission.day;
    const comparisons = buildComparisons(reportDay, submission.log);
    const counts = summarizeComparisons(comparisons);
    const total = comparisons.length || 1;
    let workoutSections = "";
    let comparisonRows = "";
    let distributionRows = "";
    let workloadRows = "";
    let summaryCards = "";

    for (let blockIndex = 0; blockIndex < reportDay.blocks.length; blockIndex += 1) {
      const block = reportDay.blocks[blockIndex];
      let tableRows = "";

      for (let itemIndex = 0; itemIndex < block.items.length; itemIndex += 1) {
        const item = block.items[itemIndex];
        const log = getExerciseSnapshot(item, submission.log[item.slug]);
        let actualText = "";

        if (item.plan.mode === "activity") {
          actualText = `Status: ${log.completion || "Not logged"} | Minutes: ${log.minutes || "-"}`;
        } else {
          actualText = `Sets: ${log.sets || "-"} | Reps: ${log.reps || "-"}`;
        }

        tableRows += `
          <tr>
            <td>${escapeHtml(item.name)}</td>
            <td>${escapeHtml(planSummary(item))}</td>
            <td>${escapeHtml(actualText)}</td>
          </tr>
        `;
      }

      workoutSections += `
        <section class="print-card">
          <h3>${escapeHtml(block.name)}</h3>
          <table class="print-table">
            <thead>
              <tr>
                <th>Exercise</th>
                <th>Planned</th>
                <th>Actual</th>
              </tr>
            </thead>
            <tbody>${tableRows}</tbody>
          </table>
        </section>
      `;
    }

    for (let index = 0; index < summaryFlags.length; index += 1) {
      const flag = summaryFlags[index];
      summaryCards += `
        <article class="summary-card ${statusClass(flag)}">
          <span class="badge ${statusClass(flag)}">${statusLabel(flag)}</span>
          <strong>${counts[flag] || 0}</strong>
        </article>
      `;
      distributionRows += `
        <div class="print-bar-row">
          <div class="print-bar-label">
            <span>${statusLabel(flag)}</span>
            <strong>${counts[flag] || 0}</strong>
          </div>
          <div class="print-bar-track">
            <div class="print-bar ${statusClass(flag)}" style="width:${((counts[flag] || 0) / total) * 100}%"></div>
          </div>
        </div>
      `;
    }

    for (let index = 0; index < comparisons.length; index += 1) {
      const comparison = comparisons[index];
      const item = comparison.item;
      const result = comparison.result;
      let detailRows = "";

      for (let detailIndex = 0; detailIndex < result.detailRows.length; detailIndex += 1) {
        const detail = result.detailRows[detailIndex];
        detailRows += `<li>${escapeHtml(detail.label)}: ${escapeHtml(detail.text)}</li>`;
      }

      comparisonRows += `
        <article class="print-card print-compact-card">
          <div class="print-card-top">
            <div>
              <h3>${escapeHtml(item.name)}</h3>
              <p>Planned: ${escapeHtml(result.plannedText)}</p>
              <p>Actual: ${escapeHtml(result.actualText)}</p>
            </div>
            <span class="badge ${statusClass(result.overall)}">${statusLabel(result.overall)}</span>
          </div>
          <ul class="print-detail-list">${detailRows}</ul>
        </article>
      `;

      if (result.type !== "sets_reps") {
        workloadRows += `
          <article class="print-card print-compact-card">
            <div class="print-card-top">
              <div>
                <h3>${escapeHtml(item.name)}</h3>
                <p>${escapeHtml(result.actualText)}</p>
              </div>
              <span class="badge ${statusClass(result.overall)}">${statusLabel(result.overall)}</span>
            </div>
          </article>
        `;
        continue;
      }

      const setMax = Math.max(result.chart.plannedSets || 0, result.chart.actualSets || 0, 1);
      const repMax = Math.max(result.chart.plannedRepsMax || 0, result.chart.actualReps || 0, 1);
      const repsMarkup = result.chart.repsDefined
        ? `
          <div class="metric-group">
            <div class="metric-top">
              <span>Reps target ${result.chart.plannedRepsMin}-${result.chart.plannedRepsMax}</span>
              <strong>${result.chart.actualReps !== null ? result.chart.actualReps : "-"}</strong>
            </div>
            <div class="print-bar-track ghost">
              <div class="print-bar planned" style="width:${(result.chart.plannedRepsMax / repMax) * 100}%"></div>
              <div class="print-bar actual" style="width:${((result.chart.actualReps || 0) / repMax) * 100}%"></div>
            </div>
          </div>
        `
        : `<p class="metric-note">Routine rep target not defined for this exercise.</p>`;

      workloadRows += `
        <article class="print-card print-compact-card">
          <div class="print-card-top">
            <div>
              <h3>${escapeHtml(item.name)}</h3>
            </div>
            <span class="badge ${statusClass(result.overall)}">${statusLabel(result.overall)}</span>
          </div>
          <div class="metric-group">
            <div class="metric-top">
              <span>Sets target ${result.chart.plannedSets}</span>
              <strong>${result.chart.actualSets !== null ? result.chart.actualSets : "-"}</strong>
            </div>
            <div class="print-bar-track ghost">
              <div class="print-bar planned" style="width:${(result.chart.plannedSets / setMax) * 100}%"></div>
              <div class="print-bar actual" style="width:${((result.chart.actualSets || 0) / setMax) * 100}%"></div>
            </div>
          </div>
          ${repsMarkup}
        </article>
      `;
    }

    const documentTitle = `${payload.owner || "Workout"}-${reportDay.day}-${formatDateToken(submission.submittedAt)}`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(documentTitle)}</title>
  <style>
    @page {
      margin: 0.55in;
    }

    :root {
      --ink: #12202d;
      --muted: #526779;
      --line: #d8e4ef;
      --paper: #ffffff;
      --bg: #f3f7fb;
      --accent: #46a6ff;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: "Trebuchet MS", "Segoe UI", sans-serif;
    }

    .page {
      max-width: 980px;
      margin: 0 auto;
      padding: 28px;
    }

    .hero {
      padding: 24px;
      border: 1px solid var(--line);
      border-radius: 24px;
      background: linear-gradient(180deg, #ffffff, #f9fbfe);
    }

    h1, h2, h3, p { margin-top: 0; }
    h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; }

    .eyebrow {
      color: var(--accent);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
    }

    .hero-meta,
    .metric-note,
    .print-card-top p,
    .print-detail-list {
      color: var(--muted);
    }

    section { margin-top: 24px; }
    .section-head { margin-bottom: 12px; }

    .print-card {
      margin-bottom: 14px;
      padding: 16px;
      border: 1px solid var(--line);
      border-radius: 18px;
      background: var(--paper);
      break-inside: avoid;
    }

    .print-compact-card { padding: 14px 16px; }

    .print-table {
      width: 100%;
      border-collapse: collapse;
    }

    .print-table th,
    .print-table td {
      padding: 10px 8px;
      border-bottom: 1px solid var(--line);
      text-align: left;
      vertical-align: top;
    }

    .print-table thead { background: #f6faff; }

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 12px;
      margin-bottom: 14px;
    }

    .summary-card {
      padding: 14px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--paper);
    }

    .summary-card strong {
      display: block;
      margin-top: 10px;
      font-size: 28px;
      font-family: Georgia, "Times New Roman", serif;
    }

    .badge {
      display: inline-block;
      padding: 6px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .matched { color: #1d6f44; background: rgba(60, 179, 113, 0.15); }
    .overdid { color: #8c3c31; background: rgba(207, 111, 95, 0.15); }
    .underdid { color: #8b6820; background: rgba(210, 161, 44, 0.16); }
    .mixed, .open, .incomplete { color: #466187; background: rgba(98, 130, 184, 0.15); }

    .print-card-top,
    .metric-top,
    .print-bar-label {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      align-items: flex-start;
    }

    .print-bar-row + .print-bar-row,
    .metric-group + .metric-group { margin-top: 12px; }

    .print-bar-track {
      position: relative;
      margin-top: 7px;
      height: 14px;
      border-radius: 999px;
      overflow: hidden;
      background: #edf3f9;
    }

    .print-bar-track.ghost { height: 16px; }

    .print-bar {
      height: 100%;
      border-radius: inherit;
    }

    .print-bar.planned {
      position: absolute;
      inset: 0 auto 0 0;
      background: rgba(70, 166, 255, 0.28);
    }

    .print-bar.actual {
      position: absolute;
      inset: 0 auto 0 0;
      background: linear-gradient(90deg, #46a6ff, #4dddf0);
    }

    .print-bar.matched { background: linear-gradient(90deg, #3cb371, #77daa1); }
    .print-bar.overdid { background: linear-gradient(90deg, #cf6f5f, #efaa9d); }
    .print-bar.underdid { background: linear-gradient(90deg, #d2a12c, #f0cd7c); }
    .print-bar.mixed { background: linear-gradient(90deg, #6282b8, #b9cdf2); }

    .legend {
      display: flex;
      gap: 16px;
      margin-top: 14px;
      color: var(--muted);
      font-size: 14px;
    }

    .legend span {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .swatch {
      width: 16px;
      height: 16px;
      border-radius: 999px;
      display: inline-block;
    }

    .swatch.planned { background: rgba(70, 166, 255, 0.28); }
    .swatch.actual { background: linear-gradient(90deg, #46a6ff, #4dddf0); }

    @media print {
      body { background: #ffffff; }
      .page { padding: 0; }
    }
  </style>
</head>
<body>
  <main class="page">
    <header class="hero">
      <p class="eyebrow">Workout Log Export</p>
      <h1>${escapeHtml(payload.title || "Workout Tracker Report")}</h1>
      <p><strong>${escapeHtml(payload.owner || "Workout User")}</strong></p>
      <p class="hero-meta">${escapeHtml(reportDay.day)} | ${escapeHtml(reportDay.focus)} | Submitted ${escapeHtml(formatDateTime(submission.submittedAt))}</p>
    </header>

    <section>
      <div class="section-head">
        <p class="eyebrow">Section One</p>
        <h2>Workouts</h2>
      </div>
      ${workoutSections}
    </section>

    <section>
      <div class="section-head">
        <p class="eyebrow">Section Two</p>
        <h2>Comparison</h2>
      </div>
      <div class="summary-grid">${summaryCards}</div>
      ${comparisonRows}
    </section>

    <section>
      <div class="section-head">
        <p class="eyebrow">Section Three</p>
        <h2>Visualization</h2>
      </div>
      <div class="print-card">${distributionRows}</div>
      ${workloadRows}
      <div class="legend">
        <span><i class="swatch planned"></i>Planned</span>
        <span><i class="swatch actual"></i>Actual</span>
      </div>
    </section>
  </main>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () {
        window.print();
      }, 250);
    });
  </script>
</body>
</html>`;
  }

  function exportSubmissionPdf(submission) {
    if (!submission) return;

    const reportWindow = window.open("", "_blank", "noopener,noreferrer");
    if (!reportWindow) {
      window.alert("Please allow pop-ups so the PDF export can open.");
      return;
    }

    reportWindow.document.open();
    reportWindow.document.write(buildPrintableHtml(submission));
    reportWindow.document.close();
  }

  function updateDraftFromInput(input) {
    const daySlug = input.dataset.day;
    const exerciseSlug = input.dataset.exercise;
    const field = input.dataset.field;
    if (!daySlug || !exerciseSlug || !field) return;

    const dayDraft = getDayDraft(daySlug);
    if (!dayDraft[exerciseSlug]) dayDraft[exerciseSlug] = {};
    dayDraft[exerciseSlug][field] = input.value;
  }

  function submitCurrentDay() {
    const day = currentDay();
    if (!day) return;

    const progress = buildDayProgress(day, getDayDraft(day.slug));
    if (!progress.allComplete) {
      renderSubmitPanel(day);
      return;
    }

    const submission = createSubmission(day);
    state.submissions.unshift(submission);
    state.activeSubmissionId = submission.id;
    saveState();
    renderDayHistory(day);
    renderSubmitPanel(day);
    renderComparison(day);
    renderVisualization(day);

    const comparisonSection = document.getElementById("tracker-comparison");
    if (comparisonSection && typeof comparisonSection.scrollIntoView === "function") {
      comparisonSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function rerender() {
    const day = currentDay();
    daySelect.value = day ? day.slug : "";
    resetButton.disabled = !day || isReadOnly;
    renderModeBanner();
    renderDaySummary(day);
    renderDayHistory(day);
    renderWorkoutInputs(day);
    renderSubmitPanel(day);
    renderComparison(day);
    renderVisualization(day);
  }

  daySelect.addEventListener("change", () => {
    state.selectedDay = daySelect.value;
    saveState();
    rerender();
  });

  resetButton.addEventListener("click", () => {
    if (isReadOnly) return;
    const day = currentDay();
    if (!day) return;
    const activeSubmission = currentSubmission(day);

    const shouldClear = window.confirm(`Clear the saved draft and submitted entries for ${day.day}?`);
    if (!shouldClear) return;

    delete state.drafts[day.slug];
    state.submissions = state.submissions.filter((submission) => submission.daySlug !== day.slug);
    if (activeSubmission) state.activeSubmissionId = "";

    saveState();
    rerender();
  });

  document.addEventListener("input", (event) => {
    if (isReadOnly) return;
    const input = event.target.closest(".tracker-log-input");
    if (!input) return;

    updateDraftFromInput(input);
    saveState();

    const day = currentDay();
    if (!day || input.dataset.day !== day.slug) return;

    renderSubmitPanel(day);
    renderComparison(day);
    renderVisualization(day);
  });

  document.addEventListener("change", (event) => {
    if (isReadOnly) return;
    const input = event.target.closest(".tracker-log-input");
    if (!input) return;

    updateDraftFromInput(input);
    saveState();

    const day = currentDay();
    if (!day || input.dataset.day !== day.slug) return;

    renderSubmitPanel(day);
    renderComparison(day);
    renderVisualization(day);
  });

  document.addEventListener("click", (event) => {
    const submitTrigger = event.target.closest("[data-submit-report]");
    if (submitTrigger) {
      if (isReadOnly) return;
      submitCurrentDay();
      return;
    }

    const viewTrigger = event.target.closest(".tracker-view-report");
    if (viewTrigger) {
      const submissionId = viewTrigger.dataset.submissionId;
      if (!submissionId) return;

      state.activeSubmissionId = submissionId;
      saveState();

      const day = currentDay();
      renderDayHistory(day);
      renderSubmitPanel(day);
      renderComparison(day);
      renderVisualization(day);
      return;
    }

    const exportTrigger = event.target.closest(".tracker-export-submission");
    if (exportTrigger) {
      if (isReadOnly) return;
      const submissionId = exportTrigger.dataset.submissionId;
      if (!submissionId) return;

      const submission = findSubmission(submissionId);
      if (!submission) return;
      exportSubmissionPdf(submission);
    }
  });

  if (!dayMap.has(state.selectedDay)) {
    state.selectedDay = "";
  }

  rerender();
})();
