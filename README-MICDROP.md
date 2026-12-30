# Mic Drop

Mic Drop is the fifth ERROR 404 game. Open it from the PC party hub. The PC creates a Mic Drop room and the party lobby automatically switches connected phones to `micdrop-pad.html`.

## Song sources
- Upload a local audio file on the PC stage screen. The file is played locally in that browser session; it is not uploaded to the server or shared with other devices.
- Or paste a YouTube URL. The page embeds the corresponding YouTube video; playback can be blocked by the video owner's embed settings, ads, region restrictions, or YouTube policy.
- Optional lyrics can be entered in LRC format, for example `[00:12.00] First lyric line`.

Use only tracks and lyrics you own or have permission to use. YouTube links are embedded, not downloaded or re-hosted.

## Microphones and scoring
The PC and phone pages can request their own browser microphone permission and show a live input meter. Audio is not transmitted between devices. Current score is a simple voice-activity/loudness estimate, not pitch-accurate vocal scoring. Browser microphone access requires HTTPS (or localhost).

## Multiplayer
Mic Drop state (players, mode, queue, track metadata, current singer, score and votes) is synchronized through Socket.IO. Solo mode and battle mode are available.
