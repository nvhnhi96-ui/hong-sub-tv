Bộ đọc chữ của Hóng Sub trên MÁY TÍNH (Windows, Mac) và TRANG WEB, từ 21/12/2026 (shop: "đưa bộ đọc v6 small lên máy tính và web").
Điện thoại Android vẫn dùng web/ocr (PP-OCRv3); iPhone dùng bộ đọc có sẵn của Apple.

det.onnx = tìm dòng chữ: PP-OCRv3 (giống web/ocr/det.onnx). Bộ tìm dòng của v6 gộp các nhãn đứng cạnh nhau thành một dòng (thanh tab cài đặt)
           và cắt đôi bong bóng tin nhắn (báo lỗi 18/12), nên giữ bộ tìm dòng v3.
rec.onnx = đọc chữ: PP-OCRv6 small, trọng số 8 bit.
keys.txt = bảng ký tự của rec.onnx.

Mô hình PP-OCRv6 small (PaddleOCR, Baidu) bản ONNX, lấy từ gói npm @arcships/light-ocr-model-ppocrv6-small 0.3.4
(đã kiểm tra theo SHA256SUMS của gói). Giấy phép Apache-2.0 (xem LICENSE-Apache-2.0.txt).
Đo thử 16/12/2026 trên 382 hình phụ đề dựng sẵn: v3 đúng từ 67%, lỗi ký tự 3,87%; v6 small đúng từ 97,1%, lỗi ký tự 0,38%;
mỗi hình chậm hơn khoảng 1,6 lần.
--- NOTICE (light-ocr, gói npm @arcships/light-ocr-model-ppocrv6-small) ---
light-ocr
Copyright 2026 light-ocr contributors

This product includes software developed by the light-ocr contributors.

Third-party licenses and notices for packaged dependencies and model
artifacts are distributed with their respective release artifacts.

PP-OCRv6 small ONNX model bundle
PaddleOCR revision: b03f46425e8ff4442b268ce449e3eef758146cd4
Detection model revision: 28fe5895c24fd108c19eb3e8479f4ab385fbfc62
Recognition model revision: b8f84f0b80c529de40b4fbb3544b84fa7233a513
Sources: official PaddlePaddle model ecology archives listed in bundles.lock.json
