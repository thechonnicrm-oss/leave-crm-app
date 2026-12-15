# ลางาน CRM · เว็บแอป

หน้าเว็บของระบบลางาน CRM เปิดจากปุ่มในริชเมนูของ LINE OA (LIFF)

- ไม่มีข้อมูลพนักงานในที่เก็บนี้ ข้อมูลทั้งหมดอยู่ใน Google Sheet ของบริษัท
- แอปเรียกข้อมูลผ่าน Apps Script และแสดงเฉพาะข้อมูลของคนที่เปิดจาก LINE ที่ลงทะเบียนแล้ว
- ดูหน้าตาแบบข้อมูลตัวอย่างได้ที่ `index.html?demo=1`

ไฟล์
- `index.html` หน้าเว็บ
- `app.js` การทำงานของแอป
- `style.css` หน้าตา
- `config.js` ตั้งค่า LIFF ID และ URL ของ Apps Script
- `overview.js` แท็บ ภาพรวมบริษัท (ยอดขาย การโทร KPI) ดูข้อมูลที่ Apps Script ต้องส่งใน `docs/company-overview-api.md`
