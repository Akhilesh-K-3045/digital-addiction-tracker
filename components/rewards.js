/**
 * rewards.js
 * Gamification engine: points, levels, streaks, badges.
 *
 * Storage key: 'dat_rewards'
 * Shape: { points, streak, longestStreak, lastDate, unlockedBadges: [] }
 */

const Rewards = (() => {

  const STORAGE_KEY = 'dat_rewards';

  // ─── Config ───────────────────────────────────────────────

  /** Points awarded per entry based on screen time. */
  const POINT_RULES = [
    { maxHours: 4, points: 10, label: '+10 pts',  color: 'green' },
    { maxHours: 6, points: 5,  label: '+5 pts',   color: 'yellow' },
    { maxHours: Infinity, points: 0, label: '+0 pts', color: 'red' },
  ];

  /** Level thresholds — ordered ascending. */
  const LEVELS = [
    { id: 'beginner',    label: 'Beginner',    minPts: 0,   maxPts: 49,   icon: '🌱', color: '#6b7280' },
    { id: 'focused',     label: 'Focused',     minPts: 50,  maxPts: 149,  icon: '🎯', color: '#7c6fff' },
    { id: 'disciplined', label: 'Disciplined', minPts: 150, maxPts: 299,  icon: '⚡', color: '#fbbf24' },
    { id: 'master',      label: 'Master',      minPts: 300, maxPts: Infinity, icon: '👑', color: '#34d399' },
  ];

  /**
   * Badge definitions.
   * Each badge has an id, display info, a check() function,
   * and a progress() function that returns { current, target, label }
   * for locked badges to show how close the user is.
   */
  const BADGE_DEFS = [
    {
      id: 'starter',
      icon: '🌟',
      label: 'Starter',
      desc: 'Maintain a 2-day healthy streak',
      color: '#7c6fff',
      category: 'streak',
      check: (s) => s.streak >= 2,
      progress: (s, h) => ({ current: Math.min(s.streak, 2), target: 2, label: `${Math.min(s.streak,2)}/2 days` }),
    },
    {
      id: 'discipline',
      icon: '🏆',
      label: 'Discipline',
      desc: 'Maintain a 7-day healthy streak',
      color: '#fbbf24',
      category: 'streak',
      check: (s) => s.streak >= 7,
      progress: (s, h) => ({ current: Math.min(s.streak, 7), target: 7, label: `${Math.min(s.streak,7)}/7 days` }),
    },
    {
      id: 'sleep_hero',
      icon: '😴',
      label: 'Sleep Hero',
      desc: 'Log a day with zero late-night usage',
      color: '#34d399',
      category: 'sleep',
      check: (s, history) => {
        const last = history[history.length - 1];
        return last && last.lateNightUsage === 0;
      },
      progress: (s, h) => {
        const count = h.filter(e => e.lateNightUsage === 0).length;
        return { current: Math.min(count, 1), target: 1, label: count >= 1 ? 'Done!' : '0/1 days' };
      },
    },
    {
      id: 'early_bird',
      icon: '🌅',
      label: 'Early Bird',
      desc: 'Log 3 days with under 4 hours screen time',
      color: '#f59e0b',
      category: 'screen',
      check: (s, history) => history.filter(e => e.screenTime < 4).length >= 3,
      progress: (s, h) => {
        const count = h.filter(e => e.screenTime < 4).length;
        return { current: Math.min(count, 3), target: 3, label: `${Math.min(count,3)}/3 days` };
      },
    },
    {
      id: 'comeback',
      icon: '💪',
      label: 'Comeback',
      desc: 'Improve screen time after a high-usage day',
      color: '#f87171',
      category: 'screen',
      check: (s, history) => {
        if (history.length < 2) return false;
        const prev = history[history.length - 2];
        const last = history[history.length - 1];
        return prev.screenTime > 6 && last.screenTime < 6;
      },
      progress: (s, h) => {
        const done = h.length >= 2 && h[h.length-2].screenTime > 6 && h[h.length-1].screenTime < 6;
        return { current: done ? 1 : 0, target: 1, label: done ? 'Done!' : 'Log a recovery day' };
      },
    },
    {
      id: 'consistent',
      icon: '📅',
      label: 'Consistent',
      desc: 'Log 5 entries to build your baseline',
      color: '#a78bfa',
      category: 'tracking',
      check: (s, history) => history.length >= 5,
      progress: (s, h) => ({ current: Math.min(h.length, 5), target: 5, label: `${Math.min(h.length,5)}/5 entries` }),
    },
    {
      id: 'legend',
      icon: '🔥',
      label: 'Legend',
      desc: 'Achieve a 14-day healthy streak',
      color: '#ef4444',
      category: 'streak',
      check: (s) => s.longestStreak >= 14,
      progress: (s, h) => ({ current: Math.min(s.longestStreak, 14), target: 14, label: `${Math.min(s.longestStreak,14)}/14 days` }),
    },
    {
      id: 'mindful',
      icon: '🧘',
      label: 'Mindful',
      desc: 'Keep screen time under 6h for 5 days total',
      color: '#06b6d4',
      category: 'screen',
      check: (s, history) => history.filter(e => e.screenTime < 6).length >= 5,
      progress: (s, h) => {
        const count = h.filter(e => e.screenTime < 6).length;
        return { current: Math.min(count, 5), target: 5, label: `${Math.min(count,5)}/5 days` };
      },
    },
    {
      id: 'night_owl_free',
      icon: '🌙',
      label: 'Night Owl Free',
      desc: 'Log 3 days with zero late-night usage',
      color: '#818cf8',
      category: 'sleep',
      check: (s, history) => history.filter(e => e.lateNightUsage === 0).length >= 3,
      progress: (s, h) => {
        const count = h.filter(e => e.lateNightUsage === 0).length;
        return { current: Math.min(count, 3), target: 3, label: `${Math.min(count,3)}/3 days` };
      },
    },
    {
      id: 'well_rested',
      icon: '💤',
      label: 'Well Rested',
      desc: 'Log 3 days with 8+ hours of sleep',
      color: '#4ade80',
      category: 'sleep',
      check: (s, history) => history.filter(e => e.sleepTime >= 8).length >= 3,
      progress: (s, h) => {
        const count = h.filter(e => e.sleepTime >= 8).length;
        return { current: Math.min(count, 3), target: 3, label: `${Math.min(count,3)}/3 days` };
      },
    },
  ];

  // ─── State ────────────────────────────────────────────────

  /** Load rewards state from localStorage. */
  function load() {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : defaultState();
  }

  function defaultState() {
    return { points: 0, streak: 0, longestStreak: 0, lastDate: null, unlockedBadges: [] };
  }

  /** Persist rewards state. */
  function save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  // ─── Core Logic ───────────────────────────────────────────

  /**
   * Process a new entry: award points, update streak, check badges.
   * Returns { state, pointsEarned, newBadges, levelUp } for UI feedback.
   *
   * @param {object} entry   - the newly saved entry
   * @param {Array}  history - full history including the new entry
   * @returns {object}
   */
  function processEntry(entry, history) {
    const state    = load();
    const prevLevel = getLevel(state.points);

    // ── Points ──
    const rule        = POINT_RULES.find(r => entry.screenTime <= r.maxHours);
    const pointsEarned = rule.points;
    state.points      += pointsEarned;

    // ── Streak ──
    // A "healthy" day = screen time < 6h
    const isHealthy = entry.screenTime < 6;

    if (isHealthy) {
      // Check if this entry is consecutive with the last logged date
      if (state.lastDate && isConsecutiveDay(state.lastDate, entry.date)) {
        state.streak++;
      } else if (state.lastDate === entry.date) {
        // Re-logging same day — don't double-count streak
      } else {
        // Gap in days or first entry
        state.streak = 1;
      }
      state.longestStreak = Math.max(state.longestStreak, state.streak);
    } else {
      state.streak = 0; // reset on unhealthy day
    }

    state.lastDate = entry.date;

    // ── Badges ──
    const prevBadges = [...state.unlockedBadges];
    BADGE_DEFS.forEach(badge => {
      if (!state.unlockedBadges.includes(badge.id) && badge.check(state, history)) {
        state.unlockedBadges.push(badge.id);
      }
    });
    const newBadges = BADGE_DEFS.filter(b =>
      state.unlockedBadges.includes(b.id) && !prevBadges.includes(b.id)
    );

    // ── Level up? ──
    const newLevel = getLevel(state.points);
    const levelUp  = newLevel.id !== prevLevel.id;

    save(state);
    return { state, pointsEarned, newBadges, levelUp, newLevel, rule };
  }

  /**
   * Recompute rewards from scratch based on full history.
   * Used on initial load to keep rewards in sync with history.
   * @param {Array} history
   */
  function recomputeFromHistory(history) {
    // Reset and replay
    let state = defaultState();

    history.forEach((entry, i) => {
      const rule = POINT_RULES.find(r => entry.screenTime <= r.maxHours);
      state.points += rule.points;

      const isHealthy = entry.screenTime < 6;
      if (isHealthy) {
        const prev = history[i - 1];
        if (prev && isConsecutiveDay(prev.date, entry.date)) {
          state.streak++;
        } else {
          state.streak = 1;
        }
        state.longestStreak = Math.max(state.longestStreak, state.streak);
      } else {
        state.streak = 0;
      }
      state.lastDate = entry.date;

      // Check badges at each step
      BADGE_DEFS.forEach(badge => {
        if (!state.unlockedBadges.includes(badge.id) && badge.check(state, history.slice(0, i + 1))) {
          state.unlockedBadges.push(badge.id);
        }
      });
    });

    save(state);
    return state;
  }

  // ─── Queries ──────────────────────────────────────────────

  /** Get the current level object for a given points total. */
  function getLevel(points) {
    return [...LEVELS].reverse().find(l => points >= l.minPts) || LEVELS[0];
  }

  /** Get progress % toward next level (0–100). */
  function getLevelProgress(points) {
    const level = getLevel(points);
    if (level.maxPts === Infinity) return 100;
    const range    = level.maxPts - level.minPts + 1;
    const progress = points - level.minPts;
    return Math.min(Math.round((progress / range) * 100), 100);
  }

  /** Get next level object, or null if at max. */
  function getNextLevel(points) {
    const current = getLevel(points);
    const idx = LEVELS.findIndex(l => l.id === current.id);
    return LEVELS[idx + 1] || null;
  }

  /** Get all badge defs, each annotated with unlocked:bool and progressData. */
  function getAllBadges(state, history = []) {
    return BADGE_DEFS.map(b => ({
      ...b,
      unlocked: state.unlockedBadges.includes(b.id),
      progressData: b.progress ? b.progress(state, history) : null,
    }));
  }

  // ─── Helpers ──────────────────────────────────────────────

  /**
   * Returns true if dateB is exactly one calendar day after dateA.
   * Both are 'YYYY-MM-DD' strings.
   */
  function isConsecutiveDay(dateA, dateB) {
    const a = new Date(dateA + 'T00:00:00');
    const b = new Date(dateB + 'T00:00:00');
    const diff = (b - a) / (1000 * 60 * 60 * 24);
    return diff === 1;
  }

  // ─── Public API ───────────────────────────────────────────

  return {
    load,
    save,
    processEntry,
    recomputeFromHistory,
    getLevel,
    getLevelProgress,
    getNextLevel,
    getAllBadges,
    LEVELS,
    BADGE_DEFS,
    POINT_RULES,
  };

})();
