---
name: doughan-free-movie-workflow
description: Turn a story idea and a set of still paintings or illustrations into a finished, narrated short film for free, with no paid video, voice or music credits. 2.5D depth-parallax animation with drifting fog and light effects, an offline narration voice, a score and sound design composed in code, a 1080p master, a file under 100 MB, YouTube subtitles, a 60-second vertical Reel with captions, and the YouTube and Instagram texts. Use when the user asks for the "Doughan Free Movie Workflow", wants to make a film or animated short from their images with free tools, says "animate my paintings into a movie", or has no credits left on AI video, voice or music services.
---

# Doughan Free Movie Workflow

Stills in, finished film out, with free tools only. This workflow made *The Undiscovered Isles*: a 4-minute
narrated fantasy short built from 28 AI paintings, then a 60-second Instagram Reel cut from it.

**What it produces**
1. `<Title>_1080p.mp4`: 1920×1080 master, -16 LUFS (for YouTube)
2. `<Title>_1080p_small.mp4`: the same film under 100 MB (for sharing and upload limits)
3. `<Title>.en.srt`: subtitles timed from the actual narration audio
4. `<Title>_Reel_9x16.mp4`: about 60 seconds, 1080×1920, captions burned in, end card, -14 LUFS
5. A how-it-was-made summary, a YouTube description and an Instagram caption ([references/publishing.md](references/publishing.md))

**What it does not do:** characters don't walk, blink or row, and waves don't roll. The camera moves through a
3D version of each painting, with light, fog and particles, but the painted figures themselves stay still. For
real character motion you need an AI video service (Kling, Hailuo, Luma, Runway, Veo...). You can drop those
clips into the edit later. Say this to the user up front, in one line.

## Honesty rules
- Never claim a clip was AI-generated, downloaded or "acquired" if it wasn't. Everything here is made from the user's stills plus code.
- The narration is a synthetic voice (Kokoro TTS): say so in the end credits and the descriptions.
- Before you assume there are no credits, check the user's paid media connectors. If they do have credits, offer AI clips for the 3–5 key moments. Never spend credits without asking.
- You can't watch video or hear audio. Check the picture with still frames and contact sheets, and the audio with loudness numbers. Tell the user which parts you checked and which you couldn't.

## 0. Setup (once)
```bash
bash scripts/setup.sh        # pip packages + Kokoro TTS + Depth Anything V2 (from GitHub releases), ffmpeg required
```
The models are saved in `$DFMW_MODELS` (default `~/.cache/doughan-free-movie`). The download hosts are GitHub
release URLs. Hugging Face is often blocked in sandboxes, so the script avoids it.

Project layout (copy `templates/timeline.py` and `templates/narration.json` into a new folder):
```
my-film/
  images/          1.jpg 2.jpg ...   the paintings, one per shot or reused across shots
  narration.json   the script, sentence by sentence with pauses
  timeline.py      shots, camera moves, effects, titles, score cues, Reel cut
  build/           everything generated (safe to delete)
```
Run every script **from the project folder**: `python3 <skill>/scripts/render.py ...`

## 1. Story, script, paintings (talk with the user)
- Get the story into **acts with turning points**: arrival, a discovery or rule, an action that changes things, consequence, ending, epilogue. The big visual beats (a light comes on, a star falls, a tree blazes) become the flashes, music hits and blooms later.
- Write the narration as short sentences, about 130 words per minute at the slow pace. 3–4 minutes of film is about 400 words.
- Help the user make the paintings consistent. Use a **style lock** and a **character lock** pasted into every prompt, and keep faces hooded or in profile until a deliberate reveal. See [references/prompting.md](references/prompting.md).
- When the user sends frames, **put them in story order** and **flag continuity problems**: duplicated figures, a caption baked into the image, costume colour drift, odd aspect ratios, a prop that changes (for example a red wax seal that turns gold). Fix them by inpainting or by choosing crops that avoid them.

## 2. Narration
Put the script in `narration.json` as `[sentence, pause_after_seconds]` lists, one key per narration beat.
```bash
python3 scripts/narration.py --voices   # optional: samples of every English voice in build/vo/voices/
python3 scripts/narration.py            # build/vo/<KEY>.wav + durations
```
Default voice: `bm_george` at speed 0.86 (calm British storyteller). Speaking each sentence separately with
explicit pauses gives much better pacing than one long text.

