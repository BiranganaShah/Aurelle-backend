const Stripe = require("stripe");
const environments = require("./environment");

if (!environments.stripeSecretKey) {
    console.warn("STRIPE_SECRET_KEY is missing in .env - online payment will not work.");
}

const stripe = new Stripe(environments.stripeSecretKey || "sk_test_missing");

module.exports = stripe;
