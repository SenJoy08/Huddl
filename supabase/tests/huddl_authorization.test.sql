begin;

create extension if not exists pgtap with schema extensions;
select no_plan();

create function public.huddl_test_future_grant() returns integer language sql as 'select 1';
select ok(not has_function_privilege('anon', 'public.huddl_test_future_grant()', 'execute'),
  'Future functions require an explicit anonymous grant');
select ok(not has_function_privilege('authenticated', 'public.huddl_test_future_grant()', 'execute'),
  'Future functions require an explicit authenticated grant');
select ok(not has_column_privilege('authenticated', 'public.events', 'title', 'select'),
  'Direct event title reads are disabled');
select ok(not has_column_privilege('authenticated', 'public.events', 'capacity', 'select'),
  'Direct event capacity reads are disabled');

insert into auth.users (id, email)
values ('10000000-0000-0000-0000-000000000001', 'host@example.test'),
       ('10000000-0000-0000-0000-000000000002', 'participant@example.test'),
       ('10000000-0000-0000-0000-000000000003', 'outsider@example.test');

select ok(not has_table_privilege('anon', 'public.events', 'select'), 'Anonymous users lack event table access');
select ok(not has_function_privilege('anon', 'public.get_discoverable_events()', 'execute'), 'Discovery requires authentication');
select ok(not has_function_privilege('anon', 'public.save_profile_sports(jsonb)', 'execute'), 'Sports replacement requires authentication');
select ok(has_column_privilege('authenticated', 'public.notifications', 'read', 'update'), 'Recipients can update read state');
select ok(not has_column_privilege('authenticated', 'public.notifications', 'message', 'update'), 'Notification content is protected');
select ok(not has_any_column_privilege('authenticated', 'public.events', 'insert,update'), 'Events must be written through RPCs');
select ok(not has_any_column_privilege('authenticated', 'public.profile_sports', 'insert,update'), 'Sports writes must use the RPC');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'phone', 'select'), 'Phone is inaccessible as a table column');
select ok(not has_column_privilege('authenticated', 'public.events', 'host_id', 'select'), 'Host ID is inaccessible as a table column');
select ok(not has_table_privilege('authenticated', 'public.sports', 'update'), 'Sports catalog is read-only');
select ok(not has_table_privilege('authenticated', 'public.ratings', 'insert'), 'Ratings must be written through RPCs');
select ok(not has_table_privilege('authenticated', 'public.friendships', 'insert'), 'Friendship approvals must use RPCs');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';
select throws_ok($$update public.profiles set display_name = '   ' where id = (select auth.uid())$$,
  '23514', 'Display name must contain 1 to 120 characters', 'Profile writes require a nonblank name');
select throws_ok($$update public.profiles set bio = repeat('a', 1001) where id = (select auth.uid())$$,
  '23514', 'Bio must be 1000 characters or fewer', 'Profile bio length is enforced');
select lives_ok($$update public.profiles set display_name = 'Review Search Fixture' where id =
  '10000000-0000-0000-0000-000000000001'$$, 'Valid profile text can still be saved');
select throws_ok($$select public.create_sport_event(
  repeat('a', 121), null, now() + interval '1 day', 'Local field', 3, 'public',
  (select id from public.sports where name = 'Football'), 'intermediate')$$,
  '23514', 'Event title must contain 1 to 120 characters', 'Event title length is enforced');

select lives_ok($$select public.complete_onboarding('[{"sport":"Football","skill":"Intermediate"}]')$$, 'Host finishes onboarding');
select is((select count(*)::integer from public.profile_sports where profile_id = auth.uid()), 1, 'Initial sport saved');
select set_config('test.original_sport', (
  select ctid::text from public.profile_sports where profile_id = auth.uid()
), true);
select public.save_profile_sports('[{"sport":"Football","skill":"Intermediate"}]');
select is((select ctid::text from public.profile_sports where profile_id = auth.uid()), current_setting('test.original_sport'), 'Unchanged sport row retained');
select public.save_profile_sports('[{"sport":"Football","skill":"Beginner"},{"sport":"Tennis","skill":"Amateur"}]');
select results_eq(
  $$select s.name, p.skill_level_code from public.profile_sports p join public.sports s on s.id = p.sport_id
    where p.profile_id = auth.uid() order by s.name$$,
  $$values ('Football', 'beginner'), ('Tennis', 'amateur')$$,
  'Selected sports are inserted and changed skills updated'
);
select throws_ok(
  $$select public.save_profile_sports('[{"sport":"Football","skill":"Beginner"},{"sport":"Football","skill":"Amateur"}]')$$,
  '22023', 'Choose valid sports and skill levels without duplicates', 'Duplicate sport rejected'
);
select throws_ok(
  $$select public.save_profile_sports('[{"sport":"Football","skill":"Invalid"}]')$$,
  '22023', 'Choose valid sports and skill levels without duplicates', 'Invalid skill rejected'
);
select throws_ok(
  $$select public.save_profile_sports('[{"sport":"Unknown","skill":"Beginner"}]')$$,
  '22023', 'Choose valid sports and skill levels without duplicates', 'Invalid sport rejected'
);
select throws_ok(
  $$select public.save_profile_sports('null')$$,
  '22023', 'Sports preferences must be an array', 'Null rejected'
);
select is((select count(*)::integer from public.profile_sports where profile_id = auth.uid()), 2, 'Invalid saves preserve existing selection');

