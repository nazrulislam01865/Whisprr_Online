import { appendFileSync } from 'node:fs';

export interface SmsSender { send(phone: string, code: string): Promise<void> }

/** Simulated SMS for development and private test servers: codes go to a file instead of a phone. */
export const fileSms = (path: string): SmsSender => ({
  async send(phone, code) { appendFileSync(path, `${phone} ${code}\n`); },
});
