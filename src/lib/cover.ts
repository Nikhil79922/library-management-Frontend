/**
 * Deterministic "cloth binding" palette for generated covers.
 * The same title + ISBN always produces the same cover.
 */
export interface Binding {
  cloth: string;
  ink: string;
  foil: string;
}

const BINDINGS: Binding[] = [
  { cloth: "#1F4D3A", ink: "#EAF1EC", foil: "#D9B46A" }, // bottle green
  { cloth: "#6B2532", ink: "#F6E9EA", foil: "#E2C07D" }, // oxblood
  { cloth: "#22385C", ink: "#E8EDF6", foil: "#D7B56E" }, // navy
  { cloth: "#B9862F", ink: "#2A1E08", foil: "#2A1E08" }, // ochre
  { cloth: "#3E5A6E", ink: "#ECF2F6", foil: "#E7CF95" }, // slate blue
  { cloth: "#4B2E4F", ink: "#F3EAF4", foil: "#DDBB7A" }, // plum
  { cloth: "#2C6461", ink: "#E6F3F2", foil: "#E3C586" }, // teal
  { cloth: "#4A3B2E", ink: "#F3ECE4", foil: "#D9B46A" }, // tobacco
  { cloth: "#A5B8A9", ink: "#1C2A22", foil: "#1C2A22" }, // sage
  { cloth: "#C9BFA8", ink: "#2B261C", foil: "#6B2532" }, // linen
];

export function hashString(input: string) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function bindingFor(seed: string): Binding {
  return BINDINGS[hashString(seed) % BINDINGS.length];
}

/** Layout variant for the cover typography (0–2). */
export function coverVariant(seed: string) {
  return (hashString(seed) >> 4) % 3;
}
