Mô hình đọc chữ PP-OCRv6 (PaddleOCR, Baidu) bản ONNX, giấy phép Apache-2.0 (xem LICENSE-Apache-2.0.txt), lấy từ hai gói npm
@arcships/light-ocr-model-ppocrv6-tiny 0.1.0 và @arcships/light-ocr-model-ppocrv6-small 0.3.4 (đã kiểm tra theo SHA256SUMS của gói).
Hóng Sub dùng để đọc chữ ngay trên máy, hai bộ cùng lúc:
det.onnx = tìm dòng chữ: vẫn là bộ PP-OCRv3 cũ (gói RapidOCR 1.2.3, ch_PP-OCRv3_det_infer.onnx); cách ghép bong bóng, tab, menu của app đã chỉnh theo nó;
fast/rec.onnx, fast/keys.txt = đọc chữ nhanh, bản tiny (rec/inference.onnx, rec/dictionary.json của gói tiny): đọc mọi dòng trước;
rec.onnx, keys.txt = đọc chữ chính xác, bản small (rec/inference.onnx của gói small, trọng số lưu 8 bit; rec/dictionary.json):
đọc lại dòng nào bộ nhanh chưa chắc (độ chắc dưới 0,98).
Đo 18/12/2026 trên 300 hình dựng sẵn (máy thử): v3 cũ đúng từ 72,7%, 126 ms; small một mình 94,0%, 187 ms; tiny một mình 88,0%,
55 ms; hai bộ cùng lúc 93,7%, 102 ms; tìm dòng bằng bộ v3 cũ + hai bộ đọc v6: 93,7% đúng từ, 96,3% khớp kho, 100 ms
(cách đang dùng: bộ tìm dòng tiny của v6 gộp các tab, nhãn gần nhau thành một dòng trên game thật, 18/12 15:48).
Trước 18/12/2026 dùng PP-OCRv3 (gói RapidOCR 1.2.3). Đo thử 16/12/2026 trên 382 hình phụ đề dựng sẵn: v3 đúng từ 67%, lỗi ký tự 3,87%;
v6 small đúng từ 97,1%, lỗi ký tự 0,38%.

--- NOTICE (light-ocr, gói npm @arcships/light-ocr-model-ppocrv6-small và -tiny) ---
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
PP-OCRv6 tiny ONNX model bundle
PaddleOCR revision: b03f46425e8ff4442b268ce449e3eef758146cd4
Detection model revision: 2ba1506c0380b8f0b03dd142459aac66d4421f6c
Recognition model revision: 2612ab37152ae0a677521bae4e1e3d4fb4cf7c30
Sources: official PaddlePaddle model ecology archives listed in bundles.lock.json
