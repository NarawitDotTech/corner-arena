# Optional physical paddle tracking

Bare hands need no marker. For a physical paddle, try the red rubber mode first. Keep a single red face in view and remove red round objects from the background. Tilt the paddle toward the webcam under the display. Keep your shoulders visible. An obscured wrist is allowed, although roll is held at its last estimate when the handle direction is unknown.

## AprilTag setup

1. Open [public/apriltag.svg](public/apriltag.svg) in a browser. Print at actual size (100%) on matte white paper with headers and footers off. The black square should measure 78 mm across. Leave 13 mm of white paper on every side for a 104 mm square overall. Do not mirror it.
2. Center the paper flat on one face of the paddle. With the handle pointing down, keep the top of the printed page up. Attach from behind the paper so the pattern and white margin stay unobstructed. Avoid shiny tape over the print.
3. Choose table tennis, your playing hand, and AprilTag. Hold the marked face still toward the lens while calibrating. Use a comfortable range. For a low camera, aim slightly down at the lens. Keep the entire square in the camera preview, including the white border.
4. If the tag is lost, try stronger diffuse lighting, turn the face toward the lens and move closer. Use one tag only. A black square at least 30 pixels wide in the 640-pixel tracking image is preferable. Fast blur, a covered corner, or edge-on turns can interrupt tracking. Return to bare hands if necessary.

The local detector reads only AprilTag 16h5 ID 0 from the mirrored camera image. It estimates rotation and depth from the projected quadrilateral and size change. These estimates depend on lighting, resolution and lens geometry. This is an original single-code reader, not the full AprilRobotics library. The printed grid follows the [official 16h5 ID 0 image](https://github.com/AprilRobotics/apriltag-imgs/blob/master/tag16h5/tag16_05_00000.png). See [the upstream family license](licenses/AprilTag.txt).

## การใช้ไม้ปิงปองจริง

เล่นด้วยมือเปล่าได้โดยไม่ต้องติดป้าย หากใช้ไม้จริง ให้ลองโหมดหน้ายางสีแดงก่อน หันหน้ายางเข้าหากล้อง เก็บวัตถุทรงกลมสีแดงอื่นออกจากฉาก และให้กล้องเห็นไหล่ทั้งสองข้าง หากมองไม่เห็นข้อมือ ระบบจะใช้มุมหมุนด้ามไม้ล่าสุด

1. เปิดไฟล์ public/apriltag.svg แล้วพิมพ์บนกระดาษขาวผิวด้านที่ขนาดจริง 100% ปิดหัวกระดาษและท้ายกระดาษ อย่ากลับภาพ สี่เหลี่ยมสีดำกว้าง 78 มม. ตัดโดยเหลือขอบสีขาวด้านละ 13 มม. รวมกว้างและยาวด้านละ 104 มม.
2. ติดกระดาษให้เรียบตรงกลางหน้าไม้โดยใช้เทปด้านหลังกระดาษ เมื่อด้ามไม้ชี้ลง ให้ด้านบนของกระดาษอยู่ด้านบน อย่าบังลายหรือขอบสีขาว
3. เลือกปิงปอง มือที่ใช้เล่น และ AprilTag ถือไม้นิ่ง ๆ หันป้ายเข้าหาเลนส์ตอนปรับเทียบ ถ้ากล้องอยู่ใต้จอ ให้ก้มหน้าไม้ลงเล็กน้อย ขยับในระยะที่สบาย ให้กล้องเห็นป้ายทั้งแผ่น
4. ถ้าระบบจับป้ายไม่ได้ ให้เพิ่มแสงแบบไม่สะท้อน หันป้ายตรงเข้าหากล้อง หรือขยับเข้าใกล้ ใช้ป้ายเดียวเท่านั้น การเหวี่ยงเร็ว ภาพเบลอ การบังมุม หรือการหันสันไม้เข้าหากล้องอาจทำให้ระบบติดตามไม่ได้ มุมและความลึกเป็นค่าประมาณจากกล้องเดียว
