# Privacy

T3Projects collects no data about you or how you use it.

## What T3Projects does not do

- **No analytics.** The usage analytics inherited from T3 Code ship without a destination and are off. They only run if you configure your own analytics host and key (`T3CODE_TELEMETRY_HOST`, `T3CODE_TELEMETRY_KEY`); `T3CODE_TELEMETRY_ENABLED=false` turns them off again.
- **No crash or connection reporting.** Mobile crash reports and connection traces have no receiver unless you set one up.
- **No hosted services.** T3 Connect, sign-in, the hosted web app and over-the-air mobile updates are not configured. T3Projects never contacts T3 Code's servers.
- **No automatic updates.** Updates come from `git pull` in your checkout.

## What does leave your machine

T3Projects runs on your computer and talks only to the services you use through it:

- **Coding agents.** Claude Code, Codex, Cursor and the other agents you enable send your prompts and code to their providers, under those providers' terms.
- **Git hosts and issue trackers.** Pull requests, issues and checks go to GitHub, GitLab, Linear or whichever service you connect.
- **Model catalog.** The server may download the list of available models from this repository on GitHub.
- **Devices you pair.** Your own phones, browsers and computers connect to your server directly, over your network, Tailscale or an SSH tunnel.

## Your data

Threads, projects, settings and attachments are stored in `~/.t3projects` (or `.t3/projects` in a development checkout). Delete that folder to remove them.

## Questions

Open an issue at <https://github.com/TimoEggenberger/t3projects/issues>.
