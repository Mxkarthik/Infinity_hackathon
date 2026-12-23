const express = require("express");
const multer = require("multer");
const {
  AudioTurnFieldsSchema,
  TextTurnRequestSchema,
  ConfirmRequestSchema,
} = require("./schemas");
const {
  computeFingerprint,
  sha256Buffer,
} = require("./idempotencyStore");
const { createRequestBudget } = require("../shared/requestBudget");

const MAX_IDEMPOTENCY_KEY_LEN = 128;

function extractIdempotencyKey(req) {
  const raw = req.get("Idempotency-Key");
  if (raw === undefined) return { key: null, error: null };
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.length > MAX_IDEMPOTENCY_KEY_LEN) {
    return {
      key: null,
      error: "Idempotency-Key header must be a non-empty string up to 128 characters.",
    };
  }
  return { key: trimmed, error: null };
}

function extractUserScope(req) {
  const raw = req.get("x-user-id");
  return raw ? String(raw).trim().slice(0, 128) : "anon";
}

const ALLOWED_AUDIO_MIME_PATTERNS = [
  "audio/",
  "video/webm", // Chrome MediaRecorder sometimes tags audio-only webm as video/webm
  "video/mp4",
  "application/octet-stream",
];

function isAllowedAudioMime(mimeType = "") {
  const lower = String(mimeType).toLowerCase();
  return ALLOWED_AUDIO_MIME_PATTERNS.some((prefix) => lower.startsWith(prefix));
}

function createAudioUpload() {
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: Number(process.env.MAX_AUDIO_BYTES || 10 * 1024 * 1024),
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      if (!isAllowedAudioMime(file.mimetype)) {
        const err = new Error(`Unsupported audio MIME type: ${file.mimetype}`);
        err.status = 400;
        err.code = "UNSUPPORTED_AUDIO_TYPE";
        return cb(err);
      }
      return cb(null, true);
    },
  });
}

