import jwt from "jsonwebtoken";

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authorization token required." });
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.purpose !== "access" || !payload.sub) {
      return res.status(401).json({ error: "Invalid access token." });
    }
    req.userId = payload.sub;
    next();
  } catch {
    return res.status(401).json({ error: "Token is invalid or expired." });
  }
}