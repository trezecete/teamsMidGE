import assert from "node:assert/strict";
import test from "node:test";
import { TeamsBot } from "../dist/bot.js";

function createContext(text) {
  const sent = [];
  return {
    sent,
    activity: {
      text,
      from: { id: "user-1" },
      conversation: { id: "conversation-1" },
      recipient: { id: "bot-1" },
      membersAdded: [],
    },
    sendActivity: async (activity) => {
      sent.push(activity);
      return undefined;
    },
  };
}

test("TeamsBot asks for a message when the user sends empty text", async () => {
  const bot = new TeamsBot({
    displayName: "Demo Bot",
    geClient: {
      sendMessage: async () => "not called",
    },
  });
  const context = createContext("   ");

  await bot.handleIncomingMessage(context);

  assert.equal(context.sent.length, 1);
  assert.match(context.sent[0], /Me envie uma mensagem/);
});

test("TeamsBot sends text, userId and sessionId to the GE", async () => {
  let payload;
  const bot = new TeamsBot({
    displayName: "Demo Bot",
    typingIntervalMs: 10000,
    geClient: {
      sendMessage: async (input) => {
        payload = input;
        return "resposta do GE";
      },
    },
  });
  const context = createContext(" pergunta do usuario ");

  await bot.handleIncomingMessage(context);

  assert.deepEqual(payload, {
    text: "pergunta do usuario",
    userId: "user-1",
    sessionId: "conversation-1",
  });
  assert.equal(context.sent.at(-1), "resposta do GE");
});

test("TeamsBot returns a friendly message when the GE fails", async () => {
  const bot = new TeamsBot({
    displayName: "Demo Bot",
    typingIntervalMs: 10000,
    geClient: {
      sendMessage: async () => {
        throw new Error("GE offline");
      },
    },
  });
  const context = createContext("hello");

  await bot.handleIncomingMessage(context);

  assert.equal(context.sent.at(-1), "Tentei falar com o GE, mas houve um erro ao consultar a API.");
});
