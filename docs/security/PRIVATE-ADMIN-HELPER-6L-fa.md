# Dibacheh 6L — private admin helper security migration

## Scope

This change moves the SECURITY DEFINER admin-membership predicate from the PostgREST-exposed public schema into a non-exposed private schema. It updates catalog and Storage RLS policies and preserves public.save_dibacheh_book(jsonb,jsonb) as SECURITY INVOKER.

## Important deployment condition

Before production rollout, verify in Supabase Dashboard → API that private is NOT included in the exposed schemas. The migration grants USAGE on the schema and EXECUTE on the helper to anon and authenticated because PostgreSQL checks these privileges when RLS policies execute. This does not make the helper callable through PostgREST if the schema is not exposed. Do not add private to exposed schemas.

The helper uses SET search_path = '' and fully qualified object names. It is owned by postgres; its execution privileges are limited to the two roles that need it for RLS and the invoker save RPC.

## Files

- supabase/migrations/20261228130000_dibacheh_private_admin_helper.sql: proposed production migration. Not applied to any live Supabase project.
- supabase/prototypes/security/00-bootstrap.sql: minimal auth/storage role fixture for disposable PostgreSQL CI.
- supabase/prototypes/security/01-private-admin-helper.test.sql: asserts helper placement, security-definer configuration, grants, all 12 policies, anonymous read behavior, non-admin denial, admin access, save RPC and Storage upload.

## Test execution

Run only in disposable PostgreSQL 17:
1. 00-bootstrap.sql
2. Existing migration 20261227193800_dibacheh_admin_books.sql
3. Proposed migration 20261228130000_dibacheh_private_admin_helper.sql
4. 01-private-admin-helper.test.sql

No test connects to Supabase Production. No Auth dashboard settings are changed in this PR.

## Rollout gates

- PostgreSQL CI passes.
- Review migration diff and the exact 12 policy replacements.
- Verify private is absent from PostgREST exposed schemas in the target Supabase project.
- Apply only after a separate explicit production approval and a backup/rollback plan.
- Recheck anonymous read, authenticated non-admin denial, admin write, save RPC, and Storage behavior after deployment.

## Known limitation

The PostgreSQL fixture validates the SQL migration and RLS behavior using a minimal auth.uid() stand-in. It is not a substitute for a live Supabase JWT/PostgREST integration test. The leaked-password protection Auth setting is a separate follow-up and remains unchanged.
