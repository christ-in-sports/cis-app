# Weekly database backups

The GitHub Actions workflow runs Mondays at 6 a.m. Pacific and can also run on demand from Actions → Database backup. It takes a consistent PostgreSQL snapshot of the configured database, including app data, Auth and Storage metadata. Each run produces a separate archive in a private S3 bucket with server-side encryption. Repository artifacts are public on this project, so the archive is never attached to the workflow run.

Supabase Storage files, such as photos, are outside PostgreSQL. Protect those files separately if they must be recoverable. Keep any project settings and database role credentials needed for a disaster recovery separately as well.

## Enable the workflow

1. Create a private S3 bucket with Block Public Access enabled. Set a lifecycle rule for the cis-db/ prefix. A 90-day expiration gives about 13 weekly recovery points. Consider versioning and restricting deletion to administrators.
2. Set up GitHub's AWS OIDC identity provider with audience sts.amazonaws.com. Give the workflow an upload-only IAM role restricted to the cis-db/ prefix of the chosen bucket. Limit its trust to the GitHub subject repo:christ-in-sports/cis-app:environment:production-backup. Give operators separate, restricted read access for recovery.
3. Create the production-backup environment in GitHub and restrict its deployment branches to main so the IAM trust and database secret cannot be used by other branches. Add environment variables BACKUP_AWS_ROLE_ARN, BACKUP_AWS_REGION, and BACKUP_S3_BUCKET. Add the Supabase database URI as the BACKUP_DATABASE_URL environment secret. For GitHub's IPv4 runners, use the Supabase session pooler on port 5432 and a database account that can read every schema and table. Copy the connection string from Supabase Connect and URL-encode special characters in the password. Keep the URI in the environment secret.
4. Set the repository Actions variable ENABLE_DATABASE_BACKUP to true after configuration. On main, run Database backup manually and confirm a new object appears under cis-db/ in the private bucket. Check the workflow's run history and configure GitHub Actions notifications for failures.

## Check recovery

The workflow reads the entire dump with pg_restore before uploading it. This catches archive errors. A restoration test also needs an isolated database with compatible Supabase schemas, extensions and roles. Use disposable infrastructure to rehearse recovery and verify schema, key row counts and app sign-in. Review the target and the recovery plan before touching production.

Supabase documents [daily managed backups and their retention](https://supabase.com/docs/guides/platform/backups) and [how to restore a logical backup](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).
