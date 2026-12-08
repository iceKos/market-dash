# Network design — รถเข็นตลาดแตก

ข้อเสนอ v1.0 · 8 ธันวาคม 2026

เวอร์ชัน 0.1 ใช้ binary สำหรับ input และ player state ตามขนาดด้านล่าง ส่วน world state และคะแนนส่งเป็น JSON เฉพาะเมื่อเปลี่ยน รายละเอียดเรื่อง event binary และงบ bandwidth เป็นแนวทางสำหรับปรับจากผลวัดในเกม ตัวเลขด้านล่างคำนวณจาก packet layout ยังต้องวัดรวม transport จริง

## 1. เป้าหมาย

ใช้ WSS หนึ่ง connection ต่อผู้เล่น ให้รถตอบสนองทันทีที่กดและทุกเครื่องยึดผลจาก server เหมือนกัน ลดข้อมูลด้วย binary, เลขขนาดเล็ก, bit mask และส่งเฉพาะการเปลี่ยนแปลง โดยรักษาความถี่ที่จำเป็นต่อการขับและชน

| รายการ | ค่าเริ่มต้น |
| --- | --- |
| Server simulation | 30 ticks/วินาที |
| ภาพบน client | ตาม refresh ของเครื่อง เป้าหมาย 60 fps |
| State update | 15 ครั้ง/วินาที |
| Input ระหว่างเปลี่ยนทิศ | สูงสุด 30 ครั้ง/วินาที |
| Input heartbeat เมื่อทิศคงเดิม | ทุก 100 ms |
| ค่า buffer เพื่อวาดรถเพื่อน | เริ่ม 100 ms ปรับตาม jitter ภายใน 67–150 ms |
| Full state | ตอนเข้าเกม, reconnect และขอ resync |
| Player keyframe | ทุก 2 วินาที |
| Client downstream เป้าหมายเฉลี่ย | ไม่เกิน 3 KB/วินาทีของ game payload ระหว่างเล่นปกติ |
| Client upstream เป้าหมายเฉลี่ย | ไม่เกิน 0.5 KB/วินาทีของ game payload |

งบเป็นเป้าหมายเริ่มต้น ปริมาณข้อมูลจริงบนสายเพิ่มจาก WebSocket, TLS และ TCP การเริ่มห้องและการ resync มี burst ได้ ต้องบันทึกแยกจากค่าเฉลี่ยระหว่างเล่น

## 2. ส่งสิ่งใดเมื่อใด

### ส่งตอนเริ่มหรือ reconnect

- Protocol version, match ID, map ID, map version, seed และค่ากติกาที่ตกลงกัน
- รายชื่อผู้เล่น สี และข้อมูลแสดงผลที่เปิดเผยได้ตาม platform
- สถานะเต็มของรถ คะแนน คูลดาวน์ รายการของแต่ละคนตามสิทธิ์
- สินค้าบนชั้น ของที่หล่น และเวลาจบเกม

แผนที่ โมเดล เสียง ชื่อสินค้า และตำแหน่งชั้นอยู่ใน asset ของ client อ้างอิงด้วย numeric ID ตรวจ map version ก่อนเริ่ม หากต่างกันให้โหลดใหม่แทนการเล่นด้วย collider คนละชุด

### ส่งระหว่างเล่น

- Client ส่งแกนควบคุมกับการกด Dash
- Server ส่งสถานะรถที่เปลี่ยน คะแนนที่เปลี่ยน และเหตุการณ์เก็บ/ส่ง/ของหล่น
- เหตุการณ์ที่ใช้ตรงกันทุกเครื่องระบุ tick ของ server
- เสียง ฝุ่น ล้อหมุน ใบเสร็จ และการเด้งของเป็น animation ฝั่ง client จาก event
- คะแนนและ item ยังตัดสินบน server แม้ client แสดง feedback ล่วงหน้า

รายการส่วนตัวส่งเฉพาะเจ้าของ คนอื่นได้รับเพียงข้อมูลที่จำเป็นต่อภาพรถ เช่นจำนวนของและชนิดที่เห็น แผนที่ขนาดเล็กมีผู้เล่นไม่เกินหกคน จึงส่งรถทุกคันให้ทุกคนได้ เพื่อไม่ให้มีรถโผล่กะทันหันตอนเข้าใกล้

## 3. รูปแบบข้อมูล

ใช้ binary ผ่าน ArrayBuffer/DataView ฝั่ง browser และ Buffer ฝั่ง Node ตั้ง byte order เป็น little-endian ทั้งสองฝั่ง จัดทุก packet ตาม protocol version ที่เลือกตอน handshake

ข้อมูลเข้าห้องและตรวจตัวตนใช้ JSON ที่มีขนาดจำกัดได้หนึ่งช่วงก่อนเริ่ม Binary ใช้สำหรับ loop ระหว่างเล่น Launch token ต้องไม่ปรากฏใน URL ของ WebSocket หรือ log