function createVoiceRouter({ orchestrator, sessionStore, nluService, routingEngine, idempotencyStore, sarvamClient }) {
  const router = express.Router();

  const upload = createAudioUpload();
  const providerBudget = createRequestBudget({ maxKeys: 2 });
  function enforceProviderBudget(scope, limit, res) {
    const result = providerBudget.consume(scope, limit, 60_000);
    if (result.allowed) return true;
    res.set("Retry-After", String(result.retryAfterSeconds));
    res.status(429).json({ status: "error", code: "VOICE_PROVIDER_RATE_LIMITED" });
    return false;
  }

  router.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      module: "voice-agent",
      providers: {
        sttConfigured: Boolean(process.env.SARVAM_API_KEY && process.env.SARVAM_API_KEY.trim()),
        ttsConfigured: Boolean(process.env.SARVAM_API_KEY && process.env.SARVAM_API_KEY.trim()),
        nluProvider: nluService.getProvider(),
        nluConfigured:
          nluService.getProvider() === "sarvam"
            ? Boolean(process.env.SARVAM_API_KEY && process.env.SARVAM_API_KEY.trim())
            : Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
        routingEngineSource: routingEngine.source || "unknown",
      },
      activeSessions: sessionStore.size(),
    });
  });

  // Direct Sarvam STT (bypasses NLU, Gemini, and routing engine completely)
  router.post("/stt", (req, res, next) => {
    if (!enforceProviderBudget("stt", 12, res)) return;
    next();
  }, upload.single("audio"), async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          status: "error",
          code: "MISSING_AUDIO_FILE",
          message: "Upload an audio file under the 'audio' multipart field.",
        });
      }

      const languageCode = String(req.body?.languageCode || req.body?.languageHint || "unknown").trim();
      const allowedModes = ["transcribe", "translate", "verbatim", "translit", "codemix"];
      const mode = allowedModes.includes(req.body?.mode) ? req.body.mode : "codemix";

      const result = await sarvamClient.transcribeAudio({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        filename: req.file.originalname,
        languageCode,
        mode,
      });

      return res.json({
        status: "ok",
        transcript: result.transcript,
        languageCode: result.languageCode,
        requestId: result.requestId,
      });
    } catch (err) {
      return next(err);
    }
  });

  // Direct Sarvam TTS (bypasses NLU, Gemini, and routing engine completely)
  router.post("/tts", (req, res, next) => {
    if (!enforceProviderBudget("tts", 20, res)) return;
    next();
  }, async (req, res, next) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      if (!text) {
        return res.status(400).json({
          status: "error",
          code: "INVALID_REQUEST",
          message: "Provide a non-empty 'text' string.",
        });
      }

      const rawLang = String(req.body?.languageCode || req.body?.language || "en-IN").trim();
      const langMap = {
        en: "en-IN",
        "en-in": "en-IN",
        te: "te-IN",
        "te-in": "te-IN",
        hi: "hi-IN",
        "hi-in": "hi-IN",
      };
      const languageCode = langMap[rawLang.toLowerCase()] || rawLang;

      const allowedCodecs = ["mp3", "wav", "aac", "flac", "opus", "linear16", "mulaw", "alaw"];
      const codec = allowedCodecs.includes(req.body?.codec) ? req.body.codec : undefined;
      const sampleRate = req.body?.sampleRate ? Number(req.body.sampleRate) : undefined;
      const speaker = typeof req.body?.speaker === "string" && req.body.speaker.trim() ? req.body.speaker.trim() : undefined;

      const tts = await sarvamClient.synthesizeSpeech({
        text,
        languageCode,
        codec,
        sampleRate,
        speaker,
      });

      return res.json({
        status: "ok",
        text,
        languageCode,
        requestId: tts.requestId,
        audio: {
          mimeType: tts.mimeType,
          codec: tts.codec,
          base64: tts.base64,
          dataUrl: `data:${tts.mimeType};base64,${tts.base64}`,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/turn", upload.single("audio"), async (req, res, next) => {
    try {
      const { key: idempotencyKey, error: keyError } = extractIdempotencyKey(req);
      if (keyError) {
        return res.status(400).json({
          status: "error",
          code: "INVALID_IDEMPOTENCY_KEY",
          message: keyError,
        });
      }

      if (!req.file) {
        return res.status(400).json({
          status: "error",
          code: "MISSING_AUDIO_FILE",
          message: "Upload an audio file under the 'audio' multipart field.",
        });
      }

      const parsed = AudioTurnFieldsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          status: "error",
          code: "INVALID_REQUEST",
          message: "Invalid request fields.",
          issues: parsed.error.issues,
        });
      }

      // Hash audio bytes instead of retaining raw recordings in memory
      const fingerprint = idempotencyKey
        ? computeFingerprint({
            endpoint: "/turn",
            sessionId: parsed.data.sessionId,
            tripId: parsed.data.tripId || null,
            languageHint: parsed.data.languageHint,
            respondWithAudio: parsed.data.respondWithAudio,
            mimeType: req.file.mimetype,
            byteLength: req.file.buffer.length,
            audioSha256: sha256Buffer(req.file.buffer),
          })
        : null;

      const out = await idempotencyStore.execute({
        endpoint: "POST /api/voice/turn",
        userScope: extractUserScope(req),
        sessionId: parsed.data.sessionId,
        idempotencyKey,
        fingerprint,
        work: async () => {
          const result = await orchestrator.handleAudioTurn({
            sessionId: parsed.data.sessionId,
            tripId: parsed.data.tripId,
            languageHint: parsed.data.languageHint,
            respondWithAudio: parsed.data.respondWithAudio,
            audioBuffer: req.file.buffer,
            mimeType: req.file.mimetype,
            filename: req.file.originalname,
          });
          return { httpStatus: 200, body: result };
        },
      });

      if (out.replayed) res.set("X-Idempotency-Replayed", "true");
      return res.status(out.httpStatus).json(out.body);
    } catch (err) {
      return next(err);
    }
  });

  router.post("/text", async (req, res, next) => {
    try {
      const { key: idempotencyKey, error: keyError } = extractIdempotencyKey(req);
      if (keyError) {
        return res.status(400).json({
          status: "error",
          code: "INVALID_IDEMPOTENCY_KEY",
          message: keyError,
        });
      }

      const parsed = TextTurnRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          status: "error",
          code: "INVALID_REQUEST",
          message: "Invalid text turn payload.",
          issues: parsed.error.issues,
        });
      }

      const fingerprint = idempotencyKey
        ? computeFingerprint({
            endpoint: "/text",
            sessionId: parsed.data.sessionId,
            tripId: parsed.data.tripId || null,
            text: parsed.data.text,
            languageHint: parsed.data.languageHint,
            respondWithAudio: parsed.data.respondWithAudio,
          })
        : null;

      const out = await idempotencyStore.execute({
        endpoint: "POST /api/voice/text",
        userScope: extractUserScope(req),
        sessionId: parsed.data.sessionId,
        idempotencyKey,
        fingerprint,
        work: async () => {
          const result = await orchestrator.handleTextTurn(parsed.data);
          return { httpStatus: 200, body: result };
        },
      });

      if (out.replayed) res.set("X-Idempotency-Replayed", "true");
      return res.status(out.httpStatus).json(out.body);
    } catch (err) {
      return next(err);
    }
  });

  router.post("/confirm", async (req, res, next) => {
    try {
      const { key: idempotencyKey, error: keyError } = extractIdempotencyKey(req);
      if (keyError) {
        return res.status(400).json({
          status: "error",
          code: "INVALID_IDEMPOTENCY_KEY",
          message: keyError,
        });
      }

      const parsed = ConfirmRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          status: "error",
          code: "INVALID_REQUEST",
          message: "Invalid confirmation payload.",
          issues: parsed.error.issues,
        });
      }

      const fingerprint = idempotencyKey
        ? computeFingerprint({
            endpoint: "/confirm",
            sessionId: parsed.data.sessionId,
            confirmationId: parsed.data.confirmationId,
            decision: parsed.data.decision,
            respondWithAudio: parsed.data.respondWithAudio,
          })
        : null;

      const out = await idempotencyStore.execute({
        endpoint: "POST /api/voice/confirm",
        userScope: extractUserScope(req),
        sessionId: parsed.data.sessionId,
        idempotencyKey,
        fingerprint,
        work: async () => {
          const result = await orchestrator.handleConfirm(parsed.data);
          return { httpStatus: 200, body: result };
        },
      });

      if (out.replayed) res.set("X-Idempotency-Replayed", "true");
      return res.status(out.httpStatus).json(out.body);
    } catch (err) {
      return next(err);
    }
  });

  // Router-scoped error handler (covers Multer limit/MIME errors and 404 confirmations)
  router.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
        status: "error",
        code: err.code,
        message: err.message,
      });
    }
    const status = err?.status || 500;
    return res.status(status).json({
      status: "error",
      code: err?.code || "INTERNAL_ERROR",
      message: err?.message || "Unexpected voice agent error.",
    });
  });

  return router;
}

module.exports = {
  createVoiceRouter, createAudioUpload,
};
