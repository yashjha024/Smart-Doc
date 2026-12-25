import { useEffect } from "react";

let waiting: File[] = [];

/** Leaves files for the next tool page to pick up (used by the home page). */
export function handOff(files: File[]) { waiting = files; }

/** Runs once when a tool opens, if the home page left files for it. */
export function useHandedOff(onFiles: (files: File[]) => void) {
  useEffect(() => {
    const files = waiting;
    waiting = [];
    if (files.length > 0) onFiles(files);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
