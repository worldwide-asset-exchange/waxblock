import { Server, type Socket } from "socket.io";
import type { Server as HttpServer } from "node:http";
import logger from "../config/logger.js";
import globals from "node-global-storage";
import crons from "../crons/index.js";

let io: Server;
const createServer = (server: HttpServer) => {
  io = new Server(server, {
    path: "/socket",
    cors: {
      origin: "*",
    },
  });

  io.on("connection", onConnection);

  return io;
};

const onConnection = async (socket: Socket) => {
  const clients = await io.allSockets();
  if (clients.size == 1) {
    crons.startRealtimeCronJobs();
  }

  const cacheData = globals.get("cacheData");
  socket.emit("statistics", cacheData.statistics);

  socket.on("join", (room: string) => socket.join(room));
  socket.on("leave", (room: string) => socket.leave(room));
  socket.on("disconnect", onDisconnect);
  socket.on("error", (err: unknown) =>
    logger.warn({ err, socketId: socket.id }, "Socket client error"),
  );
};

const onDisconnect = async () => {
  const clients = await io.allSockets();
  if (clients.size == 0) {
    crons.stopRealtimeCronJobs();
  }
};

export default { createServer };
