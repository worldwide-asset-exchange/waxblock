import React, { useEffect, useRef, useState } from "react";
import io from "socket.io-client";

import config from "../config";
import { advancingHead } from "../utilities/chain-head";
import { createRoundRobin } from "../utilities/round-robin";
import { SocketContext } from "./socket-context";

// Attempts on one provider before the socket moves to the next provider in the list.
const RECONNECT_ATTEMPTS_PER_PROVIDER = 3;
const HEAD_TIMEOUT_MS = 30_000;

const SocketContextProvider = ({ children }: { children: React.ReactNode }) => {
  const [providers] = useState(() =>
    config.network_type === "localnet"
      ? []
      : createRoundRobin(config.socket.urls ?? []).order(),
  );
  const [index, setIndex] = useState(0);
  const stallsRef = useRef(0);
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
    let timer: ReturnType<typeof setTimeout> | undefined;
    let height = 0;
    let rotating = false;
    const rotate = () => {
      if (rotating) return;
      rotating = true;
      socket.disconnect();
      setIndex((current) => current + 1);
    };
    const stop = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const watch = () => {
      stop();
      // Slow down after a full round of stalled providers (e.g. a chain halt).
      const rounds = Math.floor(stallsRef.current / providers.length);
      timer = setTimeout(
        () => {
          stallsRef.current++;
          rotate();
        },
        HEAD_TIMEOUT_MS * 2 ** Math.min(rounds, 2),
      );
    };
    const connect = () => {
      height = 0;
      if (providers.length > 1) watch();
    };
    const onHead = (head: { head_block_num?: unknown }) => {
      if (timer === undefined) return;
      const next = advancingHead(head, height);
      if (next === null) return;
      // A lone cached snapshot after connecting doesn't prove recovery.
      if (height > 0) stallsRef.current = 0;
      height = next;
      watch();
    };
    socket.on("connect", connect);
    socket.on("disconnect", stop);
    socket.on("chainInfo", onHead);
    socket.io.on("reconnect_failed", rotate);
    socket.connect();
    return () => {
      stop();
      socket.off("connect", connect);
      socket.off("disconnect", stop);
      socket.off("chainInfo", onHead);
      socket.io.off("reconnect_failed", rotate);
      if (!rotating) socket.disconnect();
    };
  }, [socket, providers]);

  return <SocketContext value={socket}>{children}</SocketContext>;
};

export { SocketContextProvider };
