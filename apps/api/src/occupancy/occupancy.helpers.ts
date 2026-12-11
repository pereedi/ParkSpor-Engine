import { createHash, randomBytes, timingSafeEqual } from 'crypto';

/**
 * Generates a fresh per-lot sensor/staff API key (`pk_lot_<48 hex chars>`)
 * and its SHA-256 hex digest for storage in `parking_lots.api_key_hash`.
 */
export function generateLotApiKey(): { plainKey: string; keyHash: string } {
  const plainKey = `pk_lot_${randomBytes(24).toString('hex')}`;
  return {
    plainKey,
    keyHash: hashLotApiKey(plainKey),
  };
}

export function hashLotApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey.trim(), 'utf8').digest('hex');
}

export function verifyLotApiKeyHash(
  rawKey: string | undefined | null,
  storedHash: string | undefined | null,
): boolean {
  if (!rawKey || !storedHash) {
    return false;
  }
  const incomingHex = hashLotApiKey(rawKey);
  if (incomingHex.length !== storedHash.length) {
    return false;
  }
  const incomingBuf = Buffer.from(incomingHex, 'utf8');
  const storedBuf = Buffer.from(storedHash, 'utf8');
  return timingSafeEqual(incomingBuf, storedBuf);
}
