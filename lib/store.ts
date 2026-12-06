import type { ConfirmReconcileInput } from "./reconcile";
import type { Series, Store, Team } from "./schema";
import * as jsonStore from "./store-json";
import * as supabaseStore from "./store-supabase";

export type {
  StoreError,
  StoreErrorCode,
  StoreResult,
} from "./store-json";

function useSupabase(): boolean {
  return process.env.STORE_BACKEND === "supabase";
}

export async function readStore(
  baseDir?: string
): Promise<jsonStore.StoreResult<Store>> {
  return useSupabase()
    ? supabaseStore.readStore(baseDir)
    : jsonStore.readStore(baseDir);
}

export async function writeStore(
  store: Store,
  baseDir?: string
): Promise<jsonStore.StoreResult<Store>> {
  return useSupabase()
    ? supabaseStore.writeStore(store, baseDir)
    : jsonStore.writeStore(store, baseDir);
}

export async function getSeries(
  id: string,
  baseDir?: string
): Promise<jsonStore.StoreResult<Series>> {
  return useSupabase()
    ? supabaseStore.getSeries(id, baseDir)
    : jsonStore.getSeries(id, baseDir);
}

export async function saveSeries(
  series: Series,
  baseDir?: string
): Promise<jsonStore.StoreResult<Series>> {
  return useSupabase()
    ? supabaseStore.saveSeries(series, baseDir)
    : jsonStore.saveSeries(series, baseDir);
}

export async function listSeries(
  baseDir?: string
): Promise<jsonStore.StoreResult<Series[]>> {
  return useSupabase()
    ? supabaseStore.listSeries(baseDir)
    : jsonStore.listSeries(baseDir);
}

export async function applyReconciliationToStore(
  seriesId: string,
  input: ConfirmReconcileInput,
  baseDir?: string
): Promise<jsonStore.StoreResult<Series>> {
  return useSupabase()
    ? supabaseStore.applyReconciliationToStore(seriesId, input, baseDir)
    : jsonStore.applyReconciliationToStore(seriesId, input, baseDir);
}

export async function listTeams(
  baseDir?: string
): Promise<jsonStore.StoreResult<Team[]>> {
  return useSupabase()
    ? supabaseStore.listTeams(baseDir)
    : jsonStore.listTeams(baseDir);
}

export async function getTeam(
  id: string,
  baseDir?: string
): Promise<jsonStore.StoreResult<Team>> {
  return useSupabase()
    ? supabaseStore.getTeam(id, baseDir)
    : jsonStore.getTeam(id, baseDir);
}

export async function saveTeam(
  team: Team,
  baseDir?: string
): Promise<jsonStore.StoreResult<Team>> {
  return useSupabase()
    ? supabaseStore.saveTeam(team, baseDir)
    : jsonStore.saveTeam(team, baseDir);
}

export async function deleteTeam(
  id: string,
  baseDir?: string
): Promise<jsonStore.StoreResult<true>> {
  return useSupabase()
    ? supabaseStore.deleteTeam(id, baseDir)
    : jsonStore.deleteTeam(id, baseDir);
}
