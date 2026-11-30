-- Read-only identity preflight. Use an explicitly selected database/schema and review
-- the whole report before rollout. Counts are findings, not permission to merge users.
-- No emails, provider subjects, internal user IDs, credentials, or sessions are returned.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '5s';

WITH binding_groups AS (
    SELECT provider, "providerAccountId", count(*) AS rows,
           count(DISTINCT "userId") AS owners
    FROM accounts
    GROUP BY provider, "providerAccountId"
), email_groups AS (
    SELECT lower(email), count(*) AS rows
    FROM users
    WHERE email IS NOT NULL AND btrim(email) <> ''
    GROUP BY lower(email)
), identity_columns AS (
    SELECT a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type,
           NOT a.attnotnull AS nullable
    FROM pg_attribute a
    WHERE a.attrelid = 'accounts'::regclass AND a.attnum > 0 AND NOT a.attisdropped
      AND a.attname IN ('provider', 'providerAccountId', 'userId')
), account_constraints AS (
    SELECT c.conname AS name, c.contype::text AS type, c.convalidated AS validated,
           ARRAY(
               SELECT a.attname FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, position)
               JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
               ORDER BY k.position
           ) AS columns,
           CASE WHEN c.contype = 'f' THEN c.confrelid::regclass::text END AS references
    FROM pg_constraint c
    WHERE c.conrelid = 'accounts'::regclass AND c.contype IN ('p', 'u', 'f')
), account_indexes AS (
    SELECT ci.relname AS name, i.indisprimary AS primary, i.indisvalid AS valid,
           i.indisready AS ready, i.indpred IS NOT NULL AS partial,
           i.indexprs IS NOT NULL AS expression,
           i.indnkeyatts AS "keyColumnCount", i.indnatts - i.indnkeyatts AS "includedColumnCount",
           ARRAY(
               SELECT coalesce(a.attname, '<expression>')
               FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, position)
               LEFT JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
               WHERE k.position <= i.indnkeyatts
               ORDER BY k.position
           ) AS columns
    FROM pg_index i
    JOIN pg_class ci ON ci.oid = i.indexrelid
    WHERE i.indrelid = 'accounts'::regclass AND i.indisunique
)
SELECT jsonb_build_object(
    'reportVersion', 1,
    'readOnlySnapshot', current_setting('transaction_read_only') = 'on',
    'accountsRelation', (
        SELECT format('%I.%I', n.nspname, c.relname)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.oid = 'accounts'::regclass
    ),
    'usersRelation', (
        SELECT format('%I.%I', n.nspname, c.relname)
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.oid = 'users'::regclass
    ),
    'summary', jsonb_build_object(
        'users', (SELECT count(*) FROM users),
        'accounts', (SELECT count(*) FROM accounts),
        'duplicateBindingGroups', (SELECT count(*) FROM binding_groups WHERE rows > 1),
        'extraBindingRows', (SELECT coalesce(sum(rows - 1), 0) FROM binding_groups WHERE rows > 1),
        'crossUserBindingGroups', (SELECT count(*) FROM binding_groups WHERE owners > 1),
        'nullBindingKeyRows', (SELECT count(*) FROM accounts WHERE provider IS NULL OR "providerAccountId" IS NULL),
        'blankBindingKeyRows', (SELECT count(*) FROM accounts WHERE btrim(provider) = '' OR btrim("providerAccountId") = ''),
        'orphanAccountRows', (SELECT count(*) FROM accounts a WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = a."userId")),
        'nullEmailUsers', (SELECT count(*) FROM users WHERE email IS NULL),
        'blankEmailUsers', (SELECT count(*) FROM users WHERE email IS NOT NULL AND btrim(email) = ''),
        'unverifiedContactUsers', (SELECT count(*) FROM users WHERE email IS NULL OR btrim(email) = '' OR "emailVerified" IS NULL),
        'caseFoldedEmailCollisionGroups', (SELECT count(*) FROM email_groups WHERE rows > 1)
    ),
    'identityColumns', (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.name), '[]'::jsonb) FROM identity_columns c),
    'constraints', (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.name), '[]'::jsonb) FROM account_constraints c),
    'uniqueIndexes', (SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.name), '[]'::jsonb) FROM account_indexes i)
) AS identity_audit;

COMMIT;
