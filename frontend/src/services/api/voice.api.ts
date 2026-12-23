import { envConfig } from '@/config';
import { localRequest, StrategyTransportError } from './strategy.api';
import type {
  VoiceApiErrorCode,
  VoiceAudioPayload,
  VoiceHealthResponse,
  VoiceLanguageOption,
  VoiceReplyLanguage,
  VoiceSttResponse,
  VoiceTtsResponse,
} from '@/features/voice-agent/types/voice.types';

export const VOICE_HEALTH_PATH = '/api/voice/health';
export const VOICE_STT_PATH = '/api/voice/stt';
export const VOICE_TTS_PATH = '/api/voice/tts';

const DEFAULT_HEALTH_TIMEOUT_MS = 6_000;
const DEFAULT_STT_TIMEOUT_MS = 35_000;
const DEFAULT_TTS_TIMEOUT_MS = 25_000;
const MAX_TTS_TEXT_CHARS = 2_500;

export class VoiceApiClientError extends Error {
  readonly code: VoiceApiErrorCode;
  readonly statusCode: number | null;
  readonly retryable: boolean;
  readonly backendCode?: string;

  constructor(params: {
    code: VoiceApiErrorCode;
    message: string;
    statusCode?: number | null;
    retryable?: boolean;
    backendCode?: string;
  }) {
    super(params.message);
    this.name = 'VoiceApiClientError';
    this.code = params.code;
    this.statusCode = params.statusCode ?? null;
    this.retryable = params.retryable ?? false;
    this.backendCode = params.backendCode;
  }
}

export function isVoiceApiClientError(err: unknown): err is VoiceApiClientError {
  return err instanceof VoiceApiClientError;
}

function normalizeBaseUrl(baseUrl?: string): string {
  return (baseUrl?.trim() || envConfig.voiceApiUrl).replace(/\/+$/, '');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function inferFilenameFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('mp4')) return 'recording.mp4';
  if (lower.includes('ogg')) return 'recording.ogg';
  if (lower.includes('wav')) return 'recording.wav';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'recording.mp3';
  return 'recording.webm';
}

