import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";
import { startDailyStudy } from "@/server/functions/recaps";

/** Starts today's "Study now" session and opens it. */
export function StudyNowButton({
  children = "Study now",
  size = "default",
}: Readonly<{ children?: string; size?: "default" | "sm" }>) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const sessionId = await startDailyStudy();
      await navigate({ to: "/recaps/$sessionId", params: { sessionId } });
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button size={size} onClick={() => void start()} disabled={busy} data-testid="study-now">
        {busy ? "Starting..." : children}
      </Button>
      {error === null ? null : <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}
