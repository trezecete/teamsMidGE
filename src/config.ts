export type EnvMap = Record<string, string | undefined>;

export type AppConfig = {
  microsoft: {
    appId: string;
    appPassword: string;
    tenantId: string;
    appType: string;
  };
  ge: {
    provider: "simple-json" | "google-discovery-engine";
    apiUrl: string;
    authToken: string;
    authMode: "static" | "gcloud";
    authHeader: string;
    authScheme: string;
    timeoutMs: number;
    pageSize: number;
    languageCode: string;
    timeZone: string;
  };
  bot: {
    displayName: string;
  };
  port: number;
};

type EnvReader = {
  value: (keys: string[], fallback?: string) => string;
  required: (keys: string[]) => string;
  missing: string[];
};

const DEFAULT_PORT = 8080;
const DEFAULT_TIMEOUT_MS = 30000;

function firstDefined(env: EnvMap, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

function createEnvReader(env: EnvMap): EnvReader {
  const missing: string[] = [];

  return {
    value: (keys, fallback = "") => firstDefined(env, keys) ?? fallback,
    required: (keys) => {
      const value = firstDefined(env, keys);
      if (!value) {
        missing.push(keys.join(" ou "));
        return "";
      }
      return value;
    },
    missing,
  };
}

function parsePositiveInt(raw: string, fallback: number, name: string): number {
  if (!raw) return fallback;

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} deve ser um numero inteiro positivo. Valor recebido: ${raw}`);
  }

  return parsed;
}

function normalizeUrl(raw: string, name: string): string {
  try {
    const url = new URL(raw);
    url.pathname = (url.pathname || "").replace(/\/+$/, "");
    return url.toString();
  } catch {
    throw new Error(`${name} invalida: ${raw}`);
  }
}

export function maskSecret(value?: string): string {
  if (!value) return "<vazio>";
  if (value.length <= 6) return "******";
  return `${value.slice(0, 4)}****${value.slice(-4)}`;
}

export function loadConfig(env: EnvMap = process.env as EnvMap): AppConfig {
  const reader = createEnvReader(env);

  const appId = reader.required(["MICROSOFT_APP_ID", "MicrosoftAppId"]);
  const appPassword = reader.required(["MICROSOFT_APP_PASSWORD", "MicrosoftAppPassword"]);
  const tenantId = reader.required(["MICROSOFT_APP_TENANT_ID", "MicrosoftAppTenantId"]);
  const appType = reader.value(["MICROSOFT_APP_TYPE", "MicrosoftAppType"], "SingleTenant");

  const geProvider = reader.value(["GE_PROVIDER"], "simple-json");
  const geApiUrl = reader.required(["GE_API_URL", "AGENT_API_URL"]);
  const geAuthMode = reader.value(["GE_AUTH_MODE"], "static");
  const geAuthToken =
    geAuthMode === "gcloud" ? reader.value(["GE_AUTH_TOKEN"], "") : reader.required(["GE_AUTH_TOKEN"]);
  const geAuthHeader = reader.value(["GE_AUTH_HEADER"], "Authorization");
  const geAuthScheme = reader.value(["GE_AUTH_SCHEME"], "Bearer");
  const geTimeoutMs = parsePositiveInt(
    reader.value(["GE_TIMEOUT_MS"], String(DEFAULT_TIMEOUT_MS)),
    DEFAULT_TIMEOUT_MS,
    "GE_TIMEOUT_MS"
  );
  const gePageSize = parsePositiveInt(reader.value(["GE_PAGE_SIZE"], "10"), 10, "GE_PAGE_SIZE");
  const geLanguageCode = reader.value(["GE_LANGUAGE_CODE"], "pt-BR");
  const geTimeZone = reader.value(["GE_TIME_ZONE"], "America/Sao_Paulo");

  const port = parsePositiveInt(reader.value(["PORT"], String(DEFAULT_PORT)), DEFAULT_PORT, "PORT");
  const displayName = reader.value(["BOT_DISPLAY_NAME"], "Teams GE Connector");

  if (!["simple-json", "google-discovery-engine"].includes(geProvider)) {
    throw new Error(
      "GE_PROVIDER deve ser simple-json ou google-discovery-engine. Valor recebido: " + geProvider
    );
  }

  if (!["static", "gcloud"].includes(geAuthMode)) {
    throw new Error("GE_AUTH_MODE deve ser static ou gcloud. Valor recebido: " + geAuthMode);
  }

  if (reader.missing.length > 0) {
    throw new Error(
      [
        "Configuracao incompleta. Defina as variaveis de ambiente abaixo:",
        ...reader.missing.map((key) => `- ${key}`),
        "Use o arquivo .env.example como referencia plug and play.",
      ].join("\n")
    );
  }

  return {
    microsoft: {
      appId,
      appPassword,
      tenantId,
      appType,
    },
    ge: {
      provider: geProvider as AppConfig["ge"]["provider"],
      apiUrl: normalizeUrl(geApiUrl, "GE_API_URL"),
      authToken: geAuthToken,
      authMode: geAuthMode as AppConfig["ge"]["authMode"],
      authHeader: geAuthHeader,
      authScheme: geAuthScheme,
      timeoutMs: geTimeoutMs,
      pageSize: gePageSize,
      languageCode: geLanguageCode,
      timeZone: geTimeZone,
    },
    bot: {
      displayName,
    },
    port,
  };
}
