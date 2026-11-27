# BAIT · submission plan (Fly.io Hacksgiving 2026)

## Deadline
**Before midnight PST, Sunday Nov 29** = **08:00 UTC / 09:00 WAT (Lagos), Monday Nov 30.**
Don't cut it close. Target: **everything submitted by Sunday 20:00 WAT (11:00 PST)**, which leaves 13 hours of buffer.

## Must-haves before submitting (rules check)
- [x] **A connector that actually answers:** Gemini through the Sprites gateway writes the summaries and Uncle's replies. (Ollama is also connected but has no credits.)
- [x] Runs on Fly.io Sprites (bait-hq + bait-chamber)
- [x] Built during Hacksgiving week (Nov 23–29)
- [x] Code pushed: https://github.com/reactjay/BAIT-HACKATHON (**make it PUBLIC before posting**: Settings → General → Danger Zone → Change visibility)
- [ ] Demo: the motion graphic and/or a screen recording
- [ ] Social post tagging @flydotio
- [ ] Google Form submitted (link on https://fly.io/hacksgiving/)

## Timeline
**Saturday Nov 28**
1. Morning (WAT): add the Gemini connector, run the 5 test messages, check Uncle writes real replies.
2. Create the GitHub repo and push (needs your OK; never commit `.env`, tokens or `~/.sprites`).
3. Record a 45–60s screen capture of the live site: paste the bank text, verdict appears, scroll to exhibits, Uncle reply, "computer wiped" note. (QuickTime → New Screen Recording.)
4. **Post on X around 15:00–17:00 WAT** (07:00–09:00 PST, when the US is waking up): attach `video/out/bait-motion.mp4`, then reply with the screen recording and the code link.
5. Cross-post to LinkedIn and Bluesky (same text). Reddit is optional.

**Sunday Nov 29**
6. Fix anything people reported. Make sure the live URL works from a phone on mobile data.
7. **Submit the Google Form by 20:00 WAT.** Submit once, after everything above is done.
8. Don't redeploy after submitting unless something is broken.

## X post (main, 272 chars)
```
Got a text with a link you don't trust? Don't tap it. Send it to BAIT.

It opens the link on a throwaway @flydotio Sprite, types in fake login details to see where they go, then wipes the machine.

If it's a scam, Uncle Bartholomew writes back 🐝

bait-hq2-b6273.sprites.app
```
Attach: `video/out/bait-motion.mp4`

**Reply 1**
```
How it works: two Sprites.

bait-chamber opens the link. No keys, no accounts, restored to a clean checkpoint after every case.

bait-hq runs the app and talks to AI through Sprites connectors, so no API key ever sits on the box that touches the scam.
```
**Reply 2** (attach the screen recording)
```
The fun part is the honeytokens. BAIT fills the phishing form with fake details and catches the request carrying them, so you see exactly where your password would have gone. Then it blocks it.

Built in 3 days for #Hacksgiving. Code: github.com/reactjay/BAIT-HACKATHON
```

## Google Form answers
- **Code:** `github.com/reactjay/BAIT-HACKATHON`
- **Demo:** link to the X post (it has the video) + live site https://bait-hq2-b6273.sprites.app
- **Description (1–2 sentences):**
  > BAIT is a personal agent that opens suspicious links for you on a disposable Fly.io Sprite, feeds the page fake credentials to catch where it sends them, then restores the Sprite to a clean checkpoint. A second Sprite runs the app and reaches AI through Sprites connectors, so no keys ever touch the machine that opens the link, and if it's a scam, Uncle Bartholomew writes back to waste the scammer's time.

## Prize angles to mention
- **Grand prize:** showcases exactly what Sprites are for: hardware isolation, ~3s checkpoint restore, connectors that keep keys off the box.
- **Weird Uncle Award:** Uncle Bartholomew, the beekeeper who is always about to pay and never does.

## After the hackathon
- Delete the Sprites token that was pasted in chat (Fly dashboard → Sprites → Tokens) and make a new one.
