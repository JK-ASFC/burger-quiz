#!/bin/sh
# Copie le site dans le programme, puis fabrique les versions Windows, Mac et Linux dans local/dist.
set -eu
cd "$(dirname "$0")"
rm -rf site dist && mkdir site dist
(cd .. && git ls-files -z | grep -zvE '^(local|supabase|scripts|banque|\.github)/|\.bat$|\.md$|^\.' | xargs -0 cp --parents -t local/site)
[ "${1:-}" = "site" ] && exit 0
build() { CGO_ENABLED=0 GOOS=$1 GOARCH=$2 go build -trimpath -ldflags "-s -w" -o "dist/$3" .; }
build windows amd64 BurgerQuiz.exe
build darwin arm64 BurgerQuiz-Mac
build darwin amd64 BurgerQuiz-Mac-Intel
build linux amd64 BurgerQuiz-Linux
# Un zip garde le droit d'exécution, qu'un téléchargement simple ferait perdre sur Mac
(cd dist && for f in BurgerQuiz-Mac BurgerQuiz-Mac-Intel BurgerQuiz-Linux; do zip -qm "$f.zip" "$f"; done)
ls -la dist
