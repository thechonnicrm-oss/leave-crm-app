# API `companyOverview` สำหรับหน้า ภาพรวมบริษัท

หน้า **ภาพรวม** (แท็บ 📊) เรียก Apps Script ตัวเดิมด้วย `api: 'companyOverview'` ผ่านช่องทางเดียวกับ API อื่น (`{ api, idToken, args }` แล้วตอบ `{ ok, data }`)
ตอนนี้หน้าเว็บพร้อมแล้ว และดูได้ด้วยข้อมูลตัวอย่างที่ `index.html?demo=1` ฝั่ง Apps Script ยังต้องเพิ่ม 2 อย่าง ตามด้านล่าง

## 1. สิทธิ์เห็นแท็บ

ใน `me` ให้ส่ง `canOverview: true` เฉพาะคนที่ควรเห็น (เช่น เทรนเนอร์ หัวหน้าฝ่าย ผู้ดูแลระบบ) แท็บจะซ่อนถ้าไม่มีค่านี้
ใน `companyOverview` ต้องเช็คสิทธิ์ซ้ำฝั่งเซิร์ฟเวอร์ และส่งเฉพาะ Unit ที่คนนั้นดูแล

## 2. `companyOverview(args)`

### args (ตัวกรองจากหน้าเว็บ)

| ช่อง | ชนิด | ความหมาย |
|---|---|---|
| `months` | `string[]` เช่น `['2026-12']` | เดือนที่เลือก (ว่าง = เดือนปัจจุบัน) |
| `weeks` | `number[]` 1–5 | Week ในเดือน (Week 1 = วันที่ 1–7, Week 2 = 8–14 …) ว่าง = ทั้งเดือน |
| `from`, `to` | `'YYYY-MM-DD'` หรือ `''` | ช่วงวันที่เอง ถ้ามีทั้งคู่ใช้แทน months/weeks |
| `team` | `string` | ชื่อทีม หรือ `''` = ทุกทีม |
| `unit` | `string` | รหัส Unit หรือ `''` |
| `staff` | `string` | id พนักงาน หรือ `''` |

ช่วงก่อนหน้า (ใช้เทียบ %) = ช่วงเดียวกันเลื่อนถอยไปเท่าจำนวนเดือนที่เลือก เช่น 1–15 ธ.ค. เทียบ 1–15 พ.ย.
`to` ไม่เกินวันที่มีข้อมูลล่าสุด

### data ที่ต้องตอบ

```js
{
  options: {
    months: ['2026-07', …, '2026-12'],          // เดือนให้เลือก เก่า → ใหม่
    teams: ['ทีมบีเวอร์', 'ทีมแตงโม'],            // ลำดับนี้กำหนดสีในกราฟ ให้คงที่
    units: [{ code: 'U2', name: 'ครีมสมุนไพร', team: 'ทีมบีเวอร์' }, …],  // ลำดับนี้กำหนดสีเหมือนกัน
    staff: [{ id: '69048', nick: 'น้อยหน่า', unit: 'U7' }, …]
  },
  period: { from, to, prevFrom, prevTo, asOf, monthKeys: ['2026-12'] },   // asOf = วันที่ข้อมูลล่าสุด
  rules:  { answerRate: 60, callsPerDay: 110, talkPerDay: 120, reorderRate: 30 },  // เกณฑ์ KPI
  kpi: {
    target,        // เป้ารวมของ Unit ที่กรอง (เฉพาะที่บันทึกเป้าไว้)
    sales, salesPrev, orders, ordersPrev,   // ไม่รวมยกเลิก/ตีคืน
    calls, callsPrev, answered,             // สายโทรออก / รับสาย
    talkMin, talkDays,                      // นาที Talk Time รวม / จำนวนคน-วันที่บันทึก Talk Time
    callDays,                               // จำนวนคน-วันที่มีโทรออก (ใช้หาร โทรเฉลี่ย/คน/วัน)
    reorderClosed, reorderTotal,            // ปิด Reorder ได้ / ลูกค้า Reorder ทั้งหมด
    staffCount                              // พนักงานที่มีข้อมูลในช่วงนี้
  },
  monthly: [{ key: '2026-01', sales, target, partial: false }, …],   // 12 เดือนล่าสุด ไม่ขึ้นกับเดือนที่เลือก
  byUnit:  [{ unit, name, team, target, sales, salesPrev, orders, calls }, …],
  forecast: {                                // คิดจากเดือนปัจจุบันเสมอ
    lastKey, lastSales, curKey, curSales, daysPassed, daysInMonth, target,
    teams: [{ team, units: ['U2','U3'], target, sales }, …]
  },
  dailyByTeam: { days: ['2026-12-01', …], teams: [{ name, values: [ยอดต่อวัน, …] }, …] },
  callsByUnit: { months: ['2026-01', …], units: [{ unit, values: [โทรออกต่อเดือน หรือ null, …] }, …] }
}
```

หน้าเว็บคำนวณเองจากตัวเลขดิบเหล่านี้: % ถึงเป้า, บิลเฉลี่ย, % รับสาย, ค่าเฉลี่ยต่อคนต่อวัน, % ปิด Reorder, % เทียบช่วงก่อน, ยอดคาดการณ์ (= ยอดเฉลี่ยต่อวันปฏิทิน × จำนวนวันในเดือน)

## ข้อมูลที่ต้องมีใน Google Sheet

- **ออเดอร์**: วันที่ออเดอร์, รหัสพนักงาน, Unit, ยอดเงิน, สถานะ (ยกเลิก/ตีคืน), เป็น Reorder หรือไม่
- **การโทรรายวัน**: วันที่, รหัสพนักงาน, โทรออก, รับสาย, นาที Talk Time
- **เป้ายอดขาย**: เดือน, Unit, เป้า
- **ทีม ↔ Unit**: Unit นี้อยู่ทีมไหน (พนักงาน ↔ Unit มีอยู่แล้วในชีตพนักงาน)
