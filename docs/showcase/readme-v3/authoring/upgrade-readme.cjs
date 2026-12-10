const fs=require('fs');
const old=fs.readFileSync('README.md','utf8').replace(/\r/g,'');
const media='https://raw.githubusercontent.com/Khanh-glitch/RIPPLE/__MEDIA_COMMIT__/docs/showcase/readme-v3/';
const previous='https://raw.githubusercontent.com/Khanh-glitch/RIPPLE/16167a951215c584e77eb101f2fcf0dc0bfbb957/docs/showcase/readme-v3/';
const picture=(name,alt)=>`<picture><source media="(prefers-reduced-motion: reduce)" srcset="${media}${name}-still.webp"/><img src="${media}${name}.webp" width="100%" alt="${alt}"/></picture>`;
const card=(name,title,copy,alt)=>`<td width="50%" valign="top">${picture(name,alt)}<br/><strong>${title}</strong><br/>${copy}</td>`;
const opening=old.slice(0,old.indexOf('## 01')).replace(/#01--chạm-ghép-thu/g,'#gameplay').replace(/#03--bảy-món-đồ-chơi/g,'#toybox').replace(/#05--chạy-trên-máy/g,'#run').replace(/#04--bên-dưới-mặt-nước/g,'#engineering').trim();
const sourceDetails=old.slice(old.indexOf('<details>\n<summary><strong>Cấu trúc'),old.indexOf('## 05'));
const run=old.slice(old.indexOf('## 05'));
const text=`${opening}

<a name="gameplay"></a>

## 01 / Chạm, ghép, thu

Một lần chạm tạo sóng Chọn phía đẩy, ghép hai bóng cùng màu và cùng cấp, rồi đưa chúng về lỗ phù hợp

<a href="https://ripple-five-xi.vercel.app/"><picture><source media="(prefers-reduced-motion: reduce)" srcset="${previous}gameplay-still.webp"/><img src="${previous}gameplay.webp" width="100%" alt="Gameplay thật: sóng đẩy hai bóng vàng ghép thành một, rồi đưa bóng vào lỗ cùng màu"/></picture></a>

<p align="center"><sub>Chuột hoặc chạm · Hướng dẫn bằng thao tác ngay trong game · Tiếng nước và đồ chơi theo từng hành động</sub></p>

<a name="toybox"></a>

## 02 / Một khay đồ chơi, nhiều cách giải

Mỗi món thay đổi cách mặt nước và bóng chuyển động Thử riêng từng món, rồi tìm cách để chúng tiếp sức cho nhau

<table>
<tr>
${card('fish','Cá / Dẫn một đường bóng','Quẫy đuôi, bơi theo hướng bạn chọn và đẩy bóng phía trước','Cá thật trong runtime quẫy đuôi, bơi tới và đẩy quả bóng đỏ về phía trước')}
${card('frog','Ếch / Tạo nhịp sóng','Co chân, bật nhảy và chạm nước ba lần dọc đường đã chọn','Ếch co chân rồi nhảy dọc mặt nước, tạo xung sóng khi tiếp nước')}
</tr>
<tr>
${card('chain','Bom / Nối những cú đẩy','Một vụ nổ kích quả bên cạnh, nước bung ra và đẩy bóng đi','Ba quả bom thật kích nổ lần lượt, nước bắn lên và bóng văng khỏi vùng nổ')}
${card('gather','Bowling + bọt biển / Gom rồi xả','Bowling kéo bóng lại, bọt biển giữ nước lặng rồi xả sóng khi bóp','Bowling rơi xuống gom bóng; bọt biển hấp thụ năng lượng và được bóp để xả sóng')}
</tr>
</table>

**Vịt** giữ vị trí làm điểm bật đàn hồi, nhả neo để trôi theo nước **Đá cuội** dành cho một cú búng chính xác khi cần chỉnh riêng một quả bóng

<details>
<summary><strong>Khám phá đủ bảy món</strong></summary>

| Đồ chơi | Vai trò | Thao tác sau khi thả |
| :-- | :-- | :-- |
| Đá cuội | Chỉnh một quả bóng bằng cú búng tại điểm rơi | Chọn điểm thả sát phía cần đẩy |
| Vịt cao su | Điểm bật đàn hồi hoặc vật nổi trôi theo sóng | Chạm để nhả neo, chạm lại để ghim |
| Bọt biển | Hút năng lượng sóng và hãm bóng gần nó | Chạm khi đã tích năng lượng để bóp xả |
| Bom nước | Đẩy cả nhóm bóng, nối vụ nổ qua bom gần đó | Chờ ngòi nổ hoặc chạm để kích sớm |
| Cá đồ chơi | Đưa bóng phía trước đi theo một hướng | Chọn cá rồi chỉ hướng bơi |
| Ếch đồ chơi | Ba lần tiếp nước tạo sóng dọc đường nhảy | Chọn ếch rồi chỉ hướng nhảy |
| Bóng bowling | Gom và làm dịu cụm bóng để chuẩn bị ghép | Chọn tâm cụm bóng khi thả |

Kéo đồ chơi từ khay xuống nước, hoặc chọn món rồi chạm vị trí thả Đồ chơi được giữ lệch khỏi ngón tay và có thể thả ngoài vòng phao Phao chặn bóng bằng va chạm đàn hồi, còn sóng đi qua dây phao

</details>

<a name="worlds"></a>

## 03 / Giải đố hoặc cứ nghịch nước

<table>
<tr>
<td width="50%" valign="top"><img src="${media}mode-stillwater.webp" width="100%" alt="Ảnh chơi Stillwater thật với mục tiêu, lỗ màu và khay đồ chơi của màn thứ chín"/><br/><strong>STILLWATER / 11 màn, 33 sao</strong><br/>Đọc thế bóng, tận dụng số xu và mở dần đồ chơi qua từng màn</td>
<td width="50%" valign="top"><img src="${media}mode-lab.webp" width="100%" alt="Water Lab thật với khay đủ bảy món đồ chơi và các đồ chơi được thả trên nước"/><br/><strong>WATER LAB / Tự do thử nghiệm</strong><br/>Đủ bảy món từ đầu, cùng bảy thử thách riêng trong mục Thử đồ</td>
</tr>
</table>

<p align="center"><a href="https://ripple-five-xi.vercel.app/"><strong>Mở game và thử một ý tưởng →</strong></a></p>

<a name="engineering"></a>

## 04 / Bên dưới mặt nước

**Cùng một mặt nước quyết định bóng đi đâu và người chơi nhìn thấy gì** Mô phỏng bước cố định, renderer đọc trạng thái để thể hiện sóng, độ nổi và chuyển động đồ chơi

<img src="${previous}runtime.svg" width="100%" alt="Kiến trúc RIPPLE: chuột và chạm đưa lệnh vào World 60 Hz; nước 160 × 320 dùng chung cho vật lý, WebGL2 và Canvas2D"/>

| Bài toán | Cách RIPPLE xử lý |
| :-- | :-- |
| Sóng vừa là hình ảnh vừa là công cụ chơi | World TypeScript chạy 60 Hz, mô phỏng nước 160 × 320, va chạm, ghép bóng và công năng đồ chơi cùng một bước cập nhật |
| Đồ chơi cần có chuyển động riêng | WebGL2 dùng mesh, shader và rig; Canvas2D dùng các khung hình đã bake từ cùng bộ mô hình |
| Render và tải gọn | Gộp phao và dây, giữ lại tính toán không đổi, cập nhật nước khi có thay đổi và đóng gói atlas không mất dữ liệu |
| Một file để mang theo | HTML chứa mã, mô hình, ảnh, font, 31 clip âm thanh và nhạc tổng hợp; lưu tiến trình ngay trong trình duyệt |

${sourceDetails}
<a name="run"></a>

${run}
`;
fs.writeFileSync('README.md',text.replace(/\n{3,}/g,'\n\n'));
console.log('README rebuilt with real motion galleries and compact expandable reference');
