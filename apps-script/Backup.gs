/**
 * 대세 기록장 — 매달 자동 백업
 *
 * Code.gs와 따로인 파일이에요. 같은 Apps Script 프로젝트에 [파일 + > 스크립트]로 "Backup"을 만들고
 * 이 내용을 통째로 붙여 넣은 뒤, 위쪽 함수 목록에서 startBackup을 골라 [실행]을 한 번 누르면 끝이에요.
 * 구글이 드라이브 권한을 물어보면 허용해요. 웹 앱을 다시 배포할 필요는 없어요 (주소도 그대로예요).
 *
 * - 실행하는 순간 첫 백업을 하나 만들고, 그 뒤로는 매달 1일 새벽에 저절로 만들어요.
 * - 내 드라이브의 "대세 기록장 백업" 폴더에 "대세 기록장 백업 2027-01-01"처럼 날짜를 붙여 복사해요.
 * - 최근 24개(2년치)만 남기고, 더 오래된 백업은 휴지통으로 보내요 (휴지통에서 30일 동안 되살릴 수 있어요).
 * - 되살리고 싶으면 백업 파일을 열어서 필요한 탭이나 줄을 원래 기록장에 복사해 넣으면 돼요.
 * - 멈추고 싶으면 stopBackup을 한 번 실행해요. 지금까지 만든 백업은 그대로 남아요.
 */

const BACKUP_FOLDER = '대세 기록장 백업';
const BACKUP_PREFIX = '대세 기록장 백업 ';
const BACKUP_KEEP = 24;                  // 남겨 둘 백업 수
const BACKUP_DAY = 1, BACKUP_HOUR = 4;   // 매달 1일 새벽 4시쯤 (구글이 이 시간대 안에서 돌려요)

/** 처음 한 번만 실행: 매달 백업을 켜고, 지금 바로 첫 백업을 만들어요. */
function startBackup() {
  stopBackup();                          // 두 번 눌러도 매달 한 번만 돌게, 예전 예약은 지워요
  ScriptApp.newTrigger('backupNow').timeBased().onMonthDay(BACKUP_DAY).atHour(BACKUP_HOUR).create();
  const name = backupNow();
  Logger.log('매달 백업을 켰어요. 첫 백업: ' + name + ' (내 드라이브 > ' + BACKUP_FOLDER + ')');
}

/** 매달 백업을 꺼요. 만들어 둔 백업 파일은 지우지 않아요. */
function stopBackup() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'backupNow')
    .forEach(t => ScriptApp.deleteTrigger(t));
}

/** 지금 기록장을 백업 폴더에 복사해요. 같은 날 이미 만들었으면 새로 만들지 않아요. */
function backupNow() {
  const ss = SpreadsheetApp.getActive();
  const folder = backupFolder_();
  const name = BACKUP_PREFIX + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || 'Asia/Seoul', 'yyyy-MM-dd');
  if (!folder.getFilesByName(name).hasNext()) {
    SpreadsheetApp.flush();
    DriveApp.getFileById(ss.getId()).makeCopy(name, folder);
  }
  trimBackups_(folder);
  return name;
}

function backupFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('backupFolder');
  if (id) {
    try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {}
  }
  const found = DriveApp.getRootFolder().getFoldersByName(BACKUP_FOLDER);
  const folder = found.hasNext() ? found.next() : DriveApp.getRootFolder().createFolder(BACKUP_FOLDER);
  props.setProperty('backupFolder', folder.getId());
  return folder;
}

/** 이 스크립트가 만든 이름의 백업만 세어서, 최근 BACKUP_KEEP개보다 오래된 것은 휴지통으로 보내요. */
function trimBackups_(folder) {
  const list = [];
  const it = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
  while (it.hasNext()) {
    const f = it.next();
    if (/^대세 기록장 백업 \d{4}-\d{2}-\d{2}$/.test(f.getName())) list.push(f);
  }
  list.sort((a, b) => a.getName() < b.getName() ? 1 : -1);   // 새것부터 (이름의 날짜 순)
  list.slice(BACKUP_KEEP).forEach(f => f.setTrashed(true));
}
