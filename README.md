# Website Analytics Ingestion & Reporting Service

This project implements a high-volume website analytics pipeline built using **Node.js, Express.js, and MongoDB**. The core design addresses the requirement for **extremely fast event ingestion** by utilizing a decoupled, asynchronous processing model.

---

## 1. Architecture Decision: Asynchronous Processing

The fundamental challenge of this project is ensuring the `POST /event` endpoint is **non-blocking** and returns a response as fast as possible, without waiting for a database write to complete.

### Solution: Decoupled Queue

We separate the system into three distinct services or modules that work together, coupled by an **asynchronous queue**.

1.  **Ingestion API (Service 1):** This service receives events. Its only job is to acknowledge the event as fast as possible and place it into an asynchronous processing queue. It immediately returns Success (Status 202).
2.  **Processor (Service 2):** This is a background worker. It pulls events from the queue (created by Service 1), processes these events, and writes them into a database.
3.  **Reporting API (Service 3):** This service reads from the database to provide insights and aggregated data.

### Queue Implementation

For this project, the queue is implemented using **Node.js's built-in `EventEmitter` and a simple in-memory Array**.

| Component | Role | Technology |
| :--- | :--- | :--- |
| **Ingestion API** (Port 3000) | Producer. Pushes event to `eventQueue` and emits a signal. | Node.js, Express.js |
| **Processor Worker** (Background) | Consumer. Listens for the signal and processes batches from `eventQueue`. | Node.js, MongoDB Driver |
| **Queue** | Decoupling mechanism. | In-memory `Array` + `EventEmitter` |

---

## 2. Database Schema

We use **MongoDB** to store the raw event data. All events are stored in a single collection named `events`.

### Collection: `events`

| Field Name | Type | Description | Indexing Considerations |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | MongoDB's primary key. | Primary Index (Automatic) |
| `site_id` | String | The ID of the website. (Required for event) | Indexed for query performance |
| `event_type` | String | Type of activity (e.g., `'page_view'`). (Required for event) | |
| `path` | String | The URL path (e.g., `/pricing`). | |
| `user_id` | String | Identifier for a unique visitor. | Used for unique user aggregation |
| `timestamp` | Date | The time the event occurred (client time).  | Indexed for date filtering |
| `ingested_at` | Date | The time the event was written to the DB (server time). | Diagnostic purposes |

---

## 3. Setup Instructions

You must run the two distinct services concurrently.

### Prerequisites

1.  **Node.js** (LTS recommended)
2.  **MongoDB** instance (local or Atlas) running.
3.  All project files in a single directory.

### Step 1: Install Dependencies

Open your terminal in the project directory and run:

```bash
# Initialize project
npm init -y

# Install required packages
npm install express mongodb
```

### Step 2: Configure MongoDB Connection

Ensure the MONGO_URI constant in both processor.js and reporting_api.js is set to your correct connection string (e.g., mongodb://localhost:27017 or your Atlas URI).

### Step 3: Run the Services (Two Terminal Windows)

You must use two separate terminal windows.

#### Terminal 1: Ingestion API (Service 1) & Processor (Service 2)

```bash
node ingestion_api.js
```

Expected Output:

```bash
[Ingestion API] Running on http://localhost:3000
[Processor] Connected to MongoDB successfully.
[Processor] Listening for new events...
```

#### Terminal 2: Reporting API (Service 3)

```bash
node reporting_api.js
```

Expected Output:

```bash
[Reporting API] Connected to MongoDB successfully.
[Reporting API] running on http://localhost:3001
```

---

## 4. API Usage

The following cURL commands demonstrate how to test the endpoints.

### A. POST /event (Ingestion API - Port 3000)

#### Endpoint: POST /event 

This tests the fast ingestion endpoint. It performs validation , places the event into a queue , and returns immediately.

```bash
curl -X POST http://localhost:3000/event \
-H "Content-Type: application/json" \
-d '{
    "site_id": "site-abc-123",
    "event_type": "page_view",
    "path": "/pricing",
    "user_id": "user-xyz-789",
    "timestamp": "2025-11-12T19:30:01Z"
}'
```

#### Example Success Response (Status: 202 Accepted):
```bash
{
  "message": "Event accepted and queued for asynchronous processing.",
  "queue_size": 1
}
```

### B. GET /stats (Reporting API - Port 3001)

#### Endpoint: GET /stats 

This command retrieves the aggregated summary for a given site_id and an optional date.

#### Example 1: Get All-Time Stats for a Site

```bash
curl "http://localhost:3001/stats?site_id=site-abc-123"
```

#### Example 2: Get Stats Filtered by a Specific Date

```bash
curl "http://localhost:3001/stats?site_id=site-abc-123&date=2025-11-12"
```

#### Example Success Response (Status: 200 OK):

```bash
{
  "site_id": "site-abc-123",
  "date": "2025-11-12",
  "total_views": 1450,
  "unique_users": 212,
  "top_paths": [
    { "path": "/pricing", "views": 700},
    { "path": "/blog/post-1", "views": 500 },
    { "path": "/", "views": 250}
  ]
}
```

