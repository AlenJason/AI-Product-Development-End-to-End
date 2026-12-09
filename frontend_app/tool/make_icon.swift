// Vẽ icon SmartFit AI theo logo BrandLogo của nhóm (10/12/2026): nền xanh #16A34A, ba ngôi sao trắng.
// Chạy trên macOS: swift tool/make_icon.swift assets/icon
//   icon.png            1024×1024, nền đầy, không kênh trong suốt (iOS bắt buộc) — nguồn cho mọi icon vuông
//   icon_foreground.png 1024×1024, nền trong suốt — lớp trước của icon thích ứng Android 8+ và màn khởi động Android 12+
import AppKit

let outDir = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."

func color(_ hex: UInt32, _ alpha: CGFloat = 1) -> CGColor {
  CGColor(srgbRed: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255,
          blue: CGFloat(hex & 0xFF) / 255, alpha: alpha)
}

// Logo SmartFit AI của nhóm (BrandLogo trong lib/widgets/ui_kit.dart): ba ngôi sao lấp lánh — đúng hình
// Material Icons.auto_awesome (viewBox 24×24). Toạ độ chép từ path SVG gốc, đổi sang tuyệt đối.
let sparkles: [[(CGFloat, CGFloat)]] = [
  [(19, 9), (20.25, 6.25), (23, 5), (20.25, 3.75), (19, 1), (17.75, 3.75), (15, 5), (17.75, 6.25)],
  [(11.5, 9.5), (9, 4), (6.5, 9.5), (1, 12), (6.5, 14.5), (9, 20), (11.5, 14.5), (17, 12)],
  [(19, 15), (17.75, 17.75), (15, 19), (17.75, 20.25), (19, 23), (20.25, 20.25), (23, 19), (20.25, 17.75)],
]

// Hình chính nằm trong ô vuông tâm, cạnh = size × scale.
func drawSymbol(_ ctx: CGContext, size: CGFloat, scale: CGFloat) {
  let box = size * scale
  let origin = (size - box) / 2
  let unit = box / 24
  let path = CGMutablePath()
  for star in sparkles {
    // Trục y của CoreGraphics hướng lên, của SVG hướng xuống.
    let points = star.map { CGPoint(x: origin + $0.0 * unit, y: origin + (24 - $0.1) * unit) }
    path.addLines(between: points)
    path.closeSubpath()
  }
  ctx.addPath(path)
  ctx.setFillColor(color(0xFFFFFF))
  ctx.fillPath()
}

func render(_ name: String, opaque: Bool, scale: CGFloat) {
  let size: CGFloat = 1024
  let space = CGColorSpace(name: CGColorSpace.sRGB)!
  let info = opaque ? CGImageAlphaInfo.noneSkipLast.rawValue : CGImageAlphaInfo.premultipliedLast.rawValue
  let ctx = CGContext(data: nil, width: Int(size), height: Int(size), bitsPerComponent: 8, bytesPerRow: 0,
                      space: space, bitmapInfo: info)!
  if opaque {
    // AppColors.primary — cùng màu nền BrandLogo.
    ctx.setFillColor(color(0x16A34A))
    ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
  }
  drawSymbol(ctx, size: size, scale: scale)
  let image = ctx.makeImage()!
  let rep = NSBitmapImageRep(cgImage: image)
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(outDir)/\(name)"))
}

render("icon.png", opaque: true, scale: 0.58)
// Vùng an toàn của icon thích ứng: 72/108 dp ở giữa — hình nằm gọn trong đó.
render("icon_foreground.png", opaque: false, scale: 0.50)
