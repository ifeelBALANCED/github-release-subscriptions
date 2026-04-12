import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from "@tanstack/vue-router";
import RootComponent from "./routes/__root.vue";
const rootRoute = createRootRoute({
  component: RootComponent,
});
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: lazyRouteComponent(() => import("./routes/index.vue")),
});
const tableRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/table",
  component: lazyRouteComponent(() => import("./routes/table.vue")),
});
const routeTree = rootRoute.addChildren([indexRoute, tableRoute]);
export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});
declare module "@tanstack/vue-router" {
  interface Register {
    router: typeof router;
  }
}
