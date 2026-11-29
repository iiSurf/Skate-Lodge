// A test only, not part of the app. Makes a contact sheet: exact frames from a clip at the given times, each optionally cropped
// around the skater, laid out in a grid with the time written on each. Used to look at a jump's takeoff, air and landing frame
// by frame. The sheets show real people, so they are written to out/ (never in Git) and never shared.
// Build once:  swiftc -O sheet.swift -o out/sheet
// usage:       out/sheet <spec.json>
// spec: { "video": path, "out": path.jpg, "cols": 6, "cellW": 240, "cellH": 240,
//         "cells": [ { "t": seconds, "crop": [x, y, w, h] (0 to 1, from the top left, optional), "label": "optional" } ] }
import AVFoundation
import AppKit
import Foundation

struct Cell: Decodable { let t: Double; let crop: [Double]?; let label: String? }
struct Spec: Decodable { let video: String; let out: String; let cols: Int; let cellW: Int; let cellH: Int; let cells: [Cell] }

let spec = try JSONDecoder().decode(Spec.self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
let generator = AVAssetImageGenerator(asset: AVURLAsset(url: URL(fileURLWithPath: spec.video)))
generator.appliesPreferredTrackTransform = true
generator.requestedTimeToleranceBefore = .zero
generator.requestedTimeToleranceAfter = .zero

let rows = (spec.cells.count + spec.cols - 1) / spec.cols
let width = spec.cols * spec.cellW, height = rows * spec.cellH
let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.setFillColor(CGColor(gray: 0.12, alpha: 1))
ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
let label: [NSAttributedString.Key: Any] = [.font: NSFont.boldSystemFont(ofSize: 13), .foregroundColor: NSColor.yellow,
                                           .backgroundColor: NSColor.black.withAlphaComponent(0.65)]

for (k, cell) in spec.cells.enumerated() {
  guard var image = try? generator.copyCGImage(at: CMTime(seconds: cell.t, preferredTimescale: 6000), actualTime: nil) else { continue }
  if let c = cell.crop, c.count == 4 {
    let w = Double(image.width), h = Double(image.height)
    let rect = CGRect(x: max(0, c[0]) * w, y: max(0, c[1]) * h, width: min(c[2], 1 - max(0, c[0])) * w, height: min(c[3], 1 - max(0, c[1])) * h).integral
    if let cropped = image.cropping(to: rect) { image = cropped }
  }
  let x = Double((k % spec.cols) * spec.cellW), y = Double(height - (k / spec.cols + 1) * spec.cellH)
  let scale = min(Double(spec.cellW) / Double(image.width), Double(spec.cellH) / Double(image.height))
  let w = Double(image.width) * scale, h = Double(image.height) * scale
  ctx.draw(image, in: CGRect(x: x + (Double(spec.cellW) - w) / 2, y: y + (Double(spec.cellH) - h) / 2, width: w, height: h))
  ((cell.label ?? String(format: "%.2f s", cell.t)) as NSString).draw(at: NSPoint(x: x + 3, y: y + Double(spec.cellH) - 18), withAttributes: label)
}

let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: spec.out) as CFURL, "public.jpeg" as CFString, 1, nil)!
CGImageDestinationAddImage(dest, ctx.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
CGImageDestinationFinalize(dest)
print("wrote \(spec.out) (\(width) by \(height), \(spec.cells.count) frames)")
