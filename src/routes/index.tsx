import { createFileRoute } from "@tanstack/react-router";
import { DailyCardPanel } from "@/components/daily-card";
import { Shell } from "@/components/shell";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <Shell>
      <p className="mb-6 text-sm text-muted-foreground">
        Short, medium, a long lottery, three player props, and a 0.1u moonshot near +20000. A moved price is a pass.
      </p>
      <DailyCardPanel />
    </Shell>
  );
}
