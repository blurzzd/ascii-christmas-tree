#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const appName = 'ASCIIChristmasTree';
const widgetName = 'ChristmasTreeWidgetExtension';

const checks = [];

function check(label, condition, detail = '') {
  checks.push({ label, passed: Boolean(condition), detail });
}

function readText(relPath) {
  const full = path.join(root, relPath);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, 'utf8');
}

// 1. Required native source files in ios/
const requiredFiles = [
  `ios/${appName}/Info.plist`,
  `ios/${appName}/${appName}.entitlements`,
  `ios/${appName}/${appName}-Bridging-Header.h`,
  `ios/${appName}/TreeActivityAttributes.swift`,
  `ios/${appName}/BackgroundLocationKeeper.swift`,
  `ios/${appName}/TreeLiveActivityModule.swift`,
  `ios/${appName}/TreeLiveActivityModule.m`,
  `ios/${widgetName}/TreeActivityAttributes.swift`,
  `ios/${widgetName}/ChristmasTreeLiveActivity.swift`,
  `ios/${widgetName}/ChristmasTreeWidgetBundle.swift`,
  `ios/${widgetName}/Info.plist`,
  `ios/${widgetName}/${widgetName}.entitlements`,
  `ios/${appName}.xcodeproj/project.pbxproj`,
  `ios/Podfile`,
  `ios/Podfile.properties.json`,
];

for (const file of requiredFiles) {
  check(`File exists: ${file}`, fs.existsSync(path.join(root, file)));
}

// 2. Main Info.plist Live Activities & optional Background GPS flags
const mainInfoPlist = readText(`ios/${appName}/Info.plist`) || '';
check(
  'Main Info.plist enables NSSupportsLiveActivities',
  /<key>NSSupportsLiveActivities<\/key>\s*<true\/>/.test(mainInfoPlist)
);
check(
  'Main Info.plist enables NSSupportsLiveActivitiesFrequentUpdates',
  /<key>NSSupportsLiveActivitiesFrequentUpdates<\/key>\s*<true\/>/.test(mainInfoPlist)
);
check(
  'Main Info.plist declares UIBackgroundModes location',
  /<key>UIBackgroundModes<\/key>[\s\S]*?<string>location<\/string>/.test(mainInfoPlist)
);
check(
  'Main Info.plist declares NSLocationAlwaysAndWhenInUseUsageDescription',
  mainInfoPlist.includes('NSLocationAlwaysAndWhenInUseUsageDescription')
);

// 3. Minimal entitlements (no unnecessary App Groups that break free-cert signing)
const mainEntitlements = readText(`ios/${appName}/${appName}.entitlements`) || '';
const widgetEntitlements =
  readText(`ios/${widgetName}/${widgetName}.entitlements`) || '';
check(
  'Main app entitlements plist is valid XML',
  mainEntitlements.includes('<plist version="1.0">')
);
check(
  'Widget extension entitlements plist is valid XML',
  widgetEntitlements.includes('<plist version="1.0">')
);

// 4. Widget Extension Info.plist extension point and Live Activities flag
const widgetInfoPlist = readText(`ios/${widgetName}/Info.plist`) || '';
check(
  'Widget Info.plist declares com.apple.widgetkit-extension',
  widgetInfoPlist.includes('com.apple.widgetkit-extension')
);
check(
  'Widget Info.plist enables NSSupportsLiveActivities',
  /<key>NSSupportsLiveActivities<\/key>\s*<true\/>/.test(widgetInfoPlist)
);

// 5. Bridging header exposes RCTBridgeModule
const bridgingHeader =
  readText(`ios/${appName}/${appName}-Bridging-Header.h`) || '';
check(
  'Bridging header imports <React/RCTBridgeModule.h>',
  bridgingHeader.includes('#import <React/RCTBridgeModule.h>')
);

// 6. Xcode project.pbxproj targets, bundle IDs, and embed phase
const pbxproj = readText(`ios/${appName}.xcodeproj/project.pbxproj`) || '';
check(
  'pbxproj includes main application target ASCIIChristmasTree',
  pbxproj.includes('productType = "com.apple.product-type.application";')
);
check(
  'pbxproj includes Widget Extension target ChristmasTreeWidgetExtension',
  pbxproj.includes('productType = "com.apple.product-type.app-extension";') &&
    pbxproj.includes('com.asciichristmastree.app.ChristmasTreeWidget')
);
check(
  'pbxproj configures SKIP_INSTALL = YES on Widget Extension',
  pbxproj.includes('SKIP_INSTALL = YES;')
);
check(
  'pbxproj embeds ChristmasTreeWidgetExtension.appex into PlugIns (dstSubfolderSpec = 13)',
  pbxproj.includes('ChristmasTreeWidgetExtension.appex') &&
    pbxproj.includes('dstSubfolderSpec = 13;')
);
check(
  'pbxproj compiles TreeActivityAttributes.swift in both targets',
  (pbxproj.match(/TreeActivityAttributes\.swift in Sources/g) || []).length >= 2
);

// 7. Identical TreeActivityAttributes.swift across both targets
const mainAttrs = readText(`ios/${appName}/TreeActivityAttributes.swift`);
const widgetAttrs = readText(`ios/${widgetName}/TreeActivityAttributes.swift`);
check(
  'TreeActivityAttributes.swift is byte-identical in both targets',
  Boolean(mainAttrs && widgetAttrs && mainAttrs === widgetAttrs)
);

// 8. Podfile deployment target
const podfileProps = readText('ios/Podfile.properties.json') || '';
check(
  'Podfile.properties.json sets iOS deploymentTarget >= 16.2',
  podfileProps.includes('"ios.deploymentTarget": "16.2"')
);

const failed = checks.filter((c) => !c.passed);
for (const c of checks) {
  const icon = c.passed ? 'PASS' : 'FAIL';
  console.log(`[${icon}] ${c.label}${c.detail ? ` (${c.detail})` : ''}`);
}

console.log(`\nSummary: ${checks.length - failed.length}/${checks.length} checks passed.`);
if (failed.length > 0) {
  process.exit(1);
}
