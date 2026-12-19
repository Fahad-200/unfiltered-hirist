# Unfiltered

<p align="center">
  <img src="public/unfiltered-social.png" alt="Unfiltered — what the job post won't tell you" width="900" />
</p>

**Hirist job intelligence for better-informed applications.** Unfiltered turns job listings and recorded hiring activity into a readable debrief covering application outcomes, salary expectations, skill coverage and career transitions. A short voice briefing brings the findings together.

Built with Next.js, React, TypeScript and Tailwind CSS. The backend reads hiring data through the Hirist Model Context Protocol (MCP) service, with optional Divyam and ElevenLabs integrations for narration.

## What you can explore

- **Job search** by role, skill, company or city, with featured Bengaluru listings.
- **Application outcomes** including counts by recorded status and a ghost-rate indicator.
- **Salary context** comparing the advertised band, when available, with applicant expectations.
- **Skill coverage** showing how many applicants list each skill and how many list every mandatory skill.
- **Career paths** showing common transitions in the work histories of people with relevant skills.
- **Voice debriefs** generated from the computed facts and read aloud through ElevenLabs, with local script and browser speech fallbacks.

## Quick start

### Requirements

- Node.js 20.9 or newer
- npm
- A reachable Hirist MCP endpoint
- Optional Divyam and ElevenLabs credentials for generated voice briefings

### Install and run

```bash
git clone https://github.com/Fahad-200/unfiltered-hirist.git
cd unfiltered-hirist
npm ci
```

Copy the example environment file to `.env.local`.

```bash
cp .env.local.example .env.local
```

On PowerShell, use `Copy-Item .env.local.example .env.local`. Set `HIRIST_MCP_URL` to your MCP endpoint, then start the development server.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Search for a role or open a featured job to view its debrief.

## Configuration

The example file lists the available settings. Keep your local environment file out of version control.

| Variable | Purpose | Required |
| --- | --- | --- |
| `HIRIST_MCP_URL` | Hirist MCP endpoint URL | Yes |
| `HIRIST_MCP_API_KEY` | Bearer credential when required by your endpoint | Conditional |
| `DIVYAM_API_KEY` | Divyam API credential for generated scripts and extended insights | Optional |
| `DIVYAM_BASE_URL` | OpenAI-compatible Divyam API base URL | Optional |
| `DIVYAM_MODEL` | Override the default Divyam model | Optional |
| `ELEVENLABS_API_KEY` | ElevenLabs credential for synthesized audio | Optional |
| `ELEVENLABS_VOICE_ID` | ElevenLabs voice identifier | Optional |
| `ELEVENLABS_MODEL_ID` | ElevenLabs speech model identifier | Optional |
| `NEXT_PUBLIC_SITE_URL` | Public site origin used for social metadata | Optional |

The default Divyam model is `divyam-as/claude-opus-5-5`. The default ElevenLabs model is `eleven_flash_v2_5`. Availability depends on your provider accounts. Set `NEXT_PUBLIC_SITE_URL` to the deployed origin when publishing the app.

Without Divyam, the voice endpoint builds a local script from the debrief. Without ElevenLabs, the browser can use speech synthesis if supported. Hirist connectivity is still required for uncached job data.

## How search works

Search matches keywords across job titles, designations, company names, descriptions, locations and listed skills. Multiple keywords can match across those fields. Results prioritize exact and phrase matches in titles, followed by titles containing all keywords, designation and company matches, then other matches. Application count breaks ties.

The search uses up to six distinct whitespace-separated keywords and an 80-character input limit. Featured listings are selected separately. Examples include `React`, `React Developer`, `Node.js`, `Bengaluru` and company names.

## Architecture

```text
Browser
  ├─ Job search and debrief UI
  └─ Voice playback
         │
Next.js route handlers
  ├─ Hirist MCP client ── Hirist hiring dataset
  ├─ Analytics and in-memory caches
  ├─ Divyam ── spoken script / extended insights
  └─ ElevenLabs ── audio
```

The MCP client tries Streamable HTTP first and can fall back to SSE on a compatible client-error response. It reuses the client connection within the server process. Search and standard debrief results are cached in memory for up to 30 minutes. Successful voice briefings are cached for up to an hour, with shorter caching for fallbacks.

## Data and calculation notes

