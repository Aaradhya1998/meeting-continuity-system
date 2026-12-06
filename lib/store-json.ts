import { promises as fs } from "node:fs";
import path from "node:path";
import { isValidId } from "./ids";
import {
  applyReconciliation,
  type ConfirmReconcileInput,
} from "./reconcile";
import {
  SeriesSchema,
  StoreSchema,
  TeamSchema,
  type Series,
  type Store,
  type Team,
} from "./schema";

export type StoreErrorCode =
  | "INVALID_ID"
  | "VALIDATION_ERROR"
  | "READ_ERROR"
  | "WRITE_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "CONFIG_MISSING";

export const CONFLICT_ERROR_MESSAGE =
  "This was changed by someone else. Reload to see the latest version.";

export function timestampsDiffer(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  if (!Number.isNaN(msA) && !Number.isNaN(msB)) {
    return msA !== msB;
  }
  return a !== b;
}

export type StoreError = {
  code: StoreErrorCode;
  message: string;
};

export type StoreResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: StoreError };

const DEFAULT_DATA_DIR = path.join(process.cwd(), "data");
const STORE_FILENAME = "store.json";

function emptyStore(): Store {
  return {
    schemaVersion: 1,
    series: [],
  };
}

function getStorePath(baseDir: string): string {
  return path.join(baseDir, STORE_FILENAME);
}

function isEnoentError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "ENOENT"
  );
}

export async function readStore(
  baseDir: string = DEFAULT_DATA_DIR
): Promise<StoreResult<Store>> {
  const storePath = getStorePath(baseDir);

  let raw: string;
  try {
    raw = await fs.readFile(storePath, "utf8");
  } catch (err) {
    if (isEnoentError(err)) {
      return { ok: true, value: emptyStore() };
    }
    return {
      ok: false,
      error: {
        code: "READ_ERROR",
        message: "Failed to read store file.",
      },
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Store file contains invalid JSON.",
      },
    };
  }

  const parsed = StoreSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Store data failed schema validation.",
      },
    };
  }

  return { ok: true, value: parsed.data };
}

