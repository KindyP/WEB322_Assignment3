require("dotenv").config();

const mongoose = require("mongoose");
const Client = require("./models/Client");
const Account = require("./models/Account");
const express = require("express");
const path = require("path");
const fs = require("fs")
const { engine } = require("express-handlebars");
const session = require("express-session");
const randomstring = require("randomstring");

const app = express();

mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("MongoDB Connected"))
    .catch((err) => console.log("MongoDB Error:", err));

app.use(session({
    secret: process.env.SESSION_SECRET || randomstring.generate(),
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 3600000 }
}));

app.engine("hbs", engine({
    extname: ".hbs",
    helpers: {
        eq: (a, b) => a === b
    }
}));
app.set("view engine", "hbs");
app.set("views", path.join(__dirname, "views"));
app.use(express.urlencoded({ extended: true }));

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

// Login & Logout
app.get("/", (req, res) => {
    if (req.session.username) return res.redirect("/bank");
    res.render("login", { error: null });
});

app.post("/login", async (req, res) => {
    try {
        const username = (req.body.username || "").trim().toLowerCase();
        const password = (req.body.password || "").trim();

        if (!username || !password) {
            return res.render("login", { error: "Please enter username and password" }); }

        const client = await Client.findOne({ username: username });
        if (!client) {return res.render("login", { error: "Not a registered username" });}

        if (client.password !== password) {
            return res.render("login", { error: "Invalid password" });}

        req.session.username = client.username;
        return res.redirect("/bank");
    } catch (err) {
        console.log("Login error:", err);
        return res.render("login", { error: "Unable to process login" });}});

app.get("/logout", (req, res) => {req.session.destroy(() => res.redirect("/"));});

// Banking Menu
app.get("/bank", requireAuth, async (req, res) => {
    try {
        const { client, accounts } = await getUserAccounts(req.session.username);
        if (!client) return res.redirect("/");

        res.render("bank", {
            username: req.session.username,
            accounts,
            message: null,
            hideTopNav: true
        });
    } catch (err) {
        console.log("Bank GET error:", err);
        res.redirect("/");
    }
});

app.post("/bank", requireAuth, async (req, res) => {
    try {
        const { transaction, account: accountNumber } = req.body;
        const { client, accounts } = await getUserAccounts(req.session.username);
        if (!client) return res.redirect("/");

        if (transaction === "openAccount") return res.redirect("/openAccount");

        if (!accountNumber || !accounts.includes(accountNumber)) {
            return res.render("bank", {
                username: req.session.username,
                accounts,
                transaction,
                message: "Invalid Account Number",
                hideTopNav: true
            });
        }

        const account = await Account.findOne({ id: accountNumber });
        if (!account) {
            return res.render("bank", {
                username: req.session.username,
                accounts,
                transaction,
                message: "Invalid Account Number",
                hideTopNav: true
            });
        }

        if (transaction === "balance") return res.redirect(`/balance/${accountNumber}`);
        if (transaction === "deposit") return res.redirect(`/deposit/${accountNumber}`);
        if (transaction === "withdrawal") return res.redirect(`/withdrawal/${accountNumber}`);

        res.render("bank", {
            username: req.session.username,
            accounts,
            transaction,
            message: "Please select an option",
            hideTopNav: true
        });
    } catch (err) {
        console.log("Bank POST error:", err);
        res.redirect("/bank");
    }
});

// Balance
app.get("/balance/:id", requireAuth, async (req, res) => {
    try {
        const { client, accounts } = await getUserAccounts(req.session.username);
        if (!client || !accounts.includes(req.params.id)) return res.redirect("/bank");

        const account = await Account.findOne({ id: req.params.id });
        if (!account) return res.redirect("/bank");

        res.render("balance", {
            accountNumber: account.id,
            accountType: account.accountType,
            accountBalance: Number(account.accountBalance).toFixed(2),
            showTopNav: true
        });
    } catch (err) {
        console.log("Balance GET error:", err);
        res.redirect("/bank");
    }
});

