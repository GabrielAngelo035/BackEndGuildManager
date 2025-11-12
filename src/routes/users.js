const express = require("express");
const jwt = require("jsonwebtoken");
const pool = require("../database/mysql.js");
const bcrypt = require("bcrypt");
const DataUser = require("../models/datauser.js"); // Modelo Mongoose
const authorize = require("../middlewares/authorize.js");
const router = express.Router();
const SECRET = process.env.JWT_SECRET;

router.patch("/updateuser/:id", authorize("walker"), async (req, res) => {
  const { id } = req.params;
  const {
    email,
    senha,
    role,
    name,
    ageReal,
    nickName,
    ageGame,
    description,
    type,
    classGame,
    photoperfil,
    photopaisagem
  } = req.body;

  const conn = await pool.getConnection();
  await conn.beginTransaction();

  try {
    // 🔹 Verificar se email já existe no MySQL
    if (email) {
      const [emailCheck] = await conn.query(
        "SELECT id FROM users WHERE email = ? AND id != ?",
        [email, id]
      );
      if (emailCheck.length > 0) {
        await conn.rollback();
        conn.release();
        return res.status(400).json({ error: "Email já usado por outro usuário" });
      }
    }

    // 🔹 Atualização dinâmica MySQL - tabela users
    const fieldsUser = [];
    const valuesUser = [];

    if (email) fieldsUser.push("email = ?"), valuesUser.push(email);
    if (role) fieldsUser.push("role = ?"), valuesUser.push(role);
    if (senha) {
      const hash = await bcrypt.hash(senha, 10);
      fieldsUser.push("senha = ?"), valuesUser.push(hash);
    }

    if (fieldsUser.length > 0) {
      valuesUser.push(id);
      await conn.query(`UPDATE users SET ${fieldsUser.join(", ")} WHERE id = ?`, valuesUser);
    }

    // 🔹 Atualização dinâmica MySQL - tabela dadosusersql
    const fieldsData = [];
    const valuesData = [];

    if (name) fieldsData.push("name = ?"), valuesData.push(name);
    if (ageReal) fieldsData.push("ageReal = ?"), valuesData.push(ageReal);
    if (nickName) fieldsData.push("nickName = ?"), valuesData.push(nickName);
    if (ageGame) fieldsData.push("ageGame = ?"), valuesData.push(ageGame);
    if (description) fieldsData.push("description = ?"), valuesData.push(description);
    if (type) fieldsData.push("type = ?"), valuesData.push(type);
    if (classGame) fieldsData.push("classGame = ?"), valuesData.push(classGame);

    if (fieldsData.length > 0) {
      valuesData.push(id);
      await conn.query(
        `UPDATE dadosusersql SET ${fieldsData.join(", ")} WHERE user_id = ?`,
        valuesData
      );
    }

    // 🔹 Atualização MongoDB via Mongoose
    const mongoUpdate = {};
    if (photoperfil) mongoUpdate.photoperfil = photoperfil;
    if (photopaisagem) mongoUpdate.photopaisagem = photopaisagem;

    if (Object.keys(mongoUpdate).length > 0) {
      const result = await DataUser.findOneAndUpdate(
        { user_id: parseInt(id) },
        { user_id: parseInt(id), ...mongoUpdate },
        { upsert: true, new: true } // cria se não existir
      );
    }

    await conn.commit();
    conn.release();

    console.log("✅ Usuário atualizado com sucesso:", id);
    res.status(200).json({ message: "Usuário atualizado com sucesso ✅" });

  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("❌ Erro ao atualizar usuário:", err);
    res.status(500).json({ error: "Erro ao atualizar usuário" });
  }
});

