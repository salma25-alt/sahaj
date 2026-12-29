import "dotenv/config";
import http from "node:http";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { attachChatSocket } from "./sockets/chatSocket.js";

const PORT = Number(process.env.PORT) || 5014;
const server = http.createServer(app);
attachChatSocket(server);

async function startServer() {
  try {
    await connectDB();
    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
}

startServer();