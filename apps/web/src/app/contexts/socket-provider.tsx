import React, { useEffect, useState } from "react";
import io from "socket.io-client";

import config from "../config";
import { createRoundRobin } from "../utilities/round-robin";
import { SocketContext } from "./socket-context";

// Attempts on one provider before the socket moves to the next provider in the list.
const RECONNECT_ATTEMPTS_PER_PROVIDER = 3;

const SocketContextProvider = ({ children }: { children: React.ReactNode }) => {
  const [providers] = useState(() =>
    config.network_type === "localnet"
      ? []
      : createRoundRobin(config.socket.urls ?? []).order(),
  );
  const [index, setIndex] = useState(0);
  const socket = React.useMemo(
    () =>
      providers.length
        ? io(providers[index % providers.length], {
            autoConnect: false,
            forceNew: true,
            path: config.socket.path,
            transports: ["websocket"],
            reconnectionAttempts: RECONNECT_ATTEMPTS_PER_PROVIDER,
          })
        : null,
    [index, providers],
  );

  // Children subscribe before the handshake can deliver the initial statistics.
  useEffect(() => {
    if (!socket) return;
    const rotate = () => setIndex((current) => current + 1);
    socket.io.on("reconnect_failed", rotate);
    socket.connect();
    return () => {
      socket.io.off("reconnect_failed", rotate);
      socket.disconnect();
    };
  }, [socket]);

  return <SocketContext value={socket}>{children}</SocketContext>;
};

export { SocketContextProvider };
