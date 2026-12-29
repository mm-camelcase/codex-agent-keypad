<h1 align="center">Codex Agent Keypad</h1>

<p align="center">
  <strong>Nine keys for keeping track of your coding agents.</strong><br>
  See which one needs you, and get to it in as few as three presses.
</p>

<p align="center">
  <a href="https://github.com/mm-camelcase/codex-agent-keypad/actions/workflows/check.yml"><img alt="check" src="https://github.com/mm-camelcase/codex-agent-keypad/actions/workflows/check.yml/badge.svg"></a>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="Python" src="https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white">
</p>

<p align="center">
  <a href="#run-it">Run it</a> ·
  <a href="#why-it-exists">Why it exists</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#safety">Safety</a> ·
  <a href="#the-codex-plugin">The Codex plugin</a> ·
  <a href="#limits">Limits</a> ·
  <a href="AGENTS.md">For agents</a>
</p>

**Status:** prototype. The browser emulator works, and you don't need any hardware to try it. The physical keypad is not connected yet. See [Limits](#limits).

**Stack:** Node.js 24 and TypeScript, zero runtime dependencies, Python hooks, the macOS sandbox (`sandbox-exec`), read-only SQLite.

<p align="center">
  <img src="docs/hero/keypad.webp" width="100%" alt="Animated 3D render of a nine-key keypad. A key pulsing amber is pressed, the keys flip to show Codex projects, then tasks, and one task moves from Needs you to Working to Done.">
</p>

The animation is a rendering of the concept, not a photo of hardware.

## What it shows

- **A reader that cannot write.** The reader that opens Codex's database runs in a macOS sandbox that blocks every file write and all network access, and it does not run without that sandbox. The fixed profile is in [`packages/codex-client/sandbox.ts`](packages/codex-client/sandbox.ts).
- **Tests that attack the data.** The tests deliberately try to overwrite, delete, rename and corrupt disposable copies of the data, and check that each attempt is blocked. See [`tests/fixtures/attempt-mutations.mjs`](tests/fixtures/attempt-mutations.mjs) and the [safety evidence](docs/SAFETY.md).
- **Unknown, not a guess.** Anything the keypad has not seen shows as **Unknown**. The state mapping is in [`packages/domain/model.js`](packages/domain/model.js).
- **Zero runtime dependencies.** Node.js runs the TypeScript directly, and [`package.json`](package.json) lists no packages.
- **Mistakes written up.** The first approach was retired after a [metadata-path incident](docs/METADATA-INCIDENT.md). The write-up is in the repo.

## Run it

You need Node.js 24.16 or newer. No account, API key, or keypad.

```sh
npm install
npm start
```

