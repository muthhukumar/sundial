// Regenerates src/assets/apps/<bundleId>.png and src/lib/installed-apps.json from installed apps.
// Usage: swift scripts/extract-app-icons.swift <bundles.txt>
// <bundles.txt> has one line per app: "bundleId|count|minutes".
import AppKit
import Foundation

let bundleListPath = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : ""
guard !bundleListPath.isEmpty, let input = try? String(contentsOfFile: bundleListPath, encoding: .utf8) else {
    fputs("usage: extract-app-icons.swift <bundles.txt>\n", stderr); exit(1)
}
let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let outDir = root.appendingPathComponent("src/assets/apps")
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
let pixelSize = 128
var map: [String: String] = [:]
for line in input.split(separator: "\n") {
    let bid = String(line.split(separator: "|")[0])
    guard let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bid) else { continue }
    let name = FileManager.default.displayName(atPath: url.path).replacingOccurrences(of: ".app", with: "")
    let icon = NSWorkspace.shared.icon(forFile: url.path)
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: pixelSize,
        pixelsHigh: pixelSize,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else { continue }
    rep.size = NSSize(width: pixelSize, height: pixelSize)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    NSGraphicsContext.current?.imageInterpolation = .high
    icon.draw(
        in: NSRect(x: 0, y: 0, width: pixelSize, height: pixelSize),
        from: NSRect(origin: .zero, size: icon.size),
        operation: .sourceOver,
        fraction: 1
    )
    NSGraphicsContext.restoreGraphicsState()
    if let png = rep.representation(using: .png, properties: [:]) {
        try? png.write(to: outDir.appendingPathComponent("\(bid).png"))
        map[bid] = name
    }
}
let data = try JSONSerialization.data(withJSONObject: map, options: [.prettyPrinted, .sortedKeys])
try data.write(to: root.appendingPathComponent("src/lib/installed-apps.json"))
print("wrote \(map.count) app icons")
