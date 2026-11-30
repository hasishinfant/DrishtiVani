#!/usr/bin/env bash
# Joins the motion-graphics intro with the screen-recorded demo.
# Usage: bash brag-output/join.sh "path/to/Screen Recording.mov"
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
demo="$1"
intro="$here/intro.mp4"
poster="$here/brag.jpg"
out="$here/brag.mp4"
[ -f "$demo" ] || { echo "Demo recording not found: $demo" >&2; exit 1; }

intro_dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$intro")
xf=0.6
offset=$(python3 -c "print(round($intro_dur - $xf, 3))")

# Demo audio: use it if present (loudness-matched), otherwise silence.
if ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$demo" | grep -q .; then
  demo_audio="[1:a]aresample=44100,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11[da]"
else
  demo_dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$demo")
  demo_audio="anullsrc=r=44100:cl=stereo,atrim=0:$demo_dur[da]"
fi

# The demo sits in a framed window on the same warm-paper background (#fbf7ef) as the intro.
ffmpeg -v error -stats -y -i "$intro" -i "$demo" -loop 1 -t 0.04 -i "$poster" -filter_complex "
[1:v]fps=30,scale=1800:1000:force_original_aspect_ratio=decrease,pad=iw+4:ih+4:2:2:color=0xe2dacb,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0xfbf7ef,setsar=1,format=yuv420p[d];
[0:v]fps=30,setsar=1,format=yuv420p[i];
[i][d]xfade=transition=fade:duration=$xf:offset=$offset[v0];
[2:v]scale=1920:1080,setsar=1,format=yuv420p[p];
[v0][p]overlay=enable='lt(t,0.034)'[v];
[0:a]aresample=44100,aformat=channel_layouts=stereo[ia];
$demo_audio;
[ia][da]acrossfade=d=$xf[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -r 30 -c:a aac -b:a 192k -movflags +faststart "$out"

echo "Wrote $out ($(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out") s)"
