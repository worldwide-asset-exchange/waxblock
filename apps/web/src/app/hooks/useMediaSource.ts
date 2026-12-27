import { useState } from "react";

import { getIpfsEndpoints } from "../utilities/network-endpoints";

export function useMediaSource(...sources: (string | null | undefined)[]) {
  const [failed, setFailed] = useState(() => new Set<string>());
  let src: string | undefined;
  for (const source of sources) {
    if (!source) continue;
    if (!failed.has(source)) {
      src = source;
      break;
    }
    // Only retry the actual resource. A missing file does not imply a gateway outage.
    const gateways = getIpfsEndpoints();
    const original = gateways.find((gateway) => source.startsWith(gateway));
    if (!original) continue;
    const path = source.slice(original.length);
    const next = gateways.find((gateway) => !failed.has(gateway + path));
    if (next) {
      src = next + path;
      break;
    }
  }

  return {
    src,
    onError: () => {
      if (src) setFailed((previous) => new Set(previous).add(src));
    },
  };
}
