# IRON TALON

A 1940s-style propeller dogfighting game that runs in your browser. You are Talon, the new pilot in Lantern Squadron, and the Obsidian Fleet has brought far too many aircraft.

**[Play it here](https://faizank13822-sys.github.io/iron-talon/)** in the current desktop version of Chrome. No account, no plugins, nothing to download. After the first load it also works offline, and you can install it as an app from the main menu or Chrome's address bar.

![A dogfight over the sea, with an enemy scout breaking up ahead](docs/screenshots/dogfight.jpg)

| | |
|---|---|
| ![Fuel depots burning in the Port Cinderholm attack](docs/screenshots/port-attack.jpg) | ![Attacking the Leviathan, a flying fortress with eight engines](docs/screenshots/leviathan.jpg) |
| ![Searchlights over the enemy capital at night](docs/screenshots/night-raid.jpg) | ![The cockpit, diving on an armoured train](docs/screenshots/cockpit.jpg) |

## What is in it

- **Campaign:** seven missions with briefings, checkpoints, bonus goals and ranks from C to S, ending with a giant flying fortress.
- **Other modes:** Endless Furball, Bombing Run (three minutes), Ace Duel (guns only) and Free Flight.
- **Four aircraft:** a nimble fighter, a fast interceptor, a heavy fighter-bomber with a rear gunner, and a torpedo bomber. Each has upgrades, paint, emblems and nose art.
- **Ten weapons:** four gun modes, rockets, dive bombs, carpet bombs, skip bombs, torpedoes and fire bombs.
- **Five enemy aces** who escape when beaten the first time and come back for you later.
- **Easy and Veteran.** Easy levels the wings for you and shows where to aim. Veteran does neither.

Every model, texture, sound and piece of music is made by code when the game runs. There are no image, model or audio files in the game apart from its app icons. The war, the factions, the aircraft and the people are invented.

## Controls

| Mouse and keyboard | | Gamepad | |
|---|---|---|---|
| Mouse | Steer | Left stick | Steer |
| W, S | Throttle | Right stick | Throttle and rudder |
| A, D | Roll | RT | Guns |
| Q, E | Rudder | LT | Rocket, bomb or torpedo |
| Shift | Boost (watch the heat) | A | Boost |
| Space | Flaps | B | Flaps |
| Left click | Guns | LB | Gun mode |
| Right click | Rocket, bomb or torpedo | RB | Change weapon |
| Mouse wheel, or R and Z | Change weapon (next, previous) | X | Track a target |
| 1 to 4 | Wing guns, cannons, burst, all guns | Y | Camera |
| T | Track a target | Left stick click | Nerve |
| X | Nerve (slow motion) when the bar is full | Right stick click | Look behind |
| B | Look behind | D-pad | Wingman orders and gear |
| C | Chase or cockpit camera | | |
| 5, 6, 7 | Wingmen: attack, cover me, bomb | | |
| G | Landing gear and hook | | |
| F | Full screen | | |
| Enter | Finish once the mission is won | | |
| Esc | Pause and release the mouse | | |

Phones and tablets get an on-screen stick, throttle and buttons.

**A few tips:** height is speed you have saved up, so attack from above. Come out of the sun or a cloud and they notice you later. If someone is on your tail, slow down and make them overshoot. Torpedoes need to be dropped low, slow and level, about 900 metres out.

## Run it on your own computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/faizank13822-sys/iron-talon.git
cd iron-talon
npm install
npm run dev
```

Then open the address it prints, which ends in `/iron-talon/`.

| Command | What it does |
|---|---|
| `npm run dev` | Runs the game with live reload |
| `npm run build` | Builds the finished game into `dist/` |
| `npm run preview` | Serves the finished build, including offline support |
| `npm test` | Checks every weapon, then has a robot pilot play every mission and mode |

Every push to `main` builds the game and publishes it with GitHub Actions.

## How the code is laid out

| Folder | What lives there |
|---|---|
| `src/flight` | Flight model, controls, cameras, aircraft specs and models |
| `src/weapons` | Guns, bombs, rockets, torpedoes, turrets |
| `src/enemies` | Enemy pilots, aces, wingmen, the Leviathan, radio chatter |
| `src/missions` | Campaign, other modes, goals and ranks |
| `src/world` | Maps, weather, sea, sky, clouds, ships and buildings |
| `src/effects` | Rendering, particles, explosions, gun camera |
| `src/audio` | Sound effects and the live orchestral score |
| `src/ui` | Menus, dials, briefings, newspaper, touch controls |
| `src/progression` | Saving and upgrades |

The simulation never touches the graphics, so whole missions can be tested without a screen.

## Good to know

- Progress is saved in your browser. Clearing site data for the page erases it.
- Graphics start on Automatic and step down if the frame rate drops. You can pick Low, Medium or High in Settings.
- Settings also has mouse sensitivity, inverted pitch, volume, screen shake and a switch that reduces flashing.

Built with [Three.js](https://threejs.org) and [Vite](https://vite.dev). Fonts: League Gothic, Special Elite and Old Standard TT, all under the SIL Open Font License.
