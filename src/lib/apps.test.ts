import { describe, expect, it } from "vitest";
import { COLOR_KEYS, OTHER_COLOR, appColor, appColorKey, appIconUrl, appName } from "./apps";

describe("app metadata", () => {
  it("uses readable names for known and fallback bundle ids", () => {
    expect(appName("org.mozilla.firefox")).toBe("Firefox");
    expect(appName("com.superlogical.rex")).toBe("Rex");
    expect(appName("anomaly.opencode-rune")).toBe("OpenCode Rune");
    expect(appName("com.acme.fooBar")).toBe("Foo Bar");
    expect(appName("local.tool")).toBe("Tool");
  });

  it("keeps app colors stable and never uses gold", () => {
    expect(appColorKey("org.mozilla.firefox")).toBe("sky");
    expect(appColorKey("com.superlogical.rex")).toBe("coral");
    expect(appColorKey("org.mozilla.firefox")).toBe(appColorKey("org.mozilla.firefox"));
    expect(appColorKey("com.example.unknown")).toBe(appColorKey("com.example.unknown"));
    expect(COLOR_KEYS).not.toContain("gold");
    expect(OTHER_COLOR).toBe("var(--ns-text-tertiary)");
    expect(appColor("org.mozilla.firefox")).toBe("var(--ns-project-sky)");
  });

  it("finds bundled icons for installed apps", () => {
    expect(appIconUrl("org.mozilla.firefox")).toBeTruthy();
    expect(appIconUrl("com.superlogical.rex")).toBeTruthy();
    expect(appIconUrl("com.example.unknown")).toBeNull();
  });
});
