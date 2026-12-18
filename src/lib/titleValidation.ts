/** Whitespace-aware title checks used before ConfirmDialog opens. */

export function validateRequiredTitle(title: string, emptyMessage: string): { valid: boolean; error?: string } {
  if (!title.trim()) {
    return { valid: false, error: emptyMessage }
  }
  return { valid: true }
}

export function validateGoalTitle(title: string) {
  return validateRequiredTitle(title, 'Målet behöver en titel.')
}

export function validateMilestoneTitle(title: string) {
  return validateRequiredTitle(title, 'Delmålet behöver en titel.')
}

export function validateTaskTitle(title: string) {
  return validateRequiredTitle(title, 'Aktiviteten behöver en titel.')
}

export function validateProjectName(name: string) {
  return validateRequiredTitle(name, 'Projektet behöver ett namn.')
}
