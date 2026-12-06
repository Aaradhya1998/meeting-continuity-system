import { cache } from "react";
import { getSessionEmail } from "@/lib/auth";
import { listTeams } from "@/lib/store";

export const getRequestSessionEmail = cache(getSessionEmail);
export const getRequestTeams = cache(() => listTeams());
