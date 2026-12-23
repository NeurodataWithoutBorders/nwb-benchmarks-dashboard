// Loaded via Vite's `?raw` import so this story always mirrors the real markup in index.html
// instead of a hand-maintained copy that can drift out of sync.
import indexHtml from "../index.html?raw";
import { FROZEN_PROGRESS, INJECTED_LOAD_ERROR } from "../src/lib/testInjection";
import { createLoader } from "../src/ui/loader";

// Injected by configs/storybook/main.ts, the same way vite.config.ts injects it for the real app.
declare const __APP_VERSION__: string;

type AppState = "loading" | "failed";

// Storybook runs none of the app's script, so the story has the app's own loader fill in its copy of the
// loading card. The loaded dashboard is snapshotted whole by the Playwright suite (tests/chromatic/), and
// each figure has its own stories.
function applyState(wrapper: HTMLElement, state: AppState): void {
  const find = <T extends HTMLElement>(id: string) => wrapper.querySelector(`#${id}`) as T;
  const loader = createLoader({
    loadStatus: find("load-status"),
    loadProgress: find("load-progress"),
    loadProgressFill: find("load-progress-fill"),
    loadError: find("load-error"),
    retryLoadBtn: find("retry-load-btn"),
  });
  if (state === "loading") loader.downloading(FROZEN_PROGRESS);
  else loader.failed(INJECTED_LOAD_ERROR);
}

function buildApp(state: AppState): HTMLElement {
  const doc = new DOMParser().parseFromString(indexHtml, "text/html");
  // The app's own <script type="module"> wires up real behavior; Storybook only needs the static
  // markup for a visual snapshot of each state.
  doc.body.querySelectorAll("script").forEach((s) => s.remove());
  const wrapper = document.createElement("div");
  wrapper.innerHTML = doc.body.innerHTML;
  // Mirrors the one line of main.ts that runs before anything is loaded; without it the footer's
  // version link would render as an empty (invisible) anchor in the snapshots.
  const version = wrapper.querySelector("#version-indicator");
  if (version) version.textContent = `v${__APP_VERSION__}`;
  // index.html ships the loading card hidden and main.ts reveals it once loading starts.
  wrapper.querySelector("#load-card")?.removeAttribute("hidden");
  applyState(wrapper, state);
  return wrapper;
}

export default {
  title: "App",
};

export const Loading = {
  name: "Loading the results",
  render: () => buildApp("loading"),
};

export const LoadFailed = {
  name: "Loading failed",
  render: () => buildApp("failed"),
};
