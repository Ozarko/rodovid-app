<!-- intent-skills:start -->
## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:
- Run `npm exec --no -- intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `npm exec --no -- intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

## Private family data

- Public repository: only code, schema and synthetic fixtures. Never commit real GEDCOM, archive documents, family images, user lists, database dumps, or secrets. Keep local originals and generated exports outside source control.
- Before any write, verify the destination database is the intended rodovid project. Do not upload family data before signup restriction and authorization tests are verified. Never embed service-role keys in the frontend or public CI artifacts.
- Maintain RLS and explicit grants for every exposed table; test anon, nonmember, viewer and editor permissions. Never bypass RLS to make a UI feature work.
- For design changes, use the project-local frontend-design skill and shadcn MCP when available. Data and auth work should avoid redesign until the design is agreed.