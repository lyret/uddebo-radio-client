/**
 * Broadcast program operations module
 * Handles all program-related database operations
 */

import { pb, currentUserId, toBroadcastProgram, toRecordData } from "./pocketbase";
import type { BroadcastProgram, BroadcastProgramWrite } from "./pocketbase";

const programs = () => pb.collection("broadcast_programs");

function asError(error: unknown, fallback: string): Error {
	return error instanceof Error ? error : new Error(fallback);
}

/**
 * Fetches all broadcast programs
 */
export async function listPrograms(
	sortField: keyof BroadcastProgram = "start_time",
	sortOrder: "asc" | "desc" = "asc"
): Promise<{ data: BroadcastProgram[] | null; error: Error | null }> {
	try {
		const records = await programs().getFullList({
			sort: `${sortOrder === "desc" ? "-" : ""}${sortField}`,
		});
		return { data: records.map(toBroadcastProgram), error: null };
	} catch (error) {
		console.error("Error fetching programs:", error);
		return { data: null, error: asError(error, "Failed to fetch programs") };
	}
}

/**
 * Creates a new, inactive, broadcast program. A File given as "cover" is
 * uploaded with it.
 */
export async function createProgram(
	programData: BroadcastProgramWrite & { title: string }
): Promise<{ data: BroadcastProgram | null; error: Error | null }> {
	try {
		const now = new Date().toISOString();
		const record = await programs().create(
			toRecordData({
				is_active: false,
				recordings: [],
				...programData,
				created_at: now,
				created_by: currentUserId(),
				edited_at: now,
				edited_by: currentUserId(),
			})
		);
		return { data: toBroadcastProgram(record), error: null };
	} catch (error) {
		console.error("Error creating program:", error);
		return { data: null, error: asError(error, "Failed to create program") };
	}
}

/**
 * Updates a broadcast program. A File given as "cover" replaces the stored
 * cover image, null removes it.
 */
export async function updateProgram(
	id: string,
	updates: BroadcastProgramWrite
): Promise<{ data: BroadcastProgram | null; error: Error | null }> {
	try {
		const record = await programs().update(
			id,
			toRecordData({
				...updates,
				edited_at: new Date().toISOString(),
				edited_by: currentUserId(),
			})
		);
		return { data: toBroadcastProgram(record), error: null };
	} catch (error) {
		console.error("Error updating program:", error);
		return { data: null, error: asError(error, "Failed to update program") };
	}
}

/**
 * Deletes a broadcast program, its cover image is removed with it
 */
export async function deleteProgram(id: string): Promise<{ error: Error | null }> {
	try {
		await programs().delete(id);
		return { error: null };
	} catch (error) {
		console.error("Error deleting program:", error);
		return { error: asError(error, "Failed to delete program") };
	}
}
