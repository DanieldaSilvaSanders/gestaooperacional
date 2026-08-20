import express from "express";
import http from "node:http";
import { describe, expect, it, vi } from "vitest";

vi.mock("./_core/env", () => ({
  ENV: {
    forgeApiUrl: "https://forge.example.test",
    forgeApiKey: "test-forge-key",
  },
}));

import { registerStorageProxy } from "./_core/storageProxy";

function requestAsset(port: number, path: string) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const request = http.get({ hostname: "127.0.0.1", port, path }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => resolve({
        status: response.statusCode ?? 0,
        headers: response.headers,
        body: Buffer.concat(chunks),
      }));
    });
    request.on("error", reject);
  });
}

describe("storage proxy", () => {
  it("serve uma imagem same-origin com tipo e bytes preservados", async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ url: "https://s3.example.test/photo.png" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }))
      .mockResolvedValueOnce(new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { "content-type": "image/png", "content-length": "4" },
      }));
    globalThis.fetch = fetchMock as typeof fetch;

    const app = express();
    registerStorageProxy(app);
    const server = app.listen(0);
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Não foi possível iniciar o servidor de teste");

    try {
      const result = await requestAsset(address.port, "/manus-storage/1200010/tool/photo.png");
      expect(result.status).toBe(200);
      expect(result.headers["content-type"]).toContain("image/png");
      expect(result.headers["content-length"]).toBe("4");
      expect(result.body).toEqual(Buffer.from([137, 80, 78, 71]));
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock).toHaveBeenNthCalledWith(2, "https://s3.example.test/photo.png");
    } finally {
      globalThis.fetch = originalFetch;
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});

      
