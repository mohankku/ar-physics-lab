# Engineering simulation tools and AR/VR industrial training platforms (competitors to the engineering workbenches)

Scope: tools an engineer, engineering student or industrial trainer might use instead of a phone-based AR workbench (crane load sway, drop and impact) that runs on the user's own measured numbers. Research date: 24 Nov 2026. Each fact below cites a page that was actually opened. Where a fetch failed (403/404), the fact is in Gaps or labelled as a search-result snippet.

### Per-product fact sheets (compact)

| Product | What it does | Devices | Users | Pricing (indicative) | Quick "what if" | AR/VR | User-authored? | Company |
|---|---|---|---|---|---|---|---|---|
| Ansys Discovery | Upfront CAD plus real-time structural, thermal and fluid simulation, parametric studies, topology optimisation | Desktop, GPU solver (platform page not opened) | Design engineers | No public price; 30-day trial; sales quote | Strong: real-time GPU "live" solver, near-instant results | None stated | Yes, own CAD models | Ansys, now "part of Synopsys" (site moved to ansys.synopsys.com) |
| Ansys Student | Free bundle: Mechanical, CFD, Discovery, Rocky, optiSLang, Speos, Zemax; also LS-DYNA Student, Electronics Desktop Student | 64-bit Windows only | Students and educators (verified) | Free | Fair (desktop install) | None | Yes | Same |
| SimScale | Cloud CFD, FEA and thermal | Cloud, "multiple devices" | Engineers, hobbyists | Community free (2,000 core hours, 16 cores, 10 sims); Mechanical, Professional and Enterprise on request | Good: no install; you still need CAD, meshing and boundary conditions | None | Yes | Mid-size SaaS |
| Onshape Simulation | Linear static FEA and modal analysis inside browser CAD | Browser, iOS and Android apps | Engineers | Free (non-commercial, public); Standard $1,500/user/yr; Professional $2,500/user/yr (includes Simulation); Enterprise custom; Education free (Simulation not listed for it) | Good if the CAD is already in Onshape | "AR View" of CAD in the mobile app (no physics) | Yes | PTC |
| Autodesk Fusion simulation | Cloud linear static is included; other studies cost tokens or need the Simulation Extension | Desktop plus cloud | Engineers, makers | Linear static covered by subscription; Modal, Thermal and Shape Opt = 3 tokens; Nonlinear, Event Sim, Buckling and similar = 6 tokens | Medium | None stated | Yes | Autodesk |
| COMSOL apps | Application Builder turns models into custom apps; Compiler makes standalone exe files (Windows, Linux, macOS) that run with no licence; COMSOL Server deploys them | Desktop exe; Server needs a network connection (browser row unclear) | Simulation experts sharing apps with non-experts | No public price; licence add-ons | Good for the end user once an expert builds the app | None | Experts author apps | COMSOL |
| MATLAB/Simulink | General numeric work plus system dynamics; crane-sway or drop models are possible but must be coded or modelled by hand | Desktop, online | Engineers, students | Individual licence USD 940/yr (includes MATLAB, Simulink and add-ons, per the pricing page); Home and Student prices not shown | Slow: you build the model yourself | None | Yes, fully | MathWorks |
| Algodoo | 2D drawing physics sandbox | Windows, Mac (Apple Silicon), iPad | Schools, teaching | Free (donations) | Very fast but qualitative, 2D | None | Yes (scenes; Algobox sharing) | Algoryx (also sells Algoryx Momentum) |
| PTC Vuforia (Studio, Chalk, Expert Capture, Engine) | AR work instructions (Studio), AR remote assist (Chalk), capture of expert procedures (Expert Capture) | Expert Capture: eyewear, smartphones, tablets, PCs; Vision Pro "planned", date unknown | Industrial trainers and technicians | Not public | Not a physics tool | Yes, phone, tablet and headset | Yes, trainers author procedures | PTC; Schneider Electric agreed to buy PTC on 4 Oct 2026 (pending) |
| Microsoft Dynamics 365 Guides / Remote Assist | HoloLens step-by-step guides and remote assist | HoloLens 2 (Remote Assist mobile deprecated 25 Mar 2025) | Industrial trainers | No sales or renewals after 1 Nov 2025; end of support 31 Dec 2026 | n/a | HoloLens | Yes (Guides PC authoring) | Microsoft, being retired |
| TeamViewer Frontline | AR workflows: vision picking, assembly, inspection, remote help, training (Frontline Upskill with animated 3D) | Smart glasses and mobile devices from most leading makers | Frontline workers and trainers | Not public (consultation) | n/a | Yes | Yes, drag-and-drop with no coding | TeamViewer (DHL: 1,500 staff at 25 US sites) |
| Unity Industry | Engine bundle (Unity 6, web-based Unity Studio with no C#, Asset Transformer) to turn 3D data into apps | AR, VR, web, mobile, desktop ("20+/25+ platforms") | Developers; Studio for designers, engineers and trainers | $4,950 per seat per year (annual prepaid); 30-day trial | Slow: you build an app | Yes, as a deploy target | Yes, but it is a build tool | Unity |
| Siemens XR | Designcenter Immersive Designer (with the Sony XR HMD), Immersive Explorer (desktop or "most major HMD"), Process Simulate VR (factory study in VR, move robots, measure) | Sony XR HMD and VR headsets | Design and manufacturing engineers | Token Value Based Licensing; Process Simulate VR is included in the X Human Advanced licence | Not quick | VR headsets | Yes, engineering studies | Siemens |
| Labster | 300+ virtual lab sims, including physics (energy, collisions, Coulomb, resistance); thin engineering content (Concrete Materials Testing) | Not stated on the page | Universities | From $5,000/yr per institution | n/a | VR only for UbiSim (nursing) | Not mentioned | Labster ApS |
| CM Labs Vortex Studio | Real-time mechanical, cable and earthmoving simulation; Vortex Create (no-code scenario building plus Python 3), Vortex Activate (deploy to multi-screen simulators); Intellia curriculum; crane simulators | Desktop and multi-screen sims; exports to Unity and Unreal | Construction, ports, utilities trainers; technical schools | Not public | Not quick | VR not stated | Yes | CM Labs |
| Simlog | PC "Personal Simulators": forklift, excavator, dozer, loaders (no cranes on its homepage) | PC with multiple displays; publishes "multiple displays better than VR headsets" | Industry trainers, CTE schools, colleges, corrections education | Not public (phone or contact) | n/a | Deliberately not VR | Not stated | Small specialist |

## What does a quick engineering check cost and how long does it take to set up?

### Takeaway
Free entry points exist: Ansys Student, the SimScale Community plan, Onshape Free and Education, and Algodoo. But every "real" engineering tool assumes you start from a CAD model plus mesh and boundary-condition setup, on a desktop or in a browser. Paid seats run from about $940/yr (MATLAB) and $2,500/yr (Onshape Professional with Simulation) up to custom enterprise quotes (Ansys, SimScale paid tiers, COMSOL, PTC, TeamViewer, CM Labs, Simlog). None offers a "type your measured rope length, mass and swing, then see it" check in minutes.

### Cited Findings
- Ansys Discovery: real-time multiphysics (structural, thermal, fluid), parametric what-if studies with "near-instant" results from a GPU live solver; works on imperfect CAD; no public price, 30-day trial, contact sales; the page says Ansys is part of Synopsys — [Ansys Discovery](https://ansys.synopsys.com/products/3d-design/ansys-discovery)
- Ansys Student is free worldwide to verified students and educators and bundles Mechanical, CFD, Discovery, Rocky, optiSLang, Speos and Zemax. LS-DYNA Student and Electronics Desktop Student are separate free downloads. 64-bit Windows only. The page states no node or cell limits — [Ansys Students](https://ansys.synopsys.com/academic/students)
- SimScale Community is free with 2,000 core hours, 16-core maximum and 10 simulations, after which output is "qualitative" only. Mechanical (3,000 core hours), Professional (10,000) and Enterprise are custom-priced. Viewers are free. No student tier is listed — [SimScale pricing](https://www.simscale.com/pricing/)
- Onshape: Free $0 (non-commercial, public docs); Standard $1,500/user/yr; Professional $2,500/user/yr includes Simulation "at no additional cost"; Enterprise custom; Education free. Runs in the browser plus iOS and Android apps — [Onshape pricing](https://www.onshape.com/en/pricing)
- Fusion: the subscription covers cloud Linear Static Stress. Modal, Thermal, Thermal Stress and Shape Optimization cost 3 tokens each; Nonlinear, Event Simulation, Injection Molding, Buckling and Electronics Cooling cost 6. Unlimited solving needs the Simulation Extension — [Autodesk token help](https://help.autodesk.com/cloudhelp/ENU/Fusion-CloudCredits/files/GUID-97268379-A0C4-4426-8929-2FB3F3FB439C.htm)
- MATLAB individual licence USD 940/yr including Simulink and add-ons (as the page shows it); no Home or Student price is shown there — [MathWorks pricing](https://www.mathworks.com/pricing-licensing.html)
- COMSOL Compiler turns Application Builder apps into standalone Windows, Linux and macOS executables that run without a paid licence. You need COMSOL Multiphysics (Windows) to build them. Prices only from sales — [COMSOL Compiler](https://www.comsol.com/comsol-compiler)
- Algodoo is free (Windows, Mac, iPad); 2D drawing physics with teaching webinars and the Algobox scene sharing site — [Algodoo](https://www.algodoo.com/)
- Unity Industry $4,950 per seat per year (annual prepaid), 30-day trial — [Unity Industry](https://unity.com/products/unity-industry)

### Inferences
- A quick check takes minutes in Discovery, but only after a licence, a Windows GPU machine and a CAD model. In SimScale or Onshape it takes tens of minutes to hours of setup. In MATLAB or Simulink you write the model yourself. The cheapest fast path today is a hand-calculation or spreadsheet, which is the space a "type your numbers, see it in AR" workbench sits in.
- The COMSOL app model (an expert builds a simple app, non-experts change inputs) is the closest idea to parameterised workbenches, but it runs on a desktop and needs a COMSOL licence to author.

### Gaps
- Fusion base price and Simulation Extension price: the Autodesk FAQ and pricing pages returned 403. A search snippet quoted $680/yr or $85/mo and extensions "from $495/user/yr", but this is not verified from an opened page.
- No public prices for Ansys Discovery, paid SimScale tiers, COMSOL, MATLAB Student or Home, PTC Vuforia, TeamViewer Frontline, CM Labs or Simlog.
- Browser-only teaching sims (e.g. PhET, oPhysics, Falstad) were not opened in this pass.

## Which offer AR on phones/tablets vs headsets?

### Takeaway
Phone and tablet AR in this field is almost entirely work instructions and remote assist (Vuforia, TeamViewer Frontline), plus CAD viewing (Onshape AR View). None of these run physics. Headset offerings are moving away from HoloLens: Microsoft is retiring Guides and Remote Assist on 31 Dec 2026. Siemens is backing the Sony XR HMD, and simulation engines (Unity, Vortex) target VR or multi-screen setups. Heavy-equipment simulator vendors such as Simlog openly favour multiple monitors over VR.

### Cited Findings
- Dynamics 365 Guides and Remote Assist reach end of support on 31 Dec 2026. Subscriptions could be bought or renewed only until 1 Nov 2025. After that date the apps "will no longer be functional" (data stays in Dataverse). Microsoft points customers to Marketplace alternatives and Teams Mobile spatial annotation — [Microsoft lifecycle announcement](https://learn.microsoft.com/en-us/lifecycle/announcements/dynamics-365-guides-remote-assist-end-of-support)
- Remote Assist mobile was deprecated on 25 Mar 2025. Remote Assist is centred on HoloLens 2 — [Remote Assist overview](https://learn.microsoft.com/en-us/dynamics365/mixed-reality/remote-assist/ra-overview)
- Vuforia Expert Capture runs on eyewear, smartphones, tablets and computers (from search results on PTC's Expert Capture planning pages; the vuforia product pages returned 403). In a PTC community thread, a PTC representative said Vision Pro support is planned with no date (thread undated) — [PTC community thread](https://community.ptc.com/t5/Vuforia-Studio/Apple-vision-pro-will-be-supported-to-vuforia/m-p/947139) (seen only as a search snippet)
- TeamViewer Frontline works with "smart glasses and mobile devices" from most leading makers; it names no specific headsets — [TeamViewer Frontline](https://www.teamviewer.com/en/frontline/)
- Onshape's mobile app has "AR View" to place CAD in the real world — [Onshape pricing](https://www.onshape.com/en/pricing)
- Siemens: Designcenter Immersive Designer is built with Sony's XR HMD (4K OLED per eye, flip-up visor). Immersive Explorer runs on desktop or "most major HMD". Licensing is token-based (Value Based Licensing) — [Siemens immersive engineering](https://www.siemens.com/en-us/products/designcenter/cad-software/immersive-engineering-technologies/)
- Unity Industry deploys to "AR, VR, web, mobile, and desktop" — [Unity Industry](https://unity.com/products/unity-industry)
- CM Labs Vortex deploys to desktop and multi-screen simulators and exports to Unity and Unreal; the page does not mention VR — [Vortex Studio](https://www.cm-labs.com/en/vortex-studio/)
- Simlog headlines "Why multiple displays are better than VR headsets" — [Simlog](https://www.simlog.com/)

### Inferences
- The HoloLens and Guides shutdown leaves a gap in headset training software during 2026–27. Vendors such as ArborXR, Frontline.io and VSight are marketing themselves as replacements (seen in search results only, not opened).
- Phone AR with real physics from your own inputs is not offered by any of the main simulation vendors.

### Gaps
- Exact current Vuforia device list and Vision Pro or Quest status: PTC product pages returned 403.
- HoloLens 2 hardware end-of-support dates were seen only in third-party search snippets (production ended; security updates said to run to end of 2027). Not verified from an opened Microsoft page.
- Unity Reflect status: the Unity Industry page does not mention it. Discontinuation was not verified in this pass.

## Which let trainers author their own scenarios?

### Takeaway
Authoring is common in the training platforms (Vuforia, Frontline drag-and-drop, Guides until it is retired, Vortex Create no-code scenarios, Unity Studio) and in the simulators (everything is your own model). But training authoring means procedural steps, not physics driven by measured parameters. Physics authoring means a full CAE or engine workflow.

### Cited Findings
- TeamViewer Frontline: self-service drag-and-drop workflow tools for non-programmers; Frontline Upskill designs training with animated 3D models; DHL Supply Chain uses it with 1,500 staff at 25 US sites; Coca-Cola HBC in 35 warehouses in 17 countries — [TeamViewer Frontline](https://www.teamviewer.com/en/frontline/)
- CM Labs Vortex Create lets users build mechanical systems and scenarios visually with no coding, plus Python 3. The Intellia curriculum covers construction, utilities and ports. Earthmoving and cable modules exist; crane simulators are offered. Customers include Baker Technical Institute and the Port of Tilbury — [Vortex Studio](https://www.cm-labs.com/en/vortex-studio/)
- Unity Studio is a web editor for "designers, engineers, and trainers" with no C#; one Studio seat comes with each Unity Industry subscription; there is an AI assistant (beta) — [Unity Industry](https://unity.com/products/unity-industry)
- Siemens Process Simulate VR: users move through a factory study, pause or reset, manipulate robots and measure; included in the Process Simulate X Human Advanced licence (from a search result on the Siemens Process Simulate VR page, which was not opened)
- Labster: 300+ prebuilt sims, from $5,000/yr per institution; the page does not mention authoring — [Labster](https://www.labster.com/simulations)
- Simlog: prebuilt machine simulators for industry and CTE, college and corrections programmes; no prices — [Simlog](https://www.simlog.com/)
- PTC corporate change: Schneider Electric agreed on 4 Oct 2026 to buy PTC for $205/share (about $22.6B equity), expected to close by Q3 2027. PTC sold ThingWorx and Kepware to TPG in March 2026 (the article gives $530.8M total consideration; other sources cite a $600M cash figure). Vuforia is not named in the filings and is not marked as discontinued. This comes from a secondary source, so verify it — [vr.org](https://vr.org/articles/schneider-electric-ptc-22-6-billion-vuforia-not-named-filings-2026)

### Inferences
- Trainers can author steps and 3D animations, but not "this crane, this load, this measured rope length, now watch the sway." The workbench angle (scientist-grade physics, parameters entered by the engineer, no CAD) is distinct.
- The pending Schneider–PTC deal, the ThingWorx sale and the Microsoft retirement all add uncertainty for buyers of enterprise AR training in 2026–27.

### Gaps
- Labster device support (browser or VR) for physics titles was not stated on the opened page.
- Whether Vortex supports VR headsets, and its academic or free access: the academic page returned 404.

## Gaps: who serves quick, phone-based, AR physics checks with your own numbers?

### Takeaway
None of the products reviewed combine (a) phone AR, (b) real physics such as pendulum sway or impact, (c) inputs from the user's own measurements, and (d) minutes-to-answer with no CAD or licence. Desktop and cloud CAE gives accuracy but needs heavy setup. AR training platforms give phone and headset AR but no physics. Crane and equipment simulators give physics but run on desktop or multi-screen rigs and are built for operator training, not for checking a design.

### Cited Findings
- Physics tools need CAD and desktop or cloud setup: Discovery (desktop GPU) — [Ansys](https://ansys.synopsys.com/products/3d-design/ansys-discovery); SimScale (cloud CAE, core hours) — [SimScale](https://www.simscale.com/pricing/); Onshape Simulation (linear static and modal only, $2,500/yr tier) — [Onshape](https://www.onshape.com/en/pricing)
- The only phone AR among CAD vendors is visual: Onshape AR View — [Onshape](https://www.onshape.com/en/pricing)
- AR training is procedural: Frontline — [TeamViewer](https://www.teamviewer.com/en/frontline/); Guides is being shut down — [Microsoft](https://learn.microsoft.com/en-us/lifecycle/announcements/dynamics-365-guides-remote-assist-end-of-support)
- Crane and cable physics exists in Vortex, but for desktop or multi-screen training — [CM Labs](https://www.cm-labs.com/en/vortex-studio/)
- The free sandbox (Algodoo) is 2D, with no AR and no measured-parameter workflow — [Algodoo](https://www.algodoo.com/)

### Inferences
- Openings: (1) phone-first AR "pocket workbenches" for engineers (crane sway, drop impact) with typed measured inputs; (2) a bridge for schools and colleges between Algodoo-style play and Ansys Student; (3) a phone and headset option for trainers left by the HoloLens and Guides shutdown, adding physics-true demos rather than steps only. Risk: Unity, Vortex or COMSOL apps could replicate single scenarios, but each needs a developer or an expert to author.
- Positioning versus CAE: a sanity check before full FEA, not a replacement for it. Results need clear validity limits.

### Gaps
- Small or new startups offering phone AR physics for engineers were not found in this pass (limited search budget). A targeted search is recommended (e.g. "AR FEA results viewer phone", "AR crane lift planning app").
- Crane lift-planning apps (3D Lift Plan and similar) were not reviewed and could be adjacent competitors.
