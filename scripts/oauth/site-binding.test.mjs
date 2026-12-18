import test from 'node:test'
import assert from 'node:assert/strict'
import {siteMatch} from './site-binding.mjs'

test('match only an exact site audience in the signed list', () => {
  const site = 'ari:cloud:jira::site/clean'
  assert.equal(siteMatch([site], 'clean'),true)
  for (const value of [undefined, site, [null], [site+'2'], ['ari:cloud:jira::project/clean'], ['site/clean']])
    assert.equal(siteMatch(value,'clean'),false)
})
