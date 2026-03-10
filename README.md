# LipSync Studio — Node.js Backend

Node.js v24 · Express · BullMQ · Redis · FFmpeg · yt-dlp · Wav2Lip

---

## Architecture

```
Frontend  →  POST /api/photo/upload   →  validates & stores photo
          →  POST /api/video/check    →  validates YouTube URL
          →  POST /api/video/process  →  enqueues job → returns jobId
          →  GET  /api/job/:id/status →  poll progress (0–100%)
          →  GET  /outputs/:jobId_final.mp4  →  download result
```

### Job Pipeline (Worker Process)
```
1. Validate YouTube URL   (yt-dlp --dump-json)
2. Extract audio          (yt-dlp → .wav)
3. Run Wav2Lip inference  (python3 inference.py → talking_face.mp4)
4. Composite video        (FFmpeg overlay pip bottom-right)
5. Return download URL
```

---

## Prerequisites

| Tool       | Version  | Install |
|------------|----------|---------|
| Node.js    | ≥ 24     | https://nodejs.org |
| Redis      | ≥ 7      | `docker run -p 6379:6379 redis:7-alpine` |
| FFmpeg     | any      | `apt install ffmpeg` / `brew install ffmpeg` |
| yt-dlp     | latest   | `pip install yt-dlp` |
| Python     | ≥ 3.8    | for Wav2Lip |
| Wav2Lip    | —        | see below |

### Install Wav2Lip
```bash
git clone https://github.com/Rudrabha/Wav2Lip /opt/Wav2Lip
cd /opt/Wav2Lip
pip install -r requirements.txt

# Download checkpoint (~400MB)
mkdir -p checkpoints
wget "https://iiitaphyd-my.sharepoint.com/..." -O checkpoints/wav2lip_gan.pth
# See Wav2Lip README for exact checkpoint URL
```

---

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with your paths

# 3. Start Redis (if not using Docker)
redis-server

# 4. Start API server (terminal 1)
npm run dev

# 5. Start worker (terminal 2)
npm run worker
```

### With Docker Compose
```bash
docker-compose up --build
```

---

## API Reference

### Upload Photo
```http
POST /api/photo/upload
Content-Type: multipart/form-data

photo: <file>   # JPG/PNG/WebP, max 8MB
```
**Response:**
```json
{
  "photoId": "uuid",
  "dimensions": { "width": 800, "height": 600 },
  "expiresIn": "120 minutes"
}
```

---

### Check YouTube URL
```http
POST /api/video/check
Content-Type: application/json

{ "url": "https://youtube.com/watch?v=dQw4w9WgXcQ" }
```
**Response:**
```json
{
  "ok": true,
  "video": { "id": "dQw4w9WgXcQ", "title": "...", "duration": 212 }
}
```

---

### Start Processing Job
```http
POST /api/video/process
Content-Type: application/json

{ "url": "https://youtube.com/watch?v=...", "photoId": "uuid-from-upload" }
```
**Response `202`:**
```json
{
  "jobId": "uuid",
  "statusUrl": "/api/job/uuid/status"
}
```

---

### Poll Job Status
```http
GET /api/job/:id/status
```
**Response:**
```json
{
  "jobId": "uuid",
  "status": "processing",        // queued | processing | done | failed
  "step": "wav2lip",             // validating | extracting_audio | wav2lip | compositing | complete | error
  "progress": 65,                // 0–100
  "message": "Running Wav2Lip AI model…",
  "downloadUrl": "/outputs/uuid_final.mp4"   // present when status=done
}
```

---

### Download Result
```http
GET /outputs/:jobId_final.mp4
```

---

## Project Structure
```
src/
├── server.js              # Express app + HTTP server
├── worker.js              # BullMQ worker process
├── routes/
│   ├── video.js
│   ├── photo.js
│   └── job.js
├── controllers/
│   ├── videoController.js
│   ├── photoController.js
│   └── jobController.js
├── services/
│   ├── redis.js           # Redis connection
│   ├── queue.js           # BullMQ queue
│   ├── ytdlp.js           # yt-dlp wrapper
│   ├── wav2lip.js         # Wav2Lip Python wrapper
│   ├── ffmpeg.js          # FFmpeg compositing
│   └── photoValidator.js  # sharp + file-type validation
├── jobs/
│   └── lipsyncProcessor.js # Main job handler
├── middleware/
│   ├── rateLimiter.js
│   ├── errorHandler.js
│   └── notFound.js
└── utils/
    ├── ensureDirs.js
    └── cleanup.js
```

---

## Frontend Integration

Poll every 2 seconds after submitting:
```js
const poll = async (jobId) => {
  const res  = await fetch(`/api/job/${jobId}/status`);
  const data = await res.json();

  updateProgressBar(data.progress);
  updateStepLabel(data.step);

  if (data.status === "done") {
    showDownloadButton(data.downloadUrl);
  } else if (data.status === "failed") {
    showError(data.message);
  } else {
    setTimeout(() => poll(jobId), 2000);
  }
};
```
