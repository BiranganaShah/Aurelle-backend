const transport = require("../../config/mail");

const sendDynamicEmail = async (from, to, subject, template) => {
    try {
        const info = await transport.sendMail({
            from: from || "aurelle@gmail.com",
            to,
            subject,
            html: template
        });

        console.log("Message sent:", info.messageId);

        return info;
    } catch (error) {
        console.error("Email sending failed:", error.message);
        throw error;
    }
};

module.exports = sendDynamicEmail;
