import express from "express";
import cors from "cors";
import { getDbStatus } from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import intakeRoutes from "./routes/intakeRoutes.js";
import sessionRoutes from "./routes/sessionRoutes.js";

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      const isAllowed =
        allowedOrigins.includes(origin) ||
        /^https:\/\/[a-z0-9-]+-salma25-alt\.vercel\.app$/i.test(origin) ||
        /^https:\/\/sahaj-[a-z0-9-]+\.vercel\.app$/i.test(origin);
      return cb(null, isAllowed);
    },
  })
);

app.use(express.json({ limit: "16kb" }));


app.get("/api/health", (req, res) => {
  const dbStatus = getDbStatus();
  const isHealthy = dbStatus === "connected";

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ok" : "degraded",
    db: dbStatus,
    uptimeSeconds: Math.floor(process.uptime()),
  });
});


app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/intake", intakeRoutes);
app.use("/api/sessions", sessionRoutes);


app.use((req, res) => {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});


app.use((err, req, res, next) => {
  console.error("Unhandled error:", err.message);

  if (err.name === "ValidationError") {
    return res.status(400).json({ error: err.message });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: "Duplicate resource conflict." });
  }

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error:
      process.env.NODE_ENV === "production" && statusCode === 500
        ? "Internal server error"
        : err.message,
  });
});


export default app;