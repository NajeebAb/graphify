#!/bin/bash
# all ten photos for both times of day; whatever exists is kept, so this can be stopped and started again. The pages' small pictures are cut from these.
cd "$(dirname "$0")"; mkdir -p full
ALL=kitchen,tv,living,closet,hall,dining,cook,island,vanity,wardrobe
pano(){ venv/bin/python pano.py -- $1 $2 $3 full $ALL t=.03,band=62/66,caps=2048 2>&1 | grep --line-buffered -E "PANO|Error|line "; }
pano day 6144 12

pano evening 5120 14
echo BATCH DONE
