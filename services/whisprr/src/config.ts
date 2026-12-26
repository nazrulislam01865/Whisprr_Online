// Settings come from one file, written by services/matrix/configure.mjs. It holds secrets and is never committed.
import { readFileSync } from 'node:fs';

export type Config = {
  /** Address of this service, as apps and browsers see it. */
  publicUrl: string;
  /** Address of the login server, as browsers see it. */
  loginUrl: string;
  /** Addresses inside the server network. */
  loginAdminUrl: string;
  matrixUrl: string;
  serverName: string;
  clients: { android: string; web: string };
  loginAdmin: { id: string; secret: string };
  /** The login server signs people in through this service. */
  provider: { callback: string; secret: string; cookieKey: string; jwk: Record<string, unknown> };
  database: string;
  /** Protects phone numbers and codes. Kept apart from the database. */
  phoneKey: string;
  sms: { kind: 'file'; path: string; dailyLimit: number };
};

export const loadConfig = (path = process.env.WHISPRR_CONFIG ?? ''): Config => JSON.parse(readFileSync(path, 'utf8'));
