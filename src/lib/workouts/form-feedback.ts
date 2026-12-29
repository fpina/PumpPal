/** What a workout form action says about the last submission. */
export type FormFeedback =
	| {
			intent: string;
			success: boolean;
			message: string;
			errors: Record<string, string[] | undefined>;
			values: Record<string, string | undefined>;
			targetId?: number | null;
	  }
	| null
	| undefined;

/** The feedback only when it rejects this form, so a form never shows another one's errors. */
export function rejectionOf(
	feedback: FormFeedback,
	intent: string,
	isThisForm: (values: Record<string, string | undefined>) => boolean = () => true
) {
	if (!feedback || feedback.success || feedback.intent !== intent) return null;
	return isThisForm(feedback.values) ? feedback : null;
}
