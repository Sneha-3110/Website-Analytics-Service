// SERVICE 2
const { MongoClient } = require('mongodb');
const { eventEmitter, eventQueue, EVENT_INGESTED } = require('./ingestion_api');

const MONGO_URI = 'mongodb://localhost:27017';
const DB_NAME = 'analytics_db';
const COLLECTION_NAME = 'events';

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
        console.log('[Processor] Connected to MongoDB successfully.');
    } catch (err) {
        console.error('[Processor] Failed to connect to MongoDB:', err.message);
        process.exit(1);
    }
}

let isProcessing = false;

async function processQueue() {
    if (isProcessing || eventQueue.length === 0) {
        return;
    }

    isProcessing = true;
    
    try {
        const eventsToProcess = [];
        
        const batchSize = Math.min(eventQueue.length, 1000);
        
        for (let i = 0; i < batchSize; i++) {
            const event = eventQueue.shift();
            
            event.ingested_at = new Date(); 
            eventsToProcess.push(event);
        }

        if (eventsToProcess.length > 0) {
            console.log(`[Processor] Processing batch ${eventsToProcess.length} events...`);
            
            const result = await db.collection(COLLECTION_NAME).insertMany(eventsToProcess, { ordered: false });
            
            console.log(`[Processor] Successfully wrote ${result.insertedCount} events to MongoDB.`);
        }
        
    } catch (error) {
        console.error('[Processor] Error during database write:', error);        
    } finally {
        isProcessing = false;
        if (eventQueue.length > 0) {
            process.nextTick(processQueue);
        }
    }
}

exports.startWorker = async function() {
    await connectDb();
    
    eventEmitter.on(EVENT_INGESTED, () => {
        process.nextTick(processQueue);
    });
    
    console.log('[Processor] Listening for new events...');
}

process.on('SIGINT', async () => {
    console.log('\n[Processor] Closing connection...');
    if (client) {
        await client.close();
    }
    process.exit(0);
});