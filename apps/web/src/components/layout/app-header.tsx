import { Link, useLocation } from "@tanstack/react-router";
import { Settings } from "lucide-react";

import type { KitInfo } from "@/lib/kit";
import { cn } from "@/lib/utils";

import { GoalRing } from "./goal-ring";
import type { GoalSummary } from "./goal-ring";

/**
 * The sections of the application, in the order of a study session. A section
 * is current on its own path and on the paths listed in `also`.
 */
const pages: ReadonlyArray<{
  readonly to: "/" | "/quiz" | "/cards" | "/recaps" | "/exercises" | "/stats" | "/tutor" | "/guide";
  readonly label: string;
  readonly also?: ReadonlyArray<string>;
}> = [
  { to: "/", label: "Home" },
  { to: "/guide", label: "Guide" },
  { to: "/quiz", label: "Quiz", also: ["/questions"] },
  { to: "/cards", label: "Cards" },
  { to: "/recaps", label: "Paths & recaps", also: ["/paths"] },
  { to: "/exercises", label: "Exercises", also: ["/puzzles", "/bugs", "/rounds", "/matching"] },
  { to: "/stats", label: "Stats" },
  { to: "/tutor", label: "Tutor" },
];

/** Whether a section is the current one for a path. */
const isCurrent = (page: (typeof pages)[number], pathname: string): boolean => {
  const section = `/${pathname.split("/")[1] ?? ""}`;
  return page.to === "/"
    ? pathname === "/"
    : section === page.to || (page.also ?? []).includes(section);
};

// inline-block: the padding takes space, so the wrapped rows on a phone do
// not overlap or clip the highlight of the current section.
const linkClass =
  "inline-block rounded-md px-2 py-1 transition-colors hover:bg-muted hover:text-foreground";
/** The current section stands out with a filled background, not only a brighter text. */
const activeClass = { className: "bg-muted font-medium text-foreground" };
const inactiveClass = { className: "text-muted-foreground" };

export function AppHeader({
  goal,
  kit,
}: Readonly<{ goal?: GoalSummary | undefined; kit: Pick<KitInfo, "title" | "exercises"> }>) {
  const anyExercise = Object.values(kit.exercises).some(Boolean);
  // The exercises section is hidden when the certification has no exercise.
  const visible = pages.filter((page) => page.to !== "/exercises" || anyExercise);
  const pathname = useLocation({ select: (location) => location.pathname });

  return (
    <header className="border-b border-border bg-card">
      {/* On a phone: name, goal, and settings in one row, the sections below,
          wrapping onto a second row so that every section stays in view. From md
          up: everything in one row. */}
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link to="/" className="mr-auto text-base font-semibold tracking-tight md:mr-0">
          {kit.title}
        </Link>
        <nav aria-label="Main" className="order-last w-full md:order-none md:w-auto md:flex-1">
          <ul className="flex flex-wrap gap-x-1 gap-y-1 text-sm whitespace-nowrap">
            {visible.map((page) => (
              <li key={page.to}>
                <Link
                  to={page.to}
                  aria-current={isCurrent(page, pathname) ? "page" : undefined}
                  className={cn(
                    linkClass,
                    isCurrent(page, pathname) ? activeClass.className : inactiveClass.className,
                  )}
                  // The current section comes from the path, so the router adds no classes.
                  activeProps={{}}
                >
                  {page.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {goal === undefined ? null : <GoalRing goal={goal} />}
        <Link
          to="/settings"
          aria-label="Settings"
          title="Settings"
          className={linkClass}
          activeProps={activeClass}
          inactiveProps={inactiveClass}
        >
          <Settings className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
