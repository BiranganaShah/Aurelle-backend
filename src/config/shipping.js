// All amounts are in US dollars.
// Change the numbers below to change delivery charges / delivery time.

const DEFAULT_RATE = 15;       // charge for every country not listed in RATES
const DEFAULT_DAYS = 10;       // delivery days for every country not listed in DAYS

// country code -> charge ($)
const RATES = {
    NP: 3,   // Nepal
    // IN: 8,
    // US: 20,
};

// country code -> estimated delivery days
const DAYS = {
    NP: 5,
};

const getShippingCharge = (countryCode) => RATES[countryCode] ?? DEFAULT_RATE;
const getDeliveryDays = (countryCode) => DAYS[countryCode] ?? DEFAULT_DAYS;

module.exports = { getShippingCharge, getDeliveryDays, DEFAULT_RATE, RATES };

