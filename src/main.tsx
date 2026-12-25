import { createRoot } from 'react-dom/client'
import { useRef, useState, useEffect, type ReactNode } from 'react'
import { targets } from './corners'
import { Session } from './session'
import { Capture } from './camera'
import { label } from './locale'
import { Stage } from './render'
import { teams, kits } from './fighter'
import './style.css'

const app = new Session()
let capture: Capture, stage: Stage
const tr = (en: string, th: string) => (app.thai ? th : en)
function Button({
  id,
  children,
  active = false,
  style = '',
  disabled = false,
}: {
  id: string
  children: ReactNode
  active?: boolean
  style?: string
  disabled?: boolean
}) {
  return (
    <button
      disabled={disabled}
      onClick={() => {
        if (id === 'retryCamera') {
          capture.open()
          return
        }
        app.act(id, performance.now())
      }}
      aria-pressed={active || undefined}
      data-id={id}
      className={
        style + (active ? ' chosen' : '') + (app.focus === id ? ' focus' : '')
      }
    >
      {children}
    </button>
  )
}
function logo() {
  return (
    <div className="brand">
      Corner <span className="sub">Arena</span>
    </div>
  )
}
function SportIcon({ index }: { index: number }) {
  return (
    <svg
      aria-hidden="true"
      width="40"
      height="40"
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {index === 0 ? (
        <g transform="rotate(-18 20 20)">
          <path d="M12 28C7 24 5 17 7 11Q8 5 17 5H23Q31 5 31 13V17C36 17 36 23 28 28Z" />
          <path d="M12 28V35H28V28M31 17Q24 15 22 22L16 21M12 14Q12 10 16 10" />
        </g>
      ) : index === 1 ? (
        <>
          <circle cx="18" cy="22" r="15" />
          <circle cx="18" cy="22" r="8" />
          <path d="M18 22L31 9M28 12V7L34 2V7H39L33 12Z" />
        </>
      ) : (
        <>
          <path d="M5 32L12 24C6 13 18 1 28 6C41 13 32 32 18 28L10 37Z M11 20L22 29" />
          <circle cx="32" cy="33" r="4" />
        </>
      )}
    </svg>
  )
}
function games() {
  return [
    tr('Boxing', 'มวย'),
    tr('Darts', 'ปาเป้า'),
    tr('Table tennis', 'ปิงปอง'),
  ]
}
function name(i: number) {
  return app.thai ? teams[i].name : ['Blaze', 'Gale', 'Volt'][i]
}
const handLabel = () =>
  app.selected === 1
    ? tr('Right hand', 'มือขวา')
    : app.selected === 0
      ? tr('Left hand', 'มือซ้าย')
      : tr('Both hands', 'สองมือ')
