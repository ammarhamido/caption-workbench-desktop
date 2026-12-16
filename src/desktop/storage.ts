import { invoke } from "@tauri-apps/api/core";
import { BaseDirectory, exists, mkdir, readFile, readTextFile, remove, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { useSyncExternalStore } from "react";
import {
  PALETTE,
  isValidSubtitleColor,
  normalizeHexColor,
  type PresetOptions,
  type SubtitleColor,
} from "@/server/subtitles/tools";
import { isSupportedLanguage, type SubtitleLanguageCode } from "./languages";

export type DesktopTool = "convert" | "shift" | "clean" | "merge" | "encoding" | "preset";
export type DesktopStatus = "done" | "partial" | "failed";

export interface MergePresetConfig {
  id: string;
  name: string;
  mode: "nearest" | "simple";
  thresholdMs: number;
  joinLines: boolean;
  matchOverlap: boolean;
  baseColor: SubtitleColor;
  mergeColor: SubtitleColor;
  mergeOnTop: boolean;
}

export interface ProviderSettings {
  opensubtitlesApiKey: string;
  opensubtitlesUsername: string;
  opensubtitlesPassword: string;
  subdlApiKey: string;
  subsourceApiKey: string;
  tmdbToken: string;
}

export interface DesktopSettings {
  autoSaveDir: string | null;
  autoSaveAllTools: boolean;
  fetchLanguages: SubtitleLanguageCode[];
  defaultBaseLanguage: SubtitleLanguageCode;
  defaultMergeLanguage: SubtitleLanguageCode;
  presets: MergePresetConfig[];
  activePresetId: string;
  providers: ProviderSettings;
}

export const DEFAULT_PRESET_ID = "default-utf8-nearest";

export function createDefaultPreset(): MergePresetConfig {
  return {
    id: DEFAULT_PRESET_ID,
    name: "UTF-8 + Nearest Merge",
    mode: "nearest",
    thresholdMs: 1000,
    joinLines: false,
    matchOverlap: false,
    baseColor: "none",
    mergeColor: "yellow",
    mergeOnTop: false,
  };
}

export interface DesktopJobFile {
  id: string;
  role: "input" | "output";
  name: string;
  size: number;
  error: string | null;
  encoding: string | null;
  relPath: string | null;
}

export interface DesktopJob {
  id: string;
  tool: DesktopTool;
  status: DesktopStatus;
  createdAt: string;
  options: Record<string, unknown>;
  files: DesktopJobFile[];
  autoSavedPath?: string | null;
}

export interface DesktopJobSummary {
  id: string;
  tool: DesktopTool;
  status: DesktopStatus;
  createdAt: string;
  inputNames: string[];
  outputCount: number;
  errorCount: number;
}

const SETTINGS_KEY = "cw-desktop-settings";
const SETTINGS_FILE = "settings.json";
const JOBS_FILE = "jobs.json";

const DEFAULT_PROVIDERS: ProviderSettings = {
  opensubtitlesApiKey: "",
  opensubtitlesUsername: "",
  opensubtitlesPassword: "",
  subdlApiKey: "",
  subsourceApiKey: "",
  tmdbToken: "",
};

const DEFAULT_FETCH_LANGUAGES: SubtitleLanguageCode[] = ["en", "ar", "ru", "uk"];

let settingsCache: DesktopSettings = loadSettingsSync();
let jobsCache: DesktopJob[] = [];
let initialized = false;
const settingsListeners = new Set<() => void>();

function notifySettingsListeners() {
  for (const listener of settingsListeners) {
    listener();
  }
}

export function subscribeSettings(listener: () => void): () => void {
  settingsListeners.add(listener);
  return () => {
    settingsListeners.delete(listener);
  };
}

export function useDesktopSettings(): DesktopSettings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}

function normalizePresetColor(raw: unknown, fallback: SubtitleColor): SubtitleColor {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!isValidSubtitleColor(trimmed)) return fallback;
  if (trimmed in PALETTE) return trimmed as SubtitleColor;
  return normalizeHexColor(trimmed) ?? fallback;
}