Open [localhost:3000](http://localhost:3000) and press **Codex → Infrastructure**. Number keys **1-9** press the keys, **Esc** goes back.

<p align="center">
  <img src="docs/hero/emulator.webp" width="820" alt="The browser emulator: a three-by-three keypad showing the Infrastructure project's tasks, with ECS deployment highlighted as Needs you and a task inspector alongside.">
</p>

The demo uses made-up tasks. On a Mac it can also read your own saved Codex tasks; the [technical guide](docs/TECHNICAL.md#four-ways-to-run-it) covers that.

## Why it exists

I manage a lot of AI agents at once, often tens of them, spread across different applications. I drive most of them by voice, and I spend too much of the day flicking between windows to find the one that has stopped and is waiting for me.

I wanted a streamlined way to manage them: something I could glance at, and reach for.

Then Logitech's MX keypad came out, with nine keys that are each a tiny screen. That gave me a concrete use case: could a plugin turn it into a control surface for my agents?

This is that experiment, starting with Codex.

## How it works

**1. Glance.** Amber means an agent is waiting for you. The colour rolls up, so one key tells you about every task underneath it.

<img src="docs/hero/step-1.webp" width="420" alt="Close-up of the keypad's Home page. The Codex key glows amber and reads 2 Needs you.">

**2. Press.** Follow the colour down: Codex, then the project, then the task. That is three presses. A page holds six keys, so if the project or task is further on, **Next** adds a press.

<img src="docs/hero/step-2.webp" width="420" alt="The keys mid-flip, turning over to show Codex projects such as Infrastructure and Platform, each with its own status colour.">

**3. Act.** The task's key takes you to that conversation in Codex. Unblock it, the amber clears, and you're back to a quiet keypad.

<img src="docs/hero/step-3.webp" width="420" alt="Close-up of the task keys. ECS deployment now glows green and reads Done.">

<p align="center">
  <img src="docs/hero/legend.svg" width="820" alt="Key states: Needs you, Working, Done, Error, Idle, Unknown">
</p>

Inside Codex, the bottom row is always **Back**, **Previous**, **Next**, so your hand learns it once. The Home page has no bottom row controls.

## Architecture

```mermaid
flowchart LR
  hooks["Codex hooks"]
  metadata[("Codex saved metadata (SQLite)")]
  ipc["Codex desktop IPC (experimental)"]

  subgraph sandbox["macOS sandbox boundary (sandbox-exec): no file writes"]
    observer["Hook observer (Python)<br/>network: one private socket"]
    reader["Metadata reader<br/>no network"]
    worker["Status worker"]
  end

  hooks -->|"read-only feed: events"| observer
  metadata -->|"read-only feed: saved tasks"| reader
  ipc -->|"read-only feed: task status"| worker

  observer --> receiver["Private receiver"]
  receiver --> bridge["Local bridge (127.0.0.1)"]
  reader --> bridge
  worker --> bridge
  bridge --> model["Key model"]
  model --> emulator["HTML emulator"]
  model -.-> device["Logitech keypad (future)"]
```

Three separate feeds meet at a bridge that only listens on your own machine. The desktop IPC socket also accepts control messages, so read-only there rests on the worker's fixed list of requests, not on the socket. The [technical guide](docs/TECHNICAL.md#how-it-fits-together) covers each part.

## Safety

Reading real agent data is the risky part. The sandboxed reader, the tests that attack disposable copies and the **Unknown** state are the first three points under [What it shows](#what-it-shows). The [safety evidence](docs/SAFETY.md) records what was tested, and the [security notes](docs/SECURITY.md) list the known gaps.

## The Codex plugin

<img align="right" width="340" src="docs/hero/plugin-in-codex.png" alt="Codex's Plugins screen, Personal tab, listing Codex Keypad Observer under Created by you.">

The keypad hears about your agents through a small Codex plugin in this repo, **Codex Keypad Observer**.

It adds five hooks to Codex. When a task gets a prompt, uses a tool, asks for approval, or stops, the plugin passes a short note to the keypad: which task, what kind of event, and when.

That is all it sends. Prompts, outputs, and transcripts are discarded, and it can't control a task or answer an approval for you.

It's optional. The demo and reading your saved tasks both work without it.

To install it:

1. Copy `plugins/codex-keypad-observer` into `~/plugins/`.
2. Add it to your personal plugin marketplace file.
3. Restart Codex, open **Plugins → Personal**, and install it.
4. Review and trust its five hooks.
5. Run `npm run start:events`.

The [full install steps](docs/OBSERVER.md#install-the-plugin) include the marketplace file to copy. macOS only.

## Limits

This is a prototype. What is real today:

| | |
| --- | --- |
| **Working** | The emulator, with navigation, attention roll-up, and sample state changes.<br>Reading your saved Codex projects and tasks on macOS. |
| **Experimental** | Live status from the Codex desktop app (Working, Needs you, Idle, Error).<br>The Codex plugin's activity feed.<br>Opening a task in Codex from its key. |
| **Not yet** | The physical keypad. Logitech hardware is untested and the adapter is a placeholder.<br>Other apps. The Claude, VS Code, Terminal, GitHub, and AWS keys are placeholders. |

- **The demo uses made-up tasks.** Reading your own saved Codex tasks is a separate run mode.
- **macOS only beyond the demo.** Reading saved tasks, the plugin and some of the tests need macOS.
- **Read-only over desktop IPC is a rule in the worker, not in the socket.** The socket also accepts control messages.
- **Independent portfolio experiment.** Not affiliated with OpenAI or Logitech.

The [technical guide](docs/TECHNICAL.md#whats-proven-and-what-isnt) has the full detail on what has been proven and what hasn't.

## Work on it

```sh
make check
```

`make check` runs everything: the layering test, the build and `npm test`. `npm test` runs 42 tests. Off macOS, 12 of them are skipped, because they use `sandbox-exec`. Stop any running event bridge first.

Coding agents: read [`AGENTS.md`](AGENTS.md) first. It has the commands, the layering rules and the safety rules for this repo.

## Related

- [Technical guide](docs/TECHNICAL.md): run modes, architecture, and how to verify the safety claims
- [Safety evidence](docs/SAFETY.md)
- [Investigation notes](docs/notes/README.md): dated logs of what was tried and tested
- [How the animation was made](docs/TECHNICAL.md#the-hero-animation): it's a three.js scene, and the source is in this repo

## Licence

[MIT](LICENSE)
