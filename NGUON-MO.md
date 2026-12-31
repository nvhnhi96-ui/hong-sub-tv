# Mã nguồn mở trong Hóng Sub cho iPhone / iPad

App Hóng Sub cho iPhone và iPad (thư mục `ios/`, `rp/`, `phone/`, `pc/` của kho này) phát hành theo giấy phép **GNU AGPL phiên bản 3** (`AGPL-3.0-only`), toàn văn ở tệp [LICENSE](LICENSE), vì app dùng chiaki-ng. Bạn được xem, sửa và phân phối lại theo đúng giấy phép đó. Tên "Hóng Sub", logo của Hóng Game Store và lời dịch game trong kho không nằm trong giấy phép này.

Mã nguồn của đúng bản trên App Store: nhánh `iphone-ban1`. Cách dựng: `.github/workflows/ios-appstore.yml`.

| Phần dùng | Phiên bản | Để làm gì | Giấy phép |
|---|---|---|---|
| [chiaki-ng](https://github.com/streetpea/chiaki-ng) | 1.10.1 | Kết nối với máy chơi game | AGPL-3.0-only (có ngoại lệ OpenSSL) |
| [Mbed TLS](https://github.com/Mbed-TLS/mbedtls) | 2.28.9 | Mã hóa kết nối | Apache-2.0 hoặc GPL-2.0 trở lên |
| [nanopb](https://github.com/nanopb/nanopb) | bản đi cùng chiaki-ng | Đóng gói tin | zlib |
| [Jerasure](https://github.com/tsuraan/Jerasure), [GF-Complete](https://github.com/ceph/gf-complete) | bản đi cùng chiaki-ng | Sửa gói tin bị mất | BSD 3 điều khoản |
| [wasm-audio-decoders](https://github.com/eshaz/wasm-audio-decoders) (opus-decoder) | | Giải mã tiếng của game | MIT; phần libopus: BSD 3 điều khoản |
| Kiểu chữ trong `ios/fonts` | | Hiện phụ đề | giấy phép mở của từng kiểu trên [Google Fonts](https://fonts.google.com) |

Tên game trong ô tìm kiếm lấy từ [Wikidata](https://www.wikidata.org) (CC0, dùng tự do), xem `ios/games`.

Phần nối chiaki-ng vào app là do Hóng Game Store viết, nằm ở `rp/mobile`. chiaki-ng được lấy nguyên bản, không sửa.

---

**English.** The Hóng Sub app for iPhone and iPad (`ios/`, `rp/`, `phone/`, `pc/`) is released under the GNU Affero General Public License v3.0 only, see [LICENSE](LICENSE), because it links chiaki-ng. The source of the App Store build is the branch `iphone-ban1`; `.github/workflows/ios-appstore.yml` builds it. The name, the logo and the game translations are not covered.
