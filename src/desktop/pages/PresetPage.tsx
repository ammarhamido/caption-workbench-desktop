import { Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChoiceSelect, Field, OptionCheckbox } from "@/client/components/Fields";
import { FileDrop } from "@/client/components/FileDrop";
import { PageHeader } from "@/client/components/PageHeader";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { ColorField } from "../components/ColorField";
import { DesktopBackLink, DesktopPage as Page, type DesktopRoute } from "../components/DesktopShell";
import { DesktopToolForm, OptionsCard } from "../components/DesktopToolForm";
import {
  DEFAULT_PRESET_ID,
  createDefaultPreset,
  getActivePreset,
  saveSettings,
  useDesktopSettings,
  type MergePresetConfig,
} from "../storage";

const PRESET_MODES = [
  { value: "nearest", label: "Nearest cue" },
  { value: "simple", label: "Simple merge (keep separate cues)" },
] as const;

function baseStem(name: string): string {
  const dot = name.lastIndexOf(".");
  return (dot > 0 ? name.slice(0, dot) : name).replace(/[\\/]/g, "_").trim() || "subtitles";
}

function presetsEqual(a: MergePresetConfig, b: MergePresetConfig): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.mode === b.mode &&
    a.thresholdMs === b.thresholdMs &&
    a.joinLines === b.joinLines &&
    a.baseColor === b.baseColor &&
    a.mergeColor === b.mergeColor &&
    a.mergeOnTop === b.mergeOnTop
  );
}

