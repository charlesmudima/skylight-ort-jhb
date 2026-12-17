<h1 align="center">Skylight</h1>

<p align="center">
  <em>Project the aircraft passing overhead onto your ceiling, in real time - an X-ray through the roof.</em>
</p>

<p align="center">
  <a href="https://skylightceiling.com/build"><b>🛠️ Non-technical build guide → skylightceiling.com/build</b></a>
  <br><sub>What to buy (with or without a radio), one command to install, tune it from your phone.
  Setting it up with an AI assistant? Point it at <a href="https://skylightceiling.com/llms.txt">skylightceiling.com/llms.txt</a>.</sub>
</p>

<p align="center">
  <img src="docs/skylight.png" alt="Skylight projected on a ceiling: aircraft, trails, SFO runways and the night sky" width="100%">
</p>

<p align="center">


https://github.com/user-attachments/assets/9256b0eb-cc27-4388-9a4f-0a6c05468304


</p>

Skylight decodes ADS-B from a cheap RTL-SDR radio and renders the planes physically
flying over you onto a ceiling-pointed projector. A jet you'd hear overhead glides
across your ceiling at the same moment - labeled with its airline, type, and where it's
headed. Pure-black background so the projector's rectangle disappears and only the
aircraft (and stars) are lit.

It also draws the **real sky** behind the planes - sun, moon, bright stars and
constellations, and live **satellites including the ISS** - all at their true positions
for your location and time. Tune everything from the control panel.

