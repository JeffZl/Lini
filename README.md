# Lini

A real-time factory monitoring system with a built-in factory simulator.
Every machine is simulated in your browser: there is no real hardware, server, or database.

This is a portfolio demo and is still being built.

## Run it

Needs Node 26 and pnpm.

```
pnpm install
pnpm dev
```

- `pnpm check`: types, lint, and unit tests
- `pnpm test:e2e`: browser tests at phone, tablet, and desktop sizes
- `pnpm sim plastic --hours 8 --seed 1`: runs a factory in the terminal
- `pnpm bench`: times eight simulated weeks of every factory
