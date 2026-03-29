/**
 * dashboard.js
 * All DOM updates for the redesigned three-column layout.
 */

const Dashboard = (() => {

  // ─── Stat Rows (left column) ──────────────────────────────

  function updateStatCards(entry, score) {
    const color = AIEngine.scoreColor(score);
    const label = AIEngine.scoreLabel(score);

    // Screen time
    const stC = entry.screenTime > 6 ? 'red' : entry.screenTime > 4 ? 'yellow' : 'green';
    setStatRow({
      valueId:'todayScreenTime', subId:'todayScreenTimeSub',
      barId:'screenTimeBar', badgeId:'screenTimeBadge',
      value:entry.screenTime, color:stC,
      pct:Math.min((entry.screenTime/14)*100,100),
      sub: entry.screenTime > 6 ? 'Above healthy limit' : entry.screenTime > 4 ? 'Moderate usage' : 'Healthy range',
      badge: entry.screenTime > 6 ? 'High' : entry.screenTime > 4 ? 'Moderate' : 'Good',
    });

    // Sleep
    const slC = entry.sleepTime < 6 ? 'red' : entry.sleepTime < 7 ? 'yellow' : 'green';
    setStatRow({
      valueId:'todaySleep', subId:'todaySleepSub',
      barId:'sleepBar', badgeId:'sleepBadge',
      value:entry.sleepTime, color:slC,
      pct:Math.min((entry.sleepTime/10)*100,100),
      sub: entry.sleepTime < 6 ? 'Critically low' : entry.sleepTime < 7 ? 'Below optimal' : 'Well rested',
      badge: entry.sleepTime < 6 ? 'Low' : entry.sleepTime < 7 ? 'Fair' : 'Good',
    });

    // Late night
    const lnC = entry.lateNightUsage >= 2 ? 'red' : entry.lateNightUsage >= 1 ? 'yellow' : 'green';
    setStatRow({
      valueId:'todayLateNight', subId:'todayLateNightSub',
      barId:'lateNightBar', badgeId:'lateNightBadge',
      value:entry.lateNightUsage, color:lnC,
      pct:Math.min((entry.lateNightUsage/5)*100,100),
      sub: entry.lateNightUsage >= 2 ? 'Disrupting sleep' : entry.lateNightUsage >= 1 ? 'Mild disruption' : 'Minimal impact',
      badge: entry.lateNightUsage >= 2 ? 'High' : entry.lateNightUsage >= 1 ? 'Moderate' : 'Low',
    });

    // Score ring
    updateScoreRing(score, color, label);
  }

  function setStatRow({ valueId, subId, barId, badgeId, value, color, pct, sub, badge }) {
    const valEl = document.getElementById(valueId);
    valEl.textContent = value;
    valEl.className = `stat-row-value color-${color}`;

    setText(subId, sub);

    requestAnimationFrame(() => {
      const bar = document.getElementById(barId);
      bar.style.width = `${pct}%`;
      bar.className = `mini-bar bar-${color}`;
    });

    const badgeEl = document.getElementById(badgeId);
    badgeEl.textContent = badge;
    badgeEl.className = `stat-row-badge badge-${color} show`;
  }

  function updateScoreRing(score, color, label) {
    const circumference = 251.2;
    const offset = circumference - (score / 10) * circumference;
    const strokeMap = { green:'#34d399', yellow:'#fbbf24', red:'#f87171' };
    const glowMap   = { green:'rgba(52,211,153,.5)', yellow:'rgba(251,191,36,.5)', red:'rgba(248,113,113,.5)' };

    requestAnimationFrame(() => {
      const ring = document.getElementById('ringFill');
      ring.style.strokeDashoffset = offset;
      ring.style.stroke  = strokeMap[color];
      ring.style.filter  = `drop-shadow(0 0 5px ${glowMap[color]})`;
    });

    document.getElementById('ringValue').textContent = score.toFixed(1);
    document.getElementById('ringLabel').textContent = label;

    const sub = score <= 3.5 ? 'Keep it up' : score <= 6.5 ? 'Room to improve' : 'Needs attention';
    setText('scoreSub', `${label} · ${sub}`);

    const badge = document.getElementById('scoreBadge');
    badge.textContent = label;
    badge.className = `stat-row-badge badge-${color} show`;
  }

  // ─── Header Quick-Stats ───────────────────────────────────

  function updateHeroBar(history, patterns, trend) {
    if (history.length < 2) return;

    const avg7 = patterns.avgScreen7 || 0;
    const avgEl = document.querySelector('#hstatAvg .hstat-val');
    if (avgEl) {
      avgEl.textContent = `${avg7}h`;
      avgEl.className = `hstat-val color-${avg7 > 6 ? 'red' : avg7 > 4 ? 'yellow' : 'green'}`;
    }

    const daysEl = document.querySelector('#hstatDays .hstat-val');
    if (daysEl) daysEl.textContent = history.length;

    const trendEl = document.querySelector('#hstatTrend .hstat-val');
    if (trendEl) {
      if (Math.abs(trend) < 0.2) {
        trendEl.textContent = '→ Stable';
        trendEl.className = 'hstat-val color-green';
      } else if (trend > 0) {
        trendEl.textContent = `↑ +${Math.abs(trend).toFixed(1)}h/d`;
        trendEl.className = `hstat-val color-${trend > 1 ? 'red' : 'yellow'}`;
      } else {
        trendEl.textContent = `↓ ${Math.abs(trend).toFixed(1)}h/d`;
        trendEl.className = 'hstat-val color-green';
      }
    }
  }

  // ─── AI Insights ──────────────────────────────────────────

  function updateInsights(insights, score, patterns = {}) {
    const container = document.getElementById('aiInsights');
    container.innerHTML = '';

    insights.forEach(({ icon, title, text, suggestion, type }, i) => {
      const div = document.createElement('div');
      div.className = `insight-item ${type}`;
      div.style.animationDelay = `${i * 55}ms`;

      const suggHTML = suggestion
        ? `<div class="insight-suggestion">💡 ${suggestion}</div>` : '';

      div.innerHTML = `
        <span class="insight-icon">${icon}</span>
        <div class="insight-body">
          <div class="insight-title">${title}</div>
          <div class="insight-text">${text}</div>
          ${suggHTML}
        </div>`;
      container.appendChild(div);
    });

    const msg = AIEngine.getMotivationalMessage(score, patterns);
    const msgEl = document.getElementById('motivationalMsg');
    msgEl.textContent = msg;
    msgEl.style.display = 'block';
  }

  // ─── History Table ────────────────────────────────────────

  function updateHistoryTable(history) {
    const tbody = document.getElementById('historyBody');
    tbody.innerHTML = '';

    if (!history.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="placeholder-text">No entries yet.</td></tr>';
      return;
    }

    [...history].reverse().forEach((entry, i) => {
      const color = AIEngine.scoreColor(entry.score);
      const label = AIEngine.scoreLabel(entry.score);
      const stC = entry.screenTime > 6 ? 'red' : entry.screenTime > 4 ? 'yellow' : 'green';
      const slC = entry.sleepTime < 6 ? 'red' : entry.sleepTime < 7 ? 'yellow' : 'green';
      const lnC = entry.lateNightUsage >= 2 ? 'red' : entry.lateNightUsage >= 1 ? 'yellow' : 'green';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${formatDate(entry.date)}</td>
        <td class="color-${stC}">${entry.screenTime}h</td>
        <td class="color-${slC}">${entry.sleepTime}h</td>
        <td class="color-${lnC}">${entry.lateNightUsage}h</td>
        <td class="color-${color}" style="font-weight:700">${entry.score.toFixed(1)}</td>
        <td><span class="status-pill status-${color}">${label}</span></td>`;
      tbody.appendChild(tr);
    });
  }

  // ─── Streak Badge (header) ────────────────────────────────

  function updateStreakBadge(streak) {
    const badge = document.getElementById('streakBadge');
    if (streak >= 2) {
      badge.textContent = `🔥 ${streak}-day streak`;
      badge.style.display = 'inline-flex';
    } else {
      badge.style.display = 'none';
    }
  }

  // ─── Rewards Panel ────────────────────────────────────────

  function updateRewards(state, history) {
    const level     = Rewards.getLevel(state.points);
    const nextLevel = Rewards.getNextLevel(state.points);
    const progress  = Rewards.getLevelProgress(state.points);
    const badges    = Rewards.getAllBadges(state, history);

    // Points badge
    setText('rewardPtsBadge', `${state.points} pts`);

    // Level
    setText('levelIcon', level.icon);
    setText('levelName', level.label);
    document.getElementById('levelIcon').style.filter = `drop-shadow(0 0 7px ${level.color})`;

    if (nextLevel) {
      setText('levelPts', `${nextLevel.minPts - state.points} pts to ${nextLevel.label}`);
      setText('levelBarMin', level.minPts);
      setText('levelBarMax', nextLevel.minPts);
    } else {
      setText('levelPts', 'Max level reached!');
      setText('levelBarMin', '');
      setText('levelBarMax', '');
    }

    requestAnimationFrame(() => {
      const bar = document.getElementById('levelBar');
      bar.style.width = `${progress}%`;
      bar.style.background = `linear-gradient(90deg,${level.color},${level.color}bb)`;
      bar.style.boxShadow  = `0 0 8px ${level.color}55`;
    });

    // Streak
    setText('rewardStreak', state.streak);
    setText('streakBest', state.longestStreak);
    document.getElementById('streakFire').textContent =
      state.streak >= 7 ? '🔥🔥' : state.streak >= 2 ? '🔥' : '';

    const statusEl = document.getElementById('streakStatus');
    if (state.streak === 0) {
      statusEl.textContent = 'Log a healthy day (<6h) to start your streak';
      statusEl.className = 'streak-status color-muted';
    } else if (state.streak < 3) {
      statusEl.textContent = `${3 - state.streak} more day${3 - state.streak > 1 ? 's' : ''} to Starter badge`;
      statusEl.className = 'streak-status color-yellow';
    } else if (state.streak < 7) {
      statusEl.textContent = `${7 - state.streak} more day${7 - state.streak > 1 ? 's' : ''} to Discipline badge`;
      statusEl.className = 'streak-status color-accent';
    } else {
      statusEl.textContent = `${state.streak}-day streak — you're on fire!`;
      statusEl.className = 'streak-status color-green';
    }

    // Render full achievements section
    renderAchievements(badges, history);
  }

  /**
   * Render the full-width achievements section.
   * Splits badges into unlocked and locked, renders each as a rich card.
   */
  function renderAchievements(badges, history) {
    const unlocked = badges.filter(b => b.unlocked);
    const locked   = badges.filter(b => !b.unlocked);
    const total    = badges.length;
    const pct      = total ? Math.round((unlocked.length / total) * 100) : 0;

    // Summary
    setText('achEarned', unlocked.length);
    setText('achTotal', total);
    setText('achPct', `${pct}%`);

    // Overall bar
    requestAnimationFrame(() => {
      const bar = document.getElementById('achOverallBar');
      if (bar) bar.style.width = `${pct}%`;
    });

    // Section counts
    setText('unlockedCount', unlocked.length);
    setText('lockedCount', locked.length);

    // Unlocked grid
    const unlockedGrid = document.getElementById('unlockedBadgesGrid');
    const unlockedEmpty = document.getElementById('unlockedEmpty');
    unlockedGrid.innerHTML = '';

    if (unlocked.length === 0) {
      unlockedGrid.appendChild(createEmptyState('🔓', 'No badges earned yet. Log your first healthy day to get started!'));
    } else {
      unlocked.forEach((badge, i) => {
        const card = createBadgeCard(badge, true, i);
        unlockedGrid.appendChild(card);
      });
    }

    // Locked grid
    const lockedGrid = document.getElementById('lockedBadgesGrid');
    lockedGrid.innerHTML = '';
    locked.forEach((badge, i) => {
      const card = createBadgeCard(badge, false, i);
      lockedGrid.appendChild(card);
    });
  }

  /**
   * Build a rich badge card element.
   * @param {object}  badge    - badge def with unlocked, progressData
   * @param {boolean} unlocked
   * @param {number}  index    - for staggered animation delay
   */
  function createBadgeCard(badge, unlocked, index) {
    const card = document.createElement('div');
    card.className = `badge-card ${unlocked ? 'unlocked' : 'locked'}`;
    if (unlocked) {
      card.style.animationDelay = `${index * 60}ms`;
      card.style.borderColor = badge.color;
      card.style.background  = hexToRgba(badge.color, 0.06);
    }

    // Glow layer (unlocked only)
    const glowHTML = unlocked
      ? `<div class="badge-card-glow" style="background:radial-gradient(ellipse at 50% 0%,${hexToRgba(badge.color,.15)},transparent 70%)"></div>`
      : '';

    // Lock overlay (locked only)
    const lockHTML = !unlocked ? `<div class="badge-lock-overlay">🔒</div>` : '';

    // Icon wrapper
    const iconBg = unlocked
      ? `background:${hexToRgba(badge.color,.15)};box-shadow:0 0 16px ${hexToRgba(badge.color,.3)}`
      : 'background:rgba(255,255,255,.04)';

    // Category label
    const catLabel = badge.category
      ? `<span class="badge-card-category">${badge.category}</span>` : '';

    // Progress bar (locked only, if progressData available)
    let progressHTML = '';
    if (!unlocked && badge.progressData) {
      const { current, target, label } = badge.progressData;
      const pct = target > 0 ? Math.round((current / target) * 100) : 0;
      progressHTML = `
        <div class="badge-card-progress">
          <div class="badge-progress-bar-wrap">
            <div class="badge-progress-bar" style="width:${pct}%;background:${hexToRgba(badge.color,.5)}"></div>
          </div>
          <span class="badge-progress-label">${label}</span>
        </div>`;
    }

    // Tooltip
    const tooltipProgress = badge.progressData && !unlocked
      ? `<div class="tooltip-progress">Progress: ${badge.progressData.label}</div>` : '';
    const tooltipHTML = `
      <div class="badge-card-tooltip">
        <div class="tooltip-title">${badge.icon} ${badge.label}</div>
        <div class="tooltip-desc">${badge.desc}</div>
        ${tooltipProgress}
      </div>`;

    card.innerHTML = `
      ${glowHTML}
      ${lockHTML}
      <div class="badge-card-icon-wrap" style="${iconBg}">${badge.icon}</div>
      ${catLabel}
      <div class="badge-card-label">${badge.label}</div>
      <div class="badge-card-desc">${badge.desc}</div>
      ${progressHTML}
      ${tooltipHTML}`;

    return card;
  }

  function createEmptyState(icon, text) {
    const div = document.createElement('div');
    div.className = 'badges-empty-state';
    div.innerHTML = `<span>${icon}</span><p>${text}</p>`;
    return div;
  }

  // ─── Reward Feedback ──────────────────────────────────────

  function showRewardFeedback({ pointsEarned, newBadges, levelUp, newLevel, rule }) {
    if (pointsEarned > 0) {
      showToast(`${rule.label} — ${pointsEarned >= 10 ? 'Great job! ' : ''}Keep it up 💪`, 2600);
    }
    newBadges.forEach((badge, i) => setTimeout(() => showBadgePopup(badge), i * 1200));
    if (levelUp) setTimeout(() => showLevelUpPopup(newLevel), newBadges.length * 1200 + 400);
  }

  function showBadgePopup(badge) {
    const popup = document.createElement('div');
    popup.className = 'reward-popup';
    popup.innerHTML = `
      <div class="rp-glow" style="background:${hexToRgba(badge.color,.08)};border-color:${hexToRgba(badge.color,.3)}"></div>
      <div class="rp-icon">${badge.icon}</div>
      <div class="rp-title">Badge Unlocked!</div>
      <div class="rp-name" style="color:${badge.color}">${badge.label}</div>
      <div class="rp-desc">${badge.desc}</div>`;
    document.body.appendChild(popup);
    setTimeout(() => popup.classList.add('visible'), 50);
    setTimeout(() => { popup.classList.remove('visible'); setTimeout(() => popup.remove(), 350); }, 3200);
  }

  function showLevelUpPopup(level) {
    const popup = document.createElement('div');
    popup.className = 'reward-popup';
    popup.innerHTML = `
      <div class="rp-glow" style="background:${hexToRgba(level.color,.08)};border-color:${hexToRgba(level.color,.3)}"></div>
      <div class="rp-icon">${level.icon}</div>
      <div class="rp-title">Level Up!</div>
      <div class="rp-name" style="color:${level.color}">${level.label}</div>
      <div class="rp-desc">You've reached a new level. Keep building those habits.</div>`;
    document.body.appendChild(popup);
    setTimeout(() => popup.classList.add('visible'), 50);
    setTimeout(() => { popup.classList.remove('visible'); setTimeout(() => popup.remove(), 350); }, 3500);
  }

  // ─── Toast ────────────────────────────────────────────────

  let toastTimer = null;
  function showToast(message, duration = 2800) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), duration);
  }

  // ─── Helpers ──────────────────────────────────────────────

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
  }

  function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1,3),16);
    const g = parseInt(hex.slice(3,5),16);
    const b = parseInt(hex.slice(5,7),16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  return {
    updateStatCards, updateHeroBar, updateInsights,
    updateHistoryTable, updateStreakBadge,
    updateRewards, showRewardFeedback, showToast,
  };

})();