### Client input — 8 bytes

| Field | ขนาด | ความหมาย |
| --- | --- | --- |
| type | uint8 | INPUT |
| inputSequence | uint16 | ลำดับ input |
| clientTick | uint16 | tick ที่ client ประมาณไว้ ใช้วัดและวิเคราะห์ |
| axisX | int8 | -127 ถึง 127 |
| axisZ | int8 | -127 ถึง 127 |
| buttons | uint8 | bit ของ Dash และปุ่มในอนาคต |

- ส่งเมื่อแกนควบคุมหลัง quantize เปลี่ยน โดยรวมให้ไม่เกินหนึ่ง input ต่อ simulation tick
- การปล่อยจอยส่งแกนศูนย์ที่รอบส่งถัดไปภายในประมาณ 33 ms
- ถ้าแกนคงเดิมส่ง heartbeat ทุก 100 ms เพื่อรักษาสถานะควบคุม
- Server หยุดการเคลื่อนที่เมื่อไม่ได้รับ input ใหม่เกิน 250 ms ห้ามปล่อยรถวิ่งด้วย input เก่าไม่สิ้นสุด
- Dash เป็น edge ของ inputSequence ที่ไม่เคยประมวลผล heartbeat ไม่ตั้ง Dash ซ้ำ
- Queue การกด Dash ที่ถูก rate limit ไว้ส่งครั้งถัดไป ห้ามทิ้งจนปุ่มไม่ทำงาน
- Server ตรวจแกนแล้ว normalize เวกเตอร์ ยึดคูลดาวน์และ tick ของตัวเอง ไม่เชื่อเวลาหรือความเร็วจาก client

### Player delta header — 9 bytes

| Field | ขนาด | ความหมาย |
| --- | --- | --- |
| type | uint8 | PLAYER_STATE |
| serverTick | uint16 | tick ของ state |
| baselineTick | uint16 | tick ของ player state ที่ส่งก่อนหน้า หรือค่าของ packet เองเมื่อเป็น keyframe |
| acknowledgedInput | uint16 | input ล่าสุดของผู้รับที่ประมวลผลแล้ว |
| changedPlayers | uint8 | bit mask ของที่นั่ง 0–5 |
| flags | uint8 | keyframe และสถานะ protocol |

หลัง header ต่อ record เฉพาะรถที่เปลี่ยน เรียงตามที่นั่งจาก bit mask ถ้าไม่มีรถเปลี่ยนและไม่มี input ack ใหม่ ไม่ต้องส่ง packet นี้ การวัด latency และตรวจ connection ใช้ heartbeat แยก

### Player record — 14 bytes ต่อคัน

| Field | ขนาด | การเข้ารหัส |
| --- | --- | --- |
| x | uint16 | หน่วย 1/256 ของหน่วยสนาม |
| z | uint16 | หน่วย 1/256 ของหน่วยสนาม |
| velocityX | int16 | หน่วย 1/256 ต่อวินาที |
| velocityZ | int16 | หน่วย 1/256 ต่อวินาที |
| facing | uint8 | 0–255 แทนหนึ่งรอบ |
| flags | uint8 | สถานะ Dash, เชื่อมต่อ, forfeited และการส่งของ |
| dashReadyTick | uint16 | tick ที่ใช้ Dash ได้อีก |
| shieldEndTick | uint16 | tick ที่เกราะสิ้นสุด |

ขนาด x/z รองรับสนามกว้างประมาณ 256 หน่วย ซึ่งมากกว่าสนามในคอนเซปต์ หากออกแบบสนามใหญ่กว่านี้ต้องเพิ่ม protocol version หรือเปลี่ยน origin ของพิกัด

ฝั่ง client และ server ใช้การ quantize เดียวกันสำหรับ state ที่ส่ง Client prediction ใช้ input ที่ผ่าน quantize แบบเดียวกับ server คำนวณความต่างจาก state ที่ได้รับ แล้ว replay input ที่ server ยังไม่ acknowledge ปรับภาพรถด้วยช่วงสั้น ๆ เพื่อไม่ให้กระตุก ส่วนความต่างมากหรือ teleport ต้องแก้ตำแหน่งทันที

tick 16-bit วนกลับได้ ทุกการเปรียบเทียบใช้ modular arithmetic แมตช์สี่นาทีอยู่ในช่วงเปรียบเทียบได้ของ 30 Hz ต้องมี match ID กำกับ connection และล้าง state ทุกครั้งเมื่อเริ่มแมตช์ใหม่

### เหตุการณ์โลกและคะแนน

