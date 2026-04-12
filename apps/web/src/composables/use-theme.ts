import { useColorMode } from "@vueuse/core";
export type Theme = "light" | "dark" | "auto";
const mode = useColorMode({
  storageKey: "release-notifier-theme",
  attribute: "class",
  initialValue: "dark",
  emitAuto: true,
});
export function useTheme() {
  function toggle() {
    mode.value = mode.value === "dark" ? "light" : "dark";
  }
  return { mode, toggle } as const;
}
