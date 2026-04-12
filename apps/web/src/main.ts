import { RouterProvider } from "@tanstack/vue-router";
import { VueQueryPlugin, QueryClient } from "@tanstack/vue-query";
import { createApp } from "vue";
import { router } from "./router";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  },
});

const app = createApp(RouterProvider, { router });
app.use(VueQueryPlugin, { queryClient });
app.mount("#app");