function normalizePreset(raw: unknown, index: number): MergePresetConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<MergePresetConfig>;
  const fallback = createDefaultPreset();
  const id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : `preset-${index + 1}`;
  const name = typeof item.name === "string" && item.name.trim() ? item.name.trim().slice(0, 80) : `Preset ${index + 1}`;
  const mode = item.mode === "simple" ? "simple" : "nearest";
  const thresholdMs =
    typeof item.thresholdMs === "number" && Number.isFinite(item.thresholdMs) && item.thresholdMs >= 0
      ? Math.round(item.thresholdMs)
      : fallback.thresholdMs;
  return {
    id,
    name,
    mode,
    thresholdMs,
    joinLines: typeof item.joinLines === "boolean" ? item.joinLines : fallback.joinLines,
    matchOverlap: typeof item.matchOverlap === "boolean" ? item.matchOverlap : fallback.matchOverlap,
    baseColor: normalizePresetColor(item.baseColor, fallback.baseColor),
    mergeColor: normalizePresetColor(item.mergeColor, fallback.mergeColor),
    mergeOnTop: typeof item.mergeOnTop === "boolean" ? item.mergeOnTop : fallback.mergeOnTop,
  };
}

function normalizeSettings(parsed: Partial<DesktopSettings>): DesktopSettings {
  const p = (parsed.providers ?? {}) as Partial<ProviderSettings>;
  const rawLangs = Array.isArray(parsed.fetchLanguages)
    ? parsed.fetchLanguages.filter((c): c is SubtitleLanguageCode => typeof c === "string" && isSupportedLanguage(c))
    : [];
  const fetchLanguages = rawLangs.length > 0 ? Array.from(new Set(rawLangs)) : [...DEFAULT_FETCH_LANGUAGES];
  const defaultBaseLanguage =
    typeof parsed.defaultBaseLanguage === "string" && isSupportedLanguage(parsed.defaultBaseLanguage)
      ? parsed.defaultBaseLanguage
      : "en";
  const defaultMergeLanguage =
    typeof parsed.defaultMergeLanguage === "string" && isSupportedLanguage(parsed.defaultMergeLanguage)
      ? parsed.defaultMergeLanguage
      : "ar";

  const rawPresets = Array.isArray(parsed.presets) ? parsed.presets : [];
  const dedupedPresets: MergePresetConfig[] = [];
  const seenIds = new Set<string>();
  for (const [idx, entry] of rawPresets.entries()) {
    const normalized = normalizePreset(entry, idx);
    if (!normalized || seenIds.has(normalized.id)) continue;
    seenIds.add(normalized.id);
    dedupedPresets.push(normalized);
  }
  const presets = dedupedPresets.length > 0 ? dedupedPresets : [createDefaultPreset()];
  const activePresetId =
    typeof parsed.activePresetId === "string" && presets.some((item) => item.id === parsed.activePresetId)
      ? parsed.activePresetId
      : presets[0]!.id;

  return {
    autoSaveDir: typeof parsed.autoSaveDir === "string" && parsed.autoSaveDir ? parsed.autoSaveDir : null,
    autoSaveAllTools: typeof parsed.autoSaveAllTools === "boolean" ? parsed.autoSaveAllTools : true,
    fetchLanguages,
    defaultBaseLanguage,
    defaultMergeLanguage,
    presets,
    activePresetId,
    providers: {
      opensubtitlesApiKey: typeof p.opensubtitlesApiKey === "string" ? p.opensubtitlesApiKey : "",
      opensubtitlesUsername: typeof p.opensubtitlesUsername === "string" ? p.opensubtitlesUsername : "",
      opensubtitlesPassword: typeof p.opensubtitlesPassword === "string" ? p.opensubtitlesPassword : "",
      subdlApiKey: typeof p.subdlApiKey === "string" ? p.subdlApiKey : "",
      subsourceApiKey: typeof p.subsourceApiKey === "string" ? p.subsourceApiKey : "",
      tmdbToken: typeof p.tmdbToken === "string" ? p.tmdbToken : "",
    },
  };
}

