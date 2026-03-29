/**
 * app.js
 * Main application entry point.
 * Handles form submission, data persistence (localStorage),
 * and orchestrates all components.
 */

// =============================================
// SAMPLE DATA — pre-loaded for demo purposes
// Covers a realistic week: a rough patch mid-week, then recovery
// =============================================
const SAMPLE_DATA = [
  { date: '2026-03-22', screenTime: 5.0, sleepTime: 7.5, lateNightUsage: 0.5 },
  { date: '2026-03-23', screenTime: 7.5, sleepTime: 6.0, lateNightUsage: 2.0 },
  { date: '2026-03-24', screenTime: 9.0, sleepTime: 5.5, lateNightUsage: 2.5 },
  { date: '2026-03-25', screenTime: 8.0, sleepTime: 6.0, lateNightUsage: 1.5 },
  { date: '2026-03-26', screenTime: 6.5, sleepTime: 6.5, lateNightUsage: 1.0 },
  { date: '2026-03-27', screenTime: 4.0, sleepTime: 8.0, lateNightUsage: 0.0 },
  { date: '2026-03-28', screenTime: 3.5, sleepTime: 8.5, lateNightUsage: 0.0 },
];

// =============================================
// DATA LAYER — localStorage persistence
// =============================================

const STORAGE_KEY = 'dat_history';

/** Load history from localStorage, seed with sample data if empty. */
function loadHistory() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    return JSON.parse(raw);
  }
  // First run: seed with sample data (scores computed without trend for simplicity)
  const seeded = SAMPLE_DATA.map((entry, i, arr) => {
    const trend = AIEngine.detectTrend(arr.slice(0, i + 1));
    return { ...entry, score: AIEngine.calcScoreSimple(entry, trend) };
  });
  saveHistory(seeded);
  return seeded;
}

/** Persist history array to localStorage. */
function saveHistory(history) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}

/** Add or update an entry for a given date. */
function upsertEntry(history, newEntry) {
  const idx = history.findIndex(e => e.date === newEntry.date);
  if (idx >= 0) {
    history[idx] = newEntry; // overwrite existing date
  } else {
    history.push(newEntry);
    history.sort((a, b) => a.date.localeCompare(b.date)); // keep sorted
  }
  return history;
}

// =============================================
// FORM VALIDATION
// =============================================

/** Validate all form inputs. Returns true if valid. */
function validateForm() {
  let valid = true;

  const fields = [
    { id: 'screenTime',    errId: 'screenTimeError', min: 0, max: 24, label: 'Screen time' },
    { id: 'sleepTime',     errId: 'sleepTimeError',  min: 0, max: 24, label: 'Sleep time' },
    { id: 'lateNightUsage',errId: 'lateNightError',  min: 0, max: 6,  label: 'Late-night usage' },
  ];

  fields.forEach(({ id, errId, min, max, label }) => {
    const input = document.getElementById(id);
    const err   = document.getElementById(errId);
    const val   = parseFloat(input.value);

    if (input.value === '' || isNaN(val)) {
      err.textContent = `${label} is required.`;
      input.classList.add('invalid');
      valid = false;
    } else if (val < min || val > max) {
      err.textContent = `Must be between ${min} and ${max}.`;
      input.classList.add('invalid');
      valid = false;
    } else {
      err.textContent = '';
      input.classList.remove('invalid');
    }
  });

  // Date validation
  const dateInput = document.getElementById('logDate');
  const dateErr   = document.getElementById('logDateError');
  if (!dateInput.value) {
    dateErr.textContent = 'Please select a date.';
    dateInput.classList.add('invalid');
    valid = false;
  } else {
    dateErr.textContent = '';
    dateInput.classList.remove('invalid');
  }

  return valid;
}

// =============================================
// RENDER — update all UI components
// =============================================

/** Full UI refresh from current history state. */
function render(history) {
  if (!history.length) return;

  const latest   = history[history.length - 1];
  const trend    = AIEngine.detectTrend(history);
  const patterns = AIEngine.detectPatterns(history);

  Dashboard.updateStatCards(latest, latest.score);
  Dashboard.updateHeroBar(history, patterns, trend);

  const insights = AIEngine.generateInsights(latest, history);
  Dashboard.updateInsights(insights, latest.score, patterns);

  Dashboard.updateHistoryTable(history);
  Dashboard.updateStreakBadge(AIEngine.calcStreak(history));
  Charts.renderWeeklyChart(history);

  // Rewards panel — recompute from history on full render
  const rewardState = Rewards.recomputeFromHistory(history);
  Dashboard.updateRewards(rewardState, history);
}

// =============================================
// FORM SUBMISSION
// =============================================

document.getElementById('usageForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validateForm()) return;

  const entry = {
    date:           document.getElementById('logDate').value,
    screenTime:     parseFloat(document.getElementById('screenTime').value),
    sleepTime:      parseFloat(document.getElementById('sleepTime').value),
    lateNightUsage: parseFloat(document.getElementById('lateNightUsage').value),
  };

  // Compute score with trend context
  let history = loadHistory();
  const trend    = AIEngine.detectTrend(history);
  const patterns = AIEngine.detectPatterns(history);
  entry.score = AIEngine.calcScoreSimple(entry, trend);

  // Save
  history = upsertEntry(history, entry);
  saveHistory(history);

  // Process rewards for this entry (before full render so feedback fires)
  const rewardResult = Rewards.processEntry(entry, history);
  Dashboard.showRewardFeedback(rewardResult);

  // Full re-render
  render(history);

  // Reset form and show confirmation
  e.target.reset();
  setDefaultDate();

  // Points toast fires from showRewardFeedback; only show generic if 0 pts
  if (rewardResult.pointsEarned === 0) {
    Dashboard.showToast('Entry saved. Try to keep screen time under 6h for points 💡');
  }

  // Scroll to the top of the dashboard layout
  document.querySelector('.dashboard-layout').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

// Clear validation state on input
document.querySelectorAll('#usageForm input').forEach(input => {
  input.addEventListener('input', () => {
    input.classList.remove('invalid');
    const errId = input.id + 'Error';
    const errEl = document.getElementById(errId);
    if (errEl) errEl.textContent = '';
  });
});

// =============================================
// INIT
// =============================================

/** Set the date input to today by default. */
function setDefaultDate() {
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('logDate').value = today;
}

/** Bootstrap the app. */
function init() {
  // Version bump: clear old data format so new scoring seeds correctly
  const version = '4.0';
  if (localStorage.getItem('dat_version') !== version) {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('dat_rewards');
    localStorage.setItem('dat_version', version);
  }

  setDefaultDate();
  FocusTimer.init();

  const history = loadHistory();
  render(history);

  // Staggered entrance animation for cards
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        setTimeout(() => entry.target.classList.add('visible'), i * 80);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('[data-animate]').forEach(el => observer.observe(el));
}

// Run on DOM ready
document.addEventListener('DOMContentLoaded', init);
