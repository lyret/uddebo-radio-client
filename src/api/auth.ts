import type { User } from "./pocketbase";
import { writable, derived } from "svelte/store";
import { pb } from "./pocketbase";

export const authenticationStore = _createAuthStore();

/**
 * Derived store to check if user is authenticated
 */
export const isAuthenticated = derived(authenticationStore, ($auth) => !!$auth);

/**
 * Derived store to check if user is admin, as of now all users are admins
 */
export const isAdmin = derived(isAuthenticated, ($isAuthenticated) => $isAuthenticated);

/**
 * Auth store for managing user authentication state
 */
function _createAuthStore() {
	const currentUser = () => (pb.authStore.isValid ? pb.authStore.record : null);
	const { subscribe, set } = writable<User | null>(currentUser());

	return {
		subscribe,
		/**
		 * Initialize the auth store and set up listeners
		 */
		initialize: async () => {
			// Listen for auth changes
			const unsubscribe = pb.authStore.onChange(() => set(currentUser()));

			// Verify the stored session with the server and refresh the token,
			// a session that is no longer accepted is cleared
			if (pb.authStore.isValid) {
				try {
					// An empty body is sent since the server rejects a request
					// without a content type
					await pb.collection("users").authRefresh({ body: {} });
				} catch (error) {
					const status = (error as { status?: number })?.status;
					if (status === 401 || status === 403 || status === 404) {
						pb.authStore.clear();
					}
				}
			} else if (pb.authStore.token) {
				pb.authStore.clear();
			}
			set(currentUser());

			// Return cleanup function
			return unsubscribe;
		},
		/**
		 * Sign in with email and password
		 */
		signIn: async (email: string, password: string) => {
			try {
				await pb.collection("users").authWithPassword(email, password);
				return { error: null };
			} catch (error) {
				return { error: error instanceof Error ? error : new Error("Failed to sign in") };
			}
		},
		/**
		 * Sign out the current user
		 */
		signOut: async () => {
			pb.authStore.clear();
			return { error: null };
		},
	};
}
