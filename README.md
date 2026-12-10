# RIPPLE · Stillwater

Game giải đố trên mặt nước: chạm để tạo sóng, ghép bóng và đưa bóng vào lỗ cùng màu. Gồm 11 màn, 7 đồ chơi, hướng dẫn tương tác và Water Lab.

## Chạy game

Mở `dist/index.html` trực tiếp trong trình duyệt. File này chứa toàn bộ mã, ảnh, font, mô hình và âm thanh; không cần tải thêm tài nguyên khi chơi. Tiến trình được lưu trong trình duyệt.

Để sửa mã và chạy trên máy, dùng Node.js 22 trở lên:

```sh
npm ci
npm run dev
```

Mở `http://127.0.0.1:5173/`. Khi sửa mã, bản game được dựng lại; tải lại trang để xem thay đổi.

```sh
npm run typecheck
npm run build
npm run preview
```

Preview tại `http://127.0.0.1:4173/`. Khi triển khai, chỉ cần phục vụ thư mục `dist/`; lệnh build là `npm run build`.

## Cấu trúc runtime

```text
src/
  game/             Luật chơi, màn chơi, lưu tiến trình và mô phỏng nước
  client/           Giao diện, hướng dẫn chơi, thao tác chuột/chạm và CSS
  render/           WebGL2, Canvas2D, shader và chuyển động/hiệu ứng object
  audio/            Phát âm thanh và ngân hàng âm thanh đã đóng gói
  assets/           Nền nước, mô hình và hoạt hình đã đóng gói
index.html          Khung HTML đầu vào
tools/
  build.cjs         Ghép runtime thành một file HTML độc lập
  serve.cjs         Chạy bản build và theo dõi mã khi phát triển
dist/index.html    Game hoàn chỉnh để chạy hoặc triển khai
```

`src/client/app.js` điều phối vòng lặp game. Luật và vật lý nằm trong `src/game/`, không phụ thuộc giao diện. `src/render/renderer.js` nối hai renderer với phần thể hiện object dùng chung; WebGL, Canvas và shader nằm ở các file riêng. Các module được ghép theo danh sách trong `tools/build.cjs`.

Sửa luật ở `src/game/`, giao diện ở `src/client/`, hình ảnh/chuyển động ở `src/render/`, và âm thanh ở `src/audio/`. Chạy build để cập nhật `dist/index.html`; không sửa trực tiếp file đầu ra.

## Nhánh công cụ và tài liệu

[archive/development](https://github.com/Khanh-glitch/RIPPLE/tree/archive/development) giữ script kiểm tra, lời giải đã xác minh, nghiên cứu, báo cáo, ảnh/video giới thiệu, bộ tạo mô hình/âm thanh và giao diện React/Three trước đây. Xem `ARCHIVE.md` trên nhánh đó để tạo lại asset hoặc chạy các kiểm tra lịch sử.

`main` giữ runtime, asset được sử dụng, công cụ build/serve tối thiểu và thông tin nguồn cần đi kèm bản game. Build dùng asset đã đóng gói, không cần Three.js, React, Vite, FFmpeg hay Playwright.

Nguồn và giấy phép thành phần đi kèm: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
