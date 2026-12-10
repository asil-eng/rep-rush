<div align="center">

# 🏃 REP RUSH

### Your body is the controller. Every move is a rep.

An endless runner you play with your whole body. Your webcam tracks you in real time: side-step to change lanes, jump over barriers, squat under bars, punch through crates and raise your hands to smash crystals. Every move is counted as a real exercise, with form checks, calorie estimates and a workout summary at the end.

![Rep Rush gameplay](docs/media/hero.gif)

### [🎮 Play now: rep-rush-ten.vercel.app](https://rep-rush-ten.vercel.app)

**[▶ Watch the full demo video](https://youtu.be/q4Yv71j3FFI)**

`Browser only` · `No install` · `Webcam only, no wearables` · `Nothing leaves your machine`

</div>

---

## Contents

- [Play now](#play-now)
- [Demo video](#demo-video)
- [Why Rep Rush](#why-rep-rush)
- [Features at a glance](#features-at-a-glance)
- [The moves](#the-moves)
- [Workout modes](#workout-modes)
- [Power-ups and scoring](#power-ups-and-scoring)
- [Fitness tracking](#fitness-tracking)
- [Sound](#sound)
- [How the body tracking works](#how-the-body-tracking-works)
- [Run it](#run-it)
- [Controls](#controls)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Tuning](#tuning)
- [Credits](#credits)

---

## Play now

1. Open **[rep-rush-ten.vercel.app](https://rep-rush-ten.vercel.app)** in **Chrome** or **Edge**.
2. Allow the camera when asked.
3. Stand about **2 metres** back in good light, with space to move.
4. Pick a workout and length, then stand still for a quick calibration.

No camera? Choose **Keyboard** on the menu: every move has a key.

---

## Demo video

[![Rep Rush demo video](https://img.youtube.com/vi/q4Yv71j3FFI/maxresdefault.jpg)](https://youtu.be/q4Yv71j3FFI)

---

## Why Rep Rush

Most people quit home workouts because they're boring. Rep Rush turns a cardio and strength session into a game: you're too busy dodging trains and smashing crates to notice you've just done 20 squats, 18 jumps and 65 punches in a minute.

- **Real exercise:** the game only moves when you do.
- **Full body:** legs (squats, jumps, high knees), arms and shoulders (punches, reaches, overhead smash) and core (side bends).
- **Coaching built in:** squat-depth feedback, "Go lower!" tips and timing cues.
- **Zero setup:** a laptop and its webcam. No sensors, no account, no download.

---

## Features at a glance

| | Feature |
|---|---|
| 🎥 | **Webcam body tracking** with MediaPipe Pose, running entirely in the browser |
| 🧍 | **Calibration** that adapts to your body size and distance from the camera |
| 🏃 | **10 tracked moves**: side-step, jump, squat, high knees, jumping jacks, punch, reach, side bend, overhead smash, T-pose pause (plus arm raises in Low Impact) |
| 🎯 | **Coach cues**: JUMP / SQUAT / STEP / PUNCH / LEAN / SLAM labels, a glowing jump line on the ground, "JUMP NOW!" prompts, glowing targets when in range |
| 💪 | **Form check**: squat depth from knee angle and hip drop, "Perfect squat!" or "Go deeper!" |
| 🔥 | **7 modes**: Cardio Blast, Leg Day, Low Impact, Beast Mode, Punch Practice, Slam Practice, plus 1 / 3 / 5 / 10 minute sessions |
| ⚡ | **Power-ups earned with exercise**: jumping jacks give a shield, high knees trigger a sprint |
| ❤️ | **Pick-ups**: coins, Cardio Heart (double points), magnet, high rings, crystals |
| 📊 | **Live HUD**: per-move rep counters, calories, intensity meter, timer, score, your camera with skeleton overlay |
| 🏁 | **Workout summary**: reps per move, squat form %, calories, intensity, best streak, personal best and a cool-down routine |
| 🔊 | **Sound**: the Rep Rush theme as music, plus synthesised effects for every action |
| ⌨️ | **Keyboard backup** for every move, for demos without a camera |

---

## The moves

Every move is detected from your body and has a clear job in the game.

| Move | In the game | Works |
|---|---|---|
| **Side-step** left / right | Change lane, dodge trains | Agility, legs |
| **Jump** | Clear low barriers | Cardio, power |
| **Squat** | Get under high bars | Quads, glutes |
| **High knees** (6 fast lifts) | Sprint boost: faster, smash through obstacles | Cardio |
| **Jumping jacks** (3) | Shield that absorbs one crash | Full body |
| **Punch** (left or right) | Smash crates up close | Arms, shoulders, core |
| **Reach up** (both hands overhead, feet together) | Grab high rings | Shoulders |
| **Side bend** (lean left / right) | Dodge hanging signs | Obliques, core |
| **Overhead smash** (raise both hands) | Burst crystals; 3 in a row = combo bonus | Shoulders |
| **Arm raises** (Low Impact mode) | Charge the shield instead of jumping jacks | Shoulders |
| **T-pose** for 1 second | Pause / resume | — |

### Calibrate and go

Stand about 2 m back, hold still for a moment while the ring fills, then 3-2-1-GO. The game measures your standing height, torso length and shoulder width, so every move is judged against **your** body. It recalibrates each time you press **Go again**.

<p align="center"><img src="docs/media/calibrate.gif" width="720" alt="Calibration and countdown"></p>

### Jump

A glowing line on the ground in front of each barrier shows exactly when to jump: jump when it reaches your feet. "JUMP NOW!" flashes as the barrier gets close, and "Jump!" confirms the moment your jump registers.

<p align="center"><img src="docs/media/jump.gif" width="720" alt="Jumping over barriers"></p>

### Side-step

Your lane follows where you stand. Step left or right to get out of the way of trains (marked **STEP**).

<p align="center"><img src="docs/media/sidestep.gif" width="720" alt="Side-stepping around trains"></p>

### Squat

Drop into a squat to get under the high bars. A deep squat gets **"Perfect squat!"** and more points; a shallow one gets **"Go deeper!"**.

<p align="center"><img src="docs/media/squat.gif" width="720" alt="Squatting under high bars"></p>

### Punch, reach, side bend and overhead smash

- **Punch:** crates (marked **PUNCH**) glow pink when they're close enough. Throw a fast punch and they break apart. Punching early shows "Too far!".
- **Reach:** gold rings float high above a lane; reach both hands up to grab them.
- **Side bend:** blue signs hang on one side of every lane; lean the way the arrow points (**◀ LEAN** / **LEAN ▶**).
- **Overhead smash:** purple crystals (marked **SLAM**) glow when in range; raise both hands above your head to burst them.

The opening GIF at the top shows a squat wall followed by a Cardio Heart and a crystal smash.

---

## Workout modes

<p align="center"><img src="docs/media/menu.jpg" width="720" alt="Mode select menu"></p>

| Mode | What it's like |
|---|---|
| **Cardio Blast** | Fast pace, lots of jumps and high knees |
| **Leg Day** | Squat-heavy; your quads will know |
| **Low Impact** | No jumping: side-steps, squats, punches, side bends and arm raises. Good for beginners |
| **Beast Mode** | High intensity: faster and denser, combo rows (jump then squat), double jump walls, burpee rows (squat under, then jump), deep squats only, shorter shields, fewer power-ups, slows down if you stop moving, ×1.5 score. Shows a warm-up warning first |
| **Punch Practice** | Crates only, slow, no penalty, with a live panel showing your punch power, reach, height and ready state |
| **Slam Practice** | Crystals only, slow, with a live panel for the overhead smash |

**Session length:** 1 minute (quick demo), 3, 5 or 10 minutes. The action starts about 3 seconds after GO, and the pace builds over the session.

---

## Power-ups and scoring

| Earn it | How | Effect |
|---|---|---|
| 🪙 **Coin** | Run through it | +10 points |
| ❤️ **Cardio Heart** | Run through it | Double points for 10 s |
| 🧲 **Magnet** | Run through it | Pulls coins to you for 8 s |
| 💍 **High ring** | Reach up | +15 points |
| 💎 **Crystal** | Overhead smash | +30 points, 3 in a row = +50 bonus |
| 📦 **Crate** | Punch | +20 points |
| 🛡️ **Shield** | 3 jumping jacks | Absorbs one crash (15 s, 8 s in Beast Mode) |
| 🚀 **Sprint** | 6 fast high knees | Faster, smash through obstacles for 4 s |

**Points also come from:** every rep (+8, or +15 for a deep squat), every obstacle you get past (+5, building your streak), distance travelled, and a burpee bonus in Beast Mode. A crash costs 40 points, slows you down and resets your streak, but the workout never stops: you keep moving until the timer runs out.

---

## Fitness tracking

<p align="center"><img src="docs/media/hud.jpg" width="720" alt="In-game HUD"></p>

**While you play:**
- a rep counter for each move (left side)
- time left, score, coins and estimated calories (top)
- an intensity meter, jumping-jack shield meter and high-knee sprint meter (bottom)
- your camera feed with a live skeleton overlay (top right)

<p align="center"><img src="docs/media/summary.jpg" width="640" alt="Workout summary"></p>

**When the session ends:**
- score, with your **personal best** for that mode and length (saved in the browser)
- estimated calories, time and total reps
- reps per move, **squat form %**, average intensity, best streak, coins and bumps
- a 2-minute **cool-down routine**

**How calories are estimated:** a MET-based estimate from your body weight (set on the menu), how intensely you're moving, and a per-rep cost for each exercise. It's an estimate, labelled as such in the game.

---

## Sound

- **Music:** the Rep Rush theme (`audio/reprush.mp3`) loops in the background, speeds up slightly as the game gets faster, and pauses and resumes with the game. If the file can't be loaded, a beat generated in code plays instead.
- **Effects:** coins, jumps, squats, side-steps, punches, smashes, crashes, shields, sprints, the countdown and a finishing jingle, all synthesised with the Web Audio API.
- **Controls:** a mute button and volume slider in the corner, or press **M**.

---

## How the body tracking works

[MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) (lite model, GPU) finds 33 body landmarks in each camera frame. A 1.5-second calibration records your standing hip height, torso length and shoulder width. Every threshold is relative to your own body, so the game works at any height and any distance from the camera. The standing reference keeps updating while you stand still, in case you drift.

| Move | Detected as |
|---|---|
| Lane | Hip position, measured in shoulder widths, with hysteresis so you don't flicker between lanes |
| Jump | Hips rise above standing height, or rise fast at take-off (early trigger), or both ankles lift (only when ankles are in view) |
| Squat | Hips drop below standing height; depth checked from knee angle (hip–knee–ankle) and drop |
| High knees | Knee rises well above its standing height; 6 lifts within 3 s = sprint |
| Jumping jack | Wrists above head with feet wide |
| Reach | Wrists above head with feet together, held briefly |
| Punch | Hand moves fast and far from the shoulder (measured in 3D, so punches toward the camera count), at chest to head height |
| Side bend | Shoulders shift sideways over still hips |
| Overhead smash | Both hands raised above the head |
| Pause | T-pose held for 1.2 s |

The game reads moves directly instead of simulating key presses, so the delay is roughly one camera frame plus detection (about 100 ms). Ankles are optional, so you only need to be visible from head to knees.

---

## Run it

The quickest way is the live link: **[rep-rush-ten.vercel.app](https://rep-rush-ten.vercel.app)**.

To run it locally instead: the camera only works on `http://localhost` or HTTPS, so serve the folder:

```bash
git clone https://github.com/asil-eng/rep-rush.git
cd rep-rush
python3 -m http.server 8000
# open http://localhost:8000
```

- Use **Chrome or Edge** on a laptop with a webcam.
- Stand **about 2 m back**, in **good light**, with clear space around you.
- Click once or press a key first: browsers only allow sound after you interact with the page.
- An internet connection is needed the first time, for three.js and the MediaPipe model.

---

## Controls

Every move has a keyboard backup, handy for demos without a camera:

| Key | Action |
|---|---|
| ← / → (A / D) | Change lane |
| ↑ / W / Space | Jump |
| ↓ / S | Squat |
| H | High knee (6 = sprint) |
| J | Jumping jack (3 = shield) |
| F | Punch |
| X | Overhead smash |
| R | Reach |
| Q / E | Lean left / right |
| P / Esc | Pause |
| M | Mute |

---

## Tech stack

- **[three.js](https://threejs.org)**: 3D rendering, glTF models with Draco compression and WebP textures
- **[MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe)**: Pose Landmarker running on the GPU in the browser
- **Web Audio API**: music playback and synthesised sound effects
- **Plain HTML, CSS and ES modules**: no build step, no framework
- **Blender (headless)**: a conversion script that turned the source models into compact `.glb` files (about 2.6 MB in total)

---

## Project structure

```
index.html          page, menus, HUD, summary
src/main.js         game loop, spawning, collisions, power-ups, UI flow
src/pose.js         MotionEngine: webcam + pose landmarks -> moves
src/fitness.js      workout modes, reps, calories, personal bests
src/runner.js       player character with code-driven animation
src/assets.js       model loading, normalisation, fallbacks
src/audio.js        music and synthesised sound effects
src/style.css       styles
models/             optimised .glb models
audio/              background music
tools/convert.py    Blender script that converts source models to .glb
docs/media/         README GIFs and screenshots
```

To reconvert a source model:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/convert.py -- <input.fbx|.obj|.blend> <texture_dir> models/<name>.glb 512
```

---

## Tuning

All detection thresholds live in `TUNING` at the top of `src/pose.js`: jump height, squat depth, lane shift, punch power and reach, side-bend amount, and more. Each is measured in torso lengths or shoulder widths, so values carry over between players. Punch Practice and Slam Practice show live readouts to help you tune.

---

## Credits

See [CREDITS.md](CREDITS.md) for the 3D models, music and libraries.

<div align="center">

Built for a fitness hackathon. **Get moving!** 🏃‍♂️💨

</div>
