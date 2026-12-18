const parseExpireDays = (value) => {
    if (typeof value !== 'string') {
        throw new Error('Expiration value must be a string');
    }

    const match = value.match(/^(\d+)d$/);

    if (!match || Number(match[1]) <= 0) {
        throw new Error(`Invalid expiration format: ${value}`);
    }

    return Number(match[1]);
};

module.exports = { parseExpireDays };


