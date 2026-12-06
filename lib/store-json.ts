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
  type Series,
  type Store,
} from "./schema";

export type StoreErrorCode =
  | "INVALID_ID"
  | "VALIDATION_ERROR"
  | "READ_ERROR"
  | "WRITE_ERROR"
  | "NOT_FOUND"
  | "CONFIG_MISSING";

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
  baseDir: string = DEFAULT_DATA_DIR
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
  const nextSeries = [...storeResult.value.series];
  if (existingIndex >= 0) {
    nextSeries[existingIndex] = parsedSeries.data;
  } else {
    nextSeries.push(parsedSeries.data);
  }

  const writeResult = await writeStore(
    {
      schemaVersion: 1,
      series: nextSeries,
    },
    baseDir
  );

  if (!writeResult.ok) {
    return writeResult;
  }

  return { ok: true, value: parsedSeries.data };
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
