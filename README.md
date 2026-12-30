# Saltwind Island

A 3D open-world driving game that runs in the browser. Roam a volcanic island, race, drift, hit speed traps, find lanterns and earn stars to unlock cars.

It uses its own WebGL 2 engine (`engine.js`), built to keep the game looking good on slow computers.

**[Play it in your browser](https://evanthiageorgiou-bot.github.io/saltwind-island/)**

## Run it

The game loads its files over HTTP, so opening `index.html` directly won't work. Serve the folder and open the address it prints:

```
npx serve
```

There is no build step. It also works as is on any static host, such as GitHub Pages. It needs a browser with WebGL 2.

## Controls

| Key | Action |
|---|---|
| W A S D or arrows | Drive |
| Space | Drift |
| Shift | Tailwind boost |
| E | Start an event |
| R | Back to the road |
| C | Change camera |
| M | Events and map |
| T | Skip time ahead |

Gamepads and touch screens are supported. Graphics settings are in the events menu.

## Files

- `index.html`: page, menus and styles
- `game.js`: driving, races, traffic, menus and sound
- `engine.js`: the renderer
- `assets/world.json`: the island and all models, already processed for the engine
- `assets/*.webp`: textures

## Licence

The code is under the [MIT licence](LICENSE). The models and textures in `assets/` keep their own licences, listed in [CREDITS.md](CREDITS.md). The Vela car is CC BY 4.0, so its credit must be kept.
