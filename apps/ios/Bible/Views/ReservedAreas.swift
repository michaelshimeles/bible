import SwiftUI
import notify

/// Parts of the screen to keep text and controls out of, beyond the safe area. On iPhone Duo
/// these are the fold while the phone is partly open (a division) and the cameras (occlusions).
/// Frames are in the coordinates of the view they were read from, x from its leading edge, and
/// include the margins the system asks for.
struct ReservedAreas: Equatable {
    var folds: [CGRect] = []
    var occlusions: [CGRect] = []

    /// The active regions over a geometry reader's view. Only a build made with the iOS 27.1 SDK
    /// or later can ask, and only iOS 27.1 or later answers. Xcode 27.0 has Swift 6.4 but not
    /// the API, so project.yml sets IOS_27_0_SDK for its SDK.
    @MainActor
    static func read(_ geo: GeometryProxy) -> ReservedAreas {
        var areas = ReservedAreas()
        #if compiler(>=6.4) && !IOS_27_0_SDK
            if #available(iOS 27.1, *) {
                areas.folds = geo.reservedRegions(kind: .division).map(\.frame)
                areas.occlusions = geo.reservedRegions(kind: .occlusion).map(\.frame)
            }
        #endif
        return areas
    }

    static func + (a: ReservedAreas, b: ReservedAreas) -> ReservedAreas {
        ReservedAreas(folds: a.folds + b.folds, occlusions: a.occlusions + b.occlusions)
    }

    /// A fold running down the view, as when the phone is open like a book: the x it spans.
    var verticalFold: ClosedRange<CGFloat>? {
        folds.first { $0.height >= $0.width }.map { $0.minX...$0.maxX }
    }

    /// A fold running across the view, as when the phone is open like a laptop: the y it spans.
    var horizontalFold: ClosedRange<CGFloat>? {
        folds.first { $0.width > $0.height }.map { $0.minY...$0.maxY }
    }

    /// What's left of a strip of controls along the top or bottom edge once it's clear of the
    /// cameras that reach into it. A camera in the first or last third of the strip moves that
    /// end in; one in the middle moves the strip down from the top, or up from the bottom.
    func clearing(_ strip: CGRect, from edge: VerticalEdge) -> CGRect {
        var (minX, maxX, minY, maxY) = (strip.minX, strip.maxX, strip.minY, strip.maxY)
        let third = strip.width / 3
        for r in occlusions where r.intersects(strip) {
            if r.midX < strip.minX + third {
                minX = max(minX, r.maxX)
            } else if r.midX > strip.maxX - third {
                maxX = min(maxX, r.minX)
            } else if edge == .top {
                minY = max(minY, r.maxY)
            } else {
                maxY = min(maxY, r.minY)
            }
        }
        return CGRect(x: minX, y: minY, width: max(0, maxX - minX), height: max(0, maxY - minY))
    }
}

/// Where the top bar, the text and the bars along the bottom go so that they stay clear of the
/// fold and the cameras. It's worked out from the root view's geometry: its safe area, with x
/// from the leading edge. The reader fills the window, so its values are in window coordinates,
/// with x from the left.
struct ChromeLayout {
    /// The top bar's padding in the root view.
    var bar = EdgeInsets(top: 4, leading: 16, bottom: 0, trailing: 16)
    /// With a fold running down between the top bar's two groups, the width each has.
    var barSplit: (leading: CGFloat, trailing: CGFloat)?
    /// The padding of the selection bar and toast in the root view.
    var overlay = EdgeInsets(top: 0, leading: 12, bottom: 8, trailing: 12)
    /// The reader's reading line, just under the top bar.
    var readingLine: CGFloat
    /// How far the paper under the status bar reaches down the reader.
    var paperHeight: CGFloat
    /// The reader's height when a fold runs across the window: it stops above the fold.
    var readerHeight: CGFloat?
    /// The span of x the text keeps to, when a fold or a camera takes part of the width.
    var textSpan: ClosedRange<CGFloat>?

