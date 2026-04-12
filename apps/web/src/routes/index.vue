<script setup lang="ts">
import { validationMessageEmail, validationMessageGithubRepo } from "@releases/domain";
import { useForm } from "@tanstack/vue-form";
import { ArrowRight, GitBranch, Loader2, Mail, Zap } from "lucide-vue-next";
import { computed, ref } from "vue";
import { toast } from "@/composables/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateSubscription } from "../generated/subscriptions/subscriptions";

type FormValues = {
  email: string;
  repository: string;
};

const showSuccess = ref(false);

const createSubscriptionMutation = useCreateSubscription();

const form = useForm({
  defaultValues: {
    email: "",
    repository: "",
  } satisfies FormValues,
  onSubmit: async ({ value }) => {
    showSuccess.value = false;
    try {
      await createSubscriptionMutation.mutateAsync({
        data: {
          email: value.email.trim(),
          repository: value.repository.trim(),
        },
      });
      showSuccess.value = true;
      toast.success(
        "Subscribed successfully",
        "You'll receive an email when a new release is published.",
      );
      setTimeout(() => {
        showSuccess.value = false;
      }, 5000);
      form.reset();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error("Could not subscribe", message);
    }
  },
});

const isSubmitting = form.useStore((s) => s.isSubmitting);
const isLoading = computed(() => isSubmitting.value || createSubscriptionMutation.isPending.value);
const canSubmit = computed(() => !isLoading.value);
</script>

<template>
  <main class="relative flex min-h-[calc(100vh-3.5rem)] flex-col">
    <section class="flex flex-1 flex-col items-center justify-center px-4 py-16 sm:py-24">
      <div class="mx-auto w-full max-w-2xl space-y-10">
        <div class="space-y-4 text-center">
          <div
            class="mx-auto mb-6 flex w-fit items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-xs font-medium text-primary"
          >
            <Zap class="size-3.5" aria-hidden="true" />
            Never miss a release
          </div>

          <h1
            class="bg-gradient-to-b from-foreground via-foreground to-muted-foreground bg-clip-text text-4xl font-bold tracking-tight text-transparent sm:text-5xl"
          >
            Stay updated on
            <br />
            GitHub releases
          </h1>

          <p class="mx-auto max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
            Subscribe to any repository. Get notified by email the moment a new version drops.
          </p>
        </div>

        <Card
          class="glass-surface mx-auto w-full max-w-md overflow-hidden transition-shadow duration-500"
          :class="showSuccess && 'ring-1 ring-success/30 glow-primary'"
        >
          <CardContent class="p-6">
            <form class="space-y-4" @submit.prevent="() => form.handleSubmit()">
              <form.Field
                name="email"
                :validators="{
                  onChange: ({ value }) => validationMessageEmail(String(value ?? '')),
                }"
              >
                <template #default="{ field, state }">
                  <div class="space-y-1.5">
                    <Label :for="field.name" class="text-xs font-medium text-muted-foreground">
                      Email address
                    </Label>
                    <div class="relative">
                      <Mail
                        class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/50"
                        aria-hidden="true"
                      />
                      <Input
                        :id="field.name"
                        type="email"
                        autocomplete="email"
                        placeholder="you@example.com"
                        class="pl-10"
                        :model-value="String(field.state.value ?? '')"
                        :aria-invalid="state.meta.errors.length > 0"
                        :aria-describedby="
                          state.meta.errors.length ? `${field.name}-error` : undefined
                        "
                        @update:model-value="(v) => field.handleChange(String(v))"
                        @blur="field.handleBlur"
                      />
                    </div>
                    <p
                      v-if="state.meta.errors.length"
                      :id="`${field.name}-error`"
                      class="text-xs text-destructive"
                      role="alert"
                    >
                      {{ state.meta.errors[0] }}
                    </p>
                  </div>
                </template>
              </form.Field>

              <form.Field
                name="repository"
                :validators="{
                  onChange: ({ value }) => validationMessageGithubRepo(String(value ?? '')),
                }"
              >
                <template #default="{ field, state }">
                  <div class="space-y-1.5">
                    <Label :for="field.name" class="text-xs font-medium text-muted-foreground">
                      Repository
                    </Label>
                    <div class="relative">
                      <GitBranch
                        class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/50"
                        aria-hidden="true"
                      />
                      <Input
                        :id="field.name"
                        type="text"
                        autocomplete="off"
                        placeholder="owner/repo"
                        class="pl-10"
                        :model-value="String(field.state.value ?? '')"
                        :aria-invalid="state.meta.errors.length > 0"
                        :aria-describedby="
                          state.meta.errors.length ? `${field.name}-error` : undefined
                        "
                        @update:model-value="(v) => field.handleChange(String(v))"
                        @blur="field.handleBlur"
                      />
                    </div>
                    <p
                      v-if="state.meta.errors.length"
                      :id="`${field.name}-error`"
                      class="text-xs text-destructive"
                      role="alert"
                    >
                      {{ state.meta.errors[0] }}
                    </p>
                  </div>
                </template>
              </form.Field>

              <Button
                type="submit"
                class="w-full gap-2 font-medium"
                size="lg"
                :disabled="!canSubmit"
              >
                <Loader2 v-if="isLoading" class="size-4 animate-spin" aria-hidden="true" />
                <template v-if="isLoading"> Subscribing... </template>
                <template v-else>
                  Subscribe
                  <ArrowRight class="size-4" aria-hidden="true" />
                </template>
              </Button>
            </form>
          </CardContent>
        </Card>

        <div class="flex flex-wrap items-center justify-center gap-3">
          <div
            v-for="feature in ['Instant notifications', 'Any public repo', 'Free forever']"
            :key="feature"
            class="flex items-center gap-1.5 rounded-full border border-border/50 bg-muted/30 px-3 py-1 text-xs text-muted-foreground"
          >
            <span class="size-1 rounded-full bg-primary/60" aria-hidden="true" />
            {{ feature }}
          </div>
        </div>
      </div>
    </section>
  </main>
</template>
