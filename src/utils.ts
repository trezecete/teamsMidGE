type EnvMap = Record<string, string | undefined>;
const ENV = process.env as unknown as EnvMap;
const env = (key: string): string | undefined => ENV[key];

type TypingLikeContext = {
  sendActivity: (activity: any) => Promise<any>;
};

export function startTypingLoop(
  context: TypingLikeContext,
  opts?: { intervalMs?: number }
): () => void {
  const intervalMs = Math.max(opts?.intervalMs ?? 3000, 1000);

  const timer = setInterval(() => {
    void context.sendActivity({ type: "typing" }).catch(() => undefined);
  }, intervalMs);

  return () => clearInterval(timer);
}

export function getBotAuthEnv() {
  return {
    MICROSOFT_APP_ID: env("MICROSOFT_APP_ID"),
    MicrosoftAppId: env("MicrosoftAppId"),

    MICROSOFT_APP_PASSWORD: env("MICROSOFT_APP_PASSWORD"),
    MicrosoftAppPassword: env("MicrosoftAppPassword"),

    MICROSOFT_APP_TENANT_ID: env("MICROSOFT_APP_TENANT_ID"),
    MicrosoftAppTenantId: env("MicrosoftAppTenantId"),

    MicrosoftAppType: env("MicrosoftAppType") || env("MICROSOFT_APP_TYPE"),

    ToChannelFromBotLoginUrl: env("ToChannelFromBotLoginUrl"),
    ToChannelFromBotOAuthScope: env("ToChannelFromBotOAuthScope"),
  };
}