router.get("/getusersbyname", async (req, res) => {
  // 1. Obter o nome de busca da query string (ex: /getusersbyname?name=joao)
  const { name } = req.query;

  // 2. Verificar se o nome foi fornecido
  if (!name) {
    return res.status(400).json({ error: "O parâmetro 'name' é obrigatório na query string." });
  }

  // 3. Estabelecer conexão com o MySQL
  const conn = await pool.getConnection();

  try {
    // 4. Buscar IDs dos usuários na tabela dadosusersql cujo nome contenha o valor fornecido
    // O 'COLLATE utf8mb4_general_ci' e o 'LOWER' ajudam a garantir que a busca não seja sensível a maiúsculas/minúsculas.
    // O LIKE '%${name}%' busca por qualquer registro que contenha a string 'name'.
    const [dataUsersSQL] = await conn.query(
      `SELECT user_id, name, ageReal, nickName, ageGame, description, type, classGame 
       FROM dadosusersql 
       WHERE name LIKE ? 
       ORDER BY name ASC`,
      [`%${name}%`] // Usa '%' para busca parcial
    );

    // 5. Se nenhum usuário for encontrado, retornar um array vazio.
    if (dataUsersSQL.length === 0) {
      conn.release();
      return res.status(200).json([]);
    }

    // 6. Extrair os user_ids encontrados para a próxima busca
    const userIds = dataUsersSQL.map(user => user.user_id);

    // 7. Buscar informações de login (email, role) na tabela users
    const [usersData] = await conn.query(
      `SELECT id, email, role FROM users WHERE id IN (?)`,
      [userIds]
    );

    // 8. Buscar dados do MongoDB (fotos) para os user_ids encontrados
    const dataUsersMongo = await DataUser.find({ user_id: { $in: userIds } }).lean();

    // 9. Mapear e combinar os dados das 3 fontes (dadosusersql, users, DataUser)
    const combinedUsers = dataUsersSQL.map(sqlData => {
      // Encontrar dados de login correspondentes
      const userData = usersData.find(u => u.id === sqlData.user_id);
      // Encontrar dados do MongoDB (fotos) correspondentes
      const mongoData = dataUsersMongo.find(m => m.user_id === sqlData.user_id);

      return {
        id: sqlData.user_id,
        email: userData ? userData.email : null,
        role: userData ? userData.role : null,
        name: sqlData.name,
        ageReal: sqlData.ageReal,
        nickName: sqlData.nickName,
        ageGame: sqlData.ageGame,
        description: sqlData.description,
        type: sqlData.type,
        classGame: sqlData.classGame,
        photoperfil: mongoData ? mongoData.photoperfil : null,
        photopaisagem: mongoData ? mongoData.photopaisagem : null,
        // Adicione outros campos do DataUser conforme necessário
      };
    });

    // 10. Retornar a lista de usuários combinados
    res.status(200).json(combinedUsers);

  } catch (err) {
    console.error("❌ Erro ao buscar usuários por nome:", err);
    res.status(500).json({ error: "Erro ao buscar usuários por nome" });
  } finally {
    // 11. Liberar a conexão com o MySQL
    conn.release();
  }
});

//usuario entra na guilda 
router.patch("/updateuserguild/:iduser/:idguild", authorize("walker"), async (req, res) => {
  const { iduser, idguild } = req.params;

  try {
    const [result] = await pool.query(
      `UPDATE dadosusersql 
       SET guild_id = ? 
       WHERE id = ?`,
      [idguild, iduser]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Usuário não encontrado." });
    }

    res.status(200).json({ message: "Guilda atribuída ao usuário com sucesso." });
  } catch (error) {
    console.error("Erro ao atualizar guilda do usuário:", error);
    res.status(500).json({ message: "Erro no servidor.", error });
  }
});

router.delete("/leaveguild/:iduser", authorize("walker"), async (req, res) => {
  const { iduser } = req.params;

  try {
    const [result] = await pool.query(
      `UPDATE dadosusersql 
       SET guild_id = NULL 
       WHERE id = ?`,
      [iduser]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Usuário não encontrado ou já sem guilda." });
    }

    res.status(200).json({ message: "Usuário removido da guilda com sucesso." });
  } catch (error) {
    console.error("Erro ao remover usuário da guilda:", error);
    res.status(500).json({ message: "Erro no servidor.", error });
  }
});


// ROTA NOVA: Buscar dados completos de UM usuário por ID
router.get("/getuser/:id", authorize("walker"), async (req, res) => {
  const { id } = req.params;
  const conn = await pool.getConnection();

  try {
    // 1. Buscar dados do MySQL (users e dadosusersql)
    const [sqlData] = await conn.query(
      `
  SELECT
    u.id, u.email, u.role,
    d.name, d.ageReal, d.nickName, d.ageGame,
    d.\`description\`, d.\`type\`, d.\`classGame\`, d.guild_id
  FROM users u
  LEFT JOIN dadosusersql d ON u.id = d.user_id
  WHERE u.id = ?
  `,
      [id]
    );


    if (sqlData.length === 0) {
      conn.release();
      return res.status(404).json({ error: "Usuário não encontrado" });
    }

    const userData = sqlData[0];

    // 2. Buscar dados do MongoDB (fotos)
    const mongoData = await DataUser.findOne({ user_id: id }).lean();

    // 3. Combinar dados
    const combinedUser = {
      ...userData,
      photoperfil: mongoData ? mongoData.photoperfil : null,
      photopaisagem: mongoData ? mongoData.photopaisagem : null,
    };

    res.status(200).json(combinedUser);

  } catch (err) {
    console.error("❌ Erro ao buscar usuário por ID:", err);
    res.status(500).json({ error: "Erro ao buscar usuário" });
  } finally {
    conn.release();
  }
});

