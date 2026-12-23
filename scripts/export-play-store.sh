#!/bin/sh
# Offline exports. Requires Inkscape, Open Sans, Fontconfig and ImageMagick 7.
set -eu
cd "$(dirname "$0")/.."
dest=docs/storefront/play
cmp assets/icon.png docs/storefront/brand/llumi-icon.png
fc-match -f '%{family}' 'Open Sans' | grep -q 'Open Sans'
inkscape "$dest/feature.svg" --export-filename="$dest/feature.png" --export-png-color-mode=RGB_8
magick assets/icon.png -resize 512x512 -strip PNG32:"$dest/icon.png"
test "$(magick identify -format '%wx%h:%[png:IHDR.color-type-orig]' "$dest/feature.png")" = '1024x500:2'
test "$(magick identify -format '%wx%h:%[png:IHDR.color-type-orig]' "$dest/icon.png")" = '512x512:6'
test "$(wc -c <"$dest/icon.png")" -le 1048576
