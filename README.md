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

## 15-Level Progression

1. **Basic Punch Tutorial** — Learn strike-bracket timing against Standard Bots.
2. **Arena Hazard Introduction** — Introduces pulsing Arc Gates over the strike bracket.
3. **Increasing Robot Speed** — High-speed Sprint Bots join both rails.
4. **Multiple Robot Waves** — 3 escalating training waves.
5. **Different Robot Movement Patterns** — Introduces Hopper (stop-lunge) & Feint-Step bots.
6. **Moving Arena Hazards** — Sweeping Laser Hazards cross the arena rails.
7. **Combined Challenges** — Sprint & Hopper bots combined with Arc Gates and Laser Sweepers.
8. **Multiple Enemy Types** — Armored Heavy (2-hit) & Visor-Guard (shielded) bots.
9. **Time Challenge** — Defeat 22 bots within a strict 45-second clock.
10. **Complex Enemy Patterns** — Tactical dual-rail formations and hazards.
11. **Continuous Robot Waves** — 5 rapid-fire waves with minimal downtime.
12. **Advanced Hazard Challenge** — Counter-sweeping lasers and rhythmic Floor Coils.
13. **Advanced Enemy Challenge** — Introduces Phase-Blink bots alongside elite squads.
14. **Survival Challenge** — Survive 60 continuous seconds against all enemy classes and hazards.
15. **FINAL BOSS: G0110-OMEGA** — 3-phase boss encounter with flank drones, hazard overdrive, and counter-charges.

## Running Locally & Testing

Start the built-in zero-dependency static server (or open `index.html` with VS Code Live Server):

```bash
npm start
```

Then open `http://127.0.0.1:5500/` in your browser.

Run the automated test suite (Node.js 20+):

```bash
npm test
```