// ROTA: Buscar todos os usuários de uma determinada guilda (com foto de perfil)
router.get("/getusersbyguild/:idguild", authorize("walker"), async (req, res) => {
  const { idguild } = req.params;
  const conn = await pool.getConnection();

  try {
    // 1️⃣ Buscar dados dos usuários que pertencem à guilda
    const [guildUsers] = await conn.query(
      `
      SELECT 
        d.user_id,
        d.nickName,
        d.classGame,
        d.ageGame,
        u.role
      FROM dadosusersql d
      LEFT JOIN users u ON d.user_id = u.id
      WHERE d.guild_id = ?
      ORDER BY d.nickName ASC
      `,
      [idguild]
    );

    // 2️⃣ Se não houver usuários
    if (guildUsers.length === 0) {
      conn.release();
      return res.status(200).json([]);
    }

    // 3️⃣ Pegar IDs dos usuários encontrados
    const userIds = guildUsers.map(u => u.user_id);

    // 4️⃣ Buscar dados do MongoDB (fotos de perfil/paisagem)
    const mongoData = await DataUser.find(
      { user_id: { $in: userIds } },
      { user_id: 1, photoperfil: 1, photopaisagem: 1 }
    ).lean();

    // 5️⃣ Combinar dados do MySQL e MongoDB
    const combined = guildUsers.map(u => {
      const mongo = mongoData.find(m => m.user_id === u.user_id);
      return {
        id: u.user_id,
        nickName: u.nickName,
        classGame: u.classGame,
        ageGame: u.ageGame,
        role: u.role,
        photoperfil: mongo ? mongo.photoperfil : null,
        photopaisagem: mongo ? mongo.photopaisagem : null,
      };
    });

    // 6️⃣ Enviar resposta
    res.status(200).json(combined);

  } catch (err) {
    console.error("❌ Erro ao buscar usuários da guilda:", err);
    res.status(500).json({ error: "Erro ao buscar usuários da guilda" });
  } finally {
    conn.release();
  }
});

// ROTA NOVA: Buscar todos os usuários ordenados por 'stars' (Ranking)
// ATUALIZADO: Inclui usuários com 0 ou NULL estrelas
router.get("/getusersbyrank", authorize("walker"), async (req, res) => {
  const conn = await pool.getConnection();

  try {
    // 1️⃣ Buscar dados do MySQL (dadosusersql + users)
    // Usamos COALESCE para tratar 'stars' NULL como 0
    // Removemos o WHERE para incluir todos os usuários
    const [usersRanking] = await conn.query(
      `
      SELECT 
        d.user_id,
        d.nickName,
        d.classGame,
        COALESCE(d.stars, 0) AS stars,  -- Trata NULL como 0
        u.role,
        d.ageGame
      FROM dadosusersql d
      LEFT JOIN users u ON d.user_id = u.id
      -- (Cláusula WHERE removida)
      ORDER BY stars DESC, d.nickName ASC  -- Ordena pelo 'stars' (que agora inclui 0s)
      `
    );

    // 2️⃣ Se não houver usuários (tabela dadosusersql vazia)
    if (usersRanking.length === 0) {
      conn.release();
      return res.status(200).json([]);
    }

    // 3️⃣ Pegar IDs dos usuários encontrados
    const userIds = usersRanking.map(u => u.user_id);

    // 4️⃣ Buscar dados do MongoDB (fotos)
    const mongoData = await DataUser.find(
      { user_id: { $in: userIds } },
      { user_id: 1, photoperfil: 1, photopaisagem: 1 } // Projeção
    ).lean();

    // 5️⃣ Combinar dados do MySQL e MongoDB
    const combinedRanking = usersRanking.map(u => {
      const mongo = mongoData.find(m => m.user_id === u.user_id);
      return {
        id: u.user_id,
        nickName: u.nickName,
        classGame: u.classGame,
        stars: u.stars, // Este valor já será 0 se era NULL no banco
        role: u.role,
        ageGame: u.ageGame,
        photoperfil: mongo ? mongo.photoperfil : null,
        photopaisagem: mongo ? mongo.photopaisagem : null,
      };
    });

    // 6️⃣ Enviar resposta
    res.status(200).json(combinedRanking);

  } catch (err) {
    console.error("❌ Erro ao buscar ranking de usuários:", err);
    res.status(500).json({ error: "Erro ao buscar ranking de usuários" });
  } finally {
    conn.release();
  }
});

// ... (resto do seu código de users.js, como /updateuserguild, /leaveguild, etc.)
module.exports = router;

