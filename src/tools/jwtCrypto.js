/**
 * Client-Side JWT Decoder, Base64/Base64URL Codec, URL Codec & Web Crypto SHA Hashing.
 * Zero network calls — safe for inspecting tokens and payloads locally.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export const SUPPORTED_HASH_ALGORITHMS = ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1'];

/**
 * Convert Uint8Array to standard Base64 or Base64URL string without Node Buffer dependency.
 */
export function bytesToBase64(bytes, { urlSafe = false } = {}) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  const b64 = btoa(binary);
  if (!urlSafe) return b64;
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Convert Base64 or Base64URL string into Uint8Array.
 */
export function base64ToBytes(encoded) {
  if (typeof encoded !== 'string') {
    throw new Error('Base64 input must be a string.');
  }
  const stripped = encoded.trim().replace(/\s+/g, '');
  if (!stripped) return new Uint8Array(0);

  let normalized = stripped.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error('Invalid Base64 / Base64URL characters.');
  }

  const mod = normalized.length % 4;
  if (mod === 1) {
    throw new Error('Invalid Base64 string length.');
  }
  if (mod > 0) {
    normalized += '='.repeat(4 - mod);
  }

  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * UTF-8 safe Base64 / Base64URL encode.
 */
export function base64Encode(text, { urlSafe = false } = {}) {
  const bytes = textEncoder.encode(String(text ?? ''));
  return bytesToBase64(bytes, { urlSafe });
}

/**
 * UTF-8 safe Base64 / Base64URL decode.
 */
export function base64Decode(encoded) {
  const bytes = base64ToBytes(encoded);
  try {
    return textDecoder.decode(bytes);
  } catch {
    throw new Error('Decoded bytes are not valid UTF-8 text.');
  }
}

/**
 * URL Encode / Decode helpers.
 */
export function urlEncode(text, { mode = 'component' } = {}) {
  const str = String(text ?? '');
  return mode === 'uri' ? encodeURI(str) : encodeURIComponent(str);
}

export function urlDecode(text, { mode = 'component' } = {}) {
  const str = String(text ?? '');
  return mode === 'uri' ? decodeURI(str) : decodeURIComponent(str);
}

/**
 * Decode a JWT (JSON Web Token) without sending it anywhere.
 * Inspects header, payload, standard claims, and live expiration status.
 */
export function decodeJwt(rawToken, { nowMs = Date.now() } = {}) {
  if (typeof rawToken !== 'string' || !rawToken.trim()) {
    throw new Error('Please paste a JWT token.');
  }

  const cleaned = rawToken.trim().replace(/^Bearer\s+/i, '').trim();
  const parts = cleaned.split('.');

  if (parts.length !== 3) {
    throw new Error(`Invalid JWT format: expected 3 dot-separated parts, got ${parts.length}.`);
  }

  const [rawHeader, rawPayload, rawSignature] = parts;

  let header;
  try {
    header = JSON.parse(base64Decode(rawHeader));
  } catch (err) {
    throw new Error(`Invalid JWT header: ${err.message}`);
  }

  let payload;
  try {
    payload = JSON.parse(base64Decode(rawPayload));
  } catch (err) {
    throw new Error(`Invalid JWT payload: ${err.message}`);
  }

  if (!header || typeof header !== 'object' || Array.isArray(header)) {
    throw new Error('JWT header must be a JSON object.');
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('JWT payload must be a JSON object.');
  }

  const nowSec = Math.floor(nowMs / 1000);
  const warnings = [];

  if (String(header.alg || '').toLowerCase() === 'none') {
    warnings.push('Algorithm is "none" (unsigned token). Never trust unsigned tokens in production.');
  }
  if (!rawSignature) {
    warnings.push('Signature segment is empty.');
  }

  const exp = typeof payload.exp === 'number' ? payload.exp : null;
  const nbf = typeof payload.nbf === 'number' ? payload.nbf : null;
  const iat = typeof payload.iat === 'number' ? payload.iat : null;

  let status = 'NO_EXPIRY';
  let expiresInSeconds = null;
  let relativeExpiry = 'No expiration claim (exp)';

  if (nbf !== null && nowSec < nbf) {
    status = 'NOT_YET_VALID';
    const diff = nbf - nowSec;
    relativeExpiry = `Not valid for another ${formatDuration(diff)}`;
  } else if (exp !== null) {
    expiresInSeconds = exp - nowSec;
    if (expiresInSeconds <= 0) {
      status = 'EXPIRED';
      relativeExpiry = `Expired ${formatDuration(Math.abs(expiresInSeconds))} ago`;
    } else {
      status = 'VALID';
      relativeExpiry = `Expires in ${formatDuration(expiresInSeconds)}`;
    }
  }

  return {
    valid: true,
    header,
    payload,
    signature: rawSignature,
    algorithm: header.alg || 'unknown',
    tokenType: header.typ || 'JWT',
    status,
    expiresAt: exp !== null ? new Date(exp * 1000).toISOString() : null,
    notBefore: nbf !== null ? new Date(nbf * 1000).toISOString() : null,
    issuedAt: iat !== null ? new Date(iat * 1000).toISOString() : null,
    expiresInSeconds,
    relativeExpiry,
    warnings,
    claims: {
      iss: payload.iss ?? null,
      sub: payload.sub ?? null,
      aud: payload.aud ?? null,
      jti: payload.jti ?? null
    }
  };
}

export function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;

  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (seconds || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(' ');
}

/**
 * Compute cryptographic digest locally using the standard Web Crypto API.
 */
export async function hashText(text, algorithm = 'SHA-256') {
  const normalizedAlg = String(algorithm || 'SHA-256').toUpperCase();
  if (!SUPPORTED_HASH_ALGORITHMS.includes(normalizedAlg)) {
    throw new Error(`Unsupported hash algorithm: ${algorithm}`);
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is not available in this context.');
  }

  const data = textEncoder.encode(String(text ?? ''));
  const digestBuffer = await subtle.digest(normalizedAlg, data);
  const bytes = new Uint8Array(digestBuffer);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const base64 = bytesToBase64(bytes, { urlSafe: false });

  return {
    algorithm: normalizedAlg,
    hex,
    base64,
    byteLength: bytes.length
  };
}
