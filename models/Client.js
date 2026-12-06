const mongoose =
    require("mongoose");

const clientSchema =
    new mongoose.Schema({

        username: String,

        password: String,

        chequing: String,

        savings: String

    });

module.exports = mongoose.model(
        "Client",
        clientSchema,
        "clients"
    );