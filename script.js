let selectedEmotion = "Stress";
let selectedVisual = "kite";
let currentCycle = 1;
let currentPhase = 0;
let phaseTime = 4;
let timer;
let score = 0;
let distance = 0;
let bestScore = Number(localStorage.getItem("breatheBreakBestScore") || 0);
let audioContext;
let microphoneStream;
let analyser;
let audioData;
let microphoneAnimation;
let noiseFloor = 0.02;
let breathThreshold = 0.04;
let calibrationFrames = 0;
let calibrationTotal = 0;
let lastBreathAward = 0;
let testAudioContext;
let testStream;
let testAnalyser;
let testData;
let testAnimation;
let testNoiseFloor = 0.02;
let testThreshold = 0.04;
let testCalibrationFrames = 0;
let testCalibrationTotal = 0;

// Lower values make the game more sensitive to gentle breathing.
const MIN_BREATH_THRESHOLD = 0.012;
const BREATH_MARGIN = 0.008;

const phases = [
  { name: "Breathe in", help: "Slowly breathe in as the dot moves upward." },
  { name: "Hold", help: "Stay here and let your body feel steady." },
  { name: "Breathe out", help: "Slowly breathe out as the dot moves downward." },
  { name: "Rest", help: "Pause gently before the next breath." }
];

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(screen => screen.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function toggleMicHelp() {
  document.getElementById("micHelp").classList.toggle("hidden");
}

function showMicTest() {
  stopMicrophone();
  stopMicTest();
  showScreen("micTest");
}

function closeMicTest() {
  stopMicTest();
  showScreen("home");
}

function selectEmotion(button) {
  document.querySelectorAll(".emotion-card").forEach(card => card.classList.remove("selected"));
  button.classList.add("selected");
  selectedEmotion = button.dataset.emotion;
}

function selectVisual(button) {
  document.querySelectorAll(".visual-card").forEach(card => card.classList.remove("selected"));
  button.classList.add("selected");
  selectedVisual = button.dataset.visual;
}

function goToReason() {
  document.getElementById("reasonTitle").textContent =
    "What is making you feel " + selectedEmotion.toLowerCase() + "?";
  showScreen("reason");
}

function visualIcon() {
  return selectedVisual === "balloon" ? "🎈" : selectedVisual === "candle" ? "🕯️" : "🪁";
}

async function startBreathing() {
  currentCycle = 1;
  currentPhase = 0;
  phaseTime = 4;
  score = 0;
  distance = 0;

  document.getElementById("emotionLabel").textContent = selectedEmotion;
  document.getElementById("kiteGame").textContent = visualIcon();

  updateScoreDisplay();
  resetKite();
  showScreen("breathing");
  updateBreathingScreen();

  await startMicrophone();

  clearInterval(timer);
  timer = setInterval(nextSecond, 1000);
}

function nextSecond() {
  phaseTime--;

  updateScoreDisplay();
  document.getElementById("phaseCount").textContent = phaseTime;
  moveDot();

  if (phaseTime <= 0) {
    phaseTime = 4;
    currentPhase++;

    if (currentPhase >= phases.length) {
      currentPhase = 0;
      currentCycle++;

      if (currentCycle > 4) {
        finishBreathing();
        return;
      }
    }

    updateBreathingScreen();
  }
}

function updateBreathingScreen() {
  const phase = phases[currentPhase];

  document.getElementById("phaseLabel").textContent = phase.name;
  document.getElementById("phaseCount").textContent = phaseTime;
  document.getElementById("breathingHelp").textContent = phase.help;
  document.getElementById("cycleLabel").textContent =
    "Cycle " + currentCycle + " / 4";

  moveDot();

  if (currentPhase === 2) {
    lastBreathAward = 0;
  }
}

function updateScoreDisplay() {
  document.getElementById("scoreLabel").textContent = score;
  document.getElementById("distanceLabel").textContent = distance + " m";
}

function resetKite() {
  const kite = document.getElementById("kiteGame");
  kite.style.left = "8%";
  kite.classList.remove("flying");
}

function moveKite() {
  const kite = document.getElementById("kiteGame");
  const horizontal = Math.min(92, 8 + distance * 2.2);
  kite.style.left = horizontal + "%";
  kite.classList.add("flying");
}

function moveDot() {
  const dot = document.getElementById("movingDot");
  const progress = (4 - phaseTime) / 4;

  if (currentPhase === 0) {
    dot.style.left = "-14px";
    dot.style.top = (266 - progress * 280) + "px";
  }

  if (currentPhase === 1) {
    dot.style.top = "-14px";
    dot.style.left = (progress * 230 - 14) + "px";
  }

  if (currentPhase === 2) {
    dot.style.left = "217px";
    dot.style.top = (progress * 280 - 14) + "px";
  }

  if (currentPhase === 3) {
    dot.style.top = "266px";
    dot.style.left = (230 - progress * 230 - 14) + "px";
  }
}

function finishBreathing() {
  clearInterval(timer);
  stopMicrophone();

  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem("breatheBreakBestScore", bestScore);
  }

  document.getElementById("finalScore").textContent = score;
  document.getElementById("highestScore").textContent = bestScore;
  document.getElementById("completeArt").textContent = visualIcon();
  showScreen("complete");
}