    init(
        size: CGSize, safeArea: EdgeInsets, areas: ReservedAreas, barHeight: CGFloat, overlayHeight: CGFloat,
        layoutDirection: LayoutDirection
    ) {
        let rtl = layoutDirection == .rightToLeft
        // The root view's left edge in the window, and the window's width.
        let left = rtl ? safeArea.trailing : safeArea.leading
        let windowWidth = safeArea.leading + size.width + safeArea.trailing
        // Between the root view's x (from its leading edge) and the window's (from the left).
        func toWindow(_ x: ClosedRange<CGFloat>) -> ClosedRange<CGFloat> {
            rtl
                ? (left + size.width - x.upperBound)...(left + size.width - x.lowerBound)
                : (left + x.lowerBound)...(left + x.upperBound)
        }
        func toRoot(_ x: ClosedRange<CGFloat>) -> ClosedRange<CGFloat> {
            rtl
                ? (left + size.width - x.upperBound)...(left + size.width - x.lowerBound)
                : (x.lowerBound - left)...(x.upperBound - left)
        }

        // The top bar, moved in from either end or down for any camera in its way.
        let barFree = areas.clearing(CGRect(x: 0, y: 0, width: size.width, height: 4 + barHeight), from: .top)
        bar.top = max(4, barFree.minY)
        bar.leading = max(16, barFree.minX)
        bar.trailing = max(16, size.width - barFree.maxX)
        let barBottom = bar.top + barHeight
        readingLine = safeArea.top + barBottom + 12
        paperHeight = safeArea.top + barFree.minY + 28

        // A fold running down: the bar's groups keep to either side of it, the text and the
        // bottom bars to the wider side.
        var textSide: ClosedRange<CGFloat>?
        if let fold = areas.verticalFold {
            let leadingWidth = fold.lowerBound - bar.leading
            let trailingWidth = size.width - bar.trailing - fold.upperBound
            if leadingWidth > 0, trailingWidth > 0 { barSplit = (leadingWidth, trailingWidth) }
            let side = Self.side(of: windowWidth, beside: toWindow(fold), preferringLeft: !rtl)
            textSpan = side
            textSide = toRoot(side)
        }

        // A fold running across: the reader stops above it.
        let across = areas.horizontalFold.flatMap { $0.lowerBound > barBottom ? $0 : nil }
        if let across { readerHeight = safeArea.top + across.lowerBound }

        // A camera beside the text, below the bar, moves the text in on its side. The text
        // scrolls on under one in the middle, as it does under the status bar.
        let textBottom = across?.lowerBound ?? size.height
        var span = textSpan ?? 0...windowWidth
        var moved = false
        for r in areas.occlusions where r.maxY > barBottom && r.minY < textBottom {
            let x = toWindow(r.minX...r.maxX)
            let third = (span.upperBound - span.lowerBound) / 3
            let middle = (x.lowerBound + x.upperBound) / 2
            guard x.overlaps(span) else { continue }
            if middle < span.lowerBound + third {
                span = min(max(span.lowerBound, x.upperBound), span.upperBound)...span.upperBound
            } else if middle > span.upperBound - third {
                span = span.lowerBound...max(min(span.upperBound, x.lowerBound), span.lowerBound)
            } else {
                continue
            }
            moved = true
        }
        if moved { textSpan = span }

        // The selection bar and toast: on the text's side of a fold running down; under a fold
        // running across if they fit there, above it if not; and clear of cameras.
        let side = textSide?.clamped(to: 0...size.width) ?? 0...size.width
        var bottom: CGFloat = 8
        if let across {
            bottom = size.height - across.upperBound >= overlayHeight + 16 ? 8 : size.height - across.lowerBound + 8
        }
        let strip = CGRect(
            x: side.lowerBound, y: size.height - bottom - overlayHeight - 8,
            width: side.upperBound - side.lowerBound, height: overlayHeight + 16)
        let free = areas.clearing(strip, from: .bottom)
        overlay.leading = max(side.lowerBound + 12, free.minX)
        overlay.trailing = max(size.width - side.upperBound + 12, size.width - free.maxX)
        overlay.bottom = max(bottom, size.height - free.maxY)
    }

