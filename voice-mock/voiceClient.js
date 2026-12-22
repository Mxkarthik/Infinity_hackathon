/**
 * HAULWAY — Voice Lab client
 * Adapted from voice-tester/voiceClient.js for same-origin relative API calls.
 * Directly calls GET /api/voice/health, POST /api/voice/stt, and POST /api/voice/tts.
 * Never holds or exposes API keys.
 */

export function createVoiceClient({ baseUrl = "", timeoutMs = 25000 } = {}) {
  const root = baseUrl.replace(/\/$/, "");

  async function requestWithTimeout(url, init = {}, customTimeoutMs = timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), customTimeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
      if (err?.name === "AbortError") {
        const timeoutErr = new Error("Request timed out. Please check network connection and try again.");
        timeoutErr.code = "NETWORK_TIMEOUT";
        timeoutErr.status = 504;
        throw timeoutErr;
      }
      const netErr = new Error("Backend is unreachable. Make sure the server is running on port 4000.");
      netErr.code = "BACKEND_UNAVAILABLE";
      netErr.status = 0;
      throw netErr;
    } finally {
      clearTimeout(timer);
    }
  }

  function formatApiError(data, status, fallbackMsg) {
    const code = data?.code || `HTTP_${status}`;
    let message = data?.message || fallbackMsg;
    if (status === 401 || status === 403 || code.includes("INVALID_CREDENTIALS")) {
      message = "Invalid Sarvam API credentials. Verify SARVAM_API_KEY in backend/.env.";
    } else if (status === 429 || code.includes("RATE_LIMITED")) {
      message = "Sarvam AI quota or rate limit reached. Please wait briefly and retry.";
    } else if (code === "MISSING_API_KEY") {
      message = "SARVAM_API_KEY is missing in backend/.env.";
    } else if (code === "EMPTY_TRANSCRIPT") {
      message = "No clear speech detected. Please speak closer to the microphone and try again.";
    } else if (code === "UNSUPPORTED_AUDIO_TYPE") {
      message = "Unsupported audio format. Use WAV, MP3, WebM, OGG, FLAC, or M4A.";
    } else if (code === "LIMIT_FILE_SIZE" || status === 413) {
      message = "Audio file exceeds the 10 MB backend upload limit.";
    }
    const err = new Error(message);
    err.code = code;
    err.status = status;
    err.sanitized = { status: data?.status || "error", code, message };
    return err;
  }

  async function getHealth() {
    const res = await requestWithTimeout(`${root}/api/voice/health`, { method: "GET" }, 6000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw formatApiError(data, res.status, "Unable to fetch backend health.");
    return { httpStatus: res.status, data };
  }

  /**
   * Convert a recorded or uploaded audio Blob/File to text via Sarvam AI STT.
   */
  async function speechToText(audioBlob, { languageCode = "unknown", mode = "codemix" } = {}) {
    if (!audioBlob || audioBlob.size === 0) {
      const err = new Error("Audio recording is empty.");
      err.code = "EMPTY_AUDIO";
      err.status = 400;
      throw err;
    }

    const mime = audioBlob.type || "audio/webm";
    const ext = mime.includes("wav")
      ? "wav"
      : mime.includes("mp4") || mime.includes("m4a")
        ? "m4a"
        : mime.includes("ogg") || mime.includes("opus")
          ? "ogg"
          : mime.includes("mpeg") || mime.includes("mp3")
            ? "mp3"
            : mime.includes("flac")
              ? "flac"
              : mime.includes("aac")
                ? "aac"
                : "webm";

    const form = new FormData();
    form.append("audio", audioBlob, audioBlob.name || `recording.${ext}`);
    form.append("languageCode", languageCode);
    form.append("mode", mode);

    const started = performance.now();
    const res = await requestWithTimeout(`${root}/api/voice/stt`, { method: "POST", body: form });
    const latencyMs = Math.round(performance.now() - started);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) throw formatApiError(data, res.status, `STT request failed (${res.status}).`);
    return {
      ...data,
      httpStatus: res.status,
      latencyMs,
      sanitized: {
        status: data.status,
        transcript: data.transcript,
        languageCode: data.languageCode,
        requestId: data.requestId || null,
      },
    };
  }

  /**
   * Convert text to playable speech audio via Sarvam AI TTS.
   */
  async function textToSpeech(text, languageCode = "en-IN", { codec = "mp3", sampleRate, speaker } = {}) {
    const clean = String(text || "").trim();
    if (!clean) {
      const err = new Error("Please enter text before generating speech.");
      err.code = "EMPTY_TTS_TEXT";
      err.status = 400;
      throw err;
    }

    const payload = { text: clean, languageCode, codec };
    if (sampleRate) payload.sampleRate = sampleRate;
    if (speaker) payload.speaker = speaker;

    const started = performance.now();
    const res = await requestWithTimeout(`${root}/api/voice/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const latencyMs = Math.round(performance.now() - started);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) throw formatApiError(data, res.status, `TTS request failed (${res.status}).`);

    const audio = data.audio || {};
    const byteSize = audio.base64 ? Math.floor((audio.base64.length * 3) / 4) : 0;

    return {
      ...data,
      httpStatus: res.status,
      latencyMs,
      audioSizeBytes: byteSize,
      sanitized: {
        status: data.status,
        text: data.text,
        languageCode: data.languageCode,
        requestId: data.requestId || null,
        audio: {
          mimeType: audio.mimeType || null,
          codec: audio.codec || null,
          sizeBytes: byteSize,
          base64: "[omitted]",
        },
      },
    };
  }

  async function playAudio(audio) {
    const src =
      audio?.dataUrl || (audio?.base64 ? `data:${audio.mimeType || "audio/mpeg"};base64,${audio.base64}` : "");
    if (!src) throw new Error("No playable audio returned by Sarvam TTS.");
    const el = new Audio(src);
    await el.play();
    return el;
  }

  return { getHealth, speechToText, textToSpeech, playAudio };
}
