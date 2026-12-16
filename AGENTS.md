<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## Lovable workflow

Lovable is an available editor for this project, but it is not required for
ordinary code or visual changes. Local edits are allowed under the guidelines
below. Changes pushed to the connected branch sync back to Lovable. Keep
database and secret management in Lovable as specified below.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **Local changes are allowed.** Lovable is an available editor, not a required
  editor. Make ordinary code and visual changes locally when that is the most
  direct way to improve the project. Keep Lovable-managed database changes and
  secrets in Lovable as described below.
- **Review and reversibility.** Review Lovable-generated changes against the
  project goals. Remove or revert changes that do not improve the project,
  introduce regressions, or add avoidable delay or complexity. Keep changes
  scoped so they can be reverted cleanly; never discard unrelated user work.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->