export function getActivePreset(settings: DesktopSettings = settingsCache, preferredId?: string | null): MergePresetConfig {
  const id = preferredId ?? settings.activePresetId;
  return settings.presets.find((item) => item.id === id) ?? settings.presets[0] ?? createDefaultPreset();
}

export function presetToMergeOptions(preset: MergePresetConfig): PresetOptions {
  return {
    mode: preset.mode,
    thresholdMs: preset.thresholdMs,
    joinLines: preset.joinLines,
    matchOverlap: preset.matchOverlap,
    baseColor: preset.baseColor,
    mergeColor: preset.mergeColor,
    mergeOnTop: preset.mergeOnTop,
  };
}

export function colorLabel(color: SubtitleColor): string {
  if (color === "none") return "Unchanged";
  if (color in PALETTE) return color[0]!.toUpperCase() + color.slice(1);
  return color.toUpperCase();
}

export function formatPresetSummary(preset: MergePresetConfig): string {
  const modePart = preset.mode === "simple" ? "Simple merge" : `Nearest (${preset.thresholdMs} ms)`;
  const parts = [modePart];
  if (preset.mode === "nearest") {
    parts.push(`Join lines: ${preset.joinLines ? "On" : "Off"}`);
    if (preset.matchOverlap) parts.push("Overlap: On");
  }
  parts.push(`Merged: ${colorLabel(preset.mergeColor)}`);
  if (preset.baseColor !== "none") {
    parts.push(`Base: ${colorLabel(preset.baseColor)}`);
  }
  parts.push(preset.mergeOnTop ? "Top" : "Bottom");
  return parts.join(" • ");
}

function loadSettingsSync(): DesktopSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return normalizeSettings({});
    return normalizeSettings(JSON.parse(raw) as Partial<DesktopSettings>);
  } catch {
    return normalizeSettings({});
  }
}

async function ensureAppDataDir() {
  if (!(await exists("", { baseDir: BaseDirectory.AppData }))) {
    await mkdir("", { baseDir: BaseDirectory.AppData, recursive: true });
  }
}

export async function initDesktopStore(): Promise<void> {
  if (initialized) return;
  try {
    await ensureAppDataDir();
    if (await exists(SETTINGS_FILE, { baseDir: BaseDirectory.AppData })) {
      const raw = await readTextFile(SETTINGS_FILE, { baseDir: BaseDirectory.AppData });
      settingsCache = normalizeSettings(JSON.parse(raw) as Partial<DesktopSettings>);
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settingsCache));
      notifySettingsListeners();
    }
    if (await exists(JOBS_FILE, { baseDir: BaseDirectory.AppData })) {
      const rawJobs = await readTextFile(JOBS_FILE, { baseDir: BaseDirectory.AppData });
      const parsedJobs = JSON.parse(rawJobs);
      if (Array.isArray(parsedJobs)) {
        jobsCache = parsedJobs as DesktopJob[];
      }
    }
  } catch {
    // Keep defaults if running outside Tauri during UI tests.
  }
  initialized = true;
}

export function getSettings(): DesktopSettings {
  return settingsCache;
}

export async function saveSettings(next: DesktopSettings): Promise<DesktopSettings> {
  settingsCache = normalizeSettings(next);
  notifySettingsListeners();
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settingsCache));
  } catch {
    // Ignore storage quota issues.
  }
  try {
    await ensureAppDataDir();
    await writeTextFile(SETTINGS_FILE, JSON.stringify(settingsCache, null, 2), {
      baseDir: BaseDirectory.AppData,
    });
  } catch {
    // Ignore when outside Tauri.
  }
  return settingsCache;
}

async function persistJobs() {
  await ensureAppDataDir();
  await writeTextFile(JOBS_FILE, JSON.stringify(jobsCache, null, 2), {
    baseDir: BaseDirectory.AppData,
  });
}