The connected MCP describes a 2025–2026 Hirist data snapshot. Job attributes, skills, compensation and application outcomes are derived from Hirist data. Personal, company and institute names and IDs are fictionalized. The dataset samples up to 30 jobs per company, so company job counts should not be interpreted as company size.

| Metric | Meaning |
| --- | --- |
| Ghost rate | Applications currently marked Applied or Viewed, divided by all recorded applications for the job |
| Salary band | The advertised minimum and maximum when disclosed |
| Applicant salary | Median, average and middle-range expectations among applicants with recorded values |
| Skill coverage | Share of recorded applicants listing a particular job skill |
| All mandatory skills | Applicants whose recorded skills cover every mandatory skill listed for the job |
| Career paths | Common consecutive role transitions in the work histories of a skill-related candidate pool |

LPA means lakh rupees per annum. A ghost-rate status snapshot cannot establish whether a recruiter will respond later. Applicant expectations do not reveal an employer's undisclosed budget. Career paths describe observed transitions and do not predict an individual's next role.

The voice generator sends job details and aggregate debrief facts to Divyam, then sends the resulting script to ElevenLabs for speech generation. Generated wording can contain mistakes. Use the computed cards for exact figures.

## API routes

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/jobs/search?q=React&limit=12` | Search normalized job listings |
| GET | `/api/jobs/search?featured=1&limit=3` | Fetch featured listings |
| GET | `/api/jobs?q=Java` | Additional job-list endpoint |
| GET | `/api/jobs/[id]/debrief` | Retrieve standard job analytics |
| POST | `/api/voice` | Generate or retrieve a voice briefing for a job |
| POST | `/api/debrief-audio` | Synthesize supplied text |
| POST | `/api/analyze-job` | Retrieve extended analysis with an optional user profile |

The voice endpoint accepts a JSON body such as `{"jobId":86857}`. Its response includes the script, script source, voice provider and audio when available. Voice and extended analysis requests can call external AI services and may incur usage charges.

The extended analysis endpoint accepts optional profile fields `experienceYrs`, `noticePeriod` and `skills`. It also returns alternative jobs, winning-skill comparisons and company talent flow when available. The current job page uses the standard debrief.

## Hirist MCP tools

The connected service exposes job search and detail, candidate matching, company information, application lists, market insights, reference data and read-only SQL tools.

The application primarily uses `run_sql`, `get_job` and `talent_flow`. The connector and SQL calculations live in `src/lib`. The `scripts/probe-mcp.ts` file provides a standalone exploration script for a TypeScript runner.

## Project structure

```text
src/
  app/
    page.tsx                     Home and job search
    job/[id]/page.tsx             Job debrief page
    api/                         Next.js route handlers
    layout.tsx                   Site metadata and root layout
  components/
    BrandMark.tsx                Unfiltered mark
    DebriefCards.tsx             Analytics cards
    VoiceBriefing.tsx            Voice playback controls
  lib/
    hiristMcp.ts                 MCP connection and tool calls
    jobSearch.ts                 Search and listing normalization
    debrief.ts                   Standard debrief calculations
    analyze.ts                   Extended analysis
    analyzeSql.ts                Extended analytics queries
    divyamInsights.ts            AI narrative generation
    briefing.ts                  Voice scripts and synthesis
    fallbackInsights.ts           Rule-based extended insights
public/
  unfiltered-mark.svg            Brand mark
  unfiltered-social.svg          Social artwork source
  unfiltered-social.png          Social preview image
scripts/
  probe-mcp.ts                   MCP exploration script
```

## Development checks

```bash
npm run typecheck
npm run lint
npm run build
```

For a production build, run `npm run start` after `npm run build`. Configure the same environment variables on the hosting platform. The application needs network access to its configured MCP and any enabled AI providers.

## Demo walkthrough

For a timed script, rehearsal checklist and 52 project questions with answers, see the [presentation guide](docs/PRESENTATION_GUIDE.md).

1. Search for **React** and open a listing.
2. Review the application, salary, skills and career-path cards.
3. Open a listing with a hidden salary to see the available applicant context.
4. Play the voice briefing. The first generation can take longer than a cached request.

Previously tested examples include job `86857` and job `111319`. Availability depends on the connected dataset.

## Project status

This is a hackathon build. Data freshness, sampling and missing profile fields limit interpretation. The application provides decision support and does not make hiring decisions or submit applications.
