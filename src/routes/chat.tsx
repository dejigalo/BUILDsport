import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { askBot } from "@/lib/chat-api";
import { useTier } from "@/lib/tier";

type Msg = { role: "user" | "assistant"; content: string };

export const Route = createFileRoute("/chat")({ component: Chat });

const STARTERS = ["Why Core 1?", "What should I pass?", "Is the lottery worth 0.2u?"];

function Chat() {
  const { tier, ready } = useTier();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(text: string) {
    const content = text.trim();
    if (!content || pending) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setInput("");
    setPending(true);
    setError(null);
    try {
      const result = await askBot({ data: { messages: next } });
      if (!result.ok) {
        setError(result.error);
      } else {
        setMessages([...next, { role: "assistant", content: result.text }]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chat failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Shell>
      <h1 className="font-serif text-4xl leading-none">Chat</h1>
      {!ready && <div className="mt-6 h-40 animate-pulse rounded-xl bg-muted" />}
      {ready && tier !== "pro" && (
        <div className="mt-6 rounded-xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">
            Chat is Pro. Lite still gets the full daily card.
          </p>
          <Button asChild className="mt-4">
            <Link to="/access">Continue as Pro</Link>
          </Button>
        </div>
      )}
      {ready && tier === "pro" && (
        <div className="mt-6 flex flex-col gap-3">
          <div className="flex min-h-72 flex-col gap-3 rounded-xl border border-border bg-card p-4">
            {messages.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Ask about today’s card. It will not invent a price that is not already on the sheet.
              </p>
            )}
            {messages.map((message, index) => (
              <p
                key={`${message.role}-${index}`}
                className={message.role === "user" ? "text-sm text-foreground" : "text-sm text-muted-foreground"}
              >
                <span className="mr-2 text-xs tracking-wide text-subtle uppercase">
                  {message.role === "user" ? "You" : "Bot"}
                </span>
                {message.content}
              </p>
            ))}
            {pending && <p className="text-sm text-subtle">Reading the card…</p>}
          </div>
          {messages.length === 0 && (
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="h-9 rounded-sm border border-border px-3 text-sm text-muted-foreground"
                  onClick={() => void send(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}
          {error && <p className="text-sm text-danger">{error}</p>}
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              maxLength={500}
              placeholder="Ask about the card"
              className="h-11 flex-1 rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
            <Button type="submit" disabled={pending || input.trim().length === 0}>
              Send
            </Button>
          </form>
        </div>
      )}
    </Shell>
  );
}
