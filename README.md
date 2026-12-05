# ASCII Christmas Tree — Dynamic Island iOS App

A minimal, festive iOS application that displays a glowing **ASCII Christmas tree** inside Apple's **Dynamic Island** and on the **Lock Screen** using **ActivityKit** and **WidgetKit Live Activities**, paired with a **React Native (TypeScript + Expo)** control interface.

```text
       ★
      /o\
     /***\
    /o***\
   /**+**o\
  /*o****+*\
      |||
```

---

## Features

### Main React Native Application
- **Minimal Christmas UI** with live colorized, monospaced ASCII tree preview and subtle glow.
- **Live Activity Lifecycle Controls**: Start, restart, stop, and manually advance twinkle frames in the Dynamic Island.
- **5 Tree Designs**: *Classic Pine*, *Tiered Spruce*, *Nordic Minimal*, *Alpine Fir*, and *Pocket Cedar*.
- **5 Color Palettes**: *Evergreen*, *Winter Frost*, *Crimson Hearth*, *Candlelight Gold*, and *Polar Aurora*.
- **4 ASCII Character Styles**: *Classic* (`*` / `o` / `★`), *Starlight* (`✦` / `✧` / `✶`), *Retro ASCII* (pure 7-bit ASCII `#` / `@` / `*`), and *Minimal* (`^` / `°` / `✦`).
- **Effects Controls**: Toggle twinkling lights, toggle snowfall margins (plus smooth in-app drifting snow), and pick a festive Live Activity caption.
- **Interactive Dynamic Island Previews**: Switch live between **Compact**, **Expanded**, **Minimal**, and **Lock Screen** layout previews inside the app.
- **Local Preference Persistence**: Automatically saves your selected tree design, theme, character style, caption, and toggles via `AsyncStorage`.