ใช้ numeric event type และ tick ส่งเป็น batch ที่รอบส่ง state ถัดไป เหตุการณ์ยืนยันคะแนนและจบเกมส่งได้ทันทีหากไม่มี batch ใกล้ถึง

- Stock changed ใช้ stock slot ID และ occupied bit
- Drop spawn ใช้ drop ID, item type, เจ้าของเดิม, x/z, tick เปิดให้คนอื่นเก็บ และ tick หมดอายุ
- Drop removed ใช้ drop ID
- Inventory changed ส่งรหัสสินค้าและจำนวนที่เปลี่ยนให้เจ้าของ พร้อมปรับข้อมูลแสดงรถของคนอื่น
- Score changed ส่ง seat, คะแนนสะสม, จำนวนของที่ส่ง และจำนวนรายการที่ครบ
- Order changed ส่ง order ID และจำนวนสินค้าหกชนิดให้เจ้าของ
- Delivery progress ส่ง tick เริ่มและสถานะยกเลิก Client วาดแถบเอง

รายการ fixed-size ต้องคำนวณความยาวแน่นอน ส่วน batch ที่มีหลายชนิดต้องระบุจำนวน record และตรวจความยาวก่อนอ่าน ใช้ event sequence สำหรับ deduplicate และตรวจความต่อเนื่อง ไม่ใช้ event ทางภาพเป็นหลักฐานเพิ่มคะแนน

รายละเอียด byte layout ของ event แต่ละชนิดให้ยืนยันพร้อม codec เมื่อ implement ห้ามกำหนด packet length ฝั่ง client และ server ต่างกัน

## 4. Delta ที่กู้คืนได้

เก็บ baseline แยกต่อ connection เทียบข้อมูลหลัง quantize หาก state รถเปลี่ยนให้ส่ง record เต็มของรถคันนั้นก่อน เพื่อให้ decoder เรียบง่ายและตรวจสอบได้

เลื่อน baseline เมื่อ packet เข้าคิวส่งสำเร็จเท่านั้น ถ้าเลือกข้ามรอบส่งเพราะ congestion ห้ามเลื่อน baseline ถ้า receiver พบ baselineTick ไม่ตรง ให้ขอ full state และหยุดใช้ delta ที่พึ่งพาข้อมูลที่ขาด

WSS ส่งข้อมูลตามลำดับ แต่ reconnect, การล้าง buffer หรือ decoder ที่ปฏิเสธ packet ต้องยังมีทาง resync ชัดเจน Keyframe รถทุกสองวินาทีช่วยให้กลับมาตรงกัน ส่วน inventory, stock และ drops ใช้ full state ตอน resync

Full state ต้องประกอบจาก tick เดียวกัน พร้อมคะแนน inventory และ order เดียวกัน จึงไม่มีกรณีรถอยู่ tick ใหม่แต่คะแนนและของยังเป็น tick เก่า

## 5. ควบคุมคิวข้อมูลเมื่อเน็ตช้า

ใช้ bufferedAmount และเวลาตั้งแต่ acknowledge ล่าสุดเป็นสัญญาณ congestion ค่าตั้งต้น soft limit 8 KiB และ hard limit 64 KiB ต่อ connection ต้องปรับจาก playtest

- Soft limit ข้ามการสร้าง snapshot ใหม่สำหรับ socket นั้น เก็บ world state ปัจจุบันไว้ที่ server และไม่เลื่อน baseline
- เหตุการณ์สำคัญที่ยังส่งไม่ได้รวมเป็น state ล่าสุดที่ต้อง resync พร้อม event cursor แทนการต่อคิว event ยาวไม่จำกัด
- เมื่อ buffer ลดลง ส่ง full state ปัจจุบันก่อนกลับไปใช้ delta แล้วตั้ง baseline ให้ตรง
- Hard limit หรือคิวค้างต่อเนื่องเกินสองวินาที ให้เข้าสู่ recovery ปิด connection ที่ค้างและ reconnect เพื่อรับ full state
- Client ทิ้ง input ที่ยังไม่ได้ส่งแบบเก่า รักษาทิศปัจจุบัน แต่ไม่นำ Dash ที่ผ่านไปนานกลับมาสั่งใหม่หลัง reconnect
- Socket ที่ช้าต้องไม่ทำให้การจำลองหรือการส่งของผู้เล่นคนอื่นรอ

ข้อมูลที่เข้า WebSocket send queue แล้วถอนกลับไม่ได้ ต้องป้องกันการสะสมก่อนส่ง เมื่อเครือข่ายสูญเสีย packet อาจมีช่วงหยุดรอข้อมูลเดิมจาก TCP จึงยังต้องทดสอบ jitter และ loss แม้ payload มีขนาดเล็ก

