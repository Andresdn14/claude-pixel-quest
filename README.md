# Pixel Quest

A dark, pixel-art video-game theme for Claude Code and the Claude desktop app. All the art is original and drawn in code.

- **A living world.** The backdrop changes with what Claude is doing:
  - campfire camp when it's idle
  - overworld while it thinks
  - dungeon while it reads files
  - forge while it edits code
  - neon city while it browses the web
  - boss fight when something fails
- **Usage HUD.** A tiny strip above the prompt shows your 5-hour window as hearts and the weekly limit as a stamina bar, each with time to refill. The moon turns red past 85 %.
- **RPG dialog boxes.** Messages have stepped pixel borders and hard shadows. Yours has a gem, Claude's has the classic gold arrow.
- **Game flavour.**
  - Waiting lines follow the scene, such as "Templando el acero…".
  - Quest toasts: "¡Misión cumplida!", "Game over… pero puedes continuar".
  - Soft chiptune cues.

## Install

At the prompt of a terminal session:

```
/plugin install pixel-quest --marketplace Andresdn14/claude-pixel-quest
```

From a shell:

```
claude plugin install pixel-quest --marketplace Andresdn14/claude-pixel-quest
```

Answer `y` to add the marketplace, then pick a scope. User scope also covers the desktop app's local sessions.

In the desktop app: click **+** next to the prompt box, then **Plugins** → **Add marketplace** with `Andresdn14/claude-pixel-quest`, then **Add plugin**.

## License

MIT
