<p align="center">
  <img src="og-image.png" alt="Focal: Eight small instruments, tuned gently each day." width="100%" />
</p>

<p align="center">
  <a href="https://focal.sezergumus.dev"><b>▶ Play it live · focal.sezergumus.dev</b></a>
</p>

<p align="center">
  <img alt="8 puzzles" src="https://img.shields.io/badge/puzzles-8-ffcf7a?style=flat-square&labelColor=2b1d3b" />
  <img alt="New puzzle every day" src="https://img.shields.io/badge/new_puzzles-every_day-f4a9a0?style=flat-square&labelColor=2b1d3b" />
  <img alt="No timers, no failures" src="https://img.shields.io/badge/timers-none-9fe3c4?style=flat-square&labelColor=2b1d3b" />
  <img alt="Installable PWA" src="https://img.shields.io/badge/PWA-installable-9bd1e5?style=flat-square&labelColor=2b1d3b" />
  <img alt="Zero dependencies" src="https://img.shields.io/badge/dependencies-0-d8b8f0?style=flat-square&labelColor=2b1d3b" />
</p>

<h1 align="center">Focal: The Gentle Observatory</h1>

<p align="center">
  <i>A calm daily puzzle collection.<br />
  You keep a quiet coastal lighthouse. Every midnight the wind, the sea and the sky drift slightly out of tune,<br />
  and eight small instruments bring them back.</i>
</p>

<p align="center">
  <img src="docs/screenshots/hub.png" alt="The Focal desk: the daily hub with the first instruments" width="88%" />
</p>

---

## ✨ What makes it different

| | |
|---|---|
| 🕯️ **No pressure** | No timers, no sirens, no lives. A wrong move only sends a small ripple across the water. |
| 🌅 **A sky that follows your clock** | The colours of the background shift through dawn, day, dusk and night with your local time. |
| 🎵 **Sound made live** | Every chime, ping and the ambient music box is synthesised with the Web Audio API. There are zero audio files. |
| 📅 **Everyone gets the same day** | Puzzles are seeded from the calendar date, so you and your friends solve the same set. |
| 🗂️ **An endless archive** | Finished early? Draw a random past sky as often as you like. |
| 🔒 **Private by design** | No accounts, no backend, no analytics. Progress lives in your browser. |

## 🔭 The eight instruments

Finish all eight to seal the day's logbook.

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/screenshots/card-denge.png" alt="Balance" /><br /><sub><b>01 · Balance</b><br />Settle counterweights until the tower stops swaying</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/card-sonar.png" alt="Sonar" /><br /><sub><b>02 · Sonar</b><br />Find hidden boats with clues and two pings</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/card-resonance.png" alt="Resonance" /><br /><sub><b>03 · Resonance</b><br />Balance crests and troughs in every row and column</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/card-eko.png" alt="Echo" /><br /><sub><b>04 · Echo</b><br />Hear an echo, then hold a pad for the same silence</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/screenshots/card-prism.png" alt="Prism" /><br /><sub><b>05 · Prism</b><br />Turn mirrors to guide a sunbeam to every crystal</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/card-knot.png" alt="Knot" /><br /><sub><b>06 · Knot</b><br />Drag stars until no threads cross</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/card-circuit.png" alt="Circuit" /><br /><sub><b>07 · Circuit</b><br />Rotate pipes so current lights every lantern</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/card-spectrum.png" alt="Spectrum" /><br /><sub><b>08 · Spectrum</b><br />Order seven vials by their hidden pitch</sub></td>
  </tr>
</table>

> 👂 Echo and Spectrum are solved **by ear**, so the ambient music box fades out while they are open.

## 🎮 A closer look

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/game-sonar.png" alt="Sonar puzzle" /><br /><sub><b>Sonar</b>: a Battleship-style deduction by the harbour</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/game-knot.png" alt="Knot puzzle" /><br /><sub><b>Knot</b>: untangle a constellation</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/game-circuit.png" alt="Circuit puzzle" /><br /><sub><b>Circuit</b>: brass pipes and warm lanterns</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/game-spectrum.png" alt="Spectrum puzzle" /><br /><sub><b>Spectrum</b>: colours are decoys, trust your ears</sub></td>
  </tr>
</table>

## 📱 Installs like an app

<table>
  <tr>
    <td width="30%"><img src="docs/screenshots/hub-mobile.png" alt="Focal on a phone" /></td>
    <td valign="middle">

Focal is a progressive web app. It works offline after the first visit and fills your phone screen like a native game.

- **Android / desktop Chrome and Edge:** use the install icon in the address bar, or menu → *Install app*.
- **iPhone / iPad:** open it in Safari, tap Share → *Add to Home Screen*.

The service worker ([sw.js](sw.js)) fetches from the network first and falls back to its cache when offline, so new deploys show up straight away. If you add or rename files, update the `SHELL` list in `sw.js`.

</td>
  </tr>
</table>

## 🛠️ Run it locally

Requires Node.js. There are **no dependencies and no build step**.

```bash
npm start
```

Then open <http://localhost:8080> (set `PORT` to change it). Any static file server works as well.

## 🚀 Deploy

It is a static site. Import the repo in Vercel with no framework, no build command and no output directory. [vercel.json](vercel.json) enables clean URLs and keeps `sw.js` from being cached.

## 🗺️ Project layout

```
index.html              page markup and the hub
styles.css              all styling
manifest.webmanifest    PWA manifest
sw.js                   service worker
icons/                  PWA icons
og-image.png            social share card (1200x630)
social/og-banner.html   source of the share card
docs/screenshots/       images used in this README
js/observatory-main.js  hub, navigation, daily progress, modals
js/observatory-audio.js sound effects and the ambient music box
js/atmosphere.js        sky colours that follow the time of day
js/rng.js               seeded random numbers and daily/archive seeds
js/game-*.js            one file per instrument
js/icons.js             inline SVG icon set
server.js               tiny local dev server
story.md                the story behind the game
```

## 📖 Story

See [story.md](story.md) for the premise and the daily routine of the Observer.

---

<p align="center">
  <sub>Made with patience and a warm cup of tea by <a href="https://github.com/Sezergumus">Sezer Gümüş</a>.</sub>
</p>
