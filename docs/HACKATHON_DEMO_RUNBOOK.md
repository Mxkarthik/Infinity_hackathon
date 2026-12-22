# VahaniQ | Three-minute demo

Use a controlled local machine. The UI currently says Fleet AI. Keep terminals and private configuration off the projector. No action here books or dispatches a truck.

## Before the room opens

Use the repository root on feature/karthik with installed dependencies. Validation used Node 24.24.0. Check existing listeners before starting another process.

```sh
node -v
git status -sb
lsof -nP -iTCP:4000 -iTCP:5173 -sTCP:LISTEN
```

Keep backend/.env and frontend/.env local and ignored. In backend/.env set STRATEGY_DEMO_TOKEN to a private random token of at least 32 characters, ENABLE_FR001_REPLAY=true and FLEET_EVIDENCE_PATH to a private absolute JSON array path. An empty array supports demonstration without live fleet evidence. Set GROQ_API_KEY and GROQ_MODEL for interpretation and SARVAM_API_KEY for speech. TOMTOM_API_KEY enables separate route previews. Leave DEMAND_HISTORY_PATH unset to use bundled history. In frontend/.env use VITE_DATA_MODE=mock and VITE_STRATEGY_EXECUTION=backend. Never put credentials in VITE variables.

If the verified local services are already listening, reuse them. Otherwise use two terminals from the root.

```sh
cd backend
HOST=127.0.0.1 PORT=4000 npm start
```

```sh
cd frontend
npm run dev
```

Open http://localhost:5173 and stay on that hostname. Use Vite dev for the protected intermediary. A static production build alone cannot serve these requests. On first protected request, approve only the challenge displayed in your own browser. In a third terminal at the repository root run the displayed command, replacing CHALLENGE with the 24-character code.

```sh
node frontend/server/approveDemo.mjs CHALLENGE
```

Within five minutes click **Retry strategy creation** or rerun the requested action. Approval lasts up to one hour. Rehearse before presenting. Verify connectivity and speaker volume. Use one browser tab.

## Three-minute sequence

| Time | Action and expected evidence |
|---|---|
| 0–25 s | Show six synthetic listings. Open Fleet Planning, select FR-001, click Load FR-001 synthetic replay and Run Simulation. Explain the 8 t load, ₹4,500 revenue, ₹3,050 incremental expenditure and ₹1,450 estimated contribution. Geometry is unavailable. |
| 25–55 s | Ask “Why did you select this truck?” Expect LT-001, lowest modeled expenditure among eligible candidates, 150 minutes and no revision change. |
| 55–100 s | Speak or type “Diesel price is now 98 rupees per litre. Recalculate.” Check ₹95 to ₹98 and unchanged totals. Confirm once. Show revision 2 under the same strategy, ₹3,110 expenditure, ₹1,390 contribution and ₹60 cost increase. |
| 100–135 s | Scroll to Daily demand. Choose general cargo, 2025-07-30, Anakapalli → Hyderabad. Enter 6000 confirmed, 7000 leased and 500 secured spot kg. Run forecast. Show 7,137.85 kg, reverse 3,837.93 kg and no additional spot requirement. Synthetic history only. |
| 135–160 s | Run synthetic greedy trap. Compare ₹26,000 greedy with ₹22,000 exact, saving ₹4,000 or 15.38%. Show completed search and proof limited to these candidates. |
| 160–180 s | Open Fleet Dispatch to show Decision History. Compare both revisions. Explain that real dispatch requires verified fleet and route evidence. |

## Physical speech checklist — operator required

1. Start a fresh FR-001 replay at ₹95/L. Use a quiet room and an authorized speaker. Audio goes to Sarvam and the transcript goes to Groq. Avoid private speech.
2. Check OS microphone permissions, browser site permissions, correct input device and audible speakers. Unmute assistant audio. Click **Start voice input** and allow microphone access for localhost.
3. Verify Listening and waveform activity. Say “Diesel price is now 98 rupees per litre. Recalculate.” Click **Stop recording and send** before 25 seconds.
4. Check that processing finishes and the transcript preserves 98 and INR per litre. If inspecting Network, check only the POST ending in /voice/turn and HTTP status. Never project headers, audio or cookies.
5. Listen for the proposal. Use Replay reply if autoplay is blocked. Reject any transcription mismatch. Verify unchanged ₹3,050 before clicking Confirm & Recalculate once.
6. Verify spoken explanation, revised form, revision 2, ₹3,110 and ₹1,390. Check both history rows. Record operator, browser, date and result in a separate test log. Leave pending until personally witnessed.

## Recovery

- Microphone denied or STT fails — type the same sentence into Fleet Assistant. TTS fails — read the response and history. Do not repeat an applied decision to obtain sound.
- Groq timeout, rate limit or ambiguous input — use one explicit instruction with digits and units. Text also requires Groq. If offline, demonstrate the local replay, forecasts and solver. Explain that map tiles and live APIs need connectivity.
- Expired or conflicting confirmation — check history and the active revision before making a fresh proposal. Never assume a timed-out write failed. Reject cancels a pending proposal.
- Backend unreachable — check port 4000 and the server terminal. Restart loses all in-memory strategies and pending decisions. Recreate the replay from revision 1. Restarting Vite loses approval. Reloading the page can lose frontend selection and verbatim transcript.
- If the ordinary catalog returns insufficient_data, show the missing evidence or explicitly load the isolated replay. Never substitute a live polyline for its fictional 100 km trip. A 60-minute allowance deliberately makes the replay infeasible. Run that only after the main presentation.
