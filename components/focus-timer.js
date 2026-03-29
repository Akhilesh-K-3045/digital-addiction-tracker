/**
 * focus-timer.js
 * Pomodoro-style focus timer with SVG ring progress.
 */

const FocusTimer = (() => {

  let totalSeconds = 25 * 60;
  let remaining    = totalSeconds;
  let intervalId   = null;
  let running      = false;

  const CIRCUMFERENCE = 326.7; // 2π × r(52)

  const $ = id => document.getElementById(id);

  function formatTime(secs) {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function updateDisplay() {
    $('timerDisplay').textContent = formatTime(remaining);
    // Update ring: full = 0 offset, empty = full circumference
    const pct    = remaining / totalSeconds;
    const offset = CIRCUMFERENCE * (1 - pct);
    const ring   = $('timerRingFill');
    if (ring) ring.style.strokeDashoffset = offset;
  }

  function toggleTimer() {
    if (running) {
      clearInterval(intervalId);
      running = false;
      $('startTimer').textContent = 'Resume';
    } else {
      if (remaining === 0) return;
      running = true;
      $('startTimer').textContent = 'Pause';
      intervalId = setInterval(() => {
        remaining--;
        updateDisplay();
        if (remaining <= 0) {
          clearInterval(intervalId);
          running = false;
          $('startTimer').textContent = 'Start';
          onComplete();
        }
      }, 1000);
    }
  }

  function resetTimer() {
    clearInterval(intervalId);
    running = false;
    remaining = totalSeconds;
    $('startTimer').textContent = 'Start';
    updateDisplay();
  }

  function onComplete() {
    const display = $('timerDisplay');
    display.style.webkitTextFillColor = '#34d399';
    display.textContent = 'Done!';
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Focus session complete!', { body: 'Great work. Take a short break.' });
    }
    setTimeout(() => {
      display.style.webkitTextFillColor = '';
      updateDisplay();
    }, 3000);
  }

  function setPreset(minutes) {
    clearInterval(intervalId);
    running = false;
    totalSeconds = minutes * 60;
    remaining    = totalSeconds;
    $('startTimer').textContent = 'Start';
    // Update active preset button
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.minutes) === minutes);
    });
    updateDisplay();
  }

  function init() {
    $('focusModeBtn').addEventListener('click', () => {
      $('focusModal').classList.remove('hidden');
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
      }
    });

    $('closeFocusModal').addEventListener('click', () => $('focusModal').classList.add('hidden'));

    $('focusModal').addEventListener('click', e => {
      if (e.target === $('focusModal')) $('focusModal').classList.add('hidden');
    });

    $('startTimer').addEventListener('click', toggleTimer);
    $('resetTimer').addEventListener('click', resetTimer);

    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => setPreset(Number(btn.dataset.minutes)));
    });

    updateDisplay();
  }

  return { init };

})();
