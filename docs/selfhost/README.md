# Running MyPrepstock on your own home server

MyPrepstock can be served from a home server on **Umbrel**, **StartOS** (Start9) or **Synology**.
Everyone in the household then opens it from that server and installs it to their phone or
computer, the same way as the web app at app.myprepstock.com.

| Platform | How to install | Guide |
|---|---|---|
| Umbrel (umbrelOS 2.0 or later) | MyPrepstock community app store; the official Umbrel App Store later | [umbrel.md](umbrel.md) |
| StartOS 0.4 | Sideload the `.s9pk` from GitHub Releases; the Start9 community registry later | [startos.md](startos.md) |
| Synology DSM 7.2 or later | Container Manager project (Docker Compose), behind the DSM reverse proxy | [synology.md](synology.md) |
| Any Docker host | `selfhost/synology/compose.yaml` works on any Docker Compose host | [synology.md](synology.md) |

## What the server does, and what it doesn't

- The server **only serves the app** (static files). It stores nothing about you or your
  household and keeps no access log.
- **Your inventory lives on each device**, in the browser that installed the app, as with the web
  app. The server holds no copy. Use **Settings → Export and import** to keep backup files.
- **No MyPrepstock server is involved.** The self-hosted app contacts nothing run by the project.
  The only outside requests are the ones you choose: product lookups on Open Food Facts when you
  scan a barcode (you can turn this off in Settings). Label reading uses language files served by
  your own server.
- No account, no analytics, no tracking.

## HTTPS is required

The app needs a **secure context** (HTTPS) for two things: working **offline** (service worker)
and the **camera** for barcode scanning. Over plain `http://` on your home network, both stop
working. Each platform gives HTTPS differently:

| Platform | HTTPS on the home network |
|---|---|
| Umbrel | umbrelOS 2.0 opens the app over HTTPS with a certificate from your Umbrel's own certificate authority. Install that authority once on each phone and computer. |
| StartOS | Every LAN address is HTTPS, signed by your server's Root CA. Trust the Root CA once on each phone and computer. |
| Synology | The DSM reverse proxy with a Let's Encrypt certificate for a domain you own (for example a free `synology.me` address). |

Clicking through the browser's certificate warning is not enough: browsers will not install the
app for offline use on a page with a certificate error.

## Keep the same address

Browsers keep data **per address** (scheme, host name and port). If you open the app at a
different address, for example the IP instead of `umbrel.local`, or a new port, it starts empty.
Your data is not lost; it is still at the old address. Pick one address, install from it on
every device, and export a backup before you change it.

## Updates

When a new version of the server package is installed, each device shows **"Update ready"** the
next time the app is opened while it can reach the server. Tap Reload to apply it. Nothing
reloads on its own, so no half-filled form is lost.

## Sync between devices

Sync is not built yet (planned for after version 1). When it ships, the self-hosted packages
will add a private relay on the same server, and devices that use it sync through your own
server, free, with no plan or account and nothing sent to a MyPrepstock server.
