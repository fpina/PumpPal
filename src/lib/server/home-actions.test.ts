import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ execute: vi.fn(), start: vi.fn(), findBlank: vi.fn() }));

vi.mock('$lib/server/training', () => ({
	workoutBuilder: { execute: mocks.execute },
	trainingSessions: { start: mocks.start },
	trainingQueries: { findBlank: mocks.findBlank }
}));

import { actions } from '../../routes/+page.server';

const repeatToken = '3f0f7f0e-54f7-4a55-9a5e-0d4f3d6f6a10';

function trainAgain(fields: Record<string, string> = {}) {
	const body = new FormData();
	const values = { workoutId: '1', repeatToken, date: '2026-07-08', ...fields };
	for (const [name, value] of Object.entries(values)) body.set(name, value);
	return actions.trainAgain({
		request: new Request('http://localhost/', { method: 'POST', body }),
		locals: { user: { id: 'athlete-id' } }
	} as never);
}

function create(date = '2026-07-08') {
	const body = new FormData();
	body.set('creationToken', repeatToken);
	body.set('date', date);
	return actions.create({
		request: new Request('http://localhost/', { method: 'POST', body }),
		locals: { user: { id: 'athlete-id' } }
	} as never);
}

afterEach(() => {
	mocks.execute.mockReset();
	mocks.start.mockReset();
	mocks.findBlank.mockReset();
	vi.restoreAllMocks();
});

describe('a new workout', () => {
	it('is created for the given day and opened', async () => {
		mocks.findBlank.mockResolvedValue(null);
		mocks.execute.mockResolvedValue({ ok: true, prescriptionId: 7 });
		await expect(create()).rejects.toMatchObject({ status: 303, location: '/workouts/7' });
		expect(mocks.execute).toHaveBeenCalledWith('athlete-id', {
			type: 'create_prescription',
			creationToken: repeatToken,
			date: '2026-07-08'
		});
	});

	it('is the one that was left blank on that day, if any', async () => {
		mocks.findBlank.mockResolvedValue(3);
		await expect(create()).rejects.toMatchObject({ status: 303, location: '/workouts/3' });
		expect(mocks.execute).not.toHaveBeenCalled();
	});

	it('needs a day, and reports what went wrong', async () => {
		expect(await create('')).toMatchObject({ status: 400 });
		mocks.findBlank.mockResolvedValue(null);
		mocks.execute.mockResolvedValue({ ok: false, code: 'conflict' });
		expect(await create()).toMatchObject({ status: 409 });
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		mocks.findBlank.mockRejectedValue(new Error('gone'));
		expect(await create()).toMatchObject({ status: 500 });
	});
});

describe('train again', () => {
	it('repeats the workout, starts the copy, and opens it', async () => {
		mocks.execute.mockResolvedValue({ ok: true, prescriptionId: 7 });
		mocks.start.mockResolvedValue({ ok: true });

		await expect(trainAgain()).rejects.toMatchObject({
			status: 303,
			location: '/workouts/7/live'
		});
		expect(mocks.execute).toHaveBeenCalledWith('athlete-id', {
			type: 'repeat_prescription',
			prescriptionId: 1,
			repeatToken,
			date: '2026-07-08'
		});
		expect(mocks.start).toHaveBeenCalledWith('athlete-id', 7);
	});

	it('changes nothing for a form that makes no sense', async () => {
		expect(await trainAgain({ date: '' })).toMatchObject({ status: 400 });
		expect(mocks.execute).not.toHaveBeenCalled();
	});

	it.each([
		['not_found', 404],
		['conflict', 409]
	])('starts nothing when repeating is refused with %s', async (code, status) => {
		mocks.execute.mockResolvedValue({ ok: false, code });
		expect(await trainAgain()).toMatchObject({ status });
		expect(mocks.start).not.toHaveBeenCalled();
	});

	it('says so when the copy was already trained', async () => {
		mocks.execute.mockResolvedValue({ ok: true, prescriptionId: 7 });
		mocks.start.mockResolvedValue({ ok: false, code: 'invalid_transition' });
		expect(await trainAgain()).toMatchObject({ status: 409 });
	});

	it('logs an operational failure and can be tried again', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		mocks.execute.mockResolvedValue({ ok: true, prescriptionId: 7 });
		mocks.start.mockRejectedValue(new Error('gone'));
		expect(await trainAgain()).toMatchObject({ status: 500 });
		expect(log).toHaveBeenCalledOnce();
	});
});
