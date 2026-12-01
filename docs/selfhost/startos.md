# MyPrepstock on StartOS

Needs **StartOS 0.4.1 or later**. The package is built with `@start9labs/start-sdk` 4.1.0.

## Install

1. Download `myprepstock_x86_64.s9pk` (Intel/AMD servers) or `myprepstock_aarch64.s9pk` (ARM
   servers) from the MyPrepstock GitHub Releases.
2. In the StartOS web interface: **Sideload**, then pick the file. StartOS warns that the package
   is not from a registry it knows; that is expected for a sideloaded package.
3. Start the service. It needs no configuration.

Once MyPrepstock is in the Start9 community registry, you can install and update it from there.

## HTTPS: trust your server's Root CA once on each device

StartOS serves the app over HTTPS on your home network, with a certificate signed by your server's
own Root CA. Phones and computers don't know that CA until you install it, and without it the app
can't work offline or use the camera ([why](README.md#https-is-required)).

1. Follow Start9's guide to **trust your server's Root CA** on each device (iPhone/iPad, Android,
   Mac, Windows, Linux).
2. In StartOS, open MyPrepstock's **Interfaces** and copy its LAN `https://….local` address.
3. Open that address on each device. No warning should appear.

## Install the app on each device

iPhone **Share → Add to Home Screen**; Android Chrome **⋮ → Install app**; Chrome or Edge on a
computer, the install icon. Use the **same address** on every device and keep using it
([why](README.md#keep-the-same-address)).

## Notes

- **Backups:** StartOS backups have nothing to save for MyPrepstock; your data is on each device.
  Use **Settings → Export and import** in the app.
- **Away from home:** the app works offline. To reach the server from outside, use StartOS's own
  remote access (a clearnet domain with Let's Encrypt, or a VPN). A Tor address works only in Tor
  Browser, which can't install the app.
- **Updates:** sideload the newer `.s9pk`; each device then shows "Update ready" in the app.
