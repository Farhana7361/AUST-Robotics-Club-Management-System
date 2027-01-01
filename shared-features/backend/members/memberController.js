import * as memberService from './memberService.js'

export async function list(req, res, next) {
  try {
    const result = await memberService.listMembers(req.query)
    return res.status(200).json(result)
  } catch (err) {
    return next(err)
  }
}

export async function getById(req, res, next) {
  try {
    const data = await memberService.getMember(req.params.id)
    return res.status(200).json({ data })
  } catch (err) {
    return next(err)
  }
}

export async function create(req, res, next) {
  try {
    const data = await memberService.createMember(req.body, req)
    return res.status(201).json({ data, message: 'Official member created.' })
  } catch (err) {
    return next(err)
  }
}

export async function update(req, res, next) {
  try {
    const data = await memberService.updateMember(req.params.id, req.body, req)
    return res.status(200).json({ data, message: 'Official member updated.' })
  } catch (err) {
    return next(err)
  }
}
