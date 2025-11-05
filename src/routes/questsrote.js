const express = require("express");
const router = express.Router();
const Quest = require("../models/quests");
const authorize = require("../middlewares/authorize");

router.post("/create", authorize("admin"), async (req, res) => {
    try {
        const { name, description, levelDifficulty, reward, photo } = req.body;
        const contratante_id = req.user.id; 

        // Validação 
        if (!name || !description || !levelDifficulty || !reward) {
            return res.status(400).json({ error: "Campos obrigatórios: name, description, levelDifficulty, reward." });
        }

        const newQuest = new Quest({
            name,
            description,
            photo: photo, // 7. Salvar a URL (string) vinda do req.body
            levelDifficulty,
            reward,
            contratante_id
        });

        await newQuest.save();
        res.status(201).json({ message: "Quest criada com sucesso!", quest: newQuest });

    } catch (error) {
        console.error("Erro ao criar quest:", error);
        if (error.name === 'ValidationError') {
            return res.status(400).json({ error: error.message });
        }
        res.status(500).json({ error: "Erro no servidor ao criar a quest." });
    }
});

// --------------------------------------------------------------------------------
// [READ] Buscar todas as Quests 
// --------------------------------------------------------------------------------
router.get("/getall", authorize("walker"), async (req, res) => {
    try {
        // [MUDANÇA] Adicionado o filtro 'completed: false'
        const quests = await Quest.find({
            contratado_id: null,
            completed: false
        })
            .populate("contratante_id", "name username")
            .populate("contratado_id", "name username")
            .sort({ dataCriacao: -1 });

        res.status(200).json(quests);

    } catch (error) {
        console.error("Erro ao buscar todas as quests:", error);
        res.status(500).json({ error: "Erro no servidor ao buscar quests." });
    }
});

// --------------------------------------------------------------------------------
// [READ] Buscar Quest por ID (Sem alteração)
// --------------------------------------------------------------------------------
router.get("/getquest/:id", authorize("walker"), async (req, res) => {
    try {
        const { id } = req.params;
        const quest = await Quest.findById(id)
            .populate("contratante_id", "name username")
            .populate("contratado_id", "name username");

        if (!quest) {
            return res.status(404).json({ error: "Quest não encontrada." });
        }

        res.status(200).json(quest);

    } catch (error) {
        console.error("Erro ao buscar quest por ID:", error);
        if (error.name === 'CastError') {
            return res.status(400).json({ error: "ID da quest inválido." });
        }
        res.status(500).json({ error: "Erro no servidor ao buscar a quest." });
    }
});

// --------------------------------------------------------------------------------
// [READ] Buscar Quest por Nome (Sem alteração)
// --------------------------------------------------------------------------------
router.get("/getquest/name/:name", authorize("walker"), async (req, res) => {
    try {
        const { name } = req.params;
        const quests = await Quest.find({ name: { $regex: new RegExp(name, "i") } });

        if (quests.length === 0) {
            return res.status(404).json({ error: "Nenhuma quest encontrada com esse nome." });
        }

        res.status(200).json(quests);

    } catch (error) {
        console.error("Erro ao buscar quest por nome:", error);
        res.status(500).json({ error: "Erro no servidor ao buscar a quest." });
    }
});

// --------------------------------------------------------------------------------
// [UPDATE] Atualizar uma Quest (Sem alteração)
// --------------------------------------------------------------------------------
router.patch("/update/:id", authorize("leader"), async (req, res) => {
    const { id } = req.params;
    const userId = req.user.id;
    const updates = req.body;

    delete updates.contratante_id;
    delete updates.contratado_id;
    delete updates.dataCriacao;

    try {
        const quest = await Quest.findById(id);

        if (!quest) {
            return res.status(404).json({ error: "Quest não encontrada." });
        }
        if (quest.contratante_id.toString() !== userId) {
            return res.status(403).json({ error: "Proibido: você não é o contratante desta quest." });
        }
        if (quest.contratado_id) {
            return res.status(403).json({ error: "Proibido: esta quest já foi aceita e não pode ser editada." });
        }

        const updatedQuest = await Quest.findByIdAndUpdate(
            id,
            { $set: updates },
            { new: true, runValidators: true }
        );

        res.status(200).json({ message: "Quest atualizada com sucesso!", quest: updatedQuest });

    } catch (error) {
        console.error("Erro ao atualizar quest:", error);
        if (error.name === 'CastError') {
            return res.status(400).json({ error: "ID da quest inválido." });
        }
        if (error.name === 'ValidationError') {
            return res.status(400).json({ error: error.message });
        }
        res.status(500).json({ error: "Erro no servidor ao atualizar a quest." });
    }
});