function Hands({ single = false }) {
  return (
    <div className="row spread">
      {[0, 1, ...(single ? [] : [-1])].map((i) => (
        <Button
          key={i}
          id={(single ? 'paddle:' : 'hand:') + i}
          active={(single ? app.paddle : app.hand) === i}
        >
          {i < 0
            ? tr('Both hands', 'สองมือ')
            : i
              ? tr('Right', 'ขวา')
              : tr('Left', 'ซ้าย')}
        </Button>
      ))}
    </div>
  )
}
function Calibration() {
  const s = app.screen,
    cal = s === 'calibrate'
  const step = app.phase === 'guard' ? 1 : app.phase === 'reach' ? 2 : 3
  const both = app.selected === -1
  if (s === 'corners' && app.corners) {
    const map = app.corners
    const n = map.step,
      now = performance.now(),
      seconds = map.seconds(now)

    return (
      <div className="instructions">
        <div className="tag">
          {app.pointerSide
            ? tr('Right hand', 'มือขวา')
            : tr('Left hand', 'มือซ้าย')}
          　/　{n + 1} / 4
        </div>
        <h2>
          {
            [
              tr('Top left', 'ซ้ายบน'),
              tr('Top right', 'ขวาบน'),
              tr('Bottom right', 'ขวาล่าง'),
              tr('Bottom left', 'ซ้ายล่าง'),
            ][n]
          }
        </h2>
        <p>
          {tr(
            'Aim at the ring. Your hand position is saved when the countdown ends.',
            'เลื่อนฝ่ามือไปทางวงกลม ระบบจะบันทึกตำแหน่งเมื่อนับถอยหลังจบ',
          )}
        </p>
        <strong>
          {seconds
            ? tr('Saving in ', 'บันทึกใน ') + seconds + tr(' seconds', ' วินาที')
            : tr('Show your palm', 'ให้กล้องเห็นฝ่ามือ')}
        </strong>
        <Button id="cancel" style="small">
          {tr('Back', 'ย้อนกลับ')}
        </Button>
        {targets.map(([u, v], i) => (
          <div
            key={i}
            className={'mark ' + (n === i ? 'live' : n > i ? 'filled' : '')}
            style={{
              left: u * 100 + '%',
              top: v * 100 + '%',
              background:
                n === i
                  ? 'conic-gradient(var(--accent) ' +
                    map.progress(now) * 360 +
                    'deg,#405575 0)'
                  : undefined,
            }}
          >
            <b>{i < n ? '✓' : i === n ? seconds : i + 1}</b>
          </div>
        ))}
      </div>
    )
  }
  if (s === 'check')
    return (
      <div className="stack">
        <div className="tag">{tr('Camera self-test', 'ทดสอบกล้อง')}</div>
        <h1>
          {app.tracking
            ? tr('Detected', 'ตรวจพบแล้ว')
            : tr('Find your pose', 'จัดท่าในกรอบ')}
        </h1>
        <p>
          {tr(
            'Move each arm. The green line should follow your shoulder, elbow and wrist in the mirror.',
            'ขยับแขนทีละข้าง เส้นสีเขียวควรตามไหล่ ศอก และข้อมือเหมือนส่องกระจก',
          )}
        </p>
        <div className="panel">
          {tr('Live video', 'ภาพสด')} • {capture.video.videoWidth} ×{' '}
          {capture.video.videoHeight}
          <br />
          {tr('Local tracker', 'ตัวติดตามในเครื่อง')} •{' '}
          {capture.ready ? tr('Ready', 'พร้อม') : tr('Loading', 'กำลังโหลด')}
          <br />
          {tr('Last response', 'เวลาตอบกลับล่าสุด')} • {capture.delay}{' '}
          {tr('ms', 'มิลลิวินาที')}
        </div>
        <Button id="done" style="main">
          {tr('Back to calibration', 'กลับไปตั้งระยะ')}
        </Button>
      </div>
    )
  const ready = app.tracking && stage?.ready
  if (app.timedSetup) {
    const seconds = app.setupSeconds(performance.now())
    return (
      <div className="stack">
        <div className="tag">
          {games()[app.game]}　/　{handLabel()}
        </div>
        <h1>{tr('Aim at center', 'เล็งตรงกลาง')}</h1>
        <p>
          {app.physical
            ? app.tag
              ? tr(
                  'Face the whole tag toward the camera at your starting position.',
                  'หันป้ายทั้งแผ่นเข้าหากล้องในตำแหน่งเริ่มต้น',
                )
              : tr(
                  'Face the red rubber toward the lens at your starting position.',
                  'หันหน้าไม้สีแดงเข้าหากล้องในตำแหน่งเริ่มต้น',
                )
            : tr(
                'Open your hand where you want the center to be. Play starts automatically.',
                'แบมือในตำแหน่งที่ต้องการใช้เป็นจุดกลาง เกมจะเริ่มเอง',
              )}
        </p>
        <div className="sportCountdown">
          <span className="value">{seconds || '–'}</span>
          <div>
            {seconds
              ? tr('Seconds to start', 'วินาทีก่อนเริ่ม')
              : tr('Waiting for tracking', 'รอตรวจจับท่าทาง')}
          </div>
        </div>
        <div className="readout">
          <strong className={app.missing ? 'warn' : 'sub'}>
            {label(app.thai, capture.status)}
          </strong>
          {app.missing && (
            <span>
              {app.remaining} {tr('s remaining', 'วินาทีที่เหลือ')}
            </span>
          )}
        </div>
        <Button id="cancel">{tr('Back', 'ย้อนกลับ')}</Button>
      </div>
    )
  }
  if (cal)
    return (
      <div className="stack">
        <div className="tag">
          {app.physical
            ? app.tag
              ? 'AprilTag'
              : tr('Red paddle', 'ไม้สีแดง')
            : handLabel()}
          　/　0{step} • 03
        </div>
        <h1>
          {app.missing
            ? app.physical
              ? tr('Find paddle', 'ค้นหาหน้าไม้')
              : tr('Show your hands', 'ให้เห็นมือ')
            : step === 1
              ? tr('Hold still', 'อยู่นิ่งสักครู่')
              : step === 2
                ? tr('Reach gently', 'ลองยื่นมือ')
                : app.game === 0
                  ? tr('Return to guard', 'กลับท่าเริ่ม')
                  : tr('Return to center', 'กลับจุดเริ่ม')}
        </h1>
        <p>
          {app.physical
            ? step === 1
              ? app.tag
                ? tr(
                    'Show the full printed tag, including the white border. Tilt it toward the lens and hold still.',
                    'ให้เห็นป้ายพร้อมขอบขาวทั้งแผ่น หันเข้าหาเลนส์แล้วค้างไว้',
                  )
                : tr(
                    'Face the red rubber toward the lens below the display. Hold at chest height. Your wrist can be hidden.',
                    'หันหน้าไม้สีแดงเข้าหาเลนส์ใต้จอ ถือระดับอก ข้อมือถูกบังได้',
                  )
              : step === 2
                ? tr(
                    'Lift the paddle slightly. Keep its face visible.',
                    'ยกไม้ขึ้นเล็กน้อย ให้กล้องเห็นหน้าไม้ตลอด',
                  )
                : tr(
                    'Return the paddle to its starting position.',
                    'นำไม้กลับจุดเริ่มต้น',
                  )
            : app.missing
              ? tr(
                  'Keep your shoulders, elbows and selected hand in view.',
                  'ให้เห็นไหล่ ข้อศอก และมือที่เลือก',
                )
              : step === 1 && app.game > 0
                ? tr(
                    'Hold an open palm at chest height, fingers up. This sets your neutral grip.',
                    'แบมือระดับอก ปลายนิ้วชี้ขึ้น ค้างไว้เพื่อตั้งมุมมือเริ่มต้น',
                  )
                : step === 1
                  ? tr(
                      'Rest ' +
                        (both ? 'both hands' : 'your selected hand') +
                        ' near your chest for one second.',
                      'พัก' +
                        (both ? 'มือทั้งสองข้าง' : 'มือข้างที่เลือก') +
                        'ไว้ระดับอกหนึ่งวินาที',
                    )
                  : step === 2
                    ? tr(
                        'Move one hand forward or slightly up. Stop where comfortable.',
                        'ยื่นมือข้างหนึ่งไปข้างหน้าหรือยกขึ้นเล็กน้อยเท่าที่สบาย',
                      )
                    : tr(
                        'Bring your hand back to your chest.',
                        'ดึงมือกลับมาพักที่ระดับอก',
                      )}
        </p>
        <div className="readout">
          <strong className={app.missing ? 'warn' : 'sub'}>
            {label(app.thai, capture.status)}
          </strong>
          <span>
            {app.missing
              ? Math.min(
                  app.remaining,
                  Math.ceil((60000 - app.last + app.entered) / 1000),
                ) +
                ' ' +
                tr('s remaining', 'วินาทีที่เหลือ')
              : capture.delay + ' ' + tr('ms', 'มิลลิวินาที')}
          </span>
        </div>
        <div className="row">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              style={{
                height: 6,
                flex: 1,
                background:
                  n === 1 && step === 1
                    ? 'linear-gradient(to right,var(--accent) ' +
                      (app.missing || !app.motion.start
                        ? 0
                        : Math.min(100, (app.last - app.motion.start) / 10)) +
                      '%,#334158 0)'
                    : n <= step
                      ? 'var(--accent)'
                      : '#334158',
              }}
            />
          ))}
        </div>
        <small>
          {tr('Lower and hold to go back.', 'ลดมือลงค้างไว้เพื่อย้อนกลับ')}
        </small>
        <Button id="cancel">{tr('Back', 'ย้อนกลับ')}</Button>
      </div>
    )
  if (s === 'ready')
    return (
      <div className="stack">
        <div className="tag">{tr('Camera check passed', 'ตรวจกล้องผ่านแล้ว')}</div>
        <h1>{tr('Ready', 'พร้อมแล้ว')}</h1>
        <p>
          {tr(
            'Comfortable reach saved for this player.',
            'ตั้งระยะสำหรับผู้เล่นคนนี้แล้ว',
          )}
        </p>
        <Button id="continue" style="main" disabled={!ready}>
          {tr('Continue', 'ไปต่อ')}
        </Button>
        <div className="row spread">
          <Button id="done">{tr('Settings', 'ตั้งค่า')}</Button>
          <Button id="calibrate">{tr('Recalibrate', 'ตั้งระยะใหม่')}</Button>
        </div>
      </div>
    )
  return (
    <div className="stack startMenu">
      <div className="tag">{tr('Single player', 'เล่นคนเดียว')}</div>
      <Button id="quickPlay" style="main playNow" disabled={!stage?.ready}>
        <svg aria-hidden="true" width="1em" height="1em" viewBox="0 0 32 32">
          <path
            fill="currentColor"
            d="M7 4 Q7 2 9 3 L28 15 Q30 16 28 17 L9 29 Q7 30 7 28Z"
          />
        </svg>
        <span>
          {tr('Play', 'เล่นเลย')}
          <small>{tr('Skip calibration', 'ข้ามการปรับเทียบ')}</small>
        </span>
      </Button>
      <strong>
        {tr(
          'Raise one hand. Hold the pointer on a button for 1 second.',
          'ยกมือข้างเดียว เลื่อนวงกลมไปที่ปุ่มแล้วค้างไว้ 1 วินาที',
        )}
      </strong>
      <div className="row spread">
        <Button id="seated" active={app.seated}>
          {app.seated ? tr('Seated', 'นั่งเล่น') : tr('Standing', 'ยืนเล่น')} ↻
        </Button>
        <Button id="name">
          {app.nickname || tr('Nickname (optional)', 'ชื่อเล่น (เว้นได้)')}
        </Button>
      </div>
      <Hands />
      <div className="optionalCal">
        {tr('Optional calibration', 'ปรับเทียบเพิ่มเติม')}
      </div>
      <div className="row spread">
        <Button id="corners" disabled={!ready}>
          {tr('Four corners', 'ตั้งระยะสี่มุม')}
          <small>
            {app.paddle ? tr('Right hand', 'มือขวา') : tr('Left hand', 'มือซ้าย')}{' '}
            · {tr('5 s each', 'มุมละ 5 วิ')}
          </small>
        </Button>
        <Button id="calibrate" disabled={!ready}>
          {tr('Comfortable reach', 'ตั้งระยะที่สบาย')}
        </Button>
      </div>
      {!ready && (
        <small className="warn">
          {!capture?.ready
            ? label(app.thai, capture?.status || 'Starting camera')
            : !stage?.ready
              ? tr('Loading arena…', 'กำลังเตรียมสนาม…')
              : tr('Waiting for tracking', 'รอตรวจจับท่าทาง')}
        </small>
      )}
      <div className="row spread">
        <Button style="small" id="check">
          {tr('Test camera', 'ทดสอบกล้อง')}
        </Button>
        <Button style="small" id="stats">
          {tr('Booth stats', 'สถิติบูธ')}
        </Button>
      </div>
    </div>
  )
}
function Menu() {
  switch (app.screen) {
    case 'nickname':
      return (
        <>
          <h2>{app.nickname || tr('Nickname', 'ชื่อเล่น')}</h2>
          <div className="keyboard">
            {[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ01'].map((k) => (
              <Button key={k} id={'char:' + k}>
                {k}
              </Button>
            ))}
          </div>
          <div className="row spread">
            <Button id="delete">{tr('Delete', 'ลบ')}</Button>
            <Button id="done" style="main">
              {tr('Done', 'เสร็จ')}
            </Button>
          </div>
        </>
      )
    case 'stats':
      return (
        <>
          <h2>{tr('Booth stats', 'สถิติบูธ')}</h2>
          {games().map((s, i) => {
            const rows = app.stats.filter((v) => v.game === i)
            return (
              <div key={s} className="line panel">
                {s}
                <b>
                  {rows.length} {tr('rounds', 'รอบ')} •{' '}
                  {rows.reduce((v, k) => v + k.score, 0)}{' '}
                  {tr('points', 'คะแนน')}
                </b>
              </div>
            )
          })}
          {app.storageFailed && (
            <small role="alert">
              {tr(
                'Could not access local scores. Check browser storage.',
                'เข้าถึงคะแนนไม่ได้ กรุณาตรวจสอบพื้นที่จัดเก็บของเบราว์เซอร์',
              )}
            </small>
          )}
          <Button id="clear">
            {app.erase
              ? tr('Confirm clear', 'ยืนยันล้างข้อมูล')
              : tr('Clear results', 'ล้างข้อมูล')}
          </Button>
          <Button id="done" style="main">
            {tr('Back', 'กลับ')}
          </Button>
        </>
      )
    case 'select':
      return (
        <>
          <div className="tag">
            {tr('02   /   Select character', '02   /   เลือกตัวละคร')}
          </div>
          <h1 style={{ color: teams[app.team].color }}>{name(app.team)}</h1>
          <div className="row spread">
            {teams.map((team, i) => (
              <Button key={i} id={'team:' + i} active={app.team === i}>
                <span style={{ color: team.color }}>◆ </span>
                {name(i)}
              </Button>
            ))}
          </div>
          <div className="row spread">
            {kits.map((color, i) => (
              <Button key={i} id={'kit:' + i} active={app.kit === i}>
                <span style={{ color }}>◆ </span>
                {
                  [tr('Ruby', 'ทับทิม'), tr('Jade', 'หยก'), tr('Violet', 'ม่วง')][
                    i
                  ]
                }
              </Button>
            ))}
          </div>
          <div className="row spread">
            <Button id="left">↶ {tr('Turn left', 'หมุนซ้าย')}</Button>
            <Button id="walk" active={app.walking}>
              {app.walking ? tr('Guard', 'ตั้งการ์ด') : tr('Walk', 'เดิน')}
            </Button>
            <Button id="right">{tr('Turn right', 'หมุนขวา')} ↷</Button>
          </div>
          <Button id="choose" style="main">
            {tr('Select character', 'เลือกตัวละคร')}
          </Button>
          <p>
            {tr(
              'Move the pointer with one hand and hold to select.',
              'เลื่อนมือไปที่ปุ่มแล้วค้างไว้เพื่อเลือก',
            )}
          </p>
        </>
      )
    case 'sports':
      return (
        <>
          <div className="tag">
            {tr('03   /   Single player', '03   /   เล่นคนเดียว')}
          </div>
          <h1>{tr('Choose sport', 'เลือกกีฬา')}</h1>
          {games().map((s, i) => (
            <Button id={'sport:' + i} key={i} style="sportChoice">
              <SportIcon index={i} />
              <span>
                {s}
                <small>
                  {
                    [
                      tr('Punch, block and counter', 'ชก ตั้งการ์ด แล้วชกสวน'),
                      tr('Aim for the bullseye', 'เล็งให้ตรงกลางเป้า'),
                      tr('Rally with one hand', 'ตีโต้ด้วยมือเดียว'),
                    ][i]
                  }
                </small>
              </span>
              <span aria-hidden="true">→</span>
            </Button>
          ))}
          <Button id="avatar">{tr('Change character', 'เปลี่ยนตัวละคร')}</Button>
        </>
      )
    case 'options':
      return (
        <>
          <h2>{games()[app.game]}</h2>
          <small>
            {app.game === 0
              ? tr(
                  'Alternate punches for a combo. Raise a hand to block, then punch back for a bonus.',
                  'ชกสลับข้างเพื่อทำคอมโบ ยกมือใกล้แก้มเพื่อบัง แล้วชกสวนเพื่อรับคะแนนพิเศษ',
                )
              : app.game === 1
                ? app.squeeze
                  ? tr(
                      'Open your hand to aim. Close it once to throw. Open again for the next dart.',
                      'แบมือเพื่อเล็ง กำมือเพื่อปา แล้วแบมืออีกครั้งเพื่อเริ่มลูกถัดไป',
                    )
                  : app.flatDarts
                    ? tr(
                        'Aim with an empty hand. Dip slightly, then flick up to throw.',
                        'เล็งด้วยมือเปล่า ลดมือลงเล็กน้อยแล้วสะบัดขึ้นเพื่อปา',
                      )
                    : tr(
                        'Aim with an empty hand. At the cue, throw gently forward. Try 2D if depth is unclear.',
                        'เล็งด้วยมือเปล่า เมื่อเห็นสัญญาณให้ปาไปข้างหน้าเบา ๆ หากจับระยะไม่ได้ให้เลือก 2 มิติ',
                      )
                : app.tag
                  ? tr(
                      'Use the printed AprilTag from public/apriltag.svg. Keep all four corners visible.',
                      'ใช้ป้าย AprilTag จากไฟล์ public/apriltag.svg ให้เห็นป้ายครบสี่มุม',
                    )
                  : app.red
                    ? tr(
                        'Turn the red rubber toward the lens. If tracking fails, try AprilTag.',
                        'หันหน้าไม้สีแดงเข้าหากล้อง ถ้าติดตามไม่ได้ให้ลองใช้ AprilTag',
                      )
                    : tr(
                        'Show your palm. Turn your wrist to tilt, reach to move forward and brush for spin.',
                        'แบมือ บิดข้อมือเพื่อเอียงไม้ ยื่นมือเพื่อดันไม้ไปข้างหน้า ปัดขึ้นหรือลงให้ลูกหมุน',
                      )}
          </small>
          {app.game === 0 && (
            <small className="sub">{tr('Boxing controls', 'มือที่ใช้ชก')}</small>
          )}
          <Hands single={app.game !== 0} />
          <small>{tr('Difficulty', 'ระดับ')}</small>
          <div className="row spread">
            {[
              tr('Easy', 'ง่าย'),
              tr('Medium', 'ปานกลาง'),
              tr('Hard', 'ยาก'),
            ].map((v, i) => (
              <Button key={i} id={'level:' + i} active={app.difficulty === i}>
                {v}
              </Button>
            ))}
          </div>
          <div className="row spread">
            <Button id={'pace:' + ((app.pace + 1) % 3)}>
              {
                [
                  tr('Gentle', 'ช้า'),
                  tr('Steady', 'ปานกลาง'),
                  tr('Fast', 'เร็ว'),
                ][app.pace]
              }
            </Button>
            <Button id={'reach:' + ((app.reach + 1) % 3)}>
              {
                [
                  tr('Short reach', 'ระยะสั้น'),
                  tr('Mid reach', 'ระยะกลาง'),
                  tr('Long reach', 'ระยะไกล'),
                ][app.reach]
              }
            </Button>
          </div>
          <div className="row spread">
            {app.game > 0 && (
              <Button id="sportTimer" active={app.sportTimer}>
                {app.sportTimer
                  ? tr('5 s setup', 'ตั้งระยะ 5 วิ')
                  : tr('Skip setup', 'ข้ามตั้งระยะ')}
              </Button>
            )}
            <Button id="practice">
              {app.free
                ? tr('Free practice', 'ฝึกอิสระ')
                : app.game === 2
                  ? app.goal === 5
                    ? tr('First to 5', 'ใครถึง 5 ก่อนชนะ')
                    : tr('11 • Win by 2', '11 • ชนะห่าง 2')
                  : tr('12 attempts', '12 ครั้ง')}
            </Button>
            {app.game === 1 && (
              <Button id="throwMode">
                {app.squeeze
                  ? tr('Close hand', 'กำมือเพื่อปา')
                  : app.flatDarts
                    ? tr('2D • Flick up', '2 มิติ • สะบัดขึ้น')
                    : tr('3D • Forward', '3 มิติ • ปาไปข้างหน้า')}
              </Button>
            )}
          </div>
          {app.game === 2 && (
            <div className="row spread">
              <Button id="input:hand" active={!app.red}>
                {tr('Bare hand', 'มือเปล่า')}
              </Button>
              <Button id="input:red" active={app.red && !app.tag}>
                {tr('Red paddle', 'ไม้สีแดง')}
              </Button>
              <Button id="input:tag" active={app.tag}>
                AprilTag
              </Button>
            </div>
          )}
          {app.game === 2 && !app.difficulty && (
            <small className="sub">
              {tr(
                'Move into the white ring. Lime means aligned.',
                'เลื่อนไม้เข้าในวงสีขาว เมื่อวงเป็นสีเขียวแสดงว่าตรงแล้ว',
              )}
            </small>
          )}
          <p>
            {tr(
              'Lower your hands for one second to pause.',
              'ลดมือลงค้างหนึ่งวินาทีเพื่อพัก',
            )}
          </p>
          <div className="row spread">
            <Button id="sports">{tr('Back', 'กลับ')}</Button>
            <Button id="start" style="main">
              {app.free
                ? tr('Start practice', 'เริ่มฝึก')
                : tr('Start match', 'เริ่มเล่น')}
            </Button>
          </div>
        </>
      )
    case 'pause':
      return (
        <>
          <h1>{tr('Paused', 'พักเกม')}</h1>
          <p>
            {tr(
              'Raise one hand. Hold over Resume to reset your starting position.',
              'ยกมือค้างที่เล่นต่อเพื่อตั้งท่าเริ่มใหม่',
            )}
          </p>
          <Button id="resume" style="main">
            {tr('Resume', 'เล่นต่อ')}
          </Button>
          <Button id="start">{tr('Restart', 'เริ่มใหม่')}</Button>
          <Button id="options">{tr('Change settings', 'เปลี่ยนการตั้งค่า')}</Button>
          <Button id="end">{tr('End match', 'จบเกม')}</Button>
          <Button id="next">{tr('Next player', 'ผู้เล่นถัดไป')}</Button>
        </>
      )
    case 'result':
      return (
        <>
          <span className="tag">
            {app.nickname || name(app.team)} • {games()[app.game]}
          </span>
          <h1>
            {app.game === 2 ? (
              <>
                {app.r.score} – {app.r.cpuScore}
              </>
            ) : (
              <>
                {app.sim.score} {tr('points', 'คะแนน')}
              </>
            )}
          </h1>
          {app.game === 2 && app.r.over && (
            <small>
              {app.r.score > app.r.cpuScore
                ? tr('You win', 'คุณชนะ')
                : tr('Rival wins', 'คู่แข่งชนะ')}
            </small>
          )}
          {app.game === 0 && (
            <small>
              {tr('Rival', 'คู่ชก')} {app.b.cpuScore}　•　
              {tr('Blocks', 'ป้องกัน')} {app.b.blocks}　•　{tr('Dodges', 'หลบ')}{' '}
              {app.b.dodges}
              <br />
              {tr('Best combo', 'คอมโบสูงสุด')} ×{app.b.best}　•　
              {tr('Counters', 'หมัดสวน')} {app.b.counterHits}
            </small>
          )}
          <div className="panel line">
            <span>
              {tr('Accuracy', 'ความแม่นยำ')} {app.accuracy}%
            </span>
            <span>
              {tr('Movement', 'ขยับตัว')} ≈ {app.activity.toFixed(1)}{' '}
              {tr('s', 'วิ')}
            </span>
          </div>
          <Button id="next" style="main">
            {tr('Next player', 'ผู้เล่นถัดไป')}
          </Button>
          <div className="row spread">
            <Button id="start">{tr('Play again', 'เล่นอีกครั้ง')}</Button>
            <Button id="sports">{tr('Change sport', 'เปลี่ยนกีฬา')}</Button>
          </div>
          {app.storageFailed && (
            <small role="alert">
              {tr(
                'Score not saved. Check browser storage and try again.',
                'บันทึกคะแนนไม่สำเร็จ ตรวจสอบพื้นที่จัดเก็บแล้วลองอีกครั้ง',
              )}
            </small>
          )}
          <Button disabled={app.saved} id="save">
            {app.saved
              ? tr('Saved', 'บันทึกแล้ว')
              : tr('Save anonymously on this device', 'บันทึกแบบไม่ระบุชื่อในเครื่องนี้')}
          </Button>
        </>
      )
  }
}
function HUD() {
  const sim = app.sim,
    b = app.b
  const text =
    app.game === 0
      ? b.instruction
      : app.game === 1
        ? app.d.message
        : app.r.message
  return (
    <section className="hud">
      <div className="scoreboard">
        <div
          className="score"
          style={{ borderColor: kits[app.kit] ?? teams[app.team].color }}
        >
          {app.nickname || tr('You', 'คุณ')}{' '}
          <span className="value">{sim.score}</span>
        </div>
        <div className="tag">{games()[app.game]}</div>
        <div
          className="score reverse"
          style={{ borderColor: teams[(app.team + 1) % 3].color }}
        >
          {app.game === 2
            ? tr('Rival', 'คู่แข่ง')
            : app.game
              ? tr('Last dart', 'แต้มล่าสุด')
              : tr('Rival', 'คู่ชก')}{' '}
          <span className="value">
            {app.game === 2
              ? app.r.cpuScore
              : app.game
                ? sim.tries
                  ? app.d.points
                  : '–'
                : b.cpuScore}
          </span>
        </div>
      </div>
      <div className="corner">
        <b>
          {app.free
            ? tr('Practice', 'ฝึกอิสระ')
            : app.game === 2
              ? app.goal === 5
                ? tr('First to 5', 'ถึง 5 ชนะ')
                : tr('11 • Win by 2', '11 • ชนะห่าง 2')
              : sim.tries + ' / 12'}
        </b>
        <div>
          <small>{handLabel()}</small>
          {app.game === 0 && (
            <div className="armStatus">
              {app.motion.indices.map((i) => {
                const seen =
                  (app.previous?.hands[i].score ?? 0) > 0.48 && !app.missing
                const punching = !!b.arms[i] && !b.arms[i]?.resolved
                const blocking = (app.control.cover?.[i] ?? 0) > 0.61
                return (
                  <div
                    key={i}
                    className={
                      !seen ? 'warn' : punching || blocking ? 'sub' : ''
                    }
                  >
                    {i ? tr('Right', 'ขวา') : tr('Left', 'ซ้าย')} ·{' '}
                    {!seen
                      ? tr('Out of view', 'ไม่เห็นมือ')
                      : punching
                        ? tr('Punch', 'ชก')
                        : blocking
                          ? tr('Blocking', 'ตั้งการ์ด')
                          : tr('Ready', 'พร้อม')}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
      {app.game === 0 && !app.missing && !app.resting && (
        <>
          <div className="fightRail">
            {b.combo > 0 && (
              <div className="streak">
                <strong key={b.landed}>×{b.combo}</strong>
                <span>{tr('Combo', 'คอมโบ')}</span>
                <i style={{ transform: 'scaleX(' + b.comboLife + ')' }} />
              </div>
            )}
            {b.counterReady ? (
              <div className="counter">
                {tr('Counter', 'ชกสวน')} +8
                <i
                  style={{
                    transform:
                      'scaleX(' + (b.counterUntil - b.time) / 1.15 + ')',
                  }}
                />
              </div>
            ) : (
              (b.warning || (b.bot && !b.bot.resolved)) && (
                <div className="incoming">{tr('Guard', 'ตั้งการ์ด')}</div>
              )
            )}
          </div>
          {b.time - b.impact < 0.36 && b.impactKind !== 'miss' && (
            <div key={b.impact} className={'ringImpact ' + b.impactKind} />
          )}
        </>
      )}
      <div className="cue">
        <h2 className={app.game === 0 && b.warning ? 'warn' : ''}>
          {app.starting
            ? app.physical
              ? label(app.thai, capture.status)
              : app.selected === -1
                ? tr('Hands at chest height', 'ยกมือทั้งสองระดับอก')
                : tr('Hand at chest height', 'ยกมือระดับอก')
            : app.missing || performance.now() - app.seen > 300
              ? tr('Tracking lost', 'ไม่พบผู้เล่น')
              : app.resting
                ? tr('Pausing…', 'กำลังพัก…')
                : label(
                    app.thai,
                    text === 'Mix left and right' && app.hand >= 0
                      ? 'Punch straight ahead'
                      : text,
                  )}
        </h2>
        <small>
          {app.starting
            ? tr('Play starts automatically', 'เริ่มเล่นอัตโนมัติ')
            : app.missing
              ? label(app.thai, capture.status)
              : app.game === 0 && b.counterReady
                ? tr('Punch back for a bonus', 'ชกสวนเพื่อรับคะแนนพิเศษ')
                : tr('Lower your hands to pause', 'ลดมือลงค้างไว้เพื่อพัก')}
        </small>
      </div>
    </section>
  )
}
const getTarget = (x: number, y: number) =>
  document
    .elementFromPoint(x * innerWidth, y * innerHeight)
    ?.closest<HTMLButtonElement>('button:not(:disabled)')?.dataset.id || ''
function App() {
  const preview = useRef<HTMLCanvasElement>(null)
  const [, refresh] = useState(0)
  const [problem, error] = useState('')
  useEffect(() => {
    capture = new Capture(preview.current!, (b) =>
      app.sample(b, b?.time ?? performance.now(), getTarget),
    )
    capture.open()
    try {
      stage = new Stage()
      stage.load().catch((e) => error(String(e)))
    } catch (e) {
      error(String(e))
    }
    let last = performance.now(),
      paint = last,
      lastFrame = last
    const step = (t: number) => {
      const elapsed = (t - last) / 1000
      last = t
      app.advanceCorners(t)
      capture.stable.boxing = app.game === 0 && app.playing
      capture.configure(
        app.game > 0 && ['calibrate', 'play'].includes(app.screen),
        app.game === 2 && app.red,
        app.pointing ? app.pointerSide : app.navigating ? -1 : app.selected,
        (app.screen === 'calibrate' || app.starting) && app.phase === 'guard',
        app.physical && app.tag,
        app.pointing,
      )
      if (
        capture.lastGood &&
        t - capture.lastGood > 300 &&
        t - lastFrame > 150
      ) {
        app.sample(null, t, getTarget)
        lastFrame = t
      }
      if (app.showStage && stage?.ready) {
        for (let dt = Math.min(elapsed, 0.18); dt > 0.00001; dt -= 1 / 60)
          app.tick(Math.min(1 / 60, dt), t)
        stage.render(
          t / 1000,
          app.nextMode,
          app.team,
          app.turn,
          app.control,
          app.b,
          app.d,
          app.r,
          capture.delay > 140,
          app.screen !== 'play',
          app.kit,
          app.walking && app.screen === 'select',
        )
      }
      if (t - paint > 32) {
        refresh((x) => x + 1)
        paint = t
      }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
    document.onvisibilitychange = () => {
      if (document.hidden && app.playing) app.go('pause', performance.now())
    }
  }, [])
  const setup = ['corners', 'check', 'setup', 'calibrate', 'ready'].includes(
      app.screen,
    ),
    hero = ['select', 'sports'].includes(app.screen)
  const issue = problem || capture?.issue
  return (
    <div lang={app.thai ? 'th' : 'en'}>
      <div
        className={
          setup
            ? app.screen === 'corners'
              ? 'page pointing'
              : 'page'
            : app.playing
              ? ''
              : 'page ' + (hero ? 'hero' : 'overlay')
        }
      >
        {!app.playing && app.screen !== 'corners' && (
          <header>
            {logo()}
            {app.screen === 'select' && app.corners?.complete && (
              <Button id="corners" style="small">
                {tr('Redo four corners', 'ตั้งระยะสี่มุมใหม่')}
              </Button>
            )}
            {['select', 'sports', 'options', 'ready'].includes(app.screen) && (
              <Button style="small" id="next">
                {tr('Next player', 'ผู้เล่นถัดไป')}
              </Button>
            )}
            {setup && app.navigating && (
              <div className="row">
                <Button style="small" id="en" active={!app.thai}>
                  English
                </Button>
                <Button style="small" id="th" active={app.thai}>
                  ไทย
                </Button>
              </div>
            )}
          </header>
        )}
        <div className={setup ? 'setup' : ''}>
          <div className={'feed ' + (setup ? '' : 'mini')}>
            <canvas width="480" height="360" ref={preview} />
            {setup && app.screen !== 'corners' && !app.physical && (
              <svg
                className="guide"
                viewBox="0 0 480 360"
                fill="none"
                stroke="white"
                strokeWidth="2"
                strokeDasharray="8 8"
              >
                <ellipse cx="240" cy="80" rx="43" ry="58" />
                <path d="M94 310L116 188Q120 153 205 143M386 310L364 188Q360 153 275 143" />
              </svg>
            )}
            <div className="quality">
              <span>
                {label(app.thai, capture?.status || 'Starting camera')}
              </span>
              <b>
                {Math.round((capture?.score || 0) * 100)}%{' '}
                {setup &&
                  '· ' +
                    Math.round(capture?.fps || 0) +
                    ' ' +
                    tr('fps', 'ภาพ/วิ')}
              </b>
            </div>
          </div>
          {setup && <Calibration />}
        </div>
        {!setup &&
          (app.playing ? (
            <HUD />
          ) : (
            <div className="stack">
              <Menu />
            </div>
          ))}
        {issue && (
          <div
            style={{
              position: 'fixed',
              bottom: '2vh',
              left: '5%',
              background: '#842936',
              padding: '12px',
              maxWidth: '90vw',
            }}
          >
            {problem
              ? tr(
                  'Arena unavailable. Check WebGL and the local models, then reload.',
                  'เปิดสนามไม่ได้ ตรวจ WebGL และไฟล์โมเดลแล้วโหลดหน้าใหม่',
                )
              : app.thai
                ? label(true, issue)
                : issue}
            {capture?.issue && (
              <Button id="retryCamera" style="small">
                {tr('Retry camera', 'ลองเปิดกล้องอีกครั้ง')}
              </Button>
            )}
          </div>
        )}
      </div>
      {app.navigating && app.pointer.index >= 0 && (
        <div
          className="pointer"
          style={{
            left: app.pointer.x * 100 + '%',
            top: app.pointer.y * 100 + '%',
            background:
              'conic-gradient(var(--accent) ' +
              Math.min(1, app.progress) * 360 +
              'deg,#131d29bb 0)',
          }}
        />
      )}
    </div>
  )
}
createRoot(document.getElementById('ui')!).render(<App />)