function startAnotherRound() {
  showScreen("reason");
}

function stopBreathing() {
  clearInterval(timer);
  stopMicrophone();
  showScreen("home");
}

async function requestMicrophone() {
  await startMicrophone();
}

async function startMicrophone() {
  const status = document.getElementById("micStatus");

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    status.textContent = "This browser does not support microphone access. Breathing detection is unavailable.";
    return false;
  }

  try {
    stopMicrophone();

    microphoneStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true
      }
    });

    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const microphone = audioContext.createMediaStreamSource(microphoneStream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    audioData = new Uint8Array(analyser.fftSize);
    microphone.connect(analyser);

    calibrationFrames = 0;
    calibrationTotal = 0;
    breathThreshold = 0.04;
    status.textContent = "Listening... stay quiet for a moment to calibrate.";
    microphoneAnimation = requestAnimationFrame(readMicrophone);
    return true;
  } catch (error) {
    status.textContent = "Microphone access was not granted. Breathing detection is unavailable.";
    return false;
  }
}

function readMicrophone() {
  if (!analyser || !audioData) return;

  analyser.getByteTimeDomainData(audioData);
  let sum = 0;

  for (let i = 0; i < audioData.length; i++) {
    const value = (audioData[i] - 128) / 128;
    sum += value * value;
  }

  const rms = Math.sqrt(sum / audioData.length);
  const status = document.getElementById("micStatus");

  if (calibrationFrames < 30) {
    calibrationTotal += rms;
    calibrationFrames++;
    noiseFloor = calibrationTotal / calibrationFrames;
    breathThreshold = Math.max(MIN_BREATH_THRESHOLD, noiseFloor + BREATH_MARGIN);
    status.textContent = "Listening... stay quiet for a moment to calibrate.";
  } else {
    breathThreshold = Math.max(MIN_BREATH_THRESHOLD, noiseFloor + BREATH_MARGIN);

    if (rms > breathThreshold) {
      status.textContent = currentPhase === 2
        ? "Breath detected — keep breathing slowly."
        : "Sound detected. Follow the rectangle to breathe.";

      if (currentPhase === 2) {
        const now = performance.now();

        // Award points only once every half second during a detected exhale.
        if (now - lastBreathAward > 500) {
          score += 5;
          distance += 2;
          lastBreathAward = now;
          updateScoreDisplay();
          moveKite();
        }
      }
    } else if (currentPhase === 2) {
      status.textContent = "Breathe out slowly toward the microphone.";
    } else {
      status.textContent = "Microphone is listening. Follow the rectangle.";
    }
  }

  microphoneAnimation = requestAnimationFrame(readMicrophone);
}