// --------------------------------------------------------------------------------
// [DELETE] Deletar uma Quest (Sem alteração)
// --------------------------------------------------------------------------------
router.delete("/delete/:id", authorize("leader"), async (req, res) => {
    const { id } = req.params;
    const userId = req.user.id;

    try {
        const quest = await Quest.findById(id);

        if (!quest) {
            return res.status(404).json({ error: "Quest não encontrada." });
        }
        if (quest.contratante_id.toString() !== userId) {
            return res.status(403).json({ error: "Proibido: você não tem permissão para deletar esta quest." });
        }

        await Quest.findByIdAndDelete(id);

        res.status(200).json({ message: "Quest deletada com sucesso." });

    } catch (error) {
        console.error("Erro ao deletar quest:", error);
        if (error.name === 'CastError') {
            return res.status(400).json({ error: "ID da quest inválido." });
        }
        res.status(500).json({ error: "Erro no servidor ao deletar a quest." });
    }
});
// --------------------------------------------------------------------------------
// [EXTRA] Rota para um usuário aceitar a Quest (Com nova validação)
// --------------------------------------------------------------------------------
router.patch("/accept/:id", authorize("walker"), async (req, res) => {
    const { id } = req.params;
    const contratadoId = req.user.id;

    try {
        // [NOVA VERIFICAÇÃO]
        // 1. Verifica se o usuário já tem uma quest ativa (não completada)
        const activeQuest = await Quest.findOne({
            contratado_id: contratadoId,
            completed: false
        });

        // 2. Se encontrar uma quest ativa, bloqueia
        if (activeQuest) {
            return res.status(403).json({
                error: "Você já possui uma quest em andamento. Conclua-a antes de aceitar uma nova.",
                quest_id: activeQuest._id // Informa qual é a quest ativa
            });
        }

        // [LÓGICA ANTIGA]
        // 3. Se passou na verificação, busca a quest que ele quer aceitar
        const quest = await Quest.findById(id);

        if (!quest) {
            return res.status(404).json({ error: "Quest não encontrada." });
        }
        if (quest.contratante_id.toString() === contratadoId) {
            return res.status(400).json({ error: "Você não pode aceitar sua própria quest." });
        }
        if (quest.contratado_id) {
            return res.status(400).json({ error: "Esta quest já foi aceita por outro usuário." });
        }

        // [NOVO] Garante que a quest não esteja 'completed' (segurança extra)
        if (quest.completed) {
            return res.status(400).json({ error: "Esta quest já foi concluída e não pode ser aceita." });
        }

        quest.contratado_id = contratadoId;
        // [MUDANÇA] Vamos definir 'happening' como true ao aceitar
        quest.happening = true;
        await quest.save();

        await quest.populate("contratante_id", "name username");
        await quest.populate("contratado_id", "name username");

        res.status(200).json({ message: "Quest aceita com sucesso!", quest });

    } catch (error) {
        console.error("Erro ao aceitar quest:", error);
        if (error.name === 'CastError') {
            return res.status(400).json({ error: "ID da quest inválido." });
        }
        res.status(500).json({ error: "Erro no servidor ao aceitar a quest." });
    }
});


router.get("/myquest", authorize("walker"), async (req, res) => {
    try {
        const contratadoId = req.user.id;

        const activeQuest = await Quest.findOne({
            contratado_id: contratadoId,
            completed: false
        })
            .populate("contratante_id", "name username"); // Importante para a MyQuestPage

        if (!activeQuest) {
            return res.status(404).json({ error: "Nenhuma quest ativa encontrada." });
        }

        // Se encontrou uma quest ativa, retorna.
        res.status(200).json(activeQuest);

    } catch (error) {
        console.error("Erro ao buscar 'myquest':", error);
        res.status(500).json({ error: "Erro no servidor ao buscar sua quest." });
    }
});
module.exports = router;