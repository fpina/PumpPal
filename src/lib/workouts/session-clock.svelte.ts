import { message, type Message, type Text } from '$lib/i18n/message';
import type { TrainingView } from '$lib/training/application/read-models';
import { formatDuration } from './duration';

type ClockedSession = Pick<
	TrainingView,
	'lifecycle' | 'durationSeconds' | 'activeSince' | 'restEndsAt'
>;

/**
 * The time of one Training Session on screen: Elapsed Duration, the rest countdown, and what a
 * screen reader should hear about it. Everything is derived from stored Session Instants, so a
 * refresh, a throttled background tab, or a sleeping phone never makes it drift.
 *
 * Create it while a component initializes; it stops when that component is destroyed.
 */
export class SessionClock {
	#session: () => ClockedSession;
	#now = $state(Date.now());
	/** The rest deadline that has not been announced yet. */
	#pendingRest: number | null = null;
	/** Text for an `aria-live` region. It changes only when there is something new to say. */
	announcement = $state<Text | Message | ''>('');

	readonly elapsed = $derived.by(() => {
		const { durationSeconds, activeSince } = this.#session();
		const running = activeSince ? Math.max(0, this.#now - activeSince.getTime()) : 0;
		return formatDuration(durationSeconds + running / 1000);
	});

	readonly #restSeconds = $derived.by(() => {
		const { restEndsAt } = this.#session();
		return restEndsAt ? Math.max(0, Math.ceil((restEndsAt.getTime() - this.#now) / 1000)) : null;
	});

	readonly rest = $derived.by((): 'none' | 'resting' | 'over' => {
		if (this.#restSeconds === null) return 'none';
		return this.#restSeconds > 0 ? 'resting' : 'over';
	});

	readonly restRemaining = $derived(formatDuration(this.#restSeconds ?? 0));

	constructor(session: () => ClockedSession) {
		this.#session = session;
		const refresh = () => this.#refresh();

		$effect(() => {
			if (session().lifecycle !== 'active') return;
			refresh();
			const interval = setInterval(refresh, 1000);
			document.addEventListener('visibilitychange', refresh);
			window.addEventListener('pageshow', refresh);
			return () => {
				clearInterval(interval);
				document.removeEventListener('visibilitychange', refresh);
				window.removeEventListener('pageshow', refresh);
			};
		});

		const deadline = $derived(session().restEndsAt?.getTime() ?? null);
		$effect(() => {
			const remaining = deadline === null ? 0 : deadline - Date.now();
			// A rest that ended before the page opened is shown, but it is no longer news.
			this.#pendingRest = remaining > 0 ? deadline : null;
			this.announcement =
				remaining > 0
					? message('Rest for {seconds} seconds.', { seconds: Math.ceil(remaining / 1000) })
					: '';
			if (remaining <= 0) return;
			const timeout = setTimeout(refresh, remaining);
			return () => clearTimeout(timeout);
		});
	}

	#refresh() {
		this.#now = Date.now();
		if (this.#pendingRest === null || this.#now < this.#pendingRest) return;
		this.#pendingRest = null;
		this.announcement = 'Rest complete. Ready for your next set.';
		// Felt in a pocket. Unsupported browsers and silent devices simply do nothing.
		navigator.vibrate?.([200, 100, 200]);
	}
}
