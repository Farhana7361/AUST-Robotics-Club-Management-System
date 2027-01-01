import * as emailService from './emailService.js'

export async function listTemplates(req, res, next) {
  try {
    const data = await emailService.listTemplates(req.query)
    return res.status(200).json({ data })
  } catch (err) {
    return next(err)
  }
}

export async function createTemplate(req, res, next) {
  try {
    const data = await emailService.createTemplate(req.body, req)
    return res.status(201).json({ data, message: 'Email template version created.' })
  } catch (err) {
    return next(err)
  }
}

export async function listMessages(req, res, next) {
  try {
    const result = await emailService.listMessages(req.query)
    return res.status(200).json(result)
  } catch (err) {
    return next(err)
  }
}

export async function getMessage(req, res, next) {
  try {
    const data = await emailService.getMessageDetails(req.params.id)
    return res.status(200).json({ data })
  } catch (err) {
    return next(err)
  }
}

export async function sendMessage(req, res, next) {
  try {
    const sendNow = req.body?.send_immediately !== false
    const data = await emailService.queueEmail(req.body, { req, sendImmediately: sendNow })
    return res.status(201).json({ data, message: sendNow ? 'Email processed.' : 'Email queued.' })
  } catch (err) {
    return next(err)
  }
}

export async function retryMessage(req, res, next) {
  try {
    const data = await emailService.attemptDelivery(req.params.id, req)
    return res.status(200).json({ data, message: `Delivery attempt finished (${data.message.status}).` })
  } catch (err) {
    return next(err)
  }
}
