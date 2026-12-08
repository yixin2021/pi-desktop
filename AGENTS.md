# Repository Instructions

## Documentation

- Write project documentation in Chinese unless the user explicitly requests another language.
- README files and release notes may be bilingual. Put the Chinese section first when both languages are requested.
- Release titles must use the version number only, without a package-name prefix such as `pi-harness`,
  for example `20261205152030.0.0`; the Git tag stays `v<version>`.
- Release note bodies must use `## 更新内容` for the Chinese section and `## What's New` for the English section when bilingual.
- Keep documentation, plans, and temporary notes out of Git unless the user explicitly asks to include them.

## Branches

- Use `feature/<name>` for features and `fix/<name>` for fixes.
- Use short, descriptive English names with hyphens.
- Work on the current branch unless the user explicitly requests a new branch.

## Git Workspace Safety

- Before creating a worktree, switching branches, merging, or pushing, confirm the repository root, current branch, remotes, working tree, and staged changes.
- Do not overwrite, reset, or discard the user's uncommitted changes.
- Do not delete user-created untracked files.
- Stage only files related to the current task.
- Never commit unrelated files, temporary files, local configuration, or user changes.

## Commit Messages

- Write every commit subject and body in English.
- Use Conventional Commits:

  ```text
  <type>(<scope>): <summary>
  ```

- Use a lowercase English `type`, such as `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `build`, `ci`, `chore`, or `style`.
- Use a concise English `scope` naming the affected module.
- Write the summary in English, in the imperative mood, without a trailing period.
- Keep the subject line concise, preferably no more than 72 characters.
- Use the body for context, implementation notes, and compatibility impact when needed.
- Do not use Chinese or other non-English text in commit messages, including trailers.

## Commit and Push Verification

- Before committing, inspect `git status -sb`, review the staged diff, and run `git diff --cached --check`.
- Run the relevant type checks, tests, and build checks before committing when code changes affect them.
- When the user requests a push, confirm the remote and target branch first.
- Do not push to a production branch by default.
- After pushing, verify the local commit SHA, remote target SHA, and working tree state.
- Do not use `git push --force`. If rewriting published history is explicitly required, use `git push --force-with-lease` and verify the expected old SHA first.
