# Frontend (React + Tailwind)

The web interface for the Agentic Data Cleaning project. It talks to the FastAPI backend and replaces the Streamlit `app.py`.

## Run it

You need Node.js 18 or newer.

```bash
# 1. Start the backend (from the project root)
python backend.py            # http://127.0.0.1:8001

# 2. Start the frontend (in a second terminal)
cd frontend
npm install
npm run dev                  # http://localhost:5173
```

Open http://localhost:5173. Click **Try sample data** on the Clean screen to see it working straight away.

The screens never mention what runs behind them. While everything works, the header stays quiet, and it shows
"Not connected" if the server can't be reached. Technical details (AI errors, skipped steps, server errors) stay in the
terminal where `python backend.py` is running. If a step fails, people see a short plain message, and the server's
message sits behind a collapsed "Details" link.

## Settings

- `VITE_API_URL` is where the backend lives. The default is `http://127.0.0.1:8001`. To change it, copy `.env.example` to `.env`.
- If the frontend runs on another address than `localhost:5173`, add that address to `FRONTEND_ORIGINS` in the backend `.env`
  (comma separated), for example `FRONTEND_ORIGINS=http://localhost:5173,https://my-site.com`.

## Build for production

```bash
npm run build      # creates dist/
npm run preview    # serves dist/ locally
```

## How it is organised

```
src/
  App.jsx                 page state: which view, the result, the AI explanation, backend health
  api.js                  every call to the backend (timeouts, cancel, readable errors)
  index.css               design tokens (colours, fonts) and the redline / highlighter marks
  lib/data.js             helpers: CSV export, correlations, histograms, value counts
  lib/sample.js           the built-in sample file
  components/
    Header.jsx            navigation and backend / Gemini status
    SourceForm.jsx        file drop, database and API inputs
    Running.jsx           what you see while the backend works
    ResultView.jsx        summary, warnings, tabs, downloads
    Summary.jsx           before and after numbers
    ChangeLog.jsx         every edit, grouped, with who made it
    DataTable.jsx         paginated cleaned and raw tables
    Explore.jsx           blank values, correlations, distributions, written summary
    Markdown.jsx          small safe Markdown renderer for the explanation
    ui.jsx, Icon.jsx      buttons, tabs, badges, icons
```

## Design notes

The interface borrows from copy-editing. In the change log an old value is struck through, a new value is highlighted,
and a green or violet pen shows whether an edit was standard or smart. Colours and fonts are defined once in
`src/index.css` (Bricolage Grotesque for headings, Source Sans 3 for everything else, loaded from Google Fonts).

## Pages

- **Home** (`Landing.jsx`) — what the project is and how it helps, with a "How it works" section further down the
  same page. This is what people see first.
- **Clean** — the tool itself: choose a source, run it, review every edit, download the result.
- **Explore** — charts and a written summary of the cleaned data.

The header's four links move between these: "Home" and "How it works" scroll the landing page to a section, "Clean"
and "Explore" switch to those screens. All of it stays on one page (no separate URLs).
