# Thiết kế công cụ RIPPLE

Mỗi đồ chơi cần tạo ra một lựa chọn khác nhau về vị trí, thời điểm, hướng đi hoặc tài nguyên. Bản thiết kế này chuyển công cụ từ hành vi tự động sang thao tác có thể dự đoán và thử trực tiếp trong Water Lab.

## Cơ sở tham khảo

- [Cut the Rope Experiments của ZeptoLab](https://play.google.com/store/apps/details?hl=en&id=com.zeptolab.ctrexperiments.ads) giới thiệu các thiết bị khác nhau như tên lửa, nam châm, nước và giác hút; phần giới thiệu nhấn mạnh logic, thời điểm và thử nghiệm. Với RIPPLE, quyết định thiết kế là mỗi công cụ tác động vào một yếu tố khác nhau, thay vì cùng tăng lực đẩy.
- [Phỏng vấn Ron Carmel và Kyle Gabler về World of Goo 2](https://asia.gamesource-ent.com/en-SEA/news/detail/1123) mô tả các vật liệu khác nhau về khả năng tháo lắp, nâng, bơm và sử dụng chất lỏng. RIPPLE áp dụng ý tưởng về khả năng đảo ngược và trao đổi tài nguyên: vịt đóng hoặc nhả neo; bọt biển giữ rồi trả lại năng lượng sóng.
- [Tóm tắt bài Designing with Physics của Bennett Foddy tại GDC](https://www.gdcvault.com/play/1021921/Designing-with-Physics-Bend-the) đặt vấn đề về va chạm thiếu ổn định và cảm giác điều khiển khi dùng engine vật lý. Quyết định cho RIPPLE là giữ mô phỏng bước cố định, ghi lại lệnh tương tác và dùng chung tính toán hướng cho hình ngắm với hành vi thực tế.

## Quyết định cho RIPPLE

| Công cụ | Lựa chọn của người chơi | Giới hạn tạo ra tình huống |
|---|---|---|
| Đá | Chọn một bóng và phía tác động | Chỉ đánh trúng một bóng trong tầm; sóng phụ nhỏ để ít phá bố cục |
| Vịt | Giữ vật cản ở đâu, lúc nào nhả neo | Di chuyển bằng sóng khi thả nổi, không kéo dịch tức thời |
| Bọt biển | Giữ sóng hay xả vào thời điểm nào | Phải tích được nước; lúc xả tạm mất chức năng hãm, không sinh sóng miễn phí liên tục |
| Bom | Chọn lúc nổ hoặc chờ ngòi tự hết | Bán kính nổ ảnh hưởng cả cụm; nổ dây chuyền có thể giúp hoặc phá kế hoạch |
| Cá | Chỉ hướng lực đẩy liên tục | Nhiên liệu 6 giây; chỉ bắt bóng trong vùng phía trước mũi, không tự tìm lỗ đúng màu |
| Ếch | Chỉ đường cho ba xung sóng | Số bước hữu hạn; lệnh mới đổi phần đường còn lại, không dịch chuyển cú nhảy đang bay |
| Bowling | Chọn tâm hội tụ của cụm bóng | Gom và giảm động lượng; sóng kết thúc nhẹ để không làm lại vai trò phá cụm của bom |

## Tình huống thực nghiệm

Water Lab có bảy bài thử không tính sao hoặc thay đổi tiến trình chương chính. Mỗi bài giữ một câu hướng dẫn ngắn và đánh dấu mục tiêu trên mặt nước.

1. Đá đưa bóng đỏ về lỗ trong khi bóng xanh bên cạnh dịch chuyển dưới 0,25 đơn vị.
2. Vịt được nhả neo, đẩy vào vòng bằng sóng rồi neo lại.
3. Bọt biển hút một sóng rồi được người chơi chủ động vắt; không hoàn thành chỉ bằng đợi thời gian.
4. Bom cần nổ sớm để chặn hai bóng đang đi về lỗ sai; chờ ngòi tự hết không đạt cùng kết quả.
5. Cá ban đầu hướng lệch khỏi bóng lớn; người chơi cần chỉ lại hướng và vận chuyển bóng về lỗ.
6. Ếch ban đầu đi sai hướng; người chơi chỉ một tuyến ba bước để ghép và đưa bóng về lỗ.
7. Bowling hội tụ hai bóng cùng màu thành một cụm còn ở gần tâm sau khi hiệu ứng kết thúc.

## Cách đánh giá

Kiểm tra sự khác biệt về hành vi, không chỉ số lực: tác động ngoài mục tiêu của đá, khả năng dời neo, mức tích và tiêu hao của bọt biển, thời điểm nổ, vùng bắt bóng phía trước cá, đường nhảy được người chơi chỉ và khả năng giữ cụm của bowling. Mọi lệnh nhả neo, xả, nổ và chỉ đường phải phát lại được ở các lịch khung hình khác nhau. Kiểm tra thao tác trên chuột và cảm ứng, rồi kiểm tra lại lời giải và tiến trình chương chính.

Các bài thử và phép đo mô phỏng xác nhận quy tắc cùng khả năng điều khiển. Việc lựa chọn công cụ có đủ hấp dẫn trong thực tế cần tiếp tục được đánh giá khi chơi các bài thử.

## Kết quả kiểm tra bản cài đặt

Bảy tình huống đạt mục tiêu và phát lại giống nhau với ba lịch khung hình. Các kiểm tra đối chứng cho thấy:

- Trong bài đá, bóng cần bảo vệ dịch chuyển 0,18 đơn vị; dùng sóng thường ở cùng vị trí làm nó dịch chuyển 2,41 đơn vị.
- Bọt biển tích 0,345 năng lượng từ sóng thử; sau khi xả chỉ tự thu lại 0,041, không đủ ngưỡng xả tiếp 0,15. Đợi trên nước yên không tích được năng lượng.
- Kích bom sớm cứu 2 bóng, mất 0; để ngòi tự hết cứu 0, mất 2 trong cùng bố cục.
- Cá và ếch không đạt mục tiêu khi giữ hướng sai ban đầu; chỉ hướng đúng thì đạt.
- Bowling ghép cặp và giữ bóng cách tâm khoảng 0,015 đơn vị sau khi hiệu ứng kết thúc; một sóng thường tại cùng tâm không ghép được cặp này.

Đây là phép đo trong các bố cục thử cố định, không phải mức cải thiện trung bình của mọi màn. [Báo cáo mô phỏng](tool-mechanics-verification.json) và các lệnh trong `scripts/verify-tool-research.cjs` cho phép kiểm tra lại. Kiểm tra trình duyệt còn thao tác qua giao diện bằng chuột trên WebGL2 và cảm ứng trên Canvas2D; cả bảy bài hoàn thành và trả lại ván Lab cũ cùng số xu ban đầu.

## Hiệu ứng công năng trong lúc chơi

Bảng mô tả tự bật, vòng phạm vi, mũi tên lực, đồng hồ nổi và thẻ combo được bỏ khỏi các đồ chơi đang hoạt động. Hành vi thể hiện qua vật liệu, biến dạng và nước:

- Bọt biển nở, sẫm màu và chìm thấp hơn khi tích nước. Khi vắt, nó ép dẹt và giãn ngang rồi trở lại hình dạng ban đầu. Hướng của vật neo được giữ ổn định, không quay theo các vận tốc rất nhỏ.
- Vùng hút làm dịu chuyển động trang trí của mặt nước và hút các vệt bọt nhỏ về vật. Vùng lắng mở trong lúc xả; sóng xả dùng trường nước thật và một lượng nhỏ vệt nước vỡ để làm rõ nhịp vắt.
- Bowling chìm và mờ đi dưới nước. Hõm nước có độ cao và pháp tuyến khớp nhau, khiến khúc xạ và ánh sáng uốn cùng hướng bóng hội tụ. Hõm tăng dần, giữ trong nhịp gom rồi hạ nhẹ về mặt nước đang mô phỏng, không có viền cứng tại ranh giới.
- Cá có khớp đuôi và vây riêng; biên độ và nhịp quẫy tăng dần khi động cơ hoặc tiếp xúc thân đang đẩy bóng phía trước. Khi bóng rời cá, nhịp quẫy dịu dần. Vệt nước ra từ vùng đuôi đang quẫy, không phải đường lực nối vào bóng.
- Ếch co chân và hạ người ở cuối thời gian chờ, rồi duỗi chân sau khi rời nước. Trên không nó thu chân dần, đưa chân trước ra đỡ, sau đó ép người xuống và hồi nhẹ lúc đáp. Bóng đổ mềm, rộng và nhạt hơn khi ếch lên cao. Mỗi xung sóng vẫn gắn với lần chạm nước thật, đủ ba lần; đổi đích giữa không trung chỉ đổi các bước sau.
- Vịt lấy độ cao và độ dốc tại năm điểm dưới thân để nhún/nghiêng qua lò xo tắt dần. Xung va chạm thật làm nó nghiêng theo phía bị đẩy và lắc nhẹ rồi hồi; nước yên không có nhịp lắc hình sin chạy liên tục.
- Khi neo, vịt bị lò xo vật lý giữ quanh vị trí nghỉ và có dây nối ở đuôi chìm xuống nước; dây chùng/căng theo độ kéo. Khi nhả, dây hạ và mờ đi, vịt trôi bằng vận tốc vật lý đang có và quay từ từ theo dòng. Neo lại giữ hướng hiện tại, không xoay hay kéo vịt về điểm cũ. Các ký hiệu neo bật lên đã được bỏ.
- Bóng để lại vệt nước ngắn theo đường đi thật; phối hợp hiện qua các tác động nối tiếp nhau thay vì thẻ công thức.

Chỉ giữ dấu ngắm nhỏ và đường dự kiến ngắn khi đang kéo đồ hoặc chỉ đường. Các vệt nước và biến dạng bám theo đồng hồ mô phỏng và dừng khi tạm dừng; giảm chuyển động làm thưa các hạt trang trí.

`offline/water-motion.js` tạo một bản sao bề mặt phục vụ cả WebGL2 và Canvas2D; không ghi vào trường nước vật lý, vị trí bóng hoặc lực công cụ. Các kiểm tra ở `scripts/verify-natural-water.cjs` xác nhận độ dốc phù hợp với hõm, biên hồi êm, biến dạng vật liệu và tính toàn vẹn bộ đệm vật lý. `scripts/verify-natural-motion.mjs` kiểm tra nhịp hút/xả, mức ép và hồi của mô hình thật, bóng ghép được khi bowling gom, mặt nước trở về và hiệu ứng dừng khi tạm dừng trên chuột/WebGL2 và cảm ứng/Canvas2D.

Khớp đuôi/vây/chân được giữ trong dữ liệu mô hình nén và xoay quanh điểm khớp, thay vì xoay nguyên hình đồ chơi. Các tư thế của bản Canvas2D được dựng từ cùng mô hình và cùng phép biến đổi; cá có năm mức sức đẩy để tránh chuyển nhịp đột ngột. Animation chỉ đọc trạng thái, dừng theo đồng hồ ván khi tạm dừng và không thêm lực, thời gian nhảy hay lượt nhảy. Kiểm tra ở `scripts/verify-creature-motion.cjs` và `scripts/verify-creature-view.mjs` bao gồm lực tiếp xúc, điểm khớp, đầu cá cố định, các pha ếch nối liền nhau, ba lần đáp, khớp GPU, nhiều tư thế sprite, thao tác chuột/cảm ứng và tạm dừng.

`offline/duck-motion.js` giữ trạng thái nhún, nghiêng, xoay và dây theo từng ván; không ghi vào vị trí hay vận tốc vật lý. Sự kiện va chạm mang hướng và độ lớn xung lực thật để phản ứng đúng phía. Bản Canvas2D chiếu độ nghiêng vào hình vẽ, bản WebGL2 nghiêng mô hình thật. Kiểm tra `scripts/verify-duck-motion.cjs` và `scripts/verify-duck-view.mjs` bao gồm nước yên, sóng, va chạm tắt dần, trôi thật sau nhả, neo lại liên tục, khung hình chạm nước đầu tiên, tạm dừng, bản chuột/3D và cảm ứng/giảm chuyển động.

Bom nước giữ yên trong phần đầu ngòi, sau đó rung mềm với biên độ và nhịp tăng dần, căng nhẹ trước khi vỡ. Vụ nổ dùng các mảng nước không đối xứng đứt ra thành giọt theo trọng lực; khi rơi về mặt nước chúng thành bọt ngắn. Vệt sau bóng chỉ được tăng ở những bóng nhận xung lực nổ thật, theo quỹ đạo đang chạy, không nối thành đường từ bom đến bóng.

Bom bị kích thật có một nhịp giật theo phía vụ nổ, lóe nhỏ tại nút buộc và ngòi rút ngắn theo đúng mô phỏng. Các giọt nước truyền hướng giữa hai vụ nổ chỉ xuất hiện khi có sự kiện rút ngắn ngòi; đặt bom gần nhau không vẽ liên kết. Bỏ dấu tia sét và lớp hạt nổ chung trước đây; không thêm vòng phạm vi hay mũi tên. Giảm chuyển động làm nhẹ nhịp rung và thưa giọt nước; tạm dừng giữ nguyên cả mô hình và quỹ đạo giọt.

`offline/bomb-motion.js` chỉ đọc sự kiện có số tick, danh tính nguồn/đích và hướng xung lực. Ngòi 2 giây, lực, phạm vi và độ trễ dây chuyền được giữ nguyên. Kiểm tra `scripts/verify-bomb-motion.cjs` và `scripts/verify-bomb-view.mjs` xác nhận mức rung tăng, giọt bay/rơi/hết tuổi, vệt trên bóng bị đẩy, ba bom nổ tuần tự, bom xa không bị kích, tạm dừng và hai chế độ hiển thị.
