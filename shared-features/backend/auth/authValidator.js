import { isValidEmail, normalizeEmail } from '../utils/email.js'
import { toNullableTrimmedString } from '../utils/validation.js'

export function validateRegister(payload = {}) {
  const errors = []
  const email = normalizeEmail(payload.email)
  const fullName = toNullableTrimmedString(payload.full_name || payload.fullName)
  const password = typeof payload.password === 'string' ? payload.password : ''

  if (!email) errors.push('Email is required.')
  else if (!isValidEmail(email)) errors.push('Enter a valid email address.')

  if (!fullName) errors.push('Full name is required.')
  else if (fullName.length > 200) errors.push('Full name must be 200 characters or fewer.')

  if (!password) errors.push('Password is required.')
  else if (password.length < 8) errors.push('Password must be at least 8 characters long.')
  else if (password.length > 128) errors.push('Password must be 128 characters or fewer.')

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      email,
      full_name: fullName,
      password,
      phone: toNullableTrimmedString(payload.phone),
    },
  }
}

export function validateLogin(payload = {}) {
  const errors = []
  const email = normalizeEmail(payload.email)
  const password = typeof payload.password === 'string' ? payload.password : ''

  if (!email) errors.push('Email is required.')
  else if (!isValidEmail(email)) errors.push('Enter a valid email address.')
  if (!password) errors.push('Password is required.')

  return { valid: errors.length === 0, errors, sanitized: { email, password } }
}

export function validateProfileUpdate(payload = {}) {
  const errors = []
  const fullName = toNullableTrimmedString(payload.full_name ?? payload.fullName)

  if (!fullName) errors.push('Full name is required.')
  else if (fullName.length > 200) errors.push('Full name must be 200 characters or fewer.')

  const dateOfBirth = toNullableTrimmedString(payload.date_of_birth ?? payload.dateOfBirth)
  if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
    errors.push('Date of birth must be in YYYY-MM-DD format.')
  }

  let photoFileId = payload.photo_file_id ?? payload.photoFileId ?? null
  if (photoFileId !== null && photoFileId !== '') {
    photoFileId = Number(photoFileId)
    if (!Number.isInteger(photoFileId) || photoFileId <= 0) {
      errors.push('photo_file_id must be a positive integer.')
    }
  } else {
    photoFileId = null
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      full_name: fullName,
      phone: toNullableTrimmedString(payload.phone),
      gender: toNullableTrimmedString(payload.gender),
      date_of_birth: dateOfBirth,
      photo_file_id: photoFileId,
      address_text: toNullableTrimmedString(payload.address_text ?? payload.addressText),
    },
  }
}

export function validatePasswordChange(payload = {}) {
  const errors = []
  const currentPassword = typeof payload.currentPassword === 'string' ? payload.currentPassword : ''
  const newPassword = typeof payload.newPassword === 'string' ? payload.newPassword : ''

  if (!currentPassword) errors.push('Current password is required.')
  if (!newPassword) errors.push('New password is required.')
  else if (newPassword.length < 8) errors.push('New password must be at least 8 characters long.')
  else if (newPassword.length > 128) errors.push('New password must be 128 characters or fewer.')
  else if (newPassword === currentPassword) errors.push('New password must differ from current password.')

  return { valid: errors.length === 0, errors, sanitized: { currentPassword, newPassword } }
}
