#!/usr/bin/env bash
# Exit 1 while a Text in the app's right-to-left layout (I18nManager.forceRTL) lays out a string whose strong characters
# all sit inside isolates as a left-to-right paragraph, 0 once each such row is laid out right to left, 2 when another
# step fails. Needs adb with one Android device attached (ANDROID_SERIAL picks one of several), node, yarn and a JDK.
set -u

package=com.reproducerapp
labels=(
    "isolated names"
    "isolated names, writingDirection rtl"
    "isolated Arabic dates"
    "control: RLM, then isolated names"
)
# The run's scratch folder, which the exit trap removes.
work=""

fail_step() {
    echo "step failed: $1"
    exit 2
}

cleanup() {
    adb shell rm -f /sdcard/paragraph-direction-window.xml > /dev/null 2>&1
    if [[ -n "${work}" ]]; then
        rm -rf "${work}"
    fi
}

# The path as the platform's own programs take it: Git Bash's /c/... becomes C:/... for node on Windows.
native_path() {
    if command -v cygpath > /dev/null; then
        cygpath -m "$1"
    else
        printf '%s\n' "$1"
    fi
}

# Sets the named variable to a device property, without the carriage return adb's shell ends it with.
read_device_property() {
    local value
    value="$(adb shell getprop "$2")" || fail_step "adb shell getprop $2: ${value}"
    printf -v "$1" '%s' "${value//$'\r'/}"
}

dump_window() {
    adb shell uiautomator dump /sdcard/paragraph-direction-window.xml > /dev/null 2>&1
    adb exec-out cat /sdcard/paragraph-direction-window.xml > "$1" 2> /dev/null
}

# Prints "left,top,right,bottom" of the node whose content-desc is the label, from a `uiautomator dump`.
bounds_of() {
    local hierarchy=$1 label=$2 bounds
    bounds="$(sed -nE "s/.*content-desc=\"${label}\"[^>]*bounds=\"\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]\".*/\1,\2,\3,\4/p" \
        "${hierarchy}")"
    [[ -n "${bounds}" ]] || return 1
    echo "${bounds}"
}

# Starts the app afresh and prints the "isRTL: …" line its JavaScript logs, waiting up to 30 s for it.
start_and_read_is_rtl() {
    local since pid log line attempt
    since="$(adb shell date +%s)" || return 1
    since="${since//$'\r'/}.000"
    adb shell am force-stop "${package}"
    adb shell am start -W -n "${package}/.MainActivity" > /dev/null || return 1
    for ((attempt = 1; attempt <= 30; attempt += 1)); do
        sleep 1
        pid="$(adb shell pidof "${package}")" || continue
        log="$(adb logcat -d -v epoch -T "${since}" --pid="${pid//$'\r'/}" -s ReactNativeJS:I 2> /dev/null)"
        line="$(grep -oE 'isRTL: (true|false)' <<< "${log}")" || continue
        line="${line##*$'\n'}"
        if [[ -n "${line}" ]]; then
            echo "${line}"
            return 0
        fi
    done
    return 1
}

main() {
    local here app
    here="$(cd "$(dirname "$0")" && pwd)"
    app="${here}/ReproducerApp"
    work="$(mktemp -d)"
    trap cleanup EXIT

    local system node_version java_version
    system="$(uname -sm)"
    node_version="$(node --version 2>&1)" || fail_step "node --version: ${node_version}"
    java_version="$(java -version 2>&1)" || fail_step "java -version: ${java_version}"
    java_version="${java_version%%$'\n'*}"
    echo "${system}, node ${node_version}, ${java_version//$'\r'/}"

    local device_state
    device_state="$(adb get-state 2>&1)"
    [[ "${device_state}" == "device" ]] || fail_step "adb get-state: ${device_state}"
    local model release sdk abi
    read_device_property model ro.product.model
    read_device_property release ro.build.version.release
    read_device_property sdk ro.build.version.sdk
    read_device_property abi ro.product.cpu.abi
    echo "device: ${model}, Android ${release} (API ${sdk}), ${abi}"

    local install_output react_native_version
    install_output="$(cd "${app}" && yarn install --frozen-lockfile --non-interactive 2>&1)" ||
        { printf '%s\n' "${install_output}" | tail -n 20; fail_step "yarn install"; }
    react_native_version="$(cd "${app}" && node -p 'require("react-native/package.json").version' 2>&1)" ||
        fail_step "reading react-native's version: ${react_native_version}"
    echo "react-native ${react_native_version}"

    echo "== ./gradlew :app:assembleRelease -PreactNativeArchitectures=${abi}"
    local build_output
    build_output="$(cd "${app}/android" && ./gradlew --no-daemon --console=plain :app:assembleRelease \
        "-PreactNativeArchitectures=${abi}" 2>&1)" ||
        { printf '%s\n' "${build_output}" | tail -n 40; fail_step "the release build"; }

    local apk install_result
    apk="$(native_path "${app}/android/app/build/outputs/apk/release/app-release.apk")"
    install_result="$(adb install -r "${apk}" 2>&1)" || fail_step "adb install: ${install_result}"
    adb shell pm clear "${package}" > /dev/null || fail_step "adb shell pm clear ${package}"

    # I18nManager.forceRTL(true) takes effect from the app's next start.
    local is_rtl="" start
    for ((start = 1; start <= 3; start += 1)); do
        is_rtl="$(start_and_read_is_rtl)" || fail_step "the app logged no \"isRTL\" line in 30 s"
        echo "start ${start}: ${is_rtl}"
        [[ "${is_rtl}" == "isRTL: true" ]] && break
        # forceRTL stores the flag in the app's shared preferences off the JS thread.
        sleep 2
    done
    [[ "${is_rtl}" == "isRTL: true" ]] || fail_step "I18nManager.isRTL is still false after 3 starts"

    local hierarchy="${work}/window.xml" attempt found=0
    for ((attempt = 1; attempt <= 30; attempt += 1)); do
        dump_window "${hierarchy}"
        if grep -qF "content-desc=\"${labels[3]}\"" "${hierarchy}"; then
            found=1
            break
        fi
        sleep 1
    done
    [[ "${found}" -eq 1 ]] || fail_step "the app showed no \"${labels[3]}\" text in 30 s"

    local label bounds row_arguments=()
    for label in "${labels[@]}"; do
        bounds="$(bounds_of "${hierarchy}" "${label}")" || fail_step "no bounds for \"${label}\""
        row_arguments+=("${label}=${bounds}")
    done

    mkdir -p "${here}/screenshots"
    local screenshot="${here}/screenshots/paragraph-direction.png"
    adb exec-out screencap -p > "${screenshot}" 2> /dev/null || fail_step "adb exec-out screencap -p"
    [[ -s "${screenshot}" ]] || fail_step "adb exec-out screencap -p wrote nothing"
    echo "screenshot: screenshots/paragraph-direction.png"

    local check_script screenshot_file
    check_script="$(native_path "${here}/check-direction.mjs")"
    screenshot_file="$(native_path "${screenshot}")"
    node "${check_script}" "${screenshot_file}" "${row_arguments[@]}"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
    main "$@"
fi