reset role;
create function pg_temp.fail_preference_delete() returns trigger language plpgsql as $$
begin
  raise exception 'Simulated preference cleanup failure';
end;
$$;
create trigger fail_preference_delete before delete on public.profile_sports
for each row execute function pg_temp.fail_preference_delete();

set local role authenticated;
select throws_ok(
  $$select public.save_profile_sports('[{"sport":"Tennis","skill":"Professional"}]')$$,
  'P0001', 'Simulated preference cleanup failure', 'Late failure aborts an otherwise valid replacement'
);
select results_eq(
  $$select s.name, p.skill_level_code from public.profile_sports p join public.sports s on s.id = p.sport_id
    where p.profile_id = auth.uid() order by s.name$$,
  $$values ('Football', 'beginner'), ('Tennis', 'amateur')$$,
  'Late failure rolled back the updated skill and retained the original selection'
);

reset role;
drop trigger fail_preference_delete on public.profile_sports;
set local role authenticated;
select public.save_profile_sports('[{"sport":"Tennis","skill":"Amateur"}]');
select is((select count(*)::integer from public.profile_sports where profile_id = auth.uid()), 1, 'Deselected sport removed');
select public.save_profile_sports('[]');
select is((select count(*)::integer from public.profile_sports where profile_id = auth.uid()), 0, 'Empty selection clears sports');
select is(public.get_own_contact_profile() ->> 'sports_setup_complete', 'true', 'Clearing sports preserves onboarding completion');

select set_config('test.event', public.create_sport_event(
  'Private football', 'Private description', now() + interval '1 day', 'Private venue', 2, 'private',
  (select id from public.sports where name = 'Football'), 'intermediate'
)::text, true);
select is((select count(*)::integer from public.event_members where event_id = current_setting('test.event')::uuid), 1, 'Host can read own event membership');
select lives_ok($$select public.update_sport_event(
  current_setting('test.event')::uuid, 'Private football', 'Private description', now() + interval '1 day',
  'Private venue', 2, 'private', (select id from public.sports where name = 'Football'), 'intermediate'
)$$, 'Host can edit through the guarded RPC');

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000002';
select is(public.request_event_join(current_setting('test.event')::uuid), 'requested', 'Participant can request access');
select is((select location_name from public.get_discoverable_events_page(p_from => now() + interval '1 day', p_to => now() + interval '1 day 1 microsecond') where id = current_setting('test.event')::uuid), null, 'Pending request does not reveal the venue');
select is((select count(*)::integer from public.event_members where event_id = current_setting('test.event')::uuid), 0, 'Pending requester cannot read private memberships');
select set_config('test.request', (select id from public.event_join_requests where event_id = current_setting('test.event')::uuid)::text, true);

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';
select is(public.decide_event_join_request(current_setting('test.request')::uuid, true), 'accepted', 'Host can approve a private request');

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000002';
select is((select location_name from public.get_my_events() where id = current_setting('test.event')::uuid), 'Private venue', 'Approved member sees full event');
select lives_ok($$select public.send_event_message(current_setting('test.event')::uuid, 'Joining the game')$$, 'Approved member can chat');
select throws_ok($$select public.cancel_event(current_setting('test.event')::uuid)$$,
  '42501', 'Only the event host can cancel this event', 'Membership does not grant event cancellation');
select throws_ok($$select public.complete_event(current_setting('test.event')::uuid)$$,
  '42501', 'Only the event host can complete this event', 'Membership does not grant event completion');

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000003';
select is((select host_id from public.get_discoverable_events_page(p_from => now() + interval '1 day', p_to => now() + interval '1 day 1 microsecond') where id = current_setting('test.event')::uuid), null, 'Preview redacts host ID');
select is((select description from public.get_discoverable_events_page(p_from => now() + interval '1 day', p_to => now() + interval '1 day 1 microsecond') where id = current_setting('test.event')::uuid), null, 'Preview redacts description');
select is((select member_count from public.get_discoverable_events_page(p_from => now() + interval '1 day', p_to => now() + interval '1 day 1 microsecond') where id = current_setting('test.event')::uuid), null, 'Preview redacts the aggregate count');
select is((select title from public.get_discoverable_events_page(p_from => now() + interval '1 day', p_to => now() + interval '1 day 1 microsecond') where id = current_setting('test.event')::uuid), 'Private game', 'Preview redacts the title');
select is((select capacity from public.get_discoverable_events_page(p_from => now() + interval '1 day', p_to => now() + interval '1 day 1 microsecond') where id = current_setting('test.event')::uuid), null, 'Preview redacts the capacity');
select is((select event_type_code from public.get_discoverable_events_page(p_from => now() + interval '1 day', p_to => now() + interval '1 day 1 microsecond') where id = current_setting('test.event')::uuid), 'private', 'Preview redacts the category');
select is((select count(*)::int from public.get_discoverable_events_page(p_search => 'Private football') where id = current_setting('test.event')::uuid), 0, 'Search does not disclose private titles');
select is((select count(*)::integer from public.event_members where event_id = current_setting('test.event')::uuid), 0, 'Outsider cannot read private memberships');
select is((select count(*)::integer from public.event_messages where event_id = current_setting('test.event')::uuid), 0, 'Outsider cannot read chat');
select is((select count(*)::integer from public.event_join_requests where event_id = current_setting('test.event')::uuid), 0, 'Outsider cannot read another request');
select results_eq(
  $$with updated as (update public.profiles set display_name = 'Other player'
    where id = '10000000-0000-0000-0000-000000000001' returning id) select id from updated$$,
  'select null::uuid where false',
  'Outsider cannot update another profile'
);
select is((select count(*)::integer from public.notifications), 0, 'Outsider cannot read other recipients’ notifications');

