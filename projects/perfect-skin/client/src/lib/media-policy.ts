type DataConnection = EventTarget & { saveData?: boolean }

export function dataConnection() {
  return typeof navigator !== 'undefined' ? (navigator as Navigator & { connection?: DataConnection }).connection : undefined
}
