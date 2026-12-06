import { z } from "zod";
import { ID_REGEX } from "./ids";

export const IdSchema = z.string().regex(ID_REGEX, "Invalid ID format");

export const TranscriptLineSchema = z.object({
  line: z.number().int().positive(),
  text: z.string(),
});

export const ItemTypeSchema = z.enum([
  "decision",
  "action",
  "dissent",
  "deferred",
]);

export const LinkStatusSchema = z.enum(["verified", "unverified"]);

export const ItemFlagSchema = z.enum([
  "needs_owner",
  "no_due_date",
  "unclear",
  "unverified",
  "carried",
  "ambiguous_match",
]);

export const ItemStatusSchema = z.enum(["open", "done"]);

export const SuggestedDoneBySchema = z.object({
  meetingId: IdSchema,
  sourceLines: z.array(z.number().int().positive()).min(1),
});

export const ItemSchema = z.object({
  id: IdSchema,
  type: ItemTypeSchema,
  text: z.string().min(1),
  owner: z.string().optional(),
  dueDate: z.string().optional(),
  sourceLines: z.array(z.number().int().positive()).min(1),
  linkStatus: LinkStatusSchema,
  flags: z.array(ItemFlagSchema),
  status: ItemStatusSchema,
  firstSeenMeetingId: IdSchema,
  supersededBy: IdSchema.optional(),
  supersededMeetingId: IdSchema.optional(),
  suggestedDoneBy: SuggestedDoneBySchema.optional(),
});

export const MeetingStatusSchema = z.enum([
  "not_extracted",
  "pending",
  "extracted",
  "extraction_failed",
]);

export const MeetingSchema = z.object({
  id: IdSchema,
  date: z.string().min(1),
  title: z.string().min(1),
  transcriptLines: z.array(TranscriptLineSchema),
  items: z.array(ItemSchema),
  status: MeetingStatusSchema,
  updatedAt: z.string().optional(),
});

export const MemberRoleSchema = z.enum([
  "organizer",
  "secretary",
  "member",
  "viewer",
]);

export const SeriesMemberSchema = z.object({
  email: z.string().min(1),
  role: MemberRoleSchema,
});

export const TeamLinkSchema = z.object({
  teamId: IdSchema,
  role: MemberRoleSchema,
});

export const TeamSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  members: z.array(SeriesMemberSchema),
});

export const SeriesSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  meetings: z.array(MeetingSchema),
  members: z.array(SeriesMemberSchema).optional(),
  teamLinks: z.array(TeamLinkSchema).optional(),
  updatedAt: z.string().optional(),
});

export const StoreSchema = z.object({
  schemaVersion: z.literal(1),
  series: z.array(SeriesSchema),
  teams: z.array(TeamSchema).optional(),
});

export type TranscriptLine = z.infer<typeof TranscriptLineSchema>;
export type ItemType = z.infer<typeof ItemTypeSchema>;
export type LinkStatus = z.infer<typeof LinkStatusSchema>;
export type ItemFlag = z.infer<typeof ItemFlagSchema>;
export type ItemStatus = z.infer<typeof ItemStatusSchema>;
export type Item = z.infer<typeof ItemSchema>;
export type MeetingStatus = z.infer<typeof MeetingStatusSchema>;
export type Meeting = z.infer<typeof MeetingSchema>;
export type MemberRole = z.infer<typeof MemberRoleSchema>;
export type SeriesMember = z.infer<typeof SeriesMemberSchema>;
export type TeamLink = z.infer<typeof TeamLinkSchema>;
export type Team = z.infer<typeof TeamSchema>;
export type Series = z.infer<typeof SeriesSchema>;
export type Store = z.infer<typeof StoreSchema>;
