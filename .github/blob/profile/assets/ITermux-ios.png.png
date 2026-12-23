<p align="center">
  <img src="assets/ITermux-ios.png.png" alt="ITermux — iOS Terminal, SSH and SFTP" width="560">
</p>

<p align="center">
  <img src="assets/itermux-app-icon.svg" alt="ITermux app icon" width="160">
</p>

# ITermux

ITermux is a native iOS terminal app with a hybrid architecture: a sandboxed offline local command runtime, with secure remote SSH access under active development.

> Current milestone: v0.2 SSH runtime foundations. SwiftTerm rendering, password-based Citadel SSH, host-key fingerprint pinning, SFTP adapter foundations and the Xcode AppIcon asset catalog are present on the feature branch. Interactive iOS PTY, real-server SFTP verification and physical-device validation remain incomplete. The Connections screen now collects SSH credentials, stores the password in device-only Keychain, and displays first-use or changed-host fingerprint challenges for explicit confirmation. The latest AppIcon changes are awaiting GitHub Actions verification.

## v0.1 features
- SwiftUI iOS app with Terminal, Files, Connections and Settings tabs.
- Local built-in command interpreter: help, pwd, ls, cd, mkdir, touch, cat, echo, cp, mv, rm, clear.
- Local file operations confined to the app's ITermux documents directory.
- Command history navigation, bounded terminal scrollback and error output.
- Swift Package core with XCTest source.

## Open the app
1. Open `ITermux.xcodeproj` in Xcode 16 or later.
2. Select the `ITermux` scheme and an iOS 17+ simulator or connected iPhone.
3. Choose a valid signing team for a physical device.
4. Build and run.

The app uses a local Swift package at the repository root (`Package.swift`). The local runtime works without an SSH server or backend.

## Run core tests
From a Mac with Swift 6 toolchain:

```bash
swift test
```

## Local command examples
```sh
help
pwd
mkdir notes
touch notes/todo.txt
ls notes
cat notes/todo.txt
echo hello ITermux
```

Absolute-looking paths are interpreted relative to the ITermux sandbox root. Path traversal outside that root is rejected. The local interpreter is intentionally not a POSIX shell: no pipes, redirection, shell expansion, package manager, Linux kernel, root access or arbitrary executable launching.

## Branding assets
- [App icon (SVG)](assets/branding/itermux-app-icon.svg)
- Xcode AppIcon asset catalog: `ITermux/Assets.xcassets/AppIcon.appiconset`
- [Wordmark (SVG)](assets/branding/itermux-wordmark.svg)

## Architecture
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/MVP_PLAN.md](docs/MVP_PLAN.md) and [docs/SECURITY.md](docs/SECURITY.md). SSH authentication, host-key verification and the fingerprint confirmation UI are present on the feature branch. The iOS PTY channel adapter, end-to-end SSH/SFTP tests and physical iPhone validation remain in progress. See [iOS PTY implementation path](docs/ios-pty-implementation.md).

## License
See [LICENSE](LICENSE). Third-party dependency licenses and attribution must be reviewed before adding dependencies.
