import { supabase } from '#lib/supabase/client.js';
import { normalizeProfileHandle } from './profile-handle.js';
export { normalizeProfileHandle };

/**
 * @typedef {{
 *   name: string,
 *   handle: string,
 *   bio: string,
 *   sports: string[],
 *   skills: string[],
 *   phone: string,
 *   sportsSetupComplete?: boolean,
 *   settings: {
 *     showContact: boolean,
 *     eventNotifications: boolean,
 *     friendNotifications: boolean,
 *     ratingNotifications: boolean
 *   }
 * }} UserProfile
 */

export const DEFAULT_PROFILE = {
  name: 'Player',
  handle: '@player',
  bio: 'Always down for a game.',
  sports: [],
  skills: [],
  phone: '',
  settings: {
    showContact: false,
    eventNotifications: true,
    friendNotifications: true,
    ratingNotifications: true
  }
};

/**
 * Load only the public-facing fields for another player's profile.
 * Contact information and notification settings intentionally stay out of
 * this function so callers cannot accidentally treat private profile data as
 * public profile data.
 * @param {string} userId
 * @returns {Promise<{name:string,handle:string,bio:string,sports:string[],skills:string[],phone?:string}|null>}
 */
export async function loadPublicProfile(userId) {
  const [profileResult, sportsResult, contactResult] = await Promise.all([
    supabase
      .from('profiles')
      .select('display_name, handle, bio')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('profile_sports')
      .select('sport_id, skill_level_code')
      .eq('profile_id', userId),
    supabase.rpc('get_visible_profile_contact', { target_user: userId })
  ]);

  const firstError = profileResult.error ?? sportsResult.error ?? contactResult.error;
  if (firstError) throw firstError;
  if (!profileResult.data) return null;

  const profileSports = sportsResult.data ?? [];
  const sportIds = [...new Set(profileSports.map((row) => row.sport_id))];
  const skillCodes = [...new Set(profileSports.map((row) => row.skill_level_code))];

  /** @type {{ id: string, name: string }[]} */
  let sportRows = [];
  /** @type {{ code: string, name: string }[]} */
  let skillRows = [];

  if (sportIds.length) {
    const { data, error } = await supabase.from('sports').select('id, name').in('id', sportIds);
    if (error) throw error;
    sportRows = data ?? [];
  }

  if (skillCodes.length) {
    const { data, error } = await supabase.from('skill_levels').select('code, name').in('code', skillCodes);
    if (error) throw error;
    skillRows = data ?? [];
  }

  const sportNameById = new Map(sportRows.map((row) => [row.id, row.name]));
  const skillNameByCode = new Map(skillRows.map((row) => [row.code, row.name]));
  const sports = [];
  const skills = [];

  for (const row of profileSports) {
    const sportName = sportNameById.get(row.sport_id);
    if (!sportName) continue;
    sports.push(sportName);
    skills.push(skillNameByCode.get(row.skill_level_code) ?? 'Intermediate');
  }

  return {
    name: profileResult.data.display_name ?? 'Player',
    handle: profileResult.data.handle ?? '@player',
    bio: profileResult.data.bio ?? 'Always down for a game.',
    sports,
    skills,
    phone: contactResult.data ?? ''
  };
}

