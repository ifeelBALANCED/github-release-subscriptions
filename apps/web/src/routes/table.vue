<script setup lang="ts">
import { parseEmailLookup } from "@releases/domain";
import { useQueryClient } from "@tanstack/vue-query";
import { FlexRender, getCoreRowModel, useVueTable } from "@tanstack/vue-table";
import type { ColumnDef } from "@tanstack/vue-table";
import { Inbox, Loader2, Search, Trash2 } from "lucide-vue-next";
import { computed, h, ref } from "vue";
import { toast } from "@/composables/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { Subscription } from "../generated/model";
import {
  getListSubscriptionsQueryKey,
  useDeleteSubscription,
  useListSubscriptions,
} from "../generated/subscriptions/subscriptions";

const queryClient = useQueryClient();

const emailInput = ref("");
const submittedEmail = ref<string | null>(null);

function searchSubscriptions() {
  const out = parseEmailLookup(emailInput.value);
  if (out === undefined) {
    return;
  }
  submittedEmail.value = out;
}

const listQuery = useListSubscriptions(
  computed(() => ({ email: submittedEmail.value ?? "" })),
  {
    query: {
      enabled: computed(() => submittedEmail.value !== null),
    },
  },
);

const deleteMutation = useDeleteSubscription({
  mutation: {
    onSuccess: () => {
      if (submittedEmail.value) {
        void queryClient.invalidateQueries({
          queryKey: getListSubscriptionsQueryKey({ email: submittedEmail.value }),
        });
      }
      toast.success(
        "Unsubscribed",
        "You will no longer receive notifications for this repository.",
      );
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "Failed to unsubscribe";
      toast.error("Error", message);
    },
  },
});

const columns: ColumnDef<Subscription>[] = [
  {
    accessorKey: "repository",
    header: "Repository",
    cell: ({ getValue }) => {
      const v = getValue<string>();
      return h("span", { class: "font-mono text-sm font-medium text-foreground" }, v);
    },
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ getValue }) => {
      const v = getValue<string>();
      const variant =
        v === "active" ? "default" : v === "cancelled" ? "secondary" : ("outline" as const);
      return h(
        Badge,
        {
          variant,
          class: v === "active" ? "bg-success/15 text-success border-success/20" : "capitalize",
        },
        () => v,
      );
    },
  },
  {
    accessorKey: "createdAt",
    header: "Since",
    cell: ({ getValue }) => {
      const val = getValue<string>();
      return h(
        "span",
        { class: "text-sm text-muted-foreground" },
        new Date(val).toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        }),
      );
    },
  },
  {
    id: "actions",
    header: "",
    cell: ({ row }) => {
      return h("div", { class: "flex justify-end" }, [
        h(TooltipProvider, null, () =>
          h(Tooltip, null, {
            default: () => [
              h(TooltipTrigger, { asChild: true }, () =>
                h(
                  Button,
                  {
                    variant: "ghost",
                    size: "icon-sm",
                    class: "text-muted-foreground hover:text-destructive hover:bg-destructive/10",
                    disabled: deleteMutation.isPending.value,
                    onClick: () => deleteMutation.mutate({ subscriptionId: row.original.id }),
                  },
                  () =>
                    h(deleteMutation.isPending.value ? Loader2 : Trash2, {
                      class: deleteMutation.isPending.value ? "size-3.5 animate-spin" : "size-3.5",
                      "aria-hidden": "true",
                    }),
                ),
              ),
              h(TooltipContent, null, () => "Unsubscribe"),
            ],
          }),
        ),
      ]);
    },
  },
];

const tableData = computed(() => listQuery.data.value?.subscriptions ?? []);

const table = useVueTable({
  get data() {
    return tableData.value;
  },
  columns,
  getCoreRowModel: getCoreRowModel(),
});
</script>

