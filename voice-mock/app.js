import { createVoiceClient } from "./voiceClient.js";
import {
  loadDemoValues,
  saveDemoValues,
  loadMockRules,
  saveMockRules,
  resetMockDefaults,
  matchMockResponse,
} from "./mockResponses.js";

const MAX_RECORD_MS = 25000;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const VAD_NOISE_CALIBRATION_MS = 260;
const VAD_MIN_SPEECH_RMS = 0.028;
const VAD_NOISE_MULTIPLIER = 2.4;
const VAD_SUSTAIN_MS = 180;
const VAD_SILENCE_STOP_MS = 1500;
const VAD_INITIAL_SILENCE_HANDSFREE_MS = 10000;
const ECHO_GUARD_MS = 450;
const DUP_GUARD_WINDOW_MS = 4000;
const MAX_TTS_CACHE_ITEMS = 20;

const MIC_ICON = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;
const STOP_ICON = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="3"/></svg>`;

const voice = createVoiceClient({ baseUrl: "" }); // Same-origin relative URLs

const state = {
  activeTab: "assistant",
  busy: false,
  recorder: null,
  stream: null,
  audioCtx: null,
  analyser: null,
  rafId: null,
  timerId: null,
  resumeTimerId: null,
  recordStart: 0,
  chunks: [],
  recordingTarget: null, // "stt" | "assistant"
  currentAudio: null,
  ttsObjectUrl: null,
  ttsRafId: null,
  lastRetryFn: null,
  // Hands-free loop state
  handsFreeActive: false,
  // VAD state
  vad: {
    noiseSum: 0,
    noiseCount: 0,
    noiseFloor: 0.01,
    speechStarted: false,
    speechAccumMs: 0,
    lastSpeechTs: 0,
    lastFrameTs: 0,
    peakRms: 0,
  },
  // Performance guards
  lastAudioSig: null,
  lastAudioTs: 0,
  ttsCache: new Map(),
};

const $ = (id) => document.getElementById(id);

const els = {
  statusBackend: $("status-backend"),
  statusStt: $("status-stt"),
  statusTts: $("status-tts"),
  globalLang: $("global-lang"),
  btnClearAll: $("btn-clear-all"),
  btnSettings: $("btn-settings"),
  btnInspector: $("btn-inspector"),
  banner: $("banner"),
  bannerMsg: $("banner-msg"),
  bannerRetry: $("banner-retry"),
  bannerDismiss: $("banner-dismiss"),
  // STT
  sttWave: $("stt-wave"),
  sttMicBtn: $("stt-mic-btn"),
  sttMicIcon: $("stt-mic-icon"),
  sttDot: $("stt-dot"),
  sttStateText: $("stt-state-text"),
  sttTimer: $("stt-timer"),
  sttFileInput: $("stt-file-input"),
  sttPlaybackWrap: $("stt-playback-wrap"),
  sttAudioPlayer: $("stt-audio-player"),
  sttOutput: $("stt-output"),
  sttLangBadge: $("stt-lang-badge"),
  sttLatency: $("stt-latency"),
  sttCopy: $("stt-copy"),
  sttAgain: $("stt-again"),
  sttClear: $("stt-clear"),
  // TTS
  ttsInput: $("tts-input"),
  ttsCharCount: $("tts-char-count"),
  ttsLang: $("tts-lang"),
  ttsGenerate: $("tts-generate"),
  ttsClear: $("tts-clear"),
  ttsLatency: $("tts-latency"),
  ttsPlayerCard: $("tts-player-card"),
  ttsWave: $("tts-wave"),
  ttsProgress: $("tts-progress"),
  ttsCurTime: $("tts-cur-time"),
  ttsDurTime: $("tts-dur-time"),
  ttsPlay: $("tts-play"),
  ttsPause: $("tts-pause"),
  ttsStop: $("tts-stop"),
  ttsReplay: $("tts-replay"),
  ttsDownload: $("tts-download"),
  // Assistant
  asstFeed: $("asst-feed"),
  asstEmpty: $("asst-empty"),
  asstWave: $("asst-wave"),
  asstMicBtn: $("asst-mic-btn"),
  asstMicIcon: $("asst-mic-icon"),
  asstDot: $("asst-dot"),
  asstStateText: $("asst-state-text"),
  asstTimer: $("asst-timer"),
  asstHandsFree: $("asst-handsfree"),
  asstAutoplay: $("asst-autoplay"),
  asstStopSpeak: $("asst-stop-speak"),
  asstEndConv: $("asst-end-conv"),
  asstForm: $("asst-form"),
  asstInput: $("asst-input"),
  asstSend: $("asst-send"),
  // Inspector
  inspectorDrawer: $("inspector-drawer"),
  inspectorClose: $("inspector-close"),
  insBackend: $("ins-backend"),
  insStt: $("ins-stt"),
  insTts: $("ins-tts"),
  insHttp: $("ins-http"),
  insLang: $("ins-lang"),
  insCat: $("ins-cat"),
  insSttMs: $("ins-stt-ms"),
  insTtsMs: $("ins-tts-ms"),
  insTotalMs: $("ins-total-ms"),
  insAudio: $("ins-audio"),
  insTranscript: $("ins-transcript"),
  insResponse: $("ins-response"),
  insJson: $("ins-json"),
  // Settings
  settingsDrawer: $("settings-drawer"),
  settingsClose: $("settings-close"),
  demoValuesGrid: $("demo-values-grid"),
  btnSaveValues: $("btn-save-values"),
  btnResetRules: $("btn-reset-rules"),
  addRuleForm: $("add-rule-form"),
  ruleCategory: $("rule-category"),
  ruleKeywords: $("rule-keywords"),
  ruleLang: $("rule-lang"),
  ruleResponse: $("rule-response"),
  rulesList: $("rules-list"),
};

function showBanner(msg, { isError = false, retryFn = null } = {}) {
  if (!msg) {
    els.banner.classList.add("hidden");
    state.lastRetryFn = null;
    return;
  }
  els.bannerMsg.textContent = msg;
  els.banner.classList.toggle("is-error", isError);
  els.bannerRetry.classList.toggle("hidden", !retryFn);
  state.lastRetryFn = retryFn;
  els.banner.classList.remove("hidden");
}

function setPill(node, text, variant) {
  node.textContent = text;
  node.className = `pill pill-${variant}`;
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

async function computeBlobSignature(blob) {
  try {
    if (crypto?.subtle?.digest) {
      const buf = await blob.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", buf);
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    // Fallback below
  }
  return `${blob.size}:${blob.type}:${Math.floor(Date.now() / 1000)}`;
}

async function getCachedTts(text, languageCode) {
  const key = `${languageCode}::${text.trim()}`;
  const cached = state.ttsCache.get(key);
  if (cached) {
    return { ...cached, latencyMs: 0, cached: true };
  }
  const res = await voice.textToSpeech(text, languageCode, { codec: "mp3" });
  if (state.ttsCache.size >= MAX_TTS_CACHE_ITEMS) {
    const oldest = state.ttsCache.keys().next().value;
    if (oldest !== undefined) state.ttsCache.delete(oldest);
  }
  state.ttsCache.set(key, res);
  return { ...res, cached: false };
}

function updateInspector(fields = {}) {
  if (fields.httpStatus !== undefined) els.insHttp.textContent = String(fields.httpStatus);
  if (fields.lang !== undefined) els.insLang.textContent = fields.lang || "—";
  if (fields.category !== undefined) els.insCat.textContent = fields.category || "—";
  if (fields.sttMs !== undefined) els.insSttMs.textContent = fields.sttMs === null ? "—" : `${fields.sttMs} ms`;
  if (fields.ttsMs !== undefined) {
    els.insTtsMs.textContent =
      fields.ttsMs === null ? "—" : fields.ttsCached ? "0 ms (cached)" : `${fields.ttsMs} ms`;
  }
  if (fields.totalMs !== undefined) els.insTotalMs.textContent = fields.totalMs === null ? "—" : `${fields.totalMs} ms`;
  if (fields.audioInfo !== undefined) els.insAudio.textContent = fields.audioInfo || "—";
  if (fields.transcript !== undefined) els.insTranscript.textContent = fields.transcript || "—";
  if (fields.response !== undefined) els.insResponse.textContent = fields.response || "—";
  if (fields.json !== undefined) els.insJson.textContent = JSON.stringify(fields.json, null, 2);
}

function drawFlatWave(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#e5e5ea";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, canvas.height / 2);
  ctx.lineTo(canvas.width, canvas.height / 2);
  ctx.stroke();
}

function animatePlaybackWave(canvas, audioEl) {
  if (!audioEl || audioEl.paused || audioEl.ended) {
    drawFlatWave(canvas);
    return;
  }
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const t = performance.now() / 160;
  const bars = 44;
  const gap = w / bars;
  ctx.fillStyle = "#f97316";
  for (let i = 0; i < bars; i += 1) {
    const amp = 0.22 + 0.65 * Math.abs(Math.sin(t + i * 0.45));
    const bh = Math.max(4, amp * (h - 8));
    ctx.beginPath();
    ctx.roundRect(i * gap + gap * 0.25, (h - bh) / 2, Math.max(3, gap * 0.5), bh, 2.5);
    ctx.fill();
  }
  state.ttsRafId = requestAnimationFrame(() => animatePlaybackWave(canvas, audioEl));
}

function clearResumeTimer() {
  if (state.resumeTimerId) {
    clearTimeout(state.resumeTimerId);
    state.resumeTimerId = null;
  }
}

function stopPlayback() {
  clearResumeTimer();
  if (state.ttsRafId) {
    cancelAnimationFrame(state.ttsRafId);
    state.ttsRafId = null;
  }
  if (state.currentAudio) {
    state.currentAudio.pause();
    state.currentAudio.currentTime = 0;
    state.currentAudio = null;
  }
  els.asstStopSpeak.disabled = true;
  drawFlatWave(els.ttsWave);
  if (state.activeTab === "assistant" && !state.recorder && !state.busy) {
    setAsstState("ready", state.handsFreeActive ? "Hands-free paused" : "Ready — auto-stops 1.5s after speech");
  }
}

function releaseMic() {
  if (state.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
  if (state.audioCtx) {
    state.audioCtx.close().catch(() => {});
    state.audioCtx = null;
    state.analyser = null;
  }
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  state.recorder = null;
  state.recordingTarget = null;
  els.sttMicBtn.classList.remove("vad-active");
  els.asstMicBtn.classList.remove("vad-active");
  drawFlatWave(els.sttWave);
  drawFlatWave(els.asstWave);
}

function endConversation(reason) {
  state.handsFreeActive = false;
  els.asstHandsFree.checked = false;
  els.asstEndConv.classList.add("hidden");
  clearResumeTimer();
  stopPlayback();
  if (state.recorder) {
    state.recorder.onstop = () => releaseMic();
    state.recorder.stop();
  } else {
    releaseMic();
  }
  setAsstState("ready", reason || "Conversation ended — ready");
}

function scheduleHandsFreeListen() {
  clearResumeTimer();
  if (!state.handsFreeActive || state.activeTab !== "assistant" || document.hidden) return;
  if (state.busy || state.recorder) return;

  setAsstState("ready", "Preparing mic for next turn...");
  // Echo-guard cooldown prevents recording the tail end of speaker audio
  state.resumeTimerId = setTimeout(() => {
    state.resumeTimerId = null;
    if (
      state.handsFreeActive &&
      state.activeTab === "assistant" &&
      !document.hidden &&
      !state.busy &&
      !state.recorder &&
      (!state.currentAudio || state.currentAudio.paused || state.currentAudio.ended)
    ) {
      startRecording("assistant");
    }
  }, ECHO_GUARD_MS);
}

function setSttState(mode, label) {
  els.sttMicBtn.className = `mic-circle state-${mode}`;
  els.sttMicIcon.innerHTML = mode === "listening" ? STOP_ICON : MIC_ICON;
  els.sttDot.className = `state-dot ${mode === "ready" ? "" : mode}`;
  els.sttStateText.textContent = label;
  els.sttTimer.classList.toggle("hidden", mode !== "listening");
}

function setAsstState(mode, label) {
  els.asstMicBtn.className = `mic-circle large state-${mode}`;
  els.asstMicIcon.innerHTML = mode === "listening" ? STOP_ICON : MIC_ICON;
  els.asstDot.className = `state-dot ${mode === "ready" ? "" : mode}`;
  els.asstStateText.textContent = label;
  els.asstTimer.classList.toggle("hidden", mode !== "listening");
  els.asstSend.disabled = mode === "processing";
  els.asstEndConv.classList.toggle("hidden", !state.handsFreeActive);
}

function pickRecorderMime() {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
  return ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((m) =>
    MediaRecorder.isTypeSupported(m)
  ) || "";
}

function runVadAndDrawWave(canvas, target) {
  if (!state.analyser || !state.recorder) {
    drawFlatWave(canvas);
    return;
  }

  const now = performance.now();
  const dt = Math.max(0, Math.min(100, now - (state.vad.lastFrameTs || now)));
  state.vad.lastFrameTs = now;

  const len = state.analyser.fftSize;
  const data = new Uint8Array(len);
  state.analyser.getByteTimeDomainData(data);

  // Compute RMS energy for robust background-noise-resistant speech detection
  let sqSum = 0;
  for (let i = 0; i < len; i += 1) {
    const sample = (data[i] - 128) / 128;
    sqSum += sample * sample;
  }
  const rms = Math.sqrt(sqSum / len);
  if (rms > state.vad.peakRms) state.vad.peakRms = rms;

  const elapsedMs = Date.now() - state.recordStart;
  const micBtn = target === "stt" ? els.sttMicBtn : els.asstMicBtn;
  const stateLabel = target === "stt" ? els.sttStateText : els.asstStateText;

  if (elapsedMs < VAD_NOISE_CALIBRATION_MS) {
    state.vad.noiseSum += rms;
    state.vad.noiseCount += 1;
    state.vad.noiseFloor = Math.min(0.04, state.vad.noiseSum / state.vad.noiseCount);
  } else {
    const threshold = Math.max(VAD_MIN_SPEECH_RMS, state.vad.noiseFloor * VAD_NOISE_MULTIPLIER);
    if (rms >= threshold) {
      state.vad.speechAccumMs += dt;
      state.vad.lastSpeechTs = now;
      if (state.vad.speechAccumMs >= VAD_SUSTAIN_MS && !state.vad.speechStarted) {
        state.vad.speechStarted = true;
      }
      if (state.vad.speechStarted) {
        micBtn.classList.add("vad-active");
        stateLabel.textContent = "Speech detected — listening...";
      }
    } else {
      if (!state.vad.speechStarted) {
        state.vad.speechAccumMs = Math.max(0, state.vad.speechAccumMs - dt * 0.5);
        micBtn.classList.remove("vad-active");
        if (state.handsFreeActive && target === "assistant" && elapsedMs >= VAD_INITIAL_SILENCE_HANDSFREE_MS) {
          endConversation("No speech detected — hands-free paused");
          return;
        }
      } else {
        micBtn.classList.remove("vad-active");
        const silenceMs = now - state.vad.lastSpeechTs;
        if (silenceMs >= 450) {
          const remain = Math.max(0, (VAD_SILENCE_STOP_MS - silenceMs) / 1000).toFixed(1);
          stateLabel.textContent = `Pause detected — sending in ${remain}s`;
        }
        if (silenceMs >= VAD_SILENCE_STOP_MS) {
          stopRecording();
          return;
        }
      }
    }
  }

  // Draw crisp live waveform
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const bars = 46;
  const gap = w / bars;
  const step = Math.floor(len / bars);
  ctx.fillStyle = state.vad.speechStarted ? "#f97316" : "#fb923c";
  for (let i = 0; i < bars; i += 1) {
    let sum = 0;
    for (let j = 0; j < step; j += 1) sum += Math.abs(data[i * step + j] - 128) / 128;
    const avg = sum / step;
    const bh = Math.max(4, Math.min(h - 6, avg * h * 3.8));
    ctx.beginPath();
    ctx.roundRect(i * gap + gap * 0.25, (h - bh) / 2, Math.max(3, gap * 0.5), bh, 2.5);
    ctx.fill();
  }

  state.rafId = requestAnimationFrame(() => runVadAndDrawWave(canvas, target));
}

async function startRecording(target) {
  if (state.busy || state.recorder) return;

  if (target === "assistant" && state.currentAudio && !state.currentAudio.paused && !state.currentAudio.ended) {
    showBanner("Assistant is speaking. Click 'Stop Audio' before recording.");
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showBanner("Microphone API is unavailable in this browser. Open via http://localhost:4000/voice-mock/.", { isError: true });
    return;
  }

  clearResumeTimer();
  stopPlayback();
  showBanner("");

  if (target === "assistant" && els.asstHandsFree.checked) {
    state.handsFreeActive = true;
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch (err) {
    state.handsFreeActive = false;
    els.asstHandsFree.checked = false;
    const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
    const missing = err?.name === "NotFoundError";
    showBanner(
      denied
        ? "Microphone permission denied. Allow mic access in your browser bar or use text/file input."
        : missing
          ? "No microphone detected. Connect a microphone or upload an audio file."
          : `Unable to access microphone: ${err?.message || "unknown error"}`,
      { isError: true }
    );
    return;
  }

  state.stream = stream;
  state.chunks = [];
  state.recordingTarget = target;
  state.vad = {
    noiseSum: 0,
    noiseCount: 0,
    noiseFloor: 0.01,
    speechStarted: false,
    speechAccumMs: 0,
    lastSpeechTs: performance.now(),
    lastFrameTs: performance.now(),
    peakRms: 0,
  };

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (AudioCtx) {
    state.audioCtx = new AudioCtx();
    const src = state.audioCtx.createMediaStreamSource(stream);
    state.analyser = state.audioCtx.createAnalyser();
    state.analyser.fftSize = 256;
    src.connect(state.analyser);
  }

  const mime = pickRecorderMime();
  try {
    state.recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  } catch {
    releaseMic();
    showBanner("This browser does not support a compatible audio recording format.", { isError: true });
    return;
  }

  const canvas = target === "stt" ? els.sttWave : els.asstWave;
  const timerEl = target === "stt" ? els.sttTimer : els.asstTimer;
  const setState = target === "stt" ? setSttState : setAsstState;

  state.recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) state.chunks.push(e.data);
  };

  state.recorder.onstop = async () => {
    const spoke = state.vad.speechStarted;
    const peakRms = state.vad.peakRms;
    const recMime = state.recorder?.mimeType || mime || "audio/webm";
    const blob = new Blob(state.chunks, { type: recMime });
    releaseMic();

    if (blob.size < 400 || (!spoke && peakRms < VAD_MIN_SPEECH_RMS)) {
      setState("ready", target === "stt" ? "No speech detected — ready" : "No speech detected — ready");
      showBanner("No clear speech detected (ignored silence/background noise). Please try again.");
      if (state.handsFreeActive && target === "assistant") {
        endConversation("Paused — no speech detected");
      }
      return;
    }

    if (blob.size > MAX_UPLOAD_BYTES) {
      setState("error", "File too large");
      showBanner("Recording exceeded the 10 MB limit. Please record a shorter clip.", { isError: true });
      return;
    }

    // Prevent duplicate rapid audio submissions (double clicks / accidental re-sends)
    const sig = await computeBlobSignature(blob);
    const now = Date.now();
    if (state.lastAudioSig === sig && now - state.lastAudioTs < DUP_GUARD_WINDOW_MS) {
      showBanner("Duplicate audio submission ignored.");
      setState("ready", "Ready");
      return;
    }
    state.lastAudioSig = sig;
    state.lastAudioTs = now;

    if (target === "stt") {
      await runSttLab(blob, true);
    } else {
      await runAssistantAudioTurn(blob);
    }
  };

  state.recorder.start(200);
  state.recordStart = Date.now();
  setState("listening", "Listening for speech... (auto-stops 1.5s after pause)");
  timerEl.textContent = "0:00 / 0:25";
  runVadAndDrawWave(canvas, target);

  state.timerId = setInterval(() => {
    const elapsed = Math.floor((Date.now() - state.recordStart) / 1000);
    timerEl.textContent = `0:${String(elapsed).padStart(2, "0")} / 0:25`;
    if (Date.now() - state.recordStart >= MAX_RECORD_MS) {
      stopRecording();
    }
  }, 250);
}

function stopRecording() {
  if (state.recorder && state.recorder.state !== "inactive") {
    state.recorder.stop();
  } else {
    releaseMic();
  }
}

// ---------- Health ----------
async function refreshHealth() {
  try {
    const { data } = await voice.getHealth();
    const p = data.providers || {};
    setPill(els.statusBackend, "Backend: Online", "ok");
    setPill(els.statusStt, p.sttConfigured ? "STT: Ready" : "STT: Key Missing", p.sttConfigured ? "ok" : "warn");
    setPill(els.statusTts, p.ttsConfigured ? "TTS: Ready" : "TTS: Key Missing", p.ttsConfigured ? "ok" : "warn");
    els.insBackend.textContent = "Online";
    els.insStt.textContent = p.sttConfigured ? "Configured" : "Key missing";
    els.insTts.textContent = p.ttsConfigured ? "Configured" : "Key missing";
    if (!p.sttConfigured || !p.ttsConfigured) {
      showBanner("SARVAM_API_KEY is missing in backend/.env. Add it and restart the backend.");
    }
  } catch (err) {
    setPill(els.statusBackend, "Backend: Offline", "err");
    setPill(els.statusStt, "STT: —", "neutral");
    setPill(els.statusTts, "TTS: —", "neutral");
    els.insBackend.textContent = "Offline";
    showBanner(err.message, { isError: true, retryFn: refreshHealth });
  }
}

// ---------- Tab 1: STT Lab ----------
async function runSttLab(blob, savePlayback = true) {
  if (state.busy) return;
  state.busy = true;
  setSttState("processing", "Transcribing with Sarvam AI...");
  showBanner("");

  if (savePlayback) {
    els.sttAudioPlayer.src = URL.createObjectURL(blob);
    els.sttPlaybackWrap.classList.remove("hidden");
  }

  try {
    const res = await voice.speechToText(blob, {
      languageCode: els.globalLang.value,
      mode: "codemix",
    });
    els.sttOutput.value = res.transcript || "";
    els.sttLangBadge.textContent = `Detected: ${res.languageCode || "unknown"}`;
    els.sttLatency.textContent = `${res.latencyMs} ms`;
    setSttState("ready", "Transcription complete");
    updateInspector({
      httpStatus: res.httpStatus,
      lang: res.languageCode,
      category: "STT Lab (no mock)",
      sttMs: res.latencyMs,
      ttsMs: null,
      ttsCached: false,
      totalMs: res.latencyMs,
      audioInfo: `${blob.type || "audio"} / ${blob.size} B`,
      transcript: res.transcript,
      response: "—",
      json: res.sanitized,
    });
  } catch (err) {
    setSttState("error", "Transcription failed");
    showBanner(err.message, { isError: true, retryFn: () => runSttLab(blob, false) });
    updateInspector({ httpStatus: err.status || "ERR", json: err.sanitized || { code: err.code, message: err.message } });
  } finally {
    state.busy = false;
  }
}

// ---------- Tab 2: TTS Lab ----------
async function runTtsLab() {
  if (state.busy) return;
  const text = els.ttsInput.value.trim();
  if (!text) {
    showBanner("Please enter text before generating speech.", { isError: true });
    return;
  }
  state.busy = true;
  stopPlayback();
  els.ttsGenerate.disabled = true;
  els.ttsGenerate.textContent = "Generating...";
  showBanner("");

  try {
    const res = await getCachedTts(text, els.ttsLang.value);
    els.ttsLatency.textContent = res.cached ? "0 ms (cached)" : `${res.latencyMs} ms`;

    if (state.ttsObjectUrl) URL.revokeObjectURL(state.ttsObjectUrl);
    const bytes = Uint8Array.from(atob(res.audio.base64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: res.audio.mimeType || "audio/mpeg" });
    state.ttsObjectUrl = URL.createObjectURL(blob);
    els.ttsDownload.href = state.ttsObjectUrl;
    els.ttsDownload.download = `haulway-${res.languageCode}.mp3`;
    els.ttsPlayerCard.classList.remove("hidden");
    els.ttsProgress.value = "0";
    els.ttsCurTime.textContent = "0:00";
    els.ttsDurTime.textContent = "0:00";

    updateInspector({
      httpStatus: res.httpStatus,
      lang: res.languageCode,
      category: "TTS Lab (no mock)",
      sttMs: null,
      ttsMs: res.latencyMs,
      ttsCached: res.cached,
      totalMs: res.latencyMs,
      audioInfo: `${res.audio.mimeType} / ${res.audioSizeBytes} B`,
      transcript: "—",
      response: text,
      json: res.sanitized,
    });

    playTtsLabAudio();
  } catch (err) {
    showBanner(err.message, { isError: true, retryFn: runTtsLab });
    updateInspector({ httpStatus: err.status || "ERR", json: err.sanitized || { code: err.code, message: err.message } });
  } finally {
    els.ttsGenerate.disabled = false;
    els.ttsGenerate.textContent = "Generate Speech";
    state.busy = false;
  }
}

function playTtsLabAudio(restart = false) {
  if (!state.ttsObjectUrl) return;
  if (!state.currentAudio || state.currentAudio.dataset?.kind !== "ttslab") {
    stopPlayback();
    const audio = new Audio(state.ttsObjectUrl);
    audio.dataset.kind = "ttslab";
    state.currentAudio = audio;

    audio.addEventListener("loadedmetadata", () => {
      els.ttsDurTime.textContent = formatTime(audio.duration);
    });
    audio.addEventListener("timeupdate", () => {
      if (audio.duration > 0) {
        els.ttsProgress.value = String((audio.currentTime / audio.duration) * 100);
        els.ttsCurTime.textContent = formatTime(audio.currentTime);
      }
    });
    audio.addEventListener("ended", () => {
      els.ttsProgress.value = "100";
      if (state.ttsRafId) cancelAnimationFrame(state.ttsRafId);
      drawFlatWave(els.ttsWave);
    });
  }
  if (restart) state.currentAudio.currentTime = 0;
  state.currentAudio
    .play()
    .then(() => animatePlaybackWave(els.ttsWave, state.currentAudio))
    .catch(() => showBanner("Browser blocked autoplay. Click Play to hear the generated speech."));
}

// ---------- Tab 3: Voice Assistant ----------
function appendChatBubble(role, text, metaItems = [], replayAudio = null) {
  els.asstEmpty.classList.add("hidden");
  const wrap = document.createElement("div");
  wrap.className = `msg ${role === "user" ? "msg-user" : "msg-bot"}`;
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  wrap.appendChild(bubble);

  const meta = document.createElement("div");
  meta.className = "msg-meta";
  for (const item of metaItems) {
    const tag = document.createElement("span");
    tag.className = `tag ${item.accent ? "tag-accent" : ""}`;
    tag.textContent = item.label;
    meta.appendChild(tag);
  }
  if (replayAudio) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-outline btn-xs";
    btn.textContent = "Replay Voice";
    btn.addEventListener("click", () => playAssistantAudio(replayAudio, false));
    meta.appendChild(btn);
  }
  if (meta.children.length > 0) wrap.appendChild(meta);

  els.asstFeed.appendChild(wrap);
  els.asstFeed.scrollTop = els.asstFeed.scrollHeight;
}

function playAssistantAudio(audioObj, allowHandsFreeContinue = true) {
  if (!audioObj?.dataUrl && !audioObj?.base64) return;
  stopPlayback();
  const src = audioObj.dataUrl || `data:${audioObj.mimeType || "audio/mpeg"};base64,${audioObj.base64}`;
  const audio = new Audio(src);
  state.currentAudio = audio;
  els.asstStopSpeak.disabled = false;
  setAsstState("speaking", "Speaking response...");

  audio.addEventListener("ended", () => {
    state.currentAudio = null;
    els.asstStopSpeak.disabled = true;
    drawFlatWave(els.asstWave);
    if (allowHandsFreeContinue && state.handsFreeActive) {
      scheduleHandsFreeListen();
    } else {
      setAsstState("ready", "Ready — auto-stops 1.5s after speech");
    }
  });

  audio.addEventListener("error", () => {
    state.currentAudio = null;
    els.asstStopSpeak.disabled = true;
    setAsstState("error", "Audio playback failed");
    showBanner("Unable to play audio clip.");
  });

  audio
    .play()
    .then(() => animatePlaybackWave(els.asstWave, audio))
    .catch(() => {
      state.currentAudio = null;
      els.asstStopSpeak.disabled = true;
      setAsstState("ready", "Autoplay blocked — tap Replay Voice");
      showBanner("Autoplay was blocked by your browser. Click Replay Voice on the message.");
    });
}

async function processAssistantTranscript({ transcript, detectedLang, sttMs = null, modality = "voice", audioSize = 0 }) {
  const totalStart = performance.now();
  appendChatBubble("user", transcript, [
    { label: modality },
    ...(detectedLang ? [{ label: detectedLang }] : []),
    ...(sttMs !== null ? [{ label: `STT ${sttMs} ms` }] : []),
  ]);

  const decision = matchMockResponse(transcript, detectedLang || els.globalLang.value);
  setAsstState("processing", "Synthesizing Sarvam voice...");

  let ttsRes = null;
  let ttsError = null;
  try {
    ttsRes = await getCachedTts(decision.text, decision.languageCode);
  } catch (err) {
    ttsError = err;
    showBanner(`TTS unavailable: ${err.message} (showing text response)`);
  }

  const totalMs = (sttMs || 0) + Math.round(performance.now() - totalStart);
  const meta = [
    { label: decision.category, accent: true },
    { label: "Simulated Demo" },
    { label: decision.languageCode },
    ...(ttsRes ? [{ label: ttsRes.cached ? "TTS 0 ms (cached)" : `TTS ${ttsRes.latencyMs} ms` }] : []),
    { label: `Total ${totalMs} ms` },
  ];

  appendChatBubble("bot", decision.text, meta, ttsRes?.audio || null);

  updateInspector({
    httpStatus: ttsRes?.httpStatus || ttsError?.status || 200,
    lang: detectedLang || decision.languageCode,
    category: decision.category,
    sttMs,
    ttsMs: ttsRes?.latencyMs ?? null,
    ttsCached: Boolean(ttsRes?.cached),
    totalMs,
    audioInfo: ttsRes
      ? `${ttsRes.audio.mimeType} / ${ttsRes.audioSizeBytes} B`
      : audioSize
        ? `in: ${audioSize} B / no TTS`
        : "—",
    transcript,
    response: decision.text,
    json: {
      demoOnly: true,
      mockDecision: {
        category: decision.category,
        languageCode: decision.languageCode,
        matchedKeyword: decision.matchedKeyword,
        isFallback: decision.isFallback,
      },
      tts: ttsRes ? { ...ttsRes.sanitized, cached: ttsRes.cached } : { error: ttsError?.code || "TTS_SKIPPED" },
    },
  });

  if (ttsRes?.audio && els.asstAutoplay.checked) {
    playAssistantAudio(ttsRes.audio, true);
  } else if (state.handsFreeActive) {
    scheduleHandsFreeListen();
  } else {
    setAsstState("ready", "Ready — auto-stops 1.5s after speech");
  }
}

async function runAssistantAudioTurn(blob) {
  if (state.busy) return;
  state.busy = true;
  setAsstState("processing", "Transcribing speech...");
  showBanner("");

  try {
    const stt = await voice.speechToText(blob, {
      languageCode: els.globalLang.value,
      mode: "codemix",
    });
    if (!stt.transcript || !stt.transcript.trim()) {
      setAsstState("error", "Empty transcription");
      showBanner("No clear speech was detected. Please speak again or type below.");
      return;
    }
    await processAssistantTranscript({
      transcript: stt.transcript,
      detectedLang: stt.languageCode,
      sttMs: stt.latencyMs,
      modality: "voice",
      audioSize: blob.size,
    });
  } catch (err) {
    setAsstState("error", "Error — ready to retry");
    showBanner(err.message, { isError: true, retryFn: () => runAssistantAudioTurn(blob) });
    updateInspector({ httpStatus: err.status || "ERR", json: err.sanitized || { code: err.code, message: err.message } });
  } finally {
    state.busy = false;
    if (
      state.handsFreeActive &&
      (!state.currentAudio || state.currentAudio.paused || state.currentAudio.ended) &&
      !state.recorder &&
      !state.resumeTimerId
    ) {
      // Only auto-resume if playback isn't already driving continuation
    }
  }
}

async function runAssistantTextTurn(text) {
  const clean = text.trim();
  if (!clean || state.busy) return;
  state.busy = true;
  clearResumeTimer();
  stopPlayback();
  showBanner("");
  try {
    await processAssistantTranscript({
      transcript: clean,
      detectedLang: els.globalLang.value === "unknown" ? null : els.globalLang.value,
      sttMs: null,
      modality: "text",
    });
  } finally {
    state.busy = false;
  }
}

// ---------- Settings Drawer ----------
function renderSettings() {
  const values = loadDemoValues();
  els.demoValuesGrid.innerHTML = "";
  for (const [key, val] of Object.entries(values)) {
    const lbl = document.createElement("label");
    lbl.textContent = key;
    const input = document.createElement("input");
    input.type = "text";
    input.dataset.valueKey = key;
    input.value = val;
    lbl.appendChild(input);
    els.demoValuesGrid.appendChild(lbl);
  }

  const rules = loadMockRules();
  els.rulesList.innerHTML = "";
  rules.forEach((rule, idx) => {
    const item = document.createElement("div");
    item.className = "rule-item";

    const head = document.createElement("div");
    head.className = "rule-item-head";
    const title = document.createElement("strong");
    title.textContent = `${rule.category} (${rule.language})`;
    head.appendChild(title);

    const actions = document.createElement("div");
    actions.className = "btn-row";
    if (rule.isCustom) {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn-ghost btn-xs";
      del.textContent = "Delete";
      del.addEventListener("click", () => {
        const next = loadMockRules().filter((r) => r.id !== rule.id);
        saveMockRules(next);
        renderSettings();
      });
      actions.appendChild(del);
    }
    head.appendChild(actions);

    const kw = document.createElement("span");
    kw.className = "hint mono";
    kw.textContent = `Keywords: ${(rule.keywords || []).join(", ")}`;

    const ta = document.createElement("textarea");
    ta.rows = 2;
    ta.value = rule.response;
    ta.addEventListener("change", () => {
      const all = loadMockRules();
      if (all[idx]) {
        all[idx].response = ta.value;
        saveMockRules(all);
        state.ttsCache.clear();
      }
    });

    item.appendChild(head);
    item.appendChild(kw);
    item.appendChild(ta);
    els.rulesList.appendChild(item);
  });
}

// ---------- Tabs & Lifecycle Events ----------
document.addEventListener("visibilitychange", () => {
  if (document.hidden && (state.recorder || state.handsFreeActive || state.currentAudio)) {
    endConversation("Paused — tab hidden");
  }
});

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const next = btn.dataset.tab;
    if (next !== "assistant" && state.handsFreeActive) {
      state.handsFreeActive = false;
      els.asstHandsFree.checked = false;
      els.asstEndConv.classList.add("hidden");
    }
    clearResumeTimer();
    if (state.recorder) stopRecording();
    stopPlayback();
    state.activeTab = next;
    document.querySelectorAll(".tab").forEach((t) => {
      const active = t.dataset.tab === next;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", String(active));
    });
    $("panel-stt").classList.toggle("hidden", next !== "stt");
    $("panel-tts").classList.toggle("hidden", next !== "tts");
    $("panel-assistant").classList.toggle("hidden", next !== "assistant");
  });
});

els.sttMicBtn.addEventListener("click", () => {
  if (state.recorder && state.recordingTarget === "stt") stopRecording();
  else startRecording("stt");
});
els.sttAgain.addEventListener("click", () => {
  if (!state.recorder) startRecording("stt");
});
els.sttCopy.addEventListener("click", async () => {
  if (!els.sttOutput.value) return;
  try {
    await navigator.clipboard.writeText(els.sttOutput.value);
    els.sttCopy.textContent = "Copied";
    setTimeout(() => (els.sttCopy.textContent = "Copy Text"), 1200);
  } catch {
    showBanner("Clipboard access denied.");
  }
});
els.sttClear.addEventListener("click", () => {
  els.sttOutput.value = "";
  els.sttLangBadge.textContent = "Detected: —";
  els.sttLatency.textContent = "—";
  els.sttPlaybackWrap.classList.add("hidden");
  setSttState("ready", "Ready — click to record");
});
els.sttFileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > MAX_UPLOAD_BYTES) {
    showBanner("File exceeds the 10 MB upload limit.", { isError: true });
    return;
  }
  await runSttLab(file, true);
});

els.ttsInput.addEventListener("input", () => {
  els.ttsCharCount.textContent = `${els.ttsInput.value.length} / 2500`;
});
document.querySelectorAll(".tts-preset").forEach((chip) => {
  chip.addEventListener("click", () => {
    els.ttsLang.value = chip.dataset.lang;
    els.ttsInput.value = chip.dataset.text;
    els.ttsCharCount.textContent = `${els.ttsInput.value.length} / 2500`;
  });
});
els.ttsGenerate.addEventListener("click", runTtsLab);
els.ttsPlay.addEventListener("click", () => playTtsLabAudio(false));
els.ttsPause.addEventListener("click", () => {
  if (state.currentAudio) state.currentAudio.pause();
});
els.ttsStop.addEventListener("click", () => {
  stopPlayback();
  els.ttsProgress.value = "0";
  els.ttsCurTime.textContent = "0:00";
});
els.ttsReplay.addEventListener("click", () => playTtsLabAudio(true));
els.ttsProgress.addEventListener("input", () => {
  if (state.currentAudio && state.currentAudio.duration > 0) {
    state.currentAudio.currentTime = (Number(els.ttsProgress.value) / 100) * state.currentAudio.duration;
  }
});
els.ttsClear.addEventListener("click", () => {
  els.ttsInput.value = "";
  els.ttsCharCount.textContent = "0 / 2500";
  els.ttsLatency.textContent = "—";
  els.ttsPlayerCard.classList.add("hidden");
  stopPlayback();
});

els.asstHandsFree.addEventListener("change", () => {
  if (!els.asstHandsFree.checked) {
    state.handsFreeActive = false;
    clearResumeTimer();
    els.asstEndConv.classList.add("hidden");
  } else {
    state.handsFreeActive = true;
    els.asstEndConv.classList.remove("hidden");
  }
});
els.asstEndConv.addEventListener("click", () => endConversation("Conversation ended"));
els.asstMicBtn.addEventListener("click", () => {
  if (state.recorder && state.recordingTarget === "assistant") stopRecording();
  else startRecording("assistant");
});
els.asstStopSpeak.addEventListener("click", () => {
  stopPlayback();
  if (state.handsFreeActive) {
    setAsstState("ready", "Audio stopped — click mic to continue or End Conversation");
  }
});
els.asstForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = els.asstInput.value;
  if (!text.trim()) return;
  els.asstInput.value = "";
  await runAssistantTextTurn(text);
});
document.querySelectorAll(".asst-chip").forEach((chip) => {
  chip.addEventListener("click", () => runAssistantTextTurn(chip.dataset.text));
});

els.btnClearAll.addEventListener("click", () => {
  endConversation("Ready — auto-stops 1.5s after speech");
  els.asstFeed.innerHTML = "";
  els.asstFeed.appendChild(els.asstEmpty);
  els.asstEmpty.classList.remove("hidden");
  els.sttOutput.value = "";
  els.sttLangBadge.textContent = "Detected: —";
  els.sttLatency.textContent = "—";
  els.sttPlaybackWrap.classList.add("hidden");
  showBanner("");
});

els.btnInspector.addEventListener("click", () => {
  const open = els.inspectorDrawer.classList.contains("hidden");
  els.inspectorDrawer.classList.toggle("hidden", !open);
  els.settingsDrawer.classList.add("hidden");
  els.btnInspector.setAttribute("aria-expanded", String(open));
});
els.inspectorClose.addEventListener("click", () => {
  els.inspectorDrawer.classList.add("hidden");
  els.btnInspector.setAttribute("aria-expanded", "false");
});

els.btnSettings.addEventListener("click", () => {
  const open = els.settingsDrawer.classList.contains("hidden");
  els.settingsDrawer.classList.toggle("hidden", !open);
  els.inspectorDrawer.classList.add("hidden");
  if (open) renderSettings();
});
els.settingsClose.addEventListener("click", () => els.settingsDrawer.classList.add("hidden"));

els.btnSaveValues.addEventListener("click", () => {
  const next = {};
  els.demoValuesGrid.querySelectorAll("input[data-value-key]").forEach((inp) => {
    next[inp.dataset.valueKey] = inp.value;
  });
  saveDemoValues(next);
  state.ttsCache.clear();
  showBanner("Demo values saved locally.");
});

els.btnResetRules.addEventListener("click", () => {
  resetMockDefaults();
  state.ttsCache.clear();
  renderSettings();
  showBanner("Mock rules reset to defaults.");
});

els.addRuleForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const category = els.ruleCategory.value.trim();
  const keywords = els.ruleKeywords.value
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  const response = els.ruleResponse.value.trim();
  if (!category || keywords.length === 0 || !response) return;

  const rules = loadMockRules();
  rules.unshift({
    id: `custom_${Date.now()}`,
    category,
    language: els.ruleLang.value,
    keywords,
    response,
    isCustom: true,
  });
  saveMockRules(rules);
  state.ttsCache.clear();
  els.addRuleForm.reset();
  renderSettings();
  showBanner(`Added custom rule: ${category}`);
});

els.bannerDismiss.addEventListener("click", () => showBanner(""));
els.bannerRetry.addEventListener("click", () => {
  const fn = state.lastRetryFn;
  if (typeof fn === "function") fn();
});

// Init
drawFlatWave(els.sttWave);
drawFlatWave(els.ttsWave);
drawFlatWave(els.asstWave);
refreshHealth();
