// ==========================================
// --- SIGNAL HOP GAME CORE MOTOR (VANILLA) ---
// ==========================================

// --- CanvasRenderingContext2D.roundRect Polyfill (Safari 15.4 / older browser fallback) ---
if (typeof CanvasRenderingContext2D.prototype.roundRect !== 'function') {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    if (typeof r === 'undefined') r = 0;
    if (typeof r === 'number') {
      r = { tl: r, tr: r, br: r, bl: r };
    } else if (Array.isArray(r)) {
      if (r.length === 1) {
        r = { tl: r[0], tr: r[0], br: r[0], bl: r[0] };
      } else if (r.length === 2) {
        r = { tl: r[0], tr: r[1], br: r[0], bl: r[1] };
      } else if (r.length === 4) {
        r = { tl: r[0], tr: r[1], br: r[2], bl: r[3] };
      } else {
        r = { tl: 0, tr: 0, br: 0, bl: 0 };
      }
    } else {
      const defaultRadius = { tl: 0, tr: 0, br: 0, bl: 0 };
      r = Object.assign(defaultRadius, r);
    }
    this.moveTo(x + r.tl, y);
    this.lineTo(x + w - r.tr, y);
    this.quadraticCurveTo(x + w, y, x + w, y + r.tr);
    this.lineTo(x + w, y + h - r.br);
    this.quadraticCurveTo(x + w, y + h, x + w - r.br, y + h);
    this.lineTo(x + r.bl, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - r.bl);
    this.lineTo(x, y + r.tl);
    this.quadraticCurveTo(x, y, x + r.tl, y);
  };
}

// --- Safe LocalStorage helper to prevent SecurityError in sandbox/iframe ---
const SafeStorage = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.warn("Storage read blocked:", e);
      return null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      console.warn("Storage write blocked:", e);
    }
  }
};

// --- MULTI-STAGE HIGH-FIDELITY PARALLAX ENVIRONMENTS ---
const bgStartingCity = new Image();
const bgAsteroidHit = new Image();
const bgCityOfDeath = new Image();

let imgsLoaded = {
  starting: false,
  asteroid: false,
  death: false
};

bgStartingCity.onload = () => { imgsLoaded.starting = true; console.log("startingcity.png loaded."); };
bgAsteroidHit.onload = () => { imgsLoaded.asteroid = true; console.log("astroidhit.png loaded."); };
bgCityOfDeath.onload = () => { imgsLoaded.death = true; console.log("cityofdeath.png loaded."); };

bgStartingCity.onerror = (e) => { console.warn("Failed to load startingcity.png", e); };
bgAsteroidHit.onerror = (e) => { console.warn("Failed to load astroidhit.png", e); };
bgCityOfDeath.onerror = (e) => { console.warn("Failed to load cityofdeath.png", e); };

bgStartingCity.src = './startingcity.png';
bgAsteroidHit.src = './astroidhit.png';
bgCityOfDeath.src = './cityofdeath.png';

// Phase progression banner tracking
let stageBannerShown = {
  asteroid: false,
  death: false
};

// --- SERVICE WORKER REGISTRATION (PWA) ---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => console.log('PWA Service Worker registered offline-ready.'))
      .catch(err => console.log('Service Worker registration failed:', err));
  });
}

// --- GAME CONSTANTS & SECTIONS ---
const CANVAS = document.getElementById('game-canvas');
const CTX = CANVAS.getContext('2d');

// UI Overlay Dom references
const SCREEN_START = document.getElementById('screen-start');
const SCREEN_GAMEOVER = document.getElementById('screen-gameover');
const SCREEN_PAUSED = document.getElementById('screen-paused');
const HUD_SCORE = document.getElementById('score-hud');
const HUD_BEST = document.getElementById('high-score-hud');
const HUD_MULTIPLIER = document.getElementById('multiplier-hud');
const GAMEOVER_SCORE = document.getElementById('gameover-score');
const GAMEOVER_BEST = document.getElementById('gameover-best');
const GAMEOVER_PERFECTS = document.getElementById('gameover-perfects');
const GAMEOVER_MOTIVATE = document.getElementById('gameover-motivational');

const BTN_START = document.getElementById('btn-start');
const BTN_RESTART = document.getElementById('btn-restart');
const BTN_RESUME = document.getElementById('btn-resume');
const BTN_PAUSE_HOME = document.getElementById('btn-pause-home');
const BTN_GAMEOVER_HOME = document.getElementById('btn-gameover-home');

const BTN_MUTE = document.getElementById('btn-mute');
const BTN_FULLSCREEN = document.getElementById('btn-fullscreen');
const BTN_SETTINGS = document.getElementById('btn-settings');
const MENU_SETTINGS = document.getElementById('settings-menu');
const CHK_CONTRAST = document.getElementById('chk-contrast');
const CHK_MOTION = document.getElementById('chk-motion');
const SVG_AUDIO_ON = document.getElementById('svg-audio-on');
const SVG_AUDIO_OFF = document.getElementById('svg-audio-off');
const BTN_RESET_BEST = document.getElementById('btn-reset-best');

// --- STATE MACHINE ---
const STATE_START = 'START';
const STATE_PLAYING = 'PLAYING';
const STATE_PAUSED = 'PAUSED';
const STATE_GAMEOVER = 'GAMEOVER';
let gameState = STATE_START;
let previewAnimFrameId = null;

// --- AUDIOPHONE SYNTH CONTEXT ---
let audioCtx = null;
let audioMuted = SafeStorage.getItem('signal_hop_muted') === 'true';

function initAudio() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    updateAudioMuteUI();
  } catch (err) {
    console.warn("AudioContext failed to initialize or resume:", err);
  }
}

function updateAudioMuteUI() {
  if (audioMuted) {
    SVG_AUDIO_ON.style.display = 'none';
    SVG_AUDIO_OFF.style.display = 'block';
  } else {
    SVG_AUDIO_ON.style.display = 'block';
    SVG_AUDIO_OFF.style.display = 'none';
  }
  SafeStorage.setItem('signal_hop_muted', audioMuted);
}

// Dynamic Sound Synthesizers
function playSynthJump() {
  if (audioMuted || !audioCtx) return;
  initAudio();
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.exponentialRampToValueAtTime(580, now + 0.15);
  
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
  
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  
  osc.start(now);
  osc.stop(now + 0.16);
}

function playSynthLanding() {
  if (audioMuted || !audioCtx) return;
  initAudio();
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  
  osc.type = 'sine';
  osc.frequency.setValueAtTime(95, now);
  osc.frequency.exponentialRampToValueAtTime(35, now + 0.08);
  
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.005, now + 0.08);
  
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  
  osc.start(now);
  osc.stop(now + 0.09);
}

function playSynthPerfectChime() {
  if (audioMuted || !audioCtx) return;
  initAudio();
  const now = audioCtx.currentTime;
  
  const playNote = (freq, delay) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + delay);
    gain.gain.setValueAtTime(0.08, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.25);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 0.26);
  };
  
  playNote(659.25, 0); // E5 Note
  playNote(830.61, 0.06); // G#5 Note (Beautiful high major third)
}

function playSynthReconnect() {
  if (audioMuted || !audioCtx) return;
  initAudio();
  const now = audioCtx.currentTime;
  
  const playTone = (freq, start, duration) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.05, now + start);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + start);
    osc.stop(now + start + duration + 0.02);
  };
  
  playTone(523.25, 0, 0.08);    // C5
  playTone(659.25, 0.06, 0.08);  // E5
  playTone(783.99, 0.12, 0.08);  // G5
  playTone(1046.50, 0.18, 0.22); // C6 (Sparkling crescendo!)
}

function playSynthGameOver() {
  if (audioMuted || !audioCtx) return;
  initAudio();
  const now = audioCtx.currentTime;
  
  const playTone = (freq, start, duration) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.07, now + start);
    gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + start);
    osc.stop(now + start + duration + 0.02);
  };
  
  playTone(392.00, 0, 0.14);   // G4
  playTone(349.23, 0.13, 0.14); // F4
  playTone(311.13, 0.26, 0.14);  // Eb4
  playTone(246.94, 0.39, 0.35); // B3 (retro crash)
}

// --- PROCEDURAL ANIMATED RED PANDA ENGINE ---
// Pre-rendering vector shapes on offscreen canvases for zero runtime asset loading overhead
const pandaCanvasRun = [];
const pandaCanvasJump = document.createElement('canvas');
const pandaCanvasFall = document.createElement('canvas');
const pandaWidth = 96;  // Render scale
const pandaHeight = 96;

