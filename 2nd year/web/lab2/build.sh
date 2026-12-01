#!/bin/sh
# Compile the server and pack it into lab2.jar (run from the server/ directory)
set -e
rm -rf out && mkdir out
javac -encoding UTF-8 -cp fastcgi-lib.jar -d out src/lab2/*.java
printf 'Main-Class: lab2.Main\nClass-Path: fastcgi-lib.jar\n' > out/manifest.txt
jar cfm lab2.jar out/manifest.txt -C out lab2
echo "built lab2.jar"
