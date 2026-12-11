# Painting the frames: consistency guide

The film only works if 25–30 separate images read as one world and one character. These locks and checks
are what kept *The Undiscovered Isles* consistent.

## Style lock (start every image prompt with it)
> Cinematic oil painting, painterly brushwork, soft atmospheric fog, muted grey-teal palette with warm amber
> lantern light, quiet and melancholic, fantasy realism, consistent with a single illustrated film

Night variant: `..., swirling galaxy night sky, deep blue and gold palette, ...`

**Pick one style and keep it.** Don't mix painterly and photorealistic frames: the cut between them is
jarring. Painted frames also hide the small warping that the 3D move can cause.

## Character lock (paste it into every prompt that includes the character)
> A lone traveller in a worn, tattered olive-green hooded cloak, brown tunic, leather satchel and rope, worn
> boots, carrying a small glowing brass lantern; a cream envelope sealed with red wax in his chest pocket.

- Keep the face **hooded, in profile or from behind**. That hides the drift from one generation to the next. Save a clear face for one or two emotional close-ups.
- The props (lantern, letter, boat) carry the identity more than the face does. Keep them identical.
- If the tool supports a character reference image (Leonardo "Character Reference" and similar), make one hero image and use it for every frame.

## Shot list per act (aim for 25–30 frames for 3–4 minutes)
Wide establishing shot, then medium, then a close-up of the emotional beat, then the reaction, then a wide
showing the consequence. Each big moment needs a "before" frame and an "after" frame: the lamp dark and then
lit, the sky calm and then the star falling, a sapling and then the full tree.

To make growth or change sequences match, generate the **end state first**, then edit it back to the start
state on the same background. Separate prompts give separate backgrounds.

## Continuity check when the user sends frames
Look for and report:
- a duplicated character in one frame (inpaint it out, or crop to exclude it)
- text or a caption baked into the image ("Scene 7C – The Beam"): crop or inpaint it
- doubled objects (two lighthouses)
- costume colour drift (the cloak green in some frames, blue in others): a global grade or night lighting hides it, or recolour the worst offenders
- prop drift (the seal red in one frame, gold in another), especially in close-ups
- a different landscape for "the same island"
- aspect ratio: 3:2 and 16:9 are best; portrait and ultra-wide frames work, with vertical pans and crops

Then put the frames in story order and list the missing beats, each with a ready-to-paste prompt (style lock + character lock + shot).
