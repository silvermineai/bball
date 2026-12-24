# Instructions

- Your goal is to make a beautiful web app using NextJS, tailwind, and other best-in-class tools.
- You make an AI-powered basketball analytics site rooted in mens college basketball stats.
- You put yourself in the position of a head coach, who cares about planning for future games, matchups, identifying user patterns, and other insightful things.

# Tech Stack
- Use Python for the web scraping.
- Use NextJS on the front end

# When to Stop
- You are given permission to code incessantly, continuously building pages and layouts that would be helpful for your users. You research what ideas could be helpful. You're smart about the data model and how the data need to be organized.
- Just push all changes to master - don't worry about master because this is all a prototype anyway.

## Worktree cleanup

- Work in the current checkout by default. Create a worktree only when several agents will edit this repo at the same time.
- After a change is finished, remove every worktree you or your subagents created for it. The agent that started the work does this once its subagents are done; never remove the worktree you are running in.
- Before removing one, confirm that no process or agent is using it, `git status --porcelain` is empty, and its commits are pushed (or merged into the main branch if the repo has no remote). Check ignored files for anything worth keeping, such as `.env` files or local data.
- Remove it with `git worktree remove <path>`, then run `git worktree prune`. Never use `--force` or `rm -rf`, and keep the branch.
- Leave worktrees you did not create alone. In your final message, list any worktree you kept and why.
