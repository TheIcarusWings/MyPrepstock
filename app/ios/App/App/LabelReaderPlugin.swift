// SPDX-License-Identifier: GPL-3.0-only
// Local plugin "LabelReader": reads the text of a label photo with Apple Vision on the device
// (ADR-0009, owner decision 6; services/labelReader/vision.ios.ts). VNRecognizeTextRequest at the
// accurate level, in the languages the app asks for. No network, nothing stored: the image arrives
// as a JPEG in memory and is released when the call ends.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import Capacitor
import UIKit
import Vision

@objc(LabelReaderPlugin)
public class LabelReaderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LabelReaderPlugin"
    public let jsName = "LabelReader"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "supportedLanguages", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise)
    ]

    private func newRequest() -> VNRecognizeTextRequest {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        return request
    }

    /// The languages Vision can read on this iPhone (they differ by iOS version).
    @objc func supportedLanguages(_ call: CAPPluginCall) {
        let request = newRequest()
        let languages = (try? request.supportedRecognitionLanguages()) ?? []
        call.resolve(["languages": languages])
    }

    /// `image`: a JPEG as base64; `languages`: Vision codes, checked by the caller.
    @objc func recognize(_ call: CAPPluginCall) {
        guard let base64 = call.getString("image"),
              let data = Data(base64Encoded: base64),
              let image = UIImage(data: data),
              let cgImage = image.cgImage else {
            call.reject("Not an image")
            return
        }
        let languages = call.getArray("languages", String.self) ?? []
        DispatchQueue.global(qos: .userInitiated).async {
            let request = self.newRequest()
            if !languages.isEmpty {
                request.recognitionLanguages = languages
            }
            let handler = VNImageRequestHandler(cgImage: cgImage, orientation: Self.orientation(of: image), options: [:])
            do {
                try handler.perform([request])
            } catch {
                call.reject("Vision failed")
                return
            }
            var lines: [[String: Any]] = []
            for observation in request.results ?? [] {
                guard let best = observation.topCandidates(1).first else { continue }
                lines.append([
                    "text": best.string,
                    "confidence": Double(best.confidence),
                    "box": Self.topLeft(observation.boundingBox),
                    "words": Self.words(of: best)
                ])
            }
            call.resolve(["lines": lines])
        }
    }

    /// One entry per space-separated word, with its own box (needed to outline the numbers read).
    private static func words(of text: VNRecognizedText) -> [[String: Any]] {
        var out: [[String: Any]] = []
        let string = text.string
        var index = string.startIndex
        while index < string.endIndex {
            guard let start = string[index...].firstIndex(where: { !$0.isWhitespace }) else { break }
            let end = string[start...].firstIndex(where: { $0.isWhitespace }) ?? string.endIndex
            if let box = try? text.boundingBox(for: start..<end) {
                out.append([
                    "text": String(string[start..<end]),
                    "confidence": Double(text.confidence),
                    "box": topLeft(box.boundingBox)
                ])
            }
            index = end
        }
        return out
    }

    /// Vision's normalised box (origin bottom left) as fractions with the origin top left.
    private static func topLeft(_ rect: CGRect) -> [String: Double] {
        return [
            "x": Double(rect.minX),
            "y": Double(1 - rect.maxY),
            "w": Double(rect.width),
            "h": Double(rect.height)
        ]
    }

    private static func orientation(of image: UIImage) -> CGImagePropertyOrientation {
        switch image.imageOrientation {
        case .up: return .up
        case .down: return .down
        case .left: return .left
        case .right: return .right
        case .upMirrored: return .upMirrored
        case .downMirrored: return .downMirrored
        case .leftMirrored: return .leftMirrored
        case .rightMirrored: return .rightMirrored
        @unknown default: return .up
        }
    }
}
