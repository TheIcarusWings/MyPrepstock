// SPDX-License-Identifier: GPL-3.0-only
// Where this build is served from (ADR-0012 §5). The public build names its own host,
// app.myprepstock.com, in the privacy texts and fetches the Android label reader's files from it.
// A self-hosted build (`VITE_SELF_HOSTED=1`, set in selfhost/Dockerfile) names no MyPrepstock host
// at all: the texts say "this server" and every file comes from the page's own origin. The
// condition is resolved at build time, so the host string is not even in a self-hosted bundle
// (selfhost/test/smoke.sh checks it).

/** True in the self-hosted image (Umbrel, StartOS, Synology). */
export const SELF_HOSTED: boolean = import.meta.env.VITE_SELF_HOSTED === '1';

/** The public web app's host as the privacy texts name it; empty in a self-hosted build. */
export const APP_HOST: string = import.meta.env.VITE_SELF_HOSTED === '1' ? '' : 'app.myprepstock.com';
