const mongoose = require("mongoose");

// Definindo o schema (estrutura) da coleção
const dataGuildSchema = new mongoose.Schema({
  guild_id: { type: Number, required: true, unique: true }, // ID da guild (do MySQL)
  photoperfil: { type: String },  // URL ou nome da imagem de perfil
  photopaisagem: { type: String } // URL ou nome da imagem de paisagem
}, { 
  collection: "guildNoSQL" // Nome da coleção no Mongo
});

// Criando o modelo a partir do schema
const DataGuild = mongoose.model("DataGuild", dataGuildSchema);

// Exportando para usar em outros arquivos
module.exports = DataGuild;
