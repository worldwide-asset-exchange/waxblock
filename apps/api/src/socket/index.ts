import { Server, type Socket } from "socket.io";
import type { Server as HttpServer } from "node:http";
import logger = require("../config/logger");
import globals = require("node-global-storage");
import crons = require("../crons");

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
  logger.info(`Client ${socket.id} connected`);

  const clients = await io.allSockets();
  if (clients.size == 1) {   
    crons.startRealtimeCronJobs();
  }

  const cacheData = globals.get("cacheData");
  socket.emit("statistics", cacheData.statistics);

  socket.on("join", onJoinRoom(socket));
  socket.on("leave", onLeaveRoom(socket));

  socket.on("disconnect", onDisconnect(socket));
  socket.on("disconnecting", onDisconnecting(socket));
  
  socket.on("error", onError(socket));
};

const onDisconnect = (socket: Socket) => async () => {
  logger.info(`Client ${socket.id} disconnected`);

  const clients = await io.allSockets();
  if (clients.size == 0) {    
    crons.stopRealtimeCronJobs();
  }
};

const onDisconnecting = (socket: Socket) => () => {
  logger.info(`Client ${socket.id} disconnecting`);
};

const onJoinRoom = (socket: Socket) => (room: string) => {
  logger.info(`Client ${socket.id} join room ${room} `);
  socket.join(room);

  switch (room) {
    case "transactions":
      //socket.emit("transactions", [{ trx_id: "52345234" }]);
      break;
  }
};

const onLeaveRoom = (socket: Socket) => (room: string) => {
  logger.info(`Client ${socket.id} leave room ${room}`);
  socket.leave(room);
};

const onError = (socket: Socket) => (err: unknown) => {
  logger.info(`Client ${socket.id} error`, err);
};

export = { createServer };
