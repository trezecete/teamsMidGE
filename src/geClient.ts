import { execFileSync } from "node:child_process";
import fetch, { type RequestInit } from "node-fetch";

export type GeClientConfig = {
  provider?: "simple-json" | "google-discovery-engine";
  apiUrl: string;
  authToken?: string;
  authMode?: "static" | "gcloud";
  authHeader: string;
  authScheme: string;
  timeoutMs: number;
  pageSize?: number;
  languageCode?: string;
  timeZone?: string;
};

export type GeMessageInput = {
  text: string;
  userId: string;
  sessionId: string;
};

export type GeMessagePayload = GeMessageInput & {
  channel: "msteams";
};

type GoogleDiscoveryEnginePayload = {
  query: string;
  pageSize: number;
  queryExpansionSpec: { condition: "AUTO" };
  spellCorrectionSpec: { mode: "AUTO" };
  relevanceScoreSpec: { returnRelevanceScore: true };
  languageCode: string;
  contentSearchSpec: { snippetSpec: { returnSnippet: true } };
  naturalLanguageQueryUnderstandingSpec: { filterExtractionCondition: "ENABLED" };
  userInfo: { timeZone: string };
};

type FetchResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
};

export type FetchLike = (url: string, init: RequestInit) => Promise<FetchResponse>;

export class GeClient {
  constructor(
    private readonly config: GeClientConfig,
    private readonly fetchImpl: FetchLike = fetch as FetchLike
  ) {}

  async sendMessage(input: GeMessageInput): Promise<string> {
    const payload = this.buildPayload(input);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);
    const startedAt = Date.now();

    try {
      console.log("[GE] sending message", {
        apiUrl: this.config.apiUrl,
        provider: this.config.provider ?? "simple-json",
        userId: input.userId,
        sessionId: input.sessionId,
        textLength: input.text.length,
        timeoutMs: this.config.timeoutMs,
      });

      const response = await this.fetchImpl(this.config.apiUrl, {
        method: "POST",
        headers: await this.buildHeaders(),
        body: JSON.stringify(payload),
        signal: controller.signal,
      } as RequestInit);

      console.log("[GE] response received", {
        status: response.status,
        ok: response.ok,
        elapsedMs: Date.now() - startedAt,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(`GE respondeu com status ${response.status}. Body: ${body.slice(0, 400)}`);
      }

      const data = await response.json();
      return this.config.provider === "google-discovery-engine"
        ? extractGoogleDiscoveryEngineAnswer(data)
        : extractAnswer(data);
    } catch (error: any) {
      if (error?.name === "AbortError") {
        throw new Error(`Tempo limite de ${this.config.timeoutMs}ms excedido ao chamar o GE.`);
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private buildPayload(input: GeMessageInput): GeMessagePayload | GoogleDiscoveryEnginePayload {
    if (this.config.provider === "google-discovery-engine") {
      return {
        query: input.text,
        pageSize: this.config.pageSize ?? 10,
        queryExpansionSpec: { condition: "AUTO" },
        spellCorrectionSpec: { mode: "AUTO" },
        relevanceScoreSpec: { returnRelevanceScore: true },
        languageCode: this.config.languageCode ?? "pt-BR",
        contentSearchSpec: { snippetSpec: { returnSnippet: true } },
        naturalLanguageQueryUnderstandingSpec: { filterExtractionCondition: "ENABLED" },
        userInfo: { timeZone: this.config.timeZone ?? "America/Sao_Paulo" },
      };
    }

    return {
      text: input.text,
      userId: input.userId,
      sessionId: input.sessionId,
      channel: "msteams",
    };
  }

  private async buildHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    const token = this.resolveAuthToken();
    const authValue = this.config.authScheme
      ? `${this.config.authScheme} ${token}`
      : token;

    headers[this.config.authHeader] = authValue;
    return headers;
  }

  private resolveAuthToken(): string {
    if (this.config.authMode === "gcloud") {
      const token = this.resolveGcloudToken();
      if (token) return token;

      throw new Error(
        "Nao foi possivel obter token via gcloud. Rode 'gcloud auth login' e confirme que 'gcloud auth print-access-token' funciona no mesmo terminal."
      );
    }

    const token = this.config.authToken?.trim();
    if (!token) throw new Error("GE_AUTH_TOKEN nao foi definido.");
    return token;
  }

  private resolveGcloudToken(): string | undefined {
    const attempts =
      process.platform === "win32"
        ? [
            { command: "gcloud", shell: true },
            { command: "gcloud.cmd", shell: true },
          ]
        : [{ command: "gcloud", shell: false }];

    for (const attempt of attempts) {
      try {
        const token = execFileSync(attempt.command, ["auth", "print-access-token"], {
          encoding: "utf8",
          shell: attempt.shell,
          stdio: ["ignore", "pipe", "pipe"],
        }).trim();

        if (token) return token;
      } catch (error: any) {
        console.warn("[GE] falha ao obter token via gcloud", {
          command: attempt.command,
          message: error?.message || String(error),
        });
      }
    }

    return undefined;
  }
}

export function extractAnswer(data: unknown): string {
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    const answer = record.answer ?? record.message ?? record.text;

    if (answer !== undefined && answer !== null) {
      const normalized = String(answer).trim();
      if (normalized) return normalized;
    }
  }

  return "O GE respondeu, mas nao retornou um texto nos campos answer, message ou text.";
}

export function extractGoogleDiscoveryEngineAnswer(data: unknown): string {
  if (!data || typeof data !== "object") {
    return "O Discovery Engine respondeu, mas o corpo nao veio em formato JSON.";
  }

  const record = data as Record<string, any>;
  const results = Array.isArray(record.results) ? record.results : [];
  const lines: string[] = [];

  for (const result of results.slice(0, 5)) {
    const document = result?.document ?? {};
    const title =
      document?.derivedStructData?.title ||
      document?.structData?.title ||
      document?.id ||
      document?.name ||
      "Resultado";

    const snippets = document?.derivedStructData?.snippets;
    const snippet =
      Array.isArray(snippets) && snippets.length > 0
        ? snippets
            .map((item: any) => item?.snippet || item?.htmlSnippet || "")
            .filter(Boolean)
            .join(" ")
        : "";

    const link = document?.derivedStructData?.link || document?.structData?.link || "";
    const parts = [String(title).trim(), snippet ? `- ${stripHtml(String(snippet))}` : "", link]
      .filter(Boolean)
      .join(" ");

    if (parts) lines.push(parts);
  }

  return lines.length > 0
    ? lines.join("\n\n")
    : "Nao encontrei resultados relevantes no Discovery Engine para essa pergunta.";
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}
