
// Generate a nanoid-style ID
export function generateId(length = 21): string {
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let id = '';
  for (let i = 0; i < length; i++) {
    id += alphabet[bytes[i] % alphabet.length];
  }
  return id;
}

// Generate a short webhook ID
export function generateWebhookId(): string {
  return generateId(12);
}

// Encrypt a token for storage
export async function encryptToken(token: string, key: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  
  // Derive key from secret
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey']
  );
  
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derivedKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    derivedKey,
    data
  );
  
  // Combine salt + iv + encrypted data
  const combined = new Uint8Array(salt.length + iv.length + encrypted.byteLength);
  combined.set(salt, 0);
  combined.set(iv, salt.length);
  combined.set(new Uint8Array(encrypted), salt.length + iv.length);
  
  return btoa(String.fromCharCode(...combined));
}

// Decrypt a token from storage
export async function decryptToken(encryptedToken: string, key: string): Promise<string> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  
  const combined = Uint8Array.from(atob(encryptedToken), c => c.charCodeAt(0));
  
  const salt = combined.slice(0, 16);
  const iv = combined.slice(16, 28);
  const data = combined.slice(28);
  
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey']
  );
  
  const derivedKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    derivedKey,
    data
  );
  
  return decoder.decode(decrypted);
}

// Verify Slack request signature
export async function verifySlackSignature(
  body: string,
  timestamp: string,
  signature: string,
  signingSecret: string
): Promise<boolean> {
  const encoder = new TextEncoder();
  
  // Check timestamp is within 5 minutes
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - parseInt(timestamp)) > 300) {
    return false;
  }
  
  const sigBasestring = `v0:${timestamp}:${body}`;
  
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(signingSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(sigBasestring));
  const expectedSig = 'v0=' + Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  
  return signature === expectedSig;
}

// Allowed origins for CORS
const ALLOWED_ORIGINS = new Set([
  'https://slackpipes.com',
  'https://www.slackpipes.com',
  'https://app.slackpipes.com',
  'https://api.slackpipes.com',
  'https://slackpipe.dev',
  'https://api.slackpipe.dev',
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000',
]);

// Check if origin is allowed
export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  return ALLOWED_ORIGINS.has(origin);
}

// CORS headers with origin validation
export function corsHeaders(origin?: string | null): HeadersInit {
  // Only allow specific origins, not wildcards with credentials
  const allowedOrigin = origin && isAllowedOrigin(origin) ? origin : 'https://slackpipes.com';

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-SlackPipes-Channel, X-SlackPipes-Signature, X-SlackPipes-Timestamp',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

// JSON response helper
export function jsonResponse<T>(
  data: T,
  status = 200,
  headers: HeadersInit = {},
  origin?: string | null
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(origin),
      ...headers,
    },
  });
}

// Error response helper
export function errorResponse(
  message: string,
  status = 400,
  code?: string,
  origin?: string | null
): Response {
  return jsonResponse(
    { success: false, error: message, code },
    status,
    {},
    origin
  );
}

// Maximum request body size (1MB)
export const MAX_BODY_SIZE = 1024 * 1024;

// Check if request body exceeds size limit
export function checkBodySize(request: Request, maxSize: number = MAX_BODY_SIZE): { ok: true } | { ok: false; error: string } {
  const contentLength = request.headers.get('Content-Length');
  if (contentLength) {
    const size = parseInt(contentLength, 10);
    if (!isNaN(size) && size > maxSize) {
      return { ok: false, error: `Request body too large (${size} bytes). Maximum allowed: ${maxSize} bytes.` };
    }
  }
  return { ok: true };
}

// Parse JSON body safely with optional size limit
export async function parseJsonBody<T>(request: Request, maxSize: number = MAX_BODY_SIZE): Promise<T | null> {
  try {
    // Check content-length header first
    const sizeCheck = checkBodySize(request, maxSize);
    if (!sizeCheck.ok) {
      console.error('Body size check failed:', sizeCheck.error);
      return null;
    }

    const text = await request.text();
    if (!text) return null;

    // Double-check actual size after reading
    if (text.length > maxSize) {
      console.error(`Request body too large: ${text.length} bytes`);
      return null;
    }

    return JSON.parse(text) as T;
  } catch (error) {
    console.error('JSON parse error:', error);
    return null;
  }
}

// Get current period for usage tracking
export function getCurrentPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

// Validate channel ID format
export function isValidChannelId(channel: string): boolean {
  // Slack channel IDs start with C (public), G (private), or D (DM)
  return /^[CGD][A-Z0-9]{8,}$/i.test(channel);
}

// Validate channel name format
export function isValidChannelName(name: string): boolean {
  // Channel names are lowercase, no spaces, max 80 chars
  return /^[a-z0-9_-]{1,80}$/.test(name);
}

// Extract channel from path like /webhook/:id/:channel
export function extractPathChannel(url: string): string | null {
  const match = url.match(/\/webhook\/[^/]+\/([^/?]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return null;
}

// Truncate string for logging
export function truncate(str: string, length = 100): string {
  if (str.length <= length) return str;
  return str.slice(0, length) + '...';
}

// Safe JSON stringify - handles circular references and BigInt
export function safeStringify(obj: any): string {
  try {
    return JSON.stringify(obj);
  } catch (error) {
    // Log the error so data loss is visible
    console.error('JSON stringify failed:', error);
    return JSON.stringify({ _stringify_error: String(error) });
  }
}

// Rate limit key
export function rateLimitKey(workspaceId: string, channel: string): string {
  return `ratelimit:${workspaceId}:${channel}`;
}

// Check if payload is too large for D1 (store in R2 instead)
export function isPayloadTooLarge(payload: string): boolean {
  // D1 has a 1MB limit per row, but we'll use 10KB as threshold for R2
  return new TextEncoder().encode(payload).length > 10 * 1024;
}

// Unsafe property names that could lead to prototype pollution
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Simple template interpolation
export function interpolateTemplate(template: string, data: Record<string, any>): string {
  return template.replace(/\{\{([^}]+)\}\}/g, (match, path) => {
    const keys = path.trim().split('.');
    let value: any = data;

    for (const key of keys) {
      // Prevent prototype pollution attacks
      if (UNSAFE_KEYS.has(key)) return match;
      if (value === null || value === undefined) return match;
      // Only access own properties
      if (typeof value === 'object' && !Object.prototype.hasOwnProperty.call(value, key)) {
        return match;
      }
      value = value[key];
    }

    if (value === null || value === undefined) return match;
    return String(value);
  });
}

// Deep interpolate an object (for Block Kit templates)
export function deepInterpolate(obj: any, data: Record<string, any>): any {
  if (typeof obj === 'string') {
    return interpolateTemplate(obj, data);
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => deepInterpolate(item, data));
  }
  
  if (obj !== null && typeof obj === 'object') {
    const result: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = deepInterpolate(value, data);
    }
    return result;
  }
  
  return obj;
}

// Timing helper for request logging
export class Timer {
  private start: number;
  
  constructor() {
    this.start = Date.now();
  }
  
  elapsed(): number {
    return Date.now() - this.start;
  }
}
