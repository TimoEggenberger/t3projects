# Projects on your phone

The mobile app carries the same Projects flow as web and desktop: one conversation per project
plans the work, starts a thread for each piece of it, and keeps what needs you in one place.

## The Projects tab

**Projects** is the first workspace tab on iOS and Android. Each row is one project:

- **Start a conversation** means the project has no coordinator yet. Tap it, give the project a
  first goal, and the coordinator opens beside the list.
- A status such as **Working**, **Approval needed**, or **Ready for review** describes the
  coordinator's conversation. The second line counts the threads it started, and says how many of
  them need you.

Tapping a project that already has a coordinator opens that conversation.

On iPhone and iPad with columns, the project page shows to the right of the list. Tapping a
project on a phone opens the conversation over the list, and Back returns to the projects.

## A coordinator conversation

Above a coordinator's chat, a bar keeps the project close:

- **Projects** returns to the list.
- **Workers** opens every thread the coordinator started, grouped into **Needs you**,
  **Working**, **Inactive**, and **Ready to review**. Tapping one opens it; on iPad it opens beside
  the coordinator. Each row shows the machine it runs on, its branch, and what it is waiting for.
- The settings button opens the project's **Coordinator** settings.

If the project is paused, the bar says so and points you to its settings, because new messages and
worker threads wait until you resume it.

## Coordinator settings

**Settings → Coordinator** (or the button in the coordinator bar) edits what every thread in the
project receives:

- **Goal**: one line, also shown in the project list.
- **Instructions**: standing rules every new thread gets, including the coordinator. Rules for one
  repository belong in that repository's `AGENTS.md`.
- **Memory**: notes agents keep for later threads. Ask any thread in the project to remember or
  forget something.
- **Pause**: stops the coordinator and every running thread, and holds new work until you resume.
- **Restart**: starts a fresh conversation that reads the goal, instructions, and memory. The
  current conversation is archived and stays available.

Your coordinator and the project's settings are stored on the environment that runs the project,
so they are the same on every surface you connect to it from.
