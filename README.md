# Rep Rush

An endless runner you control with your body.

Your webcam watches you move. Every move is a real exercise: step sideways to change lanes, jump over barriers, squat under bars. The game counts your reps, checks your squat form, and estimates calories burned.

No install. Nothing leaves your laptop. Built for a fitness hackathon.

---

## Screenshots

<!-- Replace the lines below with real screenshots when ready -->

![Menu screen](docs/screenshots/menu.png)

![Gameplay](docs/screenshots/gameplay.png)

![Workout summary](docs/screenshots/summary.png)

---

## Demo video

<!-- Paste your demo video link below when ready -->

**Watch the demo:** _[link coming soon]_

---

## Try it

1. Use **Chrome** or **Edge** on a laptop with a webcam.
2. Serve the folder (the camera needs `localhost` or HTTPS):

```bash
python3 -m http.server 8000
```

3. Open [http://localhost:8000](http://localhost:8000).
4. Stand about **2 metres** back in good light, with space to move.

You can also play with the keyboard if you prefer.

---

## How to play

Pick a workout, pick a length (1, 3, 5, or 10 minutes), then start. A short calibration watches you stand still so the game learns your height and size. After that, your body is the controller.

### Body controls

| You do this | What happens in the game |
|---|---|
| Step left / right | Change lane |
| Jump | Clear low barriers |
| Squat | Duck under high bars |
| High knees (6 fast lifts) | Sprint boost |
| Jumping jacks (3) | Get a shield |
| Arm raises (Low Impact mode only) | Get a shield |
| Punch left or right | Smash crates |
| Reach up (both hands over your head, feet together) | Grab high rings |
| Lean left / right | Dodge hanging signs |
| Raise both hands high | Smash crystals above you (3 in a row = bonus) |
| Hold a T-pose for about 1 second | Pause / resume |

**Jump tip:** a glowing line appears on the ground before each low barrier. Jump when that line reaches your feet.

### Keyboard backup

| Key | Action |
|---|---|
| ← → | Change lane |
| ↑ | Jump |
| ↓ | Squat |
| H | High knee |
| J | Jumping jack |
| F | Punch |
| X | Overhead smash |
| R | Reach up |
| Q / E | Lean left / right |
| P | Pause |
| M | Mute |

---

## Workout modes

- **Cardio Blast** — faster pace, lots of jumps and high knees
- **Leg Day** — lots of squats
- **Low Impact** — no jumping; side-steps, squats, and arm raises
- **Punch Practice** — crates only, slow, no crash penalty; shows why each punch counted or not
- **Slam Practice** — crystals only, slow; raise both hands to burst them
- **Beast Mode** — hardest mode. Faster obstacles, deeper squats required, shorter shields, fewer power-ups, slows down if you stop moving, and scores are worth 1.5×

When a session ends you get a summary: reps per move, squat form score, estimated calories, average intensity, best streak, and a short cool-down. Your personal bests are saved in the browser.

---

## Sound

The Rep Rush track loops in the background and speeds up a little as the game gets faster. If the music file cannot load, a simple beat plays instead. Sound effects are made in the browser.

---

## For developers

### How body tracking works

The game uses [MediaPipe Pose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) to find 33 body points each frame (lite model, GPU).

1. A 1.5-second calibration records your standing hip height, torso length, and shoulder width.
2. Every threshold is relative to *your* body, so distance from the camera does not matter much.
3. The standing reference keeps updating while you stand still, so stepping closer or further away is fine.
4. Moves are read directly from pose data (not by faking key presses). Delay is roughly one camera frame plus detection (~100 ms).

Rough rules:

- **Lane** — hips shift sideways (measured in shoulder widths, with hysteresis)
- **Jump** — hips rise above standing height, or rise fast at take-off, or both ankles lift when ankles are in view
- **Squat** — hips drop below standing height; form uses knee angle and depth
- **High knees** — knee rise; **jacks** — wrists above head with feet wide; **reach** — wrists above head with feet together
- **Punch** — fast hand at shoulder height with the arm extended or pushed toward the camera
- **Side bend** — shoulders shift sideways over still hips
- **Overhead smash** — both hands raised above the head

Tuning knobs live in `TUNING` inside `src/pose.js`.

### Project layout

```
index.html        page, menus, HUD
src/main.js       game loop, spawning, collisions, UI
src/pose.js       webcam + pose → moves
src/fitness.js    workout modes, reps, calories, personal bests
src/runner.js     player character animation
src/assets.js     model loading and fallbacks
src/audio.js      sound effects and music
models/           optimised .glb models
tools/convert.py  Blender script used to convert source models
```

### Reconvert a 3D model

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/convert.py -- <input.fbx|.obj|.blend> <texture_dir> models/<name>.glb 512
```

### Credits

See [CREDITS.md](CREDITS.md).
