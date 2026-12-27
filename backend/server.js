
require('dotenv').config();

if (process.env.APP_TIMEZONE) {
    process.env.TZ = process.env.APP_TIMEZONE;
}

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const { startMissedDoseMonitor } = require('./services/missedDoseMonitor');

const app = express();

// Environment variables
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// Validate MongoDB configuration
if (!MONGO_URI || !MONGO_URI.trim()) {
    console.error('ERROR: MONGO_URI environment variable is missing.');
    process.exit(1);
}

// Middleware
app.use(cors({
    origin: CLIENT_URL
}));

app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
    res.json({
        status: 'ok',
        service: 'PillSync API'
    });
});

// API routes
const routes = [
    'auth',
    'profile',
    'caregivers',
    'admin',
    'medicines',
    'doses',
    'analytics',
    'ocr',
    'notifications'
];

for (const route of routes) {
    app.use('/api/' + route, require('./routes/' + route));
}

// Error handling
app.use((err, _req, res, _next) => {
    console.error(err);

    res.status(err.status || 500).json({
        message: err.message || 'Server error'
    });
});

// Connect MongoDB and start server
async function startServer() {
    try {
        console.log('Connecting to MongoDB...');

        await mongoose.connect(MONGO_URI);

        console.log('MongoDB connected successfully');

        app.listen(PORT, '0.0.0.0', () => {
            console.log(`PillSync API running on port ${PORT}`);

            startMissedDoseMonitor();
        });

    } catch (error) {
        console.error('Server startup failed:', error.message);
        process.exit(1);
    }
}

startServer();
