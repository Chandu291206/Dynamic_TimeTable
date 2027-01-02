const DEFAULT_CLASS_KEY = 'tt_default_class_id'
const PICKER_STORAGE_KEY = 'tt_home_picker'

export function getDefaultClassId() {
  try {
    return localStorage.getItem(DEFAULT_CLASS_KEY) || null
  } catch {
    return null
  }
}

export function setDefaultClassId(classId) {
  try {
    if (classId) {
      localStorage.setItem(DEFAULT_CLASS_KEY, String(classId))
    } else {
      localStorage.removeItem(DEFAULT_CLASS_KEY)
      localStorage.removeItem(PICKER_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearDefaultClassId() {
  try {
    localStorage.removeItem(DEFAULT_CLASS_KEY)
    localStorage.removeItem(PICKER_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}