select ok(not has_column_privilege('authenticated', 'public.notifications', 'actor_id', 'select'), 'Notification actor IDs are hidden');
select ok(not has_table_privilege('authenticated', 'public.event_messages', 'insert'), 'Messages must be sent through the checked RPC');
select ok(not (select pubdelete from pg_publication where pubname = 'supabase_realtime'), 'Realtime does not publish RLS-blind deletions');

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';
select set_config('test.rating_event', public.create_sport_event(
  'Rating fixture', null, now() + interval '1 day', 'Local field', 3, 'public',
  (select id from public.sports where name = 'Football'), 'intermediate'
)::text, true);

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000002';
select is(public.join_event(current_setting('test.rating_event')::uuid), 'joined', 'Participant joins the rating fixture');
set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000003';
select is(public.join_event(current_setting('test.rating_event')::uuid), 'joined', 'Third player joins the rating fixture');

reset role;
update public.events
set status = 'completed', starts_at = now() - interval '1 hour'
where id = current_setting('test.rating_event')::uuid;
set local role authenticated;

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';
select is(public.complete_event(current_setting('test.rating_event')::uuid),
  'completed', 'Completing the rating fixture confirms host attendance');

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000002';
select throws_ok($$select public.submit_event_ratings(current_setting('test.rating_event')::uuid, '[
  {"ratee_id":"10000000-0000-0000-0000-000000000001","score":4,"showed_up":true},
  {"ratee_id":"10000000-0000-0000-0000-000000000003","showed_up":false}
]')$$, '42501', 'Participants can submit star ratings only', 'Participants cannot mark attendance');
select is((select count(*)::integer from public.ratings where event_id = current_setting('test.rating_event')::uuid), 0, 'Rejected rating batch rolls back the first rating');

select is(public.submit_event_ratings(current_setting('test.rating_event')::uuid, '[
  {"ratee_id":"10000000-0000-0000-0000-000000000001","score":4,"showed_up":true},
  {"ratee_id":"10000000-0000-0000-0000-000000000003","score":5,"showed_up":true}
]'), false, 'Participant can submit ratings without setting the host marker');
select is(public.get_public_player_stats('10000000-0000-0000-0000-000000000001')->>'ratingCount',
  '0', 'Unreviewed attendance cannot affect reputation');

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';
select is(public.submit_event_ratings(current_setting('test.rating_event')::uuid, '[
  {"ratee_id":"10000000-0000-0000-0000-000000000002","score":4,"showed_up":true,"skill_match":true},
  {"ratee_id":"10000000-0000-0000-0000-000000000003","showed_up":false}
]'), true, 'Host submits scores and attendance together');
select ok((select host_rated_at is not null from public.get_my_events() where id = current_setting('test.rating_event')::uuid), 'Host marker commits with the batch');
select is((select showed_up from public.event_members where event_id = current_setting('test.rating_event')::uuid
  and user_id = '10000000-0000-0000-0000-000000000003'), false, 'Host attendance is recorded');
select is(public.get_public_player_stats('10000000-0000-0000-0000-000000000002')->>'ratingCount',
  '1', 'A confirmed attendee receives the rating from the host');
select is(public.get_public_player_stats('10000000-0000-0000-0000-000000000003')->>'ratingCount',
  '0', 'Ratings for a player marked absent do not count');
select is((select count(*)::integer from public.ratings where event_id = current_setting('test.rating_event')::uuid),
  2, 'The host can see only the ratings they submitted');
set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000003';
select is((select count(*)::integer from public.ratings where event_id = current_setting('test.rating_event')::uuid),
  0, 'An event participant cannot read ratings submitted by others');
select is((select name from public.search_players('review search fixture')), 'Review Search Fixture',
  'Player search returns a matching public profile');
select is((select count(*)::integer from public.search_players('')), 0, 'Empty searches do not enumerate profiles');
select ok(not has_function_privilege('anon', 'public.search_players(text)', 'execute'),
  'Player search requires authentication');

select * from finish();
rollback;
