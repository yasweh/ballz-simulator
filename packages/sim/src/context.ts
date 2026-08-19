import { CryptoRng, type Rng } from "./rng.js";

export interface SimulationContext {
  readonly rng: Rng;
  readonly fixedDeltaSeconds: number;
  tick: number;
}

export function createSimulationContext(rng: Rng = new CryptoRng()): SimulationContext {
  return {
    rng,
    fixedDeltaSeconds: 1 / 60,
    tick: 0,
  };
}
