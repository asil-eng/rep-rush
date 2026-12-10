# Rep Rush

An endless runner you control with your body. Your webcam watches you move, and every move is a real exercise: side-step to change lanes, jump over barriers, squat under bars. The game counts each rep, checks your squat form and estimates calories burned.

Built for a fitness hackathon. Runs entirely in the browser: no install, no data leaves the machine.

## Run it

The page has to be served over `http://localhost` (or HTTPS) for the camera to work:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Use Chrome or Edge on a laptop with a webcam. Stand about 2 m back in good light.

## Moves

| Move | In the game | Works |
|---|---|---|
| Side-step left/right | Change lane | Agility, legs |
| Jump | Clear low barriers | Cardio, power |
| Squat | Get under high bars | Legs, glutes |
| High knees (6 fast lifts) | Sprint boost | Cardio |
| Jumping jacks (3) | Shield | Full body |
| Arm raises (Low Impact mode) | Shield | Shoulders |
| Punch (left or right) | Smash crates | Arms, shoulders, core |
| Reach up (both hands over your head, feet together) | Grab high rings | Shoulders |
| Side bend (lean left/right) | Dodge hanging signs | Obliques, core |
| Overhead slam (both hands up together, then down hard) | Shatter crystals overhead, 3 in a row = combo bonus (Beast Mode: finish in a squat) | Shoulders, back, core, cardio |
| T-pose for 1 s | Pause / resume | — |

Keyboard backup: ← → lanes, ↑ jump, ↓ squat, H high knee, J jack, F punch, X slam, R reach, Q/E lean, P pause, M mute.

A glowing line on the ground in front of each low barrier shows when to jump: jump as it reaches your feet.

## Sound

All sound effects and the music are generated in code with the Web Audio API (`src/audio.js`), so there are no audio files and nothing to license. The beat speeds up with the game and gets busier during a sprint.

## Workout modes

- **Cardio Blast**: fast, jump-heavy
- **Leg Day**: squat-heavy
- **Low Impact**: no jumping; side-steps, squats and arm raises
- **Punch Practice**: crates only, slow, no crash penalty, with a live readout (speed, height, straight arm, pulled back) showing why each punch did or didn't count
- **Slam Practice**: crystals only, slow, with a live readout (hands up, together, down speed, below chest)
- **Beast Mode**: high intensity. Faster and denser, combo rows (jump then squat), double jump walls, burpee rows (squat under, then jump), deep squats only, shorter shields, fewer power-ups, slows down if you stop moving, ×1.5 score

Each session lasts 1 (quick demo), 3, 5 or 10 minutes and ends with a summary: reps per move, squat form score, estimated calories, average intensity, best streak, and a cool-down routine. Personal bests are saved in the browser.

## How the tracking works

- [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) (lite model, GPU) finds 33 body landmarks per frame.
- A 1.5-second calibration records your standing hip height, torso length and shoulder width.
- Every threshold is relative to your own body, so it works at any distance from the camera:
  - lane = hip shift measured in shoulder widths (with hysteresis)
  - jump = hips rise above standing height, or rise fast at take-off, or both ankles lift (ankles only used when in view); squat = hips drop below it
  - the standing reference keeps updating while you stand still, so moving closer or further away is fine
  - squat form = knee angle (hip–knee–ankle) and depth
  - high knees = knee rise; jacks = wrists above head with feet wide; reach = wrists above head with feet together
  - punch = fast hand at shoulder height with the arm extended or pushed toward the camera
  - side bend = shoulders shift sideways over still hips
  - slam = both hands together overhead, then driven down past the chest within 0.6 s
- The game reads the moves directly instead of simulating key presses, so the delay is roughly one camera frame plus detection (~100 ms).

Detection thresholds live in `TUNING` in `src/pose.js`.

## Project layout

```
index.html        page, menus, HUD
src/main.js       game loop, spawning, collisions, UI flow
src/pose.js       MotionEngine: webcam + pose -> moves
src/fitness.js    workout modes, reps, calories, personal bests
src/runner.js     player character with code-driven animation
src/assets.js     model loading and fallbacks
src/audio.js      synthesised sound effects and music
models/           optimised .glb models
tools/convert.py  Blender script that converted the source models
```

To reconvert a source model:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/convert.py -- <input.fbx|.obj|.blend> <texture_dir> models/<name>.glb 512
```

## Credits

See [CREDITS.md](CREDITS.md).
