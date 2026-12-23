import { pb, toFilterDate } from "./pocketbase";

/**
 * Generates a unique visitor ID for the current browser session
 * Uses localStorage to persist across page reloads but maintain privacy
 */
function getVisitorId(): string {
	const storageKey = "uddebo_visitor_id";
	let visitorId = localStorage.getItem(storageKey);

	if (!visitorId) {
		// Generate a random ID that doesn't contain personal info
		visitorId = `v_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
		localStorage.setItem(storageKey, visitorId);
	}

	return visitorId;
}

/**
 * Stats returned from the visitor tracking functions
 */
export interface VisitorStats {
	page_path?: string;
	total_visits: number;
	unique_visitors: number;
	today_visits?: number;
	today_unique_visitors?: number;
	pages?: string[];
	period_days?: number;
	daily_stats?: Array<{
		date: string;
		visits: number;
		unique_visitors: number;
	}>;
}

const visits = () => pb.collection("visitor_stats");

/** Builds a PocketBase filter from the given conditions */
function visitFilter(pagePath?: string, since?: Date): string | undefined {
	const conditions: string[] = [];
	if (pagePath) {
		conditions.push(pb.filter("page_path = {:pagePath}", { pagePath }));
	}
	if (since) {
		conditions.push(pb.filter("visited_at >= {:since}", { since: toFilterDate(since) }));
	}
	return conditions.length ? conditions.join(" && ") : undefined;
}

function startOfToday(): Date {
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	return today;
}

/**
 * Records a visit to a specific page
 * @param pagePath - The path of the page being visited (e.g., "/", "/about", etc.)
 * @param options - Optional metadata about the visit
 * @returns Current stats for the page after recording the visit, when the
 * visitor is allowed to read them
 */
export async function recordVisit(
	pagePath: string,
	options?: {
		userAgent?: string;
		referrer?: string;
	}
): Promise<VisitorStats | null> {
	try {
		await visits().create({
			page_path: pagePath,
			visitor_id: getVisitorId(),
			user_agent: options?.userAgent || navigator.userAgent || "",
			referrer: options?.referrer || document.referrer || "",
			visited_at: new Date().toISOString(),
		});
	} catch (err) {
		console.error("Failed to record visit:", err);
		return null;
	}

	return getVisitorStats(pagePath);
}

/**
 * Gets visitor statistics for a specific page or all pages
 * @param pagePath - Optional page path to get stats for. If not provided, returns overall stats
 * @param daysBack - Number of days to look back (default: 30)
 * @returns Visitor statistics
 */
export async function getVisitorStats(
	pagePath?: string,
	daysBack: number = 30
): Promise<VisitorStats | null> {
	try {
		const today = startOfToday();
		const since = new Date(today);
		since.setDate(since.getDate() - (daysBack - 1));

		// The total number of visits is counted by the server, the visits
		// within the period are fetched and summarised here
		const [total, records] = await Promise.all([
			visits().getList(1, 1, { filter: visitFilter(pagePath), fields: "id" }),
			visits().getFullList({
				filter: visitFilter(pagePath, since),
				fields: "visitor_id,visited_at,page_path",
				sort: "visited_at",
				batch: 1000,
			}),
		]);

		const dateKey = (date: Date) =>
			`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
		const todayKey = dateKey(today);
		const uniqueVisitors = new Set<string>();
		const pages = new Set<string>();
		const days = new Map<string, { visits: number; visitors: Set<string> }>();

		for (const record of records) {
			const key = dateKey(new Date(String(record.visited_at).replace(" ", "T")));
			const day = days.get(key) || { visits: 0, visitors: new Set<string>() };
			day.visits++;
			day.visitors.add(record.visitor_id);
			days.set(key, day);
			uniqueVisitors.add(record.visitor_id);
			pages.add(record.page_path);
		}

		return {
			page_path: pagePath,
			total_visits: total.totalItems,
			unique_visitors: uniqueVisitors.size,
			today_visits: days.get(todayKey)?.visits || 0,
			today_unique_visitors: days.get(todayKey)?.visitors.size || 0,
			pages: [...pages].sort(),
			period_days: daysBack,
			daily_stats: [...days.entries()]
				.map(([date, day]) => ({
					date,
					visits: day.visits,
					unique_visitors: day.visitors.size,
				}))
				.sort((a, b) => b.date.localeCompare(a.date)),
		};
	} catch (err) {
		console.error("Failed to get visitor stats:", err);
		return null;
	}
}

/**
 * Gets today's visitor count for a specific page or all pages
 * @param pagePath - Optional page path to get stats for
 * @returns Today's visitor count
 */
export async function getTodayVisitorCount(pagePath?: string): Promise<number> {
	try {
		const result = await visits().getList(1, 1, {
			filter: visitFilter(pagePath, startOfToday()),
			fields: "id",
		});
		return result.totalItems;
	} catch (err) {
		console.error("Failed to get today's visitor count:", err);
		return 0;
	}
}

/**
 * Gets unique visitor count for a specific page or all pages
 * @param pagePath - Optional page path to get stats for
 * @param daysBack - Number of days to look back (default: 30)
 * @returns Unique visitor count
 */
export async function getUniqueVisitorCount(
	pagePath?: string,
	daysBack: number = 30
): Promise<number> {
	try {
		const stats = await getVisitorStats(pagePath, daysBack);
		return stats?.unique_visitors || 0;
	} catch (err) {
		console.error("Failed to get unique visitor count:", err);
		return 0;
	}
}

/**
 * Tracks a page visit automatically when called
 * Should be called once per page/route load
 * @param pagePath - The current page path (defaults to current location)
 */
export async function trackPageVisit(pagePath?: string): Promise<VisitorStats | null> {
	const path = pagePath || window.location.pathname;
	return recordVisit(path);
}

/**
 * Hook to automatically track page visits in Svelte components
 * Usage: Call this in onMount() of your page components
 * @returns Function to track the current page
 */
export function createVisitorTracker() {
	return async (pagePath?: string) => {
		// Small delay to ensure page is fully loaded
		await new Promise((resolve) => setTimeout(resolve, 100));
		return trackPageVisit(pagePath);
	};
}
