// The public site never probes loopback. Only the locally hosted dashboard uses this adapter.
export function isLocalDashboard(location) {
  return location.protocol === 'http:' && location.hostname === '127.0.0.1';
}

export function createLocalConnection(location, fetcher = fetch) {
  const local = isLocalDashboard(location);
  let csrf = '';
  async function session() {
    if (!local) throw Error('Local controls are unavailable on the public dashboard');
    const r = await fetcher('/api/session', {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(5000)});
    if (!r.ok) throw Error(r.status===401 ? 'Authorization required' : 'Runtime unreachable');
    const s = await r.json();
    if (!s.connected || typeof s.csrfToken !== 'string') throw Error('Invalid local session');
    csrf = s.csrfToken;
    return s;
  }
  async function prepare(url, options) {
    if (!url.startsWith('/api/')) return options;
    if (!local) throw Error('Local controls are unavailable on the public dashboard');
    if (options.method && options.method !== 'GET') {
      await session();
      return {...options, headers:{...options.headers, 'Content-Type':'application/json', 'X-CSRF-Token':csrf},
        body:options.body ?? '{}'};
    }
    return options;
  }
  return {session, prepare};
}