export function PresetPage({ onNavigate }: { onNavigate: (to: DesktopRoute) => void }) {
  const settings = useDesktopSettings();
  const savedActive = getActivePreset(settings);

  const [base, setBase] = useState<File[]>([]);
  const [other, setOther] = useState<File[]>([]);
  const [extras, setExtras] = useState<File[]>([]);
  const [draft, setDraft] = useState<MergePresetConfig>(() => ({ ...savedActive }));
  const [thresholdInput, setThresholdInput] = useState(() => String(savedActive.thresholdMs));

  useEffect(() => {
    setDraft({ ...savedActive });
    setThresholdInput(String(savedActive.thresholdMs));
  }, [savedActive]);

  const dirty = !presetsEqual(draft, savedActive);
  const folderName = base[0] ? `srt-${baseStem(base[0].name)}` : "srt-<base-file-name>";
  const presetItems = settings.presets.map((p) => ({ value: p.id, label: p.name }));
  const isDefaultPreset = draft.id === DEFAULT_PRESET_ID;
  const canDelete = !isDefaultPreset && settings.presets.length > 1;

  function validatePresetFields(): string | null {
    if (!draft.name.trim()) return "Enter a preset name.";
    if (draft.mode === "nearest" && !/^\d+$/.test(thresholdInput.trim())) {
      return "Enter the threshold in whole milliseconds.";
    }
    return null;
  }

  async function selectPreset(nextId: string) {
    const chosen = settings.presets.find((p) => p.id === nextId);
    if (!chosen) return;
    await saveSettings({ ...settings, activePresetId: chosen.id });
    setDraft({ ...chosen });
    setThresholdInput(String(chosen.thresholdMs));
  }

  async function saveDraftPreset() {
    const err = validatePresetFields();
    if (err) {
      toast.error(err);
      return;
    }
    const cleanDraft: MergePresetConfig = {
      ...draft,
      name: draft.name.trim(),
      thresholdMs: Number(thresholdInput.trim()) || 1000,
    };
    const nextPresets = settings.presets.map((p) => (p.id === cleanDraft.id ? cleanDraft : p));
    await saveSettings({ ...settings, presets: nextPresets, activePresetId: cleanDraft.id });
    toast.success(`Saved preset "${cleanDraft.name}". Fetch & Preset will use these settings.`);
  }

  async function createNewPreset() {
    const cleanThreshold = /^\d+$/.test(thresholdInput.trim()) ? Number(thresholdInput.trim()) : 1000;
    const newId = `preset-${crypto.randomUUID().slice(0, 8)}`;
    const nextNumber = settings.presets.length + 1;
    const created: MergePresetConfig = {
      ...draft,
      id: newId,
      name: `Custom Preset ${nextNumber}`,
      thresholdMs: cleanThreshold,
    };
    await saveSettings({
      ...settings,
      presets: [...settings.presets, created],
      activePresetId: created.id,
    });
    setDraft(created);
    setThresholdInput(String(created.thresholdMs));
    toast.success(`Created "${created.name}". Edit its settings and click Save Preset.`);
  }

  async function deleteCurrentPreset() {
    if (!canDelete) return;
    const remaining = settings.presets.filter((p) => p.id !== draft.id);
    const nextActive = remaining[0] ?? createDefaultPreset();
    await saveSettings({
      ...settings,
      presets: remaining,
      activePresetId: nextActive.id,
    });
    toast.success(`Deleted preset "${draft.name}".`);
  }

  async function resetDefaultPreset() {
    const fresh = createDefaultPreset();
    const nextPresets = settings.presets.map((p) => (p.id === DEFAULT_PRESET_ID ? fresh : p));
    await saveSettings({ ...settings, presets: nextPresets, activePresetId: DEFAULT_PRESET_ID });
    setDraft(fresh);
    setThresholdInput(String(fresh.thresholdMs));
    toast.success("Reset default preset.");
  }

  function check(): string | null {
    if (base.length === 0 || other.length === 0) return "Add a base file and a file to merge.";
    return validatePresetFields();
  }

  const resolvedThreshold = /^\d+$/.test(thresholdInput.trim()) ? Number(thresholdInput.trim()) : draft.thresholdMs;

  return (
    <Page>
      <PageHeader
        backLink={<DesktopBackLink to="/" label="Tools" onNavigate={onNavigate} />}
        title="Merge Presets"
        description="Configure your reusable UTF-8 conversion, line joining, colours, and merge behaviour for Preset runs and Fetch."
      />

      <OptionsCard title="Manage presets">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <ChoiceSelect
              label="Active preset"
              value={savedActive.id}
              onChange={(id) => void selectPreset(id)}
              items={presetItems}
              testId="preset-selector"
            />
            {dirty ? <Badge variant="secondary">Unsaved changes</Badge> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={!dirty} onClick={() => void saveDraftPreset()}>
              <Save className="size-3.5" aria-hidden />
              Save Preset
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => void createNewPreset()}>
              <Plus className="size-3.5" aria-hidden />
              New Preset
            </Button>
            {isDefaultPreset ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => void resetDefaultPreset()}>
                <RotateCcw className="size-3.5" aria-hidden />
                Reset default
              </Button>
            ) : (
              <Button type="button" size="sm" variant="destructive" disabled={!canDelete} onClick={() => void deleteCurrentPreset()}>
                <Trash2 className="size-3.5" aria-hidden />
                Delete
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <Field label="Preset name" htmlFor="preset-name">
            <Input
              id="preset-name"
              value={draft.name}
              onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
              className="bg-card"
            />
          </Field>
          <ChoiceSelect
            label="Merge mode"
            value={draft.mode}
            onChange={(mode) => setDraft((prev) => ({ ...prev, mode }))}
            items={PRESET_MODES}
            testId="preset-mode"
          />
        </div>

        {draft.mode === "nearest" ? (
          <div className="space-y-3">
            <Field
              label="Nearest cue threshold"
              htmlFor="preset-threshold"
              hint="If a secondary line starts within this gap of a base line, it merges onto the base timing."
            >
              <div className="flex items-center gap-2">
                <Input
                  id="preset-threshold"
                  inputMode="numeric"
                  value={thresholdInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setThresholdInput(val);
                    if (/^\d+$/.test(val.trim())) {
                      setDraft((prev) => ({ ...prev, thresholdMs: Number(val.trim()) }));
                    }
                  }}
                  className="w-28 bg-card"
                />
                <span className="text-sm text-muted-foreground">ms</span>
              </div>
            </Field>
            <OptionCheckbox
              name="joinLines"
              checked={draft.joinLines}
              onChange={(joinLines) => setDraft((prev) => ({ ...prev, joinLines }))}
            >
              Join each subtitle's lines first
            </OptionCheckbox>
          </div>
        ) : null}

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <ColorField
            label="Base text colour"
            value={draft.baseColor}
            onChange={(baseColor) => setDraft((prev) => ({ ...prev, baseColor }))}
            testId="preset-base-color"
            defaultCustomHex="#ffffff"
          />
          <ColorField
            label="Merged text colour"
            value={draft.mergeColor}
            onChange={(mergeColor) => setDraft((prev) => ({ ...prev, mergeColor }))}
            testId="preset-merge-color"
            defaultCustomHex="#ffff00"
          />
        </div>

        <OptionCheckbox
          name="mergeOnTop"
          checked={draft.mergeOnTop}
          onChange={(mergeOnTop) => setDraft((prev) => ({ ...prev, mergeOnTop }))}
        >
          Show merged text at the top of the screen
        </OptionCheckbox>

        <dl className="grid gap-x-6 gap-y-2 border-t border-border pt-4 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">Encoding & format</dt>
          <dd>Convert all inputs to UTF-8 SRT (Windows-1256 Arabic, Windows-1251 Cyrillic, Windows-1252, UTF-16, UTF-8)</dd>
          <dt className="text-muted-foreground">Output folder</dt>
          <dd className="font-mono text-xs">{folderName}/</dd>
          <dt className="text-muted-foreground">Auto-save destination</dt>
          <dd className="flex flex-wrap items-center gap-2">
            {settings.autoSaveDir ? (
              <span className="font-mono text-xs">{settings.autoSaveDir}/{folderName}/</span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate("/settings")}
                className="text-xs underline underline-offset-4 hover:text-foreground"
              >
                Not set — configure in Settings
              </button>
            )}
          </dd>
        </dl>
      </OptionsCard>

      <DesktopToolForm
        tool="preset"
        files={{ base, merge: other, extras }}
        options={{
          presetName: draft.name.trim() || savedActive.name,
          mode: draft.mode,
          thresholdMs: resolvedThreshold,
          joinLines: draft.joinLines,
          baseColor: draft.baseColor,
          mergeColor: draft.mergeColor,
          mergeOnTop: draft.mergeOnTop,
        }}
        check={check}
        onNavigate={onNavigate}
        runLabel={settings.autoSaveDir ? "Run & Save Folder" : "Run"}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FileDrop label="Base file" files={base} onChange={setBase} multiple={false} testId="base-file-input" />
          <FileDrop label="File to merge" files={other} onChange={setOther} multiple={false} testId="merge-file-input" />
        </div>
        <FileDrop
          label="Extra subtitle files to convert to UTF-8 SRT & save in folder (optional — e.g. Russian, Ukrainian)"
          files={extras}
          onChange={setExtras}
          multiple={true}
          testId="extra-files-input"
        />
      </DesktopToolForm>
    </Page>
  );
}
