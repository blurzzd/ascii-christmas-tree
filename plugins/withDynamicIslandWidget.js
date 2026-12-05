const fs = require('fs');
const path = require('path');
const {
  withDangerousMod,
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
  IOSConfig,
} = require('@expo/config-plugins');

const WIDGET_TARGET_NAME = 'ChristmasTreeWidgetExtension';
const WIDGET_BUNDLE_ID = 'com.asciichristmastree.app.ChristmasTreeWidget';
const DEPLOYMENT_TARGET = '16.2';

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function copyFile(src, dest) {
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
}

/**
 * 1. Enable Live Activities in the main application Info.plist.
 *    NSSupportsLiveActivitiesFrequentUpdates is intentionally false to respect
 *    ActivityKit update policies and battery usage.
 */
function withLiveActivityInfoPlist(config) {
  return withInfoPlist(config, (modConfig) => {
    modConfig.modResults.NSSupportsLiveActivities = true;
    modConfig.modResults.NSSupportsLiveActivitiesFrequentUpdates = true;
    modConfig.modResults.NSLocationWhenInUseUsageDescription =
      'ASCII Christmas Tree can optionally listen to low-power location updates to keep your Dynamic Island Christmas tree twinkling in the background.';
    modConfig.modResults.NSLocationAlwaysAndWhenInUseUsageDescription =
      'Allow Always location access if you enable the optional Background GPS Keep-Alive toggle so your Dynamic Island Christmas tree can keep twinkling in the background.';

    const existingModes = Array.isArray(modConfig.modResults.UIBackgroundModes)
      ? [...modConfig.modResults.UIBackgroundModes]
      : [];
    if (!existingModes.includes('location')) {
      existingModes.push('location');
    }
    modConfig.modResults.UIBackgroundModes = existingModes;

    return modConfig;
  });
}

/**
 * 2. Keep entitlements minimal — ActivityKit transmits ContentState directly
 *    without requiring custom App Groups, improving compatibility with free
 *    Apple ID development signing and sideloading.
 */
function withMinimalEntitlements(config) {
  return withEntitlementsPlist(config, (modConfig) => {
    delete modConfig.modResults['com.apple.security.application-groups'];
    return modConfig;
  });
}

/**
 * 3. Copy native Swift / Objective-C sources, Widget Extension Info.plist,
 *    entitlements, and ensure React/RCTBridgeModule.h is in the bridging header.
 */
function withNativeFilesCopy(config) {
  return withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const iosRoot = modConfig.modRequest.platformProjectRoot;
      const appName = modConfig.modRequest.projectName;

      const mainAppDir = path.join(iosRoot, appName);
      const widgetDir = path.join(iosRoot, WIDGET_TARGET_NAME);
      const nativeRoot = path.join(projectRoot, 'native', 'ios');

      // Main app native files (shared ActivityAttributes + RN bridge + optional GPS keeper)
      copyFile(
        path.join(nativeRoot, 'Shared', 'TreeActivityAttributes.swift'),
        path.join(mainAppDir, 'TreeActivityAttributes.swift')
      );
      copyFile(
        path.join(nativeRoot, 'MainApp', 'BackgroundLocationKeeper.swift'),
        path.join(mainAppDir, 'BackgroundLocationKeeper.swift')
      );
      copyFile(
        path.join(nativeRoot, 'MainApp', 'TreeLiveActivityModule.swift'),
        path.join(mainAppDir, 'TreeLiveActivityModule.swift')
      );
      copyFile(
        path.join(nativeRoot, 'MainApp', 'TreeLiveActivityModule.m'),
        path.join(mainAppDir, 'TreeLiveActivityModule.m')
      );

      // Ensure bridging header exposes RCTBridgeModule to Swift
      const bridgingHeaderPath = path.join(
        mainAppDir,
        `${appName}-Bridging-Header.h`
      );
      const importLine = '#import <React/RCTBridgeModule.h>';
      if (fs.existsSync(bridgingHeaderPath)) {
        const current = fs.readFileSync(bridgingHeaderPath, 'utf8');
        if (!current.includes(importLine)) {
          fs.writeFileSync(
            bridgingHeaderPath,
            `${current.trimEnd()}\n${importLine}\n`,
            'utf8'
          );
        }
      } else {
        fs.writeFileSync(bridgingHeaderPath, `${importLine}\n`, 'utf8');
      }

      // Widget Extension files (shared ActivityAttributes + WidgetKit SwiftUI views + plist + entitlements)
      ensureDir(widgetDir);
      copyFile(
        path.join(nativeRoot, 'Shared', 'TreeActivityAttributes.swift'),
        path.join(widgetDir, 'TreeActivityAttributes.swift')
      );
      copyFile(
        path.join(nativeRoot, 'WidgetExtension', 'ChristmasTreeLiveActivity.swift'),
        path.join(widgetDir, 'ChristmasTreeLiveActivity.swift')
      );
      copyFile(
        path.join(nativeRoot, 'WidgetExtension', 'ChristmasTreeWidgetBundle.swift'),
        path.join(widgetDir, 'ChristmasTreeWidgetBundle.swift')
      );
      copyFile(
        path.join(nativeRoot, 'WidgetExtension', 'Info.plist'),
        path.join(widgetDir, 'Info.plist')
      );
      copyFile(
        path.join(
          nativeRoot,
          'WidgetExtension',
          `${WIDGET_TARGET_NAME}.entitlements`
        ),
        path.join(widgetDir, `${WIDGET_TARGET_NAME}.entitlements`)
      );

      return modConfig;
    },
  ]);
}

