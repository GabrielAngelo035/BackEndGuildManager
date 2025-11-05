const mongoose = require("mongoose");

const questSchema = new mongoose.Schema({
    // ... (name, description, etc. sem mudança)
    name: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        required: true
    },
    photo: {
        type: String,
        default: null
    },
    levelDifficulty: {
        type: String,
        enum: ['Easy', 'Medium', 'Hard', 'Epic'],
        required: String
    },
    reward: {
        type: String,
        required: true,
    },
    completed: {
        type: Boolean,
        default: false
    },

    contratante_id: {
        type: Number, // <-- MUDANÇA: de ObjectId para Number
        required: true
    },
    contratado_id: {
        type: Number, // <-- MUDANÇA: de ObjectId para Number
        default: null
        // ref: 'User'
    },

    happening: {
        type: Boolean, // <-- MUDANÇA: de ObjectId para Number
        default: false
        // ref: 'User'
    },

    dataCriacao: {
        type: Date,
        default: Date.now
    }

}, {
    collection: "quests",
    timestamps: true
});

const Quest = mongoose.model("Quest", questSchema);

module.exports = Quest;