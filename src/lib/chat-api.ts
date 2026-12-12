import { createServerFn } from "@tanstack/react-start";

type Msg = { role: "user" | "assistant"; content: string };

export const askBot = createServerFn({ method: "POST" })
  .validator((input: { messages: Msg[] }) => input)
  .handler(async ({ data }) => {
    const { replyToCard } = await import("./chat.server");
    return replyToCard(data);
  });
