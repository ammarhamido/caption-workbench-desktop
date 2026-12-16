import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRESET_ID,
  colorLabel,
  createDefaultPreset,
  formatPresetSummary,
  getActivePreset,
  presetToMergeOptions,
  type DesktopSettings,
} from "./storage";

describe("desktop presets", () => {
  it("provides a valid default preset and formats summaries including custom hex", () => {
    const def = createDefaultPreset();
    expect(def.id).toBe(DEFAULT_PRESET_ID);
    expect(def.mode).toBe("nearest");
    expect(def.thresholdMs).toBe(1000);
    expect(def.joinLines).toBe(false);
    expect(def.mergeColor).toBe("yellow");

    const custom = {
      ...def,
      id: "custom-1",
      name: "AR + RU Crisp",
      joinLines: true,
      matchOverlap: true,
      mergeColor: "#ffd166" as const,
      mergeOnTop: true,
    };

    const settings: DesktopSettings = {
      autoSaveDir: null,
      autoSaveAllTools: true,
      fetchLanguages: ["en", "ar"],
      defaultBaseLanguage: "en",
      defaultMergeLanguage: "ar",
      presets: [def, custom],
      activePresetId: "custom-1",
      providers: {
        opensubtitlesApiKey: "",
        opensubtitlesUsername: "",
        opensubtitlesPassword: "",
        subdlApiKey: "",
        subsourceApiKey: "",
        tmdbToken: "",
      },
    };

    const active = getActivePreset(settings);
    expect(active.id).toBe("custom-1");
    expect(presetToMergeOptions(active)).toEqual({
      mode: "nearest",
      thresholdMs: 1000,
      joinLines: true,
      matchOverlap: true,
      baseColor: "none",
      mergeColor: "#ffd166",
      mergeOnTop: true,
    });
    expect(colorLabel("#ffd166")).toBe("#FFD166");
    expect(formatPresetSummary(active)).toBe("Nearest (1000 ms) • Join lines: On • Overlap: On • Merged: #FFD166 • Top");
  });
});
