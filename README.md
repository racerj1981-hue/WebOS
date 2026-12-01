# Windows 11 Online Emulator

Interactive Windows 11 24H2 desktop web application featuring authentic Fluent Design, multi-window management, Start Menu, Taskbar, File Explorer, Settings, Google Chrome, Notepad, Paint, Photos, Calculator, Clock, Sticky Notes, Terminal, Task Manager, Blender 4.2, and 3D Studio.

## Deploy to GitHub Pages (Automatic)

This repository includes a pre-configured GitHub Actions workflow (`.github/workflows/deploy-pages.yml`) and relative Vite asset resolution so it works out of the box on `https://<username>.github.io/<repo-name>/`:

1. Push this repository to GitHub (default branch `main` or `master`).
2. Open your repository **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. GitHub Actions will automatically build and publish your site on every push (or run it manually from the **Actions** tab).

### Optional: Connect a Companion Backend on GitHub Pages

All desktop apps, settings, wallpaper switching, Wikipedia Reader, live search fallback, and YouTube embeds work directly on static GitHub Pages with no server required.

If you also want the server-side web proxy (Chrome Proxy & InvisiProxy LTS) while hosting the frontend on GitHub Pages:

1. Deploy `server.ts` (`npm install && npm run build && npm start`) to any Node.js host (Render, Railway, Fly.io, or Cloud Run).
2. In your GitHub repo **Settings → Secrets and variables → Actions → Variables**, add `VITE_BACKEND_URL` set to your backend URL (for example `https://your-backend.onrender.com`), then re-run the **Deploy to GitHub Pages** workflow.

## Run Locally (Full Stack)

```bash
npm install --legacy-peer-deps
npm run dev
```

Open `http://localhost:3000`.
