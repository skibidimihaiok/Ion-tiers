# ion Tier's — Minecraft PvP TierList

A community tierlist website and Discord testing bot using one shared SQLite database.

## Included
- Main TierList and SubTierList sections.
- Sword, Axe, Crystal, Pot, UHC, SMP, Mace and Spear Mace (no standalone Spear mode).
- Eighteen tiers: HT1, MT1, LT1 through HT6, MT6 and LT6.
- Player profiles with region, ranks, points and test history.
- Overall, regional and per-gamemode leaderboards.
- Discord slash commands and interactive player/tester panels.
- Queues, tester claiming/rejection, test completion and tier assignment.
- Website admin dashboard for players, gamemodes, ranks, test records and tester access.
- Existing SQLite player/rank data is preserved while upgrading the earlier schema.

## Discord commands
Players: `/register`, `/profile`, `/leaderboard`, `/queue`, `/leavequeue`, `/queue-status`.
Panels: `/queue-panel`, `/tester-panel`.
Testers: `/claim`, `/finish-test`.
Admins: `/rank`, `/add-tester`, `/remove-tester`, `/add-gamemode`, `/remove-rank`.

## Hosting
Use build command `npm install` and start command `npm start`. Configure `DISCORD_TOKEN` (bot token), `DISCORD_GUILD_ID` (server ID for immediate slash command registration), and a private random `ADMIN_KEY`. Optional variables: `BOT_OWNER_ID`, `DB_PATH` (use a persistent disk path when supported), and `PORT`. Invite the bot with `bot` and `applications.commands` scopes. It needs permission to view channels, send messages, embed links and use application commands; Administrator is not required.

The combined leaderboard awards 18 points for HT1 down to 1 point for LT6 in each ranked gamemode. Main/Sub overall rankings can be filtered separately.
