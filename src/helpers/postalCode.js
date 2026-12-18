const postalCodes = require("postal-codes-js");

// Some countries have no postal code system (for example UAE, Qatar, Hong Kong).
// For those the library accepts any text, so we treat the field as optional.
const hasPostalCodeFormat = (countryCode) =>
    postalCodes.validate(countryCode, "@@@ ###") !== true;

// returns an error message, or null when the postal code is fine
const checkPostalCode = (countryCode, postalCode, countryName = "this country") => {
    const value = String(postalCode || "").trim();

    if (!hasPostalCodeFormat(countryCode)) {
        return null;
    }

    if (!value) {
        return "Please enter your postal code.";
    }

    if (postalCodes.validate(countryCode, value) !== true) {
        return `Please enter a valid postal code for ${countryName}.`;
    }

    return null;
};

module.exports = { hasPostalCodeFormat, checkPostalCode };
