# For reviewers (Codex and friends)

Please read `README.md` first. The content, art and sound here are placeholders on purpose; the engine is real.

**What helps most**
1. Bugs in `src/shared/combat.ts`, `ai.ts`, `session.ts`: wrong results, states the game cannot leave, items or gold that appear or vanish.
2. Anything in `src/server` that lets a client cheat, crash the server, read the other player's token, or lose a save.
3. Reconnection on phones (`src/client/net.ts`): iPhones freeze sockets when the screen locks.
4. Performance and memory on a mid-range phone, touch targets, safe areas, accessibility.

**Before opening an issue**
- Run `npm install`, `npm run check` and `npm test`. A failing test you wrote is the best report there is.
- Search the open and closed issues, so nothing is reported twice.

**One issue per finding**, titled `[area] what goes wrong`, with: the file and line, the steps or a failing test, what happens, what should happen, and how bad it is (`blocks play`, `annoying`, `polish`). Ideas that change how the game plays are welcome too: start the title with `[idea]`.

**Please don't report** missing story, plain sprites, silence, sample names or balance: that is the placeholder content. Don't push to `main`, and don't put passwords, tokens or personal data in issues.
