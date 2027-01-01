import { readFileSync } from 'node:fs'
const ddl = readFileSync(new URL('../database/schema/current_schema.sql', import.meta.url), 'utf8')
const tables = [...ddl.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)]
export const tableNames = tables.map((t) => t[1])
const types = { BIGINT: 'int8', INT: 'int4', BOOLEAN: 'bool', DECIMAL: 'numeric' }
export const foreignKeys = `select conrelid::regclass::text as name,pg_get_constraintdef(oid) as definition,convalidated as valid from pg_constraint where contype='f' and connamespace='public'::regnamespace`
export async function verifySchema(c) {
  const { rows: columns } = await c.query(
    `select table_name, column_name,udt_name,is_nullable from information_schema.columns where table_schema='public' order by table_name,ordinal_position`,
  )
  const { rows: keys } = await c.query(foreignKeys)
  const errors = []
  let count = 0,
    refs = 0
  if (tables.length !== 56) throw Error('Unexpected baseline table count')
  for (const [, name, body] of tables) {
    const actual = columns.filter((x) => x.table_name === name)
    for (const [i, [, field, type, rest]] of [
      ...body.matchAll(/^ {4}([a-z_]\w*) ([A-Z]+)(.*)$/gm),
    ].entries()) {
      const nullable = /NOT NULL|PRIMARY KEY/.test(rest) ? 'NO' : 'YES'
      const col = actual[i]
      if (
        col?.column_name !== field ||
        col.udt_name !== (types[type] || type.toLowerCase()) ||
        col.is_nullable !== nullable
      )
        errors.push(name + '.' + field)
      count++
    }
    for (const [fk] of body.matchAll(/FOREIGN KEY [^,\n]+/g)) {
      refs++
      if (!keys.some((k) => k.name === name && k.valid && k.definition === fk.trim()))
        errors.push(name + ' ' + fk)
    }
  }
  if (errors.length) throw Error('Schema mismatch ' + errors.join(', '))
  return { tables: tables.length, columns: count, foreignKeys: refs }
}
