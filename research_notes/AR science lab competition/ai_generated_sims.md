# AI-generated interactive science/maths simulations: competitor landscape (as of 24 Nov 2026)

Note on sourcing: "[opened]" means I read the page itself. Items marked "(search snippet only)" come from search-result summaries. I did not open those pages, so treat them as leads to check, not as confirmed facts.

## Who already lets a user describe an experiment and get a working interactive simulation?

### Takeaway
All three big AI assistants now make interactive science visuals inside the chat:
- **Gemini** makes custom simulations and 3D models from any "show me" prompt (Aug 2026).
- **ChatGPT** has interactive modules for 70+ fixed concepts (Mar 2026).
- **Claude Artifacts** let users have code written for any simulation.

Google Research has gone furthest for teachers: a prompt-to-simulation tool with automated checking (Sep 2026). None of these makes AR experiments anchored in a real room. An academic group (CU Boulder and others) published a prompt-to-AR physics simulation method in July 2026. It is browser-based and hand-controlled, which is very close to this product's idea.

### Cited findings

**Big platforms**

- **Google Gemini app, simulations (24 Aug 2026)** [opened] — [Workspace Updates](https://workspaceupdates.googleblog.com/2026/08/generate-interactive-simulations-and-models-in-the-Gemini-app.html)
  - What it makes: custom interactive tables, grids, simulations and 3D models inside the chat, built for each prompt. Examples are a 3D DNA model you can rotate and zoom, a pendulum simulation, and a cash-burn table.
  - How you use it: you just say "show me" or "help me visualize"; there is no setting to turn on.
  - Who gets it: all Google Workspace customers, Workspace Individual subscribers, and consumers over the minimum age. Usage limits apply.
  - Admin control: on by default, controlled by the Generative AI settings in the admin console.
  - Accuracy: the post says nothing about accuracy.
- **Gemini "interactive images", the earlier step (20 Nov 2025)**: tap labels on a diagram to get explanations, across biology, physics, chemistry and maths. (Search snippet only; Google education blog, not opened: https://blog.google/outreach-initiatives/education/gemini-interactive-images/)
- **Google Research, teacher-made "learning interactives" with generative UI (17 Sep 2026)** [opened] — [Google Research blog](https://research.google/blog/the-future-of-practice-enabling-teachers-to-create-learning-interactives-with-generative-ui/) (tech report arXiv 2609.20738)
  - What it makes: custom, guided simulations for a teacher's curriculum, built from learning objectives the teacher approves. Each one has game-like levels with intro text, a formula toolbox, tiered hints, feedback and worked solutions.
  - Public library: 30+ STEM interactives in English, for middle and high school.
  - Availability: a pilot for Google Workspace for Education schools.
  - Results: UK expert teachers rated 40 interactives good or excellent overall, with physics and chemistry suiting simulation best. 12 US teachers each asked for 3 custom ones and rated them 8/10 on average.
- **Google "Learn Your Way" (16 Sep 2025)** [opened] — [Google blog](https://blog.google/products-and-platforms/products/education/learn-your-way/)
  - What it makes: a Research experiment that turns textbook text into mind maps, audio lessons and interactive quizzes, matched to the learner's grade and interests. It does not make simulations.
  - Model: built on LearnLM inside Gemini 2.5 Pro.
  - Result: students scored 11 percentage points higher on long-term recall than with a standard digital reader. The post gives no sample size.
- **OpenAI ChatGPT, interactive math and science visuals (10 Mar 2026)** [opened] — [OpenAI](https://openai.com/index/new-ways-to-learn-math-and-science-in-chatgpt)
  - What it makes: "interactive visual modules" for more than 70 core concepts, such as Pythagoras, Ohm's law, Coulomb's law, Hooke's law, the ideal gas law and compound interest. Users move variables and watch graphs and results change.
  - Users and price: aimed at high school and college; available to logged-in users on all plans, including free.
  - Open questions: the page does not say whether modules are built in advance or generated, and it describes no accuracy checks. A fixed list of 70 concepts suggests ready-made templates (my inference).
  - Usage: about 140 million people a week use ChatGPT for maths and science help, according to search-result summaries of TechCrunch and Engadget coverage (not opened).
- **Khan Academy Khanmigo + Gemini, interactive diagrams (27 Aug 2026)** [opened] — [Khan Academy blog](https://blog.khanacademy.org/?p=22106)
  - What it does: Khanmigo notices when a picture would help and uses Gemini to make an interactive diagram in maths and science courses.
  - Checks: no accuracy checks are described. Teachers can review and edit AI practice questions.
  - Funding: a Google.org Fellowship, amount not disclosed.
  - Teacher price: Khanmigo for Teachers is free in the US with Microsoft's backing. Consumer plans are about $4/month or $44/year. (Search snippets only; Khan blog and pricing pages not opened.)
- **Anthropic Claude Artifacts / Claude for Teachers**
  - Claude for Teachers (14 Jul 2026, last updated 13 Nov 2026) [opened] — [Anthropic](https://anthropic.com/news/claude-for-teachers)
    - Price: free premium Claude for verified US K-12 teachers until 30 Jul 2028. A school and district offer started 28 Aug 2026.
    - Includes: Claude Code and Cowork, teaching skills, lesson planning aligned to OpenSciEd and IM, and connectors to MagicSchool, Brisk, Canva and others.
    - Safety: teacher accounts are adults only, with training turned off and a FERPA-aligned data agreement.
    - The post does not mention simulations or artifacts.
  - Anthropic's Aug 2025 education report found faculty using Artifacts to build chemistry simulations and computational physics models, among other things. (Search snippet only, not opened: https://www.anthropic.com/news/anthropic-education-report-how-educators-use-claude)
- **Brilliant**: interactive courses with the "Koji" AI tutor and more than 10M learners. Funding figures conflict between sources ($25M, about $73M, or a $50M Series C in May 2022). (All search snippets only, e.g. https://brilliant.org/about/.) I found no evidence that Brilliant lets users generate their own simulations.

**Research and academic prototypes (the closest to this product's idea)**

- **"From Prompt to Embodied Simulation: Using Generative AI to Create AR Physics Learning Tools"** (arXiv 2607.24709, 27 Jul 2026; authors Levy, Glazer, Finkelstein, Ben-Zion and others) [opened] — [arXiv](https://arxiv.org/abs/2607.24709)
  - Method: a structured natural-language prompt produces a browser-based, hand-controlled AR physics simulation. One example is a virtual lamp that changes colour when the user pinches.
  - Use: tried in an introductory physics class.
  - This is very close to this product's idea of virtual objects plus hand gestures in the browser.
- **Earlier work by the same circle**: "Leveraging AI for Rapid Generation of Physics Simulations in Education", *The Physics Teacher* 63(6), arXiv 2412.07482, 2024. It gives a reusable prompt template that has ChatGPT or Claude write HTML simulations with sliders and graphs. Human correction was usually still needed. (Search snippet only.)
- **PRPER study (Jan 2026)**: students prompt, refine and *validate* simulations built by AI. (Search snippet only: https://journals.aps.org/prper/abstract/10.1103/s8dy-kqy5)
- **Text2Sim (2026, arXiv 2609.36593; Tsinghua, CMU and Genesis AI)** [opened] — [Text2Sim](https://simulation-intelligence.github.io/Text2Sim/)
  - How it works: an agent pipeline turns text into an editable simulation on the Genesis physics engine. A Planner coordinates four writer agents (scene, body, action, render) and uses retrieved "Debug Cards".
  - Results on 42 held-out prompts, physical-quality score: 95.3, against 88.6 for Claude-Opus-5, 86.6 for GPT-5.6-Sol and 67.9 for Code2Worlds.
  - User study: 60 blinded participants preferred Text2Sim.
  - GPT-5.6-Sol failed to finish a simulation in one example case.
- **Augmented Physics (CU Boulder, Nov 2024)**: turns textbook diagrams into simulations using Segment Anything. It worked on about 60% of new diagrams. (Search snippet only: https://www.colorado.edu/today/2024/11/01/textbooks-come-alive-new-interactive-ai-tool)

**Startups and smaller tools**

- **Text-to-Manim math animation videos**: Mathify, Manim AI, Animix, Madio and the academic project Manimator. The pattern is an LLM that plans the explanation, writes Manim Python code and renders a video. Mathify launched a Claude connector on 14 Mar 2026. I found no funding for any of them. (Search snippets only, e.g. https://arxiv.org/html/2507.14306v1)
- **Flint (AI platform for K-12)**: raised a $15M Series A in Nov 2025 and has a YC directory page (ycombinator.com/companies/flint-2, not opened). It offers interactive AI activities. In a Sep 2025 webinar, Flint said full lab simulations were not yet supported. (Search snippets only.)
- **Labster (virtual science labs)**: earlier VR and simulation funding included $10M and a $21M Series B (TechCrunch, dates not verified). Labster acquired UbiSim, which does VR nursing training, in Jan 2026. Its simulations are hand-authored, and I found no sign of user-prompted generation. (Search snippets only.)
- **Tripo**: a commercial text-to-3D asset tool that markets itself to physics teachers. These are vendor claims. (Search snippet only: https://www.tripo3d.ai/education/ai-models-physics-simulations-interactive-logic)

### Inferences
- The "describe it, get a simulation" feature is already free in Gemini, and partly free in ChatGPT and Claude. A product that only offers "AI makes a simulation" competes against free tools from the big platforms. The gaps they leave open are:
  - AR anchored in a real room, with real objects and camera.
  - Measured physics checking.
  - Factory and engineering metrics.
  - Classroom-safe sandboxed sharing.
- The CU Boulder / Ben-Zion group's July 2026 prompt-to-AR paper is the closest prior art. They are possible collaborators, or a reference for any novelty claim.

### Gaps
- I did not confirm whether ChatGPT's modules are generated or pre-built.
- **GeoGebra**: I found no confirmed AI simulation generator. It has a Math Solver and teacher-made AI resource pages (search only).
- **Desmos / Amplify**: I found no AI simulation feature. The classroom platform was renamed Amplify Classroom for 2025-26 (search only).
- **PhET**: I found no generative AI product announcement. Its 2025 Impact Report mentions 2026 staffing but nothing on AI (search only).
- **Wolfram**: I found no evidence that Notebook Assistant or the Demonstrations Project generate simulations from prompts.
  - Notebook Assistant + LLM Kit cost $240/year (launched Dec 2024).
  - Around June 2026 it was apparently replaced in Wolfram's store by "AI Access" plans, per third-party price trackers. Tier prices were not found (search only).
- **NotebookLM**: I found no official interactive simulation feature. Reports of a NotebookLM "Canvas" are unconfirmed.

## How do they ensure correctness and safety?

### Takeaway
Only Google Research and the academic Text2Sim describe automated correctness checking:
- **Google Research** uses an agent that operates the simulation in Chrome, including at extreme values, plus self-correction loops and teacher review.
- **Text2Sim** uses a separate Critic that inspects the code, the numbers it produces and the rendered video.

The consumer products (ChatGPT, Gemini, Khanmigo) publish no accuracy checks for their visuals. Their safety work is about data privacy and admin controls, not about whether the physics is right.

### Cited findings
- **Google Research learning interactives** [opened] — [Google Research](https://research.google/blog/the-future-of-practice-enabling-teachers-to-create-learning-interactives-with-generative-ui/)
  - Teachers approve the learning objectives.
  - Self-correction loops check teaching quality, mechanics and visuals.
  - An agent drives a Chrome browser to check each level can be solved, including at extreme values.
  - Teachers check items by hand before they enter the public library.
- **Text2Sim** [opened] — [Text2Sim](https://simulation-intelligence.github.io/Text2Sim/)
  - A separate Critic inspects the code, numerical records and rendered video, then directs targeted repairs.
  - Retrieved "Debug Cards" give each agent compact expert guidance.
- **Gemini simulations** [opened] — [Workspace Updates](https://workspaceupdates.googleblog.com/2026/08/generate-interactive-simulations-and-models-in-the-Gemini-app.html)
  - No accuracy statement.
  - Controls are admin-level Generative AI settings, on by default.
  - Minimum age requirements and usage limits apply.
- **ChatGPT visuals**: the page describes no accuracy or safety measures. It only mentions early testing with students, parents and educators. [opened] — [OpenAI](https://openai.com/index/new-ways-to-learn-math-and-science-in-chatgpt)
- **Khanmigo diagrams**: no accuracy checks described. Teachers can review and edit generated practice questions. [opened] — [Khan Academy](https://blog.khanacademy.org/?p=22106)
- **Claude for Teachers**: accounts are adults only, with training off. Student data is covered by a FERPA-aligned data agreement, and identifiable records need district approval. The post covers no checks on simulation correctness. [opened] — [Anthropic](https://anthropic.com/news/claude-for-teachers)
- **Academic consensus (search snippet only)**: LLM-written HTML simulations usually still need human correction (Physics Teacher 2024, arXiv 2412.07482). The PRPER 2026 study builds student validation into the classroom activity.

### Inferences
- A clear point of difference is "verified physics": automated checks such as conservation laws, comparing against analytic solutions, and browser tests at extreme values, plus sandboxed code (for example iframe or CSP isolation) and moderation for content made for children. No consumer competitor says publicly that it does this.
- Google Research's checking agent shows the big platforms are moving toward this, so it may not stay a difference for long.

### Gaps
- I found no public detail on how Gemini, ChatGPT or Claude sandbox generated simulation code, beyond the general fact that artifacts and canvas run in the browser.

## Funding, pricing and traction

### Takeaway
The big platforms give these features away free, or bundle them with existing plans. For example:
- ChatGPT's visuals are on all plans, including free.
- Gemini's simulations are on all Workspace editions and for eligible consumers.
- Claude for Teachers is free until 2028.
- Khanmigo for Teachers is free in the US.

The startups that exist are small, or in nearby areas such as AI tutoring, animation or virtual labs.

### Cited findings
- **ChatGPT**: on all plans, including free [opened] — [OpenAI](https://openai.com/index/new-ways-to-learn-math-and-science-in-chatgpt)
- **Gemini simulations**: all Workspace customers, Workspace Individual, and eligible consumers [opened] — [Workspace Updates](https://workspaceupdates.googleblog.com/2026/08/generate-interactive-simulations-and-models-in-the-Gemini-app.html)
- **Claude for Teachers**: free for verified US K-12 teachers until 30 Jul 2028 [opened] — [Anthropic](https://anthropic.com/news/claude-for-teachers)
- **Learn Your Way**: +11 percentage points on long-term recall [opened] — [Google](https://blog.google/products-and-platforms/products/education/learn-your-way/)
- **Google Research interactives**: rated 8/10 by 12 US teachers; a 30+ item public library [opened] — [Google Research](https://research.google/blog/the-future-of-practice-enabling-teachers-to-create-learning-interactives-with-generative-ui/)
- **Search snippets only, not opened**:
  - Khanmigo for Teachers is free in the US with Microsoft support; consumer plans are $4/month or $44/year.
  - Brilliant has 10M+ learners; its funding totals conflict.
  - Flint raised a $15M Series A (Nov 2025).
  - MagicSchool raised about $63M (does not make simulations).
  - Wolfram Notebook Assistant cost $240/year.

### Inferences
- Charging schools for "AI makes a simulation" will be hard. The paid value is more likely in:
  - AR and room-scale experiments.
  - Verified, curriculum-aligned experiment libraries.
  - Engineering and factory metrics.
  - A safe place for teachers and students to make and share experiments.

### Gaps
- I found no usage figures specifically for Gemini or ChatGPT science simulations.
- I found no funding for the Manim-style animation startups.

## Any YC-backed companies in AR/VR or simulation-based science education, and what happened to them?

### Takeaway
I found no YC company that clearly does AR/VR or AI-made simulations for science education. Nearby YC companies:
- Kids' science content: Tappity (S2020), Mystery Science (2017), Kalam Labs (2021).
- AI lessons: Wondering (S2026).
- Industrial or molecular simulation, not education: Dualizer (F2026), Ångström AI (S2024).

### Cited findings
- **YC "AI-Enhanced Learning" directory page** [opened] — [YC](https://www.ycombinator.com/companies/industry/ai-enhanced-learning)
  - It lists Wondering (S2026), Chiron (P2025), Excellence Learning (W2025) and several roleplay or training simulators: Hyperbound (S2023, sales), SimCare (S2024, clinical) and Quippy (F2026, social).
  - None of the listed companies does virtual labs, AR/VR or 3D science.
  - Wondering (S2026): turns any topic into 3-minute lessons with visuals, podcasts and interactive exercises.
  - Chiron (P2025): an iPad app that checks handwritten algebra as you write.
  - Excellence Learning (W2025): an after-school maths and science program.
- **Search snippets only, not opened**:
  - Tappity (S2020): interactive science lessons for kids.
  - Mystery Science (YC 2017): science lesson videos for teachers. It was later acquired by Discovery Education; this is from my own knowledge and was not verified in this session.
  - Kalam Labs (2021): live science game streaming for kids.
  - Hellosaurus: interactive kids' video, listed as acquired.
  - Ångström AI (S2024): generative AI molecular simulations for pharma.
  - Dualizer (F2026): an agent-driven physics simulation for manufacturing.
  - Flint has a YC directory page (flint-2).
  - Sources: https://www.ycombinator.com/companies/industry/education, https://www.ycombinator.com/companies/industry/Kids, https://www.ycombinator.com/launches/LGp-ngstr-m-ai-gen-ai-molecular-simulations

### Inferences
- YC has backed science content for kids and AI tutors, not AR or physics-sim platforms. That suggests the space is open, but also that it has not been proven at venture scale.
- Dualizer (F2026), an agent-driven physics simulation for manufacturing, may overlap with the factory audience.

### Gaps
- I could not search the YC directory for "augmented reality" or "virtual lab"; the pages are rendered with JavaScript.
- What happened to YC AR/VR education companies (pivots, shutdowns) is not established.
- I did not verify Flint's YC batch.
- Non-YC AR/VR science companies were not researched here: Merge EDU, zSpace, Prisms of Reality and Labster's VR. Their outcomes are another researcher's scope, or remain a gap.
