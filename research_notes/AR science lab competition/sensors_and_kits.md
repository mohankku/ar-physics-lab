# Real-world measurement tools and hands-on science kits (competitors to an AR/camera science lab)

Research date: 24 Nov 2026. Some fetches were rate-limited (Arduino store returned HTTP 429). **Citation key:** "[opened]" means I fetched the page and read it. "[search snippet]" means the fact came from a search engine's summary of that URL and I did not open the page, so the report writer should treat it as weaker.

---

## Q0. Product fact sheets

### Takeaway
There are four kinds of competitor. (1) Dedicated sensor hardware with paid or free analysis software (Vernier, PASCO, Arduino Science Kit) costs about $140–$250 per sensor or kit. (2) Free phone-sensor apps (phyphox, Physics Toolbox, Arduino Science Journal) cost $0 but use only the phone's built-in sensors. (3) Video-analysis tools (Tracker free; Vernier Video Analysis; Pivot Interactives' video labs, about $6–$11 per student) measure motion from video. (4) Consumer subscription kits (MEL Science, KiwiCo, about $18–$30 per month) teach hands-on but measure almost nothing.

### Cited Findings

**phyphox (RWTH Aachen)**
- "Physical Phone Experiments": the phone becomes a mobile lab using its own sensors. Examples are pendulum frequency from the accelerometer and the Doppler effect from the microphone. It was made at the 2nd Institute of Physics, RWTH Aachen (Staacks, Stampfer, Heinke, Dorsel and others), and RWTH holds the trademark — [phyphox.org [opened]](https://phyphox.org/)
- Free on Android and iOS. "Remote Control" lets a browser on a laptop run the experiment and download the data. Users can build their own experiments in a web-based editor (documented in the wiki). Data exports to common formats. A Bluetooth interface was funded in 2017/18 for external sensors. The homepage mentions no camera or video features and gives no download count — [phyphox.org [opened]](https://phyphox.org/)

**Vernier (Go Direct sensors, Graphical Analysis, Vernier Video Analysis)**
- Go Direct Motion Detector (GDX-MD): **$139** list price (US educators). Ultrasound, range 15 cm–3.5 m, 1 mm resolution, up to 30 samples/s. Connects by USB or Bluetooth to Graphical Analysis on computers, Chromebook (web app), iOS and Android, and to LabQuest 2/3. Also works with Python, JavaScript WebBluetooth, the Arduino UNO R4 WiFi, LabVIEW and the TI-84 Evo — [vernier.com/gdx-md [opened]](https://www.vernier.com/gdx-md/)
- Retail prices for the same sensor: Flinn $130, Ward's $144.59 — [search snippet: Flinn](https://www.flinnsci.com/go-direct-motion-detector/tc1612), [Ward's](https://www.wardsci.com/us/en/product/21456016/vernier-go-direct-motion-detector)
- Graphical Analysis Pro exists as a paid tier with a free trial. The product page does not state the price of the base app — [vernier.com/gdx-md [opened]](https://www.vernier.com/gdx-md/)
- **Vernier Video Analysis** measures motion from video that students import or record on a phone. It handles 2D motion, circular motion and several objects moving in 2D. Students mark points, measure distances and graph the motion (momentum, kinetic and potential energy). It works on many devices, including Chromebooks. There is a 30-day free trial. Two e-books (*Motion and Sports*, *Conservation Laws and Forces*) hold 12 investigations each. The page shows no price; the "Buy Now" prices apply to US educators only — [vernier.com Video Analysis [opened]](https://www.vernier.com/product/vernier-video-analysis/)
- Company: headquarters in Beaverton, Oregon. Co-founded by a former high-school science teacher. Operating for "more than 45 years." Became a "Perpetual Purpose Trust" in 2023 — [vernier.com/about-us [opened]](https://www.vernier.com/about-us/). The About page reportedly says "over 100 employees," and a 2019 wiki infobox says 115 — [search snippet](https://vernier.com/about)
- Vernier lists Google Science Journal as a discontinued product — [search snippet](https://vernier.com/product/google-science-journal)

**PASCO (wireless sensors, SPARKvue, Capstone)**
- Wireless Smart Cart ME-1241 (blue): **$199**. Built in: a ±100 N force sensor, a 3-axis accelerometer, a 3-axis gyro and a wheel encoder for position and velocity. Works with SPARKvue, PASCO Capstone and MatchGraph! The page gives no software prices — [pasco.com ME-1241 [opened]](https://www.pasco.com/products/sensors/wireless/ME-1241)
- Retail: Flinn lists the red Smart Cart at $240.45 and the Basic Smart Cart PAStrack bundle at $645.75. A 2019 NSTA review gave $169 per cart (dated) — [search snippets: Flinn](https://www.flinnsci.com/pasco-smart-cart-red/tc1673), [Flinn bundle](https://www.flinnsci.com/pasco-basic-smart-cart-pastrack-system/tc1686), [NSTA 2019](https://www.nsta.org/blog/pasco-wireless-smart-car)
- SPARKvue is free on Chromebooks, phones and tablets, but the computer version is paid. A one-time site license is offered. Capstone (desktop, aimed at colleges) is paid and has a free trial — [search snippet: PASCO wireless guide](https://pasco.com/products/guides/wireless-sensors)
- Scale: PASCO says its solutions are used in 100+ countries. I found no employee count — [search snippet](https://pasco.com/training-and-events/who-we-are)

**Arduino Science Kit R3 + Arduino Science Journal**
- The kit (AKX00045) contains an Arduino Nano RP2040 Connect, the Science Carrier R3 with built-in sensors, and parts for the experiments. It is designed around the free Science Journal app on Android and iOS. Lessons are at course.arduino.cc/explore-physics. One reseller lists 10 experiments of 90 minutes each, grades 7–12 — [search snippets: Arduino store](https://store.arduino.cc/en-dk/collections/edu-solutions/products/science-kit-r3), [STEMfinity](https://stemfinity.com/products/arduino-science-kit-r3)
- Price: about €243–€249 incl. VAT (Arduino EU store), $219 (STEMfinity, marked **closeout**), £165 ex VAT (RS UK). A separate "Science Kit Physics Lab" product exists — [search snippets: Arduino store](https://store.arduino.cc/en-dk/collections/edu-solutions/products/science-kit-r3), [STEMfinity](https://stemfinity.com/products/arduino-science-kit-r3), [RS](https://uk.rs-online.com/web/p/arduino-compatible-boards-kits/2686966), [Physics Lab](https://store.arduino.cc/en-lv/products/arduino-science-kit-physics-lab). I could not confirm the official price because the Arduino store returned HTTP 429.

**Google Science Journal (status)**
- Google "graduated" Science Journal to Arduino. Google's versions lost support on **11 Dec 2020**, and Arduino now maintains the app (Arduino Science Journal, in the main app stores) — [search snippets: Google Open Source Blog, Sept 2020](https://opensource.googleblog.com/2020/09/science-journal-graduates-from-google.html), [Arduino blog Dec 2020](https://blog.arduino.cc/2020/12/02/a-very-short-guide-to-help-you-transition-to-the-arduino-science-journal/). Science Buddies rewrote its lessons to use other sensor apps — [search snippet](https://www.sciencebuddies.org/science-journal-app)

**Tracker (Open Source Physics)**
- A free, open-source (GPL v3) video analysis and modelling tool built on the Open Source Physics Java framework. It tracks objects manually or automatically (autotracker) and overlays position, velocity and acceleration. Its Model Builder overlays kinematic and dynamic point-mass and two-body models on the video, and external models (spreadsheets, EJS) can be added too. Desktop installers for Windows, macOS and Linux, plus "Tracker Online." The latest installer listed is 6.3.5 (no date). Authors: Douglas Brown, Wolfgang Christian, Robert M. Hanson. Hosted by ComPADRE, with support from Davidson, Cabrillo and St. Olaf — [Tracker home [opened]](https://opensourcephysics.github.io/tracker-website/)

**Pivot Interactives (video-based labs)**
- Phenomena-based interactive science activities for grades 6–12 and higher ed, with 500+ activities. Students "manipulate variable physical parameters of events through experimental design." Teachers assign and grade. Offers sensor integration. Its careers, contact, privacy and demo links point to **Discovery Education** (suggesting Discovery Education owns it; the page does not say so outright) — [pivotinteractives.com [opened]](https://pivotinteractives.com/)
- Pricing page (current): **Classroom $6.10/seat/year** (US) with 500+ activities, customization, Co-Lab, basic LMS and AP-aligned content. District: custom price (dashboard, SSO, professional development, standards alignment). Institutional license, Student Pay and Course Codes: **$11.10/seat/semester** — [pivotinteractives.com/pricing [opened]](https://pivotinteractives.com/pricing). The homepage still shows **$10/seat/semester**, so the two pages conflict — [pivotinteractives.com [opened]](https://pivotinteractives.com/)

**Physics Toolbox Sensor Suite (Vieyra Software)**
- Free on Android and iOS. Live graphs and readouts for the accelerometer (g-force), gyroscope, magnetometer, barometer, light meter, sound meter (spectrum analyzer), GPS, inclinometer, ruler and protractor. Also has tone, color and stroboscope generators. CSV export. Pro adds calibration and moving-average filters. **3.5M+ downloads**. Classroom lessons offered. The page mentions no camera features — [vieyrasoftware.net [opened]](https://www.vieyrasoftware.net/)

**MEL Science (subscription kits)**
- Subscription lines: STEM 5+, Math 8+, Physics 8+, Chemistry 10+, Medicine 14+. Subscriptions start at **$29.90/month**; a Black Friday annual plan is $24.90 per box. Claims 100+ hands-on kits and 50+ digital experiences. Includes an app with video guides, VR experiences (Physics and Chemistry) and AR lessons. Schools buy through a bulk program (schools@melscience.com) — [melscience.com [opened]](https://www.melscience.com/US-en/)
- Funding: Series B of **$14M** (published 1 Dec 2020) from Mubadala, Channel 4 Ventures and other European and Chinese investors. London-based; started with chemistry in 2015; targets ages 5–14 at home and in schools; won BETT Innovator of the Year 2020 — [tech.eu [opened]](https://tech.eu/brief/mel-science-series-b). Earlier rounds: $2.5M Series A (2016, Sistema VC) and $6M (2019). One database puts the total at about $24.7M over 5 rounds — [search snippets: TechCrunch 2016](https://techcrunch.com/2016/10/12/mel-science-raises-2-5-million-to-put-a-vr-twist-on-chemistry-sets), [EdSurge 2019](https://edsurge.com/news/2019-08-05-mel-science-raises-6-million-to-bring-stem-to-life-with-kits-and-vr), [CB Insights](https://www.cbinsights.com/company/mel-science/financials)

**KiwiCo**
- Monthly project crates by age line. KiwiCo support says plans start at **$24/month** for most lines. Subscribe pages advertise "from $18.50/month" on a 12-month prepay. Panda Crate (baby) is $42 every 2 months — [search snippets: KiwiCo support](https://support.kiwico.com/en_us/how-much-do-subscriptions-cost-SkeKovxfw.md), [KiwiCo subscribe](https://www.kiwico.com/start-a-sub/tinker-choice). KiwiCo has a school and education channel — [search snippet](https://education.kiwico.com/clubs). I found no funding data.

**India-focused**
- **Atal Tinkering Labs (government):** the buyer channel for school STEM kits in India. 10,000 labs as of Oct 2025, reaching 1.1 crore students, with 50,000 more being rolled out (Budget 2025). Each school gets ₹20 lakh over 5 years for setup and running costs — [search snippets: PIB Dec 2025](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/dec/doc2025125718301.pdf), [Inc42](https://inc42.com/buzz/union-budget-2025-atal-tinkering-labs-to-be-set-up-in-50k-government-schools), [Lok Sabha answer](https://eparlib.nic.in/bitstream/123456789/982174/1/AU2423.pdf)
- Indian kit companies: Tinkerly (Jaipur; seed from SucSEED, Gray Matters, Keiretsu and others; sets up school STEM labs and sells science, IoT and AI kits); Jay Robotix (300+ schools, 2 lakh students, $2M revenue, 2019); STEMRobo (1,500 schools, bootstrapped, 2022); Box of Science (Pune, kits ₹50–₹5,500, 2019); STEMpedia (starter kits in 250+ schools under a GoI program) — [search snippets: Inc42 Tinkerly](https://inc42.com/startups/tinkerly-looks-to-infuse-stem-courses-with-practical-ai-iot-robotics-kits/), [YourStory Jay Robotix](https://yourstory.com/2019/08/startup-hyderabad-stem-robotics-jay-robotix), [YourStory STEMRobo](https://yourstory.com/2022/02/bootstrapped-edtech-startup-stemrobotics-coding-programming/amp), [YourStory Box of Science](https://yourstory.com/2019/01/box-science-science-diy-kits). Most of these focus on robotics and coding, not on measuring physics.

### Inferences
- Measures the real world: Vernier, PASCO, Arduino kit, phyphox, Physics Toolbox, Science Journal and Tracker all do. Pivot measures real events, but from pre-recorded video. MEL and KiwiCo are hands-on but have almost no quantitative measurement.
- Users designing their own experiments: phyphox (editor), Tracker (any video plus Model Builder), Vernier, PASCO and the Arduino kit are open toolkits. Pivot lets teachers customize activities within its library of recorded experiments. MEL and KiwiCo are fixed kits.

### Gaps
- Official Arduino Science Kit price (store returned 429). Prices for Vernier Video Analysis, Graphical Analysis Pro, SPARKvue site licenses and Capstone (none listed on the pages I opened).
- PASCO headcount and revenue. KiwiCo funding. Current MEL Science status after 2020 (no newer rounds found).
- phyphox download counts. Whether phyphox has camera features (the homepage does not mention any).
- I found no ExpEYES (IUAC) or Butterfly Edufields data.

---

## Q1. Cost per station / per student for a school lab

### Takeaway
A basic Vernier or PASCO motion station costs about $140–$650 in hardware per group, plus a computer or tablet and sometimes software. Pivot costs about $6–$11 per student. Phone apps and Tracker are free if students have phones or laptops.

### Cited Findings
- Vernier motion detector: $139 per sensor — [vernier.com [opened]](https://www.vernier.com/gdx-md/)
- PASCO Smart Cart: $199. The cart-plus-track bundle is $645.75 at Flinn — [pasco.com [opened]](https://www.pasco.com/products/sensors/wireless/ME-1241); [Flinn search snippet](https://www.flinnsci.com/pasco-basic-smart-cart-pastrack-system/tc1686)
- Arduino Science Kit R3: about $219–€249 per kit — see Q0 snippets
- Pivot: $6.10 per seat per year (classroom) or $11.10 per seat per semester — [pivot pricing [opened]](https://pivotinteractives.com/pricing)
- phyphox, Physics Toolbox, Tracker: $0 — [phyphox [opened]](https://phyphox.org/), [vieyra [opened]](https://www.vieyrasoftware.net/), [Tracker [opened]](https://opensourcephysics.github.io/tracker-website/)
- MEL $24.90–$29.90 per box, KiwiCo about $18.50–$24 per month (consumer) — see Q0
- Indian benchmark: an ATL grant of ₹20 lakh per school over 5 years — see Q0

### Inferences
- A class of 30 working in 10 groups with one motion sensor per group needs about $1,400 in Vernier sensors. With PASCO cart-plus-track bundles it needs about $6,500. Devices and consumables come on top. Rough estimate from the list prices above.
- Indian schools buy through ATL grants. A camera-only AR lab would fit their operating budget, and costs nothing for hardware.

### Gaps
- Official per-station bundle prices (e.g., the Vernier physics packages at Ward's) were not opened.

---

## Q2. Which use camera/video to measure motion?

### Takeaway
Three tools measure motion from video: Tracker (free, desktop, autotracking and models on the video), Vernier Video Analysis (paid, cross-device) and Pivot Interactives (pre-recorded video labs). phyphox, Physics Toolbox, Science Journal, Vernier sensors and PASCO sensors use non-camera sensors. MEL uses AR and VR for visuals only, not for measurement.

### Cited Findings
- Tracker: autotracking, plus Model Builder overlays on the video — [opened](https://opensourcephysics.github.io/tracker-website/)
- Vernier Video Analysis: point tracking on videos you record or import; 2D, circular and multi-object motion — [opened](https://www.vernier.com/product/vernier-video-analysis/)
- Pivot: the page title calls its activities video-based. Students change the physical parameters of recorded events — [opened](https://pivotinteractives.com/)
- MEL: AR lessons and VR experiences go with the kits — [opened](https://www.melscience.com/US-en/)
- Physics Toolbox and phyphox homepages mention no camera features — [vieyra [opened]](https://www.vieyrasoftware.net/), [phyphox [opened]](https://phyphox.org/)

### Inferences
- I found no product that combines live camera tracking of hands or real objects with AR overlays of virtual objects and their physics. Video tools analyze footage after recording, mostly by marking points by hand. That looks like the gap an AR/camera lab can fill.

### Gaps
- Whether Vernier Video Analysis has automatic tracking. Whether phyphox has camera-based experiments not shown on its homepage.

---

## Q3. Guided lessons vs open-ended toolkits

### Takeaway
Guided: Pivot (500+ activities), MEL and KiwiCo (fixed kits with app guides), and the Arduino Science Kit (about 10 structured experiments). Open-ended with optional lessons: phyphox (experiment editor), Tracker, Physics Toolbox, and Vernier and PASCO (sensors plus lab books and e-books).

### Cited Findings
- Pivot: 500+ activities, customizable, AP-aligned — [opened](https://pivotinteractives.com/pricing)
- phyphox: users build their own experiments in a web editor — [opened](https://phyphox.org/)
- Vernier Video Analysis comes with 2 e-books of 12 investigations each — [opened](https://www.vernier.com/product/vernier-video-analysis/)
- Physics Toolbox offers classroom-ready lessons alongside the raw sensor modes — [opened](https://www.vieyrasoftware.net/)
- MEL: app video guides that lead kids through each kit — [opened](https://www.melscience.com/US-en/)
- Arduino kit: about 10 guided experiments on course.arduino.cc — [search snippet](https://stemfinity.com/products/arduino-science-kit-r3)

### Inferences
- Lab tools for schools usually pair open hardware with a lesson library. A competing AR lab probably needs both: ready lessons for kids and open configuration for engineers.

### Gaps
- None major.

---

## Q4. Funding / scale

### Takeaway
Vernier and PASCO are long-running private hardware firms. Vernier has 100+ staff, operates 45+ years, and has been a Perpetual Purpose Trust since 2023; PASCO sells in 100+ countries. MEL Science raised about $24.7M, the last round in 2020. Pivot appears to sit inside Discovery Education. phyphox and Tracker are funded by universities and are free. Physics Toolbox has 3.5M+ downloads.

### Cited Findings
- Vernier: 45+ years, Perpetual Purpose Trust since 2023 — [opened](https://www.vernier.com/about-us/). 100+ employees — [search snippet](https://vernier.com/about)
- PASCO: 100+ countries — [search snippet](https://pasco.com/training-and-events/who-we-are)
- MEL: $14M Series B (Dec 2020) — [opened](https://tech.eu/brief/mel-science-series-b). About $24.7M total — [search snippet](https://www.cbinsights.com/company/mel-science/financials)
- Pivot: links point to Discovery Education — [opened](https://pivotinteractives.com/)
- Physics Toolbox: 3.5M+ downloads — [opened](https://www.vieyrasoftware.net/)
- phyphox: RWTH Aachen, publicly funded projects — [opened](https://phyphox.org/). Tracker: ComPADRE / Open Source Physics, supported by colleges — [opened](https://opensourcephysics.github.io/tracker-website/)

### Inferences
- The incumbents in school measurement own hardware distribution. Free apps already make the phone a sensor. An AR lab's selling point is that it needs no hardware and works with the camera and hands, not that it is cheap compared with free apps.

### Gaps
- Revenue for Vernier, PASCO and KiwiCo. Pivot acquisition details (date, price). MEL's status in 2024–2026.
