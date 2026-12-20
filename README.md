# WAYBOUND

A 3D adventure and pathfinding comparison game built with React, TypeScript, Three.js, and Tailwind CSS.

Battle a varied robot army across volcanic Danger Island to shatter the **3 sealed ocean gates**, unlock your Ultimate Wayfinder, and choose between **Dijkstra**, **A\***, and **Greedy Best-First** to cross a **172m sea strait** (8 islets, 15 walkable bridges) to the sunlit **Peace Sanctuary Island**. Compare the real distance, travel time, and explored nodes for each algorithm — then stay on Peace Island to explore and play!

---

## Controls

| Action | Default Key |
| --- | --- |
| Move | `W` `A` `S` `D` or Arrow Keys |
| Sprint | `Shift` |
| Jump | `Space` |
| Aim | Hold Right-Click |
| Fire / Charge Shot | Left-Click or hold `F` |
| Interact (NPC / Lanterns) | `E` |
| Compare Routes Report | `C` |
| Pause | `Esc` / `P` |
| Mute / Unmute | `M` |
| Restart | `R` |

All keys, mouse sensitivity, music toggle, and volume levels can be customized inside **Settings**.

---

## Game Flow

1. **Volcanic Danger Island (Missions)**  
   All 3 ocean gates (**West Ocean Gate**, **Crown Causeway Gate**, and **East Ocean Gate**) are sealed until you clear:
   - **5 Sentinel Robots** (Scout, Sniper, Bulwark, Flanker, and Mortar)
   - **2 Gate Enforcers**
   - **1 Shrine Warden Boss**

2. **Ultimate Wayfinder & Ocean Escape**  
   Once defeated, your Ultimate unlocks and shatters all 3 gates. Choose your algorithm (**Dijkstra**, **A\***, or **Greedy**) and follow the glowing 3D ribbon and Wind-Boost Rings across the 8-island strait to Peace Sanctuary Island.

3. **Compare Routes**  
   Arriving at Peace Island opens the side-by-side comparison showing distance, time, hazard penalties, and explored nodes across all three algorithms. Toggle all three glowing ribbons simultaneously in 3D or inspect them on the archipelago map.

4. **Peace Island Activities**  
   Stay and explore after victory:
   - Ring or shoot the **8 musical Harmony Chimes**
   - Pop the **3 regenerating Peace Practice Targets**
   - Launch glowing **Sky Lanterns** from the wishing braziers (`E`)
   - Race the **Wind-Boost Ring circuit** around the island
   - Visit the Blossom Pond fountain, coastal Lighthouse, soaring seabirds, and butterflies

---

## Download & Run on Your PC

1. On GitHub, click the green **`<> Code`** button → **Download ZIP**, then unzip the folder.
2. Install [Node.js](https://nodejs.org/) (LTS version) if you don't already have it.
3. Open a terminal inside the unzipped folder and run:

```bash
npm install
npm run dev
```

4. Open the local link printed in your terminal (usually `http://localhost:3000`).

To run the automated logic tests:

```bash
npx tsx --test src/game/world/terrain.test.ts src/game/world/worldGraph.test.ts src/game/pathfinding/algorithms.test.ts src/game/gameState.test.ts
```

To build a production version:

```bash
npm run build
```

---

## Install as an App Icon (PC & iPhone)

Because WAYBOUND includes a full Web App Manifest and offline caching, you can install it from your browser using the live/shared app link:

### On PC (Chrome or Edge)
1. Open the app link in Chrome or Edge.
2. Click the **Install** icon on the right side of the address bar (or open the browser menu → **Save and share → Install WAYBOUND**).
3. Click **Install** — WAYBOUND will launch in its own window with its compass icon.

### On iPhone / iPad (Safari)
1. Open the app link in **Safari** (not Chrome).
2. Tap the **Share** icon (square with the arrow pointing up at the bottom).
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add** — the WAYBOUND compass icon will appear on your home screen.

---

## Project Structure

- `src/components/` — HUD, minimap, Settings modal, and Algorithm Comparison modal
- `src/game/engine/` — Three.js scene, procedural models/textures, Peace Island nature, and game loop
- `src/game/pathfinding/` — Dijkstra, A\*, and Greedy Best-First implementations + unit tests
- `src/game/world/` — Dual-island terrain heightmap, 8 islets, 15 ocean bridges, road graph + tests
- `src/game/audio.ts` — Web Audio music & sound effects (chimes, lanterns, combat, ambience)
- `public/` — App icons (`icon.svg`, `pwa-192x192.png`, `pwa-512x512.png`, `apple-touch-icon.png`)
