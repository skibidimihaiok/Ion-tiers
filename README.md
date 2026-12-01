# ion Tier's — Minecraft Tierlist

Custom Minecraft PvP tierlist website and Discord bot using a shared SQLite database.

## Included
- Public website with gamemode leaderboards and player tier summaries.
- Discord slash commands: `/register`, `/profile`, `/leaderboard`, `/rank`, and `/add-gamemode`.
- Admin website for creating gamemodes, adding players, assigning tiers and recording tests.
- 18 ranks: HT1, MT1, LT1, HT2, MT2, LT2, HT3, MT3, LT3, HT4, MT4, LT4, HT5, MT5, LT5, HT6, MT6, LT6.
- Default modes: Sword, Axe, Crystal, Pot, UHC, SMP, Mace, and Spear Mace. There is no standalone Spear mode.

## Run locally or deploy
Requires Node.js 20+.
1. Copy `.env.example` to `.env`.
2. Set `ADMIN_KEY` to a long random secret.
3. For Discord, create an application/bot at https://discord.com/developers/applications and set `DISCORD_TOKEN` and `DISCORD_GUILD_ID`.
4. Invite the bot with the `bot` and `applications.commands` scopes.
5. Run `npm install` then `npm start`.
6. Open http://localhost:3000.

If no Discord token is configured, the website runs without the bot. Set DISCORD_GUILD_ID to register slash commands in your server.

## Hosting
Deploy as a Node web service with start command `npm start`. Configure environment variables in the host dashboard. Use persistent disk storage for SQLite and set `DB_PATH` to a file path on that disk. Keep `.env`, bot token and ADMIN_KEY private. Do not commit secrets.

## Admin
Enter ADMIN_KEY in the website admin panel. Never share this key publicly. Only trusted staff should have access.
