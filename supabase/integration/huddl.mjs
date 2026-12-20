import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { redeemRecoveryLink } from '../../src/lib/auth/recovery.js';

const { HUDDL_TEST_URL: url, HUDDL_TEST_KEY: key, HUDDL_TEST_ADMIN_KEY: adminKey, HUDDL_TEST_MAIL_URL: mail } = process.env;
const loopback = (value) => value && ['127.0.0.1', 'localhost'].includes(new URL(value).hostname);
assert.ok(loopback(url) && loopback(mail) && key && adminKey, 'Provide isolated local Supabase, Mailpit and test keys');
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'pkce' } };
const admin = createClient(url, adminKey, options);
const anonymous = createClient(url, key, options);
const password = 'Synthetic-test-password-42';

function result({ data, error }) {
  assert.ifError(error);
  return data;
}

async function syntheticUser() {
  const email = `huddl-${randomUUID()}@example.com`;
  const { user } = result(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
  const client = createClient(url, key, options);
  const signIn = result(await client.auth.signInWithPassword({ email, password }));
  await client.realtime.setAuth(signIn.session.access_token);
  return { id: user.id, email, client };
}

async function waitFor(check, description) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await delay(100);
  }
  assert.fail(description);
}

async function subscribe(client, eventId, messages) {
  const channel = client.channel(`test-${randomUUID()}`).on('postgres_changes', {
    event: 'INSERT', schema: 'public', table: 'event_messages', filter: `event_id=eq.${eventId}`
  }, (payload) => messages.push(payload.new));
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Realtime subscription did not report readiness')), 18000);
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        clearTimeout(timer);
        resolve();
      } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
        clearTimeout(timer);
        reject(new Error('Realtime subscription: ' + status));
      }
    }, 12000);
  });
}

