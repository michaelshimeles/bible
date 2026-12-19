import XCTest
import notify

/// The layout iPhone Duo asks for: the text, the top bar and the selection bar stay clear of the
/// fold and the cameras, and closing, opening and folding the phone keeps your place. On other
/// devices the app stands in a fold and cameras of its own (`--uitest-fold`, `--uitest-cameras`),
/// so all but the hinge test run everywhere. That one needs the iPhone Duo simulator and an XCTest
/// with the hinge API (see `Hinge`).
final class DuoUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() {
        continueAfterFailure = false
        app = XCUIApplication()
    }

    private func launch(_ arguments: [String] = []) {
        app.launchArguments = ["--uitest"] + arguments
        app.launch()
        XCTAssertTrue(app.buttons["reference"].waitForExistence(timeout: 10))
    }

    func testTextAndBarsKeepToOneSideOfAFoldRunningDown() {
        launch(["--uitest-fold", "vertical"])
        app.go(to: "rom 8:28", chapter: "Romans 8")
        let fold = app.region("stand-in-fold")
        XCTAssertTrue(fold.waitForExistence(timeout: 3))
        snap("fold-down")
        app.expectClear(of: fold.frame, verses: romans8)
        let depth = app.depth(of: "Romans 8:28")

        // Opened flat, the text takes the whole width at the same place. Folded, it keeps to its
        // side once more.
        toggleFold()
        XCTAssertTrue(fold.waitForNonExistence(timeout: 3), "the fold stayed")
        app.expectPlace("Romans 8", "Romans 8:28", depth: depth, after: "opening flat")
        toggleFold()
        XCTAssertTrue(fold.waitForExistence(timeout: 3), "the fold didn't come back")
        app.expectPlace("Romans 8", "Romans 8:28", depth: depth, after: "folding again")
        app.expectClear(of: fold.frame, verses: romans8)

        app.select("Romans 8:28")
        let toast = app.copySelection(toast: "Copied Romans 8:28")
        app.expectClear(of: fold.frame, verses: [], toast: toast)
        app.select("Romans 8:28")
        XCTAssertTrue(app.selectionAction("Copy").exists)
        snap("fold-down-selection")
        app.expectClear(of: fold.frame, verses: [], selection: true)
    }

    func testReaderStopsAboveAFoldRunningAcross() {
        launch(["--uitest-fold", "horizontal"])
        app.go(to: "rom 8:28", chapter: "Romans 8")
        let fold = app.region("stand-in-fold")
        XCTAssertTrue(fold.waitForExistence(timeout: 3))
        XCTAssertLessThanOrEqual(app.reader.frame.maxY, fold.frame.minY + 0.5, "the reader runs past the fold")
        XCTAssertTrue(app.verse("Romans 8:28").isHittable)
        app.expectClear(of: fold.frame, verses: romans8)
        let depth = app.depth(of: "Romans 8:28")

        app.select("Romans 8:28")
        XCTAssertTrue(app.selectionAction("Copy").exists)
        snap("fold-across-selection")
        app.expectClear(of: fold.frame, verses: [], selection: true)
        let toast = app.copySelection(toast: "Copied Romans 8:28")
        app.expectClear(of: fold.frame, verses: [], toast: toast)

        toggleFold()
        XCTAssertTrue(fold.waitForNonExistence(timeout: 3), "the fold stayed")
        XCTAssertGreaterThan(app.reader.frame.maxY, app.frame.maxY - 1, "opened flat, the reader should fill the screen")
        app.expectPlace("Romans 8", "Romans 8:28", depth: depth, after: "opening flat")
    }

    func testBarsAndTextStepAroundCameras() {
        launch(["--uitest-cameras"])
        let cameras = app.descendants(matching: .any).matching(identifier: "stand-in-camera")
        XCTAssertTrue(cameras.firstMatch.waitForExistence(timeout: 3))
        let frames = cameras.allElementsBoundByIndex.map(\.frame)
        XCTAssertEqual(frames.count, 3)
        // The device's own cameras, on iPhone Duo: the bars keep clear of them too.
        let real = app.descendants(matching: .any).matching(identifier: "reserved-camera")
            .allElementsBoundByIndex.map(\.frame)
        add(XCTAttachment(string: "stand-ins \(frames), the device's \(real)"))
        for frame in real { app.expectClear(of: frame, verses: []) }
        snap("cameras")
        let john = (1...12).map { "John 1:\($0)" }
        // The text keeps clear of the camera beside it (at the leading edge). It scrolls on under
        // the others, as under the status bar; the bars keep clear of all three.
        for frame in frames { app.expectClear(of: frame, verses: frame.minX < 1 ? john : []) }
        // Only the camera beside the text moves it in; the column keeps most of the width.
        XCTAssertGreaterThan(
            app.verse("John 1:1").frame.width, app.reader.frame.width / 2, "the cameras squeezed the text")

        app.select("John 1:4")
        XCTAssertTrue(app.selectionAction("Copy").exists)
        snap("cameras-selection")
        for frame in frames { app.expectClear(of: frame, verses: [], selection: true) }
        let toast = app.copySelection(toast: "Copied John 1:4")
        for frame in frames { app.expectClear(of: frame, verses: [], toast: toast) }
    }

    /// iPhone Duo itself: closed, opened, rotated and partly folded, with your place kept
    /// throughout and nothing on the fold.
    func testDuoClosedOpenRotatedAndFolded() throws {
        guard Hinge.current != nil else {
            throw XCTSkip("No hinge: not an iPhone Duo, or this XCTest has no XCUIDevice.hinge")
        }
        addTeardownBlock { restoreSize() }
        launch()
        app.go(to: "rom 8:28", chapter: "Romans 8")
        let depth = app.depth(of: "Romans 8:28")
        var frames: [String: CGRect] = [:]
        for step in resizes() + [("folded, landscape", { XCUIDevice.shared.orientation = .landscapeLeft })] {
            step.apply()
            sleep(2)
            let fold = app.region("reserved-fold")
            add(XCTAttachment(string: "\(step.name): app \(app.frame), fold \(fold.exists ? "\(fold.frame)" : "none")"))
            snap("duo-\(step.name)")
            frames[step.name] = app.frame
            app.expectPlace("Romans 8", "Romans 8:28", depth: depth, after: step.name)
            for id in TopBarIDs.all { XCTAssertTrue(app.buttons[id].isHittable, "\(id) after \(step.name)") }
            if step.name.hasPrefix("folded") {
                XCTAssertTrue(fold.waitForExistence(timeout: 5), "no fold region after \(step.name)")
                app.expectClear(of: fold.frame, verses: romans8)
                app.select("Romans 8:28")
                app.expectClear(of: fold.frame, verses: [], selection: true)
                app.selectionAction("Clear selection").tap()
            }
        }
        XCTAssertNotEqual(frames["closed"], frames["open"], "closing should move the app to the outer display")
    }

    private let romans8 = (26...30).map { "Romans 8:\($0)" }

    private func toggleFold() {
        notify_post("dev.bible-rs.uitest.fold")
    }

    private func snap(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}