### Native Swift Dynamic Island & Live Activities (`ChristmasTreeWidgetExtension`)
- **Compact Leading**: Miniature glowing stacked ASCII tree glyph (`★` over `/o\`).
- **Compact Trailing**: Twinkling star/snowfall accent synced to the current frame.
- **Minimal**: Recognizable glowing miniature ASCII tree icon.
- **Expanded**: Full colorized monospaced ASCII Christmas tree with design header, effect badge, and festive caption.
- **Lock Screen Banner**: Dark winter gradient card with the full ASCII tree, design title, caption, and ASCII garland.
- **Monospaced Alignment**: Uses `.system(..., design: .monospaced)` and per-character color highlighting so every branch, ornament, and star stays cleanly aligned across Dynamic Island device widths.

---

## Technology Stack & Pinned Versions

| Layer | Technology | Pinned Version |
| --- | --- | --- |
| UI Framework | React Native / React | `0.81.5` / `19.1.0` |
| Toolchain & Prebuild | Expo SDK (`expo`, `expo-build-properties`) | `54.0.38` / `1.0.10` |
| Language | TypeScript | `5.9.2` |
| Local Storage | `@react-native-async-storage/async-storage` | `2.2.0` |
| Native Bridge | Swift + Objective-C (`RCT_EXTERN_MODULE`) | Swift `5.0` |
| Dynamic Island / Live Activity | SwiftUI + ActivityKit + WidgetKit | iOS `16.2+` |
| Cloud Build | GitHub Actions (`macos-15` / Xcode 16.4) | Node.js `22` |

---

## Project Structure

```text
ascii-christmas-tree/
├── App.tsx                                    # Main React Native screen & restrained ActivityKit sync
├── index.ts                                   # Expo entry point
├── app.json                                   # Expo configuration, iOS Live Activities & plugins
├── package.json                               # Pinned dependencies & scripts
├── plugins/
│   └── withDynamicIslandWidget.js             # Expo Config Plugin wiring native bridge & Widget Extension
├── native/ios/
│   ├── Shared/
│   │   └── TreeActivityAttributes.swift       # ActivityAttributes shared across host app & widget
│   ├── MainApp/
│   │   ├── TreeLiveActivityModule.swift       # ActivityKit start/update/end native module
│   │   └── TreeLiveActivityModule.m           # React Native Objective-C bridge declarations
│   └── WidgetExtension/
│       ├── ChristmasTreeLiveActivity.swift    # SwiftUI ActivityConfiguration & DynamicIsland UI
│       ├── ChristmasTreeWidgetBundle.swift    # @main WidgetBundle entry point
│       ├── Info.plist                         # WidgetKit extension configuration
│       └── ChristmasTreeWidgetExtension.entitlements
├── src/
│   ├── components/
│   │   ├── AsciiTreeView.tsx                  # Colorized monospaced ASCII tree component
│   │   ├── DynamicIslandPreview.tsx           # Compact / Minimal / Expanded / Lock Screen previewer
│   │   └── SnowOverlay.tsx                    # Smooth in-app animated snow backdrop
│   ├── native/
│   │   └── liveActivity.ts                    # Typed JS wrapper around TreeLiveActivityModule
│   ├── storage/
│   │   └── preferences.ts                     # AsyncStorage persistence
│   └── tree/
│       ├── types.ts                           # Shared TypeScript models
│       ├── presets.ts                         # Tree templates, ASCII styles, color themes
│       └── generator.ts                       # Deterministic ASCII frame & snowfall generator
├── scripts/
│   └── verify-ios-project.js                  # Structural verification for generated iOS targets
├── ios/                                       # Generated Xcode project (host app + widget extension)
└── .github/workflows/
    └── ios-build.yml                          # Cloud unsigned IPA build pipeline on macOS
```

---

## Installation & Local Development

### Prerequisites
- **Node.js 20 or 22 LTS** and **npm**
- For local native iOS compilation: **macOS** with **Xcode 16.1+** and **CocoaPods** (not required if building exclusively via GitHub Actions)

### Setup
```bash
npm ci
```

### Verification Commands (Windows / Linux / macOS)
```bash
npm run typecheck      # TypeScript strict compilation check
npm run lint           # ESLint validation
npm run verify:ios     # Validates native iOS targets, plists, entitlements & pbxproj
```

### Running on iOS (macOS only)
Live Activities require a native Widget Extension target and **cannot run in Expo Go**. Build a native development client on macOS:

```bash
npx expo prebuild --platform ios --clean
npx expo run:ios
```

> **Note:** On an iOS Simulator, choose an iPhone with Dynamic Island (for example, iPhone 15 Pro or iPhone 16 Pro running iOS 16.2+) to preview Dynamic Island presentations.

---

## Dynamic Island Setup Details

The Expo config plugin [`plugins/withDynamicIslandWidget.js`](plugins/withDynamicIslandWidget.js) automatically configures every Apple requirement during prebuild:
1. Sets `NSSupportsLiveActivities = true` and `NSSupportsLiveActivitiesFrequentUpdates = false` in `ios/ASCIIChristmasTree/Info.plist`.
2. Configures the App Group `group.com.asciichristmastree.app` in both `ASCIIChristmasTree.entitlements` and `ChristmasTreeWidgetExtension.entitlements`.
3. Compiles identical `TreeActivityAttributes.swift` definitions into both `ASCIIChristmasTree` and `ChristmasTreeWidgetExtension`.
4. Registers the `ChristmasTreeWidgetExtension` (`com.apple.product-type.app-extension`) target with bundle identifier `com.asciichristmastree.app.ChristmasTreeWidget`, `IPHONEOS_DEPLOYMENT_TARGET = 16.2`, `APPLICATION_EXTENSION_API_ONLY = YES`, and `SKIP_INSTALL = YES`.
5. Embeds `ChristmasTreeWidgetExtension.appex` into `ASCIIChristmasTree.app/PlugIns/` via the `Embed Foundation Extensions` build phase (`dstSubfolderSpec = 13`).

---

## Limitations of Live Activities (No Continuous 60 FPS Rendering)

Apple's **Dynamic Island** and **Live Activities** are rendered by SpringBoard from serialized `ActivityAttributes.ContentState` snapshots—they are **not** continuously executing views and **do not support continuous 60 FPS animation**:

- **No continuous render loop**: ActivityKit rejects or throttles high-frequency update timers to protect battery life and system performance.
- **Restrained twinkling strategy**:
  - Inside the **main React Native app**, smooth animations (900 ms twinkle shimmer and drifting snow particles) run independently.
  - Inside the **Dynamic Island**, the app switches between 4 pre-designed ASCII frames at a restrained **20-second cadence only while the app is foregrounded**, plus an optional manual **"Push Next Twinkle Frame"** button.
  - When backgrounded, the timer stops cleanly and the tree remains visually crisp and vibrant in its static glowing state.
- **System lifecycle**: iOS allows Live Activities to remain active for up to 8 hours on the Dynamic Island (and up to 12 hours total on the Lock Screen) unless ended earlier by the user or app.

---

## GitHub Actions Cloud Build (Unsigned IPA)

The workflow [`.github/workflows/ios-build.yml`](.github/workflows/ios-build.yml) builds the complete iOS application in the cloud on GitHub's hosted `macos-15` runner—**no local Mac and no paid Apple Developer account required**:

1. Runs automatically on pushes to `main` and manually via **Actions → iOS Unsigned IPA Build → Run workflow**.
2. Installs dependencies reproducibly via `npm ci`, runs TypeScript & ESLint checks.
3. Regenerates and verifies the native iOS Xcode project via `npx expo prebuild --platform ios --clean --no-install` and `npm run verify:ios`.
4. Installs CocoaPods dependencies (`pod install --repo-update`).
5. Compiles and archives the Release `.xcarchive` with signing disabled (`CODE_SIGNING_ALLOWED=NO`, `CODE_SIGNING_REQUIRED=NO`, `CODE_SIGN_IDENTITY=""`).
6. Packages the compiled `ASCIIChristmasTree.app` (including `PlugIns/ChristmasTreeWidgetExtension.appex` and `main.jsbundle`) into a structurally valid unsigned `.ipa` (`Payload/ASCIIChristmasTree.app/...`) without invoking `xcodebuild -exportArchive` (which requires Apple signing certificates and provisioning profiles).
7. Verifies archive integrity (`unzip -t`), checks `NSSupportsLiveActivities`, and uploads `ASCII-Christmas-Tree-unsigned-ipa` as a build artifact. On failure, uploads `ios-build-failure-logs` for diagnostics.

### How to Download the IPA Artifact
1. Open the repository on GitHub and go to the **Actions** tab.
2. Select the latest completed **iOS Unsigned IPA Build** workflow run.
3. Under **Artifacts**, download **`ASCII-Christmas-Tree-unsigned-ipa`** and unzip it to obtain `ASCII-Christmas-Tree-unsigned.ipa`.

---

## Unsigned IPA Installation Limitations

An **unsigned `.ipa`** cannot be installed directly onto a standard, non-jailbroken iPhone using Finder, iTunes, or Apple Configurator because iOS enforces cryptographic code signatures and provisioning profiles on both the host app and any embedded app extensions (including Widget Extensions):

- **To install on a physical iPhone**, the unsigned `.ipa` must be signed afterward with a valid Apple Developer certificate (free personal team or paid Apple Developer Program) and provisioning profiles covering **both**:
  - Host app bundle ID (`com.asciichristmastree.app`)
  - Widget Extension bundle ID (`com.asciichristmastree.app.ChristmasTreeWidget`)
  - Matching App Group capability (`group.com.asciichristmastree.app`)
- Tools such as **Xcode** (building directly from source with your Apple ID Team selected), **AltStore / Sideloadly** (using a personal Apple ID with extension re-signing), or CI signing workflows with exported certificates can sign the bundle for device installation.
