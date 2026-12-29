/**
 * Keeps the screen on while `wanted` is true, because a sleeping phone cannot announce the end of a
 * rest. Browsers release the lock when the page is hidden, so it is taken again when it returns.
 * Unsupported browsers and refused requests simply let the screen sleep.
 */
export function keepScreenAwake(wanted: () => boolean) {
	$effect(() => {
		if (!wanted() || !('wakeLock' in navigator)) return;
		let lock: WakeLockSentinel | undefined;
		let stopped = false;

		async function acquire() {
			if (document.visibilityState !== 'visible') return;
			try {
				const acquired = await navigator.wakeLock.request('screen');
				if (stopped) await acquired.release();
				else lock = acquired;
			} catch {
				// Low battery, for example.
			}
		}

		void acquire();
		document.addEventListener('visibilitychange', acquire);
		return () => {
			stopped = true;
			document.removeEventListener('visibilitychange', acquire);
			void lock?.release();
		};
	});
}
