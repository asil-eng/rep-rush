# Rep Rush

**Play now:** [https://rep-rush-ten.vercel.app](https://rep-rush-ten.vercel.app)

An endless runner you control with your body.

Your webcam watches you move. Every move is a real exercise — step sideways to change lanes, jump over barriers, squat under bars. The game counts your reps, checks your squat form, and estimates calories burned.

No install. Runs in the browser. Nothing leaves your laptop.

---

## Screenshots

<!-- Drop real images into docs/screenshots/ when ready -->

![Menu screen](docs/screenshots/menu.png)

![Gameplay](docs/screenshots/gameplay.png)

![Workout summary](docs/screenshots/summary.png)

---

## Demo video

<!-- Paste your demo video link when ready -->

**Watch the demo:** _[link coming soon]_

---

## How to try it

1. Open the [live link](https://rep-rush-ten.vercel.app) in **Chrome** or **Edge**.
2. Allow the camera when asked.
3. Stand about **2 metres** back in good light, with space to move.
4. Pick a workout and length, then stand still for a quick calibration.

Keyboard controls work too if you cannot use the camera.

---

## How to play

Your body is the controller.

| You do this | What happens in the game |
|---|---|
| Step left / right | Change lane |
| Jump | Clear low barriers |
| Squat | Duck under high bars |
| High knees (6 fast lifts) | Sprint boost |
| Jumping jacks (3) | Get a shield |
| Arm raises (Low Impact mode) | Get a shield |
| Punch left or right | Smash crates |
| Reach both hands up (feet together) | Grab high rings |
| Lean left / right | Dodge hanging signs |
| Raise both hands high | Smash crystals (3 in a row = bonus) |
| Hold a T-pose for ~1 second | Pause / resume |

**Jump tip:** a glowing line appears before each low barrier. Jump when it reaches your feet.

### Keyboard backup

← → lanes · ↑ jump · ↓ squat · H high knee · J jack · F punch · X smash · R reach · Q/E lean · P pause · M mute

---

## Workout modes

- **Cardio Blast** — faster pace, lots of jumps
- **Leg Day** — squat-heavy
- **Low Impact** — no jumping; side-steps, squats, arm raises
- **Punch Practice** — crates only; shows why each punch counted
- **Slam Practice** — crystals only; raise both hands to burst them
- **Beast Mode** — hardest setting, higher score multiplier

Sessions last 1, 3, 5, or 10 minutes. At the end you get reps, squat form score, estimated calories, intensity, best streak, and a short cool-down. Personal bests stay in the browser.

---

## How it works (short version)

The webcam tracks your pose in real time. A short calibration learns your size, so moves work whether you stand closer or further away. Each move maps straight into the game — no faking keyboard presses — so it feels quick and natural. Everything runs on your device; no account and no cloud upload of your video.

---

## Run locally

```bash
python3 -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000).

---

## Credits

See [CREDITS.md](CREDITS.md).