/// The top bar's controls.
enum TopBarIDs {
    static let all = ["reference", "translation", "search", "settings", "study"]
}

/// The ways to resize the app on this device, ending as it started: rotating it, and on iPhone
/// Duo also closing, opening and partly folding it. Undo with `restoreSize()`.
func resizes() -> [(name: String, apply: () -> Void)] {
    var steps: [(name: String, apply: () -> Void)] = [
        ("landscape", { XCUIDevice.shared.orientation = .landscapeLeft }),
        ("portrait", { XCUIDevice.shared.orientation = .portrait }),
    ]
    if let hinge = Hinge.current {
        steps += [
            ("closed", { hinge.angle = 0 }),
            ("closed, landscape", { XCUIDevice.shared.orientation = .landscapeLeft }),
            ("closed, portrait", { XCUIDevice.shared.orientation = .portrait }),
            ("open", { hinge.angle = .pi }),
            ("folded", { hinge.angle = .pi / 2 }),
        ]
    }
    return steps
}

func restoreSize() {
    XCUIDevice.shared.orientation = .portrait
    Hinge.current?.angle = .pi
}

/// iPhone Duo's hinge: `XCUIDevice.hinge` and `XCUIHinge.angle` (radians; we take pi as open, 0 as
/// closed and pi/2 as partly folded). Apple documents them, but Xcode 27.1's SDK doesn't declare
/// them, so the tests look them up when they run. `nil` on a device without a hinge, or with an
/// XCTest that doesn't have them.
final class Hinge {
    private let hinge: NSObject

    private init(_ hinge: NSObject) { self.hinge = hinge }

    static var current: Hinge? {
        let device = XCUIDevice.shared
        guard device.responds(to: NSSelectorFromString("hinge")),
            let hinge = device.value(forKey: "hinge") as? NSObject,
            hinge.responds(to: NSSelectorFromString("setAngle:"))
        else { return nil }
        return Hinge(hinge)
    }

    var angle: CGFloat {
        get { CGFloat((hinge.value(forKey: "angle") as? NSNumber)?.doubleValue ?? 0) }
        set { hinge.setValue(NSNumber(value: Double(newValue)), forKey: "angle") }
    }
}

extension XCUIApplication {
    var reference: XCUIElement { buttons["reference"] }
    var reader: XCUIElement { scrollViews["reader"] }

    func verse(_ id: String) -> XCUIElement { staticTexts[id] }

    /// Taps a verse to select it, and once more if the selection bar doesn't come up. Seen on a
    /// busy simulator: just after launch a verse can report a frame a third of its real size for
    /// a moment, so the tap lands on the page and only hides the bars.
    func select(_ id: String, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(verse(id).waitForExistence(timeout: 5), "no \(id)", file: file, line: line)
        verse(id).tap()
        if !buttons["Clear selection"].waitForExistence(timeout: 2) { retry("selecting \(id)") { verse(id).tap() } }
        XCTAssertTrue(buttons["Clear selection"].waitForExistence(timeout: 3), "\(id) wasn't selected", file: file, line: line)
    }

