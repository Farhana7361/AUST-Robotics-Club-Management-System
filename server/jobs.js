import { deliver } from '../shared-features/backend/delivery.js'
import { certificates } from '../event-management/backend/services/journey.js'
import { dispatch } from '../administration/backend/services/dispatch.js'
export function schedule() {
  const loop = async (fn, delay) => {
    try {
      await fn()
    } catch (e) {
      console.error('Worker failed', fn.name, e.code || e.name)
    }
    setTimeout(() => loop(fn, delay), delay).unref()
  }
  loop(certificates, 30000)
  loop(dispatch, 30000)
  if (process.env.SMTP_URL && process.env.MAIL_FROM) loop(deliver, 1500)
}
