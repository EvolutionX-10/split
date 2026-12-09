\set ON_ERROR_STOP on
\getenv fixture_session SPLIT_PERF_SESSION
-- A new disposable split_perf_test database with the tracked migrations applied.
DO $$ BEGIN
  IF current_database() <> 'split_perf_test' OR EXISTS (SELECT 1 FROM users) THEN
    RAISE EXCEPTION 'Expected a new, empty split_perf_test';
  END IF;
END $$;
BEGIN;
INSERT INTO users (id, name) SELECT 'member-' || n, 'Member ' || n FROM generate_series(1,50) n;
INSERT INTO groups (id, name, "inviteToken", "createdBy") VALUES ('example', 'Weekend trip', 'example-invite', 'member-1');
INSERT INTO group_members (id, "groupId", "userId") SELECT 'member-' || n, 'example', 'member-' || n FROM generate_series(1,50) n;
INSERT INTO sessions ("sessionToken", "userId", expires) VALUES (:'fixture_session', 'member-1', now() + interval '1 hour');
COMMIT;