test('authenticated API enforces membership privacy, sender identity and concurrent writes', { timeout: 120000 }, async (t) => {
  const [host, participant, outsider] = await Promise.all([syntheticUser(), syntheticUser(), syntheticUser()]);
  t.diagnostic('Three synthetic accounts signed in');
  try {
    const sport = result(await host.client.from('sports').select('id').eq('name', 'Football').single());
    const fields = {
      p_title: 'Local test event',
      p_description: 'Private description',
      p_starts_at: new Date(Date.now() + 3600000).toISOString(),
      p_location_name: 'Private venue',
      p_capacity: 2, p_sport_id: sport.id, p_skill_level_code: 'intermediate'
    };
    assert.ok((await anonymous.rpc('get_discoverable_events')).error);
    assert.ok((await outsider.client.from('profiles').select('phone').eq('id', host.id)).error);
    assert.deepEqual(result(await outsider.client.from('profiles').update({ display_name: 'Another name' }).eq('id', host.id).select('id')), []);

    t.diagnostic('Anonymous and cross-account access checks finished');
    const eventId = result(await host.client.rpc('create_sport_event', { ...fields, p_visibility: 'private' }));
    assert.ok((await outsider.client.rpc('update_sport_event', {
      ...fields, p_event_id: eventId, p_visibility: 'private'
    })).error);
    assert.ok((await outsider.client.rpc('join_event', { p_event_id: eventId })).error);
    assert.ok((await outsider.client.rpc('send_event_message', { p_event_id: eventId, p_body: 'Test' })).error);
    const sameStart = { p_from: fields.p_starts_at, p_to: new Date(Date.parse(fields.p_starts_at) + 1).toISOString() };
    const preview = result(await outsider.client.rpc('get_discoverable_events_page', sameStart)).find((event) => event.id === eventId);
    assert.ok(preview, 'Private event has a preview at its exact start time');
    assert.equal(preview.host_id, null);
    assert.equal(preview.location_name, null);
    assert.equal(preview.description, null);
    assert.equal(preview.member_count, null);
    assert.equal(preview.capacity, null);
    assert.equal(preview.title, 'Private game');
    assert.equal(preview.event_type_code, 'private');

    assert.equal(result(await participant.client.rpc('request_event_join', { p_event_id: eventId })), 'requested');
    const request = result(await host.client.from('event_join_requests').select('id').eq('event_id', eventId).single());
    assert.ok((await participant.client.rpc('decide_event_join_request', { p_request_id: request.id, p_accept: true })).error);
    assert.equal(result(await host.client.rpc('decide_event_join_request', { p_request_id: request.id, p_accept: true })), 'accepted');
    const visible = result(await participant.client.rpc('get_my_events')).find((event) => event.id === eventId);
    assert.equal(visible.location_name, fields.p_location_name);
    assert.equal(visible.title, fields.p_title);

    t.diagnostic('Private event membership checks finished');
    const notification = result(await participant.client.from('notifications').select('id, read').eq('event_id', eventId).single());
    assert.equal(notification.read, false);
    assert.ok((await participant.client.from('notifications').update({ message: 'Changed' }).eq('id', notification.id)).error);
    assert.deepEqual(result(await outsider.client.from('notifications').update({ read: true }).eq('id', notification.id).select('id')), []);
    assert.equal(result(await participant.client.from('notifications').update({ read: true }).eq('id', notification.id).select('read').single()).read, true);

    const game = result(await host.client.from('esports_games').select('id').eq('enabled', true).limit(1).single());
    const { p_sport_id: unusedSport, ...commonFields } = fields;
    const esportsFields = {
      ...commonFields, p_title: 'Private esports fixture', p_visibility: 'private',
      p_game_id: game.id, p_platform: 'Private platform', p_game_mode: 'Private game mode'
    };
    const esportsId = result(await host.client.rpc('create_esports_event', esportsFields));
    const esportsPreview = result(await outsider.client.rpc('get_event_esports_previews', { p_event_ids: [esportsId] }));
    assert.deepEqual(esportsPreview, []);
    result(await host.client.rpc('update_esports_event', { ...esportsFields, p_event_id: esportsId, p_game_mode: 'Updated mode' }));
    const [hostEsports] = result(await host.client.rpc('get_event_esports_previews', { p_event_ids: [esportsId] }));
    assert.equal(hostEsports.game_mode, 'Updated mode');
    assert.equal(result(await outsider.client.rpc('request_event_join', { p_event_id: esportsId })), 'requested');
    const declined = result(await host.client.from('event_join_requests').select('id').eq('event_id', esportsId).single());
    assert.equal(result(await host.client.rpc('decide_event_join_request', { p_request_id: declined.id, p_accept: false })), 'declined');
    const decisionNotice = result(await outsider.client.from('notifications').select('message')
      .eq('event_id', esportsId).eq('type', 'event_join_request_declined').single());
    assert.equal(decisionNotice.message, 'Your request to join a private game was declined.');
    assert.match((await outsider.client.rpc('request_event_join', { p_event_id: esportsId })).error?.message ?? '', /Please wait/);

    result(await host.client.from('profiles').update({ phone: '555-0100', contact_visibility: 'friends' }).eq('id', host.id));
    assert.equal(result(await participant.client.rpc('get_visible_profile_contact', { target_user: host.id })), null);
    assert.equal(result(await host.client.rpc('send_friend_request', { p_receiver_id: participant.id })), 'sent');
    const friendship = result(await participant.client.from('friend_requests').select('id').eq('sender_id', host.id).single());
    assert.ok((await host.client.rpc('respond_friend_request', { p_request_id: friendship.id, p_accept: true })).error);
    assert.equal(result(await participant.client.rpc('respond_friend_request', { p_request_id: friendship.id, p_accept: true })), 'accepted');
    assert.equal(result(await participant.client.rpc('get_visible_profile_contact', { target_user: host.id })), '555-0100');

    const publicEvent = result(await host.client.rpc('create_sport_event', { ...fields, p_title: 'Concurrent join', p_visibility: 'public' }));
    const joins = await Promise.all([participant, outsider].map(({ client }) => client.rpc('join_event', { p_event_id: publicEvent })));
    assert.deepEqual(joins.map(result).sort(), ['full', 'joined']);
    assert.equal(result(await host.client.from('event_members').select('user_id').eq('event_id', publicEvent)).length, 2);

    const titlePrefix = 'Pagination fixture ' + randomUUID();
    for (let i = 0; i < 31; i++) {
      result(await host.client.rpc('create_sport_event', {
        ...fields, p_title: titlePrefix + ' ' + i, p_visibility: 'public'
      }));
    }
    const filters = { p_search: titlePrefix, p_sport: 'Football' };
    const pageOne = result(await outsider.client.rpc('get_discoverable_events_page', filters));
    assert.equal(pageOne.length, 30);
    const last = pageOne.at(-1);
    const pageTwo = result(await outsider.client.rpc('get_discoverable_events_page', {
      ...filters, p_after_starts_at: last.starts_at, p_after_id: last.id
    }));
    assert.equal(pageTwo.length, 1);
    assert.equal(new Set([...pageOne, ...pageTwo].map(row => row.id)).size, 31);

    t.diagnostic('Notification and concurrent join checks finished');
    const choices = [
      [{ sport: 'Football', skill: 'Intermediate' }],
      [{ sport: 'Tennis', skill: 'Beginner' }]
    ];
    (await Promise.all(choices.map((selection) => host.client.rpc('save_profile_sports', { p_preferences: selection })))).forEach(result);
    const rows = result(await host.client.from('profile_sports').select('sports(name)').eq('profile_id', host.id));
    assert.equal(rows.length, 1);
    assert.ok(['Football', 'Tennis'].includes(rows[0].sports.name));
    assert.ok((await outsider.client.from('profile_sports').delete().eq('profile_id', host.id)).error);
    await t.test('private chat changes reach the member and remain hidden from the outsider', async () => {
      const messageEvents = [];
      const outsiderEvents = [];
      await Promise.all([subscribe(participant.client, eventId, messageEvents), subscribe(outsider.client, eventId, outsiderEvents)]);
      // Channel acknowledgement may precede the local replication worker.
      await waitFor(async () => {
        if (messageEvents.length) return true;
        result(await host.client.rpc('send_event_message', { p_event_id: eventId, p_body: 'Chat readiness fixture' }));
        await delay(1000);
        return messageEvents.length > 0;
      }, 'The local replication worker did not deliver its readiness fixture');
      const messageId = result(await host.client.rpc('send_event_message', { p_event_id: eventId, p_body: 'Test message' }));
      const delivered = await waitFor(() => messageEvents.find((event) => event.id === messageId), 'Accepted member did not receive the chat change');
      assert.equal(delivered.sender_id, host.id);
      const secondId = result(await host.client.rpc('send_event_message', { p_event_id: eventId, p_body: 'Second message' }));
      await waitFor(() => messageEvents.some(event => event.id === secondId), 'Second chat message did not arrive');
      assert.deepEqual(outsiderEvents, []);
      assert.deepEqual(result(await outsider.client.from('event_messages').select('id').eq('event_id', eventId)), []);
    });
  } finally {
    await Promise.all([host, participant, outsider].map(({ client }) => client.removeAllChannels()));
  }
});

