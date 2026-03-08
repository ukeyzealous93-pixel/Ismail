import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import path from "path";

async function startServer() {
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ server });

  const PORT = 3000;

  // Store active rooms and their participants
  // Room ID -> { broadcaster: WebSocket, viewer: WebSocket }
  const rooms = new Map<string, { broadcaster?: WebSocket; viewer?: WebSocket }>();

  wss.on("connection", (ws) => {
    let currentRoom: string | null = null;
    let currentRole: "broadcaster" | "viewer" | null = null;

    ws.on("message", (data) => {
      const message = JSON.parse(data.toString());

      switch (message.type) {
        case "join": {
          const { roomId, role } = message;
          currentRoom = roomId;
          currentRole = role;

          if (!rooms.has(roomId)) {
            rooms.set(roomId, {});
          }

          const room = rooms.get(roomId)!;
          room[role as "broadcaster" | "viewer"] = ws;

          // Notify the other participant if they exist
          const otherRole = role === "broadcaster" ? "viewer" : "broadcaster";
          const otherWs = room[otherRole];
          if (otherWs && otherWs.readyState === WebSocket.OPEN) {
            otherWs.send(JSON.stringify({ type: "peer-joined", role }));
            ws.send(JSON.stringify({ type: "peer-joined", role: otherRole }));
          }
          break;
        }

        case "signal": {
          if (!currentRoom) return;
          const room = rooms.get(currentRoom);
          if (!room) return;

          const targetRole = currentRole === "broadcaster" ? "viewer" : "broadcaster";
          const targetWs = room[targetRole];

          if (targetWs && targetWs.readyState === WebSocket.OPEN) {
            targetWs.send(JSON.stringify({
              type: "signal",
              data: message.data,
              from: currentRole
            }));
          }
          break;
        }
      }
    });

    ws.on("close", () => {
      if (currentRoom && currentRole) {
        const room = rooms.get(currentRoom);
        if (room) {
          delete room[currentRole];
          if (!room.broadcaster && !room.viewer) {
            rooms.delete(currentRoom);
          } else {
            // Notify the other participant
            const otherRole = currentRole === "broadcaster" ? "viewer" : "broadcaster";
            const otherWs = room[otherRole];
            if (otherWs && otherWs.readyState === WebSocket.OPEN) {
              otherWs.send(JSON.stringify({ type: "peer-left", role: currentRole }));
            }
          }
        }
      }
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(process.cwd(), "dist", "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