// Deposit
app.get("/deposit/:id", requireAuth, async (req, res) => {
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

app.post("/depositMoney", requireAuth, async (req, res) => {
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

// Withdrawal
app.get("/withdrawal/:id", requireAuth, async (req, res) => {
    try {
        const { client, accounts } = await getUserAccounts(req.session.username);
        if (!client || !accounts.includes(req.params.id)) return res.redirect("/bank");

        res.render("withdrawal", {
            accountNumber: req.params.id,
            message: null,
            showTopNav: true
        });
    } catch (err) {
        console.log("Withdrawal GET error:", err);
        res.redirect("/bank");
    }
});

app.post("/withdrawMoney", requireAuth, async (req, res) => {
    try {
        if (req.body.cancel !== undefined) return res.redirect("/bank");

        const { accountNumber } = req.body;
        const amount = Number(req.body.amount);
        const { client, accounts } = await getUserAccounts(req.session.username);
        if (!client || !accounts.includes(accountNumber)) return res.redirect("/bank");

        const account = await Account.findOne({ id: accountNumber });
        if (!account) return res.redirect("/bank");

        if (Number.isNaN(amount) || amount <= 0) {
            return res.render("withdrawal", {
                accountNumber,
                message: "Enter a valid withdrawal amount",
                showTopNav: true
            });
        }

        if (amount > Number(account.accountBalance)) {
            return res.render("bank", {
                username: req.session.username,
                accounts,
                transaction: "withdrawal",
                message: "Insufficient Funds",
                hideTopNav: true
            });
        }

        account.accountBalance = Number((Number(account.accountBalance) - amount).toFixed(2));
        await account.save();
        res.redirect(`/balance/${accountNumber}`);
    } catch (err) {
        console.log("Withdrawal POST error:", err);
        res.redirect("/bank");
    }
});

// Open Account
app.get("/openAccount", requireAuth, async (req, res) => {
    try {
        const { client } = await getUserAccounts(req.session.username);
        if (!client) return res.redirect("/");

        res.render("openAccount", {
            hasChequing: Boolean(client.chequing),
            hasSavings: Boolean(client.savings),
            message: null,
            showTopNav: true
        });
    } catch (err) {
        console.log("OpenAccount GET error:", err);
        res.redirect("/bank");
    }
});

app.post("/createAccount", requireAuth, async (req, res) => {
    try {
        if (req.body.cancel !== undefined) return res.redirect("/bank");

        const { accountType } = req.body;
        const { client } = await getUserAccounts(req.session.username);
        if (!client) return res.redirect("/");

        if (accountType !== "Chequing" && accountType !== "Savings") {
            return res.render("openAccount", {
                hasChequing: Boolean(client.chequing),
                hasSavings: Boolean(client.savings),
                message: "Select Chequing or Savings",
                showTopNav: true
            });
        }

        if (accountType === "Chequing" && client.chequing) {
            return res.render("openAccount", {
                hasChequing: true,
                hasSavings: Boolean(client.savings),
                message: "Chequing account already exists",
                showTopNav: true
            });
        }

        if (accountType === "Savings" && client.savings) {
            return res.render("openAccount", {
                hasChequing: Boolean(client.chequing),
                hasSavings: true,
                message: "Savings account already exists",
                showTopNav: true
            });
        }

        const latestAccount = await Account.findOne()
            .sort({ id: -1 })
            .collation({ locale: "en_US", numericOrdering: true });
        const nextNum = latestAccount ? Number(latestAccount.id) + 1 : 1000001;
        const newId = String(nextNum).padStart(7, "0");

        await Account.create({
            id: newId,
            accountType,
            accountBalance: 0
        });

        if (accountType === "Chequing") client.chequing = newId;
        else client.savings = newId;
        await client.save();

        const updated = await getUserAccounts(req.session.username);
        res.render("bank", {
            username: req.session.username,
            accounts: updated.accounts,
            message: `${accountType} Account #${newId} Created`,
            hideTopNav: true
        });
    } catch (err) {
        console.log("CreateAccount POST error:", err);
        res.redirect("/bank");
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));