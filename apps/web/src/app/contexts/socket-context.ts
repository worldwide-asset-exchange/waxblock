import { createContext } from "react";

import type { SocketContextValue } from "../types/socket";

export const SocketContext = createContext<SocketContextValue>(null);
