const express = require("express");
const jwt = require("jsonwebtoken");
const pool = require("../database/mysql.js");
const bcrypt = require("bcrypt");
const DataGuild = require("../models/dataguild.js"); // Modelo Mongoose
const authorize = require("../middlewares/authorize.js");
const router = express.Router();
const SECRET = process.env.JWT_SECRET;

// Atualiza dados da guilda
router.patch("/updateguild/:id", authorize("leader"), async (req, res) => {
    const { id } = req.params; // ID da guild (SQL)
    const leaderid = req.user.id; // Nome do líder do middleware de autorização
    const { name, type, stars, description, photoperfil, photopaisagem } = req.body;

    try {
        // 1. Verificar se a guild existe e se o usuário é o líder
        const [rows] = await pool.query(
            "SELECT userleader_id FROM guildsql WHERE id = ?", [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({ error: "Guild não encontrada." });
        }

        if (rows[0].userleader_id !== leaderid) {
            return res.status(403).json({ error: "Proibido: você não é o líder desta guild." });
        }

        // 2. Preparar dados para atualização
        const sqlUpdates = {};
        if (name !== undefined) sqlUpdates.name = name;
        if (type !== undefined) sqlUpdates.type = type;
        if (stars !== undefined) sqlUpdates.stars = stars;
        if (description !== undefined) sqlUpdates.description = description;

        const noSqlUpdates = {};
        if (photoperfil !== undefined) noSqlUpdates.photoperfil = photoperfil;
        if (photopaisagem !== undefined) noSqlUpdates.photopaisagem = photopaisagem;

        // 3. Criar lista de promessas de atualização
        const updatePromises = [];

        if (Object.keys(sqlUpdates).length > 0) {
            updatePromises.push(
                pool.query("UPDATE guildsql SET ? WHERE id = ?", [sqlUpdates, id])
            );
        }

        if (Object.keys(noSqlUpdates).length > 0) {
            updatePromises.push(
                DataGuild.findOneAndUpdate(
                    { guild_id: id },
                    { $set: noSqlUpdates },
                    { new: true, upsert: true }
                )
            );
        }

        if (updatePromises.length === 0) {
            return res.status(400).json({ message: "Nenhum dado válido para atualização foi fornecido." });
        }

        // 4. Executar atualizações
        await Promise.all(updatePromises);
        res.status(200).json({ message: "Guild atualizada com sucesso!" });

    } catch (error) {
        console.error("Erro ao atualizar guild:", error);
        res.status(500).json({ error: "Erro no servidor ao atualizar a guild." });
    }
});

// Cria nova guilda
router.post("/create", authorize("admin"), async (req, res) => {
    const { name, leader, type, stars, description, userleader_id, photoperfil, photopaisagem } = req.body;

    if (!name || !leader) {
        return res.status(400).json({ error: "O nome da guild e o líder são obrigatórios." });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        // 🔹 1. Verificar se o líder já tem uma guilda
        const [existingGuild] = await connection.query(
            "SELECT id FROM guildsql WHERE userleader_id = ?",
            [userleader_id]
        );

        if (existingGuild.length > 0) {
            await connection.rollback();
            connection.release();
            return res.status(400).json({ error: "Este líder já possui uma guilda e não pode criar outra." });
        }

        // 🔹 2. Dados SQL (guildsql)
        const sqlData = {
            name,
            leader,
            type: type || "default",
            stars: stars || 0,
            description: description || "",
            userleader_id: userleader_id || null
        };

        // 🔹 3. Inserir no SQL
        const [insertResult] = await connection.query("INSERT INTO guildsql SET ?", [sqlData]);
        const newGuildId = insertResult.insertId;

        // 🔹 4. Dados Mongo
        const noSqlData = new DataGuild({
            guild_id: newGuildId,
            photoperfil: photoperfil || null,
            photopaisagem: photopaisagem || null
        });

        await noSqlData.save();
        
        await connection.query(
          "UPDATE dadosusersql SET guild_id = ? WHERE user_id = ?",
          [newGuildId,userleader_id]  
        );

        await connection.commit();
        res.status(201).json({ message: "Guild criada com sucesso!", guildId: newGuildId });

    } catch (error) {
        if (connection) await connection.rollback();
        console.error("Erro ao criar guild:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ error: "Já existe uma guild com esse nome." });
        }

        res.status(500).json({ error: "Erro no servidor ao criar a guild." });

    } finally {
        if (connection) connection.release();
    }
});

// Busca dados de uma guild específica por ID
router.get("/getguild/:id", authorize("walker"), async (req, res) => {
    const { id } = req.params;

    try {
        // 1. Vamos buscar os dados do SQL e do Mongo em paralelo
        const [sqlPromise, noSqlPromise] = [
            pool.query("SELECT * FROM guildsql WHERE id = ?", [id]),
            DataGuild.findOne({ guild_id: id }).lean() // .lean() retorna um objeto JS puro
        ];

        // Aguarda as duas buscas terminarem
        const [sqlResult, noSqlData] = await Promise.all([sqlPromise, noSqlPromise]);

        const [sqlRows] = sqlResult; // O resultado do pool vem num array

        // 2. Verificar se a guild existe (baseado no SQL)
        if (sqlRows.length === 0) {
            return res.status(404).json({ error: "Guild não encontrada." });
        }

        const sqlData = sqlRows[0];

        // 3. Combinar os dados
        // Usamos os dados do SQL como base e adicionamos os do Mongo
        const combinedData = {
            ...sqlData, // Inclui id, name, leader, type, stars, description, etc.
            photoperfil: noSqlData ? noSqlData.photoperfil : null,
            photopaisagem: noSqlData ? noSqlData.photopaisagem : null
        };

        res.status(200).json(combinedData);

    } catch (error) {
        console.error("Erro ao buscar guild por ID:", error);
        res.status(500).json({ error: "Erro no servidor ao buscar a guild." });
    }
});

// Busca dados de uma guild específica por NOME
router.get("/getguild/name/:name", authorize("walker"), async (req, res) => {
    const nameParam = `%${req.params.name}%`; // ✨ CORREÇÃO AQUI

    try {
        // 2. A query agora usa o placeholder (?) para a string já formatada
        const [rows] = await pool.query(
            "SELECT * FROM guildsql WHERE name LIKE ?", // '?' fora das aspas
            [nameParam] // Usa a variável formatada
        );

        // 2. Verificar se a guild existe
        if (rows.length === 0) {
            return res.status(404).json({ error: "Guild não encontrada com esse nome." });
        }

        const sqlData = rows[0];
        const guildId = sqlData.id; // Pega o ID da guild encontrada no SQL

        // 3. Buscar os dados no Mongo usando o ID que encontramos
        const noSqlData = await DataGuild.findOne({ guild_id: guildId }).lean();

        // 4. Combinar os dados (igual à busca por ID)
        const combinedData = {
            ...sqlData,
            photoperfil: noSqlData ? noSqlData.photoperfil : null,
            photopaisagem: noSqlData ? noSqlData.photopaisagem : null
        };

        res.status(200).json(combinedData);

    } catch (error) {
        console.error("Erro ao buscar guild por nome:", error);
        res.status(500).json({ error: "Erro no servidor ao buscar a guild." });
    }
});

// ... (outras importações no topo de guild.js)

// ROTA NOVA: Buscar TODAS as guildas
router.get("/getall", authorize("walker"), async (req, res) => {
    try {
        // 1. Buscar todos os dados do SQL
        const [sqlGuilds] = await pool.query("SELECT * FROM guildsql ORDER BY name ASC");

        if (sqlGuilds.length === 0) {
            return res.status(200).json([]); // Retorna array vazio se não houver guildas
        }

        // 2. Extrair todos os IDs
        const guildIds = sqlGuilds.map(g => g.id);

        // 3. Buscar todos os dados do Mongo correspondentes
        const mongoGuilds = await DataGuild.find({ guild_id: { $in: guildIds } }).lean();

        // 4. Combinar os dados
        const combinedGuilds = sqlGuilds.map(sqlGuild => {
            const mongoData = mongoGuilds.find(m => m.guild_id === sqlGuild.id);
            return {
                ...sqlGuild,
                photoperfil: mongoData ? mongoData.photoperfil : null,
                photopaisagem: mongoData ? mongoData.photopaisagem : null
            };
        });

        res.status(200).json(combinedGuilds);

    } catch (error) {
        console.error("Erro ao buscar todas as guildas:", error);
        res.status(500).json({ error: "Erro no servidor ao buscar guildas." });
    }
});


module.exports = router;
