/* 16/12/2026 (audit; shop: "iphone vẫn miễn phí"): the key that signs the iPhone app's ticket for the shared library's
   server (hongsub-kho, kho/src/index.js: IOSKEY). It is never kept in the repository: the App Store build
   (.github/workflows/ios-appstore.yml) writes it here from the repository secret HSIOS_KHO_KEY. Empty: no ticket, and
   the server gives only the free games' lines (as on other machines without VIP). */
enum KhoKey {
    static let secret = ""
}