> **This fork is set up for O.R. Tambo International (FAOR, JNB), Johannesburg, and is
> run on localhost.** It works anywhere - set your location in the control panel and
> import your airport's runways by ICAO/IATA code (worldwide, via OurAirports).
>
> The original project, [cpaczek/skylight](https://github.com/cpaczek/skylight), is
> built around San Francisco (SFO). Its build guide, pictures, Raspberry Pi appliance,
> auto-update and live-stream pages are the original project's and are not set up or
> tested in this fork.

## Windows quick start (localhost)

In PowerShell, with [Node.js](https://nodejs.org/) 20 or later installed. Neither way of
getting pnpm needs administrator rights:

```powershell
npm install -g pnpm@10.28.2
# or, instead: mkdir -Force "$env:APPDATA\npm"; corepack enable --install-directory "$env:APPDATA\npm"
git clone https://github.com/charlesmudima/skylight-ort-jhb.git
cd skylight-ort-jhb
pnpm install
pnpm dev                         # server, web pages and tracker
```

Then open http://127.0.0.1:5173/ (display), `/control.html` (settings) and `/tv.html`
(TV dashboard). No radio is needed: the server reads the free adsb.fi feed. All three
listen on this computer only - see [Network access](#network-access) to use a phone.

### Coverage around Johannesburg

The free feed depends on volunteers' receivers, and there are few near O.R. Tambo. On an
evening in December 2026, adsb.fi showed 8 airborne aircraft within 200 nautical miles,
none lower than about 3,400 ft above the airport, and no identified ground traffic. Expect
an empty ground panel, and aircraft that disappear on final approach and appear some way
into the climb. A receiver of your own would see them.

## Features

- **Real-time overhead aircraft** from a local RTL-SDR (sub-second), or from a free web
  API with zero code changes - handy for trying it with no radio.
- **Type-aware glyphs** in a luminous, swept-wing style: widebodies tower over regional
  jets, **helicopters spin their rotors**, turboprops and GA aircraft spin their props.
- **Smooth motion** - interpolates the ~1 Hz fixes to 60 fps by rendering slightly in
  the past and tweening between real positions (no teleporting).
- **Comet trails**, altitude-graded color, and range rings + compass for orientation.
- **The airport** (runways) drawn at its true position, so you watch departures and
  arrivals line up with the runway.
- **Window to elsewhere** - each routed flight shows its destination **city, local time
  there, and miles-to-go**, plus a faint great-circle arc toward where it's headed.
- **Live sky layer** - sun, moon (with phase), bright stars + constellation lines,
  **naked-eye planets**, and **satellites / ISS** computed from TLEs. Scrub time
  forward/back from your phone, or jump straight to the next ISS pass.
- **Phone control panel** - every setting (rotation, theme, palette, filters, sky
  toggles, …) is live-tunable and persists across reboots. Using it from a phone is
  [opt-in](#network-access).
- **Optional sky camera** - point a PTZ camera (VISCA-over-IP + RTSP) at the sky and
  Skylight **automatically films the planes it's projecting**: ADS-B-driven pointing
  with latency-compensated lead prediction, a hybrid vision system that locks the plane
  to center, and a confidence-gated zoom ladder that punches in as the lock holds.
  Includes a **TV dashboard** (`/tv.html`) with the live feed + radar inset, and a full
  **debug UI** (`/tracker.html`) with jog pad, target table, and a star-capture
  calibration wizard.
- **Vision that knows a plane from a cloud** - the camera tracker cancels the camera's
  own motion between frames, so the static sky, clouds and rooftops subtract away and
  whatever *moved* is left; **track-before-detect** then picks the target by how it
  moves through the world like ADS-B predicts (clouds are world-static and lose). It
  also **continuously self-calibrates** the mount from every locked pass, so the aim
  re-squares itself over time.
- **Appliance-ready** - boots straight to a full-screen kiosk on a Raspberry Pi 5
  (dual-output: projector + TV dashboard).

## Hardware

| Part | Suggested | Notes |
|---|---|---|
| Receiver | **Nooelec RTL-SDR v5 bundle** (NESDR SMArt v5) | Tested with Skylight; comes with a magnetic antenna base and three antenna rods. Any RTL2832U stick works (the installer builds the rtl-sdr-blog driver, which covers the RTL-SDR Blog V3, V4 and the new **V4L**, FlightAware Pro Stick, generics). The small included antenna is plenty - planes are nearly overhead. The **V4** this build used is end-of-life. |
| Compute | **Raspberry Pi 5 (8 GB)** | Decode + render. Active cooling for 24/7. See [minimum specs](#minimum-specs) for lighter setups. |
| Projector | A 1080p projector pointed up | Laser (e.g. Optoma GT2100HDR) gives the deepest blacks, but it's overkill - see the budget tip below. |
| Display link | micro-HDMI → HDMI | The Pi 5 uses **micro**-HDMI (not mini). |
| Mount | Rotating 1/4-20 stand, pointed up | Lower the stand for a bigger image; tape **+ a safety tether**. |
| Sky camera *(optional)* | Any **VISCA-over-IP PTZ** with RTSP (e.g. a 4K NDI conference PTZ) | For the auto-filming tracker. **Clamp the base rigidly** - fast slews will walk an unclamped mount and ruin the aim calibration. |

> **💡 Budget tip - you don't need an expensive projector.** The pricey laser short-throw
> is only worth it if you want the image visible in a **lit** room. If you're happy viewing
> it in a **dim/dark** room (the intended vibe), a cheap **native-1080p LED** projector like
> the **[Yaber Buffalo Pro U9](https://www.projectorcentral.com/Yaber-Pro_U9.htm) (~$150)**
> works great:
> - **No short-throw needed** - from the floor under an ~8 ft ceiling, even a 1.35:1 throw
>   gives a ~5.5 ft image.
> - **Low brightness is fine** (even better) - the content is sparse-on-black, so 200–400
>   lumens in a dark room actually looks *deeper*.
> - Just verify it's **native 1920×1080** (not "1080p supported"), has a **quiet fan**, and
>   an **HDMI input that shows on power-on**.

<p align="center">
  <img src="docs/setup.jpg" alt="The build: short-throw projector pointing up at the ceiling, RTL-SDR dipole antenna on the cabinet" width="320">
  <br><em>The build - short-throw projector pointing up, RTL-SDR dipole on the cabinet.</em>
</p>

You don't need any of this to try it - see Quick start.

### Minimum specs

There are two workloads, and they have very different requirements:

- **Display + decode (the core ceiling piece).** This is light. The server is a small
  Node process; the rendering is a 2D canvas. A **Pi 4 (2 GB)** runs it comfortably, and a
  **Pi 3B / Pi Zero 2 W** will work for the display if you keep the canvas modest - cap
  `maxFps` (e.g. 30), trim `trailSeconds`, and lean on `DATA_SOURCE=api` so the Pi isn't
  also running `dump1090`. 1 GB is workable but tight; 2 GB+ is the comfortable floor.
- **The optional sky-camera tracker (vision).** This is the heavy part and is what the
  **Pi 5 (8 GB)** recommendation is for - real-time RTSP decode plus 10 Hz vision and a
  15 Hz control loop. Don't expect the vision tracker to keep up on a Pi 4 or smaller.

Rule of thumb: **Pi Zero 2 W / 3B** = display only, **Pi 4** = display + local radio,
**Pi 5** = everything including the camera tracker.

## Quick start (macOS or Linux, no radio)

Runs entirely on your computer against a free public ADS-B API.

```bash
pnpm install
pnpm dev
```

- **Display:** http://localhost:5173/
- **Control panel:** http://localhost:5173/control.html (from a phone, see [Network access](#network-access))
- **Camera tracker debug UI:** http://localhost:5173/tracker.html - runs against a
  built-in **camera simulator**, so the whole pointing pipeline (target selection,
  prediction, zoom, calibration) works with zero hardware. Its clip panel lists, records,
  deletes and downloads clips from localhost too.
- **TV dashboard:** http://localhost:5173/tv.html

**Then set your location** from the control panel's **Location** section - search a
city/airport, tap **Current** to use the browser's location, or type `lat,lon`
directly. The default is O.R. Tambo with a 30 mi (48 km) radius. Another airport's
runways can be drawn too:
type its ICAO/IATA code into **Location → Runways** and they're imported automatically.

### With a radio (locally)

```bash
scripts/install-rtlsdr-fedora.sh    # rtl-sdr-blog driver + blacklist DVB-T (Fedora; see script for Debian)
scripts/run-dump1090-local.sh       # decode + serve aircraft.json on :8080
DATA_SOURCE=radio pnpm dev
```

## Raspberry Pi appliance

> The original project's, not set up in this fork: the commands below install and update
> from the original repository.

Full walkthrough in [`pi-setup/README.md`](pi-setup/README.md) (and a no-jargon
version at [skylightceiling.com/build](https://skylightceiling.com/build)): flash the
SD card (or use a kit's pre-loaded one), then in the Pi's Terminal type one line. It
downloads Skylight, installs the driver + decoder (when a radio is plugged in), the
app, the service and the boot-to-kiosk display, names the Pi `skylight`, and reboots:

```bash
curl -sL skylightceiling.com/install | bash
```

The same thing without the website in the loop:

```bash
git clone https://github.com/cpaczek/skylight.git ~/skylight && cd ~/skylight && ./pi-setup/install-on-pi.sh && ./pi-setup/setup-kiosk.sh && sudo reboot
```

Once it's running, push updates from your dev machine with:

```bash
PI_HOST=skylight.local ./scripts/deploy-to-pi.sh
```

## Docker (server-driven projector)

If you'd rather drive a projector from a server (no Pi, no cabling to the projector),
run the server + display in a container:

```bash
docker compose up -d --build
# display:  http://127.0.0.1:3000/   ·  settings: http://127.0.0.1:3000/control
```

The port is published on this computer only, the server runs as the unprivileged `node`
user, and the container does not restart by itself: start it again with
`docker compose up -d`. To open it to your network, see [Network access](#network-access).

A `skylight-data` volume created by an earlier image, which ran as root, is not writable by
the `node` user, so settings would not save. Hand it over once:

```bash
docker compose run --rm --user root skylight chown -R node:node /app/server/data
```

Out of the box it uses the free **adsb.fi** API, so it runs with **no radio**.
To use your own ADS-B receiver, set `DATA_SOURCE=radio` and point `AIRCRAFT_JSON_URL`
at an existing dump1090 / readsb / PiAware feed on your network (or just change the URL
live from the control panel's **Source** section):

```yaml
# compose.yaml
environment:
  DATA_SOURCE: radio
  AIRCRAFT_JSON_URL: http://192.168.1.50:8080/data/aircraft.json
```

Config and the route/TLE caches persist in the `skylight-data` volume. The image is the
**server + display only** - the optional sky-camera tracker (which wants direct camera +
GPU access) is not containerized.

> **Reaching a decoder in another container:** the fetch happens **from inside the
> Skylight container**, so `localhost` won't work and a sibling container's name only
> resolves if both containers share a Docker network. Either use the decoder host's
> LAN IP (e.g. `http://192.168.1.50:8080/data/aircraft.json`), or attach Skylight to
> the decoder's network (see the commented `networks:` block in `compose.yaml`).
> The status line in `/control` shows *why* a fetch fails (DNS, refused, timeout).

## Troubleshooting

**No planes, using the public API.** The view is centered on O.R. Tambo until you set
your location, and coverage there is thin (see
[Coverage around Johannesburg](#coverage-around-johannesburg)) - open `/control` and use the **Location** section (search, **Current**, or
`lat,lon`). Then check the status line at the top of `/control`: it shows the live
source, count, and the exact failure reason if polling is failing. If you're far from
an airport, also widen the **Radius** slider.

**`source fetch failed: …` in the status line.** The reason in parentheses tells you
what's wrong, measured *from the server*:
- `DNS lookup failed (host)` - the server can't resolve that hostname. In Docker this
  usually means the decoder container isn't on the same Docker network (see the Docker
  section above).
- `connection refused` / `host unreachable` / `timeout` - the host resolved but nothing
  answered on that port; check the URL's port and that the decoder's web server is up
  (`curl http://<host>:8080/data/aircraft.json` from the machine running Skylight).
- `HTTP 429` - the public API is rate-limiting; Skylight now backs off automatically
  and recovers on its own. Planes hold position on screen through brief outages.
- `HTTP 403` / `HTTP 401` on the *api* source - the aggregator has stopped serving the
  public (this is what airplanes.live did). Pick another one: **API URL** in
  `/control` → Source, values in [Aggregators](#aggregators).

**Aircraft are counted in `/control` but none are drawn.** They are being heard without
a position. Check the feed: `curl -s <radio url> | grep -c '"lat"'`. If that prints `0`
while the list has aircraft in it, the decoder was started with the wrong receiver
location - dump1090 discards every position more than 300 NM from its `--lat`/`--lon`.
Older versions of `pi-setup/install-on-pi.sh` set that to SFO unless told otherwise;
pull and re-run the installer to clear it (changing the location in `/control` moves
the display, not the decoder). If positions are present, check the **Location** and
**Radius** in `/control` instead.

**Pointing at an existing dump1090 / readsb / PiAware feed.** Set the **Radio URL** in
`/control` → Source to your feed's `aircraft.json` (dump1090-fa serves it at
`http://<host>:8080/data/aircraft.json`) and switch the source to *radio*. No rebuild
needed - it applies on the next poll.

**Installer fails with `Unsupported architecture: armhf`.** You're on 32-bit
Raspberry Pi OS; Node.js no longer ships 32-bit ARM builds. Re-flash with
**Raspberry Pi OS (64-bit)** - every supported Pi (3/4/5, Zero 2 W) can run it.

**Runways for my airport.** `/control` → Location → **Runways**: enter the ICAO or
IATA code (e.g. `EGLL`, `EDDF`, `SNA`). Geometry comes from the public-domain
OurAirports dataset; very small airfields sometimes lack surveyed runway endpoints,
in which case you'll get a clear error.

**Clock on the TV dashboard is wrong.** It shows the Pi's system time - fix the
timezone with `sudo timedatectl set-timezone <Region/City>`.

## Configuration

`Config` ([`shared/src/config.ts`](shared/src/config.ts)) is the single source of truth,
persisted to `server/data/config.json` and live-editable from the control panel. Key
fields:

| | |
|---|---|
| `centerLat` / `centerLon` | **Your location** - where you're looking up. Editable from the panel's **Location** section (type a city, airport code, or `lat,lon`). |
| `locationName` | Display name for the current location, shown in the control panel. |
| `locationProfiles` | Saved places (favorite airports). Switch between them from the panel's **Location** section - tap **Save current** to store the active spot, then a chip to jump back to it. |
| `radiusMiles` | How far out to show (default 30, wide because the free feeds hear little near the ground at Johannesburg). |
| `radioUrl` / `apiUrl` | Where aircraft come from - your decoder's `aircraft.json`, and the aggregator used by the `api` source. Both live-editable from the panel's **Source** section (see [Aggregators](#aggregators)). |
| `rotationDeg` / `mirrorX` | Calibration for the looking-up flip (tune against a real pass). |
| `theme` | `ambient` · `telemetry` · `focus`. |
| `showStars` / `showSun` / `showMoon` / `showSatellites` / `showPlanets` | Sky layer toggles. Planets (Venus, Jupiter, Mars, Saturn, Mercury) are drawn at their true positions, sized by brightness and labelled - so the display stays alive even with no traffic. |
| `skyTimeOffsetMin` | Scrub the sky clock for testing (0 = live). |
| `speedUnit` / `altitudeUnit` / `distanceUnit` | Default knots, feet and kilometres. |
| `airport` | The home airport: its runways, ground panel and labels, and its elevation. |
| `showDestArc` / `showRouteDetail` | "Window to elsewhere". |
| `tracker.*` | The whole camera subsystem - driver (`sim`/`visca`), camera IP, mount calibration, target selection criteria, prediction/pursuit tuning, zoom + vision behavior. All live-tunable from the tracker debug UI. |

**Using it somewhere other than O.R. Tambo:** set your location from the control
panel's **Location** section (or edit `centerLat`/`centerLon`), then import your airport
under **Runways**. Stars, sun, moon, and satellites are computed for your coordinates
automatically.

Altitudes are shown as aircraft report them, above sea level. "How high up" figures, the
sky projection, the route checks and the camera tracker's altitude limits (minimum
altitude, departure priority, the pass archive's climb-out test) take off the home
airport's elevation (O.R. Tambo is at 5,558 ft), so import the airport you are near.

> Location search uses the free [Nominatim](https://nominatim.openstreetmap.org/)
> (OpenStreetMap) service. Set `GEOCODE_USER_AGENT` to identify your deployment if you
> use it heavily.

### Aggregators

The `api` source needs a public ADS-B aggregator. They all speak the same readsb JSON,
so switching is one field - **API URL** in `/control` → Source - and it applies on the
next poll, no rebuild. `{lat}`, `{lon}` and `{r}` (radius in nautical miles) are filled
from your current location and range.

| Provider | URL | Notes |
|---|---|---|
| [adsb.fi](https://adsb.fi/) | `https://opendata.adsb.fi/api/v3/lat/{lat}/lon/{lon}/dist/{r}` | **Default.** Free, no key, for personal non-commercial use. Allows 1 request/second. |
| [adsb.lol](https://adsb.lol/) | `https://api.adsb.lol/v2/point/{lat}/{lon}/{r}` | Free, no key (one is planned, earned by feeding). Its rate limit moves with load and was too tight for a live display when tested in October 2026 - expect `429` pauses. |
| [airplanes.live](https://airplanes.live/) | `https://api.airplanes.live/v2/point/{lat}/{lon}/{r}` | Feeders only since August 2026 - returns `403` to everyone else. |

These are volunteer-run, so Skylight keeps the poll rate polite: the aggregator is asked
at most once every 2 seconds however fast the radio is polled, and a `429` backs it off
for 15 seconds. Feeding a receiver back to whichever one you use is the nice thing to
do - it's also how you keep access if they move to keyed APIs.

### Server environment

| Env | Default | Meaning |
|---|---|---|
| `DATA_SOURCE` | `api` | `radio` (dump1090) or `api` (aggregator, no hardware) |
| `AIRCRAFT_JSON_URL` | `http://localhost:8080/data/aircraft.json` | dump1090 feed |
| `API_URL` | `https://opendata.adsb.fi/api/v3/lat/{lat}/lon/{lon}/dist/{r}` | Aggregator for the `api` source. First-run default only - the control panel's **API URL** wins once set. See [Aggregators](#aggregators). |
| `SUPPLEMENT_API` | `1` | When on radio, merge the API too (keeps landing aircraft alive) |
| `PORT` / `HOST` | `3000` / `127.0.0.1` | HTTP + WebSocket. `HOST` also sets where the web dev server listens. |
| `TRACKER_PORT` / `TRACKER_HOST` | `3001` / `127.0.0.1` | The camera tracker's HTTP + WebSocket |
| `ALLOWED_HOSTS` | *(empty)* | Extra Host/Origin allowlist entries for the server and tracker, comma-separated. Wildcards: `*.example.com`. Loopback is always allowed. |
| `ALLOW_PRIVATE_LAN` | on when `HOST` / `TRACKER_HOST` is not loopback | Whether private LAN addresses (RFC1918, IPv6 ULA / link-local) and `*.local` names are allowed. `1` allows them, `0` refuses them; unset follows that process's listening address. |
| `GEOCODE_USER_AGENT` | *(skylight default)* | User-Agent sent to Nominatim for location search |

### Network access

Skylight has **no password**: anyone who can reach it can change its settings. So the
server, the tracker and the web dev server listen on `127.0.0.1` - this computer only -
unless you say otherwise.

To use a phone or another device on your home Wi-Fi, opt in, and only on a network you
trust:

```powershell
$env:HOST = "0.0.0.0"            # server and web pages
$env:TRACKER_HOST = "0.0.0.0"    # only if you want the camera tracker too
pnpm dev
```

```bash
HOST=0.0.0.0 TRACKER_HOST=0.0.0.0 pnpm dev
```

Then open `http://<this-computer's-IP>:5173/control.html`. For Docker, change the port in
`compose.yaml` to `"3000:3000"`, set `ALLOW_PRIVATE_LAN` there to `"1"`, and use port 3000.
Windows may ask you to allow Node.js or Docker through the firewall.

Whatever the server listens on, the server and tracker also check who is asking:

- the `Host` header, and the `Origin` header of writes and WebSockets, must be on the
  allowlist. On `127.0.0.1` that is `localhost`, `127.0.0.1` and `[::1]` only, so a page
  served by another device on your network cannot drive Skylight through your browser.
  Once `HOST` (or `TRACKER_HOST`, for the tracker) opens it to the network, the allowlist
  adds `*.local` names and private LAN addresses (`10/8`, `172.16/12`, `192.168/16`,
  `169.254/16`, IPv6 ULA + link-local). `ALLOW_PRIVATE_LAN` overrides that choice either
  way. Add any other name you use with `ALLOWED_HOSTS`, for example
  `ALLOWED_HOSTS=skylight.mydomain.com`;
- a write that the browser marks as coming from another site is refused. Browsers do not
  all mark WebSockets, so with the network opted in, a page served from a private LAN
  address or a `*.local` name can still change settings through one;
- the server's `POST` endpoints take only `content-type: application/json`, including
  `/api/config/reset`:

```bash
curl -X POST -H "content-type: application/json" http://127.0.0.1:3000/api/config/reset
```

These checks stop other web pages from driving Skylight through your browser. They are not
a sign-in, so do not publish it on the internet without one in front.

## Architecture

```
RTL-SDR ──USB──> dump1090-fa ──> aircraft.json (:8080)
                                      │ poll ~1 Hz  (+ API supplement)
                                      ▼
                         server/  (Node · Express · ws)  :3000
                         • normalize + enrich (airline/type tables + adsbdb routes)
                         • proxy satellite TLEs (Celestrak)
                         • persist config, broadcast over WebSocket
                         ├──────────────┬──────────────┬───────────────┐
                         ▼              ▼              ▼               ▼
                   Display (/)    Control (/control)  REST /api/*   tracker/  :3001
                   canvas renderer +  phone settings UI             • target selection + az/el
                   sky engine → projector (live, two-way)             lead prediction (ECEF)
                                                                    • velocity pursuit + zoom
                                                                    • vision: motion-compensated
                                                                      detector, lag-compensated
                                                                    • VISCA-over-IP → PTZ camera
                                                                    • RTSP → H.264 passthrough
                                                                      (/video-ws) + MJPEG
                                                                    • TV dashboard + debug UI
```

- **`shared/`** - TypeScript types, config schema, and pure geo/projection/pointing math
  (ECEF az/el, mount model + calibration solver, alpha-beta trackers, FOV/zoom).
- **`server/`** - polls the radio (primary) and API (supplement), enriches aircraft,
  proxies TLEs, persists config, and pushes everything over a WebSocket.
- **`web/`** - Vite + React, four pages: the **display** (`<canvas>` renderer + celestial
  engine), the mobile **control panel**, the **TV dashboard**, and the **tracker debug UI**.
- **`tracker/`** - the camera brain. Runs against a **simulator** with zero hardware;
  replays recorded sessions deterministically for debugging.
  - **Pointing:** picks a target, and leads each axis by its own command latency (pan
    ~0.6 s, tilt ~0.4 s) on top of fix age + decode latency. Near-zenith passes park on
    the exit azimuth and let the plane fly through; passes crossing the pan dead zone
    pre-position on the far side.
  - **Velocity pursuit:** a PI loop on the dead-reckoned pose, referenced to the command
    issued one latency ago, with the dither ripple removed. The driver sigma-delta
    dithers between the camera's discrete speed steps using a speed table that depends
    on zoom (this firmware slows every step as it zooms in). Absolute moves are only
    used for acquisition, the zenith park and dead-zone wraps.
  - **Zoom ladder:** starts wide and steps tighter only while the vision lock holds,
    capped by the ADS-B framing and by a gear-aware floor (at tele the pan axis has only
    ~1.5 / 3 / 7°/s gears, so fast pan holds the view wider).
  - **Vision correction:** motion-compensated frame differencing + a world-frame track
    table; the locked track's offset from the ADS-B prediction is glided onto the aim
    as a bias correction.
  - **Auto-calibration:** steady locked frames become mount-model samples; the model is
    refit between passes and applied only when it clearly beats the current one.
  - **Horizon:** a per-azimuth clear-sky horizon (`tracker.limits.horizon`) gates both
    target selection and aiming.
  - **Pass archive:** every tracked pass is recorded (clip + telemetry), summarised and
    uploaded - see [`docs/pass-archive.md`](docs/pass-archive.md).
  - `tracker/scripts/` holds the bench tools (speed-vs-zoom surface, FOV, video
    latency, motion smoothness, calibration analysis); each says when to run it.

The original project also has five folders this fork does not run. They are cloud and
Raspberry Pi parts, not started by `pnpm dev`:

- **`passes/`** - Cloudflare Worker for the pass archive (clip, poster, telemetry in R2; index in D1).
  Uploads stay off unless `PASS_ARCHIVE_KEY` is set. See [`docs/pass-archive.md`](docs/pass-archive.md).
- **`telemetry/`** - Cloudflare Worker that receives the optional anonymous usage ping and stores it.
- **`stabilizer/`** - Python tool that takes the camera hops out of archived pass clips.
- **`stream/`** - scripts and systemd units that stream the tracker to TikTok Live (original project's, untested here).
- **`pi-setup/`** - Raspberry Pi appliance setup: installer, kiosk and services (original project's, untested here).

**Stack:** TypeScript · React · Vite · Express · ws · pnpm workspaces ·
[astronomy-engine](https://github.com/cosinekitty/astronomy) ·
[satellite.js](https://github.com/shashwatak/satellite-js).

## Credits & data

- ADS-B decode: [dump1090-fa](https://github.com/flightaware/dump1090) · RTL-SDR Blog
  [drivers](https://github.com/rtlsdrblog/rtl-sdr-blog)
- Routes / aircraft enrichment: [adsbdb](https://www.adsbdb.com/) ·
  fallback feed: [adsb.fi](https://adsb.fi/) · [adsb.lol](https://adsb.lol/)
- Satellite elements: [Celestrak](https://celestrak.org/) · airport data:
  [OurAirports](https://ourairports.com/)
- Airline names: [OpenFlights](https://openflights.org/data.html) (ODbL)
- Map and place search: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors,
  via [Nominatim](https://nominatim.openstreetmap.org/)

## Licences and data terms

Summary of the terms found for the code, packages and data feeds this fork uses. This is
not legal advice; items marked *unconfirmed* were not checked.

| Item | Terms as found | What it means here |
| --- | --- | --- |
| Skylight code (`LICENSE`) | MIT, © 2026 cpaczek | Keep the notice in copies. |
| Installed packages (229) | 201 MIT; the rest Apache-2.0, ISC, BSD-3-Clause, CC0, CC-BY-4.0 | None is copyleft for this code. |
| `sharp` libvips binary | Apache-2.0 AND LGPL-3.0 | Keep its notice if you ship the binary. |
| Pass recordings (`tracker/src/passes/summary.ts`) | Not MIT: stamped with the original author's © notice | See [`docs/pass-archive.md`](docs/pass-archive.md). |
| adsb.fi feed | Personal, non-commercial use only; cite adsb.fi and link to it; 1 request/second | A public deployment needs permission. |
| adsbdb routes | Route data may not be copied, published or incorporated elsewhere without permission from its owner, David J Taylor | A public deployment needs permission. |
| OpenFlights airline names | ODbL: credit required; public derived works stay under a free licence | Credited above. |
| OpenStreetMap / Nominatim | ODbL: credit required; send an app-identifying User-Agent | Credited above; set `GEOCODE_USER_AGENT` for your deployment. |
| OurAirports | Public domain | Credited above. |
| Celestrak | *Unconfirmed*: the terms page could not be reached | Check before any public use. |
| `airlines.json`, `types.json` (bundled) | *Unconfirmed*: source not recorded | Check before any public use. |
| Skylight name and wordmark on the TV and stream pages | *Unconfirmed*: MIT does not cover trademarks | Check before any public use. |

**Public deployment.** Personal use on your own computer, as the README describes, fits
these terms. Putting Skylight on the public internet needs permission from adsb.fi (its
terms allow personal, non-commercial use only) and from adsbdb's owner before its route
data is shown. Also confirm the open items above, and the ODbL duties, with a lawyer.

## Updates

A Pi installed with the one-line installer follows the **`release`** branch and
updates itself nightly (`skylight-update.timer`, between 04:00 and 07:00 local,
fast-forward only; a failed build rolls back). Work lands on `main`; promote it
once it has run on your own Pi:

```bash
git push origin main:release
```

Turn the updater off on a Pi with `sudo systemctl disable --now skylight-update.timer`
(or install with `AUTO_UPDATE=0`). Manual update: run the install line again.

## Privacy and the usage ping

Skylight only listens to aircraft; it never transmits on the radio. It talks to
the internet for the free feed (which receives your configured location), map
search, flight routes, satellite elements and airport data.

The original project's **anonymous usage ping** to `telemetry.skylightceiling.com` is
**off** here unless you turn it on in `/control` → **System** → *Anonymous usage ping*.
When on, it sends once a day a random install id, the version, `radio` or `api`, the CPU
architecture and Pi model - no location. A notice in the reply is written to the server log;
nothing in the reply changes your settings. `SKYLIGHT_TELEMETRY=0` in the environment keeps
it off whatever the panel says. A settings file saved by an earlier version keeps the ping
on until you switch it off. The
Worker lives in [`telemetry/`](telemetry/).

## Support

Skylight is free and open source and always will be. If it ends up on your ceiling and
you'd like to say thanks, tips are welcome and never expected:
[Venmo @Cameron-Paczek](https://venmo.com/u/Cameron-Paczek) · Bitcoin
`3LK4CntB3CppQkr7o3ZMUNRwwiW9DJzJuC`. Problems and questions go to the
[Issues tab](https://github.com/cpaczek/skylight/issues).

## License

[MIT](LICENSE) - be excellent, point it at the sky.
