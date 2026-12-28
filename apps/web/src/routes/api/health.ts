import { createFileRoute } from "@tanstack/react-router";

import { runtime } from "@/server/runtime";
import { AppInfo } from "@/server/services/app-info";

/** Health endpoint for the container health check. */
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const info = await runtime.runPromise(AppInfo.use((service) => service.get));
        return Response.json(
          { status: "ok", version: info.version },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
