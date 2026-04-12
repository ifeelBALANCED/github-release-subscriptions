export type Variant = "success" | "error" | "info";

type Emit = { variant: Variant; title: string; description?: string };

const EVENT = "app:toast";

function publish(detail: Emit): void {
  window.dispatchEvent(new CustomEvent<Emit>(EVENT, { detail }));
}

export const toast = {
  success(title: string, description?: string) {
    publish({ variant: "success", title, ...(description ? { description } : {}) });
  },
  error(title: string, description?: string) {
    publish({ variant: "error", title, ...(description ? { description } : {}) });
  },
  info(title: string, description?: string) {
    publish({ variant: "info", title, ...(description ? { description } : {}) });
  },
};

const variantClass: Record<Variant, string> = {
  success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
  error: "border-red-500/30 bg-red-500/10 text-red-200",
  info: "border-sky-500/30 bg-sky-500/10 text-sky-200",
};

function ensureContainer(): HTMLElement {
  let el = document.getElementById("toast-container");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast-container";
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", "Notifications");
    el.setAttribute("aria-live", "polite");
    el.className =
      "pointer-events-none fixed right-4 top-4 z-[9999] flex w-full max-w-sm flex-col gap-2";
    document.body.appendChild(el);
  }
  return el;
}

function render(detail: Emit): void {
  const container = ensureContainer();
  const card = document.createElement("div");
  card.className = `pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 shadow-lg backdrop-blur-md animate-in fade-in slide-in-from-top-2 ${variantClass[detail.variant]}`;

  const body = document.createElement("div");
  body.className = "flex-1 text-sm";

  const title = document.createElement("div");
  title.className = "font-medium";
  title.textContent = detail.title;
  body.appendChild(title);

  if (detail.description) {
    const desc = document.createElement("div");
    desc.className = "mt-0.5 text-xs opacity-80";
    desc.textContent = detail.description;
    body.appendChild(desc);
  }

  const close = document.createElement("button");
  close.className = "ml-1 opacity-60 transition hover:opacity-100";
  close.setAttribute("aria-label", "Dismiss");
  close.textContent = "×";
  close.addEventListener("click", () => card.remove());

  card.appendChild(body);
  card.appendChild(close);
  container.appendChild(card);

  setTimeout(() => card.remove(), 4000);
}

if (
  typeof window !== "undefined" &&
  !(window as unknown as { __toastMounted?: boolean }).__toastMounted
) {
  (window as unknown as { __toastMounted?: boolean }).__toastMounted = true;
  window.addEventListener(EVENT, (ev: Event) => {
    render((ev as CustomEvent<Emit>).detail);
  });
}
