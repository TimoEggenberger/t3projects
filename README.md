# T3Projects

> **Unofficial fork.** T3Projects is an independent fork of the [T3 Code](https://github.com/pingdotgg/t3code) source code. It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc. "T3 Code" is a trademark of T3 Tools, Inc.

T3Projects turns a coding-agent workspace into a set of projects. Each project has one coordinator conversation: you give it a goal, it starts worker threads in their own worktrees, and you come back to see what is running, what needs you, and what is ready to review.

It runs the coding agents you already use, such as Claude Code, Codex, Cursor and OpenCode, on your own machine.

## What it adds

- **A project list as the home screen.** Each project shows its machine, folder, goal and what its coordinator is doing.
- **A coordinator per project.** One persistent conversation that delegates work to worker threads and reports back.
- **A Threads panel.** The coordinator's workers, grouped by what needs you, what is running, what is idle and what is done.
- **Project settings.** Goal, coordinator model, instructions every thread receives, a shared project memory, token usage per thread, notifications, pause and resume, and a coordinator restart.
- **The same projects on your phone.** The mobile app has a Projects tab. It is not in the app stores yet; build it from [`apps/mobile`](./apps/mobile/README.md).

Everything else, from providers and worktrees to pull requests and remote access, comes from T3 Code.

## Privacy

T3Projects collects no data. It ships without analytics keys, crash reporting, a hosted relay or an update server, and it never contacts T3 Code's services. See [PRIVACY.md](./PRIVACY.md) for what does leave your machine: only the requests your coding agents and git providers make on your behalf.

## Run from source

T3Projects has no release builds yet. Run it from a checkout with Node 26.13.1 and pnpm 12.14.0:

```sh
git clone https://github.com/TimoEggenberger/t3projects.git
cd t3projects
pnpm install --frozen-lockfile
pnpm dev:projects
```

Open the pairing URL printed in the terminal. Enable a coding agent in **Settings → Providers**, add a project, and send its coordinator a first brief.

The development runner keeps its state in `.t3/projects` inside the checkout. Installed builds use `~/.t3projects`, separate from T3 Code's `~/.t3`, so both can run on the same machine.

## Remote access

Pair other computers and phones over your local network, Tailscale or an SSH tunnel. T3 Connect, the hosted relay of T3 Code, is turned off in this fork. You can run your own relay from [`infra/relay`](./infra/relay) and configure it in `.env`.

## Staying current with T3 Code

T3Projects tracks T3 Code's `main` branch. A scheduled workflow merges upstream changes into a pull request, so fixes from T3 Code arrive through review. When a merge conflicts with this fork's own features, the workflow opens an issue instead; `vp run fork:sync merge upstream/main` reproduces it locally. To update your checkout, run `git pull` and `pnpm install`.

## Documentation

The [docs](./docs/README.md) come from T3 Code and describe the shared foundation. Where they mention T3 Connect, the hosted web app or official downloads, those services belong to T3 Code and are not part of this fork.

## License and trademarks

The source code is MIT licensed; see [LICENSE](./LICENSE), which keeps T3 Tools, Inc.'s original copyright. The MIT license does not cover T3 Code's names, logos or other branding; see [TRADEMARK.md](./TRADEMARK.md). T3Projects uses its own icon and makes no claim to be an official T3 Code product.
