/**
 * ai-engine.js
 * AI analysis engine: scoring, pattern detection, insight generation.
 *
 * Design goals:
 *  - Score is explainable (each factor contributes a visible amount)
 *  - Insights are contextual — they reference the user's actual numbers
 *  - Suggestions are specific and actionable, not generic platitudes
 *  - Tone is direct and human, like a knowledgeable friend, not a chatbot
 */

const AIEngine = (() => {

  // ─────────────────────────────────────────
  // SCORING
  // ─────────────────────────────────────────

  /**
   * Scoring thresholds — tuned to real-world research:
   *  - WHO recommends < 2h recreational screen time
   *  - Sleep Foundation recommends 7–9h sleep
   *  - Late-night blue light measurably delays melatonin by 1.5h
   */
  const THRESHOLDS = {
    screen: { healthy: 4, moderate: 6, high: 9, max: 14 },
    sleep:  { ideal: 8, minimum: 6, critical: 4 },
    late:   { low: 0.5, moderate: 1.5, high: 3, max: 5 },
  };

  /**
   * Calculate a detailed addiction score breakdown.
   * Returns both the total score (0–10) and per-factor contributions
   * so the UI can explain *why* the score is what it is.
   *
   * @param {object} entry  - { screenTime, sleepTime, lateNightUsage }
   * @param {number} trend  - avg daily change in screen time (from detectTrend)
   * @param {object} patterns - output of detectPatterns()
   * @returns {{ score: number, breakdown: object }}
   */
  function calcScore(entry, trend = 0, patterns = {}) {
    const { screenTime, sleepTime, lateNightUsage } = entry;

    // --- Factor 1: Screen time (0–4.0 pts) ---
    // Non-linear: mild overuse scores less than severe overuse
    let screenPts;
    if (screenTime <= THRESHOLDS.screen.healthy) {
      screenPts = (screenTime / THRESHOLDS.screen.healthy) * 1.0;
    } else if (screenTime <= THRESHOLDS.screen.moderate) {
      screenPts = 1.0 + ((screenTime - THRESHOLDS.screen.healthy) / 2) * 1.0;
    } else if (screenTime <= THRESHOLDS.screen.high) {
      screenPts = 2.0 + ((screenTime - THRESHOLDS.screen.moderate) / 3) * 1.5;
    } else {
      screenPts = 3.5 + Math.min((screenTime - THRESHOLDS.screen.high) / 5, 1) * 0.5;
    }
    screenPts = Math.min(screenPts, 4.0);

    // --- Factor 2: Late-night usage (0–3.0 pts) ---
    // Weighted heavily because it directly disrupts sleep architecture
    let latePts;
    if (lateNightUsage <= THRESHOLDS.late.low) {
      latePts = lateNightUsage * 0.4;
    } else if (lateNightUsage <= THRESHOLDS.late.moderate) {
      latePts = 0.2 + ((lateNightUsage - THRESHOLDS.late.low) * 0.8);
    } else {
      latePts = 1.2 + Math.min((lateNightUsage - THRESHOLDS.late.moderate) / THRESHOLDS.late.high, 1) * 1.8;
    }
    latePts = Math.min(latePts, 3.0);

    // --- Factor 3: Sleep deprivation (0–2.0 pts) ---
    // Sleep debt compounds — below 6h is exponentially worse
    let sleepPts;
    if (sleepTime >= THRESHOLDS.sleep.ideal) {
      sleepPts = 0;
    } else if (sleepTime >= THRESHOLDS.sleep.minimum) {
      sleepPts = ((THRESHOLDS.sleep.ideal - sleepTime) / 2) * 0.8;
    } else if (sleepTime >= THRESHOLDS.sleep.critical) {
      sleepPts = 0.8 + ((THRESHOLDS.sleep.minimum - sleepTime) / 2) * 1.2;
    } else {
      sleepPts = 2.0;
    }
    sleepPts = Math.min(sleepPts, 2.0);

    // --- Factor 4: Trend penalty (0–1.0 pts) ---
    // Escalating usage is a stronger signal than a single bad day
    const trendPts = Math.min(Math.max(trend / 2.5, 0), 1.0);

    // --- Bonus penalty: sleep-screen correlation ---
    // If both sleep is low AND screen time is high, they amplify each other
    const correlationBonus = (sleepTime < 6 && screenTime > 7) ? 0.5 : 0;

    const rawScore = screenPts + latePts + sleepPts + trendPts + correlationBonus;
    const score = Math.min(Math.round(rawScore * 10) / 10, 10.0);

    return {
      score,
      breakdown: {
        screenPts:   Math.round(screenPts * 10) / 10,
        latePts:     Math.round(latePts * 10) / 10,
        sleepPts:    Math.round(sleepPts * 10) / 10,
        trendPts:    Math.round(trendPts * 10) / 10,
        correlationBonus,
      }
    };
  }

  /**
   * Convenience wrapper — returns just the score number.
   * Used when breakdown isn't needed (e.g. seeding history).
   */
  function calcScoreSimple(entry, trend = 0) {
    return calcScore(entry, trend).score;
  }

  // ─────────────────────────────────────────
  // TREND & PATTERN DETECTION
  // ─────────────────────────────────────────

  /**
   * Detect average daily change in screen time over the last 7 days.
   * Positive = usage is growing, negative = improving.
   * @param {Array} history - sorted oldest→newest
   * @returns {number}
   */
  function detectTrend(history) {
    if (history.length < 2) return 0;
    const recent = history.slice(-7);
    let totalChange = 0;
    for (let i = 1; i < recent.length; i++) {
      totalChange += recent[i].screenTime - recent[i - 1].screenTime;
    }
    return totalChange / (recent.length - 1);
  }

  /**
   * Detect behavioral patterns across history.
   * Returns a rich object used to generate contextual insights.
   * @param {Array} history - sorted oldest→newest
   * @returns {object}
   */
  function detectPatterns(history) {
    if (history.length < 2) return {};

    const recent7 = history.slice(-7);
    const recent3 = history.slice(-3);

    // Average screen time over last 7 days
    const avgScreen7 = avg(recent7.map(e => e.screenTime));
    const avgSleep7  = avg(recent7.map(e => e.sleepTime));
    const avgLate7   = avg(recent7.map(e => e.lateNightUsage));

    // Worst day in last 7
    const worstDay = recent7.reduce((a, b) => a.screenTime > b.screenTime ? a : b);

    // Best day in last 7
    const bestDay = recent7.reduce((a, b) => a.screenTime < b.screenTime ? a : b);

    // Is usage consistently high? (all 3 recent days above 6h)
    const consistentlyHigh = recent3.length === 3 && recent3.every(e => e.screenTime > 6);

    // Is usage improving? (last 3 days all below 7-day average)
    const improving = recent3.length === 3 && recent3.every(e => e.screenTime < avgScreen7);

    // Sleep-screen correlation: does more screen time correlate with less sleep?
    const sleepScreenCorrelated = recent7.length >= 4 &&
      recent7.filter(e => e.screenTime > 6 && e.sleepTime < 7).length >= 3;

    // Late-night habit: 3+ days with late-night usage > 1h
    const lateNightHabit = recent7.filter(e => e.lateNightUsage > 1).length >= 3;

    // Recovery: was last week worse than this week?
    const recovering = history.length >= 10 &&
      avg(history.slice(-3).map(e => e.screenTime)) <
      avg(history.slice(-7, -3).map(e => e.screenTime)) - 0.5;

    // Volatility: big swings between days (std dev > 2)
    const stdDev = standardDev(recent7.map(e => e.screenTime));
    const volatile = stdDev > 2.0;

    return {
      avgScreen7: round1(avgScreen7),
      avgSleep7:  round1(avgSleep7),
      avgLate7:   round1(avgLate7),
      worstDay,
      bestDay,
      consistentlyHigh,
      improving,
      sleepScreenCorrelated,
      lateNightHabit,
      recovering,
      volatile,
      stdDev: round1(stdDev),
      daysTracked: history.length,
    };
  }

  // ─────────────────────────────────────────
  // INSIGHT GENERATION
  // ─────────────────────────────────────────

  /**
   * Generate contextual, human-like insights.
   * Each insight has: { icon, title, text, suggestion, type }
   *
   * Rules:
   *  - Reference actual numbers from the user's data
   *  - Vary language based on severity (not just thresholds)
   *  - Combine related signals (e.g. late night + low sleep = one insight)
   *  - Prioritize the most impactful insight first
   *  - Max 5 insights to avoid overwhelming the user
   *
   * @param {object} entry   - latest entry
   * @param {Array}  history - all entries
   * @returns {Array}
   */
  function generateInsights(entry, history) {
    const insights = [];
    const trend    = detectTrend(history);
    const patterns = detectPatterns(history);
    const { screenTime, sleepTime, lateNightUsage } = entry;
    const { score, breakdown } = calcScore(entry, trend, patterns);

    // ── 1. Screen time insight (always shown) ──
    if (screenTime > 9) {
      insights.push({
        icon: '🔴',
        title: 'Heavy screen use today',
        text: `${screenTime} hours is in the top tier of daily screen use. At this level, your prefrontal cortex — the part responsible for focus and decision-making — starts to fatigue noticeably. You're likely feeling mentally drained even if you don't realize it.`,
        suggestion: `Set a phone-down alarm for 8 PM tonight. Not a reminder — an actual alarm that signals "screens off." The first few nights feel uncomfortable, but that discomfort is the habit breaking.`,
        type: 'danger'
      });
    } else if (screenTime > 6) {
      const overBy = round1(screenTime - 6);
      insights.push({
        icon: '🟡',
        title: 'Screen time above healthy range',
        text: `You're ${overBy}h over the 6-hour daily threshold. That might not sound like much, but over a week that's an extra ${round1(overBy * 7)} hours — roughly a full workday lost to passive consumption.`,
        suggestion: `Try the "20-20-20" rule: every 20 minutes, look at something 20 feet away for 20 seconds. It breaks the hypnotic pull of screens and gives your brain micro-recovery windows.`,
        type: 'warning'
      });
    } else if (screenTime > 4) {
      insights.push({
        icon: '🟢',
        title: 'Screen time is manageable',
        text: `${screenTime} hours is reasonable, though there's room to tighten it. The key question isn't just how much — it's whether your usage was intentional or reactive (opening apps out of habit).`,
        suggestion: `Before picking up your phone tomorrow, pause for 3 seconds and ask: "What am I actually trying to do?" That tiny gap between impulse and action is where habits change.`,
        type: 'good'
      });
    } else {
      insights.push({
        icon: '✅',
        title: 'Excellent screen discipline today',
        text: `${screenTime} hours is genuinely low. Most people average 6–8 hours without realizing it. Whatever you did differently today — protect that.`,
        suggestion: patterns.daysTracked > 3
          ? `Your best day this week was ${patterns.bestDay?.screenTime}h. You're proving to yourself this is achievable.`
          : `Log a few more days and you'll start seeing your own patterns clearly.`,
        type: 'good'
      });
    }

    // ── 2. Sleep + late-night combined insight ──
    // These two are deeply linked — treat them as one signal
    const sleepIssue = sleepTime < 7;
    const lateIssue  = lateNightUsage >= 1;

    if (sleepIssue && lateIssue) {
      insights.push({
        icon: '🌙',
        title: 'Late-night usage is cutting into your sleep',
        text: `You used screens for ${lateNightUsage}h after 10 PM and only got ${sleepTime}h of sleep. These two aren't coincidental — late-night screen use delays sleep onset by 30–90 minutes on average. You're essentially borrowing sleep from tomorrow.`,
        suggestion: `Put your phone in a different room at 9:45 PM for the next 3 days. Not on silent — in another room. The physical distance removes the temptation entirely. Most people are surprised how quickly they fall asleep without it nearby.`,
        type: 'danger'
      });
    } else if (lateIssue) {
      insights.push({
        icon: '🌙',
        title: 'Late-night screen use detected',
        text: `${lateNightUsage}h after 10 PM is enough to suppress melatonin production. Even if you fall asleep fine, the quality of your deep sleep is reduced — which is why you might wake up feeling unrefreshed despite "enough" hours.`,
        suggestion: `Switch your phone to grayscale mode after 9 PM. Color is a huge part of what makes apps visually stimulating. Grayscale makes them noticeably less compelling.`,
        type: 'warning'
      });
    } else if (sleepIssue) {
      insights.push({
        icon: '😴',
        title: 'Sleep is below your optimal range',
        text: `${sleepTime}h of sleep means your brain didn't complete a full sleep cycle. The last 1–2 hours of sleep are when your brain consolidates memory and regulates emotional responses — skipping them makes you more impulsive and more likely to reach for your phone.`,
        suggestion: `Move your bedtime 20 minutes earlier tonight. Not an hour — just 20 minutes. Small shifts are sustainable; big ones aren't.`,
        type: 'warning'
      });
    } else if (sleepTime >= 8 && lateNightUsage <= 0.5) {
      insights.push({
        icon: '😴',
        title: 'Sleep hygiene is solid',
        text: `${sleepTime}h of sleep with minimal late-night usage is a strong foundation. Good sleep directly reduces compulsive phone checking — your brain isn't seeking dopamine to compensate for fatigue.`,
        suggestion: null,
        type: 'good'
      });
    }

    // ── 3. Trend / pattern insight ──
    if (patterns.consistentlyHigh) {
      insights.push({
        icon: '📈',
        title: 'High usage is becoming a pattern',
        text: `Your last 3 days have all been above 6 hours. When high usage repeats like this, it stops being a bad day and starts being a baseline. Your brain recalibrates what "normal" feels like — making it harder to cut back.`,
        suggestion: `Pick one specific app that's eating the most time and delete it for 48 hours. Not forever — just 48 hours. This breaks the automatic loop and gives you data on how much it was actually pulling you in.`,
        type: 'danger'
      });
    } else if (patterns.recovering) {
      insights.push({
        icon: '📉',
        title: 'You\'re in a recovery trend',
        text: `Your screen time this week is meaningfully lower than last week. That's not luck — that's a behavioral shift. The fact that you're tracking this is a big part of why it's working.`,
        suggestion: `Keep the streak going. The next milestone is 5 consecutive days under your average. You're close.`,
        type: 'good'
      });
    } else if (trend > 1.0) {
      const projectedWeekly = round1(patterns.avgScreen7 * 7);
      insights.push({
        icon: '📈',
        title: 'Usage is trending upward',
        text: `Screen time has been increasing by ~${round1(trend)}h per day this week. At this rate, you'd hit ${round1(patterns.avgScreen7 + trend * 3)}h/day by the end of next week. Weekly total is already around ${projectedWeekly}h.`,
        suggestion: `Set a daily screen time limit in your phone's settings — not as a hard block, but as a visible reminder. Seeing the number in real time changes behavior more than reviewing it later.`,
        type: 'warning'
      });
    } else if (patterns.improving) {
      insights.push({
        icon: '📉',
        title: 'Usage is improving this week',
        text: `Your last 3 days are all below your 7-day average of ${patterns.avgScreen7}h. That's a real signal — not just a quiet day.`,
        suggestion: `Note what's different about these days. Was it a schedule change? Leaving your phone in another room? Identifying the cause helps you replicate it.`,
        type: 'good'
      });
    }

    // ── 4. Sleep-screen correlation insight ──
    if (patterns.sleepScreenCorrelated && patterns.daysTracked >= 5) {
      insights.push({
        icon: '🔗',
        title: 'Your sleep and screen time are linked',
        text: `Looking at your history, on days when your screen time exceeds 6h, your sleep tends to drop below 7h. This isn't just correlation — high screen use delays sleep onset, and poor sleep increases the urge to use screens the next day. It's a loop.`,
        suggestion: `Break the loop at the sleep end, not the screen end. A consistent wake-up time (even on weekends) is the single most effective sleep intervention — it anchors your circadian rhythm regardless of when you fell asleep.`,
        type: 'warning'
      });
    }

    // ── 5. Late-night habit insight ──
    if (patterns.lateNightHabit && !insights.some(i => i.title.includes('Late-night'))) {
      insights.push({
        icon: '🌙',
        title: 'Late-night usage is a recurring habit',
        text: `You've had late-night screen use (>1h after 10 PM) on ${history.slice(-7).filter(e => e.lateNightUsage > 1).length} of the last 7 days. Habits this consistent are running on autopilot — you're probably not even deciding to do it.`,
        suggestion: `Create a physical "phone parking spot" outside your bedroom. A charging station in the hallway works well. The habit of plugging it in there before bed replaces the habit of bringing it to bed.`,
        type: 'warning'
      });
    }

    // ── 6. Volatile usage pattern ──
    if (patterns.volatile && patterns.daysTracked >= 5) {
      insights.push({
        icon: '📊',
        title: 'Your usage is highly inconsistent',
        text: `Your screen time swings by up to ${round1(patterns.stdDev * 2)}h between days. High variability often means usage is reactive — driven by mood, boredom, or stress rather than intention. The goal isn't just lower usage, it's more predictable usage.`,
        suggestion: `Try setting the same "screens off" time every night for a week — even on days when you've used your phone less. Consistency in the routine matters more than the exact number.`,
        type: 'warning'
      });
    }

    // ── 7. Score explanation insight (always last) ──
    insights.push(buildScoreExplanation(score, breakdown, entry, trend));

    // Cap at 5 insights — prioritize the most impactful ones
    // Score explanation always stays; trim from the middle if needed
    const scoreInsight = insights.pop();
    const trimmed = insights.slice(0, 4);
    trimmed.push(scoreInsight);

    return trimmed;
  }

  /**
   * Build a human-readable explanation of what's driving the addiction score.
   * This replaces the opaque "your score is X" with actual reasoning.
   */
  function buildScoreExplanation(score, breakdown, entry, trend) {
    const { screenPts, latePts, sleepPts, trendPts, correlationBonus } = breakdown;

    // Find the biggest contributor
    const factors = [
      { name: 'screen time', pts: screenPts, value: `${entry.screenTime}h` },
      { name: 'late-night usage', pts: latePts, value: `${entry.lateNightUsage}h after 10 PM` },
      { name: 'sleep deficit', pts: sleepPts, value: `only ${entry.sleepTime}h sleep` },
      { name: 'rising trend', pts: trendPts, value: `+${round1(trend)}h/day average increase` },
    ].filter(f => f.pts > 0).sort((a, b) => b.pts - a.pts);

    const topFactor = factors[0];
    const secondFactor = factors[1];

    let explanation;
    if (score <= 2) {
      explanation = `Your score of ${score} reflects a genuinely healthy day. All three key signals — screen time, sleep, and late-night usage — are within good ranges. Scores this low are harder to maintain than they look.`;
    } else if (score <= 4) {
      explanation = `Your score of ${score} is in the healthy-to-moderate range. The main contributor is ${topFactor?.name} (${topFactor?.value}), which added ${topFactor?.pts} of your ${score} points.`;
    } else if (score <= 6.5) {
      explanation = `Your score of ${score} puts you in the moderate zone. The two biggest drivers are ${topFactor?.name} (${topFactor?.value}) and ${secondFactor?.name || 'sleep quality'}, together accounting for most of the score. Neither alone would be alarming — the combination is what pushes it up.`;
    } else if (score <= 8.5) {
      explanation = `A score of ${score} is a clear signal that today's habits are working against you. ${topFactor?.name} is the dominant factor at ${topFactor?.pts} points. At this level, the effects on focus, mood, and sleep quality are measurable — not just theoretical.`;
    } else {
      explanation = `${score}/10 is in the high-risk range. Multiple factors are compounding: ${factors.slice(0, 3).map(f => f.name).join(', ')}. This isn't about one bad habit — it's about a pattern where each factor makes the others worse.`;
    }

    if (correlationBonus > 0) {
      explanation += ` There's also a compounding effect: low sleep combined with high screen time creates a feedback loop that adds ${correlationBonus} extra points to your score.`;
    }

    return {
      icon: '🧮',
      title: `Score breakdown: ${score}/10`,
      text: explanation,
      suggestion: score > 5
        ? `Focus on the single highest-impact change: ${topFactor?.name}. Fixing one thing consistently beats fixing everything inconsistently.`
        : null,
      type: score <= 3.5 ? 'good' : score <= 6.5 ? 'warning' : 'danger'
    };
  }

  // ─────────────────────────────────────────
  // MOTIVATIONAL MESSAGES
  // ─────────────────────────────────────────

  /**
   * Returns a contextual motivational message.
   * Messages are specific to the user's situation, not generic.
   * @param {number} score
   * @param {object} patterns - from detectPatterns()
   * @returns {string}
   */
  function getMotivationalMessage(score, patterns = {}) {
    // Context-specific messages take priority
    if (patterns.recovering) {
      return "You're already doing the hard part — you're changing. Most people never get this far.";
    }
    if (patterns.improving) {
      return "Three days of improvement in a row isn't a coincidence. It's a new direction.";
    }
    if (patterns.consistentlyHigh && score > 7) {
      return "The fact that you're still tracking on a hard week says something. Awareness during the struggle is how change actually starts.";
    }

    // Score-based fallbacks
    const pools = {
      good: [
        "You're building a relationship with your devices — not a dependency. That distinction matters more than any single day's numbers.",
        "Low screen time days feel unremarkable in the moment. They're not. They're the ones that compound into clarity.",
        "The goal isn't to use your phone less. It's to use it on your terms. Today, you did.",
      ],
      moderate: [
        "Tracking this honestly is already more than most people do. The data is only useful if you look at it without judgment.",
        "One focused hour beats three distracted ones. Tomorrow, try protecting just one hour of deep work before touching your phone.",
        "You're in the middle range — which means small adjustments have the biggest leverage. You don't need a dramatic change.",
      ],
      danger: [
        "It's not about willpower. Willpower is a finite resource. It's about designing your environment so the default behavior is the healthy one.",
        "Your attention is the product being sold by every app on your phone. Protecting it isn't antisocial — it's self-preservation.",
        "Hard days are data, not failure. What does today tell you about what needs to change tomorrow?",
      ]
    };

    const color = scoreColor(score);
    const pool  = pools[color === 'green' ? 'good' : color === 'yellow' ? 'moderate' : 'danger'];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ─────────────────────────────────────────
  // SCORE METADATA
  // ─────────────────────────────────────────

  /** Color class based on score. */
  function scoreColor(score) {
    if (score <= 3.5) return 'green';
    if (score <= 6.5) return 'yellow';
    return 'red';
  }

  /** Human-readable label based on score. */
  function scoreLabel(score) {
    if (score <= 2.0) return 'Excellent';
    if (score <= 3.5) return 'Healthy';
    if (score <= 5.0) return 'Moderate';
    if (score <= 6.5) return 'Elevated';
    if (score <= 8.0) return 'High Risk';
    return 'Critical';
  }

  /**
   * Calculate current streak of healthy days (score ≤ 3.5).
   * @param {Array} history - sorted oldest→newest
   * @returns {number}
   */
  function calcStreak(history) {
    if (!history.length) return 0;
    let streak = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].score <= 3.5) streak++;
      else break;
    }
    return streak;
  }

  // ─────────────────────────────────────────
  // MATH HELPERS
  // ─────────────────────────────────────────

  function avg(arr) {
    return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  }

  function standardDev(arr) {
    if (arr.length < 2) return 0;
    const mean = avg(arr);
    const variance = arr.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / arr.length;
    return Math.sqrt(variance);
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  // ─────────────────────────────────────────
  // PUBLIC API
  // ─────────────────────────────────────────

  return {
    calcScore,
    calcScoreSimple,
    detectTrend,
    detectPatterns,
    scoreColor,
    scoreLabel,
    generateInsights,
    getMotivationalMessage,
    calcStreak,
  };

})();
