import type { Text } from '$lib/i18n/message';
import type { SetProgressState } from '$lib/training/domain/training-session';

/** What the Athlete reads for the Set Progress of a Set Target. */
export const setStateLabels: Record<SetProgressState, Text> = {
	planned: 'to do',
	active: 'now',
	completed: 'done',
	skipped: 'skipped'
};
