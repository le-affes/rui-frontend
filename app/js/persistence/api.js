// Cliente exclusivo para o servidor fictício local. Credenciais vivem no fechamento.
export function createDevelopmentApi(base = 'http://127.0.0.1:8080') {
  const origin = new URL(base);
  if (origin.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))
    throw new Error('O servidor de desenvolvimento deve usar loopback.');
  let bearer = '', session = '', pending = null, generation = 0;
  async function request(path, options = {}) {
    const publicAccess = path === '/_dev/register' || path === '/_dev/login';
    if (!bearer && !publicAccess) throw new Error('Sessão fictícia indisponível.');
    const headers = new Headers(options.headers);
    if (bearer) headers.set('Authorization', 'Bearer ' + bearer);
    if (session) headers.set('X-Device-Session', session);
    const epoch = generation;
    const response = await fetch(new URL(path, origin), {
      ...options, headers, cache: 'no-store', credentials: 'omit', redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    if (epoch !== generation) throw new Error('Sessão encerrada.');
    if (!response.ok) {
      const error = new Error(body?.message || 'Serviço indisponível.');
      error.status = response.status;
      error.code = body?.code;
      if (response.status === 401) clear();
      throw error;
    }
    if (response.status !== 204 && body === null) throw new TypeError('Resposta incompleta.');
    return body;
  }
  function clear() { generation++; bearer = ''; session = ''; pending = null; }
  async function retryPending() {
    if (!pending) throw new Error('Não há operação pendente.');
    try {
      const result = await request(pending.path, pending.options);
      pending = null;
      return result;
    } catch (error) {
      if (error.status && error.code !== 'outcome_unknown' && error.status < 500) pending = null;
      throw error;
    }
  }
  return {
    async login(secret) {
      clear();
      if (typeof secret === 'object') {
        const { signup, name, email, password } = secret;
        try {
          const result = await request(signup ? '/_dev/register' : '/_dev/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...(signup ? { name } : {}), email, password }),
          });
          if (!result.bearer || !result.deviceSession) throw new Error('Sessão inválida.');
          bearer = result.bearer;
          session = result.deviceSession;
          return { name: result.name, email: result.email };
        } catch (error) { clear(); throw error; }
      }
      if (!secret || secret.length < 32) throw new Error('Informe o segredo fictício configurado no servidor.');
      bearer = secret;
      try {
        const result = await request('/_dev/session', { method: 'POST' });
        session = result.deviceSession;
        if (!session) throw new Error('Sessão fictícia inválida.');
      } catch (error) { clear(); throw error; }
    },
    clear,
    logout: () => request('/_dev/logout', { method: 'POST' }),
    request,
    retryPending,
    hasPending: () => pending !== null,
    async write(path, method, revision, body) {
      if (pending) throw new Error('Confirme a operação anterior antes de iniciar outra.');
      const headers = {
        'X-Expected-Revision': revision,
        'Idempotency-Key': crypto.randomUUID(),
      };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const options = { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) };
      pending = { path, options };
      try { return await retryPending(); }
      catch (error) {
        if (!pending || !error.status && error.name === 'Error') throw error;
        return retryPending();
      }
    },
    async list(path) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const items = [];
        let cursor = null, revision;
        try {
          do {
            const url = new URL(path, origin);
            if (cursor) url.searchParams.set('cursor', cursor);
            const page = await request(url.pathname + url.search);
            if (revision && revision !== page.revision) throw Object.assign(new Error('Dados alterados durante a leitura.'), { status: 409 });
            revision = page.revision;
            items.push(...page.items);
            cursor = page.nextCursor;
          } while (cursor);
          return { revision, items };
        } catch (error) { if (error.status !== 409 || attempt === 2) throw error; }
      }
    },
  };
}