test('public email, phone and anonymous creation are rejected', { timeout: 30000 }, async () => {
  const email = `blocked-${randomUUID()}@example.com`;
  const emailAttempt = await anonymous.auth.signUp({
    email, password, options: { data: { provider: 'google', app_metadata: { provider: 'google' } } }
  });
  assert.equal(emailAttempt.error?.status, 403);
  assert.match(emailAttempt.error.message, /Use Google to create a Huddl account/);
  assert.equal(emailAttempt.data.user, null);

  const otpAttempt = await anonymous.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  assert.equal(otpAttempt.error?.status, 403);
  assert.match(otpAttempt.error.message, /Use Google to create a Huddl account/);
  assert.equal((await anonymous.auth.signUp({ phone: '+12025550129', password })).error?.code, 'phone_provider_disabled');
  assert.equal((await anonymous.auth.signInAnonymously()).error?.code, 'anonymous_provider_disabled');
});

async function recoveryCallback(recipient) {
  const entry = await waitFor(async () => {
    const response = await fetch(new URL('/api/v1/search?query=' + encodeURIComponent('to:' + recipient), mail));
    assert.ok(response.ok);
    return (await response.json()).messages?.find((message) => /reset/i.test(message.Subject));
  }, 'Expected email did not arrive in Mailpit');
  const message = await (await fetch(new URL('/api/v1/message/' + entry.ID, mail))).json();
  const html = (message.HTML ?? '') + (message.Text ?? '');
  const verification = html.match(/https?:\/\/[^\s"<>]+\/auth\/v1\/verify\?[^\s"<>]+/i)?.[0];
  assert.ok(verification, 'Email is missing its verification link');
  const link = new URL(verification.replaceAll('&amp;', '&'));
  assert.ok(loopback(link.href), 'Email link must point at the local Auth service');
  const response = await fetch(link, { redirect: 'manual' });
  const callback = response.headers.get('location');
  assert.ok(callback && loopback(callback), 'Auth did not redirect to the local callback');
  return new URL(callback);
}

test('legacy login, logout and single-use PKCE recovery still work', { timeout: 60000 }, async () => {
  const { id, email, client } = await syntheticUser();
  const redirect = 'http://127.0.0.1:5193';
  assert.equal(result(await client.auth.getSession()).session.user.id, id);
  result(await client.auth.signOut());
  assert.equal(result(await client.auth.getSession()).session, null);

  const unrelated = await syntheticUser();
  assert.equal(await redeemRecoveryLink(unrelated.client.auth, new URL(redirect + '/reset-password?error_code=otp_expired')), null);
  assert.equal(result(await unrelated.client.auth.getSession()).session.user.id, unrelated.id);

  result(await client.auth.resetPasswordForEmail(email, { redirectTo: redirect + '/reset-password' }));
  const recovery = await recoveryCallback(email);
  const recovered = await redeemRecoveryLink(client.auth, recovery);
  assert.equal(recovered?.user.id, id);
  assert.equal(await redeemRecoveryLink(client.auth, recovery), null);
  const weakPassword = await client.auth.updateUser({ password: 'Short-test9' });
  assert.equal(weakPassword.error?.code, 'weak_password');
  const newPassword = password + '-updated';
  result(await client.auth.updateUser({ password: newPassword }));
  result(await client.auth.signOut());
  assert.ok((await client.auth.signInWithPassword({ email, password })).error);
  assert.equal(result(await client.auth.signInWithPassword({ email, password: newPassword })).user.id, id);
});
