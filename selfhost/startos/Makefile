# SPDX-License-Identifier: GPL-3.0-only
# MyPrepstock StartOS package. Build logic comes from the SDK's s9pk.mk.
ARCHES := x86 arm

# The package LICENSE is the repository's own licence text: GPL-3.0-only plus the app store
# additional permission. It is generated here, before s9pk.mk lists the build ingredients,
# so the repository keeps a single copy of each file. icon.svg is a symlink to ../assets.
$(shell { cat ../../LICENSE; printf '\n\n'; cat ../../LICENSE-APPSTORE-EXCEPTION.md; } > LICENSE)

# overrides to s9pk.mk must precede the include statement
include node_modules/@start9labs/start-sdk/s9pk.mk
