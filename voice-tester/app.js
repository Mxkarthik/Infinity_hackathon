(() => {
  const MAX_RECORD_MS = 25000;
  const REQUEST_TIMEOUT_MS = 28000;
  const SILENCE_PEAK_THRESHOLD = 0.025;
  const DEFAULT_BACKEND_URL = "http://localhost:4000";

  const MIC_SVG = `
    <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>`;
  const STOP_SVG = `
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="3" />
    </svg>`;

  const state = {
    backendUrl: localStorage.getItem("fleetvoice_backend_url") || DEFAULT_BACKEND_URL,
    sessionId: `sess_${crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Date.now()}`,
    mode: "ready", // ready | listening | processing | speaking
    mediaRecorder: null,
    mediaStream: null,
    audioChunks: [],
    audioCtx: null,
    analyser: null,
    rafId: null,
    recordStartTs: 0,
    timerId: null,
    peakLevel: 0,
    currentAudioEl: null,
    lastResponseJson: null,
  };

  const el = {
    pillBackend: document.getElementById("pill-backend"),
    pillStt: document.getElementById("pill-stt"),
    pillTts: document.getElementById("pill-tts"),
    pillNlu: document.getElementById("pill-nlu"),
    pillEngine: document.getElementById("pill-engine"),
    btnRefresh: document.getElementById("btn-refresh"),
    btnClear: document.getElementById("btn-clear"),
    btnDevToggle: document.getElementById("btn-dev-toggle"),
    btnDevClose: document.getElementById("btn-dev-close"),
    devPanel: document.getElementById("dev-panel"),
    backendUrlInput: document.getElementById("backend-url"),
    btnSaveUrl: document.getElementById("btn-save-url"),
    devSessionId: document.getElementById("dev-session-id"),
    devTripId: document.getElementById("dev-trip-id"),
    devLatency: document.getElementById("dev-latency"),
    devProvider: document.getElementById("dev-provider"),
    devHealthJson: document.getElementById("dev-health-json"),
    devResponseJson: document.getElementById("dev-response-json"),
    btnCopyJson: document.getElementById("btn-copy-json"),
    devLog: document.getElementById("dev-log"),
    alertBanner: document.getElementById("alert-banner"),
    alertText: document.getElementById("alert-text"),
    alertClose: document.getElementById("alert-close"),
    chatFeed: document.getElementById("chat-feed"),
    emptyState: document.getElementById("empty-state"),
    waveform: document.getElementById("waveform"),
    btnMic: document.getElementById("btn-mic"),
    micIcon: document.getElementById("mic-icon"),
    langSelect: document.getElementById("lang-select"),
    toggleAudio: document.getElementById("toggle-audio"),
    latencyBadge: document.getElementById("latency-badge"),
    stateDot: document.getElementById("state-dot"),
    stateLabel: document.getElementById("state-label"),
    recordTimer: document.getElementById("record-timer"),
    textForm: document.getElementById("text-form"),
    textInput: document.getElementById("text-input"),
    btnSend: document.getElementById("btn-send"),
  };

  const waveCtx = el.waveform.getContext("2d");

  function setAlert(message, isError = false) {
    if (!message) {
      el.alertBanner.classList.add("hidden");
      return;
    }
    el.alertText.textContent = message;
    el.alertBanner.classList.toggle("is-error", isError);
    el.alertBanner.classList.remove("hidden");
  }

  function setPill(node, label, variant) {
    node.textContent = label;
    node.className = `status-pill status-${variant}`;
  }

  function setMode(mode, labelText) {
    state.mode = mode;
    el.btnMic.className = `mic-button state-${mode}`;
    el.stateDot.className = `state-dot ${mode === "ready" ? "" : mode}`;
    el.micIcon.innerHTML = mode === "listening" ? STOP_SVG : MIC_SVG;
    el.btnMic.setAttribute(
      "aria-label",
      mode === "listening" ? "Stop microphone recording" : "Start microphone recording"
    );

    const defaults = {
      ready: "Ready — click the microphone to speak",
      listening: "Listening — click again when finished",
      processing: "Processing request...",
      speaking: "Speaking response...",
    };
    el.stateLabel.textContent = labelText || defaults[mode];
    el.recordTimer.classList.toggle("hidden", mode !== "listening");
    el.btnSend.disabled = mode === "processing";
  }

  function drawIdleWave() {
    const w = el.waveform.width;
    const h = el.waveform.height;
    waveCtx.clearRect(0, 0, w, h);
    waveCtx.strokeStyle = "#e6e6ea";
    waveCtx.lineWidth = 2;
    waveCtx.beginPath();
    waveCtx.moveTo(0, h / 2);
    waveCtx.lineTo(w, h / 2);
    waveCtx.stroke();
  }

  function drawLiveWave() {
    if (!state.analyser || state.mode !== "listening") {
      drawIdleWave();
      return;
    }

    const bufferLen = state.analyser.fftSize;
    const timeData = new Uint8Array(bufferLen);
    state.analyser.getByteTimeDomainData(timeData);

    // Track peak vocal amplitude to catch silent recordings client-side
    let maxDev = 0;
    for (let i = 0; i < bufferLen; i += 1) {
      const dev = Math.abs(timeData[i] - 128) / 128;
      if (dev > maxDev) maxDev = dev;
    }
    if (maxDev > state.peakLevel) state.peakLevel = maxDev;

    const w = el.waveform.width;
    const h = el.waveform.height;
    waveCtx.clearRect(0, 0, w, h);

    const bars = 44;
    const gap = w / bars;
    const step = Math.floor(bufferLen / bars);
    waveCtx.fillStyle = "#f97316";

    for (let i = 0; i < bars; i += 1) {
      let sum = 0;
      for (let j = 0; j < step; j += 1) {
        sum += Math.abs(timeData[i * step + j] - 128) / 128;
      }
      const avg = sum / step;
      const barH = Math.max(4, Math.min(h - 6, avg * h * 3.4));
      const x = i * gap + gap * 0.25;
      const y = (h - barH) / 2;
      const radius = 2.5;
      const barW = Math.max(3, gap * 0.5);
      waveCtx.beginPath();
      waveCtx.roundRect(x, y, barW, barH, radius);
      waveCtx.fill();
    }

    state.rafId = requestAnimationFrame(drawLiveWave);
  }

  function stopMediaTracks() {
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
    if (state.mediaStream) {
      state.mediaStream.getTracks().forEach((t) => t.stop());
      state.mediaStream = null;
    }
    drawIdleWave();
  }

  async function fetchWithTimeout(url, init = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  function updateDevPanel(endpoint, payload, latencyMs) {
    state.lastResponseJson = payload;
    el.devSessionId.textContent = state.sessionId;
    if (typeof latencyMs === "number") {
      const formatted = `${Math.round(latencyMs)} ms`;
      el.latencyBadge.textContent = formatted;
      el.devLatency.textContent = formatted;
    }
    el.devResponseJson.textContent = JSON.stringify(payload, null, 2);

    const entry = document.createElement("details");
    entry.className = "log-entry";
    const summary = document.createElement("summary");
    summary.textContent = `${endpoint} · ${typeof latencyMs === "number" ? Math.round(latencyMs) + "ms" : "—"} · ${payload?.status || "ok"}`;
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify(payload, null, 2);
    entry.appendChild(summary);
    entry.appendChild(pre);
    el.devLog.prepend(entry);
    while (el.devLog.children.length > 15) {
      el.devLog.removeChild(el.devLog.lastChild);
    }
  }

  async function refreshHealth() {
    try {
      const [rootRes, voiceRes] = await Promise.all([
        fetchWithTimeout(`${state.backendUrl}/health`, {}, 6000),
        fetchWithTimeout(`${state.backendUrl}/api/voice/health`, {}, 6000),
      ]);

      if (!rootRes.ok || !voiceRes.ok) {
        throw new Error(`HTTP ${voiceRes.status}`);
      }
      const voiceHealth = await voiceRes.json();
      el.devHealthJson.textContent = JSON.stringify(voiceHealth, null, 2);
      const p = voiceHealth.providers || {};

      setPill(el.pillBackend, "Backend: Online", "ok");
      setPill(el.pillStt, p.sttConfigured ? "STT: Ready" : "STT: Key Missing", p.sttConfigured ? "ok" : "warn");
      setPill(el.pillTts, p.ttsConfigured ? "TTS: Ready" : "TTS: Key Missing", p.ttsConfigured ? "ok" : "warn");
      setPill(
        el.pillNlu,
        p.nluConfigured ? `NLU: ${p.nluProvider || "ready"}` : `NLU: Key Missing`,
        p.nluConfigured ? "ok" : "warn"
      );
      el.devProvider.textContent = p.nluProvider || "—";

      const engineOk = p.routingEngineSource && p.routingEngineSource !== "unconfigured";
      setPill(
        el.pillEngine,
        engineOk ? `Engine: ${p.routingEngineSource}` : "Engine: Disconnected",
        engineOk ? "ok" : "warn"
      );

      if (!p.sttConfigured || !p.nluConfigured) {
        setAlert(
          `API key missing. Add your key in backend/.env (${p.nluProvider === "sarvam" ? "SARVAM_API_KEY" : "SARVAM_API_KEY & GEMINI_API_KEY"}) and restart the backend.`
        );
      }
    } catch {
      setPill(el.pillBackend, "Backend: Offline", "err");
      setPill(el.pillStt, "STT: —", "neutral");
      setPill(el.pillTts, "TTS: —", "neutral");
      setPill(el.pillNlu, "NLU: —", "neutral");
      setPill(el.pillEngine, "Engine: —", "neutral");
      el.devHealthJson.textContent = JSON.stringify({ error: "Backend unreachable", url: state.backendUrl }, null, 2);
      setAlert(`Cannot reach backend at ${state.backendUrl}. Make sure the backend server is running.`, true);
    }
  }

  function scrollToBottom() {
    el.chatFeed.scrollTop = el.chatFeed.scrollHeight;
  }

  function hideEmptyState() {
    el.emptyState.classList.add("hidden");
  }

  function appendUserBubble(text, metaLabel) {
    hideEmptyState();
    const wrap = document.createElement("div");
    wrap.className = "message message-user";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = text;
    wrap.appendChild(bubble);

    if (metaLabel) {
      const meta = document.createElement("div");
      meta.className = "meta-row";
      meta.textContent = metaLabel;
      wrap.appendChild(meta);
    }
    el.chatFeed.appendChild(wrap);
    scrollToBottom();
    return wrap;
  }

  function playBase64Audio(audioObj, hintEl) {
    if (!audioObj?.available || !audioObj.base64) return;

    if (state.currentAudioEl) {
      state.currentAudioEl.pause();
      state.currentAudioEl = null;
    }

    const src = `data:${audioObj.mimeType || "audio/mpeg"};base64,${audioObj.base64}`;
    const audio = new Audio(src);
    state.currentAudioEl = audio;

    setMode("speaking", "Speaking response...");
    audio.onended = () => {
      if (state.mode === "speaking") setMode("ready");
    };
    audio.onerror = () => {
      if (state.mode === "speaking") setMode("ready");
      if (hintEl) hintEl.textContent = "Audio decode failed.";
    };
    audio.play().catch(() => {
      setMode("ready");
      if (hintEl) hintEl.textContent = "Autoplay blocked — tap Replay to play.";
    });
  }

  function explainWarnings(warnings = []) {
    if (!warnings.length) return;
    if (warnings.includes("MISSING_API_KEY")) {
      setAlert("API key missing in backend/.env. Add SARVAM_API_KEY (or GEMINI_API_KEY) and restart the backend.", true);
    } else if (warnings.some((w) => w.includes("INVALID_CREDENTIALS"))) {
      setAlert("Invalid API credentials rejected by the AI provider. Verify your key in backend/.env.", true);
    } else if (warnings.includes("ROUTING_ENGINE_NOT_CONNECTED")) {
      setAlert("Karthik's routing engine is not connected yet. Intent & entities were extracted without fabricating route numbers.");
    } else if (warnings.includes("EMPTY_TRANSCRIPT")) {
      setAlert("No clear speech was detected in the recording. Try speaking closer to the microphone or use text input.");
    } else if (warnings.includes("STT_TIMEOUT") || warnings.includes("STT_NETWORK_ERROR") || warnings.includes("STT_HTTP_ERROR")) {
      setAlert("Speech-to-Text service is unavailable right now. You can type your request below instead.");
    } else if (warnings.includes("TTS_UNAVAILABLE")) {
      setAlert("Voice synthesis was unavailable, so the text response is shown above.");
    }
  }

  function appendAssistantBubble(payload, latencyMs) {
    hideEmptyState();
    const wrap = document.createElement("div");
    const isError = payload.status === "error";
    const needsConfirm = Boolean(payload.confirmation?.required && payload.confirmation?.confirmationId);
    wrap.className = `message message-assistant${isError ? " is-error" : ""}${needsConfirm ? " needs-confirm" : ""}`;

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = payload.reply?.text || "No response text returned.";
    wrap.appendChild(bubble);

    // Extracted intent & parameters chips
    const u = payload.understanding;
    const meta = document.createElement("div");
    meta.className = "meta-row";
    if (u?.intent) {
      const intentTag = document.createElement("span");
      intentTag.className = "tag tag-accent";
      intentTag.textContent = u.intent;
      meta.appendChild(intentTag);
    }
    if (u?.mode) {
      const modeTag = document.createElement("span");
      modeTag.className = "tag";
      modeTag.textContent = u.mode;
      meta.appendChild(modeTag);
    }
    if (u?.parameters && Object.keys(u.parameters).length > 0) {
      for (const [k, v] of Object.entries(u.parameters)) {
        const paramTag = document.createElement("span");
        paramTag.className = "tag";
        paramTag.textContent = `${k}: ${v}`;
        meta.appendChild(paramTag);
      }
    }
    if (payload.input?.detectedLanguage && payload.input.detectedLanguage !== "unknown") {
      const langTag = document.createElement("span");
      langTag.className = "tag";
      langTag.textContent = payload.input.detectedLanguage;
      meta.appendChild(langTag);
    }
    if (typeof latencyMs === "number") {
      const lat = document.createElement("span");
      lat.textContent = `${Math.round(latencyMs)} ms`;
      meta.appendChild(lat);
    }
    if (Array.isArray(payload.warnings)) {
      for (const w of payload.warnings) {
        const wt = document.createElement("span");
        wt.className = "tag tag-warn";
        wt.textContent = w;
        meta.appendChild(wt);
      }
    }
    if (meta.children.length > 0) wrap.appendChild(meta);

    // Actions row: replay audio + Confirm/Cancel buttons
    const actions = document.createElement("div");
    actions.className = "action-row";
    const audioHint = document.createElement("span");
    audioHint.style.fontSize = "11px";
    audioHint.style.color = "var(--text-muted)";

    if (payload.reply?.audio?.available) {
      const replayBtn = document.createElement("button");
      replayBtn.type = "button";
      replayBtn.className = "btn-replay";
      replayBtn.textContent = "Replay Voice";
      replayBtn.addEventListener("click", () => {
        audioHint.textContent = "";
        playBase64Audio(payload.reply.audio, audioHint);
      });
      actions.appendChild(replayBtn);
    }

    if (needsConfirm) {
      const confId = payload.confirmation.confirmationId;
      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.className = "btn-confirm";
      confirmBtn.textContent = "Confirm";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn-cancel";
      cancelBtn.textContent = "Cancel";

      const handleDecision = async (decision) => {
        confirmBtn.disabled = true;
        cancelBtn.disabled = true;
        await sendConfirm(confId, decision);
      };
      confirmBtn.addEventListener("click", () => handleDecision("confirm"));
      cancelBtn.addEventListener("click", () => handleDecision("cancel"));

      actions.appendChild(confirmBtn);
      actions.appendChild(cancelBtn);
    }

    if (actions.children.length > 0) {
      actions.appendChild(audioHint);
      wrap.appendChild(actions);
    }

    el.chatFeed.appendChild(wrap);
    scrollToBottom();

    explainWarnings(payload.warnings || []);

    if (payload.reply?.audio?.available && el.toggleAudio.checked) {
      playBase64Audio(payload.reply.audio, audioHint);
    } else if (state.mode !== "listening") {
      setMode("ready");
    }
  }

  function handleNetworkFailure(err, endpoint) {
    const isTimeout = err?.name === "AbortError";
    const msg = isTimeout
      ? `Request to ${endpoint} timed out. Check backend or AI API latency.`
      : `Could not connect to backend at ${state.backendUrl}. Make sure the server is running.`;
    setAlert(msg, true);
    setMode("ready");
    appendAssistantBubble(
      {
        status: "error",
        reply: { text: msg, audio: { available: false } },
        warnings: [isTimeout ? "NETWORK_TIMEOUT" : "BACKEND_DISCONNECTED"],
      },
      null
    );
  }

  async function sendText(text) {
    const clean = text.trim();
    if (!clean) return;
    appendUserBubble(clean, "text");
    setMode("processing", "Processing text command...");

    const started = performance.now();
    try {
      const res = await fetchWithTimeout(`${state.backendUrl}/api/voice/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: state.sessionId,
          tripId: el.devTripId.value.trim() || "demo-trip-1",
          text: clean,
          languageHint: el.langSelect.value,
          respondWithAudio: el.toggleAudio.checked,
        }),
      });
      const latencyMs = performance.now() - started;
      const data = await res.json();
      updateDevPanel("POST /api/voice/text", data, latencyMs);

      if (!res.ok) {
        appendAssistantBubble(
          {
            status: "error",
            reply: { text: data.message || `Request failed (${res.status}).`, audio: { available: false } },
            warnings: [data.code || `HTTP_${res.status}`],
          },
          latencyMs
        );
        return;
      }
      appendAssistantBubble(data, latencyMs);
    } catch (err) {
      handleNetworkFailure(err, "/api/voice/text");
    }
  }

  async function sendAudio(blob) {
    setMode("processing", "Transcribing and understanding speech...");
    const started = performance.now();
    const mimeType = blob.type || "audio/webm";
    const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : mimeType.includes("wav") ? "wav" : "webm";

    const form = new FormData();
    form.append("sessionId", state.sessionId);
    form.append("tripId", el.devTripId.value.trim() || "demo-trip-1");
    form.append("languageHint", el.langSelect.value);
    form.append("respondWithAudio", String(el.toggleAudio.checked));
    form.append("audio", blob, `recording.${ext}`);

    try {
      const res = await fetchWithTimeout(`${state.backendUrl}/api/voice/turn`, {
        method: "POST",
        body: form,
      });
      const latencyMs = performance.now() - started;
      const data = await res.json();
      updateDevPanel("POST /api/voice/turn", data, latencyMs);

      if (!res.ok) {
        appendAssistantBubble(
          {
            status: "error",
            reply: { text: data.message || `Audio upload failed (${res.status}).`, audio: { available: false } },
            warnings: [data.code || `HTTP_${res.status}`],
          },
          latencyMs
        );
        return;
      }

      if (data.input?.transcript) {
        appendUserBubble(data.input.transcript, `voice · ${data.input.detectedLanguage || "auto"}`);
      } else {
        appendUserBubble("(Audio sent — no transcript returned)", "voice");
      }
      appendAssistantBubble(data, latencyMs);
    } catch (err) {
      handleNetworkFailure(err, "/api/voice/turn");
    }
  }

  async function sendConfirm(confirmationId, decision) {
    appendUserBubble(decision === "confirm" ? "Confirmed update" : "Cancelled update", "action");
    setMode("processing", decision === "confirm" ? "Applying confirmed update..." : "Cancelling...");
    const started = performance.now();
    try {
      const res = await fetchWithTimeout(`${state.backendUrl}/api/voice/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: state.sessionId,
          confirmationId,
          decision,
          respondWithAudio: el.toggleAudio.checked,
        }),
      });
      const latencyMs = performance.now() - started;
      const data = await res.json();
      updateDevPanel("POST /api/voice/confirm", data, latencyMs);

      if (!res.ok) {
        appendAssistantBubble(
          {
            status: "error",
            reply: { text: data.message || `Confirmation failed (${res.status}).`, audio: { available: false } },
            warnings: [data.code || `HTTP_${res.status}`],
          },
          latencyMs
        );
        return;
      }
      appendAssistantBubble(data, latencyMs);
    } catch (err) {
      handleNetworkFailure(err, "/api/voice/confirm");
    }
  }

  function pickMimeType() {
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/ogg;codecs=opus",
      "audio/mp4",
    ];
    if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
    return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
  }

  async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setAlert("Microphone API is unavailable in this browser or context. Open via http://localhost and try again.", true);
      el.textInput.focus();
      return;
    }

    if (state.currentAudioEl) {
      state.currentAudioEl.pause();
      state.currentAudioEl = null;
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
      const missing = err?.name === "NotFoundError";
      setAlert(
        denied
          ? "Microphone permission denied. Allow microphone access in your browser bar or type your command below."
          : missing
            ? "No microphone device found. Connect a mic or use text input below."
            : `Microphone error: ${err?.message || "unable to access microphone."}`,
        true
      );
      el.textInput.focus();
      return;
    }

    state.mediaStream = stream;
    state.audioChunks = [];
    state.peakLevel = 0;

    // Real-time Web Audio waveform
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      state.audioCtx = new AudioCtx();
      const source = state.audioCtx.createMediaStreamSource(stream);
      state.analyser = state.audioCtx.createAnalyser();
      state.analyser.fftSize = 256;
      source.connect(state.analyser);
    }

    const mimeType = pickMimeType();
    try {
      state.mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch {
      stopMediaTracks();
      setAlert("Unsupported browser audio format for recording. Please use text input below.", true);
      return;
    }

    state.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) state.audioChunks.push(event.data);
    };

    state.mediaRecorder.onstop = async () => {
      const finalPeak = state.peakLevel;
      const recordedType = state.mediaRecorder?.mimeType || mimeType || "audio/webm";
      const blob = new Blob(state.audioChunks, { type: recordedType });
      stopMediaTracks();

      if (blob.size < 400 || finalPeak < SILENCE_PEAK_THRESHOLD) {
        setAlert("Recording appears silent or too short. Speak clearly closer to the mic, or type your command below.");
        setMode("ready");
        return;
      }

      await sendAudio(blob);
    };

    setAlert("");
    state.mediaRecorder.start(200);
    state.recordStartTs = Date.now();
    setMode("listening");
    el.recordTimer.textContent = "0:00 / 0:25";
    drawLiveWave();

    state.timerId = setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - state.recordStartTs) / 1000);
      el.recordTimer.textContent = `0:${String(elapsedSec).padStart(2, "0")} / 0:25`;
      if (Date.now() - state.recordStartTs >= MAX_RECORD_MS) {
        stopRecording();
      }
    }, 250);
  }

  function stopRecording() {
    if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
      state.mediaRecorder.stop();
    } else {
      stopMediaTracks();
      setMode("ready");
    }
  }

  // Event wiring
  el.btnMic.addEventListener("click", () => {
    if (state.mode === "listening") {
      stopRecording();
    } else if (state.mode === "ready" || state.mode === "speaking") {
      startRecording();
    }
  });

  el.textForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = el.textInput.value;
    if (!val.trim()) return;
    el.textInput.value = "";
    await sendText(val);
  });

  document.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const prompt = chip.getAttribute("data-prompt");
      if (prompt) sendText(prompt);
    });
  });

  el.btnClear.addEventListener("click", () => {
    if (state.currentAudioEl) {
      state.currentAudioEl.pause();
      state.currentAudioEl = null;
    }
    state.sessionId = `sess_${crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Date.now()}`;
    el.devSessionId.textContent = state.sessionId;
    el.chatFeed.innerHTML = "";
    el.chatFeed.appendChild(el.emptyState);
    el.emptyState.classList.remove("hidden");
    el.devLog.innerHTML = "";
    el.devResponseJson.textContent = "Conversation cleared.";
    el.latencyBadge.textContent = "— ms";
    el.devLatency.textContent = "—";
    setAlert("");
    setMode("ready");
  });

  el.btnRefresh.addEventListener("click", refreshHealth);
  el.alertClose.addEventListener("click", () => setAlert(""));

  const toggleDevPanel = (forceOpen) => {
    const isHidden = el.devPanel.classList.contains("hidden");
    const open = typeof forceOpen === "boolean" ? forceOpen : isHidden;
    el.devPanel.classList.toggle("hidden", !open);
    el.btnDevToggle.setAttribute("aria-expanded", String(open));
  };
  el.btnDevToggle.addEventListener("click", () => toggleDevPanel());
  el.btnDevClose.addEventListener("click", () => toggleDevPanel(false));

  el.btnSaveUrl.addEventListener("click", () => {
    const next = el.backendUrlInput.value.trim().replace(/\/$/, "");
    if (!next) return;
    state.backendUrl = next;
    localStorage.setItem("fleetvoice_backend_url", next);
    refreshHealth();
  });

  el.btnCopyJson.addEventListener("click", async () => {
    if (!state.lastResponseJson) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(state.lastResponseJson, null, 2));
      el.btnCopyJson.textContent = "Copied";
      setTimeout(() => {
        el.btnCopyJson.textContent = "Copy";
      }, 1200);
    } catch {
      el.btnCopyJson.textContent = "Failed";
    }
  });

  // Init
  el.backendUrlInput.value = state.backendUrl;
  el.devSessionId.textContent = state.sessionId;
  drawIdleWave();
  refreshHealth();
})();
