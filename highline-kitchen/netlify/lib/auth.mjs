import { createHmac, timingSafeEqual } from 'node:crypto';

const WEEK = 7 * 24 * 3600 * 1000;
const sig = (secret, payload) => createHmac('sha256', 'hk-admin:' + secret).update(payload).digest('base64url');

function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function signToken(secret, nowMs = Date.now(), ttlMs = WEEK) {
  const payload = String(nowMs + ttlMs);
  return `${payload}.${sig(secret, payload)}`;
}

export function verifyToken(token, secret, nowMs = Date.now()) {
  if (!secret || typeof token !== 'string') return false;
  const [payload, s] = token.split('.');
  if (!payload || !s || !/^\d+$/.test(payload)) return false;
  if (!safeEq(s, sig(secret, payload))) return false;
  return Number(payload) > nowMs;
}

export function checkPassword(input, expected) {
  if (!expected || typeof input !== 'string' || !input) return false;
  return safeEq(input, expected);
}