function renderVectorPanda(ctx, frame, state) {
  ctx.clearRect(0, 0, pandaWidth, pandaHeight);
  


  // State specific adjustments
  let bob = 0;
  let legRotation = 0;
  let tailWiggle = 0;
  let eyesWorried = false;
  let hoodStretch = 0;

  if (state === 'run') {
    bob = Math.sin(frame * (Math.PI / 3)) * 3;
    legRotation = Math.sin(frame * (Math.PI / 3)) * 0.4;
    tailWiggle = Math.sin(frame * (Math.PI / 3)) * 0.15;
  } else if (state === 'jump') {
    bob = -4;
    legRotation = -0.5;
    tailWiggle = -0.3;
    hoodStretch = -2;
  } else if (state === 'fall') {
    bob = 3;
    legRotation = 0.8;
    tailWiggle = 0.5;
    eyesWorried = true;
    hoodStretch = 1;
  }

  ctx.save();
  ctx.translate(0, bob);

  // --- 1. Striped Fluffy Red Panda Tail ---
  ctx.save();
  ctx.translate(28, 64);
  ctx.rotate(-0.4 + tailWiggle);
  
  // Base orange tail
  ctx.fillStyle = '#ff6b2c';
  ctx.beginPath();
  ctx.ellipse(0, -16, 12, 28, -0.2, 0, Math.PI * 2);
  ctx.fill();
  
  // Cream stripes on tail
  ctx.fillStyle = '#f7f3ef';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(0, -28 + (i * 10), 11, 4, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  
  // Tail Tip
  ctx.fillStyle = '#1e1e1e';
  ctx.beginPath();
  ctx.ellipse(0, -40, 10, 6, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // --- 2. Black Hoodie Body ---
  ctx.fillStyle = '#1e1e1e';
  ctx.beginPath();
  ctx.ellipse(48, 64, 18, 20 + hoodStretch, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute tiny hoodie drawstrings
  ctx.strokeStyle = '#ff6b2c';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(44, 62);
  ctx.lineTo(40 + (eyesWorried ? 5 : 0), 72);
  ctx.moveTo(52, 62);
  ctx.lineTo(56 - (eyesWorried ? 5 : 0), 73);
  ctx.stroke();
  
  ctx.fillStyle = '#ff6b2c';
  ctx.beginPath();
  ctx.arc(40 + (eyesWorried ? 5 : 0), 73, 2.5, 0, Math.PI * 2);
  ctx.arc(56 - (eyesWorried ? 5 : 0), 74, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // --- 3. Red Panda Cute Head ---
  // Ears sticking out of hoodie
  // Left Ear
  ctx.save();
  ctx.translate(34, 32);
  ctx.rotate(-0.3);
  ctx.fillStyle = '#ff6b2c';
  ctx.beginPath();
  ctx.ellipse(0, 0, 8, 12, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.fillStyle = '#f7f3ef';
  ctx.beginPath();
  ctx.ellipse(0, 2, 4, 8, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.restore();

  // Right Ear
  ctx.save();
  ctx.translate(62, 32);
  ctx.rotate(0.3);
  ctx.fillStyle = '#ff6b2c';
  ctx.beginPath();
  ctx.ellipse(0, 0, 8, 12, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.fillStyle = '#f7f3ef';
  ctx.beginPath();
  ctx.ellipse(0, 2, 4, 8, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.restore();

  // Black Hood Frame outlining the head
  ctx.fillStyle = '#1e1e1e';
  ctx.beginPath();
  ctx.arc(48, 40, 21, 0, Math.PI * 2);
  ctx.fill();

  // Red Panda Face Base (Orange)
  ctx.fillStyle = '#ff6b2c';
  ctx.beginPath();
  ctx.ellipse(48, 42, 17, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // White cheek accents
  ctx.fillStyle = '#f7f3ef';
  ctx.beginPath();
  ctx.ellipse(36, 47, 6, 7, 0.4, 0, Math.PI*2);
  ctx.ellipse(60, 47, 6, 7, -0.4, 0, Math.PI*2);
  ctx.fill();

  // Small cute snout
  ctx.fillStyle = '#f7f3ef';
  ctx.beginPath();
  ctx.ellipse(48, 48, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  
  // Nose
  ctx.fillStyle = '#1e1e1e';
  ctx.beginPath();
  ctx.arc(48, 46.5, 2, 0, Math.PI * 2);
  ctx.fill();

  // --- 4. Sleek Sunglasses ---
  if (!eyesWorried) {
    // Modern cool black shades
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    // Left lens
    ctx.ellipse(40, 41, 6, 4.5, 0.1, 0, Math.PI*2);
    // Right lens
    ctx.ellipse(56, 41, 6, 4.5, -0.1, 0, Math.PI*2);
    ctx.fill();
    
    // Glasses connection bridge
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(42, 39);
    ctx.lineTo(54, 39);
    ctx.stroke();

    // White diagonal shine across glasses
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(37, 43);
    ctx.lineTo(42, 38);
    ctx.moveTo(53, 43);
    ctx.lineTo(58, 38);
    ctx.stroke();
  } else {
    // Worried/Dizzy cross eyes (Game Over)
    ctx.strokeStyle = '#1e1e1e';
    ctx.lineWidth = 2.5;
    // Left Eye Cross
    ctx.beginPath();
    ctx.moveTo(37, 38); ctx.lineTo(43, 44);
    ctx.moveTo(43, 38); ctx.lineTo(37, 44);
    // Right Eye Cross
    ctx.moveTo(53, 38); ctx.lineTo(59, 44);
    ctx.moveTo(59, 38); ctx.lineTo(53, 44);
    ctx.stroke();

    // Slanted sunglasses hanging on head
    ctx.save();
    ctx.translate(48, 29);
    ctx.rotate(-0.25);
    ctx.fillStyle = 'rgba(17, 17, 17, 0.9)';
    ctx.beginPath();
    ctx.ellipse(-8, 0, 6, 4.5, 0.1, 0, Math.PI*2);
    ctx.ellipse(8, 0, 6, 4.5, -0.1, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -2); ctx.lineTo(8, -2);
    ctx.stroke();
    ctx.restore();
  }

  // --- 5. Running / Jumping Paws ---
  ctx.fillStyle = '#1e1e1e';
  if (state === 'run') {
    // Front Paw Swing
    ctx.save();
    ctx.translate(56, 75);
    ctx.rotate(legRotation);
    ctx.beginPath();
    ctx.ellipse(0, 5, 4.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Back Paw Swing
    ctx.save();
    ctx.translate(40, 75);
    ctx.rotate(-legRotation);
    ctx.beginPath();
    ctx.ellipse(0, 5, 4.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // JUMPING / AIRBORNE state (Tucked paws)
    ctx.beginPath();
    ctx.ellipse(40, 78, 5, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(56, 78, 5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore(); // end bobbing
}

function initProceduralAssets() {
  // 1. Generate Running frames (6 frames for loop)
  for (let i = 0; i < 6; i++) {
    const offCanvas = document.createElement('canvas');
    offCanvas.width = pandaWidth;
    offCanvas.height = pandaHeight;
    const offCtx = offCanvas.getContext('2d');
    renderVectorPanda(offCtx, i, 'run');
    pandaCanvasRun.push(offCanvas);
  }

  // 2. Generate Jumping frame
  pandaCanvasJump.width = pandaWidth;
  pandaCanvasJump.height = pandaHeight;
  renderVectorPanda(pandaCanvasJump.getContext('2d'), 0, 'jump');

  // 3. Generate Falling/Crash frame
  pandaCanvasFall.width = pandaWidth;
  pandaCanvasFall.height = pandaHeight;
  renderVectorPanda(pandaCanvasFall.getContext('2d'), 0, 'fall');

  // Start Screen Preview Canvas renderer
  const prevCanvas = document.getElementById('mascot-preview-canvas');
  if (!prevCanvas) return;
  const prevCtx = prevCanvas.getContext('2d');
  let prevFrame = 0;
  
  window.runPreviewAnim = function() {
    if (gameState !== STATE_START) {
      previewAnimFrameId = null;
      return;
    }
    prevCtx.clearRect(0, 0, 120, 120);
    // Draw centered and scaled
    prevCtx.drawImage(pandaCanvasRun[Math.floor(prevFrame) % 6], 12, 12, 96, 96);
    prevFrame += 0.15;
    previewAnimFrameId = requestAnimationFrame(window.runPreviewAnim);
  };
  window.runPreviewAnim();
}

// Call sprite generation immediately
initProceduralAssets();


// ==========================================
// --- GAME ENGINE LOGIC & SYSTEMS ---
// ==========================================

// --- ACCESSIBILITY AND CONFIG GLOBALS ---
let highContrastMode = false;
let reducedMotionMode = false;
let performanceMode = 'high'; // 'high' or 'low' (throttles performance under low FPS)

// Responsive sizing logic
let viewW = window.innerWidth;
let viewH = window.innerHeight;
let scaleRatio = 1;

function resizeCanvas() {
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  
  // Calculate high pixel ratio sharp back-buffers
  const dpr = window.devicePixelRatio || 1;
  CANVAS.width = viewW * dpr;
  CANVAS.height = viewH * dpr;
  
  CTX.scale(dpr, dpr);
  
  // Set uniform scale factors
  scaleRatio = Math.min(viewH / 640, 1.2); // Cap scaling
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// --- GAME VARIABLES ---
let score = 0;
let maxDistanceTraveled = 0; // Tracks maximum forward progress in current run
let jumpKeyPressed = false;
let bestScore = parseInt(SafeStorage.getItem('signal_hop_best') || '0') || 0;
let perfectJumpsCount = 0;
let comboMultiplier = 1;
let scoreMultiplierTimer = 0; // Combo display animations

let difficultyLevel = 1;
let gameSpeed = 7.5; // Fast, flowing base speed
let baseGravity = 0.44; // Balanced, responsive baseline gravity
let maxGameSpeed = 18;
let momentumSpeedBoost = 0; // Kinetic momentum carried between jumps

// Manual movement inputs
let keyMoveLeft = false;
let keyMoveRight = false;

// Cinematic Camera coordinates
let cameraX = 0;
let targetCameraX = 0;

// Stabilized Air Control limits
const minAirVelocity = 0.0;
const maxAirVelocity = 3.8;

// Platform generation parameters (Increased gaps to match the smart new long jump physics!)
let minPlatformGap = 260;
let maxPlatformGap = 450;
let minPlatformWidth = 120;
let maxPlatformWidth = 260;

// Coyote & Buffer configuration
const COYOTE_TIME_MAX = 6; // 100ms at 60fps (6 frames)
const JUMP_BUFFER_MAX = 9;  // 150ms at 60fps (9 frames)
let coyoteFramesLeft = 0;
let jumpBufferFramesLeft = 0;

// Performance frame rates
let fpsFrames = 0;
let fpsTime = performance.now();
let currentFps = 60;
let lowFpsTimeCounter = 0;

// Camera follow (Subtle Y tracking)
let cameraY = 0;
let targetCameraY = 0;
let screenShakeAmplitude = 0;

// Game objects arrays
let platforms = [];
let particles = [];
let clouds = [];
let silhouettes = [];
let floatingTexts = [];

// "Signal Restored" Reconnect Event tracker
let reconnectTimer = 0; // Count frames to next event
let isReconnectFlicker = false;
let reconnectFlickerFrames = 0;
let reconnectBonusScoreDisplay = 0; // Float visual notifier

// Color Interpolator cycle
let dayCycleProgress = 0; // ranges 0.0 to 1.0 (smoothly repeating)
let currentColorPalette = null;

// Color definitions for interpolation
const PALETTE_DAY = {
  bg: [247, 243, 239],
  accent: [255, 107, 44],
  text: [30, 30, 30],
  subtle: [237, 233, 228]
};

const PALETTE_SUNSET = {
  bg: [252, 235, 220],
  accent: [230, 81, 0],
  text: [46, 28, 12],
  subtle: [242, 222, 201]
};

const PALETTE_NIGHT = {
  bg: [23, 22, 21],
  accent: [255, 122, 69],
  text: [247, 243, 239],
  subtle: [40, 38, 36]
};

function interpolateColor(colorA, colorB, t) {
  const r = Math.round(colorA[0] + (colorB[0] - colorA[0]) * t);
  const g = Math.round(colorA[1] + (colorB[1] - colorA[1]) * t);
  const b = Math.round(colorA[2] + (colorB[2] - colorA[2]) * t);
  return `rgb(${r},${g},${b})`;
}

function updateDayCycle(dt) {
  if (reducedMotionMode) {
    dayCycleProgress = 0; // Keep locked on day for accessibility
  } else {
    // Increment slowly (full cycle spans ~20000 points / frames)
    dayCycleProgress += 0.00003 * (gameSpeed / 5);
    if (dayCycleProgress > 1.0) dayCycleProgress -= 1.0;
  }

  let palette = { bg: '', accent: '', text: '', subtle: '' };
  
  if (highContrastMode) {
    // Stark colors
    palette.bg = '#ffffff';
    palette.accent = '#ff5722';
    palette.text = '#000000';
    palette.subtle = '#cccccc';
  } else {
    // Smooth cyclical morphs
    let pA, pB, localT;
    if (dayCycleProgress < 0.33) {
      // Day -> Sunset
      pA = PALETTE_DAY;
      pB = PALETTE_SUNSET;
      localT = dayCycleProgress / 0.33;
    } else if (dayCycleProgress < 0.66) {
      // Sunset -> Night
      pA = PALETTE_SUNSET;
      pB = PALETTE_NIGHT;
      localT = (dayCycleProgress - 0.33) / 0.33;
    } else {
      // Night -> Day
      pA = PALETTE_NIGHT;
      pB = PALETTE_DAY;
      localT = (dayCycleProgress - 0.66) / 0.34;
    }

    // Apply interpolations
    palette.bg = interpolateColor(pA.bg, pB.bg, localT);
    palette.accent = interpolateColor(pA.accent, pB.accent, localT);
    palette.text = interpolateColor(pA.text, pB.text, localT);
    palette.subtle = interpolateColor(pA.subtle, pB.subtle, localT);
  }

  currentColorPalette = palette;

  // Update CSS variables for overlays to match smoothly!
  document.documentElement.style.setProperty('--bg-color', palette.bg);
  document.documentElement.style.setProperty('--accent-color', palette.accent);
  document.documentElement.style.setProperty('--text-color', palette.text);
  document.documentElement.style.setProperty('--subtle-color', palette.subtle);
  document.documentElement.style.setProperty('--card-bg', highContrastMode ? '#ffffff' : (dayCycleProgress > 0.5 && dayCycleProgress < 0.8) ? 'rgba(30, 28, 26, 0.85)' : 'rgba(255, 255, 255, 0.7)');
}
// --- 1. PLAYER MASCOT CLASS ---
class PandaPlayer {
  constructor() {
    this.x = 100;
    this.y = 200;
    this.width = 44;
    this.height = 44;
    this.vx = 0;
    this.vy = 0;
    
    this.leanAngle = 0; // Visual movement leaning angle
    this.isAirborne = true;
    this.runFrame = 0;
    this.jumpHoldTimer = 0; // Tracks hold duration for scaling force
    this.squashStretchY = 1.0;
    this.squashStretchX = 1.0;
    
    // Trail storage for jumping
    this.trail = [];
  }

  update() {
    // --- 1. SMART JUMP PHYSICS & VARIABLE JUMP HEIGHT ---
    let currentGravity = baseGravity;
    if (this.isAirborne) {
      if (this.vy < 0) {
        currentGravity = baseGravity * 0.46; // peak ascend gravity
        
        // Continuous smooth variable upward boost if SPACE is held
        if (jumpKeyPressed && this.jumpHoldTimer > 0) {
          this.vy -= 0.22; // extra lift force
          this.jumpHoldTimer--;
        }
      } else {
        currentGravity = baseGravity * 1.55; // snappy descent gravity
      }
    }

    this.vy += currentGravity;
    
    // Clamp vertical speed to prevent clipping or excessive floatiness
    if (this.vy > 12) this.vy = 12;
    if (this.vy < -13) this.vy = -13;

    this.y += this.vy;

    // --- 2. RESPONSIVE HORIZONTAL MOVEMENT ---
    // Manual control: apply acceleration, friction, momentum, and air control limits
    const accel = this.isAirborne ? 0.30 : 0.45; // lower air control acceleration
    const friction = this.isAirborne ? 0.98 : 0.84; // lower air friction (glide) vs high ground friction
    const maxSpeed = 6.2;

    if (keyMoveLeft) {
      this.vx -= accel;
    } else if (keyMoveRight) {
      this.vx += accel;
    } else {
      this.vx *= friction;
    }

    // Clamp speeds
    if (this.vx > maxSpeed) this.vx = maxSpeed;
    if (this.vx < -maxSpeed) this.vx = -maxSpeed;
    if (Math.abs(this.vx) < 0.05) this.vx = 0;

    this.x += this.vx;

    // Prevent moving past the left edge of the camera view
    if (this.x < cameraX) {
      this.x = cameraX;
      this.vx = 0;
    }

    // --- 3. ANIMATION & SQUASH-STRETCH SPRING ---
    if (!this.isAirborne) {
      // Frame updates based on actual speed
      this.runFrame += Math.abs(this.vx) * 0.045;
      // Bounce/Spring interpolation for visual landing squash recovery
      this.squashStretchY += (1.0 - this.squashStretchY) * 0.15;
      this.squashStretchX += (1.0 - this.squashStretchX) * 0.15;
    } else {
      // Dynamic stretch in air matching vertical speed
      const stretchFactor = Math.max(-0.25, Math.min(0.25, this.vy * 0.025));
      this.squashStretchY = 1.1 + stretchFactor;
      this.squashStretchX = 0.9 - stretchFactor;
    }

    // Visual movement leaning proportional to horizontal velocity
    const targetLean = this.vx * 0.045;
    this.leanAngle += (targetLean - this.leanAngle) * 0.15;

    // --- 4. DYNAMIC LONG JUMP TRAILS ---
    if (performanceMode === 'high' && !reducedMotionMode) {
      if (this.isAirborne || comboMultiplier > 1) {
        this.trail.push({
          x: this.x,
          y: this.y,
          frame: this.runFrame,
          leanAngle: this.leanAngle,
          opacity: 0.38
        });
        
        // Allow longer trail loops (up to 14 frames) during big airborne glides!
        const maxTrail = this.isAirborne ? 14 : 8;
        if (this.trail.length > maxTrail) this.trail.shift();
      } else if (this.trail.length > 0) {
        this.trail.shift(); // fade off
      }
    } else {
      this.trail = [];
    }
  }

  jump(force = -9.2) {
    this.vy = force;
    this.isAirborne = true;
    coyoteFramesLeft = 0;
    this.jumpHoldTimer = 14; // Allow extra variable boosting for up to 14 frames!
    
    // Anticipatory quick stretch/squash visual launch
    this.squashStretchY = 1.38;
    this.squashStretchX = 0.62;

    playSynthJump();

    // Spawn a puff of orange takeoff dust shooting backwards relative to movement
    if (!reducedMotionMode) {
      const particleCount = performanceMode === 'high' ? 8 : 4;
      const dustDir = this.vx > 0.5 ? -1 : (this.vx < -0.5 ? 1 : 0);
      for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle(
          this.x + 8,
          this.y + this.height,
          dustDir * (Math.random() * 3 + 1.5) - (Math.random() - 0.5) * 1.5,
          (Math.random() - 0.5) * 2 + 1, // slightly downwards
          Math.random() * 3 + 1.5,
          currentColorPalette.accent,
          0.8,
          0.03
        ));
      }
    }
  }

  land(platform) {
    this.y = platform.y - this.height;
    this.isAirborne = false;

    // Coyote reset
    coyoteFramesLeft = COYOTE_TIME_MAX;

    // Deep tactile squash and stretch recoil
    this.squashStretchY = 0.60;
    this.squashStretchX = 1.40;

    // Screen Shake proportional to landing velocity
    if (!reducedMotionMode && this.vy > 2) {
      screenShakeAmplitude = Math.min(this.vy * 0.8, 8);
    }

    // Preserve and carry-over airborne momentum into landing running flow!
    momentumSpeedBoost = Math.min(3.8, Math.max(momentumSpeedBoost, Math.abs(this.vx) * 0.4 + 1.2));

    // Spark particles shooting cleanly horizontally from paws upon successful landings
    if (!reducedMotionMode) {
      const sparkSide = performanceMode === 'high' ? 6 : 3;
      for (let i = 0; i < sparkSide; i++) {
        // Left sparks
        particles.push(new Particle(
          this.x + this.width / 2 - 10,
          platform.y,
          -Math.random() * 4 - 1.5, // left drift
          -Math.random() * 1.2 - 0.3, // slightly up
          Math.random() * 3 + 1.5,
          currentColorPalette.accent,
          0.9,
          0.04
        ));
        // Right sparks
        particles.push(new Particle(
          this.x + this.width / 2 + 10,
          platform.y,
          Math.random() * 4 + 1.5, // right drift
          -Math.random() * 1.2 - 0.3, // slightly up
          Math.random() * 3 + 1.5,
          currentColorPalette.accent,
          0.9,
          0.04
        ));
      }
    }

    // Landing Sound
    playSynthLanding();

    // Trigger a tiny visual pulse ripple on the platform on every successful landing!
    platform.pulseScale = 0.05;
    platform.pulseOpacity = 0.7;

    this.vy = 0; // Reset vertical velocity after calculating landing shake impact
  }

  draw() {
    // Dynamic shadow under player feet when grounded on a platform
    if (!this.isAirborne && gameState === STATE_PLAYING) {
      CTX.save();
      CTX.fillStyle = 'rgba(0, 0, 0, 0.14)';
      CTX.beginPath();
      CTX.ellipse(this.x + this.width / 2, this.y + this.height, 14 * this.squashStretchX, 3.5, 0, 0, Math.PI * 2);
      CTX.fill();
      CTX.restore();
    }

    // Mascot Base frame selection
    let sourceSprite = pandaCanvasRun[Math.floor(this.runFrame) % 6];
    if (this.isAirborne) {
      sourceSprite = (this.vy > 0.5) ? pandaCanvasFall : pandaCanvasJump;
    }
    if (gameState === STATE_GAMEOVER) {
      sourceSprite = pandaCanvasFall;
    }

    // 1. Draw beautiful semi-transparent screen blended trailing while jumping
    if (performanceMode === 'high' && !reducedMotionMode && this.trail.length > 0) {
      this.trail.forEach((t, index) => {
        CTX.save();
        CTX.globalAlpha = 0.25 * (index / this.trail.length);
        if (!highContrastMode) {
          CTX.globalCompositeOperation = 'screen';
        }
        // Draw exact trail frames perfectly aligned with the paws baseline offset (-84) and leaning angle
        CTX.translate(t.x + this.width / 2, t.y + this.height);
        CTX.rotate(t.leanAngle || 0);
        CTX.drawImage(
          sourceSprite,
          -pandaWidth / 2,
          -84,
          pandaWidth,
          pandaHeight
        );
        CTX.restore();
      });
    }

    // Core draw with dynamic squash / stretch
    CTX.save();
    
    // Move to pivot point at feet center for organic squash anchoring
    CTX.translate(this.x + this.width / 2, this.y + this.height);
    
    // Rotate sprite to match manual velocity lean angle
    CTX.rotate(this.leanAngle);

    // Scale vectors
    CTX.scale(this.squashStretchX, this.squashStretchY);
    
    // Neon Glow around panda if combo is hot
    if (comboMultiplier > 2 && !highContrastMode) {
      CTX.shadowColor = currentColorPalette.accent;
      CTX.shadowBlur = 8 + Math.min(comboMultiplier * 2, 14);
    }

    // Draw pre-rendered canvas element aligned EXACTLY with the platform surface baseline (84px)
    CTX.drawImage(sourceSprite, -pandaWidth/2, -84, pandaWidth, pandaHeight);
    
    CTX.restore();
  }
}

// --- 2. FLOATING WIFI PLATFORM CLASS ---
class Platform {
  constructor(x, y, width, height, isStartPlatform = false) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.hasBeenLandOn = false;
    this.isStartPlatform = isStartPlatform;

    // Visual perfect landing pulse ripple properties
    this.pulseScale = 0;
    this.pulseOpacity = 0;
  }

  update(speed) {
    // Platforms remain static in world space
  }

  draw() {
    // Animate visual pulse ripple on perfect landing
    if (this.pulseScale > 0) {
      this.pulseScale += 0.08;
      this.pulseOpacity -= 0.05;
      if (this.pulseOpacity <= 0) {
        this.pulseScale = 0;
        this.pulseOpacity = 0;
      }
    }

    CTX.save();

    if (highContrastMode) {
      // stark high visibility border for accessibility
      CTX.fillStyle = currentColorPalette.bg;
      CTX.strokeStyle = '#000000';
      CTX.lineWidth = 3;
      CTX.beginPath();
      CTX.roundRect(this.x, this.y, this.width, this.height, 8);
      CTX.fill();
      CTX.stroke();
    } else {
      // --- UNIFIED FLAT GEOMETRIC BOX PEDESTAL ---
      
      // 1. Subtle soft shadow below the platform
      if (!reducedMotionMode) {
        CTX.fillStyle = 'rgba(0, 0, 0, 0.12)';
        CTX.beginPath();
        CTX.roundRect(this.x + 4, this.y + this.height - 2, this.width - 8, 8, 4);
        CTX.fill();
      }

      // 2. Thick solid charcoal pedestal block
      CTX.fillStyle = '#1e1e1e';
      CTX.beginPath();
      CTX.roundRect(this.x, this.y, this.width, this.height, 10);
      CTX.fill();

      // 3. Glowing orange top edge highlight lining (covers the top cleanly)
      CTX.fillStyle = '#ff6b2c';
      CTX.beginPath();
      CTX.roundRect(this.x + 6, this.y + 4, this.width - 12, 6, 3);
      CTX.fill();

      // 4. White printed label if it is the starting point
      if (this.isStartPlatform) {
        CTX.fillStyle = '#ffffff';
        CTX.font = '800 0.8rem Outfit';
        CTX.textAlign = 'center';
        CTX.fillText("START POINT", this.x + this.width / 2, this.y + this.height - 10);
      }

      // 5. Perfect landing visual pulse ripple
      if (this.pulseScale > 0) {
        CTX.shadowBlur = 0;
        CTX.strokeStyle = 'rgba(255, 107, 44, ' + this.pulseOpacity + ')';
        CTX.lineWidth = 2.5;
        CTX.beginPath();
        CTX.roundRect(
          this.x - this.pulseScale * 10,
          this.y - this.pulseScale * 5,
          this.width + this.pulseScale * 20,
          this.height + this.pulseScale * 10,
          10
        );
        CTX.stroke();
      }
    }

    CTX.restore();
  }
}


// --- 3. DUST / SPARK PARTICLE CLASS ---
class Particle {
  constructor(x, y, vx, vy, radius, color, opacity = 1.0, fade = 0.02) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.radius = radius;
    this.color = color;
    this.opacity = opacity;
    this.fade = fade;
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.opacity -= this.fade;
  }

  draw() {
    CTX.save();
    CTX.globalAlpha = Math.max(this.opacity, 0);
    CTX.fillStyle = this.color;
    CTX.beginPath();
    CTX.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    CTX.fill();
    CTX.restore();
  }
}


// --- 4. FLOATING TEXT MESSAGE CLASS ---
// Handles floating points, PERFECT prompts, and motivational texts
class FloatingText {
  constructor(x, y, text, color, isBig = false) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.isBig = isBig;
    this.opacity = 1.0;
    this.vy = -1.2; // drift up
    this.life = 60; // 1 second
  }

  update() {
    this.y += this.vy;
    this.life--;
    this.opacity = Math.max(this.life / 60, 0);
  }

  draw() {
    CTX.save();
    CTX.globalAlpha = this.opacity;
    CTX.fillStyle = this.color;
    
    if (this.isBig) {
      CTX.font = '800 1.25rem Outfit';
      CTX.shadowColor = 'rgba(0,0,0,0.1)';
      CTX.shadowBlur = 4;
    } else {
      CTX.font = '600 0.95rem Outfit';
    }
    
    CTX.textAlign = 'center';
    CTX.fillText(this.text, this.x, this.y);
    CTX.restore();
  }
}

// --- 5. MINIMALIST BACKGROUND ENVIRONMENT SYSTEM ---
class Cloud {
  constructor(x, y, size, speed) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.speed = speed;
  }
  update() {
    this.x -= this.speed;
    if (this.x < -this.size * 2) {
      this.x = viewW + this.size * 2;
      this.y = Math.random() * 150 + 40;
    }
  }
  draw() {
    CTX.save();
    CTX.fillStyle = currentColorPalette.subtle;
    CTX.globalAlpha = 0.6;
    CTX.beginPath();
    // A cute round minimalist flat cloud
    CTX.roundRect(this.x, this.y, this.size, this.size * 0.5, this.size * 0.25);
    CTX.fill();
    CTX.restore();
  }
}

class CitySilhouette {
  constructor(x, width, height, speed) {
    this.x = x;
    this.width = width;
    this.height = height;
    this.speed = speed;
  }
  update() {
    this.x -= this.speed;
    if (this.x < -this.width) {
      this.x = viewW + (Math.random() * 50);
    }
  }
  draw() {
    CTX.save();
    CTX.fillStyle = currentColorPalette.subtle;
    CTX.globalAlpha = 0.25;
    // Flat geometric buildings
    CTX.fillRect(this.x, viewH - this.height, this.width, this.height);
    CTX.restore();
  }
}
// --- PROCEDURAL SPAWNER & WORLD INITIALIZER ---
let player = new PandaPlayer();
let platformSpawnQueue = [];

// --- JUMP RANGE PREDICTION SIMULATION ---
// Simulates a single jump frame-by-frame using the player's exact physics constants
// to calculate the exact horizontal distance (in pixels) the platform moves relative to the player.
function getJumpDistance(horizontalSpeed, isHeld, deltaY = 0) {
  let py = 0; // relative height, starting at 0
  let pvy = -9.2; // jump launch force
  let pvx = horizontalSpeed; // starting x speed
  let pjumpHoldTimer = 14;
  
  let px = 0;
  let frames = 0;
  
  while (frames < 200) {
    let currentGravity = baseGravity;
    if (pvy < 0) {
      currentGravity = baseGravity * 0.46;
      if (isHeld && pjumpHoldTimer > 0) {
        pvy -= 0.22;
        pjumpHoldTimer--;
      }
    } else {
      currentGravity = baseGravity * 1.55;
    }

    pvy += currentGravity;
    if (pvy > 12) pvy = 12;
    if (pvy < -13) pvy = -13;

    py += pvy;

    pvx *= 0.98; // air resistance
    px += pvx;

    frames++;

    // Landing condition
    if (py >= deltaY && pvy > 0) {
      break;
    }
  }

  return px;
}

// --- SMART RHYTHM-BASED PLATFORM GENERATOR ---
// Generates a structured sequence of rhythmic platform specifications (gap, width, heightShift)
// using hand-crafted patterns scaled dynamically by physical reachability simulations.
function generatePatternBlock(currentSpeed, rightmostWidth) {
  const isMobile = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || (viewW < 600);

  // Define standard platform sizes within strict readable limits (90px to 150px)
  let minW = 90;
  let maxW = 150;
  if (isMobile) {
    minW *= 1.2;
    maxW *= 1.2;
  }

  // 1. Pick a rhythmic flow pattern type
  const patterns = ['short_hops', 'medium_hops', 'long_leap', 'staircase_up', 'staircase_down', 'sine_wave', 'recovery'];
  const choice = patterns[Math.floor(Math.random() * patterns.length)];

  let steps = [];

  if (choice === 'short_hops') {
    steps = [
      { gapCoeff: 0.12, widthCoeff: 0.0, heightShift: 8 },  // tight rapid hops
      { gapCoeff: 0.16, widthCoeff: 0.0, heightShift: -12 },
      { gapCoeff: 0.20, widthCoeff: 0.2, heightShift: 5 }
    ];
  } else if (choice === 'medium_hops') {
    steps = [
      { gapCoeff: 0.40, widthCoeff: 0.4, heightShift: -30 }, // paced standard hops
      { gapCoeff: 0.45, widthCoeff: 0.2, heightShift: 40 },
      { gapCoeff: 0.42, widthCoeff: 0.5, heightShift: -10 }
    ];
  } else if (choice === 'long_leap') {
    steps = [
      { gapCoeff: 0.85, widthCoeff: 0.3, heightShift: -20 }, // High-climax full hold leap!
      { gapCoeff: 0.20, widthCoeff: 1.0, heightShift: 15 }   // Stable recovery pedestal
    ];
  } else if (choice === 'staircase_up') {
    steps = [
      { gapCoeff: 0.35, widthCoeff: 0.4, heightShift: -42 }, // stepping up step-by-step
      { gapCoeff: 0.35, widthCoeff: 0.2, heightShift: -42 },
      { gapCoeff: 0.30, widthCoeff: 0.8, heightShift: 10 }   // recovery step
    ];
  } else if (choice === 'staircase_down') {
    steps = [
      { gapCoeff: 0.35, widthCoeff: 0.4, heightShift: 42 },  // stepping down step-by-step
      { gapCoeff: 0.35, widthCoeff: 0.2, heightShift: 42 },
      { gapCoeff: 0.30, widthCoeff: 0.8, heightShift: -10 }
    ];
  } else if (choice === 'sine_wave') {
    steps = [
      { gapCoeff: 0.35, widthCoeff: 0.2, heightShift: -40 }, // smooth kinetic height wave
      { gapCoeff: 0.40, widthCoeff: 0.2, heightShift: 80 },
      { gapCoeff: 0.35, widthCoeff: 0.5, heightShift: -40 }
    ];
  } else { // recovery
    steps = [
      { gapCoeff: 0.20, widthCoeff: 1.0, heightShift: 0 }    // simple wide recovery platform
    ];
  }

  // Convert step coefficients to exact physical values matching speed and momentum
  const platformSpecs = [];
  let prevWidth = rightmostWidth;

  steps.forEach((step) => {
    let heightShift = step.heightShift;

    // Scale vertical shifts slightly down at high speeds to keep gameplay fair
    const speedDifficultyMultiplier = Math.max(0.6, 1.0 - (currentSpeed - 7.5) * 0.03);
    heightShift *= speedDifficultyMultiplier;

    // Simulate physical reachable boundaries for this deltaY shift
    const minJumpDist = getJumpDistance(currentSpeed, false, heightShift);
    const maxJumpDist = getJumpDistance(currentSpeed, true, heightShift);

    // Calculate exact platform width based on coefficient
    let width = minW + (maxW - minW) * step.widthCoeff;
    if (step.widthCoeff >= 0.9) {
      width = isMobile ? 180 : 155; // Keep recovery platforms compact but highly safe
    }

    // --- MATHEMATICAL CENTER-TO-CENTER LANDING ALIGNMENT ---
    const minD = minJumpDist;
    const maxD = maxJumpDist;
    const targetD = minD + (maxD - minD) * step.gapCoeff;

    let gap = targetD - (prevWidth / 2) - (width / 2);

    // Safety clamps to prevent awkward tiny hops or impossible stretches
    const absoluteMinGap = 140;
    const absoluteMaxGap = isMobile ? 380 : 450;
    gap = Math.max(absoluteMinGap, Math.min(absoluteMaxGap, gap));

    platformSpecs.push({
      gap: gap,
      width: width,
      heightShift: heightShift
    });

    prevWidth = width;
  });

  return platformSpecs;
}

let platformRhythmIndex = 0;

function resetWorld() {
  score = 0;
  maxDistanceTraveled = 0;
  HUD_SCORE.textContent = '0';
  difficultyLevel = 1;
  gameSpeed = 7.5; // Reference base jump prediction speed
  perfectJumpsCount = 0;
  comboMultiplier = 1;
  cameraX = 0;
  targetCameraX = 0;
  cameraY = 0;
  targetCameraY = 0;
  reconnectTimer = 0;
  momentumSpeedBoost = 0; 
  platformRhythmIndex = 0; 
  platformSpawnQueue = []; 
  stageBannerShown = {
    asteroid: false,
    death: false
  }; 

  player = new PandaPlayer();
  platforms = [];
  particles = [];
  floatingTexts = [];

  // Initial Spawn starting platform (Square start point)
  const startPlatform = new Platform(50, 420, 300, 36, true);
  startPlatform.hasBeenLandOn = true; // Mark as landed to prevent startup score bonuses
  platforms.push(startPlatform);
  player.x = 100;
  player.y = 420 - player.height;
  player.isAirborne = false;

  // Parallax Setup
  clouds = [];
  for (let i = 0; i < 4; i++) {
    clouds.push(new Cloud(Math.random() * viewW, Math.random() * 140 + 40, Math.random() * 60 + 50, Math.random() * 0.3 + 0.15));
  }

  silhouettes = [];
  let silX = 0;
  for (let i = 0; i < 12; i++) {
    const w = Math.random() * 80 + 80;
    const h = Math.random() * 150 + 60;
    silhouettes.push({ x: silX, width: w, height: h });
    silX += w + Math.random() * 30;
  }
}


// --- PROCEDURAL GENERATOR STEPPER ---
function spawnPlatformsFlow() {
  if (platforms.length === 0) return;

  // Find the rightmost platform
  let rightmost = platforms[0];
  for (let p of platforms) {
    if (p.x > rightmost.x) {
      rightmost = p;
    }
  }

  // Generate new platforms dynamically to fill screen ahead
  while (rightmost.x < cameraX + viewW + 400) {
    // Adjust difficulty settings
    difficultyLevel = 1 + Math.floor(score / 500);
    
    // Slow and predictable difficulty scaling multiplier
    const diffMultiplier = Math.min(difficultyLevel * 0.05, 0.5);
    
    const speedInc = Math.min(difficultyLevel * 0.25, 2.2);
    const referenceSpeed = 3.8 + speedInc; // predictive reference speed (scales up to full running jump 6.0)

    // If spawn queue is empty, generate a new rhythmic pattern block
    if (platformSpawnQueue.length === 0) {
      platformSpawnQueue = generatePatternBlock(referenceSpeed, rightmost.width);
    }

    // Dequeue next platform definition
    const nextSpec = platformSpawnQueue.shift();

    const prevY = rightmost.y;
    let nextY = prevY + nextSpec.heightShift;
    nextY = Math.max(220, Math.min(480, nextY));

    // Push new platform pedestal
    platforms.push(new Platform(rightmost.x + rightmost.width + nextSpec.gap, nextY, nextSpec.width, 30));
    
    // Update rightmost
    rightmost = platforms[platforms.length - 1];
  }

  // Remove scrolled platforms
  if (platforms.length > 0 && platforms[0].x + platforms[0].width < cameraX - 400) {
    platforms.shift();
  }
}


// --- GAME CONTROLS, JUMP BUFFER & KEY EVENT REGISTER ---
function triggerPlayerJumpIntent() {
  if (gameState !== STATE_PLAYING) return;
  
  // Can jump directly if grounded OR using Coyote Time
  if (!player.isAirborne || coyoteFramesLeft > 0) {
    player.jump();
  } else {
    // Otherwise queue jump via buffering
    jumpBufferFramesLeft = JUMP_BUFFER_MAX;
  }
}

// Input hooks
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();

    // Audio activation trigger
    initAudio();

    if (gameState === STATE_START) {
      startGameFlow();
    } else if (gameState === STATE_GAMEOVER) {
      startGameFlow(); // Instant space restart!
    } else if (gameState === STATE_PLAYING) {
      jumpKeyPressed = true;
      triggerPlayerJumpIntent();
    }
  }

  if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
    keyMoveLeft = true;
  }
  if (e.code === 'KeyD' || e.code === 'ArrowRight') {
    keyMoveRight = true;
  }

  if (e.code === 'Escape') {
    e.preventDefault();
    togglePause();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    jumpKeyPressed = false;
  }

  if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
    keyMoveLeft = false;
  }
  if (e.code === 'KeyD' || e.code === 'ArrowRight') {
    keyMoveRight = false;
  }
});

// Touch and mouse click listeners
CANVAS.addEventListener('touchstart', (e) => {
  e.preventDefault(); // prevent zoom
  initAudio();
  
  if (gameState === STATE_PLAYING) {
    const touchX = e.touches[0].clientX;
    if (touchX < viewW * 0.35) {
      keyMoveLeft = true;
    } else if (touchX > viewW * 0.65) {
      keyMoveRight = true;
    } else {
      jumpKeyPressed = true;
      triggerPlayerJumpIntent();
    }
  }
}, {passive: false});

CANVAS.addEventListener('touchend', (e) => {
  keyMoveLeft = false;
  keyMoveRight = false;
  jumpKeyPressed = false;
});

CANVAS.addEventListener('mousedown', (e) => {
  initAudio();
  if (gameState === STATE_PLAYING) {
    const mouseX = e.clientX;
    if (mouseX < viewW * 0.35) {
      keyMoveLeft = true;
    } else if (mouseX > viewW * 0.65) {
      keyMoveRight = true;
    } else {
      jumpKeyPressed = true;
      triggerPlayerJumpIntent();
    }
  }
});

window.addEventListener('mouseup', () => {
  keyMoveLeft = false;
  keyMoveRight = false;
  jumpKeyPressed = false;
});

// Menu Action binds
BTN_START.onclick = (e) => { e.stopPropagation(); initAudio(); startGameFlow(); };
BTN_RESTART.onclick = (e) => { e.stopPropagation(); initAudio(); startGameFlow(); };
BTN_RESUME.onclick = (e) => { e.stopPropagation(); togglePause(); };

BTN_PAUSE_HOME.onclick = (e) => { e.stopPropagation(); goMainMenu(); };
BTN_GAMEOVER_HOME.onclick = (e) => { e.stopPropagation(); goMainMenu(); };

// --- ACCESSIBILITY AND UI CONTROL HANDLERS ---
// Fullscreen Toggler
BTN_FULLSCREEN.onclick = () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(err => {
      console.warn("Fullscreen permission error:", err);
    });
  } else {
    document.exitFullscreen();
  }
};

// Mute Toggler
BTN_MUTE.onclick = () => {
  audioMuted = !audioMuted;
  updateAudioMuteUI();
  if (!audioMuted) {
    initAudio();
    playSynthLanding(); // soft chime check
  }
};

// Settings Toggle
BTN_SETTINGS.onclick = (e) => {
  e.stopPropagation();
  MENU_SETTINGS.classList.toggle('active');
};

document.addEventListener('click', () => {
  MENU_SETTINGS.classList.remove('active');
});

MENU_SETTINGS.onclick = (e) => {
  e.stopPropagation();
};

// High Contrast checkbox
CHK_CONTRAST.onchange = (e) => {
  highContrastMode = e.target.checked;
  if (highContrastMode) {
    document.body.classList.add('high-contrast');
  } else {
    document.body.classList.remove('high-contrast');
  }
};

// Reduced Motion checkbox
CHK_MOTION.onchange = (e) => {
  reducedMotionMode = e.target.checked;
};

// Reset Best Score Button
if (BTN_RESET_BEST) {
  BTN_RESET_BEST.onclick = (e) => {
    e.stopPropagation();
    const confirmReset = confirm("Are you sure you want to reset your best score to 0?");
    if (confirmReset) {
      bestScore = 0;
      SafeStorage.setItem('signal_hop_best', '0');
      HUD_BEST.textContent = `BEST 0`;
      if (GAMEOVER_BEST) GAMEOVER_BEST.textContent = '0';
      
      // Show a nice floating pop text near player
      floatingTexts.push(new FloatingText(
        player.x + 80,
        player.y - 40,
        "BEST SCORE RESET!",
        currentColorPalette.accent,
        true
      ));
    }
  };
}


// --- MOTIVATIONAL POP MESSAGE GENERATOR ---
const MESSAGES_PERFECT = [
  "Perfect Jump!",
  "Stable Connection",
  "Signal Locked",
  "Smooth Landing",
  "High Bandwidth",
  "Full Reception"
];

function spawnMotivationalText(x, y) {
  // Pick random motivational browser/signal message
  const text = MESSAGES_PERFECT[Math.floor(Math.random() * MESSAGES_PERFECT.length)];
  floatingTexts.push(new FloatingText(x, y, text, currentColorPalette.accent, true));
}


// --- STATE MACHINE FLOW TRANSITIONS ---
function startGameFlow() {
  SCREEN_START.classList.remove('active');
  SCREEN_GAMEOVER.classList.remove('active');
  SCREEN_PAUSED.classList.remove('active');
  
  resetWorld();
  gameState = STATE_PLAYING;
}

function togglePause() {
  if (gameState === STATE_PLAYING) {
    gameState = STATE_PAUSED;
    SCREEN_PAUSED.classList.add('active');
  } else if (gameState === STATE_PAUSED) {
    SCREEN_PAUSED.classList.remove('active');
    gameState = STATE_PLAYING;
  }
}

function triggerGameOver() {
  gameState = STATE_GAMEOVER;
  playSynthGameOver();

  // Check high scores
  if (score > bestScore) {
    bestScore = score;
    SafeStorage.setItem('signal_hop_best', bestScore);
    HUD_BEST.textContent = `BEST ${bestScore}`;
  }

  // Display Overlays
  GAMEOVER_SCORE.textContent = score;
  GAMEOVER_BEST.textContent = bestScore;
  GAMEOVER_PERFECTS.textContent = perfectJumpsCount;

  // Dynamic retro-browser motivational title
  if (score < 400) {
    GAMEOVER_MOTIVATE.textContent = "DNS lookup failed. Try again!";
  } else if (score < 1200) {
    GAMEOVER_MOTIVATE.textContent = "Almost caught the Signal! Keep hopping.";
  } else {
    GAMEOVER_MOTIVATE.textContent = "Outstanding connection! High speed network restored.";
  }

  SCREEN_GAMEOVER.classList.add('active');
}

function goMainMenu() {
  SCREEN_START.classList.add('active');
  SCREEN_GAMEOVER.classList.remove('active');
  SCREEN_PAUSED.classList.remove('active');
  gameState = STATE_START;
  resetWorld();

  if (!previewAnimFrameId && window.runPreviewAnim) {
    window.runPreviewAnim();
  }
}

// Set initial Best Score Badge text
HUD_BEST.textContent = `BEST ${bestScore}`;


// ==========================================
// --- MAIN CORE 60 FPS GAME LOOP ENGINE ---
// ==========================================
let lastTime = performance.now();

function gameLoop(now) {
  requestAnimationFrame(gameLoop);
  
  const dt = now - lastTime;
  lastTime = now;

  // Realtime Performance Monitoring (Ultra-light Mode)
  fpsFrames++;
  if (now > fpsTime + 1000) {
    currentFps = Math.round((fpsFrames * 1000) / (now - fpsTime));
    fpsFrames = 0;
    fpsTime = now;

    // Auto-throttle settings if FPS drops below 52 on old browsers/phones
    if (currentFps < 52) {
      lowFpsTimeCounter++;
      if (lowFpsTimeCounter > 3 && performanceMode === 'high') {
        performanceMode = 'low';
        console.log("Low FPS detected. Auto ultra-light optimization mode activated.");
      }
    } else {
      lowFpsTimeCounter = 0;
    }
  }

  // 1. Color and Environment Updates
  updateDayCycle(dt);

  // Clear canvas dynamically matching the day cycle backgrounds
  CTX.fillStyle = currentColorPalette.bg;
  CTX.fillRect(0, 0, viewW, viewH);

  // 2. Smooth camera offset physics tracking
  if (gameState === STATE_PLAYING || gameState === STATE_GAMEOVER) {
    if (!reducedMotionMode) {
      targetCameraX = player.x - viewW * 0.35 + player.vx * 15;
      targetCameraY = (player.y - viewH * 0.52);
      
      // clamp bottom camera limit so we don't display past sky
      targetCameraY = Math.max(-100, Math.min(220, targetCameraY));
      // Clamp left camera limit to 0 so we don't scroll past start platform
      targetCameraX = Math.max(0, targetCameraX);

      cameraX += (targetCameraX - cameraX) * 0.08;
      cameraY += (targetCameraY - cameraY) * 0.08;
      
      // Apply horizontal/vertical screen shake decay
      if (screenShakeAmplitude > 0.1) {
        const shake = (Math.random() - 0.5) * screenShakeAmplitude;
        cameraY += shake;
        screenShakeAmplitude *= 0.88; // decay
      }
    } else {
      cameraX = player.x - viewW * 0.35;
      cameraY = player.y - viewH * 0.55;
      cameraX = Math.max(0, cameraX);
      cameraY = Math.max(-100, Math.min(220, cameraY));
    }
  }

  // --- RENDERING PARALLAX LAYERS (Relative to camera) ---
  // Determine stage cross-fade alphas mathematically based on current score
  let opacityStarting = 1;
  let opacityAsteroid = 0;
  let opacityDeath = 0;

  if (score < 3000) {
    opacityStarting = 1;
    opacityAsteroid = 0;
    opacityDeath = 0;
  } else if (score >= 3000 && score < 4000) {
    const t = (score - 3000) / 1000;
    opacityStarting = 1 - t;
    opacityAsteroid = t;
    opacityDeath = 0;
  } else if (score >= 4000 && score < 7000) {
    opacityStarting = 0;
    opacityAsteroid = 1;
    opacityDeath = 0;
  } else if (score >= 7000 && score < 10000) {
    const t = (score - 7000) / 3000;
    opacityStarting = 0;
    opacityAsteroid = 1 - t;
    opacityDeath = t;
  } else {
    opacityStarting = 0;
    opacityAsteroid = 0;
    opacityDeath = 1;
  }

  function drawParallaxBg(img, opacity) {
    if (opacity <= 0) return;
    const imgH = viewH;
    const imgW = imgH * (img.width / img.height || 2);
    const offset = (cameraX * 0.22) % imgW;
    
    CTX.save();
    CTX.globalAlpha = opacity;
    CTX.translate(-offset, -cameraY * 0.08);
    
    // Draw horizontal seamless repeated tiling
    CTX.drawImage(img, 0, 0, imgW, imgH);
    CTX.drawImage(img, imgW - 1, 0, imgW, imgH);
    CTX.drawImage(img, imgW * 2 - 2, 0, imgW, imgH);
    
    CTX.restore();
  }

  if (imgsLoaded.starting || imgsLoaded.asteroid || imgsLoaded.death) {
    // Render layers stacked on top of each other with their respective cross-fade opacities
    if (imgsLoaded.starting && opacityStarting > 0) drawParallaxBg(bgStartingCity, opacityStarting);
    if (imgsLoaded.asteroid && opacityAsteroid > 0) drawParallaxBg(bgAsteroidHit, opacityAsteroid);
    if (imgsLoaded.death && opacityDeath > 0) drawParallaxBg(bgCityOfDeath, opacityDeath);

    // Apply dynamic day/night environmental tinting layer over the custom images
    if (!highContrastMode) {
      CTX.save();
      CTX.globalCompositeOperation = 'multiply';
      CTX.fillStyle = currentColorPalette.bg;
      CTX.globalAlpha = 0.28; // subtle, beautiful blending transparency
      CTX.fillRect(0, 0, viewW, viewH);
      CTX.restore();
    }
  } else {
    // Fallback: 1. Silhouettes parallax (modular wraparound)
    const paraX = cameraX * 0.40;
    silhouettes.forEach(s => {
      let sx = s.x;
      while (sx + s.width < paraX) {
        sx += 1600; // loop width
      }
      while (sx > paraX + viewW) {
        sx -= 1600;
      }
      
      CTX.save();
      CTX.translate(-paraX, -cameraY * 0.15);
      CTX.fillStyle = currentColorPalette.subtle;
      CTX.globalAlpha = 0.25;
      CTX.fillRect(sx, viewH - s.height, s.width, s.height);
      CTX.restore();
    });
  }

  // 2. Clouds parallax (modular wraparound)
  const cloudParaX = cameraX * 0.15;
  clouds.forEach(c => {
    if (gameState === STATE_PLAYING) {
      c.x -= c.speed; // drift slowly
      if (c.x < cloudParaX - c.size * 2) {
        c.x = cloudParaX + viewW + c.size * 2;
      }
    }

    CTX.save();
    CTX.translate(-cloudParaX, -cameraY * 0.05);
    CTX.fillStyle = currentColorPalette.subtle;
    CTX.globalAlpha = 0.6;
    CTX.beginPath();
    CTX.roundRect(c.x, c.y, c.size, c.size * 0.5, c.size * 0.25);
    CTX.fill();
    CTX.restore();
  });

  // Ambient dynamic vertical Signal Bubbles (Floating background particles)
  if (performanceMode === 'high' && !reducedMotionMode && gameState === STATE_PLAYING) {
    if (Math.random() < 0.04) {
      particles.push(new Particle(
        Math.random() * viewW + cameraX, // spawn relative to camera
        viewH + 20 + cameraY,
        0,
        -Math.random() * 0.8 - 0.3,
        Math.random() * 5 + 3,
        currentColorPalette.accent,
        0.18,
        0.003
      ));
    }
  }

  // --- GAMEPLAY SYSTEM LOGIC ---
  if (gameState === STATE_PLAYING) {
    // Decay momentum speed boost continuously back to 0 (Smooth momentum decay)
    momentumSpeedBoost += (0 - momentumSpeedBoost) * 0.055;
    if (momentumSpeedBoost > 3.8) momentumSpeedBoost = 3.8;
    const currentSpeed = gameSpeed + momentumSpeedBoost;
    
    // Procedurally generate platforms ahead of view
    spawnPlatformsFlow();

    // Update score based on maximum distance traveled
    const currentDistance = Math.max(0, Math.floor((player.x - 100) / 10));
    if (currentDistance > maxDistanceTraveled) {
      const diff = currentDistance - maxDistanceTraveled;
      score += diff;
      maxDistanceTraveled = currentDistance;
      HUD_SCORE.textContent = score;
    }

    // Phase progression banner triggers
    if (score >= 3000 && !stageBannerShown.asteroid) {
      stageBannerShown.asteroid = true;
      floatingTexts.push(new FloatingText(
        player.x + 80,
        player.y - 60,
        "WARNING: ASTEROID IMPACT!",
        '#ff3d00',
        true
      ));
    }

    if (score >= 7000 && !stageBannerShown.death) {
      stageBannerShown.death = true;
      floatingTexts.push(new FloatingText(
        player.x + 80,
        player.y - 60,
        "CITY OF DEATH: SURVIVAL ZONE",
        '#9e9e9e',
        true
      ));
    }

    // Render Combo multiplier notification animations
    if (comboMultiplier > 1) {
      HUD_MULTIPLIER.classList.add('active');
      HUD_MULTIPLIER.textContent = `${comboMultiplier}x Combo`;
    } else {
      HUD_MULTIPLIER.classList.remove('active');
    }

    // Coyote Time & Jump Buffer timer frame counters
    if (coyoteFramesLeft > 0) coyoteFramesLeft--;
    if (jumpBufferFramesLeft > 0) jumpBufferFramesLeft--;

    // Update player model
    player.update();

    // --- SPECIAL EVENT: "SIGNAL RESTORED" RECONNECT ---
    reconnectTimer++;
    if (reconnectTimer > 2100) { // Every ~35 seconds (2100 frames)
      reconnectTimer = 0;
      isReconnectFlicker = true;
      reconnectFlickerFrames = 60; // 1 sec flicker
    }

    if (isReconnectFlicker) {
      reconnectFlickerFrames--;
      
      // Flicker background visual effect
      if (reconnectFlickerFrames % 10 < 5 && !reducedMotionMode) {
        CTX.fillStyle = 'rgba(255, 107, 44, 0.05)';
        CTX.fillRect(0, 0, viewW, viewH);
      }

      if (reconnectFlickerFrames <= 0) {
        isReconnectFlicker = false;
        
        // Triumphant reconnect event triggers
        score += 500;
        HUD_SCORE.textContent = score;
        reconnectBonusScoreDisplay = 60; // trigger display loop
        
        // synthesis arpeggio chime
        playSynthReconnect();

        // Floating banner text
        floatingTexts.push(new FloatingText(
          player.x + 80,
          player.y - 30,
          "SIGNAL RESTORED! +500 PTS",
          '#4caf50',
          true
        ));
      }
    }

    // Update & Render platforms collision check
    let isPlayerCurrentlyGrounded = false;

    platforms.forEach(p => {
      p.update(currentSpeed); // Platforms remain static

      // Precise physics-frame collision check to prevent clipping during high speed falls
      const prevBottomY = player.y + player.height - player.vy;
      const currBottomY = player.y + player.height;

      if (
        player.x + player.width - 6 > p.x && // slight horizontal inset
        player.x + 6 < p.x + p.width &&
        prevBottomY <= p.y + 2 && // was above top of platform (with tiny tolerance threshold)
        currBottomY >= p.y - 2 && // is now touching or crossed platform top
        player.vy >= 0 // must be falling
      ) {
        isPlayerCurrentlyGrounded = true;
        
        // Check if player landed on it for the first time
        if (!p.hasBeenLandOn) {
          p.hasBeenLandOn = true;
          
          // Calculate Perfect Landings (Center 20% width of platform)
          const playerCenter = player.x + player.width / 2;
          const platformCenter = p.x + p.width / 2;
          const centerTolerance = p.width * 0.1; // 10% left, 10% right

          if (Math.abs(playerCenter - platformCenter) < centerTolerance) {
            // PERFECT landing!
            perfectJumpsCount++;
            comboMultiplier++;
            
            // Add perfect score reward scaled by combo
            const bonus = 100 * comboMultiplier;
            score += bonus;
            HUD_SCORE.textContent = score;
            
            playSynthPerfectChime();

            // Trigger platform visual pulse ripple
            p.pulseScale = 0.1;
            p.pulseOpacity = 1.0;
            
            // Perfect floating indicators
            floatingTexts.push(new FloatingText(playerCenter, p.y - 30, `+${bonus}`, currentColorPalette.accent, true));
            spawnMotivationalText(playerCenter, p.y - 50);

            // Orange circular pulse visual rings around panda
            if (!reducedMotionMode) {
              for (let i = 0; i < 6; i++) {
                particles.push(new Particle(
                  playerCenter,
                  p.y,
                  Math.cos(i) * 3,
                  Math.sin(i) * 3 - 2,
                  5,
                  currentColorPalette.accent,
                  0.8,
                  0.04
                ));
              }
            }
          } else {
            // Normal landing
            comboMultiplier = 1;
            score += 10;
            HUD_SCORE.textContent = score;
            floatingTexts.push(new FloatingText(playerCenter, p.y - 20, `+10`, currentColorPalette.text));
          }

          // Trigger landing mechanics
          player.land(p);

          // Execute Jump Buffering if player triggered jump right before landing
          if (jumpBufferFramesLeft > 0) {
            player.jump();
          }
        } else {
          // Standard landing re-grounding
          player.y = p.y - player.height;
          player.vy = 0;
          player.isAirborne = false;
        }
      }
    });

    // Set player airborne if not matching any platforms
    if (!isPlayerCurrentlyGrounded) {
      player.isAirborne = true;
    }

    // --- DEATH CONSTRAINTS ---
    // Player falls past bottom screen boundaries
    if (player.y - cameraY > viewH + 80) {
      triggerGameOver();
    }
  }

  // --- UNIFIED CAMERA RENDERING LAYER ---
  // Draw active player, platforms, particles, and floating texts within the SAME camera translation
  CTX.save();
  CTX.translate(-cameraX, -cameraY);

  // Render active platforms
  platforms.forEach(p => p.draw());

  // Render active player
  player.draw();

  // Update & Render float particles
  particles.forEach((p, idx) => {
    p.update();
    p.draw();
    if (p.opacity <= 0) {
      particles.splice(idx, 1);
    }
  });

  // Update & Render floating text scores
  floatingTexts.forEach((t, idx) => {
    t.update();
    t.draw();
    if (t.opacity <= 0) {
      floatingTexts.splice(idx, 1);
    }
  });

  CTX.restore();
}

// Launch game motor!
requestAnimationFrame(gameLoop);
