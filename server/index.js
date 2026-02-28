require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable trust proxy if behind a reverse proxy
app.set('trust proxy', 1);

// Middleware
app.use(express.json());
app.use(cors());

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // Limit each IP to 10 requests per `window` (here, per 15 minutes)
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
    message: { error: 'Too many scan requests from this IP, please try again after 15 minutes' }
});

// Apply the rate limiting middleware to API calls only
app.use('/api/', apiLimiter);

// Serve static frontend files
app.use(express.static(path.join(__dirname, '../public')));

// Routes
const scanRoute = require('./routes/scan');
app.use('/api/scan', scanRoute);

// Start server
app.listen(PORT, () => {
    console.log(`Radar scanning on port ${PORT}...`);
});
