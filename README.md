# Lini

A real-time factory monitoring system with a built-in factory simulator.

**Everything here is a simulation.** There is no real hardware, server, or database: the whole factory runs in your browser. This is a portfolio demo, and it is still being built.

![A bottle jam at the filler starves the machines after it and blocks the one before it](docs/floor.png)

Pick a factory, break a machine, and watch the problem spread. The state ribbon shows it as a diagonal step: the machines after the broken one run out of material, and the ones before it have nowhere to put theirs.

## Six factories, one engine

| Factory        | What makes it different                                                       |
| -------------- | ----------------------------------------------------------------------------- |
| Plastic bags   | Continuous flow, then cut and counted                                         |
| Bottled drinks | Fast counting, so a short jam is felt within minutes                          |
| Biscuits       | Dough and trays move in batches, and the oven decides the quality             |
| Garments       | Twelve sewing stations side by side: a missing operator only slows the line   |
| Furniture      | Table tops and legs are two branches that meet at assembly                    |
| Electronics    | Mistakes at the start of the line are only found by the camera and the tester |

## What it does

- **Floor:** the line with its machines and buffers, live readings, and the state ribbon
- **Alarms:** one breakdown gives one alarm, with the machines it stopped listed under it
- **Downtime:** lost time by reason, with an estimated cost in rupiah
- **Orders:** a queue with product changes, predicted finish times, and late warnings
- **OEE:** tap any number to see how it was worked out
- **Quality:** rejects by reason and machine, with the reject rate over time
- **Maintenance:** repairs, preventive work by running hours, MTBF, and MTTR
- **Reports:** by shift, day, and week, with eight weeks of past data, PDF, and CSV
- **Roles:** switch between operator, technician, and manager. They show how each job uses the system and are not a login
- **Factory builder:** draw your own line, or change a copy of one of the six, and share it as a link or a file
- **Challenges:** six shifts with a goal, in which the same problems come at the same time for everyone. Scored by output, OEE, and downtime cost
- **TV mode:** the floor enlarged to fill a wall display, without controls
- Works offline after the first visit
- Indonesian, English, and Simplified Chinese, light and dark, on phone, tablet, and desktop

| Reports                                                                    | On a phone                                   |
| -------------------------------------------------------------------------- | -------------------------------------------- |
| ![Weekly report with OEE, output per day, and lost time](docs/reports.png) | ![The floor page on a phone](docs/phone.png) |

## Build your own factory

![The builder explains beside the paint machine why its output does not fit the assembly](docs/builder.png)

Drag machines onto the floor, connect them, and set their speed, buffer, rejects, and failures. Problems are explained beside the machine that has them, and the factory only starts when there are none. Up to 12 machines, with branches that join, but no loops.

A drawing is turned into the same kind of data file as the six factories, so alarms, OEE, orders, and reports work without extra code. A share link carries the whole drawing after the `#`, which browsers never send to a server. Links and files are treated as untrusted: their size, every number, and every name are checked before use, and a test runs 1,500 random extreme factories.

## On a wall display

![TV mode: a stopped machine, its alarm, and the ribbon with the stop spreading](docs/tv.png)

## How the simulation works

A factory is plain data: machines, buffers, speeds, faults, products, and shifts. One engine runs them all, and there is no factory-specific code. Each factory is one data file and its translations.

- The engine moves in steps of one simulated second, at 1x, 10x, or 60x.
- Machines are joined by buffers with limited room. That is what makes a stop spread, and what hides a short one.
- Material is counted in whole pieces. Nothing appears or disappears, and tests check this for every factory.
- Most problems develop slowly: a reading drifts, rejects rise, then the machine stops itself at its safety limit. Worn machines break more often.
- The same factory, seed, and commands always give the same result.

Speeds, limits, and prices are demo values. Each one has its source, or the word "assumption", beside it in [`src/templates`](src/templates).

## Architecture

```mermaid
flowchart LR
  subgraph worker [Web Worker]
    engine[Engine] -- readings and state changes --> monitoring[Monitoring]
  end
  monitoring -- snapshots --> pages[React pages]
  pages -- commands --> engine
  worker <-- save and resume --> storage[(IndexedDB)]
  past[Four more workers] -- eight weeks of past data --> worker
```

- **Monitoring never sees the engine's inner state.** It gets the readings and state changes that real machines would send, and works out causes, alarms, and OEE from those. A lint rule enforces it, so the engine could later be replaced by real machine data.
- Engine and monitoring are pure functions. The clock and the random seed are passed in.
- Pages show what the worker sends. They never simulate or calculate OEE.
- Every message between page and worker, and everything read from storage, is checked with Zod.
- Past data for reports comes from the same engine. It is made in the browser the first time reports are opened, then stored.

| Folder           | Holds                                                |
| ---------------- | ---------------------------------------------------- |
| `src/engine`     | The simulation                                       |
| `src/templates`  | The factories, as data, and `custom/` for drawn ones |
| `src/monitoring` | Alarms, downtime, OEE, orders, cost, reports         |
| `src/worker`     | Runs both and talks to the pages                     |
| `src/features`   | The pages                                            |

### Speed

The largest factories at 60x, measured with `pnpm speed` in Chromium on a desktop PC on 25 December 2026:

| Screen                               | Machines | Frames per second | Slowest 1% of frames | A broken machine shows after |
| ------------------------------------ | -------- | ----------------- | -------------------- | ---------------------------- |
| Desktop                              | 7        | 60                | 17 ms                | 21 ms                        |
| Desktop                              | 12       | 60                | 17 ms                | 15 ms                        |
| Phone size, page slowed down 4 times | 7        | 60                | 17 ms                | 71 ms                        |
| Phone size, page slowed down 4 times | 12       | 59                | 33 ms                | 90 ms                        |

Seven machines is the largest built-in factory, and twelve is the most the builder allows. The slowdown imitates a mid-range phone and only affects the page. The worker is timed apart: 99% of its ticks take less than 0.3 ms, and one comes every 250 ms. A real phone has not been measured yet.

### Offline

A small service worker stores the app on the first visit, about 2 MB. Chinese fonts are stored when they are first used. A new version takes over once every tab of the old one is closed, so a page never mixes files of two versions.

### OEE

Overall Equipment Effectiveness = availability x performance x quality, measured at the machine that sets the pace of the line.

- Availability = running time / planned time
- Performance = total output x ideal cycle time / running time
- Quality = good output / total output

Breaks, nights, and time without orders are not planned time.

## Run it

Needs Node 26 and pnpm.

```
pnpm install
pnpm dev
```

- `pnpm check`: types, lint, and unit tests
- `pnpm test:e2e`: browser tests at phone, tablet, and desktop sizes
- `pnpm sim furniture --hours 8 --seed 1`: runs a factory in the terminal
- `pnpm bench`: times the past data of every factory
- `pnpm speed`: measures how smoothly the largest factories draw at 60x, after `pnpm build`

Built with React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Zod, Vitest, and Playwright.
