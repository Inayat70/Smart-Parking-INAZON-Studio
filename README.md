# Parkly - Smart Parking Web App

## Requirements

- Windows 10 or 11
- Node.js 18 or newer
- CMake 3.16 or newer
- MinGW-w64 with `g++` and `mingw32-make` available in `PATH`

## Run the project

1. Open the project folder.
2. Double-click `start_backend.bat`.
3. Double-click `start_frontend.bat`.
4. Open `http://localhost:5173` in a browser.

Keep both terminal windows open while using the app.

## Login

- Username: `INAZON`
- Password: `INAZON911`

To change them, set the `PARKING_USERNAME` and `PARKING_PASSWORD` environment
variables before starting the backend. Set them on the host if you deploy online.

## URLs

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8080`
- Health check: `http://localhost:8080/api/health`

## Data storage

The backend creates and updates:

- `active_records.csv`
- `parking_history.csv`
- `settings.txt` (number of parking slots)

## Deploy to Netlify

Netlify hosts the React frontend only. Deploy the C++ backend separately as a
Docker web service, then configure the frontend with its public API URL.

1. Deploy this project to Netlify. The root `netlify.toml` configures the
   frontend build and publish directory.
2. Deploy `backend/Dockerfile` to a Docker-compatible host. The server reads
   the host-provided `PORT` environment variable.
3. In Netlify, set the environment variable `VITE_API_URL` to the backend URL
   ending in `/api` (for example, `https://your-api-host.example/api`).
4. Trigger a new Netlify deploy so the environment variable is included in
   the frontend build.

For persistent parking records, configure a persistent disk on the backend
host and set `PARKING_DATA_DIR` to its mount path. Without persistent storage,
CSV data may be lost when the backend container is replaced.