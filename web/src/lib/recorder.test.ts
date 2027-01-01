import { expect, it, vi } from "vitest";
import { addCall, curlOf, recordingFetch, type HttpCall } from "./recorder";

const json = { headers: { "Content-Type": "application/json", "X-Outro": "1" } };

it("anota a chamada sem consumir a resposta", async () => {
  const calls: HttpCall[] = [];
  const recorded = recordingFetch((c) => calls.push(c), vi.fn().mockResolvedValue(new Response('{"a":1}', { status: 201, ...json })));

  const response = await recorded("https://api/x", { method: "POST", headers: { "Idempotency-Key": "k" }, body: '{"n":"d\'água"}' });

  expect(await response.json()).toEqual({ a: 1 });
  expect(calls[0]).toMatchObject({ method: "POST", status: 201, responseBody: '{"a":1}', responseHeaders: { "content-type": "application/json" } });
  expect(curlOf(calls[0]!)).toBe(
    `curl -i -X POST 'https://api/x' \\\n  -H 'Idempotency-Key: k' \\\n  -d '{"n":"d'\\''água"}'`,
  );
});

it("anota também a chamada que não teve resposta", async () => {
  const calls: HttpCall[] = [];
  const recorded = recordingFetch((c) => calls.push(c), vi.fn().mockRejectedValue(new TypeError("rede")));
  await expect(recorded("https://api/x")).rejects.toThrow("rede");
  expect(calls[0]?.status).toBe(0);
});

it("junta consultas iguais e seguidas, mas nunca envios", () => {
  const call = (method: string, id: number) => ({ id, method, url: "/p", times: 1 }) as HttpCall;
  expect([call("GET", 1), call("GET", 2), call("GET", 3)].reduce(addCall, [])).toMatchObject([{ id: 1, times: 3 }]);
  expect([call("POST", 1), call("POST", 2)].reduce(addCall, [])).toHaveLength(2);
});
