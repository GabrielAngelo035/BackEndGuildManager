// src/config/roles.js

// Hierarquia do menor → maior privilégio
const rolesHierarchy = ["walker", "member", "sub-leader", "leader", "admin"];

function hasPermission(userRole, requiredRole) {
  const userIndex = rolesHierarchy.indexOf(userRole);
  const requiredIndex = rolesHierarchy.indexOf(requiredRole);

  // Evita erros se a role não existir
  if (userIndex === -1 || requiredIndex === -1) return false;

  // Usuário só tem acesso se o nível dele for >= ao exigido
  return userIndex >= requiredIndex;
}

module.exports = { hasPermission, rolesHierarchy };
