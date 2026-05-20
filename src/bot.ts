import { ActivityHandler } from "botbuilder";
import type { GeClient } from "./geClient.js";
import { startTypingLoop } from "./utils.js";

type TeamsBotContext = {
  activity: {
    text?: string;
    from?: { id?: string };
    conversation?: { id?: string };
    recipient?: { id?: string };
    membersAdded?: Array<{ id?: string }>;
  };
  sendActivity: (activity: any) => Promise<any>;
};

export type TeamsBotOptions = {
  geClient: Pick<GeClient, "sendMessage">;
  displayName: string;
  typingIntervalMs?: number;
};

export class TeamsBot extends ActivityHandler {
  private readonly geClient: Pick<GeClient, "sendMessage">;
  private readonly displayName: string;
  private readonly typingIntervalMs: number;

  constructor(options: TeamsBotOptions) {
    super();

    this.geClient = options.geClient;
    this.displayName = options.displayName;
    this.typingIntervalMs = options.typingIntervalMs ?? 2000;

    this.onMessage(async (context, next) => {
      await this.handleIncomingMessage(context as TeamsBotContext);
      await next();
    });

    this.onMembersAdded(async (context, next) => {
      await this.handleMembersAdded(context as TeamsBotContext);
      await next();
    });
  }

  async handleIncomingMessage(context: TeamsBotContext): Promise<void> {
    const text = (context.activity.text || "").trim();

    console.log("[BOT] onMessage received", {
      conversationId: context.activity?.conversation?.id,
      fromId: context.activity?.from?.id,
      textLength: text.length,
    });

    if (!text) {
      await context.sendActivity(`Me envie uma mensagem para eu consultar o GE pelo ${this.displayName}.`);
      return;
    }

    const stopTyping = startTypingLoop(context, { intervalMs: this.typingIntervalMs });

    try {
      const userId = (context.activity?.from?.id || "").toString();
      const sessionId = (context.activity?.conversation?.id || "").toString();

      const answer = await this.geClient.sendMessage({
        text,
        userId,
        sessionId,
      });

      await context.sendActivity(answer || "O GE nao retornou uma resposta em texto.");
    } catch (err: any) {
      console.error("[BOT] erro ao consultar GE:", err?.message || err);
      console.error("[BOT] stack:", err?.stack);
      await context.sendActivity("Tentei falar com o GE, mas houve um erro ao consultar a API.");
    } finally {
      stopTyping();
    }
  }

  async handleMembersAdded(context: TeamsBotContext): Promise<void> {
    console.log("[BOT] onMembersAdded", {
      conversationId: context.activity?.conversation?.id,
      membersAddedCount: (context.activity?.membersAdded || []).length,
    });

    const membersAdded = context.activity.membersAdded || [];
    for (const member of membersAdded) {
      if (member.id !== context.activity.recipient?.id) {
        await context.sendActivity(`Ola! ${this.displayName} ja esta online.`);
      }
    }
  }
}
