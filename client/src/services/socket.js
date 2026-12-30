import { io } from "socket.io-client";
import { getStoredToken } from "./api.js";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5014";

export function createChatSocket() {
  return io(SOCKET_URL, {
    auth: { token: getStoredToken() },
    transports: ["websocket", "polling"],
  });
}
