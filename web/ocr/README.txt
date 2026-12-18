Mô hình đọc chữ PP-OCRv6 small (PaddleOCR, Baidu) bản ONNX, lấy từ gói npm @arcships/light-ocr-model-ppocrv6-small 0.3.4
(đã kiểm tra theo SHA256SUMS của gói). Giấy phép Apache-2.0 (xem LICENSE-Apache-2.0.txt). Hóng Sub dùng để đọc chữ ngay trên máy.
det.onnx = det/inference.onnx; rec.onnx = rec/inference.onnx, phần nhận chữ lưu trọng số 8 bit (nhỏ hơn, nhanh hơn một chút);
keys.txt = bảng ký tự lấy từ rec/dictionary.json.
Trước 18/12/2026 dùng PP-OCRv3 (gói RapidOCR 1.2.3). Đo thử 16/12/2026 trên 382 hình phụ đề dựng sẵn: v3 đúng từ 67%, lỗi ký tự 3,87%;
v6 small đúng từ 97,1%, lỗi ký tự 0,38%.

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
