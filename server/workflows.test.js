import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test(
  'club workflows against an empty, disposable local schema',
  { skip: !process.env.CLUB_TEST_DATABASE },
  async (t) => {
    const url = new URL(process.env.CLUB_TEST_DATABASE)
    assert(['localhost', '127.0.0.1'].includes(url.hostname) && !url.search)
    process.env.NODE_ENV = 'test'
    process.env.VERIFY_EMAIL = 'false'
    process.env.SMTP_URL = ''
    process.env.MAIL_FROM = 'test@example.org'
    process.env.DATABASE_URL = url.href
    process.env.STORAGE_DIR = await mkdtemp(join(tmpdir(), 'club-test-'))
    t.after(() => rm(process.env.STORAGE_DIR, { recursive: true, force: true }))
    const { default: pool } = await import('../shared-features/backend/database/db.js')
    t.after(() => pool.end())
    assert.equal((await pool.query('select count(*) from core_users')).rows[0].count, 0)
    const { default: app } = await import('./app.js')
    const server = app.listen(0, '127.0.0.1')
    await new Promise((resolve) => server.once('listening', resolve))
    t.after(() => server.close())
    const { certificates } = await import('../event-management/backend/services/journey.js')
    const { dispatch } = await import('../administration/backend/services/dispatch.js')
    const password = randomUUID()
    process.env.ADMIN_EMAIL = 'admin@example.org'
    process.env.ADMIN_PASSWORD = password
    await import('./provision.js')
    function client() {
      let cookie = ''
      return async (path, body, status) => {
        const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
          method: body ? 'POST' : 'GET',
          headers: { cookie, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
        if (status === 0) return r.status
        if (!r.ok || status) assert.equal(r.status, status || 200, path + ' ' + (await r.text()))
        if (status) return
        if (r.headers.get('content-disposition')) return Buffer.from(await r.arrayBuffer())
        return r.json()
      }
    }
    const admin = client(),
      person = client(),
      staff = client(),
      other = client(),
      a = 'administration/'
    await other('events', undefined, 401)
    await admin('login', { email: process.env.ADMIN_EMAIL, password })
    await person('signup', { email: 'person@example.org', password })
    await staff('signup', { email: 'staff@example.org', password })
    await other('signup', { email: 'other@example.org', password })
    await other(a + 'members', undefined, 403)
    await other('events', { name: 'fake' }, 403)
    await t.test('profiles, global permissions and versioned templates', async () => {
      await person('settings/profile', { full_name: 'Club Participant', phone: '123' })
      assert.equal((await person('me')).fullName, 'Club Participant')
      assert.equal((await person('settings')).profile.phone, '123')
      assert.equal((await other('settings')).templates, undefined)
      await other('settings/access', {}, 403)
      await admin('settings/access', { email: 'admin@example.org', operation: 'revoke' }, 400)
      for (const operation of ['grant', 'revoke']) {
        await admin('settings/access', { email: 'other@example.org', operation })
        assert.equal((await other('me')).admin, operation === 'grant')
      }
      const { templates } = await admin('settings')
      assert.equal(templates.length, 4)
      for (const t of templates.filter((t) => t.scope === 'EVENT')) {
        const edit = { ...t, title: 'Recognition', subject: 'Club {{subject}}' }
        await person('settings/templates', edit, 403)
        await admin('settings/templates', edit)
        await admin('settings/templates', edit, 409)
      }
    })
    await t.test('registration, scans, service race, results, PDFs and privacy', async () => {
      const { event } = await admin('events', { name: 'Robot race', status: 'OPEN' })
      const e = 'events/' + event.event_id + '/',
        j = 'journey/' + event.event_id + '/'
      const { segment_id } = await admin(j + 'segments', { name: 'Race', active: true, capacity: 1 })
      await admin(e + 'registration-form/fields', {
        label: 'Campus',
        field_key: 'campus',
        field_type: 'SELECT',
        options: [
          { option_value: 'AUST', option_label: 'AUST' },
          { option_value: 'Other', option_label: 'Other' },
        ],
        required: true,
      })
      const body = {
        participant: { full_name: 'Participant', user_id: 1 },
        segments: [segment_id],
        answers: { campus: 'AUST' },
      }
      await person(e + 'registrations', { ...body, answers: {} }, 400)
      await person(e + 'registrations', { ...body, segments: [], draft: true })
      assert.equal((await person(j + 'draft')).answers.campus, 'AUST')
      assert.deepEqual(await other(j + 'draft'), {})
      assert.equal((await admin(j + 'control')).people.length, 0)
      const { registration } = await person(e + 'registrations', body)
      assert.deepEqual(await person(j + 'draft'), {})
      await other(e + 'registrations', body, 409)
      const r = registration.registration_id
      await admin(j + 'registration/' + r, { status: 'APPROVED' })
      await admin(j + 'services', { name: 'Lunch' })
      await admin(e + 'staff', { user_id: 3, role_id: 2 })
      await admin(e + 'sessions', { name: 'Round 1', segment_id })
      const station = await staff(j + 'station')
      const { token } = (await person('journey/portal')).registrations[0]
      assert(token)
      assert.equal((await other('journey/portal')).registrations.length, 0)
      const scan = { service: station.services[0].event_service_id, token }
      await other(j + 'scan', scan, 403)
      assert.deepEqual(
        (await Promise.all([staff(j + 'scan', scan, 0), staff(j + 'scan', scan, 0)])).sort(),
        [200, 409],
      )
      const session = station.sessions[0].session_id
      await admin(e + 'sessions/' + session + '/attendance')
      await admin(e + 'certificates/eligibility')
      await admin(e + 'certificates')
      await staff(j + 'scan', { session, token })
      await staff(j + 'scan', { session, token, out: true })
      const entry = (await admin(j + 'control')).entries[0]
      const path = j + 'result/' + entry.registration_segment_id
      await admin(path, { status: 'DRAFT', score: 90 })
      assert.equal((await person('journey/portal')).registrations[0].segments[0].score, null)
      await admin(path, { status: 'PUBLISHED', score: 95, position_rank: 1, reason: 'Final' })
      assert.equal((await admin(j + 'control')).entries[0].history.length, 2)
      await pool.query("update evt_events set status='COMPLETED' where event_id=$1", [event.event_id])
      await certificates()
      await certificates()
      await admin(e + 'certificates')
      await admin(e + 'certificates/eligibility')
      const docs = (await person('journey/portal')).registrations[0].certificates
      assert.equal(docs.length, 2)
      const file = 'files/' + docs[0].file_id
      assert.equal((await person(file)).subarray(0, 4).toString(), '%PDF')
      await other(file, undefined, 403)
      const winner = docs.find((d) => d.eligibility_type === 'WINNER')
      await admin(path, { status: 'WITHDRAWN', reason: 'Scoring issue' })
      await person('files/' + winner.file_id, undefined, 403)
      assert.equal((await admin(j + 'control')).entries[0].history.length, 3)
    })

    await t.test(
      'multiple segments, draft capacity, revoked passes and repeatable services',
      async () => {
        const { event } = await admin('events', { name: 'Multi-day expo', status: 'PUBLISHED' })
        const base = 'journey/' + event.event_id + '/',
          api = 'events/' + event.event_id + '/'
        const segments = []
        for (const name of ['Hardware', 'Software'])
          segments.push((await admin(base + 'segments', { name, active: true, capacity: 1 })).segment_id)
        const registration = { participant: { full_name: 'Student' }, segments }
        await person(api + 'registrations', { ...registration, draft: true })
        const r = (await other(api + 'registrations', registration)).registration.registration_id
        await person(api + 'registrations', registration, 409)
        await admin(base + 'registration/' + r, { status: 'APPROVED' })
        await admin(base + 'services', { name: 'Water', multi: true })
        const service = (await admin(base + 'station')).services[0].event_service_id
        const pass = (await other('journey/portal')).registrations.find((x) => x.registration_id === r)
        assert.equal(pass.segments.length, 2)
        const scan = { token: pass.token, service }
        await staff(base + 'scan', scan, 403)
        await admin(base + 'scan', scan)
        await admin(base + 'scan', scan)
        await admin(base + 'qr/' + r, { revoke: true })
        await admin(base + 'scan', scan, 409)
        await admin(base + 'qr/' + r, { expires: '2020-01-01' })
        await admin(base + 'scan', scan, 404)
        const expired = (
          await pool.query('select token from evt_qr_codes where registration_id=$1', [r])
        ).rows[0].token
        await admin(base + 'scan', { token: expired, service }, 409)
      },
    )
    await t.test('applications, review history and recipient queue', async () => {
      const draft = { form_name: 'নিয়োগ', form_type: 'Custom group', status: 'DRAFT' }
      for (const dates of [
        { opening_time: '2027-02-29T00:00:00Z' },
        { closing_time: 42 },
        { opening_time: '2027-02-20', closing_time: '2027-02-20' },
      ]) {
        await admin(a + 'forms', { ...draft, ...dates }, 400)
      }
      const created = await admin(a + 'forms', draft)
      await admin(a + 'forms', { ...draft, form_id: created.form_id, status: 'ARCHIVED' })
      const { form_id } = await admin(a + 'forms', {
        form_name: 'Join',
        form_type: 'Recruitment',
        status: 'PUBLISHED',
      })
      const f = a + 'forms/' + form_id
      await admin(f + '/fields', {
        label: 'Tracks',
        field_type: 'MULTI',
        options: 'AI,Electronics',
        active: true,
        required_flag: true,
      })
      const fields = (await person(a + 'forms')).forms[0].fields
      const initial = await person(f + '/apply', { draft: true, answers: {} })
      assert.equal((await admin(a + 'forms')).applications.length, 0)
      assert.equal((await person(a + 'forms')).applications[0].status, 'DRAFT')
      await admin(a + 'applications/' + initial.submission_id, { status: 'REVIEWED' }, 400)
      await person(f + '/apply', { name: 'Incomplete' }, 400)
      const { submission_id } = await person(f + '/apply', {
        name: 'Participant',
        answers: { [fields[0].field_id]: ['AI', 'Electronics'] },
      })
      assert.equal(initial.submission_id, submission_id)
      await admin(f + '/remove', { field_id: fields[0].field_id })
      assert.equal((await person(a + 'forms')).applications[0].answers[0].value_json.length, 2)
      assert.equal((await person(a + 'forms')).forms[0].fields.length, 0)
      await other(a + 'applications/' + submission_id, { status: 'SELECTED' }, 403)
      await admin(a + 'applications/' + submission_id, { status: 'SELECTED' })
      assert.equal((await person(a + 'forms')).applications[0].timeline.length, 3)
      await admin(a + 'campaigns', {
        form: form_id,
        group: 'SELECTED',
        subject: 'Welcome',
        message: 'Hello',
        type: 'Confirmation',
      })
      assert.equal((await admin(a + 'campaigns')).campaigns[0].recipients.length, 1)
    })
    await t.test('panel, assignments, revisions, files and certificate', async () => {
      await admin(a + 'panel-terms', {
        panel_title: 'Current',
        start_date: '2020-01-01',
        end_date: '2040-01-01',
        status: 'ACTIVE',
      })
      await admin(a + 'teams', { team_key: 'SOFTWARE', team_name: 'Software' })
      for (const [i, name, email] of [
        [1, 'Director', 'staff'],
        [2, 'Junior', 'person'],
      ]) {
        await admin(a + 'positions', {
          position_key: name.toUpperCase(),
          position_name: name,
          hierarchy_level: 3 - i,
          can_assign_tasks: i === 1,
        })
        await admin(a + 'members/link', { name, code: 'M0' + i, email: email + '@example.org' })
        await admin(a + 'panel-memberships', {
          panel_term_id: 1,
          member_id: i,
          position_id: i,
          team_id: 1,
          appointed_at: '2021-01-01',
        })
      }
      await staff(a + 'tasks', {
        leader: 1,
        targets: [2],
        priority: 'HIGH',
        title: 'Build',
        description: 'Build a robot',
        due_at: '2030-01-01',
      })
      const path = a + 'tasks/1/'
      await other(path + 'comment', { body: 'no' }, 403)
      await person(path + 'status', { status: 'IN_PROGRESS' })
      await person(path + 'comment', { body: 'Ready' })
      const { file_id } = await person('files', { name: 'notes.txt', data: 'YWJj' })
      const work = { assignee: 1, text: 'Ready', files: [file_id] }
      const s = await person(path + 'submit', work)
      await staff('files/' + file_id)
      await other('files/' + file_id, undefined, 403)
      await staff(path + 'review', {
        version: s.task_submission_id,
        status: 'REVISION_REQUESTED',
        remarks: 'Adjust',
      })
      await person(path + 'submit', work)
      await staff(path + 'status', { status: 'DONE' })
      const task = (await person(a + 'tasks')).tasks[0]
      assert.equal(task.assignments[0].versions.length, 2)
      assert.equal(task.history.length, 3)
      await person(path + 'archive', {}, 403)
      await staff(path + 'archive', {})
      assert.equal((await person(a + 'tasks')).tasks.length, 0)
      await staff(path + 'restore', {})
      assert.equal((await person(a + 'tasks')).tasks[0].assignments[0].versions.length, 2)
      await pool.query("update adm_panel_terms set status='ARCHIVED'")
      await dispatch()
      await dispatch()
      assert.equal((await person('awards')).length, 1)
    })

    await t.test(
      'mail queue, retries, verification and delivery history without external mail',
      async () => {
        const { deliver } = await import('../shared-features/backend/delivery.js')
        const sent = []
        const sender = {
          async sendMail(mail) {
            sent.push(mail)
            return { messageId: 'local-test' }
          },
        }
        assert.equal(
          await deliver({
            async sendMail() {
              throw Error('Offline')
            },
          }),
          true,
        )
        assert.equal(
          (
            await pool.query(
              "select count(*) n from infra_email_delivery_attempts where status='FAILED'",
            )
          ).rows[0].n,
          1,
        )
        await pool.query(
          "update infra_email_delivery_attempts set attempted_at=now()-interval '10 minutes'",
        )
        while (await deliver(sender)) assert(sent.length < 30)
        assert(sent.some((x) => x.subject === 'Welcome'))
        await dispatch()
        assert.equal((await admin(a + 'campaigns')).campaigns[0].status, 'COMPLETED')
        process.env.VERIFY_EMAIL = 'true'
        process.env.SMTP_URL = 'mock'
        const signup = client(),
          body = { email: 'test@example.org', password }
        assert((await signup('signup', body)).verification)
        await deliver(sender)
        const code = sent.at(-1).text.match(/\d{6}/)[0]
        await signup('signup', { ...body, code: '000000' }, 400)
        assert.equal((await signup('signup', { ...body, code })).email, body.email)
        await signup('signup', { ...body, code }, 400)
      },
    )
    await t.test('verify every baseline table and foreign key after workflows', async () => {
      const { verifySchema, tableNames } = await import('./schema.js')
      const info = await verifySchema(pool)
      const empty = []
      for (const table of tableNames) {
        if (!(await pool.query('select 1 from ' + table + ' limit 1')).rowCount) empty.push(table)
      }
      assert.deepEqual(empty, [])
      assert.equal(
        (
          await pool.query(
            "select from infra_generated_documents d left join infra_document_templates t using(document_template_id) where t.document_template_id is null or (d.source_module='EVENT' and t.version_no<>2)",
          )
        ).rowCount,
        0,
      )
      assert.equal(
        (
          await pool.query(
            "select from infra_email_messages m left join infra_email_templates t using(template_id) where t.template_id is null or (m.source_module='EVENT' and (t.version_no<>2 or subject not like 'Club %'))",
          )
        ).rowCount,
        0,
      )
      const settings = await admin('settings')
      assert(settings.audit.length && settings.mail.length)
      assert(settings.mail.every((m) => !m.to_email.includes('test@')))
      t.diagnostic(JSON.stringify(info))
    })
  },
)
