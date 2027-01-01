import test from 'node:test'
import assert from 'node:assert/strict'
import { renderTemplateString } from '../shared-features/backend/email/emailRenderer.js'

test('renderTemplateString interpolates nested keys and handles missing values', () => {
  const result = renderTemplateString(
    'Hello {{member.name}}, welcome to {{ event }}! Missing: {{nope}}',
    { member: { name: 'Farhana' }, event: 'AUSTRC Rover Challenge' },
  )
  assert.equal(result, 'Hello Farhana, welcome to AUSTRC Rover Challenge! Missing: ')
})

test('renderTemplateString escapes HTML when escapeForHtml is true', () => {
  const result = renderTemplateString('<p>Hi {{name}}</p>', { name: '<b>Bob</b>' }, { escapeForHtml: true })
  assert.equal(result, '<p>Hi &lt;b&gt;Bob&lt;/b&gt;</p>')
})