function stopMicrophone() {
  if (microphoneAnimation) cancelAnimationFrame(microphoneAnimation);
  microphoneAnimation = null;

  if (microphoneStream) {
    microphoneStream.getTracks().forEach(track => track.stop());
    microphoneStream = null;
  }

  if (audioContext) {
    audioContext.close();
    audioContext = null;
  }

  analyser = null;
  audioData = null;
}

async function startMicTest() {
  const button = document.getElementById("micTestButton");
  const circle = document.getElementById("micTestCircle");
  const status = document.getElementById("micTestStatus");

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    status.textContent = "This browser does not support microphone access.";
    return;
  }

  try {
    stopMicTest();

    testStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true
      }
    });

    testAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    const microphone = testAudioContext.createMediaStreamSource(testStream);
    testAnalyser = testAudioContext.createAnalyser();
    testAnalyser.fftSize = 1024;
    testData = new Uint8Array(testAnalyser.fftSize);
    microphone.connect(testAnalyser);

    testCalibrationFrames = 0;
    testCalibrationTotal = 0;
    testThreshold = MIN_BREATH_THRESHOLD;
    button.textContent = "TESTING";
    button.disabled = true;
    circle.textContent = "Listening";
    status.textContent = "Stay quiet for a moment to calibrate.";
    testAnimation = requestAnimationFrame(readMicTest);
  } catch (error) {
    console.error(error);
    status.textContent = "Unable to use the microphone. Please check browser permissions.";
  }
}

function readMicTest() {
  if (!testAnalyser || !testData) return;

  testAnalyser.getByteTimeDomainData(testData);
  let sum = 0;

  for (let i = 0; i < testData.length; i++) {
    const value = (testData[i] - 128) / 128;
    sum += value * value;
  }

  const rms = Math.sqrt(sum / testData.length);
  const level = Math.min(100, Math.round(rms * 500));
  const circle = document.getElementById("micTestCircle");
  const meter = document.getElementById("testMeterFill");
  const status = document.getElementById("micTestStatus");

  meter.style.width = level + "%";

  if (testCalibrationFrames < 30) {
    testCalibrationTotal += rms;
    testCalibrationFrames++;
    testNoiseFloor = testCalibrationTotal / testCalibrationFrames;
    testThreshold = Math.max(MIN_BREATH_THRESHOLD, testNoiseFloor + BREATH_MARGIN);
    status.textContent = "Stay quiet for a moment to calibrate.";
  } else {
    testThreshold = Math.max(MIN_BREATH_THRESHOLD, testNoiseFloor + BREATH_MARGIN);

    if (rms > testThreshold) {
      circle.classList.add("blowing");
      circle.textContent = "Detected";
      status.textContent = "Blowing detected — sound intensity: " + level;
      circle.style.transform = `scale(${1 + Math.min(level, 60) / 400})`;
    } else {
      circle.classList.remove("blowing");
      circle.textContent = "Blow gently";
      status.textContent = "Listening — sound intensity: " + level;
      circle.style.transform = "scale(1)";
    }
  }

  testAnimation = requestAnimationFrame(readMicTest);
}

function stopMicTest() {
  if (testAnimation) cancelAnimationFrame(testAnimation);
  testAnimation = null;

  if (testStream) {
    testStream.getTracks().forEach(track => track.stop());
    testStream = null;
  }

  if (testAudioContext) {
    testAudioContext.close();
    testAudioContext = null;
  }

  const button = document.getElementById("micTestButton");
  const circle = document.getElementById("micTestCircle");
  const meter = document.getElementById("testMeterFill");

  if (button) {
    button.textContent = "START TEST";
    button.disabled = false;
  }
  if (circle) {
    circle.classList.remove("blowing");
    circle.textContent = "Waiting";
    circle.style.transform = "scale(1)";
  }
  if (meter) meter.style.width = "0%";

  testAnalyser = null;
  testData = null;
}
