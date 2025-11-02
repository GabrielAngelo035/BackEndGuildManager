const express = require("express");
const authorize = require("../middlewares/authorize.js");
const router = express.Router();

router.get("/walker-zone", authorize("walker"), (req, res) => {
  res.send(`Olá ${req.user.name}, acesso nível walker ✅`);
});

router.get("/leader-zone", authorize("leader"), (req, res) => {
  res.send(`Olá ${req.user.name}, acesso nível leader ✅`);
});

router.get("/adm-zone", authorize("admin"), (req, res) => {
  res.send(`Olá ${req.user.name}, acesso nível ADM 🛡️`);
});

module.exports = router;
