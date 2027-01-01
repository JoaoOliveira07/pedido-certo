/** Uma chamada HTTP feita pela página, do jeito que o navegador enviou e recebeu. */
export interface HttpCall {
  id: number;
  method: string;
  url: string;
  requestHeaders: Record<string, string>;
  requestBody: string | null;
  /** 0 quando a resposta não chegou. */
  status: number;
  ms: number;
  responseHeaders: Record<string, string>;
  responseBody: string;
  /** Consultas iguais e seguidas viram uma linha só, com a resposta mais recente. */
  times: number;
}

/** Cabeçalhos que contam alguma coisa da garantia. */
const SHOWN = ["content-type", "location", "idempotent-replayed"];

let nextId = 1;

/** Um `fetch` que anota o que passou por ele. */
export function recordingFetch(onCall: (call: HttpCall) => void, inner: typeof fetch = (...args) => fetch(...args)): typeof fetch {
  return async (input, init) => {
    const base = {
      id: nextId++,
      method: init?.method ?? "GET",
      url: String(input),
      requestHeaders: (init?.headers ?? {}) as Record<string, string>,
      requestBody: typeof init?.body === "string" ? init.body : null,
      times: 1,
    };
    const started = performance.now();
    try {
      const response = await inner(input, init);
      const ms = Math.round(performance.now() - started);
      const responseBody = await response.clone().text();
      const responseHeaders = Object.fromEntries(
        SHOWN.flatMap((name) => {
          const value = response.headers.get(name);
          return value ? [[name, value]] : [];
        }),
      );
      onCall({ ...base, status: response.status, ms, responseHeaders, responseBody });
      return response;
    } catch (e) {
      onCall({ ...base, status: 0, ms: Math.round(performance.now() - started), responseHeaders: {}, responseBody: "" });
      throw e;
    }
  };
}

export function addCall(calls: HttpCall[], call: HttpCall): HttpCall[] {
  const last = calls.at(-1);
  if (last && call.method === "GET" && last.method === "GET" && last.url === call.url) {
    return [...calls.slice(0, -1), { ...call, id: last.id, times: last.times + 1 }];
  }
  return [...calls, call];
}

const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;

/** O comando equivalente, para repetir no terminal. */
export function curlOf({ method, url, requestHeaders, requestBody }: HttpCall): string {
  return [
    `curl -i${method === "GET" ? "" : ` -X ${method}`} ${quote(url)}`,
    ...Object.entries(requestHeaders).map(([name, value]) => `-H ${quote(`${name}: ${value}`)}`),
    ...(requestBody ? [`-d ${quote(requestBody)}`] : []),
  ].join(" \\\n  ");
}

export function pretty(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}
