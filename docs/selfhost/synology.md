# MyPrepstock on Synology (and any Docker host)

Uses **Container Manager** (DSM 7.2 or later) on a Synology model that supports it: x86 models and
some 64-bit ARM models. Check that Container Manager is in your Package Center. The same
`compose.yaml` works with Docker Compose on any Linux server.

*The DSM menu names below come from DSM 7.2 and third-party guides; Synology's own pages could not
be checked when this was written. If a name differs on your NAS, follow Synology's help for
"Reverse Proxy" and "Certificate".*

## 1. Run the container

1. Install **Container Manager** from Package Center.
2. In File Station, create a folder, e.g. `docker/myprepstock`, and put
   [`compose.yaml`](../../selfhost/synology/compose.yaml) in it.
3. Container Manager → **Project** → **Create**: name `myprepstock`, path `docker/myprepstock`,
   source "Use existing docker-compose.yml". No web portal. **Done**.
4. The container starts and becomes *healthy*. It listens only on the NAS itself, port 7737.

## 2. HTTPS through the DSM reverse proxy

The app needs HTTPS ([why](README.md#https-is-required)). The simplest valid certificate is Let's
Encrypt for a name you control:

1. **A domain name.** A free Synology DDNS name (Control Panel → External Access → DDNS, e.g.
   `yourname.synology.me`) or your own domain. Use a name only for MyPrepstock, e.g.
   `prepstock.yourname.synology.me` (a wildcard certificate covers it) or your own subdomain.
2. **Certificate.** Control Panel → Security → **Certificate** → Add → Let's Encrypt, for that
   name. Let's Encrypt has to reach your NAS on port 80 while issuing and renewing.
3. **Reverse proxy.** Control Panel → Login Portal → Advanced → **Reverse Proxy** → Create:
   - Source: protocol **HTTPS**, hostname `prepstock.yourname.synology.me`, port **443**,
     HSTS on.
   - Destination: protocol **HTTP**, hostname `localhost`, port **7737**.
4. **Assign the certificate.** Certificate → **Settings**: pick the Let's Encrypt certificate for
   the reverse-proxy entry.
5. Open `https://prepstock.yourname.synology.me`. No certificate warning should appear.

**Only on the home network?** Without opening ports, give the name a local DNS entry (in your
router or DNS server) pointing to the NAS, and get the certificate through a DNS challenge in
another tool. A self-signed certificate also works if you install its certificate authority on
every device; DSM's built-in self-signed certificate is not trusted by phones.

## 3. Install the app on each device

Open the HTTPS address, then: iPhone **Share → Add to Home Screen**; Android Chrome **⋮ → Install
app**; Chrome or Edge on a computer, the install icon. Keep using the same address
([why](README.md#keep-the-same-address)).

## Updating

Container Manager doesn't update by itself. When a new version is released:

1. Replace `compose.yaml` with the new one from the release (it pins the new image), or edit the
   `image:` line.
2. Container Manager → Project → `myprepstock` → **Action → Build** (pulls the image and recreates
   the container).

Devices then show "Update ready" the next time the app is opened.

## Any other Docker host

```sh
docker compose -f compose.yaml up -d
```

Then put any HTTPS reverse proxy you already use (Caddy, Traefik, nginx) in front of
`127.0.0.1:7737`.
