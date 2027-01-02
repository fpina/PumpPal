import { invalidateAll } from '$app/navigation';
import type { Text } from '$lib/i18n/message';

const PATIENCE_MS = 15_000;
const DATA_SUFFIX = '/__data.json';

/** What the Athlete reads while the page shows older data than the server has. */
export const freshness = $state<{ notice: Text | '' }>({ notice: '' });

interface Attempt {
	/** Ends the attempt without fresh data. */
	fail: () => void;
}

/** The latest refresh. An older one is no longer worth reporting. */
let current: Attempt | null = null;
let isWatching = false;

function isDataOfThisPage(input: RequestInfo | URL) {
	const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
	return pathname === location.pathname.replace(/\/$/, '') + DATA_SUFFIX;
}

/** Reads the whole answer, because a connection can also drop halfway through. */
async function load(send: typeof fetch, input: RequestInfo | URL, init?: RequestInit) {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), PATIENCE_MS);
	try {
		const response = await send(input, { ...init, signal: controller.signal });
		if (response.status >= 500) throw new Error(`Page data answered ${response.status}.`);
		const { status, statusText, headers } = response;
		return new Response(await response.arrayBuffer(), { status, statusText, headers });
	} finally {
		clearTimeout(timeout);
	}
}

/**
 * When SvelteKit cannot load page data it leaves the page, and a phone without a connection ends up
 * on the browser's offline page. SvelteKit reads page data through `window.fetch` so that it can be
 * wrapped. Here a failed refresh is reported to its attempt and never answers SvelteKit, which keeps
 * the page as it is until the next refresh or navigation replaces the wait.
 */
function watchPageData() {
	if (isWatching) return;
	isWatching = true;
	const send = window.fetch;
	window.fetch = (input, init) => {
		const attempt = current;
		if (!attempt || !isDataOfThisPage(input)) return send(input, init);
		return load(send, input, init).catch(() => {
			attempt.fail();
			return new Promise<Response>(() => {});
		});
	};
}

/**
 * Loads the data of this page again. When that fails or takes too long, the page stays and the
 * notice is shown until a later refresh succeeds. Never rejects because of the connection.
 */
export async function refreshPage(notice: Text) {
	watchPageData();
	let attempt!: Attempt;
	const isFresh = await new Promise<boolean>((resolve, reject) => {
		attempt = { fail: () => resolve(false) };
		current = attempt;
		invalidateAll().then(() => resolve(true), reject);
	});
	if (current === attempt) {
		current = null;
		freshness.notice = isFresh ? '' : notice;
	}
}

/** Another page was loaded, so nothing here is out of date. */
export function pageChanged() {
	current = null;
	freshness.notice = '';
}
