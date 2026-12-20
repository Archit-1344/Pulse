# Pulse OS · Crisis Manager 2

A college festival planner with a student portal, an organiser console, two scheduling modes and a pop-up assistant named Nova.

## Live demo

**[Launch Pulse OS on Render](https://pulse-crisis-manager.onrender.com)** · [Download all submission materials (v2.0.0)](https://github.com/Archit-1344/Pulse/releases/tag/v2.0.0) · [AI usage log](PROMPTS.md)

No sign-in or organiser key is required for the public sandbox. Select **Organiser** to try Normal and Emergency modes. The hosted edition uses fictional data, recorded reference plans and local Nova commands; the full Python solver and optional generative AI integration run locally.

## Demo and project documents

[Watch or download the three-minute demo](https://github.com/Archit-1344/Pulse/raw/refs/heads/main/docs/Pulse-Demo.mp4) · [English captions](docs/Pulse-Demo.srt) · [Seven-slide PowerPoint with speaker notes](docs/Pulse-OS.pptx)

The narrated walkthrough uses the full local app and Nova’s built-in guide. Jump to **00:37** for Normal mode, **01:20** for Emergency mode, **01:53** for the workshop decision or **02:15** for the funding cut.

| Document | What it covers |
|---|---|
| [AI usage log](PROMPTS.md) | Selected development prompts, AI contributions and checks |
| [AI use disclosure](docs/Pulse-AI-Use.docx) | Scheduling logic, optional model access, data handling and human review |
| [Product requirements](docs/Pulse-PRD.docx) | Users, constraints, acceptance tests and judging criteria |
| [Organiser workflow](docs/Pulse-Workflow.docx) | Setup, both planning modes, all five moves and the final cost check |

## Deploy the interactive demo

[Deploy to Render](https://render.com/deploy?repo=https://github.com/Archit-1344/Pulse) or [deploy to Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FArchit-1344%2FPulse).

Use the repository root. Both configurations run `sh scripts/build-demo.sh` and serve only `public/`. No API key or database is needed. Copy the finished site URL from the hosting dashboard and open it in a private window. Select **Organiser**, then **Emergency** and **Preview next update** to check that the demo works.

This static edition uses fictional data, the recorded reference plans and local Nova commands. Visitors can try their own changes without affecting anyone else. The full server, shared student feed and optional model integration require the local setup below.

## Start here

- **Instant demo** — Open `Festival-Replay.html` in a modern desktop browser. It includes fictional data, the original solver results, both portals, the campus explorer, local assistant commands and a browser planner for custom scenarios. Select **Organiser** to explore controls without a password. This is a sandbox. It simulates both roles in one tab. Changes reset on reload, except for saved event bookmarks. Custom scenarios here use a limited search over feasible assignments and may retain fewer events than CP-SAT. The sample sequence uses the original verified plans.
- **Full Windows app** — Extract the entire ZIP. Install 64-bit Python 3.12 with the Python launcher and double-click `Start-Windows.bat`. Alternatively, open PowerShell here and run `py -3.12 run.py`. The first launch installs dependencies and needs internet. The dashboard is already compiled. Keep the terminal open and copy the generated organiser key from it. Never give students the key.
- **macOS or Linux** — Run `python3 run.py` with Python 3.12, pip and venv. The launcher opens http://127.0.0.1:8000/ or the next free port through 8009. Stop with Ctrl+C.
- **Docker** — Use `docker compose up --build` and open http://127.0.0.1:8000/. The key appears in the local service logs unless configured externally. SQLite history is stored in the history volume.

## Student and organiser roles

The app opens on the student schedule. Save events on this device, use the time filters, search by ID or venue and select a map pin to see the venue's current programme. The graphic is an illustrative campus schematic generated in venue order. It has no GPS coordinates or real routing. The bell opens event changes and organiser announcements. The local student view refreshes every eight seconds. To demonstrate both roles together, leave the student page open in one tab and sign in as an organiser in another.

In the full application, choose **Organiser** and paste the terminal key. Each server restart generates a new key unless a persistent FEST_ADMIN_KEY environment variable is supplied. Use a long random value with no spaces. The key stays in page memory. Reload or select **Student portal** to exit. The student API omits private assignments and costs. Organisers share one access key. Students browse without accounts. This version is for local demonstrations. Keep it on loopback. A public campus rollout requires production identity management, HTTPS, usage controls and a real campus map.

### Normal mode

1. Choose **Create plan** to edit a copy of the current data. You can also start blank or import a festival JSON file.
2. Enter audience, funding, times and block duration. Add venues with capacity, equipment and hourly block fees, then add volunteers individually or in batches and choose their shifts.
3. Enter event requirements, attendance, priorities, speaker IDs and costs. Choose permitted blocks in order of preference. Select **Generate plan**. The Python server optimises the schedule and independently checks it.
4. Review the plan, cost breakdown and available volunteers. **Publish to students** selects this run as the student feed. You can add an announcement and update it through **Student feed**. Confirmed changes to the published run automatically appear for students. Other drafts remain separate. **Runs** reopens stored scenarios.

### Emergency mode

Use the original Pulse Fest demo to reproduce the judging case. If needed choose **Runs** and start a fresh demo. Select **Emergency**, then **Preview next update** and **Apply update** for each step.

1. At 10:00 speaker S02 withdraws. E013 Debate finals is cancelled. Five completed events are locked.
2. At 11:00 Maker Lab and Arts Pavilion close. Five events move. E017 AI workshop needs 200 seats and five volunteers. Innovation Hub seats 220. The smaller Code relay moves into 120-seat Studio East.
3. At 13:00 the sponsor cut reduces funding to ₹3,50,000. E030 Choral showcase is cancelled, saving ₹12,800. The workshop keeps its room.
4. The final clock update closes the simulated festival. Open **Change log** to compare adjacent plans. Select a version to inspect prior assignments. Export a CSV schedule, full JSON history or the original input.
5. **Custom disruption** lets you select different venues, speakers, budget and time. If you leave the scripted sequence, continue through custom updates and use **Advance time** to close the day.

### Ask Nova

Both editions understand local commands. Try “What’s next?”, “AI workshop”, “Close Maker Lab and Arts Pavilion at 11:00”, “Cut budget by 30%” and “Show staff”. The built-in guide uses deterministic rules. The local full app can also use a generative model to answer follow-ups, prepare complete input drafts and propose structured changes.

To enable model access, set the server environment variables FEST_AI to 1 and OPENAI_API_KEY to your own API key before starting the server. FEST_MODEL optionally changes the default gpt-4.1-mini to a compatible Chat Completions model with JSON output. Keep keys outside the project. API usage can incur charges. When enabled, sending a chat sends recent messages and role-specific plan context to OpenAI. Organiser context includes festival inputs, staffing and costs. Use fictional or properly authorised data only. The server limits model requests to 12 per minute across sessions. Without configuration or when the model fails, the built-in guide remains available.

Nova cannot publish directly. Review a proposed festival in the editor or inspect the impact of an update before applying it. Confirm the effective time, targets and amount. The server validates all committed versions. The model is separate from the optimiser, which works offline after setup.

| Plan | Completed | Still planned | Cancelled | Spend | Balance |
|---|---:|---:|---:|---:|---:|
| V0 baseline | 0 | 30 | 0 | ₹3,79,200 | ₹1,20,800 |
| V1 speaker | 5 | 24 | 1 | ₹3,67,900 | ₹1,32,100 |
| V2 closures | 10 | 19 | 1 | ₹3,62,300 | ₹1,37,700 |
| V3 sponsor | 14 | 14 | 2 | ₹3,49,500 | ₹500 |
| V4 close | 28 | 0 | 2 | ₹3,49,500 | ₹500 |

The results use fictional costs, shifts and priorities. They are a simulation, with no official numerical judging formula assumed. The total retained includes completed and feasible future events. Only elapsed scheduled events count as completed.

## Inputs and outputs

Use **Export** to download the festival input JSON or copy `data/festival.json`. Import a revised file through **Create plan**. Default demo updates are in `data/updates.json`. New custom runs start without a scripted sequence.

- All amounts are integer INR. An assigned event costs its operating cost plus the room's per-block charge. A deposit is included in that operating cost and stays payable after cancellation. There is no additional staffing fee. A revised budget replaces the total ceiling, including incurred spending. A ceiling below incurred costs yields a shortfall error with the previous version preserved.
- Slot indices are zero-based, in ascending clock order within one day. The first allowed event slot is the requested start. Additional entries are permitted alternatives. Each event occupies one whole block of the configured duration. Slots cannot overlap. Changes occur at block boundaries. An update at index 3 locks indices 0–2 and keeps index 3 editable. The index equal to the slot count closes the day.
- Volunteer slots specify shift availability. All on-shift volunteers are interchangeable. The planner assigns exactly the minimum required team and prevents double booking. It preserves unchanged teams first and favours lower prior workloads for the remaining assignments. There are no individual travel buffers, skills or breaks beyond the listed shifts.
- Expected attendance must fit one equipped room. Simultaneous attendance must fit the overall pool. Attendees may attend again in a later slot. There is no individual ticket tracking. A listed speaker is mandatory, cannot overlap and remains unavailable after withdrawal. Room closures persist. A cancellation is final for that run.
- Priority runs from 1 to 5, with 5 highest. Room IDs must exist. Equipment names match exactly. See `app/schema.py` for strict field validation and bounds.
- Status labels compare the current placement to the requested timetable. The change log compares adjacent versions. For example, a relocated event eventually becomes Completed and its relocation remains visible in its history.
- The examples folder contains a complete JSON report, one schedule CSV and one staffing CSV per version, plus summary.csv. The JSON includes every row, volunteer ID, financial total, change, earlier assignment, reason, and solver optimality flag. The browser schedule export always covers the full selected version, independent of filters.

## Local implementation

React, TypeScript and Vite provide a self-contained dashboard with custom CSS and SVG. FastAPI and Pydantic validate input. SQLAlchemy stores each snapshot in SQLite with a unique run/version pair. Stale updates return HTTP 409. OR-Tools CP-SAT constructs binary variables for eligible event, time and room combinations.

The solver first maximizes event count, breaking ties by aggregate priority. It then minimizes disruption relative to the previous plan (two units for a time shift, one for a room move), then spending and finally unused seats. Each stage locks the preceding optimum. A five-second limit applies per stage. The UI reports feasible when the search returns a solution without proving every optimum. The optimality flag refers to that version and these objectives. It does not predict future crises or guarantee any contest score.

Because volunteer eligibility depends only on the block, an aggregate headcount bound is sufficient for feasibility. Distinct eligible IDs are assigned after solving. An independent checker verifies concrete teams, times, equipment, capacity, speaker conflicts, historical locks, budget, deposits, counts and change-log coverage before storage. Infeasible proposals receive no completion credit.

## API and development

Use the Authorization header with the Bearer scheme and organiser key for operations under /api/runs and /api/desk. The read-only student feed is GET /api/student. POST /api/runs/{id}/publish accepts version and message. The interactive API reference is available at /docs on the local server. POST /api/runs accepts a festival object, or null to start the demo. GET /api/runs lists runs. GET /api/runs/{id} returns a run's full history. POST /api/runs/{id}/update accepts the current version and a disruption. Add ?preview=true to calculate without saving.

Example request body for the venue closures following V1

```json
{"version":1,"update":{"kind":"closure","at":2,"targets":["V03","V08"]}}
```

From a Python 3.12 environment run

```sh
python -m pip install -r requirements-dev.txt
python -m pytest -q
python export_case.py
python -m uvicorn app.main:app --port 8000
```

For frontend edits use Node 22.12+ or 24 and npm in another terminal

```sh
cd frontend
npm ci
npm test
npm run build
npm run dev
```

Vite proxies /api to port 8000. To refresh the offline file after any changes, run `python build_demo.py` from the project root after rebuilding the dashboard. Refresh the examples with `python export_case.py`. Third-party frontend notices are in THIRD_PARTY.txt.
