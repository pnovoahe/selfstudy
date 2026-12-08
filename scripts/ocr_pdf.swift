import AppKit
import Foundation
import PDFKit
import Vision

let args = CommandLine.arguments
guard args.count >= 2 else {
    fputs("Uso: ocr_pdf archivo.pdf [paginas]\n", stderr)
    exit(1)
}

let url = URL(fileURLWithPath: args[1])
let limit = Int(args.count >= 3 ? args[2] : "8") ?? 8
guard let document = PDFDocument(url: url) else {
    fputs("No se ha podido abrir el PDF.\n", stderr)
    exit(1)
}

let pages = min(document.pageCount, limit)
for index in 0..<pages {
    autoreleasepool {
        guard let page = document.page(at: index) else { return }
        let box = page.bounds(for: .mediaBox)
        let scale: CGFloat = 2
        let width = Int(box.width * scale)
        let height = Int(box.height * scale)
        guard
            let context = CGContext(
                data: nil,
                width: width,
                height: height,
                bitsPerComponent: 8,
                bytesPerRow: 0,
                space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            )
        else { return }
        context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        context.fill(CGRect(x: 0, y: 0, width: width, height: height))
        context.saveGState()
        context.scaleBy(x: scale, y: scale)
        page.draw(with: .mediaBox, to: context)
        context.restoreGState()
        guard let image = context.makeImage() else { return }

        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["es-ES", "en-US"]
        request.usesLanguageCorrection = true
        let handler = VNImageRequestHandler(cgImage: image, options: [:])
        do {
            try handler.perform([request])
        } catch {
            fputs("OCR: \(error)\n", stderr)
            return
        }
        let observations = (request.results ?? []).sorted { left, right in
            if abs(left.boundingBox.minY - right.boundingBox.minY) > 0.012 {
                return left.boundingBox.minY > right.boundingBox.minY
            }
            return left.boundingBox.minX < right.boundingBox.minX
        }
        for observation in observations {
            if let text = observation.topCandidates(1).first?.string {
                print(text)
            }
        }
        print("\n---PAGE---\n")
    }
}
