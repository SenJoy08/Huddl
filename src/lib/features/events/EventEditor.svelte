<script>
  import { colorForSport } from '#lib/data/sport-colors.js';
  import Sheet from '#lib/features/Sheet.svelte';
  import { tick } from 'svelte';
  import { isFutureLocalDateTime, toDateValue } from './local-date.js';
  import Icon from '#lib/components/Icon.svelte';
  import { slide } from 'svelte/transition';

  /** @type {{ esportsGames: import('#lib/data/esports.js').EsportsGame[], [key: string]: any }} */
  let {
    showCreate = $bindable(),
    showEdit = $bindable(),
    focusFormControl,
    sports,
    editEvent = $bindable(),
    newEvent = $bindable(),
    esportsGames,
    skillLevels,
    eventSaving,
    creatingEvent,
    saveEdit,
    create,
    editorError = '',
    minimumCapacity = 2,
    existingCapacity = 0
  } = $props();
  let form = $derived(showEdit ? editEvent : newEvent);
  let attempted = $state(false);
  const fieldId = $props.id();
  let busy = $derived(showEdit ? eventSaving : creatingEvent);
  let capacityLimit = $derived(form.tournament ? 32 : Math.max(30, existingCapacity));
  const errors = $derived({
    title: form.title.trim() ? '' : 'Enter a game title.',
    game: form.eventType === 'esports' && !form.gameId ? 'Choose an esports game.' : '',
    date: form.dateValue ? '' : 'Choose a date.',
    time: !form.time ? 'Choose a time.' : form.dateValue && !isFutureLocalDateTime(form.dateValue, form.time) ? 'Choose a date and time in the future.' : '',
    location: form.location.trim() ? '' : 'Enter a location.',
    capacity: Number.isInteger(Number(form.capacity)) && Number(form.capacity) >= minimumCapacity && Number(form.capacity) <= capacityLimit
      ? '' : 'Enter a whole number between ' + minimumCapacity + ' and ' + capacityLimit + '.'
  });
  /** @param {keyof typeof errors} field */
  const invalid = (field) => attempted && Boolean(errors[field]);
  /** @param {SubmitEvent} event */
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    attempted = true;
    if (Object.values(errors).some(Boolean)) {
      const editor = event.currentTarget;
      await tick();
      const first = editor instanceof HTMLFormElement ? editor.querySelector('[aria-invalid="true"], [data-invalid="true"]') : null;
      if (first instanceof HTMLElement) first.focus();
      return;
    }
    if (showEdit) await saveEdit();
    else await create();
  }


  /** @typedef {{ title: string, eventType: 'sport' | 'esports', sport: string, gameId: string, platform: string, gameMode: string, dateValue: string, time: string, location: string, capacity: number, skill: string, visibility: string, description: string, tournament?:boolean }} EventForm */
  let calendarOpen = $state(false);
  let timeWheelOpen = $state(false);
  let calendarMonth = $state(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  /** @type {HTMLElement | null} */
  let periodWheel = $state(null);
  /** @type {HTMLElement | null} */
  let hourWheel = $state(null);
  /** @type {HTMLElement | null} */
  let minuteWheel = $state(null);

  let eventSportOpen = $state(false);
  let eventGameOpen = $state(false);
  let eventTypeOpen = $state(false);
  let eventSkillOpen = $state(false);
  let visibilityOpen = $state(false);
  let calendarDays = $derived(buildCalendarDays(calendarMonth));

  /** @param {EventForm} form @param {'sport' | 'esports'} eventType */
  function setEventType(form, eventType) {
    const next = {
      ...form,
      eventType,
      tournament: eventType === 'sport' && form.tournament,
      gameId: eventType === 'esports' ? form.gameId || esportsGames[0]?.id || '' : form.gameId,
      platform: eventType === 'sport' ? '' : form.platform,
      gameMode: eventType === 'sport' ? '' : form.gameMode,
    };

    if (form === editEvent) editEvent = next;
    else newEvent = next;

    eventSkillOpen = false;
    eventSportOpen = false;
    eventGameOpen = false;
    eventTypeOpen = false;
    visibilityOpen = false;
  }

  /** @param {Date} month */
  function buildCalendarDays(month) {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startOffset; i += 1) cells.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(month.getFullYear(), month.getMonth(), day, 12);
      cells.push({ value: toDateValue(date), day, date });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }

  /** @param {EventForm} form */
  function openCalendar(form) {
    calendarOpen = true;
    timeWheelOpen = false;
    const selected = form.dateValue ? new Date(`${form.dateValue}T12:00:00`) : new Date();
    calendarMonth = new Date(selected.getFullYear(), selected.getMonth(), 1);
  }

  /** @param {EventForm} form @param {string} value */
  function chooseDate(form, value) {
    if (form === editEvent) editEvent = { ...form, dateValue: value };
    else newEvent = { ...form, dateValue: value };
    calendarOpen = false;
  }

  /** @param {number} monthDelta */
  function moveCalendar(monthDelta) {
    const next = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + monthDelta, 1);
    const today = new Date();
    const minMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    if (next >= minMonth) calendarMonth = next;
  }

  /** @param {string} value */
  function isPastDate(value) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(`${value}T12:00:00`) < today;
  }

  /** @param {EventForm} form */
  async function openTimeWheel(form) {
    timeWheelOpen = true;
    calendarOpen = false;
    await tick();
    const parts = timeParts(form.time);
    scrollWheelTo(periodWheel, parts.period === 'PM' ? 1 : 0);
    scrollWheelTo(hourWheel, parts.hour - 1);
    scrollWheelTo(minuteWheel, Math.round(parts.minute / 5));
  }

  /** @param {HTMLElement | null} element @param {number} index */
  function scrollWheelTo(element, index) {
    if (!element) return;
    // The top spacer centers the first option. Keep that offset when positioning the wheel.
    element.scrollTo({ top: Math.max(0, index) * 44, behavior: 'auto' });
  }

  /** @param {EventForm} form @param {'period' | 'hour' | 'minute'} part @param {Event} event */
  function handleWheelScroll(form, part, event) {
    const element = /** @type {HTMLElement | null} */ (event.currentTarget);
    if (!element) return;
    // The 88px spacers make each 44px option naturally snap into the centered selection band.
    const index = Math.max(0, Math.min(part === 'period' ? 1 : 11, Math.round(element.scrollTop / 44)));
    if (part === 'period') setTimePart(form, 'period', index === 1 ? 'PM' : 'AM');
    if (part === 'hour') setTimePart(form, 'hour', index + 1);
    if (part === 'minute') setTimePart(form, 'minute', index * 5);
  }

  /** @param {EventForm} form @param {'period' | 'hour' | 'minute'} part @param {string | number} value */
  function setTimePart(form, part, value) {
    const current = form.time || '10:00';
    const [rawHour, rawMinute] = current.split(':').map(Number);
    let hour = Number.isFinite(rawHour) ? rawHour : 10;
    let minute = rawMinute || 0;
    if (part === 'period') {
      const isPm = value === 'PM';
      hour = hour % 12 + (isPm ? 12 : 0);
    } else if (part === 'hour') {
      const isPm = hour >= 12;
      hour = Number(value) % 12 + (isPm ? 12 : 0);
    } else {
      minute = Number(value);
    }
    const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    if (form === editEvent) editEvent = { ...form, time };
    else newEvent = { ...form, time };
  }

  /** @param {string} value */
  function timeParts(value) {
    const [rawHour, rawMinute] = (value || '10:00').split(':').map(Number);
    const hour = rawHour % 12 || 12;
    return { hour, minute: rawMinute, period: rawHour >= 12 ? 'PM' : 'AM' };
  }

  /** @param {string} value */
  function formatDate(value) {
    if (!value) return '';
    const date = new Date(`${value}T12:00:00`);
    return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  /** @param {string} value */
  function formatTime(value) {
    const match = /^([0-9]{2}):([0-9]{2})$/.exec(value || '');
    if (!match) return '';
    const hour = Number(match[1]);
    const minute = match[2];
    const period = hour >= 12 ? 'PM' : 'AM';
    return `${hour % 12 || 12}:${minute} ${period}`;
  }

</script>

{#snippet editorFooter()}
  {#if editorError}<p class="field-error" role="alert">{editorError}</p>{/if}
  <button class="primary" type="submit" form={fieldId} disabled={busy}>{showEdit ? (eventSaving ? 'Saving…' : 'Save changes') : creatingEvent ? 'Creating…' : form.tournament ? 'Publish tournament' : 'Create event'}</button>
{/snippet}

<Sheet footer={editorFooter} disabled={busy} label={showEdit ? 'Edit event' : 'Create event'} closeLabel="Close event form" onClose={() => { showCreate = false; showEdit = false; }} className="event-editor-sheet">
  <div class="sheet-head" data-tour="event-editor"><div><h2>{showEdit ? 'Update your game' : 'Create a game'}</h2></div><button type="button" class="round" disabled={busy} aria-label="Close" onclick={() => { showCreate=false; showEdit=false; }}><Icon name="close" size={20}/></button></div>
  <form id={fieldId} onsubmit={submit} novalidate>
  <div class="form-field"><label for="event-title">Title</label><input id="event-title" aria-invalid={invalid('title')} aria-describedby={invalid('title') ? fieldId + '-title-error' : undefined} maxlength="120" bind:value={form.title} placeholder="e.g. Friday Night Football" onpointerup={focusFormControl} ontouchend={focusFormControl} />{#if invalid('title')}<small class="field-error" id={fieldId + '-title-error'}>{errors.title}</small>{/if}</div>
  <div class="form-field selector-field">
    <span class="field-label">Event type</span>
    <button type="button" class="choice-button" disabled={showEdit} onclick={() => { if (!showEdit) { eventTypeOpen = !eventTypeOpen; eventSportOpen = false; eventGameOpen = false; eventSkillOpen = false; visibilityOpen = false; } }}>
      <span><strong>{form.eventType === 'esports' ? 'Esports' : 'Sport'}</strong><small>{form.eventType === 'esports' ? 'Create a competitive game event' : 'Create a regular sports game'}</small></span><Icon name="chevron" size={17}/>
    </button>
    {#if eventTypeOpen}<div class="choice-popover sport-popover" transition:slide={{ duration: 170 }}><div class="choice-grid">
      <button type="button" class="event-type-choice sport-option" class:selected-choice={form.eventType === 'sport'} onclick={() => setEventType(form, 'sport')}><span>Sport</span><span class="choice-check">{form.eventType === 'sport' ? '✓' : ''}</span></button>
      <button type="button" class="event-type-choice esports-option" class:selected-choice={form.eventType === 'esports'} onclick={() => setEventType(form, 'esports')}><span>Esports</span><span class="choice-check">{form.eventType === 'esports' ? '✓' : ''}</span></button>
    </div></div>{/if}
    {#if showEdit}<small class="form-hint">Event type cannot be changed after creation.</small>{/if}
  </div>

  {#if form.eventType === 'sport'}
    <div class="form-field selector-field"><span class="field-label">Sport</span><button type="button" class="choice-button" onclick={() => { eventSportOpen = !eventSportOpen; eventGameOpen = false; eventTypeOpen = false; eventSkillOpen = false; visibilityOpen = false; }}><span><strong>{form.sport}</strong><small>Choose the sport you are playing</small></span><Icon name="chevron" size={17}/></button>{#if eventSportOpen}<div class="choice-popover sport-popover" transition:slide={{ duration: 170 }}><div class="choice-grid">{#each sports.slice(1) as sport}<button type="button" class="sport-option-color {colorForSport(sport)}" class:selected-choice={form.sport === sport} onclick={() => { if (showEdit) editEvent = { ...form, sport }; else newEvent = { ...form, sport }; eventSportOpen = false; }}><span>{sport}</span><span class="choice-check">{form.sport === sport ? '✓' : ''}</span></button>{/each}</div></div>{/if}</div>
  {:else}
    <div class="form-field selector-field"><span class="field-label">Game</span><button type="button" class="choice-button" aria-disabled={esportsGames.length === 0} data-invalid={invalid('game') || undefined} aria-describedby={invalid('game') ? fieldId + '-game-error' : undefined} onclick={() => { if (!esportsGames.length) return; eventGameOpen = !eventGameOpen; eventSportOpen = false; eventTypeOpen = false; eventSkillOpen = false; visibilityOpen = false; }}><span><strong>{esportsGames.find((game) => game.id === form.gameId)?.name ?? (esportsGames.length ? 'Choose a game' : 'No esports games available')}</strong><small>Choose the esports game you are playing</small></span><Icon name="chevron" size={17}/></button>{#if eventGameOpen}<div class="choice-popover sport-popover" transition:slide={{ duration: 170 }}><div class="choice-grid">{#each esportsGames as game (game.id)}<button type="button" class="esports-game-option" class:selected-choice={form.gameId === game.id} onclick={() => { if (showEdit) editEvent = { ...form, gameId: game.id }; else newEvent = { ...form, gameId: game.id }; eventGameOpen = false; }}><span>{game.name}</span><span class="choice-check">{form.gameId === game.id ? '✓' : ''}</span></button>{/each}</div></div>{/if}{#if invalid('game')}<small class="field-error" id={fieldId + '-game-error'}>{errors.game}</small>{/if}</div>
    <div class="form-field"><label for="event-platform">Platform</label><input id="event-platform" maxlength="80" bind:value={form.platform} placeholder="PC, console, mobile or cross-platform" onpointerup={focusFormControl} ontouchend={focusFormControl} /></div>
    <div class="two">
      <div class="form-field"><label for="event-mode">Game mode</label><input id="event-mode" maxlength="80" bind:value={form.gameMode} placeholder="e.g. 5v5" onpointerup={focusFormControl} ontouchend={focusFormControl} /></div>
    </div>
  {/if}
  <div class="two picker-row">
    <div class="picker-field">
      <span class="picker-label">Date</span>
      <button type="button" class="picker-button" class:placeholder={!form.dateValue} data-invalid={invalid('date') || undefined} aria-describedby={invalid('date') ? fieldId + '-date-error' : undefined} aria-label={form.dateValue ? `Change date, ${formatDate(form.dateValue)}` : 'Set date'} onclick={() => openCalendar(form)}>
        <Icon name="calendar" size={18}/>
        <span class="picker-button-copy"><strong>{form.dateValue ? formatDate(form.dateValue) : 'Set date'}</strong><small>{form.dateValue ? 'Tap to change' : 'Choose a date'}</small></span>
        <Icon name="chevron" size={16}/>
      </button>
      {#if invalid('date')}<small class="field-error" id={fieldId + '-date-error'}>{errors.date}</small>{/if}
    </div>
    <div class="picker-field">
      <span class="picker-label">Time</span>
      <button type="button" class="picker-button" class:placeholder={!form.time} data-invalid={invalid('time') || undefined} aria-describedby={invalid('time') ? fieldId + '-time-error' : undefined} aria-label={form.time ? `Change time, ${formatTime(form.time)}` : 'Set time'} onclick={() => openTimeWheel(form)}>
        <Icon name="clock" size={18}/>
        <span class="picker-button-copy"><strong>{form.time ? formatTime(form.time) : 'Set time'}</strong><small>{form.time ? 'Tap to change' : 'Choose a time'}</small></span>
        <Icon name="chevron" size={16}/>
      </button>
      {#if invalid('time')}<small class="field-error" id={fieldId + '-time-error'}>{errors.time}</small>{/if}
    </div>
  </div>

  {#if calendarOpen}
    <div class="picker-popover calendar-popover" transition:slide={{ duration: 190 }}>
      <div class="calendar-head">
        <button type="button" class="calendar-nav" aria-label="Previous month" onclick={() => moveCalendar(-1)}><Icon name="back" size={17}/></button>
        <strong>{calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</strong>
        <button type="button" class="calendar-nav" aria-label="Next month" onclick={() => moveCalendar(1)}><Icon name="chevron" size={17}/></button>
      </div>
      <div class="weekdays">{#each ['S','M','T','W','T','F','S'] as day}<span>{day}</span>{/each}</div>
      <div class="calendar-grid">
        {#each calendarDays as cell}
          {#if cell}
            <button type="button" class:selected={form.dateValue === cell.value} class:disabled={isPastDate(cell.value)} disabled={isPastDate(cell.value)} onclick={() => chooseDate(form, cell.value)}>{cell.day}</button>
          {:else}
            <span></span>
          {/if}
        {/each}
      </div>
    </div>
  {/if}

  {#if timeWheelOpen}
    {@const parts = timeParts(form.time)}
    <div class="picker-popover time-popover" transition:slide={{ duration: 190 }}>
      <div class="time-wheel">
        <div class="wheel-column period-wheel" bind:this={periodWheel} onscroll={(event) => handleWheelScroll(form, 'period', event)}>
          <div class="wheel-spacer"></div>
          {#each ['AM','PM'] as period}
            <button type="button" class:active-wheel={parts.period === period} onclick={() => { setTimePart(form, 'period', period); scrollWheelTo(periodWheel, period === 'PM' ? 1 : 0); }}>{period}</button>
          {/each}
          <div class="wheel-spacer"></div>
        </div>
        <div class="wheel-column" bind:this={hourWheel} onscroll={(event) => handleWheelScroll(form, 'hour', event)}>
          <div class="wheel-spacer"></div>
          {#each Array(12) as _, index}
            {@const hour = index + 1}
            <button type="button" class:active-wheel={parts.hour === hour} onclick={() => { setTimePart(form, 'hour', hour); scrollWheelTo(hourWheel, index); }}>{String(hour).padStart(2, '0')}</button>
          {/each}
          <div class="wheel-spacer"></div>
        </div>
        <div class="wheel-column" bind:this={minuteWheel} onscroll={(event) => handleWheelScroll(form, 'minute', event)}>
          <div class="wheel-spacer"></div>
          {#each Array(12) as _, index}
            {@const minute = index * 5}
            <button type="button" class:active-wheel={parts.minute === minute} onclick={() => { setTimePart(form, 'minute', minute); scrollWheelTo(minuteWheel, index); }}>{String(minute).padStart(2, '0')}</button>
          {/each}
          <div class="wheel-spacer"></div>
        </div>
        <div class="wheel-fade top"></div><div class="wheel-fade bottom"></div><div class="wheel-selection"></div>
      </div>
      <button type="button" class="wheel-done" onclick={() => timeWheelOpen = false}>Done · {formatTime(form.time || '10:00')}</button>
    </div>
  {/if}
  <div class="form-field"><label for="event-location">Location</label><input id="event-location" aria-invalid={invalid('location')} aria-describedby={invalid('location') ? fieldId + '-location-error' : undefined} maxlength="200" bind:value={form.location} placeholder="Court, park or arena" onpointerup={focusFormControl} ontouchend={focusFormControl} />{#if invalid('location')}<small class="field-error" id={fieldId + '-location-error'}>{errors.location}</small>{/if}</div>
  <div class="capacity-row">
    <div class="form-field"><label for="event-capacity">Players</label><input id="event-capacity" type="number" min={minimumCapacity} max={capacityLimit} aria-invalid={invalid('capacity')} aria-describedby={invalid('capacity') ? fieldId + '-capacity-error' : undefined} bind:value={form.capacity} onpointerup={focusFormControl} ontouchend={focusFormControl} />{#if invalid('capacity')}<small class="field-error" id={fieldId + '-capacity-error'}>{errors.capacity}</small>{/if}</div>
    {#if !showEdit && form.eventType === 'sport'}
      <div class="form-field">
        <span class="field-label">Format</span>
        <button class="tournament-switch" class:enabled={form.tournament} type="button" role="switch"
          aria-checked={Boolean(form.tournament)} onclick={() => newEvent = { ...form, tournament: !form.tournament }}>Tournament
          <span aria-hidden="true">{form.tournament ? '✓' : '○'}</span>
        </button>
      </div>
    {/if}
  </div>
  {#if form.tournament && !showEdit}
    <div class="form-field tournament-options">
      <strong>Singles knockout</strong>
      <label><input type="checkbox" checked={form.hostPlays !== false}
        onchange={(event) => newEvent = { ...form, hostPlays: event.currentTarget.checked }} /> I’m playing</label>
    </div>
  {/if}
  <details class="editor-options">
  <summary>Event options</summary>
  <div class="form-field selector-field"><span class="field-label">Visibility</span><button type="button" class="choice-button" onclick={() => { eventSkillOpen = false; eventSportOpen = false; visibilityOpen = !visibilityOpen; }}><span><strong>{form.visibility}</strong><small>{form.visibility === 'Public' ? 'Anyone can find and join' : 'People request access to join'}</small></span><Icon name="chevron" size={17}/></button>{#if visibilityOpen}<div class="choice-popover visibility-popover" transition:slide={{ duration: 170 }}><div class="choice-list">{#each ['Public','Private'] as visibility}<button type="button" class:selected-choice={form.visibility === visibility} onclick={() => { if (showEdit) editEvent = { ...form, visibility }; else newEvent = { ...form, visibility }; visibilityOpen = false; }}><span class="choice-option-icon">{visibility === 'Public' ? 'P' : 'R'}</span><span class="choice-option-copy"><strong>{visibility}</strong><small>{visibility === 'Public' ? 'Anyone can find and join' : 'Only people you approve can join'}</small></span><span class="choice-check">{form.visibility === visibility ? '✓' : ''}</span></button>{/each}</div></div>{/if}</div>
  <div class="form-field selector-field"><span class="field-label">Skill level</span><button type="button" class="choice-button" onclick={() => { eventSkillOpen = !eventSkillOpen; eventSportOpen = false; eventGameOpen = false; eventTypeOpen = false; visibilityOpen = false; }}><span><strong>{form.skill}</strong><small>Set the level expected for this game</small></span><Icon name="chevron" size={17}/></button>{#if eventSkillOpen}<div class="choice-popover skill-popover" transition:slide={{ duration: 170 }}><div class="choice-list skill-option-list">{#each skillLevels as level}<button type="button" class:selected-choice={form.skill === level} onclick={() => { if (showEdit) editEvent = { ...form, skill: level }; else newEvent = { ...form, skill: level }; eventSkillOpen = false; }}><span class="choice-option-icon">{skillLevels.indexOf(level) + 1}</span><span class="choice-option-copy"><strong>{level}</strong><small>{level === 'Beginner' ? 'New to the sport or game' : level === 'Amateur' ? 'Some experience and basic confidence' : level === 'Intermediate' ? 'Comfortable playing full games' : level === 'Seasoned' ? 'Strong, experienced player' : 'High-level competitive player'}</small></span><span class="choice-check">{form.skill === level ? '✓' : ''}</span></button>{/each}</div></div>{/if}</div>
  <div class="form-field"><label for="event-description">Description</label><textarea id="event-description" maxlength="2000" bind:value={form.description} placeholder="Anything players should know?" rows="3" onpointerup={focusFormControl} ontouchend={focusFormControl}></textarea></div>
  </details>
  </form>
</Sheet>

<style>
  .field-error{color:#9e302f;font:800 13px Nunito,Arial,sans-serif;margin:4px 0}
  .editor-options summary{min-height:44px;padding:10px 0;font-weight:900;cursor:pointer}
  :global(.app-shell .event-editor-sheet .sheet-footer .primary){position:static;margin:0;box-shadow:-3px 4px #a1a2a4}
  .capacity-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,118px),1fr));gap:8px}
  .tournament-switch,.tournament-options{border:2px solid #171717;border-radius:14px;background:#fff;padding:8px 9px}
  .tournament-switch{width:100%;display:flex;justify-content:space-between;align-items:center;gap:5px;min-height:44px;font:800 12px Quicksand,Arial,sans-serif}
  .tournament-switch.enabled,.tournament-options{background:#e9e5ff}
  .tournament-options label{display:flex;align-items:center;min-height:44px;gap:8px}
  .tournament-options input{width:18px;height:18px;accent-color:#403477}
</style>
