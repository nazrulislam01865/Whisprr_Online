import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt } from 'node:crypto';

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest();
export const newSmsCode = () => String(randomInt(1_000_000)).padStart(6, '0');

const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789';
/** A random, permanent name for the message server. It says nothing about the person (ADR-04). */
export const newMatrixName = () => 'u' + Array.from(randomBytes(12), (b) => LETTERS[b % 32]).join('');

/** Protects phone numbers, SMS codes and network addresses with keys kept outside the database. */
export class PhoneVault {
  #lookup: Buffer;
  #encrypt: Buffer;
  constructor(key: string) {
    const derive = (use: string) => Buffer.from(hkdfSync('sha256', Buffer.from(key, 'hex'), '', use, 32));
    this.#lookup = derive('lookup');
    this.#encrypt = derive('encrypt');
  }
  lookup(kind: 'phone' | 'network', value: string): Buffer {
    return createHmac('sha256', this.#lookup).update(`${kind}:${value}`).digest();
  }
  /** A plain hash of six digits could be guessed in a moment, so it is keyed and tied to the number. */
  code(phone: string, code: string): Buffer {
    return createHmac('sha256', this.#lookup).update(`code:${phone}:${code}`).digest();
  }
  encrypt(phone: string): Buffer {
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', this.#encrypt, iv);
    return Buffer.concat([iv, c.update(phone, 'utf8'), c.final(), c.getAuthTag()]);
  }
  decrypt(data: Buffer): string {
    const d = createDecipheriv('aes-256-gcm', this.#encrypt, data.subarray(0, 12));
    d.setAuthTag(data.subarray(-16));
    return Buffer.concat([d.update(data.subarray(12, -16)), d.final()]).toString('utf8');
  }
}
