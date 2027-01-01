begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users(id,email)
select ('20000000-0000-0000-0000-00000000000' || n)::uuid, 'tournament-' || n || '@example.test'
from generate_series(1,5) n;

select ok(not has_table_privilege('authenticated','private.tournaments','select,insert,update,delete'), 'Bracket table is private');
select ok(not has_function_privilege('anon','public.get_tournament(uuid)','execute'), 'Anonymous users cannot read brackets');
set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000001';
select set_config('test.tournament', public.create_singles_tournament('QA Tennis Cup',null,now()+interval '1 hour','Court',3,'private',
 (select id from public.sports where name='Tennis'),'intermediate',false)::text,true);

select is(jsonb_array_length(public.get_tournament(current_setting('test.tournament')::uuid)->'players'),0,'Organizer is excluded from the draw');
select lives_ok($$select public.set_tournament_host_plays(current_setting('test.tournament')::uuid,true)$$,'Host can enter the draw before starting');
select is(jsonb_array_length(public.get_tournament(current_setting('test.tournament')::uuid)->'players'),1,'Playing host is on the waiting list');
select public.set_tournament_host_plays(current_setting('test.tournament')::uuid,false);
select throws_ok($$select public.start_tournament(current_setting('test.tournament')::uuid)$$,'P0001',
 'At least two confirmed players are needed','An empty draw is rejected');

set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000002';
select is(public.request_event_join(current_setting('test.tournament')::uuid),'requested','Private player can request access');
select is(public.get_tournament(current_setting('test.tournament')::uuid),null::jsonb,'Pending player cannot read the bracket');
set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000003';
select public.request_event_join(current_setting('test.tournament')::uuid);
set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000004';
select public.request_event_join(current_setting('test.tournament')::uuid);

set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000001';
select public.decide_event_join_request(id,true) from public.event_join_requests
where event_id=current_setting('test.tournament')::uuid and status='pending' order by user_id;
select is(jsonb_array_length(public.get_tournament(current_setting('test.tournament')::uuid)->'players'),3,'Every approved player is on the waiting page');
select lives_ok($$select public.start_tournament(current_setting('test.tournament')::uuid)$$,'Organizer starts the draw');
select throws_ok($$select public.set_tournament_host_plays(current_setting('test.tournament')::uuid,true)$$,
 'P0001','The draw has already closed','The host cannot join after the draw');

select set_config('test.draw', public.get_tournament(current_setting('test.tournament')::uuid)::text,true);
select lives_ok($$select public.start_tournament(current_setting('test.tournament')::uuid)$$,'Start retries preserve the existing draw');
select is(public.get_tournament(current_setting('test.tournament')::uuid)->'matches',current_setting('test.draw')::jsonb->'matches','Draw was not shuffled again');
select is((select count(*)::integer from jsonb_array_elements(current_setting('test.draw')::jsonb->'matches') m where (m->>'bye')::boolean),1,'Three entrants produce one bye');
select set_config('test.match', (select m::text from jsonb_array_elements(current_setting('test.draw')::jsonb->'matches') m where m->>'round'='0' and not (m->>'bye')::boolean),true);
select throws_ok($$select public.record_tournament_result(current_setting('test.tournament')::uuid,0,
 (current_setting('test.match')::jsonb->>'slot')::integer,(current_setting('test.match')::jsonb->>'a')::uuid,'6-2')$$,
 'P0001','Results open at the event start time','Results cannot be recorded early');

set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000002';
select is((select count(*)::integer from public.get_my_tournaments()),1,'Confirmed player automatically sees the tournament');
select is(public.get_tournament(current_setting('test.tournament')::uuid)->>'state','in_progress','Confirmed player sees the draw');
select throws_ok($$select public.record_tournament_result(current_setting('test.tournament')::uuid,0,0,auth.uid(),null)$$,
 '42501','Only the host can record results','Confirmed players cannot change scores');
select throws_ok($$select public.leave_event(current_setting('test.tournament')::uuid)$$,
 'P0001','Tournament registration is closed','Players cannot change the roster once drawn');
set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000005';
select is(public.get_tournament(current_setting('test.tournament')::uuid),null::jsonb,'Outsider cannot read a private draw');
select is((select count(*)::integer from public.get_tournament_badges(array[current_setting('test.tournament')::uuid])),0,'Outsider cannot read private tournament metadata');

-- Move only this disposable fixture past its scheduled start without waiting.
reset role;
alter table public.events disable trigger events_require_future_start;
alter table public.events disable trigger tournament_event_guard;
update public.events set starts_at=now()-interval '1 minute' where id=current_setting('test.tournament')::uuid;
alter table public.events enable trigger tournament_event_guard;
alter table public.events enable trigger events_require_future_start;

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000001';
select throws_ok($$select public.complete_event(current_setting('test.tournament')::uuid)$$,
 'P0001','Finish the bracket to complete this tournament','Regular event completion cannot bypass the draw');
select lives_ok($$select public.record_tournament_result(current_setting('test.tournament')::uuid,0,
 (current_setting('test.match')::jsonb->>'slot')::integer,(current_setting('test.match')::jsonb->>'a')::uuid,'6-2')$$,'Host records a semifinal');
select throws_ok($$select public.record_tournament_result(current_setting('test.tournament')::uuid,0,
 (current_setting('test.match')::jsonb->>'slot')::integer,(current_setting('test.match')::jsonb->>'b')::uuid,'6-0')$$,
 'P0001','The result changed. Refresh the bracket and try again.','Conflicting stale results are rejected');
select lives_ok($$select public.record_tournament_result(current_setting('test.tournament')::uuid,1,0,
 (public.get_tournament(current_setting('test.tournament')::uuid)->'matches'->2->>'a')::uuid,'6-3')$$,
 'Final can be scored after the winner advances');
select is(public.get_tournament(current_setting('test.tournament')::uuid)->>'state','completed','Final closes the bracket');
select is((select status from public.events where id=current_setting('test.tournament')::uuid),'completed','Final also closes the event');

select * from finish();
rollback;
