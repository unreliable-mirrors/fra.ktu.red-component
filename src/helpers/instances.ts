/**
 * Whether an instance is of exactly this state. An equal id isn't enough: when another scene takes the place of the one
 * that is open, such as the same file opened again, its things can have the ids of the old ones. An instance keeps the
 * state it was made with, so those of the old scene would show the old scene, and nothing that is changed in the new one.
 */
export const isInstanceOf = (instance: object, state: object): boolean =>
  (instance as { _state?: object })._state === state;
