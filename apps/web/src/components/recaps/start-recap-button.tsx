import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";
import { startRecap } from "@/server/functions/recaps";

/** Starts a recap of a topic or a group and opens it. */
export function StartRecapButton({
  kind,
  target,
  children = "Recap",
  ...props
}: Readonly<
  { kind: "topic" | "group"; target: string } & Omit<ComponentProps<typeof Button>, "onClick">
>) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const sessionId = await startRecap({ data: { kind, target } });
      await navigate({ to: "/recaps/$sessionId", params: { sessionId } });
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button size="sm" variant="outline" {...props} onClick={() => void start()} disabled={busy}>
        {busy ? "Starting..." : children}
      </Button>
      {error === null ? null : <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}
