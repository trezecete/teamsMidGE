import assert from "node:assert/strict";
import test from "node:test";
import {
  GeClient,
  extractAnswer,
  extractGoogleDiscoveryEngineAnswer,
} from "../dist/geClient.js";

const baseConfig = {
  apiUrl: "https://ge.example.com/messages",
  authToken: "secret-token",
  authHeader: "Authorization",
  authScheme: "Bearer",
  timeoutMs: 1000,
};

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
}

test("extractAnswer uses answer, message and text in priority order", () => {
  assert.equal(extractAnswer({ answer: "from answer", message: "from message" }), "from answer");
  assert.equal(extractAnswer({ message: "from message" }), "from message");
  assert.equal(extractAnswer({ text: "from text" }), "from text");
});

test("GeClient sends the standard payload and Bearer header", async () => {
  let call;
  const client = new GeClient(baseConfig, async (url, init) => {
    call = { url, init };
    return response({ answer: "ok" });
  });

  const answer = await client.sendMessage({
    text: "hello",
    userId: "user-1",
    sessionId: "session-1",
  });

  assert.equal(answer, "ok");
  assert.equal(call.url, baseConfig.apiUrl);
  assert.equal(call.init.method, "POST");
  assert.equal(call.init.headers.Authorization, "Bearer secret-token");
  assert.deepEqual(JSON.parse(call.init.body), {
    text: "hello",
    userId: "user-1",
    sessionId: "session-1",
    channel: "msteams",
  });
});

test("GeClient supports API key style header without auth scheme", async () => {
  let headers;
  const client = new GeClient(
    {
      ...baseConfig,
      authHeader: "x-api-key",
      authScheme: "",
    },
    async (_url, init) => {
      headers = init.headers;
      return response({ message: "ok" });
    }
  );

  const answer = await client.sendMessage({
    text: "hello",
    userId: "user-1",
    sessionId: "session-1",
  });

  assert.equal(answer, "ok");
  assert.equal(headers["x-api-key"], "secret-token");
});

test("GeClient throws on GE HTTP errors", async () => {
  const client = new GeClient(baseConfig, async () => response({ error: "failed" }, 500));

  await assert.rejects(
    () => client.sendMessage({ text: "hello", userId: "user-1", sessionId: "session-1" }),
    /GE respondeu com status 500/
  );
});

test("GeClient throws a friendly timeout error", async () => {
  const client = new GeClient(
    {
      ...baseConfig,
      timeoutMs: 10,
    },
    async (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      })
  );

  await assert.rejects(
    () => client.sendMessage({ text: "hello", userId: "user-1", sessionId: "session-1" }),
    /Tempo limite de 10ms excedido/
  );
});

test("GeClient sends Google Discovery Engine payload when provider is configured", async () => {
  let body;
  const client = new GeClient(
    {
      ...baseConfig,
      provider: "google-discovery-engine",
      pageSize: 10,
      languageCode: "en-US",
      timeZone: "America/Sao_Paulo",
    },
    async (_url, init) => {
      body = JSON.parse(init.body);
      return response({
        results: [
          {
            document: {
              derivedStructData: {
                title: "Documento teste",
                snippets: [{ snippet: "Trecho <b>relevante</b>" }],
              },
            },
          },
        ],
      });
    }
  );

  const answer = await client.sendMessage({
    text: "qual e o horario?",
    userId: "user-1",
    sessionId: "session-1",
  });

  assert.equal(body.query, "qual e o horario?");
  assert.equal(body.pageSize, 10);
  assert.deepEqual(body.queryExpansionSpec, { condition: "AUTO" });
  assert.deepEqual(body.spellCorrectionSpec, { mode: "AUTO" });
  assert.deepEqual(body.userInfo, { timeZone: "America/Sao_Paulo" });
  assert.match(answer, /Documento teste/);
  assert.match(answer, /Trecho relevante/);
});

test("extractGoogleDiscoveryEngineAnswer returns a friendly no-results message", () => {
  assert.match(extractGoogleDiscoveryEngineAnswer({ results: [] }), /Nao encontrei resultados/);
});