    /// The side of a fold the text keeps to: the wider one, or the left one (the right one in
    /// right-to-left languages) when they're the same. Spans of x across `width`.
    static func side(of width: CGFloat, beside fold: ClosedRange<CGFloat>, preferringLeft: Bool) -> ClosedRange<CGFloat> {
        let start = max(0, min(width, fold.lowerBound))
        let end = max(start, min(width, fold.upperBound))
        let leftRoom = start
        let rightRoom = width - end
        let onLeft = abs(leftRoom - rightRoom) < 1 ? preferringLeft : leftRoom > rightRoom
        return onLeft ? 0...start : end...width
    }
}

/// UI tests (`--uitest`) can stand in iPhone Duo's fold and cameras on any device.
/// `--uitest-fold vertical` (or `horizontal`) puts a 32-point fold across the middle of the root
/// view, and posting the Darwin notification `dev.bible-rs.uitest.fold` flattens it or folds it
/// again. `--uitest-cameras` adds three cameras: by the top bar's tools, beside the text, and
/// under the selection bar. In UI tests the root view marks each region it keeps clear with an
/// accessibility element (see `RegionMarks`), so the tests can check that nothing is under it.
@MainActor @Observable
final class UITestAreas {
    static let shared = UITestAreas()
    static let foldNotification = "dev.bible-rs.uitest.fold"

    enum Fold: String { case vertical, horizontal }

    /// Whether to mark the regions (in UI tests), and the stand-ins asked for.
    @ObservationIgnored let marksRegions: Bool
    @ObservationIgnored let fold: Fold?
    @ObservationIgnored let cameras: Bool
    private(set) var folded = true
    @ObservationIgnored private var token: Int32 = 0

    private init() {
        let arguments = ProcessInfo.processInfo.arguments
        let testing = arguments.contains("--uitest")
        marksRegions = testing
        if testing, let i = arguments.firstIndex(of: "--uitest-fold"), arguments.indices.contains(i + 1) {
            fold = Fold(rawValue: arguments[i + 1])
        } else {
            fold = nil
        }
        cameras = testing && arguments.contains("--uitest-cameras")
        guard fold != nil else { return }
        notify_register_dispatch(Self.foldNotification, &token, .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.folded.toggle() }
        }
    }

    var simulates: Bool { fold != nil || cameras }

    /// The stand-in regions over a root view of `size`.
    func areas(in size: CGSize) -> ReservedAreas {
        var areas = ReservedAreas()
        if folded, let fold {
            switch fold {
            case .vertical: areas.folds = [CGRect(x: size.width / 2 - 16, y: 0, width: 32, height: size.height)]
            case .horizontal: areas.folds = [CGRect(x: 0, y: size.height / 2 - 16, width: size.width, height: 32)]
            }
        }
        if cameras {
            areas.occlusions = [
                CGRect(x: size.width - 72, y: 0, width: 72, height: 40),
                CGRect(x: 0, y: size.height * 0.45, width: 56, height: 72),
                CGRect(x: size.width / 2 - 40, y: size.height - 40, width: 80, height: 40),
            ]
        }
        return areas
    }
}

/// An accessibility element over each region the root view keeps clear, for UI tests: the
/// system's ("reserved-fold", "reserved-camera") and the stand-ins ("stand-in-fold",
/// "stand-in-camera"). With stand-ins they're shaded, so that screenshots show them.
struct RegionMarks: View {
    let reserved: ReservedAreas
    let standIns: ReservedAreas
    let shaded: Bool

    var body: some View {
        ZStack(alignment: .topLeading) {
            ForEach(Array(reserved.folds.enumerated()), id: \.offset) { _, r in mark(r, "reserved-fold") }
            ForEach(Array(reserved.occlusions.enumerated()), id: \.offset) { _, r in mark(r, "reserved-camera") }
            ForEach(Array(standIns.folds.enumerated()), id: \.offset) { _, r in mark(r, "stand-in-fold") }
            ForEach(Array(standIns.occlusions.enumerated()), id: \.offset) { _, r in mark(r, "stand-in-camera") }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .allowsHitTesting(false)
    }

    private func mark(_ r: CGRect, _ id: String) -> some View {
        Rectangle()
            .fill(Color.gray.opacity(shaded ? 0.3 : 0.001))
            .frame(width: r.width, height: r.height)
            .offset(x: r.minX, y: r.minY)
            .accessibilityElement()
            .accessibilityLabel(id)
            .accessibilityIdentifier(id)
    }
}
