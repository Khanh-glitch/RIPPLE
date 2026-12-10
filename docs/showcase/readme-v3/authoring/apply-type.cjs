const fs=require('fs');let t=fs.readFileSync('README.md','utf8').replace(/^\uFEFF/,'').replace(/\r/g,'');const m='https://raw.githubusercontent.com/Khanh-glitch/RIPPLE/__MEDIA_COMMIT__/docs/showcase/readme-v3/';
t=t.replace(/^<p align="right">.*?<\/p>/,`<p align="center"><a href="#gameplay"><img src="${m}nav-gameplay.svg" width="104" alt="Xem gameplay"/></a> &nbsp; <a href="#toybox"><img src="${m}nav-toybox.svg" width="104" alt="Khám phá đồ chơi"/></a> &nbsp; <a href="#engineering"><img src="${m}nav-engineering.svg" width="104" alt="Khám phá runtime"/></a></p>`);
const titles={gameplay:'Sóng là cách bạn chơi',toybox:'Một khay, nhiều cách giải',worlds:'Hai cách nghịch nước',engineering:'Bên dưới mặt nước',run:'Mang mặt hồ về máy'};
let i=0;t=t.replace(/^## 0\d \/ .*$/gm,()=>{let name=Object.keys(titles)[i++];return `<h2><picture><source media="(max-width: 640px)" srcset="${m}heading-${name}-compact.webp"/><img src="${m}heading-${name}.webp" width="100%" alt="0${i} / ${titles[name]}"/></picture></h2>`});
t=t.replace('Mô phỏng bước cố định, renderer đọc trạng thái','Mô phỏng chạy theo bước cố định; renderer đọc trạng thái');
t=t.replace('Một lần chạm tạo sóng. Chọn phía đẩy, ghép hai bóng cùng màu và cùng cấp, rồi đưa chúng về lỗ phù hợp','Một lần chạm tạo sóng. Chọn phía đẩy, ghép hai bóng cùng màu và cùng cấp, rồi đưa chúng về lỗ phù hợp.');
t=t.replace('để chúng tiếp sức cho nhau\n','để chúng tiếp sức cho nhau.\n').replace('một quả bóng\n','một quả bóng.\n').replace('qua dây phao\n','qua dây phao.\n').replace('chuyển động đồ chơi\n','chuyển động đồ chơi.\n');
// Custom source-level link targets remain readable when GitHub sanitizes picture headings.
fs.writeFileSync('README.md',t);console.log('Applied responsive typography and linked navigation');
