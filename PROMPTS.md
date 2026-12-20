# Pulse OS AI usage log

This log reconstructs the development conversation for **The Crisis Manager**. Quoted lines are selected excerpts of the user’s prompts. The surrounding descriptions summarise the requests and the work they led to. This is a curated log, not a verbatim chat export. It omits private account details, keys and terminal output.

**Tools used:** ChatGPT and Codex for planning, code, testing, writing and release preparation. The project also uses generated festival illustrations and Piper’s Lessac voice for synthetic English narration.

## 1. Define the problem and choose the stack

> Two venues close. How much of the festival can you save?

> explain the tech stack we'll be using for this and how the workflow will be designed

The brief specified 5,000 attendees, 50 volunteers, 10 venues, 30 events and INR 5 lakh. It required ordered changes, fixed completed events, staffing checks and a reconciled schedule after every disruption.

AI assistance translated the brief into a constraint model, a versioned Python API and two React views. The full application uses FastAPI, Pydantic, OR-Tools CP-SAT, SQLAlchemy and SQLite. The browser interface uses TypeScript and Vite.

Evidence includes [input validation](app/schema.py), [the solver](app/engine.py) and [the service](app/main.py).

## 2. Implement the planner and test the critical case

> can you complete this for me ?

> Use the 220-seat venue if it is affordable, available and staffed. Otherwise move the event to a feasible slot or cancel it.

AI assistance covered implementation, fictional input data, the independent assignment checker, test cases and exports. The solver prioritises the number of valid events, then total priority, minimal disruption, spending and unused seats. The organiser reviews a proposed update before applying it.

The sample closes Maker Lab and Arts Pavilion at 11:00. E017 keeps its 13:00 time at Innovation Hub with 220 seats and five volunteers. E020 fits in the 120-seat Studio East. Tests also cover a later room, late staff, insufficient capacity, cost, missing equipment and insufficient staffing.

Evidence includes [tests](tests/), [the verifier](app/verify.py) and [the relocation schedule](examples/schedule-v2.csv).

## 3. Clarify AI claims and custom cases

> is it safe to say it is ai powered

> can i test it using custom case studies

The planning engine uses mathematical optimisation. Nova supports local rule-based commands. An optional OpenAI model in the full server can answer questions and propose a draft or change. It cannot publish or apply a plan. Organisers can enter a different case or import JSON.

The recorded demo uses the built-in guide. Automated tests simulate a model response to check that a proposal cannot mutate the schedule. They do not establish the quality of live model answers.

Evidence includes [local commands](frontend/src/assistant.ts), [the optional model adapter](app/assistant.py) and [AI use disclosure](docs/Pulse-AI-Use.docx).

## 4. Design both modes and role-specific interfaces

> so I'm thinking of adding two modes

> also a client and administrator management system where students will be client accessing the college maps and event schedule and other details required during event while administrator portal is managed by organisers for event management

> keep all the original features which were there in the problem statement

AI assistance covered the dark festival interface, Normal and Emergency controls, schedule editor, map, bookmarks, notices and Nova panel. The full server separates public schedule data from organiser-only staffing and budget information. The campus map is illustrative.

Evidence includes [the dashboard](frontend/src/main.tsx), [the editor](frontend/src/Editor.tsx) and [the campus map](frontend/src/Map.tsx).

## 5. Publish and clarify access

> can you commit the project on this so that it looks like it has atleast 10 commits

> i don't see the normal and emergency mode in this

> where is the organiser key

AI assistance organised the repository into commits by implementation area and documented how to find both modes. In the full app, select Organiser and use the private key printed by the running server. The standalone demo simulates the roles in one browser and does not need a key.

## 6. Create the submission materials

> amazing work now prepare a 3 min demo video for this

> proper documents [ one stating use of ai , prd , workflow ]

> 7 slide ppt explaining everything about pulse

AI assistance covered the narration script, timed captures of the running application, captions, presentation with speaker notes and three Word documents. The video combines screen captures with cursor highlights, synthetic speech and a generated music bed. The case results come from the [version summary](examples/summary.csv). In the simulation 28 events finish, two are cancelled and INR 500 remains after spending INR 3,49,500.

## 7. Prepare the deployment and release

> we need one ai usage log too such as PROMPTS.md

> deploy it on vercel or render

AI assistance prepared this prompt log, deployment configuration and release links. The static demo includes the recorded CP-SAT plans for the reference sequence. Custom browser scenarios use a limited local search and may yield different results from the full solver. The public build contains no server credentials, durable shared database or live model connection.

## Verification record

The submission build passed 27 Python tests and 8 frontend tests. The three-minute video, English captions, seven-slide presentation and three documents were checked against the fictional case. The completion rate is a simulation outcome. No official contest score is claimed.

See [the README](README.md) for reproduction steps and [the full case history](examples/replay.json) for the underlying data.