<template>
  <main class="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
    <div class="space-y-6">
      <div class="space-y-1">
        <h1 class="text-2xl font-semibold tracking-tight">My subscriptions</h1>
        <p class="text-sm text-muted-foreground">
          Look up and manage your release notification subscriptions.
        </p>
      </div>

      <Card class="glass-surface overflow-hidden">
        <CardContent class="p-4">
          <form
            class="flex flex-col gap-3 sm:flex-row sm:items-center"
            @submit.prevent="searchSubscriptions"
          >
            <div class="relative min-w-0 flex-1">
              <Search
                class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/50"
                aria-hidden="true"
              />
              <Input
                id="lookup-email"
                v-model="emailInput"
                type="email"
                placeholder="Enter your email to find subscriptions..."
                autocomplete="email"
                class="pl-10"
                aria-label="Email address"
              />
            </div>
            <Button type="submit" class="shrink-0 gap-2" :disabled="!emailInput.trim()">
              <Search class="size-4" aria-hidden="true" />
              Look up
            </Button>
          </form>
        </CardContent>
      </Card>

      <div v-if="listQuery.isLoading.value" class="space-y-3" aria-busy="true" aria-label="Loading">
        <Skeleton class="h-12 w-full rounded-lg" />
        <Skeleton class="h-12 w-full rounded-lg" />
        <Skeleton class="h-12 w-full rounded-lg" />
      </div>

      <Card v-else-if="listQuery.isError.value" class="glass-surface border-destructive/20">
        <CardContent class="p-6 text-center">
          <p class="text-sm text-destructive">Failed to load subscriptions. Please try again.</p>
        </CardContent>
      </Card>

      <template v-else-if="submittedEmail !== null">
        <Card v-if="tableData.length === 0" class="glass-surface">
          <CardContent class="flex flex-col items-center gap-3 py-16">
            <div
              class="flex size-12 items-center justify-center rounded-full bg-muted/50 text-muted-foreground"
            >
              <Inbox class="size-6" aria-hidden="true" />
            </div>
            <div class="space-y-1 text-center">
              <p class="text-sm font-medium text-foreground">No subscriptions found</p>
              <p class="text-sm text-muted-foreground">
                No active subscriptions for
                <span class="font-mono text-foreground">{{ submittedEmail }}</span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card v-else class="glass-surface overflow-hidden">
          <CardHeader class="border-b border-border/50 px-4 py-3">
            <div class="flex items-center justify-between">
              <div class="space-y-0.5">
                <CardTitle class="text-sm font-medium">
                  {{ tableData.length }} subscription{{ tableData.length !== 1 ? "s" : "" }}
                </CardTitle>
                <CardDescription class="text-xs">
                  Showing results for
                  <span class="font-mono text-foreground">{{ submittedEmail }}</span>
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <div class="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow
                  v-for="headerGroup in table.getHeaderGroups()"
                  :key="headerGroup.id"
                  class="border-border/50 hover:bg-transparent"
                >
                  <TableHead
                    v-for="header in headerGroup.headers"
                    :key="header.id"
                    class="h-10 text-xs font-medium uppercase tracking-wider text-muted-foreground"
                  >
                    <FlexRender
                      v-if="!header.isPlaceholder"
                      :render="header.column.columnDef.header"
                      :props="header.getContext()"
                    />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow
                  v-for="row in table.getRowModel().rows"
                  :key="row.id"
                  class="border-border/30 transition-colors hover:bg-accent/30"
                >
                  <TableCell
                    v-for="cell in row.getVisibleCells()"
                    :key="cell.id"
                    class="py-3 align-middle"
                  >
                    <FlexRender :render="cell.column.columnDef.cell" :props="cell.getContext()" />
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </Card>
      </template>

      <Card v-else class="glass-surface">
        <CardContent class="flex flex-col items-center gap-3 py-16">
          <div
            class="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"
          >
            <Search class="size-6" aria-hidden="true" />
          </div>
          <div class="space-y-1 text-center">
            <p class="text-sm font-medium text-foreground">Search your subscriptions</p>
            <p class="text-sm text-muted-foreground">
              Enter your email above to view and manage your subscriptions.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  </main>
</template>
