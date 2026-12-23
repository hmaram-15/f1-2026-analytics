# F1 2026 Analytics

The whole 2026 Formula 1 season on one chart, plus two models trained on it. Plain HTML, CSS and JavaScript, hosted on Netlify.

**Live site:** https://f1-2026-analytics.netlify.app

## What it does

- **Season chart**: all 506 classified results in one grid. Pick a driver to trace them through the 23 races.
- **Race results**: grid, laps, times and points for each race and sprint, next to the championship as it stood after that round.
- **Podium predictor**: probability of a podium from team, grid slot, gap to pole and championship place.
- **Tyre model**: estimated lap-time gap to the fastest lap for a compound and tyre age.
- **Ask**: questions about the season, answered by Gemini.

## Files

```
index.html       Page structure and copy
styles.css       All styling
app.js           Chart, results, standings, model forms, chat
season-2026.js   Race and sprint results, calendar, tyre-age limits
fonts/           Archivo and Newsreader (SIL Open Font License)
404.html         Not-found page
_headers         Netlify security headers, including the Content-Security-Policy
share.png        Link preview image
```

There is no build step. Open `index.html` or serve the folder.

## Where the data comes from

`season-2026.js` holds finishing orders, grids, laps and times from the [Jolpica F1 API](https://api.jolpi.ca/ergast/f1/). Points and standings are calculated in the browser from those orders, and match the official totals for all 25 drivers and 11 teams. If the FIA changes a result later, edit that round's `results` line.

Predictions and chat come from a Flask API on Render: [hmaram-15/f1-2026-ml](https://github.com/hmaram-15/f1-2026-ml). Lap timing for the tyre model is from [FastF1](https://docs.fastf1.dev/).

If a new outside service is added, allow its domain in `_headers` or the browser will block it.

---

*Non-commercial personal project. All team logos, driver images and trademarks are property of their respective owners. Driver images: Wikimedia Commons (CC / public domain).*
