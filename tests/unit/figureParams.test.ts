import { describe, expect, it } from "vitest";
import { viewParam, withoutSettings } from "../../src/lib/figureParams";

describe("the figure cards' params", () => {
  it("takes every figure setting out of an address, keeping the cards' views and the other params", () => {
    expect(
      withoutSettings(
        "?test&rankings-scale=data&traffic-view=table&traffic-metric=a&traffic-preload=true&versions-benchmark=b" +
          "&versions-axis=pynwb&versions-environments=searched&q=x&incremental-scale=linear&incremental-environments=searched",
      ),
    ).toBe("?test&traffic-view=table&q=x");
    expect(withoutSettings("?versions-axis=pynwb")).toBe("");
  });

  it("names a card's view for the card", () => {
    expect(viewParam("versions")).toBe("versions-view");
  });
});
