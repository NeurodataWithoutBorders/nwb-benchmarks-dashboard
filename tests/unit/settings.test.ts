// @vitest-environment jsdom
// A figure card's settings and their popup, against hand-built elements.
import { beforeEach, describe, expect, it } from "vitest";
import { createSetting, initSettings } from "../../src/ui/settings";

let button: HTMLButtonElement;
let panel: HTMLDivElement;
let outside: HTMLParagraphElement;

beforeEach(() => {
  button = document.createElement("button");
  panel = document.createElement("div");
  panel.hidden = true;
  panel.append(document.createElement("select"));
  outside = document.createElement("p");
  document.body.replaceChildren(button, panel, outside);
  initSettings(button, panel);
});

describe("a setting", () => {
  it("offers its options, reads the one chosen as its own value, and keeps it in the address", () => {
    const select = document.createElement("select");
    const preloaded = createSetting(
      select,
      "traffic-preload",
      [
        [false, "Not preloaded"],
        [true, "Preloaded"],
      ],
      false,
    );
    expect([...select.options].map((option) => [option.value, option.text])).toEqual([
      ["false", "Not preloaded"],
      ["true", "Preloaded"],
    ]);
    expect(preloaded.read()).toBe(false);
    select.value = "true";
    expect(preloaded.read()).toBe(true);
    expect(preloaded.write("?q=a")).toBe("?q=a&traffic-preload=true");
    select.value = "false";
    expect(preloaded.write("?traffic-preload=true&q=a")).toBe("?q=a");
  });

  it.each([
    ["?q=a&traffic-preload=true", true],
    ["?q=a", false],
    ["?traffic-preload=nonsense", false],
    ["?traffic-preload", false],
  ])("goes to the option the address %s holds, or to the one it starts on", (search, value) => {
    const select = document.createElement("select");
    const preloaded = createSetting(
      select,
      "traffic-preload",
      [
        [false, "Not preloaded"],
        [true, "Preloaded"],
      ],
      false,
    );
    select.value = String(!value);
    preloaded.follow(search);
    expect(select.value).toBe(String(value));
    expect(preloaded.read()).toBe(value);
  });

  it("takes values the markup names by an ID of theirs, and reads as it starts where none is chosen", () => {
    const axes = [{ id: "a" }, { id: "b" }];
    const select = document.createElement("select");
    const axis = createSetting(
      select,
      "versions-axis",
      axes.map((each) => [each, each.id.toUpperCase()]),
      axes[1],
      (each) => each.id,
    );
    expect(axis.read()).toBe(axes[1]);
    select.value = "a";
    expect(axis.read()).toBe(axes[0]);
    select.selectedIndex = -1;
    expect(axis.read()).toBe(axes[1]);
  });
});

describe("the settings popup", () => {
  it("opens and closes from its gear", () => {
    button.click();
    expect(panel.hidden).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    button.click();
    expect(panel.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("stays open for clicks inside it, and closes for one elsewhere", () => {
    button.click();
    (panel.firstElementChild as HTMLElement).click();
    expect(panel.hidden).toBe(false);
    outside.click();
    expect(panel.hidden).toBe(true);
    outside.click();
    expect(panel.hidden).toBe(true);
  });

  it("closes on Escape, handing focus back to the gear", () => {
    button.click();
    panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    expect(panel.hidden).toBe(false);
    panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
    // Escape with the popup closed leaves focus where it is.
    outside.tabIndex = 0;
    outside.focus();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.activeElement).toBe(outside);
  });
});
