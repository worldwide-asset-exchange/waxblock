declare module "xss-clean" {
  import type { RequestHandler } from "express";

  function xssClean(): RequestHandler;
  export = xssClean;
}

declare module "node-global-storage" {
  type State = import("./state.js").ApiState;

  // The server initializes the required keys before its handlers and jobs run.
  export function get<Key extends keyof State>(key: Key): State[Key];
  export function set<Key extends keyof State>(
    key: Key,
    value: State[Key],
    options?: { protected?: boolean },
  ): State[Key] | undefined;
}
