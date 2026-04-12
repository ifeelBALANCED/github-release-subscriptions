<script setup lang="ts">
import { Link, Outlet } from "@tanstack/vue-router";
import { Bell, Github, Moon, Sun } from "lucide-vue-next";
import "@/composables/use-toast";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useTheme } from "@/composables/use-theme";

const { mode, toggle } = useTheme();
</script>

<template>
  <div
    class="relative min-h-screen overflow-hidden bg-background text-foreground selection:bg-primary/30"
  >
    <div
      class="animate-float pointer-events-none fixed -left-32 -top-32 z-0 size-96 rounded-full bg-primary/[0.07] blur-[100px]"
      aria-hidden="true"
    />
    <div
      class="animate-float-delayed pointer-events-none fixed -bottom-40 -right-40 z-0 size-[28rem] rounded-full bg-primary/[0.05] blur-[120px]"
      aria-hidden="true"
    />

    <header class="sticky top-0 z-50 border-b border-border/40 bg-background/70 backdrop-blur-xl">
      <div class="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4 sm:px-6">
        <Link to="/" class="flex items-center gap-2.5 transition-opacity hover:opacity-80">
          <div
            class="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/20"
          >
            <Bell class="size-4" aria-hidden="true" />
          </div>
          <span class="hidden text-sm font-semibold tracking-tight sm:block">
            Release Notifier
          </span>
        </Link>

        <nav class="flex items-center gap-1" aria-label="Main navigation">
          <Link
            to="/"
            class="rounded-lg px-3 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            :activeProps="{
              class: 'bg-accent text-foreground shadow-sm ring-1 ring-border hover:text-foreground',
            }"
            :activeOptions="{ exact: true }"
          >
            Subscribe
          </Link>
          <Link
            to="/table"
            class="rounded-lg px-3 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            :activeProps="{
              class: 'bg-accent text-foreground shadow-sm ring-1 ring-border hover:text-foreground',
            }"
          >
            My subscriptions
          </Link>
        </nav>

        <div class="flex-1" />

        <TooltipProvider :delay-duration="300">
          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="icon-sm"
                :aria-label="mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
                @click="toggle"
              >
                <Sun v-if="mode === 'dark'" class="size-4" aria-hidden="true" />
                <Moon v-else class="size-4" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {{ mode === "dark" ? "Light mode" : "Dark mode" }}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <a
          href="https://github.com"
          target="_blank"
          rel="noopener noreferrer"
          class="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground"
          aria-label="GitHub"
        >
          <Github class="size-4" />
        </a>
      </div>
    </header>

    <div class="relative z-10">
      <Outlet />
    </div>

    <footer class="relative z-10 border-t border-border/30 py-6">
      <p class="text-center text-xs text-muted-foreground/60">
        Built with Vue, Tailwind &amp; shadcn-vue
      </p>
    </footer>
  </div>
</template>
