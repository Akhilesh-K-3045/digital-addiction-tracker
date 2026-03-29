/**
 * charts.js
 * Manages the Chart.js weekly overview chart.
 * Renders screen time, sleep, and late-night usage for the last 7 days.
 */

const Charts = (() => {

  let chartInstance = null; // holds the Chart.js instance

  // Dataset config
  const DATASETS = [
    { key: 'screenTime', label: 'Screen Time', color: '#7c6fff', fill: true },
    { key: 'sleepTime',  label: 'Sleep',       color: '#34d399', fill: false },
    { key: 'lateNightUsage', label: 'Late Night', color: '#f87171', fill: false, dash: [5,4] },
  ];

  /**
   * Initialize or update the weekly chart.
   * @param {Array} history - all entries sorted oldest→newest
   */
  function renderWeeklyChart(history) {
    const ctx    = document.getElementById('weeklyChart').getContext('2d');
    const recent = history.slice(-7);

    const labels = recent.map(e => formatLabel(e.date));

    const datasets = DATASETS.map(({ key, label, color, fill, dash }) => ({
      label,
      data: recent.map(e => e[key]),
      borderColor: color,
      backgroundColor: fill ? hexAlpha(color, 0.12) : 'transparent',
      fill,
      tension: 0.4,
      borderWidth: 2,
      borderDash: dash || [],
      pointRadius: 4,
      pointHoverRadius: 6,
      pointBackgroundColor: color,
      pointBorderColor: 'transparent',
    }));

    const options = {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false }, // we render our own legend
        tooltip: {
          backgroundColor: '#111827',
          borderColor: 'rgba(255,255,255,0.08)',
          borderWidth: 1,
          titleColor: '#f0f2ff',
          bodyColor: '#6b7280',
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            label: ctx => `  ${ctx.dataset.label}: ${ctx.parsed.y}h`
          }
        }
      },
      scales: {
        x: {
          ticks: { color: '#6b7280', font: { size: 11, family: 'Inter' } },
          grid: { color: 'rgba(255,255,255,0.04)' },
          border: { color: 'rgba(255,255,255,0.06)' },
        },
        y: {
          min: 0, max: 14,
          ticks: { color: '#6b7280', font: { size: 11, family: 'Inter' }, stepSize: 2 },
          grid: { color: 'rgba(255,255,255,0.04)' },
          border: { color: 'rgba(255,255,255,0.06)' },
        }
      }
    };

    if (chartInstance) chartInstance.destroy();
    chartInstance = new Chart(ctx, { type: 'line', data: { labels, datasets }, options });

    // Render custom legend
    renderLegend();
  }

  /** Render the custom chart legend in the card header. */
  function renderLegend() {
    const el = document.getElementById('chartLegend');
    if (!el) return;
    el.innerHTML = DATASETS.map(({ label, color }) => `
      <div class="chart-legend-item">
        <span class="legend-dot" style="background:${color}"></span>
        ${label}
      </div>`).join('');
  }

  /** Convert hex color to rgba string. */
  function hexAlpha(hex, alpha) {
    const r = parseInt(hex.slice(1,3),16);
    const g = parseInt(hex.slice(3,5),16);
    const b = parseInt(hex.slice(5,7),16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  /**
   * Format a date string (YYYY-MM-DD) into a short label like "Mon 3/24".
   */
  function formatLabel(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    return `${days[d.getDay()]} ${d.getMonth()+1}/${d.getDate()}`;
  }

  return { renderWeeklyChart };

})();
