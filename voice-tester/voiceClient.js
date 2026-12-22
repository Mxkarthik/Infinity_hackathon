/**
 * Reusable standalone Sarvam STT/TTS browser client.
 * Directly calls POST /api/voice/stt and POST /api/voice/tts (bypasses NLU & routing).
 *
 * Usage:
 *   import { createVoiceClient } from "./voiceClient.js";
 *   const voice = createVoiceClient({ baseUrl: "http://<LAPTOP_IP>:4000" });
 *   const { transcript, languageCode } = await voice.speechToText(audioBlob);
 *   const { audio } = await voice.textToSpeech("Reach Hyderabad in 12 hours", "en-IN");
 *   await voice.playAudio(audio);
 */

export function createVoiceClient({ baseUrl = "http://localhost:4000", timeoutMs = 20000 } = {}) {
  const root = baseUrl.replace(/\/$/, "");

  async function requestWithTimeout(url, init) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Convert a recorded audio Blob/File to text via Sarvam AI STT.
   * @param {Blob|File} audioBlob
   * @param {{ languageCode?: "unknown"|"en-IN"|"te-IN"|"hi-IN", mode?: "codemix"|"transcribe"|"translate"|"verbatim"|"translit" }} [options]
   * @returns {Promise<{ status: string, transcript: string, languageCode: string, requestId: string|null }>}
   */
  async function speechToText(audioBlob, { languageCode = "unknown", mode = "codemix" } = {}) {
    if (!audioBlob) throw new Error("audioBlob is required.");
    const mime = audioBlob.type || "audio/webm";
    const ext = mime.includes("wav") ? "wav" : mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : mime.includes("mpeg") ? "mp3" : "webm";

    const form = new FormData();
    form.append("audio", audioBlob, audioBlob.name || `recording.${ext}`);
    form.append("languageCode", languageCode);
    form.append("mode", mode);

    const res = await requestWithTimeout(`${root}/api/voice/stt`, { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.message || `STT request failed (${res.status}).`);
      err.code = data.code || "STT_ERROR";
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /**
   * Convert text to playable speech audio via Sarvam AI TTS.
   * @param {string} text
   * @param {"en-IN"|"te-IN"|"hi-IN"|"en"|"te"|"hi"} [languageCode="en-IN"]
   * @param {{ codec?: "mp3"|"wav", sampleRate?: number, speaker?: string }} [options]
   * @returns {Promise<{ status: string, text: string, languageCode: string, requestId: string|null, audio: { mimeType: string, codec: string, base64: string, dataUrl: string } }>}
   */
  async function textToSpeech(text, languageCode = "en-IN", { codec = "mp3", sampleRate, speaker } = {}) {
    const clean = String(text || "").trim();
    if (!clean) throw new Error("text is required.");

    const payload = { text: clean, languageCode, codec };
    if (sampleRate) payload.sampleRate = sampleRate;
    if (speaker) payload.speaker = speaker;

    const res = await requestWithTimeout(`${root}/api/voice/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.message || `TTS request failed (${res.status}).`);
      err.code = data.code || "TTS_ERROR";
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /**
   * Play the `audio` object returned by `textToSpeech()`.
   * @param {{ dataUrl?: string, mimeType?: string, base64?: string }} audio
   * @returns {Promise<HTMLAudioElement>}
   */
  async function playAudio(audio) {
    const src = audio?.dataUrl || (audio?.base64 ? `data:${audio.mimeType || "audio/mpeg"};base64,${audio.base64}` : "");
    if (!src) throw new Error("No playable audio provided.");
    const el = new Audio(src);
    await el.play();
    return el;
  }

  return { speechToText, textToSpeech, playAudio };
}
