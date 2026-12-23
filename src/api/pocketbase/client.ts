import PocketBase from "pocketbase";

/** Base URL of the PocketBase server holding all radio data and files */
export const POCKETBASE_URL =
	import.meta.env.VITE_POCKETBASE_URL || "https://pocketbase.radio.uddebo.se";

// Import the pocketbase client like this:
// import { pb } from "@/api";

/**
 * The PocketBase client. The auth session is persisted in localStorage
 * by the SDK's default auth store.
 */
export const pb = new PocketBase(POCKETBASE_URL);

// Components fire overlapping requests of the same kind (e.g. reloading a
// list while sorting), the SDK would otherwise cancel all but the last one.
pb.autoCancellation(false);

/**
 * Returns the id of the signed in user, or null when not signed in
 */
export function currentUserId(): string | null {
	return pb.authStore.isValid ? (pb.authStore.record?.id ?? null) : null;
}
