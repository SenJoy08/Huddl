-- The Auth service populates app_metadata.provider. Client-supplied user_metadata
-- does not determine which public signup methods are allowed.
create function private.require_google_registration(event jsonb)
returns jsonb
language sql
immutable
security invoker
set search_path = ''
as $$
  select case when event #>> '{user,app_metadata,provider}' = 'google'
    then '{}'::jsonb
    else jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'Use Google to create a Huddl account.'
    ))
  end;
$$;

revoke all on function private.require_google_registration(jsonb) from public, anon, authenticated, service_role;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.require_google_registration(jsonb) to supabase_auth_admin;
