// Admin side of the login server (Matrix Authentication Service). Only this service may use it.
export type Session = { id: string; device: string | null; lastActive: string };

export interface LoginServer {
  /** Active sessions of one account in one app. */
  sessions(matrixName: string, client: string): Promise<Session[]>;
  endSession(id: string): Promise<void>;
  /** Ends sessions of the phone's own browser, left over from signing in. */
  endBrowserSessions(matrixName: string): Promise<number>;
  /** Acts as one account for a moment. Every use must be deliberate: it is a powerful permission (CR-25). */
  actAs<T>(matrixName: string, scope: string, work: (token: string) => Promise<T>): Promise<T | null>;
}

export function loginServer(url: string, admin: { id: string; secret: string }): LoginServer {
  let token = { value: '', expires: 0 };
  async function call(method: string, path: string, body?: unknown): Promise<any> {
    if (token.expires < Date.now()) {
      const r = await fetch(url + '/oauth2/token', {
        method: 'POST',
        headers: { authorization: 'Basic ' + Buffer.from(`${admin.id}:${admin.secret}`).toString('base64') },
        body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'urn:mas:admin' }),
      });
      if (!r.ok) throw new Error(`login server token ${r.status}`);
      const t: any = await r.json();
      token = { value: t.access_token, expires: Date.now() + (t.expires_in - 30) * 1000 };
    }
    const r = await fetch(url + '/api/admin/v1' + path, {
      method,
      headers: { authorization: 'Bearer ' + token.value, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`login server ${method} ${path.split('?')[0]} ${r.status}`);
    return r.json();
  }
  const userId = async (name: string): Promise<string | null> => (await call('GET', '/users/by-username/' + name))?.data.id ?? null;

  return {
    async sessions(name, client) {
      const id = await userId(name);
      if (!id) return [];
      const list = await call('GET', `/oauth2-sessions?filter[user]=${id}&filter[client]=${client}&filter[status]=active&page[first]=100`);
      return list.data.map((s: any) => ({
        id: s.id,
        device: /:device:(\S+)/.exec(s.attributes.scope ?? '')?.[1] ?? null,
        lastActive: s.attributes.last_active_at ?? s.attributes.created_at,
      }));
    },
    async endSession(id) { await call('POST', `/oauth2-sessions/${id}/finish`); },
    async endBrowserSessions(name) {
      const id = await userId(name);
      if (!id) return 0;
      const list = await call('GET', `/user-sessions?filter[user]=${id}&filter[status]=active&page[first]=100`);
      for (const s of list.data) await call('POST', `/user-sessions/${s.id}/finish`);
      return list.data.length;
    },
    async actAs(name, scope, work) {
      const id = await userId(name);
      if (!id) return null;
      const s = (await call('POST', '/personal-sessions', { actor_user_id: id, human_name: 'Whisprr service', scope, expires_in: 60 })).data;
      try { return await work(s.attributes.access_token); } finally { await call('POST', `/personal-sessions/${s.id}/revoke`); }
    },
  };
}
