// SERVICE 3

const express = require('express');
const { MongoClient } = require('mongodb');

const MONGO_URI = 'mongodb://localhost:27017';
const DB_NAME = 'analytics_db';
const COLLECTION_NAME = 'events';

const app = express();
const PORT = 3001;

let db;
let client;

// DB Connection
async function connectDb() {
    try {
        client = new MongoClient(MONGO_URI, { 
            serverSelectionTimeoutMS: 5000 
        });
        await client.connect();
        db = client.db(DB_NAME);
        console.log('[Reporting API] Connected to MongoDB successfully.');
    } catch (err) {
        console.error('[Reporting API] Failed to connect to MongoDB:', err.message);
        process.exit(1);
    }
}

app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS,DELETE');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

app.get('/stats', async (req, res) => {
    const { site_id, date } = req.query;

    if (!site_id) {
        return res.status(400).json({ error: 'Required query parameter missing: "site_id".' });
    }

    let matchFilter = { site_id: site_id, event_type: 'page_view' };

    if (date) {
        const startOfDay = new Date(date);
        const endOfDay = new Date(date);
        endOfDay.setDate(endOfDay.getDate() + 1);

        if (isNaN(startOfDay.getTime()) || isNaN(endOfDay.getTime())) {
            return res.status(400).json({ error: 'Invalid "date" format. Use YYYY-MM-DD.' });
        }

        matchFilter.timestamp = {
            $gte: startOfDay,
            $lt: endOfDay
        };
    }

    try {
        const pipeline = [
            { $match: matchFilter },
    
            { $group: {
                _id: null,
                total_views: { $sum: 1 },
                unique_users: { $addToSet: '$user_id' },
                paths: { $push: '$path' }
            }},
            
            { $project: {
                _id: 0,
                total_views: 1,
                unique_user_count: { $size: '$unique_users' },
                paths: '$paths'
            }},
            
            { $unwind: '$paths' },
            
            { $group: {
                _id: '$paths',
                views: { $sum: 1 },
                total_views: { $first: '$total_views' },
                unique_user_count: { $first: '$unique_user_count' }
            }},
            
            { $sort: { views: -1 } },
            
            { $limit: 3 },
            
            { $group: {
                _id: null,
                total_views: { $first: '$total_views' },
                unique_users: { $first: '$unique_user_count' },
                top_paths: { $push: { path: '$_id', views: '$views' } }
            }},

            { $project: {
                _id: 0,
                total_views: 1,
                unique_users: 1,
                top_paths: 1
            }}
        ];

        const results = await db.collection(COLLECTION_NAME).aggregate(pipeline).toArray();

        if (results.length === 0) {
            return res.status(200).json({
                site_id: site_id,
                date: date || 'All Dates',
                total_views: 0,
                unique_users: 0,
                top_paths: []
            });
        }
        
        const finalStats = results[0];

        res.status(200).json({
            site_id: site_id,
            date: date || 'All Dates',
            total_views: finalStats.total_views,
            unique_users: finalStats.unique_users,
            top_paths: finalStats.top_paths
        });

    } catch (error) {
        console.error('[Reporting API] Aggregation Error:', error);
        res.status(500).json({ error: 'Internal server error during data aggregation.' });
    }
});

connectDb().then(() => {
    app.listen(PORT, () => {
        console.log(`[Reporting API] Running on http://localhost:${PORT}`);
    });
});