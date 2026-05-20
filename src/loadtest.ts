import fetch from "node-fetch";
import { loadDotEnv } from "./env.js";
import { extractAnswer } from "./geClient.js";

loadDotEnv();

export interface LoadTestRequestBody {
  text: string;
  userId?: string;
  sessionId?: string;
}

export interface LoadTestResult {
  answer: string;
  raw: unknown;
}

type EnvMap = Record<string, string | undefined>;
const ENV = process.env as unknown as EnvMap;
const env = (key: string): string | undefined => ENV[key];

const RAW_GE_API_URL = (env("GE_API_URL") || env("AGENT_API_URL") || "").trim();
const GE_AUTH_TOKEN = (env("GE_AUTH_TOKEN") || "").trim();
const GE_AUTH_HEADER = (env("GE_AUTH_HEADER") || "Authorization").trim();
const GE_AUTH_SCHEME = (env("GE_AUTH_SCHEME") || "Bearer").trim();
const LOG_LEVEL = env("LOG_LEVEL") || "info";

function normalizeGeUrl(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    throw new Error("GE_API_URL nao foi definida no ambiente.");
  }

  try {
    const url = new URL(trimmed);
    url.pathname = (url.pathname || "").replace(/\/+$/, "");
    return url.toString();
  } catch {
    throw new Error(`GE_API_URL invalida: ${trimmed}`);
  }
}

const GE_API_URL = normalizeGeUrl(RAW_GE_API_URL);

function log(level: "debug" | "info" | "warn" | "error", ...args: any[]) {
  const order = { debug: 10, info: 20, warn: 30, error: 40 } as const;
  const current = order[LOG_LEVEL as keyof typeof order] ?? 20;
  if (order[level] >= current) console.log(`[${level.toUpperCase()}]`, ...args);
}

export async function handleLoadTestRequest(body: LoadTestRequestBody): Promise<LoadTestResult> {
  const text = (body?.text || "").trim();
  const userId = (body?.userId || "loadtest").trim();
  const sessionId = (body?.sessionId || "loadtest-session").trim();

  if (!text) {
    return { answer: "Envie um texto no campo 'text'.", raw: { ok: false } };
  }

  const payload = { text, userId, sessionId, channel: "msteams" };
  const headers: Record<string, string> = { "Content-Type": "application/json" };

  if (GE_AUTH_TOKEN) {
    headers[GE_AUTH_HEADER] = GE_AUTH_SCHEME ? `${GE_AUTH_SCHEME} ${GE_AUTH_TOKEN}` : GE_AUTH_TOKEN;
  }

  log("info", "LOADTEST -> GE URL:", GE_API_URL);
  log("debug", "LOADTEST -> Payload:", payload);

  const resp = await fetch(GE_API_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const rawText = await resp.text();

  let parsed: unknown = rawText;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = rawText;
  }

  const answer = typeof parsed === "string" ? parsed : extractAnswer(parsed);
  return { answer, raw: parsed };
}
