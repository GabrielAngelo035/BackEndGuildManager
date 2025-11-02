// src/middlewares/authorize.js

const jwt = require("jsonwebtoken");
const { hasPermission } = require("../config/roles");

const SECRET = process.env.JWT_SECRET || "chave-secreta-super-segura";

function authorize(requiredRole) {
  return (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader)
      return res.status(401).json({ error: "Token não enviado" });

    const token = authHeader.split(" ")[1];
    try {
      const user = jwt.verify(token, SECRET);

      // Verifica se o usuário tem permissão
      if (!hasPermission(user.role, requiredRole)) {
        return res
          .status(403)
          .json({ error: "Sem permissão suficiente para acessar esta rota" });
      }

      // Salva o usuário no request para uso futuro
      req.user = user;
      next();
    } catch (err) {
      return res.status(401).json({ error: "Token inválido ou expirado" });
    }
  };
}

module.exports = authorize;
