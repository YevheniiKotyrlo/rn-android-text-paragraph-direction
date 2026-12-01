# Android: a Text in a right-to-left layout gets a left-to-right paragraph when every strong character is inside an isolate

![Build](https://github.com/YevheniiKotyrlo/rn-android-text-paragraph-direction/workflows/Pre%20Merge%20Checks/badge.svg)

React Native 0.90.0-nightly-20261201-13d48c3d8, from the [React Native reproducer template](https://github.com/react-native-community/reproducer-react-native). `App.tsx` calls `I18nManager.allowRTL(true)` and `I18nManager.forceRTL(true)`, which take effect from the app's next start, and renders four `Text`s, each `<FSI>first<PDI> – <FSI>second<PDI>` with the first value red and the second blue (FSI is U+2068 FIRST STRONG ISOLATE, PDI U+2069 POP DIRECTIONAL ISOLATE, as `Intl.MessageFormat` and ICU wrap a placeholder's value):

1. `isolated names`: `Anna`, `Bob`;
2. `isolated names, writingDirection rtl`: the same, with `writingDirection: 'rtl'`;
3. `isolated Arabic dates`: `١١ يناير`, `١٧ يناير ٢٠٢٥`;
4. `control: RLM, then isolated names`: the first row behind a U+200F RIGHT-TO-LEFT MARK.

In a right-to-left paragraph the first value is on the right: `Bob – Anna`, left to right on screen.

## Steps

By hand, on an Android device:

1. Install the dependencies, then build and install the release APK: `cd ReproducerApp && yarn install && cd android && ./gradlew assembleRelease && adb install -r app/build/outputs/apk/release/app-release.apk`.
2. Open the app, close it and open it again, so that `forceRTL` applies: the first line reads `I18nManager.isRTL: true`.
3. Rows 1 to 3 put the red, first value on the left, at the right edge: rows 1 and 2 read `Anna – Bob`, left to right on screen. Row 4 puts it on the right: `Bob – Anna`.

Scripted: `./reproduce.sh`, with one Android device attached, builds and installs the app, clears its data, starts it until it logs `isRTL: true`, takes a screenshot and reads, inside each row's bounds, the mean x of its red and its blue pixels. It exits 1 while one of rows 1 to 3 puts its red value left of its blue one, 0 once none does, and 2 when a step fails or row 4 does not put red on the right. The screenshot lands in `screenshots/`. `node --test verdict.test.mjs` runs the verdict over made-up readings.

## Seen

On an Android 16 (API 36) emulator, `I18nManager.isRTL` true:

<img src="images/android-16-emulator.png" width="400">
