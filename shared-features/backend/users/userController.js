import * as userService from './userService.js'

export async function list(req, res, next) {
  try {
    const result = await userService.listUsers(req.query)
    return res.status(200).json(result)
  } catch (err) {
    return next(err)
  }
}

export async function getById(req, res, next) {
  try {
    const data = await userService.getUser(req.params.id)
    return res.status(200).json({ data })
  } catch (err) {
    return next(err)
  }
}

export async function create(req, res, next) {
  try {
    const data = await userService.createUserByAdmin(req.body, req)
    return res.status(201).json({ data, message: 'User created successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function updateStatus(req, res, next) {
  try {
    const data = await userService.setUserStatus(req.params.id, req.body?.status, req)
    return res.status(200).json({ data, message: 'User status updated.' })
  } catch (err) {
    return next(err)
  }
}
