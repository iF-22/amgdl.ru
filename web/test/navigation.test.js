import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveSection } from '../src/navigation.js'

test('first visit or invalid stored section opens help', () => {
  for (const saved of [null, 'help', 'unknown', 'constructor', '__proto__']) {
    assert.equal(resolveSection('', saved), 'help')
  }
})

test('direct links override the last section and known sections can be restored', () => {
  for (const section of ['day', 'goals', 'results', 'start']) {
    assert.equal(resolveSection('#'+section, 'help'), section)
    assert.equal(resolveSection('', section), section)
  }
  assert.equal(resolveSection('#goals', 'results'), 'goals')
  assert.equal(resolveSection('#unknown', 'day'), 'day')
})
