const mongoose =
    require("mongoose");

const accountSchema =
    new mongoose.Schema({

        id: String,

        accountType: String,

        accountBalance: Number

    });

module.exports =
    mongoose.model(
        "Account",
        accountSchema,
        "accounts"
    );