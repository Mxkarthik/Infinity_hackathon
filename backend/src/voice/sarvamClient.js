const SARVAM_BASE_URL = "https://api.sarvam.ai";
const MAX_TTS_CHARS = 2500;

const CODEC_TO_MIME = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  aac: "audio/aac",
  flac: "audio/flac",
  opus: "audio/ogg",
  linear16: "audio/L16",
  mulaw: "audio/basic",
  alaw: "audio/basic",
};

class SarvamError extends Error {
  constructor(code, message, { status = 502, retryable = false, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "SarvamError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

function defaultExtensionForMime(mimeType = "") {
  const lower = mimeType.toLowerCase();
  if (lower.includes("wav")) return "wav";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "mp3";
  if (lower.includes("ogg") || lower.includes("opus")) return "ogg";
  if (lower.includes("aac")) return "aac";
  if (lower.includes("flac")) return "flac";
  if (lower.includes("mp4") || lower.includes("m4a")) return "m4a";
  if (lower.includes("amr")) return "amr";
  if (lower.includes("wma")) return "wma";
  return "webm";
}

function createSarvamClient(options = {}) {
  const fetchImpl = options.fetchImpl || global.fetch;
  const baseUrl = (options.baseUrl || SARVAM_BASE_URL).replace(/\/$/, "");
  const sttTimeoutMs = Number(options.sttTimeoutMs || process.env.SARVAM_STT_TIMEOUT_MS || 15000);
  const ttsTimeoutMs = Number(options.ttsTimeoutMs || process.env.SARVAM_TTS_TIMEOUT_MS || 15000);

  function getApiKey() {
    const key = options.apiKey !== undefined ? options.apiKey : process.env.SARVAM_API_KEY;
    if (!key || !key.trim()) {
      throw new SarvamError("MISSING_API_KEY", "SARVAM_API_KEY is not configured.", {
        status: 503,
        retryable: false,
      });
    }
    return key.trim();
  }

  function resolveSpeaker(languageCode, explicitSpeaker) {
    if (explicitSpeaker) return explicitSpeaker;
    const model = options.ttsModel || process.env.SARVAM_TTS_MODEL || "bulbul:v4-flash";
    if (languageCode === "te-IN" && process.env.SARVAM_TTS_SPEAKER_TE) {
      return process.env.SARVAM_TTS_SPEAKER_TE.trim();
    }
    if (languageCode === "hi-IN" && process.env.SARVAM_TTS_SPEAKER_HI) {
      return process.env.SARVAM_TTS_SPEAKER_HI.trim();
    }
    if (languageCode === "en-IN" && process.env.SARVAM_TTS_SPEAKER_EN) {
      return process.env.SARVAM_TTS_SPEAKER_EN.trim();
    }
    // Omit speaker for bulbul:v4-flash when unconfigured so Sarvam safely uses its
    // documented default persona (shubh_enhi_ads) instead of rejecting incompatible v3 names.
    if (model.startsWith("bulbul:v4")) return undefined;
    return undefined;
  }

  async function transcribeAudio({
    buffer,
    mimeType = "audio/webm",
    filename,
    languageCode = "unknown",
    mode = "codemix",
    inputAudioCodec,
  }) {
    if (!buffer || buffer.length === 0) {
      throw new SarvamError("EMPTY_AUDIO", "Uploaded audio buffer is empty.", { status: 400 });
    }

    const apiKey = getApiKey();
    const model = options.sttModel || process.env.SARVAM_STT_MODEL || "saaras:v4";
    const resolvedFilename = filename || `audio.${defaultExtensionForMime(mimeType)}`;

    const form = new FormData();
    form.append("file", new Blob([buffer], { type: mimeType }), resolvedFilename);
    form.append("model", model);
    form.append("language_code", languageCode || "unknown");
    form.append("mode", mode);
    if (inputAudioCodec) {
      form.append("input_audio_codec", inputAudioCodec);
    }

    let response;
    try {
      response = await fetchImpl(`${baseUrl}/speech-to-text`, {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
        },
        body: form,
        signal: AbortSignal.timeout(sttTimeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      throw new SarvamError(
        isTimeout ? "STT_TIMEOUT" : "STT_NETWORK_ERROR",
        isTimeout ? "Sarvam STT request timed out." : "Failed to reach Sarvam STT API.",
        { status: isTimeout ? 504 : 502, retryable: true, cause: err }
      );
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      if (response.status === 401 || response.status === 403) {
        throw new SarvamError(
          "STT_INVALID_CREDENTIALS",
          "Sarvam STT rejected the API key. Check SARVAM_API_KEY in backend/.env.",
          { status: response.status, retryable: false }
        );
      }
      if (response.status === 429) {
        throw new SarvamError("STT_RATE_LIMITED", "Sarvam STT rate limit exceeded.", {
          status: 429,
          retryable: true,
        });
      }
      throw new SarvamError(
        "STT_HTTP_ERROR",
        `Sarvam STT failed with HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
        { status: 502, retryable: response.status >= 500 }
      );
    }

    const payload = await response.json();
    const transcript = typeof payload.transcript === "string" ? payload.transcript.trim() : "";
    if (!transcript) {
      throw new SarvamError("EMPTY_TRANSCRIPT", "Could not detect clear speech in the audio.", {
        status: 422,
        retryable: false,
      });
    }

    return {
      requestId: payload.request_id || null,
      transcript,
      languageCode: payload.language_code || languageCode || "unknown",
    };
  }

  async function synthesizeSpeech({
    text,
    languageCode = "en-IN",
    speaker,
    codec = process.env.SARVAM_TTS_CODEC || "mp3",
    sampleRate = Number(process.env.SARVAM_TTS_SAMPLE_RATE || 24000),
  }) {
    const cleanText = String(text || "").trim().slice(0, MAX_TTS_CHARS);
    if (!cleanText) {
      throw new SarvamError("EMPTY_TTS_TEXT", "No text provided for speech synthesis.", {
        status: 400,
      });
    }

    const apiKey = getApiKey();
    const model = options.ttsModel || process.env.SARVAM_TTS_MODEL || "bulbul:v4-flash";
    const resolvedSpeaker = resolveSpeaker(languageCode, speaker);

    const body = {
      text: cleanText,
      target_language_code: languageCode || "en-IN",
      model,
      output_audio_codec: codec,
      speech_sample_rate: sampleRate,
    };
    if (resolvedSpeaker) {
      body.speaker = resolvedSpeaker;
    }

    let response;
    try {
      response = await fetchImpl(`${baseUrl}/text-to-speech`, {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(ttsTimeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      throw new SarvamError(
        isTimeout ? "TTS_TIMEOUT" : "TTS_NETWORK_ERROR",
        isTimeout ? "Sarvam TTS request timed out." : "Failed to reach Sarvam TTS API.",
        { status: isTimeout ? 504 : 502, retryable: true, cause: err }
      );
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      if (response.status === 401 || response.status === 403) {
        throw new SarvamError(
          "TTS_INVALID_CREDENTIALS",
          "Sarvam TTS rejected the API key. Check SARVAM_API_KEY in backend/.env.",
          { status: response.status, retryable: false }
        );
      }
      if (response.status === 429) {
        throw new SarvamError("TTS_RATE_LIMITED", "Sarvam TTS rate limit exceeded.", {
          status: 429,
          retryable: true,
        });
      }
      throw new SarvamError(
        "TTS_HTTP_ERROR",
        `Sarvam TTS failed with HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
        { status: 502, retryable: response.status >= 500 }
      );
    }

    const payload = await response.json();
    const base64 = Array.isArray(payload.audios) ? payload.audios[0] : null;
    if (!base64 || typeof base64 !== "string") {
      throw new SarvamError("TTS_INVALID_RESPONSE", "Sarvam TTS returned no audio payload.", {
        status: 502,
      });
    }

    return {
      requestId: payload.request_id || null,
      base64,
      codec,
      mimeType: CODEC_TO_MIME[codec] || "application/octet-stream",
    };
  }

  return {
    transcribeAudio,
    synthesizeSpeech,
  };
}

module.exports = {
  SarvamError,
  CODEC_TO_MIME,
  createSarvamClient,
};
