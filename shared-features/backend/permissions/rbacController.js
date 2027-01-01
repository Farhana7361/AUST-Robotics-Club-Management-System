import * as rbacService from './rbacService.js'

export async function listRoles(_req, res, next) {
  try {
    const data = await rbacService.listRolesWithPermissions()
    return res.status(200).json({ data })
  } catch (err) {
    return next(err)
  }
}

export async function getRole(req, res, next) {
  try {
    const data = await rbacService.getRoleDetails(req.params.id)
    return res.status(200).json({ data })
  } catch (err) {
    return next(err)
  }
}

export async function createRole(req, res, next) {
  try {
    const data = await rbacService.createRole(req.body, req)
    return res.status(201).json({ data, message: 'Role created successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function updateRole(req, res, next) {
  try {
    const data = await rbacService.updateRole(req.params.id, req.body, req)
    return res.status(200).json({ data, message: 'Role updated successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function createPermission(req, res, next) {
  try {
    const data = await rbacService.createPermission(req.body, req)
    return res.status(201).json({ data, message: 'Permission created successfully.' })
  } catch (err) {
    return next(err)
  }
}

export async function setRolePermissions(req, res, next) {
  try {
    const data = await rbacService.setRolePermissions(req.params.id, req.body?.permission_ids, req)
    return res.status(200).json({ data, message: 'Role permissions updated.' })
  } catch (err) {
    return next(err)
  }
}

export async function listAssignments(req, res, next) {
  try {
    const data = await rbacService.listAssignments(req.query.user_id)
    return res.status(200).json({ data })
  } catch (err) {
    return next(err)
  }
}

export async function assignRole(req, res, next) {
  try {
    const data = await rbacService.assignRoleToUser(req.body, req)
    return res.status(201).json({ data, message: 'Role assigned to user.' })
  } catch (err) {
    return next(err)
  }
}

export async function updateAssignmentStatus(req, res, next) {
  try {
    const data = await rbacService.revokeOrUpdateAssignment(req.params.id, req.body?.status, req)
    return res.status(200).json({ data, message: 'Assignment status updated.' })
  } catch (err) {
    return next(err)
  }
}
