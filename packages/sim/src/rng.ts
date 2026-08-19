import { randomFillSync } from "node:crypto";

export interface Rng {
  next(): number;
  range(minimum: number, maximum: number): number;
  integer(minimum: number, maximumInclusive: number): number;
  boolean(): boolean;
}

export class CryptoRng implements Rng {
  private readonly buffer = new Uint32Array(64);
  private index = this.buffer.length;

  public next(): number {
    if (this.index >= this.buffer.length) {
      randomFillSync(this.buffer);
      this.index = 0;
    }
    const value = this.buffer[this.index];
    if (value === undefined) {
      throw new Error("Crypto RNG buffer underflow");
    }
    this.index += 1;
    return value / 4_294_967_296;
  }

  public range(minimum: number, maximum: number): number {
    validateRange(minimum, maximum);
    return minimum + this.next() * (maximum - minimum);
  }

  public integer(minimum: number, maximumInclusive: number): number {
    if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximumInclusive) || maximumInclusive < minimum) {
      throw new Error(`Invalid integer RNG range: ${String(minimum)}..${String(maximumInclusive)}`);
    }
    return minimum + Math.floor(this.next() * (maximumInclusive - minimum + 1));
  }

  public boolean(): boolean {
    return this.next() < 0.5;
  }
}

export class FixedSequenceRng implements Rng {
  private index = 0;

  public constructor(private readonly sequence: readonly number[]) {
    if (sequence.length === 0 || sequence.some((value) => !Number.isFinite(value) || value < 0 || value >= 1)) {
      throw new Error("FixedSequenceRng requires values in the range [0, 1)");
    }
  }

  public next(): number {
    const value = this.sequence[this.index % this.sequence.length];
    if (value === undefined) {
      throw new Error("Fixed RNG sequence is empty");
    }
    this.index += 1;
    return value;
  }

  public range(minimum: number, maximum: number): number {
    validateRange(minimum, maximum);
    return minimum + this.next() * (maximum - minimum);
  }

  public integer(minimum: number, maximumInclusive: number): number {
    if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximumInclusive) || maximumInclusive < minimum) {
      throw new Error(`Invalid integer RNG range: ${String(minimum)}..${String(maximumInclusive)}`);
    }
    return minimum + Math.floor(this.next() * (maximumInclusive - minimum + 1));
  }

  public boolean(): boolean {
    return this.next() < 0.5;
  }
}

function validateRange(minimum: number, maximum: number): void {
  if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || maximum < minimum) {
    throw new Error(`Invalid RNG range: ${String(minimum)}..${String(maximum)}`);
  }
}