export async function writeStore(
  store: Store,
  baseDir: string = DEFAULT_DATA_DIR
): Promise<StoreResult<Store>> {
  const parsed = StoreSchema.safeParse(store);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Store data failed schema validation.",
      },
    };
  }

  const storePath = getStorePath(baseDir);
  const tempPath = path.join(
    baseDir,
    `.${STORE_FILENAME}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  try {
    await fs.mkdir(baseDir, { recursive: true });
    await fs.writeFile(
      tempPath,
      JSON.stringify(parsed.data, null, 2),
      "utf8"
    );
    await fs.rename(tempPath, storePath);
    return { ok: true, value: parsed.data };
  } catch {
    await fs.rm(tempPath, { force: true }).catch(() => undefined);
    return {
      ok: false,
      error: {
        code: "WRITE_ERROR",
        message: "Failed to write store file atomically.",
      },
    };
  }
}

export async function getSeries(
  id: string,
  baseDir: string = DEFAULT_DATA_DIR
): Promise<StoreResult<Series>> {
  if (!isValidId(id)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: `Invalid series ID "${id}".`,
      },
    };
  }

  const storeResult = await readStore(baseDir);
  if (!storeResult.ok) {
    return storeResult;
  }

  const found = storeResult.value.series.find((s) => s.id === id);
  if (!found) {
    return {
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: `Series "${id}" was not found.`,
      },
    };
  }

  return { ok: true, value: found };
}

export async function saveSeries(
  series: Series,
  baseDir: string = DEFAULT_DATA_DIR,
  expectedUpdatedAt?: string
): Promise<StoreResult<Series>> {
  if (!isValidId(series.id)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: `Invalid series ID "${series.id}".`,
      },
    };
  }

  const parsedSeries = SeriesSchema.safeParse(series);
  if (!parsedSeries.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Series data failed schema validation.",
      },
    };
  }

  const storeResult = await readStore(baseDir);
  if (!storeResult.ok) {
    return storeResult;
  }

  const existingIndex = storeResult.value.series.findIndex(
    (s) => s.id === parsedSeries.data.id
  );
  if (
    expectedUpdatedAt !== undefined &&
    existingIndex >= 0 &&
    timestampsDiffer(storeResult.value.series[existingIndex].updatedAt, expectedUpdatedAt)
  ) {
    return {
      ok: false,
      error: {
        code: "CONFLICT",
        message: CONFLICT_ERROR_MESSAGE,
      },
    };
  }

  const shouldStamp =
    existingIndex >= 0 ||
    expectedUpdatedAt !== undefined ||
    parsedSeries.data.updatedAt !== undefined;
  const now = new Date().toISOString();
  const prevMeetings =
    existingIndex >= 0 ? storeResult.value.series[existingIndex].meetings : [];
  const prevById = new Map(prevMeetings.map((m) => [m.id, m]));
  const stampedSeries: Series = shouldStamp
    ? {
        ...parsedSeries.data,
        updatedAt: now,
        meetings: parsedSeries.data.meetings.map((m) => {
          const prev = prevById.get(m.id);
          const changed =
            !prev ||
            prev.title !== m.title ||
            prev.date !== m.date ||
            prev.status !== m.status ||
            JSON.stringify(prev.transcriptLines) !==
              JSON.stringify(m.transcriptLines) ||
            JSON.stringify(prev.items) !== JSON.stringify(m.items);
          return {
            ...m,
            updatedAt: changed || !m.updatedAt ? now : m.updatedAt,
          };
        }),
      }
    : parsedSeries.data;

  const nextSeries = [...storeResult.value.series];
  if (existingIndex >= 0) {
    nextSeries[existingIndex] = stampedSeries;
  } else {
    nextSeries.push(stampedSeries);
  }

  const writeResult = await writeStore(
    {
      schemaVersion: 1,
      series: nextSeries,
      ...(storeResult.value.teams ? { teams: storeResult.value.teams } : {}),
    },
    baseDir
  );

  if (!writeResult.ok) {
    return writeResult;
  }

  return { ok: true, value: stampedSeries };
}

export async function listSeries(
  baseDir: string = DEFAULT_DATA_DIR
): Promise<StoreResult<Series[]>> {
  const storeResult = await readStore(baseDir);
  if (!storeResult.ok) {
    return storeResult;
  }

  return { ok: true, value: storeResult.value.series };
}

export async function applyReconciliationToStore(
  seriesId: string,
  input: ConfirmReconcileInput,
  baseDir: string = DEFAULT_DATA_DIR
): Promise<StoreResult<Series>> {
  if (!isValidId(seriesId) || !isValidId(input.itemId)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: "Invalid series or item ID.",
      },
    };
  }
  if (input.byItemId !== undefined && !isValidId(input.byItemId)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: "Invalid source item ID.",
      },
    };
  }

  const seriesResult = await getSeries(seriesId, baseDir);
  if (!seriesResult.ok) {
    return seriesResult;
  }

  const applied = applyReconciliation(seriesResult.value, input);
  if (!applied.ok) {
    return {
      ok: false,
      error: {
        code:
          applied.error.code === "ITEM_NOT_FOUND"
            ? "NOT_FOUND"
            : "VALIDATION_ERROR",
        message: applied.error.message,
      },
    };
  }

  return saveSeries(applied.value, baseDir);
}

export async function listTeams(
  baseDir: string = DEFAULT_DATA_DIR
): Promise<StoreResult<Team[]>> {
  const storeResult = await readStore(baseDir);
  if (!storeResult.ok) {
    return storeResult;
  }

  return { ok: true, value: storeResult.value.teams ?? [] };
}

export async function getTeam(
  id: string,
  baseDir: string = DEFAULT_DATA_DIR
): Promise<StoreResult<Team>> {
  if (!isValidId(id)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: `Invalid team ID "${id}".`,
      },
    };
  }

  const storeResult = await readStore(baseDir);
  if (!storeResult.ok) {
    return storeResult;
  }

  const found = (storeResult.value.teams ?? []).find((t) => t.id === id);
  if (!found) {
    return {
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: `Team "${id}" was not found.`,
      },
    };
  }

  return { ok: true, value: found };
}

export async function saveTeam(
  team: Team,
  baseDir: string = DEFAULT_DATA_DIR
): Promise<StoreResult<Team>> {
  if (!isValidId(team.id)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: `Invalid team ID "${team.id}".`,
      },
    };
  }

  const parsedTeam = TeamSchema.safeParse(team);
  if (!parsedTeam.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Team data failed schema validation.",
      },
    };
  }

  const storeResult = await readStore(baseDir);
  if (!storeResult.ok) {
    return storeResult;
  }

  const currentTeams = storeResult.value.teams ?? [];
  const existingIndex = currentTeams.findIndex(
    (t) => t.id === parsedTeam.data.id
  );
  const nextTeams = [...currentTeams];
  if (existingIndex >= 0) {
    nextTeams[existingIndex] = parsedTeam.data;
  } else {
    nextTeams.push(parsedTeam.data);
  }

  const writeResult = await writeStore(
    {
      schemaVersion: 1,
      series: storeResult.value.series,
      teams: nextTeams,
    },
    baseDir
  );

  if (!writeResult.ok) {
    return writeResult;
  }

  return { ok: true, value: parsedTeam.data };
}

export async function deleteTeam(
  id: string,
  baseDir: string = DEFAULT_DATA_DIR
): Promise<StoreResult<true>> {
  if (!isValidId(id)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: `Invalid team ID "${id}".`,
      },
    };
  }

  const storeResult = await readStore(baseDir);
  if (!storeResult.ok) {
    return storeResult;
  }

  const currentTeams = storeResult.value.teams ?? [];
  const exists = currentTeams.some((t) => t.id === id);
  if (!exists) {
    return {
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: `Team "${id}" was not found.`,
      },
    };
  }

  // Remove series links referencing this team before deleting the team.
  const nextSeries = storeResult.value.series.map((s) => ({
    ...s,
    ...(s.teamLinks
      ? { teamLinks: s.teamLinks.filter((l) => l.teamId !== id) }
      : {}),
  }));
  const nextTeams = currentTeams.filter((t) => t.id !== id);

  const writeResult = await writeStore(
    {
      schemaVersion: 1,
      series: nextSeries,
      teams: nextTeams,
    },
    baseDir
  );

  if (!writeResult.ok) {
    return writeResult;
  }

  return { ok: true, value: true };
}