    /// Copies the selection and returns where the toast came to rest, read at once: it's gone 1.6
    /// seconds later. Taps Copy once more if no toast comes up, since the simulator sometimes
    /// drops a tap's touch-up and leaves the button pressed.
    @discardableResult
    func copySelection(toast: String, file: StaticString = #filePath, line: UInt = #line) -> CGRect {
        let message = staticTexts[toast]
        selectionAction("Copy").tap()
        var shown = message.waitForExistence(timeout: 2)
        if !shown, buttons["Copy"].exists {
            retry("copying") { buttons["Copy"].tap() }
            shown = message.waitForExistence(timeout: 2)
        }
        XCTAssertTrue(shown, "no \"\(toast)\"", file: file, line: line)
        guard shown else { return .null }
        // It slides up into place: read where it comes to rest.
        var frame = message.frame
        for _ in 0..<6 {
            usleep(150_000)
            guard message.exists else { break }
            let next = message.frame
            if next == frame { break }
            frame = next
        }
        return frame
    }

    /// Runs a second try, noting it in the test's results so retries stay visible.
    private func retry(_ what: String, _ action: () -> Void) {
        XCTContext.runActivity(named: "Retried \(what): the first tap had no effect") { _ in action() }
    }

    /// The mark over a region the app keeps clear (see RegionMarks): "reserved-fold" or
    /// "reserved-camera" for the device's, "stand-in-fold" or "stand-in-camera" for stand-ins.
    func region(_ id: String) -> XCUIElement {
        descendants(matching: .any)[id]
    }

    /// Goes to a typed reference from the Books sheet and waits for its chapter.
    func go(to query: String, chapter: String, file: StaticString = #filePath, line: UInt = #line) {
        reference.tap()
        let field = searchFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 3), file: file, line: line)
        field.tap()
        field.typeText(query + "\n")
        waitForChapter(chapter, file: file, line: line)
    }

    /// Waits for the top bar to name a chapter.
    func waitForChapter(_ title: String, file: StaticString = #filePath, line: UInt = #line) {
        let shown = XCTNSPredicateExpectation(
            predicate: NSPredicate(format: "label BEGINSWITH %@", title + "."), object: reference)
        XCTAssertEqual(
            XCTWaiter.wait(for: [shown], timeout: 10), .completed, "expected \(title), saw \(reference.label)",
            file: file, line: line)
    }

    /// How far a verse's first line sits below the top bar.
    func depth(of id: String) -> CGFloat {
        verse(id).frame.minY - reference.frame.maxY
    }

    /// The verse is still on screen, within a line of where it was under the top bar.
    func expectPlace(
        _ chapter: String, _ id: String, depth: CGFloat, after change: String,
        file: StaticString = #filePath, line: UInt = #line
    ) {
        waitForChapter(chapter, file: file, line: line)
        XCTAssertTrue(verse(id).isHittable, "\(id) left the screen after \(change)", file: file, line: line)
        XCTAssertEqual(
            self.depth(of: id), depth, accuracy: 44, "\(id) moved more than a line after \(change)",
            file: file, line: line)
    }

    /// Nothing on screen overlaps `region`: the verses' text where the reader shows it, the top
    /// bar's controls, with `selection` the selection bar's, and a toast where it came up.
    func expectClear(
        of region: CGRect, verses ids: [String], selection: Bool = false, toast: CGRect? = nil,
        file: StaticString = #filePath, line: UInt = #line
    ) {
        // Shared edges aren't overlaps.
        let region = region.insetBy(dx: 0.5, dy: 0.5)
        let shown = reader.frame
        for id in ids where verse(id).exists {
            let visible = verse(id).frame.intersection(shown)
            XCTAssertFalse(
                !visible.isNull && visible.intersects(region), "\(id) at \(verse(id).frame) is under \(region)",
                file: file, line: line)
        }
        var controls = TopBarIDs.all
        if selection {
            controls += ["Clear selection", "Remove highlight", "Note", "Copy", "Share"]
            controls += ["Yellow", "Green", "Blue", "Pink", "Purple", "Orange"].map { "Highlight \($0)" }
            // The bookmark button reads "Saved" once the verses are bookmarked.
            controls.append(buttons["Saved"].exists ? "Saved" : "Bookmark")
        }
        for id in controls {
            let control = buttons[id].firstMatch
            XCTAssertTrue(control.exists, "no \(id)", file: file, line: line)
            XCTAssertFalse(
                control.frame.intersects(region), "\(id) at \(control.frame) is under \(region)", file: file, line: line)
        }
        if let toast {
            XCTAssertFalse(toast.intersects(region), "the toast at \(toast) is under \(region)", file: file, line: line)
        }
    }
}
