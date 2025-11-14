// SERVICE 1

const express = require('express');
const { EventEmitter } = require('events');

const eventQueue = [];
const eventEmitter = new EventEmitter();
const EVENT_INGESTED = 'event_ingested';

exports.eventEmitter = eventEmitter;
exports.eventQueue = eventQueue;
exports.EVENT_INGESTED = EVENT_INGESTED;

const app = express();
const PORT = 3000;

app.use(express.json());

app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS,DELETE');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

const validateEvent = (req, res, next) => {
    const event = req.body;
    
    if (!event.site_id || !event.event_type) {
        return res.status(400).json({ error: 'Validation Failed: "site_id" and "event_type" are required.' });
    }
    
    if (typeof event.site_id !== 'string' || typeof event.event_type !== 'string') {
        return res.status(400).json({ error: 'Validation Failed: "site_id" and "event_type" must be strings.' });
    }
    
    req.validatedEvent = {
        site_id: event.site_id,
        event_type: event.event_type,
        path: event.path || '/', 
        user_id: event.user_id || 'anonymous',
        timestamp: event.timestamp ? new Date(event.timestamp) : new Date(),
    };
    
    if (isNaN(req.validatedEvent.timestamp.getTime())) {
         return res.status(400).json({ error: 'Validation Failed: "timestamp" is not a valid date format.' });
    }

    next();
};

app.post('/event', validateEvent, (req, res) => {
    const event = req.validatedEvent;
    eventQueue.push(event);
    
    eventEmitter.emit(EVENT_INGESTED);

    return res.status(202).json({ 
        message: 'Event accepted and queued for asynchronous processing.',
        queue_size: eventQueue.length 
    });
});

app.listen(PORT, () => {
    console.log(`[Ingestion API] Running on http://localhost:${PORT}`);
    require('./processor').startWorker();
});