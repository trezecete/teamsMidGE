import express from "express";
import http from "node:http";
import {
  CloudAdapter,
  ConfigurationServiceClientCredentialFactory,
  createBotFrameworkAuthenticationFromConfiguration,
} from "botbuilder";
import { TeamsBot } from "./bot.js";
import { loadConfig, maskSecret } from "./config.js";
import { loadDotEnv } from "./env.js";
import { GeClient } from "./geClient.js";

loadDotEnv();

const config = loadConfig();

console.log("===== BOT CONFIG RESUMO =====");
console.log("MicrosoftAppId       =", maskSecret(config.microsoft.appId));
console.log("MicrosoftAppPassword =", config.microsoft.appPassword ? "<carregado>" : "<vazio>");
console.log("MicrosoftAppTenantId =", maskSecret(config.microsoft.tenantId));
console.log("MicrosoftAppType     =", config.microsoft.appType);
console.log("GE_API_URL           =", config.ge.apiUrl);
console.log("GE_AUTH_HEADER       =", config.ge.authHeader);
console.log("GE_AUTH_SCHEME       =", config.ge.authScheme || "<sem scheme>");
console.log("GE_AUTH_TOKEN        =", config.ge.authToken ? "<carregado>" : "<vazio>");
console.log("GE_TIMEOUT_MS        =", config.ge.timeoutMs);
console.log("BOT_DISPLAY_NAME     =", config.bot.displayName);

const credentialsFactory = new ConfigurationServiceClientCredentialFactory({
  MicrosoftAppId: config.microsoft.appId,
  MicrosoftAppPassword: config.microsoft.appPassword,
  MicrosoftAppTenantId: config.microsoft.tenantId,
  MicrosoftAppType: config.microsoft.appType,
});

const botFrameworkAuth = createBotFrameworkAuthenticationFromConfiguration(null, credentialsFactory);
const adapter = new CloudAdapter(botFrameworkAuth);

adapter.onTurnError = async (context, error) => {
  console.error("[onTurnError] message:", (error as any)?.message || error);
  console.error("[onTurnError] stack:", (error as any)?.stack);
  console.error("[onTurnError] raw:", error);

  await context
    .sendActivity("Desculpe, ocorreu um erro no bot. O problema foi registrado para analise.")
    .catch(() => undefined);
};

const geClient = new GeClient(config.ge);
const bot = new TeamsBot({
  geClient,
  displayName: config.bot.displayName,
});

const app = express();

app.use((req, res, next) => {
  const auth = (req.headers["authorization"] || "").toString();
  const startedAt = Date.now();

  console.log("[HTTP] request", {
    method: req.method,
    url: req.url,
    host: req.headers["host"],
    contentType: req.headers["content-type"],
    contentLength: req.headers["content-length"],
    userAgent: req.headers["user-agent"],
    authLen: auth.length,
  });

  res.on("finish", () => {
    console.log("[HTTP] response finished", {
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      elapsedMs: Date.now() - startedAt,
    });
  });

  next();
});

app.get("/", (_req, res) =>
  res.status(200).json({
    status: "ok",
    bot: config.bot.displayName,
    geConfigured: Boolean(config.ge.apiUrl),
  })
);

app.options("/api/messages", (_req, res) => res.status(200).send(""));

const messagesJsonParser = express.json({ limit: "2mb" });

app.post("/api/messages", messagesJsonParser, async (req, res) => {
  try {
    const start = Date.now();
    const body = (req as any).body;
    const bodyKeys = body && typeof body === "object" ? Object.keys(body).slice(0, 12) : [];

    console.log("[HTTP] /api/messages body meta", {
      bodyType: typeof body,
      bodyKeys,
      hasBody: Boolean(body),
    });

    await adapter.process(req as any, res as any, async (context: any) => {
      const activity = context.activity || {};

      console.log("[BOT] activity meta", {
        type: activity.type,
        channelId: activity.channelId,
        name: activity.name,
        fromId: activity.from?.id,
        conversationId: activity.conversation?.id,
        textLength: (activity.text || "").length,
      });

      await bot.run(context);
    });

    console.log("[HTTP] /api/messages processed", {
      elapsedMs: Date.now() - start,
    });
  } catch (err: any) {
    console.error("[HTTP] /api/messages error.message:", err?.message || err);
    console.error("[HTTP] /api/messages error.stack:", err?.stack);
    console.error("[HTTP] /api/messages error.raw:", err);

    if (!res.headersSent) {
      res.status(500).json({ error: "Erro interno ao processar activity." });
    }
  }
});

app.use((err: any, _req: any, res: any, _next: any) => {
  console.error("[EXPRESS] unhandled error:", err?.message || err);
  console.error("[EXPRESS] stack:", err?.stack);
  if (!res.headersSent) res.status(500).send("Internal Server Error");
});

http
  .createServer(app)
  .listen(config.port, () => console.log(`BOT listening on port ${config.port}`));