function mapHttpError(
  status: number,
  backendCode: string | undefined,
  backendMessage: string | undefined,
): VoiceApiClientError {
  const normalizedCode = backendCode?.toUpperCase();

  if (normalizedCode === 'EMPTY_TRANSCRIPT' || status === 422) {
    return new VoiceApiClientError({
      code: 'EMPTY_TRANSCRIPT',
      statusCode: status,
      retryable: true,
      backendCode,
      message:
        backendMessage ||
        'No speech was detected in the recording. Please speak clearly and try again.',
    });
  }

  if (normalizedCode === 'UNSUPPORTED_AUDIO_TYPE') {
    return new VoiceApiClientError({
      code: 'UNSUPPORTED_AUDIO_TYPE',
      statusCode: status,
      retryable: false,
      backendCode,
      message:
        backendMessage ||
        'Your browser recorded an unsupported audio format. Please use text input instead.',
    });
  }

  if (status === 413 || normalizedCode === 'LIMIT_FILE_SIZE' || normalizedCode === 'PAYLOAD_TOO_LARGE') {
    return new VoiceApiClientError({
      code: 'PAYLOAD_TOO_LARGE',
      statusCode: status,
      retryable: false,
      backendCode,
      message:
        backendMessage ||
        'Recording exceeds the backend audio size limit. Please record a shorter message.',
    });
  }

  if (status === 401) {
    return new VoiceApiClientError({
      code: 'UNAUTHORIZED',
      statusCode: status,
      retryable: false,
      backendCode,
      message: backendMessage || 'Voice backend rejected authentication credentials.',
    });
  }

  if (status === 403) {
    return new VoiceApiClientError({
      code: 'FORBIDDEN',
      statusCode: status,
      retryable: false,
      backendCode,
      message: backendMessage || 'Access to the voice backend was denied.',
    });
  }

  if (status === 429 || normalizedCode === 'STT_RATE_LIMITED' || normalizedCode === 'TTS_RATE_LIMITED') {
    return new VoiceApiClientError({
      code: 'RATE_LIMITED',
      statusCode: status,
      retryable: true,
      backendCode,
      message:
        backendMessage ||
        'Voice provider rate limit reached. Please wait a moment and retry.',
    });
  }

  if (status === 503 || normalizedCode === 'MISSING_API_KEY') {
    return new VoiceApiClientError({
      code: 'PROVIDER_UNAVAILABLE',
      statusCode: status,
      retryable: false,
      backendCode,
      message:
        backendMessage ||
        'Voice provider is currently unavailable or not configured on the backend.',
    });
  }

  if (status === 504 || normalizedCode === 'STT_TIMEOUT' || normalizedCode === 'TTS_TIMEOUT') {
    return new VoiceApiClientError({
      code: 'TIMEOUT',
      statusCode: status,
      retryable: true,
      backendCode,
      message:
        backendMessage ||
        'The voice provider timed out before responding. Please retry.',
    });
  }

  if (status >= 400 && status < 500) {
    return new VoiceApiClientError({
      code: 'BAD_REQUEST',
      statusCode: status,
      retryable: false,
      backendCode,
      message: backendMessage || `Voice request failed with status ${status}.`,
    });
  }

  return new VoiceApiClientError({
    code: 'SERVER_ERROR',
    statusCode: status,
    retryable: true,
    backendCode,
    message: backendMessage || `Voice backend encountered an error (HTTP ${status}).`,
  });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  callerSignal?: AbortSignal,
  proxyPath?: string,
): Promise<Response> {
  if (callerSignal?.aborted) {
    throw new VoiceApiClientError({
      code: 'ABORTED',
      retryable: false,
      message: 'Voice request was cancelled.',
    });
  }

  const controller = new AbortController();
  let timedOut = false;

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onCallerAbort = () => controller.abort();
  callerSignal?.addEventListener('abort', onCallerAbort, { once: true });

  try {
    if (!proxyPath) return await fetch(url, { ...init, signal: controller.signal });
    const payload = await localRequest(proxyPath, init.body ?? undefined, undefined, controller.signal);
    return Response.json(payload);
  } catch (error) {
    if (error instanceof VoiceApiClientError) {
      throw error;
    }
    if (error instanceof StrategyTransportError) {
      if (timedOut) {
        throw new VoiceApiClientError({
          code: 'TIMEOUT',
          retryable: true,
          message: 'Voice backend did not respond in time. Please try again.',
        });
      }
      if (callerSignal?.aborted) {
        throw new VoiceApiClientError({
          code: 'ABORTED',
          retryable: false,
          message: 'Voice request was cancelled.',
        });
      }
      if (error.status === 0) {
        throw new VoiceApiClientError({
          code: 'NETWORK_ERROR',
          retryable: true,
          message: 'Could not reach the voice backend. Verify the server is running and retry.',
        });
      }
      throw mapHttpError(error.status, error.code, error.message);
    }
    if (timedOut) {
      throw new VoiceApiClientError({
        code: 'TIMEOUT',
        retryable: true,
        message: 'Voice backend did not respond in time. Please try again.',
      });
    }
    if (callerSignal?.aborted || (error instanceof Error && error.name === 'AbortError')) {
      throw new VoiceApiClientError({
        code: 'ABORTED',
        retryable: false,
        message: 'Voice request was cancelled.',
      });
    }
    throw new VoiceApiClientError({
      code: 'NETWORK_ERROR',
      retryable: true,
      message:
        'Could not reach the voice backend. Verify the server is running and CORS is enabled.',
    });
  } finally {
    globalThis.clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}

async function parseJsonOrThrow(response: Response): Promise<unknown> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (!response.ok) {
      throw mapHttpError(response.status, undefined, undefined);
    }
    throw new VoiceApiClientError({
      code: 'INVALID_RESPONSE',
      statusCode: response.status,
      retryable: true,
      message: 'Voice backend returned a non-JSON response.',
    });
  }

  if (!response.ok) {
    const rec = isRecord(payload) ? payload : {};
    const backendCode = typeof rec.code === 'string' ? rec.code : undefined;
    const backendMessage = typeof rec.message === 'string' ? rec.message : undefined;
    throw mapHttpError(response.status, backendCode, backendMessage);
  }

  return payload;
}

export function validateVoiceHealthResponse(payload: unknown): VoiceHealthResponse {
  if (!isRecord(payload) || payload.status !== 'ok' || !isRecord(payload.providers)) {
    throw new VoiceApiClientError({
      code: 'INVALID_RESPONSE',
      retryable: true,
      message: 'Invalid voice health payload received from backend.',
    });
  }

  const p = payload.providers;
  if (
    typeof p.sttConfigured !== 'boolean' ||
    typeof p.ttsConfigured !== 'boolean' ||
    typeof p.nluProvider !== 'string' ||
    typeof p.nluConfigured !== 'boolean' ||
    typeof p.routingEngineSource !== 'string'
  ) {
    throw new VoiceApiClientError({
      code: 'INVALID_RESPONSE',
      retryable: true,
      message: 'Voice health provider fields are malformed.',
    });
  }

  return {
    status: 'ok',
    module: typeof payload.module === 'string' ? payload.module : 'voice-agent',
    providers: {
      sttConfigured: p.sttConfigured,
      ttsConfigured: p.ttsConfigured,
      nluProvider: p.nluProvider,
      nluConfigured: p.nluConfigured,
      routingEngineSource: p.routingEngineSource,
    },
    activeSessions:
      typeof payload.activeSessions === 'number' && Number.isFinite(payload.activeSessions)
        ? payload.activeSessions
        : 0,
  };
}