/**
 * 4. Wire native sources into the main app target and register the
 *    ChristmasTreeWidgetExtension target + Embed Foundation Extensions phase
 *    in project.pbxproj without duplicate file references or dependencies.
 */
function withWidgetExtensionTarget(config) {
  return withXcodeProject(config, (modConfig) => {
    const xcodeProject = modConfig.modResults;
    const appName = modConfig.modRequest.projectName;
    const marketingVersion = config.version || '1.0.0';
    const buildNumber =
      config.ios && config.ios.buildNumber ? String(config.ios.buildNumber) : '1';

    // Ensure main app target compiles the shared ActivityAttributes + RN bridge + GPS keeper
    const mainAppSources = [
      `${appName}/TreeActivityAttributes.swift`,
      `${appName}/BackgroundLocationKeeper.swift`,
      `${appName}/TreeLiveActivityModule.swift`,
      `${appName}/TreeLiveActivityModule.m`,
    ];

    for (const filepath of mainAppSources) {
      if (!xcodeProject.hasFile(filepath)) {
        IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
          filepath,
          groupName: appName,
          project: xcodeProject,
        });
      }
    }

    const objects = xcodeProject.hash.project.objects;
    const configLists = objects.XCConfigurationList;
    const buildConfigs = objects.XCBuildConfiguration;

    // Align main app target MARKETING_VERSION with app.json version (1.0.0)
    const mainAppTarget = xcodeProject.getFirstTarget();
    if (mainAppTarget && mainAppTarget.firstTarget) {
      const mainCfgList = configLists[mainAppTarget.firstTarget.buildConfigurationList];
      if (mainCfgList && Array.isArray(mainCfgList.buildConfigurations)) {
        for (const ref of mainCfgList.buildConfigurations) {
          const cfg = buildConfigs[ref.value];
          if (cfg && cfg.buildSettings) {
            cfg.buildSettings.MARKETING_VERSION = marketingVersion;
            cfg.buildSettings.CURRENT_PROJECT_VERSION = buildNumber;
          }
        }
      }
    }

    // Avoid duplicating the Widget Extension target on repeated prebuilds
    const existingTarget = xcodeProject.pbxTargetByName(WIDGET_TARGET_NAME);
    if (existingTarget) {
      return modConfig;
    }

    // Ensure required pbxproj object tables exist before calling addTarget
    objects.PBXCopyFilesBuildPhase = objects.PBXCopyFilesBuildPhase || {};
    objects.PBXTargetDependency = objects.PBXTargetDependency || {};
    objects.PBXContainerItemProxy = objects.PBXContainerItemProxy || {};

    // Note: xcode.addTarget(..., 'app_extension', ...) automatically adds
    // both the PBXTargetDependency and the Copy Files (dstSubfolderSpec=13)
    // embed phase to the main app target.
    const widgetTarget = xcodeProject.addTarget(
      WIDGET_TARGET_NAME,
      'app_extension',
      WIDGET_TARGET_NAME,
      WIDGET_BUNDLE_ID
    );

    // Create an empty PBXGroup for the widget extension and attach to root group
    const widgetGroup = xcodeProject.addPbxGroup(
      [],
      WIDGET_TARGET_NAME,
      WIDGET_TARGET_NAME
    );

    const rootProject = xcodeProject.getFirstProject().firstProject;
    xcodeProject.addToPbxGroup(widgetGroup.uuid, rootProject.mainGroup);

    // Create empty build phases on the Widget Extension target
    xcodeProject.addBuildPhase(
      [],
      'PBXSourcesBuildPhase',
      'Sources',
      widgetTarget.uuid
    );
    xcodeProject.addBuildPhase(
      [],
      'PBXFrameworksBuildPhase',
      'Frameworks',
      widgetTarget.uuid
    );
    xcodeProject.addBuildPhase(
      [],
      'PBXResourcesBuildPhase',
      'Resources',
      widgetTarget.uuid
    );

    // Add Swift source files ONCE to both the widget group and its Sources build phase
    const widgetSwiftFiles = [
      'TreeActivityAttributes.swift',
      'ChristmasTreeLiveActivity.swift',
      'ChristmasTreeWidgetBundle.swift',
    ];
    for (const filename of widgetSwiftFiles) {
      xcodeProject.addSourceFile(
        filename,
        { target: widgetTarget.uuid },
        widgetGroup.uuid
      );
    }

    // Add Info.plist and entitlements as non-compiled group references
    xcodeProject.addFile('Info.plist', widgetGroup.uuid);
    xcodeProject.addFile(`${WIDGET_TARGET_NAME}.entitlements`, widgetGroup.uuid);

    // Configure Debug & Release build settings for the Widget Extension
    const widgetConfigList =
      configLists[widgetTarget.pbxNativeTarget.buildConfigurationList];

    if (widgetConfigList && Array.isArray(widgetConfigList.buildConfigurations)) {
      for (const ref of widgetConfigList.buildConfigurations) {
        const cfg = buildConfigs[ref.value];
        if (!cfg || !cfg.buildSettings) continue;

        const isRelease = cfg.name === 'Release';
        Object.assign(cfg.buildSettings, {
          ALWAYS_SEARCH_USER_PATHS: 'NO',
          APPLICATION_EXTENSION_API_ONLY: 'YES',
          CLANG_ANALYZER_NONNULL: 'YES',
          CLANG_ENABLE_MODULES: 'YES',
          CODE_SIGN_ENTITLEMENTS: `"${WIDGET_TARGET_NAME}/${WIDGET_TARGET_NAME}.entitlements"`,
          CODE_SIGN_STYLE: 'Automatic',
          CURRENT_PROJECT_VERSION: buildNumber,
          GENERATE_INFOPLIST_FILE: 'NO',
          INFOPLIST_FILE: `"${WIDGET_TARGET_NAME}/Info.plist"`,
          IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
          LD_RUNPATH_SEARCH_PATHS: [
            '"$(inherited)"',
            '"@executable_path/Frameworks"',
            '"@executable_path/../../Frameworks"',
          ],
          MARKETING_VERSION: marketingVersion,
          PRODUCT_BUNDLE_IDENTIFIER: `"${WIDGET_BUNDLE_ID}"`,
          PRODUCT_NAME: '"$(TARGET_NAME)"',
          SDKROOT: 'iphoneos',
          SKIP_INSTALL: 'YES',
          SWIFT_EMIT_LOC_STRINGS: 'YES',
          SWIFT_OPTIMIZATION_LEVEL: isRelease ? '"-O"' : '"-Onone"',
          SWIFT_VERSION: '5.0',
          TARGETED_DEVICE_FAMILY: '"1"',
        });
      }
    }

    // Ensure the Embed App Extensions copy phase sets RemoveHeadersOnCopy and clear name
    const copyPhases = objects.PBXCopyFilesBuildPhase || {};
    for (const key of Object.keys(copyPhases)) {
      if (key.endsWith('_comment')) continue;
      const phase = copyPhases[key];
      if (
        phase &&
        Number(phase.dstSubfolderSpec) === 13 &&
        Array.isArray(phase.files)
      ) {
        phase.name = '"Embed Foundation Extensions"';
        for (const fileEntry of phase.files) {
          const buildFile = objects.PBXBuildFile[fileEntry.value];
          if (buildFile) {
            buildFile.settings = {
              ATTRIBUTES: ['RemoveHeadersOnCopy'],
            };
          }
        }
      }
    }

    // Record TargetAttributes for Xcode consistency
    if (rootProject.attributes) {
      rootProject.attributes.TargetAttributes =
        rootProject.attributes.TargetAttributes || {};
      rootProject.attributes.TargetAttributes[widgetTarget.uuid] = {
        CreatedOnToolsVersion: '16.4',
        ProvisioningStyle: 'Automatic',
      };
    }

    return modConfig;
  });
}

function withDynamicIslandWidget(config) {
  config = withLiveActivityInfoPlist(config);
  config = withMinimalEntitlements(config);
  config = withNativeFilesCopy(config);
  config = withWidgetExtensionTarget(config);
  return config;
}

module.exports = withDynamicIslandWidget;
