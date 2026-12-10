import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';

export interface StoredSecurityState {
  pinConfigured: boolean;
  pinEnabled: boolean;
  pinLength: number;
  pinSalt: string;
  pinHash: string;
  hint: string;
  autoLockMinutes: number;
  onboardingCompleted: boolean;
  updatedAt: string;
}

export interface PublicPinStatus {
  pinConfigured: boolean;
  pinEnabled: boolean;
  pinLength: number;
  hint: string;
  autoLockMinutes: number;
  onboardingCompleted: boolean;
  updatedAt: string | null;
}

function getSecurityFilePath(): string {
  const dir = process.env.WEALTHRIO_DATA_DIR || path.join(process.cwd(), '.data');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // ignore mkdir race
  }
  return path.join(dir, 'app-security.json');
}

export function hashPin(pin: string, saltHex: string): string {
  return crypto.scryptSync(pin, saltHex, 32).toString('hex');
}

export function verifyPinHash(pin: string, saltHex: string, expectedHashHex: string): boolean {
  if (!saltHex || !expectedHashHex) return false;
  try {
    const derived = Buffer.from(hashPin(pin, saltHex), 'hex');
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function readSecurityState(): StoredSecurityState | null {
  const filePath = getSecurityFilePath();
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<StoredSecurityState>;
    if (!raw || typeof raw !== 'object') return null;
    const configured = Boolean(raw.pinConfigured && raw.pinHash && raw.pinSalt);
    return {
      pinConfigured: configured,
      pinEnabled: configured ? raw.pinEnabled !== false : false,
      pinLength: typeof raw.pinLength === 'number' && raw.pinLength >= 4 && raw.pinLength <= 6 ? raw.pinLength : 6,
      pinSalt: typeof raw.pinSalt === 'string' ? raw.pinSalt : '',
      pinHash: typeof raw.pinHash === 'string' ? raw.pinHash : '',
      hint: typeof raw.hint === 'string' ? raw.hint.slice(0, 80) : '',
      autoLockMinutes: typeof raw.autoLockMinutes === 'number' && raw.autoLockMinutes >= 0 ? raw.autoLockMinutes : 0,
      onboardingCompleted: Boolean(raw.onboardingCompleted || configured),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeSecurityState(state: StoredSecurityState): void {
  const filePath = getSecurityFilePath();
  fs.writeFileSync(filePath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
}

function toPublicStatus(state: StoredSecurityState | null): PublicPinStatus {
  if (!state) {
    return {
      pinConfigured: false,
      pinEnabled: false,
      pinLength: 6,
      hint: '',
      autoLockMinutes: 0,
      onboardingCompleted: false,
      updatedAt: null,
    };
  }
  return {
    pinConfigured: state.pinConfigured,
    pinEnabled: state.pinEnabled,
    pinLength: state.pinLength,
    hint: state.hint,
    autoLockMinutes: state.autoLockMinutes,
    onboardingCompleted: state.onboardingCompleted,
    updatedAt: state.updatedAt,
  };
}

let failedAttempts = 0;
let lockUntilMs = 0;

export function resetPinRateLimitForTest(): void {
  failedAttempts = 0;
  lockUntilMs = 0;
}

const pinRegex = /^\d{4,6}$/;

const pinSetupSchema = z.object({
  pin: z.string().regex(pinRegex, 'PIN harus berupa 4 sampai 6 digit angka'),
  confirmPin: z.string().regex(pinRegex, 'Konfirmasi PIN harus berupa 4 sampai 6 digit angka'),
  currentPin: z.string().optional(),
  hint: z.string().max(80).optional().default(''),
  autoLockMinutes: z.number().int().min(0).max(120).optional().default(0),
});

const pinVerifySchema = z.object({
  pin: z.string().regex(pinRegex, 'Masukkan 4 sampai 6 digit PIN Anda'),
});

const pinSettingsSchema = z.object({
  currentPin: z.string().regex(pinRegex, 'Masukkan PIN saat ini untuk menyimpan perubahan'),
  pinEnabled: z.boolean().optional(),
  newPin: z.string().regex(pinRegex).optional(),
  confirmNewPin: z.string().regex(pinRegex).optional(),
  hint: z.string().max(80).optional(),
  autoLockMinutes: z.number().int().min(0).max(120).optional(),
});

export const securityRouter = Router();

securityRouter.get('/pin-status', (_req, res) => {
  const current = readSecurityState();
  res.json(toPublicStatus(current));
});

securityRouter.post('/pin-setup', (req, res) => {
  const parsed = pinSetupSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'PIN wajib terdiri dari 4 sampai 6 digit angka.',
    });
  }

  const { pin, confirmPin, currentPin, hint, autoLockMinutes } = parsed.data;
  if (pin !== confirmPin) {
    return res.status(400).json({
      error: 'PIN_MISMATCH',
      message: 'Konfirmasi PIN belum cocok dengan PIN baru yang Anda masukkan.',
    });
  }

  const existing = readSecurityState();
  if (existing?.pinConfigured) {
    if (!currentPin || !verifyPinHash(currentPin, existing.pinSalt, existing.pinHash)) {
      return res.status(401).json({
        error: 'INVALID_CURRENT_PIN',
        message: 'PIN lama yang Anda masukkan belum sesuai.',
      });
    }
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPin(pin, salt);
  const nextState: StoredSecurityState = {
    pinConfigured: true,
    pinEnabled: true,
    pinLength: pin.length,
    pinSalt: salt,
    pinHash: hash,
    hint: hint.trim(),
    autoLockMinutes,
    onboardingCompleted: true,
    updatedAt: new Date().toISOString(),
  };

  try {
    writeSecurityState(nextState);
    failedAttempts = 0;
    lockUntilMs = 0;
    return res.json({
      ok: true,
      status: toPublicStatus(nextState),
      message: 'PIN keamanan berhasil disimpan dan aktif melindungi aplikasi Anda.',
    });
  } catch (err) {
    console.error('[security] Failed saving PIN:', err);
    return res.status(500).json({
      error: 'STORAGE_ERROR',
      message: 'Gagal menyimpan konfigurasi PIN di penyimpanan lokal.',
    });
  }
});

securityRouter.post('/pin-verify', (req, res) => {
  const now = Date.now();
  if (lockUntilMs > now) {
    const waitSec = Math.ceil((lockUntilMs - now) / 1000);
    return res.status(429).json({
      error: 'PIN_LOCKOUT',
      retryAfterSec: waitSec,
      message: `Terlalu banyak percobaan salah. Silakan tunggu ${waitSec} detik lalu coba lagi.`,
    });
  }

  const existing = readSecurityState();
  if (!existing?.pinConfigured) {
    return res.json({ ok: true, status: toPublicStatus(existing) });
  }

  const parsed = pinVerifySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Masukkan 4 sampai 6 digit angka PIN Anda.',
    });
  }

  const valid = verifyPinHash(parsed.data.pin, existing.pinSalt, existing.pinHash);
  if (!valid) {
    failedAttempts += 1;
    if (failedAttempts >= 5) {
      lockUntilMs = Date.now() + 15_000;
      failedAttempts = 0;
      return res.status(429).json({
        error: 'PIN_LOCKOUT',
        retryAfterSec: 15,
        message: 'PIN salah lima kali berturut turut. Tunggu 15 detik sebelum mencoba kembali.',
      });
    }
    const remaining = 5 - failedAttempts;
    return res.status(401).json({
      error: 'INVALID_PIN',
      remainingAttempts: remaining,
      message: `PIN belum sesuai. Sisa ${remaining} percobaan sebelum jeda keamanan.`,
    });
  }

  failedAttempts = 0;
  lockUntilMs = 0;
  return res.json({
    ok: true,
    status: toPublicStatus(existing),
    message: 'PIN terverifikasi. Selamat datang kembali di WealthRio.',
  });
});

