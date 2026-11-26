import './style.css';
import { HorrorGame } from './game.js';
import { TRANSLATIONS } from './i18n.js';

const game = new HorrorGame();

let selectedDiff = 'normal';

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateBestRecord() {
  const tr = TRANSLATIONS[game.lang];
  const val = parseFloat(localStorage.getItem(`ward09_best_${selectedDiff}`) || '0');
  const el = document.getElementById('best-record');
  if (el) {
    el.textContent = val > 0 ? tr.bestRecord(formatTime(val)) : tr.noRecord;
  }
}

function applyTranslations() {
  const tr = TRANSLATIONS[game.lang];
  document.documentElement.lang = game.lang === 'zh' ? 'zh-Hant' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (typeof tr[key] === 'string') {
      el.textContent = tr[key];
    }
  });
  updateBestRecord();
}

// Language toggle
document.getElementById('btn-lang').addEventListener('click', () => {
  game.lang = game.lang === 'zh' ? 'en' : 'zh';
  applyTranslations();
});

// Difficulty selection
document.querySelectorAll('.diff-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.diff-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedDiff = btn.getAttribute('data-diff') || 'normal';
    updateBestRecord();
  });
});

// Start Game
document.getElementById('btn-start').addEventListener('click', () => {
  game.audio.init();
  game.startGame(selectedDiff);
});

// Pause / Resume / Restart / Quit
document.getElementById('btn-pause').addEventListener('click', () => game.pauseGame());
document.getElementById('btn-resume').addEventListener('click', () => game.resumeGame());
document.getElementById('btn-restart-pause').addEventListener('click', () => game.startGame(selectedDiff));
document.getElementById('btn-quit').addEventListener('click', () => {
  game.returnToMenu();
  updateBestRecord();
});

// End Screen Buttons
document.getElementById('btn-play-again').addEventListener('click', () => game.startGame(selectedDiff));
document.getElementById('btn-end-menu').addEventListener('click', () => {
  game.returnToMenu();
  updateBestRecord();
});

// Note Reader close
document.getElementById('btn-close-note').addEventListener('click', () => game.closeNote());

// HUD Quick Buttons
document.getElementById('btn-map-toggle').addEventListener('click', () => game.toggleRadar());

const btnMute = document.getElementById('btn-mute');
const muteWaves = document.getElementById('mute-waves');
btnMute.addEventListener('click', () => {
  const next = !game.audio.muted;
  game.audio.setMuted(next);
  if (muteWaves) muteWaves.style.display = next ? 'none' : '';
  btnMute.style.opacity = next ? '0.5' : '1';
});

document.getElementById('btn-fullscreen').addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

// Settings
const optSens = document.getElementById('opt-sens');
const optSensVal = document.getElementById('opt-sens-val');
optSens.addEventListener('input', () => {
  const v = parseFloat(optSens.value);
  game.controls.sensitivity = v;
  optSensVal.textContent = `${v.toFixed(1)}x`;
});

document.getElementById('opt-quality').addEventListener('change', (e) => {
  game.applyQuality(e.target.value);
});

document.getElementById('opt-touch').addEventListener('change', (e) => {
  game.controls.setTouchMode(e.target.value);
});

// Initial i18n
applyTranslations();
