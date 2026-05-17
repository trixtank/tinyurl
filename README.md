# Vendor Link Shortener

A complete vendor-branded URL shortener that can be integrated into an existing vendor application. It supports API-based link creation, an iframe-based embedded generator, redirect handling, an admin dashboard, SQLite persistence, and Redis caching for recent redirect lookups.

Use a vendor-branded production domain such as:

```text
https://links.vendorcompany.com
```

Use this local domain while developing:

```text
http://localhost:3000
```

## Architecture

```text
Vendor Application
   |
   | User clicks "Generate Short Link"
   v
Vendor App Backend or Frontend
   |
   | POST /api/shorten
   v
Vendor-Branded URL Shortener Application
   |
   | Generate short code
   | Store original URL + short code + full short URL
   v
SQLite Database
   |
   | Return short URL
   v
Vendor Application
   |
   | Display short URL to user
   v
User opens short URL
   |
   v
URL Shortener Application
   |
   | Check Redis cache for recent link destination
   | Fall back to SQLite when cache misses
   | Increment hit count
   | Return HTTP 302 redirect
   v
Original Vendor Application URL
```

The URL shortener application is a separate application. It does not proxy traffic to the vendor application. It only receives the short URL request, looks up the destination, increments the hit count, and returns an HTTP redirect.

Example:

```text
Original vendor URL:
https://vendorcompany.com/orders/12345/details

Generated short URL:
https://links.vendorcompany.com/aB91xZ

Database mapping:
aB91xZ -> https://vendorcompany.com/orders/12345/details

Redirect response:
HTTP/1.1 302 Found
Location: https://vendorcompany.com/orders/12345/details
```

Then the browser directly opens:

```text
https://vendorcompany.com/orders/12345/details
```

## Project Structure

```text
vendor-link-shortener/
  package.json
  server.js
  db.js
  Dockerfile
  docker-compose.yml
  .dockerignore
  README.md
  data/
    links.db
  public/
    index.html
    dashboard.html
    embed.html
    styles.css
    app.js
    dashboard.js
    embed.js
```

`data/links.db` is created automatically the first time the server starts.

## Environment Variables

```text
PORT=3000
BASE_URL=http://localhost:3000
DATABASE_PATH=./data/links.db
REDIS_URL=redis://localhost:6379
CACHE_TTL_SECONDS=3600
CORS_ORIGIN=*
```

For production:

```text
BASE_URL=https://links.vendorcompany.com
DATABASE_PATH=/app/data/links.db
REDIS_URL=redis://redis:6379
```

If `REDIS_URL` is not set, the app still runs and uses SQLite directly. In Docker Compose, Redis is enabled automatically.

## Database Schema

```sql
CREATE TABLE links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  short_code TEXT UNIQUE NOT NULL,
  short_url TEXT NOT NULL,
  original_url TEXT NOT NULL,
  title TEXT,
  created_by TEXT,
  vendor_name TEXT,
  clicks INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_clicked_at DATETIME
);
```

## Local Testing

1. Install dependencies:

```bash
npm install
```

2. Start locally:

```bash
npm start
```

3. Open:

```text
http://localhost:3000
```

4. Create a short link using the home page.

5. Test redirect by opening the generated short URL in the browser.

6. View the dashboard:

```text
http://localhost:3000/dashboard.html
```

7. Test the iframe generator:

```text
http://localhost:3000/embed.html?url=https%3A%2F%2Fvendorcompany.com%2Forders%2F12345%2Fdetails&title=Order%2012345
```

## API

### Health Check

```http
GET /health
```

Response:

```json
{
  "status": "ok"
}
```

### Create Short Link

```http
POST /api/shorten
Content-Type: application/json
```

Request:

```json
{
  "originalUrl": "https://vendorcompany.com/orders/12345/details",
  "title": "Order 12345",
  "createdBy": "user@vendorcompany.com",
  "vendorName": "Vendor Company"
}
```

Response:

```json
{
  "shortCode": "aB91xZ",
  "shortUrl": "http://localhost:3000/aB91xZ",
  "originalUrl": "https://vendorcompany.com/orders/12345/details",
  "title": "Order 12345",
  "createdBy": "user@vendorcompany.com",
  "vendorName": "Vendor Company",
  "clicks": 0,
  "createdAt": "2026-05-17 12:00:00",
  "lastClickedAt": null
}
```