securityRouter.put('/pin-settings', (req, res) => {
  const existing = readSecurityState();
  if (!existing?.pinConfigured) {
    return res.status(400).json({
      error: 'PIN_NOT_CONFIGURED',
      message: 'PIN belum diatur. Silakan buat PIN baru terlebih dahulu.',
    });
  }

  const parsed = pinSettingsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Periksa kembali format PIN dan pengaturan keamanan yang Anda isi.',
    });
  }

  const { currentPin, pinEnabled, newPin, confirmNewPin, hint, autoLockMinutes } = parsed.data;
  if (!verifyPinHash(currentPin, existing.pinSalt, existing.pinHash)) {
    return res.status(401).json({
      error: 'INVALID_CURRENT_PIN',
      message: 'PIN saat ini yang Anda masukkan belum sesuai.',
    });
  }

  let nextSalt = existing.pinSalt;
  let nextHash = existing.pinHash;
  let nextLen = existing.pinLength;

  if (newPin) {
    if (newPin !== confirmNewPin) {
      return res.status(400).json({
        error: 'PIN_MISMATCH',
        message: 'Konfirmasi PIN baru belum cocok.',
      });
    }
    nextSalt = crypto.randomBytes(16).toString('hex');
    nextHash = hashPin(newPin, nextSalt);
    nextLen = newPin.length;
  }

  const nextState: StoredSecurityState = {
    ...existing,
    pinEnabled: typeof pinEnabled === 'boolean' ? pinEnabled : existing.pinEnabled,
    pinLength: nextLen,
    pinSalt: nextSalt,
    pinHash: nextHash,
    hint: typeof hint === 'string' ? hint.trim() : existing.hint,
    autoLockMinutes: typeof autoLockMinutes === 'number' ? autoLockMinutes : existing.autoLockMinutes,
    onboardingCompleted: true,
    updatedAt: new Date().toISOString(),
  };

  try {
    writeSecurityState(nextState);
    return res.json({
      ok: true,
      status: toPublicStatus(nextState),
      message: 'Pengaturan keamanan PIN berhasil diperbarui.',
    });
  } catch (err) {
    console.error('[security] Failed updating PIN settings:', err);
    return res.status(500).json({
      error: 'STORAGE_ERROR',
      message: 'Gagal menyimpan pembaruan PIN di penyimpanan lokal.',
    });
  }
});
