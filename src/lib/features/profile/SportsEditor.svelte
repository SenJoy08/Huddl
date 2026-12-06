<script>
  import { colorForSport } from '#lib/data/sport-colors.js';
  import Sheet from '#lib/features/Sheet.svelte';
  import Icon from '#lib/components/Icon.svelte';

  let {
    profileSheet = $bindable(),
    sports,
    sportsDraft,
    toggleProfileSport,
    skillLevels,
    skillsDraft = $bindable(),
    sportsEditorError,
    sportsSaving,
    saveSportsEditor
  } = $props();
</script>

<Sheet label="Edit sports" closeLabel="Close sports editor" onClose={() => profileSheet = null}>
  <div class="sheet-head"><div><p class="eyebrow">YOUR PLAY</p><h2>Edit sports</h2></div><button class="round" aria-label="Close" onclick={() => profileSheet = null}><Icon name="close" size={20}/></button></div>
  <div class="sport-grid profile-sport-grid selection-grid">
    {#each sports.slice(1) as sport}
      <button type="button" class="sport-option-color {colorForSport(sport)}" class:selected={sportsDraft.includes(sport)} onclick={() => toggleProfileSport(sport)}>{sport}<span>{sportsDraft.includes(sport) ? '✓' : '+'}</span></button>
    {/each}
  </div>
  {#if sportsDraft.length}
    <div class="levels profile-levels selection-section"><div class="section-head"><h2>Skill levels</h2><span>{sportsDraft.length} selected</span></div>
      {#each sportsDraft as sport}
        <div class="level-row">
          <div class="level-row-head"><strong>{sport}</strong><span>Choose your level</span></div>
          <div class="choice-list profile-skill-list">
            {#each skillLevels as level}
              <button type="button" class:selected-choice={skillsDraft[sport] === level} onclick={() => skillsDraft = { ...skillsDraft, [sport]: level }}>
                <span class="choice-option-icon">{skillLevels.indexOf(level) + 1}</span>
                <span class="choice-option-copy">
                  <strong>{level}</strong>
                  <small>{level === 'Beginner' ? 'New to the sport' : level === 'Amateur' ? 'Some experience and basic confidence' : level === 'Intermediate' ? 'Comfortable playing full games' : level === 'Seasoned' ? 'Strong, experienced player' : 'High-level competitive player'}</small>
                </span>
                <span class="choice-check">{skillsDraft[sport] === level ? '✓' : ''}</span>
              </button>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/if}
  {#if sportsEditorError}<p class="editor-error" role="alert">{sportsEditorError}</p>{/if}
  <button class="primary" disabled={sportsSaving} onclick={saveSportsEditor}>{sportsSaving ? 'Saving…' : 'Save sports'}</button>
</Sheet>
