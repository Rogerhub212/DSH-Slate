# DSH Slate

Slate keeps a per-project record of the work you and the AI are doing: a status icon next to the composer opens the project ledger overlay with the progress recap, project memory and todos. When you start a new chat, Slate quietly brings them along.

- **Project ledger overlay:** the top bar holds only the project switcher, 🔍 search, **Copy summary** and ×. Below it sit **Progress Recap**, **Project Memory** (agreements and decisions) and **Todos**.
- **Notes as you chat:** when the chat settles a new agreement, changes its mind, adds a todo or confirms one done, Slate records it in the ledger. Every automatic change shows an undo bar you can click to take it back. Slate decides with the model chosen in settings; without one it only acts on very explicit phrasing.
- **Cross-chat search:** search project memory (including replaced entries) and todos; with DSH-Strata installed, also search the folded summaries of every chat and open **Fold summary** for the cleaned-up text.
- **New chats start with your progress:** the first turn of a new chat silently carries the progress, project memory and open todos; parallel chats in the same project silently receive each other's new entries on their next turn.
- **Progress recap:** send `/recap`, or come back after a while away, and a recap card appears above the composer without being added to the chat.
- **Save to global:** with DSH-Mem0 installed, write a project memory entry to global memory so other projects can use it too.
- **Status bar icon:** a short status next to the composer, for example `1 to approve`; red on errors or when something needs you, ice blue when a session finishes.
- **Upgrading from 0.1.x:** 0.1.x records are kept in `~/.dsh/storages/dsh-slate/projects/` (JSON files).

Settings are below on this page and apply without a restart. Source, issues and release notes: https://github.com/light-cheng/DSH-Slate
