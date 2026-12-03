import './style.css';
import { HorrorGame } from './game.js';
import { TRANSLATIONS } from './i18n.js';

function storageGet(key, fallback = '') {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch (_) {
    return fallback;
  }
}

function storageSet(key, val) {
  try {
    localStorage.setItem(key, String(val));
  } catch (_) {}
}

const game = new HorrorGame();
if (import.meta.env.DEV) window.__wardTest = game;

let selectedDiff = 'normal';

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateBestRecord() {
  const tr = TRANSLATIONS[game.lang];
  const val = parseFloat(storageGet(`ward09_best_${selectedDiff}`, '0'));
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
  game.refreshLocale();
  updateBestRecord();
}

const savedLang = storageGet('ward09_lang');
if (savedLang === 'zh' || savedLang === 'en') {
  game.lang = savedLang;
}

document.getElementById('btn-lang').addEventListener('click', () => {
  game.lang = game.lang === 'zh' ? 'en' : 'zh';
  storageSet('ward09_lang', game.lang);
  applyTranslations();
});

const diffBtns = document.querySelectorAll('.diff-btn');
diffBtns.forEach((btn) => {
  btn.setAttribute('aria-pressed', String(btn.classList.contains('active')));
  btn.addEventListener('click', () => {
    diffBtns.forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
    selectedDiff = btn.getAttribute('data-diff') || 'normal';
    updateBestRecord();
  });
});

document.getElementById('btn-start').addEventListener('click', () => {
  game.audio.init();
  game.startGame(selectedDiff);
});

// Title screen Jumpscare Demo button
document.getElementById('btn-demo-scare').addEventListener('click', () => {
  game.playJumpscareDemo();
});

document.getElementById('btn-pause').addEventListener('click', () => game.pauseGame());
document.getElementById('btn-resume').addEventListener('click', () => game.resumeGame());
document.getElementById('btn-restart-pause').addEventListener('click', () => game.startGame(game.difficulty));
document.getElementById('btn-quit').addEventListener('click', () => {
  game.returnToMenu();
  updateBestRecord();
});

document.getElementById('btn-play-again').addEventListener('click', () => game.startGame(game.difficulty));
document.getElementById('btn-end-menu').addEventListener('click', () => {
  game.returnToMenu();
  updateBestRecord();
});

document.getElementById('btn-close-note').addEventListener('click', () => game.closeNote());
document.getElementById('btn-map-toggle').addEventListener('click', () => game.toggleRadar());

const btnMute = document.getElementById('btn-mute');
const muteWaves = document.getElementById('mute-waves');
function applyMuteUI(muted) {
  game.audio.setMuted(muted);
  if (muteWaves) muteWaves.style.display = muted ? 'none' : '';
  btnMute.style.opacity = muted ? '0.5' : '1';
  btnMute.setAttribute('aria-pressed', String(muted));
}
if (storageGet('ward09_muted') === '1') applyMuteUI(true);

btnMute.addEventListener('click', () => {
  const next = !game.audio.muted;
  applyMuteUI(next);
  storageSet('ward09_muted', next ? '1' : '0');
});

document.getElementById('btn-fullscreen').addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

const optSens = document.getElementById('opt-sens');
const optSensVal = document.getElementById('opt-sens-val');
const savedSens = parseFloat(storageGet('ward09_sens', '1.0'));
if (Number.isFinite(savedSens) && savedSens >= 0.4 && savedSens <= 2.2) {
  optSens.value = String(savedSens);
  game.controls.sensitivity = savedSens;
  optSensVal.textContent = `${savedSens.toFixed(1)}x`;
}
optSens.addEventListener('input', () => {
  const v = parseFloat(optSens.value);
  game.controls.sensitivity = v;
  optSensVal.textContent = `${v.toFixed(1)}x`;
  storageSet('ward09_sens', v);
});

const optQuality = document.getElementById('opt-quality');
const savedQuality = storageGet('ward09_quality');
if (savedQuality === 'high' || savedQuality === 'medium' || savedQuality === 'low') {
  optQuality.value = savedQuality;
  game.applyQuality(savedQuality);
}
optQuality.addEventListener('change', (e) => {
  game.applyQuality(e.target.value);
  storageSet('ward09_quality', e.target.value);
});

const optTouch = document.getElementById('opt-touch');
const savedTouch = storageGet('ward09_touch');
if (savedTouch === 'auto' || savedTouch === 'on' || savedTouch === 'off') {
  optTouch.value = savedTouch;
  game.controls.setTouchMode(savedTouch);
}
optTouch.addEventListener('change', (e) => {
  game.controls.setTouchMode(e.target.value);
  storageSet('ward09_touch', e.target.value);
});

applyTranslations();
