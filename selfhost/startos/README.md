<p align="center">
  <img src="icon.svg" alt="MyPrepstock Logo" width="21%">
</p>

# MyPrepstock on StartOS

> Everything not listed in this document should behave the same as upstream MyPrepstock.
> If a feature, setting, or behavior is not mentioned here, the upstream
> documentation is accurate and fully applicable — see the Documentation section of
> `instructions.md` for links.

MyPrepstock is an offline-first household emergency supplies app, distributed as a web app (PWA).
This package serves the same self-hosted image used for Umbrel and Synology: the built app as
static files behind unprivileged nginx. Upstream repository:
<https://github.com/TheIcarusWings/MyPrepstock>.

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

The package runs the upstream self-hosted image unmodified, built from `selfhost/Dockerfile` in
the upstream repository and published to GitHub Container Registry.

| Item          | Value                                                                  |
| ------------- | ---------------------------------------------------------------------- |
| Image source  | `ghcr.io/theicaruswings/myprepstock`, upstream, unmodified             |
| Architectures | x86_64, aarch64                                                        |
| Entrypoint    | The image's own command (`nginx -g 'daemon off;'`), run as uid 101     |
| Subcontainers | `myprepstock-sub`: the nginx daemon serving the app                    |

nginx listens on port 8080 inside the container, keeps no access log, and writes only to `/tmp`
(pid and temporary files).

## Volume and Data Layout

The package declares no volumes and mounts nothing: the server stores no user data.

Each household's inventory lives in the browser of each device that installed the app
(IndexedDB), scoped to the exact address it was opened at. Nothing about the household reaches
or stays on the server.

## File Models

None. The package writes no configuration files; the nginx configuration is baked into the
image and is not meant to be edited.

## Dependencies

None.

## Network Access and Interfaces

One HTTP binding on container port 8080, exported as a single interface.

| Interface id | Type | Port | Protocol | Purpose                                     |
| ------------ | ---- | ---- | -------- | ------------------------------------------- |
| `ui`         | `ui` | 8080 | HTTP     | The MyPrepstock app (HTML, JS, wasm, icons) |

The app requires a secure context (service worker for offline use, camera for barcode
scanning), so it must be opened over an HTTPS address whose certificate the device trusts: a LAN
address signed by the server's Root CA, or a clearnet domain. Plain HTTP addresses load the page
but the app cannot install or scan.

The server makes no outbound connections. The app itself, in the user's browser, may contact Open
Food Facts for barcode lookups (user-controlled, can be switched off in the app); no request goes
to any server run by the MyPrepstock project.

## Installation and First-Run Flow

Installation needs no configuration: there is no setup wizard, credential or account on the
server side. All setup happens inside the app, per device, on first open.

Ordering constraint for users: trust the Root CA before installing the app on a device, and pick
one address and keep it, because browser storage is per address.

## Actions

None.

## Tasks

None. The service is never held on a prompt, and its ordinary controls are always available.

## Health Checks

One readiness check, **Web Interface** (on the `primary` daemon), fetches
`http://127.0.0.1:8080/healthz` inside the service and passes on any HTTP response; nginx answers
`200 ok` there.

A failure means nginx is not accepting connections. nginx starts in well under a second, so a
failure that persists points to a fault rather than a slow start: check the service logs for an
nginx error (for example a failed write to `/tmp`) and restart the service.

## Backups and Restore

The backup strategy is empty: no volume is declared, so a StartOS backup of this service holds
only the package itself, and a restore reinstalls it with no data to bring back.

Household data is not in StartOS backups because it never reaches the server. Users keep it with
the app's own backup file (JSON, under **Settings**, **Export and import**) and restore it by
importing that file in the app.

## Limitations and Differences

1. The server keeps no copy of any inventory. Losing or resetting a device's browser data loses
   that device's inventory unless the user exported a backup file.
2. Data does not follow the user between addresses: opening the app at another address (LAN IP
   instead of `.local`, another port, a domain) starts an empty app in that browser.
3. Sync between devices is not available (it is not built upstream yet).
4. The app works only over HTTPS with a trusted certificate; an untrusted Root CA prevents
   installing the app and using the camera.

---

## Quick Reference for AI Consumers

```yaml
package_id: myprepstock
image: ghcr.io/theicaruswings/myprepstock
architectures: [x86_64, aarch64]
subcontainers: [myprepstock-sub]
volumes: {}
file_models: []
startos_managed_env_vars: []
dependencies: none
interfaces:
  ui: { type: ui, port: 8080 }
actions: []
tasks: []
health_checks:
  - primary
```
