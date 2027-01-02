<script lang="ts">
	import { useI18n } from '$lib/i18n';
	import type { CatalogEntry } from '$lib/training/application/read-models';
	import ActionForm from './ActionForm.svelte';
	import { isNewExercise, muscleGroups, searchExercises, withLabels } from './exercise-search';

	const { t, exercise, muscleGroup: groupName } = useI18n();

	interface Props {
		/** The exercises that are most likely wanted come first. */
		catalog: CatalogEntry[];
		/** How many exercises the workout has on this page. */
		knownExerciseCount: number;
		/** The page shows the new exercise by now. */
		onadded?: () => void;
	}

	let { catalog, knownExerciseCount, onadded }: Props = $props();
	const id = $props.id();

	const SHORT_LIST = 8;

	let query = $state('');
	let muscleGroup = $state('');
	let showAll = $state(false);

	/** Found by its English name too, which many gyms use. */
	const exercises = $derived(withLabels(catalog, { exercise, muscleGroup: groupName }));
	const groups = $derived(muscleGroups(exercises));
	const found = $derived(searchExercises(exercises, query, muscleGroup));
	const isBrowsing = $derived(!query.trim() && !muscleGroup && !showAll);
	const listed = $derived(isBrowsing ? found.slice(0, SHORT_LIST) : found);
	const newName = $derived(isNewExercise(exercises, query) ? query.trim() : '');

	function added() {
		query = '';
		muscleGroup = '';
		showAll = false;
		onadded?.();
	}
</script>

<!--
@component
Adds an exercise with one tap: from the Exercise Catalog, or as a new Custom Exercise when the
search finds none with that name.
-->
<div class="surface p-5 sm:p-7">
	<label for={`${id}-search`} class="field-label">{t('Find or create an exercise')}</label>
	<input
		id={`${id}-search`}
		type="search"
		bind:value={query}
		maxlength="255"
		autocomplete="off"
		enterkeyhint="search"
		placeholder={t('e.g. squat')}
		class="field-control"
	/>

	{#if groups.length > 1}
		<div class="mt-3 flex flex-wrap gap-2" role="group" aria-label={t('Muscle group')}>
			{#each groups as group (group)}
				<button
					type="button"
					class="chip"
					aria-pressed={muscleGroup === group}
					onclick={() => (muscleGroup = muscleGroup === group ? '' : group)}
					>{groupName(group)}</button
				>
			{/each}
		</div>
	{/if}

	<ActionForm
		action="?/addExercise"
		fields={{ knownExerciseCount }}
		reset
		onsuccess={added}
		class="mt-4"
	>
		{#snippet children({ pending })}
			{#if listed.length > 0}
				<ul aria-label={t('Exercises')}>
					{#each listed as entry (entry.id)}
						<li>
							<button
								type="submit"
								name="exerciseId"
								value={entry.id}
								disabled={pending}
								aria-label={t('Add {exercise}', { exercise: entry.label })}
							>
								<span class="name">{entry.label}</span>
								{#if entry.groupLabel}<span class="group">{entry.groupLabel}</span>{/if}
								<span class="plus" aria-hidden="true">+</span>
							</button>
						</li>
					{/each}
				</ul>
				{#if listed.length < found.length}
					<button type="button" class="more" onclick={() => (showAll = true)}>
						{t('Show all {count} exercises', { count: found.length })}
					</button>
				{/if}
				<details class="mt-3 text-sm text-[#8da097]">
					<summary class="cursor-pointer py-2">{t('Add it with a note')}</summary>
					<label for={`${id}-notes`} class="field-label mt-2"
						>{t('Note for the next exercise')}</label
					>
					<input
						id={`${id}-notes`}
						name="notes"
						maxlength="1000"
						placeholder={t('Tempo, setup, target…')}
						class="field-control"
						onkeydown={(event) => {
							// Enter would add the first exercise of the list.
							if (event.key === 'Enter') event.preventDefault();
						}}
					/>
				</details>
			{:else}
				<p class="m-0 text-sm text-[#8da097]">
					{query.trim()
						? muscleGroup
							? t('No exercise matches “{query}” in {group}.', {
									query: query.trim(),
									group: groupName(muscleGroup)
								})
							: t('No exercise matches “{query}”.', { query: query.trim() })
						: t('No exercises here yet. Type a name to create one.')}
				</p>
			{/if}
		{/snippet}
	</ActionForm>

	{#if newName}
		<ActionForm
			action="?/createExercise"
			fields={{ name: newName }}
			onsuccess={added}
			class="mt-4 grid gap-3 rounded-xl border border-[#3ee8cf]/20 p-4 sm:grid-cols-[1fr_auto]"
		>
			{#snippet children({ pending })}
				<div>
					<label for={`${id}-group`} class="field-label">
						{t('Muscle group')}
						<span class="normal-case tracking-normal text-[#8da097]">{t('— optional')}</span>
					</label>
					<input
						id={`${id}-group`}
						name="muscleGroup"
						value={groupName(muscleGroup)}
						maxlength="100"
						list={`${id}-groups`}
						class="field-control"
					/>
					<datalist id={`${id}-groups`}>
						{#each groups as group (group)}<option value={groupName(group)}></option>{/each}
					</datalist>
				</div>
				<button type="submit" disabled={pending} class="button-secondary min-w-0 self-end">
					<span class="truncate">{t('Create “{name}”', { name: newName })}</span>
				</button>
			{/snippet}
		</ActionForm>
	{/if}
</div>

<style>
	.chip {
		min-height: 2.5rem;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 99px;
		padding: 0 0.9rem;
		color: #becbc4;
		font-size: 0.8rem;
		font-weight: 700;
	}
	.chip[aria-pressed='true'] {
		border-color: var(--lime);
		background: rgba(200, 255, 61, 0.12);
		color: var(--lime);
	}
	ul {
		margin: 0;
		border: 1px solid rgba(255, 255, 255, 0.07);
		border-radius: 0.9rem;
		padding: 0;
		list-style: none;
		overflow: hidden;
	}
	li + li {
		border-top: 1px solid rgba(255, 255, 255, 0.06);
	}
	li button {
		display: flex;
		width: 100%;
		min-height: 3.1rem;
		align-items: center;
		gap: 0.75rem;
		padding: 0.5rem 1rem;
		text-align: left;
	}
	li button:hover:not(:disabled),
	li button:focus-visible {
		background: rgba(200, 255, 61, 0.07);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		color: white;
		font-weight: 700;
	}
	.group {
		color: #8da097;
		font-size: 0.75rem;
	}
	.plus {
		color: var(--lime);
		font-size: 1.25rem;
		font-weight: 800;
	}
	.more {
		width: 100%;
		min-height: 2.75rem;
		margin-top: 0.5rem;
		color: var(--lime);
		font-size: 0.85rem;
		font-weight: 700;
	}
</style>