export function listDesktopJobs(): DesktopJobSummary[] {
  return jobsCache.map((job) => ({
    id: job.id,
    tool: job.tool,
    status: job.status,
    createdAt: job.createdAt,
    inputNames: job.files.filter((f) => f.role === "input").map((f) => f.name),
    outputCount: job.files.filter((f) => f.role === "output").length,
    errorCount: job.files.filter((f) => Boolean(f.error)).length,
  }));
}

export function getDesktopJob(jobId: string): DesktopJob | null {
  return jobsCache.find((j) => j.id === jobId) ?? null;
}

export async function readJobFileBytes(relPath: string): Promise<Uint8Array> {
  return await readFile(relPath, { baseDir: BaseDirectory.AppData });
}

export async function previewDesktopJob(job: DesktopJob): Promise<{ name: string; text: string } | null> {
  const firstText = job.files.find(
    (f) => f.role === "output" && f.relPath && !f.name.toLowerCase().endsWith(".zip"),
  );
  if (!firstText?.relPath) return null;
  try {
    const bytes = await readJobFileBytes(firstText.relPath);
    const text = new TextDecoder().decode(bytes.subarray(0, 8192));
    return { name: firstText.name, text: text.split("\n").slice(0, 24).join("\n") };
  } catch {
    return null;
  }
}

export interface StagedFile {
  role: "input" | "output";
  name: string;
  bytes: Uint8Array | null;
  size: number;
  error?: string | null;
  encoding?: string | null;
}

export async function saveDesktopJob(input: {
  tool: DesktopTool;
  options: Record<string, unknown>;
  status: DesktopStatus;
  files: StagedFile[];
  autoSavedPath?: string | null;
}): Promise<string> {
  await initDesktopStore();
  const jobId = crypto.randomUUID();
  const jobDir = `jobs/${jobId}`;
  await mkdir(jobDir, { baseDir: BaseDirectory.AppData, recursive: true });

  const files: DesktopJobFile[] = [];
  for (const item of input.files) {
    const id = crypto.randomUUID();
    const safeName = item.name.replace(/[\\/]/g, "_").slice(0, 120) || "file";
    let relPath: string | null = null;
    if (item.bytes) {
      relPath = `${jobDir}/${id}_${safeName}`;
      await writeFile(relPath, item.bytes, { baseDir: BaseDirectory.AppData });
    }
    files.push({
      id,
      role: item.role,
      name: item.name,
      size: item.size,
      error: item.error ?? null,
      encoding: item.encoding ?? null,
      relPath,
    });
  }

  const job: DesktopJob = {
    id: jobId,
    tool: input.tool,
    status: input.status,
    createdAt: new Date().toISOString(),
    options: input.options,
    files,
    autoSavedPath: input.autoSavedPath ?? null,
  };
  jobsCache = [job, ...jobsCache].slice(0, 200);
  await persistJobs();
  return jobId;
}

export async function deleteDesktopJob(jobId: string): Promise<void> {
  await initDesktopStore();
  jobsCache = jobsCache.filter((j) => j.id !== jobId);
  await persistJobs();
  try {
    const jobDir = `jobs/${jobId}`;
    if (await exists(jobDir, { baseDir: BaseDirectory.AppData })) {
      await remove(jobDir, { baseDir: BaseDirectory.AppData, recursive: true });
    }
  } catch {
    // Ignore cleanup errors.
  }
}

export async function saveFilesToFolder(
  baseDir: string,
  folderName: string | null,
  files: { name: string; bytes: Uint8Array }[],
): Promise<string> {
  return await invoke<string>("save_files_to_dir", {
    baseDir,
    folderName,
    files: files.map((f) => ({ name: f.name, bytes: Array.from(f.bytes) })),
  });
}

export function isWindowsClient(): boolean {
  if (typeof navigator === "undefined") return false;
  return /win/i.test(navigator.platform || navigator.userAgent);
}

export function fileManagerLabel(): string {
  return isWindowsClient() ? "Explorer" : "Finder";
}

export async function openFolderInFileManager(path: string): Promise<void> {
  await invoke("open_folder_in_file_manager", { path });
}
