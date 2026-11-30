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
  return selectedVisual === "balloon" ? "🎈" : selectedVisual === "dandelion" ? "🌼" : "🪁";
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
        autoGainControl: false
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
    breathThreshold = Math.max(0.035, noiseFloor + 0.025);
    status.textContent = "Listening... stay quiet for a moment to calibrate.";
  } else {
    breathThreshold = Math.max(0.035, noiseFloor + 0.025);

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
