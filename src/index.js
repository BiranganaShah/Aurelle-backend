const express = require('express')
const environments = require('./config/environment')
const routes = require('./routes/index')
const errorHandler = require("./utils/errorHandler")
const cors = require('cors');
const path = require('path')

const app = express()
// Render and Vercel put a proxy in front of the server. Trust it, so https is recognised.
app.set("trust proxy", 1)
// only the website may call the API from a browser.
// Several addresses can be written in CORS_ORIGINS, separated by commas. If it is empty, FRONTEND_URL is used.
const allowedOrigins = (process.env.CORS_ORIGINS || environments.frontendUrl)
    .split(",")
    .map((url) => url.trim().replace(/\/$/, ""))
    .filter(Boolean);
app.use(cors({ origin: allowedOrigins }));
const connectDB = require("./config/database")
connectDB()



app.use(express.json())
app.use(express.static(path.join(__dirname, '../public')));


app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        message: 'Server Running'
    })
})

app.use("/api/", routes)



// error handle middleware
app.use(errorHandler)







// server start
app.listen(environments.port, (err) => {
    if (err) {
        console.log("Error while starting server")
    } else {
        console.log(`server is running on port ${environments.port}`)
    }
})
