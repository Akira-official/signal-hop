# Signal Hop

An offline browser runner. A panda hops between platforms while the city moves from day to night. Built for the Vastra
browser, playable in any modern one.

**[Play it](https://racoonrun.vyomagroup.online)**

## Run locally

No build step and no dependencies. A local server is needed for the service worker:

```bash
npx serve .
```

## Architecture

| Path | Role |
|---|---|
| `index.html` | Canvas, menus and heads-up display |
| `css/style.css` | Theme tokens and layout, day and night |
| `js/game.js` | Game loop, player physics, platform generation, particles, synthesised sound |
| `sw.js` | Caches the game so it runs offline |
| `*.png` | Parallax backgrounds |

- **Delta-time loop** on `requestAnimationFrame`, so speed does not depend on the display's refresh rate.
- **Jump-aware generation**: gaps are built from the distance the player can cover at the current speed.
- **No audio files**: effects are generated with the Web Audio API.
- The character is drawn with canvas vectors.

## Author

Rudranshu Ray Chandra ([@Akira-official](https://github.com/Akira-official)), Vyoma Group.

## License

[MIT](LICENSE)
