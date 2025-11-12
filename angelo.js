require("dotenv").config();
const express = require("express");
const routes = require("./src/routes");
const authRoutes = require("./src/routes/auth");
const index = require("./src/routes/index");
const guilds = require("./src/routes/guild");
const users = require("./src/routes/users");
const quest = require("./src/routes/questsrote");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();
const port = 3000;

// 🔹 Conectar ao MongoDB corretamente
const MONGO_URI = process.env.MONGO_URI;
const MONGO_DATABASE = process.env.MONGO_DATABASE || "angelo";


mongoose.connect(MONGO_URI, {
 // Remova a concatenação da string!
 // E use a variável MONGO_DATABASE como o nome do DB para o Mongoose
 dbName: MONGO_DATABASE,

// Manter estas para remover os warnings, embora sejam padrão
useNewUrlParser: true,
  useUnifiedTopology: true,
})
  .then(() => console.log(`✅ MongoDB conectado ao banco: ${MONGO_DATABASE}`))
  .catch((err) => console.error("❌ Erro ao conectar MongoDB:", err));

// ----------------------------------------------------

// 🔹 Middleware
app.use(
  cors({
    origin: ["http://localhost:5173", "http://guildmanager.space:3000","srv1097450.hstgr.cloud"],
    origin: ["http://localhost:5173", "http://guildmanager.space"],
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));


app.use("/auth", authRoutes);
app.use("/test", index);
app.use("/users", users);
app.use("/guilds", guilds);
app.use("/quest", quest);
app.use(routes);

// 🔹 Start do servidor
app.listen(port, () => {
  console.log(`Servidor rodando em http://localhost:${port}`);
});
