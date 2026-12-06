const express = require("express");
const router = express.Router();
const Client = require("../models/Client");
const Account = require("../models/Account");

function requireAuth(req, res, next) {
    if (!req.session.username) return res.redirect("/");
    next();
}

async function getUserAccounts(username) {
    const client = await Client.findOne({ username });
    if (!client) return { client: null, accounts: [] };

    const accounts = [];
    if (client.chequing) accounts.push(client.chequing);
    if (client.savings) accounts.push(client.savings);
    return { client, accounts };
}

router.get("/deposit/:id", requireAuth, async (req, res) => {
    try {
        const { client, accounts } = await getUserAccounts(req.session.username);
        if (!client || !accounts.includes(req.params.id)) return res.redirect("/bank");

        res.render("deposit", {
            accountNumber: req.params.id,
            message: null,
            showTopNav: true
        });
    } catch (err) {
        console.log("Deposit GET error:", err);
        res.redirect("/bank");
    }
});

router.post("/depositMoney", requireAuth, async (req, res) => {
    try {
        if (req.body.cancel !== undefined) return res.redirect("/bank");

        const { accountNumber } = req.body;
        const amount = Number(req.body.amount);
        const { client, accounts } = await getUserAccounts(req.session.username);
        if (!client || !accounts.includes(accountNumber)) return res.redirect("/bank");

        const account = await Account.findOne({ id: accountNumber });
        if (!account) return res.redirect("/bank");

        if (Number.isNaN(amount) || amount <= 0) {
            return res.render("deposit", {
                accountNumber,
                message: "Enter a valid deposit amount",
                showTopNav: true
            });
        }

        account.accountBalance = Number((Number(account.accountBalance) + amount).toFixed(2));
        await account.save();
        res.redirect(`/balance/${accountNumber}`);
    } catch (err) {
        console.log("Deposit POST error:", err);
        res.redirect("/bank");
    }
});

module.exports = router;