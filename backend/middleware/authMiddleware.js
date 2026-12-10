const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { normalizeRole } = require("../utils/roles");


const authMiddleware = async (req, res, next) => {
  try {
    // Prefer the httpOnly cookie when present
    let token = req.cookies?.access_token;

    // Fall back to the Authorization header (existing frontend flow)
    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
      }
    }

    if (!token) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const dbUser = await User.findById(decoded.id).select("isActive").lean();
    if (!dbUser || dbUser.isActive === false) {
      return res.status(401).json({ message: "Your account is inactive. Please contact the administrator." });
    }
    req.user = { ...decoded, role: normalizeRole(decoded.role) };
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
};

module.exports = authMiddleware;
