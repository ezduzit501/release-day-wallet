# Demo video

`demo/release-day-demo.mp4` is 59 seconds, 1280x720, captions burned in, no audio. Every phone screen in it is a screenshot of a real run on https://release-day-wallet.vercel.app on Dec 30, 2026; the hashes it shows are in the README proof table. Rebuild it with `python3 scripts/video/make_video.py scripts/video/plan.json demo/release-day-demo.mp4` (needs Python with Pillow, ffmpeg and the Inter font).

## Voiceover script (optional, about 60 seconds)

Read this over the video, or record your own screen while reading it.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00 | Title | "This is Release Day, a wallet for the day someone walks out of prison." |
| 0:04 | CFPB card | "Release cards charged people to reach their own gate money. In 2021 the CFPB ordered JPay to pay six million dollars over those fees." |
| 0:11 | Landing page | "With Release Day, family sends money before release, and it waits on Stellar until the date." |
| 0:16 | Family form | "Mom picks the release time, the amount and a six-digit PIN." |
| 0:22 | Release kit | "The money goes into a claimable balance that only Marcus can claim after release. She prints the kit and tells him the PIN." |
| 0:28 | Countdown | "On release day he scans the code. Nothing to install. The lock holds until the timer runs out." |
| 0:33 | Claim ready | "Then one tap opens his wallet and claims the money." |
| 0:38 | $25 claimed | "Twenty-five dollars, zero XLM, zero fees. Release Day sponsors the account and pays the network fee." |
| 0:43 | MPP checkout | "He pays for a phone plan. The merchant answers HTTP 402, his phone signs a USDC transfer, and the merchant settles it with MPP." |
| 0:50 | Explorer | "Here it is on Stellar testnet." |
| 0:55 | End card | "It's a testnet demo with fictional merchants. Try it at release-day-wallet.vercel.app." |
