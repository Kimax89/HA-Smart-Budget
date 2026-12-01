# HA Smart Budget project rules

- Every update MUST preserve all saved Home Assistant budget and accounting data, including open and closed months, historical income, items, accounts, categories, payments and locked snapshots.
- Never delete, reset, replace or seed an existing production database during startup, upgrades or error recovery. Never change the app slug, persistent /data path or volume identity without an explicit, tested data-preserving migration.
- Keep database upgrades backward compatible where possible. Any necessary schema migration must be versioned, transactional and tested against existing data; create a consistent recoverable backup before a destructive migration. Refuse unknown newer schemas instead of downgrading or reinitializing them.
- Do not rewrite historical state or locked financial snapshots to introduce defaults or UI features. Keep view/filter preferences separate from budget and accounting data.
- Before releasing, run the persistence, legacy-record and container-upgrade checks. The upgrade check must compare saved rows and accounting results created by the pinned earlier release against the updated container, including restart and container replacement.
- Never include real household budget data or database files in source control or tests.
- Only the primary controller agent may edit AGENTS.md files. Any additional agent must work within its own dedicated subfolder.
