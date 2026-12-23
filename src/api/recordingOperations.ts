/**
 * Recording operations module
 * Handles all recording-related database operations
 */

import { pb, currentUserId, toRecording, toRecordData } from "./pocketbase";
import type { Recording, RecordingWrite, RecordingType } from "./pocketbase";

const recordings = () => pb.collection("recordings");

function asError(error: unknown, fallback: string): Error {
	return error instanceof Error ? error : new Error(fallback);
}

/**
 * Options for listing recordings
 */
export interface ListRecordingsOptions {
	/** Only include recordings that are okeyed ("ok") or not okeyed ("not_ok") */
	status?: "all" | "ok" | "not_ok";
	/** Only include recordings of the given type */
	type?: RecordingType | "all";
	/** Field to sort by */
	sortField?: keyof Recording;
	sortOrder?: "asc" | "desc";
}

/**
 * Fetches all recordings matching the given options
 */
export async function listRecordings(
	options: ListRecordingsOptions = {}
): Promise<{ data: Recording[] | null; error: Error | null }> {
	try {
		const filters: string[] = [];
		const params: Record<string, unknown> = {};

		if (options.status === "ok") {
			filters.push('okey_at != ""');
		} else if (options.status === "not_ok") {
			filters.push('okey_at = ""');
		}
		if (options.type && options.type !== "all") {
			filters.push("type = {:type}");
			params.type = options.type;
		}

		const sortField = options.sortField || "edited_at";
		const records = await recordings().getFullList({
			filter: filters.length ? pb.filter(filters.join(" && "), params) : undefined,
			sort: `${options.sortOrder === "desc" ? "-" : ""}${sortField}`,
		});
		return { data: records.map(toRecording), error: null };
	} catch (error) {
		console.error("Error fetching recordings:", error);
		return { data: null, error: asError(error, "Failed to fetch recordings") };
	}
}

/**
 * Updates a recording in the database. Files given as "file", "cover" or
 * "captions" are uploaded and replace the stored ones, null removes them.
 */
export async function updateRecording(
	id: string,
	updates: RecordingWrite
): Promise<{ data: Recording | null; error: Error | null }> {
	try {
		// Add edited metadata
		const updateData = {
			...updates,
			edited_at: new Date().toISOString(),
			edited_by: currentUserId(),
		};

		const record = await recordings().update(id, toRecordData(updateData));
		return { data: toRecording(record), error: null };
	} catch (error) {
		console.error("Error updating recording:", error);
		return { data: null, error: asError(error, "Failed to update recording") };
	}
}

/**
 * Fetches a single recording from the database
 */
export async function getRecording(
	id: string
): Promise<{ data: Recording | null; error: Error | null }> {
	try {
		const record = await recordings().getOne(id);
		return { data: toRecording(record), error: null };
	} catch (error) {
		console.error("Error fetching recording:", error);
		return { data: null, error: asError(error, "Failed to fetch recording") };
	}
}

/**
 * Deletes a recording from the database, its files are removed with it
 */
export async function deleteRecording(id: string): Promise<{ error: Error | null }> {
	try {
		await recordings().delete(id);
		return { error: null };
	} catch (error) {
		console.error("Error deleting recording:", error);
		return { error: asError(error, "Failed to delete recording") };
	}
}

/**
 * Marks a recording as OK (approved)
 */
export async function markRecordingAsOK(
	id: string
): Promise<{ data: Recording | null; error: Error | null }> {
	return updateRecording(id, {
		okey_at: new Date().toISOString(),
		okey_by: currentUserId(),
	});
}

/**
 * Marks a recording as not OK (removes approval)
 */
export async function markRecordingAsNotOK(
	id: string
): Promise<{ data: Recording | null; error: Error | null }> {
	return updateRecording(id, { okey_at: null, okey_by: null });
}

/**
 * Deletes the cover image of a recording
 */
export async function deleteRecordingCover(recording: Recording): Promise<{ error: Error | null }> {
	if (!recording.cover_url) {
		return { error: null };
	}
	const { error } = await updateRecording(recording.id, { cover: null });
	return { error };
}

/**
 * Deletes the captions file of a recording
 */
export async function deleteRecordingCaptions(
	recording: Recording
): Promise<{ error: Error | null }> {
	if (!recording.captions_url) {
		return { error: null };
	}
	const { error } = await updateRecording(recording.id, { captions: null });
	return { error };
}

/**
 * Creates a new recording in the database, uploading its audio file
 * (and cover image, when given) with it
 */
export async function createRecording(
	recordingData: RecordingWrite & { file: File }
): Promise<{ data: Recording | null; error: Error | null }> {
	try {
		const record = await recordings().create(toRecordData(recordingData));
		return { data: toRecording(record), error: null };
	} catch (error) {
		console.error("Error creating recording:", error);
		return { data: null, error: asError(error, "Failed to create recording") };
	}
}
