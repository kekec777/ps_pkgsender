<div align="center">

# 🎮 PKGsender

### All-in-one PS5 Game Library & Console Manager

[![Release](https://img.shields.io/github/v/release/kekec777/ps_pkgsender?style=for-the-badge)](https://github.com/kekec777/ps_pkgsender/releases/latest)
![Platform](https://img.shields.io/badge/Console-PlayStation%205-003791?style=for-the-badge&logo=playstation)
![Docker](https://img.shields.io/badge/Docker-Supported-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=node.js&logoColor=white)

[![Stars](https://img.shields.io/github/stars/kekec777/ps_pkgsender)](https://github.com/kekec777/ps_pkgsender/stargazers)
[![Issues](https://img.shields.io/github/issues/kekec777/ps_pkgsender)](https://github.com/kekec777/ps_pkgsender/issues)
![Last commit](https://img.shields.io/github/last-commit/kekec777/ps_pkgsender)

A self-hosted web interface for managing your PlayStation 5 game
libraries, packages, homebrew applications, payloads, emulators
and game transfers from a single dashboard.

[Features](#-features) ·
[Installation](#-installation) ·
[Configuration](#-configuration) ·
[Troubleshooting](#-troubleshooting) ·
[Releases](https://github.com/kekec777/ps_pkgsender/releases)

</div>

---

## 📖 Overview

PKGsender combines game library management, package installation,
file transfers, cover management, homebrew synchronization,
payload management and emulator tools into one Docker-based
application.

The integrated PS5Upload engine handles supported PS5 transfers
and package installation operations.

> [!IMPORTANT]
> PlayStation 5 is the only supported target console.
> The PS4 library is intended for compatible PS4 games on PS5.
> Direct package sending to a standalone PS4 console is no longer
> supported.

## 🎮 Supported game libraries

All game libraries are managed for use with PlayStation 5.

| Library | Description |
| --- | --- |
| Retro | PS1, PS2, PSP and other supported RetroArch systems |
| PS3 | PS3 game library management |
| PS4 | Compatible PS4 packages for PS5 |
| PS5 | Native PS5 packages |
| Nintendo Switch | ProsperoEden game library |

PS2 games are part of the Retro library and run through
the RetroArch application installed on the PS5.

Game compatibility depends on the installed emulator,
console software and supported game formats.

## ✨ Features

### Game library management

- Dedicated PS3, PS4, PS5, Retro and Nintendo Switch libraries.
- Game inventory management.
- Platform-specific game titles.
- PS3 game grouping.
- Game search and filtering.
- Folder-based game collections.
- Cover artwork and thumbnails.
- Configurable library paths.
- Local and remote game management where supported.
- Storage information.
- Centralized send queue.

### PS5 package management

- Browse local PS4 and PS5 package collections.
- Send compatible packages to your PS5.
- Integrated PS5Upload engine.
- Package installation queue.
- Configurable queue delay.
- PS5 connection settings.
- PS5Upload engine update management.

### Cover management

- Automatic missing cover discovery.
- Cover selection and management.
- Game artwork and thumbnails.
- Optional SteamGridDB integration.
- Libretro cover integration.
- Live cover download debugging.
- Manual library refresh when new covers become available.

### Homebrew manager

- Upload homebrew ZIP archives.
- Extract and deploy homebrew applications.
- EXFAT homebrew ZIP upload support.
- Manage locally stored homebrew while the PS5 is offline.
- Synchronize homebrew applications to PS5.
- Synchronize applications from PS5 to the server.
- Synchronize individual applications or all applications.
- Configure upstream update sources.
- Check for and download available updates.
- Manage local and remote homebrew files.

### Payload & ELF manager

- Manage `.elf`, `.bin` and `.payload` files.
- Send payloads to a running PS5 ELF loader.
- Synchronize payloads to PS5 Payload Manager.
- Import payloads from PS5 to the server.
- Configure upstream payload update sources.
- Check for and apply available payload updates.
- Support for Payload Manager local payload metadata.

### Emulator libraries

- PS3 game library management.
- PS2 game management through RetroArch.
- PS1, PS2 and PSP game library management through RetroArch.
- RetroArch ROM library management.
- Nintendo Switch library management through ProsperoEden.
- Supported emulator file uploads and remote file management.
- Configurable game destinations.

### Web interface

- Modern responsive dashboard.
- Sidebar navigation.
- Custom themes.
- Dedicated game library pages.
- Centralized PS5 management tools.
- Integrated PS5Upload web interface.
- Links to supported PS5 companion tools.

## 🆕 What's new in v2.10.0

- Select multiple games in List or Grid and queue them together. PS4 and PS5 use **Install selected**. Retro, PS3 and Switch use **Transfer selected**.
- Use **Install all** on a grouped PS4 or PS5 title in List view to review the base, updates and DLC. Choose the whole set, just the base, or just the extras.
- Configure **Settings → Add scan path** in each library. Give each path a system name and comma-separated extensions. The most specific ROM folder takes precedence. Transfer folders remain separate.
- Select multiple games in **On PS5** and review their paths before deleting them. The batch stops if a removal cannot be verified.
- Edit all four default shortcuts or add your own in **Links → Settings**. Use `{ps5}` in a URL to follow the shared console address.
- Manage sources and updates directly in **Payloads & ELF → Library**. Homebrew release selection now supports ZIP and PKG files. ZIP updates refresh the local app folder. PKG files download to your browser.

Back up `src/.library-paths.json`, `src/.ps5-address` and `src/.service-links.json` if present before upgrading. Existing scan paths load automatically. Keep the backup if you plan to roll back after saving new scan settings.

See the [latest release](https://github.com/kekec777/ps_pkgsender/releases/latest)
for release information.

## 🖥️ Web pages

| Route | Description |
| --- | --- |
| `/` | Main dashboard |
| `/ps4` | PS4 package library for PS5 |
| `/ps5` | PS5 package library |
| `/ps5/ps3` | PS3 game library |
| `/ps5/retro` | PS1, PS2, PSP and other RetroArch libraries |
| `/ps5/nintendoswitch` | Nintendo Switch library |
| `/ps5/retro/console` | Remote Retro game management |
| `/ps5/nintendoswitch/console` | Remote Switch game management |
| `/ps5/homebrew` | Homebrew application manager |
| `/ps5/payloads` | Payload and ELF manager |
| `/ps5/tools` | PS5 console tools |
| `/ps5/links` | PS5 companion tool links |
| `/ps5upload` | Integrated PS5Upload web interface |

## 📋 Requirements

- Docker.
- Docker Compose.
- A compatible PlayStation 5 reachable on your local network.
- A compatible PS5Upload engine and PS5 helper.
- A running ELF loader when sending payloads.
- Local directories containing your own game backups,
  packages, homebrew and emulator files.
- Appropriate emulators installed on the PS5 when required.

A standalone PS4 console is not required or supported.

## 🌐 Network ports

| Port | Location | Purpose |
| --- | --- | --- |
| `7777/TCP` | PKGsender container | Main web interface |
| `19113/TCP` | PKGsender host/container | PS5Upload engine and web interface |
| `9120/TCP` | PS5 | PS5Upload helper connection |
| `9021/TCP` | PS5 | ELF loader |
| `8084/TCP` | PS5 | Payload Manager, optional |

Current PS5Upload versions use port `9120` rather than the
older `9113/9114` helper ports.

See the upstream
[PS5Upload documentation](https://github.com/phantomptr/ps5upload)
for additional information.

## 🐳 Installation

### 1. Clone the repository

```bash
git clone https://github.com/kekec777/ps_pkgsender.git
cd ps_pkgsender
```

The repository includes the Dockerfile and startup script
for the integrated PS5Upload engine.

### 2. Docker Compose

Create a `compose.yml` file inside the cloned repository.

Replace the example host paths with your own directories.

```yaml
services:
  pkgsender:
    build:
      context: .
    image: pkgsender:latest
    container_name: pkgsender
    restart: unless-stopped

    env_file:
      - ./pkgsender.env

    ports:
      - "7777:7777"
      - "19113:19113"

    volumes:
      - /path/to/PS1/Games:/pkg_sender/PS1Games
      - /path/to/PS2/Games:/pkg_sender/PS2Games
      - /path/to/PS3/Games:/pkg_sender/PS3Games
      - /path/to/PS4/Games:/pkg_sender/PS4Games
      - /path/to/PS5/Games:/pkg_sender/PS5Games
      - /path/to/PSP/Games:/pkg_sender/PSPGames
      - /path/to/Retro/ROMS:/pkg_sender/Retro
      - /path/to/Switch/Games:/pkg_sender/SwitchGames
      - /path/to/Payloads:/pkg_sender/src/public/ps5-payloads
      - /path/to/Homebrew:/pkg_sender/src/public/ps5-homebrew
      - ./src:/pkg_sender/src
```

The example uses Docker bridge networking and published ports.

Advanced users can adapt the configuration to their own
macvlan or custom Docker networks.

The source bind mount also allows local library configuration
stored under `src` to survive container recreation.

## ⚙️ Configuration

Create a `pkgsender.env` file alongside `compose.yml`.

Replace the example IP addresses with your own network information.

```dotenv
# ==========================================
# APPLICATION
# ==========================================

PORT=7777
LOCALIP=192.168.1.50
PUBLIC_BASE_URL=http://192.168.1.50:7777

# ==========================================
# GAME LIBRARIES
# ==========================================

PKG_DIR=/pkg_sender/PS4Games
STATIC_FILES=/pkg_sender/PS4Games

PS1_GAME_DIR=/pkg_sender/PS1Games
PS2_GAME_DIR=/pkg_sender/PS2Games
PS3_GAME_DIR=/pkg_sender/PS3Games
PS4_PKG_DIR=/pkg_sender/PS4Games
PS5_PKG_DIR=/pkg_sender/PS5Games
PSP_GAME_DIR=/pkg_sender/PSPGames

RETRO_GAME_DIR=/pkg_sender/Retro
SWITCH_GAME_DIR=/pkg_sender/SwitchGames

# ==========================================
# PS5 CONNECTION
# ==========================================

PS5IP=192.168.1.70
PS5_ADDR=192.168.1.70
PS5_ELF_PORT=9021

# ==========================================
# PS5UPLOAD ENGINE
# ==========================================

PS5_INSTALL_MODE=ps5upload
PS5UPLOAD_RUNTIME_PORT=9120
PS5UPLOAD_WEB_PORT=19113
PS5UPLOAD_WEB_URL=http://192.168.1.50:19113
PS5UPLOAD_INTERNAL_URL=http://127.0.0.1:19113
PS5UPLOAD_PKG_HOST_IP=192.168.1.50
PS5UPLOAD_ALLOW_IP=192.168.1.0/24

# ==========================================
# SEND QUEUE
# ==========================================

INSTALL_QUEUE_DELAY_MS=5000

# ==========================================
# PAYLOAD MANAGER
# ==========================================

PS5_PAYLOAD_DIR=/pkg_sender/src/public/ps5-payloads
PS5_PAYLOAD_MANAGER_PORT=8084
PS5_PAYLOAD_MANAGER_REMOTE_DIR=/data/pldmgr/payloads
PS5_PAYLOAD_MANAGER_AUTO_SYNC=true

# ==========================================
# HOMEBREW
# ==========================================

PS5_HOMEBREW_DIR=/pkg_sender/src/public/ps5-homebrew
PS5_HOMEBREW_DEPLOY_METHOD=ps5upload
PS5_HOMEBREW_REMOTE_ROOT=/data/homebrew

# ==========================================
# RETROARCH
# ==========================================

RETRO_REMOTE_ROOT=/data/homebrew/PPSA99169/ROMS

# ==========================================
# NINTENDO SWITCH / PROSPEROEDEN
# ==========================================

SWITCH_GAME_REMOTE_ROOT=/data/prosperoeden/roms
PROSPEROEDEN_ROOT=/data/prosperoeden

# ==========================================
# OPTIONAL COVER PROVIDERS
# ==========================================

# COVER_STEAMGRIDDB_API_KEY=
# COVER_LIBRETRO_ENABLED=true
```

`PS5_ADDR` must contain the console IP address without a port.

The PS5Upload helper port is configured separately through
`PS5UPLOAD_RUNTIME_PORT`.

Additional upload limits, supported file extensions, cover
providers and connection settings can be configured through
environment variables.

### Build and start

```bash
docker compose build --pull pkgsender
docker compose up -d --force-recreate pkgsender
docker logs -f pkgsender
```

### Open the web interfaces

| Application | Address |
| --- | --- |
| PKGsender | `http://SERVER_IP:7777` |
| PS5Upload | `http://SERVER_IP:19113` |

Replace `SERVER_IP` with your Docker host or container IP address.

## 📂 Game library paths

PKGsender separates local server libraries from remote
game locations on the PS5.

### Local library paths

| Library | Container directory |
| --- | --- |
| PS1 | `/pkg_sender/PS1Games` |
| PS2 | `/pkg_sender/PS2Games` |
| PS3 | `/pkg_sender/PS3Games` |
| PS4 | `/pkg_sender/PS4Games` |
| PS5 | `/pkg_sender/PS5Games` |
| PSP | `/pkg_sender/PSPGames` |
| Retro | `/pkg_sender/Retro` |
| Switch | `/pkg_sender/SwitchGames` |

### Remote destinations

| Library | PS5 destination |
| --- | --- |
| PS4 / PS5 | Managed by the package installer |
| PS3 | Configured PS3 library path |
| PS2 | `/data/homebrew/PPSA99169/ROMS/ps2` |
| PS1 | `/data/homebrew/PPSA99169/ROMS/psx` |
| Retro | `/data/homebrew/PPSA99169/ROMS/<SYSTEM>` |
| Switch | `/data/prosperoeden/roms` |
| Homebrew | `/data/homebrew/<APP_FOLDER>` |
| Local payloads | `/data/pldmgr/payloads/local` |

Remote paths may vary depending on your installed homebrew
and emulator configuration.

### Configurable library paths

Library paths can be configured through the web interface.

PS4 and PS5 libraries support multiple remote scan paths,
including locations such as:

```text
/user/app
/mnt/ext1/user/app
```

Other libraries can use dedicated folders, for example:

```text
/data/emulator/games
/mnt/usb0/library/games
```

Each emulator library should have its own dedicated directory.

The local library configuration is saved in:

```text
src/.library-paths.json
```

This file is specific to your installation and should not
be committed to GitHub.

### Retro folder structure

The Retro library includes PS1, PS2, PSP and other supported RetroArch systems.

Retro uploads preserve the top-level source system folder.

Example:

```text
Source:
/pkg_sender/Retro/GEN/Game.zip

Destination:
/data/homebrew/PPSA99169/ROMS/GEN/Game.zip
```

For disc-based games containing multiple files, keep all
referenced files together.

Game formats must be compatible with the selected emulator.

## 📦 Package management

The PS4 and PS5 libraries are designed to send compatible
packages to the PS5 through the configured installation engine.

The send queue allows multiple supported operations to be
managed from the web interface.

The PS4 library does not provide direct package installation
to a standalone PlayStation 4 console.

## 🏠 Homebrew management

Open `/ps5/homebrew` to manage homebrew applications.

Supported operations include:

- Upload homebrew ZIP archives.
- Deploy applications to PS5.
- Upload supported EXFAT archives.
- Synchronize local applications to PS5.
- Synchronize remote applications back to the server.
- Synchronize all supported applications.
- Configure update sources.
- Check for and download updates.
- Manage local and remote application files.

The standard remote homebrew directory is:

```text
/data/homebrew
```

## 🧩 Payload management

Open `/ps5/payloads` to manage payload files.

Supported extensions include:

```text
.elf
.bin
.payload
```

Payloads can be sent to a running ELF loader or synchronized
with the supported PS5 Payload Manager.

Locally installed Payload Manager files use:

```text
/data/pldmgr/payloads/local
```

The Payload Manager root remains:

```text
/data/pldmgr/payloads
```

Supported synchronization operations also handle the local
payload metadata required by Payload Manager.

Payload update sources can be configured through the
management interface.

## 🔄 PS5Upload engine

PKGsender integrates the upstream PS5Upload engine.

The integrated web interface is available through:

```text
http://SERVER_IP:19113
```

The application also provides engine update management.

Engine and PS5 helper versions must be compatible.

See the upstream
[PS5Upload project](https://github.com/phantomptr/ps5upload)
for additional documentation.

## ⬆️ Updating PKGsender

Before updating, back up your environment configuration,
local library settings and any application data.

From the cloned repository:

```bash
git pull --ff-only
docker compose build --pull pkgsender
docker compose up -d --no-deps --force-recreate pkgsender
```

Check the container logs:

```bash
docker logs --tail 100 pkgsender
```

See all available versions on the
[GitHub releases page](https://github.com/kekec777/ps_pkgsender/releases).

## 🔧 Troubleshooting

### PS5Upload works, but transfers fail

- Check that the PS5 helper is running.
- Verify that port `9120` is reachable.
- Verify the configured PS5 IP address.
- Check that the engine and helper versions are compatible.
- Verify that the PS5 can reach the configured package host.

### PS5 helper unavailable after reboot

Ensure the ELF loader is running on port `9021`.

Use the PS5Upload Connection page to check or send the
compatible helper again.

### Games are missing from the library

- Check the Docker volume mappings.
- Verify the configured library directory.
- Check file permissions.
- Verify that the game format is supported.
- Check the container logs for scanning errors.

### Library settings cannot be saved

Verify that the application can write to:

```text
/pkg_sender/src
```

The local configuration file must be writable and should
persist between container recreations.

### Docker rebuild fails

Verify that the repository contains valid, non-empty
`Dockerfile` and `docker-entrypoint.sh` files.

### UI changes are not visible

If the source directory is bind-mounted, verify that the
correct host files have been updated.

Restart the container and hard-refresh your browser.

### Check the integrated engine

```bash
docker exec pkgsender sh -lc '
  node --check /pkg_sender/src/app.js

  echo "PS5Upload engine:"
  curl -sS http://127.0.0.1:19113/api/version
  echo

  PS5="${PS5_ADDR:-$PS5IP}"

  echo "PS5Upload helper:"
  nc -z -w2 "$PS5" 9120 &&
    echo "Reachable" || echo "Unavailable"

  echo "ELF loader:"
  nc -z -w2 "$PS5" 9021 &&
    echo "Reachable" || echo "Unavailable"
'
```

For upstream troubleshooting, see the
[PS5Upload FAQ](https://github.com/phantomptr/ps5upload/blob/main/FAQ.md).

## 🔒 Security and legal use

> [!WARNING]
> PKGsender is intended for trusted private networks.
> Do not expose PKGsender or the integrated PS5Upload API
> directly to the public internet.

- Restrict access to trusted devices.
- Protect your local environment configuration.
- Do not commit credentials, API keys or private server settings.
- Do not commit local library configuration.
- Only use software and files you are authorized to use.
- Back up important data before deleting remote files.

This repository does not distribute commercial games,
ROM collections, BIOS images, console keys, firmware
or copyrighted commercial packages.

## 🤝 Related projects

PKGsender integrates with and depends on work from
the PlayStation homebrew community.

- [PS5Upload](https://github.com/phantomptr/ps5upload)
  — PS5 transfers, package installation and filesystem operations.

- [RetroArch](https://www.retroarch.com/)
  — Retro game emulation frontend.

- [Libretro](https://www.libretro.com/)
  — Emulator ecosystem and game metadata resources.

- [SteamGridDB](https://www.steamgriddb.com/)
  — Community game artwork.

## 🐛 Issues and feature requests

Report bugs or request features through
[GitHub Issues](https://github.com/kekec777/ps_pkgsender/issues).

When reporting a problem, include the PKGsender version,
relevant container logs and a description of the issue.

Remove passwords, tokens and other private information
before posting logs.

---

<div align="center">

### Made for the PlayStation 5 community

⭐ If you find PKGsender useful, consider starring the repository.

PKGsender is an independent community project and is not
affiliated with Sony, Nintendo or the projects it integrates with.

</div>