เริ่มโดยปิด per-message compression สำหรับข้อความ gameplay ขนาดเล็ก เพื่อวัด bandwidth และ CPU ได้ตรงไปตรงมา ค่อยพิจารณาการบีบอัด full state เมื่อวัดแล้วคุ้มค่า

## 6. งบข้อมูลที่คำนวณได้

### Player state เต็มหกคัน

Header 9 bytes + รถหกคัน × 14 bytes = 93 bytes ต่อผู้เล่นต่อรอบส่ง

ที่ 15 รอบ/วินาที เท่ากับ 1,395 bytes/วินาทีต่อผู้เล่น และ 8,370 bytes/วินาทีขาออกจาก server ต่อห้องหกคน เฉพาะ player state

รถหนึ่งคันเปลี่ยนใช้ 23 bytes ต่อรอบส่ง หรือ 345 bytes/วินาที เมื่อส่งครบ 15 รอบ เลขจริงลดได้อีกเมื่อรถหยุดนิ่งและไม่มี ack ใหม่

### Input

8 bytes × 30 ครั้ง/วินาที = 240 bytes/วินาทีต่อคนในกรณีเปลี่ยน input ทุก tick หากคงทิศใช้ heartbeat 10 ครั้ง/วินาที = 80 bytes/วินาที

### เป้าหมายรวมระหว่างเล่น

เผื่องบ downstream เพิ่มสำหรับ stock, item, คะแนน, orders, heartbeat และ keyframe ให้ payload เฉลี่ยอยู่ประมาณ 2–3 KB/วินาทีต่อคน ทั้งแมตช์สี่นาทีมี game payload ขาลงประมาณ 480–720 KB ต่อคนตามเป้าหมายนี้

นี่เป็นการประเมินจากรูปแบบข้อความ ไม่ใช่ benchmark และไม่รวมดาวน์โหลดโมเดล เสียง ภาพ หรือ overhead ของ transport รวมทั้ง full-state burst ต้องวัดจำนวน byte จาก codec และจาก network จริงทั้งคู่

## 7. เพิ่มประสิทธิภาพโดยไม่ลดความถี่เร็วเกินไป

ลำดับที่ทำก่อนลด 15 Hz ลง คือเอาข้อความและค่าซ้ำออก, quantize, binary, delta, รวม event และควบคุม buffer เมื่อยังใช้ bandwidth เกินเป้าหมายจึงตรวจ record ที่ใช้จริงแล้วปรับเพิ่ม

ยังไม่ใช้ bit packing ระดับทุก field หรือ delta ของทุก byte ในเวอร์ชันแรก ให้ดู trace จริงก่อน เพราะการกู้ state และความถูกต้องของการชนสำคัญต่อความลื่นที่ผู้เล่นรู้สึก

Server simulation 30 Hz ต้องทำทันแม้ลดความถี่ snapshot การลด bandwidth เพียงอย่างเดียวไม่แก้ server tick ที่ช้า หรือ GPU ของโทรศัพท์ที่วาดฉากไม่ทัน

## 8. เกณฑ์ทดสอบตอน implement

- Codec encode/decode ได้ state เดิมตาม precision ที่กำหนด และปฏิเสธ packet สั้นเกินหรือ type ที่ไม่รู้จัก
- Header 9 bytes, input 8 bytes และ player record 14 bytes ตรงทั้งสองฝั่ง
- ลำดับ tick และ input ผ่านจุด wrap-around แล้วยังถูกต้อง
- รถหยุดนิ่งไม่ส่ง state ซ้ำตลอด แต่เกราะและคูลดาวน์ยังแสดงเวลาถูก
- กด Dash ครั้งเดียวแล้วได้ผลครั้งเดียว รวมกรณี input heartbeat และ reconnect
- การข้าม snapshot จาก backpressure ไม่ทำให้ baseline ของสองฝั่งต่างกัน
- Resync คืนคะแนน ของในรถ drops และรายการซื้อของจาก tick เดียวกัน
- ทดสอบ 2, 4, 6 คนด้วย RTT 50/100/150/250 ms และเงื่อนไข jitter กับ packet loss ที่บันทึกไว้
- วัด game payload, ข้อมูลจริงบนสาย, p50/p95 RTT, snapshot gap, correction distance และ frame time
- ทดสอบผ่าน Game Cloud และ WSS สาธารณะ รวมทั้งมือถือสองเครื่องจริง
- ยืนยันว่า 150 ms ยังเล่นได้ตามเกณฑ์ทีม การชนไม่ย้อนตำแหน่งบ่อย และไม่มีข้อมูลสะสมไม่จำกัด

เมื่อมีตัวเกมให้บันทึกค่าที่วัดได้ เครื่องทดสอบ จำนวนห้อง และเงื่อนไข network ไว้คู่ผลทดสอบก่อนประกาศว่าลื่นหรือใช้ bandwidth เท่าใด
