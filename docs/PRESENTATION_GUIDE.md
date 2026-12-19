# Unfiltered presentation guide

## The pitch

Unfiltered helps a job seeker understand the evidence behind a Hirist listing. It brings application status, salary expectations, skill coverage and observed career paths into one readable debrief, with an optional spoken summary.

**One-sentence version**

“A job post tells you what a company wants. Unfiltered shows you what the recorded hiring activity can tell you before you apply.”

## Prepare for the demo

1. Start the app with `npm run dev` and open [http://localhost:3000](http://localhost:3000).
2. Confirm the configured Hirist MCP responds and featured cases load. Search for `React Developer` and open a result.
3. Check the debrief and play the voice briefing once. The first request may take longer than subsequent requests.
4. Open a second listing with a different salary disclosure state if available. Keep its URL ready in another tab.
5. Check the browser audio output and volume. Keep a screenshot of the debrief as a backup if the live service is unavailable.

Job `86857` and job `111319` were previously tested. Confirm availability before presenting because the connected data can change. Divyam and ElevenLabs are optional for the app, and enabled calls may incur usage charges.

## Five-minute live walkthrough

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:30 | Home page and featured cases | “Job seekers often have to decide whether to apply with limited context. Unfiltered puts recorded hiring signals in one place.” |
| 0:30–1:15 | Search for `React Developer`, then open a result | “Search covers roles, skills, companies and cities. Results are ranked for relevance, with application count used to break ties.” |
| 1:15–2:00 | Job header and **The 10-second read** | “This gives us a quick summary of the job and its available signals. The details below explain the figures.” |
| 2:00–2:45 | **Ghost rate** and **Salary reality** | “The ghost-rate indicator counts applications still marked Applied or Viewed. Salary context compares the disclosed band, when present, with recorded applicant expectations.” |
| 2:45–3:30 | **Skill gaps** and **Career exit paths** | “We can see which listed skills appear in applicant profiles and how many applicants cover every mandatory skill. Career paths summarize transitions in relevant work histories.” |
| 3:30–4:15 | Play **The Hiring Room Debrief** | “The voice briefing summarizes the calculated facts. Divyam can write the script, and ElevenLabs can read it aloud. Local script and browser speech fallbacks are available.” |
| 4:15–5:00 | Open the second listing and wrap up | “The same view helps us compare available evidence across jobs. The data is a snapshot, so I would use it alongside the job post and direct recruiter conversations.” |

### What to point out

- Read one number directly from the screen and explain its denominator. Avoid memorizing a number that may change.
- If pay is hidden, point out that applicant expectations provide context and cannot establish the employer's budget.
- For skills, distinguish a profile listing a skill from demonstrated proficiency.
- Explain that career transitions come from a skill-related pool and cannot predict an individual's path.
- End with the decision the user can make, such as which questions to ask a recruiter or which listed skills to review.

## Short and extended versions

### 90-second version

1. State the problem in one sentence.
2. Open a featured job and show the 10-second read.
3. Explain one ghost-rate figure and one salary or skill figure.
4. Play the voice note if it is ready, then close with the limitations of a snapshot.

### Ten-minute version

Follow the five-minute walkthrough, then search a different city or skill, compare two listings, explain the source and calculation of each metric, and show the architecture in the [README](../README.md). Leave the last two minutes for questions.

### If something fails

- **Featured cases do not load** — use search or open a prechecked job URL. If the MCP is unavailable, show the prepared screenshot and explain that live data is temporarily unavailable.
- **A job has no salary or skills** — point out the missing information and switch to the second prechecked listing if needed.
- **Voice takes time** — continue explaining the cards while it generates. Browser speech may be used if ElevenLabs is unavailable.
- **Audio does not play** — check browser sound and press play again. Continue with the on-screen figures if playback remains unavailable.
- **The data differs from rehearsal** — use the current figures and explain the calculation. Values can change between requests or while cached results remain valid.

## Questions and answers

### Product and audience

**1. What problem does Unfiltered solve?**

It helps job seekers interpret recorded hiring activity, compensation context and skill coverage before deciding how to approach a listing.

**2. Who is it for?**

The primary audience is job seekers evaluating Hirist roles. Recruiters and analysts may also find the aggregate patterns useful.

**3. What is the main differentiator?**

The app brings several evidence sources into one job-level debrief and explains them in a compact visual and spoken format.

**4. Is it a job board?**

It supports searching and inspecting listings. Its central workflow is the debrief, and it does not submit applications.

**5. Does it decide whether I should apply?**

It provides context for your judgment. The displayed signals leave room for your goals, experience and conversations with the recruiter.

**6. Can it recommend the best role for me?**

The current job page presents a standard debrief. An extended analysis endpoint can use optional profile details and return alternative jobs, though that workflow is not exposed on the current page.

**7. Why call it Unfiltered?**

The name reflects the focus on showing the available evidence and the limits of that evidence in plain language.

**8. Is this ready for a production launch?**

It is a hackathon build. A wider launch would need broader usability testing, operational planning, data agreements and validation against additional datasets.

### Data and calculations

**9. Where does the data come from?**

The app reads the connected Hirist MCP service. The service describes its data as a 2025–2026 Hirist snapshot with fictionalized names and IDs.

**10. Is the data live?**

The app queries the connected service and caches some results. The underlying dataset is a snapshot, so a fresh query does not guarantee a newly updated hiring record.

**11. What does ghost rate mean here?**

It is the number of applications currently marked Applied or Viewed divided by the total recorded applications for the job.

**12. Does ghosted mean the applicant will never hear back?**

No. The status is a snapshot and may change. It does not establish future recruiter behavior.

**13. How is the salary comparison calculated?**

When available, the advertised salary band is shown beside recorded applicant salary statistics, including the median and middle range of expectations.

**14. What does LPA mean?**

LPA means lakh rupees per annum. One lakh is 100,000 rupees.

**15. Can the app reveal a hidden salary?**

It can show applicant expectations when recorded. Those expectations cannot establish the employer's undisclosed budget.

**16. Why use the median?**

The median describes the middle recorded expectation and is less influenced by unusually high or low values than the average.

**17. What happens when salary data is missing?**

The debrief indicates what is unavailable. Any available advertised band or applicant context can still be shown independently.

**18. How is skill coverage calculated?**

For each listed job skill, the app counts applicants whose profiles list that skill and displays the share of recorded applicants.

**19. What does every mandatory skill mean?**

It counts applicants whose recorded skill lists cover all mandatory skills listed for the job. It does not measure proficiency or interview performance.

**20. What do career exit paths represent?**

They summarize consecutive role transitions observed in work histories of a skill-related candidate pool.

**21. Do career paths predict my next job?**

No. They describe patterns in the available histories. Individual outcomes depend on many other factors.

**22. Can company counts be interpreted as company size?**

No. The snapshot samples up to 30 jobs per company, so the recorded count describes the sample.

**23. Does the interface show applicant names?**

The debrief displays aggregate figures and role transitions. It does not display applicant names.

**24. How reliable are the numbers?**

They reflect the connected records and the app's calculations. Missing fields, sampling and status changes can affect interpretation.

**25. Can a skill correlate with shortlisting without causing it?**

Yes. Skill comparisons are descriptive. Other factors can influence shortlisting, and the data cannot establish causation.

### Search and interface

**26. What can I search for?**

Roles, skills, company names and locations. Search also matches designations and descriptions.

**27. How does multiword search work?**

Up to six distinct whitespace-separated keywords can match across the searchable job fields. The input is limited to 80 characters.

**28. How are results ranked?**

The app prioritizes exact and phrase title matches, then titles containing all keywords, designation and company matches, and remaining matches. Application count and job ID help resolve ties.

**29. How are featured jobs selected?**

The home page requests a separate set of featured Bengaluru listings from the connected data. Search results follow the search ranking.

**30. Why might a search return no results?**

The snapshot may lack matching listings or the query may be too specific. Try a broader role, skill or city.

**31. What is the 10-second read?**

It is a compact summary built from the same debrief facts shown in the detailed cards.

### Technology and integrations

**32. What is the stack?**

Next.js, React, TypeScript and Tailwind CSS power the interface and route handlers. The server connects to Hirist MCP and optional narration providers.

**33. What is MCP?**

Model Context Protocol is a way for applications to interact with tools and data services through a common interface. Here it connects the app to Hirist tools.

**34. Which Hirist tools does the app use?**

The main calls use `run_sql`, `get_job` and `talent_flow` for records and aggregate analysis.

**35. Does AI calculate the metrics?**

The standard debrief uses database queries and application logic for the figures. AI can turn the computed facts into narration and extended insights.

**36. What does Divyam do?**

When configured, Divyam can generate a spoken script and extended narrative insights from job and aggregate debrief facts.

**37. What does ElevenLabs do?**

It synthesizes the briefing script into audio. Browser speech synthesis can be used when provider audio is unavailable.

**38. What information is sent for narration?**

Job details and aggregate debrief facts are sent to Divyam when enabled. The generated script is sent to ElevenLabs for speech generation.

**39. Can the app run without AI providers?**

Yes. It can build a local script and use browser speech where supported. The connected Hirist service is still needed for uncached data.

**40. What if an AI provider makes a mistake?**

The generated wording can be inaccurate. Refer to the computed cards for exact figures and treat narration as a summary.

**41. How does the app handle repeated requests?**

Search and standard debrief results are cached in server memory for up to 30 minutes. Successful voice briefings are cached for up to an hour, with shorter caching for fallbacks.

**42. Is there a separate analytics database?**

The app queries the connected Hirist service and uses in-memory caches. The current project does not require a separate application database.

**43. How can another app access the results?**

The Next.js API routes expose search, job debriefs, voice generation and extended analysis. The [README](../README.md#api-routes) lists the routes.

**44. Can I run it locally?**

Yes. Install dependencies with `npm ci`, copy `.env.local.example` to `.env.local`, configure the Hirist endpoint and run `npm run dev`. See the [README](../README.md#quick-start).

**45. How was the project checked?**

The TypeScript check, ESLint and production build passed. Live keyword searches were also tested against the configured Hirist service.

### Adoption and future work

**46. What does the project cost to run?**

Costs depend on hosting, the MCP service and optional provider usage. Divyam and ElevenLabs calls may incur usage charges. Check current provider pricing for an estimate.

**47. Can it support more data sources?**

The interface and debrief models provide a starting point. Each new source would need a mapping for job, application, skill and work-history fields.

**48. What is the biggest limitation?**

The quality and coverage of the source records. A status snapshot and self-reported skills cannot capture the full hiring process.

**49. How would you evaluate usefulness?**

Test whether job seekers can correctly interpret the metrics, compare listings and identify useful recruiter questions. Collect feedback on clarity and time to decision.

**50. What would you improve next?**

Validate calculations against a broader sample, improve explanations of missing data and evaluate the debrief with real job seekers. Prioritize changes using that feedback.

**51. Could recruiters use it to rank candidates?**

The current interface presents aggregate job-level information. Skill coverage alone is insufficient for evaluating an individual candidate.

**52. What should I say if asked for a prediction?**

“The app summarizes recorded patterns. It cannot predict a recruiter’s response, an individual salary offer or your next role.”

## Closing line

“Unfiltered makes the available hiring evidence easier to inspect. It gives job seekers a clearer starting point for comparing roles and asking better questions.”
