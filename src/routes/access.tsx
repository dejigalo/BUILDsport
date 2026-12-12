import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { useTier, type Tier } from "@/lib/tier";

export const Route = createFileRoute("/access")({ component: Access });

function Access() {
  const { tier, ready, setTier } = useTier();
  const navigate = useNavigate();

  function choose(next: Tier) {
    setTier(next);
    if (next) void navigate({ to: "/" });
  }

  return (
    <Shell>
      <h1 className="font-serif text-4xl leading-none">Access</h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">
        Demo login, same as the deployed site. Pro is invite-style and still not a paid account. Pick a side
        for this browser.
      </p>
      <div className="mt-8 flex max-w-sm flex-col gap-3">
        <Button onClick={() => choose("lite")} disabled={!ready}>
          Continue as Lite
        </Button>
        <Button variant="outline" onClick={() => choose("pro")} disabled={!ready}>
          Continue as Pro
        </Button>
        {tier && (
          <Button variant="ghost" onClick={() => choose(null)}>
            Sign out
          </Button>
        )}
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        {ready && tier ? `This browser is ${tier}.` : "Guests can read the board. The card needs a tier."}{" "}
        <Link to="/" className="text-foreground underline">
          Back to the sheet
        </Link>
      </p>
    </Shell>
  );
}