## 3. Depth maps
```bash
python3 scripts/depth.py                # build/depth/*.npy + build/depth_sheet.jpg
```
Look at `depth_sheet.jpg`: characters, boats, trees and arches should be bright silhouettes against a darker background.

## 4. Timeline (the edit)
Edit `timeline.py`. The template is the full worked example and documents every field. The rules that matter:
- Each narration line starts about 0.6 s into its shot and ends at least 0.5 s before the shot ends. Use the durations from step 2.
- Use crossfades of 1–2 s, a long 2.5 s dissolve for a change of time (day to night), a `flash` cut on the big moment, and a gap (fade through black) before "years later".
- Give each shot an eased move: push in on the subject, pull back to reveal, or pan toward what the narration names. Pan and zoom direction also set the 3D move.
- `fog` on misty scenes, `glow` on every lantern or flame (painting coordinates as fractions), particles to match the mood, `dim` for "before the light", `bloom` at the climax.
- **The opening title goes on black** before the first image fades in. Over a pale, busy painting it won't be readable.
- Portrait images work, because the camera pans vertically through them. Ultra-wide images also work: the crop handles any aspect ratio.

Check with stills before the full render (each takes seconds):
```bash
python3 scripts/render.py stills 4 20 45.5 80.1 107 181.5    # -> build/contact.jpg
```
View the contact sheet. Check that the title is readable, the subject is in frame, there's no tearing at figure
edges (render the first and last frame of a big move and crop to the edges), and the flashes and blooms land on
the right frame.

## 5. Render, score, mix, master
```bash
python3 scripts/render.py                # full picture -> build/picture.mp4 (all CPU cores; ~10 min per minute of film on 4 cores)
python3 scripts/score.py                 # build/music.wav + build/sfx.wav
python3 scripts/mix.py                   # build/mix.wav (+ stems), prints loudness every 10 s
bash scripts/finish.sh                   # <Title>_1080p.mp4 and <Title>_1080p_small.mp4 (TARGET_MB=95)
```
- Score: set `SCORE` in `timeline.py`. Chord progressions per act. Drop to one held chord for tension before the big moment. Line up the `riser` with the next `boom` on the flash frame, `shimmer` for magic, strings and choir at the peak. End on a major chord and bring back the opening note for the epilogue.
- Mix target: narration about 15 dB above the music bed (the ducking does this). The master is -16 LUFS. The ambience (sea, wind) should be audible in the quiet parts: if `mix.py` shows -45 dB or lower between lines, raise it.
- Film grain looks good but triples the file size. `finish.sh` removes the grain for the small version, and `GRAIN = 0` in `timeline.py` turns it off completely.
- To redo part of the film, use `render.py --from 100 --to 115`. That gives `build/picture_part.mp4` for checking a section without a full render.

## 6. Subtitles, Reel, texts
```bash
python3 scripts/subtitles.py             # <Title>.en.srt, timed from the narration audio itself
python3 scripts/reel.py                  # <Title>_Reel_9x16.mp4 (needs build/picture.mp4, build/vo_track.wav, build/bed.wav, the .srt)
```
- Reel: about 11 segments, about 60 s in total. Open with a hook line, then the rule or discovery, the big moment, the climax and the final line, plus an end card. Cut in the silences between sentences (read the times from the `.srt`). Choose each crop centre from gridded frames of the master. Pan across wide text (for example an inscription) instead of cutting it off. Captions sit at y = 1180 to stay clear of Instagram's buttons. Check them on the brightest shot.
- The end card says "Full film · link in bio" by default. Remind the user to put the YouTube link in their bio.
- Write the summary, YouTube description and Instagram caption from [references/publishing.md](references/publishing.md). Credit the synthetic voice and the AI-assisted paintings.

## Delivery checklist
- [ ] ffprobe: 1920×1080 (Reel 1080×1920), the expected duration, H.264 + AAC
- [ ] Loudness: master about -16 LUFS, Reel about -14 LUFS (ebur128)
- [ ] Contact sheet of 5–8 frames from the **final file** (not the build), checked
- [ ] Small version under 100 MB
- [ ] Every narration line has a subtitle, and none overlap
- [ ] Credits name the synthetic voice, and nothing claims footage that doesn't exist
- [ ] Remind the user that cloud workspaces are temporary: download the files
