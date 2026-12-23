#!/bin/sh
# Export launcher variants from the opaque 1024px llumi master with ImageMagick.
set -eu
cd "$(dirname "$0")/../assets"
convert icon.png -resize 48x48 -strip PNG24:favicon.png
convert -size 1024x1024 xc:'#03051B' -strip PNG24:android-icon-background.png
# Leave Android's outer mask and parallax area clear. Use a soft alpha cutoff for the navy field.
convert icon.png -resize 790x790 -gravity center -background '#03051B' -extent 1024x1024 \
  \( +clone -colorspace Gray -level 5%,9% \) -alpha off -compose CopyOpacity -composite \
  -strip PNG32:android-icon-foreground.png
convert android-icon-foreground.png -channel RGB -evaluate set 100% +channel -strip PNG32:android-icon-monochrome.png
cp android-icon-foreground.png splash-icon.png
