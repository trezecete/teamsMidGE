import { GeClient } from "./geClient.js";
import { loadDotEnv } from "./env.js";

loadDotEnv();

type EnvMap = Record<string, string | undefined>;
const ENV = process.env as EnvMap;

function env(key: string): string {
  return (ENV[key] || "").trim();
}

function required(key: string, aliases: string[] = []): string {
  const keys = [key, ...aliases];
  for (const current of keys) {
    const value = env(current);
    if (value) return value;
  }

  throw new Error(`Defina ${keys.join(" ou ")} antes de rodar o teste.`);
}

function optionalToken(authMode: string): string {
  if (authMode === "gcloud") return env("GE_AUTH_TOKEN");
  return required("GE_AUTH_TOKEN");
}

function positiveInt(key: string, fallback: number): number {
  const raw = env(key);
  if (!raw) return fallback;

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${key} deve ser um numero inteiro positivo. Valor recebido: ${raw}`);
  }

  return parsed;
}

function normalizeCliText(value: string): string {
  return value.replace(/\^/g, "").trim();
}

async function main() {
  const text =
    normalizeCliText(process.argv.slice(2).join(" ")) ||
    env("GE_TEST_TEXT") ||
    "Ola, este e um teste direto do conector Teams GE.";
  const authMode = env("GE_AUTH_MODE") || "static";

  const client = new GeClient({
    provider: (env("GE_PROVIDER") || "simple-json") as any,
    apiUrl: required("GE_API_URL", ["AGENT_API_URL"]),
    authMode: authMode as any,
    authToken: optionalToken(authMode),
    authHeader: env("GE_AUTH_HEADER") || "Authorization",
    authScheme: env("GE_AUTH_SCHEME") || "Bearer",
    timeoutMs: positiveInt("GE_TIMEOUT_MS", 30000),
    pageSize: positiveInt("GE_PAGE_SIZE", 10),
    languageCode: env("GE_LANGUAGE_CODE") || "pt-BR",
    timeZone: env("GE_TIME_ZONE") || "America/Sao_Paulo",
  });

  console.log("Enviando teste direto para o GE...");
  console.log({
    text,
    userId: "local-test-user",
    sessionId: "local-test-session",
    channel: "msteams",
  });

  const answer = await client.sendMessage({
    text,
    userId: "local-test-user",
    sessionId: "local-test-session",
  });

  console.log("\nResposta do GE:");
  console.log(answer);
}

main().catch((error: any) => {
  console.error("\nFalha no teste direto com o GE:");
  console.error(error?.message || error);
  process.exitCode = 1;
});
