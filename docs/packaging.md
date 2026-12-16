# Packaging downloads

Players download a file, unpack it and run the game. No installers, no administrator rights, nothing
written outside the game's folder except its own settings in the normal per-user place.

Every download includes a plain-text **How to play** file: controls (keyboard, mouse, gamepad, touch),
the goal, and how to play online if it can.

The site tells players how to get past the "unidentified developer" warnings on Mac and Windows, so
signing with a paid certificate is not required.

## mac: Apple Silicon, macOS 26 and 27

- A `.zip` holding one folder named after the game, containing the `.app` and `How to play.txt`:

  ```
  Moon-Miner-mac.zip
      Moon Miner/
          Moon Miner.app
          How to play.txt
  ```

- **arm64** (Apple Silicon). A universal binary is fine too.
- **Runs on macOS 26 and later:** build with `-mmacosx-version-min=26.0` (or `MACOSX_DEPLOYMENT_TARGET=26.0`),
  and make sure every library you bundle was built the same way. Libraries from Homebrew are usually built
  for the newest macOS only and will refuse to load on older ones; build them from source instead (for
  SDL3: CMake with `-DCMAKE_OSX_DEPLOYMENT_TARGET=26.0 -DCMAKE_OSX_ARCHITECTURES=arm64`). Check with
  `otool -l <binary> | grep -A3 LC_BUILD_VERSION` (look at `minos`) for the app and every `.dylib`.
- **Self-contained:** copy every non-system library into `Contents/Frameworks`, point the executable at it
  (`install_name_tool`, `@rpath` with `@executable_path/../Frameworks`), and check `otool -L` shows no
  `/opt/homebrew` or `/usr/local` paths.
- **Signed**, at least ad hoc: `codesign --force -s - "Moon Miner.app"` (sign bundled libraries first).
  Apple Silicon will not run unsigned code.
- Zip it with `ditto -c -k --norsrc --keepParent "Moon Miner" Moon-Miner-mac.zip`, which keeps the app's
  structure and symbolic links intact.
- Test it on a Mac that has never had your development tools or libraries installed, if you can.

## win: Windows 10 and 11, 64-bit

- A `.zip` holding one folder named after the game: the `.exe`, every DLL it needs, its data files and
  `How to play.txt`.
- x86-64. Link the C runtime statically or ship its DLLs (with MinGW: `-static-libgcc`, and
  `-static-libstdc++` for C++); don't rely on the player having a Visual C++ redistributable.
- Build a GUI program (`-mwindows`, or `/SUBSYSTEM:WINDOWS`) so no console window opens.
- An icon in the `.exe` is appreciated.
- Windows SmartScreen will warn on first run; the site explains "More info → Run anyway".
- Must run from any folder, including one with spaces in its path, without writing into its own folder
  (save settings under `%APPDATA%`).

## pico: Raspberry Pi Pico

- One `.uf2` file, dropped onto the Pico's RPI-RP2 drive (BOOTSEL held at power-up).
- Say in `release.notes` which Pico (RP2040 Pico, Pico W, Pico 2) and which display, buttons and sound
  hardware it expects, with a link to a wiring guide in your source repository.

## rx72n: Renesas RX72N Envision Kit

- One Motorola S-record `.mot` file, written with Renesas Flash Programmer through the board's on-board
  E2 Lite (SW1-2 off).
- It uses the kit's own display and touch screen; say in the notes if it needs anything else (a USB gamepad).

## Version numbers and file names

- Put the version in the release, not necessarily in the file names. The site stores each version in its
  own folder and keeps your zip names, with spaces turned into dashes. Firmware files are renamed
  `<id>-pico.uf2` and `<id>-rx72n.mot`.
- Never change a file once published under a version: publish a new version instead. Checksums are
  shown on the site and must keep matching.
