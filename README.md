# Skyward Flight Simulator

Skyward is a keyboard-controlled 3D flight simulator. It runs in a desktop browser and generates its aircraft, scenery, weather visuals and sound locally.

[Play Skyward Flight Simulator](https://nikolaysto-png.github.io/skyward-flight-simulator/)

Choose from eight aircraft, including the Cessna 172 Skyhawk trainer, Beechcraft Baron G58 twin and Pitts S-2C aerobatic biplane. Adjust fuel and payload on the departure screen. Press **1** in flight for the pilot-seat instrument panel. Press **U** for the takeoff, climb or landing checklist. Aircraft systems are checked automatically and you can tick the briefing items yourself.

## Run locally

Install Node.js 22.13 or newer with npm. Use a current desktop browser with WebGL 2 and hardware acceleration enabled.

```sh
npm install
npm run dev
```

Open the localhost URL printed by Vite. Internet access is needed for the initial dependency install. The simulator makes no external service calls while running.

```sh
npm test
npm run build
npm run preview
```

The production files are in `dist/`. Serve that directory with a local static server or use `npm run preview`.

## Start flying

**First flight.** Select the Grand Caravan and **Runway Takeoff**. Press **Z** for takeoff power. As you pass roughly 81 kt IAS, hold **S** until the nose rises and ease off as you establish a climb. Keep the wings level with short **A** and **D** inputs. Reduce power with **Left Ctrl** as the airplane accelerates. The indicated rotation speeds in Skyward are approximate and vary with mass, flaps and wind.

**Land.** Select **Landing Practice** to start 3.6 NM out with gear and flaps configured. Use the localizer and glideslope to stay lined up. Reduce power near the runway and gently raise the nose to arrest the descent before touchdown. Apply **B** after touchdown. The 737 and C-17 can engage reverse with **R** while the wheels are on the ground.

**Fly between airports.** Choose **Airport-to-Airport Flight**. Open the world map with **M**, select departure and arrival runway ends, then apply the route. Add custom waypoints in the order you intend to fly them. After takeoff, the autopilot can follow the route if you select **Route / waypoints** and **Route profile**. Set a suitable IAS target and retract takeoff flaps once established in the climb. Near the arrival, lower the gear, add landing flaps in stages and monitor the approach. Brake after touchdown to complete the flight.

**Try a cold start or engine failure.** Press **I** to start all engines in Cold and Dark Startup, or start them individually from the engine panel. Release the parking brake with **P**. In the Engine Failure Challenge, a powerplant cuts out after twelve simulated seconds. Use rudder to counter yaw and the engine panel to attempt a restart.

## Controls

| Key | Action |
| --- | --- |
| W / S | Pitch down / up |
| A / D | Roll left / right |
| Q / E | Yaw left / right and steer on the ground |
| Left Shift / Left Ctrl | Increase / decrease master throttle |
| Z / X | Full normal throttle / idle |
| [ / ] | Trim nose down / up |
| B / P | Hold wheel brakes / toggle parking brake |
| G | Toggle retractable landing gear |
| F / V | Extend / retract flaps one stage |
| R / T | Ground reverse on the 737 and C-17 / afterburner on the MiG-29 |
| I | Start or shut down all engines |
| C / 1 | Cycle all views / switch between cockpit and chase |
| U | Open the flight checklist |
| M / H | Open navigation map / toggle HUD |
| J / K | Toggle autopilot / restart current flight |
| Escape | Pause or close the current panel |
| Mouse drag / wheel | Orbit / zoom the chase camera. Pan / zoom on the map. |

Change pitch inversion, graphics, render resolution, weather, camera shake, audio and assistance under **Settings**. Changes are saved in browser storage. The engine sliders can either follow the master throttle or override it per engine. Any pitch, roll or rudder command disengages autopilot. Throttle shortcuts disengage autothrottle.

## Project layout

| Module | Responsibility |
| --- | --- |
| `src/aircraft/` | Per-aircraft tuning, engine and gear layouts, procedural airframe construction |
| `src/physics.ts` and `src/engines.ts` | Six-degree-of-freedom rigid body, relative airflow, wheels, surfaces, engine spool and fuel |
| `src/geography.ts`, `src/terrain.ts` and `src/airport-scene.ts` | Seeded heightfield, streamed LOD, settlements and airport geometry |
| `src/world.ts`, `src/weather.ts` and `src/camera.ts` | Three.js renderer, atmospheric effects, wind, floating origin and cameras |
| `src/navigation.ts`, `src/map.ts` and `src/autopilot.ts` | Route legs, moving map, guidance and PID flight controls |
| `src/main.ts`, `src/input.ts`, `src/ui.ts` and `src/audio.ts` | Fixed-step loop, scenarios, controls, instruments and synthesized audio |
| `tests/flight.test.ts` | Deterministic flight dynamics and route regression checks |

Simulation units are metres, kilograms, seconds and Newtons. The integrator advances at a fixed 120 Hz. Rendering interpolates previous and current positions and quaternions. The integrator limits catch-up work when a tab stalls. The terrain is deterministic around a 200 × 200 km mapped region. Northfield has 3,600 m and 2,450 m paved runways. Southport has a 2,400 m coastal runway. Willowbrook and Echo Farm provide grass-strip starts.

## Model scope

The flight model uses aggregated lift, drag and damping coefficients tuned for gameplay. Post-stall flow, propeller performance, thrust lapse, transonic drag, turbulence, brakes and landing gear are simplified. Structural G limits produce HUD warnings. The airfields, PAPI and ILS-style guidance are fictional. Autopilot approach guidance still requires pilot configuration, monitoring and braking. Altitude callouts use the browser’s speech engine where available. Hardware, resolution and weather affect frame rate.

Published dimensions and operating weights informed the fleet configurations. Aerodynamic derivatives and coefficients are simulator tuning values.

- [Air Tractor AT-802A specifications](https://airtractor.com/aircraft/at-802a/)
- [Textron Aviation Grand Caravan EX specifications](https://cessna.txtav.com/turboprop/grand-caravan-ex)
- [National Museum of the U.S. Air Force MiG-29A fact sheet](https://www.nationalmuseum.af.mil/Visit/Museum-Exhibits/Fact-Sheets/Display/Article/197174/mikoyan-gurevich-mig-29a/)
- [Boeing 737 Next Generation characteristics](https://www.boeing.com/commercial/737ng)
- [Boeing C-17 Globemaster III specifications](https://www.boeing.com/content/theboeingcompany/us/en/defense/tankers-and-transports/c-17-globemaster.html)

- [Textron Aviation Cessna Skyhawk](https://cessna.txtav.com/en/piston/cessna-skyhawk)
- [Textron Aviation Baron G58 specifications](https://txtav.com/-/media/textron-aviation/images/demo-downloads/baron/baron-g58-specification-and-description.pdf)
- [Aviat Pitts S-2C specifications](https://aviataircraft.com/aviat-aircraft-pitts/)
