// The parts of the message server (Synapse) this service needs. It never handles message content.
export interface MessageServer {
  whoami(authorization: string): Promise<{ name: string; device: string } | null>;
  /** One request with a given session. `null` when not found. */
  request(token: string, method: string, path: string, body?: unknown): Promise<any>;
}

export function messageServer(url: string, serverName: string): MessageServer {
  return {
    async whoami(authorization) {
      if (!/^Bearer \S+$/.test(authorization)) return null;
      const r = await fetch(url + '/_matrix/client/v3/account/whoami', { headers: { authorization } });
      if (r.status === 401 || r.status === 403) return null;
      if (!r.ok) throw new Error(`message server whoami ${r.status}`);
      const me: any = await r.json();
      const [name, server] = me.user_id.slice(1).split(':');
      return server === serverName && me.device_id ? { name, device: me.device_id } : null;
    },
    async request(token, method, path, body) {
      const r = await fetch(url + path, {
        method,
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (r.status === 404) return null;
      if (!r.ok) throw Object.assign(new Error(`message server ${method} ${r.status}`), { status: r.status });
      return r.json();
    },
  };
}