export function validateVoiceSttResponse(payload: unknown): VoiceSttResponse {
  if (!isRecord(payload) || payload.status !== 'ok') {
    throw new VoiceApiClientError({
      code: 'INVALID_RESPONSE',
      retryable: true,
      message: 'Invalid STT response payload from voice backend.',
    });
  }

  const transcript = typeof payload.transcript === 'string' ? payload.transcript.trim() : '';
  if (!transcript) {
    throw new VoiceApiClientError({
      code: 'EMPTY_TRANSCRIPT',
      retryable: true,
      message: 'Speech recognition returned an empty transcript. Please try speaking again.',
    });
  }

  return {
    status: 'ok',
    transcript,
    languageCode:
      typeof payload.languageCode === 'string' && payload.languageCode.trim()
        ? payload.languageCode.trim()
        : 'unknown',
    requestId:
      typeof payload.requestId === 'string' ? payload.requestId : '',
  };
}

export function validateVoiceTtsResponse(payload: unknown): VoiceTtsResponse {
  if (!isRecord(payload) || payload.status !== 'ok' || !isRecord(payload.audio)) {
    throw new VoiceApiClientError({
      code: 'INVALID_RESPONSE',
      retryable: true,
      message: 'Invalid TTS response payload from voice backend.',
    });
  }

  const audio = payload.audio;
  const base64 = typeof audio.base64 === 'string' ? audio.base64.trim() : '';
  const dataUrl = typeof audio.dataUrl === 'string' ? audio.dataUrl.trim() : '';
  const mimeType =
    typeof audio.mimeType === 'string' && audio.mimeType.trim()
      ? audio.mimeType.trim()
      : 'audio/mpeg';
  const codec =
    typeof audio.codec === 'string' && audio.codec.trim() ? audio.codec.trim() : 'mp3';

  if (!base64 && !dataUrl) {
    throw new VoiceApiClientError({
      code: 'INVALID_RESPONSE',
      retryable: true,
      message: 'TTS response did not include playable audio data.',
    });
  }

  const resolvedDataUrl = dataUrl || `data:${mimeType};base64,${base64}`;
  const normalizedAudio: VoiceAudioPayload = {
    mimeType,
    codec,
    base64,
    dataUrl: resolvedDataUrl,
  };

  return {
    status: 'ok',
    text: typeof payload.text === 'string' ? payload.text : '',
    languageCode:
      typeof payload.languageCode === 'string' && payload.languageCode.trim()
        ? payload.languageCode.trim()
        : 'en-IN',
    requestId: typeof payload.requestId === 'string' ? payload.requestId : '',
    audio: normalizedAudio,
  };
}