/** @param {string} userId @returns {Promise<UserProfile | null>} */
export async function loadUserProfile(userId) {
  const [profileResult, sportsResult, preferencesResult, contactResult] = await Promise.all([
    supabase
      .from('profiles')
      .select('display_name, handle, bio')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('profile_sports')
      .select('sport_id, skill_level_code')
      .eq('profile_id', userId),
    supabase
      .from('notification_preferences')
      .select('event_updates, friend_updates, rating_reminders')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.rpc('get_own_contact_profile')
  ]);

  const firstError = profileResult.error ?? sportsResult.error ?? preferencesResult.error ?? contactResult.error;
  if (firstError) throw firstError;
  if (!profileResult.data) return null;

  const profileSports = sportsResult.data ?? [];
  const sportIds = profileSports.map((row) => row.sport_id);
  const skillCodes = profileSports.map((row) => row.skill_level_code);

  /** @type {{ id: string, name: string }[]} */
  let sportRows = [];
  /** @type {{ code: string, name: string }[]} */
  let skillRows = [];

  if (sportIds.length) {
    const { data, error } = await supabase.from('sports').select('id, name').in('id', sportIds);
    if (error) throw error;
    sportRows = data ?? [];
  }

  if (skillCodes.length) {
    const { data, error } = await supabase.from('skill_levels').select('code, name').in('code', skillCodes);
    if (error) throw error;
    skillRows = data ?? [];
  }

  const sportNameById = new Map(sportRows.map((row) => [row.id, row.name]));
  const skillNameByCode = new Map(skillRows.map((row) => [row.code, row.name]));
  const sportNames = [];
  const skillNames = [];

  for (const row of profileSports) {
    const sportName = sportNameById.get(row.sport_id);
    if (!sportName) continue;
    sportNames.push(sportName);
    skillNames.push(skillNameByCode.get(row.skill_level_code) ?? 'Intermediate');
  }

  const notificationPreferences = preferencesResult.data;
  return {
    name: profileResult.data.display_name ?? 'Player',
    handle: profileResult.data.handle ?? '@player',
    bio: profileResult.data.bio ?? 'Always down for a game.',
    sports: sportNames,
    skills: skillNames,
    phone: contactResult.data?.phone ?? '',
    sportsSetupComplete: contactResult.data?.sports_setup_complete ?? profileSports.length > 0,
    settings: {
      showContact: contactResult.data?.contact_visibility !== 'nobody',
      eventNotifications: notificationPreferences?.event_updates ?? true,
      friendNotifications: notificationPreferences?.friend_updates ?? true,
      ratingNotifications: notificationPreferences?.rating_reminders ?? true
    }
  };
}

/** @param {string} userId @param {{name:string,handle:string,bio:string}} values */
export async function saveProfileBasics(userId, values) {
  let handle;
  try {
    handle = normalizeProfileHandle(values.handle);
  } catch (error) {
    return { error };
  }

  if (handle) {
    const { data: conflictingProfile, error: handleLookupError } = await supabase
      .from('profiles')
      .select('id')
      .eq('handle', handle)
      .neq('id', userId)
      .maybeSingle();

    if (handleLookupError) return { error: handleLookupError };
    if (conflictingProfile) return { error: new Error('That handle is already taken.') };
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({
      display_name: values.name,
      handle,
      bio: values.bio
    })
    .eq('id', userId)
    .select('id')
    .maybeSingle();

  if (error) return { error };
  if (!data) return { error: new Error('Your profile could not be found. Refresh the app and sign in again.') };
  return { error: null, handle };
}

/** @param {string[]} sports @param {Record<string,string>} skills */
function sportPreferences(sports, skills) {
  return sports.map((sport) => ({ sport, skill: skills[sport] ?? 'Intermediate' }));
}

/** @param {string[]} sports @param {Record<string,string>} skills */
export async function saveProfileSports(sports, skills) {
  const { error } = await supabase.rpc('save_profile_sports', {
    p_preferences: sportPreferences(sports, skills)
  });
  return { error };
}

/** @param {string[]} sports @param {Record<string,string>} skills */
export async function completeOnboarding(sports, skills) {
  const { error } = await supabase.rpc('complete_onboarding', {
    p_preferences: sportPreferences(sports, skills)
  });
  return { error };
}

/**
 * Save notification preferences and contact visibility in one database
 * transaction. The database derives the target user from auth.uid().
 * @param {{eventNotifications:boolean,friendNotifications:boolean,ratingNotifications:boolean,showContact:boolean}} values
 * @returns {Promise<{error: Error | null}>}
 */
export async function saveUserSettings(values) {
  const { error } = await supabase.rpc('save_user_settings', {
    p_event_updates: values.eventNotifications,
    p_friend_updates: values.friendNotifications,
    p_rating_reminders: values.ratingNotifications,
    p_contact_visible: values.showContact
  });

  return { error };
}

/** @param {string} userId @param {{phone?:string,contactVisible?:boolean}} values */
export async function saveAccountProfile(userId, values) {
  const payload = {
    ...(values.phone !== undefined ? { phone: values.phone } : {}),
    ...(values.contactVisible !== undefined
      ? { contact_visibility: values.contactVisible ? 'friends' : 'nobody' }
      : {})
  };
  const { data, error } = await supabase.from('profiles').update(payload).eq('id', userId).select('id').maybeSingle();
  return error ?? (data ? null : new Error('Your profile could not be found. Refresh the app and sign in again.'));
}
