begin;

create extension if not exists pgtap with schema extensions;
select plan(7);

select ok(has_schema_privilege('supabase_auth_admin', 'private', 'usage'), 'Auth can resolve the hook');
select ok(has_function_privilege('supabase_auth_admin', 'private.require_google_registration(jsonb)', 'execute'), 'Auth can execute the hook');
select ok(not has_function_privilege('anon', 'private.require_google_registration(jsonb)', 'execute'), 'Anonymous users cannot execute the hook');
select ok(not has_function_privilege('authenticated', 'private.require_google_registration(jsonb)', 'execute'), 'Signed-in users cannot execute the hook');

select is(private.require_google_registration('{"user":{"app_metadata":{"provider":"google"}}}'), '{}'::jsonb, 'Google creation is allowed');
select is(private.require_google_registration('{"user":{"app_metadata":{"provider":"email"},"user_metadata":{"provider":"google"}}}') #>> '{error,http_code}', '403', 'User metadata cannot authorize email registration');
select is(private.require_google_registration('{}') #>> '{error,http_code}', '403', 'A missing trusted provider is rejected');

select * from finish();
rollback;