export async function fetchVoiceHealth(options?: {
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<VoiceHealthResponse> {
  const useSessionProxy = !options?.baseUrl?.trim();
  const url = useSessionProxy ? VOICE_HEALTH_PATH : `${normalizeBaseUrl(options?.baseUrl)}${VOICE_HEALTH_PATH}`;
  const response = await fetchWithTimeout(
    url,
    { method: 'GET', headers: { Accept: 'application/json' } },
    options?.timeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS,
    options?.signal,
    useSessionProxy ? VOICE_HEALTH_PATH : undefined,
  );
  const payload = await parseJsonOrThrow(response);
  return validateVoiceHealthResponse(payload);
}

export interface TranscribeVoiceAudioParams {
  audioBlob: Blob;
  filename?: string;
  languageCode?: VoiceLanguageOption;
  mode?: 'transcribe' | 'translate' | 'verbatim' | 'translit' | 'codemix';
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

/**
 * Direct Sarvam STT via `POST /api/voice/stt`.
 * Intentionally omits any manual `Content-Type` header so fetch generates
 * the correct multipart boundary automatically.
 */
export async function transcribeVoiceAudio(
  params: TranscribeVoiceAudioParams,
): Promise<VoiceSttResponse> {
  if (!params.audioBlob || params.audioBlob.size === 0) {
    throw new VoiceApiClientError({
      code: 'BAD_REQUEST',
      retryable: true,
      message: 'Audio recording is empty. Please hold and speak before sending.',
    });
  }

  const formData = new FormData();
  const resolvedFilename =
    params.filename || inferFilenameFromMime(params.audioBlob.type || 'audio/webm');
  formData.append('audio', params.audioBlob, resolvedFilename);

  const languageCode = params.languageCode ?? 'unknown';
  formData.append('languageCode', languageCode);
  formData.append('languageHint', languageCode);
  formData.append('mode', params.mode ?? 'codemix');

  const useSessionProxy = !params.baseUrl?.trim();
  const url = useSessionProxy ? VOICE_STT_PATH : `${normalizeBaseUrl(params.baseUrl)}${VOICE_STT_PATH}`;
  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      body: formData,
    },
    params.timeoutMs ?? DEFAULT_STT_TIMEOUT_MS,
    params.signal,
    useSessionProxy ? VOICE_STT_PATH : undefined,
  );
  const payload = await parseJsonOrThrow(response);
  return validateVoiceSttResponse(payload);
}

export interface SynthesizeVoiceSpeechParams {
  text: string;
  languageCode?: VoiceReplyLanguage;
  codec?: 'mp3' | 'wav' | 'aac' | 'flac' | 'opus' | 'linear16' | 'mulaw' | 'alaw';
  sampleRate?: number;
  speaker?: string;
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

/**
 * Direct Sarvam TTS via `POST /api/voice/tts`.
 * Independent of NLU and routing engine.
 */
export async function synthesizeVoiceSpeech(
  params: SynthesizeVoiceSpeechParams,
): Promise<VoiceTtsResponse> {
  const cleanedText = params.text.trim();
  if (!cleanedText) {
    throw new VoiceApiClientError({
      code: 'BAD_REQUEST',
      retryable: false,
      message: 'Cannot synthesize empty text.',
    });
  }

  const truncatedText =
    cleanedText.length > MAX_TTS_TEXT_CHARS
      ? cleanedText.slice(0, MAX_TTS_TEXT_CHARS)
      : cleanedText;

  const body: Record<string, unknown> = {
    text: truncatedText,
    languageCode: params.languageCode ?? 'en-IN',
  };
  if (params.codec) body.codec = params.codec;
  if (params.sampleRate) body.sampleRate = params.sampleRate;
  if (params.speaker) body.speaker = params.speaker;

  const useSessionProxy = !params.baseUrl?.trim();
  const url = useSessionProxy ? VOICE_TTS_PATH : `${normalizeBaseUrl(params.baseUrl)}${VOICE_TTS_PATH}`;
  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    },
    params.timeoutMs ?? DEFAULT_TTS_TIMEOUT_MS,
    params.signal,
    useSessionProxy ? VOICE_TTS_PATH : undefined,
  );
  const payload = await parseJsonOrThrow(response);
  return validateVoiceTtsResponse(payload);
}

import type { StrategyTurn } from '@/types/strategy.types';

export function strategyTurn(id:string, sessionId:string, respondWithAudio:boolean,
  input:string | Blob | {decision:'confirm'|'cancel'}, confirmationId?:string):Promise<StrategyTurn> {
  const path = '/api/v1/strategies/'+encodeURIComponent(id)+'/voice/';
  const context = {sessionId,respondWithAudio,confirmationId};
  if (input instanceof Blob) {
    if (!import.meta.env.DEV) {
      return transcribeVoiceAudio({ audioBlob: input, mode: 'codemix' }).then((transcription) => {
        const languageHint =
          transcription.languageCode === 'en-IN' ||
          transcription.languageCode === 'hi-IN' ||
          transcription.languageCode === 'te-IN'
            ? transcription.languageCode
            : 'unknown';
        return localRequest(path+'text',{
          sessionId,
          respondWithAudio,
          languageHint,
          text:transcription.transcript,
        });
      });
    }
    const form = new FormData();
    form.append('sessionId',sessionId);
    form.append('respondWithAudio',String(respondWithAudio));
    if (confirmationId) form.append('confirmationId',confirmationId);
    form.append('audio',input,'recording.'+(input.type.split(';')[0]?.split('/')[1] || 'webm'));
    return localRequest(path+'turn',form);
  }
  return typeof input === 'string' ? localRequest(path+'text',{...context,text:input})
    : localRequest(path+'confirm',{...context,...input});
}
