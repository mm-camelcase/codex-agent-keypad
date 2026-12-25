# Security notes

One page. It tells an agent and a reviewer what matters in this repo, so care goes where it is needed and not everywhere.

It does not repeat the evidence. [SAFETY.md](SAFETY.md) records how the metadata reader is protected and tested. [OBSERVER.md](OBSERVER.md) and [DESKTOP-IPC.md](DESKTOP-IPC.md) do the same for the two optional feeds.

## What is worth protecting

- The user's Codex data directory: the state database, its WAL and SHM sidecars, transcripts and task paths. This project reads it and must never change it. The [metadata incident](METADATA-INCIDENT.md) shows what one wrong path in that data costs.
- What that data says. In the local modes the bridge holds saved task names, folder paths and a preview of up to 800 characters for each task, and serves them to the local page.
- The Codex desktop IPC socket. Its snapshots can hold whole conversations, and it also accepts control messages.
- The fixed sandbox profiles and worker command lines in `packages/codex-client/sandbox.ts` and `plugins/codex-keypad-observer/scripts/observe.py`. The other protections rest on them.

## Who might attack, and how

- A web page in the user's browser that calls the bridge on `127.0.0.1`, by a cross-origin request or DNS rebinding, to read task data or start a read.
- Another program on the same machine. It can send forged events to the observer socket, leave a file or symlink where the socket, cache or database is expected, or send oversized input.
- Text that arrives as data: hook input (prompts, tool arguments, transcript paths), task names and previews from the database, and frames from the IPC socket.
- A change to this repo, by a person or an agent, that loosens a profile, adds an unsandboxed fallback, lets browser input reach SQL or a worker, or points a test at the real database.
- A changed GitHub Action in the check workflow.

## What must never happen

- A write, repair or migration of anything under Codex's data directory.
- The metadata reader or the status worker running outside `sandbox-exec`, or with a profile set by the browser or an environment variable.
- Browser input reaching a SQL statement, a file path or a worker command line. The one exception is a task ID that is already in the saved metadata.
- The status worker sending anything except initialization and the follow and status requests for one task.
- The observer or the status worker storing, logging or passing on prompts, tool input, transcript paths or conversation content.
- Real task data in demo mode, in `dist/` or in a commit.
- A test or probe that tries a destructive action against anything but a disposable fixture.
- This project starting Codex or the App Server against the user's real data. The two proof scripts run Codex only inside a sandbox with a disposable home directory.

## Where the trust boundaries are

- Browser to bridge (`server.ts`). The bridge listens on `127.0.0.1` only. It checks the `Host` and `Origin` headers, serves a fixed list of static files, sets a content security policy, and keeps local reading off unless it is started with `--local-read`.
- Bridge to metadata reader (`packages/codex-client/`). The reader is a child process under a fixed profile that denies all file writes and all network access. It gets a fixed environment and one database path. SQLite is opened read-only, with an authorizer that allows a short list of actions.
- Bridge to desktop status worker. The worker runs under a profile that denies file writes. It takes one task ID, and only after the bridge has found that ID in the saved metadata.
- Codex hooks to observer (`plugins/codex-keypad-observer/`). The launcher does not parse hook input. The worker runs under a profile that denies file writes and allows one Unix socket. It forwards six fixed fields and drops the rest.
- Observer to receiver (`packages/activity/`). A Unix socket in a directory that only the owner can open. Each message has a size limit and is checked field by field before it is accepted.
- Page rendering (`public/app.js`). Task names, previews and paths are escaped before they go into HTML.
- CI. The workflow has a read-only token, no secrets, and actions pinned to commits. It installs no npm packages.

## Known gaps

- The protections need macOS. The reader, the status worker and the observer refuse to run elsewhere. The tests that prove the sandbox need `sandbox-exec`, so `make check` passes only on a Mac.
- The bridge does not authenticate callers. The header checks stop web pages. They do not stop another program or user on the same machine from reading the snapshot while a local mode is running.
- Codex does not enforce read-only access on the desktop IPC socket. That rests on the worker's fixed list of requests. The protocol is undocumented and may change. See [DESKTOP-IPC.md](DESKTOP-IPC.md).
- The status worker's profile denies file writes but does not limit network access.
- The observer socket trusts any process that runs as the same macOS user. Such a process can forge observations. The observer's launcher is not sandboxed. Only the worker it starts is. See [OBSERVER.md](OBSERVER.md).
- The sandbox guards against this project changing task data. It is not a defence against a replaced program, an operating system flaw or other applications. See the Scope section of [SAFETY.md](SAFETY.md).
- TypeScript types are stripped when the code runs and are never checked.
- The layering test is a text scan of import lines. An import built at run time from a string that is not a literal is not seen. Nor is an import statement that does not start its line.
- No branch rule on `main`. Nothing on GitHub stops a direct push, or a merge with a failing check.
