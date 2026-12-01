# PulseWorks backend

Run MongoDB locally or supply a MongoDB connection string. Use Node.js 20.19 or newer.

```powershell
cd pulseworks-backend
npm ci
Copy-Item .env.example .env
npm run dev
```

The API defaults to `http://127.0.0.1:4000`. Set `MONGODB_URI` in the backend `.env` file before starting. `CORS_ORIGINS` accepts comma-separated origins with their scheme and port. The example allows the local Vite origins used by PulseWorks. An empty allowlist disables cross-origin browser access. `npm start` runs without file watching.

## Endpoints

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/health` | Database readiness |
| GET | `/api/tasks`, `/api/users` | Paginated collection |
| POST | `/api/tasks`, `/api/users` | Create a record and return its `Location` |
| GET | `/api/tasks/:id`, `/api/users/:id` | Retrieve a record |
| PATCH | `/api/tasks/:id`, `/api/users/:id` | Update supplied fields |
| DELETE | `/api/tasks/:id`, `/api/users/:id` | Delete a record with a `204` response |
| POST | `/api/tasks/:id/attachments` | Upload an image and return the updated task with a `201` response |

POST and PATCH use `Content-Type: application/json`. Task creation requires `title` and `priority` (`Low`, `Medium`, or `High`). Optional fields are `description`, `status` (`To Do`, `In Progress`, or `Done`), and `dueDate` (`YYYY-MM-DD` or `null`). The default status is `To Do`. User creation requires a `name` and an `email`. Emails are normalized to lowercase and unique. User records are profiles for this milestone.

Lists accept `page` and `limit`, which default to 1 and 20 and have a maximum of 10,000 and 100 respectively. Task lists also accept `status` and `priority`. Single records are returned as `{ "data": { ... } }`. Lists add a `pagination` object with `page`, `limit`, `total`, and `totalPages`. Errors use `{ "error": { "code": "...", "message": "..." } }` and may include field-level `details`.

```powershell
Invoke-RestMethod http://127.0.0.1:4000/api/health
Invoke-RestMethod http://127.0.0.1:4000/api/tasks -Method Post -ContentType 'application/json' -Body '{"title":"Review kickoff notes","priority":"Medium"}'
```

## Task attachments

Set `CLOUDINARY_URL` in the backend `.env` using your Cloudinary credentials. Upload one JPEG, PNG, or WebP image per request using the multipart `image` field. Each image may be up to 5 MB (5,242,880 bytes) and 16 megapixels. Each task can hold up to 10 images. Task responses include `attachments`, an array of objects with a Cloudinary HTTPS `url`. MongoDB stores the URL and Cloudinary asset ID.

```powershell
curl.exe -F "image=@image.png" http://127.0.0.1:4000/api/tasks/TASK_ID/attachments
```

These URLs are publicly accessible to anyone who has the link. Deleting a task attempts to remove its images from Cloudinary. Cleanup failures are logged with the asset ID for reconciliation.

The dashboard still saves its tasks in the browser. Use this unauthenticated API for local development. Protect access with authentication and authorization before exposing workspace records on a shared network.
