# Sunline

An interactive simulator of a global smart city power grid. Six regions share one network of solar, wind, hydro and nuclear power. You decide how much each region gets, and the grid responds straight away.

**[Open the live site](https://ibahaaaldin.github.io/Sunline/)**

[![The Sunline dashboard: four metric cards above a world map showing daylight and power moving between regions](docs/screenshot.png)](https://ibahaaaldin.github.io/Sunline/)

No login, no backend and no API keys. Everything runs in the browser, and all data is simulated.

## What you can do

- **Watch the grid.** Live output, smart nodes, CO₂ avoided and efficiency, plus a world map lit by the real position of the sun. Solar output follows that same daylight.
- **Read the power flow.** Generation against consumption over 6, 12 or 24 hours, filtered by energy source, as a chart or a table.
- **Balance the load.** A slider per region changes stability, frequency, spare capacity and the supply chart as you drag. Auto-balance fixes whatever you break.
- **Stress it.** Trigger a heatwave, a wind lull or reactor trips. In a wind lull the batteries hold for most of a day, then regions start to run short.
- **Search the log.** Filter events by type, severity, region or text, and sort by time or impact.

## Run it

Needs Node 22 or newer.

```bash
git clone https://github.com/IBahaaaldin/Sunline.git
cd Sunline
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks and builds to `dist/` |
| `npm run preview` | Serves the production build |
| `npm test` | Runs the simulation tests |
| `npm run lint` | Runs ESLint |
| `npm run generate:map` | Rebuilds the land data for the map |

The build uses relative paths, so `dist/` works on any static host or sub-path.

Every pull request is linted, tested and built. Pushing to `main` also deploys the [live site](https://ibahaaaldin.github.io/Sunline/) with GitHub Pages.

## How it works

```
src/
  sim/         Simulation engine: pure TypeScript, no React
    physics.ts   Solves supply, storage, flows and stability for one moment
    engine.ts    Moves time forward and applies user actions
    events.ts    Writes log events that match the state of the grid
    solar.ts     Sun position and the day/night line
    session.ts   Fault handling around each step
  hooks/       React state: the simulation loop, tweens, short loading states
  components/  The four modules and the page shell
```

- **The engine is pure.** `advance(state, minutes)` returns a new state and never touches the clock or `Math.random`, so every run can be repeated and tested.
- **Energy is conserved.** Supplied power always equals generation plus battery output. The tests check this in every scenario, at normal and extreme slider positions.
- **React holds the state.** `useSimulation` uses `useState` and `useEffect` only, with no state library.
- **Failures stay contained.** A bad step is dropped and the last good state stays on screen. After three in a row the simulation stops and offers a restart. Each module also has its own error boundary.
- **Accessible.** Works by keyboard, respects reduced motion, never relies on colour alone, and has a table version of the chart.

Built with React, TypeScript, Vite, Tailwind CSS, Recharts and Lucide.
