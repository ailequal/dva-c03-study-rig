/// <reference types="vite/client" />
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
  rootRouteId,
  useMatch,
  useLocation,
  useRouter,
} from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { Welcome } from "@/components/welcome";
import { errorMessage } from "@/lib/format";
import { DEFAULT_TITLE } from "@/lib/kit";
import { RefreshGoalContext } from "@/lib/shell";
import { applyTheme, themeScript } from "@/lib/theme";
import { getShell, syncTimeZone } from "@/server/functions/app";
import appCss from "@/styles/app.css?url";

export const Route = createRootRoute({
  loader: () => getShell(),
  head: ({ loaderData }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "color-scheme", content: "light dark" },
      { title: loaderData?.kit.title ?? DEFAULT_TITLE },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
    scripts: [{ children: themeScript }],
  }),
  shellComponent: RootDocument,
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RootError,
});

function RootComponent() {
  const shell = Route.useLoaderData();
  const router = useRouter();

  // A goal fetched after a review or an answer replaces the loaded one until the
  // root data loads again. Only the latest request counts.
  const [fresh, setFresh] = useState<{ base: typeof shell.goal; goal: typeof shell.goal } | null>(
    null,
  );
  const request = useRef(0);
  const refreshGoal = useCallback(() => {
    request.current += 1;
    const current = request.current;
    const base = shell.goal;
    const load = async () => {
      try {
        const next = await getShell();
        if (current === request.current) {
          setFresh({ base, goal: next.goal });
        }
      } catch {
        // The header keeps the goal it shows; the next page load brings a new one.
      }
    };
    void load();
  }, [shell.goal]);
  const goal = fresh !== null && fresh.base === shell.goal ? fresh.goal : shell.goal;

  useEffect(() => {
    applyTheme(shell.theme);
  }, [shell.theme]);

  // The daily goal in the header changes with every review and answer. The
  // root match stays mounted across navigations, so its data is reloaded in
  // the background after each one.
  const href = useLocation({ select: (location) => location.href });
  const firstHref = useRef(href);
  useEffect(() => {
    if (href !== firstHref.current) {
      void router.invalidate({ filter: (match) => match.routeId === rootRouteId });
    }
  }, [href, router]);

  // Marks the page as interactive. Effects of child components, such as
  // keyboard shortcuts, run before this one. End-to-end tests wait for it.
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);

  // Study days follow the clock of the browser, so the server learns its time zone.
  useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // Also when it is UTC, the default: the daily goal is stored only once the time zone is.
    if (timeZone !== shell.timeZone || !shell.timeZoneStored) {
      syncTimeZone({ data: { timeZone } })
        .then(() => router.invalidate())
        .catch(() => undefined);
    }
  }, [shell.timeZone, shell.timeZoneStored, router]);

  return (
    <>
      <RefreshGoalContext value={refreshGoal}>
        <AppHeader goal={goal} kit={shell.kit} />
        <main className="mx-auto max-w-5xl px-4 py-8">
          {/* Without a certification there is nothing to study: every page shows how to add one. */}
          {shell.kit.ready ? (
            <Outlet />
          ) : (
            <Welcome title={shell.kit.title} problems={shell.kit.problems} />
          )}
        </main>
      </RefreshGoalContext>
    </>
  );
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  const root = useMatch({ from: rootRouteId, shouldThrow: false });
  const theme = root?.loaderData?.theme ?? "system";
  return (
    <html
      lang="en"
      data-theme={theme}
      className={theme === "dark" ? "dark" : undefined}
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function NotFound() {
  return (
    <section className="mx-auto max-w-5xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Not found</h1>
      <p className="text-muted-foreground">This page, question, or session does not exist.</p>
      <Button asChild variant="outline">
        <Link to="/">Back to home</Link>
      </Button>
    </section>
  );
}

function RootError({ error, reset }: Readonly<ErrorComponentProps>) {
  const router = useRouter();
  return (
    <section className="mx-auto max-w-5xl space-y-4 px-4 py-8" role="alert">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="text-muted-foreground">{errorMessage(error)}</p>
      <Button
        variant="outline"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        Try again
      </Button>
    </section>
  );
}
