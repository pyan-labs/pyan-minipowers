# pyan-minipowers

English | [한국어](README-ko.md)

**Settle the blueprint first, then make the AI-written code follow it.**

A plugin marketplace for Claude Code, Codex, and Antigravity (`agy`). The two plugins are independent, so install only what you need.

| Plugin | What it does | Contents |
| --- | --- | --- |
| **minipowers** | Takes a single code change through design → implement → review → record. The blueprint above is a spec file that a human has approved | 4 skills |
| **[db-first](#db-first)** | Reads MS SQL schemas and data, and runs SQL | MCP server `db-fetcher` |

See [Install](#-install-once) below. The sections from "Background" to "Working folder flow" describe minipowers.

## Background

superpowers served well. But as LLMs have improved a great deal recently, I came to judge that its skills now constrain the model more than they help it. So I rebuilt the workflow to give direction rather than long step-by-step instructions, on these principles.

- **Follow the best practices.** The skills were written with reference to Anthropic's [Claude prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices).
- **Invoke explicitly.** Automatic invocation is non-deterministic: in the same situation, whether a skill gets used can vary from run to run, which I found inconvenient. So a skill runs only when the user calls it with `/`.
- **Use an independent intelligence at each stage.** Instead of one LLM doing everything from start to finish, each stage can run in a fresh session with a model you choose. The review in particular can run in an independent session that knows nothing of the implementation conversation, and with a different LLM than the implementation used. That is why the stages are linked by artifact files, not by conversation.
- **Keep each skill clear and small.** Each skill has a narrow job so that it is easy to fix later, or to retire.

> The skill instructions (`SKILL.md`) and the shared conventions (`packages/minipowers/skills/_shared/conventions.md`) are written in Korean.

---

## The core

A single code change moves through four stages: **design → implement → review → record**. One skill owns each stage and leaves its result in a file. minipowers ships skills only, with no MCP server.

```mermaid
flowchart TB
    todo([todo]) --> design["/spec-design"]
    design -.-> spec[/"spec.md"/]
    design ==> implement["/spec-implement"]
    spec -.-> implement

    implement ==> defect{"spec defect?"}
    defect -- "yes: follow-up todo" --> todo
    defect -- no --> prog[/"commits + progress.md"/]
    prog -.-> review["/spec-review"]
    defect ==> review

    review -.-> find[/"findings.md"/]
    review ==> fix{"needs fixes?"}
    find -.-> fix
    fix -- "yes: fix mode" --> implement
    fix -- no --> digest["/spec-digest"]

    digest -.-> dig[/"digest.md + index.md"/]
```

Solid arrows are the execution order; dashed arrows are the artifact each stage leaves and the stage that reads it.

- **Artifacts accumulate.** Each later stage receives all the earlier artifacts. For example, the review reads `spec.md`, `progress.md`, and the diff of the implementation commits together, and the record adds `findings.md` and the source code to those.
- **There are two branch points.** If a spec defect stops the implementation, it does not edit the approved spec; it stops and leaves a follow-up todo (`docs/minipowers/todo/<stem>-followup.md`), and a new cycle runs from `/spec-design` with that todo. If the review says `needs fixes`, work returns to the implementation's fix mode and is reviewed again. There are at most two fix rounds, after which the user decides on what remains with `/spec-implement <work folder> --triage`.
- **A human decides the close-out.** No stage pushes or opens a PR. Merging happens only locally, when `/spec-digest` asks after a `ready to merge` verdict and the user approves.

| Stage | Invocation | Input | Output |
| --- | --- | --- | --- |
| 1. Design | `/spec-design <todo file or sentence>` | the todo, the codebase, Q&A with the user | `spec.md` (the blueprint, settled through Q&A with the user and approved) and a feature branch whose one commit is that spec, checked out in the main checkout |
| 2. Implement | `/spec-implement <work folder> [--triage]` | the spec, project instruction files, source code | one commit per slice, `progress.md`; when a spec defect stops it, also a follow-up todo |
| 3. Review | `/spec-review <work folder>` | the spec, the `base-commit..HEAD` diff | `findings.md` (findings from checking the diff against the spec, in a fresh session that knows nothing of the implementation conversation) |
| 4. Record | `/spec-digest <work folder>` | the spec, progress.md, findings.md, source code | `digest.md` (a results-focused record verified against the source code), `docs/minipowers/index.md` (an index of the work) |

One change lives in one folder, `docs/minipowers/<yyyy-mm-dd-##-subject>/`. The `<work folder>` argument is that path.

Three principles are all there is.

- **Each stage runs independently, from the earlier stages' artifacts alone.** No conversation context is carried between stages; each later stage receives only the artifacts the earlier stages left. So if compact or a session swap wipes the conversation, the decisions survive, and each stage can be picked up in a new session or with a different model. This is the core of minipowers.
- **Skills run on explicit invocation.** In Claude Code you call `/spec-design`; in Codex you call `$spec-design`. Because of `disable-model-invocation: true` in the frontmatter, natural language such as "review this" never starts a skill in Claude Code. Type `/spec` and each skill's `argument-hint` shows the argument format. In neither tool does minipowers inject an instruction at session start telling the agent to use skills.
- **Decisions end at the design stage.** `spec-design` is the only skill that asks the user about the design. The other three ask nothing about the design and follow the approved spec; they stop only on the [four stop conditions](packages/minipowers/skills/_shared/conventions.md#정지-조건).

spec-review runs in a fresh, independent session where the user chooses the model and effort. It may use a different LLM than the implementation did. Context 0 means no earlier conversation history, summary, or memory is passed on; the review relies on the saved spec, progress, and findings, the project instruction files, the codebase and git diff, and test results it runs itself. Both the first review and re-reviews work this way, and the review is never delegated automatically to a subagent. Extra review criteria go in the approved spec.

The "mini" in the name does not mean few features; it means the agent is interfered with as little as possible.

---

## Where outputs go

```
docs/minipowers/
├── index.md
├── todo/<name>.md                 (also `<stem>-followup.md`, written when a spec defect stops a cycle)
└── <yyyy-mm-dd-##-subject>/
    ├── spec.md
    ├── progress.md
    ├── findings.md
    ├── findings-todo.md           (only when findings were deferred)
    └── digest.md
```

One piece of work is one folder. The argument to all four skills is this folder path. An approved spec.md is never edited. Throwaway intermediates go in `.minipowers/` and the isolated workspace goes in `.worktrees/`; both are added to `.gitignore`. Details are in [conventions.md](packages/minipowers/skills/_shared/conventions.md).

## What gets recorded

- **TDD evidence:** for every slice, progress.md gets either a `RED` line (the test that failed before implementation) or a `RED 없음` line ("no RED"). spec-review flags any slice that has neither.
- **Baseline tests:** before the first slice, the whole test suite runs once and the result goes in the progress.md header. A test that already failed at the base commit is not raised by spec-review as a finding against this change.
- **Rebuttal:** spec-implement may rebut a review finding it judges wrong, with reasons, instead of fixing it. The re-review checks the code and rules WITHDRAWN or NOT ADDRESSED.
- **User triage:** not every review finding has to be fixed. `/spec-implement <work folder> --triage` recommends one of `수정` (fix), `반박` (rebut), `무시` (ignore), or `todo` for each finding, records your decisions in findings.md, and then fixes only the `수정` items. The re-review does not reopen `무시` and `todo` items. Deferred items are collected in a single `findings-todo.md` in the work folder.
- **Slice model:** a slice in the spec may carry `- 모델: <sonnet | opus | fable>` (모델 = "model"). It sets the subagent model for that slice during parallel implementation. See "Model selection" below.

## Model selection

The only place a skill picks a model is spec-implement's orchestrator mode. That mode is used when a tool that launches subagents is available and at least two slices don't depend on each other. Every other step runs on the model of the session that invoked the skill.

| Step | Model used |
| --- | --- |
| spec-design | Session model. It only writes the `- 모델:` line into the spec's slices |
| spec-implement (inline mode, fix mode) | Session model |
| spec-implement (orchestrator mode) | Controller uses the session model; implementer and checker subagents follow the table below |
| spec-review | Session model. Never delegated to a subagent |
| spec-digest | Session model |

The spec's `- 모델:` value maps to each runtime's model as follows.

| `- 모델:` value in the spec | Claude Code (`Agent`) | Antigravity (`invoke_subagent`) | Codex and others | When to write it |
| --- | --- | --- | --- | --- |
| `sonnet` | `sonnet` | `hydrogen` | Not specified (default model) | Mechanical changes |
| No line, or `opus` | `opus` | `neon` | Not specified | Default |
| `fable` | `fable` | `carbon` | Not specified | Changes whose failure breaks other slices or existing behavior (concurrency, transactions, security, shared parsing strings) |

- **Implementer subagent:** the value from the table above.
- **Checker subagent:** the default model (`opus` / `neon`). If the implementer model is `sonnet` / `hydrogen`, it uses that instead. The checker never uses a larger model than the implementer.
- **Fix:** the same model as the original implementer subagent.

## Working folder flow

Everything happens in the main checkout, one cycle at a time. While a cycle is running, do no other work in the main checkout.

1. `/spec-design` first checks that the main checkout is clean and on the base branch (for example `dev`), then writes the spec draft at `docs/minipowers/<stem>/spec.md` without committing it. On approval it checks again that nothing outside the draft has changed, runs `git switch -c <branch>`, and commits spec.md. That approval commit is the only commit on the branch. From then on the main checkout stays on the feature branch.
2. `/spec-implement`, `/spec-review`, and `/spec-digest` work in the folder where the spec's branch is checked out, which is normally the main checkout. If the branch is not checked out anywhere, they ask you to run `git switch <branch>` and call them again.
3. Gitignored files (dependencies, local settings such as `.env` or `appsettings.json`) stay in place because the main checkout is used directly. Only the per-slice worktrees that parallel implementation creates (`.worktrees/<stem>-slice-N`) lack them; `/spec-implement` copies into those the files listed in a line of the project instruction file (CLAUDE.md and the like) such as `minipowers worktree 복사: .env, src/appsettings.Development.json` (복사 = "copy"), and runs the dependency install command. If a test fails because of a missing file, it stops instead of writing the failure off as pre-existing.
4. When the verdict is `ready to merge`, `/spec-digest` asks whether to clean up the branch. On approval a single bash script commits tracked `docs/minipowers/` changes (todo, spec) to the feature branch, switches to the base branch, merges with `--no-ff`, and deletes the feature branch and `.minipowers/<stem>/`. It does not push.

If you decline, merge following the project's git rules and clean up in the main checkout yourself.

```bash
git switch <base branch>
git branch -d <branch>
rm -rf .minipowers/<stem>/
```

---

## db-first

An MCP server (`db-fetcher`) that lets the AI work from your actual MS SQL database instead of guessing the schema. It has no skills. Once it is installed, ask for something like "show me the schema of the Orders table" and the agent calls the tools.

| What it does | Tools |
| --- | --- |
| Check the connection settings | `list_connections` |
| Read the schema | `get_all_tables`, `get_table_schema`, `get_relationships`, `get_indexes`, `get_stored_procedures` |
| Read data | `get_sample_data`, `run_select_query` |
| Run SQL (including writes) | `execute_sql` |

- **Each project needs a config file.** Create `.db-fetcher.json` in the project root by copying and editing the [example file](packages/db-first/.db-fetcher.example.json). It holds the database password, so always add it to `.gitignore`.
- **Read-only is the default.** `execute_sql` works only in environments marked `"readonly": false`. A read-only environment accepts only database accounts without write permissions.
- **You can use several databases on one server.** List their names as an array in `database`.

Connection settings, per-environment permissions, and the config file search order are in the [db-first README](packages/db-first/README.md) (Korean).

---

## 🚀 Install (once)

Type Claude Code commands in the **chat**, and Codex or Antigravity (`agy`) commands in the **terminal**. Registering the marketplace once covers both plugins.

| What you want to do | Claude Code | Codex CLI | Antigravity CLI (`agy`) |
| --- | --- | --- | --- |
| 1. Register the marketplace | `/plugin marketplace add pyan-labs/pyan-minipowers` | `codex plugin marketplace add pyan-labs/pyan-minipowers` | Not needed (direct install) |
| 2-1. Install minipowers | `/plugin install minipowers@pyan-minipowers` | `codex plugin add minipowers@pyan-minipowers` | `agy plugin install https://github.com/pyan-labs/pyan-minipowers/tree/main/dist/minipowers` (or local `dist/minipowers` path) |
| 2-2. Install db-first | `/plugin install db-first@pyan-minipowers` | `codex plugin add db-first@pyan-minipowers` | `agy plugin install https://github.com/pyan-labs/pyan-minipowers/tree/main/dist/db-first` (or local `dist/db-first` path) |
| 3. Verify the install | `/plugin` | `codex plugin list` (list skills in a session with `/skills`) | `agy plugin list` |
| Update | `/plugin marketplace update pyan-minipowers`, then `/plugin update minipowers@pyan-minipowers` | `codex plugin marketplace upgrade pyan-minipowers`, then `codex plugin add minipowers@pyan-minipowers` | Re-run `agy plugin install` |
| Uninstall the plugin | `/plugin uninstall minipowers@pyan-minipowers` | `codex plugin remove minipowers@pyan-minipowers` | `agy plugin uninstall minipowers` |
| Remove the marketplace | `/plugin marketplace remove pyan-minipowers` | `codex plugin marketplace remove pyan-minipowers` | N/A |

- The update and uninstall commands are written for minipowers. For db-first, change the plugin name `minipowers` to `db-first` and keep the marketplace name `pyan-minipowers`.
- When Claude Code asks for the install location (scope), choose **user**. If you install at project scope, the plugin works only in that project.
- Installing registers the skills and the MCP server automatically. minipowers needs no further setup; db-first needs a `.db-fetcher.json` in each project.
- **Do not install superpowers alongside minipowers.** superpowers injects an instruction to use its own skills at every session, which conflicts with the minipowers flow.
- Changes are listed in the [CHANGELOG](CHANGELOG.md). After updating, use a new session, or reload the plugins in Claude Code with `/reload-plugins`.

### Requirements

**minipowers**

- The three scripts of spec-implement (`workspace`, `slice-brief`, `review-package`) are bash. On Windows, Git Bash is required.
- All four skills resolve shared conventions (`../_shared/conventions.md`) and templates or scripts (`./<file>`) from the directory of the loaded SKILL.md. Replace `<SKILL_DIR>` in commands with the actual absolute path accessible to the shell and quote it. Neither Claude Code nor Codex requires host variable substitution.
- spec-implement's parallel execution is used only when a tool that launches subagents (Claude Code's `Agent`, Antigravity's `invoke_subagent`, Codex's subagent tool, etc.) is available. Otherwise a single agent implements in order.

**db-first**

- Node.js 22 or later is required. SQL Server 2017 or later is recommended.

---

## How is it different from superpowers?

[superpowers](https://github.com/obra/superpowers) is a fine plugin that teaches AI coding agents development habits such as brainstorming, TDD, planning, and review as skills. minipowers started from that idea and solves two problems we ran into differently.

| | superpowers | minipowers |
| --- | --- | --- |
| When a skill runs | Injects a "use skills" instruction at every session start, clear, and compact, so skills cut in even when you don't want them | Only when the user calls it with `/` |
| What links the stages | The conversation context | The artifacts each stage leaves (`spec.md`, `progress.md`, `findings.md`) |

## Sources

The three scripts in `packages/minipowers/skills/spec-implement/scripts/` were taken from the scripts of the superpowers plugin (MIT, Jesse Vincent), with only the paths and title patterns changed. Each file's header states the origin, and the full original license is in [LICENSE-superpowers](packages/minipowers/skills/spec-implement/scripts/LICENSE-superpowers).

> minipowers is an independent project inspired by superpowers. It is not affiliated with the superpowers project or its author, Jesse Vincent.
