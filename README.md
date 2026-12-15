# ROBOT PUNCH (Arcade G0110 Core)

A fast, responsive 2D HTML5 Canvas arcade game built with vanilla JavaScript ES Modules, CSS3, and procedural Web Audio synthesis. Time your punches to shatter approaching training robots across **15 progressively challenging levels**, culminating in the 3-phase **G0110-OMEGA** boss battle.

## Controls

- **Desktop**:
  - `A` / `ArrowLeft`: Punch Left
  - `D` / `ArrowRight`: Punch Right
  - `Space`: Smart Punch (targets nearest active threat)
  - `P` / `Escape`: Pause / Resume
  - `R`: Restart current level
  - Mouse click on Left/Right arena half also triggers directional punches.
- **Mobile / Touch**:
  - Dedicated **PUNCH LEFT** and **PUNCH RIGHT** arcade touch pads
  - Direct Left/Right tap on the arena canvas
- Pause is limited to **3 times per level**. If an app/phone interruption lasts **5 minutes**, the current level restarts; returning sooner resumes play when the game was running before the interruption.
- Every level starts with a **3-minute countdown**. Clear a level in under **1 minute 30 seconds** to add **3 minutes** to the next level. On the first failure, you can retry the failed level once. If that second attempt fails, progress resets, only Level 1 remains unlocked, and the game restarts there after 2 seconds. Survival levels are completed by surviving until their timer ends.
- Use **Game Settings** on the main menu to choose a theme, arena background color, robot avatar, and sound-effect volume/on-off state. Settings are saved in the browser.

## 15-Level Progression

1. **Basic Punch Tutorial** — Learn strike-bracket timing against Standard Bots.
2. **Arena Hazard Introduction** — Introduces pulsing Arc Gates over the strike bracket.
3. **Increasing Robot Speed** — High-speed Sprint Bots join both rails.
4. **Multiple Robot Waves** — 3 escalating training waves.
5. **Different Robot Movement Patterns** — Introduces Hopper (stop-lunge) & Feint-Step bots.
6. **Moving Arena Hazards** — Sweeping Laser Hazards cross the arena rails.
7. **Combined Challenges** — Sprint & Hopper bots combined with Arc Gates and Laser Sweepers.
8. **Multiple Enemy Types** — Armored Heavy (2-hit) & Visor-Guard (shielded) bots.
9. **Time Challenge** — Defeat 22 bots within the 3-minute clock.
10. **Complex Enemy Patterns** — Tactical dual-rail formations and hazards.
11. **Continuous Robot Waves** — 5 rapid-fire waves with minimal downtime.
12. **Advanced Hazard Challenge** — Counter-sweeping lasers and rhythmic Floor Coils.
13. **Advanced Enemy Challenge** — Introduces Phase-Blink bots alongside elite squads.
14. **Survival Challenge** — Survive 3 continuous minutes against all enemy classes and hazards.
15. **FINAL BOSS: G0110-OMEGA** — 3-phase boss encounter with flank drones, hazard overdrive, and counter-charges.

## Running Locally & Testing

Start the built-in zero-dependency static server (or open `index.html` with VS Code Live Server):

```bash
npm start
```

Then open `http://127.0.0.1:5501/` in your browser.

### Play on a phone

1. Keep `npm start` running on the laptop.
2. Connect the phone and laptop to the same Wi-Fi network.
3. In the server output, copy the `http://<laptop-IP>:5501/` address shown under
   "Open this URL on your phone".
4. Open that address in the phone browser. Use the on-screen `PUNCH LEFT` and
   `PUNCH RIGHT` controls.

The server listens on the local network by default. If the phone cannot connect,
allow Node.js through the laptop firewall for private networks.

Run the automated test suite (Node.js 20+):

```bash
npm test
```
