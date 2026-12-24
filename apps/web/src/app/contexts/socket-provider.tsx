import React, { useEffect, useState } from "react";

import io, { type Socket } from "socket.io-client";
import config from "../config";
import type { SocketContextValue } from "../types/socket";
import { SocketContext } from "./socket-context";
import { createRoundRobin } from "../utilities/round-robin";

// Attempts on one provider before the socket moves to the next provider in the list.
const RECONNECT_ATTEMPTS_PER_PROVIDER = 3;

const SocketContextProvider = ({ children }: { children: React.ReactNode }) => {
  const [socket, setSocket] = useState<SocketContextValue>(null);

  useEffect(() => {
    //////////No socket for localnet//////////
    if (config.network_type === "localnet") return;
    //////////No socket for localnet//////////

    // Start on a random provider, so visitors spread across providers. When a provider cannot be
    // reached, move to the next one, and wrap around.
    const providers = createRoundRobin(config.socket.urls ?? []).order();
    if (!providers.length) return;

    let stopped = false;
    let index = 0;
    let current: Socket | null = null;

    const connect = (): Socket => {
      const newSocket = io(providers[index % providers.length], {
        autoConnect: false,
        path: config.socket.path,
        // WebSocket only: consecutive HTTP long-polling requests must reach the same instance.
        transports: ["websocket"],
        reconnectionAttempts: RECONNECT_ATTEMPTS_PER_PROVIDER,
      });
      setSocket(newSocket);
      newSocket.io.on("reconnect_failed", () => {
        if (stopped || current !== newSocket) return;
        newSocket.disconnect();
        index += 1;
        current = connect();
      });
      return newSocket;
    };

    current = connect();

    return () => {
      stopped = true;
      current?.disconnect();
    };
  }, []);

  // Children subscribe before this effect starts the connection. The server
  // can send the initial statistics in the same turn as the handshake.
  useEffect(() => {
    socket?.connect();
  }, [socket]);

  return (
    <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>
  );
};

export { SocketContextProvider };