Validation:

- `originalUrl` is required.
- `originalUrl` must start with `http://` or `https://`.
- Invalid URLs return HTTP 400.
- `title`, `createdBy`, and `vendorName` are optional.

### Redirect Short Link

```http
GET /:shortCode
```

Behavior:

- Extracts `shortCode` from the URL.
- Looks up the destination in Redis first.
- Falls back to SQLite when Redis does not have the link cached.
- Returns a clean 404 page when the code is not found.
- When found, increments `clicks`, updates `last_clicked_at`, and returns HTTP 302 to `original_url`.

### Get Stats for One Short Link

```http
GET /api/stats/:shortCode
```

Response:

```json
{
  "shortCode": "aB91xZ",
  "shortUrl": "http://localhost:3000/aB91xZ",
  "originalUrl": "https://vendorcompany.com/orders/12345/details",
  "title": "Order 12345",
  "createdBy": "user@vendorcompany.com",
  "vendorName": "Vendor Company",
  "clicks": 10,
  "createdAt": "2026-05-17 12:00:00",
  "lastClickedAt": "2026-05-17 12:05:00"
}
```

### List All Links

```http
GET /api/links
```

Response:

```json
[
  {
    "shortCode": "aB91xZ",
    "shortUrl": "http://localhost:3000/aB91xZ",
    "originalUrl": "https://vendorcompany.com/orders/12345/details",
    "title": "Order 12345",
    "createdBy": "user@vendorcompany.com",
    "vendorName": "Vendor Company",
    "clicks": 10,
    "createdAt": "2026-05-17 12:00:00",
    "lastClickedAt": "2026-05-17 12:05:00"
  }
]
```

## Vendor Application Integration

### API Integration

```js
fetch("http://localhost:3000/api/shorten", {
  method: "POST",
  headers: {
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    originalUrl: "https://vendorcompany.com/orders/12345/details",
    title: "Order 12345",
    createdBy: "user@vendorcompany.com",
    vendorName: "Vendor Company"
  })
})
  .then((res) => res.json())
  .then((data) => {
    console.log("Short URL:", data.shortUrl);
  });
```

### iframe Integration

```html
<iframe
  src="http://localhost:3000/embed.html?url=https%3A%2F%2Fvendorcompany.com%2Forders%2F12345%2Fdetails&title=Order%2012345&createdBy=user%40vendorcompany.com&vendorName=Vendor%20Company"
  width="600"
  height="320"
  style="border:1px solid #ddd;border-radius:8px;">
</iframe>
```

The embed page reads these query parameters:

- `url`
- `title`
- `createdBy`
- `vendorName`

After creating a link, the iframe also sends this browser message to the parent window:

```js
window.parent.postMessage({
  type: "vendor-short-link-created",
  payload: data
}, "*");
```

For local demo, iframe embedding is open and simple. In production, restrict embedding with a Content Security Policy such as:

```http
Content-Security-Policy: frame-ancestors https://vendorcompany.com https://app.vendorcompany.com;
```

## Redis Cache

Redis stores recent short-code destination records using keys like:

```text
link:aB91xZ
```

Redirect flow:

1. `GET /aB91xZ` checks Redis.
2. If Redis has the link, the app uses the cached destination URL.
3. If Redis misses, the app reads SQLite and writes the link into Redis.
4. Every redirect still updates SQLite click counts and `last_clicked_at`.

This keeps SQLite as the durable source of truth while reducing database reads for hot redirect links.

## Docker Deployment

1. Build and run:

```bash
docker compose up --build
```

2. Open:

```text
http://localhost:3000
```

3. Stop:

```bash
docker compose down
```

Docker Compose starts both services:

- `vendor-link-shortener`: Node.js app
- `redis`: Redis cache

SQLite persists through this volume:

```yaml
volumes:
  - ./data:/app/data
```

## Production Notes

- Set `BASE_URL=https://links.vendorcompany.com`.
- Put the app behind HTTPS.
- Restrict `CORS_ORIGIN` to trusted vendor application origins.
- Add authentication or network restrictions around `/dashboard.html` and admin APIs before exposing them publicly.
- Add CSP `frame-ancestors` restrictions for `/embed.html`.
- Back up `data/links.db` or move persistence to a managed database if this becomes business-critical infrastructure.
