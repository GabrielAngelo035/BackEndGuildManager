const express = require("express");
const jwt = require("jsonwebtoken");
const pool = require("../database/mysql.js");
const bcrypt = require("bcrypt");
const DataUser = require("../models/datauser.js"); // seu modelo Mongoose 
const router = express.Router();
const SECRET = process.env.JWT_SECRET;
const authorize = require("../middlewares/authorize.js");
// --- Users Register ---
router.post("/register", async (req, res) => {
  const { email, senha, role, name, ageReal, nickName, ageGame, description, type, classGame } = req.body;

  if (!email || !senha)
    return res.status(400).json({ error: "Email e senha são obrigatórios" });

  const conn = await pool.getConnection();
  await conn.beginTransaction();

  try {
    // verify if email exits
    const [existing] = await conn.query("SELECT id FROM users WHERE email = ?", [email]);
    if (existing.length > 0) {
      await conn.rollback();
      conn.release();
      return res.status(400).json({ error: "Email já cadastrado" });
    }

    // password criptograph
    const senhaHash = await bcrypt.hash(senha, 10);

    // Create users 
    const [userResult] = await conn.query(
      "INSERT INTO users (email, senha, role) VALUES (?, ?, ?)",
      [email, senhaHash, role || "walker"]
    );

    const userId = userResult.insertId;

    // create dadosusersql
    const [dadosResult] = await conn.query(
      "INSERT INTO dadosusersql (user_id, name, ageReal, nickName, ageGame, description, type, classGame) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [userId, name || null, ageReal || null, nickName || null, ageGame || null, description || null, type || null, classGame || null]
    );

    await conn.commit();
    conn.release();

    // 3️⃣ Gera o token JWT
    const token = jwt.sign(
      {
        id: userId,
        email,
        role: role || "walker",
        name: nickName || email.split("@")[0],
      },
      SECRET,
      { expiresIn: "2h" }
    );

    res.status(201).json({
      message: "Usuário registrado com sucesso",
      token,
      user: {
        id: userId,
        email,
        role: role || "walker",
        name,
        nickName,
        ageReal,
        ageGame,
        description,
        type,
        classGame,
      },
    });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error(err);
    res.status(500).json({ error: "Erro ao registrar usuário" });
  }
});

// --- LOGIN ---
router.post("/login", async (req, res) => {
  const { email, senha } = req.body;

  if (!email || !senha)
    return res.status(400).json({ error: "Email e senha são obrigatórios" });

  try {
    // Faz JOIN para trazer os dados do usuário e de dadosusersql
    const [rows] = await pool.query(
      `SELECT 
          u.id, u.email, u.senha, u.role,
          d.id AS dadosUserSQL_id, d.user_id, d.name, d.ageReal, d.nickName, 
          d.ageGame, d.description, d.type, d.classGame, d.guild_id
       FROM users u
       LEFT JOIN dadosusersql d ON d.user_id = u.id
       WHERE u.email = ?`,
      [email]
    );

    const user = rows[0];
    if (!user) return res.status(401).json({ error: "Usuário não encontrado" });

    // Valida senha
    const senhaValida = await bcrypt.compare(senha, user.senha);
    if (!senhaValida) return res.status(401).json({ error: "Senha incorreta" });

    // Gera token
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.nickName || user.email.split("@")[0],
      },
      SECRET,
      { expiresIn: "1h" }
    );

    delete user.senha;

    // 🔹 Busca fotos no MongoDB
    const mongoUser = await DataUser.findOne({ user_id: user.id }).lean();

    // 🔹 Junta tudo no objeto de resposta
    const userResponse = {
      ...user,
      photoperfil: mongoUser?.photoperfil || null,
      photopaisagem: mongoUser?.photopaisagem || null,
    };

    res.json({
      token,
      user: userResponse,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao fazer login" });
  }
});

// --- RESET PASSWORD (ADMIN/UNSECURE) ---
// ATENÇÃO: Esta rota é insegura! Proteja-a com middleware de admin.
router.put("/password/reset/:id", authorize("admin"), async (req, res) => {
  const { id } = req.params;
  const { newPassword } = req.body; // Recebe apenas a nova senha

  // 1. Validação da nova senha
  if (!newPassword) {
    return res.status(400).json({ error: "A nova senha é obrigatória" });
  }
  if (newPassword.length < 4) {
    return res
      .status(400)
      .json({ error: "Nova senha deve ter pelo menos 6 caracteres" });
  }

  try {
    // 2. Criptografar a nova senha
    const novaSenhaHash = await bcrypt.hash(newPassword, 10);

    // 3. Atualizar a senha diretamente no banco de dados
    const [result] = await pool.query(
      "UPDATE users SET senha = ? WHERE id = ?",
      [novaSenhaHash, id]
    );

    // 4. Verificar se o usuário foi encontrado e atualizado
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    res.status(200).json({ message: "Senha atualizada com sucesso" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao atualizar senha" });
  }
});

module.exports = router;
