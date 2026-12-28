import { createRouter } from "@tanstack/react-router";

import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    // Progress changes with every answer, so loaders always fetch fresh data.
    defaultPreloadStaleTime: 0,
    // A page that was left is not kept: the back button of the browser would show
    // it with the progress it had, and the runners copy that into their state.
    defaultGcTime: 0,
  });
}
