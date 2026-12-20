# First Super Admin bootstrap

There is intentionally no public bootstrap route and no hardcoded administrator credential.

1. Register the intended administrator through Supabase Auth.
2. Verify the identity and email out-of-band.
3. Retrieve that user's UUID from Supabase Auth users (Dashboard > Authentication > Users).
4. Run the following once in the SQL editor for the dedicated `initiative-platform` project, replacing the UUID with the verified Auth user ID:

```sql
insert into public.user_roles(user_id, role_id, granted_by)
select '<VERIFIED_AUTH_USER_UUID>'::uuid, 'super_admin', null
where exists (select 1 from auth.users where id='<VERIFIED_AUTH_USER_UUID>'::uuid)
  and not exists (select 1 from public.user_roles where role_id='super_admin' and revoked_at is null);
```

5. Verify exactly one active Super Admin exists:

```sql
select count(*) from public.user_roles
where role_id='super_admin' and revoked_at is null;
```

Expected result: `1`.

The partial unique index prevents a second active Super Admin. Database triggers prevent normal deletion/revocation of the active Super Admin row. A handover requires a separately reviewed, privileged operational procedure; do not weaken the trigger or expose bootstrap functionality to the browser.

Never place a database password, Supabase secret key, or service-role key in this repository.
