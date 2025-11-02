const mongoose = require("mongoose");

// Definindo o schema (estrutura) da coleção
const dataUserSchema = new mongoose.Schema({
  user_id: { type: Number, required: true, unique: true }, // ID do usuário (do MySQL)
  photoperfil: { type: String },  // URL ou nome da imagem de perfil
  photopaisagem: { type: String } // URL ou nome da imagem de paisagem
}, { 
  collection: "dataUserNoSQL" // Nome da coleção no Mongo
});

// Criando o modelo a partir do schema
const DataUser = mongoose.model("DataUser", dataUserSchema);

// Exportando para usar em outros arquivos
module.exports = DataUser;
