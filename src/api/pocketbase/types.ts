import type { RecordModel } from "pocketbase";
import { pb } from "./client";

/** The user record of a signed in admin */
export type User = RecordModel;

export type RecordingType =
	| "unknown"
	| "jingle"
	| "poetry"
	| "music"
	| "news"
	| "commentary"
	| "talk"
	| "comedy"
	| "talkshow"
	| "interview"
	| "other";

/**
 * A recording as used throughout the client. The file fields stored in
 * PocketBase (file, cover, captions) are exposed as ready to use urls.
 */
export interface Recording {
	id: string;
	author: string | null;
	captions_url: string | null;
	cover_url: string | null;
	description: string | null;
	duration: number;
	edited_at: string | null;
	edited_by: string | null;
	file_size: number;
	file_url: string;
	link_out_url: string | null;
	okey_at: string | null;
	okey_by: string | null;
	title: string | null;
	type: RecordingType;
	uploaded_at: string;
	uploaded_by: string | null;
	uploaded_filename: string;
}

/**
 * Fields that can be written to a recording. Files are sent together with
 * the record: pass a File to upload it, or null to remove the stored file.
 */
export type RecordingWrite = Partial<
	Omit<Recording, "id" | "file_url" | "cover_url" | "captions_url">
> & {
	file?: File;
	cover?: File | null;
	captions?: File | null;
};

/**
 * A broadcast program as used throughout the client, the cover file
 * stored in PocketBase is exposed as a ready to use url.
 */
export interface BroadcastProgram {
	id: string;
	cover_url: string | null;
	created_at: string;
	created_by: string | null;
	description: string | null;
	edited_at: string | null;
	edited_by: string | null;
	is_active: boolean;
	recordings: string[];
	start_time: string | null;
	title: string;
}

/** Fields that can be written to a broadcast program */
export type BroadcastProgramWrite = Partial<Omit<BroadcastProgram, "id" | "cover_url">> & {
	cover?: File | null;
};

/**
 * PocketBase formats dates as "2025-12-18 19:00:00.000Z", convert them to
 * ISO 8601 so that every browser can parse them. Empty dates become null.
 */
function toIsoDate(value: unknown): string | null {
	return typeof value === "string" && value ? value.replace(" ", "T") : null;
}

/** Formats a date the way PocketBase expects it in filter expressions */
export function toFilterDate(date: Date): string {
	return date.toISOString().replace("T", " ");
}

function fileUrl(record: RecordModel, filename: unknown): string | null {
	return typeof filename === "string" && filename ? pb.files.getURL(record, filename) : null;
}

/** Converts a PocketBase record to a Recording */
export function toRecording(record: RecordModel): Recording {
	return {
		id: record.id,
		author: record.author || null,
		captions_url: fileUrl(record, record.captions),
		cover_url: fileUrl(record, record.cover),
		description: record.description || null,
		duration: Number(record.duration) || 0,
		edited_at: toIsoDate(record.edited_at),
		edited_by: record.edited_by || null,
		file_size: Number(record.file_size) || 0,
		file_url: fileUrl(record, record.file) || "",
		link_out_url: record.link_out_url || null,
		okey_at: toIsoDate(record.okey_at),
		okey_by: record.okey_by || null,
		title: record.title || null,
		type: (record.type || "unknown") as RecordingType,
		uploaded_at: toIsoDate(record.uploaded_at) || "",
		uploaded_by: record.uploaded_by || null,
		uploaded_filename: record.uploaded_filename || "",
	};
}

/** Converts a PocketBase record to a BroadcastProgram */
export function toBroadcastProgram(record: RecordModel): BroadcastProgram {
	return {
		id: record.id,
		cover_url: fileUrl(record, record.cover),
		created_at: toIsoDate(record.created_at) || "",
		created_by: record.created_by || null,
		description: record.description || null,
		edited_at: toIsoDate(record.edited_at),
		edited_by: record.edited_by || null,
		is_active: !!record.is_active,
		recordings: Array.isArray(record.recordings) ? record.recordings.map(String) : [],
		start_time: toIsoDate(record.start_time),
		title: record.title || "",
	};
}

/**
 * Prepares data for writing to PocketBase, which stores unset text, date
 * and relation fields as empty strings instead of null. File fields are
 * left as they are, null is how a stored file is removed.
 */
export function toRecordData(
	data: Record<string, unknown>,
	fileFields: string[] = ["file", "cover", "captions"]
): Record<string, unknown> {
	const result: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(data)) {
		if (value === undefined) continue;
		result[key] = value === null && !fileFields.includes(key) ? "" : value;
	}
	return result;
}
